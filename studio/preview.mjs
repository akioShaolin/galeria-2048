// Human-initiated compilation only. Never expose this CLI through an HTTP endpoint.
import { mkdtemp, cp, readFile, writeFile, mkdir, lstat, realpath } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { verifyRepository } from "./repository.mjs";
import { createWorkbench } from "./editor/workbench.mjs";
import { bytes, locate, replace, version } from "./editor/files.mjs";
const [kind, id, consent] = process.argv.slice(2);
if (consent !== "--confiavel")
	throw Error(
		"Leia o rascunho e os imports. Para executar código Astro confiável: npm run studio:preview -- projetos meu-id --confiavel",
	);
const root = await verifyRepository(fileURLToPath(new URL("../", import.meta.url))),
	action = await createWorkbench(root),
	draft = await action("open", { kind, id });
if (!draft.revision || !draft.meta?.path) throw Error("Salve um rascunho com rota antes de gerar a prévia.");
await action("review", draft);
const parent = path.dirname(await locate(root, ".studio-local/previews/probe", { parents: true })),
	dir = await mkdtemp(path.join(parent, "previa-"));
const safe = async (src) => {
	const s = await lstat(src);
	if (s.isSymbolicLink() || path.relative(src, await realpath(src)) !== "")
		throw Error("Link inesperado no material da prévia.");
	return true;
};
await cp(path.join(root, "src"), path.join(dir, "src"), { recursive: true, filter: safe });
for (const name of ["astro.config.mjs", "tsconfig.json", "package.json"])
	await cp(path.join(root, name), path.join(dir, name), { filter: safe });
// Copy approved public resources only; no private source directory or machine files.
await cp(path.join(root, "public"), path.join(dir, "public"), { recursive: true, filter: safe });
const { kinds, patchEntry } = await import("./editor/content.mjs"),
	registry = path.join(dir, "src/data", kinds[kind] + ".ts");
await writeFile(registry, patchEntry(await readFile(registry, "utf8"), kinds[kind], id, draft.meta));
await writeFile(path.join(dir, "src/pages", draft.meta.path.slice(1, -1) + ".astro"), draft.source);
await writeFile(
	path.join(dir, "src/pages/cartao-do-rascunho.astro"),
	[
		"---",
		'import BaseLayout from "../layouts/BaseLayout.astro";',
		'import ArchiveCard from "../components/ArchiveCard.astro";',
		'import {archive} from "../data/archive";',
		...(kind === "projetos"
			? [
					'import ProjectCard from "../components/ProjectCard.astro";',
					'import {projects} from "../data/projects";',
				]
			: []),
		"const id=" + JSON.stringify(id) + ";",
		"const item=archive.find(x=>x.id===id)!;",
		"---",
		'<BaseLayout title={item.title} description={item.description} noindex><main class="container"><h1>Cartão do acervo</h1><ArchiveCard {item} />',
		kind === "projetos"
			? "<h2>Card de projeto</h2><ProjectCard project={projects.find(x=>x.id===id)!} />"
			: "",
		"</main></BaseLayout>",
	].join("\n"),
	{ flag: "wx" },
);
for (const { name, token } of draft.assets ?? (draft.asset ? [draft.asset] : [])) {
	const ext = name.split(".").pop(),
		out = path.join(dir, "public", ext === "glb" ? "models" : "images", id, name);
	await mkdir(path.dirname(out), { recursive: true });
	await writeFile(out, await bytes(root, ".studio-local/uploads/" + token + "." + ext), { flag: "wx" });
}
const pkgPath = fileURLToPath(import.meta.resolve("astro/package.json")),
	pkg = JSON.parse(await readFile(pkgPath, "utf8"));
const cli = path.resolve(path.dirname(pkgPath), typeof pkg.bin === "string" ? pkg.bin : pkg.bin.astro);
const run = (args) =>
	spawnSync(process.execPath, [cli, ...args], { cwd: dir, stdio: "inherit", windowsHide: true });
const build = run(["build"]);
if (build.status !== 0) process.exitCode = 1;
else {
	const name = ".studio-local/compiled/" + kind + "-" + id + ".json";
	await replace(
		root,
		name,
		version(await bytes(root, name)),
		Buffer.from(
			JSON.stringify({ build: path.basename(dir), revision: draft.revision, route: draft.meta.path }),
		),
		true,
	);
	if (process.argv.includes("--somente-build"))
		console.log("Prévia compilada. Use Gerar página autônoma no editor.");
	else {
		console.log("Prévia privada: http://127.0.0.1:4196" + draft.meta.path + " · Ctrl+C para encerrar.");
		run(["preview", "--host", "127.0.0.1", "--port", "4196"]);
	}
}
