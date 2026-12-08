import "./node-typescript.mjs";
import { parentPort, workerData } from "node:worker_threads";

const { buildMonsterHubGraph } = await import("../src/data/monsterHub.ts");
const { buildMonsterHubLayout, HUB_NODE_WIDTH, HUB_NODE_HEIGHT } = await import("../src/data/monsterHubLayout.ts");
const { assessRoutes } = await import("../src/data/monsterHubRoutes.ts");
const { layoutCriteria, metricContribution } = await import("../src/data/monsterHubLayoutConfig.ts");
const { positionMonsterHubGraph } = await import("../src/data/monsterHubPresentation.ts");

function evaluate({ relations, config }) {
	let diagnostics;
	const graph = buildMonsterHubGraph(relations);
	const layout = buildMonsterHubLayout(graph, { config, onDiagnostics: (value) => { diagnostics = value; } });
	const coordinates = Object.values(layout.positions);
	const span = (axis) => coordinates.length ? Math.max(...coordinates.map((p) => p[axis])) - Math.min(...coordinates.map((p) => p[axis])) : 0;
	const width = coordinates.length ? span("x") + HUB_NODE_WIDTH : 0;
	const height = coordinates.length ? span("y") + HUB_NODE_HEIGHT : 0;
	const full = assessRoutes({
		positions: new Map(Object.entries(layout.positions)),
		bends: new Map(Object.entries(layout.parentBends)),
		secondaryOffsets: new Map(Object.entries(layout.secondaryOffsets)),
	}, graph.edges.map(({ data }) => data), true);
	return {
		graph: positionMonsterHubGraph(graph, layout),
		width, height, area: width * height,
		nodes: graph.nodes.length, edges: graph.edges.length,
		diagnostics, crossings: full.counts, violations: full.violations, pairs: full.pairs,
		contributions: Object.fromEntries(Object.keys(layoutCriteria).map((key) => [key, metricContribution(diagnostics.metrics, config, key)])),
	};
}

try {
	const { disk, proposal, cached } = workerData;
	const baseline = cached ?? evaluate(disk);
	const candidate = JSON.stringify(disk.relations) === JSON.stringify(proposal.relations) &&
		JSON.stringify(disk.config) === JSON.stringify(proposal.config) ? baseline : evaluate(proposal);
	parentPort.postMessage({ baseline, candidate });
} catch (error) {
	parentPort.postMessage({ error: error.message });
}
