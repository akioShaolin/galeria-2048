export const TAU = Math.PI * 2;
export type Partial = { k: number; amplitude: number; phase: number };
export type Shape = "square" | "triangle" | "saw" | "pulse" | "half" | "full" | "clipped";
export type Window = "rect" | "hann" | "hamming" | "blackman";
export const sinc = (x: number) => x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
export const pow2 = (n: number) => 2 ** Math.ceil(Math.log2(Math.max(1,n)));
export const wrap = (n: number, period: number) => ((n % period) + period) % period;

export function reference(shape: Shape, theta: number, duty = .16) {
	const t = wrap(theta, TAU) / TAU;
	const sine = Math.sin(theta);
	switch (shape) {
		case "square": return Math.abs(sine) < 1e-12 ? 0 : Math.sign(sine);
		case "triangle": return 2 / Math.PI * Math.asin(sine);
		case "saw": return wrap(t + .5, 1) * 2 - 1;
		case "pulse": return t < duty ? 1 : 0;
		case "half": return Math.max(0, sine);
		case "full": return Math.abs(sine);
		case "clipped": return Math.max(-.48, Math.min(.48, sine));
	}
}

export function partials(shape: Shape, count: number, duty = .16): { dc: number; terms: Partial[] } {
	const terms: Partial[] = [];
	let dc = shape === "pulse" ? duty : 0;
	if (shape === "half" || shape === "full" || shape === "clipped") {
		const size = 1024;
		const [re, im] = fft(Float64Array.from({ length: size }, (_, n) => reference(shape, TAU*n/size)));
		dc = re[0]/size;
		for (let k = 1; k < size/2 && terms.length < count; k++) {
			const amplitude = 2 * Math.hypot(re[k],im[k])/size;
			if (amplitude > 1e-9) terms.push({ k, amplitude, phase: Math.atan2(re[k],-im[k]) });
		}
		return { dc, terms };
	}
	for (let k = 1; terms.length < count; k++) {
		if ((shape === "square" || shape === "triangle") && k % 2 === 0) continue;
		let amplitude: number, phase = 0;
		if (shape === "square") amplitude = 4/(Math.PI*k);
		else if (shape === "triangle") amplitude = 8/(Math.PI**2*k**2) * (-1)**((k-1)/2);
		else if (shape === "saw") amplitude = 2*(-1)**(k+1)/(Math.PI*k);
		else { amplitude = 2*duty*sinc(k*duty); phase = Math.PI/2 - Math.PI*k*duty; }
		if (Math.abs(amplitude) > 1e-12) terms.push({k,amplitude,phase});
	}
	return { dc, terms };
}

export const wave = (theta: number, terms: Partial[], dc = 0) =>
	terms.reduce((sum,p) => sum+p.amplitude*Math.sin(p.k*theta+p.phase),dc);
export const thd = (terms: Partial[]) => {
	const fundamental = Math.abs(terms.find(p => p.k === 1)?.amplitude ?? 0);
	return fundamental ? Math.hypot(...terms.filter(p => p.k > 1).map(p => p.amplitude))/fundamental : null;
};
export const centroid = (terms: Partial[], f0: number) => {
	const sum = terms.reduce((s,p) => s+Math.abs(p.amplitude),0);
	return sum ? terms.reduce((s,p) => s+Math.abs(p.amplitude)*p.k*f0,0)/sum : null;
};
export const phaseRMS = (values: number[]) => Math.hypot(...values);
export const neutralRMS = (values: number[]) => 3*Math.hypot(...values.filter((_,i)=>(i+1)%3===0));

export const neutralDemoRMS = (third: number) => ({ phase: Math.hypot(10, third), neutral: 3 * third });
export function beatsAt(seconds: number, f1: number, f2: number) {
	const envelope = 2 * Math.cos(Math.PI * (f2 - f1) * seconds);
	return { sum: envelope * Math.sin(Math.PI * (f1 + f2) * seconds), amplitude: Math.abs(envelope) };
}
export const beatFrequency = (f1: number, f2: number) => Math.abs(f1 - f2);

