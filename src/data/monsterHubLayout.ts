import type { MonsterHubGraph } from "./monsterHub";
import { HUB_NODE_HEIGHT, HUB_NODE_WIDTH, parentEndpoints, type Point } from "./monsterHubGeometry.ts";
import {
	assessRoutes, crossingScore, createRouteAssessor, emptyCrossings, lessThan as better, routeSecondaryCurves, routeSharedTrunks, routeSingleApproaches,
	type CrossingCounts, type Geometry, type RouteAssessor,
} from "./monsterHubRoutes.ts";
import { geometryMetrics, layoutScore, refineMonsterHubGeometry } from "./monsterHubRefinement.ts";
import { layoutCriteria, layoutObjective, monsterHubLayoutConfig, type LayoutConfig, type LayoutMetrics } from "./monsterHubLayoutConfig.ts";

export { HUB_NODE_HEIGHT, HUB_NODE_WIDTH } from "./monsterHubGeometry.ts";
const COLUMN_STEP = HUB_NODE_WIDTH + 156;
const ROW_STEP = HUB_NODE_HEIGHT + 56;
const COMPONENT_GAP = 200;
const compareId = (a: string, b: string) => a.localeCompare(b, "pt-BR") || (a < b ? -1 : a > b ? 1 : 0);

type Edge = MonsterHubGraph["edges"][number]["data"];
type LaneLink = { left: string; right: string };
const isLane = (id: string) => id.startsWith("\0");

export const HUB_SEARCH_LIMITS = { stagnation: 96, evaluations: 320 };

type Evaluation = { counts: CrossingCounts; score: number[]; valid: boolean };
export type LayoutDiagnostics = {
	initial: CrossingCounts; final: CrossingCounts;
	evaluations: number; improvements: number; elapsedMs: number;
	rounds: number; rejected: number; reasons: string[]; metrics: LayoutMetrics; objective: number[];
};

/** First improvement, then restart the same deterministic neighborhood from the new best. */
export function optimizeMonsterHubOrder<T>(
	baseline: T,
	candidates: (current: T) => Iterable<T>,
	evaluate: (candidate: T) => Evaluation,
	limits = HUB_SEARCH_LIMITS,
	stopWhen = (result: Evaluation) => crossingScore(result.counts).every((value) => value === 0),
) {
	let best = baseline;
	const initial = evaluate(best);
	let result = initial;
	let evaluations = 0;
	let improvements = 0;
	let rejected = 0;
	let stagnant = 0;
	const exhausted = () => evaluations >= limits.evaluations || stagnant >= limits.stagnation;
	// If all crossings are gone, preserve the current composition.
	const resolved = () => result.valid && stopWhen(result);
	while (!exhausted() && !resolved()) {
		let improved = false;
		for (const candidate of candidates(best)) {
			const evaluation = evaluate(candidate);
			evaluations++;
			if (!evaluation.valid) rejected++;
			if (evaluation.valid && (!result.valid || better(evaluation.score, result.score))) {
				best = candidate;
				result = evaluation;
				improvements++;
				stagnant = 0;
				improved = true;
				break;
			}
			stagnant++;
			if (exhausted()) break;
		}
		if (!improved) break;
	}
	const reason = resolved() ? "objetivo de parada satisfeito" : evaluations >= limits.evaluations ? "limite de propostas"
		: stagnant >= limits.stagnation ? "limite sem melhora" : "propostas esgotadas";
	return { best, initial: initial.counts, final: result.counts, evaluations, improvements, rejected, reason };
}

function median(values: number[]) {
	const sorted = [...values].sort((a, b) => a - b);
	return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
}

function connectedComponents(ids: string[], links: Map<string, Set<string>>) {
	const seen = new Set<string>();
	const components: string[][] = [];
	for (const id of ids) {
		if (seen.has(id)) continue;
		const group = [id];
		seen.add(id);
		for (const member of group) {
			for (const neighbor of links.get(member) ?? []) {
				if (seen.has(neighbor)) continue;
				seen.add(neighbor);
				group.push(neighbor);
			}
		}
		components.push(group.sort(compareId));
	}
	return components.sort((a, b) => b.length - a.length || compareId(a[0], b[0]));
}

