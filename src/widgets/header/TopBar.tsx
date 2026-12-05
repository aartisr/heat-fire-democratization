import { Link, useRouterState } from '@tanstack/react-router';
import { useAtlasStore } from '../../entities/city/model/use-atlas-store.ts';

const NAV_ITEMS = [
  { to: '/explorer', label: 'Explorer' },
  { to: '/simulator', label: 'Simulator' },
  { to: '/equity-grid', label: 'Equity Grid' },
  { to: '/reports', label: 'Reports' },
] as const;

export function TopBar() {
  const openReportDialog = useAtlasStore((s) => s.openReportDialog);
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-8 border-b border-slate-200 bg-white px-6">
      <Link
        to="/explorer"
        className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
      >
        Urban Heat Commons
      </Link>

      <nav
        aria-label="Primary navigation"
        className="hidden md:flex items-center gap-6 text-sm font-medium"
      >
        {NAV_ITEMS.map((item) => {
          const isActive =
            pathname === item.to ||
            (pathname === '/' && item.to === '/explorer');
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`relative py-1 whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                isActive
                  ? 'text-slate-900 font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-blue-700"
                />
              )}
            </Link>
          );
        })}
      </nav>

      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={() => openReportDialog('report')}
          className="cursor-pointer whitespace-nowrap shrink-0 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white transition-colors duration-150 hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          Report Heat
        </button>
      </div>
    </header>
  );
}
