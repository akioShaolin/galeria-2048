import { lineBuckets, lowerBound, upperBound, unitFactor } from "./data";
import type { ChartConfig, Domain, Point, Scale, Series } from "./data";

export type View = { domain: Domain; scale: Scale; unit: string };
export type Plot = {
	left: number; right: number; top: number; bottom: number;
	x: (value: number) => number; unX: (pixel: number) => number;
	y: (axis: string, value: number, unit: string) => number;
	unY: (axis: string, pixel: number) => number;
};
export type Cursor = { series: Series; point: Point };
export type Box = { x0: number; y0: number; x1: number; y1: number };

const decimals = new Intl.NumberFormat("pt-BR", { maximumSignificantDigits: 7 });
const dateTick = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const dayTick = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
export const numberText = (value: number) => decimals.format(value === 0 ? 0 : value);
function elapsed(value: number, showSeconds: boolean) {
	const n = Math.round(Math.abs(value)), minutes = String(Math.floor(n / 60) % 60).padStart(2, "0");
	return `${value < 0 ? "−" : ""}${Math.floor(n / 3600)}:${minutes}${showSeconds ? `:${String(n % 60).padStart(2, "0")}` : ""}`;
}
export const xText = (config: ChartConfig["x"], value: number) => config.kind === "time" ? new Date(value).toISOString() :
	config.display === "elapsed" ? elapsed(value, true) : `${numberText(value)}${config.unit ? ` ${config.unit}` : ""}`;

function transform(scale: Scale) {
	return scale === "log" ? { val: Math.log, inv: Math.exp } : { val: (x: number) => x, inv: (x: number) => x };
}
export function mapper(domain: Domain, start: number, end: number, scale: Scale) {
	const { val, inv } = transform(scale);
	const lo = val(domain[0]), extent = val(domain[1]) - lo;
	return {
		project: (x: number) => start + (val(x) - lo) * (end - start) / extent,
		unproject: (px: number) => inv(lo + (px - start) * extent / (end - start)),
	};
}

function ticks(view: View, n: number, duration = false) {
	const { val, inv } = transform(view.scale);
	const [lo, hi] = view.domain.map(val);
	if (view.scale === "linear") {
		const rough = (hi - lo) / n, magnitude = 10 ** Math.floor(Math.log10(rough));
		const step = (duration ? [1, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 14400, 21600, 43200, 86400].find(x => x >= rough) : 0) ||
			[1, 2, 2.5, 5, 10].find(x => x * magnitude >= rough)! * magnitude;
		const found: number[] = [];
		for (let k = Math.ceil(lo / step); k <= Math.floor(hi / step) && found.length <= n + 1; k++) found.push(k * step);
		if (found.length >= 2) return found;
	}
	return Array.from({ length: n + 1 }, (_, i) => inv(lo + (hi - lo) * i / n));
}

function runs(points: Point[], domain: Domain, gap = Infinity) {
	const groups: Point[][] = [];
	let run: Point[] = [];
	const start = Math.max(0, lowerBound(points, domain[0]) - 1);
	const end = Math.min(points.length, upperBound(points, domain[1]) + 1);
	for (let i = start; i < end; i++) {
		const p = points[i], prev = run.at(-1);
		if (p.y === null || p.gapBefore || (prev && p.x - prev.x > gap)) {
			if (run.length) groups.push(run);
			run = [];
		}
		if (p.y !== null) run.push(p);
	}
	if (run.length) groups.push(run);
	return groups;
}

