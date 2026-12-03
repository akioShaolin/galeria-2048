import type { Domain, Scale } from "./data.ts";

const elapsedSteps = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 14400, 21600, 43200, 86400, 172800, 604800, 1209600, 2419200];
const nice = (rough: number) => {
	const magnitude = 10 ** Math.floor(Math.log10(rough));
	return ([1, 2, 5, 10].find(x => x >= rough / magnitude) ?? 10) * magnitude;
};
function multiples(lo: number, hi: number, step: number, limit = 96) {
	if (!(step > 0 && Number.isFinite(step))) return [];
	const first = Math.ceil(lo / step - 1e-10), last = Math.floor(hi / step + 1e-10);
	const result: number[] = [];
	for (let i = 0; i < limit && first + i <= last; i++) {
		const v = (first + i) * step;
		if (v >= lo - step * 1e-8 && v <= hi + step * 1e-8 && v !== result.at(-1)) result.push(v);
	}
	return result;
}
export function gridTicks(domain: Domain, scale: Scale, labels: number, time: "number" | "elapsed" | "date" = "number") {
	const [lo, hi] = domain;
	if (scale === "log") {
		const a = Math.log10(lo), b = Math.log10(hi);
		if (!(b > a)) return { major: [], minor: [] };
		const stride = Math.max(1, Math.ceil((b - a) / labels));
		let major = multiples(a, b, stride).map(k => 10 ** k);
		const minor: number[] = [];
		if (stride === 1) {
			for (let k = Math.floor(a); k <= Math.floor(b); k++) for (const m of (b - a <= 3 ? [2,3,4,5,6,7,8,9] : [2,5])) {
				const x = m * 10 ** k;
				if (x > lo && x < hi) minor.push(x);
			}
			if (major.length < 2) {
				major = [...major, ...minor.filter(x => [2,5].some(m => Math.abs(Math.log10(x / m) - Math.round(Math.log10(x / m))) < 1e-8))].sort((p,q) => p-q);
			}
		}
		if (major.length < 2) major = multiples(lo, hi, nice((hi-lo)/labels));
		return { major: major.length ? major : [lo, hi], minor: minor.filter(x => !major.includes(x)) };
	}
	const rough = (hi - lo) / labels;
	const unit = time === "date" ? 1000 : 1;
	const step = (time === "number" || rough < unit ? undefined : elapsedSteps.find(s => s * unit >= rough)) ?? 0;
	const interval = step ? step * unit : nice(rough);
	const major = multiples(lo, hi, interval);
	const minor = multiples(lo, hi, interval / 5).filter(v => Math.abs(v / interval - Math.round(v / interval)) > 1e-7);
	return { major: major.length ? major : [lo, hi], minor };
}
