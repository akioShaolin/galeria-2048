import { TAU, fft2, aliasOf, beatFrequency, beatsAt, centroid, cycleBeats, neutralRMS, partials, phaseRMS, phaseWave, pow2, pulseTrain, reference, spectrum, thd, wave, weight } from "./math";
import type { Partial, Shape, Window } from "./math";
import { cyan, violet, orange, lime, gray, fmt, sample, plot, updatePlots } from "./plot";
import type { Trace, XY } from "./plot";
import { currentAudioOwner, listeningFrequencies, MOBILE_LISTENING_OFFSET, startLabAudio, stopLabAudio, updateLabAudio } from "./audio";

export { stopLabAudio } from "./audio";

type Field = [id: string, label: string, value: number, min: number, max: number, step?: number, direct?: boolean] |
	[id: string, label: string, value: string, options: [string,string][]];
type Values = Record<string,string>;
const num = (values: Values, key: string) => Number(values[key]);
const windows: [string,string][] = [["rect","Retangular"],["hann","Hann periódica"],["hamming","Hamming periódica"],["blackman","Blackman periódica"]];
const colors=[cyan,orange,violet,lime,gray,"#ff8eae","#8be8cb","#ebdc9b"];
const report=(text:string)=>{const p=document.createElement("p");p.className="spectral-result";p.textContent=text;return p;};
const line=(samples:XY[], color:string,label:string,dash=false):Trace=>({samples,color,label,dash});
const curve=(from:number,to:number,count:number,f:(x:number)=>number,color:string,label:string,dash=false):Trace=>
	({...line(sample(from,to,count,f),color,label,dash),evaluate:f});
const bars=(terms:Partial[],f=1):Trace=>({samples:terms.map(p=>[p.k*f,Math.abs(p.amplitude)]),color:cyan,label:"Amplitude",mode:"bars"});

function controls(root: HTMLElement, fields: Field[], draw: (v:Values, stage:DocumentFragment)=>void, actions?: Record<string,(v:Values,input:Map<string,HTMLInputElement|HTMLSelectElement>)=>void>, live?: (v:Values)=>void,
	prepare?: (input:Map<string,HTMLInputElement|HTMLSelectElement>, direct:Map<string,HTMLInputElement>)=>void) {
	const panel=document.createElement("div"), stage=document.createElement("div");
	panel.className="spectral-controls";
	stage.className="spectral-output";
	const input=new Map<string,HTMLInputElement|HTMLSelectElement>(), descriptions=new Map<string,HTMLOutputElement>();
	const directFields=new Map<string,HTMLInputElement>();
	for(const f of fields) {
		const [id,label,value]=f;
		const wrap=document.createElement("label");
		wrap.append(document.createTextNode(label));
		if(typeof f[2]==="number") {
			const e=document.createElement("input");
			e.type="range";e.name=id;e.min=String(f[3]);e.max=String(f[4]);e.step=String(f[5]??1);e.defaultValue=String(value);
			const out=document.createElement("output");
			input.set(id,e);descriptions.set(id,out);wrap.append(e,out);
			if (f[6]) {
				const field = document.createElement("input"), pair = document.createElement("div");
				pair.className = "spectral-direct";
				field.type = "number"; field.min = e.min; field.max = e.max; field.step = e.step; field.value = e.value;
				field.setAttribute("aria-label", `${label} — valor numérico`);
				out.hidden = true;
				field.addEventListener("input", () => { if (field.validity.valid && field.value !== "") e.value = field.value; });
				const commit = () => {
					if (Number.isFinite(field.valueAsNumber)) e.value = field.value;
					field.value = e.value;
					render();
				};
				field.addEventListener("change", commit);
				field.addEventListener("blur", commit);
				e.addEventListener("input", () => { field.value = e.value; });
				directFields.set(id, field);
				pair.append(wrap,field); panel.append(pair);
				continue;
			}
		} else {
			const e=document.createElement("select"); e.name=id;
			for(const [value,label] of f[3] as [string,string][]) e.append(new Option(label,value));
			e.value=String(value);input.set(id,e);wrap.append(e);
		}
		panel.append(wrap);
	}
	const values=()=>Object.fromEntries([...input].map(([id,elem])=>[id,elem.value]));
	let frame=0;
	const render=()=>{
		prepare?.(input,directFields);
		const v=values();
		for(const [id,out] of descriptions) {out.value=fmt(Number(v[id]),3);input.get(id)?.setAttribute("aria-valuetext",out.value);}
		for(const [id,field] of directFields) if (field !== document.activeElement) field.value = v[id];
		live?.(v);
		cancelAnimationFrame(frame);
		frame=requestAnimationFrame(()=>{
			if(!root.isConnected)return;
			try{
				const draft = document.createDocumentFragment();
				draw(v,draft);
				updatePlots(stage,draft);
			}catch(e){stage.replaceChildren(report(e instanceof Error?e.message:"Não foi possível atualizar a demonstração."));}
		});
	};
	panel.addEventListener("input",render);
	if(actions) {
		const row=document.createElement("div");row.className="spectral-actions";
		for(const [label,action] of Object.entries(actions)){
			const b=document.createElement("button");b.type="button";b.textContent=label;
			b.addEventListener("click",()=>{action(values(),input);render();});row.append(b);
		}
		root.append(panel,row,stage);
	}else root.append(panel,stage);
	render();
	return input;
}

