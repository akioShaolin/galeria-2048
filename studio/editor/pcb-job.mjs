import { spawn } from "node:child_process";
import path from "node:path";
import { BadRequest } from "../repository.mjs";
export function pcbJob(root, data, options) {
	const py = path.join(
		root,
		".studio-local/conversores",
		process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
	);
	const child = spawn(py, ["-I", path.join(root, "studio/converters/pcb.py")], {
		cwd: root,
		windowsHide: true,
		stdio: ["pipe", "pipe", "ignore"],
	});
	const result = new Promise((ok, no) => {
		let length = 0;
		const chunks = [];
		child.on("error", () =>
			no(new BadRequest("Conversor PCB indisponível. Instale o ambiente descrito no guia.")),
		);
		child.stdin.on("error", () => {});
		child.stdout.on("data", (c) => {
			length += c.length;
			if (length > 34_000_000) child.kill();
			else chunks.push(c);
		});
		let timedOut = false;
		const deadline = setTimeout(() => {
			timedOut = true;
			child.kill();
		}, 180000);
		child.once("close", (code) => {
			clearTimeout(deadline);
			try {
				if (timedOut) throw Error("A conversão de PCB excedeu três minutos.");
				if (code !== 0) throw Error("Conversão PCB interrompida ou dependência ausente.");
				const msg = JSON.parse(Buffer.concat(chunks).toString());
				if (msg.error) throw Error(msg.error);
				ok({ out: Buffer.from(msg.data, "base64"), provenance: msg.provenance });
			} catch (e) {
				no(new BadRequest(e.message));
			}
		});
		child.stdin.end(JSON.stringify({ data, options }));
	});
	return { result, cancel: () => child.kill() };
}
