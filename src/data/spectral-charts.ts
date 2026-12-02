import type { ChartConfig } from "../lib/interactive-chart/data";

const dir = "/downloads/construcao-espectral";

function power(id: string, step: number, color: string, overview = true): ChartConfig {
	return {
		x: { kind: "number", label: "Tempo decorrido", display: "elapsed" },
		axes: [{ id: "power", label: "Potência relativa", unit: "", range: overview ? [-.8, 1.05] : undefined }],
		datasets: { summary: { url: `${dir}/${id}.csv`, format: "csv", x: { column: "t", kind: "number" } } },
		series: [
			{ id: "band", source: "summary", y: "mean", lower: "min", upper: "max", axis: "power", unit: "", color, label: "Média e faixa mín./máx.", type: "band", kind: "averaged", gap: step * 1.5 },
			...(overview ? [{ id: "zero", axis: "power", unit: "", color: "#9aa4a9", label: "Limite entre importação e exportação", type: "reference" as const, value: 0, dash: [5, 4] }] : []),
		],
	};
}

function spectrum(id: string): ChartConfig {
	return {
		x: { kind: "number", label: "Frequência", unit: "µHz", range: [0, 1100] },
		axes: [{ id: "amplitude", label: "Amplitude unilateral relativa", unit: "" }],
		shadedX: [[1e6 / 3000, 1e6 / 2400]],
		datasets: {
			historical: { url: `${dir}/${id}.json`, format: "json", collection: "historical", x: { column: "f", kind: "number" } },
			recomputed: { url: `${dir}/${id}.json`, format: "json", collection: "recomputed", x: { column: "f", kind: "number" } },
		},
		series: [
			{ id: "historical", source: "historical", y: "a", axis: "amplitude", unit: "", label: "Exportação histórica", color: "#ffad59" },
			{ id: "recomputed", source: "recomputed", y: "a", axis: "amplitude", unit: "", label: "Recálculo", color: "#35e8ff" },
		],
	};
}

export const spectralRecords = {
	weekday: power("potencia-dia-util", 60, "#35e8ff"),
	weekend: power("potencia-fim-de-semana", 120, "#ffad59"),
	night: power("potencia-noite", 10, "#35e8ff", false),
	weekdaySpectrum: spectrum("espectro-dia-util"),
	weekendSpectrum: spectrum("espectro-fim-de-semana"),
};

export const nightCurrent: ChartConfig = {
	x: { kind: "number", label: "Tempo decorrido", display: "elapsed" },
	axes: [{ id: "current", label: "Corrente relativa (Ia)", unit: "", range: [0, 1.05] }],
	datasets: { summary: { url: `${dir}/corrente-ia-noite.csv`, format: "csv", x: { column: "t", kind: "number" } } },
	series: [{ id: "current", source: "summary", y: "mean", lower: "min", upper: "max", axis: "current", unit: "", color: "#ffad59", label: "Fase A · média e faixa mín./máx.", type: "band", kind: "averaged", gap: 15 }],
};
