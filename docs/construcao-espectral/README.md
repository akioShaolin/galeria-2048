# Construção Espectral — reprodução da análise

O artigo em `/artigos/construcao-espectral/` separa três coisas: gráficos derivados dos registros do DTSU666, a FFT histórica e uma nova execução da ferramenta `fft-csv`. Os laboratórios usam sinais sintéticos. Os registros originais, as datas de aquisição e o fator de escala não fazem parte da Galeria nem do repositório da ferramenta.

## Parâmetros da nova execução

Execute na [pasta FFT-CSV do Fourier Toolkit](https://github.com/akioShaolin/fourier-toolkit/tree/main/fft-csv) e substitua os nomes de entrada e saída por caminhos **fora da Galeria**, em uma pasta privada. Os nomes abaixo são apenas exemplos; os logs não acompanham este documento.

```powershell
py -3.13 fft_csv.py dia-util.csv --time-format datetime --col-t DataHora --col-x Pt --dayfirst --sep ';' --decimal ',' --dedup mean --resample 5s --method mean --max-gap 60s --window hann --detrend --min-period 40m --max-period 50m --out espectro-dia-util.csv
py -3.13 fft_csv.py fim-de-semana.csv --time-format datetime --col-t DataHora --col-x Pt --dayfirst --sep ';' --decimal ',' --dedup mean --resample 60s --method mean --max-gap 180s --window hann --detrend --min-period 40m --max-period 50m --out espectro-fim-de-semana.csv
```

| Registro | Amostras na grade | Pontos preenchidos | Bin de maior amplitude entre 40 e 50 min |
| --- | ---: | ---: | ---: |
| Dia útil | 17.435 | 143 | 44,03 min |
| Fim de semana | 3.768 | 3 | 45,40 min |

Não houve preenchimento com zeros. O resultado caiu no mesmo intervalo dos registros históricos da análise, sem exigir que as amplitudes dos dois procedimentos coincidam. Os tempos acima representam centros de bins, não estimativas de período com precisão de centésimos de minuto.

## Derivados para o visualizador

O script `scripts/build-spectral-chart-data.py` gera as séries que o visualizador lê. Passe a pasta `fourier-toolkit/fft-csv` da cópia local em `--tool` e os quatro arquivos privados nas opções de captura e de espectro histórico. O caminho da cópia não é fixo. `--night-start` usa o tempo decorrido do começo do recorte dentro da captura privada; no arquivo público o recorte volta a começar em zero. Use `--output` para gerar primeiro em uma pasta de revisão.

- Potência: média, mínimo e máximo por bloco de 1 min no dia útil, 2 min no fim de semana e 10 s no recorte noturno. A coordenada X é o início do bloco. Os valores recebem o mesmo fator privado e são arredondados a três casas decimais. Lacunas não são preenchidas nesses gráficos.
- Espectro: bins positivos até 1.100 µHz e amplitudes unilaterais relativas; não há coordenadas temporais nem traços completos da FFT. O histórico e o recálculo são camadas independentes, com a faixa de 40–50 minutos destacada.
- Corrente `Ia`: `--include-night-current` gera o CSV e o SVG da fase A no recorte noturno. O script verifica que `Pt` e `Ia` têm a mesma base de tempo e as mesmas coordenadas dos blocos de 10 s. `Ia` tem normalização própria, sem valores absolutos no derivado.
- Sem JavaScript, aparecem as seis imagens estáticas de referência.

A hipótese de ciclos de compressores orienta a investigação, mas o medidor não identifica a carga. O ensaio mais longo do MMW03 não entra nesta versão.

## Validação local

```powershell
npm run build
node --test scripts/construcao-espectral.test.mjs scripts/interactive-chart.test.mjs
py -3.13 -B -m unittest discover -s scripts -p test_svg_to_fourier.py -v
```

Na pasta da ferramenta, execute `py -3.13 -m unittest discover -s tests -v`. O exemplo distribuído no `fft-csv` é sintético e pode ser usado para testar a CLI sem os registros privados.

## Cópia autônoma para aprovação

Depois do build, execute `node scripts/export-construcao-espectral.mjs`. A cópia é gerada em `public/previews/construcao-espectral.html` e fica fora do Git. Abra o próprio arquivo no navegador: o CSS, a mídia, os módulos dos laboratórios e os dados sanitizados dos gráficos estão incorporados. Apenas a navegação por links externos requer conexão.

## Modelos didáticos

As curvas didáticas são sintéticas: a comparação quadrada/triangular usa a fundamental de cada forma como referência; a animação do neutro fixa as escalas e cruza as somas instantâneas com os valores RMS. O exemplo da ponte emprega uma resistência de entrada, uma queda fixa no par de diodos e um capacitor em paralelo a uma carga resistiva, em unidades normalizadas. Ele ilustra a janela de condução; não é um simulador de instalação ou de dimensionamento.

### Batimentos, amostragem e janelas

O laboratório de batimentos soma duas senoides sintéticas, inicialmente a 110 e 112 Hz na faixa original: o módulo do fator lento tem máximos a cada 0,5 s. A visualização usa duas janelas de tempo, uma para as senoides e outra para a soma e seu envelope. O áudio só toca por ação do leitor: são dois osciladores Web Audio contínuos, com ganho de 0,48 por voz, pico teórico de 0,96 a 100%, volume inicial de 75% em desktop e 60% no toque, com rampas nas transições. A mesma sessão dura até 60 s; frequência, volume e modo de escuta mudam os parâmetros sem reiniciar o prazo. A faixa mais audível, inicial em dispositivos cujo ponteiro principal é por toque e não tem hover, soma 330 Hz às duas notas. Os sliders, campos numéricos e curvas passam a mostrar as novas frequências (440 e 442 Hz no exemplo inicial), sem mudar a diferença nem o ritmo dos batimentos. É possível voltar às frequências originais pelo controle de escuta.

O painel de timbre usa a mesma saída exclusiva, mas mantém sua duração curta e ajusta parciais, ataque, decaimento e volume durante a nota. O controle inicia em 70%; um ganho fixo por forma de onda aproxima o pico de 0,95 antes do envelope e do volume. O limite usa o maior valor em 512 fases e uma margem calculada pela inclinação máxima entre amostras. Não há compressor, e as proporções entre as parciais permanecem intactas. A cópia web do vídeo dos captadores usa a trilha gravada com ganho fixo de +17 dB, sem compressor e sem recodificar a imagem. O exemplo de aliasagem usa cossenos de fase inicial zero; o de janelas usa amplitude unilateral corrigida pelo ganho coerente, não PSD.

No mesmo laboratório, o exemplo **Ciclos de 40 e 50 minutos** não tem áudio. Os períodos vão de 30 a 60 min e a janela de observação é de 400 min. O espectro ideal é analítico: só tem as linhas dos dois cossenos, sem linha na diferença; períodos iguais resultam numa única linha de amplitude dobrada. Os controles redesenham os gráficos sob demanda. A animação do neutro suspende fora da tela ou com a aba oculta, e os laboratórios param o áudio quando seu painel fecha, sai da tela ou perde a aba.

### O desenho do rodapé

O material editável (`galeria*.svg`, projeto sK1, equações e ZIP) pertence ao acervo privado. A Galeria incorpora só os coeficientes de `src/data/spectral-epicycles.json`. Para regenerá-los, use NumPy e `svgpathtools`:

```powershell
py -3.13 scripts/build-spectral-epicycles.py "PASTA PRIVADA COM O SVG DO LETREIRO" src/data/spectral-epicycles.json
```

O gerador lê o SVG composto e amostra aproximadamente por comprimento de arco, com 10.000 pontos por contorno. São 18 contornos fechados: 2 no sinal de menos, 2 no 2, 4 no 0, 4 no 4 e 6 no 8. A posição e a escala permanecem nas coordenadas compartilhadas do `viewBox`, com Y para baixo; a ordem zero de cada contorno é o seu deslocamento constante. A FFT é complexa e normalizada por N. Para cada `K`, entram todos os coeficientes entre `−K` e `+K`, inclusive os de magnitude nula. Ordenar por magnitude serviria para outra seleção, não para definir a ordem máxima.

Para `z[n] = x[n] + i·y[n]`, a convenção é `cₖ = (1/N) Σₙ z[n] exp(−i2πkn/N)`. A síntese usa `zK(t) = Σₖ cₖ exp(i2πkt)`, com `t` normalizado de 0 a 1 no percurso, não em segundos. Cada termo não constante tem raio `|cₖ|`, fase inicial `arg(cₖ)` e velocidade angular `2πk` por percurso. O sinal da ordem determina o sentido da rotação.

| Etapa | K | Coeficientes por contorno (com DC) | Peso da última ordem | Contornos visíveis |
| ---: | ---: | ---: | ---: | ---: |
| 01 | 1 | 3 | 100% | 5 |
| 02 | 2 | 5 | 20% | 5 |
| 03 | 2 | 5 | 65% | 5 |
| 04 | 3 | 7 | 45% | 5 |
| 05 | 4 | 9 | 75% | 6 |
| 06 | 7 | 15 | 75% | 9 |
| 07 | 16 | 33 | 100% | 14 |
| 08 | 120 | 241 | 100% | 18 |

O peso da última ordem vale para o par `−K` e `+K`; os demais termos entram com peso integral. A Galeria usa a mesma série nas oito etapas. Começa pela curva externa de cada caractere e introduz os vazados e os contornos duplos mais tarde. Cada contorno visível é fechado desde que aparece. Ao avançar, as curvas mudam de forma e as novas linhas entram por opacidade numa transição de 580 ms. Recolhimento e preferência por movimento reduzido desativam a transição. O navegador não analisa SVG nem roda a FFT do logotipo.

### Conversor por contorno usado na Galeria

A CLI genérica usa Python 3.13, NumPy 2.2.4 e `svgpathtools` 1.8.0 (versões testadas); Matplotlib é opcional. Passe um SVG com `viewBox` e formas convertidas em caminhos. O [exemplo geométrico](examples/contornos.svg) tem um círculo, uma elipse e um traço aberto, sem usar a marca da Galeria:

```powershell
py -3.13 -m pip install numpy "svgpathtools>=1.8.0"
py -3.13 scripts/svg-to-fourier.py docs/construcao-espectral/examples/contornos.svg coeficientes.json --points 10000 --max-order 120
py -3.13 scripts/svg-to-fourier.py docs/construcao-espectral/examples/contornos.svg coeficientes.json --max-order 20 --equations expressoes.txt --preview
```

O JSON guarda a versão do formato, o `viewBox`, orientação, escala global, translação global, ordem máxima e a lista de contornos com IDs, indicação de fechamento, número de amostras e coeficientes `[k, real, imaginário]`. Em contornos abertos, a série parametriza a ida e a volta para não criar um salto; o desenho usa só a ida. A CLI aceita transformações afins em atributos SVG, grupos e referências locais a caminhos ou grupos com `href` e `xlink:href`. Texto, formas primitivas, recortes, geometrias externas e sistemas de coordenadas de SVGs aninhados devem ser convertidos ou simplificados antes da exportação. É um analisador de caminhos, não um renderizador SVG completo.

O [Fourier Toolkit](https://github.com/akioShaolin/fourier-toolkit) reúne o FFT-CSV e o [SVG-to-Fourier](https://github.com/akioShaolin/fourier-toolkit/tree/main/svg-to-fourier), com documentação, exemplos sintéticos e testes próprios. A ferramenta publicada de SVG preserva a abordagem histórica de concatenar os contornos; o conversor acima é o da Galeria, que sintetiza cada contorno separadamente. O SVG da marca e as equações históricas ficam fora do repositório público das ferramentas.
