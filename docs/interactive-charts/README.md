# Gráficos interativos

O [Studio -4096](../studio-4096/README.md) oferece entrada de dados e edição de `ChartConfig` para inserir este mesmo componente. A compilação da prévia usa o motor nativo; o Studio não substitui os valores ausentes nem define a proveniência em nome do autor.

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

Use `compact` na página editorial para agrupar os controles em “Séries, escalas e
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
  `measured`, `nearest`, `interpolated`, `averaged`, `reference` e
  `calculated` (demonstração matemática). A comparação no painel usa o
  mesmo X e não interpola medições ausentes.

### Interação e desempenho

A barra reserva espaço à direita (não cobre os dados): **modo**, **+**,
**−**, **restaurar**. O modo começa em **total**, a menos que
`initialZoom: "x" | "y" | "xy"` especifique outro. Alternar entre
horizontal, vertical e total não muda os limites atuais. Com vários eixos Y,
o zoom vertical age no eixo ativo; os outros mantêm suas escalas.

- **Roda:** aproxima ou afasta sob o cursor, sem Ctrl. A roda fora da área
  do traço rola a página; atalhos do navegador não são capturados.
- **Toque:** dois dedos fazem pinça e deslocam o centro, nos eixos do modo
  ativo. Deslizar verticalmente com um dedo rola a página; arrastar na
  horizontal move X. Levantar um dedo após a pinça não provoca salto.
- **Mouse:** arrastar move os dois eixos normalmente, independentemente do
  modo de zoom. `pan: "x" | "y" | "xy"` pode restringir o deslocamento.
  O menu abaixo do gráfico também permite selecionar uma região com o mouse.
  Clique/toque curto inspeciona; um arraste não seleciona pontos.
- **Teclado:** a barra usa botões nativos. No gráfico, as setas, Home e End
  percorrem as amostras; Esc limpa a seleção. A lista de séries e o seletor
  de pontos funcionam sem depender do cursor sobre o gráfico.
- **Limites:** os campos de **Escalas e limites manuais** acompanham a
  janela do eixo selecionado. É possível aplicar limites explícitos ou
  enquadrar somente aquele eixo pelo intervalo dos dados, incluindo séries
  ocultas. **Restaurar** volta às escalas, unidades e limites configurados,
  sem reativar séries ocultas ou mudar parâmetros do experimento.
- **Geometria:** `aspectRatio: "equal"` é opcional, para X e um único Y
  numéricos, lineares e na mesma unidade. Expande o intervalo necessário
  para ter a mesma escala por pixel. Escolher zoom de um só eixo desativa
  a trava sem mudar a janela; a opção abaixo do gráfico liga a trava
  novamente e ativa o modo total.

A interação direta e a barra compacta foram inspiradas pelo
[Desmos](https://www.desmos.com/calculator?lang=pt-BR), sem biblioteca ou
integração externa. `gestures.ts` normaliza roda e Pointer Events em pixels CSS;
`viewport.ts` aplica translação e zoom em espaço linear ou logarítmico.
`grid.ts` calcula os traços maiores e menores para a janela atual,
com rótulos numéricos, periódicos ou temporais em UTC.

Em curvas analíticas, é possível passar `evaluate(x)` junto com `points`
ao chamar `setConfig` no cliente. O traço recalcula a curva quando a janela
tem poucas amostras para a largura disponível, e a inspeção distingue
valores calculados. Não passe funções no JSON do Astro ou use esse recurso
para fabricar pontos em registros medidos.

Para linhas densas medidas, o traço conserva primeiro/último e mínimo/máximo
de cada coluna de pixels, em ordem cronológica. Isso reduz somente o desenho;
não altera a série nem o que se inspeciona. Aproximar o gráfico refaz a seleção
de extremos sobre o intervalo visível. Nuvens de pontos, bandas e barras não
usam essa redução. As amostras permanecem em memória, adequadas ao acervo
atual, não a um fluxo ilimitado de telemetria contínua.

Cada componente tem eventos, zoom e seleção locais. Para controles de cálculo,
o elemento expõe `setConfig(config, preservarVista)`, `setVisibility(ids)` e
`getDomains()`. Animações que preservam eixos e unidades podem usar
`setSeriesPoints` com amostras já validadas e ordenadas. O desenho é agrupado
por quadro e não roda em loop em gráficos estáticos. Um evento
`chart:draw` é emitido após o desenho. Não modifique
a configuração de outra instância e não injete HTML por dados ou tooltips.

Em novas demonstrações, reutilize o componente ou, se o desenho exigir
renderização independente, o controlador de gestos e as operações de
viewport acima. Fotos, esquemas, grafos, imagens de FFT 2D e desenhos sem
eixos não ganham uma barra cartesiana só para uniformizar a interface.
`src/lib/range-wheel.ts` oferece roda para sliders nativos sob o ponteiro:
emita o mesmo evento `input` do arraste, restrinja a um contêiner e passe
um sinal de cancelamento. O opt-in atual é só Construção Espectral.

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

## Registros reaproveitados entre projetos

- O [Gateway Modbus](../../src/pages/projetos/gateway-modbus.astro) usa
  `src/data/grid-export-record.ts` para mostrar só a potência total do
  URP6000, nas mesmas séries suavizadas do ensaio de 17/03/2026 já publicadas
  no CURVE LAB. Os dois gráficos leem o mesmo CSV; a série do inversor e o
  setpoint não são medidas do relé.
- O [diagnóstico MMW03](../../src/data/gateway-records.ts) usa um único
  JSON em `public/downloads/gateway-modbus/mmw03-comunicacao.json`. Por
  janela de uma hora em tempo decorrido, ele guarda a contagem de linhas e o
  percentual com o bit de validade ligado. Uma janela vazia vale zero para
  a contagem e não tem percentual. O derivado não contém data absoluta,
  medidas elétricas nem palavras dos registradores. O analisador offline
  acompanha o acervo local do Gateway Modbus.

Ao adicionar uma instância, valide a unidade e o formato X, inspecione
valores e lacunas com zoom e confira os controles em teclado e tela
estreita. Se o gráfico não abrir, verifique a resposta da URL local,
os cabeçalhos do arquivo e as unidades declaradas. Se uma escala log for
recusada, confira se o eixo é numérico e todos os valores são positivos.
