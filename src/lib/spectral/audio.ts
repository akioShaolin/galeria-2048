import { TAU } from "./math.ts";
import type { Partial } from "./math.ts";

export const BEAT_SECONDS = 60;
export const BEAT_VOICE_GAIN = .48; // Two equal voices can sum to .96 peak.
export const MOBILE_LISTENING_OFFSET = 330;
export const listeningFrequencies = (a: number, b: number, mobile: boolean) => {
	const offset = mobile ? MOBILE_LISTENING_OFFSET : 0;
	return [a + offset, b + offset] as const;
};

/** Fixed gain per waveform; neither the envelope nor individual partials are compressed. */
export function timbreGain(terms: Partial[]) {
	const active = terms.filter(p => p.amplitude !== 0);
	if (!active.length) return 0;
	const samples = 512;
	const sum = active.reduce((total, p) => total + Math.abs(p.amplitude), 0);
	const slope = active.reduce((total, p) => total + Math.abs(p.k * p.amplitude), 0);
	let peak = 0;
	for (let i = 0; i < samples; i++) {
		const angle = i * TAU / samples;
		const value = active.reduce((total, p) => total + p.amplitude * Math.sin(p.k * angle + p.phase), 0);
		peak = Math.max(peak, Math.abs(value));
	}
	// At most half a sample separates the true crest from the nearest sampled one.
	const peakBound = Math.min(sum, peak + slope * Math.PI / samples);
	return .95 / peakBound;
}

type Session = {
	owner: HTMLElement;
	ctx: AudioContext;
	start: number;
	end: number;
	gate: GainNode;
	voices: OscillatorNode[];
	notify?: (seconds: number | null) => void;
	timer?: number;
	update: (values: Sound) => void;
};
type Sound = { kind: "beats"; frequencies: readonly [number, number]; volume: number }
	| { kind: "timbre"; terms: Partial[]; attack: number; decay: number; volume: number };
let context: AudioContext | undefined, session: Session | undefined, pending: HTMLElement | undefined;
let epoch = 0, readyAt = 0;
const fade = .045;
export const currentAudioOwner = () => session?.owner ?? pending;

function hold(param: AudioParam, now: number) {
	if (typeof param.cancelAndHoldAtTime === "function") param.cancelAndHoldAtTime(now);
	else { const value = param.value; param.cancelScheduledValues(now); param.setValueAtTime(value, now); }
}
function glide(param: AudioParam, value: number, now: number) {
	hold(param, now); param.setTargetAtTime(value, now, .009);
}

export function stopLabAudio() {
	epoch++;
	pending = undefined;
	const old = session;
	if (!old) return;
	session = undefined;
	window.clearInterval(old.timer);
	old.notify?.(null);
	const now = old.ctx.currentTime, end = Math.min(old.end, now + fade);
	if (end <= now) return;
	readyAt = Math.max(readyAt, end);
	hold(old.gate.gain, now); old.gate.gain.linearRampToValueAtTime(0, end);
	for (const voice of old.voices) voice.stop(end);
}

export function updateLabAudio(owner: HTMLElement, values: Sound) {
	if (session?.owner === owner && session.ctx.currentTime < session.end) session.update(values);
}

