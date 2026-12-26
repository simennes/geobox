import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { geoDistance, geoInterpolate } from 'd3-geo';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useRef, useState } from 'react';
import { translateUiText } from '../i18n';
import type { MapRegionId } from '../../shared/types';
import { getRegionBounds, GLOBE_HEIGHT, GLOBE_RADIUS } from '../map';
import { MapCanvas, MAX_GLOBE_ZOOM, type MapTransform } from './MapCanvas';

// Vite pre-bundles maplibre, which breaks its default worker path; without workers tiles never load past low zoom.
maplibregl.setWorkerUrl(maplibreWorkerUrl);

/** OpenFreeMap vector tiles; labels are hidden so the map gives nothing away. */
const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const LINE_SOURCE = 'guess-lines';
const AREA_SOURCE = 'target-area';
const REVEAL_MS = 1500;
/** Least distance shown around the answer, so the place is recognisable. */
const REVEAL_MIN_KM = 120;
const REVEAL_MIN_KM_NORWAY = 60;
/** Our own globe only has coastlines and borders, so it needs more around the answer. */
const REVEAL_MIN_KM_SIMPLE = 600;
/** Beyond this angle from the answer a pin is close to the edge of the globe or behind it. */
const REVEAL_MAX_ANGLE = (65 * Math.PI) / 180;
const EARTH_RADIUS_KM = 6371;
const TILE_SIZE = 512;
const WORLD_CENTER: [number, number] = [10, 20];
const CREDIT_MS = 5_000;
const STYLE_RETRY_MS = 1_000;
/** How long the detailed map may take to show anything before our own globe replaces it. */
const DETAILED_MAP_PATIENCE_MS = 7_000;

export interface MapPinMarker {
  latlng: [number, number];
  color: string;
  key: string;
}

interface RoadMapProps {
  region: MapRegionId;
  pins: MapPinMarker[];
  /** The right answer, shown with lines from every pin. */
  target: [number, number] | null;
  /** Pins inside this distance of the target count as spot on. */
  targetRadiusKm?: number;
  interactive?: boolean;
  onTapPoint?: (latlng: [number, number]) => void;
  className?: string;
}

function hideLabelLayers(map: maplibregl.Map): void {
  for (const layer of map.getStyle().layers) {
    if (layer.type === 'symbol') map.setLayoutProperty(layer.id, 'visibility', 'none');
  }
}

/** Maplibre's camera sits this many map heights away from the surface. */
const CAMERA_HEIGHTS = 1.5;

const convertGlobeRadiusToZoom = (radius: number, lat: number) => Math.log2((2 * Math.PI * radius * Math.cos((lat * Math.PI) / 180)) / TILE_SIZE);

/** The zoom where the whole globe just fits. */
function findGlobeFitZoom(map: maplibregl.Map, lat: number): number {
  const { clientWidth, clientHeight } = map.getContainer();
  const distance = CAMERA_HEIGHTS * clientHeight;
  const edge = Math.sin(Math.atan((0.48 * Math.min(clientWidth, clientHeight)) / distance));
  return convertGlobeRadiusToZoom((edge * distance) / (1 - edge), lat);
}

/** The zoom where everything within `km` of the centre fits. */
function findZoomAround(map: maplibregl.Map, lat: number, km: number): number {
  const wholeGlobe = findGlobeFitZoom(map, lat);
  const angle = km / EARTH_RADIUS_KM;
  if (angle > REVEAL_MAX_ANGLE) return wholeGlobe;
  const { clientWidth, clientHeight } = map.getContainer();
  const distance = CAMERA_HEIGHTS * clientHeight;
  const reach = 0.42 * Math.min(clientWidth, clientHeight);
  const radius = (reach * distance) / (distance * Math.sin(angle) - reach * (1 - Math.cos(angle)));
  return Math.max(wholeGlobe, convertGlobeRadiusToZoom(radius, lat));
}

const toLngLat = ([lat, lng]: [number, number]): [number, number] => [lng, lat];

/** Shortest line from the target to a pin, with longitudes that run on past the date line instead of jumping. */
function createGreatCircle(target: [number, number], pin: [number, number]): [number, number][] {
  const interpolate = geoInterpolate(toLngLat(target), toLngLat(pin));
  let previous = target[1];
  return Array.from({ length: 65 }, (_, i) => {
    const [lng, lat] = interpolate(i / 64);
    previous = lng + 360 * Math.round((previous - lng) / 360);
    return [previous, lat];
  });
}

