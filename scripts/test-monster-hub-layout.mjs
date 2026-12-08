import assert from "node:assert/strict";
import { test } from "node:test";
import { buildMonsterHubLayout, HUB_NODE_HEIGHT, HUB_NODE_WIDTH, optimizeMonsterHubOrder, parentSegmentStyle } from "../src/data/monsterHubLayout.ts";
import { crossesNode, HUB_INFLUENCE_OFFSET, HUB_PARALLEL_OFFSET, makeRoute, routesCross, secondaryPoints, visibleSecondaryPoints } from "../src/data/monsterHubGeometry.ts";
import { assessRoutes, createRouteAssessor, crossingScore, lessThan, routeSharedTrunks, routeSingleApproaches } from "../src/data/monsterHubRoutes.ts";
import { geometryMetrics, layoutScore, refineMonsterHubGeometry } from "../src/data/monsterHubRefinement.ts";

const graph = (ids, relations) => ({
	nodes: ids.map((id) => ({ data: { id } })),
	edges: relations.map(([source, target, kind = "parentesco"]) => ({
		data: { source, target, kind, id: `${source}-${target}` },
	})),
});

test("a ordem dos dados não muda o desenho, incluindo grupos desconectados", () => {
	const input = graph(["a", "b", "c", "d", "e"], [["a", "b"], ["a", "c"], ["d", "e", "paralelo"]]);
	assert.deepEqual(buildMonsterHubLayout(input), buildMonsterHubLayout({
		nodes: input.nodes.toReversed(), edges: input.edges.toReversed(),
	}));
});

test("o parentesco tem prioridade sobre uma influência em sentido contrário", () => {
	const { positions } = buildMonsterHubLayout(graph(["a", "b", "c", "d"], [
		["a", "b"], ["b", "c"], ["c", "a", "influencia"], ["c", "d", "influencia"],
	]));
	assert.ok(positions.a.x < positions.b.x && positions.b.x < positions.c.x);
	assert.ok(positions.c.x < positions.d.x);
});

test("troca a ordem das linhas quando o desempate por ID cruzaria parentescos", () => {
	const { positions } = buildMonsterHubLayout(graph(["a", "b", "c", "x", "y"], [
		["a", "x"], ["b", "y"], ["x", "c"], ["y", "c"],
	]));
	// The first two branches can be read as a pair of uninterrupted paths before converging.
	assert.equal(Math.sign(positions.a.y - positions.b.y), Math.sign(positions.x.y - positions.y.y));

	const reversed = buildMonsterHubLayout(graph(["a", "b", "c", "x", "y"], [
		["a", "y"], ["b", "x"], ["x", "c"], ["y", "c"],
	])).positions;
	assert.equal(Math.sign(reversed.a.y - reversed.b.y), Math.sign(reversed.y.y - reversed.x.y));
});

test("uma relação longa usa um corredor fora da caixa intermediária", () => {
	const input = graph(["a", "b", "c"], [
		["a", "b"], ["b", "c"], ["a", "c"],
	]);
	const { positions, parentBends } = buildMonsterHubLayout(input, { optimize: false });
	const bends = parentBends["a-c"];
	assert.equal(bends.length, 2);
	assert.equal(bends[0].x, positions.b.x - HUB_NODE_WIDTH / 2);
	assert.equal(bends[1].x, positions.b.x + HUB_NODE_WIDTH / 2);
	assert.equal(bends[0].y, bends[1].y);
	assert.ok(Math.abs(bends[0].y - positions.b.y) > HUB_NODE_HEIGHT / 2);
	assert.ok(Object.values(parentSegmentStyle(positions.a, positions.c, bends)).every(
		(value) => value.split(" ").length === 2 && value.split(" ").every((number) => Number.isFinite(Number(number))),
	));
	const optimized = buildMonsterHubLayout(input);
	assert.deepEqual(optimized.parentBends["a-c"], [point(positions.b.x + HUB_NODE_WIDTH / 2, optimized.positions.a.y)]);
});

const columnOrder = (positions, id) => Object.keys(positions)
	.filter((member) => positions[id].x === positions[member].x)
	.sort((a, b) => positions[a].y - positions[b].y);

