import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { build } from "astro";
import { getGlossaryEntry, indexGlossary } from "../src/data/glossary.ts";

const stc = getGlossaryEntry("stc");
test("STC: identificação, tradução e condições de referência", () => {
	assert.equal(stc.term + " - " + stc.expandedName, "STC - Standard Test Conditions");
	assert.equal(stc.expandedNamePtBr, "Condições padrão de ensaio");
	for (const value of ["1.000 W/m²", "25 °C", "AM1,5"]) assert.ok(stc.definition.includes(value));
});
test("IDs estáveis, dados inválidos e referências inexistentes", () => {
	assert.throws(() => indexGlossary([stc, stc]), /duplicado.*stc/);
	for (const fields of [{id:"ST C"}, {id:""}, {term:" "}, {definition:""}, {expandedName:" "}, {aliases:[""]}])
		assert.throws(() => indexGlossary([{...stc, ...fields}]), /inválid/);
	assert.throws(() => getGlossaryEntry("ausente"), /não cadastrado.*ausente/);
	const term = { id:"teste", term:"Termo por extenso", definition:"Uma definição." };
	assert.equal(indexGlossary([term]).get("teste"), term);
});
test("duas ocorrências renderizadas têm controles próprios e o mesmo conteúdo", async () => {
	await build({ configFile:false, srcDir:"./scripts/fixtures/glossary", publicDir:"./scripts/fixtures/glossary/public",
		outDir:"./.astro/glossary-test/dist", cacheDir:"./.astro/glossary-test/cache", logLevel:"silent" });
	const html = await readFile(".astro/glossary-test/dist/index.html", "utf8");
	const ids = [...html.matchAll(/popovertarget="([^"]+)"/g)].map(m => m[1]);
	assert.equal(ids.length, 2);
	assert.equal(new Set(ids).size, 2);
	for (const id of ids) {
		assert.equal(html.split(` id="${id}"`).length, 2);
		assert.ok(html.includes(`aria-describedby="${id}"`));
		assert.ok(html.includes(`aria-controls="${id}"`));
	}
	assert.ok(html.includes(">condições de ensaio</button>"));
	assert.equal(html.split(stc.definition).length, 3);
});
