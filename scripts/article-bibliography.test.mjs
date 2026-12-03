import assert from "node:assert/strict";
import { test } from "node:test";
import { articles } from "../src/data/articles.ts";
import {
	articleCitationSource,
	buildArticleSchema,
	citationAuthor,
	formatAccessDate,
	formatArticleDate,
	serializeArticleSchema,
} from "../src/lib/article-bibliography.ts";

const site = new URL("https://www.galeria-2048.com.br");
const spectral = articles.find(({ id }) => id === "construcao-espectral");

test("as datas editoriais são dias ISO válidos e seguem a ordem da publicação", () => {
	for (const { id, publishedOn, updatedOn } of articles) {
		for (const date of [publishedOn, updatedOn]) {
			if (!date) continue;
			assert.match(date, /^\d{4}-\d{2}-\d{2}$/, id);
			assert.equal(new Date(date).toISOString().slice(0, 10), date, id);
		}
		if (publishedOn && updatedOn) assert.ok(publishedOn <= updatedOn, id);
	}
});

test("referência e linha de autoria usam suas respectivas datas em português", () => {
	assert.equal(citationAuthor, "SAKUMA, Pedro Akio");
	assert.equal(formatArticleDate("2026-12-01"), "01/12/2026");
	assert.equal(articleCitationSource("2026-12-01"), "Galeria -2048, 1 dez. 2026.");
	assert.equal(articleCitationSource(), "Galeria -2048, [s. d.].");
	assert.equal(formatAccessDate(new Date(2026, 4, 31, 23, 59)), "31 maio 2026");
	assert.equal(formatAccessDate(new Date(2026, 5, 1, 0, 0)), "1 jun. 2026");
});

test("JSON-LD usa os dados do artigo e URLs canônicas, sem inventar datas ausentes", () => {
	const canonical = new URL(spectral.path, site);
	const schema = JSON.parse(serializeArticleSchema(buildArticleSchema(spectral, canonical)));
	assert.equal(schema["@type"], "TechArticle");
	assert.equal(schema.headline, spectral.title);
	assert.equal(schema.description, spectral.description);
	assert.equal(schema.datePublished, spectral.publishedOn);
	assert.equal(schema.dateModified, spectral.updatedOn);
	assert.deepEqual(schema.author, { "@type": "Person", name: "Pedro Akio Sakuma", url: new URL("/sobre/", site).href });
	assert.equal(schema.mainEntityOfPage["@id"], canonical.href);
	assert.equal(schema.image, new URL(spectral.image, site).href);

	const undated = { ...spectral, publishedOn: undefined, updatedOn: undefined, schemaType: "Article" };
	const undatedSchema = JSON.parse(serializeArticleSchema(buildArticleSchema(undated, canonical)));
	assert.equal(undatedSchema["@type"], "Article");
	assert.ok(!("datePublished" in undatedSchema));
	assert.ok(!("dateModified" in undatedSchema));
});

test("texto editorial que contém marcação não pode encerrar a tag JSON-LD", () => {
	const title = "Exemplo </script><script> de texto";
	const article = { ...spectral, title };
	const json = serializeArticleSchema(buildArticleSchema(article, new URL(spectral.path, site)));
	assert.ok(!json.includes("<"));
	assert.equal(JSON.parse(json).headline, title);
});
