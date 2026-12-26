import { geoArea, geoBounds, geoCentroid, geoConicConformal, geoDistance, geoNaturalEarth1, geoOrthographic, geoTransverseMercator, geoAlbersUsa, geoMercator, geoPath, type GeoPermissibleObjects, type GeoProjection } from 'd3-geo';
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import { useEffect, useState } from 'react';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import mapIds from '../content/mapIds.json';
import type { MapRegionId } from '../shared/types';

export const MAP_WIDTH = 1000;

export interface MapFeature {
  id: string;
  geometry: Polygon | MultiPolygon;
}

export type Source = 'world' | 'worldCoarse' | 'worldDetailed' | 'usa';

const SOURCE_URLS: Record<Source, string> = {
  world: '/maps/world/countries-50m.json',
  worldCoarse: '/maps/world/countries-110m.json',
  worldDetailed: '/maps/world/countries-10m.json',
  usa: '/maps/usa/states-10m.json',
};

interface RegionConfig {
  source: Source;
  createProjection: () => GeoProjection;
  /** [west, south, east, north]; the map is fitted to this box. Omitted for regions fitted to their own features. */
  bounds?: [number, number, number, number];
}

const REGIONS: Record<MapRegionId, RegionConfig> = {
  world: { source: 'world', createProjection: () => geoNaturalEarth1(), bounds: [-168, -56, 190, 80] },
  europe: { source: 'world', createProjection: () => geoConicConformal().rotate([-15, 0]).parallels([40, 65]), bounds: [-24, 34, 42, 71] },
  africa: { source: 'world', createProjection: () => geoMercator(), bounds: [-19, -35, 52, 38] },
  asia: { source: 'world', createProjection: () => geoMercator(), bounds: [26, -11, 148, 55] },
  americas: { source: 'world', createProjection: () => geoNaturalEarth1().rotate([90, 0]), bounds: [-168, -56, -30, 72] },
  norway: { source: 'world', createProjection: () => geoTransverseMercator().rotate([-15, -65]), bounds: [3, 57.7, 31.5, 71.3] },
  usa: { source: 'usa', createProjection: () => geoAlbersUsa() },
};

const MAP_ID_BY_NUMERIC = mapIds as Record<string, string>;
const NAMED_MAP_IDS: Record<string, string> = { Kosovo: 'xk' };

const featureCache = new Map<Source, Promise<MapFeature[]>>();

/** Reverses polygons wound the wrong way, which d3 would otherwise draw as covering the whole globe. */
function rewindInvertedPolygons(geometry: Polygon | MultiPolygon): Polygon | MultiPolygon {
  const rewind = (rings: Polygon['coordinates']) =>
    geoArea({ type: 'Polygon', coordinates: rings }) > 2 * Math.PI ? rings.map((ring) => [...ring].reverse()) : rings;
  return geometry.type === 'Polygon'
    ? { type: 'Polygon', coordinates: rewind(geometry.coordinates) }
    : { type: 'MultiPolygon', coordinates: geometry.coordinates.map(rewind) };
}

const MAX_RETRY_MS = 5_000;

/** Keeps trying, so a dropped connection does not leave a screen without maps for the rest of the game. */
async function fetchTopology(url: string): Promise<Topology> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, attempt > 0 ? { cache: 'reload' } : undefined);
      if (response.ok) return (await response.json()) as Topology;
    } catch {
      // Offline or cut off partway.
    }
    await new Promise((resolve) => setTimeout(resolve, Math.min(MAX_RETRY_MS, 500 * 2 ** attempt)));
  }
}

export function loadFeatures(source: Source): Promise<MapFeature[]> {
  let promise = featureCache.get(source);
  if (!promise) {
    promise = fetchTopology(SOURCE_URLS[source]).then((topology) => {
      const objectName = source === 'usa' ? 'states' : 'countries';
      const collection = feature(topology, topology.objects[objectName] as GeometryCollection<{ name: string }>) as FeatureCollection<Polygon | MultiPolygon, { name: string }>;
      return collection.features.flatMap((f: Feature<Polygon | MultiPolygon, { name: string }>) => {
        const id = source === 'usa' ? f.properties.name : (MAP_ID_BY_NUMERIC[String(f.id)] ?? NAMED_MAP_IDS[f.properties.name]);
        return id && f.geometry ? [{ id, geometry: rewindInvertedPolygons(f.geometry) }] : [];
      });
    });
    featureCache.set(source, promise);
  }
  return promise;
}

