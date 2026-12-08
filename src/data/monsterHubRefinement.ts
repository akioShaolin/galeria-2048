import type { MonsterHubGraph } from "./monsterHub";
import { HUB_NODE_BORDER, HUB_NODE_HEIGHT, HUB_NODE_WIDTH, type Point } from "./monsterHubGeometry.ts";
import {
	createRouteAssessor, crossingScore, lessThan, routeSecondaryCurves, routeSingleApproaches,
	type CrossingCounts, type Geometry, type RouteAssessor,
} from "./monsterHubRoutes.ts";

type Edge = MonsterHubGraph["edges"][number]["data"];
type Move = Map<string, Point>;
const CLEARANCE = HUB_NODE_HEIGHT + 24;
const MAX_ROUNDS = 4;
const MAX_TRIALS_PER_ROUND = 240;
const MAX_REROUTES_PER_ROUND = 10;
const compareScore = (a: number[], b: number[]) => lessThan(a, b) ? -1 : lessThan(b, a) ? 1 : 0;

export function layoutScore(geometry: Geometry, result: ReturnType<RouteAssessor>, ancestry: Edge[], baseline: Geometry) {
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
	for (const { source, target } of ancestry) {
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
	return [...crossingScore(result.counts), gaps, alignment, Math.max(...ys) - Math.min(...ys), result.length, displacement];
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
) {
	const ancestry = edges.filter(({ kind }) => kind === "parentesco");
	const incident = new Map([...start.positions.keys()].map((id) => [id, [] as Edge[]]));
	for (const edge of edges) for (const id of [edge.source, edge.target]) incident.get(id)!.push(edge);
	const peerOf = (id: string, edge: Edge) => edge.source === id ? edge.target : edge.source;
	let best = start;
	let result = check(start);
	let score = layoutScore(start, result, ancestry, baseline);
	let evaluations = 0;
	let improvements = 0;

	for (let round = 0; round < MAX_ROUNDS && result.conflicts.size; round++) {
		const current = best;
		const positions = current.positions;
		const priorities = new Map<string, number[]>();
		for (const [id, links] of incident) {
			const counts: CrossingCounts = { ancestry: 0, influence: 0, mixed: 0, parallel: 0 };
			for (const link of links) {
				const hits = result.byEdge.get(link.id);
				if (hits) for (const kind of Object.keys(counts) as (keyof CrossingCounts)[]) counts[kind] += hits[kind];
			}
			const priority = crossingScore(counts);
			if (priority.some(Boolean)) priorities.set(id, [...priority.map((value) => -value), links.length]);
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
			for (const y of slots.slice(0, 3)) yield at(y);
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
			for (const y of slots.slice(3)) yield at(y);
			for (const [other, point] of swaps.slice(2)) yield new Map([[id, point], [other, from]]);
		}
		type Trial = { geometry: Geometry; score: number[]; id: string };
		const trials: Trial[] = [];
		const visited = new Set<string>();
		const queues = endpoints.map((id) => ({ id, queue: moves(id) }));
		let tested = 0;
		while (queues.length && tested < MAX_TRIALS_PER_ROUND) {
			const { id, queue } = queues.shift()!;
			const next = queue.next();
			if (next.done) continue;
			queues.push({ id, queue });
			const move = next.value;
			const key = JSON.stringify([...move].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
			if (visited.has(key) || [...move].every(([node, { y }]) => positions.get(node)!.y === y) || !clearOfCards(positions, move)) continue;
			visited.add(key);
			const geometry = { ...current, positions: new Map([...positions, ...move]) };
			const evaluated = check(geometry);
			tested++;
			evaluations++;
			if (!evaluated.valid) continue;
			trials.push({ geometry, score: layoutScore(geometry, evaluated, ancestry, baseline), id });
		}
		trials.sort((a, b) => compareScore(a.score, b.score));
		// Keep both the strongest raw trials and alternatives for other cards.
		// A move may look worse with stale curves, so evaluate that move after rerouting, too.
		const diverse = [...new Map(trials.toReversed().map((trial) => [trial.id, trial])).values()]
			.sort((a, b) => compareScore(a.score, b.score));
		const shortlist = [...new Set([...trials.slice(0, 3), ...diverse])].slice(0, MAX_REROUTES_PER_ROUND);
		const keep = (geometry: Geometry) => {
			const evaluated = check(geometry);
			const cost = layoutScore(geometry, evaluated, ancestry, baseline);
			if (!evaluated.valid || !lessThan(cost, score)) return;
			best = geometry;
			result = evaluated;
			score = cost;
		};
		for (const { geometry } of shortlist) {
			keep(geometry);
			keep(routeSecondaryCurves(routeSingleApproaches(geometry, edges, check), edges, check));
		}
		if (best === current) break;
		improvements++;
	}
	return { geometry: best, evaluations, improvements };
}