/** Distance from the answer to show: the closest half of the pins, or all of them when the rest are not much farther away. */
function findRevealReachKm(region: MapRegionId, target: [number, number], targetRadiusKm: number, pins: MapPinMarker[]): number {
  const distances = pins.map((pin) => geoDistance(toLngLat(target), toLngLat(pin.latlng)) * EARTH_RADIUS_KM).sort((a, b) => a - b);
  const half = distances[Math.ceil(distances.length / 2) - 1] ?? 0;
  const near = Math.max(half, targetRadiusKm * 1.3, region === 'norway' ? REVEAL_MIN_KM_NORWAY : REVEAL_MIN_KM);
  const farthest = distances[distances.length - 1] ?? 0;
  return farthest <= near * 2 ? Math.max(near, farthest) : near;
}

function showAnswer(map: maplibregl.Map, region: MapRegionId, target: [number, number], targetRadiusKm: number, pins: MapPinMarker[]): void {
  const reach = findRevealReachKm(region, target, targetRadiusKm, pins);
  map.easeTo({ center: toLngLat(target), zoom: findZoomAround(map, target[0], reach), duration: REVEAL_MS });
}

/** Shrinks the map credit to its (i) button, which OpenStreetMap allows after five seconds. */
function collapseCredit(map: maplibregl.Map): void {
  const credit = map.getContainer().querySelector('.maplibregl-ctrl-attrib');
  credit?.classList.remove('maplibregl-compact-show');
  credit?.removeAttribute('open');
}

function showRegion(map: maplibregl.Map, region: MapRegionId, animate: boolean): void {
  if (region === 'world') {
    map.easeTo({ center: WORLD_CENTER, zoom: findGlobeFitZoom(map, WORLD_CENTER[1]), duration: animate ? 800 : 0 });
    return;
  }
  const [west, south, east, north] = getRegionBounds(region);
  map.fitBounds(
    [
      [west, south],
      [east, north],
    ],
    { padding: 8, animate },
  );
}

function createDotElement(color: string, size: number, className = ''): HTMLDivElement {
  const el = document.createElement('div');
  el.className = className;
  Object.assign(el.style, {
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: '9999px',
    background: color,
    border: '3px solid #1c2128',
    boxShadow: '0 2px 6px rgba(0,0,0,.35)',
  });
  return el;
}

/** Ring of [lng, lat] points at a fixed distance from the centre. */
function createCircleRing([lat, lng]: [number, number], radiusKm: number): [number, number][] {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const angular = radiusKm / EARTH_RADIUS_KM;
  return Array.from({ length: 65 }, (_, i) => {
    const bearing = (i / 64) * 2 * Math.PI;
    const lat2 = Math.asin(Math.sin(toRad(lat)) * Math.cos(angular) + Math.cos(toRad(lat)) * Math.sin(angular) * Math.cos(bearing));
    const lng2 = toRad(lng) + Math.atan2(Math.sin(bearing) * Math.sin(angular) * Math.cos(toRad(lat)), Math.cos(angular) - Math.sin(toRad(lat)) * Math.sin(lat2));
    return [toDeg(lng2), toDeg(lat2)];
  });
}

/** A detailed map on a globe, or our own simpler globe when the browser has no 3D graphics or the map service does not answer. */
export function RoadMap(props: RoadMapProps) {
  const [failure, setFailure] = useState<MapFailure | null>(null);
  return failure ? <SimpleGlobe {...props} failure={failure} /> : <DetailedGlobe {...props} onFail={setFailure} />;
}

type MapFailure = 'noGraphics' | 'noMap';

function SimpleGlobe({ region, pins, target, targetRadiusKm = 0, onTapPoint, failure, className = '' }: RoadMapProps & { failure: MapFailure }) {
  let answerView: MapTransform | null = null;
  if (target) {
    const reachKm = Math.max(REVEAL_MIN_KM_SIMPLE, findRevealReachKm(region, target, targetRadiusKm, pins));
    const angle = Math.min(REVEAL_MAX_ANGLE, reachKm / EARTH_RADIUS_KM);
    const k = (0.42 * GLOBE_HEIGHT) / (GLOBE_RADIUS * Math.sin(angle));
    answerView = { k: Math.min(MAX_GLOBE_ZOOM, Math.max(1, k)), x: -target[1], y: -target[0] };
  }
  return (
    <div className={`relative ${className}`}>
      <MapCanvas region={region} pinned={{ pins, target, targetRadiusKm }} interactive={!!onTapPoint && !target} viewport={answerView} onTapPoint={onTapPoint} className="absolute inset-0 h-full" />
      <p role="status" className="pointer-events-none absolute inset-x-2 bottom-2 mx-auto w-fit rounded-lg bg-black/70 px-3 py-1 text-center text-sm text-amber">
        {translateUiText(failure === 'noGraphics' ? 'Simple map: this browser has 3D graphics turned off' : 'Simple map: the detailed map could not load')}
      </p>
    </div>
  );
}

