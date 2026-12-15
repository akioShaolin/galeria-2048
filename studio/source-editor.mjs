import { EditorView, basicSetup } from "codemirror";
import { html } from "@codemirror/lang-html";
import { javascript } from "@codemirror/lang-javascript";
import { css } from "@codemirror/lang-css";
import { markdown } from "@codemirror/lang-markdown";
import { oneDark } from "@codemirror/theme-one-dark";
const languages = {
	Astro: () => html(),
	HTML: () => html(),
	TypeScript: () => javascript({ typescript: true }),
	CSS: css,
	Markdown: markdown,
};
export function mount(parent, source, lang, onEdit, onSelection) {
	return new EditorView({
		parent,
		doc: source,
		extensions: [
			basicSetup,
			languages[lang](),
			oneDark,
			EditorView.contentAttributes.of({ "aria-label": "Editor de código com realce" }),
			EditorView.updateListener.of((u) => {
				if (u.docChanged) onEdit(u.state.doc.toString());
				if (u.selectionSet || u.docChanged) onSelection(u.state.selection.main);
			}),
		],
	});
}
