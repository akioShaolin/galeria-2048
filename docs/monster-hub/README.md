# Monster Hub

O Monster Hub é o grafo de relações da Galeria -2048. Ele apresenta projetos, artigos e casos de oficina como uma constelação formada pela trajetória técnica de akioShaolin.

O mapa não é uma árvore genealógica rígida nem um grafo de dependências de software. Uma relação pode registrar herança de código, hardware ou material, influência de conhecimento, uma necessidade criada por outro trabalho ou o desenvolvimento paralelo de ferramentas complementares.

Toda relação precisa ter uma razão histórica real e confirmada pelo autor.

Para editar relações e comparar otimizações sem publicá-las, use o
[Monster Hub Studio](STUDIO.md), módulo do [Studio -4096](../studio-4096/README.md), em `http://localhost:4096/monster-hub/` (`npm run studio`).
Essa ferramenta não integra o site em `dist/`.

## Arquitetura

```text
projects.ts + articles.ts + workshop.ts
                    ↓
                archive.ts
                    +
             relationships.ts
                    ↓
              monsterHub.ts
                    ↓
         nós + arestas publicados
                    ↓
            monsterHubLayout.ts
                    ↓
   monsterHubRoutes.ts + monsterHubGeometry.ts
                    ↓
        posições + rotas no build
                    ↓
    Cytoscape.js em MonsterHub.astro
```

### `src/data/archive.ts`

Reúne o catálogo público. É a fonte dos metadados dos nós: título, tipo, código, descrição, imagem, áreas e URL.

Não copie esses campos para `relationships.ts`.

### `src/data/relationships.ts`

É a fonte de verdade das conexões históricas. Cada relação é registrada uma vez, recebe um ID estável e passa pelas validações estruturais durante o build.

### `src/data/monsterHub.ts`

O adaptador `buildMonsterHubGraph()` combina o acervo publicado com as relações e produz o formato consumido pelo Cytoscape.

### Layout e roteamento

- [`monsterHubLayout.ts`](../../src/data/monsterHubLayout.ts) atribui colunas, prepara os blocos familiares e coordena as passagens de otimização.
- [`monsterHubRefinement.ts`](../../src/data/monsterHubRefinement.ts) avalia a organização visual e testa deslocamentos verticais com novo roteamento.
- [`monsterHubLayoutConfig.ts`](../../src/data/monsterHubLayoutConfig.ts) valida a função objetivo, os limites e a configuração canônica salva em `monsterHubLayoutSettings.json`.
- [`monsterHubRoutes.ts`](../../src/data/monsterHubRoutes.ts) verifica cruzamentos e cartões, testa troncos de parentesco e ajusta curvas secundárias.
- [`monsterHubGeometry.ts`](../../src/data/monsterHubGeometry.ts) fornece a geometria usada nessas verificações. As posições e os trajetos chegam prontos ao navegador.
- [`monsterHubPresentation.ts`](../../src/data/monsterHubPresentation.ts) e [`monsterHubGraphStyle.ts`](../../src/data/monsterHubGraphStyle.ts) preparam a mesma apresentação para o mapa público e a simulação local.

### `src/components/LineageGraph.astro`

É a visão local e centrada em um conteúdo. A partir da mesma base canônica, deriva ascendentes, descendentes, influências e paralelos para as páginas individuais.

### `src/components/MonsterHub.astro`

É a visão global. No build, o Astro gera as posições e os trajetos, os controles,
o painel e a alternativa textual. No navegador, o JavaScript inicializa o
Cytoscape com o layout `preset` e controla o viewport, filtros, busca e seleção.

### `src/pages/monster-hub.astro`

É a rota pública `/monster-hub/` e contém a introdução, a legenda e a explicação editorial do mapa.

## Conceitos básicos do Cytoscape.js

### Node

Um nó representa um conteúdo publicado da Galeria. Seu ID é o mesmo usado em `projects.ts`, `articles.ts` ou `workshop.ts`.

### Edge

Uma aresta representa uma relação cadastrada em `relationships.ts`.

### `source`

É a origem da relação. Seu significado depende do tipo:

- parentesco: ascendente;
- influência: influenciador;
- paralelo: apenas um dos dois lados, sem hierarquia.

### `target`

É o destino da relação:

- parentesco: descendente;
- influência: influenciado;
- paralelo: o outro lado da relação simétrica.

### Elements

É o conjunto de nós e arestas entregue ao Cytoscape.

### Layout

