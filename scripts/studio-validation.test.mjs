import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, mkdir, writeFile, readFile, readdir, realpath } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { exportValidation } from "../studio/editor/autonomous.mjs";
import { sectionAccent } from "../src/data/section-accent.mjs";
import { areas } from "../src/data/areas.ts";

const route = "/projetos/ensaio/",
	build = "previa-123ABC";
async function fixture(html) {
	const root = await realpath(await mkdtemp(path.join(os.tmpdir(), "pagina-studio-")));
	const dist = path.join(root, ".studio-local/previews", build, "dist");
	async function file(name, data) {
		const p = path.join(dist, name);
		await mkdir(path.dirname(p), { recursive: true });
		await writeFile(p, data);
	}
	await file(route.slice(1) + "index.html", html);
	return { root, file, run: () => exportValidation(root, build, route) };
}
test("o HTML simples incorpora a figura e envia navegação para a Galeria", async () => {
	const f = await fixture('<h1>Ensaio</h1><img src="/images/ensaio/luz.svg"><a href="/sobre/">Sobre</a>');
	await f.file("images/ensaio/luz.svg", '<svg xmlns="http://www.w3.org/2000/svg"/>');
	const r = await f.run();
	assert.equal(r.mode, "html");
	assert.deepEqual(await readdir(r.folder), ["index.html"]);
	const page = await readFile(path.join(r.folder, "index.html"), "utf8");
	assert.match(page, /data:image\/svg\+xml;base64,/);
	assert.match(page, /https:\/\/www.galeria-2048.com.br\/sobre\//);
	assert.notEqual((await f.run()).folder, r.folder);
});
test("a pasta copia dependências transitivas, mas não distribui páginas vizinhas ou fontes privadas", async () => {
	const f = await fixture(
		'<script type="module" src="/_astro/a.js"></script><link rel="stylesheet" href="/_astro/a.css">',
	);
	for (const [name, data] of Object.entries({
		"_astro/a.js": 'import "./b.js";',
		"_astro/b.js": 'fetch("/downloads/ensaio/dados.json")',
		"_astro/a.css": "p{background:url(./fundo.svg)}",
		"_astro/fundo.svg": "<svg/>",
		"downloads/ensaio/dados.json": "[]",
		"downloads/outra/foto.zip": "não copiar",
	}))
		await f.file(name, data);
	const r = await f.run();
	assert.equal(r.mode, "pasta");
	assert.equal(r.assets, 5);
	assert.deepEqual(await readdir(path.join(r.folder, "downloads")), ["ensaio"]);
	assert.match(await readFile(path.join(r.folder, "index.html"), "utf8"), /\.\/projetos\/ensaio\//);
	await assert.rejects(exportValidation(f.root, "../outro", route));
	const bad = await fixture('<img src="/src/secreto.png">');
	await assert.rejects(bad.run(), /não empacotável/);
	const missing = await fixture('<img src="/images/sumiu.png">');
	await assert.rejects(missing.run(), /ausente/);
});
test("cor explícita não muda com a ordem das tags; nova página usa a primeira área e tem fallback", () => {
	for (const [url, color] of [
		["/oficina/a-pa-em-220v/", "audio"],
		["/projetos/horwin-qbd1-can/", "diagnostico"],
		["/projetos/serial-saver/", "programacao"],
	]) {
		const r = sectionAccent({ path: url, areas: [areas[0]] }, areas);
		assert.equal(r.css, "var(--" + color + ")");
		assert.match(r.source, /explícita/);
	}
	assert.equal(sectionAccent({ categories: [areas[3], areas[0]] }, areas).label, "ÁUDIO");
	const sharedTone = { slug: "ensaio", label: "ENSAIO", tone: areas[3].tone };
	assert.equal(sectionAccent({ areas: [sharedTone] }, [...areas, sharedTone]).label, "ENSAIO");
	assert.match(sectionAccent({}, areas).source, /padrão/);
});
