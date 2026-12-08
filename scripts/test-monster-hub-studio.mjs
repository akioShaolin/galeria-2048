import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, mkdir, readFile, readdir, writeFile, rmdir, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { get } from "node:http";
import path from "node:path";
import "../studio/node-typescript.mjs";
import { Conflict, createRepository, hash } from "../studio/repository.mjs";
import { editRelationshipSource, readRelationshipSource, validateRelationPayload } from "../studio/relationship-source.mjs";
import { createStudioServer } from "../studio/server.mjs";
import { DEFAULT_LAYOUT_CONFIG, layoutObjective, metricContribution, parseLayoutConfig, readLayoutSettings } from "../src/data/monsterHubLayoutConfig.ts";
import { assessRoutes, lessThan } from "../src/data/monsterHubRoutes.ts";
import { backwardInfluences, geometryMetrics, refineMonsterHubGeometry } from "../src/data/monsterHubRefinement.ts";
import { buildMonsterHubLayout } from "../src/data/monsterHubLayout.ts";
import { positionMonsterHubGraph } from "../src/data/monsterHubPresentation.ts";
const { validateRelationships } = await import("../src/data/relationships.ts");

const row = (id, source, target, kind = "influencia") => ({ id, source, target, kind, description: "Justificativa do teste." });
const a = row("test-one", "optimus-sun", "6ear");
const b = row("test-two", "pd-01", "pd-02", "paralelo");
const c = row("test-three", "6ear", "pd-02", "parentesco");
const source = "// Histórico preservado\nexport const relationships: ContentRelationship[] = [\n" +
	[a, b].map((entry) => "\t{\n" + Object.entries(entry).map(([key, value]) => "\t\t" + key + ": " + JSON.stringify(value) + ",\n").join("") + "\t},\n").join("") +
	"];\n// Utilitários ficam fora do array.\n";
const metrics = (extra) => ({ ancestryBackward: 0, ancestry: 0, influence: 0, backward: 0, parallel: 0, family: 0, alignment: 0, compactness: 0, length: 0, displacement: 0, ...extra });

test("pesos seguem o identificador estável e podem compensar medidas; ordem lexicográfica não compensa", () => {
	const oneCrossing = metrics({ influence: 1 });
	const oneBackward = metrics({ backward: 1 });
	const threeBackwards = metrics({ backward: 3 });
	const original = parseLayoutConfig(DEFAULT_LAYOUT_CONFIG);
	const reordered = parseLayoutConfig({ ...original, order: ["backward", ...original.order.filter((id) => id !== "backward")] });
	assert(lessThan(layoutObjective(oneBackward, original), layoutObjective(oneCrossing, original)));
	assert(lessThan(layoutObjective(oneCrossing, reordered), layoutObjective(oneBackward, reordered)));
	const zero = Object.fromEntries(Object.keys(original.weights).map((id) => [id, 0]));
	const weighted = parseLayoutConfig({ ...reordered, mode: "weighted", weights: { ...zero, influence: 0.7, backward: 0.3 } });
	assert.equal(layoutObjective(oneBackward, weighted)[0], 0.3);
	assert.equal(layoutObjective(oneCrossing, weighted)[0], 0.7);
	assert(layoutObjective(threeBackwards, weighted)[0] > 0.7);
	assert.deepEqual(layoutObjective(oneCrossing, { ...weighted, order: original.order }), layoutObjective(oneCrossing, weighted));
	assert.throws(() => parseLayoutConfig({ ...weighted, order: weighted.order.map(() => "ancestry") }), /inválida/);
	assert.throws(() => parseLayoutConfig({ ...weighted, weights: { ...weighted.weights, backward: -1 } }), /Peso inválido/);
});

test("pesos finos de comprimento são preservados e podem desempatar; zero ignora a medida", () => {
	const base = { ...DEFAULT_LAYOUT_CONFIG, mode: "weighted" };
	const shorter = metrics({ length: 386, compactness: 180 });
	const longer = metrics({ length: 772, compactness: 180 });
	for (const length of [0, 0.0001, 0.0000501, 0.0000001]) {
		const config = parseLayoutConfig(JSON.parse(JSON.stringify({ ...base, weights: { ...base.weights, length } })));
		assert.equal(config.weights.length, length);
		assert.equal(metricContribution(shorter, config, "length"), length);
		assert.equal(lessThan(layoutObjective(shorter, config), layoutObjective(longer, config)), length > 0);
	}
});

