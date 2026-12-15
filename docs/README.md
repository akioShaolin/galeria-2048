# Documentação da Galeria -2048

**Bancada local:** [Studio -4096 — guia, arquitetura e matriz de capacidades](studio-4096/README.md). A edição continua possível diretamente nos arquivos, sem o Studio.

- [Regras do repositório](../AGENTS.md) e [guia editorial](AI_EDITORIAL_GUIDE.md): idioma, tom, fontes, privacidade e validação.
- [Monster Hub](monster-hub/README.md): relações, regras de posicionamento e roteamento, navegação e testes do grafo.
- [Monster Hub Studio](monster-hub/STUDIO.md): editor e laboratório locais, critérios configuráveis, diagnóstico e revisão de arquivos.
- [Gráficos interativos](interactive-charts/README.md): integração de dados, zoom, inspeção e CURVE LAB.
- [Artefatos 3D](3d-artifacts/README.md): modelos para a web, originais e verificação.
- [Construção Espectral](construcao-espectral/README.md): dados, demonstrações do artigo e síntese de Fourier do letreiro.

## Componentes compartilhados

Para explicar um termo junto ao texto, consulte o [glossário técnico](glossary/README.md). Reutilize o cadastro e o componente em vez de repetir definições ou criar tooltips por página.

| Tarefa | Onde começar |
| --- | --- |
| Inserir uma imagem editorial | [EditorialImage](../src/components/EditorialImage.astro) renderiza imagem, texto alternativo e legenda. Um único [ImageLightbox](../src/components/ImageLightbox.astro) por página amplia as imagens num diálogo, reutiliza a legenda e devolve o foco ao botão de origem ao fechar. Prefira `contain` para esquemas que não podem ser cortados. |
| Mostrar as relações locais de uma página | [LineageGraph](../src/components/LineageGraph.astro) consulta o cadastro pelo ID do conteúdo. Não duplique arestas ou textos já centralizados. |
| Explicar um quadro Modbus | [ModbusFrame](../src/components/ModbusFrame.astro) exibe uma lista ordenada dos campos e seus bytes. Use rótulos e texto para explicar cada campo; a cor é um reforço. O componente não interpreta frames nem calcula o CRC. |
| Representar uma topologia de bancada | [BridgeDiagram](../src/components/BridgeDiagram.astro) apresenta os nós em sequência, com rótulo e opção de setas bidirecionais. |
| Ajustar a identidade da home | [NeonSign](../src/components/NeonSign.astro) é o botão que repete a animação do letreiro. As cores e regras de movimento ficam no [CSS global](../src/styles/global.css). O letreiro da Construção Espectral tem código e documentação próprios. |

As fontes canônicas dos cards e tags estão em `src/data/`. Fotos, vídeos
e arquivos baixáveis só devem entrar em `public/` após revisão de conteúdo
e metadados. Diferencie registro histórico, ilustração e arquivo derivado na
legenda quando a distinção mudar a leitura. Não use caminhos de máquinas
locais em exemplos. Para páginas autônomas, siga o fluxo específico do
projeto, quando houver; o HTML exportado não substitui a rota editorial.

## Datas e referências dos artigos

Em [articles.ts](../src/data/articles.ts), use `publishedOn` para a estreia
pública e `updatedOn` para a revisão editorial ou técnica mais recente que
alterou o conteúdo. Ambas usam `AAAA-MM-DD` no calendário de São Paulo.
O histórico do Git identifica o que mudou; o registro de publicação ajuda
a determinar quando essa versão ficou pública. Mudanças de navegação,
estilo ou infraestrutura não alteram essas datas. Na falta de confirmação,
deixe o campo ausente.

O cadastro é a fonte da linha de autoria, do JSON-LD e da referência
bibliográfica em estilo ABNT. A data de acesso é calculada no navegador,
no relógio local do leitor, e atualizada ao copiar. Quando não há data de
publicação, a referência sinaliza `[s. d.]` sem estimar uma data histórica.
