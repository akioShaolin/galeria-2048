import { loadDataset, lowerBound, upperBound, nearest, normalizePoints, numeric, provenance, timestamp, unitFactor, validDomain } from "./data";
import type { ChartConfig, Domain, Mode, Point, Scale, Series } from "./data";
import { draw, numberText, plotBounds, xText } from "./render";
import type { Box, Cursor, Plot } from "./render";
import { clamp, equalDomains, transformDomain } from "./viewport";
import { bindPlotGestures } from "./gestures";

type AxisState = { home: Domain; auto: Domain; logHome?: Domain; base: Domain; domain: Domain; unit: string; defaultUnit: string; scale: Scale; defaultScale: Scale; positive: boolean };
type Zoom = Exclude<Mode, "none">;
const zoomModes: Zoom[] = ["x", "y", "xy"];
const zoomNames = { x: "horizontal", y: "vertical", xy: "total" };
const hasX = (mode: Mode) => mode === "x" || mode === "xy";
const hasY = (mode: Mode) => mode === "y" || mode === "xy";
const option = (label: string, value: string) => new Option(label, value);
const isPower = (unit: string) => ["W", "kW", "MW"].includes(unit);
const legendKey = (s: ChartConfig["series"][number]) => [s.id, s.label, s.color, s.dash];

function padded(min: number, max: number, scale: Scale): Domain {
	if (!Number.isFinite(min) || !Number.isFinite(max)) return scale === "log" ? [1, 10] : [0, 1];
	if (min === max) return scale === "log" ? [min / 2, min * 2] : [min - 1, max + 1];
	const pad = (max - min) * .035;
	return [scale === "log" ? Math.max(min / 1.1, min - pad) : min - pad, max + pad];
}
function makeAxis(home: Domain, unit: string, scale: Scale, positive: boolean, auto: Domain, logHome?: Domain): AxisState {
	if (!validDomain(home, scale)) throw new Error("Os limites configurados precisam estar em ordem e ser compatíveis com a escala.");
	if (scale === "log" && !positive) throw new Error("A escala logarítmica exige valores estritamente positivos.");
	return { home, auto, logHome, base: home, domain: home, unit, defaultUnit: unit, scale, defaultScale: scale, positive };
}

export class InteractiveChart extends HTMLElement {
	private listeners?: AbortController;
	private request?: AbortController;
	private observer?: ResizeObserver;
	private frame = 0;
	private config?: ChartConfig;
	private series: Series[] = [];
	private hiddenSeries = new Set<string>();
	private axes = new Map<string, AxisState>();
	private activeAxis = "";
	private mode: Zoom = "xy";
	private locked = false;
	private plot?: Plot;
	private cursor?: Cursor;
	private hover?: Cursor;
	private box?: Box;
	private clearPointers?: () => void;
	private viewportDirty = false;
	private pointDataDirty = false;
	private inspect: Point[] = [];
	private inspectSource?: Point[];
	private inspectDomain?: Domain;
	private inspectId = "";

	private q<T extends Element = HTMLElement>(selector: string): T {
		return this.querySelector<T>(selector)!;
	}
	private select(key: string) { return this.q<HTMLSelectElement>(`[data-${key}]`); }
	private input(key: string) { return this.q<HTMLInputElement>(`[data-${key}]`); }
	private get canvas() { return this.q<HTMLCanvasElement>("canvas"); }
	private get xv() { return this.axes.get("x")!; }
	private get yv() { return this.axes.get(this.activeAxis)!; }

