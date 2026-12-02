import drawing from "../../data/spectral-epicycles.json";

export const logoStages = [
	{ label: "01 / A FUNDAMENTAL", order: 1, weight: 1 },
	{ label: "02 / HARMÔNICAS", order: 2, weight: .2 },
	{ label: "03 / O INFINITO", order: 2, weight: .65 },
	{ label: "04 / ESPECTRO AUDÍVEL", order: 3, weight: .45 },
	{ label: "05 / 3ª HARMÔNICA", order: 4, weight: .75 },
	{ label: "06 / ESPECTRO VISÍVEL", order: 7, weight: .75 },
	{ label: "07 / LIMITE", order: 16, weight: 1 },
	{ label: "08 / EPÍLOGO", order: 120, weight: 1 },
] as const;

export const contours = drawing.contours;
// The largest outline of each glyph opens the sequence; the double borders
// and the internal loops enter later as separate, already closed paths.
const entryChapter: Record<string, number> = {
	"contour-01": 1, "contour-04": 1, "contour-06": 1, "contour-10": 1, "contour-14": 1,
	"contour-07": 5,
	"contour-11": 6, "contour-15": 6, "contour-17": 6,
	"contour-02": 7, "contour-03": 7, "contour-05": 7, "contour-09": 7, "contour-13": 7,
};
export const logoOpacity = (stage: number) => contours.map(({ id }) => Number(stage + 1 >= (entryChapter[id] ?? 8)));
const [x, y, w, h] = drawing.viewBox;
export const logoViewBox = [x - 2, y - 2, w + 4, h + 4].join(" ");
const tau = 2 * Math.PI, steps = 512;

export type LogoCurves = Float64Array[];
type LogoStage = typeof logoStages[number];
const cache = new Map<LogoStage, LogoCurves>();

export function logoCurves(stage: LogoStage): LogoCurves {
	const cached = cache.get(stage);
	if (cached) return cached;
	const { order, weight } = stage;
	const [dx, dy] = drawing.translation;
	const curves = contours.map(({ closed, coefficients }) => {
		const rotors = coefficients.filter(([k]) => Math.abs(k) <= order).map(([k, re, im]) => {
			const angle = tau * k * (closed ? 1 : .5) / steps;
			const gain = Math.abs(k) === order ? weight : 1;
			return { re: re * gain, im: im * gain, cos: Math.cos(angle), sin: Math.sin(angle) };
		});
		const coords = new Float64Array((closed ? steps : steps + 1) * 2);
		for (let i = 0; i < coords.length; i += 2) {
			let x = 0, y = 0;
			for (const r of rotors) {
				x += r.re; y += r.im;
				const nextRe = r.re * r.cos - r.im * r.sin;
				r.im = r.re * r.sin + r.im * r.cos;
				r.re = nextRe;
			}
			coords[i] = drawing.scale * x + dx; coords[i + 1] = drawing.scale * y + dy;
		}
		return coords;
	});
	cache.set(stage, curves);
	return curves;
}

export function logoPaths(curves: LogoCurves, opacity: number[], from = curves, blend = 1) {
	return curves.map((curve, index) => {
		if (opacity[index] === 0) return "";
		const start = from[index];
		let path = "";
		for (let i = 0; i < curve.length; i += 2) {
			const x = start[i] + (curve[i] - start[i]) * blend;
			const y = start[i + 1] + (curve[i + 1] - start[i + 1]) * blend;
			path += `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`;
		}
		return contours[index].closed ? path + "Z" : path;
	});
}

export function blendLogoCurves(from: LogoCurves, to: LogoCurves, blend: number): LogoCurves {
	return to.map((curve, index) => curve.map((value, i) => from[index][i] + (value - from[index][i]) * blend));
}
