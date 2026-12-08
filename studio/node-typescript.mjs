import { register } from "node:module";

const dataRoot = new URL("../src/data/", import.meta.url).href;
register("data:text/javascript," + encodeURIComponent(
	"const dataRoot = " + JSON.stringify(dataRoot) + ";" +
	"export function resolve(s,c,n){return c.parentURL?.startsWith(dataRoot)&&s.startsWith('./')&&!/\\.[a-z]+$/i.test(s)?n(s+'.ts',c):n(s,c)}",
));
