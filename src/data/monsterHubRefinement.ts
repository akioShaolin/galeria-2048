import type { MonsterHubGraph } from "./monsterHub";
import { DEFAULT_LAYOUT_CONFIG, layoutObjective, monsterHubLayoutConfig, type LayoutConfig } from "./monsterHubLayoutConfig.ts";
import { HUB_NODE_BORDER, HUB_NODE_HEIGHT, HUB_NODE_WIDTH, type Point } from "./monsterHubGeometry.ts";
import {
	createRouteAssessor, crossingScore, lessThan, routeSecondaryCurves, routeSingleApproaches,
	type CrossingCounts, type Geometry, type RouteAssessor,
} from "./monsterHubRoutes.ts";

type Edge = MonsterHubGraph["edges"][number]["data"];
type Move = Map<string, Point>;
const CLEARANCE = HUB_NODE_HEIGHT + 24;
const compareScore = (a: number[], b: number[]) => lessThan(a, b) ? -1 : lessThan(b, a) ? 1 : 0;

const backwardEdges = (geometry: Geometry, edges: Edge[], kind: Edge["kind"]) => edges.filter((edge) =>
	edge.kind === kind && geometry.positions.get(edge.source)!.x > geometry.positions.get(edge.target)!.x);
export const backwardInfluences = (geometry: Geometry, edges: Edge[]) => backwardEdges(geometry, edges, "influencia");
export const backwardParentage = (geometry: Geometry, edges: Edge[]) => backwardEdges(geometry, edges, "parentesco");

export function geometryMetrics(geometry: Geometry, result: ReturnType<RouteAssessor>, edges: Edge[], baseline: Geometry) {
	const columns = new Map<number, [string, Point][]>();
	for (const item of geometry.positions) {
		const x = item[1].x;
		if (!columns.has(x)) columns.set(x, []);
		columns.get(x)!.push(item);
	}
	const order = new Map<string, number>();
	for (const column of columns.values()) {
		column.sort((a, b) => a[1].y - b[1].y);
		column.forEach(([id], i) => order.set(id, i));
	}
	const children = new Map<string, Map<number, string[]>>();
	for (const { source, target, kind } of edges) {
		if (kind !== "parentesco") continue;
		const x = geometry.positions.get(target)!.x;
		if (!children.has(source)) children.set(source, new Map());
		const family = children.get(source)!;
		if (!family.has(x)) family.set(x, []);
		family.get(x)!.push(target);
	}
	let gaps = 0;
	let alignment = 0;
	for (const [id, family] of children) {
		const rows = [...family.values()].flat().map((child) => geometry.positions.get(child)!.y).sort((a, b) => a - b);
		alignment += Math.abs(geometry.positions.get(id)!.y - (rows[Math.floor((rows.length - 1) / 2)] + rows[Math.floor(rows.length / 2)]) / 2);
		for (const siblings of family.values()) {
			const indices = siblings.map((child) => order.get(child)!);
			gaps += Math.max(...indices) - Math.min(...indices) + 1 - indices.length;
		}
	}
	const ys = [...geometry.positions.values()].map(({ y }) => y);
	const displacement = [...geometry.positions].reduce((sum, [id, { x, y }]) => {
		const origin = baseline.positions.get(id)!;
		return sum + Math.abs(x - origin.x) + Math.abs(y - origin.y);
	}, 0);
	return {
		ancestryBackward: backwardParentage(geometry, edges).length,
		ancestry: result.counts.ancestry, influence: result.counts.influence + result.counts.mixed,
		backward: backwardInfluences(geometry, edges).length, parallel: result.counts.parallel,
		family: gaps, alignment, compactness: ys.length ? Math.max(...ys) - Math.min(...ys) : 0,
		length: result.length, displacement,
	};
}

export function layoutScore(geometry: Geometry, result: ReturnType<RouteAssessor>, edges: Edge[], baseline: Geometry, config = monsterHubLayoutConfig) {
	return layoutObjective(geometryMetrics(geometry, result, edges, baseline), config);
}

/** Keep spacing independent of edge crossings: only legal placements reach the scoring stage. */
function clearOfCards(positions: Geometry["positions"], move: Move) {
	for (const [id, { x, y }] of move) {
		for (const [other, before] of positions) {
			if (id === other) continue;
			const point = move.get(other) ?? before;
			if (Math.abs(x - point.x) < HUB_NODE_WIDTH + HUB_NODE_BORDER && Math.abs(y - point.y) < CLEARANCE) return false;
		}
	}
	return true;
}

