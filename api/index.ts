import { createApiApp } from '../src/server/app.ts';
import { MemorySpatialRepository } from '../src/server/adapters/memory-spatial.repository.ts';

const API_PREFIX = '/api';
const vercelApiApp = createApiApp(new MemorySpatialRepository());

function normalizeApiRequest(request: Request): Request {
  const url = new URL(request.url);
  const forwardedPath = url.searchParams.get('__api_path');

  if (forwardedPath !== null) {
    url.searchParams.delete('__api_path');
    url.pathname = `${API_PREFIX}/${forwardedPath.replace(/^\/+/, '')}`;
    return new Request(url, request);
  }

  if (url.pathname === API_PREFIX || url.pathname.startsWith(`${API_PREFIX}/`)) {
    return request;
  }

  url.pathname = `${API_PREFIX}${url.pathname.startsWith('/') ? '' : '/'}${url.pathname}`;
  return new Request(url, request);
}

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
