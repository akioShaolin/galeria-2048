import type { MonsterHubGraph } from "./monsterHub";
import {
	crossesNode, HUB_INFLUENCE_OFFSET, HUB_NODE_HEIGHT, HUB_NODE_BORDER, HUB_PARENT_PORT, HUB_PARALLEL_OFFSET,
	makeRoute, parentEndpoints, routesCross, secondaryPoints, visibleSecondaryPoints, type Point,
} from "./monsterHubGeometry.ts";

type Edge = MonsterHubGraph["edges"][number]["data"];
export type CrossingCounts = { ancestry: number; influence: number; mixed: number; parallel: number };
export const emptyCrossings = (): CrossingCounts => ({ ancestry: 0, influence: 0, mixed: 0, parallel: 0 });
export type Geometry = {
	positions: Map<string, Point>;
	bends: Map<string, Point[]>;
	secondaryOffsets?: ReadonlyMap<string, number>;
};

const defaultOffset = (kind: Edge["kind"]) => kind === "paralelo" ? HUB_PARALLEL_OFFSET : HUB_INFLUENCE_OFFSET;
export const crossingScore = ({ ancestry, influence, mixed, parallel }: CrossingCounts) =>
	[ancestry, influence + mixed, parallel];

export function lessThan(a: number[], b: number[]) {
	const first = a.findIndex((value, i) => value !== b[i]);
	return first >= 0 && a[first] < b[first];
}

const straight: Point[] = [];

function parentPoints(source: Point, target: Point, bends: Point[]) {
	const { from, to } = parentEndpoints(source, target);
	return [from, ...bends, to];
}

function prepareRoute(edge: Edge, from: Point, to: Point, shape: Point[] | number) {
	const { id, source, target, kind } = edge;
	const points = typeof shape === "number" ? secondaryPoints(from, to, shape) : parentPoints(from, to, shape);
	const route = makeRoute(source, target, kind, points);
	const visible = typeof shape !== "number" ? route : makeRoute(source, target, kind, visibleSecondaryPoints(from, to, shape));
	const length = route.segments.reduce((sum, segment) => sum + segment.length, 0);
	return { id, route, visible, length };
}

type PreparedRoute = ReturnType<typeof prepareRoute>;
type RouteAssessment = {
	valid: boolean; counts: CrossingCounts; conflicts: Set<string>;
	byEdge: Map<string, CrossingCounts>; length: number;
	violations: number; pairs?: { edges: [string, string]; kind: keyof CrossingCounts }[];
};
export type RouteAssessor = (geometry: Geometry) => RouteAssessment;
export type GeometryObjective = (geometry: Geometry, result: RouteAssessment) => number[];
const crossingsOnly: GeometryObjective = (_, result) => crossingScore(result.counts);

function routesIntersect(a: PreparedRoute, b: PreparedRoute) {
	return routesCross(a.route, b.route) || ((a.visible !== a.route || b.visible !== b.route) && routesCross(a.visible, b.visible));
}

