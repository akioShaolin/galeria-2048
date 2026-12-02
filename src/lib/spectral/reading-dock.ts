import { blendLogoCurves, logoCurves, logoOpacity, logoPaths, logoStages } from "./epicycles";

export function readingDock(root: HTMLElement) {
	const status = root.querySelector<HTMLElement>("[data-progress-status]")!;
	const label = root.querySelector<HTMLElement>("[data-dock-label]")!;
	const traces = [...root.querySelectorAll<SVGPathElement>("[data-dock-line]")];
	const toggle = root.querySelector<HTMLButtonElement>("[data-dock-toggle]")!;
	const motion = matchMedia("(prefers-reduced-motion: reduce)");
	let frame = 0, stageIndex = 0;
	let from = logoCurves(logoStages[0]), target = from, blend = 1;
	let fromOpacity = logoOpacity(0), targetOpacity = fromOpacity;
	const opacity = () => targetOpacity.map((value, i) => fromOpacity[i] + (value - fromOpacity[i]) * blend);
	const paint = () => {
		const alphas = opacity();
		logoPaths(target, alphas, from, blend).forEach((path, i) => {
			traces[i].setAttribute("d", path);
			traces[i].setAttribute("opacity", String(alphas[i]));
		});
	};
	const finish = () => {
		cancelAnimationFrame(frame); frame = 0;
		blend = 1; from = target; fromOpacity = targetOpacity;
		paint();
	};
	const collapsed = () => document.documentElement.hasAttribute("data-dock-collapsed");
	toggle.addEventListener("click", () => {
		const hidden = document.documentElement.toggleAttribute("data-dock-collapsed");
		const text = hidden ? "Expandir o desenho" : "Recolher o desenho";
		toggle.setAttribute("aria-expanded", String(!hidden));
		toggle.setAttribute("aria-label", text);
		toggle.title = text;
		toggle.textContent = hidden ? "⌃" : "⌄";
		if (hidden) finish();
	});
	motion.addEventListener("change", event => { if (event.matches) finish(); });
	document.addEventListener("visibilitychange", () => {
		if (document.hidden && frame) finish();
	});

	return (stage: number) => {
		const next = logoStages[stage];
		label.textContent = next.label;
		status.textContent = `Etapa ${stage + 1} de ${logoStages.length}.`;
		root.dataset.order = String(next.order);
		root.dataset.dockStage = String(stage + 1);
		if (stage === stageIndex) return;
		const animate = stage > stageIndex && !motion.matches && !collapsed() && !document.hidden;
		from = frame ? blendLogoCurves(from, target, blend) : target;
		fromOpacity = opacity();
		target = logoCurves(next);
		targetOpacity = logoOpacity(stage);
		stageIndex = stage;
		cancelAnimationFrame(frame);
		if (!animate) { finish(); return; }
		blend = 0;
		const start = performance.now();
		const tick = (time: number) => {
			const progress = Math.min(1, (time - start) / 580);
			if (progress >= 1) { finish(); return; }
			blend = 1 - (1 - progress) ** 2;
			paint();
			frame = requestAnimationFrame(tick);
		};
		frame = requestAnimationFrame(tick);
	};
}
