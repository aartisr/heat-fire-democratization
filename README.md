# Urban Heat Commons: Democratizing Climate Resilience & Thermal Equity

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-Ready-blue)](https://www.typescriptlang.org/)
[![React 19](https://img.shields.io/badge/React-19-cyan)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-CSS-teal)](https://tailwindcss.com/)

> *"Extreme urban heat is not merely a weather phenomenon; it is the deadliest and most inequitable consequence of modern urbanization. Urban Heat Commons was forged to strip away the monopoly on climate intelligence and return the power of survival to the neighborhoods bearing the heaviest thermal burden."*

---

## The Core Thesis: Why Democratizing Heat & Fire Mitigation is a Moral Imperative

For decades, high-resolution thermal infrared satellite telemetry, LiDAR canopy models, and climate microclimate simulations have been locked behind expensive enterprise GIS software, academic gatekeepers, and municipal silos. Meanwhile, low-income neighborhoods and historically marginalized communities—often starved of tree canopy and paved over with asphalt—absorb up to **5°C to 8°C higher surface temperatures** during heatwaves, triggering a cascade of heat stroke, cardiovascular crises, and wildfire vulnerability.

**Urban Heat Commons** shatters these barriers. By fusing NASA/Landsat satellite observations, USDA NAIP/LiDAR vegetation models, and crowdsourced IoT sensor telemetry into an open-source, lightning-fast geospatial platform, we put institutional-grade climate modeling directly into the hands of community organizers, frontline residents, urban planners, and global researchers. Heat mitigation is no longer a top-down luxury; it is a democratized public commons.

---

## Key Features & Capabilities

### 1. Multi-City Geospatial Thermal Explorer
- **Interactive 3D Mapbox/MapLibre Engine**: Explore metropolitan heat islands across **Phoenix (AZ)**, **New York City (NY)**, and **Los Angeles (CA)** with smooth 3D building extrusions and terrain tilt.
- **Dynamic Layer Legend & Granular Opacity Sliders**: Toggle and blend thermal surface anomalies, tree canopy coverage, and IoT sensor nodes with real-time visual fidelity.
- **Interactive Methodology Popovers**: Every layer features rich informational popovers explaining exact data origins—from Landsat-9 TIRS thermal infrared calibration to airborne LiDAR canopy height models.
- **URL State Persistence**: Share exact views instantly. Every zoom level, metropolitan selection, and active layer combination is synchronized directly to shareable URL search parameters.

### 2. Cooling Intervention Simulator & D3 Bar Chart
- **Real-Time Physics Domain Engine**: Simulate neighborhood-level microclimate cooling by dragging tree canopy expansion sliders (0% to +40%) alongside cool roof and reflective pavement retrofits.
- **Diminishing Marginal Returns Physics**: Modeled mathematically so that low-canopy industrial and frontline tracts achieve significantly higher cooling drops (-2°C) than already verdant neighborhoods.
- **Dynamic D3.2+ Bar Chart**: Responsive SVG bar chart featuring animated scales, gradient fills, top value labels with stroke halos, floating tooltips, and an instant toggle between **Cooling Drop (ΔT)** and **Before/After Surface Temperatures**.

### 3. Heat Vulnerability & Equity Priority Grid
- **Composite Heat Vulnerability Index (HVI)**: Ranks neighborhoods by combining surface temperature anomalies, lack of tree canopy, elderly/low-income population density, and baseline energy burden.
- **Virtualized High-Performance Data Table**: Built with TanStack Table for lightning-fast sorting, multi-tier priority filtering (Critical, Elevated, Moderate), and instant CSV dataset exports.

### 4. Citizen Science & IoT Sensor Reporting
- **Crowdsourced Thermal Observations**: Enable community residents to drop map pins, report extreme microclimate hot spots, upload ambient temperature estimates, and document vulnerable surface contexts (asphalt parking lots, barren bus stops).
- **LoRaWAN & Municipal Sensor Grid**: Monitor live microclimate nodes streaming ambient temperature, relative humidity, and battery health across neighborhoods.

---

## Architecture & Technology Stack

- **Frontend Framework**: React 19, TypeScript, Vite, Tailwind CSS v4.
- **Geospatial Visualization**: MapLibre GL JS & deck.gl (`@deck.gl/mapbox`, `@deck.gl/aggregation-layers`) for high-performance vector polygons and WebGL heatmaps.
- **Data Visualization**: D3.js (`d3-scale`, `d3-shape`, `d3-axis`) driving responsive, custom-styled SVG analytics.
- **State Management & Routing**: Zustand global store with TanStack Router and seamless browser history search parameter synchronization.
- **Backend & Persistence**: Node.js, Express, and spatial DuckDB database engine delivering lightning-fast geospatial queries.

---

## Join the Movement: Contributing to the Commons

Climate resilience cannot be built in isolation. Whether you are a frontline community organizer, a GIS scientist, a frontend developer, or a public health advocate, your voice and code make this platform stronger.

### How to Get Involved
1. **Fork the Repository**: Clone [heat-fire-democratization](https://github.com/aartisr/heat-fire-democratization) to your local environment.
2. **Install Dependencies**: Run `bun install` or `npm install`.
3. **Launch Development Server**: Run `npm run dev` to start the live Vite server on port 3000.
4. **Submit Pull Requests**: Add new city datasets, refine microclimate cooling algorithms, or enhance accessibility features.

---

## License

Distributed under the **MIT License**. See `LICENSE` for more information.

> *"When communities hold the map of their own survival, climate justice becomes unstoppable."*
