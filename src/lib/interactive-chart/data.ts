export type Row = Record<string, unknown>;
export type Domain = [number, number];
export type Mode = "none" | "x" | "y" | "xy";
export type Scale = "linear" | "log";
export type Provenance = "measured" | "nearest" | "interpolated" | "averaged" | "reference" | "calculated";
export type Point = {
	x: number;
	y: number | null;
	xRaw?: unknown;
	raw?: Row;
	lower?: number;
	upper?: number;
	kind?: Provenance;
	sourceX?: number;
	count?: number;
	gapBefore?: boolean;
};
export type XField = { column: string; kind: "number" | "time"; format?: "iso" | "br" | "auto"; timezone?: string };
export type Dataset = {
	x: XField;
	decimal?: "." | ",";
} & (
	| { records: Row[] }
	| { url: string; format: "csv"; delimiter?: "," | ";" }
	| { url: string; format: "json"; collection?: string }
);
export type SeriesSpec = {
	id: string; label: string; axis: string; unit: string; color: string; dash?: number[];
	visible?: boolean; gap?: number; kind?: Provenance;
	type?: "line" | "scatter" | "line-points" | "reference" | "band" | "whisker" | "stem";
	baseline?: number;
} & (
	| { source: string; y: string; lower?: string; upper?: string; provenance?: string; sourceX?: string; count?: string }
	| { points: Point[]; evaluate?: (x: number) => number }
	| { value: number; type: "reference" }
);
export type Axis = { id: string; label: string; unit: string; range?: Domain; scale?: Scale };
export type ChartConfig = {
	x: { label: string; kind: "time" | "number"; range?: Domain; unit?: string; scale?: Scale; display?: "elapsed" };
	axes: Axis[];
	datasets?: Record<string, Dataset>;
	series: SeriesSpec[];
	shadedX?: Domain[];
	initialZoom?: Exclude<Mode, "none">;
	pan?: Exclude<Mode, "none">;
	aspectRatio?: "equal";
};
export type Series = SeriesSpec & { points: Point[] };

export const provenance: Record<Provenance, string> = {
	measured: "Medido", nearest: "Vizinho mais próximo", interpolated: "Interpolado",
	averaged: "Média", reference: "Referência",
	calculated: "Valor calculado",
};

// RFC-style CSV fields, including escaped quotes, delimiters and embedded newlines.
function csvCells(text: string, delimiter: string): string[][] {
	const rows: string[][] = [];
	let row: string[] = [], cell = "", state = 0;
	const add = () => { row.push(cell); cell = ""; state = 0; };
	const end = () => { add(); if (row.some(v => v !== "")) rows.push(row); row = []; };
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (state === 1) {
			if (c !== '"') cell += c;
			else if (text[i + 1] === '"') { cell += '"'; i++; }
			else state = 2;
		} else if (c === delimiter) add();
		else if (c === "\n" || c === "\r") {
			if (c === "\r" && text[i + 1] === "\n") i++;
			end();
		} else if (c === '"' && !cell && state === 0) state = 1;
		else if (state === 2 || c === '"') throw new Error("Aspas inválidas no CSV.");
		else cell += c;
	}
	if (state === 1) throw new Error("Campo entre aspas não fechado no CSV.");
	if (row.length || cell || state === 2) end();
	return rows;
}

export function parseCSV(text: string, delimiter?: "," | ";"): Row[] {
	text = text.replace(/^\uFEFF/, "");
	if (!delimiter) {
		// Count separators outside quotes in the first logical record.
		let quoted = false, commas = 0, semicolons = 0;
		for (const c of text.trimStart()) {
			if (c === '"') quoted = !quoted;
			if (!quoted && (c === "\n" || c === "\r")) break;
			if (!quoted && c === ",") commas++;
			if (!quoted && c === ";") semicolons++;
		}
		if (commas && semicolons) throw new Error("Delimitador ambíguo: informe vírgula ou ponto e vírgula.");
		delimiter = semicolons ? ";" : ",";
	}
	const [header, ...rows] = csvCells(text, delimiter);
	const columns = header?.map(v => v.trim());
	if (!columns?.length || columns.some(v => !v) || new Set(columns).size !== columns.length) {
		throw new Error("O CSV precisa de um cabeçalho com colunas únicas e não vazias.");
	}
	return rows.map((row, i) => {
		if (row.length !== columns.length) throw new Error(`Registro ${i + 1}: número de campos diferente do cabeçalho.`);
		return Object.fromEntries(columns.map((key, j) => [key, row[j]]));
	});
}

function asRows(value: unknown): Row[] {
	if (!Array.isArray(value) || !value.length || value.some(v => !v || typeof v !== "object" || Array.isArray(v))) {
		throw new Error("Esperava uma lista não vazia de registros.");
	}
	return value as Row[];
}