function reconstruction(root:HTMLElement) {
	const kinds:[string,string][]=[["square","Quadrada"],["triangle","Triangular"],["saw","Dente de serra"],["pulse","Pulso retangular"],["half","Retificada: meia onda"],["full","Retificada: onda completa"],["clipped","Seno recortado"]];
	const help: Record<Shape,string> = {
		square: "Quadrada simétrica: use 1ª, 3ª, 5ª… com amplitudes que caem como 1/k. Observe as ondulações perto do salto.",
		triangle: "Triangular: as ímpares alternam sinal e caem como 1/k². O canto muda de inclinação sem saltar de altura.",
		saw: "Dente de serra: a rampa se repete com um salto. Aparecem ordens pares e ímpares, com amplitudes que caem como 1/k.",
		pulse: "Pulso retangular: a ocupação é a fração do período em que o sinal fica ligado. Ela muda a largura, a média e o espectro.",
		half: "Meia onda: só o semiciclo positivo passa. Surge uma média positiva, além da fundamental e de ordens pares.",
		full: "Onda completa: os dois semiciclos apontam para cima. A forma se repete em meio período; a primeira linha alternada é a 2ª da senoide original.",
		clipped: "Seno recortado: os picos ficam planos, mas a curva continua sem salto. Neste recorte simétrico, aparecem ordens ímpares.",
	};
	const inputs=controls(root,[["shape","Forma-alvo","square",kinds],["terms","Termos não nulos",7,1,30],["duty","Ocupação do pulso (%)",16,2,90],["zoom","Região","full",[["full","Período completo"],["detail","Ampliação perto da transição"]]]],(v,out)=>{
		const shape=v.shape as Shape,duty=num(v,"duty")/100;
		const {dc,terms}=partials(shape,num(v,"terms"),duty), max=terms.at(-1)?.k??1;
		const t:XY=v.zoom==="full"?[0,1]:[-.10,.20];
		const explanation = report(help[shape]); explanation.className = "spectral-context";
		out.append(
			explanation,
			report(`${terms.length} termos · maior ordem ${max} · componente contínua (DC) ${fmt(dc,3)}. Ordens relativas à senoide de referência.`),
			plot("Forma ideal e aproximação","Fração do período","Amplitude",[
				line(sample(...t,720,x=>reference(shape,TAU*x,duty)),gray,"Alvo (tracejado)",true),
				curve(...t,720,x=>wave(TAU*x,terms,dc),cyan,"Soma parcial")],t,[-1.45,1.45]),
			plot("Espectro da soma","Ordem k","Amplitude de pico",[bars([{k:0,amplitude:dc,phase:0},...terms])],[0,Math.max(4,max+.5)],[0,1.35]),
		);
	});
	const shapeControl = inputs.get("shape")!, dutyControl = inputs.get("duty")!;
	const syncDuty = () => { dutyControl.disabled = shapeControl.value !== "pulse"; };
	shapeControl.addEventListener("input", syncDuty);
	syncDuty();
}