/** Points along the edge of a lon/lat box, so curved projections fit the whole box. */
function sampleBoundsOutline([west, south, east, north]: [number, number, number, number]): GeoPermissibleObjects {
  const points: [number, number][] = [];
  for (let i = 0; i <= 10; i++) {
    const lng = west + ((east - west) * i) / 10;
    const lat = south + ((north - south) * i) / 10;
    points.push([lng, south], [lng, north], [west, lat], [east, lat]);
  }
  return { type: 'MultiPoint', coordinates: points };
}

export interface RegionMap {
  features: MapFeature[];
  projection: GeoProjection;
  height: number;
}

export const GLOBE_HEIGHT = 760;
export const GLOBE_RADIUS = 360;
/** A phone map is taller than it is wide and also shows what lies above and below the globe box. */
const TALLEST_VIEW = 1800;
const USA_BOUNDS: [number, number, number, number] = [-125, 24, -66, 50];

/** Every region except the USA is drawn on a globe. */
export function isGlobeRegion(region: MapRegionId): boolean {
  return region !== 'usa';
}

/** [west, south, east, north] of a region. */
export function getRegionBounds(region: MapRegionId): [number, number, number, number] {
  return REGIONS[region].bounds ?? USA_BOUNDS;
}

/** Zoom as a multiple of the whole-globe radius, and d3 rotation [lambda, phi] (the centre is [-lambda, -phi]). */
export interface GlobeView {
  k: number;
  rotate: [number, number];
}

export function createGlobeProjection(view: GlobeView, precision = 0.4): GeoProjection {
  return geoOrthographic()
    .scale(GLOBE_RADIUS * view.k)
    .translate([MAP_WIDTH / 2, GLOBE_HEIGHT / 2])
    .rotate(view.rotate)
    .clipAngle(90)
    .precision(precision);
}

/** The globe turned and zoomed so the region fills the view. */
export function getInitialGlobeView(region: MapRegionId): GlobeView {
  const bounds = getRegionBounds(region);
  const [west, south, east, north] = bounds;
  const rotate: [number, number] = [-(west + east) / 2, -(south + north) / 2];
  if (region === 'world') return { k: 1, rotate };
  const fitted = geoOrthographic()
    .rotate(rotate)
    .fitExtent(
      [
        [20, 20],
        [MAP_WIDTH - 20, GLOBE_HEIGHT - 20],
      ],
      sampleBoundsOutline(bounds),
    );
  return { k: Math.max(1, fitted.scale() / GLOBE_RADIUS), rotate };
}

/** The view centred on the given countries, at whole-globe zoom. */
export function getGlobeViewFocusedOn(features: MapFeature[]): GlobeView | null {
  if (features.length === 0) return null;
  const [lng, lat] = geoCentroid({ type: 'FeatureCollection', features: features.map((f) => ({ type: 'Feature', properties: {}, geometry: f.geometry })) });
  return Number.isFinite(lng) ? { k: 1, rotate: [-lng, -lat] } : null;
}

interface FeatureReach {
  centroid: [number, number];
  radius: number;
  /** Spherical area in steradians. */
  area: number;
}

const reachCache = new WeakMap<MapFeature, FeatureReach>();

/** Centre, area, and the angle (radians) to the farthest bounding-box corner of a feature. Cached per feature. */
export function measureFeatureReach(f: MapFeature): FeatureReach {
  let reach = reachCache.get(f);
  if (!reach) {
    const centroid = geoCentroid(f.geometry) as [number, number];
    const [[w, s], [e, n]] = geoBounds(f.geometry);
    const radius = w > e ? Math.PI : Math.max(...[[w, s], [w, n], [e, s], [e, n]].map((corner) => geoDistance(centroid, corner as [number, number])));
    reach = { centroid, radius, area: geoArea(f.geometry) };
    reachCache.set(f, reach);
  }
  return reach;
}