function assess(geometry: Geometry, routes: PreparedRoute[], intersect = routesIntersect, details = false): RouteAssessment {
	const counts = emptyCrossings();
	const conflicts = new Set<string>();
	const byEdge = new Map<string, CrossingCounts>();
	let violations = 0;
	let length = 0;
	const cards = [...geometry.positions];
	const pairs: RouteAssessment["pairs"] = details ? [] : undefined;
	for (const [i, [, a]] of cards.entries()) {
		if (!Number.isFinite(a.x) || !Number.isFinite(a.y)) violations++;
		for (let j = i + 1; j < cards.length; j++) {
			const b = cards[j][1];
			if (Math.abs(a.x - b.x) < 2 * HUB_PARENT_PORT && Math.abs(a.y - b.y) < HUB_NODE_HEIGHT + HUB_NODE_BORDER) violations++;
		}
	}
	for (const { route, length: routeLength } of routes) {
		const { source, target, kind } = route;
		if (kind === "parentesco") {
			const blocked = cards.some(([node, point]) => node !== source && node !== target && crossesNode(route, point));
			const from = geometry.positions.get(source)!;
			const to = geometry.positions.get(target)!;
			const direction = to.x < from.x ? -1 : 1;
			if (blocked || Math.abs(to.x - from.x) <= 2 * HUB_PARENT_PORT || route.segments.some(({ dx }) => dx * direction < 0)) violations++;
		}
		length += routeLength;
	}
	for (const [i, a] of routes.entries()) {
		for (let j = i + 1; j < routes.length; j++) {
			const b = routes[j];
			if (!intersect(a, b)) continue;
			const kind = a.route.kind === "paralelo" || b.route.kind === "paralelo" ? "parallel"
				: a.route.kind !== b.route.kind ? "mixed" : a.route.kind === "parentesco" ? "ancestry" : "influence";
			counts[kind]++;
			pairs?.push({ edges: [a.id, b.id], kind });
			for (const { id } of [a, b]) {
				conflicts.add(id);
				if (!byEdge.has(id)) byEdge.set(id, emptyCrossings());
				byEdge.get(id)![kind]++;
			}
		}
	}
	if (!Number.isFinite(length) || [...geometry.bends.values()].some((points) => points.some(({ x, y }) => !Number.isFinite(x) || !Number.isFinite(y))) ||
		[...(geometry.secondaryOffsets?.values() ?? [])].some((value) => !Number.isFinite(value))) violations++;
	return { valid: violations === 0, counts, conflicts, byEdge, length, violations, pairs };
}

const shapeOf = (geometry: Geometry, { id, kind }: Edge) => kind === "parentesco"
	? geometry.bends.get(id) ?? straight : geometry.secondaryOffsets?.get(id) ?? defaultOffset(kind);

export function assessRoutes(geometry: Geometry, edges: Edge[], details = false) {
	return assess(geometry, edges.map((edge) => prepareRoute(edge,
		geometry.positions.get(edge.source)!, geometry.positions.get(edge.target)!, shapeOf(geometry, edge))), routesIntersect, details);
}

/** Reuse unchanged paths and pair tests across candidates. Still test all cards against ancestry on every trial. */
export function createRouteAssessor(edges: Edge[]): RouteAssessor {
	const paths = edges.map(() => new WeakMap<Point, WeakMap<Point, Map<Point[] | number, PreparedRoute>>>());
	const pairs = new WeakMap<PreparedRoute, WeakMap<PreparedRoute, boolean>>();
	const intersect = (a: PreparedRoute, b: PreparedRoute) => {
		if (!pairs.has(a)) pairs.set(a, new WeakMap());
		const known = pairs.get(a)!;
		const result = known.get(b) ?? routesIntersect(a, b);
		known.set(b, result);
		return result;
	};
	return (geometry) => assess(geometry, edges.map((edge, i) => {
		const from = geometry.positions.get(edge.source)!;
		const to = geometry.positions.get(edge.target)!;
		const shape = shapeOf(geometry, edge);
		const origins = paths[i];
		if (!origins.has(from)) origins.set(from, new WeakMap());
		const destinations = origins.get(from)!;
		if (!destinations.has(to)) destinations.set(to, new Map());
		const variants = destinations.get(to)!;
		if (!variants.has(shape)) variants.set(shape, prepareRoute(edge, from, to, shape));
		return variants.get(shape)!;
	}), intersect);
}

