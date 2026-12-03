import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { BEAT_SECONDS, BEAT_VOICE_GAIN, listeningFrequencies, timbreGain } from "../src/lib/spectral/audio.ts";
import { TAU, aliasOf, beatFrequency, beatsAt, centroid, cycleBeats, fft, fft2, neutralDemoAt, neutralDemoRMS, neutralRMS, partials, phaseRMS, phaseWave, pulseTrain, rectifierDemo, spectrum, thd, wave } from "../src/lib/spectral/math.ts";

const close = (actual, expected, tolerance = 1e-9) => {
	assert.ok(Math.abs(actual - expected) < tolerance, `${actual} ≠ ${expected}`);
};

test("as frequências móveis conservam a diferença e o ganho mantém margem digital", () => {
	assert.equal(BEAT_SECONDS,60);
	assert.deepEqual(listeningFrequencies(110,112,false),[110,112]);
	assert.deepEqual(listeningFrequencies(110,112,true),[440,442]);
	const [a,b]=listeningFrequencies(110,116.1,true);
	close(Math.abs(a-b),6.1);
	close(2*BEAT_VOICE_GAIN, .96);
});

test("o ganho do timbre preserva as proporções e limita o pico sem compressão", () => {
	const terms = (...amplitudes) => amplitudes.map((amplitude, i) => ({ k: i + 1, phase: 0, amplitude }));
	assert.equal(timbreGain(terms(0, 0)), 0);
	close(timbreGain(terms(1)), .95);
	for (const phase of [0, Math.PI/2, Math.PI]) {
		const mixed = terms(1, -.8, 1, -.9, 1, 1, -.5).map(p => ({...p,phase:phase*p.k**2}));
		const gain = timbreGain(mixed);
		let peak = 0;
		for (let i = 0; i < 10000; i++) peak = Math.max(peak,Math.abs(wave(i * TAU / 10000,mixed) * gain));
		assert.ok(peak >= .90 && peak <= .95, `pico ${peak}`);
	}
});

test("square and triangle comparison uses the same orders but different magnitudes and signs", () => {
	const square = partials("square", 7).terms, triangle = partials("triangle", 7).terms;
	for (const [i, { k, amplitude }] of square.entries()) {
		assert.equal(k, 2 * i + 1);
		assert.equal(triangle[i].k, k);
		close(amplitude / square[0].amplitude, 1 / k);
		close(triangle[i].amplitude / triangle[0].amplitude, (-1) ** i / k ** 2);
	}
});

test("animated neutral is the instantaneous sum, has 180 Hz period and matches the RMS checkpoints", () => {
	for (const [third, roundedPhase, neutral] of [[0, 10, 0], [1, 10.05, 3], [2, 10.20, 6], [3, 10.44, 9], [4, 10.77, 12], [6, 11.66, 18]]) {
		const rms = neutralDemoRMS(third);
		close(rms.phase, roundedPhase, .005);
		close(rms.neutral, neutral);
		const samples = Array.from({ length: 600 }, (_, i) => neutralDemoAt(i * 1000 / (600 * 60), third));
		for (const sample of samples) close(sample.phases.reduce((a, b) => a + b, 0), sample.neutral);
		for (let i = 0; i < 3; i++) close(Math.sqrt(samples.reduce((sum, v) => sum + v.phases[i] ** 2, 0) / samples.length), rms.phase);
		close(Math.sqrt(samples.reduce((sum, v) => sum + v.neutral ** 2, 0) / samples.length), rms.neutral);
		close(neutralDemoAt(1000 / 720, third).neutral, Math.SQRT2 * neutral);
		close(neutralDemoAt(1000 / 720 + 1000 / 180, third).neutral, Math.SQRT2 * neutral);
	}
});

test("capacitor example recharges near AC peaks, repeats DC at 120 Hz, and keeps odd current harmonics", () => {
	const { period, coefficients, pairDrop } = rectifierDemo();
	const half = period.length / 2;
	assert.ok(period.filter(p => p.charging > 0).length < period.length / 2);
	for (let i = 0; i < half; i++) {
		const a = period[i], b = period[i + half];
		close(a.capacitor, b.capacitor);
		close(a.input, -b.input);
		close(b.ms - a.ms, 1000 / 120);
		assert.equal(a.charging > 0, a.rectified > a.capacitor + pairDrop);
		// In this example the entire pulse lies within 45° of the crest.
		if (a.charging > 0) assert.ok(a.rectified > Math.SQRT1_2);
	}
	assert.ok(period[0].capacitor > period[1].capacitor);
	for (const { k, magnitude } of coefficients) {
		if (k % 2 === 0) close(magnitude, 0);
		if ([1, 3, 5, 7].includes(k)) assert.ok(magnitude > .01);
	}
});

