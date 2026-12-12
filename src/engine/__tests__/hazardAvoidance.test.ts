import { describe, expect, it, vi } from 'vitest';
import { SYNTHETIC_ROAD_GRAPH } from '../../data/syntheticData';
import {
  buildHazardAvoidanceZones,
  createCircularPolygon,
  ringSignedArea,
} from '../hazardAvoidance';
import {
  partitionValidatedRoutes,
  validateRouteGeometry,
} from '../routeValidator';
import {
  buildOrsRoutingRequest,
  fetchRealRoadRoute,
  parseOrsGeoJsonResponse,
} from '../../services/orsRoutingService';
import type { HazardReport, RouteAlternative } from '../../types';

function makeHazard(overrides: Partial<HazardReport>): HazardReport {
  return {
    id: 'h-test',
    title: 'PB Road Waterlogging',
    type: 'flash_flood',
    severity: 'high',
    status: 'verified',
    lat: 15.3724,
    lng: 75.11875,
    affectedEdgeIds: ['e3'],
    snapDistanceMeters: 8,
    description: 'Deep water across PB Road',
    reportedBy: 'Tester',
    reportedAt: '2026-12-12T10:00:00Z',
    isSimulated: true,
    ...overrides,
  };
}

function makeRoute(
  id: string,
  coords: Array<[number, number]>,
  distance = 2500,
): RouteAlternative {
  return {
    id,
    index: 0,
    label: 'Test Route',
    geometry: {
      type: 'LineString',
      coordinates: coords,
    },
    latLngs: coords.map(([lng, lat]) => [lat, lng]),
    distanceMeters: distance,
    durationSeconds: 300,
    instructions: [
      {
        distance,
        duration: 300,
        type: 0,
        instruction: 'Drive along route',
        name: 'Test Road',
        way_points: [0, coords.length - 1],
      },
    ],
    roadNames: ['Test Road'],
  };
}

describe('Hazard avoidance polygon generation', () => {
  it('ignores pending and rejected hazards completely', () => {
    const hazards = [
      makeHazard({ id: 'h-pend', status: 'pending', severity: 'critical' }),
      makeHazard({ id: 'h-rej', status: 'rejected', severity: 'high' }),
    ];

    const res = buildHazardAvoidanceZones(hazards, [], SYNTHETIC_ROAD_GRAPH);
    expect(res.zones).toHaveLength(0);
    expect(res.avoidPolygons).toBeNull();
    expect(res.avoidanceKey).toBe('');
  });

  it('generates valid clockwise closed GeoJSON Polygons for confirmed waterlogging hazards', () => {
    const hazards = [
      makeHazard({ id: 'h-ver', status: 'verified', severity: 'high' }),
    ];

    const res = buildHazardAvoidanceZones(hazards, [], SYNTHETIC_ROAD_GRAPH);
    expect(res.zones).toHaveLength(1);
    expect(res.avoidPolygons?.type).toBe('Polygon');

    const ring = res.zones[0].polygon.coordinates[0];
    expect(ring.length).toBeGreaterThanOrEqual(4);
    expect(ring[0]).toEqual(ring[ring.length - 1]); // closed exterior ring
    expect(ringSignedArea(ring)).toBeGreaterThan(0); // clockwise winding in [lng, lat]
  });

  it('includes confirmed manual road closures and combines multiple zones into MultiPolygon', () => {
    const hazards = [
      makeHazard({ id: 'h-1', status: 'verified', severity: 'medium' }),
    ];

    const res = buildHazardAvoidanceZones(
      hazards,
      ['e18'],
      SYNTHETIC_ROAD_GRAPH,
    );

    expect(res.zones).toHaveLength(2);
    expect(res.avoidPolygons?.type).toBe('MultiPolygon');
    expect(res.zones.some((z) => z.sourceType === 'manual_closure' && z.sourceId === 'e18')).toBe(
      true,
    );
  });

  it('produces valid circular GeoJSON polygons for standalone coordinates', () => {
    const poly = createCircularPolygon({ lat: 15.3647, lng: 75.124 }, 90);
    const ring = poly.coordinates[0];
    expect(ring.length).toBeGreaterThanOrEqual(4);
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    expect(ringSignedArea(ring)).toBeGreaterThan(0);
  });
});

