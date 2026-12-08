import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { lstat, open, readFile, realpath, rename, unlink } from "node:fs/promises";
import path from "node:path";
import { readRelationshipSource, editRelationshipSource, previewRelationDiff, validateRelationPayload } from "./relationship-source.mjs";

const files = Object.freeze({
	relations: "src/data/relationships.ts",
	config: "src/data/monsterHubLayoutSettings.json",
});
export const hash = (text) => createHash("sha256").update(text).digest("hex");
export class Conflict extends Error {}
export class BadRequest extends Error {}

export async function verifyRepository(root) {
	const canonical = await realpath(root);
	const run = (args) => execFileSync("git", args, { cwd: canonical, encoding: "utf8", windowsHide: true }).trim();
	const gitRoot = await realpath(run(["rev-parse", "--show-toplevel"]));
	const gitRemote = run(["remote", "get-url", "origin"]);
	if (path.relative(canonical, gitRoot) || !/^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)akioShaolin\/galeria-2048(?:\.git)?\/?$/i.test(gitRemote)) {
		throw new Error("O Studio só pode rodar na raiz do repositório akioShaolin/galeria-2048.");
	}
	return canonical;
}

export async function createRepository({ root, validateRelationships, parseLayoutConfig, readLayoutSettings, replaceFile = rename }) {
	const canonical = await realpath(root);
	const samePath = (a, b) => path.relative(a, b) === "";
	const locate = async (resource) => {
		if (!Object.hasOwn(files, resource)) throw new BadRequest("Arquivo não autorizado.");
		if (!samePath(canonical, await realpath(canonical))) throw new Error("A raiz do repositório mudou.");
		const parts = files[resource].split("/");
		let location = canonical;
		for (const [i, part] of parts.entries()) {
			location = path.join(location, part);
			const stat = await lstat(location);
			if (stat.isSymbolicLink() || !samePath(location, await realpath(location)) ||
				(i === parts.length - 1 ? !stat.isFile() || stat.nlink !== 1 : !stat.isDirectory())) {
				throw new Error("Caminho inesperado no repositório; nenhuma alteração foi salva.");
			}
		}
		return location;
	};
	const read = async (resource) => {
		const location = await locate(resource);
		const bytes = await readFile(location);
		const value = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
		return { location, value, version: hash(bytes) };
	};
	const state = async () => {
		const [relations, config] = await Promise.all([read("relations"), read("config")]);
		const rows = readRelationshipSource(relations.value).rows;
		validateRelationships(rows);
		return {
			relations: rows,
			config: readLayoutSettings(JSON.parse(config.value)),
			versions: { relations: relations.version, config: config.version },
		};
	};
	const review = async (resource, version, proposed) => {
		const before = await read(resource);
		if (version !== before.version) throw new Conflict("O arquivo mudou fora do Studio. Recarregue do disco antes de salvar.");
		if (resource === "relations") {
			const rows = readRelationshipSource(before.value).rows;
			const wanted = validateRelationPayload(proposed, validateRelationships, rows);
			const diff = previewRelationDiff(rows, wanted);
			const after = editRelationshipSource(before.value, wanted);
			validateRelationships(readRelationshipSource(after).rows);
			return { resource, version, name: files[resource], diff, after };
		}
		const original = readLayoutSettings(JSON.parse(before.value));
		const wanted = parseLayoutConfig(proposed);
		const beforeJson = JSON.stringify(original, null, "\t");
		const afterJson = JSON.stringify(wanted, null, "\t");
		const eol = before.value.includes("\r\n") ? "\r\n" : "\n";
		const changes = [];
		for (const key of ["mode", "order", "weights", "search"]) if (JSON.stringify(wanted[key]) !== JSON.stringify(original[key])) {
			changes.push("- " + key + ": " + JSON.stringify(original[key]), "+ " + key + ": " + JSON.stringify(wanted[key]));
		}
		return {
			resource, version, name: files[resource],
			diff: changes.join("\n"), after: beforeJson === afterJson ? before.value : afterJson.replace(/\n/g, eol) + eol,
		};
	};
	const save = async (plan) => {
		// The caller only supplies an internally prepared, explicitly approved plan.
		const { resource, version, after } = plan;
		const target = await read(resource);
		if (target.version !== version) throw new Conflict("O arquivo mudou depois da revisão. Recarregue antes de salvar.");
		if (resource === "relations") validateRelationships(readRelationshipSource(after).rows);
		else parseLayoutConfig(JSON.parse(after));
		const stat = await lstat(target.location);
		const temp = path.join(path.dirname(target.location), ".studio-" + randomBytes(16).toString("hex") + ".tmp");
		let created = false;
		try {
			const handle = await open(temp, "wx", stat.mode);
			created = true;
			try { await handle.writeFile(after, "utf8"); await handle.sync(); }
			finally { await handle.close(); }
			const latest = await read(resource);
			if (latest.version !== version || !samePath(latest.location, target.location)) {
				throw new Conflict("O arquivo mudou durante o salvamento. Nenhuma alteração foi aplicada.");
			}
			await replaceFile(temp, target.location);
			created = false;
			const result = await read(resource);
			if (result.version !== hash(after)) throw new Conflict("O arquivo foi alterado depois da gravação. Recarregue o Studio.");
			return result.version;
		} finally {
			if (created) await unlink(temp);
		}
	};
	return { state, review, save };
}
