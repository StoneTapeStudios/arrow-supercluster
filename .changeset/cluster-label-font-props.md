---
"arrow-cluster-layer": minor
---

Add `fontFamily` and `fontWeight` props for the cluster count labels. They default to deck.gl `TextLayer`'s own defaults (`"Monaco, monospace"` and `"normal"`), so labels look the same unless you set them, and changing them does not re-cluster.

Behavior change: `fontFamily` and `fontWeight` set through `_subLayerProps["clusters-text"]` are now ignored, because the layer sets both on the text sublayer itself. Use the new props instead.
