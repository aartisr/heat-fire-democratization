import "./solution-suite.css";
import { useState } from "react";

import UpgradeToTen from "../components/UpgradeToTen";

export function SolutionSuitePage() {
  const [activeTool, setActiveTool] = useState(() => {
    if (typeof window === "undefined") return "city-input";
    const tool = new URLSearchParams(window.location.search).get("tool");
    return tool && tool.trim() ? tool.trim() : "city-input";
  });
  return <main className="page-stack solution-suite-page"><UpgradeToTen activeTool={activeTool} onChooseTool={setActiveTool} /></main>;
}