O Astro calcula as posições em `src/data/monsterHubLayout.ts` e as entrega ao Cytoscape como layout `preset`. As relações de `parentesco` organizam as colunas iniciais, da esquerda (ascendentes) para a direita (descendentes). Uma `influencia` também pode orientar a posição inicial. A busca pode avaliar a direção visual contrária em ambos os tipos conforme a função objetivo; `paralelo` não impõe uma direção nem muda o parentesco.

Depois de atribuir as colunas, o cálculo ordena os blocos familiares, ajusta
a altura dos nós e testa alternativas para reduzir cruzamentos. No parentesco,
uma reta entre colunas vizinhas é o ponto de partida; trechos longos usam
espaços reservados. Um grupo pode dividir a saída em um tronco comum.
Nenhum trecho de parentesco atravessa cartões. A busca não garante o melhor
desenho possível para toda topologia.

O cálculo é determinístico: IDs resolvem empates e os componentes desconectados são distribuídos em fileiras previsíveis. Filtros, seleção, zoom e redimensionamento não recalculam o layout. As caixas ficam fixas para preservar as passagens reservadas; arrastar move o mapa. Selecionar um nó destaca sua vizinhança e atualiza o painel lateral.

## Regras de orientação e roteamento visual

A disposição visual do Monster Hub deve favorecer a leitura da trajetória técnica da esquerda para a direita. Essas regras pertencem à camada de apresentação e não alteram o significado histórico das relações cadastradas em `relationships.ts`.

### Parentesco

Relações de `parentesco` formam a estrutura principal do grafo.

A orientação preferencial é:

```text
ascendente → descendente
esquerda      direita
```

**Descendentes à esquerda** conta cada aresta de parentesco que aponta para
a esquerda. É uma preferência configurável, não uma restrição obrigatória.
O modo lexicográfico padrão a considera antes dos cruzamentos; no modo
ponderado o peso padrão é 1 por aresta. Ascendente e descendente devem
estar em colunas distintas, e a linha não pode atravessar outra caixa nem
recuar no sentido contrário ao destino. Arestas longas usam segmentos
horizontais em faixas virtuais nas colunas intermediárias. As faixas não são
nós do acervo.

Quando há espaço, o parentesco longo mantém a altura da saída até passar
pela última coluna intermediária e faz uma única diagonal até o descendente.
Se os cartões já estiverem na mesma altura, o trecho pode ser inteiramente
horizontal. A alternativa só é aceita se respeitar a estrutura e não piorar
a pontuação de cruzamentos na ordem de prioridades; caso contrário, mantém-se
o corredor já reservado. Por exemplo, **Gateway Modbus → Grid Export Lab** pode passar na
horizontal acima do Curve Lab e inclinar apenas na chegada.

### Influência

`influencia` também é uma relação direcionada:

```text
influenciador → influenciado
```

Por padrão, o influenciador à esquerda é uma preferência, não uma restrição.

A influência usa uma curva quadrática tracejada. Para medir cruzamentos, a
curva liga os centros dos cartões. A verificação também testa a curva visível,
que o navegador redesenha entre as bordas: ela pode se cruzar mesmo quando
o traço de centro a centro não se cruza. Um mesmo par de arestas só é contado
uma vez. Passar atrás de uma caixa não é colisão. No desenho, os cartões
ficam sobre as arestas e a seta permanece visível na borda. A busca pode mudar a ordem
vertical ou a curvatura para evitar cruzamentos com outras influências e
com a genealogia. Uma influência pode apontar para a esquerda quando
a função objetivo preferir essa posição; origem e destino no cadastro não mudam.

### Paralelo

`paralelo` não possui direção hierárquica:

```text
projeto A ↔ projeto B
```

Sua rota pode ser escolhida livremente para preservar a legibilidade da composição.

Assim como nas influências, são avaliadas a curva pontilhada de centro a
centro e a curva desenhada entre as bordas, sem tratar cartões como obstáculos.
Os cruzamentos que envolvem paralelos
têm prioridade menor. Paralelos não determinam gerações do grafo.

### Ramificações