/** A real map with roads, water and terrain colours but no names. */
function DetailedGlobe({ region, pins, target, targetRadiusKm = 0, interactive = false, onTapPoint, onFail, className = '' }: RoadMapProps & { onFail: (failure: MapFailure) => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [ready, setReady] = useState(false);
  const onTapPointRef = useRef(onTapPoint);
  onTapPointRef.current = onTapPoint;
  const onFailRef = useRef(onFail);
  onFailRef.current = onFail;

  useEffect(() => {
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current!,
        style: STYLE_URL,
        interactive,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        attributionControl: { compact: true },
        center: WORLD_CENTER,
        zoom: 0.6,
      });
    } catch (error) {
      console.error(error);
      onFailRef.current('noGraphics');
      return;
    }
    const failLater = (failure: MapFailure) => setTimeout(() => onFailRef.current(failure), DETAILED_MAP_PATIENCE_MS);
    let failTimer = failLater('noMap');
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let styled = false;
    map.on('error', ({ error }) => {
      console.error(error);
      if (styled) return;
      clearTimeout(retryTimer);
      retryTimer = setTimeout(() => map.setStyle(STYLE_URL), STYLE_RETRY_MS);
    });
    map.on('sourcedata', (event) => {
      const isOwnLayer = event.sourceId === LINE_SOURCE || event.sourceId === AREA_SOURCE;
      if (event.tile?.state === 'loaded' && !isOwnLayer) clearTimeout(failTimer);
    });
    map.on('webglcontextlost', () => {
      clearTimeout(failTimer);
      failTimer = failLater('noGraphics');
    });
    map.on('webglcontextrestored', () => clearTimeout(failTimer));
    if (interactive) map.touchZoomRotate.disableRotation();
    map.on('style.load', () => {
      styled = true;
      hideLabelLayers(map);
      map.setProjection({ type: 'globe' });
      map.addSource(AREA_SOURCE, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: AREA_SOURCE, type: 'fill', source: AREA_SOURCE, paint: { 'fill-color': '#f6d37a', 'fill-opacity': 0.25, 'fill-outline-color': '#f6d37a' } });
      map.addSource(LINE_SOURCE, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: LINE_SOURCE, type: 'line', source: LINE_SOURCE, paint: { 'line-color': ['get', 'color'], 'line-width': 2.5, 'line-dasharray': [2, 1.5] } });
      showRegion(map, region, false);
      setReady(true);
    });
    map.on('click', (event) => onTapPointRef.current?.([event.lngLat.lat, event.lngLat.lng]));
    mapRef.current = map;
    const creditTimer = setTimeout(() => collapseCredit(map), CREDIT_MS);
    return () => {
      clearTimeout(creditTimer);
      clearTimeout(failTimer);
      clearTimeout(retryTimer);
      map.remove();
      mapRef.current = null;
      setReady(false);
    };
  }, [region, interactive]);

  const pinsKey = JSON.stringify(pins);
  const targetKey = JSON.stringify(target);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const markers = pins.map((pin) => new maplibregl.Marker({ element: createDotElement(pin.color, 20), opacityWhenCovered: '0' }).setLngLat([pin.latlng[1], pin.latlng[0]]).addTo(map));
    if (target) markers.push(new maplibregl.Marker({ element: createDotElement('#f6d37a', 26, 'map-pulse') }).setLngLat([target[1], target[0]]).addTo(map));
    const lines = target ? pins.map((pin) => ({ type: 'Feature' as const, properties: { color: pin.color }, geometry: { type: 'LineString' as const, coordinates: createGreatCircle(target, pin.latlng) } })) : [];
    (map.getSource(LINE_SOURCE) as maplibregl.GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: lines });
    const areas =
      target && targetRadiusKm > 0
        ? [{ type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [createCircleRing(target, targetRadiusKm)] } }]
        : [];
    (map.getSource(AREA_SOURCE) as maplibregl.GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: areas });
    return () => markers.forEach((marker) => marker.remove());
  }, [pinsKey, targetKey, targetRadiusKm, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (!target) return showRegion(map, region, true);
    showAnswer(map, region, target, targetRadiusKm, pins);
  }, [targetKey, ready]);

  return <div ref={containerRef} className={`overflow-hidden ${className}`} />;
}
