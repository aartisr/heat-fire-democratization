# Reading the Urban Heat Map, One Layer at a Time

**An illustrated, evidence-bounded guide to urban thermal equity**
*Urban Heat Democratization · November 2026*  
*By Aarti S Ravikumar*

> **The Core Idea in One Sentence:**  
> A surface temperature snapshot, a mathematical network bottleneck, and a least-cost cooling access deficit are three distinct physical and analytical phenomena. Visualizing them through decoupled, inspectable layers empowers communities, planners, and scientists to interrogate model assumptions *before* committing capital or making policy claims.

---

![Figure 1. Four distinct layers answer different questions. Turn them on one at a time, read their sources and limits, then compare them.](./map_overlay_guide_assets/01_layer_stack.svg)

---

## 1. What is an Overlay? The Epistemology of Urban Maps

Imagine a translucent pane placed over a physical city map. On the first sheet, you draw municipal boundaries. On the second, you color satellite-estimated surface temperatures. On a third, you mark vulnerable transit corridors derived from a mathematical network model. 

Each sheet is an **overlay** or **layer**. By separating these layers rather than merging them into a single mysterious "heat risk score," the Urban Heat Democratization platform reveals the provenance of every pixel. A colored grid square represents a modeled study cell—not an individual person, a thermometer at every coordinate, or an approved construction site.

The platform classifies spatial evidence into three rigorous epistemological tiers:
1. **Geography**: Empirical municipal boundaries (`boston_boundary_precise.geojson`).
2. **Thermal Study Rasters**: Prepared LST-shaped arrays. The currently bundled Boston arrays are explicitly synthetic fixtures; a real satellite layer requires a scene identifier, QA record, georeferencing, and source metadata.
3. **Derived Spectral & Network Overlays**: Computational graph products, including the bundled Cheeger bottleneck and cooling-access artifacts, derived from explicit, inspectable rules.

| What You See on the Map | The Question It Answers | What It Does **Not** Establish |
| :--- | :--- | :--- |
| **City Outline & Study Area** | Where is the map looking? | Heat stress, population vulnerability, or environmental exposure. |
| **Thermal Surface Cells** | Which study cells have higher values in the selected fixture or observed surface-temperature product? | Ground-level air temperature ($T_{air}$), relative humidity, or occupant physiological exposure. |
| **Heat-Corridor Flags** | Which cells fall in the hottest 15% of that thermal array? | A literal wind corridor or an active atmospheric draft pathway. |
| **Red Cheeger Bottleneck Cells** | Where does the thermal-cooling network graph have a weak structural seam? | A physical barrier to air flow or a verified intervention priority site. |
| **Blue Cooling-Constraint Cells** | Which cells have higher modeled resistance to inferred green/cool sinks? | ADA accessibility, park opening hours, indoor air conditioning capacity, or safe pedestrian paths. |
| **Action-Readiness Colors** | Where do model signals suggest a preliminary feasibility check? | An approved capital project, cost-benefit guarantee, or measured microclimate cooling impact. |

---

## 2. Step 1: Place & Thermal Surface Heat

### Step-by-Step Visual Walkthrough

```
[ Municipal Boundary ]  --> Defines spatial clipping extent (boston_boundary_precise.geojson)
        │
        ▼
[ Synthetic LST Grids ] --> Landsat (100m) & ECOSTRESS (70m) raster arrays
        │
        ▼
[ 85th Percentile Rule ] --> Flags hottest 15% of cells as thermal corridors
```

* **Step 1 — Outline the place.** The app reads Boston's municipal boundary from `data/boston_boundary_precise.geojson` and projects a standardized study grid. Those vector lines represent geographic jurisdiction, not calculated heat scores.
* **Step 2 — Open one thermal array.** The bundled `landsat_lst.npy` and `ecostress_lst.npy` datasets are 32×32 synthetic Gaussian fixtures mapped across a fixed Boston bounding box. They are useful for demonstrating the interface and graph workflow, not for claiming observed Boston temperatures.
* **Step 3 — Mark the hotter cells.** The system computes the 85th-percentile threshold across valid cells. Pixels at or above this threshold receive a heat-corridor flag (representing the roughly hottest 15% of study cells for that sensor pass).

![Figure 2. Thermal thresholding applied independently to each synthetic array.](./map_overlay_guide_assets/03_thermal_threshold.svg)

A parent, teacher, or public health worker can use this workflow to ask which neighborhood play spaces experience intense surface heating and deserve immediate shade investment and ground-level thermometer checks.

---

## 3. Step 2: The Red Cheeger Bottleneck Layer (Spectral Graph Theory)

### The simple mathematical idea