/** Drops features that cannot appear in the view, so zoomed-in detail stays fast. */
export function selectFeaturesInGlobeView(features: MapFeature[], view: GlobeView): MapFeature[] {
  const halfDiagonal = Math.hypot(MAP_WIDTH, TALLEST_VIEW) / 2;
  const visibleAngle = Math.asin(Math.min(1, halfDiagonal / (GLOBE_RADIUS * view.k)));
  const center: [number, number] = [-view.rotate[0], -view.rotate[1]];
  return features.filter((f) => {
    const { centroid, radius } = measureFeatureReach(f);
    return geoDistance(center, centroid) - radius < visibleAngle;
  });
}

/** Features of a map source, or null while loading or when no source is given. */
export function useSourceFeatures(source: Source | null): MapFeature[] | null {
  const [loaded, setLoaded] = useState<{ source: Source; features: MapFeature[] } | null>(null);
  useEffect(() => {
    if (!source) return;
    let cancelled = false;
    loadFeatures(source).then((features) => !cancelled && setLoaded({ source, features }));
    return () => {
      cancelled = true;
    };
  }, [source]);
  return loaded && loaded.source === source ? loaded.features : null;
}

function buildRegionMap(region: MapRegionId, features: MapFeature[]): RegionMap {
  const config = REGIONS[region];
  const outline: GeoPermissibleObjects = config.bounds
    ? sampleBoundsOutline(config.bounds)
    : { type: 'FeatureCollection', features: features.map((f) => ({ type: 'Feature', properties: {}, geometry: f.geometry })) };
  const projection = config.createProjection().fitWidth(MAP_WIDTH, outline);
  const [[, top], [, bottom]] = geoPath(projection).bounds(outline);
  projection.translate([projection.translate()[0], projection.translate()[1] - top]);
  return { features, projection, height: Math.ceil(bottom - top) };
}

export function useRegionMap(region: MapRegionId): RegionMap | null {
  const [map, setMap] = useState<RegionMap | null>(null);
  useEffect(() => {
    let cancelled = false;
    setMap(null);
    loadFeatures(REGIONS[region].source).then((features) => {
      if (!cancelled) setMap(buildRegionMap(region, features));
    });
    return () => {
      cancelled = true;
    };
  }, [region]);
  return map;
}

const SHAPE_NEARBY_RADIANS = 1500 / 6371;
const SHAPE_LARGE_SHARE = 0.3;

/** The main body of a country: drops far-off territories such as Alaska or French Guiana unless they are large. */
function trimToMainland(geometry: Polygon | MultiPolygon): Polygon | MultiPolygon {
  if (geometry.type === 'Polygon') return geometry;
  const parts = geometry.coordinates.map((coordinates) => {
    const polygon: Polygon = { type: 'Polygon', coordinates };
    return { coordinates, area: geoArea(polygon), centroid: geoCentroid(polygon) };
  });
  const largest = parts.reduce((a, b) => (b.area > a.area ? b : a));
  const kept = parts.filter((p) => geoDistance(p.centroid, largest.centroid) < SHAPE_NEARBY_RADIANS || p.area > largest.area * SHAPE_LARGE_SHARE);
  return { type: 'MultiPolygon', coordinates: kept.map((p) => p.coordinates) };
}

/** SVG path of a country outline fitted into a size x size box, or null while loading. */
export function useCountryShapePath(code: string, size: number): string | null {
  const [path, setPath] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    setPath(null);
    loadFeatures('worldDetailed').then((features) => {
      const found = features.find((f) => f.id === code);
      if (cancelled || !found) return;
      const geometry = trimToMainland(found.geometry);
      const [lng, lat] = geoCentroid(geometry);
      const projection = geoConicConformal()
        .rotate([-lng, 0])
        .parallels([lat - 5, lat + 5])
        .fitSize([size, size], geometry);
      setPath(geoPath(projection)(geometry));
    });
    return () => {
      cancelled = true;
    };
  }, [code, size]);
  return path;
}
