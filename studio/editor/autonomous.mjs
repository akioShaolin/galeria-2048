// O Studio empacota bytes já compilados. Não executa o rascunho nem busca recursos na rede.
import { parse, serialize } from "parse5";
import { mkdtemp, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { bytes, locate } from "./files.mjs";
import { BadRequest } from "../repository.mjs";

const site = new URL("https://www.galeria-2048.com.br"),
	ext =
		/\.(?:css|m?js|json|csv|svg|webp|avif|png|jpe?g|gif|ico|woff2?|ttf|mp[34]|ogg|wav|webm|glb|gltf|bin|wasm|pdf|zip)$/i;
const diskRef = (p) => decodeURIComponent(p).replace(/^\//, "");
const staticPath = (p) => /^\/(?:_astro|images|fonts|models|downloads|docs)\//.test(p) || /^\/[^/]+$/.test(p);
const types = {
	svg: "image/svg+xml",
	png: "image/png",
	ico: "image/x-icon",
	jpg: "image/jpeg",
	jpeg: "image/jpeg",
	gif: "image/gif",
	webp: "image/webp",
	avif: "image/avif",
};
const localUrl = (raw, base) => {
	if (!raw || raw.startsWith("#") || /^(data:|blob:|mailto:|tel:)/i.test(raw)) return null;
	try {
		return new URL(raw, base);
	} catch {
		return null;
	}
};
const attrs = (n) => Object.fromEntries((n.attrs ?? []).map((a) => [a.name, a.value]));
function walk(n, fn) {
	fn(n);
	for (const c of n.childNodes ?? []) walk(c, fn);
	if (n.content) walk(n.content, fn);
}

export async function exportValidation(root, build, route) {
	if (!/^previa-[A-Za-z0-9]{6}$/.test(build) || !/^\/(projetos|artigos|oficina)\/[a-z0-9-]+\/$/.test(route))
		throw new BadRequest("Prévia inválida.");
	const dir = ".studio-local/previews/" + build + "/dist/",
		base = new URL(route, site);
	const source = await bytes(root, dir + diskRef(route) + "index.html");
	if (!source) throw new BadRequest("O HTML desta revisão não foi encontrado. Compile a prévia novamente.");
	const doc = parse(source.toString("utf8")),
		queue = new Set(),
		files = new Map(),
		attachments = [],
		outside = new Set();
	let interactive = false,
		total = source.length;
	function note(value, baseUrl, required = true) {
		const u = localUrl(value, baseUrl);
		if (!u) return;
		if (u.origin !== site.origin) {
			if (/^https?:$/.test(u.protocol) && required) outside.add(u.origin);
			return;
		}
		if (staticPath(u.pathname) && ext.test(u.pathname)) {
			queue.add(u.pathname);
			return u.pathname + u.search + u.hash;
		}
		if (required) throw new BadRequest("Recurso local não empacotável: " + u.pathname);
	}
	function scan(code, from, css = false) {
		if (css)
			for (const m of code.matchAll(/(?:url\(\s*|@import\s+)(?:["']([^"']+)["']|([^\s)'"<>]+))/gi))
				note(m[1] ?? m[2], from);
		for (const m of code.matchAll(
			/["'`]((?:\.\.?\/|\/(?!\/)|_astro\/)[\w@%./+-]+\.[\w]+(?:\?[^"'`\s]*)?)["'`]/g,
		)) {
			if (ext.test(m[1].split("?")[0])) note(m[1].startsWith("_astro/") ? "/" + m[1] : m[1], from, false);
		}
	}
	walk(doc, (n) => {
		if (!n.tagName) return;
		const a = attrs(n),
			tag = n.tagName;
		if (tag === "base")
			throw new BadRequest("Esta página define uma base própria; revise-a antes de exportar.");
		if (tag === "script" || tag === "iframe" || tag === "astro-island") interactive = true;
		if (tag === "script" || tag === "style")
			scan(n.childNodes?.map((c) => c.value ?? "").join("") ?? "", base, tag === "style");
		for (const attr of n.attrs ?? []) {
			const { name, value } = attr;
			if (tag === "a" && name === "href") {
				const u = localUrl(value, base);
				if (u?.origin === site.origin) {
					if (u.pathname === route) attr.value = u.hash || "#";
					else if (!note(value, base, false)) attr.value = u.href;
					else {
						attr.value = u.pathname + u.search + u.hash;
						interactive = true;
					}
				}
				continue;
			}
			if (name === "style") {
				scan(value, base, true);
				if (/url\(/i.test(value)) interactive = true;
			}
			if (name === "srcset") {
				interactive = true;
				if (/(?:^|,\s*)data:/i.test(value))
					throw new BadRequest("Revise srcset com imagem embutida antes de exportar.");
				attr.value = value.replace(/(^|,\s*)([^\s,]+)/g, (all, prefix, v) => prefix + (note(v, base) ?? v));
				continue;
			}
			if (name === "href" && tag === "link" && /\bcanonical\b/i.test(a.rel ?? "")) continue;
			if (
				["src", "poster", "data-lightbox-src", "component-url", "renderer-url"].includes(name) ||
				(tag === "link" && name === "href")
			) {
				const p = note(value, base);
				if (p) {
					attr.value = p;
					attachments.push([attr, p.split(/[?#]/)[0]]);
				}
			}
		}
	});
	// Assets may reference CSS fonts, imported modules, preload chunks and chart data.
	for (const p of queue) {
		const name = dir + diskRef(p),
			file = await locate(root, name),
			s = await stat(file).catch(() => null);
		if (!s?.isFile()) throw new BadRequest("Recurso ausente na prévia: " + p);
		if (queue.size > 2000 || (total += s.size) > 256 * 1024 * 1024)
			throw new BadRequest("A cópia excede o limite de 256 MiB ou 2.000 recursos.");
		const b = await bytes(root, name);
		files.set(p, b);
		if (/\.(?:m?js|css|json)$/i.test(p)) scan(b.toString("utf8"), new URL(p, site), /\.css$/i.test(p));
	}
	const single =
		!interactive &&
		!outside.size &&
		[...files.keys()].every((p) => types[p.split(".").pop().toLowerCase()]) &&
		files.size === new Set(attachments.map((x) => x[1])).size;
	if (single)
		for (const [a, p] of attachments)
			a.value =
				"data:" + types[p.split(".").pop().toLowerCase()] + ";base64," + files.get(p).toString("base64");
	const html = serialize(doc).replace(
		/<head(?:\s[^>]*)?>/i,
		'$&<meta name="robots" content="noindex,nofollow">',
	);
	const parent = path.dirname(await locate(root, ".studio-local/validacoes/probe", { parents: true }));
	const output = await mkdtemp(path.join(parent, route.split("/")[2] + "-"));
	if (!single)
		for (const [p, b] of files)
			await writeFile(await locate(output, diskRef(p), { parents: true }), b, { flag: "wx" });
	if (single) await writeFile(path.join(output, "index.html"), html, { flag: "wx" });
	else {
		await writeFile(await locate(output, diskRef(route) + "index.html", { parents: true }), html, {
			flag: "wx",
		});
		const entry = "." + route;
		await writeFile(
			path.join(output, "index.html"),
			'<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><meta http-equiv="refresh" content="0;url=' +
				entry +
				'"><title>Validação local</title><a href="' +
				entry +
				'">Abrir página de validação</a></html>',
			{ flag: "wx" },
		);
	}
	return { folder: output, mode: single ? "html" : "pasta", assets: files.size, external: [...outside] };
}
