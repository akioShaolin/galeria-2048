const $ = (id) => document.getElementById(id);
const labels = { parentesco: "Parentesco", influencia: "Influência", paralelo: "Paralelo" };
const crossingLabels = { ancestry: "Parentesco × parentesco", influence: "Influência × influência", mixed: "Influência × parentesco", parallel: "Envolvendo paralelos" };
const relationForm = $("relation-form");
const field = (name) => relationForm.elements.namedItem(name);
const clone = (value) => structuredClone(value);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const format = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 }).format;
const formatCost = new Intl.NumberFormat("pt-BR", { maximumSignificantDigits: 10 }).format;
const weightRanges = { normal: { max: 100, step: 0.01 }, fine: { max: 0.0001, step: 0.0000001 } };
const normalized = (text) => String(text ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");
let disk, draft, definitions, result, resultConfig, cy, controller, sequence = 0, editId = null, review, formDirty = false, saving = false;
let fineLengthWeight = false;
const isDirty = (key) => !!disk && !same(draft[key], disk[key]);
const dirty = () => formDirty || ["relations", "config"].some(isDirty);
const nodes = new Map();

function element(name, text, attrs = {}) {
	const node = document.createElement(name);
	if (text !== undefined) node.textContent = text;
	for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
	return node;
}
function button(text, fn, attrs = {}) {
	const b = element("button", text, { type: "button", ...attrs });
	b.addEventListener("click", fn);
	return b;
}
function status(text, error = false) {
	$("status").textContent = text;
	$("status").dataset.error = String(error);
}
async function api(path, payload, signal) {
	const response = await fetch("/api/" + path, payload === undefined ? { signal } : {
		method: "POST", signal, headers: { "Content-Type": "application/json", "X-Monster-Hub-Token": definitions.token },
		body: JSON.stringify(payload),
	});
	const value = await response.json();
	if (!response.ok) throw new Error(value.error || "Não foi possível concluir a operação.");
	return value;
}
const safely = (fn) => async (...args) => { try { await fn(...args); } catch (error) { status(error.message, true); } };
function chooseTab(tab) {
	document.querySelectorAll("[data-tab]").forEach((node) => node.setAttribute("aria-pressed", String(node.dataset.tab === tab)));
	document.querySelectorAll("[data-panel]").forEach((node) => { node.hidden = node.dataset.panel !== tab; });
}
document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => chooseTab(b.dataset.tab)));

function updateDirty() {
	$("dirty").textContent = dirty() ? "ALTERAÇÕES NÃO SALVAS" : "SEM ALTERAÇÕES PENDENTES";
	$("review-relations").disabled = saving || formDirty || !isDirty("relations");
	$("review-config").disabled = saving || formDirty || !isDirty("config");
	$("show-edge").disabled = !editId || !cy?.getElementById(editId).length;
	const summary = [];
	if (isDirty("relations")) {
		const rows = new Map(draft.relations.map((row) => [row.id, row]));
		const originals = new Map(disk.relations.map((row) => [row.id, row]));
		const edited = [...rows].filter(([id, row]) => originals.has(id) && !same(originals.get(id), row)).length;
		const added = [...rows.keys()].filter((id) => !originals.has(id)).length;
		const removed = [...originals.keys()].filter((id) => !rows.has(id)).length;
		summary.push(added + " novas, " + edited + " editadas, " + removed + " excluídas no rascunho.");
	}
	if (isDirty("config")) summary.push("A configuração de otimização foi alterada.");
	if (formDirty) summary.push("Há campos do editor ainda não aplicados ao rascunho.");
	if (!summary.length) summary.push("Nenhuma alteração no rascunho.");
	$("draft-summary").replaceChildren(...summary.map((text) => element("li", text)));
}
function changed() {
	sequence++;
	controller?.abort();
	$("simulate").disabled = false;
	$("simulate").textContent = "Simular e comparar";
	updateDirty();
	status("Rascunho alterado. Simule para atualizar o mapa e as métricas.");
}
const title = (id) => nodes.get(id)?.title ?? id;
const describe = ({ source, target, kind }) => title(source) + (kind === "paralelo" ? " ↔ " : " → ") + title(target);