Quando uma saída muito inclinada precisa alcançar uma faixa virtual, o
algoritmo pode substituir a diagonal inicial por um tronco compartilhado num
espaço livre entre colunas. Os ramos sobem ou descem nesse espaço e depois
seguem no sentido do destino, sem recuar. Toda a rota é conferida contra
os cartões, inclusive o tronco, as dobras e as saídas. A rota anterior é
mantida se a alternativa atravessar um cartão ou piorar os cruzamentos na
ordem de prioridades. Em empate, a busca pode adotar o tronco para tornar a
ramificação mais legível. Não há fusão de arestas: cada seta continua
independente nos dados, na seleção e no painel. As saídas e chegadas usam
pontos fixos na borda para que o tronco não se desalinhe quando o foco
engrossar a borda de um cartão.

### Posicionamento dos nós

As entidades podem ser posicionadas livremente desde que as regras de orientação e cruzamento acima sejam respeitadas.

O algoritmo deve priorizar:

```text
parentesco
→ estrutura das colunas e gerações

influência
→ preferência secundária esquerda → direita

paralelo
→ ajuste visual sem hierarquia
```

As coordenadas não devem ser cadastradas manualmente por projeto.

Um ramo livre de parentesco, composto por um influenciador sem influência
de entrada e seus destinos terminais exclusivos, pode avançar em conjunto
na direção das demais influências que saem do grupo. A busca testa vagas
nas colunas existentes sem sobrepor cartões nem inverter influências que
já seguiam para a direita. O movimento é avaliado pela mesma pontuação dos
demais. Os nós fora do bloco não mudam de coluna para acomodá-lo.

A passagem de refinamento também pode deslocar um cartão sozinho na mesma
coluna, sem obrigar o restante do ramo a acompanhá-lo.

### Blocos familiares entre colunas

Não centralize cada nó só para equilibrar a coluna. Quando os cruzamentos
empatam, prefira reunir os descendentes diretos de um mesmo ascendente numa
faixa vertical contínua. Um descendente com vários ascendentes não é
atribuído arbitrariamente a uma única família na ordenação inicial.

O ascendente deve ficar próximo da mediana vertical dos descendentes diretos. Com um único descendente, prefira a mesma linha horizontal; com vários, procure distribuir o bloco aproximadamente acima e abaixo do ascendente. Se A está acima de B, os descendentes exclusivos de A devem ficar, de preferência, acima dos de B. Essa ordem vale entre cada par de colunas, não apenas na primeira geração.

O layout de partida faz passagens pela mediana nos dois sentidos, compara
ordens com e sem blocos e tenta fechar lacunas em coordenação com colunas
vizinhas. Depois de ordenar as colunas, ajusta as posições pelas medianas
sem reduzir o espaçamento mínimo. IDs estáveis resolvem empates.

Não feche uma lacuna só para compactar o desenho se isso piorar os
cruzamentos. Relações que pulam colunas passam por corredores horizontais
reservados nas colunas intermediárias, ligados por segmentos entre colunas.
Trajetos de uma mesma família podem compartilhar parte de um corredor se
as arestas ainda puderem ser distinguidas.

O resultado deve deixar visível **quem gerou quem** antes mesmo da leitura dos rótulos. Uma coluna assimétrica é preferível a uma família espalhada.

### Otimização iterativa de cruzamentos

A validade vem antes do objetivo: cartões não se sobrepõem e linhas de
parentesco ligam colunas distintas, sem recuar nem atravessar cartões. A configuração
compartilhada tem dois modos. O padrão é lexicográfico (o primeiro
critério diferente decide), com esta ordem:

1. descendentes à esquerda;
2. cruzamentos entre parentescos;
3. total de cruzamentos ligados a influências;
4. influências para a esquerda;
5. cruzamentos envolvendo paralelos;
6. lacunas entre irmãos;
7. desalinhamento familiar;
8. altura ocupada;
9. comprimento das arestas;
10. deslocamento do desenho inicial.

No modo ponderado, cada medida é dividida por sua unidade de referência
e multiplicada por um peso; os termos são somados. Pesos e ordem são
independentes. Os dois modos e suas unidades são detalhados no [Studio](STUDIO.md).

Assim, uma proposta válida pode separar irmãos, sair do alinhamento ou ocupar
mais espaço quando reduz um cruzamento de maior prioridade.

`monsterHubLayout.ts` parte das medianas e testa trocas de irmãos, blocos e
corredores na mesma coluna, inclusive algumas trocas em colunas vizinhas.
Também testa trocas individuais através das fronteiras dos blocos, sem
vetar novas lacunas. Em seguida, experimenta curvaturas, ramos livres,
chegadas com uma única diagonal e troncos compartilhados.

