const BACKEND_URL = (process.env.BACKEND_URL || 'http://127.0.0.1:4100').replace(/\/+$/, '');

export const dynamic = 'force-dynamic';

/**
 * Server-Sent Events passthrough for broadcast overlays.
 * Browser sources (OBS / vMix) cannot send headers, so the overlay URL carries a short-lived,
 * single-game overlay token. The backend verifies it; no tenant API key is involved here.
 */
export async function GET(request) {
  const url = new URL(request.url);
  const battle = url.searchParams.get('battle') || '';
  const token = url.searchParams.get('token') || '';
  if (!/^\d{6,20}$/.test(battle) || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token) || token.length > 512) {
    return Response.json({ error: 'INVALID_OVERLAY_URL', message: 'Overlay URL is malformed.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  let upstream;
  try {
    upstream = await fetch(`${BACKEND_URL}/api/live/${battle}/stream?overlay_token=${encodeURIComponent(token)}`, {
      cache: 'no-store',
      signal: request.signal
    });
  } catch {
    return Response.json({ error: 'BACKEND_UNREACHABLE' }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!upstream.ok) {
    const body = await upstream.json().catch(() => ({ error: 'UPSTREAM_ERROR' }));
    return Response.json(body, { status: upstream.status, headers: { 'Cache-Control': 'no-store' } });
  }
  return new Response(upstream.body, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    }
  });
}