test("gravação estruturada permite criar, editar, inverter explicitamente e excluir sem reordenar IDs", () => {
	const changed = { ...a, source: a.target, target: a.source, label: "Rótulo novo", description: "Observação com \"aspas\" e\nquebra." };
	const input = validateRelationPayload([changed, c], validateRelationships, [a, b]);
	const patched = editRelationshipSource(source, input);
	assert.deepEqual(readRelationshipSource(patched).rows, input);
	assert(patched.includes("// Histórico preservado") && patched.includes("// Utilitários ficam fora do array."));
	assert.equal(readRelationshipSource(patched).rows[0].id, a.id);
	assert.equal(editRelationshipSource(source, [a, b]), source);
	const inline = "export const relationships = [" + JSON.stringify(a) + "];";
	assert.deepEqual(readRelationshipSource(editRelationshipSource(inline, [{ ...a, label: "Novo" }, c])).rows, [{ ...a, label: "Novo" }, c]);
	assert.throws(() => editRelationshipSource(source, [b, a]), /reordenar/);
	assert.throws(() => readRelationshipSource("export const relationships = [window.x];"), /literais/);
	assert.throws(() => validateRelationPayload([a, { ...b, id: a.id }], validateRelationships), /duplicado/);
	assert.throws(() => validateRelationPayload([{ ...a, target: "nunca-publicado" }], validateRelationships), /desconhecido/);
	assert.throws(() => validateRelationPayload([{ ...a, kind: "inventado" }], validateRelationships), /inválido/);
	assert.throws(() => validateRelationPayload([{ ...a, description: "" }], validateRelationships), /descri/);
	assert.throws(() => validateRelationPayload([b, { ...b, id: "parallel-inverse", source: b.target, target: b.source }], validateRelationships), /simétrico/);
	assert.throws(() => validateRelationPayload([
		row("cycle-1", "6ear", "pd-01", "parentesco"),
		row("cycle-2", "pd-01", "6ear", "parentesco"),
	], validateRelationships), /Ciclo/);
});

async function fixture(t, replaceFile) {
	const root = await mkdtemp(path.join(tmpdir(), "monster-hub-studio-test-"));
	const src = path.join(root, "src");
	const dir = path.join(src, "data");
	await mkdir(dir, { recursive: true });
	const relationFile = path.join(dir, "relationships.ts");
	const configFile = path.join(dir, "monsterHubLayoutSettings.json");
	await writeFile(relationFile, source, "utf8");
	await writeFile(configFile, "{}\n", "utf8");
	t.after(async () => {
		await unlink(relationFile); await unlink(configFile);
		await rmdir(dir); await rmdir(src); await rmdir(root);
	});
	const repository = await createRepository({ root, validateRelationships, parseLayoutConfig, readLayoutSettings, replaceFile });
	return { repository, relationFile, configFile, dir };
}

test("falha antes da substituição não trunca o arquivo nem deixa temporários", async (t) => {
	const { repository, relationFile, dir } = await fixture(t, async () => { throw new Error("falha simulada"); });
	const state = await repository.state();
	const plan = await repository.review("relations", state.versions.relations, [a, b, c]);
	await assert.rejects(repository.save(plan), /falha simulada/);
	assert.equal(await readFile(relationFile, "utf8"), source);
	assert.deepEqual((await readdir(dir)).sort(), ["monsterHubLayoutSettings.json", "relationships.ts"]);
});

