import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { createColumnHelper, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { Link } from "@tanstack/react-router";

import { WorkflowHeader } from "../components/workflow-header";
import { listCities, listCityExperiences, listRuns } from "../lib/api";
import type { RunRecord } from "../lib/types";
import { buildBundledCityIds, getFirstBundledExperience } from "../lib/city-readiness";

const columnHelper = createColumnHelper<RunRecord>();
const EMPTY_RUN_ROWS: RunRecord[] = [];

export function RunsPage() {
  const runsQuery = useQuery({ queryKey: ["runs"], queryFn: () => listRuns() });
  const citiesQuery = useQuery({ queryKey: ["cities"], queryFn: listCities });
  const experiencesQuery = useQuery({ queryKey: ["city-experiences"], queryFn: listCityExperiences });
  const runs = runsQuery.data ?? EMPTY_RUN_ROWS;

  const columns = useMemo(() => [
    columnHelper.accessor("id", {
      header: "Run ID",
      cell: (info) => <Link to="/runs/$runId" params={{ runId: info.getValue() }}>{info.getValue()}</Link>,
    }),
    columnHelper.accessor("cityId", { header: "City" }),
    columnHelper.accessor("scenario", { header: "Scenario" }),
    columnHelper.accessor("queueJobId", {
      header: "Queue Job",
      cell: (info) => info.getValue() ?? "N/A",
    }),
    columnHelper.accessor("status", { header: "Status" }),
    columnHelper.accessor("progress", { header: "Progress", cell: (info) => `${info.getValue()}%` }),
    columnHelper.accessor("updatedAt", { header: "Updated" }),
  ], []);

  const bundledCityIds = buildBundledCityIds(citiesQuery.data ?? []);
  const bundledRuns = runs.filter((run) => bundledCityIds.has(run.cityId));
  const featuredBundledCity = getFirstBundledExperience(citiesQuery.data ?? [], experiencesQuery.data ?? []) ?? experiencesQuery.data?.[0];
  const queued = runs.filter((run) => run.status === "queued" || run.status === "running").length;

  const table = useReactTable({
    data: runs,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <section className="page-stack runs-page">
      <WorkflowHeader wide eyebrow="Runs" title="Track analysis jobs, outputs, and the evidence trail." description="This registry keeps the app honest: you can see what ran, what finished, and which workflows still need attention." />

      <div className="panel-grid two-col premium-story-grid">
        <article className="panel-card premium-section-card">
          <h2>Registry snapshot</h2>
          <div className="metric-list">
            <div><span>Total runs</span><strong>{runsQuery.data?.length ?? 0}</strong></div>
            <div><span>Bundled-city runs</span><strong>{bundledRuns.length}</strong></div>
            <div><span>Queued or active</span><strong>{queued}</strong></div>
          </div>
        </article>
        <article className="panel-card premium-section-card">
          <h2>Trace a run to its source</h2>
          <p className="muted">
            Inspect a run row to review attached artifacts, then follow the linked city or scenario for verified unit costs and benchmark anchors.
          </p>
          <div className="quick-links">
            {featuredBundledCity ? (
              <Link to="/cities/$cityId" params={{ cityId: featuredBundledCity.cityId }} className="button-link">Open bundled city</Link>
            ) : null}
            <Link to="/scenarios" search={{ cityId: undefined, budgetUsd: undefined, focus: undefined, sourceLayer: undefined, selectedLabel: undefined }} className="button-link secondary">Test scenarios</Link>
          </div>
        </article>
      </div>

      <article className="panel-card premium-section-card">
        <h2>Run index</h2>
        <p className="muted">Run entries are intentionally lean; the evidence trail lives in the scenario and benchmark views they came from.</p>
        <div className="table-shell">
          <table>
            <thead>
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => (
                    <th key={header.id}>{header.isPlaceholder ? null : header.column.columnDef.header as string}</th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => (
                <tr key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id}>{cell.renderValue() as React.ReactNode}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
    </section>
  );
}
