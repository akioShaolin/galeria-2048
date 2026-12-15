import "./node-typescript.mjs";
import { createServer } from "node:http";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";
import { BadRequest, Conflict, createRepository, verifyRepository } from "./repository.mjs";
import { validateRelationPayload } from "./relationship-source.mjs";
import { createWorkbench } from "./editor/workbench.mjs";

const { archive,buildArchive } = await import("../src/data/archive.ts");
const { validateRelationships } = await import("../src/data/relationships.ts");
const { layoutCriteria, searchBounds, parseLayoutConfig, readLayoutSettings, DEFAULT_LAYOUT_CONFIG } = await import("../src/data/monsterHubLayoutConfig.ts");
const { hubGraphStyles } = await import("../src/data/monsterHubGraphStyle.ts");
const ROOT = fileURLToPath(new URL("../", import.meta.url));
const PORT = 4096;
const BODY_LIMIT = 192 * 1024;
let sourceBundle;
const TOKEN_HEADER = "x-monster-hub-token";
const MIME = { html: "text/html; charset=utf-8", css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8" };
const staticFiles = new Map([
	["/", [new URL("./desk.html", import.meta.url), MIME.html]],
	["/monster-hub/", [new URL("./index.html", import.meta.url), MIME.html]],
	["/section-accent.mjs", [new URL("../src/data/section-accent.mjs", import.meta.url), MIME.js]],
	["/neon.css", [new URL("../src/styles/neon-installation.css", import.meta.url), MIME.css]],
	["/tokens.css", [new URL("../src/styles/global.css", import.meta.url), MIME.css]],
	...["desk.css","desk.mjs","blocks.mjs","notebook.mjs","labs-ui.mjs","ui.mjs"].map(n=>["/"+n,[new URL("./"+n,import.meta.url),n.endsWith(".css")?MIME.css:MIME.js]]),
	["/styles.css", [new URL("./styles.css", import.meta.url), MIME.css]],
	["/app.mjs", [new URL("./app.mjs", import.meta.url), MIME.js]],
	["/cytoscape.js", [new URL("../node_modules/cytoscape/dist/cytoscape.min.js", import.meta.url), MIME.js]],
]);
const policies = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-src http://127.0.0.1:4196; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
const methods = new Map([["/api/state", "GET"], ["/api/simulate", "POST"], ["/api/review", "POST"], ["/api/save", "POST"]]);
for(const op of ["catalog","autonomous","open","inspect","draft","restore","snapshot","snapshots","snapshotOpen","discard","convert","cancel","formula","markdown","taxonomy","asset","review","apply"])methods.set("/api/editor/"+op,"POST");
const archiveNodes = () => archive.filter(({ url }) => url).map(({ id, title, type, url }) => ({ id, title, type, url }))
	.sort((a, b) => a.title.localeCompare(b.title, "pt-BR") || a.id.localeCompare(b.id, "pt-BR"));

const ensure = (condition, message) => { if (!condition) throw new BadRequest(message); };
const withKeys = (body, keys) => body && Object.getPrototypeOf(body) === Object.prototype &&
	Object.keys(body).length === keys.length && keys.every((key) => Object.hasOwn(body, key));

class TooLarge extends Error {}
async function readJson(request,limit=BODY_LIMIT) {
	ensure((request.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase() === "application/json", "Envie application/json.");
	const size = Number(request.headers["content-length"] ?? 0);
	if (size > limit) throw new TooLarge("A solicitação ultrapassa o limite de tamanho.");
	const body = [];
	let total = 0;
	let oversized = false;
	for await (const chunk of request.iterator({ destroyOnReturn: false })) {
		total += chunk.length;
		if (total <= limit) body.push(chunk);
		else {
			oversized = true;
			break;
		}
	}
	if (oversized) {
		request.resume();
		throw new TooLarge("A solicitação ultrapassa o limite de tamanho.");
	}
	try { return JSON.parse(Buffer.concat(body).toString("utf8")); }
	catch { throw new BadRequest("JSON inválido."); }
}

export function createStudioServer(repository, { workerTimeout = 45_000, workbench } = {}) {
	const token = randomBytes(32).toString("hex");
	const approved = new Map();
	let saving = false;
	let active;
	let previewCache;
	let catalogKey;
	async function refreshArchive(){
		if(!workbench)return;
		const fresh=buildArchive(await workbench("graphArchive",{})),signature=JSON.stringify(fresh);
		if(signature!==catalogKey){archive.splice(0,archive.length,...fresh);catalogKey=signature;previewCache=undefined;}
	}

	function runPreview(data) {
		if (active) active.cancel(new Conflict("Simulação substituída por uma mais recente."));
		return new Promise((resolve, reject) => {
			const worker = new Worker(new URL("./layout-worker.mjs", import.meta.url), { workerData: data, execArgv: ["--experimental-strip-types"] });
			const timer = setTimeout(() => cancel(new Conflict("A simulação excedeu o tempo limite. Reduza o orçamento de busca.")), workerTimeout);
			const job = { cancel };
			active = job;
			function finish(error, result) {
				clearTimeout(timer);
				if (active === job) active = undefined;
				if (error) reject(error);
				else resolve(result);
			}
			function cancel(error) {
				finish(error);
				void worker.terminate();
			}
			worker.once("message", ({ error, ...result }) => finish(error ? new BadRequest(error) : null, result));
			worker.once("error", () => finish(new Error("O processo de cálculo não pôde ser iniciado.")));
			worker.once("exit", (code) => { if (code) finish(new Error("O cálculo foi interrompido.")); });
		});
	}

	const server = createServer({ requestTimeout: 20_000, headersTimeout: 10_000 }, async (request, response) => {
		response.setHeader("Content-Security-Policy", policies);
		response.setHeader("X-Content-Type-Options", "nosniff");
		response.setHeader("X-Frame-Options", "DENY");
		response.setHeader("Referrer-Policy", "no-referrer");
		response.setHeader("Cross-Origin-Resource-Policy", "same-origin");
		response.setHeader("Cache-Control", "no-store");
		const json = (status, value) => {
			response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
			response.end(JSON.stringify(value));
		};
		const host = request.headers.host;
		const allowedHosts=["127.0.0.1","localhost"].map(h=>h+":"+server.address()?.port);
		const origin = "http://" + host;
		if (!allowedHosts.includes(host) || (request.headers.origin !== undefined && request.headers.origin !== origin) ||
			!["same-origin", "none", undefined].includes(request.headers["sec-fetch-site"])) {
			json(403, { error: "Host ou origem não permitidos." }); return;
		}
		const route = request.url;
		try {
			if (staticFiles.has(route) && request.method === "GET") {
				const [file, type] = staticFiles.get(route);
				response.writeHead(200, { "Content-Type": type });
				response.end(await readFile(file));
				return;
			}
			if(route==="/source-editor.mjs"&&request.method==="GET"){
				sourceBundle??=import("esbuild").then(({build})=>build({entryPoints:[fileURLToPath(new URL("./source-editor.mjs",import.meta.url))],bundle:true,format:"esm",minify:true,write:false})).then(r=>r.outputFiles[0].contents).catch(e=>{sourceBundle=null;throw e;});
				const code=await sourceBundle;response.writeHead(200,{"Content-Type":MIME.js});response.end(code);return;
			}
			if (!methods.has(route)) { json(404, { error: "Rota não encontrada." }); return; }
			if (request.method !== methods.get(route)) { json(405, { error: "Método não permitido." }); return; }
			if (route === "/api/state") {
				await refreshArchive();
				json(200, { ...await repository.state(), token, archive: archiveNodes(), criteria: layoutCriteria,
					defaults: DEFAULT_LAYOUT_CONFIG, bounds: searchBounds, graphStyles: hubGraphStyles });
				return;
			}
			const submitted = request.headers[TOKEN_HEADER];
			if (request.headers.origin !== origin || typeof submitted !== "string" || !/^[a-f0-9]{64}$/.test(submitted) ||
				!timingSafeEqual(Buffer.from(token), Buffer.from(submitted))) {
				json(403, { error: "Sessão local inválida. Reabra o Studio." }); return;
			}
			const editor=route.startsWith("/api/editor/");
			const data = await readJson(request,editor?(route.endsWith("/convert")?12_100_000:980_000):BODY_LIMIT);
			if(editor){
				ensure(workbench,"Editor indisponível nesta instância.");
				json(200,await workbench(route.slice("/api/editor/".length),data));return;
			}
			await refreshArchive();
			if (route === "/api/simulate") {
				ensure(withKeys(data, ["relations", "config"]), "Corpo da simulação inválido.");
				const disk = await repository.state();
				const proposal = { relations: validateRelationPayload(data.relations, validateRelationships, disk.relations), config: parseLayoutConfig(data.config) };
				const key = JSON.stringify(disk.versions);
				const result = await runPreview({ disk, proposal, cached: previewCache?.key === key ? previewCache.result : undefined });
				previewCache = { key, result: result.baseline };
				json(200, { ...result, configs: { disk: disk.config, proposal: proposal.config }, versions: disk.versions });
			} else if (route === "/api/review") {
				ensure(withKeys(data, ["resource", "version", "draft"]) && ["relations", "config"].includes(data.resource) &&
					typeof data.version === "string" && /^[a-f0-9]{64}$/.test(data.version), "Revisão inválida ou arquivo não autorizado.");
				const plan = await repository.review(data.resource, data.version, data.draft);
				const ticket = plan.diff ? randomBytes(24).toString("hex") : null;
				approved.delete(data.resource);
				if (ticket) approved.set(data.resource, { plan, ticket, expires: Date.now() + 120_000 });
				json(200, { ticket, file: plan.name, diff: plan.diff, resource: data.resource });
			} else {
				ensure(withKeys(data, ["resource", "ticket", "confirmed"]) && ["relations", "config"].includes(data.resource) &&
					typeof data.ticket === "string" && data.confirmed === true, "Confirme explicitamente a revisão antes de salvar.");
				if (saving) throw new Conflict("Já existe um salvamento em andamento.");
				const entry = approved.get(data.resource);
				if (!entry || entry.ticket !== data.ticket || entry.expires <= Date.now()) throw new Conflict("A revisão expirou ou mudou. Gere um novo diff.");
				approved.delete(data.resource);
				saving = true;
				try {
					await repository.save(entry.plan);
					previewCache = undefined;
					json(200, await repository.state());
				} finally { saving = false; }
			}
		} catch (error) {
			if (response.destroyed || response.writableEnded) return;
			if (response.headersSent) { response.end(); return; }
			const status = error instanceof TooLarge ? 413 : error instanceof Conflict ? 409
				: error instanceof BadRequest || !error.code ? 400 : 500;
			json(status, { error: status === 500 ? "Não foi possível acessar os arquivos locais com segurança." : error.message });
		}
	});
	server.on("close", () => active?.cancel(new Conflict("O servidor local foi encerrado.")));
	return server;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
	const root = await verifyRepository(ROOT);
	const repository = await createRepository({ root, validateRelationships, parseLayoutConfig, readLayoutSettings });
	await repository.state();
	const server = createStudioServer(repository,{workbench:await createWorkbench(root)});
	server.on("error", (error) => {
		console.error(`Não foi possível iniciar o Studio em 127.0.0.1:${PORT}:`, error.code ?? error.message);
		process.exitCode = 1;
	});
	server.listen(PORT, "127.0.0.1", () => console.log("Studio -4096 — http://localhost:4096/ (somente local)"));
}