test("irmãos de duas famílias ficam contíguos, ordenados pelos pais e alinhados pelas medianas", () => {
	const { positions } = buildMonsterHubLayout(graph(
		["pai-a", "pai-b", "a", "b", "c", "d", "e", "destino-comum"],
		[["pai-a", "a"], ["pai-b", "b"], ["pai-a", "c"], ["pai-b", "d"], ["pai-a", "e"],
			...["a", "b", "c", "d", "e"].map((id) => [id, "destino-comum"])],
	));
	const column = columnOrder(positions, "a");
	const siblings = ["a", "c", "e"].map((id) => column.indexOf(id)).sort((a, b) => a - b);
	const otherSiblings = ["b", "d"].map((id) => column.indexOf(id)).sort((a, b) => a - b);
	assert.equal(siblings[2] - siblings[0], 2);
	assert.equal(otherSiblings[1] - otherSiblings[0], 1);
	assert.equal(Math.sign(positions["pai-a"].y - positions["pai-b"].y), Math.sign(siblings[1] - otherSiblings[0]));
	assert.equal(positions["pai-a"].y, positions[column[siblings[1]]].y);
	assert.equal(positions["pai-b"].y, (positions.b.y + positions.d.y) / 2);
	assert.equal(positions[column[siblings[1]]].y - positions[column[siblings[0]]].y,
		positions[column[siblings[2]]].y - positions[column[siblings[1]]].y);
});

test("um descendente único preserva a linha do pai em uma coluna com outro bloco", () => {
	const { positions } = buildMonsterHubLayout(graph(
		["pai-a", "pai-b", "a", "b", "c", "d", "destino-comum"],
		[["pai-a", "a"], ["pai-b", "b"], ["pai-a", "c"], ["pai-a", "d"],
			...["a", "b", "c", "d"].map((id) => [id, "destino-comum"])],
	));
	assert.equal(positions["pai-b"].y, positions.b.y);
});

test("reagrupar irmãos pode deslocar um ramo com convergência e corredor em conjunto", () => {
	const { positions, parentBends } = buildMonsterHubLayout(graph(
		["raiz", "sniffer", "leitor", "referencia", "ponte", "logger", "monitor", "controle", "simulador"],
		[["raiz", "sniffer"], ["raiz", "leitor"], ["raiz", "referencia", "influencia"],
			["sniffer", "ponte"], ["referencia", "ponte"], ["referencia", "logger"],
			["leitor", "monitor"], ["leitor", "controle"], ["leitor", "simulador"],
			["monitor", "logger", "influencia"]],
	));
	const column = columnOrder(positions, "leitor");
	assert.equal(Math.abs(column.indexOf("leitor") - column.indexOf("sniffer")), 1);
	assert.equal(positions.raiz.y, (positions.leitor.y + positions.sniffer.y) / 2);
	const lane = parentBends["referencia-logger"].at(-1);
	for (const id of columnOrder(positions, "ponte")) assert.ok(Math.abs(lane.y - positions[id].y) > HUB_NODE_HEIGHT / 2);
});

test("influências podem reordenar irmãos sem separar as famílias nem mudar as colunas", () => {
	const ids = ["pai-a", "pai-b", "a", "b", "c", "d", "destino-comum"];
	const parentage = [["pai-a", "a"], ["pai-b", "b"], ["pai-a", "c"], ["pai-b", "d"],
		...["a", "b", "c", "d"].map((id) => [id, "destino-comum"])];
	const base = buildMonsterHubLayout(graph(ids, parentage));
	const input = graph(ids, [
		...parentage, ["pai-a", "d", "influencia"], ["b", "c", "paralelo"],
	]);
	let diagnostics;
	const secondary = buildMonsterHubLayout(input, { onDiagnostics: (value) => { diagnostics = value; } });
	for (const id of ids) assert.equal(secondary.positions[id].x, base.positions[id].x);
	assert.deepEqual(columnOrder(secondary.positions, "a").slice(0, 2).sort(), ["a", "c"]);
	assert.deepEqual(columnOrder(secondary.positions, "b").slice(2).sort(), ["b", "d"]);
	assert.equal(diagnostics.final.ancestry, 0);
	assert.ok(diagnostics.final.mixed < diagnostics.initial.mixed);
	assert.deepEqual(secondary.parentBends, base.parentBends);
});

const point = (x, y) => ({ x, y });
const route = (...points) => makeRoute("source", "target", "parentesco", points.map(([x, y]) => point(x, y)));
const withDiagnostics = (input) => {
	let diagnostics;
	const layout = buildMonsterHubLayout(input, { onDiagnostics: (value) => { diagnostics = value; } });
	return { ...layout, ...diagnostics };
};

