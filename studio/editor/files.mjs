import path from "node:path";
import { lstat, realpath, open, mkdir, rename, readFile, unlink, link } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { BadRequest, Conflict, hash } from "../repository.mjs";

// Only server-produced relative names reach this layer. Check every ancestor even on Windows.
export async function locate(root, name, { parents = false } = {}) {
	const parts = name.split("/");
	if (
		parts.some(
			(p) =>
				!/^[a-zA-Z0-9._-]+$/.test(p) || /^\.+$|[. ]$|^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p),
		)
	)
		throw new BadRequest("Caminho não permitido.");
	let target = root;
	for (const [i, part] of parts.entries()) {
		target = path.join(target, part);
		const last = i === parts.length - 1;
		let st = await lstat(target).catch((e) => {
			if (e.code !== "ENOENT") throw e;
		});
		if (!st && !last && parents) {
			await mkdir(target).catch((e) => {
				if (e.code !== "EEXIST") throw e;
			});
			st = await lstat(target);
		}
		if (!st && (last || !parents)) return path.join(target, ...parts.slice(i + 1));
		if (
			!st ||
			st.isSymbolicLink() ||
			path.relative(target, await realpath(target)) !== "" ||
			(last ? !st.isFile() || st.nlink !== 1 : !st.isDirectory())
		)
			throw new BadRequest("Arquivo ou diretório inseguro.");
	}
	return target;
}
export async function bytes(root, name) {
	return readFile(await locate(root, name)).catch((e) => {
		if (e.code === "ENOENT") return null;
		throw e;
	});
}
export const version = (data) => (data == null ? null : hash(data));
export async function replace(root, name, before, after, parents = false) {
	const target = await locate(root, name, { parents });
	const check = async () => {
		if (version(await bytes(root, name)) !== before) throw new Conflict("Alterado fora do editor: " + name);
	};
	await check();
	if (after === null) {
		await unlink(target);
		return;
	}
	const tmp = path.join(path.dirname(target), ".studio-tmp-" + randomUUID());
	const h = await open(tmp, "wx", 0o600);
	try {
		try {
			await h.writeFile(after);
			await h.sync();
		} finally {
			await h.close();
		}
		await check();
		if (before === null)
			await link(tmp, target); // No replacement if another process created the file.
		else await rename(tmp, target);
	} finally {
		await unlink(tmp).catch((e) => {
			if (e.code !== "ENOENT") throw e;
		});
	}
}
const journal = ".studio-local/transaction.json";
const allowed = (name) =>
	/^(?:src\/pages\/(?:projetos|artigos|oficina)\/[a-z0-9-]+\.astro|src\/data\/(?:articles|projects|workshop|areas|glossary)\.ts|public\/(?:models\/[a-z0-9-]+\/[a-z0-9-]+\.glb|images\/[a-z0-9-]+\/[a-z0-9-]+\.webp))$/.test(
		name,
	);
export async function recover(root) {
	const saved = await bytes(root, journal);
	if (!saved) return;
	const plan = JSON.parse(saved);
	if (!Array.isArray(plan) || !plan.every((c) => allowed(c.name) && /^[a-f0-9]{64}$/.test(c.next)))
		throw new BadRequest("Diário não reconhecido. Nenhum arquivo foi restaurado.");
	for (const entry of [...plan].reverse()) {
		const now = version(await bytes(root, entry.name));
		const old = entry.original === null ? null : Buffer.from(entry.original, "base64");
		if (now === version(old)) continue;
		if (now !== entry.next)
			throw new Conflict(
				"Recuperação suspensa: preserve a edição externa em " + entry.name + " e confira o diário local.",
			);
		await replace(root, entry.name, now, old);
	}
	await replace(root, journal, version(saved), null);
}
export async function transact(root, changes) {
	if (!changes.every((c) => allowed(c.name)) || new Set(changes.map((c) => c.name)).size !== changes.length)
		throw new BadRequest("Transação contém destino não autorizado ou duplicado.");
	// Establish the private folder before reading its journal.
	await locate(root, journal, { parents: true });
	if (await bytes(root, journal))
		throw new Conflict("Há uma transação interrompida; recupere-a antes de continuar.");
	const records = [];
	for (const c of changes) {
		await locate(root, c.name, { parents: true });
		const old = await bytes(root, c.name);
		if (version(old) !== c.base) throw new Conflict("Revisão desatualizada: " + c.name);
		records.push({ name: c.name, original: old?.toString("base64") ?? null, next: version(c.after) });
	}
	const log = Buffer.from(JSON.stringify(records));
	await replace(root, journal, null, log);
	try {
		for (const c of changes) await replace(root, c.name, c.base, c.after);
		for (const c of changes)
			if (version(await bytes(root, c.name)) !== version(c.after))
				throw new Conflict("Verificação falhou em " + c.name);
	} catch (error) {
		await recover(root);
		throw error;
	}
	await replace(root, journal, version(log), null);
}
