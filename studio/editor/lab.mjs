import sharp from "sharp";
import { STLLoader } from "three/addons/loaders/STLLoader.js";
import { createHash } from "node:crypto";
import { check } from "./content.mjs";

export async function webp(input, o = {}) {
	const info = await sharp(input, { limitInputPixels: 24000000 }).metadata();
	check(
		["jpeg", "png", "webp"].includes(info.format) && (info.pages ?? 1) === 1,
		"Use uma imagem JPEG, PNG ou WebP estática.",
	);
	const max = Number(o.width ?? 1600),
		quality = Number(o.quality ?? 85),
		angle = Number(o.rotate ?? 0);
	check(
		Number.isInteger(max) &&
			max >= 32 &&
			max <= 4096 &&
			Number.isInteger(quality) &&
			quality >= 1 &&
			quality <= 100 &&
			[0, 90, 180, 270].includes(angle),
		"Opções de imagem inválidas.",
	);
	let pipeline = sharp(await sharp(input).autoOrient().png().toBuffer(), { limitInputPixels: 24000000 });
	if (angle) pipeline = sharp(await pipeline.rotate(angle).png().toBuffer(), { limitInputPixels: 24000000 });
	if (o.crop) {
		const [left, top, width, height] = o.crop;
		check(
			[left, top, width, height].every(Number.isInteger) && left >= 0 && top >= 0 && width > 0 && height > 0,
			"Recorte inválido.",
		);
		pipeline = pipeline.extract({ left, top, width, height });
	}
	if (o.redact) {
		const [left, top, width, height] = o.redact;
		check(
			[left, top, width, height].every(Number.isInteger) &&
				left >= 0 &&
				top >= 0 &&
				width > 0 &&
				height > 0 &&
				width * height <= 24000000,
			"Área de ocultação inválida.",
		);
		const clipped = await pipeline.png().toBuffer({ resolveWithObject: true });
		check(
			left + width <= clipped.info.width && top + height <= clipped.info.height,
			"A tarja sai da imagem.",
		);
		const overlay = await sharp({ create: { width, height, channels: 3, background: "#101010" } })
			.png()
			.toBuffer();
		pipeline = sharp(
			await sharp(clipped.data)
				.composite([{ input: overlay, left, top }])
				.png()
				.toBuffer(),
		);
	}
	return pipeline
		.resize({ width: max, height: max, fit: "inside", withoutEnlargement: true })
		.webp({ quality, lossless: o.lossless === true })
		.toBuffer();
}
export function validateGlb(data) {
	check(
		data.length >= 32 &&
			data.toString("ascii", 0, 4) === "glTF" &&
			data.readUInt32LE(4) === 2 &&
			data.readUInt32LE(8) === data.length,
		"GLB 2.0 inválido.",
	);
	const len = data.readUInt32LE(12);
	check(
		len > 0 && len % 4 === 0 && len <= data.length - 20 && data.toString("ascii", 16, 20) === "JSON",
		"Bloco de descrição GLB inválido.",
	);
	const model = JSON.parse(data.toString("utf8", 20, 20 + len));
	check(
		model.asset?.version === "2.0" &&
			model.meshes?.length &&
			![...(model.buffers ?? []), ...(model.images ?? [])].some((x) => "uri" in x),
		"Use um GLB autocontido com geometria.",
	);
	check(
		28 + len <= data.length &&
			data.readUInt32LE(20 + len) === data.length - 28 - len &&
			data.readUInt32LE(24 + len) === 0x004e4942,
		"Bloco binário GLB incompleto.",
	);
	return model;
}
export function stl(input, unit) {
	const scale = { mm: 0.001, cm: 0.01, m: 1, in: 0.0254 }[unit];
	check(typeof scale === "number", "Informe a unidade do STL.");
	const binary = input.length >= 84 && 84 + 50 * input.readUInt32LE(80) === input.length;
	check(
		binary ||
			(/^\s*solid\b/.test(input.toString("ascii", 0, 80)) &&
				/\bendsolid\b/.test(input.toString("ascii", -200))),
		"STL incompleto ou inválido.",
	);
	const mesh = new STLLoader().parse(
		input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength),
	);
	const positions = mesh.getAttribute("position"),
		normals = mesh.getAttribute("normal");
	check(
		positions?.count > 0 &&
			positions.count <= 1500000 &&
			positions.count % 3 === 0 &&
			normals?.count === positions.count,
		"Malha inválida ou grande demais.",
	);
	const min = [Infinity, Infinity, Infinity],
		max = [-Infinity, -Infinity, -Infinity];
	const size = positions.count * 12,
		bin = Buffer.alloc(size * 2);
	for (let i = 0; i < positions.count; i++) {
		const normal = [normals.getX(i), normals.getY(i), normals.getZ(i)],
			norm = Math.hypot(...normal);
		check(Number.isFinite(norm) && norm > 0, "Normal inválida; a malha não foi reparada.");
		for (let k = 0; k < 3; k++) {
			const v = Math.fround(positions.array[i * 3 + k] * scale);
			check(Number.isFinite(v), "Coordenada inválida.");
			min[k] = Math.min(min[k], v);
			max[k] = Math.max(max[k], v);
			bin.writeFloatLE(v, i * 12 + k * 4);
			bin.writeFloatLE(normal[k] / norm, size + i * 12 + k * 4);
		}
	}
	const provenance = {
		converter: "studio-stl/1",
		unit,
		scale,
		sha256: createHash("sha256").update(input).digest("hex"),
		triangles: positions.count / 3,
		min,
		max,
	};
	const json = {
		asset: { version: "2.0", generator: "Studio -4096" },
		extras: provenance,
		scene: 0,
		scenes: [{ nodes: [0] }],
		nodes: [{ mesh: 0 }],
		meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 } }] }],
		buffers: [{ byteLength: bin.length }],
		bufferViews: [0, 1].map((i) => ({ buffer: 0, byteOffset: i * size, byteLength: size, target: 34962 })),
		accessors: [
			{ bufferView: 0, componentType: 5126, count: positions.count, type: "VEC3", min, max },
			{ bufferView: 1, componentType: 5126, count: positions.count, type: "VEC3" },
		],
	};
	const encoded = Buffer.from(JSON.stringify(json)),
		n = Math.ceil(encoded.length / 4) * 4,
		out = Buffer.alloc(28 + n + bin.length, 32);
	out.write("glTF");
	out.writeUInt32LE(2, 4);
	out.writeUInt32LE(out.length, 8);
	out.writeUInt32LE(n, 12);
	out.write("JSON", 16);
	encoded.copy(out, 20);
	out.writeUInt32LE(bin.length, 20 + n);
	out.writeUInt32LE(0x004e4942, 24 + n);
	bin.copy(out, 28 + n);
	return { out, provenance };
}
