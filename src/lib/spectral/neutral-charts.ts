import type { ChartConfig, Point } from "../interactive-chart/data";
import { neutralDemoAt } from "./math";

const timeSpan = 100 / 3;
export function neutralChartPoints(third: number) {
	const points = { a: [] as Point[], b: [] as Point[], c: [] as Point[], neutral: [] as Point[] };
	for (let i = 0; i <= 240; i++) {
		const x = i * timeSpan / 240, value = neutralDemoAt(x,third);
		points.a.push({x,y:value.phases[0]}); points.b.push({x,y:value.phases[1]});
		points.c.push({x,y:value.phases[2]}); points.neutral.push({x,y:value.neutral});
	}
	return points;
}

const initial = neutralChartPoints(0);
const axes: Pick<ChartConfig, "x" | "axes"> = {
	x: { kind: "number", label: "Tempo", unit: "ms", range: [0,timeSpan] },
	axes: [{ id:"current", label:"Corrente instantânea", unit:"A", range:[-28,28] }],
};
const trace = (id: keyof typeof initial, label: string, color: string, dash?: number[]) =>
	({ id,label,color,dash,axis:"current",unit:"A",points:initial[id] });
export const neutralPhaseChart: ChartConfig = {
	...axes, series: [trace("a","Fase A","#35e8ff"),trace("b","Fase B","#ffad59",[6,3]),trace("c","Fase C","#a78bfa",[2,2])],
};
export const neutralSumChart: ChartConfig = { ...axes, series:[trace("neutral","Neutro","#cfff00")] };
