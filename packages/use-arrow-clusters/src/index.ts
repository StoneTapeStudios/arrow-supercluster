import { useMemo, useRef } from "react";
import {
  ArrowClusterEngine,
  copyClusterOutput,
  type ArrowClusterEngineOptions,
  type ClusterOutput,
} from "arrow-supercluster";
import type { Table } from "apache-arrow";

export type {
  ArrowClusterEngine,
  ArrowClusterEngineOptions,
  ClusterOutput,
} from "arrow-supercluster";

export interface UseArrowClustersOptions {
  table: Table | null;
  geometryColumn?: string;
  idColumn?: string;
  options?: ArrowClusterEngineOptions;
  /** Rebuilds the index when changed; keep the reference stable. */
  filterMask?: Uint8Array | null;
  /** Numeric column for range filtering. Rebuilds the index when changed. */
  rangeColumn?: string | null;
  bounds?: [number, number, number, number]; // [minLng, minLat, maxLng, maxLat]; may exceed ±180
  zoom?: number;
  /** Inclusive [min, max] on `rangeColumn`. Re-queries only; compared by value. */
  filterRange?: [number, number] | null;
}

export interface UseArrowClustersResult {
  clusters: ClusterOutput | null;
  supercluster: ArrowClusterEngine | null;
}

// Helper function to check if dependency arrays are shallowly equal
function depsShallowEqual(a: unknown[], b: unknown[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (!Object.is(a[i], b[i])) return false;
  }
  return true;
}

// Value key for the engine options, derived from the object itself so every
// option (including ones the engine adds later) is tracked without a list here.
function engineOptionsKey(options?: ArrowClusterEngineOptions): string {
  if (!options) return "";
  const o = options as Record<string, unknown>;
  return Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort()
    .map((k) => `${k}=${String(o[k])}`) // String(), not JSON: keeps ±Infinity distinct
    .join("&");
}

/**
 * A React hook for clustering Apache Arrow tables using arrow-supercluster.
 */
export function useArrowClusters({
  table,
  geometryColumn = "geometry",
  idColumn,
  options,
  filterMask = null,
  rangeColumn = null,
  bounds,
  zoom,
  filterRange = null,
}: UseArrowClustersOptions): UseArrowClustersResult {
  // Ref to securely hold the engine instance and its initialization dependencies.
  // This prevents React from inadvertently garbage-collecting our expensive engine instance.
  const engineRef = useRef<{
    engine: ArrowClusterEngine;
    deps: unknown[];
  } | null>(null);

  // One list for both the useMemo deps and the ref comparison. `options` is
  // keyed by value so inline option objects don't trigger rebuilds.
  const buildDeps = [
    table,
    geometryColumn,
    idColumn,
    filterMask,
    rangeColumn,
    engineOptionsKey(options),
  ];

  // 1. Expensive operation: Initialize engine and load data
  // We use a manual memoization pattern with useRef to ensure the engine is not re-created
  // unexpectedly due to React's aggressive cache clearing of useMemo.
  const supercluster = useMemo(() => {
    if (!table) return null;

    // Return the cached engine if dependencies haven't changed
    if (
      engineRef.current &&
      depsShallowEqual(engineRef.current.deps, buildDeps)
    ) {
      return engineRef.current.engine;
    }

    // Initialize a new engine if dependencies changed or it's the first run
    const engine = new ArrowClusterEngine(options);

    // Pass undefined for anything not provided to fall back to engine defaults
    engine.load(
      table,
      geometryColumn,
      idColumn ?? undefined,
      filterMask ?? undefined,
      rangeColumn ?? undefined,
    );

    // Cache the newly created engine and its dependencies
    engineRef.current = { engine, deps: buildDeps };

    return engine;
  }, buildDeps);

  // 2. Cheap operation: Calculate clusters for the current viewport bounds.
  // Zoom is floored (like the layer) so fractional zoom changes don't re-query.
  const queryZoom = zoom === undefined ? undefined : Math.floor(zoom);

  const clusters = useMemo(() => {
    if (!supercluster || !bounds || queryZoom === undefined) {
      return null;
    }

    // The engine writes every query into buffers it reuses, so a returned
    // ClusterOutput is overwritten by the next getClusters() call. Without a
    // copy, a value held from an earlier render would change when a later
    // (possibly discarded concurrent) render queries. Output size is bounded by
    // the visible clusters, so the copy is cheap next to the query itself.
    return copyClusterOutput(
      supercluster.getClusters(bounds, queryZoom, filterRange),
    );
  }, [
    supercluster,
    bounds?.[0],
    bounds?.[1],
    bounds?.[2],
    bounds?.[3],
    queryZoom,
    filterRange?.[0],
    filterRange?.[1],
  ]);

  return { clusters, supercluster };
}
