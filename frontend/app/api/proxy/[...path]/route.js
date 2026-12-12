import { NextResponse } from 'next/server';

const BACKEND_URL = (process.env.BACKEND_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');

// Server-side mapping only: buyer profile ID -> tenant API key.
// In production, look up the logged-in organization's key from your auth session / DB.
const DEMO_TENANT_KEYS = {
  ph_data: process.env.TENANT_KEY_PH_DATA || 'demo_ph_data_only',
  ph_producer: process.env.TENANT_KEY_PH_PRODUCER || 'demo_ph_producer',
  global_full: process.env.TENANT_KEY_GLOBAL_FULL || 'demo_global_full'
};

const ALLOWED_PATH_PATTERNS = [
  /^me$/,
  /^standings$/,
  /^players$/,
  /^producer\/match-pack$/,
  /^replay\/games$/,
  /^replay\/\d{6,20}$/
];

function gatedJson(body, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store, private' }
  });
}

export async function GET(request, context) {
  const { path: segments = [] } = await context.params;
  const subPath = segments.join('/');

  // 1. Gate: resolve server-side tenant key from validated profile ID
  const profileId = (request.headers.get('x-demo-tenant') || 'ph_data').trim();
  const apiKey = DEMO_TENANT_KEYS[profileId];
  if (!apiKey) {
    return gatedJson({ error: 'INVALID_PROFILE', message: 'Unknown demo tenant profile.' }, 400);
  }

  // 2. Validate: only allowlisted backend endpoints may be proxied
  if (!ALLOWED_PATH_PATTERNS.some((re) => re.test(subPath))) {
    return gatedJson({ error: 'ENDPOINT_NOT_ALLOWED', message: 'Blocked proxy path.' }, 404);
  }

  // 3. Forward query string to single-source-of-truth backend
  const incomingUrl = new URL(request.url);
  const targetUrl = `${BACKEND_URL}/api/${subPath}${incomingUrl.search}`;

  try {
    const upstream = await fetch(targetUrl, {
      headers: { 'x-api-key': apiKey },
      cache: 'no-store'
    });
    const data = await upstream.json();
    return gatedJson(data, upstream.status);
  } catch (err) {
    return gatedJson(
      {
        error: 'BACKEND_UNREACHABLE',
        message: 'Could not reach sample backend on port 4100. Run `cd backend && npm start`.'
      },
      502
    );
  }
}
