import { fileURLToPath } from "node:url";
import { Socket } from "node:net";
import { verifyRepository } from "./repository.mjs";
import { recover } from "./editor/files.mjs";
if (process.argv[2] !== "--confirmar")
	throw Error("Encerre o Studio, preserve o diário e use npm run studio:recuperar -- --confirmar.");
await new Promise((ok, no) => {
	const s = new Socket();
	s.once("error", (e) => (e.code === "ECONNREFUSED" ? ok() : no(e)));
	s.connect(4096, "127.0.0.1", () => {
		s.destroy();
		no(Error("Encerre o Studio antes da recuperação."));
	});
});
await recover(await verifyRepository(fileURLToPath(new URL("../", import.meta.url))));
console.log("Recuperação concluída; confira o diff local.");
