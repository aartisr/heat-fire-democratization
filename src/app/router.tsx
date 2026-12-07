import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  RouterProvider,
  useRouterState,
} from '@tanstack/react-router';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  FileText,
  Grid3X3,
  Map as MapIcon,
  ShieldCheck,
} from 'lucide-react';
import { lazy, Suspense, useEffect } from 'react';
import { ApiClientError } from '../shared/api/client.ts';
import { useAtlasStore } from '../entities/city/model/use-atlas-store.ts';
import { ReportSubmitDialog } from '../features/citizen-reporting/ReportSubmitDialog.tsx';
import { EmergencyAlertWidget } from '../features/emergency-alerts/EmergencyAlertWidget.tsx';
import { TopBar } from '../widgets/header/TopBar.tsx';
import { RequestStatus } from '../widgets/request-status/RequestStatus.tsx';

const EquityGridPage = lazy(() =>
  import('../pages/EquityGridPage.tsx').then(({ EquityGridPage }) => ({
    default: EquityGridPage,
  })),
);
const ExplorerPage = lazy(() =>
  import('../pages/ExplorerPage.tsx').then(({ ExplorerPage }) => ({
    default: ExplorerPage,
  })),
);
const ReportsPage = lazy(() =>
  import('../pages/ReportsPage.tsx').then(({ ReportsPage }) => ({
    default: ReportsPage,
  })),
);
const SimulatorPage = lazy(() =>
  import('../pages/SimulatorPage.tsx').then(({ SimulatorPage }) => ({
    default: SimulatorPage,
  })),
);
const MethodsPage = lazy(() =>
  import('../pages/MethodsPage.tsx').then(({ MethodsPage }) => ({
    default: MethodsPage,
  })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) =>
        error instanceof ApiClientError && error.retryable
          ? failureCount < 2
          : false,
      refetchOnWindowFocus: false,
    },
  },
});

function MobileNavStrip() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const items = [
    { to: '/explorer', label: 'Explore', Icon: MapIcon },
    { to: '/simulator', label: 'Simulate', Icon: BarChart3 },
    { to: '/equity-grid', label: 'Equity', Icon: Grid3X3 },
    { to: '/reports', label: 'Reports', Icon: FileText },
    { to: '/methods', label: 'Methods', Icon: ShieldCheck },
  ] as const;

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 flex items-stretch justify-around border-t border-slate-200 bg-white/95 px-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_18px_rgba(15,23,42,0.08)] backdrop-blur-md md:hidden"
    >
      {items.map((item) => {
        const active =
          pathname === item.to || (pathname === '/' && item.to === '/explorer');
        return (
          <Link
            key={item.to}
            to={item.to}
            className={`flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-blue-700 ${
              active ? 'font-semibold text-blue-700' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <item.Icon className="h-4 w-4" aria-hidden="true" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function RootLayout() {
  const toastMessage = useAtlasStore((s) => s.toastMessage);
  const clearToast = useAtlasStore((s) => s.clearToast);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => {
      clearToast();
    }, 3600);
    return () => clearTimeout(timer);
  }, [toastMessage, clearToast]);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <TopBar />
      <RequestStatus />
      <MobileNavStrip />
      <div className="flex-1 pb-14 md:pb-0">
        <Suspense
          fallback={
            <div className="flex min-h-[calc(100dvh-6rem)] items-center justify-center bg-slate-50 text-sm text-slate-500 md:min-h-[calc(100vh-3.5rem)]">
              Loading workspace…
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </div>
      <ReportSubmitDialog />
      <EmergencyAlertWidget />

      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.18 }}
            role="status"
            className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-md border border-slate-200 bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg"
          >
            <span>{toastMessage}</span>
            <button
              type="button"
              onClick={clearToast}
              className="cursor-pointer text-slate-300 hover:text-white"
            >
              Dismiss
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const rootRoute = createRootRoute({
  component: RootLayout,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: ExplorerPage,
});

const explorerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/explorer',
  component: ExplorerPage,
});

const simulatorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/simulator',
  component: SimulatorPage,
});

const coolingDashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/cooling-dashboard',
  component: SimulatorPage,
});

const equityGridRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/equity-grid',
  component: EquityGridPage,
});

const reportsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/reports',
  component: ReportsPage,
});

const methodsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/methods',
  component: MethodsPage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  explorerRoute,
  simulatorRoute,
  coolingDashboardRoute,
  equityGridRoute,
  reportsRoute,
  methodsRoute,
]);

export const router = createRouter({ routeTree });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

export function AppProviders() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
