import { describe, it, expect } from "vitest";
import {
  makeVector,
  tableFromArrays,
  Int32,
  Field,
  Schema,
} from "apache-arrow";
import { ArrowClusterEngine, copyClusterOutput } from "../src/index";
import { buildArrowTable, buildTableWithRange } from "./test-utils";

describe("Edge Cases", () => {
  it("should handle empty data", () => {
    const engine = new ArrowClusterEngine();
    const table = buildArrowTable([]);
    engine.load(table);

    const result = engine.getClusters([-180, -85, 180, 85], 0);
    expect(result.length).toBe(0);
  });

  it("should handle a single point", () => {
    const engine = new ArrowClusterEngine();
    const table = buildArrowTable([[0, 0]]);
    engine.load(table);

    const result = engine.getClusters([-180, -85, 180, 85], 0);
    expect(result.length).toBe(1);
    expect(result.isCluster[0]).toBe(0);
    expect(result.pointCounts[0]).toBe(1);
  });

  it("should handle two points far apart (no clustering)", () => {
    const engine = new ArrowClusterEngine();
    const table = buildArrowTable([
      [-120, 40],
      [120, -40],
    ]);
    engine.load(table);

    const result = engine.getClusters([-180, -85, 180, 85], 16);
    expect(result.length).toBe(2);
    expect(result.isCluster[0]).toBe(0);
    expect(result.isCluster[1]).toBe(0);
  });

  it("should cluster two points at the same location", () => {
    const engine = new ArrowClusterEngine();
    const table = buildArrowTable([
      [10, 20],
      [10, 20],
    ]);
    engine.load(table);

    const result = engine.getClusters([-180, -85, 180, 85], 0);
    expect(result.length).toBe(1);
    expect(result.isCluster[0]).toBe(1);
    expect(result.pointCounts[0]).toBe(2);
  });

  it("should handle points near the antimeridian", () => {
    const engine = new ArrowClusterEngine();
    const table = buildArrowTable([
      [179.9, 0],
      [-179.9, 0],
    ]);
    engine.load(table);

    const result = engine.getClusters([-180, -85, 180, 85], 0);
    expect(result.length).toBeGreaterThanOrEqual(1);
  });

  it("should handle points near the poles", () => {
    const engine = new ArrowClusterEngine();
    const table = buildArrowTable([
      [0, 85],
      [0, -85],
      [0, 84.9],
    ]);
    engine.load(table);

    const result = engine.getClusters([-180, -85, 180, 85], 0);
    expect(result.length).toBeGreaterThanOrEqual(1);
  });

  it("should handle bbox query that covers partial world", () => {
    const engine = new ArrowClusterEngine();
    const table = buildArrowTable([
      [-100, 40],
      [100, 40],
      [0, 0],
    ]);
    engine.load(table);

    const result = engine.getClusters([-180, -85, 0, 85], 10);
    for (let i = 0; i < result.length; i++) {
      expect(result.positions[i * 2]).toBeLessThanOrEqual(0);
    }
  });

  it("should return correct output types", () => {
    const engine = new ArrowClusterEngine();
    const table = buildArrowTable([
      [0, 0],
      [1, 1],
      [2, 2],
    ]);
    engine.load(table);

    const result = engine.getClusters([-180, -85, 180, 85], 0);
    expect(result.positions).toBeInstanceOf(Float64Array);
    expect(result.pointCounts).toBeInstanceOf(Uint32Array);
    expect(result.ids).toBeInstanceOf(Float64Array);
    expect(result.isCluster).toBeInstanceOf(Uint8Array);
    expect(typeof result.length).toBe("number");
  });

  it("should throw when geometry column is missing", () => {
    const engine = new ArrowClusterEngine();
    const table = tableFromArrays({ id: new Int32Array([1, 2, 3]) });

    expect(() => engine.load(table)).toThrow(
      'Geometry column "geometry" not found',
    );
  });

  it("getOriginZoom and getOriginId should round-trip correctly", () => {
    const engine = new ArrowClusterEngine();
    const table = buildArrowTable([
      [0, 0],
      [0.001, 0.001],
      [0.002, 0.002],
    ]);
    engine.load(table);

    const result = engine.getClusters([-180, -85, 180, 85], 0);
    for (let i = 0; i < result.length; i++) {
      if (result.isCluster[i]) {
        const clusterId = result.ids[i];
        const zoom = engine.getOriginZoom(clusterId);
        const originId = engine.getOriginId(clusterId);

        expect(zoom).toBeGreaterThanOrEqual(0);
        expect(zoom).toBeLessThanOrEqual(16);
        expect(originId).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe("antimeridian", () => {
  // Tokyo and Sydney sit east of the antimeridian split, San Francisco west of it.
  const coords: [number, number][] = [
    [139.69, 35.69],
    [151.21, -33.87],
    [-122.42, 37.78],
  ];
  const crossing: [number, number, number, number] = [90, -60, 270, 60];
  const easternHalf: [number, number, number, number] = [90, -60, 180, 60];
  const westernHalf: [number, number, number, number] = [-180, -60, -90, 60];
  const zoom = 17; // above maxZoom, so individual points are returned

  // Copy ids out immediately: getClusters reuses its output buffers.
  const sortedIds = (ids: ArrayLike<number>) =>
    Array.from(ids).sort((a, b) => a - b);

  it("returns points from both sides of a crossing bbox", () => {
    const engine = new ArrowClusterEngine();
    engine.load(buildArrowTable(coords));

    const result = sortedIds(engine.getClusters(crossing, zoom).ids);
    const east = sortedIds(engine.getClusters(easternHalf, zoom).ids);
    const west = sortedIds(engine.getClusters(westernHalf, zoom).ids);

    expect(result).toEqual([0, 1, 2]);
    expect(result).toEqual(sortedIds([...east, ...west]));
  });

  it("applies filterRange on both sides of a crossing bbox", () => {
    const engine = new ArrowClusterEngine();
    engine.load(
      buildTableWithRange(coords, [10, 20, 30]),
      "geometry",
      "id",
      null,
      "value",
    );

    const result = engine.getClusters(crossing, zoom, [15, 35]);

    expect(sortedIds(result.ids)).toEqual([1, 2]);
    expect(Array.from(result.filteredPointCounts)).toEqual([1, 1]);
  });
});

describe("copyClusterOutput", () => {
  it("returns arrays that survive later getClusters calls", () => {
    const engine = new ArrowClusterEngine();
    engine.load(
      buildArrowTable([
        [10, 10],
        [20, 20],
        [-30, -30],
      ]),
    );

    const view = engine.getClusters([0, 0, 30, 30], 17);
    const copy = copyClusterOutput(view);
    const snapshot = {
      ids: Array.from(view.ids),
      positions: Array.from(view.positions),
    };

    // Overwrites the engine's reusable buffers, and so `view`.
    engine.getClusters([-40, -40, -20, -20], 17);

    expect(copy.length).toBe(2);
    expect(Array.from(copy.ids)).toEqual(snapshot.ids);
    expect(Array.from(copy.positions)).toEqual(snapshot.positions);
    expect(Array.from(view.ids)).not.toEqual(snapshot.ids);
  });

  it("allocates arrays sized to the output, not the engine buffers", () => {
    const engine = new ArrowClusterEngine();
    engine.load(buildArrowTable([[10, 10]]));

    const copy = copyClusterOutput(engine.getClusters([0, 0, 30, 30], 17));

    expect(copy.ids.buffer.byteLength).toBe(Float64Array.BYTES_PER_ELEMENT);
    expect(copy.positions.length).toBe(2);
    expect(copy.isCluster.length).toBe(1);
  });
});
