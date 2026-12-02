# Gráficos interativos

`src/components/InteractiveChart.astro` apresenta dados locais com eixos
independentes. Use `CurveSmoothingDemo.astro` para ver um exemplo de controles
que recalculam uma série; a [página do CURVE LAB](../../src/pages/projetos/curve-lab.astro)
também mostra CSVs sobrepostos com limites compartilhados.

Para novos gráficos cartesianos da Galeria, prefira este visualizador para
que o leitor tenha os mesmos controles de zoom e inspeção. Uma imagem estática
continua útil como alternativa sem JavaScript; para medições privadas, use
somente resumos autorizados antes de disponibilizar dados ao navegador.

## Escolha técnica

Canvas 2D para o desenho, controles HTML nativos e módulos TypeScript para
normalização, estado e renderização. Não há dependência, CDN nem importação
global. ECharts e Plotly já resolvem painéis mais extensos; Chart.js e uPlot
também seriam opções para séries temporais. Aqui o volume é moderado e o
requisito específico é decidir quais pontos e lacunas entram só no desenho,
sem perder a seleção dos registros originais. A implementação nativa evita
levar outra biblioteca e seus plugins ao site.

## Da fonte ao gráfico

```text
ChartConfig → data.ts → séries normalizadas e ordenadas
                                 ↓
                 controller.ts → domínios, seleção e eventos
                                 ↓
                  render.ts → coordenadas em pixels → Canvas 2D
```

O [componente Astro](../../src/components/InteractiveChart.astro) entrega
os controles HTML e a configuração inicial. O elemento personalizado
mantém estado próprio para cada gráfico, liga os controles ao desenho,
reprojeta coordenadas ao redimensionar e mostra o registro selecionado em
HTML. O desenho não é a fonte dos dados: o controlador inspeciona as séries
normalizadas, sem usar pixels para inferir valores medidos.

## Uso

```astro
---
import InteractiveChart from "../components/InteractiveChart.astro";
import type { ChartConfig } from "../lib/interactive-chart/data";

const config: ChartConfig = {
  x: { kind: "time", label: "Data e hora" },
  axes: [
    { id: "power", label: "Potência", unit: "kW" },
    { id: "temp", label: "Temperatura", unit: "°C", range: [0, 80] },
  ],
  datasets: {
    measured: {
      url: "/downloads/exemplo/bruto.csv", format: "csv",
      delimiter: ";", decimal: ",",
      x: { column: "instante", kind: "time", format: "br", timezone: "-03:00" },
    },
    processed: {
      url: "/downloads/exemplo/processado.json", format: "json",
      collection: "data.records",
      x: { column: "time", kind: "time", format: "iso" },
    },
  },
  series: [
    { id: "raw", source: "measured", y: "pot_W", label: "Bruto",
      axis: "power", unit: "W", color: "#a5adb4", gap: 300000, kind: "measured" },
    { id: "avg", source: "processed", y: "power_W", label: "Suavizado",
      axis: "power", unit: "W", color: "#00d9ff", dash: [7, 4], kind: "averaged" },
    { id: "temp", source: "measured", y: "celsius", label: "Temperatura",
      axis: "temp", unit: "°C", color: "#ff8a00", type: "scatter", visible: false },
    { id: "target", axis: "power", unit: "kW", color: "#cfff00", label: "Referência",
      type: "reference", value: 180, dash: [10, 5] },
  ],
};
---
<InteractiveChart title="Registro da bancada" description="Potência e temperatura." {config} />
```

Use `compact` na página editorial para agrupar os controles em “Zoom, séries e
inspeção”. Use `type: "stem"` para um espectro discreto: cada bin é desenhado
como um traço desde zero ou desde a `baseline` configurada (por exemplo, −100 dB).

Para um eixo numérico, use `kind: "number"` tanto em `x` como no dataset,
com a unidade desejada em `x.unit`. Uma instância pode usar várias fontes com
a mesma coordenada X. Também aceita `{ records: [{ t: 0, power: 100 }, …], x: … }`
ou `points: [{ x: 0, y: 100 }, …]` declarados diretamente na série.
Para tempo decorrido, forneça X em segundos e use `display: "elapsed"`.
Limites e lacunas continuam em segundos, mesmo com rótulos em horas e minutos.

Faixas precisam de mínimo, média e máximo válidos e podem ser desenhadas
como banda (`type: "band"`) ou barras (`type: "whisker"`):

```ts
{
  id: "intervalos", label: "Mínimo / média / máximo", axis: "power",
  unit: "kW", color: "#a95cff", type: "whisker",
  points: [{ x: 5, lower: 100, y: 123.33333333333333, upper: 160, kind: "averaged" }],
}
```

