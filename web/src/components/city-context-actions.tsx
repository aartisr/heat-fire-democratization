import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { getCityOnboardingContract } from "../lib/api";
import { CitySwitcher } from "./city-switcher";

/** Toolbar actions follow the same server-verified city capability contract as the page body. */
export function CityContextActions({ cityId }: { cityId: string }) {
  const contractQuery = useQuery({
    queryKey: ["city-onboarding-contract", cityId],
    queryFn: ({ signal }) => getCityOnboardingContract(cityId, signal),
    staleTime: 2 * 60_000,
  });
  const canPlan = Boolean(
    contractQuery.data?.ready
    && contractQuery.data.capabilities.actionReadiness
    && (contractQuery.data.capabilities.spectral || contractQuery.data.capabilities.thermal),
  );

  return (
    <>
      <CitySwitcher currentCityId={cityId} />
      {canPlan ? (
        <Link
          to="/scenarios"
          preload="intent"
          search={{ cityId, budgetUsd: undefined, focus: undefined, sourceLayer: undefined, selectedLabel: undefined }}
          className="button-link secondary"
        >
          Open scenarios for this city
        </Link>
      ) : contractQuery.data ? (
        <span className="city-capability-note" title="City-specific scenarios unlock after released evidence and action-readiness gates pass.">
          Scenarios not yet available
        </span>
      ) : null}
    </>
  );
}