function synthesizer(root:HTMLElement) {
	const terms=Array.from({length:8},(_,i)=>i+1);
	const settings:Field[]=terms.flatMap((k):Field[]=>[[`a${k}`,`Amplitude da ${k}ª`,k===1?1:k===3?.111:0,0,1,.001,true],[`p${k}`,`Fase da ${k}ª (°)`,0,-180,180,1,true]]);
	controls(root,[["f","Frequência fundamental (Hz)",60,20,880],["dc","Deslocamento contínuo",0,-1,1,.05],...settings],(v,out)=>{
		const hz=num(v,"f"),span=2000/hz, dc=num(v,"dc");
		const p=terms.map(k=>({k,amplitude:num(v,`a${k}`),phase:num(v,`p${k}`)*TAU/360}));
		const distortion=thd(p);
		out.append(report(distortion==null?"THD sem definição: fundamental nula.":`THD até a 8ª ordem (sem DC): ${fmt(distortion*100)}%.`),
			plot("Soma e componentes ativos","Tempo (ms)","Amplitude",[
				...p.filter(a=>a.amplitude>0).map(a=>curve(0,span,400,t=>wave(t*TAU*hz/1000,[a]),colors[a.k-1],`${a.k}ª`,true)),
				curve(0,span,480,t=>wave(t*TAU*hz/1000,p,dc),cyan,"Soma"),
			],[0,span]),
			plot("Espectro unilateral","Frequência (Hz)","Amplitude",[bars([{ k:0, amplitude:dc,phase:0 },...p],hz)],[0,8.3*hz]));
	},{
		"Seno puro":(_,inputs)=>{for(const k of terms){inputs.get(`a${k}`)!.value=k===1?"1":"0";inputs.get(`p${k}`)!.value="0";}inputs.get("dc")!.value="0";},
		"Inverter a fase da 3ª":(_,inputs)=>{const control=inputs.get("p3")!;control.value=Number(control.value)===0?"180":"0";},
	});
}

