// Uses an installed Chromium. No public archive writes; the test draft lives in a temporary fixture.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, access, cp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createStudioServer } from "../studio/server.mjs";
import { createWorkbench } from "../studio/editor/workbench.mjs";
import sharp from "sharp";
const temp = await mkdtemp(path.join(os.tmpdir(), "studio-browser-"));
for (const p of [
	"src/pages/projetos",
	"src/pages/artigos",
	"src/pages/oficina",
	"public/images",
	"public/models",
])
	await mkdir(path.join(temp, p), { recursive: true });
await cp("src/data", path.join(temp, "src/data"), { recursive: true });
execFileSync("git", ["init", "--quiet"], { cwd: temp, windowsHide: true });
await sharp({ create: { width: 2, height: 2, channels: 3, background: "#334455" } })
	.png()
	.toFile(path.join(temp, "public/images/teste.png"));
const workbench = await createWorkbench(temp);
const server = createStudioServer({ state: async () => ({}) }, { workbench });
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
let browser;
try {
	const options = [
		process.env.STUDIO_CHROMIUM,
		"C:/Program Files/Google/Chrome/Application/chrome.exe",
		"/usr/bin/chromium",
		"/usr/bin/google-chrome",
	].filter(Boolean);
	let exe;
	for (const x of options) {
		try {
			await access(x);
			exe = x;
			break;
		} catch {}
	}
	if (!exe) throw Error("Indique o caminho de um Chromium instalado em STUDIO_CHROMIUM.");
	browser = await chromium.launch({ executablePath: exe, headless: true });
	const page = await browser.newPage();
	const errors = [];
	page.on("pageerror", (e) => errors.push(e.message));
	const url = "http://localhost:" + server.address().port;
	const state = await (await fetch(url + "/api/state")).json();
	for (const opts of [
		{ origin: "http://127.0.0.1:" + server.address().port, key: state.token },
		{ origin: url, key: "invalid" },
		{ origin: "null", key: state.token },
	]) {
		assert.equal(
			(
				await fetch(url + "/api/editor/catalog", {
					method: "POST",
					headers: {
						"content-type": "application/json",
						origin: opts.origin,
						"x-monster-hub-token": opts.key,
					},
					body: "{}",
				})
			).status,
			403,
		);
	}
	for (const width of [375, 768, 1024, 1600]) {
		await page.setViewportSize({ width, height: 900 });
		await page.goto(url);
		await page.getByRole("heading", { name: "Bancada editorial" }).waitFor();
		assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), width + " px");
		assert.equal(await page.locator(".sign").count(), 2);
	}
	const sign = page.locator(".sign.compact");
	await sign.focus();
	await page.keyboard.press("Enter");
	await page.emulateMedia({ reducedMotion: "reduce" });
	assert.equal(
		await sign
			.locator("b")
			.first()
			.evaluate((x) => getComputedStyle(x).animationName),
		"none",
	);
	assert.deepEqual(await sign.locator("b").evaluateAll((xs) => xs.map((x) => getComputedStyle(x).color)), [
		"rgb(255, 255, 255)",
		"rgb(255, 255, 255)",
		"rgb(255, 138, 0)",
		"rgb(0, 217, 255)",
		"rgb(124, 255, 0)",
		"rgb(169, 92, 255)",
	]);
	await page.getByText("Novo conteúdo", { exact: true }).click();
	await page.getByLabel(/Identificador estável/).fill("teste-local");
	await page.getByRole("button", { name: "Criar rascunho" }).click();
	const source = page.getByLabel("Código Astro da página");
	await source.waitFor();
	const before = await source.inputValue();
	await source.fill(
		before.replace("<!-- Insira as seções aqui. -->", "<section><p>Teste de edição.</p></section>"),
	);
	await page.getByRole("button", { name: "Editar trechos visualmente" }).click();
	await page.getByRole("heading", { name: "Estrutura e texto reconhecidos" }).waitFor();
	await page.getByRole("button", { name: "Salvar rascunho", exact: true }).click();
	await page.getByRole("link", { name: "Visão geral" }).click();
	await page.getByRole("button", { name: "teste-local", exact: true }).click();
	assert((await source.inputValue()).includes("Teste de edição."));
	await page.getByRole("button", { name: "Editor de código", exact: true }).click();
	await page.locator(".cm-editor").waitFor();
	await page.getByRole("button", { name: "Voltar à página", exact: true }).click();
	await page.getByText("Cabeçalho, cartão e cadastro canônico", { exact: true }).click();
	await page.getByLabel("Título", { exact: true }).fill("Teste local");
	await page.getByLabel("Descrição curta").fill("Fixture do navegador.");
	await page.getByLabel("Imagem de capa").selectOption("/images/teste.png");
	await page.getByText(/Cor dos rótulos: PROGRAMAÇÃO · cor padrão/).waitFor();
	await page.getByLabel("ÁUDIO", { exact: true }).check();
	await page.getByText(/Cor dos rótulos: ÁUDIO · primeira área/).waitFor();
	const generate = page.getByRole("button", { name: "Gerar página autônoma" });
	await generate.click();
	await page.locator("#notice").filter({ hasText: "Compile primeiro" }).waitFor();
	const sample = await workbench("open", { kind: "projetos", id: "teste-local" });
	const build = "previa-abc123",
		route = sample.meta.path,
		src = path.join(temp, ".studio-local/previews", build, "dist/projetos/teste-local");
	await mkdir(src, { recursive: true });
	await writeFile(path.join(src, "index.html"), "<h1>Teste local</h1>");
	await mkdir(path.join(temp, ".studio-local/compiled"), { recursive: true });
	await writeFile(
		path.join(temp, ".studio-local/compiled/projetos-teste-local.json"),
		JSON.stringify({ build, route, revision: sample.revision }),
	);
	await generate.click();
	await page.getByText(/HTML único: abra/).waitFor();
	await access(path.join(temp, ".studio-local/validacoes"));
	await page.getByRole("link", { name: "Revisar mudanças" }).click();
	await page.getByText(/Li o diff/).click();
	await page.getByRole("button", { name: "Aplicar mudanças locais" }).click();
	await page.getByRole("heading", { name: "Alterações aplicadas" }).waitFor();
	await access(path.join(temp, "src/pages/projetos/teste-local.astro"));
	assert.deepEqual(errors, []);
	console.log(
		"Studio: 375, 768, 1024 e 1600 px; cores, foco, movimento reduzido, rascunho, CodeMirror, revisão e aplicação na fixture: OK.",
	);
} finally {
	if (browser) await browser.close();
	await new Promise((ok) => server.close(ok));
}
