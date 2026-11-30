// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import type { Table } from "apache-arrow";
import { ArrowClusterEngine, type ClusterOutput } from "arrow-supercluster";
import { useArrowClusters, type UseArrowClustersOptions } from "../src/index";

// A fresh ClusterOutput-shaped value per query, like the real engine returns.
const { mockOutput } = vi.hoisted(() => ({
  mockOutput: (): ClusterOutput => ({
    positions: new Float64Array([1, 2]),
    pointCounts: new Uint32Array([3]),
    filteredPointCounts: new Uint32Array([3]),
    ids: new Float64Array([7]),
    isCluster: new Uint8Array([1]),
    length: 1,
  }),
}));

// MOCKING: Mock the engine class to isolate the hook's behavior. We only want
// to test if our hook calls the engine correctly, not the engine itself. The
// rest of the module (copyClusterOutput) stays real.
vi.mock("arrow-supercluster", async (importOriginal) => ({
  ...(await importOriginal<typeof import("arrow-supercluster")>()),
  // `function`, not an arrow: the hook calls this with `new`.
  ArrowClusterEngine: vi.fn(function () {
    return { load: vi.fn(), getClusters: vi.fn(() => mockOutput()) };
  }),
}));

const Engine = vi.mocked(ArrowClusterEngine);
const mockTable = {} as Table;
const bounds: [number, number, number, number] = [0, 0, 10, 10];

function renderClusters(initialProps: UseArrowClustersOptions) {
  return renderHook(
    (props: UseArrowClustersOptions) => useArrowClusters(props),
    {
      initialProps,
    },
  );
}

function getClustersOf(engine: ArrowClusterEngine | null) {
  return vi.mocked(engine!.getClusters);
}

describe("useArrowClusters Hook", () => {
  // Clear mock history before each test to prevent side effects
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should return nulls when table is not provided", () => {
    const { result } = renderClusters({ table: null, bounds, zoom: 5 });

    expect(result.current.supercluster).toBeNull();
    expect(result.current.clusters).toBeNull();
  });

  it("should initialize engine and return a copy of the clusters", () => {
    const { result } = renderClusters({
      table: mockTable,
      bounds: [10, 20, 30, 40],
      zoom: 10,
    });

    const getClusters = getClustersOf(result.current.supercluster);
    expect(getClusters).toHaveBeenCalledWith([10, 20, 30, 40], 10, null);
    expect(result.current.clusters).toEqual(mockOutput());
    expect(result.current.clusters).not.toBe(getClusters.mock.results[0].value);
  });

  it("should pass custom idColumn to the engine.load function", () => {
    const { result } = renderClusters({
      table: mockTable,
      bounds,
      zoom: 5,
      idColumn: "custom_id_column",
    });

    expect(result.current.supercluster?.load).toHaveBeenCalledWith(
      mockTable,
      "geometry",
      "custom_id_column",
      undefined,
      undefined,
    );
  });

  it("does not rebuild for a new options object with the same values", () => {
    const { rerender } = renderClusters({
      table: mockTable,
      options: { radius: 50 },
    });
    rerender({ table: mockTable, options: { radius: 50 } });

    expect(Engine).toHaveBeenCalledTimes(1);
  });

  it("rebuilds when histogramBins changes", () => {
    const { rerender } = renderClusters({
      table: mockTable,
      options: { radius: 50 },
    });
    rerender({ table: mockTable, options: { radius: 50, histogramBins: 64 } });

    expect(Engine).toHaveBeenCalledTimes(2);
    expect(Engine).toHaveBeenLastCalledWith({ radius: 50, histogramBins: 64 });
  });

  it("rebuilds when rangeColumn changes and passes it to load", () => {
    const { result, rerender } = renderClusters({ table: mockTable });
    const first = result.current.supercluster;
    rerender({ table: mockTable, rangeColumn: "value" });

    expect(Engine).toHaveBeenCalledTimes(2);
    expect(result.current.supercluster).not.toBe(first);
    expect(result.current.supercluster?.load).toHaveBeenCalledWith(
      mockTable,
      "geometry",
      undefined,
      undefined,
      "value",
    );
  });

  it("does not re-query for a new filterRange tuple with the same values", () => {
    const { result, rerender } = renderClusters({
      table: mockTable,
      bounds,
      zoom: 5,
      filterRange: [20, 30],
    });
    rerender({ table: mockTable, bounds, zoom: 5, filterRange: [20, 30] });

    expect(getClustersOf(result.current.supercluster)).toHaveBeenCalledTimes(1);
  });

  it("re-queries without a rebuild when filterRange changes", () => {
    const { result, rerender } = renderClusters({
      table: mockTable,
      rangeColumn: "value",
      bounds,
      zoom: 5,
      filterRange: [20, 30],
    });
    rerender({
      table: mockTable,
      rangeColumn: "value",
      bounds,
      zoom: 5,
      filterRange: [20, 40],
    });

    const getClusters = getClustersOf(result.current.supercluster);
    expect(Engine).toHaveBeenCalledTimes(1);
    expect(getClusters).toHaveBeenCalledTimes(2);
    expect(getClusters).toHaveBeenLastCalledWith(bounds, 5, [20, 40]);
  });

  it("re-queries only when the floored zoom changes", () => {
    const { result, rerender } = renderClusters({
      table: mockTable,
      bounds,
      zoom: 5.2,
    });
    const getClusters = getClustersOf(result.current.supercluster);

    rerender({ table: mockTable, bounds, zoom: 5.7 });
    expect(getClusters).toHaveBeenCalledTimes(1);

    rerender({ table: mockTable, bounds, zoom: 6.1 });
    expect(getClusters).toHaveBeenCalledTimes(2);
    expect(getClusters).toHaveBeenLastCalledWith(bounds, 6, null);
  });
});