function showList() {
	const query = normalized($("relation-search").value);
	const kind = $("relation-filter").value;
	const rows = draft.relations.filter((row) => (!kind || row.kind === kind) &&
		normalized([row.id, describe(row), row.description, row.label].join(" ")).includes(query));
	$("relation-count").textContent = rows.length + " de " + draft.relations.length + " relações no rascunho.";
	$("relation-list").replaceChildren(...rows.map((row) => button(labels[row.kind] + " · " + describe(row), () => edit(row.id), {
		"aria-pressed": String(row.id === editId),
	})));
}
function formLabels() {
	const kind = field("kind").value;
	const names = kind === "parentesco" ? ["Ascendente", "Descendente"] : kind === "influencia" ? ["Influenciador", "Influenciado"] : ["Conteúdo A", "Conteúdo B"];
	$("source-label").firstElementChild.textContent = names[0];
	$("target-label").firstElementChild.textContent = names[1];
	$("direction").textContent = kind === "paralelo" ? "Paralelo não tem direção genealógica." : names[0] + " → " + names[1] + ".";
	$("reverse").disabled = kind === "paralelo";
}
function protectForm() { return !formDirty || window.confirm("Descartar os campos ainda não aplicados ao rascunho?"); }
function edit(id) {
	if (!protectForm()) return;
	const row = id ? draft.relations.find((item) => item.id === id) : null;
	if (id && !row) { status("A relação não está no rascunho."); return; }
	editId = id;
	chooseTab("relations");
	relationForm.hidden = false;
	relationForm.reset();
	for (const key of ["id", "source", "target", "subtype", "label", "description"]) field(key).value = row?.[key] ?? "";
	field("id").readOnly = !!id;
	field("kind").value = row?.kind ?? "parentesco";
	$("form-title").textContent = id ? "EDITAR / " + id : "NOVA RELAÇÃO";
	$("delete-relation").hidden = !id;
	formDirty = false;
	formLabels();
	showList();
	updateDirty();
}
function closeForm(force = false) {
	if (!force && !protectForm()) return false;
	editId = null;
	formDirty = false;
	relationForm.hidden = true;
	showList();
	updateDirty();
	return true;
}
$("relation-search").addEventListener("input", () => disk && showList());
$("relation-filter").addEventListener("change", () => disk && showList());
$("new-relation").onclick = () => disk && edit(null);
$("cancel-relation").onclick = () => closeForm();
relationForm.addEventListener("input", () => { formDirty = true; updateDirty(); });
relationForm.addEventListener("change", formLabels);
$("reverse").onclick = () => {
	if (field("kind").value === "paralelo") return;
	[field("source").value, field("target").value] = [field("target").value, field("source").value];
	formDirty = true;
	updateDirty();
};
relationForm.addEventListener("submit", (event) => {
	event.preventDefault();
	const row = {};
	for (const key of ["id", "source", "target", "kind", "subtype", "label", "description"]) {
		const value = field(key).value.trim();
		if (value) row[key] = value;
	}
	if (row.source === row.target) return status("Escolha dois conteúdos diferentes.", true);
	if (!editId && draft.relations.some(({ id }) => id === row.id)) return status("Já existe uma relação com esse ID.", true);
	draft.relations = editId ? draft.relations.map((old) => old.id === editId ? row : old) : [...draft.relations, row];
	formDirty = false;
	edit(row.id);
	changed();
});
$("delete-relation").onclick = () => {
	if (!editId || !window.confirm("Excluir " + editId + " do rascunho? O disco só muda após revisão e salvamento.")) return;
	draft.relations = draft.relations.filter(({ id }) => id !== editId);
	closeForm(true);
	changed();
};