const assets = new URL("../public/downloads/construcao-espectral/", import.meta.url);

test("published power data consists only of rounded relative summaries on a fixed grid", () => {
	assert.deepEqual(readdirSync(assets).sort(), ["corrente-ia-noite.csv", "espectro-dia-util.json", "espectro-fim-de-semana.json", "potencia-dia-util.csv", "potencia-fim-de-semana.csv", "potencia-noite.csv"]);
	for (const [name, step, maxDuration] of [["dia-util", 60, 25 * 3600], ["fim-de-semana", 120, 63 * 3600], ["noite", 10, 6 * 3600]]) {
		const [header, ...rows] = readFileSync(new URL(`potencia-${name}.csv`, assets), "utf8").trim().split(/\r?\n/);
		assert.equal(header, "t,mean,min,max");
		assert.ok(rows[0].startsWith("0,"));
		let previous = -1;
		for (const row of rows) {
			assert.match(row, /^\d+,-?\d\.\d{1,3},-?\d\.\d{1,3},-?\d\.\d{1,3}$/);
			const [t, mean, min, max] = row.split(",").map(Number);
			assert.ok(t > previous && t % step === 0 && t < maxDuration);
			assert.ok(-1 <= min && min <= mean && mean <= max && max <= 1);
			previous = t;
		}
	}
});

test("phase-A current shares the nighttime bins and exposes only relative statistics", () => {
	const rows = name => readFileSync(new URL(name, assets), "utf8").trim().split(/\r?\n/);
	const [header, ...current] = rows("corrente-ia-noite.csv"), [, ...power] = rows("potencia-noite.csv");
	assert.equal(header, "t,mean,min,max"); assert.equal(current.length, 2160); assert.equal(current.length, power.length);
	for (const [i, row] of current.entries()) {
		assert.match(row, /^\d+,[01]\.\d{1,3},[01]\.\d{1,3},[01]\.\d{1,3}$/);
		const [t, mean, min, max] = row.split(",").map(Number);
		assert.equal(t, Number(power[i].split(",")[0]));
		assert.ok(0 <= min && min <= mean && mean <= max && max <= 1);
	}
});

test("beats use the two original sinusoids and peak at the absolute frequency difference", () => {
	for (const f2 of [108, 110, 110.1, 112]) {
		for (const t of [0, .083, .146, .25, .5, 1.2]) close(beatsAt(t,110,f2).sum, Math.sin(TAU * 110 * t) + Math.sin(TAU * f2 * t));
		const difference = beatFrequency(110, f2);
		close(difference, Math.abs(110 - f2));
		if (difference) {
			close(beatsAt(1 / (2 * difference), 110, f2).amplitude, 0);
			close(beatsAt(1 / difference, 110, f2).amplitude, 2);
		} else close(beatsAt(1.2, 110, f2).amplitude, 2);
	}
});

test("40- and 50-minute cycles beat every 200 minutes without adding a difference tone", () => {
	const model = cycleBeats(40,50);
	assert.equal(model.beatPeriod, 200);
	close(model.frequencyA, 416.6666666666667);
	close(model.frequencyB, 333.3333333333333);
	close(model.beatRate, 83.33333333333333);
	assert.deepEqual(model.lines, [{ frequency: model.frequencyA, amplitude: 1 }, { frequency: model.frequencyB, amplitude: 1 }]);
	close(model.at(100).sum, 0);
	close(model.at(100).envelope, 0);
	close(model.at(200).envelope, 2);
	close(model.at(400).envelope, 2);
	// Over a coherent 400-minute interval both inputs and the difference
	// fall exactly on bins: only the original tones have nonzero amplitude.
	const values = Float64Array.from({length: 512}, (_, i) => model.at(400 * i / 512).sum);
	const bins = spectrum(values, 512 / (400 * 60), "rect");
	close(bins[8][1], 1);
	close(bins[10][1], 1);
	close(bins[2][1], 0);
});

