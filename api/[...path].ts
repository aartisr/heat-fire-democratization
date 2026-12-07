import { getRequestListener } from '@hono/node-server';
import { apiApp } from '../src/server/app.ts';

/**
 * Vercel Node function adapter. The same Hono application is used by the
 * local Express server and by Vercel, so API behavior does not fork by host.
 */
export default getRequestListener(apiApp.fetch);