function drawConfig(focus) {
	const config = draft.config;
	$("mode").value = config.mode;
	$("mode-help").textContent = config.mode === "lexicographic"
		? "O primeiro critério diferente decide. Use as setas para mudar a ordem. Os pesos ficam guardados para o modo ponderado."
		: "O custo é a soma de peso × medida normalizada. Penalidades podem compensar umas às outras; a ordem não altera o custo.";
	$("criteria").replaceChildren(...config.order.map((id, index) => {
		const { label, unit, scale } = definitions.criteria[id];
		const li = element("li");
		const group = element("div", undefined, { class: "group" });
		const move = (delta) => {
			[config.order[index], config.order[index + delta]] = [config.order[index + delta], config.order[index]];
			drawConfig("rank-" + id + "-" + delta);
			changed();
		};
		group.append(element("strong", (index + 1) + ". " + label), ...[-1, 1].map((delta) => {
			const b = button(delta < 0 ? "↑" : "↓", () => move(delta), { id: "rank-" + id + "-" + delta, "aria-label": (delta < 0 ? "Subir " : "Descer ") + label });
			b.disabled = index + delta < 0 || index + delta >= config.order.length;
			return b;
		}));
		const fineAvailable = id === "length";
		const weight = element("div", undefined, { class: fineAvailable ? "weight weight-precise" : "weight" });
		const range = element("input", undefined, { type: "range", min: 0, "aria-label": "Ajuste deslizante de peso: " + label });
		const number = element("input", undefined, { type: "number", min: 0, max: 100, step: "any", "aria-label": "Peso: " + label });
		number.value = config.weights[id];
		const help = fineAvailable ? element("small", undefined, { id: "length-weight-scale", class: "muted", "aria-live": "polite" }) : null;
		const scaleButton = fineAvailable ? button("Faixa fina", () => {
			fineLengthWeight = !fineLengthWeight;
			syncRange();
		}, { "aria-controls": "length-weight-slider" }) : null;
		if (fineAvailable) {
			range.id = "length-weight-slider";
			range.setAttribute("aria-describedby", help.id);
		}
		function syncRange() {
			const fine = fineAvailable && fineLengthWeight;
			const { max, step } = weightRanges[fine ? "fine" : "normal"];
			range.max = max;
			range.step = step;
			range.value = config.weights[id];
			if (scaleButton && help) {
				scaleButton.setAttribute("aria-pressed", String(fine));
				help.textContent = fine
					? "Controle: 0 a 0,0001 · passo de 0,0000001." + (config.weights[id] > max ? " O peso atual está fora dessa faixa e não foi alterado." : "")
					: "Controle: 0 a 100. O campo numérico aceita valores mais precisos.";
			}
		}
		syncRange();
		for (const input of [range, number]) input.addEventListener("input", () => {
			if (input.value === "" || !input.checkValidity()) return;
			config.weights[id] = input.valueAsNumber;
			if (input === range) number.value = range.value;
			syncRange();
			changed();
		});
		weight.append(range, number);
		li.append(group, element("small", "Medida em " + unit + " · divisor no custo: " + scale, { class: "muted" }), weight);
		if (scaleButton && help) {
			const controls = element("div", undefined, { class: "group weight-scale" });
			controls.append(scaleButton, help);
			li.append(controls);
		}
		return li;
	}));
	$("search-bounds").replaceChildren(...Object.entries(definitions.bounds).map(([key, { label, min, max }]) => {
		const node = element("label", label);
		const input = element("input", undefined, { type: "number", min, max, step: 1 });
		input.value = config.search[key];
		input.addEventListener("change", () => {
			if (!input.checkValidity() || input.value === "") { input.value = config.search[key]; return; }
			config.search[key] = input.valueAsNumber;
			changed();
		});
		node.append(input);
		return node;
	}));
	if (focus) {
		const target = $(focus);
		(target?.disabled ? target.parentElement.querySelector("button:not(:disabled)") : target)?.focus();
	}
}
$("mode").onchange = () => { draft.config.mode = $("mode").value; drawConfig(); changed(); };
$("reset-config").onclick = () => { draft.config = clone(definitions.defaults); drawConfig(); changed(); };