test("duas influências cruzadas podem ir de um cruzamento a zero sem mudar as colunas", () => {
	const input = graph(["a", "b", "x", "y"], [
		["a", "y", "influencia"], ["b", "x", "influencia"], ["a", "b", "paralelo"],
	]);
	const baseline = buildMonsterHubLayout(input, { optimize: false });
	const optimized = withDiagnostics(input);
	assert.equal(optimized.initial.influence, 1);
	assert.equal(optimized.final.influence, 0);
	assert.equal(optimized.final.mixed, 0);
	assert.equal(optimized.final.ancestry, 0);
	assert.ok(optimized.improvements > 0);
	for (const { data: { id } } of input.nodes) assert.equal(optimized.positions[id].x, baseline.positions[id].x);
	assert.deepEqual(buildMonsterHubLayout(input), buildMonsterHubLayout(input));
});

test("dois pais com dois descendentes comuns mantêm o cruzamento inevitável entre colunas", () => {
	const input = graph(["a", "b", "x", "y"], [["a", "x"], ["a", "y"], ["b", "x"], ["b", "y"]]);
	const { initial, final, positions } = withDiagnostics(input);
	assert.equal(initial.ancestry, 1);
	assert.equal(final.ancestry, 1);
	assert.equal(positions.a.x, positions.b.x);
	assert.ok(positions.x.x > positions.a.x && positions.y.x > positions.b.x);
});

test("uma influência em conflito não inverte gerações nem agrava cruzamentos de parentesco", () => {
	const { initial, final, positions } = withDiagnostics(graph(["a", "b", "x", "y", "z"], [
		["a", "x"], ["b", "y"], ["x", "z"], ["y", "z"], ["z", "a", "influencia"], ["a", "y", "influencia"],
	]));
	assert.ok(positions.a.x < positions.x.x && positions.x.x < positions.z.x);
	assert.ok(positions.b.x < positions.y.x && positions.y.x < positions.z.x);
	assert.equal(initial.ancestry, 0);
	assert.equal(final.ancestry, 0);
});

test("menos cruzamentos de influência justifica deixar um cartão fora da altura inicial", () => {
	const ids = ["p", "q", "r", "a", "b", "c", "d", "e", "f", "g", "h"];
	const edges = graph(ids, [
		["p", "a"], ["p", "b"], ["r", "d"], ["a", "e"], ["b", "f"], ["d", "h"],
		["p", "c", "influencia"], ["p", "h", "influencia"], ["q", "g", "influencia"], ["p", "d", "influencia"],
	]).edges.map(({ data }) => data);
	const start = {
		positions: new Map(["pqr", "abcd", "efgh"].flatMap((column, x) =>
			[...column].map((id, y) => [id, point(x * 386, y * 180)]))),
		bends: new Map(),
	};
	const before = assessRoutes(start, edges);
	const { geometry, improvements } = refineMonsterHubGeometry(start, edges, 180);
	const after = assessRoutes(geometry, edges);
	assert.ok(before.valid && after.valid && improvements > 0);
	assert.deepEqual(before.counts, { ancestry: 0, influence: 3, mixed: 0, parallel: 0 });
	assert.deepEqual(after.counts, { ancestry: 0, influence: 0, mixed: 0, parallel: 0 });
	assert.ok(Math.max(...[...geometry.positions.values()].map(({ y }) => y)) > 540);
	assert.ok(after.length > before.length);
	assert.equal(geometry.positions.get("g").x, start.positions.get("g").x);
});

test("uma lacuna familiar perde o desempate, mas não veta uma alternativa com menos cruzamentos", () => {
	const ancestry = graph([], [["r", "a"], ["r", "b"], ["q", "d"]]).edges.map(({ data }) => data);
	const edges = [...ancestry, ...graph([], [["q", "c", "influencia"]]).edges.map(({ data }) => data)];
	const start = {
		positions: new Map([
			["r", point(0, 270)], ["q", point(386, 270)], ["d", point(1158, 270)],
			["a", point(772, 0)], ["b", point(772, 540)], ["c", point(772, 720)],
		]),
		bends: new Map([
			["r-a", [point(271, 0), point(501, 0)]],
			["r-b", [point(271, 540), point(501, 540)]],
			["q-d", [point(657, 270), point(887, 270)]],
		]),
	};
	const alternative = { ...start, positions: new Map(start.positions).set("c", point(772, 162)) };
	const before = assessRoutes(start, edges);
	const after = assessRoutes(alternative, edges);
	assert.ok(before.valid && after.valid);
	assert.equal(before.counts.ancestry, after.counts.ancestry);
	assert.equal(before.counts.mixed, 1);
	assert.equal(after.counts.mixed, 0);
	const beforeScore = layoutScore(start, before, edges, start);
	const afterScore = layoutScore(alternative, after, edges, start);
	assert.equal(geometryMetrics(start, before, edges, start).family, 0);
	assert.equal(geometryMetrics(alternative, after, edges, start).family, 1);
	assert.ok(lessThan(afterScore, beforeScore));
	assert.ok(lessThan(beforeScore.slice(4), afterScore.slice(4)));
	// Also run the real search: other valid moves may avoid splitting the family.
	const optimized = refineMonsterHubGeometry(start, edges, 180).geometry;
	assert.equal(assessRoutes(optimized, edges).counts.mixed, 0);
});

