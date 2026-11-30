---
"use-arrow-clusters": minor
---

Initial public release of `useArrowClusters`, a React hook that clusters an Apache Arrow table for the current viewport with any renderer.

Adds range filtering through `rangeColumn` (rebuilds the index) and `filterRange` (re-queries only, compared by value). Every engine option is tracked, so changing any of them rebuilds the index, and a new `options` object with the same values does not. The returned `clusters` are copies that stay valid after later queries. The hook also re-exports the `ArrowClusterEngine`, `ArrowClusterEngineOptions` and `ClusterOutput` types from `arrow-supercluster`.
