import { parse as parseTs } from "@babel/parser";
import { parse as parseAstro } from "@astrojs/compiler-rs";
import { BadRequest } from "../repository.mjs";

export const kinds = { projetos: "projects", artigos: "articles", oficina: "workshop" };
export function check(ok, msg) {
	if (!ok) throw new BadRequest(msg);
}
export function key(value) {
	check(
		typeof value === "string" && value.length <= 100 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value),
		"Identificador inválido.",
	);
	return value;
}
function literal(n) {
	if (["StringLiteral", "NumericLiteral", "BooleanLiteral"].includes(n?.type)) return n.value;
	if (n?.type === "ArrayExpression") return n.elements.map(literal);
	check(n?.type === "ObjectExpression", "Cadastro não literal: use o editor de código externo.");
	return Object.fromEntries(
		n.properties.map((p) => {
			check(p.type === "ObjectProperty" && !p.computed, "Propriedade não literal.");
			return [p.key.name ?? p.key.value, literal(p.value)];
		}),
	);
}
export function registry(text, name) {
	const ast = parseTs(text, { sourceType: "module", plugins: ["typescript"] });
	let n = ast.program.body
		.flatMap((s) => s.declaration?.declarations ?? [])
		.find((d) => d.id?.name === name)?.init;
	if (n?.type === "CallExpression" && n.callee.property?.name === "sort") n = n.callee.object;
	if (["TSAsExpression", "TSSatisfiesExpression"].includes(n?.type)) n = n.expression;
	check(n?.type === "ArrayExpression", "Cadastro incompatível: " + name);
	const entries = n.elements.map((node) => ({ node, value: literal(node) }));
	return { entries, insert: n.start + 1 };
}
export function patchEntry(text, name, id, wanted, identifier = "id") {
	const { entries, insert } = registry(text, name);
	const row = entries.find((e) => e.value[identifier] === id),
		eol = text.includes("\r\n") ? "\r\n" : "\n";
	if (!row)
		return (
			text.slice(0, insert) +
			eol +
			"\t" +
			JSON.stringify(wanted, null, "\t").replace(/\n/g, eol + "\t") +
			"," +
			text.slice(insert)
		);
	// Replace only changed property values, not comments, siblings or helper functions.
	const edits = [];
	for (const prop of row.node.properties) {
		const k = prop.key.name ?? prop.key.value;
		if (Object.hasOwn(wanted, k)) continue;
		const comma = /^\s*,/.exec(text.slice(prop.end, row.node.end));
		check(
			comma || prop === row.node.properties.at(-1),
			"Remova este campo no modo fonte para preservar o comentário adjacente.",
		);
		edits.push([prop.start, prop.end + (comma?.[0].length ?? 0), ""]);
	}
	for (const [k, v] of Object.entries(wanted)) {
		if (JSON.stringify(v) === JSON.stringify(row.value[k])) continue;
		const prop = row.node.properties.find((p) => (p.key.name ?? p.key.value) === k);
		const json = JSON.stringify(v, null, "\t").replace(/\n/g, eol + "\t\t");
		edits.push(
			prop
				? [prop.value.start, prop.value.end, json]
				: [row.node.start + 1, row.node.start + 1, eol + "\t\t" + JSON.stringify(k) + ": " + json + ","],
		);
	}
	for (const [a, b, v] of edits.sort((a, b) => b[0] - a[0])) text = text.slice(0, a) + v + text.slice(b);
	return text;
}
// UTF-16 offsets from the native Astro parser; apply edits to slices, never serialize its AST.
export function inspect(source) {
	const { ast, diagnostics } = parseAstro(source);
	const errors = diagnostics.filter((d) => d.severity === 1 || d.severity === "error");
	const blocks = [],
		groups = [],
		refs = [],
		ids = [],
		warnings = [];
	function visit(n, parent = -1) {
		const tag = n.openingElement?.name?.name;
		if (tag) {
			const attrs = n.openingElement.attributes ?? [];
			const attr = (k) => attrs.find((a) => a.name?.name === k),
				string = (k) => {
					const v = attr(k)?.value;
					return v?.type === "StringLiteral" ? v.value : null;
				};
			for (const k of ["src", "href", "downloadHref"])
				if (string(k) !== null) refs.push({ tag, key: k, url: string(k) });
			if (string("id") && tag !== "GlossaryTerm") ids.push(string("id"));
			if (["img", "EditorialImage", "ModelViewer3D"].includes(tag) && !attr("alt"))
				warnings.push("Descrição alternativa ausente em " + tag + ".");
			if (tag === "GlossaryTerm" && string("id")) refs.push({ tag, key: "term", url: string("id") });
		}
		if (["main", "section", "article", "div", "details", "aside"].includes(tag) && n.closingElement) {
			parent = groups.push({ tag, start: n.openingElement.end, end: n.closingElement.start, items: [] }) - 1;
			for (const child of n.children) {
				const name = child.openingElement?.name?.name;
				if (
					[
						"section",
						"article",
						"h2",
						"h3",
						"p",
						"blockquote",
						"ul",
						"ol",
						"pre",
						"table",
						"details",
						"aside",
						"figure",
						"EditorialImage",
						"Formula",
						"ModelViewer3D",
						"InteractiveChart",
					].includes(name)
				)
					groups[parent].items.push({ tag: name, start: child.start, end: child.end });
			}
		}
		if (
			["p", "h1", "h2", "h3", "h4", "blockquote", "summary", "li", "figcaption"].includes(tag) &&
			n.children.every((c) => c.type === "JSXText") &&
			n.closingElement
		) {
			blocks.push({
				tag,
				start: n.openingElement.end,
				end: n.closingElement.start,
				text: source.slice(n.openingElement.end, n.closingElement.start),
			});
		}
		if (n.type === "JSXElement" && !["script", "style"].includes(tag))
			n.children.forEach((c) => visit(c, parent));
		if (n.type === "JSXFragment") n.children.forEach((c) => visit(c, parent));
	}
	ast.body.forEach(visit);
	return {
		blocks,
		groups,
		refs,
		ids,
		warnings,
		errors: errors.map((d) => d.text ?? d.message ?? "Sintaxe Astro inválida."),
	};
}
export function template(kind, id) {
	const name = kinds[kind];
	check(name && Object.hasOwn(kinds, kind), "Tipo inválido.");
	key(id);
	const article = kind === "artigos",
		project = kind === "projetos";
	const components = [
		"SiteHeader",
		"SiteFooter",
		"Tag",
		"ImageLightbox",
		"EditorialImage",
		"Formula",
		"StatusGrid",
		"InteractiveChart",
		"ModelViewer3D",
		"GlossaryTerm",
		"LineageGraph",
		...(article ? ["ArticleByline", "ArticleCitation"] : []),
	];
	return [
		"---",
		'import BaseLayout from "../../layouts/BaseLayout.astro";',
		...components.map((c) => "import " + c + ' from "../../components/' + c + '.astro";'),
		'import { sectionAccent } from "../../data/section-accent.mjs";',
		'import { areas as accentAreas } from "../../data/areas";',
		"import { " + name + ' } from "../../data/' + name + '";',
		"const item = " + name + ".find(x => x.id === " + JSON.stringify(id) + ");",
		'if (!item) throw new Error("Registro ausente.");',
		"---",
		"<BaseLayout title={item.title} description={item.description} image={item.image} keywords={item.keywords}" +
			(article ? ' type="article" article={item}' : "") +
			">",
		"<SiteHeader />",
		'<main class="container" style={{"--section-accent": sectionAccent(item, accentAreas).css}}><header><p>{item.type}' +
			(project ? " / {item.number}" : "") +
			"</p><h1>{item.title}</h1>" +
			(project ? "<h2>{item.page?.subtitle}</h2>" : "") +
			"<p>{item.description}</p>",
		'<img class="capa" src={item.image} alt="" />',
		"<div>{item." + (project ? "categories" : "areas") + ".map(a => <Tag {...a} />)}</div>",
		article ? "<ArticleByline article={item} />" : "",
		"</header>",
		project ? "<StatusGrid items={item.page?.status ?? []} />" : "",
		"<!-- Insira as seções aqui. -->",
		project
			? "{!!item.page?.specifications.length && <section><h2>Especificações</h2><dl>{item.page.specifications.map(s => <><dt>{s.name}</dt><dd>{s.value}</dd></>)}</dl></section>}"
			: "",
		project
			? "{!!item.page?.timeline.length && <section><h2>Histórico</h2><ol>{item.page.timeline.map(s => <li><strong>{s.year} · {s.title}</strong><p>{s.text}</p></li>)}</ol></section>}"
			: "",
		article ? "<ArticleCitation article={item} />" : "",
		"</main>",
		"<ImageLightbox /><SiteFooter />",
		"</BaseLayout>",
		"<style>main :global(.section-label){color:var(--section-accent)}main{max-width:1180px;margin:auto;padding:3rem 24px}main :global(section){margin-block:3rem}main :global(p){max-width:76ch;line-height:1.75}main :global(img){max-width:100%}main :global(table){border-collapse:collapse}main :global(td),main :global(th){padding:.5em;border:1px solid var(--line)}</style>",
		"",
	].join("\n");
}
