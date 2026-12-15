import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { tmpdir } from "node:os";
import { mkdtemp, mkdir, writeFile, readFile, link, realpath } from "node:fs/promises";
import { createWorkbench } from "../studio/editor/workbench.mjs";
import { inspect, registry, template, kinds } from "../studio/editor/content.mjs";
import { bytes, version, locate, recover, transact } from "../studio/editor/files.mjs";
import { webp, stl, validateGlb } from "../studio/editor/lab.mjs";
import sharp from "sharp";

const example = (k, id) => ({
	id,
	title: "Registro de teste",
	description: "Descrição.",
	image: "/images/teste.png",
	keywords: [],
	path: "/" + k + "/" + id + "/",
	...(k === "projetos"
		? {
				type: "PROJETO",
				number: "998",
				categories: [],
				page: { code: "ABC", subtitle: "", status: [], timeline: [], specifications: [] },
			}
		: k === "oficina"
			? { type: "OFICINA", subtype: "REPARO", code: "Teste", areas: [] }
			: { type: "ARTIGO / REFERÊNCIA TÉCNICA", code: "Teste", label: "ARTIGO", areas: [] }),
});
export async function fixture() {
	const root = await realpath(await mkdtemp(path.join(tmpdir(), "bancada-editor-")));
	for (const dir of [
		"src/data",
		"src/pages/projetos",
		"src/pages/artigos",
		"src/pages/oficina",
		"public/images",
		"public/models",
	])
		await mkdir(path.join(root, dir), { recursive: true });
	for (const n of [...Object.values(kinds), "areas", "glossary"])
		await writeFile(
			path.join(root, "src/data", n + ".ts"),
			"// manter este comentário\nexport const " + n + " = [];\n",
		);
	await writeFile(
		path.join(root, "public/images/teste.png"),
		await sharp({ create: { width: 2, height: 1, channels: 4, background: "#abc9" } })
			.png()
			.toBuffer(),
	);
	return { root, act: await createWorkbench(root) };
}
test("criação, persistência, revisão, aplicação e reabertura sem diff nos três cadastros", async () => {
	const { root, act } = await fixture();
	for (const kind of Object.keys(kinds)) {
		const id = "teste-" + kind,
			d = await act("open", { kind, id });
		d.meta = example(kind, id);
		const revision = await act("draft", d);
		const reopened = await (await createWorkbench(root))("open", { kind, id });
		assert.equal(reopened.source, d.source);
		assert.equal(reopened.revision, revision.revision);
		const review = await act("review", reopened);
		assert.match(review.diff, /manter este comentário/);
		assert.equal(await bytes(root, "src/pages/" + kind + "/" + id + ".astro"), null);
		await assert.rejects(act("apply", { ticket: review.ticket, confirmed: false }));
		await act("apply", { ticket: review.ticket, confirmed: true });
		const clean = await act("open", { kind, id, disk: true });
		assert.equal((await act("review", clean)).diff, "");
		assert.deepEqual(
			registry(await readFile(path.join(root, "src/data/" + kinds[kind] + ".ts"), "utf8"), kinds[kind])
				.entries[0].value,
			d.meta,
		);
	}
	const d = await act("open", { kind: "projetos", id: "outro" });
	d.meta = example("projetos", "outro");
	await assert.rejects(act("review", d), /duplicado/);
	d.meta.number = "999";
	delete d.meta.path;
	const review = await act("review", d);
	await act("apply", { ticket: review.ticket, confirmed: true });
	assert.equal(await bytes(root, "src/pages/projetos/outro.astro"), null);
});
test("a ação autônoma exige a revisão compilada e não altera a página nem o cadastro", async () => {
	const { root, act } = await fixture(),
		kind = "projetos",
		id = "ensaio";
	const draft = await act("open", { kind, id });
	draft.meta = example(kind, id);
	const registryBefore = await bytes(root, "src/data/projects.ts");
	Object.assign(draft, await act("draft", draft));
	await assert.rejects(act("autonomous", draft), /Compile primeiro/);
	const build = "previa-abc123",
		route = draft.meta.path;
	const output = path.join(root, ".studio-local/previews", build, "dist", kind, id);
	await mkdir(output, { recursive: true });
	await writeFile(path.join(output, "index.html"), "<h1>Uma página de teste</h1>");
	await mkdir(path.join(root, ".studio-local/compiled"), { recursive: true });
	await writeFile(
		path.join(root, ".studio-local/compiled/projetos-ensaio.json"),
		JSON.stringify({ route, build, revision: draft.revision }),
	);
	const result = await act("autonomous", draft);
	assert.match(await readFile(path.join(result.folder, "index.html"), "utf8"), /Uma página de teste/);
	await assert.rejects(act("autonomous", { ...draft, source: "Outro texto" }), /versão aberta/);
	const different = { ...draft, source: draft.source + "\n" };
	Object.assign(different, await act("draft", different));
	await assert.rejects(act("autonomous", draft), /revisão atual/);
	await assert.rejects(act("autonomous", different), /Compile de novo/);
	assert.deepEqual(await bytes(root, "src/data/projects.ts"), registryBefore);
	assert.equal(await bytes(root, "src/pages/projetos/ensaio.astro"), null);
});
test("protege rascunho simultâneo e não sobrescreve edições de fora", async () => {
	const { root, act } = await fixture(),
		d = await act("open", { kind: "artigos", id: "medida" });
	d.meta = example("artigos", "medida");
	const rev = await act("draft", d);
	await assert.rejects(act("draft", d), /sessão/);
	d.revision = rev.revision;
	const updated = { ...d, source: d.source + "\n" };
	Object.assign(updated, await act("draft", updated));
	assert.deepEqual(await act("draft", updated), { revision: updated.revision });
	assert.equal((await act("restore", updated)).source, d.source);
	const { ticket } = await act("review", d);
	await writeFile(path.join(root, "src/data/articles.ts"), "// fora\nexport const articles=[];\n");
	await assert.rejects(act("apply", { ticket, confirmed: true }), /desatualizada/);
	assert.equal(await bytes(root, "src/pages/artigos/medida.astro"), null);
	await assert.rejects(act("open", { kind: "..", id: "medida" }));
	await assert.rejects(act("open", { kind: "projetos", id: "../privado" }));
});
test("edição por offsets preserva Unicode, frontmatter, expressões, script e CSS", () => {
	const source =
		"---\r\nconst x='🌞';\r\n---\r\n<main><!-- comentário --><p>Ação 🌞</p>{x && <i>{x}</i>}</main><style>main{padding:0}</style><script>void 0;</script>";
	const { blocks, errors } = inspect(source);
	assert.deepEqual(errors, []);
	assert.equal(blocks.length, 1);
	const p = blocks[0];
	assert.equal(source.slice(p.start, p.end), "Ação 🌞");
	assert.equal(source.slice(0, p.start) + "Luz" + source.slice(p.end), source.replace("Ação 🌞", "Luz"));
	assert(inspect("<p>{</p>").errors.length);
	for (const k of Object.keys(kinds)) assert.deepEqual(inspect(template(k, "novo")).errors, []);
});
test("as páginas reais dos três acervos permanecem analisáveis sem serialização", async () => {
	for (const [k, n] of Object.entries(kinds))
		for (const { value: v } of registry(await readFile("src/data/" + n + ".ts", "utf8"), n).entries) {
			if (!v.path) continue;
			const source = await readFile("src/pages" + v.path.slice(0, -1) + ".astro", "utf8");
			assert.deepEqual(inspect(source).errors, [], v.path);
			assert(source.length);
		}
});
test("Markdown não executa HTML, expressões Astro ou links de script", async () => {
	const { act } = await fixture(),
		{ source } = await act("markdown", {
			text: "# Título\n\n**Texto** {teste} <script>valor</script> [x](javascript:void)\n\n|a|b|\n|-|-|\n|1|2|",
		});
	assert.match(source, /<strong>Texto/);
	assert.match(source, /<table>/);
	assert(!/[{}]|<script|href="javascript:/i.test(source));
});
test("hard links recusados e recuperação não sobrescreve terceiro conteúdo", async () => {
	const { root } = await fixture();
	await link(path.join(root, "src/data/areas.ts"), path.join(root, "src/data/atalho.ts"));
	await assert.rejects(locate(root, "src/data/atalho.ts"), /inseguro/);
	for (const p of ["../x", "x/../../b", "src/con", "c:/a", "./a", "a\\b", "x./f"])
		await assert.rejects(locate(root, p));
	const name = "src/data/articles.ts",
		old = await bytes(root, name),
		after = Buffer.from("proposta");
	const journal = JSON.stringify([{ name, original: old.toString("base64"), next: version(after) }]);
	await writeFile(path.join(root, ".studio-local/transaction.json"), journal);
	await writeFile(path.join(root, name), "edição independente");
	await assert.rejects(recover(root), /suspensa/);
	await assert.rejects(transact(root, []), /interrompida/);
	await writeFile(path.join(root, name), after);
	await recover(root);
	assert.deepEqual(await bytes(root, name), old);
});
test("conversão WebP preserva transparência, respeita orientação EXIF e remove metadados", async () => {
	const png = await sharp({ create: { width: 12, height: 6, channels: 4, background: "#abc9" } })
		.png()
		.withMetadata({ orientation: 6 })
		.toBuffer();
	const image = await sharp(await webp(png, { lossless: true })).metadata();
	assert.equal(image.format, "webp");
	assert.equal(image.hasAlpha, true);
	assert.equal(image.width, 6);
	assert.equal(image.height, 12);
	assert.equal(image.exif, undefined);
	await assert.rejects(webp(Buffer.from("imagem inválida")));
	await assert.rejects(webp(png, { width: 0 }));
});
test("STL ASCII e binário preservam escala e eixos no GLB", () => {
	const ascii = Buffer.from(
		"solid t\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1000 0 0\nvertex 0 2000 0\nendloop\nendfacet\nendsolid t\n",
	);
	const binary = Buffer.alloc(134);
	binary.writeUInt32LE(1, 80);
	binary.writeFloatLE(1, 92);
	binary.writeFloatLE(1000, 108);
	binary.writeFloatLE(2000, 124);
	for (const src of [ascii, binary]) {
		const converted = stl(src, "mm");
		const m = validateGlb(converted.out);
		assert.equal(m.extras.triangles, 1);
		assert.deepEqual(m.accessors[0].max, [1, 2, 0]);
	}
	assert.throws(() => stl(ascii, ""));
	assert.throws(() => validateGlb(Buffer.alloc(48)));
	assert.throws(() => stl(Buffer.alloc(133), "mm"));
});