function beats(root:HTMLElement) {
	const preferredPlayback = matchMedia("(pointer: coarse) and (hover: none)").matches ? "mobile" : "original";
	const noteRange = { min:80, max:160 };
	let offset = 0;
	const status=document.createElement("p");
	status.className="spectral-audio-status"; status.setAttribute("role","status");
	status.textContent="Se os graves ficarem baixos, escolha a faixa mais audível. Ela sobe as duas notas sem alterar o ritmo dos batimentos.";
	const clock=document.createElement("p"), listening=document.createElement("p");
	clock.className=listening.className="spectral-audio-status spectral-audio-readout";
	const time=(seconds:number|null)=>{clock.textContent=seconds===null?"Reprodução parada.":seconds===0?"Reprodução concluída.":`Reprodução: ${String(Math.floor(seconds/60)).padStart(2,"0")}:${String(seconds%60).padStart(2,"0")} restantes`;};
	time(null);
	const sound=(v:Values)=>({kind:"beats" as const,frequencies:[num(v,"f1"),num(v,"f2")] as const,volume:num(v,"volume")/100});
	const inputs = controls(root,[
		["mode","Exemplo","notes",[["notes","Duas notas"],["cycles","Ciclos de 40 e 50 minutos"]]],
		["f1","Referência (Hz)",110,noteRange.min,noteRange.max,.1,true],
		["f2","Segunda nota (Hz)",112,noteRange.min,noteRange.max,.1,true],
		["volume","Volume geral (%)",preferredPlayback === "mobile" ? 60 : 75,0,100],
		["playback","Escuta",preferredPlayback,[["original","Frequências originais"],["mobile","Faixa mais audível"]]],
		["p1","Período A (min)",40,30,60,1,true],
		["p2","Período B (min)",50,30,60,1,true],
	],(v,out)=>{
		if(v.mode==="cycles") {
			const model=cycleBeats(num(v,"p1"),num(v,"p2")), span=400;
			const timeline=Array.from({length:801},(_,i)=>model.at(i/2));
			const series=(key: "a" | "b" | "sum" | "envelope", sign=1) =>
				timeline.map((point,i):XY=>[i/2,sign*point[key]]);
			out.append(
				report(`A: ${fmt(model.frequencyA)} µHz · B: ${fmt(model.frequencyB)} µHz · diferença: ${fmt(model.beatRate)} µHz · ${model.beatPeriod === null ? "períodos iguais: sem batimento periódico." : `período de batimento: ${fmt(model.beatPeriod)} min.`}`),
				plot("Duas componentes hipotéticas","Tempo (min)","Amplitude relativa",[
					line(series("a"),cyan,"Componente A"),
					line(series("b"),orange,"Componente B",true),
				],[0,span],[-1.12,1.12]),
				plot("Soma de ciclos e envelope","Tempo (min)","Amplitude relativa",[
					line(series("sum"),cyan,"Sinal somado"),
					line(series("envelope"),violet,"Envelope superior",true),
					line(series("envelope",-1),gray,"Envelope inferior",true),
				],[0,span],[-2.15,2.15]),
				plot("Espectro ideal da soma linear","Frequência (µHz)","Amplitude de pico",[
					{ samples:model.lines.map(({frequency,amplitude})=>[frequency,amplitude]),color:cyan,label:"Componentes da soma",mode:"bars" },
				],[0,600],[0,2.2]),
			);
			return;
		}
		const f1=num(v,"f1"),f2=num(v,"f2"),rate=beatFrequency(f1,f2);
		const span=rate ? Math.min(12,Math.max(.5,2/rate)) : 2;
		const n=Math.ceil(span*Math.max(f1,f2)*12)+1;
		out.append(report(rate ? `Diferença: ${fmt(rate)} Hz · ${fmt(rate)} batimentos/s · período: ${fmt(1/rate,3)} s.` : "Diferença: 0 Hz · em uníssono: sem batimento e sem período de batimento."),
			plot("As duas notas de perto","Tempo (ms)","Amplitude relativa",[
				curve(0,45,480,t=>Math.sin(TAU*f1*t/1000),cyan,"Referência"),
				curve(0,45,480,t=>Math.sin(TAU*f2*t/1000),orange,"Segunda nota",true),
			],[0,45],[-1.12,1.12]),
			plot("Soma e envelopes da amplitude","Tempo (s)","Amplitude relativa",[
				curve(0,span,n,t=>beatsAt(t,f1,f2).sum,cyan,"Sinal somado"),
				line(sample(0,span,600,t=>beatsAt(t,f1,f2).amplitude),violet,"Envelope superior",true),
				line(sample(0,span,600,t=>-beatsAt(t,f1,f2).amplitude),gray,"Envelope inferior",true),
			],[0,span],[-2.15,2.15]));
	},{
		"Ouvir duas notas":v=>{
			if(v.mode!=="notes")return;
			const get=()=>Object.fromEntries([...inputs].map(([k,e])=>[k,e.value]));
			void startLabAudio(root,()=>sound(get()),time).catch(()=>{status.textContent="O navegador não liberou o áudio. O gráfico continua disponível.";});
		},
		"Parar":()=>{ if(currentAudioOwner()===root)stopLabAudio(); },
		"Igualar à referência":(v,m)=>{
			const [a,b]=v.mode==="cycles"?["p1","p2"]:["f1","f2"];
			m.get(b)!.value=m.get(a)!.value;
		},
	},v=>{
		if(v.mode!=="notes")return;
		const next=sound(v);
		listening.textContent=`Frequências de escuta: ${fmt(next.frequencies[0],1)} e ${fmt(next.frequencies[1],1)} Hz${v.playback==="mobile"?` (+${MOBILE_LISTENING_OFFSET} Hz em cada nota).`:"."}`;
		updateLabAudio(root,next);
	},(input,direct)=>{
		const mobile = input.get("playback")!.value === "mobile";
		const [min,max] = listeningFrequencies(noteRange.min,noteRange.max,mobile), next = min - noteRange.min;
		if (next === offset) return;
		for (const name of ["f1","f2"]) {
			const slider = input.get(name) as HTMLInputElement;
			const field = direct.get(name)!;
			const value = (slider.valueAsNumber + next - offset).toFixed(1);
			slider.min = field.min = String(min);
			slider.max = field.max = String(max);
			slider.value = field.value = value;
		}
		offset = next;
	});
	const syncMode=()=>{
		const notes=inputs.get("mode")!.value==="notes";
		for(const [keys, hidden] of [[["f1","f2","volume","playback"],!notes],[["p1","p2"],notes]] as const) {
			for(const key of keys) {
				const label=inputs.get(key)!.closest("label")!;
				(label.closest<HTMLElement>(".spectral-direct") ?? label).hidden=hidden;
			}
		}
		for(const button of root.querySelectorAll<HTMLButtonElement>(".spectral-actions button")) {
			button.hidden=!notes && button.textContent!=="Igualar à referência";
		}
		status.hidden=listening.hidden=clock.hidden=!notes;
		if(!notes && currentAudioOwner()===root)stopLabAudio();
	};
	inputs.get("mode")!.addEventListener("input",syncMode);
	syncMode();
	root.querySelector(".spectral-output")!.before(status,listening,clock);
}

