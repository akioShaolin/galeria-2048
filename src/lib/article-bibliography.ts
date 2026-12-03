import type { Article } from "../data/articles";

const author = { givenNames: "Pedro Akio", familyName: "Sakuma" };
export const articleAuthorName = `${author.givenNames} ${author.familyName}`;
export const articleAuthorPath = "/sobre/";
export const citationAuthor = `${author.familyName.toUpperCase()}, ${author.givenNames}`;
const siteName = "Galeria -2048";

const displayDate = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "UTC" });
const citationMonths = ["jan.", "fev.", "mar.", "abr.", "maio", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];

export function formatArticleDate(isoDate: string) {
	return displayDate.format(new Date(`${isoDate}T00:00:00Z`));
}

function formatCitationDate(year: number, month: number, day: number) {
	return `${day} ${citationMonths[month - 1]} ${year}`;
}

export function formatAccessDate(now: Date) {
	return formatCitationDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function articleCitationSource(publishedOn?: string) {
	if (!publishedOn) return `${siteName}, [s. d.].`;
	const [year, month, day] = publishedOn.split("-").map(Number);
	return `${siteName}, ${formatCitationDate(year, month, day)}.`;
}

export function buildArticleSchema(article: Article, canonical: URL) {
	return {
		"@context": "https://schema.org",
		"@type": article.schemaType ?? "TechArticle",
		headline: article.title,
		description: article.description,
		author: { "@type": "Person", name: articleAuthorName, url: new URL(articleAuthorPath, canonical).href },
		datePublished: article.publishedOn,
		dateModified: article.updatedOn,
		mainEntityOfPage: { "@type": "WebPage", "@id": canonical.href },
		image: new URL(article.image, canonical).href,
		inLanguage: "pt-BR",
	};
}

export function serializeArticleSchema(schema: ReturnType<typeof buildArticleSchema>) {
	return JSON.stringify(schema).replace(/</g, "\\u003c");
}
