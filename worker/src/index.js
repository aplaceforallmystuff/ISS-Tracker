/**
 * ISS API Edge Cache Proxy
 *
 * Cloudflare Worker that sits in front of the ISS backend,
 * providing edge caching with route-specific TTLs and CORS handling.
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': 'https://iss.jimchristian.net',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Max-Age': '86400',
};

const ROUTE_TTLS = {
  '/position': 2,
  '/tle': 21600,
  '/crew': 3600,
  '/passes': 300,
};

function jsonResponse(body, status, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

export default {
  async fetch(request, env) {
    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    // Only allow GET
    if (request.method !== 'GET') {
      return jsonResponse({ error: 'Method not allowed' }, 405);
    }

    const url = new URL(request.url);
    const path = url.pathname;

    // Match route and get TTL
    const matchedRoute = Object.keys(ROUTE_TTLS).find((route) => path === route || path.startsWith(route + '/'));
    if (!matchedRoute) {
      return jsonResponse({ error: 'Not found' }, 404);
    }

    const ttl = ROUTE_TTLS[matchedRoute];
    const cache = caches.default;
    const cacheKey = new Request(url.toString(), request);

    // Check cache first
    let response = await cache.match(cacheKey);
    if (response) {
      // Clone so we can add our header
      const headers = new Headers(response.headers);
      headers.set('X-Cache', 'HIT');
      return new Response(response.body, {
        status: response.status,
        headers,
      });
    }

    // Cache miss — fetch from backend
    const backendUrl = env.BACKEND_ORIGIN + path + url.search;

    let backendResponse;
    try {
      backendResponse = await fetch(backendUrl, {
        headers: {
          'User-Agent': 'iss-api-worker/1.0',
          Accept: 'application/json',
        },
      });
    } catch (err) {
      return jsonResponse({ error: 'Backend unreachable', detail: err.message }, 502);
    }

    if (!backendResponse.ok) {
      return jsonResponse(
        { error: 'Backend error', status: backendResponse.status },
        backendResponse.status,
      );
    }

    // Build cacheable response with CORS headers
    const responseHeaders = new Headers(backendResponse.headers);
    responseHeaders.set('Cache-Control', `public, max-age=${ttl}`);
    responseHeaders.set('X-Cache', 'MISS');
    Object.entries(CORS_HEADERS).forEach(([k, v]) => responseHeaders.set(k, v));

    response = new Response(backendResponse.body, {
      status: backendResponse.status,
      headers: responseHeaders,
    });

    // Cache the response (non-blocking)
    const responseToCache = response.clone();
    const cacheHeaders = new Headers(responseToCache.headers);
    cacheHeaders.set('Cache-Control', `public, max-age=${ttl}`);
    const cacheResponse = new Response(responseToCache.body, {
      status: responseToCache.status,
      headers: cacheHeaders,
    });
    request.cf && (await cache.put(cacheKey, cacheResponse));

    return response;
  },
};
