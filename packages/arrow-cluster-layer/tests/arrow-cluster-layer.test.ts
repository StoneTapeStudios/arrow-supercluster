import { describe, it, expect, vi, afterEach } from "vitest";
import type { LayerContext, UpdateParameters } from "@deck.gl/core";
import { TextLayer } from "@deck.gl/layers";
import { ArrowClusterEngine } from "arrow-supercluster";
import { ArrowClusterLayer } from "../src/arrow-cluster-layer";
import type { ArrowClusterLayerProps } from "../src/types";
import { buildArrowTable } from "./test-utils";

// Three nearby points that cluster at zoom 0, plus one far away.
const table = buildArrowTable([
  [-122.4, 37.8],
  [-122.401, 37.801],
  [-122.399, 37.799],
  [100, -30],
]);

const baseProps: ArrowClusterLayerProps = {
  id: "clusters",
  data: table,
  clusterMinZoom: 0,
};

/**
 * Run the layer's update lifecycle by hand (no GPU device in tests), the way
 * deck.gl's LayerManager would: carry state over from the previous layer,
 * then call updateState.
 */
function updateLayer({
  layer,
  previous,
}: {
  layer: ArrowClusterLayer;
  previous?: ArrowClusterLayer;
}): ArrowClusterLayer {
  layer.context = { viewport: { zoom: 0 } } as unknown as LayerContext;
  if (previous) {
    layer.state = previous.state;
  } else {
    layer.initializeState();
  }
  layer.updateState({
    props: layer.props,
    oldProps: previous?.props ?? {},
    context: layer.context,
    changeFlags: {
      dataChanged: !previous,
      propsChanged: true,
      somethingChanged: true,
    },
  } as unknown as UpdateParameters<ArrowClusterLayer>);
  return layer;
}

/** Render the layer's sublayers and return the cluster count TextLayer. */
function getTextLayer({ layer }: { layer: ArrowClusterLayer }): TextLayer {
  const textLayer = layer
    .renderLayers()
    .find((sublayer) => sublayer.id === "clusters-clusters-text");
  expect(textLayer).toBeInstanceOf(TextLayer);
  return textLayer as TextLayer;
}

describe("ArrowClusterLayer font props", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("passes fontFamily and fontWeight to the count TextLayer", () => {
    const layer = updateLayer({
      layer: new ArrowClusterLayer({
        ...baseProps,
        fontFamily: "Inter, sans-serif",
        fontWeight: 600,
      }),
    });

    const textLayer = getTextLayer({ layer });
    expect(textLayer.props.fontFamily).toBe("Inter, sans-serif");
    expect(textLayer.props.fontWeight).toBe(600);
  });

  it("uses TextLayer's default font when none is passed", () => {
    const layer = updateLayer({ layer: new ArrowClusterLayer(baseProps) });

    const textLayer = getTextLayer({ layer });
    expect(textLayer.props.fontFamily).toBe("Monaco, monospace");
    expect(textLayer.props.fontWeight).toBe("normal");
    expect(textLayer.props.fontFamily).toBe(TextLayer.defaultProps.fontFamily);
    expect(textLayer.props.fontWeight).toBe(TextLayer.defaultProps.fontWeight);
  });

  it("does not re-cluster when only fontFamily changes", () => {
    const load = vi.spyOn(ArrowClusterEngine.prototype, "load");

    const first = updateLayer({ layer: new ArrowClusterLayer(baseProps) });
    expect(load).toHaveBeenCalledTimes(1);
    const engine = first.state.engine;

    const second = updateLayer({
      layer: new ArrowClusterLayer({
        ...baseProps,
        fontFamily: "Inter, sans-serif",
      }),
      previous: first,
    });

    expect(load).toHaveBeenCalledTimes(1);
    expect(second.state.engine).toBe(engine);
    expect(getTextLayer({ layer: second }).props.fontFamily).toBe(
      "Inter, sans-serif",
    );
  });
});