/** Equal-amplitude, zero-phase cosines; periods and time are in minutes. */
export function cycleBeats(periodA: number, periodB: number) {
	const difference = Math.abs(periodA - periodB);
	const beatPeriod = difference === 0 ? null : periodA * periodB / difference;
	const frequencyA = 1e6 / (60 * periodA), frequencyB = 1e6 / (60 * periodB);
	return {
		frequencyA, frequencyB, beatPeriod,
		beatRate: beatPeriod === null ? 0 : 1e6 / (60 * beatPeriod),
		// Ideal one-sided peak amplitudes, not bins from a finite-window FFT.
		lines: beatPeriod === null
			? [{ frequency: frequencyA, amplitude: 2 }]
			: [{ frequency: frequencyA, amplitude: 1 }, { frequency: frequencyB, amplitude: 1 }],
		at(minutes: number) {
			const a = Math.cos(TAU * minutes / periodA), b = Math.cos(TAU * minutes / periodB);
			return { a, b, sum: a + b, envelope: beatPeriod === null ? 2 : 2 * Math.abs(Math.cos(Math.PI * minutes / beatPeriod)) };
		},
	};
}
export function neutralDemoAt(ms: number, third: number) {
	const theta = TAU * 60 * ms / 1000;
	return {
		phases: [0, -TAU / 3, TAU / 3].map(offset => Math.SQRT2 * (10 * Math.sin(theta + offset) + third * Math.sin(3 * (theta + offset)))),
		neutral: 3 * Math.SQRT2 * third * Math.sin(3 * theta),
	};
}

// An illustrative, normalized bridge: finite source resistance, fixed drop in the conducting pair,
// and a capacitor in parallel with a resistive load. Integrate one repeating rectified half-cycle.
export function rectifierDemo() {
	const steps = 180, dTheta = Math.PI / steps, sourceR = .07, pairDrop = .08, capScale = 12;
	let vcap = 0;
	const half: { rectified: number; capacitor: number; charging: number }[] = [];
	for (let cycle = 0; cycle <= 100; cycle++) {
		for (let i = 0; i < steps; i++) {
			const rectified = Math.sin(i * dTheta);
			const charging = Math.max(0, (rectified - pairDrop - vcap) / sourceR);
			if (cycle === 100) half.push({ rectified, capacitor: vcap, charging });
			vcap += dTheta * (charging - vcap) / capScale;
		}
	}
	const period = Array.from({ length: 2 * steps }, (_, index) => {
		const sample = half[index % steps], sign = index < steps ? 1 : -1;
		return { ms: index * 1000 / (steps * 2 * 60), ...sample, source: sign * sample.rectified, input: sign * sample.charging };
	});
	const coefficients = Array.from({ length: 11 }, (_, i) => {
		const k = i + 1;
		let sine = 0, cosine = 0;
		for (const [j, sample] of period.entries()) {
			const angle = TAU * k * j / period.length;
			sine += sample.input * Math.sin(angle);
			cosine += sample.input * Math.cos(angle);
		}
		return { k, magnitude: 2 * Math.hypot(sine, cosine) / period.length };
	});
	return { period, coefficients, pairDrop };
}
export const phaseWave = (theta: number, values: number[], phase: number) =>
	values.reduce((sum,v,k)=>sum+Math.SQRT2*v*Math.sin((k+1)*(theta-TAU*phase/3)),0);
export const aliasOf = (f: number, fs: number) => Math.abs(f - Math.round(f / fs) * fs);