test("a API local exige origem, sessão e aceite; detecta gravação concorrente e bloqueia caminhos", async (t) => {
	const { repository, relationFile, configFile } = await fixture(t);
	const server = createStudioServer(repository);
	await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
	t.after(() => new Promise((ok) => server.close(ok)));
	const url = "http://127.0.0.1:" + server.address().port;
	const state = await (await fetch(url + "/api/state")).json();
	assert.equal(state.versions.relations, hash(source));
	const post = (route, data, headers) => fetch(url + "/api/" + route, {
		method: "POST", headers: { "Content-Type": "application/json", Origin: url, "X-Monster-Hub-Token": state.token, ...headers }, body: JSON.stringify(data),
	});
	const proposed = { resource: "relations", version: state.versions.relations, draft: [a, c] };
	const rawStatus = (headers) => new Promise((resolve, reject) => {
		get(url + "/api/state", { headers }, (res) => { res.resume(); resolve(res.statusCode); }).on("error", reject);
	});
	assert.equal(await rawStatus({ Host: "malicioso.invalid" }), 403);
	assert.equal(await rawStatus({ "Sec-Fetch-Site": "cross-site" }), 403);
	assert.equal((await post("review", proposed, { Origin: "http://127.0.0.1:2048" })).status, 403);
	assert.equal((await post("review", proposed, { Origin: "" })).status, 403);
	assert.equal((await post("review", proposed, { "X-Monster-Hub-Token": "x" })).status, 403);
	assert.equal((await post("review", { ...proposed, path: "../fora" })).status, 400);
	assert.equal((await post("review", { ...proposed, resource: "../fora" })).status, 400);
	assert.equal((await post("review", { ...proposed, draft: "x".repeat(200 * 1024) })).status, 413);
	assert.equal((await post("review", { ...proposed, draft: [{ ...a, source: a.target }] })).status, 400);
	assert.equal((await post("save", { resource: "relations", ticket: "a", confirmed: true })).status, 409);
	const review = await (await post("review", proposed)).json();
	assert(review.diff.includes("- " + b.id) && review.diff.includes("+ " + c.id));
	assert.equal(await readFile(relationFile, "utf8"), source);
	assert.equal((await post("save", { resource: "relations", ticket: review.ticket, confirmed: false })).status, 400);
	await writeFile(relationFile, source + "// Editado externamente.\n");
	assert.equal((await post("save", { resource: "relations", ticket: review.ticket, confirmed: true })).status, 409);
	assert.match(await readFile(relationFile, "utf8"), /Editado externamente/);
	const fresh = await repository.state();
	const again = await (await post("review", { ...proposed, version: fresh.versions.relations })).json();
	assert.equal((await post("save", { resource: "relations", ticket: again.ticket, confirmed: true })).status, 200);
	assert.deepEqual((await repository.state()).relations, [a, c]);
	assert.match(await readFile(relationFile, "utf8"), /Editado externamente/);
	assert.equal((await post("save", { resource: "relations", ticket: again.ticket, confirmed: true })).status, 409);
	const config = { ...DEFAULT_LAYOUT_CONFIG, mode: "weighted" };
	const settingsReview = await (await post("review", { resource: "config", version: fresh.versions.config, draft: config })).json();
	assert.match(settingsReview.diff, /weighted/);
	assert.equal(await readFile(configFile, "utf8"), "{}\n");
	assert.equal((await post("save", { resource: "config", ticket: settingsReview.ticket, confirmed: true })).status, 200);
	assert.equal((await repository.state()).config.mode, "weighted");
});

test("configurações salvas antes do novo critério mantêm os pesos e a ordem relativa", () => {
	const { ancestryBackward, ...oldWeights } = DEFAULT_LAYOUT_CONFIG.weights;
	const old = { ...DEFAULT_LAYOUT_CONFIG, weights: { ...oldWeights, backward: 2 },
		order: DEFAULT_LAYOUT_CONFIG.order.slice(1).toReversed() };
	const upgraded = readLayoutSettings(old);
	assert.deepEqual(upgraded.order, ["ancestryBackward", ...old.order]);
	assert.deepEqual(upgraded.weights, { ...old.weights, ancestryBackward });
	assert.throws(() => readLayoutSettings({ ...old, order: old.order.map(() => "ancestry") }), /inválida/);
});

test("parentesco à esquerda tem custo, mas não pode recuar, atravessar cartões nem ligar a mesma coluna", () => {
	const positions = new Map([["a", { x: 772, y: 0 }], ["b", { x: 0, y: 0 }]]);
	const edges = [{ id: "a-b", source: "a", target: "b", kind: "parentesco" }];
	const geometry = { positions, bends: new Map([["a-b", [{ x: 386, y: 90 }]]]) };
	const checked = assessRoutes(geometry, edges);
	assert.equal(checked.valid, true);
	const result = geometryMetrics(geometry, checked, edges, geometry);
	assert.equal(result.ancestryBackward, 1);
	assert.equal(result.backward, 0);
	assert.equal(metricContribution(result, DEFAULT_LAYOUT_CONFIG, "ancestryBackward"), 1);
	for (const invalid of [
		{ ...geometry, positions: new Map(positions).set("c", { x: 0, y: 30 }) },
		{ ...geometry, positions: new Map(positions).set("c", { x: 386, y: 90 }) },
		{ ...geometry, positions: new Map(positions).set("b", { x: 772, y: 300 }) },
		{ ...geometry, bends: new Map([["a-b", [{ x: 386, y: 90 }, { x: 450, y: 90 }]]]) },
	]) assert.equal(assessRoutes(invalid, edges).valid, false);
	const view = positionMonsterHubGraph({ nodes: [], edges: [{ data: edges[0] }] }, {
		positions: Object.fromEntries(positions), parentBends: Object.fromEntries(geometry.bends), secondaryOffsets: {},
	});
	assert.equal(view.edges[0].classes, "points-left has-bends");
	assert.deepEqual(view.edges[0].data, edges[0]);
	assert.equal(Number(view.edges[0].style["segment-weights"]), 0.5);
	assert.equal(Number(view.edges[0].style["segment-distances"]), -90);
});

