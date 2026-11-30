import type { ChartConfig, Point } from "./data";

export function resample(points: Point[], interval: number, interpolate: boolean): Point[] {
	if (points.length < 2 || points.some((p, i) => !Number.isFinite(p.x) || p.y == null ||
		!Number.isFinite(p.y) || (i > 0 && p.x <= points[i - 1].x))) throw new Error("São necessárias pelo menos duas amostras válidas, em ordem e sem duplicatas.");
	if (!Number.isFinite(interval) || interval <= 0) throw new Error("O intervalo precisa ser positivo.");
	const start = points[0].x, end = points.at(-1)!.x;
	const count = Math.floor((end - start) / interval) + 1;
	if (!Number.isSafeInteger(count) || count > 1_000_000) throw new Error("A grade teria pontos demais.");
	const output: Point[] = [];
	let j = 0;
	for (let i = 0; i < count; i++) {
		const x = start + i * interval;
		if (x > end) break;
		while (j + 1 < points.length && points[j + 1].x <= x) j++;
		const a = points[j], b = points[Math.min(j + 1, points.length - 1)];
		if (a.x === x || a.x === b.x) output.push({ x, y: a.y, kind: "measured" });
		else if (interpolate) output.push({ x, y: a.y! + ((x - a.x) / (b.x - a.x)) * (b.y! - a.y!), kind: "interpolated" });
		else {
			const closer = x - a.x <= b.x - x ? a : b;
			output.push({ x, y: closer.y, kind: "nearest", sourceX: closer.x });
		}
	}
	return output;
}

export function movingAverage(points: Point[], window: number): Point[] {
	if (!Number.isInteger(window) || window < 1 || window % 2 === 0) throw new Error("Use uma janela inteira, positiva e ímpar.");
	const m = (window - 1) / 2;
	return points.map((p, i) => {
		const neighbors = points.slice(Math.max(0, i - m), i + m + 1).flatMap(q => q.y == null ? [] : [q.y]);
		return { x: p.x, y: neighbors.length ? neighbors.reduce((sum, y) => sum + y, 0) / neighbors.length : null, count: neighbors.length, kind: "averaged" };
	});
}

export const raw: Point[] = Array.from({ length: 121 }, (_, i) => ({
	x: i,
	y: Math.round((i < 13 ? 75 + i * 6.7 : i < 96 ? 174 + 9 * Math.sin(i / 8) : Math.max(19, 174 - (i - 96) * 7))
		+ 5 * Math.sin(i * 2.73) + 6 * Math.cos(i * 1.67) - (i % 13 === 4 ? 54 : 0) - (i % 29 === 8 ? 45 : 0) + (i % 23 === 9 ? 31 : 0)),
	kind: "measured" as const,
})).filter(p => p.x % 7 !== 2 && p.x % 11 !== 6);

export function demo(interval = 5, window = 3, interp = true) {
	const sampled = resample(raw, interval, interp), smooth = movingAverage(sampled, window);
	const config: ChartConfig = {
		x: { kind: "number", label: "Tempo", unit: "min", range: [0, 120] },
		axes: [{ id: "power", label: "Potência", unit: "kW", range: [-12, 230] }],
		series: [
			{ id: "raw", axis: "power", label: "Bruto", color: "#a5adb4", unit: "kW", points: raw },
			{ id: "sampled", axis: "power", label: "Reamostrado", color: "#ff8a00", unit: "kW", dash: [5, 4], type: "line-points", points: sampled, visible: false },
			{ id: "smooth", axis: "power", label: "Suavizado", color: "#00d9ff", unit: "kW", type: "line-points", points: smooth },
			{ id: "sp", axis: "power", label: "Setpoint ilustrativo", color: "#cfff00", unit: "kW", dash: [9, 5], type: "reference", value: 180 },
		],
	};
	return { config, sampled, smooth, inputCount: raw.length };
}
