# Arquitetura e limites de confiança

`studio/server.mjs` preserva a API do Monster Hub. Uma lista explícita de rotas distribui a bancada, o módulo do grafo, os tokens visuais e o editor de código. O CodeMirror é empacotado em memória, sob demanda, por esbuild. Não há importações administrativas no Astro. O build público continua estático; as dependências específicas do Studio são de desenvolvimento. O executável Python opcional fica em ambiente local separado.

## Dependências da bancada

O parser do Astro (`@astrojs/compiler-rs`) localiza blocos, o Babel lê os cadastros TypeScript e `diff` mostra a proposta antes da gravação. O CodeMirror e suas gramáticas só entram no editor de código. `micromark` e a extensão GFM processam Markdown; `parse5` lê o HTML compilado para exportação. Sharp converte imagens e Three.js lê STL. Playwright Core dirige os testes de navegador.

O adaptador opcional usa Gerbonara para as camadas e os furos, Shapely para os contornos, NumPy para os dados numéricos e Trimesh com Mapbox Earcut para a malha. As versões estão em `studio/converters/requirements.txt`. Nenhuma dessas ferramentas de conversão precisa rodar no navegador do visitante.

## Modelo e edição

- `src/data/{projects,articles,workshop}.ts`, `areas.ts` e `glossary.ts` continuam canônicos. `buildArchive` é a projeção compartilhada pelo site e pelo seletor do grafo. O Studio lê os objetos literais do TypeScript com Babel sem avaliar o código do navegador. Outros formatos são recusados.
- `editor/content.mjs` lê as posições da árvore sintática de Astro. Os painéis modificam o intervalo reconhecido, não uma cópia HTML reserializada. Fonte não reconhecida fica opaca ao modo visual. Mudar uma propriedade do cadastro altera seu valor literal; substituir um campo estruturado substitui o valor inteiro daquele campo. Confira comentários internos no diff.
- `notebook.mjs` mantém o documento Astro, os metadados, a versão-base, a revisão privada e anexos preparados. O documento é editável fora do Studio. O histórico de desfazer em memória é distinto das cópias persistentes. `blocks.mjs` registra campos, categoria, serializador e componente que precisa de import.
- `labs-ui.mjs` prepara propostas. `editor/lab.mjs` usa Sharp e o leitor STL de Three.js; `convert-worker.mjs` os executa fora da requisição principal. `editor/pcb-job.mjs` inicia somente o Python pré-definido com o adaptador versionado `converters/pcb.py` e JSON pelo stdin; não aceita comandos. O ZIP é lido em memória sem extração. Há limites de arquivos, expansão, pixels, geometria, tempo e tamanho. Conversões podem ser canceladas. A interface informa a etapa, não uma porcentagem fictícia.

## Contratos

O servidor escuta somente em IPv4 loopback. Host pode ser `localhost` ou `127.0.0.1`, sempre com a porta exata. A sessão vem de `GET /api/state`. Todas as operações editoriais usam `POST /api/editor/<operação>`, JSON, origem exata e o cabeçalho local de sessão existente. Não há CORS permissivo. JSON com `file:`, caminhos privados ou destino não autorizado não é uma autorização para ler o disco.

| Operação | Entrada / resultado |
|---|---|
| `catalog`, `open` | Inventário do repositório; tipo + ID → metadados, fonte e hashes |
| `autonomous` | Tipo, ID e revisão salva → pasta nova com o HTML ou pacote da compilação correspondente |
| `inspect`, `markdown`, `formula` | Parser e renderizadores passivos → intervalos, marcação segura ou diagnóstico; não compilam frontmatter |
| `draft`, `restore`, `snapshot*`, `discard` | Estado local versionado, independente da fonte canônica |
| `asset`, `convert`, `cancel` | Biblioteca publicada ou derivados privados; nenhum upload habilita uma rota arbitrária |
| `review`, `taxonomy` | Proposta → diff, avisos e ticket de uso único, válido por dois minutos |
| `apply` | Ticket e confirmação explícita → arquivos realmente gravados; sem operações Git |