/** Keep the source's height through intermediate columns, then approach the target once. */
export function routeSingleApproaches(geometry: Geometry, edges: Edge[], check: RouteAssessor = (trial) => assessRoutes(trial, edges), objective = crossingsOnly) {
	let best = geometry;
	let current = check(best);
	for (const { id, source, target, kind } of edges) {
		const existing = best.bends.get(id);
		if (kind !== "parentesco" || !existing || existing.length < 2) continue;
		const { from, to, direction } = parentEndpoints(best.positions.get(source)!, best.positions.get(target)!);
		const exit = existing.at(-1)!.x;
		if ((exit - from.x) * direction <= 0 || (to.x - exit) * direction <= 0) continue;
		const bends = new Map(best.bends);
		if (Math.abs(from.y - to.y) < 0.01) bends.delete(id);
		else bends.set(id, [{ x: exit, y: from.y }]);
		const candidate = { ...best, bends };
		const evaluated = check(candidate);
		if (!evaluated.valid || lessThan(objective(best, current), objective(candidate, evaluated))) continue;
		best = candidate;
		current = evaluated;
	}
	return best;
}

/** A departure shared by siblings in the empty gap before the next column. */
export function trunkBends(source: Point, target: Point, corridor: number, existing: Point[]) {
	const { from, to } = parentEndpoints(source, target);
	const exitY = existing[0]?.y ?? to.y;
	if (exitY === from.y) return existing;
	return [{ x: corridor, y: from.y }, { x: corridor, y: exitY }, ...existing];
}

export function routeSharedTrunks(geometry: Geometry, edges: Edge[], columnStep: number, check: RouteAssessor = (trial) => assessRoutes(trial, edges), objective = crossingsOnly) {
	const families = new Map<string, Edge[]>();
	for (const edge of edges) if (edge.kind === "parentesco") {
		if (!families.has(edge.source)) families.set(edge.source, []);
		families.get(edge.source)!.push(edge);
	}
	let best = geometry;
	let result = check(geometry);
	for (const [id, family] of families) {
		if (family.length < 2) continue;
		const source = best.positions.get(id)!;
		for (const direction of [1, -1]) {
			const branch = family.filter(({ target }) => (best.positions.get(target)!.x < source.x ? -1 : 1) === direction);
			if (branch.length < 2) continue;
			const fromX = source.x + direction * HUB_PARENT_PORT;
			// Keep straight families intact. Try a trunk only to avoid a steep entry into a virtual lane.
			const steep = branch.some(({ id }) => {
				const first = best.bends.get(id)?.[0];
				return first && Math.abs(first.y - source.y) > 1.5 * (first.x - fromX) * direction;
			});
			if (!steep) continue;
			const gap = columnStep - 2 * HUB_PARENT_PORT;
			let alternate: { geometry: Geometry; crossings: ReturnType<typeof assessRoutes> } | undefined;
			for (const fraction of [0.5, 1 / 3, 2 / 3]) {
				const trunk = fromX + direction * gap * fraction;
				const bends = new Map(best.bends);
				for (const { id, target } of branch) {
					const next = trunkBends(source, best.positions.get(target)!, trunk, bends.get(id) ?? []);
					if (next.length) bends.set(id, next);
				}
				const proposed = { ...best, bends };
				const evaluated = check(proposed);
				if (!evaluated.valid || lessThan(objective(best, result), objective(proposed, evaluated))) continue;
				if (!alternate || lessThan(objective(proposed, evaluated), objective(alternate.geometry, alternate.crossings))) {
					alternate = { geometry: proposed, crossings: evaluated };
				}
			}
			if (alternate) ({ geometry: best, crossings: result } = alternate);
		}
	}
	return best;
}

export function routeSecondaryCurves(geometry: Geometry, edges: Edge[], check: RouteAssessor = (trial) => assessRoutes(trial, edges), objective = crossingsOnly) {
	let best = geometry;
	let result = check(geometry);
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
				const evaluated = check(candidate);
				if (!evaluated.valid || !lessThan(objective(candidate, evaluated), objective(best, result))) continue;
				best = candidate;
				result = evaluated;
				if (!result.conflicts.has(id)) break;
			}
		}
		if (best === initial) break;
	}
	return best;
}