/** Radix 2, normalizes only the inverse. Caller pads deliberately when needed. */
export function fft(real: Float64Array, imaginary?: Float64Array, inverse = false) {
	const n = real.length;
	if (n !== pow2(n) || n < 1 || (imaginary && imaginary.length !== n)) throw new Error("A FFT radix-2 exige um tamanho em potência de dois.");
	const re = real.slice(), im = imaginary?.slice() ?? new Float64Array(n);
	for (let i=1,j=0;i<n;i++) {
		let bit = n >> 1;
		for (; j & bit; bit >>= 1) j ^= bit;
		j ^= bit;
		if (i < j) { [re[i],re[j]]=[re[j],re[i]]; [im[i],im[j]]=[im[j],im[i]]; }
	}
	for (let size=2;size<=n;size*=2) {
		const half=size/2, step=(inverse ? TAU : -TAU)/size;
		const cr=Math.cos(step), ci=Math.sin(step);
		for (let start=0;start<n;start+=size) {
			let wr=1,wi=0;
			for (let k=0;k<half;k++) {
				const a=start+k,b=a+half;
				const br = re[b]*wr - im[b]*wi, bi = re[b]*wi + im[b]*wr;
				re[b]=re[a]-br; im[b]=im[a]-bi;
				re[a]+=br; im[a]+=bi;
				[wr,wi]=[wr*cr-wi*ci,wi*cr+wr*ci];
			}
		}
	}
	if (inverse) for (let i=0;i<n;i++) { re[i]/=n; im[i]/=n; }
	return [re,im] as const;
}

export const weight = (name: Window, position: number, n: number) => {
	const a = TAU*position/n;
	switch (name) {
		case "rect": return 1;
		case "hann": return .5-.5*Math.cos(a);
		case "hamming": return .54-.46*Math.cos(a);
		case "blackman": return .42-.5*Math.cos(a)+.08*Math.cos(2*a);
	}
};

export function spectrum(values: ArrayLike<number>, fs: number, window: Window, size = pow2(values.length)) {
	if (size < values.length || !values.length || fs <= 0) throw new Error("Parâmetros inválidos para o espectro.");
	let gain=0;
	const data=new Float64Array(size);
	for (let i=0;i<values.length;i++) { const w=weight(window,i,values.length); data[i]=values[i]*w; gain+=w; }
	if (!(gain > 0)) throw new Error("Ganho coerente nulo.");
	const [re,im]=fft(data);
	return Array.from({length:size/2+1},(_,k)=>[k*fs/size,Math.hypot(re[k],im[k])/gain*(k===0 || k===size/2 ? 1 : 2)] as [number,number]);
}

export function fft2(re: Float64Array, im: Float64Array, n: number, inverse = false) {
	if (re.length !== n*n || im.length !== n*n || n>128 || n<2 || n!==pow2(n)) throw new Error("Dimensão de imagem inválida.");
	const r=re.slice(), j=im.slice();
	for (let y=0;y<n;y++) {
		const a=y*n;
		const [v,w]=fft(r.subarray(a,a+n),j.subarray(a,a+n),inverse);
		r.set(v,a); j.set(w,a);
	}
	for (let x=0;x<n;x++) {
		const [v,w]=fft(Float64Array.from({length:n},(_,y)=>r[y*n+x]),Float64Array.from({length:n},(_,y)=>j[y*n+x]),inverse);
		for (let y=0;y<n;y++) { r[y*n+x]=v[y]; j[y*n+x]=w[y]; }
	}
	return [r,j] as const;
}

export function pulseTrain(seconds: number, step: number, recurrence: number, on: number, base: number, gain: number, noise: number, jitter: number, trend: number) {
	let seed=48271;
	const random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
	const n=Math.floor(seconds/step), events=Math.ceil(seconds/recurrence);
	if (!(step>0&&on>0&&on<recurrence&&n>=8&&n<=60_000&&jitter>=0&&jitter<recurrence/2-on/2)) throw new Error("Ajuste a duração, amostragem ou largura do pulso.");
	const starts=Array.from({length:events},(_,i)=>i*recurrence+(i ? (random()-.5)*2*jitter : 0));
	let j=0;
	return Float64Array.from({length:n},(_,i)=>{
		const t=i*step;
		while(j+1<starts.length&&starts[j+1]<=t) j++;
		return base+(t-starts[j]<on?gain:0)+(random()-.5)*2*noise+trend*Math.sin(TAU*t/86400);
	});
}