Instead of looking only for the hottest individual pixels, the platform asks whether nearby study cells form a weakly connected part of the chosen mathematical network. This uses **spectral graph theory**.

1. **Make a network:** each valid raster cell becomes a dot, and neighboring cells are connected. In the active pipeline, connection strength uses local thermal change and, when available, nearby NDVI. It is a model value—not measured airflow or walking access.
2. **Measure the network:** the second eigenvalue of the normalized Laplacian summarizes how strongly this chosen network is connected. It does not measure ventilation or prove that heat is trapped.
3. **Find a weak seam:** cells are ordered with the Fiedler vector, and the system checks cuts along that order:
   $$\phi(G) = \min_{S \subset V} \frac{E(S, \bar{S})}{\min(\text{vol}(S), \text{vol}(\bar{S}))}$$
4. **Bottleneck priority:** boundary cells can receive a 0–100 planning score combining normalized heat (65%) and poor modeled access (35%).

```
[ Grid Cells & Adjacency ] ---> [ Model connection strength ]
                                            │
                                            ▼
[ Red Bottleneck Cells (18 features) ] <--- [ Fiedler Vector & Conductance Sweep ($\phi$) ]
```

![Figure 3. Spectral graph partitioning and conductance sweep.](./map_overlay_guide_assets/04_graph_split.svg)

* **Why useful?** It identifies a weak seam in the chosen model and gives people a clear place to investigate. It does not prove that the location is the hottest, most dangerous, or best place to build.

---

## 4. Step 3: The Blue Cooling-Access Layer (Explained in Layman's Terms)

### What is the Cooling Access Surface?

In simple terms, it asks: **How easily can one study cell connect to a cooler or greener cell in the model?** It does not measure a person’s actual walk, a sidewalk, safety, disability access, or whether a cooling center is open.

### Mathematical & Algorithmic Walkthrough
1. **Choose modeled cool/green points:** the active pipeline uses the upper NDVI 95th percentile or lower LST 5th percentile, when those inputs are available.
2. **Give each connection a cost:** cost is geometric length divided by modeled conductance, $c_{ij}=\ell_{ij}/w_{ij}$.
3. **Find the cheapest modeled route:** Dijkstra’s algorithm finds the least-cost connection from each cell to the nearest inferred sink.
4. **Turn distance into a score:** the result is normalized for the overlay. Higher modeled access means an easier connection; higher resistance/constraint means a harder one.

```
[ Cooling Sinks ] ---> [ Modeled route cost ($c_{ij}=\ell_{ij}/w_{ij}$) ]
                                      │
                                      ▼
[ Cooling Access (117 cells) ] <--- [ Dijkstra Shortest-Path Tree Optimization ]
```

![Figure 4. Least-cost cooling access routing.](./map_overlay_guide_assets/05_access_path.svg)

* **Why useful?** It prompts residents and planners to check whether a place that looks cool or green is also connected in the model. Real access still needs local verification.

---

## 5. Step 4: Actual Exported Boston Overlays (Cheeger Bottlenecks vs. Cooling Access)

![Figure 5. Actual bundled Boston polygons: Cheeger bottleneck features (red) and cooling-access constraint cells (blue).](./map_overlay_guide_assets/02_boston_overlays.svg)

The bundled Boston analysis features **18 precise boundary polygon features**, **18 Cheeger bottleneck features (red)**, and **117 cooling-access constraint cells (blue)**. The map visualizes these model outputs, not ground-verified casualty forecasts. Comparing red bottleneck cells against blue cooling access cells illustrates how different mathematical lenses highlight complementary aspects of urban thermal vulnerability.

## 5A. Action-readiness areas: a place to investigate first

![Figure 6. Action readiness is a verification pathway: it highlights a study cell for investigation, then sends the user to local checks before any action is proposed.](./map_overlay_guide_assets/06_action_readiness.svg)

### The simple explanation

An **Action-readiness area** is a place where the map says: **“This area deserves a closer look.”** It is not saying: “Build here now.”

The layer displays an **investigation signal** from 0 to 100. A higher number means the study package has supplied a stronger reason to inspect that cell’s heat, cooling-access, and local context. It does not mean that an intervention is approved, affordable, guaranteed to cool the area, or proven to improve health.

### How the displayed signal is calculated

The map does not invent a new score. It reads the property already attached to each GeoJSON study cell:

1. Use `street_intervention_signal` if the package provides it.
2. Otherwise use `priority` as a fallback.
3. If neither exists, use `0`.

The frontend then colors the value with a simple scale:

| Signal | Color | Plain-English meaning |
| ---: | --- | --- |
| 0–34 | Gray/yellow | Lower reason to investigate first |
| 35–59 | Yellow | Some evidence deserves review |
| 60–79 | Orange | Stronger reason to investigate |
| 80–100 | Red | Strongest supplied investigation signal |

This color mapping is implemented in [`web/src/components/city-heat-map.tsx`](../web/src/components/city-heat-map.tsx). Hovering shows **“Investigation signal”**; clicking links the user back to the associated evidence cell.

The exact upstream formula for `street_intervention_signal` belongs to the city artifact that created the GeoJSON. The current map renderer does not calculate a new blend from temperature, ownership, cost, sidewalks, safety, or community priorities. If the artifact does not document its upstream formula, the safest interpretation is simply: **“the package supplied this cell as deserving a feasibility check.”**

This is different from the Python pipeline’s **Cheeger bottleneck priority**:

$$
P_i = 0.65H_i + 0.35(1-A_i),
$$

where $H_i$ is normalized heat and $A_i$ is modeled cooling access, with the result retained on the selected bottleneck boundary. Cheeger priority and Action readiness may be related, but they are not automatically the same score.

### How a layperson should use it

Use an Action-readiness cell as the beginning of a short checklist:

1. **Look at the evidence:** What heat and cooling-access signals produced the highlight?
2. **Look at the real place:** Is this a street, park edge, school, transit stop, or private parcel?
3. **Check reality:** Who owns it? Is it safe, accessible, maintained, and usable?
4. **Ask the community:** Do residents recognize the problem or see a different priority?
5. **Plan carefully:** Only after those checks should a team discuss an intervention, cost, and a way to measure results.

The accurate conclusion is: **“This area is worth investigating first.”** It is not: **“This is the best place to build,” “people cannot reach cooling,”** or **“this project will lower temperature.”**

### Five questions about an Action-readiness area—with model answers

These are example answers a student, resident, or presenter can give while explaining a highlighted cell. They are model answers because the exact response should be updated when local evidence is reviewed.

1. **What is colored here—an observation, a model score, or a proposed action?**

   **Model answer:** “This is a model-based investigation signal. It is not a thermometer reading and it is not a construction proposal. It tells us that this cell deserves a closer look because the study package has linked it to heat or cooling-access evidence.”

2. **What input and date produced it, and what does one cell represent?**

   **Model answer:** “The cell comes from the city package’s GeoJSON study artifact. Its meaning depends on the source thermal data, cooling-access layer, date, spatial resolution, mask, and graph settings recorded in the package metadata. Before acting, we should check those details instead of treating the colored polygon as a live street-level measurement.”

3. **How was the Action-readiness signal calculated?**

   **Model answer:** “The map reads a supplied `street_intervention_signal` from the study cell. If that field is missing, it falls back to `priority`; if both are missing, it uses zero. The map then converts the 0–100 signal into colors. The frontend does not calculate ownership, cost, safety, walkability, or expected temperature reduction.”

4. **What would make this area genuinely ready for action?**

   **Model answer:** “The map signal alone is not enough. We would need to verify the real location, ownership, safety, accessibility, maintenance, shade conditions, cooling resources, costs, permissions, and community priorities. We would also need a clear plan for measuring whether an intervention actually helped.”

5. **What should we say—and what should we avoid saying—about this area?**

   **Model answer:** “We can say, ‘This area is worth investigating first under the stated model.’ We should not say, ‘This is the best place to build,’ ‘people cannot reach cooling,’ or ‘this project will lower temperature,’ because the current layer does not prove any of those claims.”

---

## 6. Five Questions Anyone Can Ask While Looking at a Cell

1. **What is colored here—an observation, a model score, or a proposed action?**
2. **What input and date produced it, and what geographic area does one square represent?**
3. **Would a different graph rule, threshold, or cooling-sink definition change the result?**
4. **What do people who use this place know that the map cannot see?**
5. **What small, measurable next step would help us decide?**

---

## 7. How to Verify or Reproduce this Guide

All calculations, array parsers, and GeoJSON exports are inspectable in the repository:
* Map geometry & server routes: `server/cityMaps.ts`, `server/cityData.ts`
* Frontend map controls: `web/src/components/city-heat-map.tsx`
* Bundled GeoJSON overlays: `data/boston_boundary_precise.geojson`, `data/boston_research_cheeger_bottleneck.geojson`, `data/boston_research_cooling_access_cells.geojson`
* Thermal rasters & metadata: `data/thermal/`, `data/metadata/thermal_sources.json`

**Most Important Limit:** None of these layers proves a person was harmed, a cooling site was usable, or an intervention worked. Those claims require field observations, community review, and rigorous outcome evaluation. The map earns trust when it helps people make those checks visible and transparent.