function assignColumns(ids: string[], edges: Edge[]) {
	const next = new Map(ids.map((id) => [id, new Set<string>()]));
	const degree = new Map(ids.map((id) => [id, 0]));
	const append = ({ source, target }: Edge) => {
		next.get(source)!.add(target);
		degree.set(target, degree.get(target)! + 1);
	};
	for (const edge of edges) if (edge.kind === "parentesco") append(edge);

	const reaches = (start: string, goal: string) => {
		const stack = [start];
		const seen = new Set<string>();
		while (stack.length) {
			const id = stack.pop()!;
			if (id === goal) return true;
			if (seen.has(id)) continue;
			seen.add(id);
			stack.push(...next.get(id)!);
		}
		return false;
	};
	// Start from the historical generations; visual direction may change in refinement.
	for (const edge of edges) {
		if (edge.kind === "influencia" && !reaches(edge.target, edge.source)) append(edge);
	}

	const columns = new Map(ids.map((id) => [id, 0]));
	const order = ids.filter((id) => degree.get(id) === 0);
	for (const id of order) {
		for (const target of next.get(id)!) {
			columns.set(target, Math.max(columns.get(target)!, columns.get(id)! + 1));
			degree.set(target, degree.get(target)! - 1);
			if (degree.get(target) === 0) order.push(target);
		}
	}
	if (order.length !== ids.length) throw new Error("[monster-hub] Ciclo nas colunas de parentesco.");

	// Move short branches toward their destination instead of starting every root at column zero.
	for (const id of order.reverse()) {
		const targets = [...next.get(id)!];
		if (targets.length) columns.set(id, Math.min(...targets.map((target) => columns.get(target)!)) - 1);
	}

	const directed = new Set(edges.filter(({ kind }) => kind !== "paralelo").flatMap(({ source, target }) => [source, target]));
	const parallels = new Map(ids.map((id) => [id, new Set<string>()]));
	for (const edge of edges) {
		if (edge.kind !== "paralelo") continue;
		parallels.get(edge.source)!.add(edge.target);
		parallels.get(edge.target)!.add(edge.source);
	}
	const anchors = ids.filter((id) => directed.has(id));
	if (!anchors.length) {
		anchors.push([...ids].sort((a, b) => parallels.get(b)!.size - parallels.get(a)!.size || compareId(a, b))[0]);
	}
	const placed = new Set(anchors);
	for (const id of anchors) {
		for (const peer of parallels.get(id)!) {
			if (placed.has(peer)) continue;
			placed.add(peer);
			columns.set(peer, columns.get(id)! + 1);
			anchors.push(peer);
		}
	}
	return columns;
}

const rowCoordinates = (layers: string[][]) => new Map(layers.flatMap((layer) =>
	layer.map((id, index) => [id, index - (layer.length - 1) / 2] as const),
));

function indexParentage(boundaries: LaneLink[][]) {
	const incoming = new Map<string, string[]>();
	const outgoing = new Map<string, string[]>();
	for (const { left, right } of boundaries.flat()) {
		incoming.set(right, [...(incoming.get(right) ?? []), left]);
		outgoing.set(left, [...(outgoing.get(left) ?? []), right]);
	}
	return { incoming, outgoing };
}

