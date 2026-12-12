import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const ALLOWED_PROFILES = new Set([
  'driving-car',
  'driving-hgv',
  'foot-walking',
  'cycling-regular',
]);

const MAX_BODY_BYTES = 256 * 1024;
const UPSTREAM_TIMEOUT_MS = 12000;

function loadDotEnvIfPresent() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;

  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadDotEnvIfPresent();

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(payload));
}

function isValidPosition(pos) {
  return (
    Array.isArray(pos) &&
    pos.length === 2 &&
    typeof pos[0] === 'number' &&
    typeof pos[1] === 'number' &&
    Number.isFinite(pos[0]) &&
    Number.isFinite(pos[1]) &&
    pos[0] >= -180 &&
    pos[0] <= 180 &&
    pos[1] >= -90 &&
    pos[1] <= 90
  );
}

function validateDirectionsPayload(body) {
  if (!body || typeof body !== 'object') {
    return 'Request body must be a JSON object.';
  }

  const profile = body.profile ?? 'driving-car';
  if (typeof profile !== 'string' || !ALLOWED_PROFILES.has(profile)) {
    return `Unsupported routing profile "${String(profile)}".`;
  }

  if (
    !Array.isArray(body.coordinates) ||
    body.coordinates.length < 2 ||
    body.coordinates.length > 10
  ) {
    return 'Request must include between 2 and 10 [lng, lat] coordinates.';
  }

  for (const coord of body.coordinates) {
    if (!isValidPosition(coord)) {
      return 'Each coordinate must be a valid [lng, lat] numeric pair.';
    }
  }

  if (body.options?.avoid_polygons !== undefined) {
    const geom = body.options.avoid_polygons;
    if (
      !geom ||
      typeof geom !== 'object' ||
      (geom.type !== 'Polygon' && geom.type !== 'MultiPolygon') ||
      !Array.isArray(geom.coordinates)
    ) {
      return 'options.avoid_polygons must be a valid GeoJSON Polygon or MultiPolygon.';
    }

    const polygons =
      geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
    if (polygons.length === 0 || polygons.length > 25) {
      return 'options.avoid_polygons must contain between 1 and 25 polygons.';
    }
    for (const poly of polygons) {
      if (!Array.isArray(poly) || poly.length === 0 || !Array.isArray(poly[0]) || poly[0].length < 4) {
        return 'Each avoid_polygons ring must have at least 4 [lng, lat] coordinates.';
      }
      for (const pos of poly[0]) {
        if (!isValidPosition(pos)) {
          return 'avoid_polygons contains invalid [lng, lat] coordinates.';
        }
      }
    }
  }

  return null;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let bytes = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : null);
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

const PORT = Number(process.env.ORS_PROXY_PORT || 8787);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);

  if (req.method === 'GET' && url.pathname === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      orsConfigured: Boolean(process.env.ORS_API_KEY && process.env.ORS_API_KEY !== 'your_openrouteservice_api_key_here'),
    });
  }

  if (req.method === 'POST' && url.pathname === '/api/directions') {
    const apiKey = process.env.ORS_API_KEY;
    if (!apiKey || apiKey === 'your_openrouteservice_api_key_here') {
      return sendJson(res, 503, {
        error:
          'OpenRouteService API key is not configured on the backend proxy. Set ORS_API_KEY in .env and start the proxy server.',
        code: 'CONFIG_MISSING',
      });
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
        return sendJson(res, 413, { error: 'Request payload exceeds 256 KB limit.' });
      }
      return sendJson(res, 400, { error: 'Malformed JSON request body.' });
    }

    const validationError = validateDirectionsPayload(body);
    if (validationError) {
      return sendJson(res, 400, { error: validationError, code: 'VALIDATION_ERROR' });
    }

    const profile = body.profile ?? 'driving-car';
    const orsBody = {
      coordinates: body.coordinates,
      instructions: body.instructions ?? true,
      geometry: body.geometry ?? true,
      ...(body.alternative_routes ? { alternative_routes: body.alternative_routes } : {}),
      ...(body.options ? { options: body.options } : {}),
    };

    try {
      const upstream = await fetch(
        `https://api.heigit.org/openrouteservice/v2/directions/${encodeURIComponent(profile)}/geojson`,
        {
          method: 'POST',
          headers: {
            Authorization: apiKey,
            'Content-Type': 'application/json; charset=utf-8',
            Accept: 'application/json, application/geo+json',
          },
          body: JSON.stringify(orsBody),
          signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
        },
      );

      const text = await upstream.text();
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        return sendJson(res, 502, {
          error: `Upstream routing provider returned HTTP ${upstream.status} non-JSON output.`,
          code: 'UPSTREAM_INVALID',
        });
      }

      return sendJson(res, upstream.status, parsed);
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'TimeoutError';
      return sendJson(res, isTimeout ? 504 : 502, {
        error: isTimeout
          ? 'OpenRouteService request timed out.'
          : 'Failed to reach OpenRouteService API.',
        code: isTimeout ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_UNREACHABLE',
      });
    }
  }

  return sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`FLOODGUARD ORS proxy listening on http://127.0.0.1:${PORT}`);
});
