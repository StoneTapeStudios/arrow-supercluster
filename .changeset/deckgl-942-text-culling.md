---
"arrow-cluster-layer": minor
---

Fix cluster count text disappearing on deck.gl 9.4.2 by switching the text sublayer to `cullMode: "back"`; the peer dependency on `@deck.gl/core` and `@deck.gl/layers` is now `^9.4.2` (breaking for consumers on older deck.gl).
