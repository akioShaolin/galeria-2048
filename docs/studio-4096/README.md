# Studio -4096 · bancada editorial

A Galeria é o acervo; o Studio é o lugar onde você prepara uma mudança e decide se ela vai para os arquivos. Ele roda na sua máquina. O visitante não baixa o editor, não acessa os rascunhos e não depende desse servidor.

## Começar

Na raiz de `akioShaolin/galeria-2048`, com Node 24 (mínimo declarado: 22.12) e as dependências de desenvolvimento:

```sh
npm ci
npm run studio
```

Abra **http://localhost:4096/**. Para o grafo, abra **http://localhost:4096/monster-hub/**. `127.0.0.1` também funciona. Se a porta estiver ocupada, encerre apenas a instância do Studio que você iniciou; não é preciso desligar a Galeria na porta 2048.

## Do rascunho à página

1. Em **Novo conteúdo**, escolha projeto, artigo ou caso de oficina e dê um ID estável. O número sugerido não renumera o acervo. Em um projeto, é possível marcar **Entrada futura**: a proposta altera o cadastro, mas não cria página nem link.
2. Abra **Cabeçalho, cartão e cadastro canônico**. Escolha a capa e as áreas, escreva a descrição e informe somente as datas que conhece. Projetos têm campos para códigos, subtítulo, estado, especificações e histórico; artigos mantêm autoria, citação, datas editoriais e JSON-LD. Oficina tem modalidade própria. Uma capa pendente pode vir da biblioteca de mídia.
3. Em uma página existente, parta do **Acervo**. Procure por nome, número, palavra-chave ou ID; combine tipo, área, situação e disponibilidade. O arquivo de origem continua na pasta habitual.
4. **Inserir bloco** usa o cursor. No início do arquivo, a bancada prefere o marcador de seções da página nova ou o fim do `main`. Se não houver uma posição segura, escolha-a na fonte. A paleta traz seções, Markdown, imagens, áudio, vídeo, links, tabelas, notas, equações, gráficos e modelos. Uma seção pode ter âncora permanente e rótulo independente da posição.
5. **Editar trechos visualmente** lista textos simples e blocos reconhecidos. Altere o texto, duplique, remova ou mova os blocos por botão, seletor de grupo ou arraste. O restante continua acessível em **Editor de código**: busca/substituição, realce, indentação, casamento de delimitadores, linhas, desfazer/refazer. O realce de Astro usa a gramática HTML; os diagnósticos de Astro usam o parser nativo.
6. Em **Tabela**, cole TSV de uma planilha ou abra o editor de linhas e colunas. No bloco Markdown, use também listas, citações, tabelas e código cercado. HTML bruto em Markdown é escapado. Para HTML/Astro intencional, use **Fonte personalizada**. Um iframe começa restrito; relaxar o sandbox é uma decisão do autor.
7. Em **Equação**, escreva LaTeX, escolha `inline`, `display` ou `linha única` e confira a prévia matemática. A página usa `Formula` com KaTeX; a presença de uma equação não atribui a área Matemática Aplicada.
8. Consulte **Rascunhos locais** para retomar o trabalho. O salvamento automático não toca em `src/` nem em `public/`. **Cópias locais e recuperação** guarda versões adicionais e permite restaurar, descartar ou reabrir do disco. Para resolver conflito, preserve a sua cópia e compare com a fonte atual; não reaplique às cegas.
9. Para ver o **resultado real**, salve o rascunho e revise o código e seus imports. Se confiar neles, execute, por exemplo, `npm run studio:preview -- projetos meu-projeto --confiavel`. O comando compila uma cópia privada e serve o resultado em `127.0.0.1:4196`. No editor, alterne entre página e cartão, ajuste a largura ou abra outra aba. Ao mudar a fonte, encerre a prévia com Ctrl+C e recompile. Não confunda com a Galeria de desenvolvimento na porta 2048.
10. **Revisão e validação** mostra avisos, caminhos e diff. Confira mídias e os valores que entrarão no Git. Marque a confirmação e aplique apenas quando estiver de acordo. Um conflito exige nova revisão. Depois execute `npm run build`. Commit e publicação são decisões separadas, fora da aplicação.

## Recursos técnicos

**Mídia.** Selecione um registro de destino antes de converter. O Studio aceita JPEG, PNG e WebP estáticos; ajusta orientação, recorte, rotação, escala, qualidade e transparência. A tarja se aplica aos pixels depois de orientar e recortar e antes de redimensionar. Confira a imagem resultante, a dimensão, o tamanho, a descrição e a legenda. O original selecionado permanece no seu computador; só a cópia preparada entra na revisão. SVGs existentes podem ser reutilizados como vetores. Não há upload público de SVG ou HTML arbitrário. A busca de usos de mídia identifica capas e referências literais, não todas as expressões dinâmicas.