	connectedCallback() {
		if (this.listeners) return;
		const controller = this.listeners = new AbortController();
		const signal = controller.signal;
		const on = (element: EventTarget, type: string, handler: EventListener, passive?: boolean) => element.addEventListener(type, handler, { signal, passive });
		on(this.q("[data-mode]"), "click", () => {
			this.mode = zoomModes[(zoomModes.indexOf(this.mode) + 1) % zoomModes.length];
			if (this.mode !== "xy") this.locked = false;
			this.clearPointers?.(); this.syncToolbar();
		});
		const center = { x: .5, y: .5 };
		on(this.q("[data-zoom-in]"), "click", () => this.move(center, center, .8, "zoom"));
		on(this.q("[data-zoom-out]"), "click", () => this.move(center, center, 1.25, "zoom"));
		on(this.select("axis"), "change", () => { this.activeAxis = this.select("axis").value; this.sync(); this.queue(); });
		on(this.select("unit"), "change", () => { if (!this.yv) return; this.yv.unit = this.select("unit").value; this.sync(); this.describe(); this.queue(); });
		on(this.q("[data-reset]"), "click", () => this.reset());
		on(this.q("[data-bounds]"), "submit", event => { event.preventDefault(); this.setBounds(); });
		on(this.q("[data-auto]"), "click", () => this.setBounds(true));
		on(this.select("bound-axis"), "change", () => this.syncBounds(true));
		on(this.input("aspect"), "change", () => {
			this.locked = this.input("aspect").checked && this.aspectAvailable;
			if (this.locked) this.mode = "xy";
			this.syncToolbar(); this.changedViewport();
		});
		on(this.select("inspect"), "change", () => {
			this.inspectId = this.select("inspect").value;
			this.syncInspect();
			this.choose(+this.input("point").value);
		});
		on(this.input("point"), "input", () => this.choose(+this.input("point").value));
		on(this.q("[data-clear]"), "click", () => { this.cursor = undefined; this.describe(); this.queue(); });
		on(this.q("[data-legend]"), "change", event => {
			const check = event.target;
			if (!(check instanceof HTMLInputElement) || check.type !== "checkbox") return;
			if (check.checked) this.hiddenSeries.delete(check.value); else this.hiddenSeries.add(check.value);
			this.visibilityChanged();
		});
		for (const button of this.querySelectorAll<HTMLButtonElement>("[data-preset]")) {
			on(button, "click", () => this.setVisibility(JSON.parse(button.dataset.preset!)));
		}
		this.clearPointers = bindPlotGestures(this.canvas, {
			plot: () => this.plot,
			move: (from,to,factor,kind) => this.move(from,to,factor,kind),
			boxEnabled: () => this.select("drag").value === "box",
			drawBox: box => { this.box = box; this.queue(); },
			zoomBox: box => this.zoomBox(box),
			select: (x,y) => { const result = this.hit(x,y); if (result) this.pin(result); },
			hover: (x,y) => this.setHover(x === undefined || y === undefined ? undefined : this.hit(x,y)),
		}, signal);
		on(this.canvas, "keydown", event => {
			const e = event as KeyboardEvent;
			if (!["ArrowLeft", "ArrowRight", "Home", "End", "Escape"].includes(e.key)) return;
			e.preventDefault();
			if (e.key === "Escape") { this.cursor = undefined; this.describe(); this.queue(); return; }
			const index = +this.input("point").value;
			this.choose(e.key === "Home" ? 0 : e.key === "End" ? this.inspect.length - 1 : this.cursor ? index + (e.key === "ArrowLeft" ? -1 : 1) : index);
		});
		this.observer = new ResizeObserver(() => { this.clearPointers?.(); this.queue(); });
		this.observer.observe(this.canvas);
		const cfg = this.q<HTMLScriptElement>("[data-config]").textContent;
		if (cfg) void this.setConfig(JSON.parse(cfg) as ChartConfig);
	}

	disconnectedCallback() {
		this.listeners?.abort(); this.listeners = undefined; this.clearPointers?.(); this.plot = undefined;
		this.request?.abort(); this.observer?.disconnect();
		cancelAnimationFrame(this.frame); this.frame = 0;
	}

	getDomains() {
		return Object.fromEntries([...this.axes].map(([id, view]) => [id, [...view.domain]]));
	}

