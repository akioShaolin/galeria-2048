import { loadDataset, lowerBound, upperBound, nearest, normalizePoints, numeric, provenance, timestamp, unitFactor, validDomain, viewport } from "./data";
import type { ChartConfig, Domain, Mode, Point, Scale, Series } from "./data";
import { draw, numberText, xText } from "./render";
import type { Box, Cursor, Plot } from "./render";

type AxisState = { home: Domain; logHome?: Domain; base: Domain; domain: Domain; unit: string; defaultUnit: string; scale: Scale; defaultScale: Scale; positive: boolean };
type Drag = Box & { pointer: number; startX: Domain; startY: Domain; moved: boolean };
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const hasX = (mode: Mode) => mode === "x" || mode === "xy";
const hasY = (mode: Mode) => mode === "y" || mode === "xy";
const option = (label: string, value: string) => new Option(label, value);
const isPower = (unit: string) => ["W", "kW", "MW"].includes(unit);

function scaleSpace(scale: Scale) {
	return scale === "log" ? [Math.log, Math.exp] as const : [(v: number) => v, (v: number) => v] as const;
}
function padded(min: number, max: number, scale: Scale): Domain {
	if (!Number.isFinite(min) || !Number.isFinite(max)) return scale === "log" ? [1, 10] : [0, 1];
	if (min === max) return scale === "log" ? [min / 2, min * 2] : [min - 1, max + 1];
	const pad = (max - min) * .035;
	return [scale === "log" ? Math.max(min / 1.1, min - pad) : min - pad, max + pad];
}
function makeAxis(home: Domain, unit: string, scale: Scale, positive: boolean, logHome?: Domain): AxisState {
	if (!validDomain(home, scale)) throw new Error("Os limites configurados precisam estar em ordem e ser compatíveis com a escala.");
	if (scale === "log" && !positive) throw new Error("A escala logarítmica exige valores estritamente positivos.");
	return { home, logHome, base: home, domain: home, unit, defaultUnit: unit, scale, defaultScale: scale, positive };
}
function constrain(view: AxisState, domain: Domain): Domain {
	const [f, inv] = scaleSpace(view.scale);
	const [lo, hi] = view.base.map(f);
	const [start, end] = domain.map(f);
	const span = clamp(end - start, (hi - lo) * .01, hi - lo);
	const left = clamp(start, lo, hi - span);
	return [inv(left), inv(left + span)];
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
	private mode: Mode = "none";
	private plot?: Plot;
	private cursor?: Cursor;
	private hover?: Cursor;
	private drag?: Drag;
	private inspect: Point[] = [];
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
		on(this.select("mode"), "change", () => {
			this.mode = this.select("mode").value as Mode;
			this.drag = undefined;
			this.sync();
			this.queue();
		});
		on(this.select("axis"), "change", () => { this.activeAxis = this.select("axis").value; this.sync(); this.queue(); });
		on(this.select("unit"), "change", () => { if (!this.yv) return; this.yv.unit = this.select("unit").value; this.sync(); this.describe(); this.queue(); });
		on(this.q("[data-reset]"), "click", () => this.reset());
		for (const [key, enabled, state] of [["x", hasX, () => this.xv], ["y", hasY, () => this.yv]] as const) {
			const scale = this.input(`${key}-scale`), pan = this.input(`${key}-pan`);
			const change = () => {
				if (!enabled(this.mode) || !state()) return;
				const view = state();
				view.domain = viewport(view.base, +scale.value / 100, +pan.value / 100, view.scale);
				this.changedViewport();
			};
			on(scale, "input", change); on(pan, "input", change);
		}
		on(this.q("[data-bounds]"), "submit", event => { event.preventDefault(); this.setBounds(); });
		on(this.select("bound-axis"), "change", () => this.syncBounds());
		on(this.select("inspect"), "change", () => {
			this.inspectId = this.select("inspect").value;
			this.syncInspect();
			this.choose(+this.input("point").value);
		});
		on(this.input("point"), "input", () => this.choose(+this.input("point").value));
		on(this.q("[data-clear]"), "click", () => { this.cursor = undefined; this.describe(); this.queue(); });
		for (const button of this.querySelectorAll<HTMLButtonElement>("[data-preset]")) {
			on(button, "click", () => this.setVisibility(JSON.parse(button.dataset.preset!)));
		}
		on(this.canvas, "pointerdown", event => this.pointerDown(event as PointerEvent));
		on(this.canvas, "pointermove", event => this.pointerMove(event as PointerEvent));
		on(this.canvas, "pointerup", event => this.pointerUp(event as PointerEvent));
		on(this.canvas, "pointercancel", () => { this.drag = undefined; this.setHover(); this.queue(); });
		on(this.canvas, "pointerleave", () => this.setHover());
		on(this.canvas, "wheel", event => this.wheel(event as WheelEvent), false);
		on(this.canvas, "keydown", event => {
			const e = event as KeyboardEvent;
			if (!["ArrowLeft", "ArrowRight", "Home", "End", "Escape"].includes(e.key)) return;
			e.preventDefault();
			if (e.key === "Escape") { this.cursor = undefined; this.describe(); this.queue(); return; }
			const index = +this.input("point").value;
			this.choose(e.key === "Home" ? 0 : e.key === "End" ? this.inspect.length - 1 : this.cursor ? index + (e.key === "ArrowLeft" ? -1 : 1) : index);
		});
		this.observer = new ResizeObserver(() => this.queue());
		this.observer.observe(this.canvas);
		const cfg = this.q<HTMLScriptElement>("[data-config]").textContent;
		if (cfg) void this.setConfig(JSON.parse(cfg) as ChartConfig);
	}

	disconnectedCallback() {
		this.listeners?.abort(); this.listeners = undefined;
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
			if (preserveView && previousConfig) {
				for (const [id, view] of axes) {
					const old = saved.get(id);
					if (old && old.defaultUnit === view.defaultUnit && (old.scale === "linear" || view.positive)) {
						view.scale = old.scale; view.unit = old.unit;
						if (old.base !== old.home) view.base = old.base;
						if ((old.base !== old.home || old.domain.some((limit, i) => limit !== old.base[i])) &&
							validDomain(old.domain, view.scale) && validDomain(view.base, view.scale)) view.domain = constrain(view, old.domain);
					}
				}
			} else {
				this.hiddenSeries = new Set(series.filter(s => s.visible === false).map(s => s.id));
				this.mode = "none";
			}
			const selection = this.cursor;
			this.config = config; this.series = series; this.axes = axes;
			this.cursor = undefined; this.hover = undefined;
			if (!axes.has(this.activeAxis) || this.activeAxis === "x") this.activeAxis = config.axes[0].id;
			this.select("axis").replaceChildren(...config.axes.map(a => option(a.label, a.id)));
			this.select("bound-axis").replaceChildren(option(config.x.label, "x"), ...config.axes.map(a => option(a.label, a.id)));
			this.makeLegend();
			this.sync(); this.syncInspect();
			if (selection && preserveView) {
				const matching = series.find(s => s.id === selection.series.id && !this.hiddenSeries.has(s.id));
				const p = matching?.points[nearest(matching.points, selection.point.x)];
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
		const axes = new Map([["x", makeAxis(config.x.range ?? bounds, config.x.unit ?? "", xScale, xmin > 0,
			xmin > 0 ? (xmin < xmax ? [xmin, xmax] : padded(xmin, xmax, "log")) : undefined)]]);
		for (const axis of config.axes) {
			const [min, max] = limits.get(axis.id)!;
			const scale = axis.scale ?? "linear";
			axes.set(axis.id, makeAxis(axis.range ?? padded(min, max, scale), axis.unit, scale, min > 0, min > 0 ? padded(min, max, "log") : undefined));
		}
		return axes;
	}

	setVisibility(ids: string[]) {
		this.hiddenSeries = new Set(this.series.filter(s => !ids.includes(s.id)).map(s => s.id));
		this.visibilityChanged();
	}
	private get visible() { return this.series.filter(s => !this.hiddenSeries.has(s.id)); }
	private makeLegend() {
		const labels = this.series.map(s => {
			const label = document.createElement("label"), mark = document.createElement("i"), check = document.createElement("input");
			check.type = "checkbox"; check.value = s.id;
			mark.style.borderColor = s.color; mark.style.borderTopStyle = s.dash?.length ? "dashed" : "solid";
			mark.setAttribute("aria-hidden", "true");
			check.addEventListener("change", () => {
				if (check.checked) this.hiddenSeries.delete(s.id);
				else this.hiddenSeries.add(s.id);
				this.visibilityChanged();
			}, { signal: this.listeners?.signal });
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
	private sync() {
		if (!this.config) return;
		this.select("mode").value = this.mode;
		this.select("axis").value = this.activeAxis;
		this.q("[data-axis-control]").hidden = this.config.axes.length < 2;
		this.q("[data-unit-control]").hidden = !isPower(this.yv.unit);
		if (isPower(this.yv.unit)) this.select("unit").value = this.yv.unit;
		this.q("[data-drag-control]").hidden = this.mode === "none";
		this.q("[data-x-controls]").hidden = !hasX(this.mode);
		this.q("[data-y-controls]").hidden = !hasY(this.mode);
		this.canvas.style.touchAction = this.mode === "none" ? "pan-y" : "none";
		this.syncSliders("x", this.xv); this.syncSliders("y", this.yv); this.syncBounds();
	}
	private syncSliders(name: string, view: AxisState) {
		const [f] = scaleSpace(view.scale);
		const [a, b] = view.base.map(f), [u, v] = view.domain.map(f);
		const fraction = (v - u) / (b - a);
		this.input(`${name}-scale`).value = String(Math.round(clamp(fraction, .01, 1) * 100));
		this.input(`${name}-pan`).value = String(Math.round((fraction < .999 ? clamp((u - a) / (b - a - (v - u)), 0, 1) : 0) * 100));
	}
	private syncBounds() {
		const id = this.select("bound-axis").value, view = this.axes.get(id);
		if (!view || !this.config) return;
		this.select("bound-scale").value = view.scale;
		const flip = (value: number) => id === "x" && this.config!.x.kind === "time" ? new Date(value).toISOString() : String(value * unitFactor(view.defaultUnit, view.unit));
		this.input("bound-min").placeholder = flip(view.base[0]); this.input("bound-max").placeholder = flip(view.base[1]);
		const automatic = view.base === view.home || view.base === view.logHome;
		this.input("bound-min").value = automatic ? "" : flip(view.base[0]);
		this.input("bound-max").value = automatic ? "" : flip(view.base[1]);
	}
	private setBounds() {
		const id = this.select("bound-axis").value, view = this.axes.get(id);
		if (!view || !this.config) return;
		const scale = this.select("bound-scale").value as Scale;
		const time = id === "x" && this.config.x.kind === "time";
		try {
			if (scale === "log" && (time || !view.positive)) throw new Error(time ? "Datas usam escala temporal linear." : "Escala logarítmica indisponível: este eixo contém zero ou valores negativos.");
			const fields = [this.input("bound-min").value.trim(), this.input("bound-max").value.trim()];
			const values = fields.map(value => !value ? null : time ? timestamp(value) : numeric(value.replace(",", ".")));
			const factor = unitFactor(view.unit, view.defaultUnit);
			const defaults = scale === "log" && !validDomain(view.home, "log") && view.logHome ? view.logHome : view.home;
			const limit: Domain = [values[0] == null ? defaults[0] : values[0] * factor, values[1] == null ? defaults[1] : values[1] * factor];
			if (!validDomain(limit, scale)) throw new Error("Informe mínimo menor que o máximo e valores positivos para a escala logarítmica.");
			view.base = fields.every(x => !x) ? defaults : limit;
			view.domain = view.base; view.scale = scale;
			this.error(); this.sync(); this.changedViewport();
		} catch (error) { this.error(error instanceof Error ? error.message : "Limites inválidos."); }
	}
	private reset() {
		for (const view of this.axes.values()) {
			view.base = view.domain = view.home; view.scale = view.defaultScale; view.unit = view.defaultUnit;
		}
		this.mode = "none"; this.cursor = undefined;
		this.error(); this.sync(); this.changedViewport();
	}
	private changedViewport() {
		this.syncSliders("x", this.xv); this.syncSliders("y", this.yv);
		this.syncInspect(); this.describe(); this.queue();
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
		const points = available.find(s => s.id === this.inspectId)?.points ?? [];
		const [lo, hi] = this.xv.domain;
		this.inspect = points.slice(lowerBound(points, lo), upperBound(points, hi)).filter(p => p.y !== null);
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
			const match = "value" in s ? s.value : end > at ? s.points[at].y : null;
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
			elem.textContent = `${cursor.series.label} · ${xText(this.config.x, cursor.point.x)} · ${numberText(cursor.point.y! * unitFactor(cursor.series.unit, unit))} ${unit}`.trim();
		}
		this.queue();
	}
	private position(e: MouseEvent) {
		const rect = this.canvas.getBoundingClientRect();
		return { x: e.clientX - rect.left, y: e.clientY - rect.top };
	}
	private hit(px: number, py: number) {
		const plot = this.plot;
		if (!plot || px < plot.left || px > plot.right || py < plot.top || py > plot.bottom) return;
		const t0 = plot.unX(Math.max(plot.left, px - 18)), t1 = plot.unX(Math.min(plot.right, px + 18));
		let best: Cursor | undefined, distance = 20;
		for (const series of this.visible) {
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
	private pointerDown(e: PointerEvent) {
		if (!this.plot || this.mode === "none" || e.button !== 0) return;
		const { x, y } = this.position(e);
		if (x < this.plot.left || x > this.plot.right || y < this.plot.top || y > this.plot.bottom) return;
		this.canvas.setPointerCapture(e.pointerId);
		this.drag = { x0: x, y0: y, x1: x, y1: y, pointer: e.pointerId, startX: [...this.xv.domain], startY: [...this.yv.domain], moved: false };
		this.setHover();
	}
	private pointerMove(e: PointerEvent) {
		const plot = this.plot;
		if (!plot) return;
		const { x, y } = this.position(e), d = this.drag;
		if (!d) { if (e.pointerType !== "touch") this.setHover(this.hit(x, y)); return; }
		if (d.pointer !== e.pointerId) return;
		d.x1 = clamp(x, plot.left, plot.right); d.y1 = clamp(y, plot.top, plot.bottom);
		if (Math.hypot(x - d.x0, y - d.y0) >= 4) d.moved = true;
		if (d.moved && this.select("drag").value === "pan") {
			const pan = (view: AxisState, start: Domain, movement: number) => {
				const [f, inv] = scaleSpace(view.scale);
				const shift = (f(start[1]) - f(start[0])) * movement;
				view.domain = constrain(view, [inv(f(start[0]) + shift), inv(f(start[1]) + shift)]);
			};
			if (hasX(this.mode)) pan(this.xv, d.startX, (d.x0 - x) / (plot.right - plot.left));
			if (hasY(this.mode)) pan(this.yv, d.startY, (y - d.y0) / (plot.bottom - plot.top));
			this.changedViewport();
		} else this.queue();
	}
	private pointerUp(e: PointerEvent) {
		const d = this.drag, plot = this.plot;
		this.drag = undefined;
		if (d && plot && d.pointer === e.pointerId && d.moved) {
			if (this.select("drag").value === "box") {
				if (hasX(this.mode) && Math.abs(d.x1 - d.x0) >= 4) this.xv.domain = constrain(this.xv, [plot.unX(Math.min(d.x1, d.x0)), plot.unX(Math.max(d.x1, d.x0))]);
				if (hasY(this.mode) && Math.abs(d.y1 - d.y0) >= 4) {
					const factor = unitFactor(this.yv.unit, this.yv.defaultUnit);
					this.yv.domain = constrain(this.yv, [plot.unY(this.activeAxis, Math.max(d.y1, d.y0)) * factor, plot.unY(this.activeAxis, Math.min(d.y1, d.y0)) * factor]);
				}
			}
			this.changedViewport();
		} else {
			const { x, y } = this.position(e);
			const result = this.hit(x, y);
			if (result) this.pin(result);
		}
	}
	private wheel(e: WheelEvent) {
		const plot = this.plot;
		if (this.mode === "none" || !e.ctrlKey || !plot) return;
		const { x, y } = this.position(e);
		if (x < plot.left || x > plot.right || y < plot.top || y > plot.bottom) return;
		e.preventDefault();
		const zoom = (view: AxisState, ratio: number) => {
			const [f, inv] = scaleSpace(view.scale), [a, b] = view.domain.map(f);
			const span = (b - a) * (e.deltaY < 0 ? .83 : 1.2);
			const start = a + (b - a - span) * ratio;
			view.domain = constrain(view, [inv(start), inv(start + span)]);
		};
		if (hasX(this.mode)) zoom(this.xv, (x - plot.left) / (plot.right - plot.left));
		if (hasY(this.mode)) zoom(this.yv, (plot.bottom - y) / (plot.bottom - plot.top));
		this.changedViewport();
	}
	private queue() {
		if (this.frame || !this.config || !this.isConnected) return;
		this.frame = requestAnimationFrame(() => {
			this.frame = 0;
			if (!this.config || !this.isConnected) return;
			const canvas = this.canvas, { width, height } = canvas.getBoundingClientRect();
			if (width < 100 || height < 80) return;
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
			const box = this.drag?.moved && this.select("drag").value === "box" ? this.drag : undefined;
			this.plot = draw(ctx, width, height, this.config, display(this.xv),
				new Map(this.config.axes.map(axis => [axis.id, display(this.axes.get(axis.id)!)])), this.visible, this.activeAxis, this.hover ?? this.cursor, box);
			this.dispatchEvent(new CustomEvent("chart:draw"));
		});
	}
}