export function parseJSON(text: string, collection?: string): Row[] {
	let value: unknown;
	try { value = JSON.parse(text.replace(/^\uFEFF/, "")); }
	catch { throw new Error("O arquivo JSON não pôde ser interpretado."); }
	if (collection) {
		for (const key of collection.split(".")) {
			if (!value || typeof value !== "object" || !Object.hasOwn(value, key)) throw new Error("Coleção JSON não encontrada.");
			value = (value as Row)[key];
		}
	}
	return asRows(value);
}

export function numeric(value: unknown, decimal: "." | "," = "."): number | null {
	if (value == null || (typeof value === "string" && !value.trim())) return null;
	if (typeof value === "number" && Number.isFinite(value)) return value;
	if (typeof value !== "string") throw new Error("valor numérico inválido");
	const raw = value.trim();
	const normalized = decimal === "," ? raw.replace(",", ".") : raw;
	if ((decimal === "," && raw.includes(".")) || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized)) {
		throw new Error("valor numérico inválido para o separador decimal escolhido");
	}
	const n = Number(normalized);
	if (!Number.isFinite(n)) throw new Error("valor não finito");
	return n;
}

function offset(text: string) {
	if (text === "Z") return 0;
	const match = /^([+-])(\d{2}):?(\d{2})$/.exec(text);
	if (!match || +match[2] > 23 || +match[3] > 59) throw new Error("fuso inválido; use Z ou ±HH:MM");
	return (match[1] === "-" ? -1 : 1) * (+match[2] * 60 + +match[3]);
}

export function timestamp(value: unknown, format: XField["format"] = "auto", timezone = "Z"): number {
	if (typeof value !== "string") throw new Error("data/hora deve ser texto ISO ou brasileira");
	const text = value.trim();
	const iso = format !== "br" && /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(\.\d{1,6})?)?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(text);
	const br = !iso && format !== "iso" && /^(\d{2})\/(\d{2})\/(\d{4})(?:[ T](\d{2}):(\d{2})(?::(\d{2})([.,]\d{1,6})?)?(?:\s*(Z|[+-]\d{2}:?\d{2}))?)?$/.exec(text);
	const m = iso || br;
	if (!m) throw new Error("data/hora inválida");
	const y = +(iso ? m[1] : m[3]), month = +m[2], day = +(iso ? m[3] : m[1]);
	const h = +(m[4] ?? 0), min = +(m[5] ?? 0), sec = +(m[6] ?? 0);
	const dt = new Date(0);
	dt.setUTCFullYear(y, month - 1, day);
	dt.setUTCHours(h, min, sec, 0);
	if (y < 1 || dt.getUTCFullYear() !== y || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day || h > 23 || min > 59 || sec > 59) throw new Error("data/hora fora do calendário");
	return dt.getTime() - offset(m[8] ?? timezone) * 60000 + (m[7] ? Number(m[7].replace(",", ".")) * 1000 : 0);
}

export async function loadDataset(dataset: Dataset, signal: AbortSignal): Promise<Row[]> {
	if ("records" in dataset) return asRows(dataset.records);
	const url = new URL(dataset.url, location.href);
	if (url.origin !== location.origin) throw new Error("Os dados do gráfico precisam estar no próprio site.");
	const response = await fetch(url, { signal, mode: "same-origin" });
	if (!response.ok) throw new Error(`Não foi possível carregar os dados do gráfico (HTTP ${response.status}).`);
	const text = await response.text();
	return dataset.format === "csv" ? parseCSV(text, dataset.delimiter) : parseJSON(text, dataset.collection);
}

