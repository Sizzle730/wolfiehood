/**
 * mock-fetch.mjs
 *
 * Preloaded (node --import) into a script the tests run, so the script keeps
 * its real code but never touches the network. Routes come from the JSON file
 * named by MOCK_FETCH_ROUTES_FILE; each request is logged to
 * MOCK_FETCH_LOG_FILE. A URL with no route fails like an offline fetch.
 */
import { appendFileSync, readFileSync } from 'node:fs';

const routes = JSON.parse(readFileSync(process.env.MOCK_FETCH_ROUTES_FILE, 'utf8'));
const logFile = process.env.MOCK_FETCH_LOG_FILE;

function findRoute(url) {
    if (Object.hasOwn(routes, url)) return routes[url];

    let best = null;
    for (const [key, route] of Object.entries(routes)) {
        if (route.prefix && url.startsWith(key) && (best === null || key.length > best.key.length)) {
            best = { key, route };
        }
    }
    return best?.route ?? null;
}

globalThis.fetch = async function mockFetch(input, init = {}) {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const headers = new Headers(init.headers ?? (input instanceof Request ? input.headers : undefined));
    if (logFile) appendFileSync(logFile, `${JSON.stringify({ url, userAgent: headers.get('user-agent') })}\n`);

    const route = findRoute(url);
    if (route === null || route.networkError) {
        throw new TypeError(`fetch failed (the tests are offline: ${url})`);
    }
    if (route.requireUserAgent && !headers.get('user-agent')) {
        return new Response('Undeclared automated tool', { status: 403, statusText: 'Forbidden' });
    }

    let body = route.body ?? '';
    if (route.file) body = readFileSync(route.file);
    else if (route.json !== undefined) body = JSON.stringify(route.json);

    const status = route.status ?? 200;
    return new Response(body, {
        status,
        statusText: status === 200 ? 'OK' : status === 404 ? 'Not Found' : 'Error',
        headers: { 'Content-Type': route.json !== undefined ? 'application/json' : 'text/plain' },
    });
};