Se houver conflitos, `monsterHubRefinement.ts` prioriza os cartões
nas arestas que se cruzam. Testa alturas nas faixas livres da própria coluna,
inclusive antes do primeiro cartão e depois do último, trocas com outros
cartões, deslocamentos de pares e mudanças de coluna. Alterna entre
cartões para não gastar todo o orçamento em um único nó. Cada cartão
experimenta cedo uma vaga próxima e as extremidades livres da coluna.
Isso muda a ordem, não o número máximo de tentativas. Uma seleção
diversificada das posições mais promissoras é avaliada também com novo
roteamento: mover um cartão e ajustar as curvas juntos pode ser melhor
mesmo quando mover o cartão sozinho, com as curvas anteriores, piora o
resultado. Só se adota a alternativa que melhora a pontuação do componente
inteiro, não uma estimativa da aresta isolada.

`monsterHubGeometry.ts` usa os segmentos de parentesco e amostra as curvas
secundárias a partir dos centros dos nós. A pontuação conta pares de arestas
que se cruzam, não cada interseção do mesmo par. Toques, pontas compartilhadas
e segmentos colineares não contam.
A geometria tem tolerância numérica e ignora detalhes decorativos, como
as setas.

A busca por trocas de ordem para, por componente, com **96 tentativas
consecutivas sem melhora**, **320 propostas avaliadas** no total, falta de
alternativas ou critério de parada (no padrão, ausência de cruzamentos).
O refinamento faz, no padrão, até **4 rodadas**, com até **240 propostas
verticais**, **64 de coluna** e **10 alternativas roteadas novamente**
por rodada. Os limites são configuráveis dentro de faixas seguras.
Para limitar o custo, reutiliza as curvas
e os testes de interseção dos pares de arestas que não mudaram, mas continua
checando as caixas contra o parentesco em cada proposta.

A ordem das propostas é estável, sem sorteio. O custo fica no build, não em
cada interação. `onDiagnostics` recebe as contagens antes e depois, o
total de propostas de ordem e posição, o número de melhorias adotadas
nessas passagens e o tempo total. `optimize: false` permite comparar com o
desenho inicial.

Alguns cruzamentos são inevitáveis sob essas restrições. Dois pais que
compartilham os mesmos dois filhos em colunas vizinhas são um exemplo:
trocar a ordem muda quais arestas se cruzam, não elimina o cruzamento.
Fora de casos como esse, cruzamentos restantes indicam que a busca não
encontrou uma alternativa melhor dentro do orçamento, não que ela seja
impossível.

### Determinismo

A mesma combinação de nós e relações deve produzir a mesma disposição visual, ou uma disposição efetivamente equivalente, em todas as renderizações.

IDs estáveis devem ser usados para resolver empates de ordenação.

Recarregar a página, filtrar relações, alterar o zoom ou redimensionar a janela não deve reorganizar aleatoriamente as entidades.

Adicionar ou remover uma relação pode naturalmente modificar o layout, mas o resultado correspondente ao mesmo conjunto de dados precisa ser previsível.

### Princípio geral

O Monster Hub não deve buscar a disposição geometricamente mais compacta a qualquer custo.

A prioridade é tornar a trajetória compreensível:

```text
primeiro preservar a genealogia
depois reduzir cruzamentos
depois aproximar relações secundárias
e somente então compactar o desenho
```

A clareza histórica é mais importante que a simetria visual.

### Style

São as regras visuais aplicadas a nós e arestas. Parentesco, influência e paralelo também se diferenciam por padrão de linha e seta, não apenas pela cor.

### Events

Clique ou toque seleciona nós e arestas, destaca a vizinhança e atualiza o
painel. Os filtros mantêm apenas as relações do tipo escolhido e os nós
ligados a elas; reenquadram o que ficou visível, sem mudar posições.
A busca por título, ID ou código volta ao conjunto completo e usa os
controles HTML. O painel mantém
links para as rotas públicas. A lista HTML de nós e relações permite
explorar o conteúdo com teclado e sem depender do canvas.

### Viewport

É a área navegável do grafo. Cytoscape controla zoom, pan, enquadramento e centralização da pesquisa.

Layout e viewport têm responsabilidades separadas: o layout define onde os nós ficam; o viewport decide qual região aparece na tela. A primeira abertura enquadra a vizinhança do nó mais conectado do maior componente. Em telas largas, inclui mais um passo nas ramificações de parentesco; em telas estreitas, mantém o nó central à vista. O botão `AJUSTAR` enquadra o grafo completo.