describe('Route geometry validation against confirmed hazard zones', () => {
  it('rejects routes whose LineString intersects a confirmed flood polygon even if endpoints are outside', () => {
    const hazard = makeHazard({
      id: 'h-mid',
      status: 'verified',
      severity: 'high',
      lat: 15.3724,
      lng: 75.11875,
      affectedEdgeIds: ['e3'],
    });
    const { zones } = buildHazardAvoidanceZones([hazard], [], SYNTHETIC_ROAD_GRAPH);

    // Straight chord crossing right through (75.11875, 15.3724) with no interior vertices
    const intersectingRoute = makeRoute('r-bad', [
      [75.1155, 15.3755],
      [75.122, 15.3693],
    ]);

    const validation = validateRouteGeometry(intersectingRoute, zones, 15);
    expect(validation.isValid).toBe(false);
    expect(validation.intersectedZoneIds).toContain('avoid-haz-h-mid');
    expect(validation.minDistanceMeters).toBe(0);
  });

  it('accepts alternative routes that detour safely around confirmed hazard polygons', () => {
    const hazard = makeHazard({
      id: 'h-pb',
      status: 'verified',
      severity: 'high',
      lat: 15.3724,
      lng: 75.11875,
      affectedEdgeIds: ['e3'],
    });
    const { zones } = buildHazardAvoidanceZones([hazard], [], SYNTHETIC_ROAD_GRAPH);

    // Detour going south via Tolankere (15.3585, 75.1055) -> Vidyanagar -> KLE
    const detourRoute = makeRoute('r-detour', [
      [75.1155, 15.3755],
      [75.1055, 15.3585],
      [75.127, 15.3635],
      [75.122, 15.3693],
    ]);

    const validation = validateRouteGeometry(detourRoute, zones, 15);
    expect(validation.isValid).toBe(true);
    expect(validation.intersectedZoneIds).toHaveLength(0);
    expect(validation.minDistanceMeters).toBeGreaterThan(100);
  });

  it('filters out blocked routes and promotes safe alternative when ORS returns both', () => {
    const hazard = makeHazard({
      id: 'h-pb',
      status: 'verified',
      severity: 'critical',
      lat: 15.3724,
      lng: 75.11875,
      affectedEdgeIds: ['e3'],
    });
    const { zones, avoidPolygons } = buildHazardAvoidanceZones(
      [hazard],
      [],
      SYNTHETIC_ROAD_GRAPH,
    );

    const req = buildOrsRoutingRequest({
      origin: { lat: 15.3755, lng: 75.1155 },
      destination: { lat: 15.3693, lng: 75.122 },
      avoidPolygons,
      avoidanceZones: zones,
    });
    expect(req.options?.avoid_polygons).toBeDefined();

    const orsGeoJson = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: [
              [75.1155, 15.3755],
              [75.11875, 15.3724], // passes directly through hazard
              [75.122, 15.3693],
            ],
          },
          properties: {
            summary: { distance: 1200, duration: 120 },
            segments: [
              {
                distance: 1200,
                duration: 120,
                steps: [
                  {
                    distance: 1200,
                    duration: 120,
                    type: 0,
                    instruction: 'Continue on PB Road',
                    name: 'PB Road',
                    way_points: [0, 2],
                  },
                ],
              },
            ],
            way_points: [0, 2],
          },
        },
        {
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: [
              [75.1155, 15.3755],
              [75.134, 15.376], // safe eastern detour
              [75.129, 15.366],
              [75.122, 15.3693],
            ],
          },
          properties: {
            summary: { distance: 2600, duration: 240 },
            segments: [
              {
                distance: 2600,
                duration: 240,
                steps: [
                  {
                    distance: 2600,
                    duration: 240,
                    type: 0,
                    instruction: 'Detour via Nrupatunga Rd',
                    name: 'Nrupatunga Rd',
                    way_points: [0, 3],
                  },
                ],
              },
            ],
            way_points: [0, 3],
          },
        },
      ],
    };

    const parsed = parseOrsGeoJsonResponse(orsGeoJson, {
      origin: { lat: 15.3755, lng: 75.1155 },
      destination: { lat: 15.3693, lng: 75.122 },
      profile: 'driving-car',
      avoidanceZones: zones,
    });

    expect(parsed.avoidanceApplied).toBe(true);
    expect(parsed.routes).toHaveLength(1);
    expect(parsed.rejectedRoutes).toHaveLength(1);
    expect(parsed.routes[0].label).toBe('Hazard-Aware Route');
    expect(parsed.routes[0].roadNames).toEqual(['Nrupatunga Rd']);
  });

  it('results in empty valid routes (NO VERIFIED ROUTE AVAILABLE) when all routes intersect confirmed hazards', async () => {
    const hazard = makeHazard({
      id: 'h-dest',
      status: 'verified',
      severity: 'critical',
      lat: 15.3693,
      lng: 75.122,
      affectedEdgeIds: ['e3'],
    });
    const { zones, avoidPolygons } = buildHazardAvoidanceZones(
      [hazard],
      [],
      SYNTHETIC_ROAD_GRAPH,
    );

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              geometry: {
                type: 'LineString',
                coordinates: [
                  [75.1055, 15.3765],
                  [75.122, 15.3693],
                ],
              },
              properties: {
                summary: { distance: 2100, duration: 200 },
                segments: [],
                way_points: [0, 1],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const res = await fetchRealRoadRoute(
      {
        origin: { lat: 15.3765, lng: 75.1055 },
        destination: { lat: 15.3693, lng: 75.122 },
        avoidPolygons,
        avoidanceZones: zones,
      },
      { fetchImpl: fetchMock as unknown as typeof fetch },
    );

    expect(res.routes).toHaveLength(0);
    expect(res.rejectedRoutes).toHaveLength(1);

    const { validRoutes, rejectedRoutes } = partitionValidatedRoutes(
      res.rejectedRoutes ?? [],
      zones,
    );
    expect(validRoutes).toHaveLength(0);
    expect(rejectedRoutes).toHaveLength(1);
  });

  it('preserves avoid_polygons when retrying without alternative_routes on HTTP 400', async () => {
    const hazard = makeHazard({ status: 'verified', severity: 'high' });
    const { zones, avoidPolygons } = buildHazardAvoidanceZones(
      [hazard],
      [],
      SYNTHETIC_ROAD_GRAPH,
    );

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 2004,
              message: 'alternative_routes parameter is incompatible',
            },
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                geometry: {
                  type: 'LineString',
                  coordinates: [
                    [75.1055, 15.3765],
                    [75.1055, 15.3585],
                    [75.122, 15.3693],
                  ],
                },
                properties: {
                  summary: { distance: 3200, duration: 310 },
                  segments: [],
                  way_points: [0, 2],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    const res = await fetchRealRoadRoute(
      {
        origin: { lat: 15.3765, lng: 75.1055 },
        destination: { lat: 15.3693, lng: 75.122 },
        avoidPolygons,
        avoidanceZones: zones,
      },
      { fetchImpl: fetchMock as unknown as typeof fetch },
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const secondCallBody = JSON.parse(fetchMock.mock.calls[1][1].body as string);
    expect(secondCallBody.options?.avoid_polygons).toBeDefined();
    expect(secondCallBody.alternative_routes).toBeUndefined();
    expect(res.routes).toHaveLength(1);
  });

  it('changes avoidanceKey when a pending hazard is confirmed to trigger automatic re-routing', () => {
    const pending = makeHazard({ id: 'h-dyn', status: 'pending', severity: 'high' });
    const before = buildHazardAvoidanceZones([pending], [], SYNTHETIC_ROAD_GRAPH);

    const verified = { ...pending, status: 'verified' as const };
    const after = buildHazardAvoidanceZones([verified], [], SYNTHETIC_ROAD_GRAPH);

    expect(before.avoidanceKey).toBe('');
    expect(after.avoidanceKey).not.toBe(before.avoidanceKey);
    expect(after.zones).toHaveLength(1);
  });
});
