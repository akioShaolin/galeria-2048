import saved from "./monsterHubLayoutSettings.json" with { type: "json" };

export const layoutCriteria = {
	ancestryBackward: { label: "Descendentes à esquerda", unit: "arestas", scale: 1 },
	ancestry: { label: "Cruzamentos entre parentescos", unit: "pares", scale: 1 },
	influence: { label: "Cruzamentos ligados a influências", unit: "pares", scale: 1 },
	backward: { label: "Influências para a esquerda", unit: "arestas", scale: 1 },
	parallel: { label: "Cruzamentos com paralelos", unit: "pares", scale: 1 },
	family: { label: "Lacunas entre irmãos", unit: "cartões", scale: 1 },
	alignment: { label: "Desalinhamento familiar", unit: "px", scale: 180 },
	compactness: { label: "Altura ocupada por componente", unit: "px", scale: 180 },
	length: { label: "Comprimento total das arestas", unit: "px", scale: 386 },
	displacement: { label: "Deslocamento do desenho inicial", unit: "px", scale: 386 },
} as const;

export type LayoutCriterion = keyof typeof layoutCriteria;
export type LayoutMetrics = Record<LayoutCriterion, number>;

export const searchBounds = {
	orderEvaluations: { min: 0, max: 640, label: "Propostas de ordenação" },
	stagnation: { min: 1, max: 240, label: "Tentativas sem melhora" },
	rounds: { min: 0, max: 6, label: "Rodadas de refinamento" },
	vertical: { min: 0, max: 360, label: "Posições verticais por rodada" },
	columns: { min: 0, max: 120, label: "Mudanças de coluna por rodada" },
	reroutes: { min: 0, max: 18, label: "Alternativas roteadas por rodada" },
} as const;

export type LayoutConfig = {
	mode: "lexicographic" | "weighted";
	order: LayoutCriterion[];
	weights: LayoutMetrics;
	search: Record<keyof typeof searchBounds, number>;
};
const criteria = Object.keys(layoutCriteria) as LayoutCriterion[];
export const DEFAULT_LAYOUT_CONFIG: LayoutConfig = {
	mode: "lexicographic",
	order: criteria,
	weights: { ancestryBackward: 1, ancestry: 1, influence: 0.7, backward: 0.3, parallel: 0.15, family: 0.05, alignment: 0.015, compactness: 0.01, length: 0.004, displacement: 0.002 },
	search: { orderEvaluations: 320, stagnation: 96, rounds: 4, vertical: 240, columns: 64, reroutes: 10 },
};

const record = (value: unknown): value is Record<string, unknown> =>
	!!value && typeof value === "object" && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;
const exact = (value: unknown, keys: readonly string[]): value is Record<string, unknown> =>
	record(value) && Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));

export function parseLayoutConfig(value: unknown): LayoutConfig {
	if (!exact(value, ["mode", "order", "weights", "search"]) || (value.mode !== "lexicographic" && value.mode !== "weighted") ||
		!Array.isArray(value.order) || value.order.length !== criteria.length || new Set(value.order).size !== criteria.length ||
		!value.order.every((id) => criteria.includes(id)) || !exact(value.weights, criteria) || !exact(value.search, Object.keys(searchBounds))) {
		throw new Error("Configuração de layout inválida: confira o modo, os critérios, os pesos e os limites.");
	}
	const weights = {} as LayoutMetrics;
	for (const key of criteria) {
		const weight = value.weights[key];
		if (typeof weight !== "number" || !Number.isFinite(weight) || weight < 0 || weight > 100) throw new Error(`Peso inválido: ${layoutCriteria[key].label} (0 a 100).`);
		weights[key] = weight;
	}
	const search = {} as LayoutConfig["search"];
	for (const key of Object.keys(searchBounds) as (keyof typeof searchBounds)[]) {
		const limit = value.search[key];
		const { min, max, label } = searchBounds[key];
		if (typeof limit !== "number" || !Number.isInteger(limit) || limit < min || limit > max) throw new Error(`Limite inválido: ${label} (${min} a ${max}).`);
		search[key] = limit;
	}
	return { mode: value.mode, order: [...value.order], weights, search };
}

export function readLayoutSettings(value: unknown): LayoutConfig {
	if (record(value) && Object.keys(value).length === 0) return parseLayoutConfig(DEFAULT_LAYOUT_CONFIG);
	// Preserve previously saved experiments: insert only the new criterion.
	if (record(value) && Array.isArray(value.order) && value.order.length === criteria.length - 1 &&
		!value.order.includes("ancestryBackward") && exact(value.weights, criteria.filter((id) => id !== "ancestryBackward"))) {
		return parseLayoutConfig({ ...value, order: ["ancestryBackward", ...value.order],
			weights: { ...value.weights, ancestryBackward: DEFAULT_LAYOUT_CONFIG.weights.ancestryBackward } });
	}
	return parseLayoutConfig(value);
}
export const monsterHubLayoutConfig = readLayoutSettings(saved);

export function layoutObjective(metrics: LayoutMetrics, config: LayoutConfig) {
	return config.mode === "lexicographic" ? config.order.map((key) => metrics[key])
		: [criteria.reduce((sum, key) => sum + metricContribution(metrics, config, key), 0)];
}

export function metricContribution(metrics: LayoutMetrics, config: LayoutConfig, key: LayoutCriterion) {
	return metrics[key] / layoutCriteria[key].scale * config.weights[key];
}
