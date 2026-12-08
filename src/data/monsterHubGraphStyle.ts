import type { StylesheetStyle } from "cytoscape";
import { HUB_NODE_WIDTH, HUB_NODE_HEIGHT, HUB_INFLUENCE_OFFSET, HUB_NODE_BORDER, HUB_PARALLEL_OFFSET, HUB_PARENT_PORT } from "./monsterHubGeometry.ts";

export const hubGraphStyles: StylesheetStyle[] = [
	{
		selector: "node",
		style: {
			label: "data(graphLabel)",
			shape: "round-rectangle",
			width: HUB_NODE_WIDTH,
			height: HUB_NODE_HEIGHT,
			"background-color": "data(surface)",
			"border-color": "data(accent)",
			"border-width": HUB_NODE_BORDER,
			color: "#f0f2f2",
			"font-family": "Courier New, monospace",
			"font-size": 14,
			"font-weight": 600,
			"text-wrap": "wrap",
			"text-max-width": "198px",
			"text-halign": "center",
			"text-valign": "center",
			"line-height": 1.35,
			"overlay-opacity": 0,
		},
	},
	{
		selector: "edge",
		style: {
			width: 2,
			"curve-style": "bezier",
			"line-color": "#64727a",
			"target-arrow-color": "#64727a",
			"target-arrow-shape": "triangle",
			"arrow-scale": 1.15,
			"overlay-opacity": 0,
		},
	},
	{
		selector: 'edge[kind = "parentesco"]',
		style: {
			"curve-style": "straight",
			// Fixed ports keep shared segments aligned even when focus thickens a card's border.
			"source-endpoint": `${HUB_PARENT_PORT}px 0px`,
			"target-endpoint": `${-HUB_PARENT_PORT}px 0px`,
			// @ts-expect-error O Cytoscape aceita "endpoints" em execução, mas ainda não o declara no tipo.
			"edge-distances": "endpoints",
			"line-color": "#00d9ff",
			"target-arrow-color": "#00d9ff",
			"z-index": 2,
			width: 3,
		},
	},
	{
		selector: 'edge[kind = "parentesco"].points-left',
		style: { "source-endpoint": `${-HUB_PARENT_PORT}px 0px`, "target-endpoint": `${HUB_PARENT_PORT}px 0px` },
	},
	{
		selector: 'edge[kind = "parentesco"].has-bends',
		style: { "curve-style": "segments" },
	},
	{
		selector: 'edge[kind = "influencia"]',
		style: {
			"curve-style": "unbundled-bezier", "edge-distances": "node-position", "control-point-distances": HUB_INFLUENCE_OFFSET, "control-point-weights": 0.5,
			"line-color": "#ff8a00", "target-arrow-color": "#ff8a00", "line-style": "dashed",
		},
	},
	{
		selector: 'edge[kind = "paralelo"]',
		style: {
			"curve-style": "unbundled-bezier", "edge-distances": "node-position", "control-point-distances": HUB_PARALLEL_OFFSET, "control-point-weights": 0.5,
			"line-color": "#ff20c7", "target-arrow-shape": "none", "line-style": "dotted", width: 2,
		},
	},
	{ selector: ".is-dimmed", style: { opacity: 0.12 } },
	{ selector: "node.is-neighbor", style: { "border-color": "#f0f2f2", "border-width": 2 } },
	{ selector: "node.is-focus", style: { "border-color": "#cfff00", "border-width": 4 } },
	{ selector: "edge.is-neighbor", style: { opacity: 1, "z-index": 20 } },
	{ selector: "edge.is-focus", style: { width: 5, "z-index": 30 } },
];
