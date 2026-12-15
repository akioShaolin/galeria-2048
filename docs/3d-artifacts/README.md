# Artefatos 3D na Galeria -2048

Preserve dois arquivos com papéis diferentes: o **original**, que registra o projeto e pode ser baixado, e o **GLB**, gerado localmente para ser explorado na web. O GLB não substitui os arquivos históricos nem as fotos de um objeto real.

- Originais aprovados: `public/downloads/<projeto>/`.
- Modelos de visualização: `public/models/<projeto>/`.
- Visualizador compartilhado: [ModelViewer3D.astro](../../src/components/ModelViewer3D.astro),
  que usa `@google/model-viewer` instalado no projeto.

```text
Original aprovado → conversão local → GLB em public/models/
         ↓                                ↓
  original para baixar             visualizador no navegador
```

## Componente

| Propriedade | Uso |
| --- | --- |
| `src` | URL do modelo para a web; o acervo usa GLB autocontido, no formato binário do glTF. |
| `alt` | Descrição do objeto, placa ou peça. |
| `viewMode` | `pcb` (padrão) exibe vistas superior e inferior; `object` usa apresentação para peça mecânica. |
| `initialOrbit` | Órbita inicial opcional, também usada por **Reenquadrar**. |
| `title` / `interactionPrompt` | Título opcional da instância e dica de movimento (`auto` por padrão; `none` mantém a câmera parada até a interação). |
| `anchors` | Lista opcional de rótulos nativos com `id`, `label`, `position` e `normal` no modelo. Não capturam gestos; a orientação determina a visibilidade e os primeiros da lista têm prioridade se houver sobreposição. |
| `downloadHref` | Link opcional para o original aprovado. |
| `downloadLabel` | Legenda do link, por padrão **BAIXAR ARQUIVO**. |

Os controles de câmera permitem girar e aproximar; o componente usa
`touch-action="pan-y"` para a rolagem vertical da página, além de pinça
e deslocamento com dois dedos. Os botões de vista e de reenquadramento
são controles HTML acessíveis por teclado. Cada visualizador tem estado
e botões próprios. O modelo carrega sob demanda; há estado de carregamento,
aviso de erro e mensagem para JavaScript desativado. O download, quando
informado, não depende do carregamento do modelo.

## Conversão local

- **STL:** confira eixos, escala, integridade e normais antes de converter. Preserve as proporções e compare o resultado com fotos, desenho ou medidas verificáveis. Se a unidade for desconhecida, não divulgue dimensões nem trate a cor do material neutro como histórica.
- **Gerber/Excellon:** gere contorno, cobre, pads, máscara, serigrafia e recortes a partir do pacote original. Use o mesmo sistema de fabricação para malha, furação e texturas. A vista inferior no visualizador vem da câmera: não aplique à textura 3D o espelhamento de uma vista 2D pronta. Confira os centros de furação contra os pads nas duas faces e confirme que os recortes realmente atravessam a malha. Se o pacote não declarar a espessura, trate a profundidade do modelo como apresentação, não medida histórica.
- **STEP, 3MF, OBJ e outros:** mantenha o original separado e avalie o que a conversão perde. Não preencha lacunas com componentes, montagem, material ou geometria inventados.

Converta uma vez, fora do runtime. O navegador recebe GLBs autocontidos, não conversores ou bibliotecas de fabricação. Use visualizadores separados para peças independentes; uma montagem adicional só faz sentido quando há referência para a posição relativa.

### Exemplos no acervo

- [Wattímetro Wireless](../../src/pages/projetos/wattimetro-wireless.astro):
  `public/models/wattimetro-wireless/pcb.glb` deriva do pacote de fabricação
  da placa de março, `public/downloads/wattimetro-wireless/gerber.zip`.
  É a placa sem componentes, reconstruída para consulta, não o CAD de 2020.
- [555 Discreto](../../src/pages/projetos/555-discreto.astro):
  a placa usa o GLB e o Gerber do próprio projeto. As duas pernas têm
  visualizadores independentes: `perna-esquerda.glb` aponta para
  `suporte-parte-1.stl`; `perna-direita.glb`, para `suporte-parte-2.stl`.

O [laboratório local do Studio -4096](../studio-4096/README.md) importa GLB, converte STL com unidade explícita e interpreta o subconjunto documentado de Gerber/Excellon. Os adaptadores são versionados. A nova conversão não é o processo original nem garante cópia idêntica das malhas históricas. STL, Gerber e Excellon não
são carregados diretamente pelo visualizador; STEP, 3MF e OBJ são
possíveis entradas de conversores externos, não formatos usados aqui.

## Validação

1. Compare a orientação e a proporção com a fonte. Em PCBs, inspecione as duas faces, os furos, a visibilidade das trilhas e a ausência de superfícies sobrepostas.
2. Compare o download com o original e revise os metadados de ambos. Não inclua caminhos locais, nomes de computador ou dados pessoais.
3. Meça o tamanho dos GLBs. Reduza o peso sem apagar furos, encaixes, trilhas ou serigrafia.
4. Abra cada modelo no componente. Confira enquadramento, rotação, zoom, deslocamento, toque, rolagem da página, controles por teclado, foco, carregamento e fallback. Com várias instâncias, teste se os controles agem apenas no visualizador correto.
5. Confira desktop e mobile, os links dos originais, o console e `npm run build`. Na página, explique que os modelos são versões de visualização geradas a partir do acervo.

Se os furos não coincidirem com os pads, corrija a transformação na
conversão, não girando a câmera ou espelhando apenas a vista inferior.
Se o navegador não carregar o modelo, teste a URL do GLB e o console
antes de reexportar; mantenha o original baixável.