function musical(root:HTMLElement) {
	const presets:Record<string,number[]>={
		warm:[1,.42,.11,.07,.03,.02,.01], bright:[1,.7,.45,.32,.28,.22,.15],
		thin:[.27,.18,.60,.5,.47,.31,.28], harsh:[.32,.28,.24,.69,.78,.55,.68],
		missing:[0,0,1,1,1,0,0], flute:[1,.13,.05,.025,.01,0,0], clarinet:[1,.04,.47,.03,.23,.02,.10],
		pickup:[1,.63,.48,.43,.38,.27,.22], silent:[0,0,0,0,0,0,0],
	};
	const calculate=(v:Values)=>presets[v.preset].map((a,i)=>({
		k:i+1,amplitude:a*Math.exp(-(i)*num(v,"roll")/30)*
			(v.preset==="pickup"?Math.sin((i+1)*Math.PI*num(v,"position")/100):1),
		phase:i>0?num(v,"phase")*TAU/360:0,
	}));
	const sound=(v:Values)=>({kind:"timbre" as const,terms:calculate(v),attack:num(v,"attack")/1000,decay:num(v,"decay")/1000,volume:num(v,"volume")/100});
	const inputs=controls(root,[
		["preset","Perfil sintético","warm",[["warm","Gordo e aveludado"],["bright","Gordo e brilhante"],["thin","Magro e brilhante"],["harsh","Estridente"],["flute","Sopro: suave"],["clarinet","Sopro: ordens ímpares"],["missing","Fundamental ausente · 600/800/1000 Hz"],["pickup","Posição idealizada do captador"],["silent","Silêncio"]]],
		["roll","Atenuação extra nas parciais altas",0,0,35],["phase","Fase das parciais acima da fundamental (°)",0,0,180],
		["position","Posição no modelo de captador (% da corda)",18,1,49],["attack","Ataque (ms)",32,8,420],["decay","Decaimento (ms)",380,80,1200],["volume","Volume geral (%)",70,0,100],
	],(v,out)=>{
		const f=200,p=calculate(v),c=centroid(p,f);
		const attack=num(v,"attack"),decay=num(v,"decay");
		const env=(t:number)=>t<0?0:Math.min(1,t/attack)*Math.exp(-t/decay);
		out.append(report(`Base de comparação: ${f} Hz · Centroide (peso por magnitude): ${c===null?"indefinido no silêncio":fmt(c)+" Hz"}. A forma abaixo não inclui o envelope de escuta.`),
			plot("Forma e espectro do timbre","Tempo (ms)","Amplitude",[curve(0,10,480,t=>wave(TAU*f*t/1000,p),cyan,"Soma das parciais")],[0,10]),
			plot("Parciais","Frequência (Hz)","Amplitude",[bars(p,f)],[0,1500],[0,1.08]),
			plot("Definição: duas notas em sequência","Tempo (ms)","Envelope",[
				line(sample(0,1200,300,t=>env(t)),cyan,"1ª nota"),
				line(sample(0,1200,300,t=>env(t-320)),violet,"2ª nota",true)],[0,1200],[0,1.05]));
		if(v.preset==="pickup")out.append(plot("Corda ideal: nós e antinós","Posição (% da corda)","Deslocamento relativo",
			Array.from({length:3},(_,i)=>line(sample(0,100,250,x=>Math.sin((i+1)*Math.PI*x/100)),colors[i],`Modo ${i+1}`))));
	},{
		"Tocar (som sintético)":()=>{ void startLabAudio(root,()=>sound(Object.fromEntries([...inputs].map(([k,e])=>[k,e.value])))).catch(()=>{
			const note=root.querySelector(".spectral-audio-status")!;
			note.textContent="O navegador não liberou a saída de áudio. As curvas continuam disponíveis.";
		});},
		"Parar":()=>{ if(currentAudioOwner()===root)stopLabAudio(); },
	},v=>updateLabAudio(root,sound(v)));
	const status=document.createElement("p");status.className="spectral-audio-status";status.setAttribute("role","status");
	status.textContent="Áudio opcional. Comece com volume baixo; o alto-falante pode alterar o que você ouve.";
	root.append(status);
}

