import { Link } from "@tanstack/react-router";
import type { CityCapabilityPresentation } from "../lib/city-capability-presentation";

export type CityExperienceView = "read" | "explore" | "audit";

type CityExperienceNavigationProps = {
  cityId: string;
  cityName: string;
  view: CityExperienceView;
  isBundled: boolean;
  presentation?: CityCapabilityPresentation;
};

const items: Array<{ view: CityExperienceView; label: string; description: string }> = [
  { view: "read", label: "1 · Read", description: "Understand the city evidence" },
  { view: "explore", label: "2 · Explore", description: "Inspect the map and areas" },
  { view: "audit", label: "3 · Audit", description: "Check sources and limits" },
];

export function CityExperienceNavigation({ cityId, cityName, view, isBundled, presentation }: CityExperienceNavigationProps) {
  const context = presentation?.state === "candidate_review"
    ? "Read what is verified, explore the study boundary, then audit the candidate and its release gates."
    : presentation?.state === "boundary_ready"
      ? "Use the verified boundary for orientation, then review what evidence is still required."
      : isBundled
    ? "Use the same three steps for every ready city: read the brief, explore the map, then audit the evidence."
    : "Use the same three steps for every city. Upload or register local data when the readiness panel asks for it.";

  return (
    <nav className="city-experience-navigation" aria-label={`${cityName} evidence experience`}>
      <div className="city-experience-navigation-copy">
        <span className="eyebrow">How to use this city</span>
        <p>{context}</p>
      </div>
      <div className="city-experience-navigation-tabs" aria-label="Choose how to use this city evidence">
        {items.map((item) => (
          <Link
            key={item.view}
            to="/cities/$cityId"
            params={{ cityId }}
            search={{ view: item.view }}
            aria-current={view === item.view ? "page" : undefined}
            className={view === item.view ? "active" : undefined}
          >
            <strong>{item.label}</strong>
            <span>{item.description}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
