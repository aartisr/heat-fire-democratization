import { getRequestListener } from '@hono/node-server';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApiApp } from '../src/server/app.ts';
import { MemorySpatialRepository } from '../src/server/adapters/memory-spatial.repository.ts';

const API_PREFIX = '/api';
const vercelApiApp = createApiApp(new MemorySpatialRepository());
const honoListener = getRequestListener(vercelApiApp.fetch);

function normalizeNodeRequest(request: IncomingMessage): void {
  const baseUrl = `http://${request.headers.host ?? 'localhost'}`;
  const url = new URL(request.url ?? '/', baseUrl);
  const forwardedPath =
    url.searchParams.get('__api_path') ?? url.searchParams.get('path');

  if (forwardedPath !== null) {
    url.searchParams.delete('__api_path');
    url.searchParams.delete('path');
    url.pathname = `${API_PREFIX}/${forwardedPath.replace(/^\/+/, '')}`;
  } else if (url.pathname === API_PREFIX || url.pathname.startsWith(`${API_PREFIX}/`)) {
    // Preserve an already-normalized path.
  } else {
    url.pathname = `${API_PREFIX}${url.pathname.startsWith('/') ? '' : '/'}${url.pathname}`;
  }

  request.url = `${url.pathname}${url.search}`;
}

export default function handler(
  request: IncomingMessage,
  response: ServerResponse,
): void {
  normalizeNodeRequest(request);
  honoListener(request, response);
}