function orderRows(layers: string[][], boundaries: LaneLink[][], { incoming, outgoing }: ReturnType<typeof indexParentage>) {
	const families = layers.slice(0, -1).map((layer) => layer.filter((id) => !isLane(id)).flatMap((parent) => {
		const children = (outgoing.get(parent) ?? []).filter((id) => !isLane(id));
		return children.length ? [{ parent, children, exclusive: children.filter((id) => incoming.get(id)!.length === 1) }] : [];
	}));
	const score = (candidate: string[][]) => {
		const rows = rowCoordinates(candidate);
		const visibleOrder = new Map(candidate.flatMap((layer) => layer.filter((id) => !isLane(id))
			.map((id, index) => [id, index] as const)));
		let crossings = 0;
		let inversions = 0;
		let familyGaps = 0;
		let parentDrift = 0;
		let routeLength = 0;
		for (const links of boundaries) {
			for (const [i, a] of links.entries()) {
				const drift = ROW_STEP * (rows.get(a.left)! - rows.get(a.right)!);
				parentDrift += Math.abs(drift);
				routeLength += Math.hypot(COLUMN_STEP - HUB_NODE_WIDTH, drift);
				for (const b of links.slice(i + 1)) {
					if ((rows.get(a.left)! - rows.get(b.left)!) * (rows.get(a.right)! - rows.get(b.right)!) < 0) crossings++;
				}
			}
		}
		// Each route crosses intermediate columns only inside its own reserved lane,
		// so box intersections are excluded by construction.
		const gaps = (ids: string[]) => {
			if (ids.length < 2) return 0;
			const indices = ids.map((id) => visibleOrder.get(id)!);
			return Math.max(...indices) - Math.min(...indices) + 1 - indices.length;
		};
		for (const boundary of families) {
			for (const family of boundary) familyGaps += gaps(family.children) + gaps(family.exclusive);
			const exclusive = boundary.filter((family) => family.exclusive.length).map(({ parent, exclusive }) => ({
				parent: visibleOrder.get(parent)!,
				center: median(exclusive.map((id) => visibleOrder.get(id)!)),
			}));
			for (const [i, a] of exclusive.entries()) {
				for (const b of exclusive.slice(i + 1)) {
					if ((a.parent - b.parent) * (a.center - b.center) < 0) inversions++;
				}
			}
		}
		return [crossings, inversions, familyGaps, parentDrift, routeLength];
	};

	let best = layers.map((layer) => [...layer]);
	let bestScore = score(best);
	const keepBest = (candidate: string[][]) => {
		const cost = score(candidate);
		if (better(cost, bestScore)) {
			best = candidate.map((layer) => [...layer]);
			bestScore = cost;
		}
	};
	const sweepLayer = (candidate: string[][], index: number, forward: boolean, groupFamilies: boolean) => {
		const rows = rowCoordinates(candidate);
		const neighbors = forward ? incoming : outgoing;
		const weight = (id: string) => {
			const ids = neighbors.get(id) ?? [];
			return ids.length ? median(ids.map((peer) => rows.get(peer)!)) : rows.get(id)!;
		};
		const siblingBlocks = groupFamilies && index > 0
			? families[index - 1].filter(({ exclusive }) => exclusive.length > 1).map(({ exclusive }) => exclusive)
			: [];
		const grouped = new Set(siblingBlocks.flat());
		const comparator = (a: string, b: string) => weight(a) - weight(b) || compareId(a, b);
		const blocks = [...siblingBlocks.map((siblings) => [...siblings].sort(comparator)),
			...candidate[index].filter((id) => !grouped.has(id)).map((id) => [id])];
		const weighted = blocks.map((ids) => ({ ids, weight: median(ids.map(weight)) }));
		weighted.sort((a, b) => a.weight - b.weight || compareId(a.ids[0], b.ids[0]));
		candidate[index] = weighted.flatMap(({ ids }) => ids);
	};

	// Compare grouped and unconstrained median sweeps. Shared children are never
	// assigned to one family arbitrarily; on conflict they follow all their parents.
	for (const groupFamilies of [true, false]) {
		const candidate = best.map((layer) => [...layer]);
		const columns = [...candidate.keys()];
		const seen = new Set<string>();
		for (let round = 0; round < 8; round++) {
			const signature = JSON.stringify(candidate);
			if (seen.has(signature)) break;
			seen.add(signature);
			for (const forward of [true, false]) {
				for (const index of forward ? columns.slice(1) : columns.slice(0, -1).reverse()) {
					sweepLayer(candidate, index, forward, groupFamilies);
					keepBest(candidate);
				}
			}
		}
	}

	// A family can be split even in a layout with zero crossings. Closing the
	// gap may need its neighbors to move together, so try coordinated proposals.
	for (let pass = 0; pass < 4; pass++) {
		const previousBest = bestScore;
		for (const [boundary, groups] of families.entries()) {
			const index = boundary + 1;
			for (const family of groups) {
				for (const memberIds of [family.exclusive, family.children]) {
					if (memberIds.length < 2) continue;
					const members = new Set(memberIds);
					const before = best[index];
					const siblings = before.filter((id) => members.has(id));
					const visible = before.filter((id) => !isLane(id));
					if (visible.indexOf(siblings.at(-1)!) - visible.indexOf(siblings[0]) === siblings.length - 1) continue;
					const others = before.filter((id) => !members.has(id));
					const first = before.indexOf(siblings[0]);
					const last = before.indexOf(siblings.at(-1)!);
					for (const at of new Set([first, last - siblings.length + 1])) {
						const candidate = best.map((layer) => [...layer]);
						candidate[index] = [...others.slice(0, at), ...siblings, ...others.slice(at)];
						keepBest(candidate);
						for (let i = index + 1; i < layers.length; i++) sweepLayer(candidate, i, true, true);
						for (let i = index - 1; i >= 0; i--) sweepLayer(candidate, i, false, true);
						keepBest(candidate);
					}
				}
			}
		}
		if (bestScore === previousBest) break;
	}

	// Fix local inversions that survived the sweeps without giving up any primary improvement.
	const refined = best.map((layer) => [...layer]);
	for (let pass = 0; pass < 8; pass++) {
		let improved = false;
		for (const layer of refined) {
			for (let i = 0; i + 1 < layer.length; i++) {
				[layer[i], layer[i + 1]] = [layer[i + 1], layer[i]];
				const cost = score(refined);
				if (better(cost, bestScore)) {
					bestScore = cost;
					improved = true;
				} else {
					[layer[i], layer[i + 1]] = [layer[i + 1], layer[i]];
				}
			}
		}
		if (!improved) break;
	}
	return refined;
}

