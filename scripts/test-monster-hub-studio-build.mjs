import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { test } from "node:test";
import path from "node:path";
import "../studio/node-typescript.mjs";
const { buildMonsterHubGraph } = await import("../src/data/monsterHub.ts");
const { buildMonsterHubLayout } = await import("../src/data/monsterHubLayout.ts");
const { positionMonsterHubGraph } = await import("../src/data/monsterHubPresentation.ts");

async function tree(dir) {
	return (await Promise.all((await readdir(dir, { withFileTypes: true })).map((entry) => {
		const child = path.join(dir, entry.name);
		return entry.isDirectory() ? tree(child) : child;
	}))).flat();
}
test("dist não distribui interface, endpoints, token ou escrita do Studio", async () => {
	const files = await tree("dist");
	assert(files.some((file) => file.endsWith(path.join("monster-hub", "index.html"))));
	assert(!files.some((file) => /[\\/]studio[\\/]|[\\/]api[\\/]|[\\/]monsterHubLayoutSettings\.json$/i.test(file)));
	const needles = ["Monster Hub Studio", "/api/review", "/api/save", "x-monster-hub-token", "/api/editor/", "cartao-do-rascunho", "studio:preview", "source-editor.mjs",
		"127.0.0.1:4096", "C:\\Users\\", ".studio-"];
	for (const file of files.filter((file) => /\.(?:html|js|mjs|css|json)$/i.test(file))) {
		const content = await readFile(file, "utf8");
		for (const needle of needles) assert(!content.includes(needle), file + ": " + needle);
	}
});
test("o HTML público usa o mesmo desenho posicionado do motor, sem depender do servidor local", async () => {
	const page = await readFile("dist/monster-hub/index.html", "utf8");
	const data = /<script id="monster-hub-data" type="application\/json"[^>]*>(.*?)<\/script>/s.exec(page)?.[1];
	assert(data, "JSON do mapa não foi renderizado pelo Astro");
	const graph = buildMonsterHubGraph();
	assert.deepEqual(JSON.parse(data), JSON.parse(JSON.stringify(positionMonsterHubGraph(graph, buildMonsterHubLayout(graph)))));
});