Num dataset, use as chaves `lower` e `upper` da especificação da série para
apontar às respectivas colunas e `y` para a média. Isso não precisa de abertura
ou fechamento. `null`, célula vazia ou campo Y ausente quebra o traço.
`gap` quebra quando o intervalo entre dois pontos passa do limite informado
(milissegundos em X temporal, unidade de X nos demais casos). `shadedX` pode
marcar intervalos; explique o significado no texto da página.

### Dados e unidades

- CSV suporta vírgula/ponto e vírgula, aspas duplas, campos multilinha e BOM.
  Informe delimitador e decimal quando o formato não for óbvio. Separador de
  milhar não é aceito. O JSON aceita lista de objetos ou uma lista identificada
  pelo caminho `collection`. URLs de dados precisam estar no mesmo site.
- Datas ISO ou brasileiras viram coordenadas UTC em milissegundos; `timezone`
  é um offset fixo (`Z` ou `±HH:MM`) para datas sem fuso, UTC por padrão.
  A string original é preservada na inspeção; o JavaScript usa ponto flutuante
  para a projeção. Não há escolha de zona IANA, nem upload local.
- Todas as séries ligadas a um eixo precisam declarar a mesma unidade ou,
  para potência, uma unidade conversível entre W, kW e MW. A mudança de
  unidade não altera o dado original nem a janela dos eixos.
- `range: [mínimo, máximo]` é opcional. Os limites originais consideram
  todas as séries, mesmo ocultas. Escala logarítmica não descarta valores:
  é recusada se houver zero, valores negativos ou X temporal.
- `kind` descreve a procedência. Para variar por registro, use as colunas
  opcionais `provenance`, `sourceX` e `count`; os tipos são
  `measured`, `nearest`, `interpolated`, `averaged` e `reference`.
  A comparação no painel só inclui outras séries no mesmo X.

### Interação e desempenho

Zoom começa desligado. Cada modo só altera os eixos habilitados. Com mais de
um eixo Y, escolha o vertical ativo; em telas estreitas os demais ficam no
seletor e na inspeção, não empilhados na área do traço. Ctrl + roda, arraste
para mover ou recortar, controles de amplitude/posição, limites manuais e
restauração não dependem uns dos outros. Sem zoom, o toque preserva a
rolagem vertical do documento. As setas no gráfico e o seletor de pontos são
alternativas ao cursor. A legenda, o painel de seleção e as mensagens ficam
em HTML. Não há dependência de hover para ler o valor.

Para linhas densas, o traço conserva primeiro/último e mínimo/máximo
de cada coluna de pixels, em ordem cronológica. Isso reduz somente o desenho;
não altera a série nem o que se inspeciona. Aproximar o gráfico refaz a seleção
de extremos sobre o intervalo visível. Nuvens de pontos, bandas e barras não
usam essa redução. As amostras permanecem em memória, adequadas ao acervo
atual, não a um fluxo ilimitado de telemetria contínua.

Cada componente tem eventos, zoom e seleção locais. Para controles de cálculo,
o elemento expõe `setConfig(config, preservarVista)`, `setVisibility(ids)` e
`getDomains()`. Um evento `chart:draw` é emitido após o desenho. Não modifique
a configuração de outra instância e não injete HTML por dados ou tooltips.

Testes dos módulos puros: `node --test scripts/interactive-chart.test.mjs`.

## CURVE LAB: demonstração e ensaio

- [Demonstração](../../src/components/CurveSmoothingDemo.astro): dados
  sintéticos determinísticos. A troca do intervalo refaz a grade, com
  interpolação linear ou vizinho mais próximo; a janela recalcula a média
  móvel. O [módulo de suavização](../../src/lib/interactive-chart/smoothing.ts)
  gera as séries e marca a origem de cada ponto. Uma grade mais fina pode
  ter mais pontos que a série de entrada.
- [Ensaio histórico](../../src/pages/projetos/curve-lab.astro): CSVs locais
  previamente tratados para publicação, com potência total, potência do
  inversor e setpoint, em tempo decorrido. Os atalhos **Bruto**, **Suavizado**
  e **Sobrepor** trocam a visibilidade; não recalculam os CSVs. A faixa
  sombreada marca falta de amostras brutas, não potência zero.

Ao adicionar uma instância, valide a unidade e o formato X, inspecione
valores e lacunas com zoom e confira os controles em teclado e tela
estreita. Se o gráfico não abrir, verifique a resposta da URL local,
os cabeçalhos do arquivo e as unidades declaradas. Se uma escala log for
recusada, confira se o eixo é numérico e todos os valores são positivos.
