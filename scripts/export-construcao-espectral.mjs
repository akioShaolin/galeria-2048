import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseCSV, parseJSON } from "../src/lib/interactive-chart/data.ts";

// Use the bundler already installed with Vite. This export does not change the Astro route.
const requireVite = createRequire(import.meta.resolve("vite"));
const { rolldown } = await import(pathToFileURL(requireVite.resolve("rolldown")).href);
const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const output = fileURLToPath(new URL("../public/previews/construcao-espectral.html", import.meta.url));
const site = new URL("https://www.galeria-2048.com.br");
const page = new URL("/artigos/construcao-espectral/", site);
const read = (url) => {
	assert(url.origin === site.origin, `Recurso externo: ${url}`);
	const path = resolve(dist, `.${decodeURIComponent(url.pathname)}`);
	assert(path.startsWith(dist.replace(/[\\/]$/, "") + sep), `Recurso fora do build: ${url}`);
	return readFileSync(path);
};
const mediaTypes = {
	".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml",
	".ico": "image/x-icon", ".mp4": "video/mp4", ".woff2": "font/woff2",
};
const embed = (ref, base = page) => {
	if (!ref || ref.startsWith("data:") || ref.startsWith("#")) return ref;
	const url = new URL(ref, base), type = mediaTypes[extname(url.pathname)];
	assert(type, `Tipo não previsto no exportador: ${url.pathname}`);
	return `data:${type};base64,${read(url).toString("base64")}`;
};
const attr = (tag, name) => new RegExp(`\\s${name}="([^"]*)"`, "i").exec(tag)?.[1];
const encodeJSON = (value) => JSON.stringify(value).replaceAll("<", "\\u003c");
const cssInline = (css, base) => {
	assert(!/@import\b/i.test(css), "O exportador recebeu CSS com @import.");
	return css.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)'"\s]+))\s*\)/gi, (_, a, b, c) => `url("${embed(a ?? b ?? c, base)}")`);
};

let html = read(new URL("index.html", page)).toString("utf8");
// Inline already-built CSS in its original order, including CSS asset URLs.
html = html.replace(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi, (_, attrs, css) => `<style${attrs}>${cssInline(css, page)}</style>`);
html = html.replace(/<link\b[^>]*>/gi, (tag) => {
	const rel = attr(tag, "rel"), href = attr(tag, "href");
	if (rel === "stylesheet") {
		const url = new URL(href, page);
		return `<style>${cssInline(read(url).toString("utf8"), url)}</style>`;
	}
	if (rel?.split(/\s+/).includes("icon")) return tag.replace(href, embed(href));
	assert(rel === "canonical", `Link de recurso não previsto: ${tag}`);
	return tag;
});

// Reuse the same chart parsers; replace only their approved URLs with local records.
let datasets = 0;
const scripts = new Set();
html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (tag, attrs, body) => {
	const src = attr(tag, "src");
	if (src) {
		assert.equal(attr(tag, "type"), "module");
		const url = new URL(src, page);
		assert(url.origin === site.origin && url.pathname.startsWith("/_astro/"));
		scripts.add(url.pathname);
		return "";
	}
	if (!/(?:^|\s)data-config(?:\s|=|$)/.test(attrs) || !body.trim()) return tag;
	const config = JSON.parse(body);
	for (const [id, dataset] of Object.entries(config.datasets ?? {})) {
		if (!dataset.url) continue;
		const url = new URL(dataset.url, page);
		assert(url.pathname.startsWith("/downloads/construcao-espectral/"), `Origem não prevista: ${url}`);
		const contents = read(url).toString("utf8");
		const records = dataset.format === "csv" ? parseCSV(contents, dataset.delimiter) : parseJSON(contents, dataset.collection);
		config.datasets[id] = { x: dataset.x, decimal: dataset.decimal, records };
		datasets++;
	}
	return `<script${attrs}>${encodeJSON(config)}</script>`;
});
assert.equal(datasets, 8, "O build precisa conter os seis gráficos com os derivados sanitizados.");

for (const name of ["src", "poster", "data-lightbox-src"]) {
	html = html.replace(/<(?:img|audio|video|source|button)\b[^>]*>/gi, (tag) => {
		const value = attr(tag, name);
		assert(!attr(tag, "srcset"), "O exportador recebeu um srcset sem suporte.");
		return value ? tag.replace(`${name}="${value}"`, `${name}="${embed(value)}"`) : tag;
	});
}
// Links de navegação podem sair do arquivo. Âncoras do artigo continuam locais.
html = html.replace(/<a\b[^>]*>/gi, (tag) => {
	const href = attr(tag, "href");
	return href?.startsWith("/") ? tag.replace(`href="${href}"`, `href="${new URL(href, site).href}"`) : tag;
});
html = html.replace(/<meta\s+property="og:image"[^>]*>/i, "");

assert(scripts.size > 0);
const entry = "galeria:espectral-approval";
const bundle = await rolldown({
	input: entry,
	plugins: [{
		name: "galeria-approval-entry",
		resolveId(id) {
			if (id === entry) return "\0" + id;
			if (scripts.has(id)) return resolve(dist, `.${id}`);
		},
		load(id) {
			if (id === "\0" + entry) return [...scripts].map(src => `import ${JSON.stringify(src)};`).join("\n");
		},
		transform(code) {
			// Vite's preload URLs are redundant once all modules are bundled into this document.
			if (code.includes("const __vite__mapDeps=")) return code.replace(/\b__vite__mapDeps\(\[(?:\d+(?:,\d+)*)?\]\)/g, "[]");
		},
	}],
});
const { output: modules } = await bundle.generate({ format: "es", codeSplitting: false });
await bundle.close();
assert.equal(modules.length, 1);
const [js] = modules;
// The graph may name this chunk itself when a dynamic import was inlined.
assert(js.type === "chunk" && !js.imports.length && js.dynamicImports.every(ref => ref === js.fileName)
	&& !(js.referencedFiles?.length) && !/\bimport\s*\(/.test(js.code),
	`O bloco JavaScript ainda possui dependências: ${JSON.stringify([js.imports, js.dynamicImports, js.referencedFiles])}`);
html = html.replace("</body>", () => `<script type="module">${js.code.replace(/<\/script/gi, "<\\/script")}</script></body>`);

const csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:; font-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'";
html = html.replace("<head>", `<head><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="robots" content="noindex, nofollow">`);
assert(!/<script\b[^>]*\ssrc\s*=/i.test(html) && !/<link\b[^>]*rel="stylesheet"/i.test(html));
assert(!/\b(?:src|poster|data-lightbox-src)="(?:https?:|\/)/i.test(html));

mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, html, "utf8");
console.log(`Prévia autônoma: ${output} (${Buffer.byteLength(html).toLocaleString("pt-BR")} bytes)`);
