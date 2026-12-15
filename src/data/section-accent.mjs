// Escolhas editoriais históricas; independem da posição e até da presença da tag no card.
const choices = new Map([
	["/oficina/a-pa-em-220v/", "audio"],
	["/projetos/horwin-qbd1-can/", "diagnostico"],
	["/projetos/serial-saver/", "programacao"],
]);

/** @param {{path?: string, categories?: readonly {label:string,tone:string}[], areas?: readonly {label:string,tone:string}[]}} item
 * @param {readonly {slug:string,label:string,tone:string}[]} areas */
export function sectionAccent(item, areas) {
	const override = choices.get(item.path ?? "");
	const explicit = areas.find((a) => a.slug === override);
	const first = (item.categories ?? item.areas ?? [])
		.map((tag) => areas.find((area) => area.label === tag.label && area.tone === tag.tone))
		.find(Boolean);
	const area = explicit ?? first ?? areas.find((a) => a.slug === "programacao");
	return {
		label: area?.label ?? "PROGRAMAÇÃO",
		css: "var(--" + (area?.tone ?? "programacao") + ")",
		source: explicit
			? "escolha explícita da página"
			: first
				? "primeira área cadastrada no registro"
				: "cor padrão da Galeria",
	};
}