test("adjustable equal periods produce one doubled line and no periodic beat", () => {
	const model = cycleBeats(55,55);
	assert.equal(model.beatPeriod, null);
	assert.equal(model.beatRate, 0);
	assert.deepEqual(model.lines, [{ frequency: model.frequencyA, amplitude: 2 }]);
	close(model.at(117).envelope, 2);
	close(model.at(117).sum, 2 * Math.cos(TAU * 117 / 55));
	assert.equal(cycleBeats(60,30).beatPeriod, 60);
});

test("-2048 keeps 18 closed contours in shared SVG coordinates and retains every signed order", () => {
	const { contours, schemaVersion, orientation, viewBox, scale, translation, maxOrder } = JSON.parse(readFileSync(new URL("../src/data/spectral-epicycles.json", import.meta.url), "utf8"));
	assert.equal(schemaVersion, 1);
	assert.equal(orientation, "x-right-y-down");
	assert.equal(scale, 1);
	assert.deepEqual(translation, [0, 0]);
	assert.equal(maxOrder, 120);
	assert.equal(contours.length, 18);
	assert.equal(new Set(contours.map(c => c.id)).size, 18);
	let previous = -Infinity;
	for (const [i, { closed, sampleCount, coefficients, color }] of contours.entries()) {
		assert.ok(closed);
		assert.equal(sampleCount, 10000);
		assert.equal(coefficients.length, 241);
		for (const [j,[k,re,im]] of coefficients.entries()) {
			assert.equal(k, j - maxOrder);
			assert.ok(Number.isFinite(re) && Number.isFinite(im));
		}
		const [,x,y] = coefficients[maxOrder];
		assert.ok(x >= 0 && x <= viewBox[2] && y >= 0 && y <= viewBox[3]);
		if (i === 0 || color !== contours[i-1].color) { assert.ok(x > previous); previous = x; }
		for (const k of [1, 2, 3, 4, 7, 16, 120])
			assert.equal(coefficients.filter(([f]) => Math.abs(f) <= k).length, 2*k+1);
	}
});

test("the published spectra omit DC and keep the reported bins in the 40–50 min range", () => {
	for (const [name, period] of [["dia-util", 44.03], ["fim-de-semana", 45.40]]) {
		const data = JSON.parse(readFileSync(new URL(`espectro-${name}.json`, assets), "utf8"));
		assert.deepEqual(Object.keys(data).sort(), ["historical", "recomputed"]);
		for (const series of Object.values(data)) {
			for (const [i, bin] of series.entries()) {
				const { f, a } = bin;
				assert.deepEqual(Object.keys(bin).sort(), ["a", "f"]);
				assert.ok(f > 0 && f <= 1100 && a >= 0 && a <= 1 && (i === 0 || series[i - 1].f < f));
			}
			const highlighted = series.filter(({ f }) => f >= 1e6 / 3000 && f <= 1e6 / 2400);
			const peak = highlighted.reduce((a, b) => a.a > b.a ? a : b);
			close(1e6 / (60 * peak.f), period, .08);
		}
	}
});

test("square and triangle progress in odd orders with distinct signs and decay", () => {
	const sq = partials("square", 7);
	assert.deepEqual(sq.terms.map(x => x.k), [1, 3, 5, 7, 9, 11, 13]);
	close(sq.terms[0].amplitude, 4 / Math.PI);
	close(sq.terms[6].amplitude, 4 / (13 * Math.PI));
	close(wave(0, sq.terms), 0);
	assert.ok(wave(.2, sq.terms) > 1);
	const tri = partials("triangle", 3);
	close(tri.terms[1].amplitude / tri.terms[0].amplitude, -1/9);
	assert.deepEqual(partials("saw", 4).terms.map(x => x.k), [1, 2, 3, 4]);
});

test("rectangular pulses have DC; full rectification doubles repetition", () => {
	const p = partials("pulse", 8, .25);
	close(p.dc, .25);
	assert.ok(!p.terms.some(t => t.k % 4 === 0));
	assert.ok(partials("full", 8).terms.every(t => t.k % 2 === 0));
	close(partials("full", 3).dc, 2 / Math.PI, 1e-5);
	close(partials("clipped", 3).dc, 0);
});

