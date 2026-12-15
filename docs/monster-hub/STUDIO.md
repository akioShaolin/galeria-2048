# Monster Hub Studio

O Studio é a bancada **local** de manutenção do Monster Hub. Serve para revisar
relações históricas, simular ordenações e pesos, inspecionar cruzamentos e
aprovar alterações no repositório. Ele não é uma rota do site público.

## Iniciar

Da raiz de `akioShaolin/galeria-2048`, com as dependências instaladas e Node.js
24 (a versão usada na publicação):

```powershell
npm install
npm run studio
```

Abra **http://localhost:4096/monster-hub/** pela navegação do [Studio -4096](../studio-4096/README.md). O endereço anterior na raiz agora abre a bancada editorial. O servidor verifica a raiz Git e o remoto
`origin` antes de iniciar. Somente `localhost` e `127.0.0.1` na porta do Studio são aceitos; origens distintas não podem enviar alterações. Se a
porta estiver ocupada, encerre apenas o processo que você abriu. Em outro
terminal, `npm run dev` continua servindo a Galeria na porta 2048;
`npm run build` continua gerando apenas o site em `dist/`. Para seguir o
link de um cartão à Galeria local, deixe o servidor da Galeria em execução.

A porta 4096 dispensa exceções de porta no navegador. O servidor
continua acessível apenas nesta máquina, via `127.0.0.1`.

- `studio/server.mjs`: servidor HTTP nativo, estado, revisão e confirmação.
- `studio/index.html`, `app.mjs`, `styles.css`: interface local em português.
- `studio/layout-worker.mjs`: simulação em uma thread separada, usando os
  mesmos módulos de acervo, grafo, geometria, layout e roteamento do build.
- `studio/repository.mjs`, `relationship-source.mjs`: leitura, diff, validação
  e substituição dos arquivos permitidos.
- `src/data/monsterHubLayoutConfig.ts`: configuração tipada, validação,
  normalização, critérios padrão e limites.
- `src/data/monsterHubLayoutSettings.json`: configuração aprovada para o
  próximo build. Um objeto vazio usa os padrões do código.
- `src/data/monsterHubPresentation.ts`, `monsterHubGraphStyle.ts`: mesmas
  posições, estilos e pontos de ancoragem nas duas interfaces.

O servidor entrega somente arquivos do Studio predefinidos e o Cytoscape
instalado localmente. A interface pública não importa nada de `studio/`,
não chama suas APIs e não depende do servidor local.

## Editar relações

Em **Relações**, filtre a lista por tipo ou busque por projeto, ID ou
justificativa. Escolha um registro para editá-lo ou use **Nova relação**.
As opções vêm do acervo canônico publicado; ao acrescentar projetos ao
acervo, reinicie o Studio para atualizar o seletor.

- **Parentesco**: ascendente → descendente; existe derivação histórica.
- **Influência**: influenciador → influenciado; não equivale a derivação.
- **Paralelo**: A ↔ B; não tem sentido genealógico.

O ID de uma relação existente permanece estável, mesmo ao inverter
explicitamente uma direção. Descreva a conexão; não deduza uma relação
por nomes ou tecnologias compartilhadas. **Aplicar ao rascunho** não grava
nada. Exclusões pedem confirmação; ainda assim só valem no rascunho.
Ao simular ou revisar, o validador canônico rejeita destinos desconhecidos
ou sem rota, autoarestas, duplicatas, conflitos de classe, ciclos de
parentesco e derivações diretas redundantes. O editor também valida os
campos, as classes, os IDs e a justificativa de registros novos ou editados.
**Mostrar aresta** inspeciona uma aresta no desenho ativo, depois de simulada.

## Configurar e simular

Em **Otimização**, ajuste a ordem dos critérios, o modo, os pesos ou o
orçamento. Alterar controles não recalcula por si só. **Simular e comparar**
calcula primeiro o desenho em disco (reutilizado enquanto os dois arquivos
não mudarem) e depois a proposta. A versão nova da solicitação substitui
a anterior; uma resposta atrasada não atualiza a tela. Cada cálculo tem
um limite de 45 s. Se exceder, reduza os limites e tente de novo. Use
**Restaurar configuração padrão** para voltar aos valores do código sem
escrever no disco.