	async setConfig(config: ChartConfig, preserveView = false) {
		this.request?.abort();
		const previousConfig = this.config, saved = this.axes;
		const request = this.request = new AbortController();
		try {
			if (!config.axes.length || new Set(["x", ...config.axes.map(a => a.id)]).size !== config.axes.length + 1 ||
				!config.series.length || new Set(config.series.map(s => s.id)).size !== config.series.length) throw new Error("Use eixos e séries com IDs únicos.");
			const refs = new Map<string, Promise<Awaited<ReturnType<typeof loadDataset>>>>();
			const series = await Promise.all(config.series.map(async item => {
				if (!config.axes.some(a => a.id === item.axis)) throw new Error(`Eixo não encontrado para ${item.label}.`);
				const source = "source" in item ? item.source : undefined;
				const dataset = source ? config.datasets?.[source] : undefined;
				if (source && !dataset) throw new Error(`Fonte de dados não encontrada para ${item.label}.`);
				if (dataset && dataset.x.kind !== config.x.kind) throw new Error(`Tipo de eixo X incompatível em ${item.label}.`);
				if (source && !refs.has(source)) refs.set(source, loadDataset(dataset!, request.signal));
				return { ...item, points: normalizePoints(item, dataset, source ? await refs.get(source) : undefined) } as Series;
			}));
			if (request.signal.aborted) return;
			const axes = this.buildAxes(config, series);
			if (preserveView && previousConfig && previousConfig.x.kind === config.x.kind &&
				previousConfig.x.unit === config.x.unit && previousConfig.x.display === config.x.display) {
				for (const [id, view] of axes) {
					const old = saved.get(id);
					if (old && old.defaultUnit === view.defaultUnit && (old.scale === "linear" || view.positive)) {
						view.scale = old.scale; view.unit = old.unit;
						if (!validDomain(view.home, view.scale)) view.domain = view.base = view.logHome ?? view.home;
						const customized = old.base !== old.home || old.domain !== old.home;
						const comparable = old.home[1] >= view.home[0] && old.home[0] <= view.home[1];
						if (old.base !== old.home && validDomain(old.base, view.scale)) view.base = old.base;
						if (customized && (comparable || old.base !== old.home) && validDomain(old.domain, view.scale)) view.domain = old.domain;
					}
				}
			} else {
				this.hiddenSeries = new Set(series.filter(s => s.visible === false).map(s => s.id));
				this.mode = config.initialZoom ?? "xy";
				this.locked = config.aspectRatio === "equal" && this.mode === "xy";
			}
			const selection = this.cursor;
			this.config = config; this.series = series; this.axes = axes;
			this.cursor = undefined; this.hover = undefined;
			if (!axes.has(this.activeAxis) || this.activeAxis === "x") this.activeAxis = config.axes[0].id;
			this.select("axis").replaceChildren(...config.axes.map(a => option(a.label, a.id)));
			this.select("bound-axis").replaceChildren(option(config.x.label, "x"), ...config.axes.map(a => option(a.label, a.id)));
			if (!previousConfig || JSON.stringify(previousConfig.series.map(legendKey)) !== JSON.stringify(config.series.map(legendKey))) this.makeLegend();
			else this.syncLegend();
			this.sync(); this.syncInspect();
			if (selection && preserveView) {
				const matching = series.find(s => s.id === selection.series.id && !this.hiddenSeries.has(s.id));
				const p = matching && (selection.point.kind === "calculated" ? this.analyticalPoint(matching,selection.point.x) : undefined) ||
					matching?.points[nearest(matching.points, selection.point.x)];
				if (matching && p?.y != null) this.pin({ series: matching, point: p });
			}
			this.error(); this.describe(); this.queue();
		} catch (error) {
			if (!request.signal.aborted) this.error(error instanceof Error ? error.message : "Não foi possível montar o gráfico.");
		}
	}

	private buildAxes(config: ChartConfig, series: Series[]) {
		let xmin = Infinity, xmax = -Infinity;
		const limits = new Map(config.axes.map(a => [a.id, [Infinity, -Infinity]]));
		for (const s of series) {
			const axis = config.axes.find(a => a.id === s.axis)!;
			const factor = unitFactor(s.unit, axis.unit), range = limits.get(s.axis)!;
			const add = (v?: number | null) => {
				if (v == null) return;
				range[0] = Math.min(range[0], v * factor); range[1] = Math.max(range[1], v * factor);
			};
			if ("value" in s) add(s.value);
			if (s.type === "stem") add(s.baseline ?? 0);
			for (const p of s.points) { xmin = Math.min(xmin, p.x); xmax = Math.max(xmax, p.x); add(p.y); add(p.lower); add(p.upper); }
		}
		const xScale = config.x.scale ?? "linear";
		if (config.x.kind === "time" && xScale === "log") throw new Error("Datas usam escala temporal linear.");
		const bounds: Domain = xmin < xmax ? [xmin, xmax] : padded(xmin, xmax, xScale);
		const axes = new Map([["x", makeAxis(config.x.range ?? bounds, config.x.unit ?? "", xScale, xmin > 0, bounds,
			xmin > 0 ? (xmin < xmax ? [xmin, xmax] : padded(xmin, xmax, "log")) : undefined)]]);
		for (const axis of config.axes) {
			const [min, max] = limits.get(axis.id)!;
			const scale = axis.scale ?? "linear";
			const auto = padded(min, max, scale);
			axes.set(axis.id, makeAxis(axis.range ?? auto, axis.unit, scale, min > 0, auto, min > 0 ? padded(min, max, "log") : undefined));
		}
		return axes;
	}