function industry(root:HTMLElement) {
	controls(root,[["period","Repetição (min)",45,15,120],["length","Carga ligada (s)",90,15,300,5],
		["base","Carga de base (u.a.)",10,0,25],["gain","Acréscimo (u.a.)",6,0,25],["noise","Variação aleatória (u.a.)",0,0,5,.1],
		["jitter","Variação da recorrência (s)",0,0,240,5],["trend","Variação ao longo de um dia (u.a.)",0,0,8,.1],
		["step","Intervalo da amostra (s)","5",[["5","5"],["30","30"],["60","60"],["120","120"],["240","240"]]],
		["hours","Duração observada (h)",12,4,48],["window","Janela","hann",windows],
		["axis","Eixo espectral","hz",[["hz","Frequência"],["period","Período"]]]],(v,out)=>{
		const step=num(v,"step"), period=num(v,"period")*60, length=num(v,"length");
		const y=pulseTrain(num(v,"hours")*3600,step,period,length,num(v,"base"),num(v,"gain"),num(v,"noise"),num(v,"jitter"),num(v,"trend"));
		const count=Math.min(y.length,Math.floor(3*period/step));
		const stride=Math.max(1,Math.ceil(count/1800)),t:XY[]=[];
		for(let i=0;i<count;i+=stride) {
			let lo=i,hi=i;
			for(let j=i+1;j<Math.min(i+stride,count);j++){if(y[j]<y[lo])lo=j;if(y[j]>y[hi])hi=j;}
			for(const k of [...new Set([i,lo,hi])].sort((a,b)=>a-b))t.push([k*step/60,y[k]]);
		}
		const mean=y.reduce((sum,x)=>sum+x,0)/y.length;
		const order=v.axis==="period";
		const spec=spectrum(y.map(x=>x-mean),1/step,v.window as Window).filter(([f])=>f>0 && f<=7/period&&f>=1/(3*period));
		const xy=spec.map(([f,m]):XY=>[order?1/(60*f):1e6*f,m]).sort((a,b)=>a[0]-b[0]);
		out.append(report(`Amostras instantâneas · ${y.length} pontos · carga ativa por ${length} s em cada ciclo nominal · recorrência ${fmt(1e6/period)} µHz. Tendência removida: média; preenchimento FFT: até a próxima potência de dois.`),
			plot("Simulação, primeiros ciclos","Tempo (min)","Carga (u.a.)",[line(t,cyan,"Amostras unidas por segmentos"),...(count<=200?[{samples:t,color:orange,label:"Instantes de amostragem",mode:"dots" as const}]:[])]),
			plot("Espectro unilateral sem DC",""+(order?"Período (min)":"Frequência (µHz)"),"Amplitude (u.a.)",[{samples:xy,color:cyan,label:"Barras da FFT",mode:"bars"}]));
	});
}

function picture(root:HTMLElement) {
	const n=64,re=Float64Array.from({length:n*n},(_,i)=>{
		const x=i%n,y=Math.floor(i/n);
		const block=x>=11&&x<41&&y>=13&&y<49?.19:0;
		const letter=(x>=15&&x<21&&y>=18&&y<44)||(x>=21&&x<34&&(y>=18&&y<24||y>=29&&y<34));
		return .16 + x/n*.38 + (x>40&&y>35 ? .075*Math.cos(TAU*x/4):0) + block + (letter?.29:0);
	});
	const [r,j]=fft2(re,new Float64Array(n*n),n);
	const map=Float64Array.from({length:n*n},(_,i)=>{
		const x=(i%n+n/2)%n,y=(Math.floor(i/n)+n/2)%n;
		return Math.log1p(Math.hypot(r[y*n+x],j[y*n+x]));
	});
	const view=(pixels:Float64Array,label:string)=>{
		const f=document.createElement("figure"),c=document.createElement("canvas"),cap=document.createElement("figcaption");
		c.width=c.height=n;c.setAttribute("role","img");c.setAttribute("aria-label",label);
		const ctx=c.getContext("2d")!, frame=ctx.createImageData(n,n);
		for(let i=0;i<pixels.length;i++){const v=Math.round(255*Math.max(0,Math.min(1,pixels[i])));frame.data.set([v,v,v,255],4*i);}
		ctx.putImageData(frame,0,0);cap.textContent=label;f.append(c,cap);return f;
	};
	controls(root,[["mode","Máscara","low",[["all","Sem filtro"],["low","Passa-baixas"],["high","Passa-altas"],["band","Passa-faixa"]]],["cut","Raio de corte (ciclos/pixel)",.14,0,.71,.01]],(v,out)=>{
		const cut=num(v,"cut"),a=r.slice(),b=j.slice();
		let bins=0;
		for(let i=0;i<a.length;i++){
			const x=i%n,y=Math.floor(i/n),radii=Math.hypot(Math.min(x,n-x),Math.min(y,n-y))/n;
			const allow=v.mode==="all"||(v.mode==="low"&&radii<=cut)||(v.mode==="high"&&radii>cut)||(v.mode==="band"&&radii<=cut&&radii>cut*.45);
			if(!allow){a[i]=0;b[i]=0;}else bins++;
		}
		const [p]=fft2(a,b,n,true), row=document.createElement("div");row.className="spectral-pixels";
		const max=Math.max(...map);
		const signed=v.mode==="high"||v.mode==="band";
		row.append(view(re,"Imagem sintética"),view(map.map(x=>x/max),"Espectro centrado · log"),view(signed?p.map(x=>.5+x):p,signed?"Reconstrução · zero em cinza":"Reconstrução"));
		out.append(report(`${bins} de ${n*n} coeficientes mantidos. No passa-faixa, o limite inferior é 45% do superior. Contagem de coeficientes não é tamanho de arquivo.`),row);
	});
}

