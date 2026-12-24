import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useRef, useState } from 'react';
import type { MapRegionId } from '../../shared/types';
import { getRegionBounds } from '../map';

// Vite pre-bundles maplibre, which breaks its default worker path; without workers tiles never load past low zoom.
maplibregl.setWorkerUrl(maplibreWorkerUrl);

/** OpenFreeMap vector tiles; labels are hidden so the map gives nothing away. */
const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const LINE_SOURCE = 'guess-lines';
const AREA_SOURCE = 'target-area';
const REVEAL_MAX_ZOOM = 9;
const EARTH_RADIUS_KM = 6371;
const TILE_SIZE = 512;
const WORLD_CENTER: [number, number] = [10, 20];
const CREDIT_MS = 5_000;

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

/** The zoom where the whole globe just fits, given maplibre's camera (1.5 map heights away from the surface). */
function findGlobeFitZoom(map: maplibregl.Map, lat: number): number {
  const { clientWidth, clientHeight } = map.getContainer();
  const distance = 1.5 * clientHeight;
  const edge = Math.sin(Math.atan((0.48 * Math.min(clientWidth, clientHeight)) / distance));
  const radius = (edge * distance) / (1 - edge);
  return Math.log2((2 * Math.PI * radius * Math.cos((lat * Math.PI) / 180)) / TILE_SIZE);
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

/** A real map with roads, water and terrain colours but no names, on a globe. */
export function RoadMap({ region, pins, target, targetRadiusKm = 0, interactive = false, onTapPoint, className = '' }: RoadMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [ready, setReady] = useState(false);
  const onTapPointRef = useRef(onTapPoint);
  onTapPointRef.current = onTapPoint;

  useEffect(() => {
    const map = new maplibregl.Map({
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
    if (interactive) map.touchZoomRotate.disableRotation();
    map.on('style.load', () => {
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
    const markers = pins.map((pin) => new maplibregl.Marker({ element: createDotElement(pin.color, 20) }).setLngLat([pin.latlng[1], pin.latlng[0]]).addTo(map));
    if (target) markers.push(new maplibregl.Marker({ element: createDotElement('#f6d37a', 26, 'map-pulse') }).setLngLat([target[1], target[0]]).addTo(map));
    const lines = target ? pins.map((pin) => ({ type: 'Feature' as const, properties: { color: pin.color }, geometry: { type: 'LineString' as const, coordinates: [[pin.latlng[1], pin.latlng[0]], [target[1], target[0]]] } })) : [];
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
    const bounds = new maplibregl.LngLatBounds([target[1], target[0]], [target[1], target[0]]);
    for (const pin of pins) bounds.extend([pin.latlng[1], pin.latlng[0]]);
    if (targetRadiusKm > 0) for (const point of createCircleRing(target, targetRadiusKm)) bounds.extend(point);
    map.fitBounds(bounds, { padding: 60, maxZoom: REVEAL_MAX_ZOOM, duration: 1200 });
  }, [targetKey, ready]);

  return <div ref={containerRef} className={`overflow-hidden ${className}`} />;
}
