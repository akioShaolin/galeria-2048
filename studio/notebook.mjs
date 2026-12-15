import { $, api, el, input, area, select, field, button, wrap, notice, guard, link } from "./ui.mjs";
import { sectionAccent } from "./section-accent.mjs";
import { blocks, insert } from "./blocks.mjs";
export let draft = null;
let changed = false,
	queue = Promise.resolve(),
	timer,
	stamp = 0,
	history = [],
	future = [];
let catalog, refresh;
const marker = "<!-- Insira as seções aqui. -->";
export function setup(data, reload) {
	catalog = data;
	refresh = reload;
}
export function dirty() {
	return changed;
}
export function touch() {
	changed = true;
	stamp++;
	clearTimeout(timer);
	timer = setTimeout(guard(save), 700);
	notice("Alterações no rascunho · salvamento local pendente.");
}
export function save() {
	clearTimeout(timer);
	const job = queue
		.catch(() => {})
		.then(async () => {
			if (!changed || !draft) return;
			const captured = stamp,
				current = draft,
				result = await api("draft", current);
			current.revision = result.revision;
			if (captured === stamp) {
				changed = false;
				notice("Rascunho salvo nesta máquina. O acervo não foi alterado.");
			}
		});
	queue = job;
	return job;
}
window.addEventListener("beforeunload", (e) => {
	if (changed) {
		e.preventDefault();
		e.returnValue = "";
	}
});
export async function open(kind, id, isNew = false) {
	await save();
	const d = await api("open", { kind, id });
	if (isNew && d.original) throw Error("Já existe um registro com esse ID.");
	if (!d.meta) {
		const common = {
			id,
			title: "",
			description: "",
			image: "",
			keywords: [],
			path: "/" + kind + "/" + id + "/",
		};
		d.meta =
			kind === "projetos"
				? {
						...common,
						type: "PROJETO",
						number: String(Math.max(0, ...catalog.items.map((i) => +i.number || 0)) + 1).padStart(3, "0"),
						categories: [],
						page: { code: "", subtitle: "", status: [], timeline: [], specifications: [] },
					}
				: kind === "artigos"
					? { ...common, type: "ARTIGO / REFERÊNCIA TÉCNICA", code: "", label: "ARTIGO", areas: [] }
					: { ...common, type: "OFICINA", subtype: "DIAGNÓSTICO", code: "", areas: [] };
	}
	draft = d;
	history = [];
	future = [];
	changed = false;
	location.hash = "editor";
	if ($("#view")) render($("#view"));
	notice("");
}
export function updateSource(s, record = true) {
	if (!draft || s === draft.source) return;
	if (record) {
		history.push(draft.source);
		if (history.length > 40) history.shift();
		future = [];
	}
	draft.source = s;
	touch();
}
function undo(forward) {
	const from = forward ? future : history,
		to = forward ? history : future;
	if (!from.length) return;
	to.push(draft.source);
	updateSource(from.pop(), false);
	render($("#view"));
}
function metaFields() {
	const box = el("details");
	box.append(el("summary", "Cabeçalho, cartão e cadastro canônico"));
	const m = draft.meta;
	function bind(label, key, control) {
		control.oninput = () => {
			if (control.value === "") delete m[key];
			else m[key] = control.value;
			touch();
		};
		box.append(field(label, control));
	}
	bind("Título", "title", input(m.title));
	bind("Descrição curta", "description", area(m.description, 2));
	const choices = ["", ...catalog.images];
	if (m.image && !choices.includes(m.image)) choices.push(m.image);
	bind("Imagem de capa", "image", select(choices, m.image));
	if (draft.kind !== "oficina")
		bind("Enquadramento", "imageFit", select(["", "contain", "cover"], m.imageFit ?? ""));
	for (const [k, l] of [
		["number", "Número"],
		["code", "Código"],
		["label", "Rótulo"],
	])
		if (k in m) bind(l, k, input(m[k]));
	if (draft.kind === "projetos") {
		bind("Tipo", "type", select(["PROJETO", "EXPERIMENTO"], m.type));
		bind("Repositório", "repository", input(m.repository ?? ""));
		if (!draft.original?.path) {
			const chk = input("", "checkbox");
			chk.checked = !m.path;
			chk.onchange = () => {
				if (chk.checked) delete m.path;
				else m.path = "/" + draft.kind + "/" + draft.id + "/";
				touch();
			};
			box.append(field("Entrada futura (sem página pública)", chk));
		}
		if (m.page) {
			for (const [k, l] of [
				["code", "Código do projeto"],
				["subtitle", "Subtítulo"],
			]) {
				const ctrl = input(m.page[k]);
				ctrl.oninput = () => {
					m.page[k] = ctrl.value;
					touch();
				};
				box.append(field(l, ctrl));
			}
			for (const [group, keys] of [
				["status", ["label", "value", "tone"]],
				["timeline", ["year", "title", "text"]],
				["specifications", ["name", "value"]],
			]) {
				const holder = el("details");
				holder.append(
					el(
						"summary",
						{ status: "Painel de estado", timeline: "Histórico", specifications: "Especificações" }[group],
					),
				);
				const items = el("div");
				holder.append(items);
				const draw = () => {
					items.replaceChildren();
					m.page[group].forEach((row, i) => {
						const line = el("div", null, { class: "panel" });
						for (const k of keys) {
							const ctrl = input(row[k] ?? "");
							ctrl.oninput = () => {
								row[k] = ctrl.value;
								touch();
							};
							line.append(
								field(
									{
										label: "Rótulo",
										value: "Valor",
										tone: "Tom",
										year: "Período",
										title: "Título",
										text: "Texto",
										name: "Nome",
									}[k],
									ctrl,
								),
							);
						}
						line.append(
							wrap(
								button("Subir", () => {
									if (i) {
										m.page[group].splice(i - 1, 0, m.page[group].splice(i, 1)[0]);
										draw();
										touch();
									}
								}),
								button("Remover linha", () => {
									m.page[group].splice(i, 1);
									draw();
									touch();
								}),
							),
						);
						items.append(line);
					});
				};
				draw();
				holder.append(
					button("Adicionar linha", () => {
						m.page[group].push(Object.fromEntries(keys.map((k) => [k, ""])));
						draw();
						touch();
					}),
				);
				box.append(holder);
			}
		}
	} else if (draft.kind === "artigos") {
		bind("Publicação (data fornecida pelo autor)", "publishedOn", input(m.publishedOn ?? "", "date"));
		bind("Atualização editorial", "updatedOn", input(m.updatedOn ?? "", "date"));
		bind("Tipo bibliográfico", "schemaType", select(["", "Article", "TechArticle"], m.schemaType ?? ""));
	} else
		bind(
			"Modalidade",
			"subtype",
			select(["DIAGNÓSTICO", "REPARO", "INVESTIGAÇÃO", "DESMONTAGEM TÉCNICA"], m.subtype),
		);
	const tags = m.categories ?? m.areas;
	const info = el("p", null, { "aria-live": "polite" });
	box.querySelector("summary").after(info);
	const showAccent = () => {
		if (!draft.source.includes('from "../../data/section-accent.mjs"')) {
			info.textContent = "Cor dos rótulos: definida no CSS próprio desta página histórica.";
			return;
		}
		const a = sectionAccent(m, catalog.areas);
		info.textContent = "Cor dos rótulos: " + a.label + " · " + a.source;
		info.style.borderInlineStart = "4px solid " + a.css;
		info.style.paddingInlineStart = ".65rem";
	};
	showAccent();
	for (const a of catalog.areas) {
		const chk = input("", "checkbox");
		chk.checked = tags.some((t) => t.label === a.label);
		chk.onchange = () => {
			if (chk.checked) tags.push({ label: a.label, tone: a.tone });
			else
				tags.splice(
					tags.findIndex((t) => t.label === a.label),
					1,
				);
			showAccent();
			touch();
		};
		box.append(wrap(chk, el("span", a.label)));
		chk.setAttribute("aria-label", a.label);
	}
	const words = input(m.keywords.join(", "));
	words.oninput = () => {
		m.keywords = words.value
			.split(",")
			.map((x) => x.trim())
			.filter(Boolean);
		touch();
	};
	box.append(field("Palavras-chave (separadas por vírgula)", words));
	return box;
}
export function appendBlock(snippet, component) {
	if (!draft) throw Error("Abra um rascunho antes de inserir.");
	let pos = draft.source.indexOf(marker);
	if (pos < 0) pos = draft.source.lastIndexOf("</main>");
	if (pos < 0)
		throw Error("Escolha a posição no editor de fonte; não foi encontrado um ponto de inserção seguro.");
	updateSource(insert(draft.source, snippet + "\n", pos, component));
	notice("Bloco inserido no rascunho.");
}
function palette(source) {
	const dialog = el("dialog");
	const type = select(blocks.map((x) => x.name)),
		params = el("div");
	let values;
	const draw = () => {
		params.replaceChildren();
		values = {};
		for (const [k, v] of Object.entries(blocks[type.selectedIndex].fields)) {
			const ctrl = area(v, 3);
			values[k] = ctrl;
			params.append(field(k, ctrl));
		}
		if (type.value === "Markdown") {
			const c = values.Texto;
			for (const [l, s] of [
				["Negrito", "**"],
				["Itálico", "*"],
				["Código", String.fromCharCode(96)],
			])
				params.append(
					button(l, () => {
						c.setRangeText(
							s + c.value.slice(c.selectionStart, c.selectionEnd) + s,
							c.selectionStart,
							c.selectionEnd,
							"end",
						);
						c.focus();
					}),
				);
		}
		if (type.value === "Equação") {
			const c = values.LaTeX,
				preview = el("div", null, { "aria-live": "polite" });
			let seq = 0;
			const run = async () => {
				const n = ++seq;
				try {
					const r = await api("formula", { tex: c.value, display: true });
					if (n === seq) preview.innerHTML = r.html;
				} catch (e) {
					if (n === seq) preview.textContent = e.message;
				}
			};
			for (const x of [
				"\\frac{}{}",
				"\\sqrt{}",
				"^{}",
				"_{}",
				"\\theta",
				"\\sin",
				"\\sum_{}^{}",
				"\\int",
				"\\lim",
				"\\vec{}",
				"\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}",
			])
				params.append(
					button(x, () => {
						c.setRangeText(x, c.selectionStart, c.selectionEnd, "end");
						c.focus();
						void run();
					}),
				);
			c.oninput = run;
			params.append(preview);
		}
		if (type.value === "Link") {
			const routes = select([
				["", "Escolha um registro do acervo"],
				...catalog.items.filter((i) => i.path).map((i) => [i.path, i.title]),
			]);
			routes.onchange = () => {
				if (routes.value) {
					values.Destino.value = routes.value;
					values.Texto.value = routes.selectedOptions[0].textContent;
				}
			};
			params.append(field("Destino interno", routes));
		}
		if (type.value === "Tabela / colar planilha") {
			const c = values["Linhas (colunas separadas por tabulação)"],
				sheet = el("div");
			let grid;
			const sync = () => (c.value = grid.map((r) => r.join("\t")).join("\n"));
			const drawSheet = () => {
				sheet.replaceChildren();
				grid.forEach((row, i) => {
					const line = wrap();
					row.forEach((v, j) => {
						const cell = input(v);
						cell.style.width = "9rem";
						cell.setAttribute("aria-label", "Linha " + (i + 1) + ", coluna " + (j + 1));
						cell.oninput = () => {
							row[j] = cell.value;
							sync();
						};
						line.append(cell);
					});
					line.append(
						button("↑ linha", () => {
							if (i) grid.splice(i - 1, 0, grid.splice(i, 1)[0]);
							sync();
							drawSheet();
						}),
						button("− linha", () => {
							if (grid.length > 1) grid.splice(i, 1);
							sync();
							drawSheet();
						}),
					);
					sheet.append(line);
				});
				grid[0].forEach((_, i) =>
					sheet.append(
						button("← coluna " + (i + 1), () => {
							if (i) grid.forEach((r) => r.splice(i - 1, 0, r.splice(i, 1)[0]));
							sync();
							drawSheet();
						}),
						button("− coluna " + (i + 1), () => {
							if (grid[0].length > 1) grid.forEach((r) => r.splice(i, 1));
							sync();
							drawSheet();
						}),
					),
				);
				sheet.append(
					button("+ Linha", () => {
						grid.push(grid[0].map(() => ""));
						sync();
						drawSheet();
					}),
					button("+ Coluna", () => {
						grid.forEach((r) => r.push(""));
						sync();
						drawSheet();
					}),
				);
			};
			params.append(
				button("Abrir linhas e colunas", () => {
					grid = c.value
						? c.value.split(/\r?\n/).map((r) => r.split("\t"))
						: [
								["", ""],
								["", ""],
							];
					if (grid.some((r) => r.length !== grid[0].length)) throw Error("Confira as colunas coladas.");
					drawSheet();
				}),
				sheet,
			);
		}
	};
	type.onchange = draw;
	draw();
	dialog.append(
		el("h2", "Inserir no cursor"),
		field("Tipo de bloco", type),
		params,
		wrap(
			button("Inserir", async () => {
				const b = blocks[type.selectedIndex],
					v = Object.fromEntries(Object.entries(values).map(([k, n]) => [k, n.value]));
				try {
					const snippet = await b.render(v, api),
						pos = source.selectionStart;
					if (pos === 0) appendBlock(snippet, b.component);
					else updateSource(insert(draft.source, snippet, pos, b.component));
					source.value = draft.source;
					dialog.close();
				} catch (e) {
					dialog.querySelector("output").textContent = e.message;
				}
			}),
			button("Cancelar", () => dialog.close()),
		),
		el("output"),
	);
	dialog.onclose = () => dialog.remove();
	document.body.append(dialog);
	dialog.showModal();
	type.focus();
}
export async function review(host) {
	await save();
	host.replaceChildren(el("h1", "Revisão e validação"));
	if (!draft) {
		host.append(el("p", "Abra um rascunho no acervo para comparar com o disco."));
		return;
	}
	try {
		const { ticket, diff, warnings } = await api("review", draft);
		if (warnings?.length) {
			host.append(
				el("h2", "Pontos para conferir"),
				el("pre", warnings.join("\n")),
				link("Voltar aos campos e blocos", "#editor"),
			);
		}
		host.append(el("pre", diff || "Nenhuma diferença no disco."));
		if (!diff) return;
		const consent = input("", "checkbox");
		const apply = button("Aplicar mudanças locais", async () => {
			if (!consent.checked) return;
			apply.disabled = true;
			const result = await api("apply", { ticket, confirmed: true });
			const fresh = await api("open", { kind: draft.kind, id: draft.id, disk: true });
			draft = fresh;
			touch();
			await save();
			await refresh();
			host.replaceChildren(
				el("h1", "Alterações aplicadas"),
				el("pre", result.files.join("\n")),
				link("Voltar ao editor", "#editor"),
			);
		});
		apply.disabled = true;
		consent.onchange = () => (apply.disabled = !consent.checked);
		host.append(
			field("Li o diff, revisei a privacidade e autorizo a gravação local desses arquivos.", consent),
			apply,
		);
	} catch (e) {
		host.append(el("p", e.message), link("Corrigir no editor", "#editor"));
	}
}
export function render(host) {
	host.replaceChildren(el("h1", draft ? "Editor · " + draft.id : "Editor editorial"));
	if (!draft) {
		host.append(link("Escolher ou criar um registro", "#acervo"));
		return;
	}
	const src = area(draft.source, 24);
	src.className = "source";
	src.oninput = () => updateSource(src.value);
	src.setAttribute("aria-label", "Código Astro da página");
	const visual = el("section"),
		tools = wrap(
			button("Inserir bloco", () => palette(src)),
			button("Desfazer", () => undo(false)),
			button("Refazer", () => undo(true)),
			button("Salvar rascunho", async () => {
				touch();
				await save();
			}),
			link("Revisar mudanças", "#revisao"),
		);
	tools.prepend(
		button("Editor de código", async () => {
			const { mount } = await import("/source-editor.mjs"),
				dialog = el("dialog"),
				language = select(["Astro", "HTML", "TypeScript", "CSS", "Markdown"]),
				holder = el("div");
			let editor;
			const show = () => {
				editor?.destroy();
				editor = mount(
					holder,
					draft.source,
					language.value,
					(s) => {
						updateSource(s);
						src.value = s;
					},
					(sel) => src.setSelectionRange(sel.from, sel.to),
				);
				editor.focus();
			};
			language.onchange = show;
			dialog.append(
				el("h2", "Fonte · " + draft.id),
				field("Realce de sintaxe", language),
				el("p", "Ctrl+F procura e substitui. As edições ficam no rascunho."),
				holder,
				button("Voltar à página", () => dialog.close()),
			);
			dialog.onclose = () => {
				editor?.destroy();
				dialog.remove();
			};
			document.body.append(dialog);
			dialog.showModal();
			show();
		}),
	);
	const find = input();
	const repl = input();
	tools.append(
		field("Procurar no código", find),
		button("Próxima ocorrência", () => {
			let i = src.value.indexOf(find.value, src.selectionEnd);
			if (i < 0) i = src.value.indexOf(find.value);
			if (i >= 0) {
				src.focus();
				src.setSelectionRange(i, i + find.value.length);
			}
		}),
		field("Substituir por", repl),
		button("Substituir seleção", () => {
			if (
				src.selectionEnd > src.selectionStart &&
				src.value.slice(src.selectionStart, src.selectionEnd) === find.value
			) {
				src.setRangeText(repl.value);
				updateSource(src.value);
			}
		}),
	);
	async function visualMode() {
		const base = draft.source,
			{ blocks: parts, groups, errors } = await api("inspect", { source: base });
		visual.replaceChildren(el("h2", "Estrutura e texto reconhecidos"));
		if (errors.length) {
			visual.append(el("pre", errors.join("\n")));
			return;
		}
		const apply = async (next) => {
			if (draft.source !== base) throw Error("Atualize os trechos antes desta alteração.");
			updateSource(next);
			src.value = next;
			await visualMode();
		};
		const move = (item, pos) => {
			if (pos >= item.start && pos <= item.end) return;
			const snippet = base.slice(item.start, item.end);
			return apply(
				pos < item.start
					? base.slice(0, pos) + snippet + "\n" + base.slice(pos, item.start) + base.slice(item.end)
					: base.slice(0, item.start) + base.slice(item.end, pos) + "\n" + snippet + base.slice(pos),
			);
		};
		let dragging;
		for (const g of groups.filter((g) => g.items.length)) {
			const list = el("details");
			list.append(el("summary", g.tag + " · " + g.items.length + " blocos"));
			g.items.forEach((b, i) => {
				const fragment = base.slice(b.start, b.end),
					line = wrap(el("strong", b.tag), el("small", fragment.slice(0, 65)));
				line.draggable = true;
				line.ondragstart = () => (dragging = b);
				line.ondragover = (e) => e.preventDefault();
				line.ondrop = guard(async (e) => {
					e.preventDefault();
					if (dragging) await move(dragging, b.start);
				});
				if (i) line.append(button("↑", () => move(b, g.items[i - 1].start)));
				if (i + 1 < g.items.length) line.append(button("↓", () => move(b, g.items[i + 1].end)));
				const dest = select(
					groups.map((x, j) => [j, x.tag + " · " + base.slice(0, x.start).split("\n").length]),
				);
				dest.setAttribute("aria-label", "Destino do bloco");
				line.append(
					dest,
					button("Mover para o fim do grupo", () => move(b, groups[+dest.value].end)),
					button("Duplicar", () => apply(base.slice(0, b.end) + "\n" + fragment + base.slice(b.end))),
					button("Remover", () => {
						if (confirm("Remover este bloco do rascunho?"))
							return apply(base.slice(0, b.start) + base.slice(b.end));
					}),
				);
				list.append(line);
			});
			visual.append(list);
		}
		const filter = input();
		visual.append(field("Filtrar trechos", filter));
		const list = el("div");
		visual.append(list);
		function draw() {
			list.replaceChildren();
			for (const p of parts.filter((p) => p.text.toLowerCase().includes(filter.value.toLowerCase()))) {
				const ctrl = area(p.text, 2);
				list.append(
					field(p.tag, ctrl),
					button("Aplicar ao trecho", async () => {
						if (draft.source !== base) throw Error("A fonte mudou. Atualize os trechos.");
						const replacement = ctrl.value.replace(
							/[<>{}]/g,
							(c) => ({ "<": "&lt;", ">": "&gt;", "{": "&#123;", "}": "&#125;" })[c],
						);
						updateSource(base.slice(0, p.start) + replacement + base.slice(p.end));
						src.value = draft.source;
						await visualMode();
					}),
				);
			}
		}
		filter.oninput = draw;
		draw();
		visual.append(
			el("p", "Componentes, expressões, comentários, estilos e scripts permanecem no modo fonte."),
		);
	}
	const back = button("Restaurar revisão anterior", async () => {
		if (!confirm("Substituir o rascunho pela revisão local anterior?")) return;
		await save();
		draft = await api("restore", draft);
		touch();
		render(host);
	});
	host.append(
		metaFields(),
		tools,
		src,
		wrap(
			button("Editar trechos visualmente", visualMode),
			back,
			link("Monster Hub (outra aba)", "http://" + location.host + "/monster-hub/"),
		),
		visual,
	);
	const snaps = el("details"),
		list = el("div");
	snaps.append(el("summary", "Cópias locais e recuperação"));
	const versions = async () => {
		await save();
		const r = await api("snapshots", draft);
		list.replaceChildren();
		for (const name of r.names)
			list.append(
				button("Restaurar " + new Date(Number(name.split("-")[0])).toLocaleString("pt-BR"), async () => {
					await save();
					draft = await api("snapshotOpen", { ...draft, name });
					touch();
					render(host);
				}),
			);
	};
	snaps.append(
		wrap(
			button("Duplicar rascunho como cópia local", async () => {
				await save();
				await api("snapshot", draft);
				await versions();
			}),
			button("Listar cópias", versions),
			button("Reabrir fonte e cadastro do disco", async () => {
				if (!confirm("Reabrir o disco? O rascunho atual continuará salvo até sua próxima edição.")) return;
				await save();
				const fresh = await api("open", { kind: draft.kind, id: draft.id, disk: true });
				if (!fresh.meta) throw Error("O registro ainda não existe no acervo.");
				draft = fresh;
				render(host);
			}),
			button("Descartar rascunho", async () => {
				if (!confirm("Descartar o rascunho local sem alterar o acervo?")) return;
				await save();
				await api("discard", { ...draft, confirmed: true });
				draft = null;
				location.hash = "acervo";
			}),
		),
		list,
	);
	host.append(snaps);
	if (draft.meta.path) {
		const box = el("details"),
			frame = el("iframe", null, {
				title: "Prévia compilada do rascunho",
				sandbox: "allow-scripts allow-same-origin",
				referrerpolicy: "no-referrer",
			}),
			size = select(["375", "768", "1024", "1440"]);
		const url = "http://127.0.0.1:4196" + draft.meta.path;
		frame.style.cssText = "height:65vh;max-width:100%;border:1px solid var(--line);resize:horizontal";
		frame.style.width = "375px";
		size.onchange = () => (frame.style.width = size.value + "px");
		box.append(
			el("summary", "Prévia com os componentes reais"),
			el(
				"p",
				"Salve o rascunho, leia a fonte e execute este comando no terminal somente se confiar nela. O Astro executa o frontmatter. A prévia não altera as páginas do acervo.",
			),
			el("pre", "npm run studio:preview -- " + draft.kind + " " + draft.id + " --confiavel"),
			wrap(
				field("Largura em pixels", size),
				button("Carregar prévia compilada", () => {
					frame.src = url;
				}),
				button("Ver cartão compilado", () => {
					frame.src = "http://127.0.0.1:4196/cartao-do-rascunho/";
				}),
				link("Abrir prévia em outra aba", url),
			),
			frame,
		);
		host.append(box);
		const out = el("div", null, { "aria-live": "polite" });
		host.append(
			button("Gerar página autônoma", async () => {
				out.replaceChildren();
				notice("");
				await save();
				const r = await api("autonomous", {
					kind: draft.kind,
					id: draft.id,
					revision: draft.revision,
					source: draft.source,
					meta: draft.meta,
				});
				out.replaceChildren(
					el(
						"p",
						r.mode === "html"
							? "HTML único: abra index.html diretamente."
							: "Pacote independente: abra um terminal nesta pasta e execute o comando abaixo.",
					),
					el("pre", r.folder),
				);
				if (r.mode !== "html")
					out.append(
						el("pre", "python -m http.server 4197 --bind 127.0.0.1"),
						link("Abrir cópia de validação", "http://127.0.0.1:4197/"),
					);
				if (r.external.length)
					out.append(el("p", "Recursos externos não incorporados: " + r.external.join(", ")));
			}),
			el("p", "A cópia usa a revisão compilada. Para preparar sem manter o servidor de prévia aberto:"),
			el("pre", "npm run studio:preview -- " + draft.kind + " " + draft.id + " --confiavel --somente-build"),
			out,
		);
	}
}