function sampling(root:HTMLElement) {
	controls(root,[["f","Frequência do sinal (Hz)",70,0,160],["fs","Taxa de amostragem (Hz)",100,16,240]],(v,out)=>{
		const f=num(v,"f"),fs=num(v,"fs"),a=aliasOf(f,fs),end=100;
		const original=(t:number)=>Math.cos(TAU*f*t/1000);
		const points:XY[]=Array.from({length:Math.floor(fs*end/1000)+1},(_,i)=>[i*1000/fs,original(i*1000/fs)]);
		out.append(report(`Nyquist: ${fmt(fs/2)} Hz · Frequência aparente: ${fmt(a)} Hz. As curvas coincidem exatamente nos pontos amostrados.`),
			plot("Um mesmo conjunto de amostras","Tempo (ms)","Amplitude",[
				line(sample(0,end,480,original),gray,"Sinal original"),
				line(sample(0,end,480,t=>Math.cos(TAU*a*t/1000)),violet,"Frequência aparente (tracejado)",true),
				{samples:points,color:orange,label:"Amostras",mode:"dots"}],[0,end],[-1.2,1.2]));
	});
}

function leakage(root:HTMLElement) {
	controls(root,[["f","Tom (Hz)",17.4,4,48,.1],["seconds","Duração observada (s)","1",[["0.5","0,5"],["1","1"],["2","2"],["4","4"]]],
		["window","Janela","hann",windows],["padding","Preenchimento com zeros","none",[["none","Não"],["four","4 × N"]]],
		["unit","Escala","db",[["db","dB relativos a 1"],["linear","Amplitude linear"]]]],(v,out)=>{
		const fs=256, seconds=num(v,"seconds"),n=fs*seconds,padding=v.padding==="four"?4*n:n, w=v.window as Window;
		const f=num(v,"f"),s=Float64Array.from({length:n},(_,i)=>Math.cos(TAU*f*i/fs));
		const dB=(v:number)=>Math.max(-100,20*Math.log10(Math.max(1e-5,v)));
		const t=Array.from(s,(x,i)=>[i/fs,x] as XY);
		const ps=spectrum(s,fs,w,padding).filter(([f])=>f<=64).map(([f,a]):XY=>[f,v.unit==="db"?dB(a):a]);
		out.append(report(`Δt = ${fmt(1000/fs,3)} ms · N = ${n} · NFFT = ${padding} · N·Δt = ${fmt(seconds)} s · primeira à última amostra: ${fmt((n-1)/fs,4)} s · grade sem zeros: ${fmt(1/seconds,3)} Hz · grade desenhada: ${fmt(fs/padding,3)} Hz. Amplitude unilateral corrigida pelo ganho coerente.`),
			plot("Sinal, janela e produto","Tempo (s)","Amplitude",[
				line(t,gray,"Sinal"),
				line(t.map(([x],i)=>[x,weight(w,i,n)]),orange,"Peso da janela",true),
				line(t.map(([x,y],i)=>[x,y*weight(w,i,n)]),cyan,"Sinal janelado")]),
			plot("Vazamento em torno do tom","Frequência (Hz)",v.unit==="db"?"Amplitude (dB)":"Amplitude",[
				{samples:ps,color:cyan,label:"Bins",mode:"bars",base:v.unit==="db"?-100:0}],[0,64],v.unit==="db"?[-100,6]:[0,1.13]));
	},{
		"Tom alinhado ao bin":(_,m)=>{m.get("f")!.value="16";},
		"Tom fora do bin":(_,m)=>{m.get("f")!.value="17.4";},
	});
}

