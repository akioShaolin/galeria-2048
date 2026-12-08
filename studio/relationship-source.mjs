import { parse } from "@babel/parser";

const fields = ["id", "source", "target", "kind", "subtype", "label", "description"];
const required = fields.slice(0, 4);
const kinds = new Set(["parentesco", "influencia", "paralelo"]);
const idPattern = /^[\p{L}\p{N}][\p{L}\p{N}_.-]{0,127}$/u;
const eolOf = (text) => text.includes("\r\n") ? "\r\n" : "\n";
const own = (object, key) => Object.hasOwn(object, key);
const fail = (message) => { throw new Error(message); };

export function validateRelationPayload(value, validate, previous = []) {
	if (!Array.isArray(value) || value.length > 350) fail("Envie uma lista de até 350 relações.");
	const known = new Map(previous.map((row) => [row.id, row]));
	const rows = value.map((input) => {
		if (!input || Object.getPrototypeOf(input) !== Object.prototype ||
			Object.keys(input).some((key) => !fields.includes(key)) || required.some((key) => !own(input, key))) {
			fail("Campos inválidos no cadastro de relações.");
		}
		const row = {};
		for (const key of fields) {
			if (!own(input, key)) continue;
			const cap = key === "description" ? 4000 : 128;
			const text = input[key];
			if (typeof text !== "string" || !text.trim() || text.length > cap || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(text)) {
				fail("Valor ausente ou inválido no campo " + key + ".");
			}
			row[key] = text;
		}
		if (!idPattern.test(row.id) || !idPattern.test(row.source) || !idPattern.test(row.target) || !kinds.has(row.kind)) {
			fail("ID, origem, destino ou tipo inválido em " + row.id + ".");
		}
		if (!row.description && !same(row, known.get(row.id))) fail("Descreva a justificativa histórica de " + row.id + ".");
		return row;
	});
	validate(rows);
	return rows;
}

const same = (a, b) => fields.every((key) => a?.[key] === b?.[key]);
const literal = (text) => JSON.stringify(text).replace(/[\u2028\u2029]/g, (ch) => "\\u" + ch.charCodeAt(0).toString(16));

export function readRelationshipSource(source) {
	const program = parse(source, { sourceType: "module", plugins: ["typescript"], tokens: true });
	const declarations = program.program.body.flatMap((item) =>
		item.type === "ExportNamedDeclaration" && item.declaration?.type === "VariableDeclaration"
			? item.declaration.declarations : []);
	const init = declarations.find(({ id }) => id.type === "Identifier" && id.name === "relationships")?.init;
	if (init?.type !== "ArrayExpression") fail("Não encontrei o array literal exportado relationships.");
	const nodes = init.elements.map((node) => {
		if (node?.type !== "ObjectExpression") fail("O Studio só edita objetos literais no cadastro de relações.");
		const row = {};
		const properties = new Map();
		for (const property of node.properties) {
			if (property.type !== "ObjectProperty" || property.computed || property.value.type !== "StringLiteral") {
				fail("Encontrada uma relação fora do formato literal editável.");
			}
			const key = property.key.name ?? property.key.value;
			if (!fields.includes(key) || own(row, key)) fail("Campo não reconhecido ou duplicado: " + key);
			row[key] = property.value.value;
			properties.set(key, property);
		}
		return { row, node, properties };
	});
	return { init, nodes, rows: nodes.map(({ row }) => row), tokens: program.tokens };
}

