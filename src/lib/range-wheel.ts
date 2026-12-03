import { wheelPixels } from "./interactive-chart/viewport";

/** Changes a focused-or-hovered native range by a step; does not capture other wheels. */
export function bindRangeWheel(scope: HTMLElement, signal: AbortSignal) {
	const remainders = new WeakMap<HTMLInputElement, { sum: number; time: number; direction: number }>();
	scope.addEventListener("wheel", (event: WheelEvent) => {
		const input = event.target;
		if (!(input instanceof HTMLInputElement) || input.type !== "range" || input.matches(":disabled")
			|| event.ctrlKey || event.metaKey || event.altKey || !event.cancelable
			|| Math.abs(event.deltaX) > Math.abs(event.deltaY) || !event.deltaY) return;
		const delta = wheelPixels(event.deltaY, event.deltaMode), direction = delta < 0 ? 1 : -1;
		const previous = remainders.get(input);
		const continued = previous && previous.direction === direction && event.timeStamp - previous.time < 160;
		const sum = (continued ? previous.sum : 0) + Math.abs(delta);
		// A detent (or the first movement) is one step; a stream of tiny
		// trackpad deltas must accumulate rather than advance on every event.
		if (continued && sum < 36) {
			remainders.set(input, { sum, direction, time: event.timeStamp });
			return;
		}
		remainders.set(input, { sum: 0, direction, time: event.timeStamp });
		const old = input.value;
		if (input.step === "any") {
			const min = input.min === "" ? 0 : +input.min, max = input.max === "" ? 100 : +input.max;
			input.valueAsNumber = Math.min(max, Math.max(min, input.valueAsNumber + direction * (max - min) / 100));
		} else if (direction > 0) input.stepUp();
		else input.stepDown();
		if (old === input.value) return;
		event.preventDefault();
		input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
	}, { passive: false, signal });
}