// Fit each node or lane as close to its preferred Y as possible without changing
// the column order or reducing clearance. Merge neighboring groups that collide;
// fitting their median in offset-free coordinates preserves the minimum spacing.
function fitColumn(targets: number[]) {
	type Pack = { first: number; values: number[]; center: number };
	const packs: Pack[] = [];
	for (const [index, target] of targets.entries()) {
		const value = target - index * ROW_STEP;
		packs.push({ first: index, values: [value], center: value });
		while (packs.length > 1 && packs.at(-2)!.center > packs.at(-1)!.center) {
			const bottom = packs.pop()!;
			const top = packs.at(-1)!;
			top.values.push(...bottom.values);
			top.center = median(top.values);
		}
	}
	return packs.flatMap(({ first, center, values }) => values.map((_, i) => center + (first + i) * ROW_STEP));
}

function alignRows(layers: string[][], boundaries: LaneLink[][], { incoming, outgoing }: ReturnType<typeof indexParentage>) {
	const closeNeighbors = (ids: string[] = []) => {
		const real = ids.filter((id) => !isLane(id));
		return real.length ? real : ids;
	};
	const rows = new Map([...rowCoordinates(layers)].map(([id, row]) => [id, row * ROW_STEP]));
	const links = boundaries.flat();
	const families = layers.flat().filter((id) => !isLane(id)).map((id) => ({
		id, children: closeNeighbors(outgoing.get(id)),
	})).filter(({ children }) => children.length);
	const score = () => [
		families.reduce((sum, { id, children }) => sum + Math.abs(rows.get(id)! - median(children.map((child) => rows.get(child)!))), 0),
		links.reduce((sum, { left, right }) => sum + Math.abs(rows.get(left)! - rows.get(right)!), 0),
		links.reduce((sum, { left, right }) => sum + Math.hypot(COLUMN_STEP - HUB_NODE_WIDTH, rows.get(left)! - rows.get(right)!), 0),
	];
	let best = new Map(rows);
	let bestScore = score();
	for (let round = 0; round < 16; round++) {
		const previous = new Map(rows);
		for (const forward of [true, false]) {
			for (const layer of forward ? layers : [...layers].reverse()) {
				const targets = layer.map((id) => {
					const parents = closeNeighbors(incoming.get(id));
					const children = closeNeighbors(outgoing.get(id));
					const primary = forward ? parents : children;
					const fallback = forward ? children : parents;
					const neighbors = primary.length ? primary : fallback;
					return neighbors.length ? median(neighbors.map((neighbor) => rows.get(neighbor)!)) : rows.get(id)!;
				});
				fitColumn(targets).forEach((row, i) => rows.set(layer[i], row));
			}
			const cost = score();
			if (better(cost, bestScore)) {
				best = new Map(rows);
				bestScore = cost;
			}
		}
		if ([...rows].every(([id, row]) => Math.abs(row - previous.get(id)!) < 0.01)) break;
	}
	return best;
}

