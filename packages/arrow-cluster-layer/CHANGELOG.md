# arrow-cluster-layer

## 0.5.0

### Minor Changes

- 1fff10f: Fix cluster count text disappearing on deck.gl 9.4.2 by switching the text sublayer to `cullMode: "back"`; the peer dependency on `@deck.gl/core` and `@deck.gl/layers` is now `^9.4.2` (breaking for consumers on older deck.gl).

### Patch Changes

- Updated dependencies [f674efd]
- Updated dependencies [3b5e212]
  - arrow-supercluster@0.5.0

## 0.4.1

### Patch Changes

- 0e36427: fix: use exact counting for narrow filterRange queries below histogram resolution
- Updated dependencies [0e36427]
  - arrow-supercluster@0.4.1

## 0.4.0

### Minor Changes

- 6051de7: Add real-time numeric range filtering to the clustering engine and layer.

  New `rangeColumn` parameter on `load()` precomputes per-cluster min/max/rangedCount aggregates and optional prefix-sum histograms for large clusters. New `filterRange` parameter on `getClusters()` filters at query time without rebuilding the spatial index — clusters with zero in-range leaves are omitted, and `filteredPointCounts` reports the in-range count per node.

  The layer gains `rangeColumn` and `filterRange` props with a rebuild-vs-requery split: changing the range column triggers a rebuild, changing the filter range triggers only a re-query. Radii and text labels now reflect filtered counts.

### Patch Changes

- Updated dependencies [6051de7]
  - arrow-supercluster@0.4.0

## 0.3.3

### Patch Changes

- b4a8072: Fix focusedClusterId not coloring child sub-clusters

## 0.3.2

### Patch Changes

- 7b4ae5b: Expose textLuminanceThreshold, default 0.5
