# use-arrow-clusters

[![npm version](https://img.shields.io/npm/v/use-arrow-clusters)](https://www.npmjs.com/package/use-arrow-clusters)
[![npm downloads](https://img.shields.io/npm/dm/use-arrow-clusters)](https://www.npmjs.com/package/use-arrow-clusters)
[![bundle size](https://img.shields.io/bundlephobia/minzip/use-arrow-clusters)](https://bundlephobia.com/package/use-arrow-clusters)
[![license](https://img.shields.io/npm/l/use-arrow-clusters)](https://github.com/StoneTapeStudios/arrow-supercluster/blob/main/LICENSE)

A React hook for clustering point data from Apache Arrow tables. Built on top of [arrow-supercluster](https://www.npmjs.com/package/arrow-supercluster).

## Why

[use-supercluster](https://github.com/leighhalliday/use-supercluster) does this for GeoJSON. This hook does it for Arrow: pass a table and the current viewport, get back clusters as typed arrays. It works with any renderer — deck.gl, MapLibre / react-map-gl, canvas — and has no deck.gl dependency.

The hook keeps the expensive index build separate from the cheap viewport query, so panning and zooming never rebuild the index.

## Install

```bash
# pnpm
pnpm add use-arrow-clusters apache-arrow

# npm
npm install use-arrow-clusters apache-arrow

# yarn
yarn add use-arrow-clusters apache-arrow
```

`react` (>=16.8) and `apache-arrow` (>=14) are peer dependencies.

`arrow-supercluster` is included as a direct dependency — you don't need to install it separately. Its types are re-exported for convenience.

## Usage

```tsx
import { useArrowClusters } from "use-arrow-clusters";
import type { Table } from "apache-arrow";

function Clusters({ table, bounds, zoom }: Props) {
  const { clusters, supercluster } = useArrowClusters({
    table, // Arrow Table with a GeoArrow Point geometry column
    bounds, // [minLng, minLat, maxLng, maxLat] of the current viewport
    zoom, // current map zoom
    options: { radius: 75, maxZoom: 16 },
  });

  // Render clusters.positions, clusters.pointCounts, ... (see Rendering)
  return null;
}
```

## Options

| Option           | Type                               | Default      | On change                            | Description                                                                                                          |
| ---------------- | ---------------------------------- | ------------ | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `table`          | `Table \| null`                    | required     | Rebuild                              | Arrow Table with a GeoArrow Point geometry column. `null` returns `null` for both results.                           |
| `geometryColumn` | `string`                           | `"geometry"` | Rebuild                              | Name of the geometry column                                                                                          |
| `idColumn`       | `string`                           | —            | Rebuild                              | Reserved for future use (currently ignored — IDs are Arrow row indices)                                              |
| `options`        | `ArrowClusterEngineOptions`        | engine's     | Rebuild (compared by value)          | Passed to the engine. See the [engine options][engine] for the full list and defaults.                               |
| `filterMask`     | `Uint8Array \| null`               | `null`       | Rebuild (compared by ref)            | Mask of length `table.numRows`. `0` = excluded, non-zero = included. Excluded rows never enter the index.            |
| `rangeColumn`    | `string \| null`                   | `null`       | Rebuild                              | Scalar numeric column to enable `filterRange` on                                                                     |
| `bounds`         | `[number, number, number, number]` | —            | Re-query (compared by value)         | Viewport `[minLng, minLat, maxLng, maxLat]`. Longitudes may go past ±180, as map viewports near the antimeridian do. |
| `zoom`           | `number`                           | —            | Re-query (when floored zoom changes) | Map zoom. Floored before querying, so fractional changes don't re-query.                                             |
| `filterRange`    | `[number, number] \| null`         | `null`       | Re-query (compared by value)         | Inclusive `[min, max]` on `rangeColumn`. See [Range filtering](#range-filtering).                                    |

`clusters` is `null` until `table`, `bounds` and `zoom` are all set.

[engine]: https://github.com/StoneTapeStudios/arrow-supercluster/tree/main/packages/arrow-supercluster#new-arrowclusterengineoptions

## Return value

```ts
interface UseArrowClustersResult {
  clusters: ClusterOutput | null;
  supercluster: ArrowClusterEngine | null;
}

interface ClusterOutput {
  positions: Float64Array; // interleaved [lng, lat, lng, lat, ...]
  pointCounts: Uint32Array; // total points per cluster (1 for individual points)
  filteredPointCounts: Uint32Array; // in-range count (equals pointCounts when no filterRange)
  ids: Float64Array; // encoded cluster ID, or Arrow row index for individual points
  isCluster: Uint8Array; // 1 = cluster, 0 = individual point
  length: number; // total items
}
```

- `clusters` is a fresh copy on every query, so it's safe to keep, compare or hand to state. Its reference only changes when the hook re-queries.
- `supercluster` is the engine instance, for `getChildren`, `getLeaves` and `getClusterExpansionZoom`. Its reference only changes on a rebuild. If you call `supercluster.getClusters()` yourself, that result is a view over reused buffers — see [`copyClusterOutput`](https://github.com/StoneTapeStudios/arrow-supercluster/tree/main/packages/arrow-supercluster#copyclusteroutputoutput--clusteroutput).

## Range filtering

Pass a numeric `rangeColumn` to build per-cluster range aggregates, then move `filterRange` freely:

```tsx
const { clusters } = useArrowClusters({
  table,
  bounds,
  zoom,
  rangeColumn: "timestamp",
  filterRange: [start, end], // inclusive
});
```

- Changing `filterRange` re-queries without rebuilding the index, so it's cheap enough to drive from a slider.
- Clusters with no points in range are omitted. Use `filteredPointCounts` for in-range counts.
- `filterRange` is ignored unless `rangeColumn` is set.

## Stability rules

- **`table`** — keep the reference stable. A new `Table` object rebuilds the index, even if the data is the same.
- **`filterMask`** — same: memoize it (e.g. `useMemo` keyed on the table and your filter state). A new `Uint8Array` every render rebuilds every render.
- **`options`, `bounds`, `filterRange`** — compared by value. Inline objects and arrays are fine; no need to memoize them.

## Errors

A missing geometry column, or a missing `rangeColumn`, throws during render. Wrap the component in an error boundary if the column names come from user input or untrusted data.

## Rendering

The output is plain typed arrays, so it plugs into any renderer. With deck.gl, pass it as [binary attributes](https://deck.gl/docs/developer-guide/performance#supply-attributes-directly):

```tsx
import { ScatterplotLayer } from "@deck.gl/layers";

const layer =
  clusters &&
  new ScatterplotLayer({
    id: "clusters",
    data: {
      length: clusters.length,
      attributes: {
        getPosition: { value: clusters.positions, size: 2 },
      },
    },
    getRadius: 12,
    radiusUnits: "pixels",
    getFillColor: [26, 26, 64, 200],
    pickable: true,
    // info.index indexes into the clusters arrays
    onClick: ({ index }) => {
      if (clusters.isCluster[index]) {
        const zoom = supercluster!.getClusterExpansionZoom(clusters.ids[index]);
        // ... fly to the cluster at zoom
      }
    },
  });
```

With MapLibre / react-map-gl, loop `i` from `0` to `clusters.length` and render a `<Marker>` at `clusters.positions[2 * i]`, `clusters.positions[2 * i + 1]`.

For a ready-made deck.gl layer with sizing, colors, labels and picking built in, use [arrow-cluster-layer](https://www.npmjs.com/package/arrow-cluster-layer) instead.

## Re-exports

The engine types are re-exported for convenience:

```ts
import type {
  ArrowClusterEngine,
  ArrowClusterEngineOptions,
  ClusterOutput,
} from "use-arrow-clusters";
```

## License

ISC
