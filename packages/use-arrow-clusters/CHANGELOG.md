# use-arrow-clusters

## 0.2.0

### Minor Changes

- 35f5661: Initial public release of `useArrowClusters`, a React hook that clusters an Apache Arrow table for the current viewport with any renderer.

  Adds range filtering through `rangeColumn` (rebuilds the index) and `filterRange` (re-queries only, compared by value). Every engine option is tracked, so changing any of them rebuilds the index, and a new `options` object with the same values does not. The returned `clusters` are copies that stay valid after later queries. The hook also re-exports the `ArrowClusterEngine`, `ArrowClusterEngineOptions` and `ClusterOutput` types from `arrow-supercluster`.

### Patch Changes

- Updated dependencies [f674efd]
- Updated dependencies [3b5e212]
  - arrow-supercluster@0.5.0

## 0.1.2

### Patch Changes

- Updated dependencies [0e36427]
  - arrow-supercluster@0.4.1

## 0.1.1

### Patch Changes

- Updated dependencies [6051de7]
  - arrow-supercluster@0.4.0
