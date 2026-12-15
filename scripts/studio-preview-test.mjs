// Build real component trees in a private workspace; never add a fixture to src/pages.
import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { template, patchEntry, kinds } from "../studio/editor/content.mjs";
const root = fileURLToPath(new URL("../", import.meta.url));
await mkdir(path.join(root, ".studio-local/testes"), { recursive: true });
const dir = await mkdtemp(path.join(root, ".studio-local/testes/render-"));
for (const n of ["components", "data", "layouts", "lib", "styles"])
	await cp(path.join(root, "src", n), path.join(dir, "src", n), { recursive: true });
for (const n of ["astro.config.mjs", "tsconfig.json", "package.json"])
	await cp(path.join(root, n), path.join(dir, n));
for (const [kind, name] of Object.entries(kinds)) {
	const id = "teste-" + kind,
		m = {
			id,
			title: "Teste de bancada",
			description: "Fixture privada",
			image: "/capa.png",
			keywords: [],
			path: "/" + kind + "/" + id + "/",
			...(kind === "projetos"
				? {
						type: "PROJETO",
						number: "999",
						categories: [],
						page: {
							code: "Teste",
							subtitle: "Subtítulo",
							status: [],
							specifications: [{ name: "Unidade", value: "V" }],
							timeline: [],
						},
					}
				: kind === "artigos"
					? { type: "ARTIGO / REFERÊNCIA TÉCNICA", code: "Teste", label: "ARTIGO", areas: [] }
					: { type: "OFICINA", subtype: "REPARO", code: "Teste", areas: [] }),
		};
	const data = path.join(dir, "src/data", name + ".ts");
	await writeFile(data, patchEntry(await readFile(data, "utf8"), name, id, m));
	await mkdir(path.join(dir, "src/pages", kind), { recursive: true });
	await writeFile(
		path.join(dir, "src/pages", kind, id + ".astro"),
		template(kind, id).replace(
			"<!-- Insira as seções aqui. -->",
			'<section><h2>Ensaio</h2><Formula display tex="x^2" /><GlossaryTerm id="stc" /><EditorialImage src="/capa.png" alt="Fixture" /><InteractiveChart title="Série de teste" config={{x:{kind:"number",label:"X"},axes:[{id:"y",label:"Y",unit:"V"}],series:[{id:"a",axis:"y",unit:"V",label:"Y",color:"#00d9ff",points:[{x:0,y:1}]}]}} /></section>',
		),
	);
}
const pkg = fileURLToPath(import.meta.resolve("astro/package.json")),
	bin = JSON.parse(await readFile(pkg, "utf8")).bin;
execFileSync(
	process.execPath,
	[path.resolve(path.dirname(pkg), typeof bin === "string" ? bin : bin.astro), "build"],
	{ cwd: dir, stdio: "inherit", windowsHide: true },
);
for (const k of Object.keys(kinds)) {
	const html = await readFile(path.join(dir, "dist", k, "teste-" + k, "index.html"), "utf8");
	for (const needle of ["Ensaio", "katex", "<math", "interactive-chart", "Fixture"])
		assert(html.includes(needle), k + " / " + needle);
	if (k === "artigos")
		assert(html.includes("Como citar este artigo") && html.includes("application/ld+json"));
}
console.log("Três tipos renderizados com os componentes reais, fora do acervo.");
