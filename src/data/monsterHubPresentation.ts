import type { MonsterHubGraph } from "./monsterHub.ts";
import { parentSegmentStyle, type buildMonsterHubLayout } from "./monsterHubLayout.ts";

export const nodePalette = {
	projetos: { label: "Projetos", accent: "#66d4ad", surface: "#0d221d" },
	artigos: { label: "Artigos", accent: "#b8a1f5", surface: "#1d1729" },
	oficina: { label: "Casos de oficina", accent: "#f0cf78", surface: "#241e13" },
};
export function positionMonsterHubGraph(graph: MonsterHubGraph, { positions, parentBends, secondaryOffsets, initialFocusNodeId }: ReturnType<typeof buildMonsterHubLayout>) {
	return {
		initialFocusNodeId,
		nodes: graph.nodes.map((node) => {
			const section = node.data.url.split("/")[1];
			const { accent, surface } = section === "artigos" || section === "oficina"
				? nodePalette[section]
				: nodePalette.projetos;
			return {
				...node,
				position: positions[node.data.id],
				data: { ...node.data, accent, surface },
			};
		}),
		edges: graph.edges.map((edge) => {
			const { id, source, target, kind } = edge.data;
			const bends = parentBends[id];
			const offset = secondaryOffsets[id];
			if (offset !== undefined) return { ...edge, style: { "control-point-distances": offset } };
			if (kind !== "parentesco") return edge;
			const pointsLeft = positions[target].x < positions[source].x;
			const classes = [pointsLeft && "points-left", !!bends?.length && "has-bends"].filter(Boolean).join(" ");
			return bends?.length ? { ...edge, classes, style: parentSegmentStyle(positions[source], positions[target], bends) }
				: pointsLeft ? { ...edge, classes } : edge;
		}),
	};
}