	setVisibility(ids: string[]) {
		this.hiddenSeries = new Set(this.series.filter(s => !ids.includes(s.id)).map(s => s.id));
		this.visibilityChanged();
	}
	/** Replace an animated demo's validated samples without rebuilding axes, controls or visibility. */
	setSeriesPoints(points: Record<string, Point[]>) {
		if (!this.config) return;
		for (const series of this.series) {
			if (!Object.hasOwn(points, series.id)) continue;
			series.points = points[series.id];
			if (this.cursor?.series === series) {
				const p = series.points[nearest(series.points, this.cursor.point.x)];
				this.cursor = p?.y != null ? { series, point: p } : undefined;
			}
		}
		this.hover = undefined;
		this.q("[data-hover]").hidden = true;
		this.pointDataDirty = true; this.queue();
	}
	private get visible() { return this.series.filter(s => !this.hiddenSeries.has(s.id)); }
	private makeLegend() {
		const labels = this.series.map(s => {
			const label = document.createElement("label"), mark = document.createElement("i"), check = document.createElement("input");
			check.type = "checkbox"; check.value = s.id;
			mark.style.borderColor = s.color; mark.style.borderTopStyle = s.dash?.length ? "dashed" : "solid";
			mark.setAttribute("aria-hidden", "true");
			label.append(check, mark, document.createTextNode(s.label));
			return label;
		});
		this.q("[data-legend]").replaceChildren(...labels);
		this.syncLegend();
	}
	private syncLegend() {
		for (const check of this.querySelectorAll<HTMLInputElement>("[data-legend] input")) check.checked = !this.hiddenSeries.has(check.value);
		for (const button of this.querySelectorAll<HTMLButtonElement>("[data-preset]")) {
			const ids: string[] = JSON.parse(button.dataset.preset!);
			button.setAttribute("aria-pressed", String(ids.length === this.visible.length && ids.every(id => !this.hiddenSeries.has(id))));
		}
	}
	private visibilityChanged() {
		if (this.cursor && this.hiddenSeries.has(this.cursor.series.id)) this.cursor = undefined;
		this.setHover();
		this.syncLegend(); this.syncInspect(); this.describe(); this.queue();
	}
	private get aspectAvailable() {
		return this.config?.aspectRatio === "equal" && this.config.x.kind === "number" && this.config.axes.length === 1 &&
			this.xv.scale === "linear" && this.yv.scale === "linear" && this.xv.unit === this.yv.unit;
	}
	private syncToolbar() {
		const button = this.q<HTMLButtonElement>("[data-mode]");
		const here = zoomNames[this.mode], next = zoomNames[zoomModes[(zoomModes.indexOf(this.mode) + 1) % zoomModes.length]];
		button.dataset.activeMode = this.mode;
		button.setAttribute("aria-label", `Zoom ${here}. Alternar para zoom ${next}.`);
		button.title = `Zoom ${here} → ${next}`;
		if (!this.aspectAvailable) this.locked = false;
		this.q("[data-aspect-control]").hidden = !this.aspectAvailable;
		this.input("aspect").checked = this.locked;
		this.input("aspect").title = "Mesma escala nos dois eixos. Selecionar zoom de um só eixo desativa a trava.";
	}
	private sync() {
		if (!this.config) return;
		this.syncToolbar();
		this.select("axis").value = this.activeAxis;
		this.q("[data-axis-control]").hidden = this.config.axes.length < 2;
		this.q("[data-unit-control]").hidden = !isPower(this.yv.unit);
		if (isPower(this.yv.unit)) this.select("unit").value = this.yv.unit;
		this.syncBounds(true);
	}
	private syncBounds(force = false) {
		const id = this.select("bound-axis").value, view = this.axes.get(id);
		if (!view || !this.config) return;
		const scaleInput = this.select("bound-scale");
		if (force || scaleInput !== document.activeElement) scaleInput.value = view.scale;
		const flip = (value: number) => id === "x" && this.config!.x.kind === "time" ? new Date(value).toISOString() :
			String(Number((value * unitFactor(view.defaultUnit, view.unit)).toPrecision(12)));
		for (const [i, field] of [this.input("bound-min"), this.input("bound-max")].entries()) {
			if (force || field !== document.activeElement) field.value = flip(view.domain[i]);
		}
	}
	private setBounds(auto = false) {
		const id = this.select("bound-axis").value, view = this.axes.get(id);
		if (!view || !this.config) return;
		const scale = this.select("bound-scale").value as Scale;
		const time = id === "x" && this.config.x.kind === "time";
		try {
			if (scale === "log" && (time || !view.positive)) throw new Error(time ? "Datas usam escala temporal linear." : "Escala logarítmica indisponível: este eixo contém zero ou valores negativos.");
			const fields = auto ? [] : [this.input("bound-min").value.trim(), this.input("bound-max").value.trim()];
			const values = fields.map(value => !value ? null : time ? timestamp(value) : numeric(value.replace(",", ".")));
			if (!auto && fields.some((field,i) => field && (values[i] === null || !Number.isFinite(values[i])))) throw new Error("Informe limites numéricos ou datas válidas.");
			const factor = unitFactor(view.unit, view.defaultUnit);
			const defaults = scale === "log" ? view.logHome ?? view.auto : view.auto;
			const limit: Domain = auto ? defaults : [values[0] == null ? defaults[0] : values[0] * factor,
				values[1] == null ? defaults[1] : values[1] * factor];
			if (!validDomain(limit, scale) || !Number.isFinite(limit[1]-limit[0])) throw new Error("Informe mínimo menor que o máximo e valores positivos para a escala logarítmica.");
			view.base = view.domain = limit; view.scale = scale;
			this.error(); this.sync(); this.changedViewport();
		} catch (error) { this.error(error instanceof Error ? error.message : "Limites inválidos."); }
	}
	private reset() {
		for (const view of this.axes.values()) {
			view.base = view.domain = view.home; view.scale = view.defaultScale; view.unit = view.defaultUnit;
		}
		this.error(); this.sync(); this.changedViewport();
	}
	private changedViewport() {
		this.viewportDirty = true; this.queue();
	}
	private syncInspect() {
		if (!this.config) return;
		const select = this.select("inspect");
		const available = this.visible.filter(s => s.points.length > 0);
		if (!available.some(s => s.id === this.inspectId)) this.inspectId = available[0]?.id ?? "";
		if (Array.from(select.options).map(o => o.value).join("\0") !== available.map(s => s.id).join("\0")) {
			select.replaceChildren(...available.map(s => option(s.label, s.id)));
		}
		select.value = this.inspectId; select.disabled = !available.length;
		const points = available.find(s => s.id === this.inspectId)?.points;
		const [lo, hi] = this.xv.domain;
		if (points !== this.inspectSource || this.inspectDomain?.[0] !== lo || this.inspectDomain?.[1] !== hi) {
			this.inspectSource = points;
			this.inspectDomain = [lo,hi];
			this.inspect = points?.slice(lowerBound(points, lo), upperBound(points, hi)).filter(p => p.y !== null) ?? [];
		}
		const slider = this.input("point");
		slider.disabled = !this.inspect.length; slider.max = String(Math.max(0, this.inspect.length - 1));
		const current = this.cursor?.series.id === this.inspectId ? this.inspect.indexOf(this.cursor.point) : -1;
		slider.value = String(current < 0 ? 0 : current);
		slider.setAttribute("aria-valuetext", this.inspect[current < 0 ? 0 : current] ? xText(this.config.x, this.inspect[current < 0 ? 0 : current].x) : "Sem pontos na janela");
	}
	private choose(index: number) {
		const series = this.series.find(s => s.id === this.inspectId);
		const point = this.inspect[clamp(index, 0, this.inspect.length - 1)];
		if (series && point) this.pin({ series, point });
	}
	private pin(cursor: Cursor) {
		this.cursor = cursor; this.inspectId = cursor.series.id; this.syncInspect(); this.describe(); this.queue();
	}
	private describe() {
		const elem = this.q("[data-detail]");
		if (!this.cursor || !this.config) { elem.textContent = "Nenhum ponto selecionado."; return; }
		const { series, point } = this.cursor;
		const time = this.config.x.kind === "time" && typeof point.xRaw === "string" ? point.xRaw + ` · ${xText(this.config.x, point.x)} UTC` : xText(this.config.x, point.x);
		const unit = this.axes.get(series.axis)!.unit;
		const format = (x: number) => `${numberText(x * unitFactor(series.unit, unit))} ${unit}`.trim();
		const tags = [`${series.label} · ${time} · ${format(point.y!)}`];
		if (point.kind) tags.push(provenance[point.kind]);
		if (point.sourceX != null) tags.push(`Amostra de origem: ${xText(this.config.x, point.sourceX)}`);
		if (point.count != null) tags.push(`${point.count} ponto(s) na janela`);
		if (point.lower != null && point.upper != null) tags.push(`Mín. ${format(point.lower)} · Máx. ${format(point.upper)}`);
		const sameTime = this.visible.flatMap(s => {
			if (s.id === series.id) return [];
			const at = lowerBound(s.points, point.x), end = upperBound(s.points, point.x);
			if (end - at > 1) return [`${s.label}: ${end - at} amostras no instante`];
			const match = "value" in s ? s.value : end > at ? s.points[at].y : this.analyticalPoint(s,point.x)?.y;
			if (match == null) return [];
			const otherUnit = this.axes.get(s.axis)!.unit;
			return [`${s.label}: ${numberText(match * unitFactor(s.unit, otherUnit))} ${otherUnit}`.trim()];
		});
		const details = tags.join(" · ") + (sameTime.length ? ` | Mesmo X: ${sameTime.join("; ")}` : "");
		if (elem.textContent !== details) elem.textContent = details;
	}
	private error(message?: string) {
		const elem = this.q("[data-error]");
		elem.hidden = !message; elem.textContent = message ?? "";
	}
	private setHover(cursor?: Cursor) {
		if (!cursor && !this.hover) return;
		this.hover = cursor;
		const elem = this.q("[data-hover]");
		elem.hidden = !cursor;
		if (cursor && this.config) {
			const unit = this.axes.get(cursor.series.axis)!.unit;
			elem.textContent = `${cursor.series.label} · ${xText(this.config.x, cursor.point.x)} · ${numberText(cursor.point.y! * unitFactor(cursor.series.unit, unit))} ${unit}`.trim() +
				(cursor.point.kind === "calculated" ? " · Valor calculado" : "");
		}
		this.queue();
	}
	private hit(px: number, py: number) {
		const plot = this.plot;
		if (!plot || px < plot.left || px > plot.right || py < plot.top || py > plot.bottom) return;
		const t0 = plot.unX(Math.max(plot.left, px - 18)), t1 = plot.unX(Math.min(plot.right, px + 18));
		let best: Cursor | undefined, distance = 20;
		for (const series of this.visible) {
			const exact = this.analyticalPoint(series,plot.unX(px));
			if (exact) {
				const cy = plot.y(series.axis, exact.y!, series.unit), next = Math.abs(cy-py);
				if (next < distance && cy >= plot.top && cy <= plot.bottom) { distance = next; best = {series,point:exact}; }
				continue;
			}
			const start = lowerBound(series.points, t0);
			for (let n = start; n < series.points.length && series.points[n].x <= t1; n++) {
				const p = series.points[n];
				if (p.y == null) continue;
				const cy = plot.y(series.axis, p.y, series.unit);
				const next = Math.hypot(plot.x(p.x) - px, cy - py);
				if (next < distance && cy >= plot.top && cy <= plot.bottom) { distance = next; best = { series, point: p }; }
			}
		}
		return best;
	}
	private analyticalPoint(series: Series,x: number): Point | undefined {
		if (!("evaluate" in series) || !series.evaluate || !series.points.length || x < series.points[0].x || x > series.points.at(-1)!.x) return;
		const y = series.evaluate(x);
		if (Number.isFinite(y)) return {x,y,kind:"calculated"};
	}
	private move(from: {x:number;y:number}, to: {x:number;y:number}, factor: number, kind: "pan" | "zoom" | "touch-pan") {
		if (!this.config || !this.xv || !this.yv) return false;
		const mode = kind === "zoom" ? this.mode : this.config.pan ?? "xy";
		const apply = (view: AxisState, a: number, b: number, time = false) => {
			const domain = transformDomain(view.domain, view.base, view.scale, factor, a, b, time);
			if (domain[0] === view.domain[0] && domain[1] === view.domain[1]) return false;
			view.domain = domain;
			return true;
		};
		const x = hasX(mode) && apply(this.xv,from.x,to.x,this.config.x.kind === "time");
		const y = kind !== "touch-pan" && hasY(mode) && apply(this.yv,from.y,to.y);
		if (x || y) this.changedViewport();
		return x || y;
	}
	private zoomBox(box: Box) {
		const plot = this.plot;
		if (!plot || !this.config) return;
		const dx = Math.abs(box.x1-box.x0), dy = Math.abs(box.y1-box.y0);
		if (hasX(this.mode) && dx >= 5) this.xv.domain = transformDomain(this.xv.domain,this.xv.base,this.xv.scale,
			dx/(plot.right-plot.left), ((box.x0+box.x1)/2-plot.left)/(plot.right-plot.left),.5,this.config.x.kind === "time");
		if (hasY(this.mode) && Math.abs(box.y1-box.y0) >= 5) {
			this.yv.domain = transformDomain(this.yv.domain,this.yv.base,this.yv.scale,
				dy/(plot.bottom-plot.top), (plot.bottom-(box.y0+box.y1)/2)/(plot.bottom-plot.top),.5);
		}
		this.changedViewport();
	}
	private queue() {
		if (this.frame || !this.config || !this.isConnected) return;
		this.frame = requestAnimationFrame(() => {
			this.frame = 0;
			if (!this.config || !this.isConnected) return;
			const canvas = this.canvas, { width, height } = canvas.getBoundingClientRect();
			if (width < 100 || height < 80) return;
			if (this.locked && this.aspectAvailable) {
				const { left,right,top,bottom } = plotBounds(width,height,this.config,this.activeAxis);
				const [x,y] = equalDomains(this.xv.domain,this.yv.domain,right-left,bottom-top);
				if (x !== this.xv.domain || y !== this.yv.domain) {
					this.xv.domain = x; this.yv.domain = y; this.viewportDirty = true;
				}
			}
			if (this.viewportDirty || this.pointDataDirty) {
				if (this.viewportDirty) this.syncBounds();
				this.viewportDirty = this.pointDataDirty = false;
				this.syncInspect(); this.describe();
			}
			const dpi = Math.min(devicePixelRatio || 1, 2), w = Math.round(width * dpi), h = Math.round(height * dpi);
			if (canvas.width !== w) canvas.width = w;
			if (canvas.height !== h) canvas.height = h;
			const ctx = canvas.getContext("2d");
			if (!ctx) { this.error("O navegador não conseguiu desenhar o gráfico."); return; }
			ctx.setTransform(dpi, 0, 0, dpi, 0, 0);
			const display = (view: AxisState) => {
				const factor = unitFactor(view.defaultUnit, view.unit);
				return { domain: [view.domain[0] * factor, view.domain[1] * factor] as Domain, scale: view.scale, unit: view.unit };
			};
			this.plot = draw(ctx, width, height, this.config, display(this.xv),
				new Map(this.config.axes.map(axis => [axis.id, display(this.axes.get(axis.id)!)])), this.visible, this.activeAxis, this.hover ?? this.cursor, this.box);
			this.dispatchEvent(new CustomEvent("chart:draw"));
		});
	}
}