O zoom permitido fica entre `0.1` e `2.6`. O enquadramento inicial usa um piso responsivo para preservar rótulos legíveis, enquanto `AJUSTAR` pode usar qualquer zoom necessário para mostrar o conjunto inteiro. O usuário também pode navegar com roda, pinça, arraste e os controles `+`, `−`, `AJUSTAR` e `LIMPAR`.

Um `ResizeObserver` chama `cy.resize()` quando o painel muda de tamanho. Antes da primeira interação, o enquadramento inicial pode ser recalculado para acompanhar a largura disponível. Depois que o usuário move ou amplia o mapa, o centro do modelo e o zoom corrente são preservados durante redimensionamentos e alterações do zoom do navegador; o layout não é executado novamente.

Cytoscape cuida da visualização e da interação. Ele não define a verdade histórica: essa responsabilidade continua em `relationships.ts`.

### Tela cheia

**TELA CHEIA** amplia a área de trabalho na janela, com o mesmo grafo, filtros, busca, controles e painel de seleção. Em desktop, o painel permanece à direita. Em telas estreitas, tocar em um nó ou relação abre os detalhes na parte inferior. **DETALHES** e **FECHAR DETALHES** alternam a gaveta sem apagar a seleção.

**SAIR DA TELA CHEIA** ou **Esc** restaura a rolagem da página e devolve o foco ao botão. Enquanto o modo está ativo, o restante da página não recebe foco. O observador de tamanho conserva o ponto do mapa que estava no centro e o nível de zoom, sem recriar a instância do Cytoscape ou recalcular as posições.

## Tipos de relação

```ts
type RelationshipKind =
  | "parentesco"
  | "influencia"
  | "paralelo";
```

### Parentesco

É direcionado:

```text
ascendente -> descendente
```

Use quando existe derivação real, inclusive:

- hardware ou material reaproveitado;
- equipamento transformado fisicamente;
- código diretamente derivado;
- arquitetura herdada;
- experimento que se tornou a base de outro projeto.

Um projeto pode ter vários ascendentes e vários descendentes.

### Influência

É direcionada:

```text
influenciador -> influenciado
```

Use quando um trabalho afetou outro sem ser seu ascendente direto. Isso inclui necessidade de uso, método, inspiração, referência técnica, ferramenta complementar ou limitação descoberta.

Não cadastre influência e parentesco para o mesmo par na mesma direção. O parentesco direto é a relação mais forte e deve prevalecer.

### Paralelo

É simétrico:

```text
projeto A <-> projeto B
```

Use para projetos desenvolvidos lado a lado, abordagens alternativas ou ferramentas que cumprem papéis complementares sem descendência entre elas.

`A <-> B` e `B <-> A` são a mesma relação. Cadastre somente uma.

## Herança material

Material doado ou reaproveitado pode criar parentesco. O ponto decisivo é a derivação: parte do projeto anterior passou a constituir o posterior ou foi fisicamente transformada nele.

## Uso não é parentesco

Usar um multímetro, computador, biblioteca ou ferramenta durante outro trabalho não torna essa ferramenta automaticamente ascendente. O uso precisa representar herança real para ser parentesco. Dependendo da história, ele pode ser influência, paralelo ou não precisar de uma aresta.

## Adicionando uma relação

Edite `src/data/relationships.ts` diretamente ou use a revisão de alterações
do [Studio](STUDIO.md):

```ts
{
  id: "projeto-origem__projeto-destino",
  source: "projeto-origem",
  target: "projeto-destino",
  kind: "influencia",
  subtype: "metodo",
  label: "MÉTODO REUTILIZADO",
  description: "O método desenvolvido no primeiro projeto foi aplicado na investigação do segundo.",
}
```

O ID deve ser estável, único e legível. Os IDs de `source` e `target` precisam existir no acervo.

Não adicione uma relação apenas porque dois projetos usam a mesma tecnologia.

## Subtipos

Subtipos descrevem a natureza específica da ligação sem alterar sua classe estrutural.

Exemplos já usados:

- `hardware_reaproveitado`;
- `desdobramento`;
- `conhecimento_reutilizado`;
- `metodo`;
- `inspiracao`;
- `limitacao_descoberta`;
- `ferramentas_complementares`.

A lista não é uma taxonomia fechada. Crie um subtipo somente quando ele melhorar a explicação e reutilize um existente quando o significado for realmente o mesmo.

## Labels e descrições

