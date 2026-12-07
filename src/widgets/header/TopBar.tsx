import { Link, useRouterState } from '@tanstack/react-router';
import { Building2, ChevronDown } from 'lucide-react';
import { useAtlasStore } from '../../entities/city/model/use-atlas-store.ts';
import type { CityId } from '../../shared/schemas/heat.ts';

const CITIES: { id: CityId; label: string; state: string }[] = [
  { id: 'phoenix', label: 'Phoenix', state: 'AZ' },
  { id: 'nyc', label: 'New York City', state: 'NY' },
  { id: 'la', label: 'Los Angeles', state: 'CA' },
];

const NAV_ITEMS = [
  { to: '/explorer', label: 'Explorer' },
  { to: '/simulator', label: 'Simulator' },
  { to: '/equity-grid', label: 'Equity Grid' },
  { to: '/reports', label: 'Reports' },
  { to: '/methods', label: 'Methods & Impact' },
] as const;

export function TopBar() {
  const openReportDialog = useAtlasStore((s) => s.openReportDialog);
  const activeCityId = useAtlasStore((s) => s.activeCityId);
  const setActiveCity = useAtlasStore((s) => s.setActiveCity);
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const handleCityChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextCity = e.target.value as CityId;
    setActiveCity(nextCity);
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      params.set('city', nextCity);
      const query = params.toString();
      const newUrl = `${window.location.pathname}${query ? `?${query}` : ''}`;
      window.history.replaceState({}, '', newUrl);
    }
  };

  return (
    <header className="flex min-h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 py-2 sm:px-4 md:h-14 md:flex-nowrap md:gap-6 md:px-6 md:py-0">
      <div className="flex min-w-0 flex-1 items-center gap-3 md:gap-4">
        <Link
          to="/explorer"
          className="min-w-0 truncate text-sm font-bold tracking-tight text-slate-900 sm:text-base md:shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          Urban Heat Commons
        </Link>

        {/* Persistent City Switcher Dropdown */}
        <div className="relative hidden items-center md:flex">
          <div className="pointer-events-none absolute left-2.5 flex items-center text-slate-500">
            <Building2 className="h-3.5 w-3.5" />
          </div>
          <select
            aria-label="Select metropolitan atlas city"
            value={activeCityId}
            onChange={handleCityChange}
            className="h-8 cursor-pointer appearance-none rounded-md border border-slate-200 bg-slate-50 pl-8 pr-7 text-xs font-medium text-slate-800 shadow-2xs hover:bg-slate-100 focus:border-blue-500 focus:bg-white focus:outline-none"
          >
            {CITIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}, {c.state}
              </option>
            ))}
          </select>
          <div className="pointer-events-none absolute right-2 flex items-center text-slate-400">
            <ChevronDown className="h-3 w-3" />
          </div>
        </div>
      </div>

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
          className="cursor-pointer whitespace-nowrap rounded-md bg-blue-700 px-3 py-2 text-xs font-medium text-white transition-colors duration-150 hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 sm:px-4"
        >
          Report Heat
        </button>
      </div>
    </header>
  );
}
