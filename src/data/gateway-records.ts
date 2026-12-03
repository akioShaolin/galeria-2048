import type { ChartConfig } from "../lib/interactive-chart/data";

export const mmw03Communication: ChartConfig = {
	x: { kind: "number", label: "Tempo desde o início do registro", unit: "s", display: "elapsed" },
	axes: [
		{ id: "count", label: "Linhas na janela", unit: "registros", range: [0, 3750] },
		{ id: "status", label: "Linhas com bit de validade ativo", unit: "%", range: [0, 100] },
	],
	datasets: {
		hourly: { url: "/downloads/gateway-modbus/mmw03-comunicacao.json", format: "json", x: { column: "t_s", kind: "number" } },
	},
	series: [
		{ id: "rows", source: "hourly", y: "registros", label: "Linhas por hora", color: "#00d9ff", axis: "count", unit: "registros", kind: "calculated" },
		{ id: "status", source: "hourly", y: "validos_pct", label: "Percentual com estado válido", color: "#ff8a00", dash: [7,4], axis: "status", unit: "%", kind: "calculated" },
	],
};
