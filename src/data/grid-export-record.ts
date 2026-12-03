import type { ChartConfig, Dataset, SeriesSpec } from "../lib/interactive-chart/data";

const source = (file: string): Dataset => ({
	url: `/downloads/curve-lab/${file}.csv`, format: "csv", delimiter: ",", x: { kind: "number", column: "tempo_s" },
});
const channels = [
	{ id: "total", label: "Potência total", color: "#00d9ff", y: "Pt_W", dash: [] },
	{ id: "inverter", label: "Potência do inversor", color: "#ff8a00", y: "pot_inv_atual_W", dash: [] },
	{ id: "sp", label: "Setpoint", color: "#cfff00", y: "SP_W", dash: [8, 4] },
];
const series: SeriesSpec[] = ["bruto", "suavizado"].flatMap(dataset => channels.map(channel => ({
	...channel, id: `${dataset}-${channel.id}`, label: `${channel.label} / ${dataset}`, axis: "power", unit: "W",
	source: dataset, dash: dataset === "bruto" ? (channel.id === "sp" ? [8, 5, 2, 5] : [2, 4]) : channel.dash,
	kind: dataset === "suavizado" ? "averaged" : channel.id === "sp" ? "reference" : "measured",
	gap: dataset === "bruto" ? 300 : undefined, visible: dataset === "suavizado",
})));

export const gridExportRecord: ChartConfig = {
	x: { kind: "number", label: "Tempo decorrido", unit: "s", display: "elapsed" },
	axes: [{ id: "power", label: "Potência", unit: "kW" }],
	datasets: { bruto: source("ensaio-bruto"), suavizado: source("ensaio-suavizado") },
	series,
	shadedX: [[3528, 4008], [10394, 10778], [13458, 15158]],
};

export const gridExportPresets = [
	{ label: "Bruto", series: series.filter(s => s.id.startsWith("bruto-")).map(s => s.id) },
	{ label: "Suavizado", series: series.filter(s => s.id.startsWith("suavizado-")).map(s => s.id) },
	{ label: "Sobrepor", series: series.map(s => s.id) },
];

export const urp6000HistoricalPower: ChartConfig = {
	...gridExportRecord,
	datasets: { suavizado: gridExportRecord.datasets!.suavizado },
	series: series.filter(s => s.id === "suavizado-total"),
};
