import { clamp, wheelZoom } from "./viewport";
import type { Box, Plot } from "./render";

type Pixel = { x: number; y: number };
type Finger = { start: Pixel; current: Pixel; type: string; moved: boolean };
type ViewChange = (from: Pixel, to: Pixel, factor: number, kind: "pan" | "zoom" | "touch-pan") => boolean;
type Hooks = {
	plot: () => Plot | undefined;
	move: ViewChange;
	boxEnabled: () => boolean;
	drawBox: (box?: Box) => void;
	zoomBox: (box: Box) => void;
	select: (x: number, y: number) => void;
	hover: (x?: number, y?: number) => void;
};

/** Pointer coordinates remain in CSS pixels; the controller owns the axis modes. */
export function bindPlotGestures(canvas: HTMLCanvasElement, hooks: Hooks, signal: AbortSignal) {
	const fingers = new Map<number, Finger>();
	let multi = false;
	const pos = (e: MouseEvent): Pixel => {
		const r = canvas.getBoundingClientRect();
		return { x: e.clientX - r.left, y: e.clientY - r.top };
	};
	const inside = (p: Pixel, g: Plot) => p.x >= g.left && p.x <= g.right && p.y >= g.top && p.y <= g.bottom;
	const unit = (p: Pixel, g: Plot): Pixel => ({ x: (p.x - g.left) / (g.right - g.left), y: (g.bottom - p.y) / (g.bottom - g.top) });
	const box = (a: Pixel, b: Pixel, g: Plot): Box => ({
		x0: a.x, y0: a.y, x1: clamp(b.x, g.left, g.right), y1: clamp(b.y, g.top, g.bottom),
	});
	const pair = () => {
		const a = [...fingers.values()].filter(f => f.type === "touch").slice(0, 2).map(f => f.current);
		return a.length < 2 ? undefined : {
			p: { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 },
			d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y),
		};
	};
	canvas.addEventListener("pointerdown", e => {
		const g = hooks.plot(), p = pos(e);
		if (!g || !inside(p, g) || e.button !== 0 || (e.pointerType !== "touch" && fingers.size)) return;
		fingers.set(e.pointerId, { start: p, current: p, moved: false, type: e.pointerType });
		canvas.setPointerCapture(e.pointerId);
		if (fingers.size > 1) multi = true;
		hooks.hover();
	}, { signal });
	canvas.addEventListener("pointermove", e => {
		const g = hooks.plot(); if (!g) return;
		const p = pos(e), f = fingers.get(e.pointerId);
		if (!f) { if (e.pointerType !== "touch" && !fingers.size) hooks.hover(p.x, p.y); return; }
		const before = pair(), old = f.current;
		f.current = p;
		if (before) {
			const next = pair()!;
			if (before.d > 6 && next.d > 6) hooks.move(unit(before.p, g), unit(next.p, g), clamp(before.d / next.d, .5, 2), "zoom");
			return;
		}
		if (multi) return; // a remaining finger does not re-anchor/jump after a pinch
		const dx = p.x - f.start.x, dy = p.y - f.start.y;
		if (!f.moved && Math.hypot(dx, dy) < 5) return;
		if (f.type === "touch" && !f.moved && Math.abs(dy) > Math.abs(dx)) return;
		const origin = f.moved ? old : f.start;
		f.moved = true;
		if (f.type !== "touch" && hooks.boxEnabled()) hooks.drawBox(box(f.start, p, g));
		else hooks.move(unit(origin, g), unit(p, g), 1, f.type === "touch" ? "touch-pan" : "pan");
	}, { signal });
	const finish = (e: PointerEvent, accepted: boolean) => {
		const f = fingers.get(e.pointerId), g = hooks.plot(), p = pos(e);
		if (!f) return;
		fingers.delete(e.pointerId);
		if (accepted && g && !multi) {
			if (f.moved && f.type !== "touch" && hooks.boxEnabled()) hooks.zoomBox(box(f.start, p, g));
			else if (!f.moved && Math.hypot(p.x - f.start.x, p.y - f.start.y) < 5 && inside(p, g)) hooks.select(p.x, p.y);
		}
		if (!fingers.size) multi = false;
		hooks.drawBox();
	};
	canvas.addEventListener("pointerup", e => finish(e, true), { signal });
	canvas.addEventListener("pointercancel", e => finish(e, false), { signal });
	canvas.addEventListener("lostpointercapture", e => finish(e, false), { signal });
	canvas.addEventListener("pointerleave", () => hooks.hover(), { signal });
	canvas.addEventListener("wheel", e => {
		if (e.ctrlKey || e.metaKey || e.altKey || !e.cancelable || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
		const g = hooks.plot(), p = pos(e);
		if (!g || !inside(p, g)) return;
		const anchor = unit(p, g);
		if (hooks.move(anchor, anchor, wheelZoom(e.deltaY, e.deltaMode), "zoom")) e.preventDefault();
	}, { signal, passive: false });
	return () => {
		const ids = [...fingers.keys()];
		fingers.clear(); multi = false;
		for (const id of ids) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
		hooks.drawBox();
	};
}