/** Move a root and its exclusive influence leaves together, without touching genealogy. */
function placeFreeBranches(ids: string[], edges: Edge[], geometry: Geometry, baseline: Geometry, check: RouteAssessor, config: LayoutConfig) {
	const incident = new Map(ids.map((id) => [id, [] as Edge[]]));
	for (const edge of edges) {
		incident.get(edge.source)!.push(edge);
		incident.get(edge.target)!.push(edge);
	}
	let best = geometry;
	let score = layoutScore(best, check(best), edges, baseline, config);
	for (const root of ids) {
		const connections = incident.get(root)!;
		if (connections.some(({ kind, target }) => kind === "parentesco" || (kind === "influencia" && target === root))) continue;
		const leaves = connections.filter(({ kind, source, target }) => kind === "influencia" && source === root && incident.get(target)!.length === 1)
			.map(({ target }) => target);
		if (!leaves.length) continue;
		const branch = new Set([root, ...leaves]);
		const targets = connections.filter(({ kind, source, target }) => kind === "influencia" && source === root && !branch.has(target))
			.map(({ target }) => best.positions.get(target)!);
		if (!targets.length) continue;
		const origin = best.positions.get(root)!;
		const columnLimit = Math.min(...targets.map(({ x }) => x)) - COLUMN_STEP;
		const outside = [...best.positions].filter(([id]) => !branch.has(id)).map(([, point]) => point);
		const rows = [...new Set(outside.flatMap(({ y }) => [y - ROW_STEP, y, y + ROW_STEP]).concat(origin.y))];
		const top = Math.min(...[...best.positions.values()].map(({ y }) => y));
		const bottom = Math.max(...[...best.positions.values()].map(({ y }) => y));
		const right = Math.max(...outside.map(({ x }) => x));
		const base = best;
		for (let x = origin.x + COLUMN_STEP; x <= columnLimit; x += COLUMN_STEP) for (const y of rows) {
			// A two-card branch can share one row; larger branches retain their internal offsets.
			for (const align of leaves.length === 1 ? [false, true] : [false]) {
				const positions = new Map(base.positions);
				const moved = [...branch].map((id) => {
					const point = base.positions.get(id)!;
					return [id, { x: x + point.x - origin.x, y: align ? y : y + point.y - origin.y }] as const;
				});
				if (moved.some(([, point]) => point.x > right || point.y < top || point.y > bottom || outside.some((obstacle) =>
					Math.abs(obstacle.x - point.x) < HUB_NODE_WIDTH + 1 && Math.abs(obstacle.y - point.y) < ROW_STEP - 1,
				))) continue;
				for (const [id, point] of moved) positions.set(id, point);
				if (moved.some(([id, point]) => incident.get(id)!.some(({ kind, source, target }) =>
					kind === "influencia" && source === id && base.positions.get(target)!.x > base.positions.get(id)!.x &&
					positions.get(target)!.x <= point.x,
				))) continue;
				const proposed = { ...base, positions };
				const evaluated = check(proposed);
				if (!evaluated.valid) continue;
				const cost = layoutScore(proposed, evaluated, edges, baseline, config);
				if (!better(cost, score)) continue;
				best = proposed;
				score = cost;
			}
		}
	}
	return best;
}

