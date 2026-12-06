import { useQuery } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";

import { listCities } from "../lib/api";
import { normalizeCityKey } from "../lib/study-city";

type CitySwitcherProps = {
  currentCityId: string;
};

/** Persistent escape hatch for moving between city studies without losing context. */
export function CitySwitcher({ currentCityId }: CitySwitcherProps) {
  const citiesQuery = useQuery({ queryKey: ["cities"], queryFn: listCities, staleTime: 60_000 });
  const currentView = useRouterState({
    select: (state) => {
      const view = (state.location.search as { view?: unknown }).view;
      return view === "explore" || view === "audit" || view === "read" ? view : undefined;
    },
  });
  const cities = (citiesQuery.data ?? []).filter((city) => city.id !== "custom");
  const current = cities.find((city) => city.id === normalizeCityKey(currentCityId));
  const currentLabel = current?.name ?? currentCityId;

  return (
    <div className="city-switcher" aria-label="Current city and city navigation">
      <Link to="/cities" className="city-switcher-directory">All cities</Link>
      <span className="city-switcher-divider" aria-hidden="true">/</span>
      <details className="city-switcher-menu">
        <summary aria-label={`Switch city. Current city: ${currentLabel}`}>
          <span className="city-switcher-kicker">Current city</span>
          <strong>{currentLabel}</strong>
          <span className="city-switcher-chevron" aria-hidden="true">⌄</span>
        </summary>
        <div className="city-switcher-popover" role="menu">
          <div className="city-switcher-popover-heading"><span>Switch study</span><small>Keep your place, change the city</small></div>
          {cities.map((city) => {
            const active = city.id === normalizeCityKey(currentCityId);
            const isReady = city.releaseStage === "bundled" || city.bundled === true || city.status === "Ready";
            const isReview = !isReady && (city.releaseStage === "validated_review" || city.reviewCandidateAvailable === true || city.status === "Validated review");
            return (
              <Link
                key={city.id}
                to="/cities/$cityId"
                params={{ cityId: city.id }}
                search={{ view: currentView }}
                role="menuitem"
                className={active ? "active" : undefined}
                aria-current={active ? "page" : undefined}
              >
                <span><strong>{city.name}</strong><small>{city.region}</small></span>
                <span className={`city-switcher-status ${isReady ? "ready" : isReview ? "review" : "staged"}`}>{isReady ? "Ready" : isReview ? "Review" : "Staged"}</span>
              </Link>
            );
          })}
          <Link to="/cities" role="menuitem" className="city-switcher-see-all">View all cities →</Link>
        </div>
      </details>
    </div>
  );
}

