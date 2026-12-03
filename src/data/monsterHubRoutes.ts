import type { MonsterHubGraph } from "./monsterHub";
import {
	crossesNode, HUB_INFLUENCE_OFFSET, HUB_PARENT_PORT, HUB_PARALLEL_OFFSET,
	makeRoute, routesCross, secondaryPoints, visibleSecondaryPoints, type Point,
} from "./monsterHubGeometry.ts";

type Edge = MonsterHubGraph["edges"][number]["data"];
export type CrossingCounts = { ancestry: number; influence: number; mixed: number; parallel: number };
export const emptyCrossings = (): CrossingCounts => ({ ancestry: 0, influence: 0, mixed: 0, parallel: 0 });
export type Geometry = {
	positions: Map<string, Point>;
	bends: Map<string, Point[]>;
	secondaryOffsets?: ReadonlyMap<string, number>;
};

const port = (position: Point, sign: number): Point => ({ x: position.x + sign * HUB_PARENT_PORT, y: position.y });
const defaultOffset = (kind: Edge["kind"]) => kind === "paralelo" ? HUB_PARALLEL_OFFSET : HUB_INFLUENCE_OFFSET;
export const crossingScore = ({ ancestry, influence, mixed, parallel }: CrossingCounts) =>
	[ancestry, influence + mixed, influence, parallel];

export function lessThan(a: number[], b: number[]) {
	const first = a.findIndex((value, i) => value !== b[i]);
	return first >= 0 && a[first] < b[first];
}

export function assessRoutes({ positions, bends, secondaryOffsets }: Geometry, edges: Edge[]) {
	const counts = emptyCrossings();
	const conflicts = new Set<string>();
	let valid = true;
	let length = 0;
	const routes = edges.map((edge) => {
		const { id, source, target, kind } = edge;
		const from = positions.get(source)!;
		const to = positions.get(target)!;
		const offset = secondaryOffsets?.get(id) ?? defaultOffset(kind);
		const points = kind === "parentesco"
			? [port(from, 1), ...(bends.get(id) ?? []), port(to, -1)]
			: secondaryPoints(from, to, offset);
		const route = makeRoute(source, target, kind, points);
		if (kind === "parentesco") {
			const blocked = [...positions].some(([node, point]) => node !== source && node !== target && crossesNode(route, point));
			if (blocked || from.x >= to.x || route.segments.some(({ dx }) => dx < 0)) valid = false;
		}
		length += route.segments.reduce((sum, segment) => sum + segment.length, 0);
		const visible = kind === "parentesco" ? route : makeRoute(source, target, kind, visibleSecondaryPoints(from, to, offset));
		return { id, route, visible };
	});
	for (const [i, { id, route: a, visible: drawnA }] of routes.entries()) {
		for (let j = i + 1; j < routes.length; j++) {
			const { id: other, route: b, visible: drawnB } = routes[j];
			if (!routesCross(a, b) && ((drawnA === a && drawnB === b) || !routesCross(drawnA, drawnB))) continue;
			conflicts.add(id);
			conflicts.add(other);
			counts[a.kind === "paralelo" || b.kind === "paralelo" ? "parallel"
				: a.kind !== b.kind ? "mixed" : a.kind === "parentesco" ? "ancestry" : "influence"]++;
		}
	}
	return { valid, counts, conflicts, length };
}

/** Keep the source's height through intermediate columns, then approach the target once. */
export function routeSingleApproaches(geometry: Geometry, edges: Edge[]) {
	let best = geometry;
	let current = assessRoutes(best, edges);
	for (const { id, source, target, kind } of edges) {
		const existing = best.bends.get(id);
		if (kind !== "parentesco" || !existing || existing.length < 2) continue;
		const from = port(best.positions.get(source)!, 1);
		const to = port(best.positions.get(target)!, -1);
		const exit = existing.at(-1)!.x;
		if (exit <= from.x || exit >= to.x) continue;
		const bends = new Map(best.bends);
		if (Math.abs(from.y - to.y) < 0.01) bends.delete(id);
		else bends.set(id, [{ x: exit, y: from.y }]);
		const candidate = { ...best, bends };
		const evaluated = assessRoutes(candidate, edges);
		const kinds = Object.keys(current.counts) as (keyof CrossingCounts)[];
		if (!evaluated.valid || kinds.some(kind => evaluated.counts[kind] > current.counts[kind])) continue;
		best = candidate;
		current = evaluated;
	}
	return best;
}