function layoutComponent(ids: string[], edges: Edge[], optimize: boolean, config: LayoutConfig) {
	const columns = assignColumns(ids, edges);
	const ranks = [...new Set(columns.values())].sort((a, b) => a - b);
	const rankIndex = new Map(ranks.map((rank, index) => [rank, index]));
	const layers = ranks.map(() => [] as string[]);
	const boundaries = ranks.slice(1).map(() => [] as LaneLink[]);
	const laneIds = new Map<string, string[]>();
	for (const id of ids) layers[rankIndex.get(columns.get(id)!)!].push(id);
	for (const { id, source, target, kind } of edges) {
		if (kind !== "parentesco") continue;
		const first = rankIndex.get(columns.get(source)!)!;
		const last = rankIndex.get(columns.get(target)!)!;
		const lanes: string[] = [];
		let previous = source;
		for (let index = first + 1; index < last; index++) {
			// Virtual lanes are layout-only; never add dummy nodes to the public graph.
			const lane = `\0${id}:${index}`;
			lanes.push(lane);
			layers[index].push(lane);
			boundaries[index - 1].push({ left: previous, right: lane });
			previous = lane;
		}
		boundaries[last - 1].push({ left: previous, right: target });
		laneIds.set(id, lanes);
	}

	const parentage = indexParentage(boundaries);
	const baseline = orderRows(layers, boundaries, parentage);
	const geometry = (order: string[][]): Geometry => {
		const rows = alignRows(order, boundaries, parentage);
		const positions = new Map(order.flatMap((layer, index) => layer.map((id) => [
			id, { x: HUB_NODE_WIDTH / 2 + index * COLUMN_STEP, y: rows.get(id)! },
		] as const)));
		const bends = new Map([...laneIds].map(([id, lanes]) => [id, lanes.flatMap((lane) => {
			const { x, y } = positions.get(lane)!;
			return [{ x: x - HUB_NODE_WIDTH / 2, y }, { x: x + HUB_NODE_WIDTH / 2, y }];
		})] as const));
		// Lanes reserve geometry during row packing; only real cards are solid obstacles.
		return { positions: new Map([...positions].filter(([id]) => !isLane(id))), bends };
	};

	const baseGeometry = geometry(baseline);
	let selected = baseGeometry;
	let diagnostics: Omit<LayoutDiagnostics, "elapsedMs" | "objective"> | undefined;
	if (edges.length > 1) {
		const geometries = new WeakMap([[baseline, baseGeometry]]);
		const check = createRouteAssessor(edges);
		const objective = (candidate: Geometry, result: ReturnType<RouteAssessor>) => layoutScore(candidate, result, edges, baseGeometry, config);
		const ancestry = edges.filter(({ kind }) => kind === "parentesco");
		const ancestors = new Map<string, string[]>();
		for (const { source, target } of ancestry) {
			if (!ancestors.has(target)) ancestors.set(target, []);
			ancestors.get(target)!.push(source);
		}
		const familyKey = (id: string) => ancestors.get(id)?.length === 1 ? ancestors.get(id)![0] : undefined;
		function* swaps(layer: string[]) {
			const blocks: string[][] = [];
			for (const id of layer) {
				const key = familyKey(id);
				const tail = blocks.at(-1);
				if (key !== undefined && tail && familyKey(tail[0]) === key) tail.push(id);
				else blocks.push([id]);
			}
			const proposals: string[][] = [];
			for (let i = 0; i + 1 < blocks.length; i++) {
				proposals.push([...blocks.slice(0, i), blocks[i + 1], blocks[i], ...blocks.slice(i + 2)].flat());
			}
			for (const [i, block] of blocks.entries()) {
				for (let j = 0; j + 1 < block.length; j++) {
					const swapped = [...block];
					[swapped[j], swapped[j + 1]] = [swapped[j + 1], swapped[j]];
					proposals.push([...blocks.slice(0, i), swapped, ...blocks.slice(i + 1)].flat());
				}
			}
			const signatures = new Set(proposals.map((proposal) => JSON.stringify(proposal)));
			yield* proposals;
			// Crossing a family boundary is a presentation trade-off, not a constraint.
			for (let i = 0; i + 1 < layer.length; i++) {
				const proposal = [...layer];
				[proposal[i], proposal[i + 1]] = [proposal[i + 1], proposal[i]];
				if (!signatures.has(JSON.stringify(proposal))) yield proposal;
			}
		}
		function* candidates(order: string[][]) {
			const neighborhood = order.map((layer) => [...swaps(layer)]);
			for (const [i, alternatives] of neighborhood.entries()) {
				for (const layer of alternatives) {
					const candidate = [...order];
					candidate[i] = layer;
					yield candidate;
				}
			}
			// Some improvements need both ends of a branch to move together.
			for (let i = 0; i + 1 < order.length; i++) {
				for (const left of neighborhood[i].slice(0, 4)) {
					for (const right of neighborhood[i + 1].slice(0, 4)) {
						const candidate = [...order];
						candidate[i] = left;
						candidate[i + 1] = right;
						yield candidate;
					}
				}
			}
		}
		const evaluate = (candidate: string[][]): Evaluation => {
			const proposed = geometries.get(candidate) ?? geometry(candidate);
			geometries.set(candidate, proposed);
			const evaluation = check(proposed);
			return { valid: evaluation.valid, counts: evaluation.counts, score: objective(proposed, evaluation) };
		};
		const simpleStop = config.mode === "lexicographic" && config.order.slice(0, 6).join() === "ancestryBackward,ancestry,influence,backward,parallel,family";
		const result = optimizeMonsterHubOrder(baseline, candidates, evaluate,
			{ evaluations: optimize ? config.search.orderEvaluations : 0, stagnation: config.search.stagnation },
			(result) => simpleStop ? crossingScore(result.counts).every((value) => value === 0) : result.score.every((value) => value === 0));
		selected = geometries.get(result.best)!;
		let vertical = { evaluations: 0, improvements: 0, rounds: 0, rejected: 0, reason: "desabilitado" };
		if (optimize) {
			selected = routeSecondaryCurves(selected, edges, check, objective);
			selected = placeFreeBranches(ids, edges, selected, baseGeometry, check, config);
			selected = routeSingleApproaches(selected, edges, check, objective);
			selected = routeSharedTrunks(selected, edges, COLUMN_STEP, check, objective);
			selected = routeSecondaryCurves(selected, edges, check, objective);
			const refined = refineMonsterHubGeometry(selected, edges, ROW_STEP, baseGeometry, check, config, COLUMN_STEP);
			vertical = refined;
			selected = refined.geometry;
			selected = routeSharedTrunks(selected, edges, COLUMN_STEP, check, objective);
		}
		const evaluated = check(selected);
		if (!evaluated.valid) throw new Error("[monster-hub] O layout terminou com geometria inválida.");
		diagnostics = {
			initial: result.initial, final: evaluated.counts, evaluations: result.evaluations + vertical.evaluations,
			improvements: result.improvements + vertical.improvements, rounds: vertical.rounds, rejected: result.rejected + vertical.rejected,
			reasons: [`Ordenação: ${result.reason}`, `Refinamento: ${vertical.reason}`], metrics: geometryMetrics(selected, evaluated, edges, baseGeometry),
		};
	}

	// Reserve the full genealogy corridor when shelves place disconnected components.
	const allY = [...selected.positions.values(), ...[...selected.bends.values()].flat()].map(({ y }) => y);
	const allX = [...selected.positions.values()].map(({ x }) => x);
	const left = Math.min(...allX);
	const top = Math.min(...allY);
	const height = HUB_NODE_HEIGHT + Math.max(...allY) - top;
	const offset = (point: Point) => ({ x: point.x - left + HUB_NODE_WIDTH / 2, y: point.y - top + HUB_NODE_HEIGHT / 2 });
	return {
		positions: ids.map((id) => [id, offset(selected.positions.get(id)!)] as const),
		bends: [...selected.bends].map(([id, points]) => [id, points.map(offset)] as const),
		secondaryOffsets: selected.secondaryOffsets ?? new Map<string, number>(),
		width: HUB_NODE_WIDTH + Math.max(...allX) - left,
		height,
		diagnostics,
	};
}