test("em empate no total de influências, cruzamentos com paralelos decidem antes da composição", () => {
	const withParallel = { ancestry: 0, influence: 0, mixed: 2, parallel: 1 };
	const withoutParallel = { ancestry: 0, influence: 2, mixed: 0, parallel: 0 };
	assert.ok(lessThan(crossingScore(withoutParallel), crossingScore(withParallel)));
	assert.ok(lessThan(crossingScore(withParallel), crossingScore({ ...withoutParallel, ancestry: 1 })));
});

test("o cache de rotas não dispensa verificar caixas novas no caminho do parentesco", () => {
	const edges = graph([], [["a", "b"], ["d", "e", "influencia"]]).edges.map(({ data }) => data);
	const positions = new Map([
		["a", point(0, 0)], ["b", point(800, 0)], ["caixa", point(400, 180)],
		["d", point(0, -180)], ["e", point(800, 180)],
	]);
	const start = { positions, bends: new Map() };
	const alternative = { ...start, positions: new Map(positions).set("caixa", point(400, 0)) };
	const check = createRouteAssessor(edges);
	assert.deepEqual(check(start), assessRoutes(start, edges));
	const blocked = check(alternative);
	assert.equal(blocked.valid, false);
	assert.deepEqual(blocked, assessRoutes(alternative, edges));
});

test("a geometria distingue cruzamentos, tangências, corredores e caixas", () => {
	const main = route([-160, 0], [0, 0], [160, 0]);
	assert.ok(routesCross(main, route([0, -100], [0, 100])));
	assert.ok(!routesCross(main, route([0, -100], [0, 0], [100, -100])));
	assert.ok(!routesCross(main, route([-160, 0], [0, 0], [160, 100])));
	assert.ok(!routesCross(main, route([160, 0], [170, 100])));
	assert.ok(crossesNode(main, point(0, 0)));
	assert.ok(!crossesNode(route([-160, 70], [160, 70]), point(0, 0)));
	assert.ok(crossesNode(route([-160, 62], [160, 62]), point(0, 0)));
	assert.ok(!crossesNode(route([-160, 62.5], [160, 62.5]), point(0, 0)));
});

test("influências e paralelos usam curvas de centro a centro e cruzam linhas mesmo perto das caixas", () => {
	const a = point(0, 0), b = point(400, 0);
	for (const [kind, offset] of [["influencia", HUB_INFLUENCE_OFFSET], ["paralelo", HUB_PARALLEL_OFFSET]]) {
		const points = secondaryPoints(a, b, offset);
		assert.deepEqual([points[0], points.at(-1)], [a, b]);
		const line = makeRoute("a", "b", kind, points);
		assert.ok(routesCross(line, route([200, offset / 2 - 2], [200, offset / 2 + 2])));
		assert.ok(routesCross(line, route([10, -20], [10, 20])));
		assert.ok(!routesCross(line, route([0, -100], [0, 0])));
	}
});

test("a curva entre as bordas pode cruzar outra linha mesmo quando a curva entre os centros não cruza", () => {
	const a = point(0, 0), b = point(400, 0);
	const center = makeRoute("a", "b", "influencia", secondaryPoints(a, b, HUB_INFLUENCE_OFFSET));
	const visible = makeRoute("a", "b", "influencia", visibleSecondaryPoints(a, b, HUB_INFLUENCE_OFFSET));
	const other = route([200, 17], [200, 23]);
	assert.ok(!routesCross(center, other));
	assert.ok(routesCross(visible, other));
});

test("só parentesco trata uma caixa no trajeto como obstáculo", () => {
	const positions = new Map([["a", point(0, 0)], ["b", point(800, 0)], ["caixa", point(400, 0)]]);
	const bends = new Map();
	for (const kind of ["parentesco", "influencia", "paralelo"]) {
		const checked = assessRoutes({ positions, bends }, [{ id: "a-b", source: "a", target: "b", kind }]);
		assert.equal(checked.valid, kind !== "parentesco");
	}
});