/** A departure shared by siblings in the empty gap before the next column. */
export function trunkBends(source: Point, target: Point, corridor: number, existing: Point[]) {
	const from = port(source, 1);
	const to = port(target, -1);
	const exitY = existing[0]?.y ?? to.y;
	if (exitY === from.y) return existing;
	return [{ x: corridor, y: from.y }, { x: corridor, y: exitY }, ...existing];
}

export function routeSharedTrunks(geometry: Geometry, edges: Edge[], columnStep: number) {
	const families = new Map<string, Edge[]>();
	for (const edge of edges) if (edge.kind === "parentesco") {
		if (!families.has(edge.source)) families.set(edge.source, []);
		families.get(edge.source)!.push(edge);
	}
	let best = geometry;
	let result = assessRoutes(geometry, edges);
	for (const [id, family] of families) {
		if (family.length < 2) continue;
		const source = best.positions.get(id)!;
		// Keep straight families intact. Try a trunk only to avoid a steep entry into a virtual lane.
		const long = family.filter(({ id }) => {
			const first = best.bends.get(id)?.[0];
			return first && Math.abs(first.y - source.y) > 1.5 * (first.x - port(source, 1).x);
		});
		if (!long.length) continue;
		const gap = columnStep - 2 * HUB_PARENT_PORT;
		let alternate: { geometry: Geometry; crossings: ReturnType<typeof assessRoutes> } | undefined;
		for (const fraction of [0.5, 1 / 3, 2 / 3]) {
			const trunk = port(source, 1).x + gap * fraction;
			const bends = new Map(best.bends);
			for (const { id, target } of family) {
				const next = trunkBends(source, best.positions.get(target)!, trunk, bends.get(id) ?? []);
				if (next.length) bends.set(id, next);
			}
			const proposed = { ...best, bends };
			const evaluated = assessRoutes(proposed, edges);
			// Prefer a readable genealogy over a crossing involving a parallel link.
			if (!evaluated.valid || lessThan(crossingScore(result.counts).slice(0, 3), crossingScore(evaluated.counts).slice(0, 3))) continue;
			if (!alternate || lessThan(crossingScore(evaluated.counts), crossingScore(alternate.crossings.counts))) {
				alternate = { geometry: proposed, crossings: evaluated };
			}
		}
		if (alternate) ({ geometry: best, crossings: result } = alternate);
	}
	return best;
}

export function routeSecondaryCurves(geometry: Geometry, edges: Edge[]) {
	let best = geometry;
	let result = assessRoutes(geometry, edges);
	// Revisit once: a change can make a neighboring curve's alternative usable.
	for (let pass = 0; pass < 2; pass++) {
		const initial = best;
		for (const { id, kind } of edges) {
			if (kind === "parentesco" || !result.conflicts.has(id)) continue;
			const offset = defaultOffset(kind);
			for (const alternative of [offset, -offset, 0, offset + 40, -offset - 40, offset + 100, -offset - 100, offset + 175, -offset - 175]) {
				if (alternative === (best.secondaryOffsets?.get(id) ?? offset)) continue;
				const secondaryOffsets = new Map(best.secondaryOffsets);
				if (alternative === offset) secondaryOffsets.delete(id);
				else secondaryOffsets.set(id, alternative);
				const candidate = { ...best, secondaryOffsets };
				const evaluated = assessRoutes(candidate, edges);
				if (!evaluated.valid || !lessThan(crossingScore(evaluated.counts), crossingScore(result.counts))) continue;
				best = candidate;
				result = evaluated;
				if (!result.conflicts.has(id)) break;
			}
		}
		if (best === initial) break;
	}
	return best;
}
