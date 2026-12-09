export type GlossaryEntry = {
	readonly id: string;
	readonly term: string;
	readonly expandedName?: string;
	readonly expandedNamePtBr?: string;
	readonly definition: string;
	readonly aliases?: readonly string[];
};

export const glossary: readonly GlossaryEntry[] = [{
	id: "stc",
	term: "STC",
	expandedName: "Standard Test Conditions",
	expandedNamePtBr: "Condições padrão de ensaio",
	definition: "Condições de referência utilizadas para caracterizar módulos fotovoltaicos: irradiância de 1.000 W/m², temperatura das células de 25 °C e espectro solar de referência AM1,5.",
}];

export function indexGlossary(entries: readonly GlossaryEntry[]) {
	const index = new Map<string, GlossaryEntry>();
	const validText = (value: unknown) => typeof value === "string" && value.trim() !== "";
	for (const entry of entries) {
		if (!validText(entry.id) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.id))
			throw new Error(`[glossário] Identificador inválido: "${entry.id}".`);
		if (index.has(entry.id)) throw new Error(`[glossário] Identificador duplicado: "${entry.id}".`);
		if (![entry.term, entry.definition].every(validText)
			|| [entry.expandedName, entry.expandedNamePtBr].some(v => v !== undefined && !validText(v))
			|| (entry.aliases !== undefined && (!Array.isArray(entry.aliases) || !entry.aliases.every(validText))))
			throw new Error(`[glossário] Campos inválidos na entrada "${entry.id}".`);
		index.set(entry.id, entry);
	}
	return index;
}

const entriesById = indexGlossary(glossary);
export function getGlossaryEntry(id: string): GlossaryEntry {
	const entry = entriesById.get(id);
	if (!entry) throw new Error(`[glossário] Termo não cadastrado: "${id}". Confira src/data/glossary.ts.`);
	return entry;
}
