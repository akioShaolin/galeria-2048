// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// A busca interna, a página de erro e o endereço antigo não são entradas canônicas.
const excludedFromSitemap = new Set(['/pesquisa', '/404', '/404.html', '/projetos/modbus-gateway']);

// https://astro.build/config
export default defineConfig({
  site: 'https://www.galeria-2048.com.br',
  integrations: [
    sitemap({
      filter: (page) => !excludedFromSitemap.has(new URL(page).pathname.replace(/\/$/, '')),
    }),
  ],
});
