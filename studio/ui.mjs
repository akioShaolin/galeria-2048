export const $ = (s) => document.querySelector(s);
export function el(tag, t, attrs = {}) {
	const n = document.createElement(tag);
	if (t != null) n.textContent = t;
	for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
	return n;
}
export function wrap(...nodes) {
	const a = el("div", null, { class: "row" });
	a.append(...nodes);
	return a;
}
export function field(label, input) {
	const n = el("label", label);
	n.append(input);
	return n;
}
export function input(v = "", type = "text") {
	const n = el("input", null, { type });
	n.value = v;
	return n;
}
export function area(v = "", rows = 4) {
	const n = el("textarea", null, { rows, spellcheck: "false" });
	n.value = v;
	return n;
}
export function select(opts, v) {
	const n = el("select");
	for (const o of opts) {
		const [value, title] = Array.isArray(o) ? o : [o, o];
		n.append(el("option", title, { value }));
	}
	if (v !== undefined) n.value = v;
	return n;
}
export function notice(s, error = false) {
	$("#notice").textContent = s;
	$("#notice").classList.toggle("error", error);
}
export const guard =
	(fn) =>
	async (...args) => {
		try {
			await fn(...args);
		} catch (e) {
			notice(e.message, true);
		}
	};
export function button(label, fn) {
	const n = el("button", label, { type: "button" });
	n.addEventListener("click", guard(fn));
	return n;
}
export function link(label, url) {
	const n = el("a", label, { href: url });
	if (/^https?:/.test(url)) {
		n.target = "_blank";
		n.rel = "noopener noreferrer";
	}
	return n;
}
let token;
export async function api(op, data = {}) {
	if (!token) {
		const res = await fetch("/api/state");
		if (!res.ok) throw Error("Não foi possível abrir a sessão local.");
		token = (await res.json()).token;
	}
	const res = await fetch("/api/editor/" + op, {
		method: "POST",
		headers: { "content-type": "application/json", "x-monster-hub-token": token },
		body: JSON.stringify(data),
	});
	const value = await res.json();
	if (!res.ok) throw Error(value.error ?? "Falha na operação.");
	return value;
}
export function sign(compact = false) {
	const n = el("button", null, {
		class: "sign neon-rails ignite" + (compact ? " compact" : ""),
		"aria-label": "Studio -4096 — repetir a ignição do letreiro",
	});
	n.append(el("b", "STUDIO", { class: "neon-tube", "data-tube": "STUDIO" }));
	const digits = el("span");
	[..."-4096"].forEach((c, i) => {
		const b = el("b", c, { class: "neon-tube", "data-tube": c });
		b.style.setProperty(
			"--ink",
			"var(--" + ["white-neon", "automacao", "programacao", "studio-green", "experimentacao"][i] + ")",
		);
		b.style.setProperty("--delay", i * 0.055 + "s");
		digits.append(b);
	});
	n.append(digits);
	n.onanimationend = (e) => {
		if (e.target === digits.lastElementChild) n.classList.remove("ignite");
	};
	n.onclick = () => {
		n.classList.remove("ignite");
		void n.offsetWidth;
		n.classList.add("ignite");
	};
	return n;
}