export function editRelationshipSource(source, wanted) {
	const { init, rows, nodes, tokens } = readRelationshipSource(source);
	const eol = eolOf(source);
	const desired = new Map(wanted.map((row) => [row.id, row]));
	const originals = new Set(rows.map(({ id }) => id));
	const existingOrder = rows.filter(({ id }) => desired.has(id)).map(({ id }) => id);
	if (existingOrder.join("\0") !== wanted.filter(({ id }) => originals.has(id)).map(({ id }) => id).join("\0")) {
		fail("A revisão não deve reordenar os registros existentes.");
	}
	const edits = [];
	const replace = (start, end, text, separator = false) => edits.push({ start, end, text, separator });
	const commaAfter = (node, limit) => {
		const next = tokens.find((token) => token.start >= node.end && token.type.label);
		return next?.type.label === "," && next.end < limit ? next : undefined;
	};
	const remove = (node, limit) => {
		const end = commaAfter(node, limit)?.end ?? node.end;
		const line = source.lastIndexOf("\n", node.start - 1) + 1;
		const nextLine = source.indexOf("\n", end);
		if (nextLine > 0 && !source.slice(line, node.start).trim() && !source.slice(end, nextLine).trim()) replace(line, nextLine + 1, "");
		else replace(node.start, end, "");
	};
	const assureComma = (node, limit) => { if (node && !commaAfter(node, limit)) replace(node.end, node.end, ",", true); };
	const beforeClose = (node) => {
		const line = source.lastIndexOf("\n", node.end - 2) + 1;
		return !source.slice(line, node.end - 1).trim() ? line : node.end - 1;
	};

	for (const { row, node, properties } of nodes) {
		const next = desired.get(row.id);
		if (!next) { remove(node, init.end); continue; }
		for (const [key, property] of properties) {
			if (!own(next, key)) remove(property, node.end);
			else if (next[key] !== row[key]) replace(property.value.start, property.value.end, literal(next[key]));
		}
		const extra = fields.filter((key) => own(next, key) && !properties.has(key));
		if (!extra.length) continue;
		const at = beforeClose(node);
		assureComma([...properties].filter(([key]) => own(next, key)).at(-1)?.[1], node.end);
		const prefix = at === node.end - 1 ? eol : "";
		replace(at, at, prefix + extra.map((key) => "\t\t" + key + ": " + literal(next[key]) + "," + eol).join("") + (prefix ? "\t" : ""));
	}

	const added = wanted.filter(({ id }) => !originals.has(id));
	if (added.length) {
		const at = beforeClose(init);
		const prefix = at === init.end - 1 ? eol : "";
		assureComma(nodes.filter(({ row }) => desired.has(row.id)).at(-1)?.node, init.end);
		replace(at, at, prefix + added.map((row) => "\t{" + eol +
			fields.filter((key) => own(row, key)).map((key) => "\t\t" + key + ": " + literal(row[key]) + "," + eol).join("") +
			"\t}," + eol).join(""));
	}
	const changed = edits.sort((a, b) => b.start - a.start || b.end - a.end || Number(a.separator) - Number(b.separator)).reduce((result, edit) =>
		result.slice(0, edit.start) + edit.text + result.slice(edit.end), source);
	const parsed = readRelationshipSource(changed).rows;
	if (parsed.length !== wanted.length || !parsed.every((row, i) => same(row, wanted[i]))) fail("A revisão estruturada não reproduziu exatamente os dados aprovados.");
	return changed;
}

export function previewRelationDiff(before, after) {
	const ref = (row) => [row.source, row.kind, row.target].join(" / ");
	const existing = new Map(before.map((row) => [row.id, row]));
	const desired = new Map(after.map((row) => [row.id, row]));
	const lines = [];
	for (const row of before) {
		const next = desired.get(row.id);
		if (!next) lines.push("- " + row.id + ": " + ref(row), "- " + JSON.stringify(row));
		else if (!same(row, next)) {
			lines.push("@@ " + row.id + " @@");
			for (const key of fields.filter((key) => row[key] !== next[key])) {
				if (own(row, key)) lines.push("- " + key + ": " + literal(row[key]));
				if (own(next, key)) lines.push("+ " + key + ": " + literal(next[key]));
			}
		}
	}
	for (const row of after) if (!existing.has(row.id)) lines.push("+ " + row.id + ": " + ref(row), "+ " + JSON.stringify(row));
	return lines.join("\n");
}