function candidateRows(geometry: Geometry, ids: string[], rowStep: number, preferred: number[]) {
	const positions = geometry.positions;
	const members = new Set(ids);
	const columns = new Set(ids.map((id) => positions.get(id)!.x));
	const all = [...positions.values()].map(({ y }) => y);
	const top = Math.min(...all) - rowStep;
	const bottom = Math.max(...all) + rowStep;
	const occupied = [...new Set([...positions].filter(([id, { x }]) => !members.has(id) && columns.has(x)).map(([, { y }]) => y))].sort((a, b) => a - b);
	const rows = new Set([top, bottom, ...preferred]);
	for (let index = 0; index <= occupied.length; index++) {
		const lo = index > 0 ? occupied[index - 1] + CLEARANCE : top;
		const hi = index < occupied.length ? occupied[index] - CLEARANCE : bottom;
		if (lo > hi) continue;
		for (const fraction of [0, .25, .5, .75, 1]) rows.add(lo + (hi - lo) * fraction);
	}
	return [...rows].sort((a, b) => {
		const distance = (y: number) => ids.reduce((sum, id) => sum + Math.abs(positions.get(id)!.y - y), 0);
		return distance(a) - distance(b) || a - b;
	});
}

export function refineMonsterHubGeometry(
	start: Geometry, edges: Edge[], rowStep: number, baseline = start, check = createRouteAssessor(edges),
	config: LayoutConfig = monsterHubLayoutConfig, columnStep?: number,
) {
	const objective = (geometry: Geometry, result: ReturnType<RouteAssessor>) => layoutScore(geometry, result, edges, baseline, config);
	const incident = new Map([...start.positions.keys()].map((id) => [id, [] as Edge[]]));
	for (const edge of edges) for (const id of [edge.source, edge.target]) incident.get(id)!.push(edge);
	const peerOf = (id: string, edge: Edge) => edge.source === id ? edge.target : edge.source;
	let best = start;
	let result = check(start);
	let score = objective(start, result);
	let evaluations = 0;
	let improvements = 0;
	let rounds = 0;
	let rejected = 0;
	let reason = "limite de rodadas";

	for (let round = 0; round < config.search.rounds; round++) {
		const current = best;
		const positions = current.positions;
		const reversedParentage = backwardParentage(current, edges);
		const backward = new Set([...backwardInfluences(current, edges), ...reversedParentage].map(({ id }) => id));
		const exploreWithoutConflict = config.mode === "weighted" || config.order.some((key, i) => key !== DEFAULT_LAYOUT_CONFIG.order[i]);
		const exploreParentageDirection = config.mode === "weighted" || config.order[0] !== "ancestryBackward" || reversedParentage.length > 0;
		if (!result.conflicts.size && !backward.size && !exploreWithoutConflict) {
			reason = "sem conflitos prioritários";
			break;
		}
		rounds++;
		const priorities = new Map<string, number[]>();
		for (const [id, links] of incident) {
			const counts: CrossingCounts = { ancestry: 0, influence: 0, mixed: 0, parallel: 0 };
			for (const link of links) {
				const hits = result.byEdge.get(link.id);
				if (hits) for (const kind of Object.keys(counts) as (keyof CrossingCounts)[]) counts[kind] += hits[kind];
			}
			const priority = crossingScore(counts);
			if (priority.some(Boolean) || links.some(({ id }) => backward.has(id)) || exploreWithoutConflict) {
				priorities.set(id, [...priority.map((value) => -value), links.length]);
			}
		}
		// IDs arrive in stable order. Visit each conflict endpoint before spending
		// the budget on a second move for the same card.
		const endpoints = [...priorities.keys()].sort((a, b) => compareScore(priorities.get(a)!, priorities.get(b)!));
		function* moves(id: string): Generator<Move> {
			const from = positions.get(id)!;
			const links = incident.get(id)!;
			const at = (y: number) => new Map([[id, { x: from.x, y }]]);
			const aligned = links.map((edge) => positions.get(peerOf(id, edge))!.y);
			const slots = candidateRows(current, [id], rowStep, aligned);
			const swaps = [...positions].filter(([other, { x }]) => other !== id && x === from.x)
				.sort((a, b) => Math.abs(a[1].y - from.y) - Math.abs(b[1].y - from.y));
			// Let distant vacancies compete before the shared budget is spent on nearby variants.
			const sameColumn = swaps.map(([, { y }]) => y);
			const rows = sameColumn.length ? sameColumn : [...positions.values()].map(({ y }) => y);
			const margin = sameColumn.length ? CLEARANCE : rowStep;
			const firstRows = new Set([...slots.filter((y) => y !== from.y).slice(0, 1), Math.min(...rows) - margin, Math.max(...rows) + margin]);
			for (const y of firstRows) yield at(y);
			for (const [other, point] of swaps.slice(0, 2)) yield new Map([[id, point], [other, from]]);
			// A whole isolated parent–child pair can also clear a conflict without being split.
			const parents = links.filter(({ kind }) => kind === "parentesco");
			if (parents.length === 1 && !current.bends.get(parents[0].id)?.length) {
				const other = peerOf(id, parents[0]);
				if (incident.get(other)!.filter(({ kind }) => kind === "parentesco").length === 1) {
					const to = positions.get(other)!;
					for (const y of candidateRows(current, [id, other], rowStep, aligned)) {
						yield new Map([[id, { x: from.x, y }], [other, { x: to.x, y }]]);
					}
				}
			}
			for (const y of slots) if (!firstRows.has(y)) yield at(y);
			for (const [other, point] of swaps.slice(2)) yield new Map([[id, point], [other, from]]);
		}
		function* columnMoves(id: string): Generator<Move> {
			if (!columnStep) return;
			const from = positions.get(id)!;
			const links = incident.get(id)!;
			const xs = [...new Set([...positions.values()].map(({ x }) => x))].sort((a, b) => a - b);
			const existing = xs.filter((x) => x !== from.x).sort((a, b) => Math.abs(a - from.x) - Math.abs(b - from.x) || a - b);
			// Try changing visual direction without exchanging the historical endpoints.
			const directedPeers = [...new Set(links.filter(({ kind }) => kind === "influencia" ||
				(kind === "parentesco" && exploreParentageDirection)).map((edge) => peerOf(id, edge)))];
			for (const other of directedPeers) {
				const point = positions.get(other)!;
				if (point.x !== from.x) yield new Map([[id, point], [other, from]]);
			}
			const otherSide = directedPeers.map((other) => {
				const x = positions.get(other)!.x;
				return x + (from.x <= x ? columnStep : -columnStep);
			}).filter((x) => x >= xs[0] - columnStep && x <= xs.at(-1)! + columnStep && x !== from.x);
			for (const x of new Set([...otherSide, ...existing, xs[0] - columnStep, xs.at(-1)! + columnStep])) {
				const ghost = { ...current, positions: new Map(positions).set(id, { x, y: from.y }) };
				const preferred = [from.y, ...links.map((edge) => positions.get(peerOf(id, edge))!.y)];
				for (const y of candidateRows(ghost, [id], rowStep, preferred).slice(0, 5)) yield new Map([[id, { x, y }]]);
			}
		}
		type Trial = { geometry: Geometry; score: number[]; id: string };
		const trials: Trial[] = [];
		const visited = new Set<string>();
		const queues = endpoints.flatMap((id) => [
			{ id, queue: moves(id), kind: "vertical" as const },
			...(columnStep ? [{ id, queue: columnMoves(id), kind: "columns" as const }] : []),
		]);
		const tested = { vertical: 0, columns: 0 };
		while (queues.length) {
			const { id, queue, kind } = queues.shift()!;
			if (tested[kind] >= config.search[kind]) continue;
			const next = queue.next();
			if (next.done) continue;
			queues.push({ id, queue, kind });
			const move = next.value;
			const key = JSON.stringify([...move].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
			if (visited.has(key) || [...move].every(([node, { x, y }]) => {
				const p = positions.get(node)!; return p.x === x && p.y === y;
			})) continue;
			visited.add(key);
			tested[kind]++;
			evaluations++;
			if (!clearOfCards(positions, move)) { rejected++; continue; }
			const movedColumns = new Set([...move].filter(([node, point]) => positions.get(node)!.x !== point.x).map(([node]) => node));
			const bends = movedColumns.size ? new Map(current.bends) : current.bends;
			if (movedColumns.size) {
				for (const { id, source, target, kind } of edges) {
					if (kind === "parentesco" && (movedColumns.has(source) || movedColumns.has(target))) bends.delete(id);
				}
			}
			const geometry = { ...current, positions: new Map([...positions, ...move]), bends };
			const evaluated = check(geometry);
			if (!evaluated.valid) { rejected++; continue; }
			trials.push({ geometry, score: objective(geometry, evaluated), id });
		}
		trials.sort((a, b) => compareScore(a.score, b.score));
		// Keep both the strongest raw trials and alternatives for other cards.
		// A move may look worse with stale curves, so evaluate that move after rerouting, too.
		const diverse = [...new Map(trials.toReversed().map((trial) => [trial.id, trial])).values()]
			.sort((a, b) => compareScore(a.score, b.score));
		const shortlist = [...new Set([...trials.slice(0, 3), ...diverse])].slice(0, config.search.reroutes);
		const keep = (geometry: Geometry) => {
			const evaluated = check(geometry);
			const cost = objective(geometry, evaluated);
			if (!evaluated.valid || !lessThan(cost, score)) return;
			best = geometry;
			result = evaluated;
			score = cost;
		};
		if (trials[0]) keep(trials[0].geometry);
		for (const { geometry } of shortlist) keep(routeSecondaryCurves(routeSingleApproaches(geometry, edges, check, objective), edges, check, objective));
		if (best === current) {
			reason = "nenhuma melhora no conjunto de propostas";
			break;
		}
		improvements++;
	}
	return { geometry: best, evaluations, improvements, rounds, rejected, reason };
}
