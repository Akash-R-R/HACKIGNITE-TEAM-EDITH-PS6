import { describe, expect, it, vi } from 'vitest';
import {
  RoutingServiceError,
  buildOrsRoutingRequest,
  fetchRealRoadRoute,
  parseOrsGeoJsonResponse,
} from '../orsRoutingService';

const SAMPLE_ORIGIN = { lat: 15.3765, lng: 75.1055 };
const SAMPLE_DEST = { lat: 15.3693, lng: 75.122 };

function makeValidOrsGeoJson(includeAlternative = true) {
  const primary = {
    type: 'Feature',
    bbox: [75.1055, 15.3693, 75.122, 15.3765],
    geometry: {
      type: 'LineString',
      coordinates: [
        [75.1055, 15.3765],
        [75.1155, 15.3755],
        [75.122, 15.3693],
      ],
    },
    properties: {
      segments: [
        {
          distance: 2350.4,
          duration: 312.8,
          steps: [
            {
              distance: 1100.2,
              duration: 140.0,
              type: 11,
              instruction: 'Head east on Unkal Lake Road',
              name: 'Unkal Lake Road',
              way_points: [0, 1],
            },
            {
              distance: 1250.2,
              duration: 172.8,
              type: 1,
              instruction: 'Turn right onto PB Road (NH-48)',
              name: 'PB Road (NH-48)',
              way_points: [1, 2],
            },
          ],
        },
      ],
      summary: {
        distance: 2350.4,
        duration: 312.8,
      },
      way_points: [0, 2],
    },
  };

  const alt = {
    ...primary,
    geometry: {
      type: 'LineString',
      coordinates: [
        [75.1055, 15.3765],
        [75.108, 15.365],
        [75.122, 15.3693],
      ],
    },
    properties: {
      segments: [
        {
          distance: 2890,
          duration: 390,
          steps: [
            {
              distance: 2890,
              duration: 390,
              type: 0,
              instruction: 'Take Gokul Bypass Road toward Vidyanagar',
              name: 'Gokul Bypass Road',
              way_points: [0, 2],
            },
          ],
        },
      ],
      summary: {
        distance: 2890,
        duration: 390,
      },
      way_points: [0, 2],
    },
  };

  return {
    type: 'FeatureCollection',
    features: includeAlternative ? [primary, alt] : [primary],
    metadata: {
      attribution: 'openrouteservice.org | OpenStreetMap contributors',
    },
  };
}

describe('orsRoutingService', () => {
  it('builds ORS request with [lng, lat] coordinates and alternative_routes', () => {
    const req = buildOrsRoutingRequest({
      origin: SAMPLE_ORIGIN,
      destination: SAMPLE_DEST,
      profile: 'driving-car',
    });

    expect(req.profile).toBe('driving-car');
    expect(req.coordinates).toEqual([
      [75.1055, 15.3765],
      [75.122, 15.3693],
    ]);
    expect(req.alternative_routes?.target_count).toBe(2);
    expect(req.instructions).toBe(true);
    expect(req.geometry).toBe(true);
  });

  it('rejects invalid coordinates before calling the API', () => {
    expect(() =>
      buildOrsRoutingRequest({
        origin: { lat: 120, lng: 75 },
        destination: SAMPLE_DEST,
      }),
    ).toThrow(RoutingServiceError);
  });

  it('parses ORS GeoJSON FeatureCollection with alternative routes, road names, and Leaflet [lat, lng]', () => {
    const parsed = parseOrsGeoJsonResponse(makeValidOrsGeoJson(true), {
      origin: SAMPLE_ORIGIN,
      destination: SAMPLE_DEST,
      profile: 'driving-car',
    });

    expect(parsed.routes).toHaveLength(2);
    expect(parsed.routes[0].label).toBe('Primary Road Route');
    expect(parsed.routes[0].distanceMeters).toBe(2350);
    expect(parsed.routes[0].durationSeconds).toBe(313);
    expect(parsed.routes[0].roadNames).toEqual([
      'Unkal Lake Road',
      'PB Road (NH-48)',
    ]);
    expect(parsed.routes[0].instructions).toHaveLength(2);
    expect(parsed.routes[0].latLngs[0]).toEqual([15.3765, 75.1055]);
    expect(parsed.routes[1].label).toBe('Alternative Route 1');
  });

  it('throws INVALID_RESPONSE for malformed GeoJSON responses', () => {
    expect(() =>
      parseOrsGeoJsonResponse(
        { type: 'NotAFeatureCollection', features: [] },
        { origin: SAMPLE_ORIGIN, destination: SAMPLE_DEST, profile: 'driving-car' },
      ),
    ).toThrowError(/FeatureCollection/);

    expect(() =>
      parseOrsGeoJsonResponse(
        {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [75.1, 15.3] },
              properties: {},
            },
          ],
        },
        { origin: SAMPLE_ORIGIN, destination: SAMPLE_DEST, profile: 'driving-car' },
      ),
    ).toThrowError(/LineString/);
  });

  it('throws NO_ROUTE when ORS returns empty features or 2009 error code', () => {
    try {
      parseOrsGeoJsonResponse(
        { type: 'FeatureCollection', features: [] },
        { origin: SAMPLE_ORIGIN, destination: SAMPLE_DEST, profile: 'driving-car' },
      );
      expect.unreachable('Expected NO_ROUTE');
    } catch (err) {
      expect(err).toBeInstanceOf(RoutingServiceError);
      expect((err as RoutingServiceError).code).toBe('NO_ROUTE');
    }

    try {
      parseOrsGeoJsonResponse(
        { error: { code: 2009, message: 'Route could not be found' } },
        { origin: SAMPLE_ORIGIN, destination: SAMPLE_DEST, profile: 'driving-car' },
      );
      expect.unreachable('Expected NO_ROUTE');
    } catch (err) {
      expect((err as RoutingServiceError).code).toBe('NO_ROUTE');
    }
  });

  it('handles proxy 503 CONFIG_MISSING and network errors gracefully', async () => {
    const missingKeyFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 'CONFIG_MISSING',
          error: 'ORS_API_KEY missing',
        }),
        { status: 503, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    await expect(
      fetchRealRoadRoute(
        { origin: SAMPLE_ORIGIN, destination: SAMPLE_DEST },
        { fetchImpl: missingKeyFetch as unknown as typeof fetch },
      ),
    ).rejects.toMatchObject({ code: 'CONFIG_MISSING' });

    const networkFailFetch = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    await expect(
      fetchRealRoadRoute(
        { origin: SAMPLE_ORIGIN, destination: SAMPLE_DEST },
        { fetchImpl: networkFailFetch as unknown as typeof fetch },
      ),
    ).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });

  it('retries without alternative_routes if ORS rejects alternative route constraints', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 2004,
              message: 'alternative_routes parameter is incompatible with avoid_polygons',
            },
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(makeValidOrsGeoJson(false)), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    const res = await fetchRealRoadRoute(
      { origin: SAMPLE_ORIGIN, destination: SAMPLE_DEST },
      { fetchImpl: fetchMock as unknown as typeof fetch },
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(res.routes).toHaveLength(1);
    expect(res.routes[0].distanceMeters).toBe(2350);
  });
});