test("a ordenação ponderada permite descendente à esquerda quando o custo compensa", () => {
	const graph = { nodes: ["a", "b"].map((id) => ({ data: { id } })), edges: [
		{ data: { id: "origem", source: "a", target: "b", kind: "parentesco" } },
		{ data: { id: "retorno", source: "b", target: "a", kind: "influencia" } },
	] };
	const preset = { ...DEFAULT_LAYOUT_CONFIG, mode: "weighted", weights: { ...DEFAULT_LAYOUT_CONFIG.weights, backward: 3 } };
	const run = (config) => {
		let measured;
		const layout = buildMonsterHubLayout(graph, { config, onDiagnostics: (data) => { measured = data; } });
		return { layout, metrics: measured.metrics };
	};
	const cheaper = run(preset);
	assert(cheaper.layout.positions.b.x < cheaper.layout.positions.a.x);
	assert.equal(cheaper.metrics.ancestryBackward, 1);
	assert.equal(cheaper.metrics.backward, 0);
	assert.equal(run({ ...preset, weights: { ...preset.weights, ancestryBackward: 4 } }).metrics.ancestryBackward, 0);
	assert.equal(run(DEFAULT_LAYOUT_CONFIG).metrics.ancestryBackward, 0);
	const influenceFirst = ["backward", ...preset.order.filter((id) => id !== "backward")];
	assert.equal(run({ ...preset, mode: "lexicographic", order: influenceFirst }).metrics.ancestryBackward, 1);
});

test("um salto vertical pode ser testado cedo sem aumentar o orçamento", () => {
	const positions = new Map([["a", { x: 0, y: 0 }], ["b", { x: 386, y: 720 }],
		["c", { x: 386, y: 180 }], ["d", { x: 386, y: 360 }], ["e", { x: 386, y: 540 }]]);
	const start = { positions, bends: new Map() };
	const edges = [{ id: "a-b", source: "a", target: "b", kind: "influencia" }];
	const config = { ...DEFAULT_LAYOUT_CONFIG, mode: "weighted", search: {
		...DEFAULT_LAYOUT_CONFIG.search, vertical: 10, rounds: 1, reroutes: 0,
	}, weights: { ...Object.fromEntries(Object.keys(DEFAULT_LAYOUT_CONFIG.weights).map((key) => [key, 0])), length: 1 } };
	const result = refineMonsterHubGeometry(start, edges, 180, start, undefined, config);
	assert(result.evaluations <= config.search.vertical);
	assert(result.geometry.positions.get("b").y < positions.get("c").y);
});

test("a busca por colunas pode aceitar uma seta para a esquerda sem alterar o sentido registrado", () => {
	const start = {
		positions: new Map(["abc", "def", "ghi"].flatMap((column, x) =>
			[...column].map((id, y) => [id, { x: x * 386, y: y * 180 }]))),
		bends: new Map(),
	};
	const edges = [
		["a", "d"], ["b", "e"], ["c", "f"], ["d", "g"], ["e", "h"],
		["b", "h", "influencia"], ["a", "i", "influencia"], ["e", "g", "influencia"],
		["f", "i", "influencia"], ["c", "h", "influencia"],
	].map(([source, target, kind = "parentesco"]) => ({ id: source + "-" + target, source, target, kind }));
	const originalEdges = structuredClone(edges);
	const config = { ...DEFAULT_LAYOUT_CONFIG, search: {
		...DEFAULT_LAYOUT_CONFIG.search, vertical: 0, columns: 110, rounds: 3, reroutes: 8,
	} };
	const directionFirst = { ...config, order: ["backward", ...config.order.filter((id) => id !== "backward")] };
	const find = (settings) => refineMonsterHubGeometry(start, edges, 180, start, undefined, settings, 386).geometry;
	const clearer = find(config);
	const forward = find(directionFirst);
	assert.deepEqual(clearer, find(config));
	assert(assessRoutes(clearer, edges).valid && assessRoutes(forward, edges).valid);
	assert.equal(assessRoutes(clearer, edges).counts.influence, 0);
	assert.equal(assessRoutes(forward, edges).counts.influence, 2);
	assert.equal(backwardInfluences(forward, edges).length, 0);
	assert.deepEqual(backwardInfluences(clearer, edges).map(({ source, target }) => [source, target]), [["f", "i"]]);
	assert.deepEqual(edges, originalEdges);
});