### Restrições obrigatórias

Cartões não se sobrepõem. Em parentesco, as pontas ficam em colunas distintas;
a linha não atravessa cartões alheios nem volta no sentido contrário ao
destino. Posições, rotas e comprimentos têm de ser finitos. Essas restrições
não têm peso. A preferência visual pela direita é avaliada por **Descendentes
à esquerda**. Influência e paralelo podem passar atrás de cartões.

### Modo lexicográfico

O primeiro critério cujo valor divergir decide. Por padrão:

1. descendentes à esquerda;
2. cruzamentos entre duas arestas de parentesco;
3. cruzamentos ligados a influências;
4. influências graficamente para a esquerda;
5. cruzamentos que envolvem pelo menos um paralelo;
6. lacunas entre irmãos;
7. desalinhamento familiar;
8. altura ocupada por componente;
9. comprimento das arestas;
10. deslocamento em relação à posição inicial do componente.

Não há uma segunda penalidade para influência × influência: ela já faz
parte da contagem ligada a influências e é discriminada no diagnóstico. A altura vem antes do
comprimento para preservar a preferência de compactação já usada pelo
mapa. Uma influência para a esquerda tem destino com X menor que o da
origem; uma ligação na mesma coluna não soma a essa métrica. Nenhuma
dessas posições muda o sentido histórico da relação. **Descendentes à
esquerda** conta uma unidade por aresta de parentesco cujo destino fica à
esquerda da origem. No topo da ordem lexicográfica, mantém a orientação
inicial da genealogia. Em configurações antigas, o Studio acrescenta esse
critério no topo e preserva a ordem relativa e os pesos já salvos.

Por exemplo, se os outros itens empatam e cruzamentos vêm antes de
direção, `(0 cruzamentos, 1 para a esquerda)` vence
`(1 cruzamento, 0 para a esquerda)`. Suba direção na lista para obter a
preferência inversa.

### Modo ponderado

O custo é a soma de `peso × (medida ÷ divisor)`, por identificador estável.
Pesos não precisam somar 1. A ordem da lista não troca pesos entre
critérios nem altera o resultado ponderado. Contagens têm divisor 1;
alinhamento e altura usam 180 px por unidade, comprimento e deslocamento
usam 386 px. Esses valores convertem pixels em ordens de grandeza de
linhas/colunas, não são normalização dinâmica da amostra. Com o peso padrão
**1**, cada aresta de parentesco para a esquerda soma um ponto ao custo;
com **0**, esse critério não contribui para a soma.

Em **Comprimento total das arestas**, **Faixa fina** põe o controle deslizante
entre 0 e 0,0001, com passos de 0,0000001. Alternar a faixa não altera o peso,
o divisor nem o cálculo; o campo numérico continua aceitando valores exatos.
Peso zero ignora o comprimento; um peso positivo pequeno já pode decidir
um empate e mudar o caminho da busca. Por isso, posições não variam de
forma contínua com o peso.

Com peso 0,7 para cruzamentos ligados a influências e 0,3 para direção
(outras medidas iguais), um cruzamento custa 0,7; uma influência para
a esquerda custa 0,3; três custam 0,9. No modo ponderado, uma distribuição
pode compensar a outra, mas nunca compensar uma violação obrigatória.

### Como a busca avalia um cartão

A ordenação inicial usa gerações e medianas. O motor testa trocas entre
cartões, blocos e corredores, inclusive propostas coordenadas em colunas
vizinhas. Depois, testa curvas, faixas livres acima, abaixo e entre cartões,
trocas, pares de parentesco e mudanças de coluna de cartões ligados a
conflitos. Experimentos ponderados ou hierarquias não padrão também podem
buscar ajustes sem cruzamento ativo. Uma proposta de coluna pode trocar
os pontos de dois cartões ligados por influência ou parentesco, ou testar um
lado diferente da coluna do outro cartão. A busca vertical experimenta cedo
uma vaga próxima e vagas nas extremidades da coluna, antes de gastar o
orçamento nas demais vizinhanças. Os limites não aumentam com essa mudança
de ordem. Arestas de parentesco incidentes
são reavaliadas; se o novo caminho não for válido, a proposta é rejeitada.

