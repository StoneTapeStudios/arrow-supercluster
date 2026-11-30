// @vitest-environment jsdom
// Runs the hook against the real engine. Kept separate from
// useArrowClusters.test.ts because vi.mock is file-scoped.
import { describe, it, expect } from "vitest";
import { renderHook } from "@testing-library/react";
import { useArrowClusters, type UseArrowClustersOptions } from "../src/index";
import {
  buildArrowTable,
  buildTableWithRange,
  generateTestPoints,
} from "../../arrow-supercluster/tests/test-utils";

type Bounds = [number, number, number, number];

const world: Bounds = [-180, -85, 180, 85];
const sum = (values: ArrayLike<number>) =>
  Array.from(values).reduce((total, v) => total + v, 0);
const sortedIds = (ids: ArrayLike<number>) =>
  Array.from(ids).sort((a, b) => a - b);

function renderClusters(initialProps: UseArrowClustersOptions) {
  return renderHook(
    (props: UseArrowClustersOptions) => useArrowClusters(props),
    {
      initialProps,
    },
  );
}

describe("useArrowClusters with the real engine", () => {
  const points = generateTestPoints(500);

  it("accounts for every row at world bounds", () => {
    const table = buildArrowTable(points);
    const { result } = renderClusters({ table, bounds: world, zoom: 3 });

    const clusters = result.current.clusters!;
    expect(sum(clusters.pointCounts)).toBe(table.numRows);
    expect(Array.from(clusters.isCluster)).toContain(1);
  });

  it("counts only in-range rows with rangeColumn and filterRange", () => {
    const values = points.map((_, i) => i % 100);
    const filterRange: [number, number] = [20, 49];
    const expected = values.filter(
      (v) => v >= filterRange[0] && v <= filterRange[1],
    ).length;

    const { result } = renderClusters({
      table: buildTableWithRange(points, values),
      options: { histogramBins: 0 }, // exact leaf-walk counts
      rangeColumn: "value",
      bounds: world,
      zoom: 3,
      filterRange,
    });

    expect(sum(result.current.clusters!.filteredPointCounts)).toBe(expected);
  });

  it("leaves earlier results unchanged after a later query", () => {
    const table = buildArrowTable(points);
    const { result, rerender } = renderClusters({
      table,
      bounds: world,
      zoom: 3,
    });
    const engine = result.current.supercluster;
    const first = result.current.clusters!;
    const snapshot = {
      ids: Array.from(first.ids),
      positions: Array.from(first.positions),
      pointCounts: Array.from(first.pointCounts),
    };

    rerender({ table, bounds: [0, 0, 90, 60], zoom: 3 });

    // Same engine, so the second query reused the buffers the first one wrote.
    expect(result.current.supercluster).toBe(engine);
    expect(Array.from(result.current.clusters!.ids)).not.toEqual(snapshot.ids);
    expect(Array.from(first.ids)).toEqual(snapshot.ids);
    expect(Array.from(first.positions)).toEqual(snapshot.positions);
    expect(Array.from(first.pointCounts)).toEqual(snapshot.pointCounts);
  });

  it("returns both sides of an antimeridian-crossing viewport", () => {
    // Tokyo and Sydney sit east of the antimeridian split, San Francisco west of it.
    const table = buildArrowTable([
      [139.69, 35.69],
      [151.21, -33.87],
      [-122.42, 37.78],
    ]);
    const zoom = 17; // above maxZoom, so individual points are returned
    const { result, rerender } = renderClusters({
      table,
      bounds: [90, -60, 270, 60],
      zoom,
    });
    const crossing = sortedIds(result.current.clusters!.ids);

    rerender({ table, bounds: [90, -60, 180, 60], zoom });
    const east = Array.from(result.current.clusters!.ids);
    rerender({ table, bounds: [-180, -60, -90, 60], zoom });
    const west = Array.from(result.current.clusters!.ids);

    expect(crossing).toEqual([0, 1, 2]);
    expect(crossing).toEqual(sortedIds([...east, ...west]));
  });
});
