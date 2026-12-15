# Studio -4096: capacidades e limites

| Recurso | O que conferir |
| --- | --- |
| Acervo, rascunhos e revisão | Projetos, artigos e oficina usam cadastros reais. Salvar rascunho, revisar o diff e aplicar aos arquivos são operações distintas. Publicar continua sendo uma ação externa. |
| Editor visual e código | O modo visual atua nos blocos reconhecidos e mantém o restante da fonte. Expressões Astro e componentes específicos podem exigir edição em código. |
| Prévia e cópia autônoma | Compilação Astro confiável, fora da API. HTML único quando possível; pasta HTTP para componentes interativos. Caminhos construídos em tempo de execução precisam de conferência no navegador. |
| Gráficos, fórmulas e modelos | A prévia usa os componentes da Galeria. A bancada não substitui todas as opções disponíveis diretamente no código. |
| Conversões | Revise tarjas, transparência, orientação, escala e faces da placa. O modelo de Gerber é uma apresentação; não é verificação de fabricação. |
| Letreiros | Estrutura, foco, animação reduzida e responsividade têm testes locais. WebKit para desktop, mesmo em viewport estreito, não substitui a avaliação visual no Safari de um iPhone. |

## Matriz de cobertura

| Situação | Escopo |
| --- | --- |
| Implementado e testado | Criar, salvar, reabrir, revisar e aplicar registros dos três tipos em ambiente isolado. Proteger alterações concorrentes, preservar a revisão anterior e bloquear exportações desatualizadas. Gerar HTML simples e pacote com dependências. Conferir os dois letreiros, as três cores históricas e o lightbox do Serial Saver em Chromium e WebKit. |
| Implementado, com testes parciais | Mover blocos, editar tabelas, administrar áreas e glossário, usar cópias locais e preparar anexos. Os testes de conversão e de componentes não cobrem todas as combinações desses controles. A leitura do acervo não equivale a editar e recompilar cada página histórica. |
| Suporte parcial | O modo visual reconhece estruturas específicas. Componentes personalizados, opções avançadas de gráficos, lógica JavaScript e propriedades complexas podem exigir código. O pacote segue referências estáticas, não todas as URLs geradas em execução. A conversão de placas cobre um subconjunto documentado de Gerber/Excellon. |
| Não suportado | Edição visual universal de Astro, execução isolada de código não confiável, certificação de fabricação, edição simultânea com mesclagem automática e publicação por um botão. |
| Depende do ambiente | A conferência final no Safari requer um dispositivo iOS. Placas exigem o ambiente Python opcional. As prévias requerem dependências de desenvolvimento e uma compilação autorizada no terminal. |

## Como repetir as verificações

- `npm run test:studio`: rascunhos, revisão, proteção de arquivos, API local, recursos de validação e regras da função de custo.
- `npm run build`: gera as rotas públicas. `node --experimental-strip-types scripts/studio-preview-test.mjs` compila três páginas de teste separadamente.
- `node --experimental-strip-types scripts/studio-browser.mjs`: fluxo de edição, teclado, cor do rótulo ao selecionar uma área, botão de exportação antes e depois de uma compilação simulada, responsividade e aplicação de diff numa cópia de teste.
- Após o build, `node --experimental-strip-types scripts/studio-sign-browser.mjs`: Chromium e WebKit, quatro larguras, cores das três páginas históricas e abertura do lightbox na cópia do Serial Saver. Aceita o nome de um único motor como argumento. Requer navegador instalado; o WebKit de testes pode ser instalado com `npx playwright-core install webkit`.
