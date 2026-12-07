import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { CoolingInterventionEngine } from '../core/domain/cooling-simulator.ts';
import type { SpatialRepositoryPort } from '../core/ports/spatial-repository.port.ts';
import {
  CityIdSchema,
  CreateReportInputSchema,
  CreateSensorInputSchema,
  SimulationInputSchema,
  TractFilterQuerySchema,
} from '../shared/schemas/heat.ts';
import { DuckDBSpatialRepository } from './adapters/duckdb-spatial.repository.ts';
import { MemorySpatialRepository } from './adapters/memory-spatial.repository.ts';
import { CITY_CARTOGRAPHY_FEATURES } from './data/multi-city-seed.ts';
import {
  createDefaultDataSourceRegistry,
  type DataSourcePluginRegistry,
} from './plugins/data-source-registry.ts';

export function createApiApp(
  repo: SpatialRepositoryPort = createDefaultRepository(),
  pluginRegistry: DataSourcePluginRegistry = createDefaultDataSourceRegistry(),
  simulator: CoolingInterventionEngine = new CoolingInterventionEngine(),
) {
  const app = new Hono().basePath('/api');

  app.use('*', cors());
  app.use('*', async (c, next) => {
    c.header('Cache-Control', 'no-store, max-age=0');
    c.header('CDN-Cache-Control', 'no-store');
    c.header('Vercel-CDN-Cache-Control', 'no-store');
    await next();
  });

  app.onError((error, c) => {
    console.error('Unhandled API route failure', error);
    return c.json({ error: 'Internal server error' }, 500);
  });

  app.notFound((c) => c.json({ error: 'API route not found' }, 404));

  const routes = app
    .get('/health', (c) => c.json({ ok: true }))
    .get('/cities', async (c) => {
      const cities = await repo.listCities();
      return c.json({ cities });
    })
    .get('/cities/:cityId/cartography', async (c) => {
      const parsed = CityIdSchema.safeParse(c.req.param('cityId'));
      if (!parsed.success) {
        return c.json({ error: 'Invalid city identifier' }, 400);
      }
      const features = CITY_CARTOGRAPHY_FEATURES[parsed.data];
      return c.json({ features });
    })
    .get(
      '/cities/:cityId/tracts',
      zValidator('query', TractFilterQuerySchema),
      async (c) => {
        const parsed = CityIdSchema.safeParse(c.req.param('cityId'));
        if (!parsed.success) {
          return c.json({ error: 'Invalid city identifier' }, 400);
        }
        const query = c.req.valid('query');
        const tracts = await repo.listTractsByCity(parsed.data, query);
        return c.json({ tracts });
      },
    )
    .get('/cities/:cityId/analytics', async (c) => {
      const parsed = CityIdSchema.safeParse(c.req.param('cityId'));
      if (!parsed.success) {
        return c.json({ error: 'Invalid city identifier' }, 400);
      }
      const summary = await repo.getCityAnalytics(parsed.data);
      return c.json({ summary });
    })
    .get('/cities/:cityId/sensors', async (c) => {
      const parsed = CityIdSchema.safeParse(c.req.param('cityId'));
      if (!parsed.success) {
        return c.json({ error: 'Invalid city identifier' }, 400);
      }
      const sensors = await repo.listSensorsByCity(parsed.data);
      return c.json({ sensors });
    })
    .post(
      '/sensors',
      zValidator('json', CreateSensorInputSchema),
      async (c) => {
        const payload = c.req.valid('json');
        const tract = await repo.getTractById(payload.tractId);
        if (!tract || tract.cityId !== payload.cityId) {
          return c.json(
            { error: 'Selected neighborhood tract does not belong to city' },
            400,
          );
        }
        const sensor = await repo.createSensor(payload);
        return c.json({ sensor }, 201);
      },
    )
    .get('/cities/:cityId/reports', async (c) => {
      const parsed = CityIdSchema.safeParse(c.req.param('cityId'));
      if (!parsed.success) {
        return c.json({ error: 'Invalid city identifier' }, 400);
      }
      const reports = await repo.listReportsByCity(parsed.data);
      return c.json({ reports });
    })
    .post(
      '/reports',
      zValidator('json', CreateReportInputSchema),
      async (c) => {
        const payload = c.req.valid('json');
        const tract = await repo.getTractById(payload.tractId);
        if (!tract || tract.cityId !== payload.cityId) {
          return c.json(
            { error: 'Selected neighborhood tract does not belong to city' },
            400,
          );
        }
        const report = await repo.createReport(payload);
        return c.json({ report }, 201);
      },
    )
    .post(
      '/simulate',
      zValidator('json', SimulationInputSchema),
      async (c) => {
        const input = c.req.valid('json');
        const city = await repo.getCityById(input.cityId);
        if (!city) {
          return c.json({ error: 'City not found' }, 404);
        }
        const tracts = await repo.listTractsByCity(input.cityId);
        const result = simulator.simulate(city, tracts, input);
        return c.json({ result });
      },
    )
    .get('/cities/:cityId/plugins', async (c) => {
      const parsed = CityIdSchema.safeParse(c.req.param('cityId'));
      if (!parsed.success) {
        return c.json({ error: 'Invalid city identifier' }, 400);
      }
      const plugins = await pluginRegistry.describeAll(parsed.data, repo);
      return c.json({ plugins });
    })
    .get('/cities/:cityId/alerts', async (c) => {
      const parsed = CityIdSchema.safeParse(c.req.param('cityId'));
      if (!parsed.success) {
        return c.json({ error: 'Invalid city identifier' }, 400);
      }
      const cityId = parsed.data;
      const reports = await repo.listReportsByCity(cityId);
      const analytics = await repo.getCityAnalytics(cityId);

      const alerts = [];
      if (analytics.maxSurfaceTempC > 40) {
        alerts.push({
          id: `alert-heat-${cityId}`,
          type: 'heat_warning' as const,
          title: 'Extreme Heat & Fire Risk Advisory',
          description: `Metropolitan surface temperature peaking at ${analytics.maxSurfaceTempC.toFixed(1)}°C with elevated thermal stress.`,
          severity: 'extreme' as const,
          timestamp: new Date().toISOString(),
        });
      }

      const extremeReports = reports.filter(
        (r) => r.severity === 'extreme' || r.severity === 'high',
      );
      for (const rep of extremeReports.slice(0, 3)) {
        alerts.push({
          id: `alert-report-${rep.id}`,
          type: 'fire_hazard' as const,
          title: `Flash Hotspot / Fire Hazard: ${rep.neighborhood}`,
          description: rep.description,
          severity:
            rep.severity === 'extreme'
              ? ('extreme' as const)
              : ('high' as const),
          timestamp: rep.reportedAt,
          tractName: rep.neighborhood,
        });
      }

      return c.json({ alerts });
    });

  return routes;
}

function createDefaultRepository(): SpatialRepositoryPort {
  return process.env.VERCEL === '1'
    ? new MemorySpatialRepository()
    : new DuckDBSpatialRepository();
}

export const apiApp = createApiApp();
export type AppType = typeof apiApp;