**Dados.** O assistente monta uma configuração a partir de CSV simples, TSV ou array JSON. Escolha as colunas, o separador decimal, o rótulo, a unidade e a proveniência. Não há suavização nem interpolação automática. Para CSV com aspas, eixos temporais, referências, faixas, escala logarítmica, eixos independentes e outras configurações avançadas, edite o `ChartConfig` do [motor nativo](../interactive-charts/README.md). A prévia compilada usa esse mesmo motor.

**STL e GLB.** Importe um GLB binário autocontido ou escolha o STL, sua unidade e o destino. O resultado STL mantém eixos e proporções e registra escala, limites, número de triângulos e hash da entrada nos metadados do GLB. Um arquivo sem normal válida é recusado, não reparado silenciosamente. Câmera, âncoras e download podem ser ajustados nas propriedades do [ModelViewer3D](../3d-artifacts/README.md). Importação não autoriza publicar o original.

**Gerber/Excellon (opcional).** O restante do Studio funciona sem Python. Para habilitar o adaptador de PCB, na raiz:

```powershell
py -3.13 -m venv .studio-local/conversores
.studio-local/conversores/Scripts/python.exe -m pip install -r studio/converters/requirements.txt
```

No Linux/macOS crie o mesmo ambiente com `python3 -m venv` e use `.studio-local/conversores/bin/python -m pip ...`. No painel 3D escolha o ZIP, a espessura de visualização em mm e, se necessário, mapeie os nomes completos: `{"placa.gbr":"outline","furos.txt":"drill"}`. As funções aceitas aparecem no formulário. Confirme o formato implícito 2:4 apenas quando pertinente à exportação Fritzing. A simplificação, quando escolhida, é opção de apresentação com tolerância registrada no GLB; não é reparo de fabricação.

O parser Gerbonara interpreta as unidades e o programa da camada. O adaptador admite contornos fechados por segmentos/arcos, recortes internos, furação, cobre, aberturas de máscara e serigrafia superior/inferior. As duas faces usam o mesmo XY. Cores e alturas de camadas são ilustrativas. Não simula metalização, componentes, pasta, empilhamento interno nem painelização genérica. Não ignore uma camada desconhecida sem identificá-la. Abertura ambígua, contorno aberto, aviso geométrico ou resultado acima do limite interrompe o processo. Confira posição e escala contra os originais, nas duas faces. O Studio não é um verificador de fabricação.

**Áreas e glossário.** Cadastre uma nova área usando cor semântica já existente ou edite uma definição com revisão de diff. Não há anotação automática. Renomear uma área usada, remover entidades ou mudar URLs publicadas requer análise externa do impacto. No **Monster Hub Studio**, use *Atualizar conteúdos sem descartar a proposta* para atualizar os seletores; compartilhar tema nunca cria relações históricas.

## Gerar página autônoma

A prévia ajuda a editar; a página autônoma é uma cópia que outra pessoa pode abrir sem o Studio ou o repositório. No editor, salve o rascunho e confira seu código e imports. Compile no terminal (substitua o tipo e o ID):

```sh
npm run studio:preview -- projetos meu-projeto --confiavel --somente-build
```

Clique em **Gerar página autônoma**. Se o rascunho mudar, o botão exige nova compilação. O Studio mostra o caminho de uma pasta nova em `.studio-local/validacoes/`; não grava em `public/previews/`, não altera a página Astro e não publica nada. A compilação sem `--somente-build` também serve a prévia em 4196.

- **HTML único:** para documentos simples, com figuras incorporáveis e sem dependências de execução, abra ou envie apenas `index.html`.
- **Pasta autônoma:** para páginas com JS, folhas de estilo, fontes, vídeos ou dados, envie **a pasta inteira**. Na raiz dessa cópia, execute `python -m http.server 4197 --bind 127.0.0.1` e abra `http://127.0.0.1:4197/`. O índice abre a página; os componentes rodam em origem diferente da administração.

O exportador segue as referências locais reconhecidas no HTML, CSS e módulos. Não copia todo o acervo. Links de navegação podem levar ao site; serviços externos, incorporações remotas e caminhos montados dinamicamente em tempo de execução não têm garantia offline. Antes de compartilhar, teste as interações necessárias e revise o que aparece na cópia. A cópia representa **a compilação**, não alterações posteriores em componentes ou mídias.

## Cor dos rótulos de seção

Em **Cabeçalho, cartão e cadastro canônico**, o editor indica a origem da cor. Nas páginas que adotam o resolvedor, uma escolha explícita por rota prevalece; sem ela, vale a primeira área reconhecida na ordem do registro; sem área, vale **PROGRAMAÇÃO**. A cor é exibida com seu nome e origem, não apenas pela amostra. Nas demais páginas históricas, a indicação é **CSS próprio**: o editor não deduz a cor olhando para o primeiro cartão. A escolha explícita é editorial, em `src/data/section-accent.mjs`; não há seletor que reescreva páginas antigas.

## Leitura complementar

- [Arquitetura, segurança, transações e extensão](ARCHITECTURE.md)
- [Matriz de capacidades, verificações e próximos passos](STATUS.md)
- [Guia do Monster Hub Studio](../monster-hub/STUDIO.md)
