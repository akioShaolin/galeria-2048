// The editor inserts actual, editable Astro. Parameters are data unless explicitly labelled as source.
const esc = (v) =>
	String(v ?? "").replace(
		/[&<>{}"]/g,
		(c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "{": "&#123;", "}": "&#125;", '"': "&quot;" })[c],
	);
const expr = (v) => "{" + JSON.stringify(v).replace(/</g, "\\u003c") + "}";
const safeUrl = (v) => {
	if (!/^(?:\/(?!\/)|#|https?:\/\/)/.test(v) || /[\\\x00-\x20]/.test(v))
		throw Error("Use um caminho local ou URL HTTP(S).");
	return esc(v);
};
const rows = (s) => s.split(/\r?\n/).filter(Boolean);
const text = (name, section, fields, render, component) => ({ name, section, fields, render, component });
const simple = (name, tag) =>
	text(name, "Texto", { Texto: "" }, (p) => "<" + tag + ">" + esc(p.Texto) + "</" + tag + ">");
const cmp = (name, component, defaults) =>
	text(
		name,
		"Componentes",
		{ "Propriedades (JSON)": JSON.stringify(defaults, null, 2) },
		(p) => {
			const v = JSON.parse(p["Propriedades (JSON)"]);
			if (
				!v ||
				Array.isArray(v) ||
				typeof v !== "object" ||
				Object.keys(v).some((k) => !/^[a-zA-Z][a-zA-Z0-9]*$/.test(k))
			)
				throw Error("Propriedades inválidas.");
			return (
				"<" +
				component +
				" " +
				Object.entries(v)
					.map(([k, x]) => k + "=" + expr(x))
					.join(" ") +
				" />"
			);
		},
		component,
	);
export const blocks = [
	simple("Parágrafo", "p"),
	simple("Título", "h2"),
	simple("Subtítulo", "h3"),
	simple("Citação", "blockquote"),
	text("Rótulo", "Texto", { Texto: "" }, (p) => '<small class="section-label">' + esc(p.Texto) + "</small>"),
	text(
		"Markdown",
		"Texto",
		{ Texto: "" },
		async (p, api) => (await api("markdown", { text: p.Texto })).source,
	),
	text("Código", "Texto", { Código: "" }, (p) => "<pre><code>" + esc(p.Código) + "</code></pre>"),
	...["ol", "ul"].map((t) =>
		text(
			t === "ol" ? "Lista numerada" : "Lista simples",
			"Texto",
			{ "Um item por linha": "" },
			(p) =>
				"<" +
				t +
				">\n" +
				rows(p["Um item por linha"])
					.map((v) => "\t<li>" + esc(v) + "</li>")
					.join("\n") +
				"\n</" +
				t +
				">",
		),
	),
	text("Separador", "Texto", {}, () => "<hr />"),
	text(
		"Seção",
		"Estrutura",
		{ Âncora: "", "Número / rótulo": "", Título: "", Texto: "" },
		(p) =>
			"<section" +
			(p.Âncora ? ' id="' + esc(p.Âncora) + '"' : "") +
			">\n" +
			(p["Número / rótulo"]
				? '<small class="section-label">' + esc(p["Número / rótulo"]) + "</small>\n"
				: "") +
			"<h2>" +
			esc(p.Título) +
			"</h2>\n<p>" +
			esc(p.Texto) +
			"</p>\n</section>",
	),
	text(
		"Painel expansível",
		"Estrutura",
		{ Título: "", Texto: "" },
		(p) => "<details><summary>" + esc(p.Título) + "</summary>\n<p>" + esc(p.Texto) + "</p></details>",
	),
	...["Nota técnica", "Segurança", "Atenção", "Resultado"].map((n) =>
		text(
			n,
			"Estrutura",
			{ Texto: "" },
			(p) => '<aside class="callout"><strong>' + n + "</strong><p>" + esc(p.Texto) + "</p></aside>",
		),
	),
	text(
		"Tabela / colar planilha",
		"Dados",
		{ Legenda: "", "Linhas (colunas separadas por tabulação)": "" },
		(p) => {
			const [head, ...rest] = rows(p["Linhas (colunas separadas por tabulação)"]).map((v) => v.split("\t"));
			if (!head || rest.some((r) => r.length !== head.length))
				throw Error("A tabela precisa ter o mesmo número de colunas por linha.");
			const tr = (r, t) => "<tr>" + r.map((v) => "<" + t + ">" + esc(v) + "</" + t + ">").join("") + "</tr>";
			return (
				'<div style="overflow-x:auto"><table><caption>' +
				esc(p.Legenda) +
				"</caption><thead>" +
				tr(head, "th") +
				"</thead><tbody>" +
				rest.map((r) => tr(r, "td")).join("") +
				"</tbody></table></div>"
			);
		},
	),
	text(
		"Imagem editorial",
		"Mídia",
		{ Caminho: "/images/", Descrição: "", Legenda: "", Enquadramento: "contain" },
		(p) => {
			if (!p.Descrição.trim()) throw Error("Descreva a imagem.");
			return (
				'<EditorialImage src="' +
				safeUrl(p.Caminho) +
				'" alt="' +
				esc(p.Descrição) +
				'" caption="' +
				esc(p.Legenda) +
				'" fit="' +
				(p.Enquadramento === "cover" ? "cover" : "contain") +
				'" />'
			);
		},
		"EditorialImage",
	),
	...["audio", "video"].map((t) =>
		text(
			t === "audio" ? "Áudio" : "Vídeo",
			"Mídia",
			{ Caminho: "", Legenda: "" },
			(p) =>
				"<figure><" +
				t +
				' controls preload="metadata" src="' +
				safeUrl(p.Caminho) +
				'"></' +
				t +
				"><figcaption>" +
				esc(p.Legenda) +
				"</figcaption></figure>",
		),
	),
	text(
		"Link",
		"Navegação",
		{ Texto: "", Destino: "" },
		(p) => '<a href="' + safeUrl(p.Destino) + '">' + esc(p.Texto) + "</a>",
	),
	text(
		"Download",
		"Navegação",
		{ Texto: "", Destino: "/downloads/" },
		(p) => '<a download href="' + safeUrl(p.Destino) + '">' + esc(p.Texto) + "</a>",
	),
	text(
		"Aplicação incorporada",
		"Interação",
		{ Título: "", Destino: "/previews/" },
		(p) =>
			'<iframe loading="lazy" sandbox="allow-scripts" referrerpolicy="no-referrer" title="' +
			esc(p.Título) +
			'" src="' +
			safeUrl(p.Destino) +
			'"></iframe>',
	),
	text(
		"Equação",
		"Matemática",
		{ LaTeX: "", Modo: "linha única" },
		async (p, api) => {
			const display = p.Modo !== "inline";
			await api("formula", { tex: p.LaTeX, display });
			return (
				"<Formula " +
				(display ? "display " : "") +
				(p.Modo === "linha única" ? "singleLine " : "") +
				"tex=" +
				expr(p.LaTeX) +
				" />"
			);
		},
		"Formula",
	),
	cmp("Glossário", "GlossaryTerm", { id: "" }),
	cmp("Estado / sinais", "StatusGrid", { items: [] }),
	cmp("Gráfico interativo", "InteractiveChart", {
		title: "",
		config: { x: { label: "", kind: "number" }, axes: [], series: [] },
	}),
	cmp("Modelo 3D", "ModelViewer3D", { src: "/models/", alt: "", viewMode: "object" }),
	cmp("Caminhos relacionados", "LineageGraph", { currentId: "" }),
	cmp("Quadro Modbus", "ModbusFrame", { caption: "", fields: [] }),
	cmp("Diagrama de comunicação", "BridgeDiagram", { label: "", nodes: [] }),
	text(
		"Fonte personalizada",
		"Avançado",
		{ "Astro / HTML / CSS / JavaScript": "" },
		(p) => p["Astro / HTML / CSS / JavaScript"],
	),
];
blocks.push(
	text(
		"Grupo com colunas responsivas",
		"Estrutura",
		{ Título: "", "Conteúdo Astro das colunas": "" },
		(p) =>
			"<section><h2>" +
			esc(p.Título) +
			'</h2><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:1rem">' +
			p["Conteúdo Astro das colunas"] +
			"</div></section>",
	),
	text(
		"Grade de medições",
		"Dados",
		{ "Uma medição por linha: rótulo, tabulação, valor": "" },
		(p) =>
			'<dl style="display:grid;grid-template-columns:repeat(auto-fit,minmax(12rem,1fr));gap:1rem">' +
			rows(Object.values(p)[0])
				.map((l) => {
					const [k, v] = l.split("\t");
					if (!k || !v) throw Error("Separe rótulo e valor por tabulação.");
					return "<div><dt>" + esc(k) + "</dt><dd>" + esc(v) + "</dd></div>";
				})
				.join("\n") +
			"</dl>",
	),
	text(
		"Galeria / imagens comparadas",
		"Mídia",
		{ "Imagens (JSON: src, alt, caption)": "[]" },
		(p) => {
			const items = JSON.parse(Object.values(p)[0]);
			if (!Array.isArray(items) || !items.length || items.some((i) => !i.alt?.trim() || !i.src))
				throw Error("Informe a origem e a descrição de cada imagem.");
			return (
				'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr));gap:1rem">' +
				items
					.map(
						(i) =>
							'<EditorialImage src="' +
							safeUrl(i.src) +
							'" alt="' +
							esc(i.alt) +
							'" caption="' +
							esc(i.caption) +
							'" fit="contain" />',
					)
					.join("\n") +
				"</div>"
			);
		},
		"EditorialImage",
	),
	text(
		"Imagem e texto",
		"Mídia",
		{ Imagem: "", Descrição: "", Legenda: "", Texto: "" },
		(p) => {
			if (!p.Descrição.trim()) throw Error("Descreva a imagem.");
			return (
				'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:1rem"><EditorialImage src="' +
				safeUrl(p.Imagem) +
				'" alt="' +
				esc(p.Descrição) +
				'" caption="' +
				esc(p.Legenda) +
				'" fit="contain" /><p>' +
				esc(p.Texto) +
				"</p></div>"
			);
		},
		"EditorialImage",
	),
	text(
		"Fato técnico (BridgeFact)",
		"Dados",
		{ Título: "", Texto: "" },
		(p) => "<BridgeFact title=" + expr(p.Título) + ">" + esc(p.Texto) + "</BridgeFact>",
		"BridgeFact",
	),
	text(
		"Aviso (BridgeNotice)",
		"Dados",
		{ Título: "", Texto: "" },
		(p) => "<BridgeNotice warning title=" + expr(p.Título) + ">" + esc(p.Texto) + "</BridgeNotice>",
		"BridgeNotice",
	),
	text("Botão com ação local", "Interação", { Rótulo: "", "Corpo da função JavaScript": "" }, (p) => {
		const tag = "acao-" + crypto.randomUUID();
		return (
			'<button type="button" data-acao="' +
			tag +
			'">' +
			esc(p.Rótulo) +
			"</button>\n<script>\nfor (const button of document.querySelectorAll('[data-acao=\"" +
			tag +
			'"]\')) {\n  button.addEventListener("click", () => {\n' +
			p["Corpo da função JavaScript"] +
			"\n  });\n}\n</script>"
		);
	}),
);
export function insert(source, snippet, pos, component) {
	let after = source.slice(0, pos) + snippet + source.slice(pos);
	if (
		component &&
		!new RegExp("import\\s+" + component + "\\s+from\\s+['\"][^'\"]*/" + component + "\\.astro['\"]").test(
			source,
		)
	) {
		if (
			!/^---\r?\n/.test(source) ||
			new RegExp("\\b(?:const|let|import|function)\\s+" + component + "\\b").test(source)
		)
			throw Error("Insira o import manualmente para preservar o frontmatter existente.");
		after = after.replace(
			/^---(\r?\n)/,
			(_, nl) =>
				"---" + nl + "import " + component + ' from "../../components/' + component + '.astro";' + nl,
		);
	}
	return after;
}