export function draw(
	ctx: CanvasRenderingContext2D, width: number, height: number, config: ChartConfig,
	xView: View, yViews: Map<string, View>, series: Series[], activeAxis: string, cursor?: Cursor, box?: Box,
): Plot {
	// On narrow screens use the active Y axis, not unreadably compressed labels.
	const others = config.axes.filter(a => a.id !== activeAxis);
	const additional = width >= 570 ? others.slice(0, Math.floor((width - 480) / 72)) : [];
	const displayed = [config.axes.find(a => a.id === activeAxis)!, ...additional];
	const left = width < 420 ? 61 : 83, right = Math.max(left + 15, width - 19 - additional.length * 72);
	const top = 31, bottom = height - 42;
	const xt = mapper(xView.domain, left, right, xView.scale);
	const yMaps = new Map([...yViews].map(([id, view]) => [id, mapper(view.domain, bottom, top, view.scale)]));
	const plot: Plot = {
		left, right, top, bottom, x: xt.project, unX: xt.unproject,
		y: (axis, y, unit) => yMaps.get(axis)!.project(y * unitFactor(unit, yViews.get(axis)!.unit)),
		unY: (axis, py) => yMaps.get(axis)!.unproject(py),
	};
	ctx.clearRect(0, 0, width, height);
	ctx.font = "14px monospace";
	ctx.strokeStyle = "#293238"; ctx.fillStyle = "#9da9af"; ctx.lineWidth = 1; ctx.setLineDash([]);
	for (const [i, axis] of displayed.entries()) {
		const view = yViews.get(axis.id)!;
		const axisX = i === 0 ? left : right + (i - 1) * 72;
		ctx.textAlign = i === 0 ? "right" : "left";
		for (const value of ticks(view, 4)) {
			const y = yMaps.get(axis.id)!.project(value);
			ctx.beginPath();
			ctx.moveTo(i === 0 ? left : axisX, y);
			ctx.lineTo(i === 0 ? right : axisX + 4, y);
			ctx.stroke();
			ctx.fillText(numberText(value), axisX + (i === 0 ? -7 : 7), y + 4, i === 0 ? left - 9 : 66);
		}
		ctx.textAlign = "left";
		ctx.fillText(view.unit ? `${axis.label} (${view.unit})` : axis.label, i ? axisX + 4 : left, 17, i ? 70 : right - left);
	}
	ctx.textAlign = "center";
	const duration = config.x.display === "elapsed", short = xView.domain[1] - xView.domain[0] < 600;
	for (const value of ticks(xView, width < 575 ? 3 : 6, duration)) {
		const x = plot.x(value);
		ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke();
		const text = config.x.kind === "time"
			? (xView.domain[1] - xView.domain[0] >= 86400000 ? dayTick : dateTick).format(value)
			: duration ? elapsed(value, short) : numberText(value);
		ctx.fillText(text, x, bottom + 18, width < 575 ? 76 : 111);
	}
	ctx.fillText(config.x.label + (config.x.kind === "time" ? " (UTC)" : duration ? (short ? " (h:min:s)" : " (h:min)") : config.x.unit ? ` (${config.x.unit})` : ""), (left + right) / 2, height - 5, right - left);
	ctx.strokeRect(left, top, right - left, bottom - top);

	ctx.save();
	ctx.beginPath(); ctx.rect(left, top, right - left, bottom - top); ctx.clip();
	ctx.fillStyle = "#ff8a0024";
	for (const [a, b] of config.shadedX ?? []) {
		const l = plot.x(Math.max(a, xView.domain[0])), r = plot.x(Math.min(b, xView.domain[1]));
		if (r > l && Number.isFinite(l) && Number.isFinite(r)) ctx.fillRect(l, top, r - l, bottom - top);
	}
	for (const item of series) {
		const py = (n: number) => plot.y(item.axis, n, item.unit);
		ctx.lineWidth = 1.6;
		ctx.strokeStyle = ctx.fillStyle = item.color;
		ctx.setLineDash(item.dash ?? []);
		if ("value" in item) {
			const y = py(item.value);
			ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke();
			continue;
		}
		const width = Math.ceil(right - left);
		const special = item.type === "band" || item.type === "whisker" || item.type === "scatter" || item.type === "stem";
		const groups = special ? runs(item.points, xView.domain, item.gap)
			: lineBuckets(item.points, xView.domain, width, t => plot.x(t) - left, item.gap);
		for (const group of groups) {
			if (item.type === "stem") {
				const view = yViews.get(item.axis)!;
				const base = Math.max(view.domain[0], Math.min(view.domain[1], (item.baseline ?? 0) * unitFactor(item.unit, view.unit)));
				const y0 = yMaps.get(item.axis)!.project(base);
				ctx.beginPath();
				for (const p of group) {
					const x = plot.x(p.x);
					ctx.moveTo(x, y0); ctx.lineTo(x, py(p.y!));
				}
				ctx.stroke();
				continue;
			}
			if (item.type === "band") {
				ctx.beginPath();
				group.forEach((p, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, plot.x(p.x), py(p.upper!)));
				for (let i = group.length - 1; i >= 0; i--) ctx.lineTo(plot.x(group[i].x), py(group[i].lower!));
				ctx.closePath(); ctx.globalAlpha = .2; ctx.fill(); ctx.globalAlpha = 1;
			}
			if (item.type !== "scatter" && item.type !== "whisker") {
				ctx.beginPath();
				group.forEach((p, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, plot.x(p.x), py(p.y!)));
				ctx.stroke();
			}
			if (item.type === "scatter" || item.type === "line-points" || item.type === "whisker" || group.length === 1) {
				for (const p of group) {
					const x = plot.x(p.x), y = py(p.y!);
					if (item.type === "whisker") {
						const a = py(p.lower!), b = py(p.upper!);
						ctx.beginPath(); ctx.moveTo(x, a); ctx.lineTo(x, b);
						ctx.moveTo(x - 3, a); ctx.lineTo(x + 3, a); ctx.moveTo(x - 3, b); ctx.lineTo(x + 3, b);
						ctx.stroke();
					}
					ctx.beginPath(); ctx.arc(x, y, 2.7, 0, Math.PI * 2); ctx.fill();
				}
			}
		}
	}
	if (cursor?.point.y != null) {
		const x = plot.x(cursor.point.x), y = plot.y(cursor.series.axis, cursor.point.y, cursor.series.unit);
		ctx.strokeStyle = "#f0f2f2"; ctx.fillStyle = cursor.series.color; ctx.lineWidth = 1;
		ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke();
		ctx.setLineDash([]); ctx.beginPath(); ctx.arc(x, y, 5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
	}
	if (box) {
		ctx.fillStyle = "#00d9ff29"; ctx.strokeStyle = "#00d9ff"; ctx.setLineDash([5, 4]);
		ctx.fillRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
		ctx.strokeRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
	}
	ctx.restore();
	return plot;
}
