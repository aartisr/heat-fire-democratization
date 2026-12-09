import { describe, expect, it } from "vitest";

import { inspectBoundaryGeojson } from "./boundary-upload";

const polygon = JSON.stringify({
  type: "Feature",
  properties: {},
  geometry: { type: "Polygon", coordinates: [[[77.5, 12.9], [77.6, 12.9], [77.6, 13.0], [77.5, 12.9]]] },
});

describe("boundary upload inspection", () => {
  it("returns a reusable structural preview", () => {
    expect(inspectBoundaryGeojson("boundary.geojson", polygon)).toMatchObject({
      geometryType: "Polygon",
      featureCount: 1,
      bounds: [77.5, 12.9, 77.6, 13],
      error: null,
    });
  });

  it("rejects non-boundary geometry", () => {
    const point = JSON.stringify({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [77.5, 12.9] } });
    expect(inspectBoundaryGeojson("point.geojson", point).error).toContain("Polygon or MultiPolygon");
  });

  it("rejects a boundary outside a configured city envelope", () => {
    expect(inspectBoundaryGeojson("boundary.geojson", polygon, [-71.25, 42.15, -70.8, 42.45]).error).toContain("outside");
  });
});
