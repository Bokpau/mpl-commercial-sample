import { NextResponse } from 'next/server';

const BACKEND_URL = (process.env.BACKEND_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');

// Server-side mapping only: demo buyer profile ID -> tenant API key.
// In production, look up the logged-in organization's key from your auth session / DB.
const DEMO_TENANT_KEYS = {
  ph_league: process.env.TENANT_KEY_PH_LEAGUE || 'demo_ph_league',
  ph_producer: process.env.TENANT_KEY_PH_PRODUCER || 'demo_ph_producer',
  ph_data: process.env.TENANT_KEY_PH_DATA || 'demo_ph_data_only',
  team_scout: process.env.TENANT_KEY_TEAM_SCOUT || 'demo_team_scout',
  creator: process.env.TENANT_KEY_CREATOR || 'demo_creator',
  raw_feed: process.env.TENANT_KEY_RAW_FEED || 'demo_raw_feed',
  global_full: process.env.TENANT_KEY_GLOBAL_FULL || 'demo_global_full'
};

const ID = '\\d{6,20}';
const ALLOWED_GET = [
  /^me$/,
  /^me\/usage$/,
  /^standings$/,
  /^players$/,
  /^producer\/match-pack$/,
  /^timeline\/games$/,
  new RegExp(`^timeline\\/${ID}$`),
  new RegExp(`^metrics\\/game\\/${ID}$`),
  /^metrics\/teams$/,
  /^live\/games$/,
  new RegExp(`^live\\/${ID}\\/state$`),
  /^export\/games$/,
  new RegExp(`^export\\/${ID}$`),
  /^replay\/games$/,
  new RegExp(`^replay\\/${ID}$`)
];
const ALLOWED_POST = [/^live\/overlay-token$/];

// Response headers worth passing through from the backend (never Set-Cookie etc.)
const PASS_HEADERS = ['content-type', 'content-disposition', 'x-schema-version', 'x-data-license', 'x-attribution'];

function gatedJson(body, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store, private' } });
}

async function forward(request, context, method, allowlist) {
  const { path: segments = [] } = await context.params;
  const subPath = segments.join('/');

  // 1. Gate: resolve server-side tenant key from validated profile ID
  const profileId = (request.headers.get('x-demo-tenant') || 'ph_league').trim();
  const apiKey = DEMO_TENANT_KEYS[profileId];
  if (!apiKey) return gatedJson({ error: 'INVALID_PROFILE', message: 'Unknown demo tenant profile.' }, 400);

  // 2. Validate: only allowlisted backend endpoints may be proxied
  if (!allowlist.some((re) => re.test(subPath))) {
    return gatedJson({ error: 'ENDPOINT_NOT_ALLOWED', message: 'Blocked proxy path.' }, 404);
  }

  // 3. Forward to the single-source-of-truth backend
  const incomingUrl = new URL(request.url);
  const targetUrl = `${BACKEND_URL}/api/${subPath}${incomingUrl.search}`;
  const init = { method, headers: { 'x-api-key': apiKey }, cache: 'no-store' };
  if (method === 'POST') {
    const text = await request.text();
    if (text.length > 4096) return gatedJson({ error: 'BODY_TOO_LARGE', message: 'Request body too large.' }, 413);
    init.headers['content-type'] = 'application/json';
    init.body = text;
  }

  try {
    const upstream = await fetch(targetUrl, init);
    const type = upstream.headers.get('content-type') || '';
    if (type.includes('application/json')) {
      const res = gatedJson(await upstream.json(), upstream.status);
      for (const h of PASS_HEADERS.slice(1)) {
        const v = upstream.headers.get(h);
        if (v) res.headers.set(h, v);
      }
      return res;
    }
    // Non-JSON (CSV export): stream through with the licence headers
    const headers = new Headers({ 'Cache-Control': 'no-store, private' });
    for (const h of PASS_HEADERS) {
      const v = upstream.headers.get(h);
      if (v) headers.set(h, v);
    }
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch {
    return gatedJson(
      { error: 'BACKEND_UNREACHABLE', message: 'Could not reach sample backend on port 4100. Run `cd backend && npm start`.' },
      502
    );
  }
}

export async function GET(request, context) {
  return forward(request, context, 'GET', ALLOWED_GET);
}

export async function POST(request, context) {
  return forward(request, context, 'POST', ALLOWED_POST);
}
