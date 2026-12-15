import { api, el, input, area, select, field, button, wrap, notice, link } from "./ui.mjs";
import { draft, touch, appendBlock } from "./notebook.mjs";
const expr = (v) => "{" + JSON.stringify(v).replace(/</g, "\\u003c") + "}";
export function converter(host, model) {
	const file = input("", "file");
	file.accept = model ? ".glb,.stl,.zip" : "image/png,image/jpeg,image/webp";
	const name = input(),
		width = input("1600", "number"),
		quality = input("85", "number"),
		cut = input(),
		rotate = select(["0", "90", "180", "270"]),
		loss = input("", "checkbox"),
		unit = select([["", "Selecione a unidade"], "mm", "cm", "m", "in"]),
		out = el("div");
	host.append(
		el("h2", model ? "Importar GLB ou converter STL" : "Converter imagem para WebP"),
		field("Arquivo local", file),
		field("Nome final sem extensão (letras minúsculas e hífens)", name),
	);
	const thickness = input("", "number"),
		mapping = area("{}", 2),
		fritzing = input("", "checkbox"),
		redact = input(),
		tolerance = select([
			["0", "Não simplificar"],
			["0.01", "0,01 mm"],
			["0.025", "0,025 mm"],
			["0.05", "0,05 mm"],
		]);
	if (model)
		host.append(
			field("Unidade declarada pelo autor para STL", unit),
			field("Espessura de apresentação do PCB (mm)", thickness),
			field("ZIP Gerber: mapeamento opcional em JSON (nome do arquivo → função)", mapping),
			el(
				"p",
				"Use outline, drill, copper-top, copper-bottom, mask-top, mask-bottom, silk-top, silk-bottom ou ignore. A conversão não cria componentes; confira a furação nas duas faces.",
			),
		);
	else
		host.append(
			wrap(
				field("Lado máximo (px)", width),
				field("Qualidade", quality),
				field("Sem perdas", loss),
				field("Rotação", rotate),
			),
			field("Recorte opcional após rotação: esquerda, topo, largura, altura", cut),
			field("Tarja permanente após o recorte: esquerda, topo, largura, altura", redact),
		);
	if (model)
		host.append(
			field(
				'Confirmo o formato Excellon 2:4 para furação com declaração "INCH" implícita (Fritzing)',
				fritzing,
			),
			field("Simplificação opcional da visualização PCB (não altera o original)", tolerance),
		);
	host.append(
		wrap(
			button("Preparar cópia privada", async () => {
				const f = file.files[0];
				if (!f || f.size > 8_500_000) throw Error("Selecione um arquivo de até 8,5 MB.");
				if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name.value)) throw Error("Dê um nome estável ao arquivo.");
				if (!draft) throw Error("Abra o registro de destino no editor antes da conversão.");
				out.replaceChildren(el("p", "Convertendo localmente…"));
				const format = model
					? f.name.toLowerCase().endsWith(".zip")
						? "pcb"
						: f.name.toLowerCase().endsWith(".stl")
							? "stl"
							: "glb"
					: "webp";
				const data = await new Promise((ok, no) => {
					const r = new FileReader();
					r.onload = () => ok(r.result.split(",")[1]);
					r.onerror = () => no(Error("Leitura falhou."));
					r.readAsDataURL(f);
				});
				const result = await api("convert", {
					format,
					data,
					options: {
						simplifyMm: +tolerance.value,
						fritzing: fritzing.checked,
						thickness: +thickness.value,
						mapping: JSON.parse(mapping.value),
						width: +width.value,
						quality: +quality.value,
						rotate: +rotate.value,
						lossless: loss.checked,
						unit: unit.value,
						crop: cut.value ? cut.value.split(",").map(Number) : null,
						redact: redact.value ? redact.value.split(",").map(Number) : null,
					},
				});
				const fname = name.value + "." + result.ext,
					path = (model ? "/models/" : "/images/") + draft.id + "/" + fname;
				out.replaceChildren(el("p", result.input + " → " + result.size + " bytes · " + path));
				if (result.preview)
					out.append(
						el("img", null, {
							src: "data:image/webp;base64," + result.preview,
							alt: "Prévia da cópia convertida",
						}),
					);
				if (result.provenance) out.append(el("pre", JSON.stringify(result.provenance, null, 2)));
				const desc = input(),
					cap = input();
				out.append(
					field("Descrição acessível", desc),
					field("Legenda ou título", cap),
					button("Associar ao rascunho", () => {
						if (!desc.value.trim()) throw Error("Informe uma descrição.");
						if (draft.assets?.some((a) => a.name === fname)) throw Error("Escolha outro nome para o anexo.");
						appendBlock(
							model
								? "<ModelViewer3D viewMode=" +
										expr(format === "pcb" ? "pcb" : "object") +
										" src=" +
										expr(path) +
										" alt=" +
										expr(desc.value) +
										" title=" +
										expr(cap.value) +
										" />"
								: '<EditorialImage fit="contain" src=' +
										expr(path) +
										" alt=" +
										expr(desc.value) +
										" caption=" +
										expr(cap.value) +
										" />",
							model ? "ModelViewer3D" : "EditorialImage",
						);
						(draft.assets ??= []).push({ name: fname, token: result.token });
						if (!model && !draft.meta.image) draft.meta.image = path;
						touch();
						notice("Anexo associado. Só a revisão aprovada o moverá para a pasta pública.");
					}),
				);
			}),
			button("Cancelar conversão", () => api("cancel")),
		),
		out,
		el(
			"p",
			"Confira etiquetas, números de série, pessoas, telas e documentos. Remover metadados não protege informações visíveis nos pixels.",
		),
	);
}
export function charts(host) {
	const data = area("", 6),
		title = input(),
		x = input(),
		y = input(),
		unit = input(),
		delimiter = select([
			[";", "Ponto e vírgula"],
			[",", "Vírgula"],
			["\t", "Tabulação"],
		]),
		decimal = select([".", ","]),
		kind = select([
			["measured", "Medida"],
			["calculated", "Calculada"],
			["averaged", "Média"],
			["reference", "Referência"],
			["interpolated", "Interpolada"],
		]),
		file = input("", "file");
	file.accept = ".csv,.json,.tsv";
	file.onchange = async () => {
		const f = file.files[0];
		if (f && f.size < 450000) data.value = await f.text();
		else notice("Use um conjunto de até 450 kB.", true);
	};
	const config = area("", 8);
	host.append(
		field("Título", title),
		field("Arquivo opcional", file),
		field("CSV, TSV ou array JSON com objetos", data),
		wrap(
			field("Delimitador", delimiter),
			field("Decimal", decimal),
			field("Coluna X numérica", x),
			field("Colunas Y (separadas por vírgula)", y),
			field("Unidade Y", unit),
			field("Origem dos valores", kind),
		),
		button("Montar configuração", () => {
			let records;
			if (data.value.trim().startsWith("[")) records = JSON.parse(data.value);
			else {
				if (data.value.includes('"'))
					throw Error(
						"Para CSV com campos entre aspas, use a importação JSON ou configure o CSV nativo por URL.",
					);
				const lines = data.value
					.trim()
					.split(/\r?\n/)
					.map((s) => s.split(delimiter.value));
				const cols = lines.shift();
				if (new Set(cols).size !== cols.length || lines.some((l) => l.length !== cols.length))
					throw Error("Cabeçalho ou número de colunas inválido.");
				records = lines.map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i]])));
			}
			const ys = y.value
				.split(",")
				.map((s) => s.trim())
				.filter(Boolean);
			if (
				!Array.isArray(records) ||
				!records.length ||
				!ys.length ||
				[x.value, ...ys].some((c) => !Object.hasOwn(records[0], c))
			)
				throw Error("Confira os nomes das colunas.");
			config.value = JSON.stringify(
				{
					x: { label: x.value, kind: "number" },
					axes: [{ id: "y", label: y.value, unit: unit.value }],
					datasets: { dados: { records, x: { kind: "number", column: x.value }, decimal: decimal.value } },
					series: ys.map((c, i) => ({
						id: "s" + i,
						label: c,
						axis: "y",
						unit: unit.value,
						color: ["#00d9ff", "#ff8a00", "#cfff00"][i % 3],
						source: "dados",
						y: c,
						kind: kind.value,
					})),
				},
				null,
				2,
			);
		}),
		field("ChartConfig nativo · eixos, escalas, séries e intervalos", config),
		button("Inserir gráfico no rascunho", () => {
			if (!title.value.trim()) throw Error("Informe o título.");
			const c = JSON.parse(config.value);
			if (!c.x || !c.axes?.length || !c.series?.length) throw Error("Configuração incompleta.");
			appendBlock(
				"<InteractiveChart title=" + expr(title.value) + " config=" + expr(c) + " />",
				"InteractiveChart",
			);
		}),
		link("Voltar ao editor", "#editor"),
	);
}
