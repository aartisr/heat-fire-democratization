import { useState } from "react";
import "./lab-enhancements.css";

interface InterventionIconItem {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  iconPath: string;
  targetReduction: string;
  waterBenefit: string;
  costTier: string;
}

const interventions: InterventionIconItem[] = [
  {
    id: "green-roof",
    title: "Green Roof Systems",
    subtitle: "Extensive & Intensive Vegetation",
    description:
      "Replaces conventional dark roofing with sedum and drought-resistant plantings, buffering surface temperatures via evapotranspiration and reducing building cooling loads.",
    iconPath: "/icons/green_roof.svg",
    targetReduction: "2.1°C – 4.5°C surface drop",
    waterBenefit: "60–80% stormwater retention",
    costTier: "Moderate-High Capital",
  },
  {
    id: "permeable-pavement",
    title: "Permeable Pavement",
    subtitle: "Porous Asphalt & Interlocking Pavers",
    description:
      "Allows stormwater to percolate through sub-base aggregates, preventing heat accumulation on parking and pedestrian corridors while cooling subsurface strata.",
    iconPath: "/icons/permeable_pavement.svg",
    targetReduction: "1.5°C – 3.0°C ambient drop",
    waterBenefit: "100% surface runoff filtration",
    costTier: "Moderate Capital",
  },
  {
    id: "urban-forest",
    title: "Urban Forest Canopy",
    subtitle: "Multi-layered Native Tree Planting",
    description:
      "Establishes multi-tiered canopy cover along streets and plazas, providing direct solar radiation interception and extensive microclimate shade zones.",
    iconPath: "/icons/urban_forest.svg",
    targetReduction: "3.0°C – 7.2°C ambient reduction",
    waterBenefit: "High evapotranspiration flux",
    costTier: "Low Capital / High Maintenance",
  },
  {
    id: "cool-roof",
    title: "Cool Roofs & High-Albedo",
    subtitle: "High Solar Reflectance Coatings",
    description:
      "Applies high-albedo elastomeric coatings or reflective single-ply membranes to reject solar radiation and prevent urban heat island absorption.",
    iconPath: "/icons/cool_roof.svg",
    targetReduction: "3.5°C – 6.0°C roof temp drop",
    waterBenefit: "Neutral (Direct thermal reflection)",
    costTier: "Low Capital",
  },
  {
    id: "blue-infrastructure",
    title: "Blue Infrastructure & Misting",
    subtitle: "Water Basins, Fountains & Bioswales",
    description:
      "Integrates reflective water bodies, bioswales, and micro-misting cooling nodes that leverage latent heat of vaporization to cool adjacent pedestrian corridors.",
    iconPath: "/icons/blue_infrastructure.svg",
    targetReduction: "2.5°C – 5.0°C localized cooling",
    waterBenefit: "Enhanced urban water recycling",
    costTier: "High Capital",
  },
];

export function CoolingInterventionsGallery() {
  const [selectedId, setSelectedId] = useState<string>("green-roof");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const selected = interventions.find((i) => i.id === selectedId) ?? interventions[0];

  const handleCopySvg = async (path: string, id: string) => {
    try {
      const res = await fetch(path);
      const svgText = await res.text();
      await navigator.clipboard.writeText(svgText);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2500);
    } catch {
      // Clipboard may be blocked in restricted frames.
    }
  };

  return (
    <section className="panel-card cooling-icons-card" aria-label="Cooling intervention SVG icon library">
      <div className="cooling-icons-header">
        <div>
          <span className="eyebrow">Cooling Intervention Icon Suite · 5 High-Contrast Vector SVG Icons</span>
          <h2 className="cooling-icons-title">Urban Heat Mitigation Visual Standards</h2>
          <p className="cooling-icons-subtitle">
            High-contrast SVG icons designed for urban heat intervention planning, GIS dashboards, and policy briefs.
          </p>
        </div>
      </div>

      <div className="cooling-icons-grid">
        {interventions.map((item) => {
          const isSelected = item.id === selectedId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              className={`cooling-icon-tile ${isSelected ? "is-selected" : ""}`}
              aria-pressed={isSelected}
            >
              <div className="cooling-icon-thumb">
                <img src={item.iconPath} alt={item.title} />
              </div>
              <h3>{item.title}</h3>
              <small>{item.targetReduction}</small>
            </button>
          );
        })}
      </div>

      <div className="cooling-detail-panel">
        <div className="cooling-detail-preview">
          <div className="cooling-detail-preview-box">
            <img src={selected.iconPath} alt={selected.title} />
          </div>
          <div className="cooling-detail-actions">
            <a href={selected.iconPath} download={`${selected.id}.svg`} className="button-link secondary">
              Download SVG
            </a>
            <button
              type="button"
              onClick={() => void handleCopySvg(selected.iconPath, selected.id)}
              className="button-link"
            >
              {copiedId === selected.id ? "Copied!" : "Copy SVG"}
            </button>
          </div>
        </div>

        <div>
          <span className="eyebrow">{selected.subtitle}</span>
          <h3 className="cooling-icons-title">{selected.title}</h3>
          <p className="cooling-icons-subtitle">{selected.description}</p>

          <div className="cooling-detail-metrics">
            <div className="cooling-detail-metric">
              <span>Thermal Impact</span>
              <strong>{selected.targetReduction}</strong>
            </div>
            <div className="cooling-detail-metric">
              <span>Hydrological Benefit</span>
              <strong>{selected.waterBenefit}</strong>
            </div>
            <div className="cooling-detail-metric">
              <span>Implementation Tier</span>
              <strong>{selected.costTier}</strong>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