O cache reutiliza curvas e testes de pares não alterados, mas a decisão
compara a **função objetivo inteira do componente conectado**, incluindo
arestas sem ligação ao cartão movido e colisões de rotas contra caixas.
As melhores propostas de vários cartões são testadas também com novo
roteamento. A busca é determinística e limitada; não resolve todo mínimo
local nem prova que os cruzamentos restantes são inevitáveis.

### Diagnóstico

- **Disco** e **Proposta** medem os respectivos desenhos já otimizados,
  não uma comparação com a ordenação inicial. A seção de código
  `onDiagnostics` também fornece as contagens iniciais do motor.
- A tabela diferencia melhora, piora e empate nos critérios em que
  menor é melhor. Dimensões (em pixels de modelo) e área englobam os
  cartões posicionados. Comprimento usa as linhas avaliadas pelo motor.
- A função objetivo agrega as medidas dos componentes; o total de
  cruzamentos da tabela é uma verificação da geometria final montada.
  A lista destaca pares de arestas, sem duplicar múltiplas interseções
  do mesmo par. Toques e segmentos compartilhados não contam.
- Rodadas são as passagens de refinamento; propostas, melhorias e
  rejeições são das buscas de ordem e posição, não cada tentativa
  interna de curvatura. O tempo é o medido no cálculo daquele desenho;
  o número do disco pode ter sido reutilizado do cache. Compare
  pontuações diretamente só se as configurações forem iguais.

## Revisar, salvar e publicar

1. Simule o rascunho e confira o desenho.
2. Em **Alterações**, escolha **Revisar relações** ou **Revisar
   configuração**. Cada arquivo tem seu próprio diff.
3. Leia o diff e marque a autorização antes de **Salvar arquivo
   localmente**. A revisão é de uso único e expira após dois minutos.
4. O Studio verifica se o arquivo em disco ainda corresponde ao hash
   lido e revisado. Se outro editor gravou no intervalo, o Studio recusa
   a operação. Use **Recarregar do disco** e reconcilie o rascunho.
5. O servidor escreve um temporário exclusivo no mesmo diretório,
   sincroniza e troca o arquivo numa única operação de renomeação.
   O conteúdo é validado antes e conferido após a troca.
6. Confira `git diff` e o build. Publicação é uma decisão separada do
   autor. O Studio não usa credenciais, não roda comandos enviados pela
   interface e nunca faz commit, push, PR, release ou deploy.

**Descartar rascunho** volta à última leitura. **Recarregar do disco**
lê novamente os dois arquivos. O navegador avisa ao sair quando ainda
há alterações. A troca é atômica por arquivo, não uma transação entre
arquivos; por isso a aprovação é individual. Nenhum fluxo protege contra
um processo com o mesmo acesso usuário substituindo o arquivo no próprio
instante da troca; o hash detecta conflitos observados antes dela.

### Segurança local

A lista fechada de gravação é `src/data/relationships.ts` e
`src/data/monsterHubLayoutSettings.json`. O navegador escolhe uma operação,
não um caminho. A raiz, diretórios e alvos são conferidos; atalhos,
symlinks/junctions e arquivos com múltiplos hard links são recusados.
O parser Babel lê o array TypeScript literal e altera os intervalos
das propriedades com dados validados, sem avaliar código da interface.
Registros não modificados, comentários externos ao registro e os
utilitários TypeScript permanecem intactos.

A porta escuta apenas em loopback; `Host`, origem, metadados de navegação,
tipo de conteúdo e tamanho são validados. Requisições administrativas
`POST` precisam da origem exata e de um token local em memória. A API não
presta CORS nem embute tokens no build. Isso protege o Studio de outros
sites no navegador, não de programas que já executam na máquina como o
mesmo usuário. Não redirecione a porta nem publique o servidor.

## Testes

```powershell
node --test scripts/test-monster-hub-layout.mjs scripts/test-monster-hub-relationships.mjs scripts/test-monster-hub-studio.mjs
npm run build
node --test scripts/test-monster-hub-studio-build.mjs
git diff --check
```

Se a troca falhar no Windows, confira se o arquivo está bloqueado por
outro processo; não use opções de sobrescrita. Se houver conflito ou um
cadastro fora do formato literal, o Studio recusa a gravação em vez de
tentar corrigir o arquivo sozinho.
