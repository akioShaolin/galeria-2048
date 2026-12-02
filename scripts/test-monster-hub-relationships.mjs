import assert from "node:assert/strict";
import { register } from "node:module";
import { test } from "node:test";

// These Astro data modules use extensionless relative imports; resolve them
// for Node's native TypeScript runner without changing application imports.
register("data:text/javascript," + encodeURIComponent(`
	export function resolve(specifier, context, next) {
		if (context.parentURL?.includes("/src/data/") && /^\\.\\.?\\//.test(specifier)
			&& !/\\.[a-z]+$/i.test(specifier)) return next(specifier + ".ts", context);
		return next(specifier, context);
	}
`));
const { validateRelationships } = await import("../src/data/relationships.ts");

const [a, b, c, d, e] = ["6ear", "gtr-01", "pd-01", "pd-02", "optimus-sun"];
const edge = (source, target, kind = "parentesco", id = `${kind}:${source}:${target}`) => ({ id, source, target, kind });

test("o acervo publicado passa pelo validador", () => assert.doesNotThrow(() => validateRelationships()));
test("uma cadeia de parentesco imediato é válida", () => assert.doesNotThrow(() => validateRelationships([
	edge(a, b), edge(b, c),
])));
test("um parentesco redundante informa o caminho intermediário", () => {
	assert.throws(() => validateRelationships([edge(a, b), edge(b, c), edge(a, c)]),
		{ message: new RegExp(`parentesco redundante.*${a} → ${b} → ${c}`) });
});
test("atalhos em cadeias longas também são rejeitados", () => {
	assert.throws(() => validateRelationships([edge(a, b), edge(b, c), edge(c, d), edge(a, d), edge(b, d)]),
		(error) => error.message.includes(`${a} → ${d} já está representado por ${a} → ${b} → ${d}`)
			&& error.message.includes(`${b} → ${d} já está representado por ${b} → ${c} → ${d}`));
	assert.throws(() => validateRelationships([edge(a, b), edge(b, c), edge(c, d), edge(a, d)]),
		{ message: new RegExp(`${a} → ${b} → ${c} → ${d}`) });
});
test("convergências com vários pais e ramos independentes são válidos", () => {
	assert.doesNotThrow(() => validateRelationships([edge(a, c), edge(b, c), edge(d, e)]));
});
test("influência e paralelo não são reduzidos nem integram caminhos de parentesco", () => {
	assert.doesNotThrow(() => validateRelationships([
		edge(a, b), edge(b, c), edge(a, c, "influencia"), edge(a, c, "paralelo"),
		edge(c, d, "influencia"), edge(d, e, "paralelo"), edge(c, e),
		edge(c, e, "paralelo"), edge(b, d, "influencia"), edge(a, d, "influencia"),
	]));
});
test("ciclos, duplicatas e conflitos continuam sendo detectados", () => {
	assert.throws(() => validateRelationships([edge(a, b), edge(b, a)]), /Ciclo de parentesco/);
	assert.throws(() => validateRelationships([edge(a, b), edge(a, b, "parentesco", "outro")]), /direcionada duplicada/);
	assert.throws(() => validateRelationships([edge(a, b, "paralelo"), edge(b, a, "paralelo")]), /paralelo simétrico duplicado/);
	assert.throws(() => validateRelationships([edge(a, b), edge(a, b, "influencia")]), /Conflito/);
});
