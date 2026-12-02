import { neutralDemoAt } from "./math";

export function scopePoints(values: number[], width: number, height: number, peak: number) {
	return values.map((value, i) => `${(i * width / (values.length - 1)).toFixed(2)},${(height / 2 * (1 - value / peak)).toFixed(2)}`).join(" ");
}

export function neutralScopes(third: number) {
	const samples = Array.from({ length: 241 }, (_, i) => neutralDemoAt(i * 100 / (240 * 3), third));
	return {
		phases: [0, 1, 2].map(i => scopePoints(samples.map(value => value.phases[i]), 480, 110, 28)),
		neutral: scopePoints(samples.map(value => value.neutral), 480, 110, 28),
	};
}