test("phase changes a waveform without changing THD or spectral centroid", () => {
	const a = [{k:1, amplitude:1, phase:0},{k:3, amplitude:1/9, phase:0}];
	const b = [a[0], {...a[1],phase:Math.PI}];
	close(thd(a),1/9);
	close(thd(a),thd(b));
	assert.notEqual(wave(Math.PI/2,a),wave(Math.PI/2,b));
	assert.equal(thd([{ k:2, amplitude:1, phase:0 }]),null);
	assert.equal(centroid([],200),null);
	assert.equal(centroid([3,4,5].map(k=>({k,amplitude:1,phase:0})),200),800);
});

test("opt-in timbre Fourier and spectral functions use paired phases", () => {
	const terms = [{k:1, amplitude:1.5, phase:1.2},{k:3, amplitude:.7, phase:-1.3}];
	const pts = Float64Array.from({length:64},(_,n)=>wave(n*TAU/64,terms));
	const [re,im] = fft(pts);
	for (const p of terms) {
		close(2*re[p.k]/64,p.amplitude*Math.sin(p.phase));
		close(-2*im[p.k]/64,p.amplitude*Math.cos(p.phase));
	}
});

test("aliasing agrees at sample times, including DC and Nyquist", () => {
	assert.equal(aliasOf(70,100),30);
	assert.equal(aliasOf(100,100),0);
	assert.equal(aliasOf(50,100),50);
	for (let k=0;k<30;k++) close(Math.cos(TAU*70*k/100),Math.cos(TAU*30*k/100));
	close(Math.sin(TAU*70/100),-Math.sin(TAU*30/100));
});

test("window correction preserves a bin-centered tone and correct single-sided edges", () => {
	const x = Float64Array.from({length:256},(_,n)=>3*Math.cos(TAU*16*n/256));
	for (const w of ["rect","hann","hamming","blackman"]) {
		close(spectrum(x,256,w)[16][1],3);
		close(spectrum(x,256,w,1024)[64][1],3);
	}
	const edges = spectrum(Float64Array.from({length:16},(_,i)=>2 + 3*(-1)**i),16,"rect");
	close(edges[0][1],2); close(edges.at(-1)[1],3);
	close(spectrum(x,256,"hann")[1][0],1);
	close(spectrum(x,256,"hann",1024)[1][0],.25);
});

test("a deterministic 90-second pulse train gives a bin near the 45-minute recurrence", () => {
	const options=[43200,5,2700,90,10,6,0,0,0];
	const pts=pulseTrain(...options);
	assert.deepEqual(pts,pulseTrain(...options));
	assert.equal(pts[17],16); assert.equal(pts[18],10); assert.equal(pts[540],16);
	const mean=pts.reduce((s,x)=>s+x,0)/pts.length;
	const band=spectrum(pts.map(x=>x-mean),.2,"hann").filter(([f])=>f>=1/3000&&f<=1/2400);
	const [f]=band.reduce((a,b)=>a[1]>b[1]?a:b);
	close(f,1/2700,.2/16384);
});

test("2D Fourier round trip and symmetric masks reconstruct a real image", () => {
	const n=16;
	const source=Float64Array.from({length:n*n},(_,i)=>Math.sin(i*.52));
	const [re,im]=fft2(source,new Float64Array(n*n),n);
	const [unmasked,j]=fft2(re,im,n,true);
	unmasked.forEach((x,i)=>{close(x,source[i]);close(j[i],0);});
	for (let i=0;i<re.length;i++) if(i!==0){re[i]=0;im[i]=0;}
	const [dc,b]=fft2(re,im,n,true);
	const avg=source.reduce((s,v)=>s+v,0)/source.length;
	dc.forEach((x,i)=>{close(x,avg);close(b[i],0);});
});

test("balanced phase currents match analytic RMS; 3rd and 9th add but not 5th", () => {
	const p=[Math.sqrt(100**2-40**2),0,40,0,0,0,0,0,0];
	close(phaseRMS(p),100); close(neutralRMS(p),120);
	for (const k of [1,3,5,9]) {
		const group=Array.from({length:9},(_,i)=>i===k-1?15:0);
		const actual=Math.sqrt(Array.from({length:1024},(_,i)=>[0,1,2].reduce((s,r)=>s+phaseWave(i*TAU/1024,group,r),0)**2).reduce((a,b)=>a+b,0)/1024);
		close(actual,k%3===0?45:0);
	}
	assert.equal(neutralRMS(new Array(9).fill(0)),0);
});
