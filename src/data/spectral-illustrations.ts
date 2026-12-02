import type { ChartConfig, Domain, SeriesSpec } from "../lib/interactive-chart/data";
import { partials, rectifierDemo, TAU, wave } from "../lib/spectral/math";

const cyan = "#35e8ff", violet = "#a78bfa", amber = "#ffad59", gray = "#9aa4a9";
type Sample = { x: number; y: number };

function trace(id: string, label: string, color: string, points: Sample[], options: { type?: "line" | "scatter" | "stem"; dash?: number[] } = {}): SeriesSpec {
	return { id, label, color, points, axis: "y", unit: "", ...options };
}

function chart(label: string, unit: string, ylabel: string, range: Domain, series: SeriesSpec[], xRange?: Domain): ChartConfig {
	return { x: { kind: "number", label, unit, range: xRange }, axes: [{ id: "y", label: ylabel, unit: "", range }], series };
}

const square = partials("square", 7).terms, triangle = partials("triangle", 7).terms;
export const decayRows = square.map(({ k, amplitude }, i) => ({ k, square: amplitude / square[0].amplitude, triangle: Math.abs(triangle[i].amplitude / triangle[0].amplitude) }));
const shape = (terms: typeof square) => Array.from({ length: 361 }, (_, i) => ({ x: i / 360, y: wave(TAU * i / 360, terms) / terms[0].amplitude }));

export const decayCharts = {
	waves: chart("Fração do período", "", "Amplitude relativa", [-1.35, 1.35], [
		trace("square", "Quadrada", cyan, shape(square)), trace("triangle", "Triangular", violet, shape(triangle), { dash: [5, 4] }),
	], [0, 1]),
	spectra: chart("Ordem da harmônica", "", "Magnitude relativa à fundamental", [0, 1.12], [
		trace("square", "Quadrada (hastes)", cyan, decayRows.map(row => ({ x: row.k, y: row.square })), { type: "stem" }),
		trace("triangle", "Triangular (pontos)", violet, decayRows.map(row => ({ x: row.k, y: row.triangle })), { type: "scatter" }),
	], [0, 14]),
};

export const symmetryChart = chart("Fração do período", "", "Amplitude relativa", [-1.45, 1.45], [
	trace("fundamental", "Só a fundamental", gray, shape([{ k: 1, amplitude: 1, phase: 0 }]), { dash: [4, 4] }),
	trace("odd", "Fundamental + 3ª", cyan, shape([{ k: 1, amplitude: 1, phase: 0 }, { k: 3, amplitude: .35, phase: 0 }])),
	trace("even", "Fundamental + 2ª (fase de 90°)", violet, shape([{ k: 1, amplitude: 1, phase: 0 }, { k: 2, amplitude: .35, phase: Math.PI / 2 }]), { dash: [7, 4] }),
], [0, 1]);

const { period, coefficients: coeff } = rectifierDemo();
const ac = [...period, { ...period[0], ms: 1000 / 60 }];
const peak = Math.max(...ac.map(point => Math.abs(point.input)));
const ms = (fn: (sample: typeof ac[0]) => number) => ac.map(point => ({ x: point.ms, y: fn(point) }));
export const rectifierCharts = {
	ac: chart("Tempo", "ms", "Tensão e corrente normalizadas", [-1.1, 1.1], [
		trace("source", "Tensão da rede", gray, ms(point => point.source), { dash: [4, 4] }),
		trace("resistor", "Corrente no resistor (sobreposta à tensão)", cyan, ms(point => point.source), { dash: [10, 6] }),
		trace("bridge", "Corrente na entrada da ponte", amber, ms(point => point.input / peak)),
	], [0, 1000 / 60]),
	dc: chart("Tempo", "ms", "Tensão normalizada", [0, 1.08], [
		trace("rectified", "Tensão retificada ideal, antes das quedas nos diodos", gray, ms(point => point.rectified), { dash: [5, 4] }),
		trace("cap", "Tensão no capacitor e na carga CC", cyan, ms(point => point.capacitor)),
	], [0, 1000 / 60]),
	spectrum: chart("Frequência", "Hz", "Magnitude relativa à fundamental", [0, 1.12], [
		trace("bridge", "Corrente da ponte (hastes)", amber, coeff.map(row => ({ x: 60 * row.k, y: row.magnitude / coeff[0].magnitude })), { type: "stem" }),
		trace("resistor", "Corrente do resistor (ponto)", cyan, [{ x: 60, y: 1 }], { type: "scatter" }),
	], [0, 700]),
};
