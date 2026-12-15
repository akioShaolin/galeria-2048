import { parentPort, workerData } from "node:worker_threads";
import { webp, stl, validateGlb } from "./lab.mjs";
try {
	const { format, options } = workerData,
		data = Buffer.from(workerData.input);
	let out, provenance;
	if (format === "webp") out = await webp(data, options);
	else if (format === "stl") ({ out, provenance } = stl(data, options.unit));
	else {
		validateGlb(data);
		out = data;
	}
	parentPort.postMessage({ out, provenance });
} catch (e) {
	parentPort.postMessage({ error: e.message });
}
