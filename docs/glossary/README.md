# Glossário técnico

O módulo **Glossário** do [Studio -4096](../studio-4096/README.md) também pode cadastrar ou revisar uma definição mediante diff explícito. Inserir o termo no texto continua sendo uma decisão editorial por ocorrência.

Uma nota explica o termo no ponto em que o leitor precisa dele. Use-a para siglas, protocolos, normas, grandezas ou conceitos com definição breve. A primeira aplicação é **STC**, na leitura da ficha da Trina Solar no Solísio. O raciocínio que depende da irradiância de referência continua no texto.

## Cadastrar e citar

1. Por direção editorial do autor, confira a fonte técnica e procure o conceito em [glossary.ts](../../src/data/glossary.ts). Reutilize a entrada se ela já existir.
2. Para um conceito novo, acrescente uma entrada à lista exportada `glossary`. Use `id` único e permanente em minúsculas, com hífens quando necessário; `term` é a grafia pública. Escreva uma `definition` curta em português do Brasil. Use `expandedName` para a forma original inglesa, `expandedNamePtBr` para a tradução e `aliases` para grafias alternativas, se forem úteis. Omita campos inaplicáveis. Um termo por extenso não precisa ser sigla.
3. Importe o componente na página e marque explicitamente a primeira ocorrência que se beneficia da nota:

```astro
---
import GlossaryTerm from "../../components/GlossaryTerm.astro";
---
<p>A potência nominal foi medida nas condições padrão de ensaio (<GlossaryTerm id="stc" />).</p>
```

Para adaptar a leitura da frase: `<GlossaryTerm id="stc" label="condições de ensaio" />`. O rótulo só muda o texto do botão, não o título da nota. Sem expansão inglesa, o próprio termo é o título; campos ausentes não geram linhas vazias.

Não anote automaticamente todas as ocorrências. A página precisa continuar legível sem abrir nada. Preserve no texto o raciocínio, as derivações, os resultados importantes e os avisos de segurança. A lista e a função `getGlossaryEntry(id)` podem ser usadas por um futuro índice alfabético ou busca; não existe rota pública de glossário.

## Leitura e acessibilidade

O termo é um botão na linha do parágrafo, com fonte herdada, ciano canônico, sublinhado pontilhado e foco visível. A nota é textual, não um diálogo: não recebe o foco nem aprisiona a navegação. A descrição e o controle apontam para o ID próprio de cada ocorrência.

Passe o ponteiro ou use Tab para abrir. O clique fixa a nota; outro clique, Escape ou um toque fora fecham. No celular, toque para alternar. O ponteiro pode passar do termo ao painel. Só uma nota fica aberta; scroll da página ou redimensionamento fecha a nota para não perder a referência. O painel opaco usa a camada superior nativa do navegador para escapar de recortes. Com o módulo ativo, prefere ficar abaixo do termo, inverte a posição quando necessário e respeita as bordas. Não há animação. Sem JavaScript, navegadores com a API Popover permitem abrir o painel por ativação do botão, em posição fixa.

## Verificar

Execute `node --experimental-strip-types --test scripts/glossary.test.mjs` e `npm run build`. O cadastro rejeita IDs repetidos, campos obrigatórios vazios e opcionais malformados. Um ID inexistente interrompe o build na chamada do componente: corrija a referência ou cadastre o termo autorizado. Confira a leitura da frase fechada, a descrição acessível, duas ocorrências na mesma página, a passagem do mouse para a nota, Tab, Escape e toque nas bordas da tela. Se a nota não abrir, confira o suporte do navegador à API Popover; não acrescente um segundo tooltip local.
