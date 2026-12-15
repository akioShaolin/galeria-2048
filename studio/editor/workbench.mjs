import { execFileSync } from "node:child_process";
import { lstat, readdir, realpath } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { Worker } from "node:worker_threads";
import { exportValidation } from "./autonomous.mjs";
import { pcbJob } from "./pcb-job.mjs";
import { createTwoFilesPatch } from "diff";
import { BadRequest, Conflict } from "../repository.mjs";
import { bytes, locate, replace, transact, version } from "./files.mjs";
import { kinds, key, check, template, inspect, registry, patchEntry } from "./content.mjs";

const slugKind = (k) => {
	check(Object.hasOwn(kinds, k), "Tipo de conteúdo inválido.");
	return k;
};
const regPath = (k) => "src/data/" + kinds[slugKind(k)] + ".ts";
const draftPath = (k, id) => ".studio-local/drafts/" + slugKind(k) + "-" + key(id) + ".json";
const pagePath = (url) => {
	check(/^\/(?:projetos|artigos|oficina)\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/.test(url), "Rota incompatível.");
	return "src/pages" + url.slice(0, -1) + ".astro";
};
const text = (b) => (b == null ? null : new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(b));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const spec = {
	projetos: ["number", "page", "categories", "repository"],
	artigos: ["publishedOn", "updatedOn", "schemaType", "code", "label", "areas"],
	oficina: ["subtype", "code", "areas"],
};
function validateMeta(k, m, existing, areas) {
	check(
		m &&
			typeof m === "object" &&
			Object.keys(m).every((x) =>
				["id", "title", "description", "keywords", "image", "path", "type", "imageFit", ...spec[k]].includes(
					x,
				),
			),
		"Campos de cadastro incompatíveis.",
	);
	key(m.id);
	for (const x of [
		"title",
		"description",
		"image",
		"type",
		...(k === "projetos" ? [] : ["code"]),
		...(k === "artigos" ? ["label"] : []),
	])
		check(typeof m[x] === "string" && m[x].trim(), "Preencha: " + x);
	check(
		{ projetos: ["PROJETO", "EXPERIMENTO"], artigos: ["ARTIGO / REFERÊNCIA TÉCNICA"], oficina: ["OFICINA"] }[
			k
		].includes(m.type),
		"Tipo incompatível.",
	);
	if (k === "oficina")
		check(
			["DIAGNÓSTICO", "REPARO", "INVESTIGAÇÃO", "DESMONTAGEM TÉCNICA"].includes(m.subtype),
			"Subtipo inválido.",
		);
	check(!m.imageFit || ["cover", "contain"].includes(m.imageFit), "Enquadramento inválido.");
	check(!m.repository || /^https:\/\/[^\s]+$/.test(m.repository), "Repositório inválido.");
	check(!m.number || /^\d{3}$/.test(m.number), "Use três dígitos no número do projeto.");
	check(!m.schemaType || ["Article", "TechArticle"].includes(m.schemaType), "Tipo bibliográfico inválido.");
	for (const f of ["publishedOn", "updatedOn"])
		if (m[f])
			check(
				/^\d{4}-\d{2}-\d{2}$/.test(m[f]) &&
					Date.parse(m[f]) >= 0 &&
					new Date(m[f]).toISOString().startsWith(m[f]),
				"Data inválida: " + f,
			);
	check(
		Array.isArray(m.keywords) &&
			m.keywords.every((s) => typeof s === "string") &&
			Array.isArray(m.categories ?? m.areas) &&
			(m.categories ?? m.areas).every((a) => areas.some((b) => a.label === b.label && a.tone === b.tone)),
		"Palavras-chave ou áreas inválidas.",
	);
	if (m.page) {
		for (const [group, fields] of Object.entries({
			status: ["label", "value"],
			timeline: ["year", "title", "text"],
			specifications: ["name", "value"],
		}))
			check(
				Array.isArray(m.page[group]) &&
					m.page[group].every((row) => fields.every((f) => typeof row?.[f] === "string")),
				"Campos inválidos em " + group,
			);
		check(
			typeof m.page.code === "string" && typeof m.page.subtitle === "string",
			"Cabeçalho de projeto inválido.",
		);
	}
	if (existing)
		check(
			existing.id === m.id &&
				(existing.path === m.path ||
					(k === "projetos" && !existing.path && m.path === "/projetos/" + m.id + "/")),
			"Renomear ou mover exige revisão externa das referências.",
		);
	else check(m.path === "/" + k + "/" + m.id + "/" || (k === "projetos" && !m.path), "Rota inválida.");
	check(
		typeof m.image === "string" && /^\/images\/[A-Za-z0-9_./-]+\.(?:webp|png|svg|jpe?g|gif)$/i.test(m.image),
		"Escolha uma capa da biblioteca.",
	);
}
export async function createWorkbench(root) {
	root = await realpath(root);
	await locate(root, ".studio-local/drafts/probe", { parents: true });
	// Recovery is explicit and offline: a preview CLI or a second server must
	// never roll back a transaction that is still running in another process.
	const read = async (name) => text(await bytes(root, name));
	async function regs() {
		return Object.fromEntries(
			await Promise.all(
				[...Object.values(kinds), "areas", "glossary"].map(async (name) => {
					const source = await read("src/data/" + name + ".ts");
					return [name, { source, rows: registry(source, name).entries.map((e) => e.value) }];
				}),
			),
		);
	}
	let locked = false,
		worker = null,
		pcb = null;
	const tickets = new Map();
	async function inventory(dir, extensions) {
		const found = [];
		async function walk(d) {
			const entries = await readdir(path.join(root, d), { withFileTypes: true });
			for (const e of entries) {
				if (e.isSymbolicLink() || !/^[\w.-]+$/.test(e.name)) continue;
				const p = d + "/" + e.name;
				if (e.isDirectory()) {
					if (path.relative(path.join(root, p), await realpath(path.join(root, p))) === "") await walk(p);
				} else if (e.isFile() && extensions.test(e.name)) found.push(p.slice(6));
			}
		}
		await walk(dir);
		return found.sort();
	}
	const media = () => inventory("public/images", /\.(webp|png|jpe?g|svg|gif)$/i);
	async function prepare(d) {
		const k = slugKind(d.kind),
			id = key(d.id),
			r = await regs(),
			entry = r[kinds[k]].rows.find((x) => x.id === id);
		check(d.meta?.id === id, "ID inconsistente.");
		if (!same(d.original ?? null, entry ?? null))
			throw new Conflict("O cadastro mudou. Reabra e compare antes de salvar.");
		validateMeta(k, d.meta, entry, r.areas.rows);
		if (!entry) check(!Object.values(kinds).some((n) => r[n].rows.some((i) => i.id === id)), "ID duplicado.");
		if (d.meta.number)
			check(
				!r.projects.rows.some((i) => i.id !== id && i.number === d.meta.number),
				"Número de projeto duplicado.",
			);
		const changes = [],
			warnings = [];
		for (const { token, name } of d.assets ?? (d.asset ? [d.asset] : [])) {
			check(/^[a-f0-9-]{36}$/.test(token) && /^[a-z0-9-]+\.(?:webp|glb)$/.test(name), "Anexo inválido.");
			const ext = name.split(".").pop(),
				target = "public/" + (ext === "glb" ? "models" : "images") + "/" + id + "/" + name;
			const data = await bytes(root, ".studio-local/uploads/" + token + "." + ext);
			check(data, "Anexo não encontrado.");
			check(
				!changes.some((c) => c.name === target) && !(await bytes(root, target)),
				"Já existe um arquivo com esse nome.",
			);
			changes.push({ name: target, base: null, after: data, binary: true });
		}
		const cover = "public" + d.meta.image;
		check(changes.some((c) => c.name === cover) || (await bytes(root, cover)), "Capa ausente no acervo.");
		if (d.meta.path) {
			const name = pagePath(d.meta.path),
				old = await bytes(root, name);
			if (version(old) !== d.base || (!entry && old))
				throw new Conflict("A página mudou ou a rota já existe.");
			check(
				typeof d.source === "string" && d.source.trim() && Buffer.byteLength(d.source) < 700000,
				"Fonte vazia ou grande demais.",
			);
			const audit = inspect(d.source);
			check(!audit.errors.length, audit.errors.join("\n"));
			warnings.push(...audit.warnings);
			const routes = Object.values(kinds).flatMap((n) => r[n].rows.map((i) => i.path));
			for (const a of audit.refs) {
				const u = a.url;
				check(
					!/^(?:file:|[a-z]:[\\/])|(?:^|\/)(?:\.studio-local|\.git|\.env)(?:\/|$)/i.test(u),
					"Referência a arquivo privado: " + u,
				);
				if (a.key === "term" && !r.glossary.rows.some((e) => e.id === u))
					warnings.push("Termo de glossário não cadastrado: " + u);
				else if (u === "#") warnings.push("Link sem destino.");
				else if (u.startsWith("#") && !audit.ids.includes(u.slice(1)))
					warnings.push("Âncora sem ID literal na página: " + u);
				else if (/^\/(?:images|downloads|models|previews)\//.test(u)) {
					const target = "public" + u.split(/[?#]/)[0];
					if (!changes.some((c) => c.name === target)) {
						try {
							if (!(await lstat(await locate(root, target))).isFile()) warnings.push("Recurso ausente: " + u);
						} catch {
							warnings.push("Confira o caminho local: " + u);
						}
					}
				} else if (
					/^\/(?:projetos|artigos|oficina)\/[^#?]+/.test(u) &&
					u !== d.meta.path &&
					!routes.includes(u.split(/[?#]/)[0])
				)
					warnings.push("Rota não localizada no cadastro: " + u);
			}
			if (audit.ids.length !== new Set(audit.ids).size)
				warnings.push("Há IDs HTML repetidos; confira as âncoras.");
			if (text(old) !== d.source)
				changes.push({ name, base: d.base, after: Buffer.from(d.source), before: text(old) ?? "" });
		}
		const prior = r[kinds[k]].source,
			updated = patchEntry(prior, kinds[k], id, d.meta);
		if (prior !== updated)
			changes.push({ name: regPath(k), base: version(prior), after: Buffer.from(updated), before: prior });
		return { changes, warnings: [...new Set(warnings)] };
	}
	async function action(op, d) {
		if (op === "graphArchive") {
			const data = await regs();
			return Object.fromEntries(Object.values(kinds).map((n) => [n, data[n].rows]));
		}
		if (op === "asset") {
			const file = d.path;
			check(
				typeof file === "string" && /^\/images\/[\w./-]+\.(?:webp|png|gif|jpe?g|svg)$/i.test(file),
				"Escolha uma imagem publicada.",
			);
			const data = await bytes(root, "public" + file);
			check(data && data.length < 16000000, "Imagem ausente ou grande demais.");
			const r = await regs(),
				refs = [];
			for (const k of Object.keys(kinds))
				for (const item of r[kinds[k]].rows) {
					if (item.image === file || (item.path && (await read(pagePath(item.path)))?.includes(file)))
						refs.push(item.title);
				}
			const extension = file.split(".").pop().toLowerCase(),
				mime = { svg: "svg+xml", jpg: "jpeg" }[extension] ?? extension;
			return { src: "data:image/" + mime + ";base64," + data.toString("base64"), size: data.length, refs };
		}
		if (op === "taxonomy") {
			const name = d.name;
			check(["areas", "glossary"].includes(name), "Cadastro não permitido.");
			const source = await read("src/data/" + name + ".ts"),
				m = d.value,
				rows = registry(source, name).entries.map((e) => e.value),
				id = key(name === "areas" ? m.slug : m.id),
				field = name === "areas" ? "slug" : "id",
				old = rows.find((x) => x[field] === id);
			check(same(d.original ?? null, old ?? null), "O cadastro mudou ou o identificador já existe.");
			const string = (v) => typeof v === "string" && v.trim() && v.length <= 4000;
			if (name === "areas") {
				check(
					Object.keys(m).every((k) => ["slug", "label", "tone"].includes(k)) &&
						string(m.label) &&
						rows.some((a) => a.tone === m.tone),
					"Use um rótulo e uma cor semântica existente.",
				);
				check(!rows.some((a) => a.slug !== id && a.label === m.label), "Rótulo de área repetido.");
				if (old && !same(old, m))
					throw new BadRequest(
						"Mudanças em uma área existente exigem revisar seus usos e as rotas antes da gravação.",
					);
			} else
				check(
					Object.keys(m).every((k) =>
						["id", "term", "definition", "expandedName", "expandedNamePtBr", "aliases"].includes(k),
					) &&
						[m.term, m.definition].every(string) &&
						["expandedName", "expandedNamePtBr"].every((k) => m[k] === undefined || string(m[k])) &&
						(!m.aliases || (Array.isArray(m.aliases) && m.aliases.every(string))),
					"Confira o termo, definição e nomes expandidos.",
				);
			const next = patchEntry(source, name, id, m, field),
				file = "src/data/" + name + ".ts";
			return ticketFor(
				next === source
					? []
					: [{ name: file, base: version(source), after: Buffer.from(next), before: source }],
			);
		}
		if (op === "markdown") {
			check(typeof d.text === "string" && d.text.length < 150000, "Markdown inválido.");
			const [{ micromark }, { gfm, gfmHtml }] = await Promise.all([
				import("micromark"),
				import("micromark-extension-gfm"),
			]);
			return {
				source: micromark(d.text, { extensions: [gfm()], htmlExtensions: [gfmHtml()] })
					.replaceAll("{", "&#123;")
					.replaceAll("}", "&#125;"),
			};
		}
		if (op === "catalog") {
			const r = await regs(),
				items = Object.entries(kinds).flatMap(([kind, n]) => r[n].rows.map((x) => ({ ...x, kind })));
			const git = (...args) =>
				execFileSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true }).trim();
			const images = await media(),
				models = await inventory("public/models", /\.glb$/i);
			return {
				items,
				areas: r.areas.rows,
				glossary: r.glossary.rows,
				images,
				models,
				drafts: (await readdir(path.join(root, ".studio-local/drafts"))).filter((n) => n.endsWith(".json")),
				branch: git("branch", "--show-current"),
				status: git("status", "--short"),
				missing: items.filter((x) => !images.includes(x.image)).map((x) => x.id),
			};
		}
		if (op === "open") {
			const k = slugKind(d.kind),
				id = key(d.id),
				saved = await bytes(root, draftPath(k, id));
			if (saved && !d.disk) return { ...JSON.parse(text(saved)), revision: version(saved) };
			const r = await regs(),
				meta = r[kinds[k]].rows.find((i) => i.id === id) ?? null,
				old = meta?.path ? await bytes(root, pagePath(meta.path)) : null;
			return {
				kind: k,
				id,
				meta,
				original: meta,
				base: version(old),
				source: text(old) ?? template(k, id),
				revision: version(saved),
			};
		}
		if (op === "autonomous") {
			const k = slugKind(d.kind),
				id = key(d.id),
				saved = await bytes(root, draftPath(k, id));
			if (!saved || version(saved) !== d.revision)
				throw new Conflict("Salve a revisão atual antes de gerar a cópia.");
			const raw = await bytes(root, ".studio-local/compiled/" + k + "-" + id + ".json");
			if (!raw)
				throw new BadRequest("Compile primeiro a prévia confiável usando o comando mostrado no editor.");
			const marker = JSON.parse(raw),
				draft = JSON.parse(text(saved));
			if (draft.source !== d.source || !same(draft.meta, d.meta))
				throw new Conflict(
					"A versão aberta não corresponde ao rascunho salvo. Salve a página e compile novamente.",
				);
			if (marker.revision !== d.revision || marker.route !== draft.meta?.path)
				throw new Conflict("O rascunho mudou. Compile de novo antes de exportar.");
			return exportValidation(root, marker.build, marker.route);
		}
		if (op === "inspect") return inspect(d.source);
		if (op === "formula") {
			const { default: katex } = await import("katex");
			return {
				html: katex.renderToString(d.tex, {
					displayMode: !!d.display,
					throwOnError: true,
					trust: false,
					output: "mathml",
					maxExpand: 500,
				}),
			};
		}
		if (op === "convert") {
			check(!worker && !pcb, "Já há uma conversão em andamento.");
			check(
				["webp", "stl", "glb", "pcb"].includes(d.format) &&
					typeof d.data === "string" &&
					d.data.length < 12_000_000,
				"Formato ou tamanho inválido.",
			);
			const input = Buffer.from(d.data, "base64");
			check(input.length > 0, "Arquivo vazio.");
			const result =
				d.format === "pcb"
					? await (pcb = pcbJob(root, d.data, d.options)).result.finally(() => (pcb = null))
					: await new Promise((ok, no) => {
							worker = new Worker(new URL("./convert-worker.mjs", import.meta.url), {
								workerData: { input, format: d.format, options: d.options ?? {} },
								resourceLimits: { maxOldGenerationSizeMb: 384 },
							});
							const timer = setTimeout(() => worker?.terminate(), 30000);
							worker.once("message", (m) => (m.error ? no(new BadRequest(m.error)) : ok(m)));
							worker.once("error", no);
							worker.once("exit", () => {
								clearTimeout(timer);
								worker = null;
								no(new BadRequest("Conversão interrompida."));
							});
						});
			const token = randomUUID(),
				ext = d.format === "webp" ? "webp" : "glb",
				data = Buffer.from(result.out);
			check(data.length < 32000000, "Resultado grande demais.");
			await replace(root, ".studio-local/uploads/" + token + "." + ext, null, data, true);
			return {
				token,
				ext,
				size: data.length,
				input: input.length,
				provenance: result.provenance,
				preview: ext === "webp" ? data.toString("base64") : null,
			};
		}
		if (op === "cancel") {
			pcb?.cancel();
			await worker?.terminate();
			return {};
		}
		if (op === "draft") {
			const name = draftPath(d.kind, d.id),
				old = await bytes(root, name);
			if (version(old) !== d.revision) throw new Conflict("Outra sessão mudou o rascunho.");
			const { revision, ...rest } = d,
				next = Buffer.from(JSON.stringify(rest));
			if (version(next) === revision) return { revision };
			if (old)
				await replace(
					root,
					name.replace("/drafts/", "/previous/"),
					version(await bytesAfterParent(root, name.replace("/drafts/", "/previous/"))),
					old,
					true,
				);
			await replace(root, name, revision, next);
			return { revision: version(next) };
		}
		if (op === "restore") {
			const name = draftPath(d.kind, d.id),
				old = await bytesAfterParent(root, name.replace("/drafts/", "/previous/"));
			check(old, "Não há revisão anterior.");
			return { ...JSON.parse(text(old)), revision: version(await bytes(root, name)) };
		}
		if (["snapshot", "snapshots", "snapshotOpen", "discard"].includes(op)) {
			const name = draftPath(d.kind, d.id),
				saved = await bytes(root, name);
			check(saved, "Salve o rascunho antes desta operação.");
			const prefix = ".studio-local/snapshots/" + slugKind(d.kind) + "-" + key(d.id) + "/";
			const probe = await locate(root, prefix + "probe", { parents: true });
			if (op === "snapshots")
				return {
					names: (await readdir(path.dirname(probe)))
						.filter((n) => /^\d+-[a-f0-9-]+\.json$/.test(n))
						.sort()
						.reverse(),
				};
			if (op === "snapshotOpen") {
				check(/^\d+-[a-f0-9-]{36}\.json$/.test(d.name), "Cópia inválida.");
				const snap = await bytes(root, prefix + d.name);
				check(snap, "Cópia não encontrada.");
				return { ...JSON.parse(text(snap)), revision: version(saved) };
			}
			if (version(saved) !== d.revision) throw new Conflict("O rascunho mudou em outra sessão.");
			const copy = Date.now() + "-" + randomUUID() + ".json";
			if (op === "discard") check(d.confirmed === true, "Confirme o descarte do rascunho.");
			await replace(root, prefix + copy, null, saved);
			if (op === "discard") await replace(root, name, d.revision, null);
			return { name: copy };
		}
		if (op === "review") {
			const { changes, warnings } = await prepare(d);
			return { ...ticketFor(changes), warnings };
		}
		if (op === "apply") {
			const plan = tickets.get(d.ticket);
			check(d.confirmed === true && plan && plan.expires > Date.now(), "Revisão inválida ou expirada.");
			tickets.delete(d.ticket);
			await transact(root, plan.changes);
			return { files: plan.changes.map((c) => c.name) };
		}
		throw new BadRequest("Operação desconhecida.");
	}
	function ticketFor(changes) {
		const ticket = randomUUID();
		for (const [k, v] of tickets) if (v.expires < Date.now()) tickets.delete(k);
		if (tickets.size > 12) tickets.delete(tickets.keys().next().value);
		tickets.set(ticket, { changes, expires: Date.now() + 120000 });
		return {
			ticket,
			diff: changes
				.map((c) =>
					c.binary
						? c.name + " · novo arquivo · " + c.after.length + " bytes"
						: createTwoFilesPatch(c.name, c.name, c.before, c.after.toString(), undefined, undefined, {
								context: 3,
							}),
				)
				.join("\n"),
		};
	}
	return async (op, data) => {
		if (!["apply", "draft", "snapshot", "discard"].includes(op)) return action(op, data);
		if (locked) throw new Conflict("Outra gravação está em andamento.");
		locked = true;
		try {
			return await action(op, data);
		} finally {
			locked = false;
		}
	};
}
async function bytesAfterParent(root, name) {
	await locate(root, name, { parents: true });
	return bytes(root, name);
}