`.studio-local/` fica fora do Git, de `public/` e de `dist/`. Separe cópias privadas de material destinado à publicação. Para liberar espaço, encerre os processos de prévia, examine as pastas individuais em `.studio-local/previews/` e remova apenas cópias dispensáveis. Não confunda com `drafts/`, `snapshots/` ou o diário de recuperação.

## Conflitos e recuperação

Cada proposta conserva a versão-base. Ao aplicar, o servidor confere os hashes, registra os bytes anteriores em `.studio-local/transaction.json`, prepara temporários exclusivos, verifica o destino novamente e substitui cada arquivo. Uma criação não sobrescreve um destino que surgiu no intervalo. Verifica o resultado antes de remover o diário. **Não é uma transação atomicamente visível entre vários arquivos.** Há uma janela entre checagem e substituição; não trabalhe simultaneamente no mesmo destino em dois editores.

Se o processo for interrompido, o diário impede outra aplicação canônica. Encerre o Studio, preserve uma cópia do diário e rode `npm run studio:recuperar -- --confirmar`. A recuperação compara cada arquivo com as versões previstas. Diante de uma terceira versão, para: preserve a edição externa e reconcilie os arquivos manualmente. Uma reversão não deve apagar o trabalho do autor. Diretórios vazios de destino podem permanecer depois de uma falha.

Nomes, extensões e destinos são restritos; links simbólicos, junctions e arquivos com múltiplos hard links não são destinos de aplicação. O Studio protege contra requisições indevidas do navegador, não contra programas maliciosos com os privilégios do usuário do sistema operacional.

## Prévia e execução

Editar, analisar e revisar não executa a página. A CLI de prévia exige `--confiavel`. Ela copia material para uma pasta privada, aplica a proposta **na cópia**, executa Astro e serve o resultado numa origem diferente. O iframe não tem acesso ao token do Studio. Isso protege o navegador, **não** cria uma sandbox para os imports ou frontmatter do Astro: ao compilar, o autor está executando código com seus privilégios. Só compile fonte conhecida. A API administrativa não aceita comandos de shell nem avalia módulos enviados para prévia.

## Como estender

Por exemplo, para inserir outro componente de medida: consulte seu `Props`, adicione uma entrada em `studio/blocks.mjs` com `component` e um serializador de propriedades, valide campos antes da inserção e teste com `scripts/studio-preview-test.mjs`. Siga o padrão de `Formula`, que valida antes de gerar, ou de `StatusGrid`, que insere dados JSON. Diferencie valores escapados de fonte executável explícita. Não copie o componente para o Studio; confira o resultado no build isolado. Um elemento único pode continuar em modo fonte.

## Letreiros e compatibilidade com iOS

O letreiro usa texto nativo e os tokens da Galeria: **STUDIO** e **−** brancos; **4** laranja `#ff8a00`; **0** ciano `#00d9ff`; **9** verde `#7cff00`; **6** violeta `#a95cff`. O verde é intencionalmente diferente do verde-limão do 2 da Galeria. O Studio e a home compartilham `src/styles/neon-installation.css`: Arial/Helvetica, peso 300, espaçamento .02em na palavra e .03em nos dígitos, e pares de trilhos atrás dos tubos. A ignição é finita, acionável pelo teclado e desligada com movimento reduzido.

Na home anterior o glifo era transparente, com contorno e uma pilha de sombras luminosas de até 38 px. No Studio a letra era preenchida, de peso 900, com brilho sobre a própria letra. O sintoma visto no iPhone era coerente com essa dependência da composição de texto e sombras; não se identificou um defeito específico do motor iOS. Agora a face tem preenchimento escuro opaco e filete nítido. Uma segunda silhueta recebe o halo; o desfoque nunca atinge o filete ou os trilhos. WebKit de desktop não substitui a conferência no aparelho.

## Exportação independente

O manifesto em `.studio-local/compiled/` identifica revisão, rota e diretório de build confiável. A operação autenticada só lê a saída dessa compilação; não aceita comandos, caminhos de origem ou destinos escolhidos pelo navegador. Cada pacote nasce em diretório novo e ignorado pelo Git. Não servir validações na origem administrativa. O passo a passo está no [guia de operação](README.md#gerar-página-autônoma).