export function normalizePoints(spec: SeriesSpec, dataset?: Dataset, records?: Row[]): Point[] {
	if ("value" in spec) {
		if (!Number.isFinite(spec.value)) throw new Error(`Referência inválida: ${spec.label}.`);
		return [];
	}
	let points: Point[];
	if ("points" in spec) points = spec.points.map(p => ({ ...p, kind: p.kind ?? spec.kind }));
	else {
		if (!dataset || !records?.length) throw new Error(`Fonte sem registros: ${spec.label}.`);
		const { x, decimal } = dataset;
		const needed = [x.column, spec.y, spec.lower, spec.upper, spec.provenance, spec.sourceX, spec.count].filter((c): c is string => Boolean(c));
		if (needed.some(c => !records.some(row => Object.hasOwn(row, c)))) throw new Error(`Coluna não encontrada na série ${spec.label}.`);
		const getX = (value: unknown) => x.kind === "time" ? timestamp(value, x.format, x.timezone) : numeric(value, decimal);
		points = records.map((row, i) => {
			try {
				const xRaw = row[x.column], t = getX(xRaw);
				if (t === null) throw new Error("coordenada X ausente");
				const kind = spec.provenance && row[spec.provenance];
				const y = numeric(row[spec.y], decimal);
				return {
					x: t, xRaw, y, raw: row,
					lower: spec.lower ? numeric(row[spec.lower], decimal) ?? undefined : undefined,
					upper: spec.upper ? numeric(row[spec.upper], decimal) ?? undefined : undefined,
					kind: typeof kind === "string" && Object.hasOwn(provenance, kind) ? kind as Provenance : spec.kind,
					sourceX: spec.sourceX && row[spec.sourceX] != null && row[spec.sourceX] !== "" ? getX(row[spec.sourceX]) ?? undefined : undefined,
					count: spec.count ? numeric(row[spec.count], decimal) ?? undefined : undefined,
				};
			} catch (error) {
				throw new Error(`${spec.label}, registro ${i + 1}: ${error instanceof Error ? error.message : "dado inválido"}.`);
			}
		});
	}
	for (const p of points) {
		if (!Number.isFinite(p.x) || (p.y !== null && !Number.isFinite(p.y))) throw new Error(`Valor inválido em ${spec.label}.`);
		if ((spec.type === "band" || spec.type === "whisker") && p.y !== null &&
			(p.lower == null || p.upper == null || !Number.isFinite(p.lower) || !Number.isFinite(p.upper) || p.lower > p.y || p.y > p.upper)) {
			throw new Error(`Faixa inválida em ${spec.label}: mínimo ≤ média ≤ máximo.`);
		}
	}
	return points.sort((a, b) => a.x - b.x);
}

export function lowerBound(points: Point[], x: number) {
	let lo = 0, hi = points.length;
	while (lo < hi) { const mid = (lo + hi) >>> 1; if (points[mid].x < x) lo = mid + 1; else hi = mid; }
	return lo;
}

export function upperBound(points: Point[], x: number) {
	let lo = 0, hi = points.length;
	while (lo < hi) { const mid = (lo + hi) >>> 1; if (points[mid].x <= x) lo = mid + 1; else hi = mid; }
	return lo;
}

export function nearest(points: Point[], x: number): number {
	const i = lowerBound(points, x);
	if (!i) return 0;
	if (i === points.length) return i - 1;
	return x - points[i - 1].x <= points[i].x - x ? i - 1 : i;
}

export function validDomain(domain: Domain, scale: Scale = "linear") {
	return domain.every(Number.isFinite) && domain[0] < domain[1] &&
		(scale === "linear" ? Number.isFinite(domain[1] - domain[0]) : domain[0] > 0 && Math.log(domain[1]) > Math.log(domain[0]));
}

export function viewport(base: Domain, fraction: number, pan: number, scale: Scale = "linear"): Domain {
	if (fraction === 1) return [...base];
	const [lo, hi] = scale === "log" ? base.map(Math.log) : base;
	const len = (hi - lo) * fraction, start = lo + (hi - lo - len) * pan;
	return scale === "log" ? [Math.exp(start), Math.exp(start + len)] : [start, start + len];
}

export function unitFactor(from: string, to: string) {
	if (from === to) return 1;
	const factors: Record<string, number> = { W: 1, kW: 1e3, MW: 1e6 };
	if (Object.hasOwn(factors, from) && Object.hasOwn(factors, to)) return factors[from] / factors[to];
	throw new Error(`Unidades incompatíveis no mesmo eixo: ${from} e ${to}.`);
}

// Reduce only the drawing, never the dataset or the points used for inspection.
export function lineBuckets(sorted: Point[], domain: Domain, pixels: number, project: (x: number) => number, maxGap = Infinity): Point[][] {
	const runs: Point[][] = [];
	let run: Point[] = [], bucket: Point[] = [], previous: Point | undefined, column = NaN;
	const flush = () => {
		if (!bucket.length) return;
		let lo = 0, hi = 0;
		for (let i = 1; i < bucket.length; i++) {
			if (bucket[i].y! < bucket[lo].y!) lo = i;
			if (bucket[i].y! > bucket[hi].y!) hi = i;
		}
		const indices = [0, lo, hi, bucket.length - 1].sort((a, b) => a - b);
		for (let i = 0; i < indices.length; i++) if (i === 0 || indices[i] !== indices[i - 1]) run.push(bucket[indices[i]]);
		bucket = [];
	};
	const split = () => { flush(); if (run.length) runs.push(run); run = []; column = NaN; };
	const end = Math.min(sorted.length, upperBound(sorted, domain[1]) + 1);
	for (let i = Math.max(0, lowerBound(sorted, domain[0]) - 1); i < end; i++) {
		const p = sorted[i];
		if (p.y === null || p.gapBefore || (previous && p.x - previous.x > maxGap)) split();
		if (p.y !== null) {
			const current = Math.max(-1, Math.min(pixels, Math.floor(project(p.x))));
			if (current !== column) { flush(); column = current; }
			bucket.push(p);
		}
		previous = p;
	}
	split();
	return runs;
}