test("um parentesco longo pode sair na horizontal e inclinar apenas na chegada", () => {
	const positions = new Map([["a", point(0, 0)], ["caixa", point(386, 140)], ["b", point(772, 140)]]);
	const bends = new Map([["a-b", [point(271, -80), point(501, -80)]]]);
	const edges = graph([], [["a", "b"]]).edges.map(({ data }) => data);
	const base = { positions, bends };
	const route = routeSingleApproaches(base, edges);
	assert.deepEqual(route.bends.get("a-b"), [point(501, 0)]);
	assert.ok(assessRoutes(route, edges).length < assessRoutes(base, edges).length);
	const blocked = { ...base, positions: new Map(positions).set("caixa", point(386, 0)) };
	assert.equal(routeSingleApproaches(blocked, edges), blocked);
});

test("a inclinação única não substitui um corredor se criar cruzamento", () => {
	const positions = new Map([
		["a", point(0, 0)], ["b", point(772, 140)],
		["c", point(0, -180)], ["d", point(1100, 270)],
	]);
	const bends = new Map([["a-b", [point(271, 110), point(501, 110)]]]);
	const edges = graph([], [["a", "b"], ["c", "d", "influencia"]]).edges.map(({ data }) => data);
	const base = { positions, bends };
	const before = assessRoutes(base, edges);
	const after = assessRoutes({ ...base, bends: new Map([["a-b", [point(501, 0)]]]) }, edges);
	assert.ok(before.valid && after.valid);
	assert.equal(before.counts.mixed, 0);
	assert.equal(after.counts.mixed, 1);
	assert.equal(routeSingleApproaches(base, edges), base);
});

test("o tronco compartilha a saída e só dobra para a frente; caixas podem impedir a alternativa", () => {
	const positions = new Map([["a", point(0, 0)], ["b", point(386, -180)], ["c", point(386, 180)], ["d", point(772, -360)]]);
	const bends = new Map([["a-d", [point(271, -360), point(501, -360)]]]);
	const edges = graph([], [["a", "b"], ["a", "c"], ["a", "d"]]).edges.map(({ data }) => data);
	const proposed = routeSharedTrunks({ positions, bends }, edges, 386);
	const joints = proposed.bends.get("a-b");
	assert.deepEqual(joints[0], proposed.bends.get("a-d")[0]);
	assert.equal(joints[0].x, joints[1].x);
	assert.ok(assessRoutes(proposed, edges).valid);
	const blocked = new Map(positions).set("caixa", point(107, 193));
	assert.ok(assessRoutes({ positions: blocked, bends }, edges).valid);
	const withoutTrunk = routeSharedTrunks({ positions: blocked, bends }, edges, 386);
	assert.equal(withoutTrunk.bends, bends);
});

test("um ramo só de influência pode avançar inteiro sem alterar as colunas dos parentescos", () => {
	const input = graph(["a", "b", "c", "d", "e", "livre", "folha"], [
		["a", "b"], ["b", "c"], ["c", "d"], ["d", "e"],
		["livre", "folha", "influencia"], ["livre", "e", "influencia"],
	]);
	const base = buildMonsterHubLayout(input, { optimize: false }).positions;
	const { positions } = buildMonsterHubLayout(input);
	assert.ok(positions.livre.x > base.livre.x);
	assert.equal(positions.folha.x - base.folha.x, positions.livre.x - base.livre.x);
	for (const id of ["a", "b", "c", "d", "e"]) assert.equal(positions[id].x, base[id].x);
});

const evaluation = (score, valid = true) => ({
	valid, score: [score, 0, 0], counts: { ancestry: score, influence: 0, mixed: 0, parallel: 0 },
});

test("a busca rejeita candidatos inválidos e termina por estagnação", () => {
	function* invalid() { for (;;) yield 0; }
	const result = optimizeMonsterHubOrder(5, invalid, (value) => evaluation(value, value > 0),
		{ stagnation: 4, evaluations: 12 });
	assert.equal(result.best, 5);
	assert.equal(result.evaluations, 4);
	assert.equal(result.improvements, 0);
});

test("aceitar uma melhoria reinicia a estagnação, mas não o limite absoluto", () => {
	const result = optimizeMonsterHubOrder(10, (best) => [best, best - 1],
		(value) => evaluation(value), { stagnation: 2, evaluations: 5 });
	assert.equal(result.best, 8);
	assert.equal(result.evaluations, 5);
	assert.equal(result.improvements, 2);
});