export function buildMonsterHubLayout(graph: MonsterHubGraph, options: {
	optimize?: boolean;
	config?: LayoutConfig;
	onDiagnostics?: (diagnostics: LayoutDiagnostics) => void;
} = {}) {
	const start = options.onDiagnostics ? performance.now() : 0;
	const config = options.config ?? monsterHubLayoutConfig;
	const ids = graph.nodes.map(({ data }) => data.id).sort(compareId);
	const edges = graph.edges.map(({ data }) => data).sort((a, b) => compareId(a.id, b.id));
	const neighbors = new Map(ids.map((id) => [id, new Set<string>()]));
	const strength = new Map(ids.map((id) => [id, 0]));
	for (const { source, target, kind } of edges) {
		neighbors.get(source)!.add(target);
		neighbors.get(target)!.add(source);
		for (const id of [source, target]) strength.set(id, strength.get(id)! + (kind === "parentesco" ? 5 : 1));
	}
	const groups = connectedComponents(ids, neighbors);
	const components = groups.map((group) => {
		const members = new Set(group);
		return layoutComponent(group, edges.filter(({ source }) => members.has(source)), options.optimize !== false, config);
	});
	const area = components.reduce((sum, { width, height }) => sum + (width + COMPONENT_GAP) * (height + COMPONENT_GAP), 0);
	const shelfWidth = Math.max(Math.sqrt(area) * 1.25, ...components.map(({ width }) => width));
	const positions: Record<string, Point> = Object.create(null);
	const parentBends: Record<string, Point[]> = Object.create(null);
	const secondaryOffsets: Record<string, number> = Object.create(null);
	let x = 0;
	let y = 0;
	let rowHeight = 0;
	for (const component of components) {
		if (x > 0 && x + component.width > shelfWidth) {
			x = 0;
			y += rowHeight + COMPONENT_GAP;
			rowHeight = 0;
		}
		const offset = (point: Point) => ({ x: x + point.x, y: y + point.y });
		for (const [id, point] of component.positions) positions[id] = offset(point);
		for (const [id, points] of component.bends) parentBends[id] = points.map(offset);
		for (const [id, curve] of component.secondaryOffsets) secondaryOffsets[id] = curve;
		x += component.width + COMPONENT_GAP;
		rowHeight = Math.max(rowHeight, component.height);
	}

	const initialFocusNodeId = [...(groups[0] ?? [])]
		.sort((a, b) => strength.get(b)! - strength.get(a)! || compareId(a, b))[0];
	const assembled = assessRoutes({
		positions: new Map(Object.entries(positions)),
		bends: new Map(Object.entries(parentBends)),
		secondaryOffsets: new Map(Object.entries(secondaryOffsets)),
	}, edges);
	if (!assembled.valid) throw new Error("[monster-hub] A disposição dos componentes violou uma restrição estrutural.");
	if (options.onDiagnostics) {
		const result: LayoutDiagnostics = {
			initial: emptyCrossings(),
			final: assembled.counts,
			evaluations: 0, improvements: 0, elapsedMs: 0,
			rounds: 0, rejected: 0, reasons: [],
			metrics: Object.fromEntries(Object.keys(layoutCriteria).map((key) => [key, 0])) as LayoutMetrics, objective: [],
		};
		for (const { diagnostics } of components) {
			if (!diagnostics) continue;
			for (const kind of ["ancestry", "influence", "mixed", "parallel"] as const) {
				result.initial[kind] += diagnostics.initial[kind];
			}
			result.evaluations += diagnostics.evaluations;
			result.improvements += diagnostics.improvements;
			result.rounds += diagnostics.rounds;
			result.rejected += diagnostics.rejected;
			result.reasons.push(...diagnostics.reasons.filter((reason) => !result.reasons.includes(reason)));
			for (const key of Object.keys(layoutCriteria) as (keyof LayoutMetrics)[]) result.metrics[key] += diagnostics.metrics[key];
		}
		// A component with one edge has no search diagnostics, but still contributes to the objective.
		for (const component of components.filter(({ diagnostics }) => !diagnostics)) {
			const positions = new Map(component.positions);
			const links = edges.filter(({ source }) => positions.has(source));
			const geometry = { positions, bends: new Map(component.bends), secondaryOffsets: component.secondaryOffsets };
			const metrics = geometryMetrics(geometry, assessRoutes(geometry, links), links, geometry);
			for (const key of Object.keys(layoutCriteria) as (keyof LayoutMetrics)[]) result.metrics[key] += metrics[key];
		}
		result.metrics.ancestry = assembled.counts.ancestry;
		result.metrics.influence = assembled.counts.influence + assembled.counts.mixed;
		result.metrics.parallel = assembled.counts.parallel;
		result.objective = layoutObjective(result.metrics, config);
		result.elapsedMs = performance.now() - start;
		options.onDiagnostics(result);
	}
	return { positions, parentBends, secondaryOffsets, initialFocusNodeId };
}

/** Convert absolute bends to Cytoscape's projection along/across the explicit edge endpoints. */
export function parentSegmentStyle(source: Point, target: Point, bends: Point[]) {
	const { from, to } = parentEndpoints(source, target);
	const dx = to.x - from.x;
	const dy = to.y - from.y;
	const length = Math.hypot(dx, dy);
	return {
		"segment-weights": bends.map((bend) => ((bend.x - from.x) * dx + (bend.y - from.y) * dy) / (length * length)).join(" "),
		"segment-distances": bends.map((bend) => ((bend.y - from.y) * dx - (bend.x - from.x) * dy) / length).join(" "),
	};
}