function neutral(root:HTMLElement) {
	controls(root,[["i1","Componente de 60 Hz (A RMS)",Math.sqrt(100**2-40**2),0,150,.000001],
		["i3","Componente de 180 Hz (A RMS)",40,0,150,.1],["i5","Componente de 300 Hz (A RMS)",0,0,150,.1],["i9","Componente de 540 Hz (A RMS)",0,0,150,.1],
		["mode","Traço visível","all",[["all","Todas as componentes"],["one","Somente fundamental"],["three","Somente terceira"]]]],(v,out)=>{
		const full=[num(v,"i1"),0,num(v,"i3"),0,num(v,"i5"),0,0,0,num(v,"i9")];
		const selected=v.mode==="all"?full:full.map((x,k)=>k===(v.mode==="one"?0:2)?x:0);
		const phase=phaseRMS(full),sum=neutralRMS(full),shown=neutralRMS(selected);
		const run=(x:number,r:number)=>phaseWave(TAU*.06*x,selected,r);
		const xs=[0,1,2].map((r)=>line(sample(0,100/3,600,x=>run(x,r)),colors[r],`Fase ${"ABC"[r]}`,r===1));
		xs.push(line(sample(0,100/3,600,x=>run(x,0)+run(x,1)+run(x,2)),lime,"Soma no neutro"));
		const lim=Math.max(1,Math.SQRT2*selected.reduce((s,x)=>s+x,0),Math.SQRT2*3*(selected[2]+selected[8]));
		out.append(report(`Composição completa: fase ${fmt(phase)} A RMS · neutro ${fmt(sum)} A RMS · razão ${phase?fmt(sum/phase,3):"indefinida"}. Neutro no traço selecionado: ${fmt(shown)} A RMS.`),
			plot("Três fases equilibradas e sua soma","Tempo (ms)","Corrente (A)",xs,[0,100/3],[-lim*1.04,lim*1.04]));
	},{
		"100 A por fase · com 3ª":(_,m)=>{m.get("i1")!.value="91.651514";m.get("i3")!.value="40";m.get("i5")!.value="0";m.get("i9")!.value="0";m.get("mode")!.value="all";},
		"Fundamental pura":(_,m)=>{m.get("i1")!.value="100";m.get("i3")!.value="0";m.get("i5")!.value="0";m.get("i9")!.value="0";m.get("mode")!.value="all";},
		"Apenas 3ª":(_,m)=>{m.get("i1")!.value="0";m.get("i3")!.value="40";m.get("i5")!.value="0";m.get("i9")!.value="0";m.get("mode")!.value="all";},
	});
}

const builders:Record<string,(root:HTMLElement)=>void>={reconstruction,synthesizer,musical,industry,picture,sampling,leakage,neutral,beats};
export function bindLabs(article:HTMLElement) {
	const abort=new AbortController();
	const options={signal:abort.signal};
	const visible = new IntersectionObserver(entries=>{
		for(const {target,isIntersecting} of entries) {
			const owner=currentAudioOwner();
			if(!isIntersecting && owner && target.contains(owner))stopLabAudio();
		}
	});
	for(const detail of article.querySelectorAll<HTMLDetailsElement>("details[data-lab]")){
		let mounted=false;
		const open=()=>{
			if(!detail.open){const owner=currentAudioOwner();if(owner && detail.contains(owner))stopLabAudio();return;}
			if(mounted||detail.closest("[hidden]"))return;
			const el=detail.querySelector<HTMLElement>("[data-lab-root]");
			if(el){mounted=true;builders[detail.dataset.lab!]?.(el);}
		};
		detail.addEventListener("toggle",open,options);
		if(detail.dataset.lab==="musical" || detail.dataset.lab==="beats")visible.observe(detail);
		open();
	}
	window.addEventListener("pagehide",event=>{
		stopLabAudio();
		if(!event.persisted){visible.disconnect();abort.abort();}
	},options);
	document.addEventListener("visibilitychange",()=>{if(document.hidden)stopLabAudio();},options);
}