- `label`: texto curto exibido como síntese da relação;
- `description`: explicação do motivo histórico da conexão.

A descrição deve esclarecer o que aconteceu sem inventar causalidade, datas ou resultados.

## Validação

`validateRelationships()` é executado durante a importação dos dados e, portanto, durante o build. Ele rejeita:

- IDs de relação duplicados;
- ID vazio, origem ou destino inexistente no acervo ou sem rota publicada;
- autorrelações;
- relações direcionais duplicadas;
- paralelos simétricos duplicados;
- parentesco e influência para o mesmo par direcionado;
- ciclos de parentesco;
- parentescos diretos redundantes.

### Parentesco direto e redundância transitiva

O parentesco representa passos imediatos de derivação. Se `A → B` e
`B → C` são parentescos, `A → C` já está representado por
`A → B → C`. O mesmo vale para caminhos mais longos. Ter vários pais
continua permitido quando nenhum desses vínculos é um atalho para outro.

O validador procura, para cada aresta, um caminho alternativo composto
somente por parentescos. Em caso de atalho, interrompe o build e inclui o
ID e o percurso alternativo na mensagem. Não apaga arestas nem converte
parentesco em influência. Se uma descrição registrar reaproveitamento
direto com valor histórico próprio, consulte o autor antes de mudar o
cadastro. Influência e paralelo não entram nesta regra.

## Conteúdo publicado e planejado

O grafo público usa `archive.ts`, que atualmente representa o acervo publicado. A visualização inclui os conteúdos publicados que participam de pelo menos uma relação confirmada; itens ainda isolados permanecem no acervo e passam a aparecer no mapa quando recebem sua primeira relação. Destinos ausentes são tratados como erro para impedir links quebrados.

Se o repositório ganhar no futuro uma fonte canônica para itens planejados, o adaptador poderá aceitar um modo de desenvolvimento que una as duas fontes. Não crie uma segunda lista de backlog apenas para o Monster Hub.

## Como testar

```bash
node --test scripts/test-monster-hub-layout.mjs scripts/test-monster-hub-relationships.mjs
npm run dev
npm run build
```

Verificações manuais:

1. abrir `/monster-hub/`;
2. recarregar a rota várias vezes e confirmar que nós e componentes mantêm as posições;
3. testar os quatro filtros e confirmar que as posições remanescentes não mudam;
4. pesquisar títulos e códigos;
5. selecionar vários nós sem reenquadramento automático;
6. selecionar arestas de todos os tipos;
7. abrir links do painel e da alternativa textual;
8. testar os botões `+`, `−`, `AJUSTAR` e `LIMPAR`;
9. testar zoom e pan com mouse e toque;
10. redimensionar a janela e confirmar que o mapa não recalcula o layout;
11. conferir a página em larguras próximas de 375, 768 e 1024 pixels e em desktop amplo;
12. repetir a conferência com zoom de página em 100%, 90%, 80%, 75% e 67%;
13. verificar as seções locais de linhagem nas páginas existentes;
14. entrar e sair da tela cheia com uma seleção e um filtro ativos; conferir zoom, centro, busca e retorno de foco;
15. em tela estreita, abrir e fechar os detalhes sem perder a seleção e conferir se os controles continuam alcançáveis;
16. confirmar que não há erros no console nem validações quebradas.
17. no ramo do Modbus Reader / Writer, verificar que o tronco e as saídas
    de parentesco não atravessam cartões e que a seleção não desalinha os
    trechos compartilhados; aplicar o filtro de parentesco ajuda a isolar o teste;
18. no desenho completo, confirmar que passar atrás de um cartão é permitido
    para influência ou paralelo e não significa que a linha termine ali.

Para investigar uma regressão, compare as contagens e o número de propostas
com `onDiagnostics`. Se o desenho mudou, primeiro diferencie aumento de
cruzamentos (layout) de mudanças no recorte ou na escala (viewport). Um
erro de parentesco redundante é corrigido no cadastro, não no layout.

## Evolução futura

Possibilidades que não fazem parte da primeira versão:

- nós não publicados visíveis somente em desenvolvimento;
- foco de vizinhança com profundidade configurável;
- filtros por área ou tipo de conteúdo;
- modo de linha do tempo;
- histórico de alterações das relações;
- nós de influências externas;
- exportação em SVG ou PNG;
- estatísticas do grafo.

Essas extensões devem continuar consumindo a mesma base canônica, sem transferir verdade histórica para a camada visual.