const activeResult = () => result?.[$("view").value];
const edgeLabel = (id) => {
	const edge = activeResult()?.graph.edges.find(({ data }) => data.id === id)?.data;
	return edge ? describe(edge) : id;
};
function showDetails(data, isEdge) {
	const selection = $("selection");
	if (isEdge) {
		selection.replaceChildren(element("strong", describe(data)), element("p", (data.label ?? labels[data.kind]) + " · " + (data.description ?? "Sem descrição.")));
		if (draft.relations.some(({ id }) => id === data.id)) selection.append(button("Editar relação", () => edit(data.id)));
	} else {
		selection.replaceChildren(element("strong", data.label), element("p", data.description));
		if (/^\/[a-z0-9/-]+\/$/i.test(data.url ?? "")) selection.append(element("a", "Abrir na Galeria local ↗", { href: "http://127.0.0.1:2048" + data.url, target: "_blank", rel: "noreferrer noopener" }));
	}
}
function highlight(item) {
	cy.elements().removeClass("is-focus is-neighbor is-dimmed");
	if (!item?.length) return;
	const nearby = item.union(item.neighborhood());
	cy.elements().difference(nearby).addClass("is-dimmed");
	nearby.difference(item).addClass("is-neighbor");
	item.addClass("is-focus");
}
function filterGraph() {
	if (!cy) return;
	const kind = $("graph-filter").value;
	cy.batch(() => {
		highlight(null);
		cy.elements().show();
		if (kind) {
			cy.edges().filter((edge) => edge.data("kind") !== kind).hide();
			cy.nodes().filter((node) => !node.connectedEdges(":visible").length).hide();
		}
	});
	fit();
}
function fit() {
	if (!cy) return;
	const visible = cy.elements(":visible");
	if (visible.length) cy.fit(visible, 32);
}
function renderGraph() {
	const data = activeResult()?.graph;
	if (!data) return;
	cy?.destroy();
	cy = window.cytoscape({
		container: $("graph"), elements: [...data.nodes, ...data.edges], layout: { name: "preset", fit: false },
		style: definitions.graphStyles, boxSelectionEnabled: false, autoungrabify: true, minZoom: 0.08, maxZoom: 3,
	});
	cy.on("tap", "node, edge", (event) => {
		highlight(event.target);
		showDetails(event.target.data(), event.target.isEdge());
	});
	cy.on("tap", (event) => { if (event.target === cy) highlight(null); });
	$("selection").textContent = data.nodes.length ? "Selecione um cartão ou uma aresta para ver os detalhes." : "Nenhuma relação neste desenho.";
	filterGraph();
	updateDirty();
}
new ResizeObserver(() => cy?.resize()).observe($("graph"));
$("view").onchange = () => { renderGraph(); drawDiagnostics(); };
$("graph-filter").onchange = filterGraph;
$("fit").onclick = fit;
for (const [id, factor] of [["zoom-in", 1.2], ["zoom-out", 1 / 1.2]]) $(id).onclick = () => {
	if (!cy) return;
	cy.zoom({ level: Math.max(cy.minZoom(), Math.min(cy.maxZoom(), cy.zoom() * factor)),
		renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
};
function selectItem(id) {
	if (!cy) return;
	$("graph-filter").value = "";
	filterGraph();
	const item = cy.getElementById(id);
	if (!item.length) return status("A relação ainda não aparece nesta visualização. Simule o rascunho.", true);
	highlight(item);
	cy.fit(item.isNode() ? item.closedNeighborhood() : item.union(item.connectedNodes()), 55);
	showDetails(item.data(), item.isEdge());
}
$("show-edge").onclick = () => selectItem(editId);
$("graph-search").onsubmit = (event) => {
	event.preventDefault();
	const query = normalized($("find").value.trim());
	if (!cy || !query) return;
	const node = cy.nodes().find((n) => [n.id(), n.data("label"), n.data("code")].some((value) => normalized(value).includes(query)));
	if (!node) return status("Nenhum conteúdo encontrado no desenho ativo.", true);
	selectItem(node.id());
};
function showPair(ids) {
	if (!cy) return;
	$("graph-filter").value = "";
	filterGraph();
	const pair = ids.reduce((items, id) => items.union(cy.getElementById(id)), cy.collection());
	highlight(pair.union(pair.connectedNodes()));
	cy.fit(pair.union(pair.connectedNodes()), 50);
	$("selection").replaceChildren(element("strong", "Par de arestas em cruzamento"), ...ids.map((id) => element("p", edgeLabel(id))));
}

function drawDiagnostics() {
	if (!result) return;
	const { baseline: a, candidate: b } = result;
	const metrics = [
		["Nós", (r) => r.nodes, false], ["Relações", (r) => r.edges, false],
		...Object.entries(crossingLabels).map(([key, name]) => [name, (r) => r.crossings[key], true]),
		...["ancestryBackward", "backward", "family", "alignment", "length", "displacement", "compactness"].map((id) =>
			[definitions.criteria[id].label + " (" + definitions.criteria[id].unit + ")", (r) => r.diagnostics.metrics[id], true]),
		["Largura (px)", (r) => r.width, false], ["Altura (px)", (r) => r.height, false], ["Área (px²)", (r) => r.area, false],
		["Propostas avaliadas", (r) => r.diagnostics.evaluations, false], ["Melhorias adotadas", (r) => r.diagnostics.improvements, false],
		["Rodadas", (r) => r.diagnostics.rounds, false], ["Propostas rejeitadas", (r) => r.diagnostics.rejected, false],
		["Violações no desenho final", (r) => r.violations, true], ["Processamento (ms)", (r) => r.diagnostics.elapsedMs, false],
	];
	$("metrics").replaceChildren(...metrics.map(([name, read, lowerIsBetter]) => {
		const tr = element("tr");
		const one = read(a), two = read(b), delta = two - one;
		const trend = Math.abs(delta) < 0.000_01 ? "—" : (delta > 0 ? "+" : "−") + format(Math.abs(delta));
		const cell = element("td", trend, { "data-trend": !lowerIsBetter || trend === "—" ? "same" : delta < 0 ? "better" : "worse" });
		tr.append(element("th", name, { scope: "row" }), element("td", format(one)), element("td", format(two)), cell);
		return tr;
	}));
	const objective = (label, r, config) => {
		const score = r.diagnostics.objective;
		const contributions = config.order.map((id, i) => definitions.criteria[id].label + ": " +
			(config.mode === "weighted" ? formatCost(r.contributions[id]) : format(score[i])));
		return label + " · " + (config.mode === "weighted" ? "custo " + formatCost(score[0]) : "vetor lexicográfico") + "\n" +
			contributions.join("\n") + "\nParada: " + (r.diagnostics.reasons.join("; ") || "sem componente a otimizar");
	};
	$("objective").textContent = objective("DISCO", a, resultConfig.disk) + "\n\n" + objective("PROPOSTA", b, resultConfig.proposal);
	const pairs = activeResult().pairs;
	$("crossing-list").replaceChildren(...(pairs.length ? pairs.map(({ edges, kind }) =>
		button(crossingLabels[kind] + " · " + edges.map(edgeLabel).join(" × "), () => showPair(edges))) : [element("p", "Nenhum par em cruzamento.")]));
}

async function simulate() {
	if (!disk || formDirty) return status("Aplique ou descarte os campos do editor antes de simular.", true);
	controller?.abort();
	controller = new AbortController();
	const run = ++sequence;
	const proposal = clone(draft);
	$("simulate").disabled = true;
	$("simulate").textContent = "Calculando…";
	status("Simulação em processo separado. Nenhum arquivo será alterado.");
	try {
		const computed = await api("simulate", proposal, controller.signal);
		if (run !== sequence) return;
		result = computed;
		resultConfig = computed.configs;
		renderGraph();
		drawDiagnostics();
		const external = !same(computed.versions, disk.versions);
		status(external ? "Os arquivos mudaram no disco desde a leitura. Recarregue-os antes de salvar."
			: "Simulação concluída. Alterne entre a versão em disco e a proposta.", external);
	} catch (error) {
		if (run === sequence && error.name !== "AbortError") status(error.message, true);
	} finally {
		if (run === sequence) {
			$("simulate").disabled = false;
			$("simulate").textContent = "Simular e comparar";
		}
	}
}
$("simulate").onclick = simulate;

function adoptState(value) {
	definitions = value;
	disk = clone({ relations: value.relations, config: value.config, versions: value.versions });
	draft = clone({ relations: disk.relations, config: disk.config });
	refreshChoices(value.archive);
	closeForm(true);
	drawConfig();
	$("simulate").disabled = false;
}
function refreshChoices(archive) {
	nodes.clear();
	for (const node of archive) nodes.set(node.id, node);
	for (const select of [field("source"), field("target")]) {
		const previous=select.value;
		select.replaceChildren(element("option", "Selecione um conteúdo", { value: "" }), ...archive.map(({ id, title }) =>
			element("option", title + " (" + id + ")", { value: id })));
		if(previous&&!nodes.has(previous))select.append(element("option","Registro ausente: "+previous,{value:previous}));
		select.value=previous;
	}
}
$("refresh-choices").onclick=safely(async()=>{const state=await api("state");refreshChoices(state.archive);status("Acervo atualizado. A proposta de relações foi preservada.");});
$("discard").onclick = () => {
	if (dirty() && !window.confirm("Descartar todas as alterações não salvas?")) return;
	draft = clone({ relations: disk.relations, config: disk.config });
	closeForm(true);
	drawConfig();
	void simulate();
};
$("reload").onclick = safely(async () => {
	if (dirty() && !window.confirm("Recarregar os arquivos e descartar o rascunho?")) return;
	adoptState(await api("state"));
	await simulate();
});
for (const resource of ["relations", "config"]) $("review-" + resource).onclick = safely(async () => {
	const snapshot = clone(draft[resource]);
	const version = disk.versions[resource];
	const issued = await api("review", { resource, version, draft: snapshot });
	if (formDirty || !same(snapshot, draft[resource]) || version !== disk.versions[resource]) {
		return status("O rascunho mudou durante a revisão. Gere um novo diff.", true);
	}
	if (!issued.ticket) return status("Não há alterações para gravar.");
	review = issued;
	$("review-file").textContent = issued.file;
	$("diff").textContent = issued.diff;
	$("confirm-save").checked = false;
	$("save").disabled = true;
	$("review-dialog").showModal();
});
$("confirm-save").onchange = () => { $("save").disabled = !$("confirm-save").checked; };
$("close-review").onclick = () => $("review-dialog").close();
$("save").onclick = safely(async () => {
	if (!$("confirm-save").checked || !review || saving) return;
	const { resource, ticket } = review;
	saving = true;
	$("save").disabled = true;
	try {
		const value = await api("save", { resource, ticket, confirmed: true });
		for (const key of ["relations", "config"]) if (resource === key || !isDirty(key)) {
			disk[key] = clone(value[key]);
			disk.versions[key] = value.versions[key];
			draft[key] = clone(disk[key]);
		}
		$("review-dialog").close();
		closeForm(true);
		drawConfig();
		status("Arquivo salvo localmente. Recalculando o desenho.");
		await simulate();
	} catch (error) {
		$("review-dialog").close();
		throw error;
	} finally {
		saving = false;
		review = null;
		updateDirty();
	}
});
window.addEventListener("beforeunload", (event) => {
	if (dirty()) { event.preventDefault(); event.returnValue = ""; }
});

void safely(async () => { adoptState(await api("state")); await simulate(); })();