export async function startLabAudio(owner: HTMLElement, current: () => Sound, notify?: Session["notify"]) {
	stopLabAudio();
	pending = owner;
	for (const video of document.querySelectorAll<HTMLVideoElement>("[data-spectral-article] video")) video.pause();
	const token = epoch;
	try {
		context ??= new AudioContext();
		const ctx = context;
		await ctx.resume();
		if (token !== epoch || document.hidden || !owner.isConnected) return;
		const initial = current(), start = Math.max(ctx.currentTime, readyAt) + .008;
		const duration = initial.kind === "beats" ? BEAT_SECONDS : 1.35, end = start + duration;
		const gate = ctx.createGain(), master = ctx.createGain();
		gate.connect(ctx.destination);
		master.connect(gate);
		gate.gain.setValueAtTime(0, start);
		gate.gain.linearRampToValueAtTime(1, start + fade);
		gate.gain.setValueAtTime(1, end - .09);
		gate.gain.linearRampToValueAtTime(0, end);
		const voices: OscillatorNode[] = [], levels: GainNode[] = [];
		const add = (hz: number, type: OscillatorType | PeriodicWave, initialGain: number) => {
			const osc = ctx.createOscillator(), level = ctx.createGain();
			if (typeof type === "string") osc.type = type;
			else osc.setPeriodicWave(type);
			osc.frequency.value = hz;
			level.gain.value = initialGain;
			osc.connect(level); level.connect(master);
			voices.push(osc); levels.push(level);
		};
		let apply: (values: Sound, first?: boolean) => void, noteNode: GainNode | undefined;
		if (initial.kind === "beats") {
			for (const hz of initial.frequencies) add(hz, "sine", BEAT_VOICE_GAIN);
			apply = (values, first) => {
				if (values.kind !== "beats") return;
				const now = ctx.currentTime;
				if (first) master.gain.value = values.volume;
				else {
					glide(master.gain, values.volume, now);
					voices.forEach((voice, i) => glide(voice.frequency, values.frequencies[i], now));
				}
			};
		} else {
			const note = noteNode = ctx.createGain();
			note.gain.value = 0;
			master.disconnect(); master.connect(note); note.connect(gate);
			const cosine = ctx.createPeriodicWave(new Float32Array([0, 1]), new Float32Array(2), { disableNormalization: true });
			for (const p of initial.terms) { add(200 * p.k, "sine", 0); add(200 * p.k, cosine, 0); }
			let envelope = "";
			apply = (values, first) => {
				if (values.kind !== "timbre") return;
				const now = ctx.currentTime;
				const all = values.terms.map(p => p.k * 200 < ctx.sampleRate / 2 ? p : { ...p, amplitude: 0 });
				const scale = timbreGain(all);
				all.forEach((p,i) => [Math.cos(p.phase),Math.sin(p.phase)].forEach((w,j) => {
					const param = levels[i*2+j].gain, target = p.amplitude * scale * w;
					if (first) param.value = target; else glide(param,target,now);
				}));
				if (first) master.gain.value = values.volume; else glide(master.gain,values.volume,now);
				const key = `${values.attack}/${values.decay}`;
				if (key === envelope) return;
				envelope = key;
				const origin = Math.max(now,start);
				const value = (time: number) => {
					const elapsed = Math.max(0,time-start);
					return Math.min(1,elapsed/values.attack)*Math.exp(-elapsed/values.decay);
				};
				hold(note.gain,origin);
				const next = Math.min(end,origin+.02);
				note.gain.linearRampToValueAtTime(value(next),next);
				for (let t = next + .025; t < end; t += .025) note.gain.linearRampToValueAtTime(value(t),t);
				note.gain.linearRampToValueAtTime(0,end);
			};
		}
		const active: Session = { owner, ctx, start, end, gate, voices, notify, update: values => apply(values) };
		apply(initial,true);
		session = active;
		pending = undefined;
		let remaining = voices.length;
		for (const voice of voices) {
			voice.onended = () => {
				voice.disconnect();
				if (--remaining) return;
				for (const level of levels) level.disconnect();
				master.disconnect(); noteNode?.disconnect(); gate.disconnect();
				window.clearInterval(active.timer);
				if (session === active) { session = undefined; notify?.(0); }
			};
			voice.start(start); voice.stop(end);
		}
		if (notify) {
			let last = -1;
			const tick = () => {
				const seconds = Math.ceil(Math.max(0, end - Math.max(start, ctx.currentTime)) - 1e-9);
				if (seconds !== last) { last = seconds; notify(seconds); }
			};
			tick(); active.timer = window.setInterval(tick, 250);
		}
	} finally {
		if (epoch === token) pending = undefined;
	}
}
