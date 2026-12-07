import { createApiApp } from '../src/server/app.ts';
import { MemorySpatialRepository } from '../src/server/adapters/memory-spatial.repository.ts';

// Vercel is explicitly serverless: never depend on environment-variable
// detection or a writable filesystem when selecting the repository here.
const vercelApiApp = createApiApp(new MemorySpatialRepository());

const API_PREFIX = '/api';

function normalizeApiRequest(request: Request): Request {
  const url = new URL(request.url);
  if (url.pathname === API_PREFIX || url.pathname.startsWith(`${API_PREFIX}/`)) {
    return request;
  }

  // Some function hosts strip the filesystem prefix before invoking a
  // catch-all function. Keep the Hono base path stable in either mode.
  url.pathname = `${API_PREFIX}${url.pathname.startsWith('/') ? '' : '/'}${url.pathname}`;
  return new Request(url, request);
}

/**
 * Vercel Web Handler adapter. The same Hono application is used by the local
 * Express server and by Vercel, so API behavior does not fork by host.
 */
export default async function handler(request: Request): Promise<Response> {
  try {
    return await vercelApiApp.fetch(normalizeApiRequest(request));
  } catch (error) {
    console.error('Unhandled API request failure', error);
    return Response.json(
      { error: 'The API could not complete this request.' },
      { status: 500 },
    );
  }
}
