import { $, el, input, area, select, field, button, wrap, link, notice, guard, sign, api } from "./ui.mjs";
import * as notebook from "./notebook.mjs";
import { blocks } from "./blocks.mjs";
import { converter, charts } from "./labs-ui.mjs";
const view = $("#view");
let data;
$("[data-sign]").append(sign(true));
const full = sign(),
	head = (t) => el("h1", t);
const reload = async () => {
	data = await api("catalog");
	notebook.setup(data, reload);
};
function newForm() {
	const box = el("details");
	box.append(el("summary", "Novo conteúdo"));
	const k = select([
			["projetos", "Projeto ou experimento"],
			["artigos", "Artigo"],
			["oficina", "Caso de oficina"],
		]),
		id = input();
	box.append(
		field("Tipo de registro", k),
		field("Identificador estável (ex.: meu-projeto)", id),
		button("Criar rascunho", () => notebook.open(k.value, id.value, true)),
	);
	return box;
}
function library() {
	view.append(head("Acervo"), newForm());
	const q = input("", "search"),
		type = select(["Todos", "projetos", "artigos", "oficina"]),
		a = select(["Todas", ...data.areas.map((x) => x.label)]),
		pub = select(["Todos", "Com página", "Sem página"]),
		list = el("div", null, { class: "list" });
	const statuses = (i) => i.page?.status?.filter((s) => s.label === "STATUS").map((s) => s.value) ?? [],
		status = select(["Todos", ...new Set(data.items.flatMap(statuses))]);
	const draw = () => {
		list.replaceChildren();
		const query = q.value.toLocaleLowerCase("pt-BR");
		for (const i of data.items.filter(
			(i) =>
				(type.value === "Todos" || i.kind === type.value) &&
				(a.value === "Todas" || (i.categories ?? i.areas).some((t) => t.label === a.value)) &&
				(pub.value === "Todos" || (pub.value === "Com página") === !!i.path) &&
				(status.value === "Todos" || statuses(i).includes(status.value)) &&
				[i.title, i.id, i.number, ...i.keywords].join(" ").toLocaleLowerCase("pt-BR").includes(query),
		)) {
			const art = el("article"),
				info = el("div");
			info.append(el("strong", i.title), el("small", [i.type, i.number, i.id].filter(Boolean).join(" · ")));
			const actions = wrap(button("Editar", () => notebook.open(i.kind, i.id)));
			if (i.path) actions.append(link("Abrir site", "https://www.galeria-2048.com.br" + i.path));
			art.append(info, actions);
			list.append(art);
		}
		if (!list.children.length) list.append(el("p", "Nenhum registro com esses filtros."));
	};
	for (const n of [q, type, a, pub, status]) n.oninput = draw;
	view.append(
		wrap(
			field("Buscar", q),
			field("Tipo", type),
			field("Área", a),
			field("Publicação", pub),
			field("Status", status),
		),
		list,
	);
	draw();
}
function assets(model) {
	view.append(head(model ? "Artefatos 3D" : "Biblioteca de mídia"));
	converter(view, model);
	const q = input("", "search"),
		list = el("div", null, { class: "asset-list" }),
		detail = el("div");
	function draw() {
		list.replaceChildren();
		for (const path of (model ? data.models : data.images).filter((s) =>
			s.toLowerCase().includes(q.value.toLowerCase()),
		)) {
			list.append(
				el("p", path),
				button("Copiar caminho", () => navigator.clipboard.writeText(path)),
			);
			if (!model)
				list.append(
					button("Inspecionar", async () => {
						const a = await api("asset", { path }),
							img = el("img", null, { alt: "Imagem selecionada no acervo" }),
							stats = el("p");
						img.onload = () =>
							(stats.textContent =
								img.naturalWidth + " × " + img.naturalHeight + " px · " + a.size + " bytes");
						img.src = a.src;
						detail.replaceChildren(
							img,
							stats,
							el("p", "Referências literais e capas: " + (a.refs.join(" · ") || "nenhuma encontrada")),
						);
						detail.scrollIntoView({ block: "nearest" });
					}),
				);
		}
	}
	q.oninput = draw;
	view.append(field("Procurar no acervo publicado", q), list, detail);
	draw();
}
function taxonomy(page, original) {
	const isArea = page === "areas",
		name = isArea ? "areas" : "glossary";
	const v =
		original ??
		(isArea ? { slug: "", label: "", tone: "programacao" } : { id: "", term: "", definition: "" });
	const form = el("dialog"),
		controls = {};
	form.append(el("h2", isArea ? "Área temática" : "Nota de glossário"));
	for (const [key, label] of Object.entries(
		isArea
			? { slug: "Identificador", label: "Rótulo", tone: "Cor existente" }
			: {
					id: "Identificador",
					term: "Termo",
					definition: "Definição",
					expandedName: "Nome em inglês",
					expandedNamePtBr: "Nome em português",
					aliases: "Aliases separados por vírgula",
				},
	)) {
		const val = Array.isArray(v[key]) ? v[key].join(", ") : (v[key] ?? "");
		const c =
			key === "tone"
				? select(
						data.areas.map((a) => a.tone),
						val,
					)
				: key === "definition"
					? area(val)
					: input(val);
		if (original && key === "id") c.readOnly = true;
		form.append(field(label, c));
		controls[key] = c;
	}
	const feedback = el("div");
	form.append(
		button("Revisar cadastro", async () => {
			try {
				const value = Object.fromEntries(
					Object.entries(controls)
						.filter(([, c]) => c.value.trim())
						.map(([k, c]) => [k, k === "aliases" ? c.value.split(",").map((v) => v.trim()) : c.value]),
				);
				const { ticket, diff } = await api("taxonomy", { name, value, original });
				feedback.replaceChildren(el("pre", diff || "Sem mudanças."));
				if (diff)
					feedback.append(
						button("Confirmar este diff e aplicar", async () => {
							await api("apply", { ticket, confirmed: true });
							form.close();
							await reload();
							await route();
						}),
					);
			} catch (e) {
				feedback.textContent = e.message;
			}
		}),
		feedback,
		button("Fechar", () => form.close()),
	);
	form.onclose = () => form.remove();
	document.body.append(form);
	form.showModal();
}
async function route() {
	const page = location.hash.slice(1) || "inicio";
	await notebook.save();
	view.replaceChildren();
	notice("");
	for (const a of document.querySelectorAll("nav a")) {
		if (a.hash === "#" + page) a.setAttribute("aria-current", "page");
		else a.removeAttribute("aria-current");
	}
	if (page === "acervo") library();
	else if (page === "editor") notebook.render(view);
	else if (page === "revisao") await notebook.review(view);
	else if (page === "midia" || page === "modelos") assets(page === "modelos");
	else if (page === "graficos") {
		view.append(head("Gráficos e dados"));
		charts(view);
	} else if (page === "areas" || page === "glossario") {
		view.append(
			head(page === "areas" ? "Áreas e tags" : "Glossário"),
			button("Cadastrar", () => taxonomy(page)),
		);
		for (const a of page === "areas" ? data.areas : data.glossary) {
			const p = el("article", null, { class: "panel" });
			p.append(
				el("strong", a.term ?? a.label),
				el(
					"p",
					a.definition ??
						data.items.filter((i) => (i.categories ?? i.areas).some((t) => t.label === a.label)).length +
							" registros",
				),
			);
			if (a.term)
				p.append(
					button("Editar definição", () => taxonomy(page, a)),
					button("Inserir termo no rascunho", () =>
						notebook.appendBlock('<GlossaryTerm id="' + a.id + '" />', "GlossaryTerm"),
					),
				);
			view.append(p);
		}
	} else if (page === "componentes") {
		view.append(head("Blocos editoriais"));
		for (const b of blocks)
			view.append(
				el(
					"p",
					b.section + " / " + b.name + (b.component ? " — src/components/" + b.component + ".astro" : ""),
				),
			);
	} else if (page === "config") {
		view.append(
			head("Configurações locais"),
			el(
				"p",
				"Escuta somente em loopback. Git e publicação permanecem manuais. Para compilar um rascunho confiável, consulte docs/studio-4096/README.md.",
			),
			el("pre", data.branch + "\n" + data.status),
			button("Atualizar estado do disco", async () => {
				await reload();
				await route();
			}),
		);
	} else {
		view.append(
			full,
			head("Bancada editorial"),
			el("p", "Escolha um trabalho, abra um rascunho ou volte ao ponto em que parou."),
			newForm(),
			link("Explorar o acervo →", "#acervo"),
		);
		const counts = Object.fromEntries(
			["projetos", "artigos", "oficina"].map((k) => [k, data.items.filter((i) => i.kind === k).length]),
		);
		view.append(
			el("h2", "No acervo"),
			el(
				"p",
				counts.projetos +
					" projetos e experimentos · " +
					counts.artigos +
					" artigos · " +
					counts.oficina +
					" casos de oficina",
			),
			el(
				"p",
				data.items.filter((i) => i.path).length +
					" registros com página · " +
					data.items.filter((i) => !i.path).length +
					" sem página · " +
					data.missing.length +
					" capas não localizadas",
			),
			el("h2", "Rascunhos locais"),
		);
		if (!data.drafts.length) view.append(el("p", "Nenhum rascunho salvo."));
		for (const name of data.drafts) {
			const m = /^(projetos|artigos|oficina)-(.+)\.json$/.exec(name);
			if (m) view.append(button(m[2], () => notebook.open(m[1], m[2])));
		}
		view.append(
			el("h2", "Repositório"),
			el("pre", data.branch + "\n" + (data.status || "Árvore de trabalho limpa.")),
		);
	}
}
window.addEventListener(
	"hashchange",
	guard(async () => {
		await reload();
		await route();
	}),
);
await guard(async () => {
	await reload();
	await route();
})();
