import type { InteractiveChart } from "../interactive-chart/controller";
import type { ChartConfig, Domain } from "../interactive-chart/data";

export type XY = [number, number];
export type Trace = { samples: XY[]; color: string; label: string; mode?: "line" | "bars" | "dots"; dash?: boolean; base?: number; evaluate?: (x: number) => number };
export const cyan = "#35e8ff", violet = "#a78bfa", orange = "#ffad59", lime = "#cfff00", gray = "#9aa4a9";
const formatters = new Map<number,Intl.NumberFormat>();
export const fmt = (v: number, digits = 2) => {
	if (!formatters.has(digits)) formatters.set(digits,new Intl.NumberFormat("pt-BR",{maximumFractionDigits:digits}));
	return formatters.get(digits)!.format(Math.abs(v) < 1e-12 ? 0 : v);
};
export const sample = (from: number, to: number, count: number, f: (t: number) => number): XY[] =>
	Array.from({ length: count }, (_, i) => { const t = from + (to - from) * i / (count - 1); return [t, f(t)]; });

type Plot = { title: string; config: ChartConfig };
const pending = new WeakMap<Element, Plot>();
const active = new WeakMap<Element, Plot>();
const axis = (title: string) => {
	const match = /^(.*?) \(([^()]+)\)$/.exec(title);
	return match ? { label: match[1], unit: match[2] } : { label: title, unit: "" };
};

export function plot(title: string, xLabel: string, yLabel: string, traces: Trace[], xRange?: Domain, yRange?: Domain) {
	const placeholder = document.createElement("div"), y = axis(yLabel);
	const config: ChartConfig = {
		x: { kind: "number", ...axis(xLabel), range: xRange },
		axes: [{ id: "signal", ...y, range: yRange }],
		series: traces.map(trace => ({
			id: trace.label, label: trace.label, color: trace.color, axis: "signal", unit: y.unit,
			type: trace.mode === "bars" ? "stem" : trace.mode === "dots" ? "scatter" : "line",
			dash: trace.dash ? [5, 4] : undefined,
			baseline: trace.base,
			evaluate: trace.evaluate,
			points: trace.samples.map(([x, y]) => ({ x, y, kind: trace.evaluate ? "calculated" : undefined })),
		})),
	};
	pending.set(placeholder, { title, config });
	return placeholder;
}

// Reuse matching chart elements across changes to formulas, keeping controls and zoom in place.
export function updatePlots(host: HTMLElement, draft: DocumentFragment, preserve = true) {
	const template = host.closest("[data-spectral-article]")?.querySelector<HTMLTemplateElement>("[data-spectral-chart-template]");
	const children = [...draft.children];
	for (const [i, child] of children.entries()) {
		const current = host.children[i];
		const next = pending.get(child);
		if (!next || !template) {
			if (current) current.replaceWith(child); else host.append(child);
			continue;
		}
		const before = active.get(current);
		const keep = before?.title === next.title;
		const chart = (keep ? current : template.content.firstElementChild!.cloneNode(true)) as InteractiveChart;
		if (!keep) {
			chart.setAttribute("aria-label", next.title);
			chart.querySelector("[data-chart-title]")!.textContent = next.title;
			chart.querySelector("canvas")!.setAttribute("aria-label", `${next.title}. Use as setas para navegar entre os pontos.`);
			if (current) current.replaceWith(chart); else host.append(chart);
		}
		active.set(chart, next);
		const sameAxes = !!before && before.config.x.label === next.config.x.label && before.config.x.unit === next.config.x.unit
			&& before.config.axes[0].unit === next.config.axes[0].unit;
		void customElements.whenDefined("interactive-chart").then(() => {
			if (chart.isConnected && active.get(chart) === next) void chart.setConfig(next.config, preserve && keep && sameAxes);
		});
	}
	while (host.children.length > children.length) host.lastElementChild!.remove();
}
