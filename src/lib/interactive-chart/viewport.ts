import type { Domain, Scale } from "./data.ts";

export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
export const scaleSpace = (scale: Scale) => scale === "log"
	? [Math.log, Math.exp] as const : [(v: number) => v, (v: number) => v] as const;

/** Map the coordinate under the old anchor to the new anchor, in axis space. */
export function transformDomain(domain: Domain, home: Domain, scale: Scale, factor: number, from: number, to: number, temporal = false): Domain {
	const [f, inv] = scaleSpace(scale);
	const left = f(domain[0]), span = f(domain[1]) - left;
	const reference = f(home[1]) - f(home[0]);
	const min = Math.max(reference * 1e-6, temporal ? .01 : Number.MIN_VALUE);
	const next = clamp(span * factor, min, Math.max(reference * 32, min));
	const anchor = left + span * from;
	const start = anchor - next * to;
	const stop = start + next;
	const output: Domain = [inv(start), inv(stop)];
	if (!(output[0] < output[1]) || !output.every(Number.isFinite)
		|| (scale === "log" && output[0] <= 0) || (temporal && output.some(x => Math.abs(x) > 8.64e15))) return domain;
	return output;
}

/** Expand the smaller view in screen units, without clipping the configured view. */
export function equalDomains(x: Domain, y: Domain, width: number, height: number): [Domain, Domain] {
	if (!(width > 0 && height > 0)) return [x, y];
	const sx = x[1] - x[0], sy = y[1] - y[0], dx = Math.max(sx, sy * width / height), dy = Math.max(sy, sx * height / width);
	const expand = (domain: Domain, span: number, next: number): Domain => {
		const pad = (next - span) / 2;
		return pad <= span * 1e-10 ? domain : [domain[0] - pad, domain[1] + pad];
	};
	return [expand(x, sx, dx), expand(y, sy, dy)];
}

export const wheelPixels = (delta: number, mode: number) => delta * (mode === 1 ? 16 : mode === 2 ? 120 : 1);
export const wheelZoom = (delta: number, mode: number) => Math.exp(clamp(wheelPixels(delta, mode) * .0027, -.28, .28));
