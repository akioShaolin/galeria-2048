import assert from "node:assert/strict";
import { test } from "node:test";
import { buildMonsterHubLayout, HUB_NODE_HEIGHT, HUB_NODE_WIDTH, optimizeMonsterHubOrder, parentSegmentStyle } from "../src/data/monsterHubLayout.ts";
import { crossesNode, influencePoints, makeRoute, routesCross } from "../src/data/monsterHubGeometry.ts";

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
	const { positions, parentBends } = buildMonsterHubLayout(graph(["a", "b", "c"], [
		["a", "b"], ["b", "c"], ["a", "c"],
	]));
	const bends = parentBends["a-c"];
	assert.equal(bends.length, 2);
	assert.equal(bends[0].x, positions.b.x - HUB_NODE_WIDTH / 2);
	assert.equal(bends[1].x, positions.b.x + HUB_NODE_WIDTH / 2);
	assert.equal(bends[0].y, bends[1].y);
	assert.ok(Math.abs(bends[0].y - positions.b.y) > HUB_NODE_HEIGHT / 2);
	assert.ok(Object.values(parentSegmentStyle(positions.a, positions.c, bends)).every(
		(value) => value.split(" ").length === 2 && value.split(" ").every((number) => Number.isFinite(Number(number))),
	));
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
	assert.equal(parentBends["referencia-logger"].length, 2);
	const [lane] = parentBends["referencia-logger"];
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
	assert.deepEqual(optimized.initial, { ancestry: 0, influence: 1, mixed: 0 });
	assert.deepEqual(optimized.final, { ancestry: 0, influence: 0, mixed: 0 });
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

test("a geometria distingue cruzamentos, tangências, corredores e caixas", () => {
	const main = route([-160, 0], [0, 0], [160, 0]);
	assert.ok(routesCross(main, route([0, -100], [0, 100])));
	assert.ok(!routesCross(main, route([0, -100], [0, 0], [100, -100])));
	assert.ok(!routesCross(main, route([-160, 0], [0, 0], [160, 100])));
	assert.ok(!routesCross(main, route([160, 0], [170, 100])));
	assert.ok(crossesNode(main, point(0, 0)));
	assert.ok(!crossesNode(route([-160, 70], [160, 70]), point(0, 0)));
	assert.ok(!crossesNode(route([-160, 62], [160, 62]), point(0, 0)));
});

test("a influência usa a curva com recorte nas caixas, não a linha entre centros", () => {
	const influence = makeRoute("a", "b", "influencia", influencePoints(point(0, 0), point(400, 0)));
	assert.ok(routesCross(influence, route([200, 17], [200, 23])));
	assert.ok(!routesCross(influence, route([200, -4], [200, 2])));
	assert.ok(!routesCross(influence, route([10, -20], [10, 20])));
});

const evaluation = (score, valid = true) => ({
	valid, score: [score, 0, 0, 0], counts: { ancestry: score, influence: 0, mixed: 0 },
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
