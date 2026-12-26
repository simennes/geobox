import { translateUiText } from '../i18n';
import { geoCircle, geoContains, geoDistance, geoGraticule10, geoInterpolate, geoPath, type GeoPath, type GeoProjection } from 'd3-geo';
import { select } from 'd3-selection';
import { zoom, zoomIdentity, type ZoomTransform } from 'd3-zoom';
import { memo, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import type { MapMark, MapRegionId, Player } from '../../shared/types';
import {
  createGlobeProjection,
  getGlobeViewFocusedOn,
  getInitialGlobeView,
  GLOBE_HEIGHT,
  GLOBE_RADIUS,
  isGlobeRegion,
  MAP_WIDTH,
  measureFeatureReach,
  selectFeaturesInGlobeView,
  useCountryShapePath,
  useRegionMap,
  useSourceFeatures,
  type GlobeView,
  type MapFeature,
  type RegionMap,
} from '../map';

const EARTH_RADIUS_KM = 6371;
const SMALL_AREA = 40;
const SMALL_TARGET_RADIUS = 7;
/** Globe zoom from which 1:10m outlines replace 1:50m. */
const DETAIL_ZOOM = 3;
export const MAX_GLOBE_ZOOM = 48;
const MAX_FLAT_ZOOM = 10;
const TWEEN_MS = 450;
const SETTLE_MS = 300;

const MAP_COLORS = {
  ocean: '#24313f',
  land: '#4a5868',
  dim: '#333e4b',
  border: '#1c2128',
  graticule: 'rgba(255,255,255,0.05)',
  answer: '#f6d37a',
  outline: '#ffffff',
  correct: '#8fdcc2',
  smallTarget: 'rgba(255,255,255,0.18)',
};

/** Zoom as k. Globe maps send their rotation as x (lambda) and y (phi); the flat USA map sends the point in the middle, in map units. */
export interface MapTransform {
  k: number;
  x: number;
  y: number;
}

interface MapCanvasProps {
  region: MapRegionId;
  /** Fill colour per map id. */
  fills?: Record<string, string>;
  /** Ids drawn as tappable; others are dimmed. When omitted everything is drawn normally. */
  selectable?: string[];
  /** Ids that pulse to draw attention, e.g. the right answer. */
  pulsing?: string[];
  /** Ids to centre the globe on, keeping the region's zoom. Defaults to the highlighted ones on the world map. */
  focus?: string[];
  outlined?: string | null;
  interactive?: boolean;
  /** Shows the map turned like this, e.g. mirroring a player's phone. Only used when not interactive. */
  viewport?: MapTransform | null;
  onViewChange?: (transform: MapTransform) => void;
  onTapRegion?: (id: string) => void;
  /** Guesses and the answer in pin rounds. Globe maps only. */
  pinned?: PinnedPlaces;
  onTapPoint?: (latlng: [number, number]) => void;
  className?: string;
}

export interface PinnedPlaces {
  pins: { key: string; color: string; latlng: [number, number] }[];
  target: [number, number] | null;
  targetRadiusKm: number;
}

export function MapCanvas(props: MapCanvasProps) {
  return isGlobeRegion(props.region) ? <GlobeMap {...props} /> : <FlatMap {...props} />;
}

const CountryPaths = memo(function CountryPaths({ path, features, selectable }: { path: GeoPath; features: MapFeature[]; selectable: Set<string> | null }) {
  return (
    <g>
      {features.map((f, i) => (
        <path key={`${f.id}-${i}`} data-id={f.id} d={path(f.geometry) ?? ''} fill={!selectable || selectable.has(f.id) ? MAP_COLORS.land : MAP_COLORS.dim} />
      ))}
    </g>
  );
});

interface SmallTarget {
  id: string;
  center: [number, number];
}

/** Countries drawn on top of the base map: filled, pulsing or outlined, plus round tap targets for tiny ones. */
function MapHighlights({ path, features, smallTargets, targetRadius = SMALL_TARGET_RADIUS, fills, pulsing, outlined }: { path: GeoPath; features: MapFeature[]; smallTargets: SmallTarget[]; targetRadius?: number; fills: Record<string, string>; pulsing: string[]; outlined: string | null }) {
  return (
    <>
      {features.map((f, i) => (
        <path
          key={`hl-${f.id}-${i}`}
          data-id={f.id}
          d={path(f.geometry) ?? ''}
          fill={fills[f.id] ?? (pulsing.includes(f.id) ? MAP_COLORS.answer : MAP_COLORS.land)}
          stroke={outlined === f.id ? MAP_COLORS.outline : MAP_COLORS.border}
          strokeWidth={outlined === f.id ? 2.5 : 0.8}
          className={pulsing.includes(f.id) ? 'map-pulse' : undefined}
        />
      ))}
      {smallTargets.map((t) => (
        <circle
          key={`dot-${t.id}`}
          data-id={t.id}
          cx={t.center[0]}
          cy={t.center[1]}
          r={targetRadius}
          fill={fills[t.id] ?? (pulsing.includes(t.id) ? MAP_COLORS.answer : MAP_COLORS.smallTarget)}
          stroke={outlined === t.id ? MAP_COLORS.outline : 'rgba(255,255,255,0.45)'}
          strokeWidth={outlined === t.id ? 2 : 0.8}
          className={pulsing.includes(t.id) ? 'map-pulse' : undefined}
        />
      ))}
    </>
  );
}

/** Pins, lines to the answer and the area that counts as spot on. Dots are strokes, so they keep their pixel size at any scale. */
function PinLayer({ path, projection, view, pinned: { pins, target, targetRadiusKm } }: { path: GeoPath; projection: GeoProjection; view: GlobeView; pinned: PinnedPlaces }) {
  const drawDot = (key: string, [lat, lng]: [number, number], color: string, size: number, className?: string) => {
    const point = geoDistance([lng, lat], [-view.rotate[0], -view.rotate[1]]) < Math.PI / 2 ? projection([lng, lat]) : null;
    if (!point) return null;
    const d = `M${point[0]},${point[1]}h0.01`;
    return (
      <g key={key} className={className} strokeLinecap="round">
        <path d={d} stroke={MAP_COLORS.border} strokeWidth={size} />
        <path d={d} stroke={color} strokeWidth={size - 6} />
      </g>
    );
  };
  return (
    <g fill="none" pointerEvents="none">
      {target && targetRadiusKm > 0 && (
        <path
          d={path(geoCircle().center([target[1], target[0]]).radius((targetRadiusKm / EARTH_RADIUS_KM) * (180 / Math.PI))()) ?? ''}
          fill={MAP_COLORS.answer}
          fillOpacity={0.25}
          stroke={MAP_COLORS.answer}
        />
      )}
      {target &&
        pins.map((pin) => (
          <path
            key={pin.key}
            d={path({ type: 'LineString', coordinates: [[target[1], target[0]], [pin.latlng[1], pin.latlng[0]]] }) ?? ''}
            stroke={pin.color}
            strokeWidth={2.5}
            strokeDasharray="5 4"
          />
        ))}
      {pins.map((pin) => drawDot(pin.key, pin.latlng, pin.color, 20))}
      {target && drawDot('target', target, MAP_COLORS.answer, 26, 'map-pulse')}
    </g>
  );
}

function useHighlightedFeatures(features: MapFeature[], fills: Record<string, string>, pulsing: string[], outlined: string | null): MapFeature[] {
  return useMemo(() => {
    const ids = new Set([...Object.keys(fills), ...pulsing, ...(outlined ? [outlined] : [])]);
    return features.filter((f) => ids.has(f.id));
  }, [features, fills, pulsing, outlined]);
}

function convertTransformToGlobeView(t: MapTransform): GlobeView {
  return { k: t.k, rotate: [t.x, t.y] };
}

function findMapPoint(event: MouseEvent<SVGSVGElement>): { x: number; y: number } | null {
  const matrix = event.currentTarget.getScreenCTM();
  return matrix && new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
}

/** [lng, lat] at a point on the drawn globe, or null outside it. */
function findGlobeLngLat({ x, y }: { x: number; y: number }, projection: GeoProjection, view: GlobeView): [number, number] | null {
  const lnglat = projection.invert?.([x, y]);
  return lnglat && Number.isFinite(lnglat[0]) && geoDistance(lnglat, [-view.rotate[0], -view.rotate[1]]) <= Math.PI / 2 ? lnglat : null;
}

/** The map id under a tap on the globe: a small-country dot first, then the country containing the point. */
function findGlobeRegionAtTap({ x, y }: { x: number; y: number }, projection: GeoProjection, view: GlobeView, features: MapFeature[], smallTargets: SmallTarget[]): string | null {
  const dot = smallTargets.find((t) => Math.hypot(t.center[0] - x, t.center[1] - y) <= SMALL_TARGET_RADIUS * 1.5);
  if (dot) return dot.id;
  const lnglat = findGlobeLngLat({ x, y }, projection, view);
  return (lnglat && features.find((f) => geoContains(f.geometry, lnglat))?.id) ?? null;
}

/** Eases from the shown view to the target view; returns the view to draw and whether it is still moving. */
function useTweenedGlobeView(target: GlobeView, animate: boolean): { view: GlobeView; tweening: boolean } {
  const [shown, setShown] = useState({ view: target, tweening: false });
  const shownRef = useRef(target);
  const key = `${target.k}|${target.rotate[0]}|${target.rotate[1]}`;
  useEffect(() => {
    if (!animate) {
      shownRef.current = target;
      return;
    }
    const from = shownRef.current;
    const turn = geoInterpolate([-from.rotate[0], -from.rotate[1]], [-target.rotate[0], -target.rotate[1]]);
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / TWEEN_MS);
      const eased = 1 - (1 - t) ** 3;
      const [lng, lat] = turn(eased);
      const view: GlobeView = { k: from.k * (target.k / from.k) ** eased, rotate: [-lng, -lat] };
      shownRef.current = view;
      setShown({ view, tweening: t < 1 });
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [key, animate]);
  return animate ? shown : { view: target, tweening: false };
}

/** True once `moving` has been false for a moment, so quick back-to-back gestures skip the heavy detailed redraw. */
function useSettledAfter(moving: boolean): boolean {
  const [settled, setSettled] = useState(!moving);
  useEffect(() => {
    if (moving) {
      setSettled(false);
      return;
    }
    const timer = setTimeout(() => setSettled(true), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [moving]);
  return settled && !moving;
}

function GlobeMap({ region, fills = {}, selectable, pulsing = [], focus, outlined = null, interactive = false, viewport = null, onViewChange, onTapRegion, pinned, onTapPoint, className = '' }: MapCanvasProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const onViewChangeRef = useRef(onViewChange);
  onViewChangeRef.current = onViewChange;
  const initial = useMemo(() => getInitialGlobeView(region), [region]);
  const [ownView, setOwnView] = useState(initial);
  const ownViewRef = useRef(initial);
  /** Where a viewer has turned a non-interactive globe; cleared when the game moves the globe. */
  const [manualView, setManualView] = useState<GlobeView | null>(null);
  const manualViewRef = useRef<GlobeView | null>(null);
  const [dragging, setDragging] = useState(false);
  const standard = useSourceFeatures('world');
  const coarse = useSourceFeatures('worldCoarse');

  const focusIds = focus ?? (region === 'world' ? (pulsing.length > 0 ? pulsing : Object.keys(fills)) : []);
  const focusKey = focusIds.join(',');
  const focused = useMemo(() => {
    const centred = focusKey && standard ? getGlobeViewFocusedOn(standard.filter((f) => focusIds.includes(f.id))) : null;
    return centred && { ...centred, k: initial.k };
  }, [focusKey, standard, initial]);
  const autoTarget = viewport ? convertTransformToGlobeView(viewport) : (focused ?? initial);
  const autoKey = `${autoTarget.k}|${autoTarget.rotate[0]}|${autoTarget.rotate[1]}`;
  useEffect(() => {
    manualViewRef.current = null;
    setManualView(null);
  }, [autoKey]);
  const target = interactive ? ownView : (manualView ?? autoTarget);
  const { view, tweening } = useTweenedGlobeView(target, !interactive && !manualView);
  const shownViewRef = useRef(view);
  shownViewRef.current = view;
  const moving = dragging || tweening;
  const settled = useSettledAfter(moving);

  const detailed = useSourceFeatures(settled && view.k >= DETAIL_ZOOM ? 'worldDetailed' : null);
  const allFeatures = (settled ? (detailed ?? standard) : (coarse ?? standard)) ?? [];
  const features = useMemo(() => (view.k > 1.5 ? selectFeaturesInGlobeView(allFeatures, view) : allFeatures), [allFeatures, view]);
  const selectableSet = useMemo(() => (selectable ? new Set(selectable) : null), [selectable]);
  const projection = useMemo(() => createGlobeProjection(view, settled ? 0.4 : 2), [view, settled]);
  const path = useMemo(() => geoPath(projection), [projection]);
  const loaded = !!standard;

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    if (interactive) {
      ownViewRef.current = initial;
      setOwnView(initial);
      onViewChangeRef.current?.({ k: initial.k, x: initial.rotate[0], y: initial.rotate[1] });
    }
    let last = zoomIdentity;
    let frame = 0;
    // d3 only reports gestures here; zoom is applied relative to the shown view and clamped by hand.
    const behavior = zoom<SVGSVGElement, unknown>()
      .scaleExtent([1e-6, 1e6])
      .on('zoom', (event) => {
        const t = event.transform;
        if (!event.sourceEvent) {
          last = t;
          return;
        }
        const prev = interactive ? ownViewRef.current : (manualViewRef.current ?? shownViewRef.current);
        let next: GlobeView;
        if (t.k !== last.k) next = { ...prev, k: Math.min(MAX_GLOBE_ZOOM, Math.max(1, (prev.k * t.k) / last.k)) };
        else {
          const degreesPerUnit = 180 / Math.PI / (GLOBE_RADIUS * prev.k);
          next = { k: prev.k, rotate: [prev.rotate[0] + (t.x - last.x) * degreesPerUnit, Math.max(-89, Math.min(89, prev.rotate[1] - (t.y - last.y) * degreesPerUnit))] };
        }
        last = t;
        if (interactive) ownViewRef.current = next;
        else manualViewRef.current = next;
        setDragging(true);
        frame ||= requestAnimationFrame(() => {
          frame = 0;
          if (interactive) setOwnView(ownViewRef.current);
          else setManualView(manualViewRef.current);
        });
        if (interactive) onViewChangeRef.current?.({ k: next.k, x: next.rotate[0], y: next.rotate[1] });
      })
      .on('end', () => setDragging(false));
    select(svg).call(behavior).on('dblclick.zoom', null);
    return () => {
      cancelAnimationFrame(frame);
      select(svg).on('.zoom', null);
    };
  }, [initial, interactive, loaded]);

  const smallTargets = useMemo(() => {
    if (!standard || pinned) return [];
    const center: [number, number] = [-view.rotate[0], -view.rotate[1]];
    const areaPerSteradian = (GLOBE_RADIUS * view.k) ** 2;
    return standard
      .filter((f) => (!selectableSet || selectableSet.has(f.id)) && measureFeatureReach(f).area * areaPerSteradian < SMALL_AREA)
      .map((f) => ({ id: f.id, lnglat: measureFeatureReach(f).centroid }))
      .filter((t) => geoDistance(t.lnglat, center) < Math.PI / 2 - 0.05)
      .flatMap((t) => {
        const point = projection(t.lnglat);
        return point ? [{ id: t.id, center: point as [number, number] }] : [];
      });
  }, [standard, selectableSet, view, projection, !pinned]);
  const highlighted = useHighlightedFeatures(features, fills, pulsing, outlined);
  const graticule = useMemo(() => geoGraticule10(), []);
  const tapGlobe = (event: MouseEvent<SVGSVGElement>) => {
    const point = findMapPoint(event);
    if (!point) return;
    const lnglat = onTapPoint && findGlobeLngLat(point, projection, view);
    if (lnglat) onTapPoint([lnglat[1], lnglat[0]]);
    if (!onTapRegion) return;
    const id = findGlobeRegionAtTap(point, projection, view, features, smallTargets);
    if (id && (!selectableSet || selectableSet.has(id))) onTapRegion(id);
  };

  if (!standard) return <div className={`flex aspect-[1000/760] items-center justify-center text-white/40 ${className}`}>{translateUiText("Loading map…")}</div>;
  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${MAP_WIDTH} ${GLOBE_HEIGHT}`}
      className={`map-canvas block w-full touch-none cursor-grab select-none active:cursor-grabbing ${className}`}
      onClick={interactive ? tapGlobe : undefined}
    >
      <path d={path({ type: 'Sphere' }) ?? ''} fill={MAP_COLORS.ocean} />
      <path d={path(graticule) ?? ''} fill="none" stroke={MAP_COLORS.graticule} strokeWidth={1} pointerEvents="none" />
      {/* Countries are re-created while dragging; a removed touch target stalls the gesture on phones, so only the sphere takes touches. */}
      <g stroke={MAP_COLORS.border} strokeWidth={0.6} strokeLinejoin="round" pointerEvents="none">
        <CountryPaths path={path} features={features} selectable={selectableSet} />
        <MapHighlights path={path} features={highlighted} smallTargets={smallTargets} fills={fills} pulsing={pulsing} outlined={outlined} />
      </g>
      {pinned && <PinLayer path={path} projection={projection} view={view} pinned={pinned} />}
    </svg>
  );
}

/** Finds the map id at a point: a small-area dot when inside it, then the area itself, then a dot close by. */
function findFlatRegionAt(point: [number, number], k: number, map: RegionMap, smallTargets: SmallTarget[]): string | null {
  const [nearest] = smallTargets.map((t) => ({ id: t.id, distance: Math.hypot(t.center[0] - point[0], t.center[1] - point[1]) * k })).sort((a, b) => a.distance - b.distance);
  if (nearest && nearest.distance <= SMALL_TARGET_RADIUS) return nearest.id;
  const lnglat = map.projection.invert?.(point);
  const inside = lnglat && map.features.find((f) => geoContains(f.geometry, lnglat));
  if (inside) return inside.id;
  return nearest && nearest.distance <= SMALL_TARGET_RADIUS * 2 ? nearest.id : null;
}

/** The USA states map; flat because Alaska and Hawaii are drawn as insets. */
function FlatMap({ region, fills = {}, selectable, pulsing = [], outlined = null, interactive = false, viewport = null, onViewChange, onTapRegion, className = '' }: MapCanvasProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const onViewChangeRef = useRef(onViewChange);
  onViewChangeRef.current = onViewChange;
  const map = useRegionMap(region);
  const [ownView, setOwnView] = useState<MapTransform | null>(null);
  const selectableSet = useMemo(() => (selectable ? new Set(selectable) : null), [selectable]);
  const path = useMemo(() => (map ? geoPath(map.projection) : null), [map]);
  const wholeMap: MapTransform = { k: 1, x: MAP_WIDTH / 2, y: (map?.height ?? 0) / 2 };
  // An answer being pointed out may lie outside the part the player had zoomed to.
  const view = (interactive ? ownView : pulsing.length > 0 ? null : viewport) ?? wholeMap;

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !map || !interactive) return;
    const size: [[number, number], [number, number]] = [
      [0, 0],
      [MAP_WIDTH, map.height],
    ];
    const show = (t: ZoomTransform) => {
      const [x, y] = t.invert([MAP_WIDTH / 2, map.height / 2]);
      setOwnView({ k: t.k, x, y });
      onViewChangeRef.current?.({ k: t.k, x, y });
    };
    const behavior = zoom<SVGSVGElement, unknown>()
      .extent(size)
      .translateExtent(size)
      .scaleExtent([1, MAX_FLAT_ZOOM])
      .on('zoom', (event) => show(event.transform));
    select(svg).call(behavior).call(behavior.transform, zoomIdentity).on('dblclick.zoom', null);
    return () => {
      select(svg).on('.zoom', null);
    };
  }, [map, interactive]);

  const smallTargets = useMemo(() => {
    if (!map || !path) return [];
    return map.features
      .filter((f) => (!selectableSet || selectableSet.has(f.id)) && path.area(f.geometry) * view.k ** 2 < SMALL_AREA)
      .map((f) => ({ id: f.id, center: path.centroid(f.geometry) }))
      .filter((t) => Number.isFinite(t.center[0]));
  }, [map, path, selectableSet, view.k]);
  const highlighted = useHighlightedFeatures(map?.features ?? [], fills, pulsing, outlined);

  if (!map || !path) return <div className={`flex aspect-[2/1] items-center justify-center text-white/40 ${className}`}>{translateUiText("Loading map…")}</div>;
  const left = MAP_WIDTH / 2 - view.x * view.k;
  const top = map.height / 2 - view.y * view.k;
  const tapMap = (event: MouseEvent<SVGSVGElement>) => {
    const point = findMapPoint(event);
    if (!point) return;
    const id = findFlatRegionAt([(point.x - left) / view.k, (point.y - top) / view.k], view.k, map, smallTargets);
    if (id && onTapRegion && (!selectableSet || selectableSet.has(id))) onTapRegion(id);
  };
  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${MAP_WIDTH} ${map.height}`}
      className={`map-canvas block w-full select-none ${interactive ? 'touch-none cursor-grab active:cursor-grabbing' : ''} ${className}`}
      onClick={interactive ? tapMap : undefined}
    >
      {/* A removed touch target stalls the gesture on phones, so only this unchanging area takes touches. */}
      <rect x={-MAP_WIDTH} y={-MAP_WIDTH * 2} width={MAP_WIDTH * 3} height={MAP_WIDTH * 5} fill="transparent" />
      <g
        stroke={MAP_COLORS.border}
        strokeWidth={0.8}
        strokeLinejoin="round"
        pointerEvents="none"
        style={{ transform: `translate(${left}px, ${top}px) scale(${view.k})`, transition: interactive ? undefined : `transform ${TWEEN_MS}ms ease-out` }}
      >
        <CountryPaths path={path} features={map.features} selectable={selectableSet} />
        <MapHighlights path={path} features={highlighted} smallTargets={smallTargets} targetRadius={SMALL_TARGET_RADIUS / view.k} fills={fills} pulsing={pulsing} outlined={outlined} />
      </g>
    </svg>
  );
}

const MARK_COLORS = { wrong: '#ff8a6b', mine: '#e5606b' };

/** Turns round marks into map fills: found places in the finder's colour, misses in red, the answer pulsing. */
export function describeMapMarks(marks: MapMark[], players: Pick<Player, 'id' | 'color'>[]): { fills: Record<string, string>; pulsing: string[] } {
  const fills: Record<string, string> = {};
  const pulsing: string[] = [];
  for (const mark of marks) {
    if (mark.state === 'answer') pulsing.push(mark.id);
    else if (mark.state === 'correct') fills[mark.id] = players.find((p) => p.id === mark.playerId)?.color ?? MAP_COLORS.correct;
    else fills[mark.id] = MARK_COLORS[mark.state];
  }
  return { fills, pulsing };
}

export function CountryShape({ code, size = 260, className = '' }: { code: string; size?: number; className?: string }) {
  const shapePath = useCountryShapePath(code, size);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} className={className}>
      {shapePath && <path d={shapePath} fill={MAP_COLORS.correct} stroke="#1c2128" strokeWidth={1} strokeLinejoin="round" />}
    </svg>
  );
}

