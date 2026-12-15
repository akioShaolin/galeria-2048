// Teste o build real. WebKit no desktop não equivale ao Safari em um iPhone.
import assert from "node:assert/strict";
import { access, cp, mkdir, mkdtemp, realpath } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { chromium, webkit } from "playwright-core";
import { createStudioServer } from "../studio/server.mjs";
import { exportValidation } from "../studio/editor/autonomous.mjs";
const output = await realpath(await mkdtemp(path.join(tmpdir(), "studio-letreiros-")));
const site = "http://galeria.test",
	standalone = "http://validacao.test",
	route = "/projetos/serial-saver/";
const src = path.join(output, ".studio-local/previews/previa-abc123/dist");
for (const part of ["_astro", "images/serial-saver", route.slice(1, -1), "favicon.ico", "favicon.svg"]) {
	await mkdir(path.dirname(path.join(src, part)), { recursive: true });
	await cp(path.join("dist", part), path.join(src, part), { recursive: true });
}
const exported = await exportValidation(output, "previa-abc123", route);
const studio = createStudioServer(
	{ state: async () => ({}) },
	{
		workbench: async (operation) =>
			operation === "graphArchive"
				? { projects: [], articles: [], workshop: [] }
				: { items: [], drafts: [], missing: [], status: "", branch: "teste", areas: [] },
	},
);
await new Promise((resolve) => studio.listen(0, "127.0.0.1", resolve));
async function serve(route, dir) {
	const u = new URL(route.request().url()),
		p = decodeURIComponent(u.pathname).slice(1) + (u.pathname.endsWith("/") ? "index.html" : "");
	assert(!p.includes(".."));
	await route.fulfill({ path: path.join(dir, p) });
}
try {
	for (const engine of process.argv.slice(2).length ? process.argv.slice(2) : ["chromium", "webkit"]) {
		let exe;
		if (engine === "chromium") {
			for (const p of [
				process.env.STUDIO_CHROMIUM,
				"C:/Program Files/Google/Chrome/Application/chrome.exe",
				"/usr/bin/chromium",
			].filter(Boolean)) {
				try {
					await access(p);
					exe = p;
					break;
				} catch {}
			}
		}
		const browser = await (engine === "webkit" ? webkit : chromium).launch({
			headless: true,
			executablePath: exe,
		});
		try {
			const page = await browser.newPage({ reducedMotion: "reduce" });
			await page.route(site + "/**", (r) => serve(r, "dist"));
			await page.route(standalone + "/**", (r) => serve(r, exported.folder));
			for (const width of [375, 768, 1024, 1600]) {
				await page.setViewportSize({ width, height: 900 });
				for (const [name, url] of [
					["galeria", site + "/"],
					["studio", "http://localhost:" + studio.address().port + "/"],
				]) {
					await page.goto(url);
					if (name === "studio") {
						await page.getByRole("heading", { name: "Bancada editorial" }).waitFor();
						assert.equal(await page.locator(".neon-rails").count(), 2);
					}
					const face = page.locator(".neon-rails").last().locator(".neon-tube").first();
					await face.waitFor();
					const look = await face.evaluate((e) => {
						const c = getComputedStyle(e),
							rail = getComputedStyle(e.closest(".neon-rails"), "::before");
						return [
							c.fontFamily,
							c.fontWeight,
							c.webkitTextFillColor,
							c.webkitTextStrokeWidth,
							c.textShadow,
							rail.height,
							c.animationName,
						];
					});
					assert.match(look[0], /Arial/);
					assert.equal(look[1], "300");
					assert.equal(look[2], "rgb(17, 22, 24)");
					assert(parseFloat(look[3]) >= 1);
					assert.notEqual(look[4], "none");
					assert(parseFloat(look[5]) >= 1);
					assert.equal(look[6], "none");
					if (width === 375 || width === 1600)
						await page
							.locator(".neon-rails")
							.last()
							.screenshot({ path: path.join(output, engine + "-" + name + "-" + width + ".png") });
				}
			}
			for (const [url, selector, color] of [
				["/oficina/a-pa-em-220v/", ".section-label", "rgb(255, 32, 199)"],
				["/projetos/horwin-qbd1-can/", ".section-label", "rgb(56, 230, 176)"],
				[route, ".signal", "rgb(0, 217, 255)"],
			]) {
				await page.goto(site + url);
				assert.equal(
					await page
						.locator(selector)
						.first()
						.evaluate((e) => getComputedStyle(e).color),
					color,
				);
			}
			await page.goto(standalone + "/");
			await page.waitForURL(standalone + route);
			const image = page.locator("[data-lightbox-src]").first();
			await image.click();
			assert((await page.locator("dialog[open]").count()) > 0);
			console.log(
				engine +
					": letreiros e trilhos em 4 larguras, 3 cores editoriais e lightbox da cópia autônoma de Serial Saver OK.",
			);
		} finally {
			await browser.close();
		}
	}
	console.log("Capturas e cópia privada: " + output);
} finally {
	await new Promise((ok) => studio.close(ok));
}
