export type ProjectCategory = {
	label: string;
	tone: string;
};

export type ProjectStatus = {
	label: string;
	value: string;
	tone?: string;
};

export type ProjectTimelineEntry = {
	year: string;
	title: string;
	text: string;
};

export type ProjectSpecification = {
	name: string;
	value: string;
};

export type Project = {
	id: string;
	type: "PROJETO" | "EXPERIMENTO";
	number?: string;
	title: string;
	description: string;
	image: string;
	imageFit?: "contain" | "cover";
	path?: string;
	repository?: string;
	categories: ProjectCategory[];
	keywords: string[];
	page?: {
		code: string;
		subtitle: string;
		status: ProjectStatus[];
		timeline: ProjectTimelineEntry[];
		specifications: ProjectSpecification[];
	};
};

export const projects: Project[] = ([
	{
		id: "solisio", type: "PROJETO", number: "030", title: "SOLÍSIO",
		description: "Eu tinha o nome da cidade, mas precisava procurar suas coordenadas. Uma consulta de irradiação no Excel acabou virando um aplicativo de sol e vento para navegador e Android.",
		image: "/images/solisio/solisio.svg", imageFit: "contain",
		path: "/projetos/solisio/", repository: "https://github.com/akioShaolin/solisio/",
		categories: [{ label: "PROGRAMAÇÃO", tone: "programacao" }, { label: "MATEMÁTICA APLICADA", tone: "matematica-aplicada" }],
		keywords: ["Solisio", "Pesquisa Índice", "energia solar", "eólico", "Excel", "SunData", "irradiação", "município", "atlas", "Android"],
		page: {
			code: "SOLÍSIO", subtitle: "Potencial solar e eólico por município",
			status: [{ label: "PLANILHA REV00", value: "ABRIL DE 2022" }, { label: "PRÉ-LANÇAMENTO", value: "v0.1.0-alpha.3", tone: "programacao" }, { label: "PLATAFORMAS", value: "WEB / ANDROID" }],
			timeline: [], specifications: [],
		},
	},
	{
		id: "phase",
		type: "PROJETO",
		number: "029",
		title: "PHASOR CALCULATOR",
		description: "Dois inversores iguais em fases diferentes: quanto passa pelo neutro? A pergunta virou uma calculadora em Python para somar correntes e visualizar seus fasores.",
		image: "/images/phase/phasor-calculator-3.webp",
		imageFit: "contain",
		path: "/projetos/phase/",
		repository: "https://github.com/akioShaolin/phase",
		categories: [
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
			{ label: "MATEMÁTICA APLICADA", tone: "matematica-aplicada" },
		],
		keywords: ["Phasor Calc", "PhasorCalcApp", "Python", "Tkinter", "Matplotlib", "fasores", "corrente de neutro", "fator de potência", "sistema trifásico"],
		page: {
			code: "CORRENTES TRIFÁSICAS",
			subtitle: "Se eu ligar dois inversores iguais em fases diferentes e compartilhar o neutro entre eles, qual é a corrente no neutro?",
			status: [
				{ label: "VERSÃO PUBLICADA", value: "3.0.0", tone: "programacao" },
				{ label: "PLATAFORMA", value: "PYTHON 3.13 / DESKTOP" },
				{ label: "LICENÇA", value: "MIT" },
			],
			timeline: [],
			specifications: [],
		},
	},
	{
		id: "serial-saver",
		type: "PROJETO",
		number: "028",
		title: "SERIAL SAVER",
		description: "O tráfego corria no monitor serial e se perdia na hora de copiar. Um script em Python passou a guardar a saída do SolarView para eu poder reler os testes com calma.",
		image: "/images/serial-saver/capa.webp",
		imageFit: "contain",
		path: "/projetos/serial-saver/",
		repository: "https://github.com/akioShaolin/serial-saver",
		categories: [
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "DIAGNÓSTICO", tone: "diagnostico" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["SERIAL SAVER", "Python", "pySerial", "COM", "FT232", "USB-TTL", "SolarView uBox", "EEPROM", "RS485", "Modbus RTU", "DTSU666"],
		page: {
			code: "REGISTRO SERIAL",
			subtitle: "Eu conseguia ver a conversa dos inversores na tela. O difícil era guardar um trecho inteiro sem que ele escapasse na hora de copiar.",
			status: [
				{ label: "ESTADO", value: "REGISTRO HISTÓRICO", tone: "experimentacao" },
				{ label: "FERRAMENTA", value: "PYTHON / PYSERIAL" },
				{ label: "SAÍDA", value: "TEXTO UTF-8 SOB DEMANDA" },
			],
			timeline: [],
			specifications: [],
		},
	},
	{
		id: "tunel-rtu-tcp",
		type: "PROJETO",
		number: "027",
		title: "TÚNEL RTU SOBRE TCP",
		description: "Dois SolarView uBox reaproveitados levaram os pedidos de um ED100 até um inversor pela rede existente. Algumas leituras chegaram; responder a tempo era outra história.",
		image: "/images/tunel-rtu-tcp/capa.webp",
		path: "/projetos/tunel-rtu-tcp/",
		repository: "https://github.com/akioShaolin/tunel-rtu-tcp",
		categories: [
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "AUTOMAÇÃO", tone: "automacao" },
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["túnel RTU sobre TCP", "Modbus RTU", "RS485", "SolarView uBox", "ESP8266", "ED100", "WEG SIW500H"],
		page: {
			code: "TÚNEL RTU SOBRE TCP",
			subtitle: "Eu já tinha uma rede entre os dois pontos. Queria saber se ela podia poupar um cabo comprido sem que o datalogger e o inversor notassem a diferença.",
			status: [
				{ label: "ESTADO", value: "ARQUIVADO COMO EXPERIMENTO", tone: "experimentacao" },
				{ label: "PLATAFORMA", value: "DOIS SOLARVIEW UBOX" },
				{ label: "TRANSPORTE", value: "MODBUS RTU EM ENVELOPE TCP PRÓPRIO" },
			],
			timeline: [],
			specifications: [],
		},
	},
	{
		id: "curve-lab",
		type: "PROJETO",
		number: "026",
		title: "CURVE LAB",
		description: "Os logs de potência estavam cheios de detalhes, mas difíceis de ler. Um script em Python colocou as medições numa grade regular e abriu caminho para comparar tendências e extremos.",
		image: "/images/curve-lab/capa.webp",
		imageFit: "contain",
		path: "/projetos/curve-lab/",
		categories: [
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "AUTOMAÇÃO", tone: "automacao" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
			{ label: "MATEMÁTICA APLICADA", tone: "matematica-aplicada" },
		],
		keywords: ["CURVE LAB", "Python", "CSV", "JSON", "séries temporais", "interpolação", "média móvel", "potência", "Grid Export Lab"],
		page: {
			code: "SUAVIZAÇÃO DE SÉRIES TEMPORAIS",
			subtitle: "Eu já tinha os logs dos medidores. O difícil era enxergar, no meio de tantos pontos, como a potência mudava ao longo do dia.",
			status: [
				{ label: "ESTADO", value: "REGISTRO EXPERIMENTAL", tone: "experimentacao" },
				{ label: "FERRAMENTA", value: "PYTHON / CSV E JSON" },
				{ label: "USO", value: "PÓS-PROCESSAMENTO OFFLINE" },
			],
			timeline: [],
			specifications: [],
		},
	},
	{
		id: "lumen",
		type: "PROJETO",
		number: "025",
		title: "LÚMEN",
		description: "Queria afinar sem esperar um anúncio. A ideia virou um afinador Android offline e um jeito de enxergar as frequências por trás de uma nota.",
		image: "/images/lumen/icone-lumen.svg",
		imageFit: "contain",
		path: "/projetos/lumen/",
		categories: [
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "ÁUDIO", tone: "audio" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["Lúmen", "afinador cromático", "Android", "Kotlin", "Jetpack Compose", "DSP", "FFT", "afinador offline", "ressonância de bateria"],
		page: {
			code: "AFINADOR CROMÁTICO",
			subtitle: "Comecei querendo afinar uma corda sem esperar um anúncio. Depois quis ver o que mais o microfone ouvia além da nota na tela.",
			status: [
				{ label: "ESTADO", value: "EM DESENVOLVIMENTO", tone: "experimentacao" },
				{ label: "VERSÃO", value: "0.2.0 / DEBUG" },
				{ label: "PLATAFORMA", value: "ANDROID NATIVO" },
			],
			timeline: [
				{ year: "22/10/2026", title: "Do esboço à especificação", text: "O desenho no sK1 ajudou a colocar no papel o que eu queria enxergar ao afinar." },
				{ year: "27/10/2026", title: "O primeiro teste no celular", text: "A nota pulava, os textos mudavam a altura da tela e os picos do espectro desapareciam depressa." },
				{ year: "27/10/2026", title: "Versão 0.2.0", text: "Novo tratamento da leitura e do espectro, com verificações automatizadas e validação prática ainda em aberto." },
			],
			specifications: [
				{ name: "Referência de afinação", value: "Lá (A4) ajustável · 440 Hz por padrão" },
				{ name: "Captura", value: "Microfone do Android · PCM mono" },
				{ name: "Processamento", value: "Local · Kotlin / Jetpack Compose na interface Android" },
			],
		},
	},
	{
		id: "gateway-modbus",
		type: "PROJETO",
		number: "024",
		title: "GATEWAY MODBUS",
		description: "O uBox passou a ler DTSU666, MMW03 e URP6000 junto do equipamento. Pela rede, chegava a última leitura — e a pergunta de quanto tempo fazia que ela tinha sido atualizada.",
		image: "/images/modbus-gateway/capa-antena.webp",
		imageFit: "contain",
		path: "/projetos/gateway-modbus/",
		repository: "https://github.com/akioShaolin/gateway-modbus",
		categories: [
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "AUTOMAÇÃO", tone: "automacao" },
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["Gateway Modbus", "Modbus RTU", "Modbus TCP", "RS485", "SolarView uBox", "ESP8266", "leitura periódica", "CHINT DTSU666", "WEG MMW03", "PEXTRON URP6000", "Meter Smart Gateway"],
		page: {
			code: "GATEWAY MODBUS",
			subtitle: "Depois do túnel, virei a pergunta do avesso: por que mandar cada pedido pela rede se o aparelho do outro lado podia fazer a leitura por conta própria?",
			status: [
				{ label: "ESTADO", value: "REGISTRO EXPERIMENTAL", tone: "experimentacao" },
				{ label: "PLATAFORMA", value: "SOLARVIEW UBOX / ESP8266" },
				{ label: "FUNÇÃO", value: "COMANDOS E LEITURAS LOCAIS" },
			],
			timeline: [],
			specifications: [],
		},
	},
	{
		id: "scanner-modbus",
		type: "PROJETO",
		number: "023",
		title: "SCANNER MODBUS",
		description: "Um SolarView uBox reaproveitado virou ferramenta de diagnóstico Modbus: do WEG MMW03 na bancada ao medidor que ficou em silêncio.",
		image: "/images/scanner-modbus/capa-solarview.webp",
		path: "/projetos/scanner-modbus/",
		categories: [
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "AUTOMAÇÃO", tone: "automacao" },
			{ label: "DIAGNÓSTICO", tone: "diagnostico" },
		],
		keywords: ["scanner modbus", "Modbus RTU", "RS485", "ESP8266", "SolarView uBox", "WEG MMW03", "DOW1310L", "registradores", "WebSocket", "EEPROM", "CSV"],
		page: {
			code: "SCANNER MODBUS",
			subtitle: "Reaproveitei um datalogger SolarView uBox para investigar por que uma aplicação Modbus não respondia. O que começou com o MMW03 na bancada acabou tomando vários caminhos.",
			status: [
				{ label: "ESTADO", value: "REGISTRO EXPERIMENTAL", tone: "diagnostico" },
				{ label: "PLATAFORMA", value: "ESP8266 / SOLARVIEW UBOX" },
				{ label: "COMUNICAÇÃO", value: "MODBUS RTU / RS485" },
			],
			timeline: [
				{ year: "JAN. 2026", title: "A primeira interface", text: "O scanner já tinha um console no navegador e a opção de salvar as leituras em CSV." },
				{ year: "JAN. 2026", title: "A busca que voltou vazia", text: "O teste com a v2.0 no DOW1310L terminou sem resposta dos IDs consultados." },
				{ year: "MAR. 2026", title: "O MMW03, palavra por palavra", text: "As capturas da bancada mostram ensaios com resultados diferentes, entre eles uma série de leituras em pares que retornou dados." },
			],
			specifications: [],
		},
	},
	{
		id: "modbus-reader-writer",
		type: "PROJETO",
		number: "022",
		title: "MODBUS READER / WRITER",
		description: "Do primeiro readHreg() à leitura e à escrita de registradores no RS485: a etapa que transformou o uBox em bancada de estudos Modbus.",
		image: "/images/modbus-reader-writer/primeiro-teste.webp",
		path: "/projetos/modbus-reader-writer/",
		categories: [
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "AUTOMAÇÃO", tone: "automacao" },
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["Modbus RTU", "RS485", "ESP8266", "SolarView uBox", "CRC16", "FC03", "FC06", "leitor de registradores"],
		page: {
			code: "MODBUS RTU / CHECKPOINT",
			subtitle: "O objetivo era controlar a injeção de energia por horário. Antes disso, precisei sair do primeiro readHreg(), passar pelos bytes no barramento e chegar a um leitor Modbus no navegador.",
			status: [
				{ label: "STATUS", value: "● CHECKPOINT CONCLUÍDO", tone: "programacao" },
				{ label: "PERÍODO", value: "26/09/2025 — 09/03/2026" },
				{ label: "PLATAFORMA", value: "SOLARVIEW UBOX / ESP-07" },
			],
			timeline: [
				{ year: "26–30 SET 2025", title: "Da biblioteca ao quadro manual", text: "Busca por uma biblioteca para ESP8266, primeiro sketch com readHreg() e ensaios de FC03 montado byte a byte." },
				{ year: "OUT 2025", title: "Leituras e escritas em equipamentos reais", text: "Os rascunhos exploraram leitura em dois endereços, escrita FC06 e troca de direção no RS485." },
				{ year: "NOV 2025", title: "Ramificações", text: "Um rascunho esboçou uma fila e separou estados de erro e novas tentativas; outro voltou à leitura periódica com a escrita desativada." },
				{ year: "09 MAR 2026", title: "Leitor web genérico", text: "O endereço e a quantidade passaram a ser escolhidos no navegador. O mesmo pedido a dois medidores CHINT retornou valores diferentes." },
			],
			specifications: [
				{ name: "Barramento", value: "Modbus RTU / RS485 half-duplex" },
				{ name: "Depuração nos ensaios manuais", value: "SoftwareSerial separada da UART0" },
				{ name: "Funções ensaiadas", value: "FC03 / FC06" },
				{ name: "Interface do leitor", value: "HTTP local / WebSocket" },
			],
		},
	},
	{
		id: "wattimetro-wireless",
		type: "PROJETO",
		number: "021",
		title: "WATTÍMETRO WIRELESS",
		description: "Um TCC de 2020 que reuniu medição elétrica, placa de circuito impresso, ESP8266 e interface web em um protótipo acadêmico construído do zero.",
		image: "/images/wattimetro-wireless/capa-wattimetro-wireless.webp",
		path: "/projetos/wattimetro-wireless/",
		categories: [
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "AUTOMAÇÃO", tone: "automacao" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["Wattímetro Wireless", "TCC", "ESP8266", "NodeMCU", "ESP-12E", "CD4051", "LM358", "LM311", "ACS758", "SCT-013", "ZMPT101B", "SPIFFS", "EEPROM", "Gerber", "medição elétrica"],
		page: {
			code: "TCC / 2020",
			subtitle: "Da instrumentação analógica à interface web: um TCC construído durante a pandemia para medir, calcular e publicar grandezas elétricas em tempo real.",
			status: [
				{ label: "STATUS", value: "● CONCLUÍDO COMO PROJETO ACADÊMICO", tone: "eletronica" },
				{ label: "PERÍODO", value: "2020" },
				{ label: "FIRMWARE FINAL", value: "firmware_Watt_Wireless_1606" },
			],
			timeline: [
				{ year: "FEV 2020", title: "Da proposta à bancada", text: "O trabalho começou como Projeto Integrador e cresceu até se tornar o TCC, com os primeiros testes de sensores, transformador e condicionamento analógico." },
				{ year: "FEV–MAR", title: "Medição e validação", text: "Retificadores de precisão, ganho, filtragem e marcadores de passagem por zero foram prototipados e observados no osciloscópio." },
				{ year: "MAR", title: "A placa tomou forma", text: "O circuito foi desenhado no Fritzing, transferido para uma placa dupla face, corroído, furado e montado manualmente." },
				{ year: "ABR", title: "Dez comparadores e um impasse", text: "As dez unidades de LM311 compradas no mesmo lote se comportaram de forma inesperada; o trabalho continuou depois que um professor forneceu outro componente." },
				{ year: "MAI", title: "A interface saiu do código", text: "HTML, CSS e JavaScript migraram para SPIFFS, enquanto EEPROM, quatro canais analógicos e atualização assíncrona amadureciam." },
				{ year: "JUN", title: "Gabinete e firmware 1606", text: "A integração física foi concluída e a versão firmware_Watt_Wireless_1606 consolidou a entrega acadêmica." },
				{ year: "2020", title: "Apresentação do TCC", text: "O protótipo físico, a interface em tempo real e o processo de desenvolvimento encerraram o objetivo acadêmico daquele ciclo." },
			],
			specifications: [
				{ name: "Controlador", value: "NodeMCU / ESP8266 / ESP-12E" },
				{ name: "Aquisição", value: "4 canais analógicos via CD4051" },
				{ name: "Tensão interna", value: "Transformador 220/9 V" },
				{ name: "Corrente", value: "Família ACS758 e sensor externo SCT-013" },
				{ name: "Condicionamento", value: "LM358 / retificação de precisão / ganho / filtro" },
				{ name: "Interface", value: "HTTP local / SPIFFS / atualização assíncrona" },
			],
		},
	},
	{
		id: "horwin-qbd1-can",
		type: "PROJETO",
		number: "020",
		title: "QBD1 — QUANDO A MOTO PAROU DE FALAR",
		description: "Uma pane na Horwin QBD1 levou do alarme e da T-Box à rede CAN, aos testes cruzados e à troca da placa lógica do controlador.",
		image: "/images/horwin-qbd1-can/moto-na-oficina.webp",
		path: "/projetos/horwin-qbd1-can/",
		categories: [
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "DIAGNÓSTICO", tone: "diagnostico" },
			{ label: "REPARO", tone: "reparo" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["Horwin QBD1", "CAN", "CANalyst-II", "Lingbo", "T-Box", "BMS", "TJA1042", "TCAN1042V", "diagnóstico", "placa doadora", "Self-Learning Mode", "moto elétrica", "engenharia reversa"],
		page: {
			code: "QBD1 / CAN",
			subtitle: "Do maldito alarme e da T-Box aos testes CAN, à placa lógica doadora e ao Self-Learning Mode que devolveu a moto à operação.",
			status: [
				{ label: "STATUS", value: "● FUNCIONAL / INVESTIGAÇÃO ABERTA", tone: "diagnostico" },
				{ label: "REDE", value: "CAN / 250 KBIT/S / 29 BITS" },
				{ label: "RESULTADO", value: "COMUNICAÇÃO E TRAÇÃO RESTAURADAS" },
				{ label: "PENDÊNCIA", value: "HODÔMETRO ABSOLUTO" },
			],
			timeline: [
				{ year: "ORIGEM", title: "Economizar sem depender tanto do carro", text: "A QBD1 entrou na rotina como alternativa prática ao carro a combustão, aproveitando o contexto de energia elétrica e reduzindo custo e desgaste no deslocamento." },
				{ year: "ALARME", title: "A T-Box entrou na história", text: "O alarme excessivamente sensível, a retirada e a reconexão da T-Box antecederam comportamentos anormais, sem que essa sequência prove causalidade isolada." },
				{ year: "CAN", title: "A oficina virou laboratório", text: "CANalyst-II, CSVs, Listen-Only, Normal Mode, osciloscópio e comparação entre três motos transformaram a pane em investigação de comunicação." },
				{ year: "12 NOV 2026", title: "O defeito acompanhou o controlador", text: "Instalado na moto funcional de referência, o controlador original reproduziu a falha: 2.813 frames de outros módulos, mas nenhum C1 e nenhum A5." },
				{ year: "REPARO", title: "Uma placa lógica doadora", text: "A placa de controle e comunicação de outro Lingbo condenado por defeito diferente foi transplantada para o estágio de potência original." },
				{ year: "AJUSTE", title: "Self-Learning Mode", text: "O procedimento corrigiu o sentido de rotação e o comportamento de velocidade depois do transplante." },
				{ year: "ATUAL", title: "A moto voltou; a pesquisa continua", text: "TRIP e hodômetro voltaram a avançar, mas a leitura absoluta permanece em 100.018 km e a placa original aguarda diagnóstico eletrônico." },
			],
			specifications: [
				{ name: "Veículo", value: "Horwin QBD1" },
				{ name: "Controlador", value: "Lingbo LBMC072352GC5XC-M44 / LBC176.00G" },
				{ name: "Aquisição CAN", value: "CANalyst-II / USB-CAN Tool V9.11" },
				{ name: "Painel", value: "MCU KF32A1 / transceptor TJA1042" },
				{ name: "Placa de controle", value: "Transceptor marcado 1042V, compatível com a família TCAN1042V" },
				{ name: "Estado atual", value: "Operacional com placa doadora; placa original preservada" },
			],
		},
	},
	{
		id: "grid-export-lab",
		type: "PROJETO",
		number: "019",
		title: "GRID EXPORT LAB",
		description: "Um relé PEXTRON URP6000 e dois Solar View reaproveitados deram origem a uma malha experimental de monitoramento e limitação de exportação por RS485, rede e controle PI.",
		image: "/images/grid-export-lab/controle-exportacao-em-campo.webp",
		path: "/projetos/grid-export-lab/",
		categories: [
			{ label: "AUTOMAÇÃO", tone: "automacao" },
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["Grid Export Lab", "export limit", "limitação de exportação", "PEXTRON URP6000-5A", "Solar View", "ESP8266", "RS485", "Modbus RTU", "controle PI", "WEG SIW400G", "fotovoltaico", "InverterModbusLib"],
		page: {
			code: "GRID EXPORT LAB",
			subtitle: "Da leitura independente de um relé de proteção a uma malha distribuída de controle de geração — um experimento de campo que funcionou, falhou e deixou uma arquitetura nova como consequência.",
			status: [
				{ label: "STATUS", value: "● EM DESENVOLVIMENTO", tone: "automacao" },
				{ label: "CONTROLE DE GERAÇÃO", value: "INATIVO" },
				{ label: "ESTADO INSTALADO", value: "MONITORAMENTO DO RELÉ" },
				{ label: "PRÓXIMA FRENTE", value: "COMUNICAÇÃO NÃO BLOQUEANTE" },
			],
			timeline: [
				{ year: "ORIGEM", title: "O relé que operava em silêncio", text: "A necessidade inicial era perceber rapidamente a atuação do URP6000 e reunir medidas que estavam espalhadas entre plataformas diferentes." },
				{ year: "REDE", title: "RS485 atravessando a instalação", text: "Um Solar View reaproveitado levou a leitura do relé à rede; outro, próximo aos inversores, transformou comandos de rede em operações Modbus RTU." },
				{ year: "PC", title: "A primeira malha fechada", text: "Um programa em Python passou a ler, registrar, calcular e enviar limites. O controle proporcional evoluiu para uma forma PI." },
				{ year: "BORDA", title: "O controlador saiu do computador", text: "Leitura remota, controle PI, comandos aos inversores, diagnóstico web e estatísticas foram reunidos no ESP8266." },
				{ year: "CAMPO", title: "Dois inversores responderam", text: "Os dois SIW400G receberam limites e a geração respondeu ao setpoint durante períodos de teste." },
				{ year: "FALHA", title: "A comunicação deixou de se recuperar", text: "Os dois equipamentos podiam ficar offline no RTU; reiniciar o ESP restabelecia o barramento, sem revelar a causa definitiva." },
				{ year: "ATUAL", title: "Monitoramento preservado", text: "O RS485 dos inversores está desconectado. A instalação registra o URP6000, enquanto a revisão não bloqueante segue na InverterModbusLib." },
			],
			specifications: [
				{ name: "Medição", value: "PEXTRON URP6000-5A · Modbus RTU" },
				{ name: "Gateways", value: "Solar View reaproveitado · ESP8266 · RS485" },
				{ name: "Inversores controlados", value: "2 × WEG SIW400G T100 W0" },
				{ name: "Controle", value: "Proporcional → PI · Kp 0,25 · Ki 0,005" },
				{ name: "Transporte", value: "TCP próprio, Modbus TCP e Modbus RTU" },
				{ name: "Estado atual", value: "Controle desconectado · monitoramento ativo" },
			],
		},
	},
	{
		id: "rex-zmb",
		type: "PROJETO",
		number: "018",
		title: "rex & zmb",
		description: "Um Samsung recebido em 2012 atravessou reparos, transplantes e uma ressurreição: rex virou servidor e as peças guardadas voltaram à vida como zmb.",
		image: "/images/rex-zmb/2021-dois-notebooks.webp",
		path: "/projetos/rex-zmb/",
		categories: [
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "REPARO", tone: "reparo" },
			{ label: "DIAGNÓSTICO", tone: "diagnostico" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["rex", "zmb", "Samsung NP300E4A", "restauração", "notebook", "servidor doméstico", "Ubuntu Server", "Linux", "DDR3-1333", "9905428-155.A00LF", "M471B1G73QH0-YK0", "i7-2640M", "i3-2310M", "systemd", "ALSA", "reaproveitamento", "Navidrome", "Mumble", "Ollama", "caddy óptico"],
		page: {
			code: "rex & zmb",
			subtitle: "A história de um notebook recebido em 2012, reconstruído com um doador em 2021 e desdobrado em dois servidores durante a ressurreição de 2026.",
			status: [
				{ label: "STATUS", value: "● EM DESENVOLVIMENTO", tone: "experimentacao" },
				{ label: "ORIGEM", value: "2012" },
				{ label: "RESSURREIÇÃO", value: "2026" },
				{ label: "MÁQUINAS ATIVAS", value: "rex + zmb" },
			],
			timeline: [
				{ year: "2012", title: "O prêmio", text: "O Samsung NP300E4A-BD3BR chegou como prêmio escolar, ainda com Windows 7, Core i3-2310M, 2 GB de RAM e HDD de 320 GB." },
				{ year: "2015–2020", title: "Manutenção e upgrades", text: "Ventoinha, tela, memória, HDD e depois um SSD foram mantendo o notebook útil apesar do desgaste crescente." },
				{ year: "NOV 2021", title: "O transplante", text: "Um NP300E4A-BD2BR usado forneceu carcaça e componentes para reconstruir a máquina principal; as peças restantes foram guardadas." },
				{ year: "2022", title: "Bateria incompatível", text: "Uma bateria de tensão superior foi comprada para a família errada e não funcionou no conjunto." },
				{ year: "OUT 2026", title: "rex e zmb", text: "O notebook reconstruído recebeu o nome rex; a placa original e as peças guardadas voltaram a funcionar como zmb." },
				{ year: "28 OUT–03 NOV 2026", title: "Uma nova fase", text: "rex recebeu uma bateria; depois, fontes individuais e caddies tornaram o conjunto menos provisório. O HDD do Navidrome foi para dentro de rex, enquanto zmb ganhou Ollama e começou a assumir outro propósito." },
			],
			specifications: [
				{ name: "rex", value: "Core i7-2640M · 16 GB DDR3-1333 · SSD 480 GB · HDD em caddy" },
				{ name: "zmb", value: "Core i3-2310M · 6 GB · HDD 320 GB · caddy para expansão" },
				{ name: "Sistema", value: "Ubuntu Server LTS" },
				{ name: "Placa original", value: "PETRONAS-14(DC) · BA41-01666A" },
				{ name: "Uso", value: "Servidor doméstico, laboratório e novos experimentos" },
				{ name: "Energia", value: "Fontes individuais · rex com bateria instalada" },
			],
		},
	},
	{
		id: "sniffer-rs485",
		type: "PROJETO",
		number: "017",
		title: "RS485 SNIFFER",
		description: "Um datalogger SolarView reaproveitado para observar tráfego RS485: da serial a um console WebSocket acessível pelo celular.",
		image: "/images/sniffer-rs485/capa-conceitual.webp",
		path: "/projetos/sniffer-rs485/",
		categories: [
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "DIAGNÓSTICO", tone: "diagnostico" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["RS485 Sniffer", "ESP-07", "ESP8266", "SolarView", "uBox", "Modbus RTU", "sniffer", "engenharia reversa", "WebSocket", "SoftwareSerial", "serial_Saver", "tráfego serial", "hexadecimal", "diagnóstico"],
		page: {
			code: "RS485 SNIFFER",
			subtitle: "Uma necessidade de controle de potência fotovoltaica levou ao nível mais cru do Modbus: bytes, silêncio entre frames e uma ferramenta que evoluiu do monitor serial para o navegador.",
			status: [
				{ label: "STATUS", value: "● EM DESENVOLVIMENTO", tone: "programacao" },
				{ label: "INÍCIO", value: "29/09/2025" },
				{ label: "VERSÕES", value: "1.0 → 4.0" },
				{ label: "ETAPA ATIVA", value: "SEM EVOLUÇÃO PLANEJADA" },
			],
			timeline: [
				{ year: "29/09/2025", title: "A pergunta inicial", text: "Uma tarefa de controle fotovoltaico criou a necessidade de observar o que controlador e inversor diziam no barramento." },
				{ year: "1.0", title: "Bytes crus pela serial", text: "A UART principal recebeu o RS485 e uma SoftwareSerial levou a saída hexadecimal até o computador." },
				{ year: "2.0", title: "Tempo e registro", text: "Timestamp, debug mais rápido e a aproximação do silêncio de 3,5 caracteres prepararam as capturas para registro externo." },
				{ year: "3.0", title: "Console no navegador", text: "Wi-Fi, servidor HTTP e WebSocket retiraram do monitor serial a exclusividade sobre a visualização e o salvamento." },
				{ year: "4.0", title: "Configuração dinâmica", text: "Baud rate, paridade, stop bits e slave ID chegaram a uma interface web mais organizada." },
				{ year: "ATUAL", title: "Uma ferramenta que se ramificou", text: "Não há uma nova etapa planejada agora; o aprendizado e as capturas já deram origem a outros projetos." },
			],
			specifications: [
				{ name: "Hardware", value: "Datalogger SolarView / ESP-07" },
				{ name: "Barramento", value: "RS485 half-duplex" },
				{ name: "Protocolo observado", value: "Modbus RTU e tráfego serial bruto" },
				{ name: "Saída inicial", value: "SoftwareSerial / USB-TTL" },
				{ name: "Saída posterior", value: "Wi-Fi local / WebSocket" },
				{ name: "Licença", value: "MIT" },
			],
		},
	},
	{
		id: "esp07-jbd-bms-monitor",
		type: "PROJETO",
		number: "016",
		title: "ESP-07 JBD BMS MONITOR",
		description: "Um SolarView reaproveitado para ler um BMS JBD por RS485 e transformar os dados da bateria em um painel local no celular.",
		image: "/images/esp07-jbd-bms-monitor/capa-dashboard.webp",
		path: "/projetos/esp07-jbd-bms-monitor/",
		categories: [
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "DIAGNÓSTICO", tone: "diagnostico" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["ESP-07", "ESP8266", "SolarView", "uBox", "JBD", "SP24S004-K", "BMS", "RS485", "24S", "monitoramento", "diagnóstico", "Wi-Fi", "painel web", "bateria", "motocicleta elétrica"],
		page: {
			code: "ESP-07 / JBD BMS",
			subtitle: "Um SolarView reaproveitado virou uma janela portátil para o BMS: RS485 de um lado, Wi-Fi local e um painel de diagnóstico no celular do outro.",
			status: [
				{ label: "STATUS", value: "● CONCLUÍDO", tone: "eletronica" },
				{ label: "HARDWARE", value: "SOLARVIEW / ESP-07" },
				{ label: "BMS VALIDADO", value: "JBD SP24S004-K V1.3" },
				{ label: "OPERAÇÃO", value: "SOMENTE LEITURA" },
			],
			timeline: [
				{ year: "ORIGEM", title: "Um SolarView de volta à bancada", text: "O ESP-07 e a interface RS485 de uma unidade já reaproveitada receberam uma nova função." },
				{ year: "14/08/2026", title: "A primeira recuperação", text: "Antes de conhecer o JBTools, o monitor acompanhou uma bateria degradada em recuperação e os frames reais corrigiram as hipóteses iniciais sobre o protocolo." },
				{ year: "17/08/2026", title: "Carga observada pelo celular", text: "O painel local acompanhou tensão, corrente, SOC, células, temperaturas e proteções durante diferentes momentos da carga." },
				{ year: "DEPOIS", title: "Uma ideia levada adiante", text: "A experiência de tornar o BMS observável inspirou o DMS Portable Logger, criado depois para registrar a bateria em movimento." },
			],
			specifications: [
				{ name: "Controlador", value: "ESP-07 / ESP8266 · 4 MB · 3,3 V" },
				{ name: "Interface", value: "RS485 half-duplex" },
				{ name: "Comunicação", value: "9600 baud · 8N1" },
				{ name: "BMS", value: "JBD SP24S004-K V1.3 · 24S" },
				{ name: "Acesso", value: "AP local · 192.168.4.1" },
				{ name: "Política", value: "Monitoramento e diagnóstico read-only" },
			],
		},
	},
	{
		id: "carregador-supervisionado",
		type: "PROJETO",
		number: "015",
		title: "CARREGADOR V1",
		description: "Uma improvisação para recuperar o Monza virou ferramenta de bancada — e revelou, no uso, por que controlar corrente não basta.",
		image: "/images/carregador-supervisionado/prototipo-funcional.jpg",
		path: "/projetos/carregador-supervisionado/",
		categories: [
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
			{ label: "REPARO", tone: "reparo" },
		],
		keywords: ["carregador supervisionado", "controle de corrente", "LM324", "MOSFET", "resistor shunt", "bateria chumbo-ácido", "tuktuk", "CC", "CC/CV", "placa perfurada", "bancada", "Monza"],
		page: {
			code: "CARREGADOR V1",
			subtitle: "Do transformador improvisado no Monza a uma ferramenta de bancada útil — e ao incidente que revelou, fisicamente, tudo o que ainda faltava nela.",
			status: [
				{ label: "ESTADO", value: "● FUNCIONAL / SUPERVISIONADO", tone: "eletronica" },
				{ label: "VERSÃO VALIDADA", value: "V1 / PLACA PERFURADA" },
				{ label: "PRINCIPAL LIMITE", value: "SEM TÉRMINO AUTOMÁTICO" },
			],
			timeline: [
				{ year: "ORIGEM", title: "A bateria do Monza", text: "Transformador, diodo e lâmpada H4 formaram a primeira solução para recuperar a bateria e continuar os testes de ignição." },
				{ year: "06–07/2026", title: "V1 funcional", text: "O mesmo transformador ganhou controle analógico de corrente com LM324, MOSFET e resistor shunt." },
				{ year: "TUKTUK", title: "Cinco baterias", text: "Cinco ramos com resistores de 1,2 Ω ajudaram a distribuir a corrente antes do barramento comum." },
				{ year: "USO", title: "Ferramenta de bancada", text: "Além do tuktuk, a V1 foi reutilizada em duas baterias de moto e adiou a compra de um carregador comercial." },
				{ year: "LIMITE", title: "O pack de lítio", text: "Um pack sem BMS foi destruído depois de permanecer conectado durante a noite, expondo a ausência de término e supervisão de tensão." },
				{ year: "DEPOIS", title: "2.0 e 3.0", text: "Dois esquemáticos exploraram arquiteturas mais completas, mas permaneceram como conceito não testado e estudo incompleto." },
			],
			specifications: [
				{ name: "Função validada", value: "Controle analógico de corrente" },
				{ name: "Montagem", value: "Placa perfurada" },
				{ name: "Amplificador operacional", value: "LM324" },
				{ name: "Elemento de potência", value: "MOSFET com dissipador" },
				{ name: "Corrente máxima observada", value: "Aproximadamente 0,93 A" },
				{ name: "Operação", value: "Somente sob supervisão" },
			],
		},
	},
	{
		id: "monza-ignicao-emergencial",
		type: "EXPERIMENTO",
		number: "014",
		title: "TESTADOR DE IGNIÇÃO",
		description: "Uma tentativa real de improvisar a ignição com 555 e MOSFET que não moveu o carro, mas ajudou a isolar um pickup aberto.",
		image: "/images/monza-ignicao-emergencial/capa-hero.png",
		path: "/projetos/monza-ignicao-emergencial/",
		categories: [
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "DIAGNÓSTICO", tone: "diagnostico" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
			{ label: "REPARO", tone: "reparo" },
		],
		keywords: ["Monza", "ignição eletrônica", "NE555", "IRFZ44N", "bobina impulsora", "pickup", "distribuidor", "Bosch 9 220 087 006", "diagnóstico automotivo", "reparo automotivo", "oscilador", "centelha"],
		page: {
			code: "MONZA / IGNIÇÃO",
			subtitle: "Uma tentativa real de improvisar a ignição com 555 e MOSFET que não colocou o carro em funcionamento, mas ajudou a isolar um pickup aberto.",
			status: [
				{ label: "ESTADO ATUAL", value: "● REPARADO", tone: "reparo" },
				{ label: "VEÍCULO", value: "MONZA SL/E 1988/1989 · 1.8 GASOLINA" },
				{ label: "RESULTADO", value: "EXPERIMENTO ENCERRADO / CAUSA CONFIRMADA" },
			],
			timeline: [
				{ year: "ORIGEM", title: "Depois da lavagem", text: "A limpeza do motor e a troca do conector do distribuidor antecederam a falha que deixou o carro sem centelha." },
				{ year: "DIAGNÓSTICO", title: "Alimentação sem ignição", text: "A bateria e a alimentação da bobina foram verificadas, mas não havia centelha durante a partida." },
				{ year: "EXPERIMENTO", title: "555, MOSFET e bobina", text: "Um oscilador ajustável gerou frequência e centelha em bancada, mas não conseguiu assumir a função da ignição do motor." },
				{ year: "MUDANÇA", title: "Simular o pickup", text: "A investigação passou da bobina para a tentativa de reproduzir o sinal que acionava o módulo original." },
				{ year: "CONFIRMAÇÃO", title: "Pickup aberto", text: "A bobina impulsora apresentou resistência infinita; sua substituição confirmou a causa e devolveu o carro ao funcionamento." },
			],
			specifications: [
				{ name: "Veículo", value: "Chevrolet Monza SL/E 1988/1989" },
				{ name: "Motor", value: "1.8 · gasolina" },
				{ name: "Módulo identificado", value: "Bosch 9 220 087 006" },
				{ name: "Circuito experimental", value: "NE555 + IRFZ44N" },
				{ name: "Falha confirmada", value: "Bobina impulsora / pickup aberto" },
				{ name: "Imobilização", value: "Aproximadamente 10 dias" },
			],
		},
	},
	{
		id: "tr-serial-proxy",
		type: "PROJETO",
		number: "013",
		title: "tr_serialProxy",
		description: "Um proxy serial transparente que registra e retransmite os bytes entre um software e um equipamento, observando somente as portas COM necessárias.",
		image: "/images/tr-serial-proxy/serial-proxy-concept.png",
		path: "/projetos/tr-serial-proxy/",
		categories: [
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "DIAGNÓSTICO", tone: "diagnostico" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["tr_serialProxy", "proxy serial", "bridge serial", "logger bidirecional", "Python", "pySerial", "com0com", "porta COM", "RS485", "USB-TTL", "JSONL", "engenharia reversa", "diagnóstico"],
		page: {
			code: "tr_serialProxy",
			subtitle: "Do Wireshark a uma ferramenta menor: um proxy serial transparente para registrar e retransmitir somente o tráfego das portas COM escolhidas.",
			status: [
				{ label: "STATUS", value: "● EM DESENVOLVIMENTO", tone: "programacao" },
				{ label: "VERSÃO", value: "0.1.0" },
				{ label: "PLATAFORMA", value: "WINDOWS / PYTHON 3.10+" },
				{ label: "NÚCLEO", value: "PYTHON / PYSERIAL" },
			],
			timeline: [],
			specifications: [
				{ name: "Função", value: "Proxy serial bidirecional" },
				{ name: "Logs", value: "Texto / JSONL reversível" },
				{ name: "Portas", value: "COM virtual + COM física" },
				{ name: "Par virtual validado", value: "COM13 ↔ COM14" },
			],
		},
	},
	{
		id: "vital-registro",
		type: "PROJETO",
		number: "012",
		title: "VITALREGISTRO",
		description: "Do primeiro ponto no celular aos gráficos com dois eixos: como o uso diário mudou um aplicativo Android em Python, Kivy e SQLite.",
		image: "/images/vital-registro/apresentacao.png",
		path: "/projetos/vital-registro/",
		categories: [
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: [
			"VitalRegistro",
			"Android",
			"Python",
			"Kivy",
			"SQLite",
			"pressão arterial",
			"pulso",
			"peso",
			"glicemia",
			"CSV",
			"UUID",
			"importação",
			"Buildozer",
			"python-for-android",
			"Google Colab",
			"Storage Access Framework",
			"build reproduzível",
			"open source",
			"saturação de oxigênio",
			"gráficos com dois eixos"
		],
		page: {
			"code": "VITALREGISTRO",
			"subtitle": "Comprei um aparelho de pressão e fiquei com uma pergunta: onde guardar as medições? Comecei com um formulário. Na quarta versão, eu já queria escolher quais curvas ver juntas.",
			"status": [
				{
					"label": "STATUS",
					"value": "● EM DESENVOLVIMENTO",
					"tone": "programacao"
				},
				{
					"label": "VERSÃO ATUAL",
					"value": "v0.4.0 / DEBUG"
				},
				{
					"label": "PLATAFORMA",
					"value": "ANDROID / ARM64-V8A"
				},
				{
					"label": "LICENÇA",
					"value": "MIT"
				}
			],
			"timeline": [
				{
					"year": "ORIGEM",
					"title": "Onde guardar as medições?",
					"text": "A compra de um aparelho de pressão criou uma necessidade simples: registrar medições com data, horário e observações."
				},
				{
					"year": "30/09/2026",
					"title": "Um ponto no celular",
					"text": "Primeiro teste no Galaxy M55: o registro continuou lá depois de reabrir o aplicativo."
				},
				{
					"year": "01/10/2026",
					"title": "v0.1.0 · Primeiro APK publicado",
					"text": "Pressão, pulso e peso no mesmo registro, com histórico, gráficos e exportação CSV."
				},
				{
					"year": "06/10/2026",
					"title": "v0.2.0 · Cada medição no seu horário",
					"text": "Formulários independentes, glicemia e importação com prévia no formato CSV 2."
				},
				{
					"year": "09/12/2026",
					"title": "v0.3.0 · Um intervalo à escolha",
					"text": "Pressão e pulso juntos em dois eixos, seleção da medição completa e período personalizado."
				},
				{
					"year": "15/12/2026",
					"title": "v0.4.0 · Quais curvas eu quero ver?",
					"text": "Saturação, pulso de duas fontes, gráficos configuráveis, filtros de glicemia e CSV 3."
				}
			],
			"specifications": [
				{
					"name": "Aplicação",
					"value": "Python / Kivy 2.3.1"
				},
				{
					"name": "Persistência",
					"value": "SQLite local · esquema 3"
				},
				{
					"name": "Medições",
					"value": "Pressão, pulso, peso, glicemia e saturação"
				},
				{
					"name": "Gráficos",
					"value": "Até duas grandezas, com eixos independentes"
				},
				{
					"name": "Períodos",
					"value": "7 dias · 30 dias · todos · personalizado"
				},
				{
					"name": "Dados portáteis",
					"value": "Exporta CSV 3 · importa CSV 2 e 3"
				},
				{
					"name": "Artefato",
					"value": "DEBUG · ARM64-V8A"
				}
			]
		},
	},
	{
		id: "6ear",
		type: "PROJETO",
		number: "011",
		title: "6ear",
		description: "Um problema de engrenagens em duas fresadoras virou uma experiência com Python — do Tkinter ao Android, passando por combinatória, threads e Buildozer.",
		image: "/images/6ear/marca-6ear.svg",
		path: "/projetos/6ear/",
		categories: [
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["6ear", "GearSix", "Python", "Tkinter", "Kivy", "Android", "Buildozer", "python-for-android", "engrenagens", "fresadora", "Sanches Blanes", "Victória", "análise combinatória", "permutations", "threads", "Clock.schedule_once", "PyInstaller", "Google Colab"],
		page: {
			code: "6ear",
			subtitle: "Um problema real de oficina que começou com combinações de engrenagens e terminou como aplicativo para Windows e Android.",
			status: [
				{ label: "STATUS", value: "● FUNCIONAL / HISTÓRICO", tone: "programacao" },
				{ label: "ORIGEM", value: "MAIO DE 2025 / CURSO DE MECÂNICA" },
				{ label: "PLATAFORMAS", value: "WINDOWS / ANDROID" },
				{ label: "LICENÇA", value: "MIT" },
			],
			timeline: [
				{ year: "06/05/2025", title: "A pergunta inicial", text: "Uma dúvida de análise combinatória sobre doze tipos de engrenagens deu início ao programa." },
				{ year: "07/05/2025", title: "Desktop e mobile", text: "A implementação em Tkinter já resolvia relações, enquanto começava a discussão sobre levar a ferramenta para o celular." },
				{ year: "12/05/2025", title: "O desafio do APK", text: "Buildozer, python-for-android e a toolchain Android exigiram várias tentativas até a compilação prática no Google Colab." },
				{ year: "13/05/2025", title: "Versão 2.0 e threads", text: "Estoque físico, permutações e processamento em uma worker passaram a aproximar o resultado da oficina sem congelar a interface." },
				{ year: "14/05/2025", title: "Interface Kivy amadurecida", text: "A navegação, os controles de toque e a apresentação tabular consolidaram a versão mobile preservada." },
				{ year: "2026", title: "Recuperação do acervo", text: "Quatro variantes históricas foram reunidas e publicadas sem inventar um histórico Git para o desenvolvimento original." },
			],
			specifications: [
				{ name: "Linguagem", value: "Python" },
				{ name: "Desktop", value: "Tkinter / PyInstaller" },
				{ name: "Mobile", value: "Kivy" },
				{ name: "Android build", value: "Buildozer / python-for-android" },
				{ name: "Cálculo", value: "1, 2 ou 3 pares de engrenagens" },
				{ name: "Máquinas", value: "Sanches Blanes / Victória" },
				{ name: "Critério", value: "Relação alvo + tolerância" },
				{ name: "Processamento mobile", value: "Worker thread + Kivy Clock" },
				{ name: "Licença", value: "MIT" },
			],
		},
	},
	{
		id: "bridge-ttl-rs485",
		type: "PROJETO",
		number: "010",
		title: "BRIDGE TTL/RS485",
		description: "Bridge binária desenvolvida sobre uma placa ED100 reaproveitada para interligar UART TTL e RS485 e apoiar diagnóstico de bancada.",
		image: "/images/bridge-ttl-rs485/esp-rs485-bridge-hardware.webp",
		path: "/projetos/bridge-ttl-rs485/",
		categories: [
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "AUTOMAÇÃO", tone: "automacao" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["Bridge TTL/RS485", "ESP RS485 Bridge", "ED100", "ESP32", "ST485E", "UART", "RS485", "sniffer", "JBD", "BMS", "diagnóstico"],
		page: {
			code: "BRIDGE TTL/RS485",
			subtitle: "Uma aplicação binária transparente entre UART TTL e RS485, construída e validada sobre o hardware reaproveitado de uma unidade ED100.",
			status: [
				{ label: "STATUS", value: "● EM TESTE", tone: "programacao" },
				{ label: "PLATAFORMA", value: "ED100 / ESP32-WROOM-32E" },
				{ label: "INTERFACES", value: "UART0 TTL / UART2 RS485" },
				{ label: "VALIDAÇÃO", value: "BMS JBD / 9600 8N1" },
			],
			timeline: [],
			specifications: [],
		},
	},
	{
		id: "modbus-rtu-slave-sim",
		type: "PROJETO",
		number: "009",
		title: "MODBUS RTU SLAVE SIMULATOR",
		description: "Simulador Modbus RTU no uBox 2.0, com registradores configuráveis pelo navegador, persistência e atraso de resposta para testar clientes e timeouts.",
		image: "/images/modbus-rtu-slave-sim/capa-ubox-2.webp",
		path: "/projetos/modbus-rtu-slave-sim/",
		categories: [
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "AUTOMAÇÃO", tone: "automacao" },
			{ label: "ELETRÔNICA", tone: "eletronica" },
		],
		keywords: ["Modbus RTU Slave Simulator", "Modbus RTU", "slave", "simulador", "uBox 2.0", "ESP-07", "ESP8266", "RS485", "InverterModbusLib", "FC03", "FC04", "FC06", "FC10", "Holding Register", "Input Register", "timeout", "EEPROM", "CRC32", "Arduino IDE"],
		page: {
			code: "MODBUS RTU SLAVE SIM",
			subtitle: "Um mapa Modbus controlável no uBox 2.0 para desenvolver clientes, conferir interpretações e provocar condições de erro sem depender de um inversor real.",
			status: [
				{ label: "STATUS", value: "● EM TESTE", tone: "programacao" },
				{ label: "HARDWARE", value: "UBOX 2.0 / ESP-07" },
				{ label: "FIRMWARE ATUAL", value: "1.0.1" },
				{ label: "LICENÇA", value: "MIT" },
			],
			timeline: [
				{ year: "ORIGEM", title: "Teste sem inversor", text: "A necessidade de validar clientes e mapas Modbus motivou um slave configurável com valores conhecidos." },
				{ year: "EVOLUÇÃO", title: "AP próprio", text: "A configuração por WiFiManager e rede externa foi substituída por um ponto de acesso local direto, mais simples para a bancada." },
				{ year: "BANCADA", title: "Leitura, exceção e escrita", text: "Sete cenários demonstraram FC03, FC04, FC10, exceção por endereço ausente e confirmação dos valores por releitura." },
				{ year: "ATUAL", title: "Firmware 1.0.1", text: "O código público acrescenta diagnóstico; as capturas preservadas documentam a interface da etapa 1.0.0." },
			],
			specifications: [
				{ name: "Plataforma", value: "uBox 2.0 / ESP-07 (ESP8266)" },
				{ name: "Protocolo", value: "Modbus RTU slave" },
				{ name: "Mapa", value: "Até 50 registradores de 16 bits" },
				{ name: "Funções", value: "FC03 · FC04 · FC06 · FC10" },
				{ name: "Configuração", value: "AP local + interface web" },
				{ name: "Persistência", value: "EEPROM emulada + CRC32" },
				{ name: "Desenvolvimento", value: "Arduino IDE" },
				{ name: "Rede local", value: "ESP07-Modbus-Sim · 192.168.4.1" },
			],
		},
	},
	{
		id: "controle-iluminacao-bancada",
		type: "PROJETO",
		number: "008",
		title: "CONTROLE DE ILUMINAÇÃO DA BANCADA",
		description: "O Infinity Light de 2023 retomado como um sistema PWM útil, conectado e melhor documentado para a bancada.",
		image: "/images/controle-iluminacao-bancada/bancada-pronta.webp",
		path: "/projetos/controle-iluminacao-bancada/",
		categories: [
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "AUTOMAÇÃO", tone: "automacao" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["Infinity Light", "iluminação de bancada", "ESP8266", "NodeMCU", "PWM", "MOSFET", "IRFZ44N", "fita de LED", "WebSocket", "Wi-Fi Manager", "mDNS", "EEPROM", "curva gamma", "placa ilhada", "Fritzing", "12 V"],
		page: {
			code: "INFINITY LIGHT",
			subtitle: "Um projeto de iluminação pensado para o quarto, interrompido por falta de planejamento e retomado três anos depois como uma ferramenta real de bancada.",
			status: [
				{ label: "STATUS", value: "● EM DESENVOLVIMENTO", tone: "programacao" },
				{ label: "ORIGEM", value: "2023 / INFINITY LIGHT" },
				{ label: "RETOMADA", value: "2026 / BANCADA" },
				{ label: "DRIVER", value: "REVISÃO 2.0 DOCUMENTADA" },
			],
			timeline: [
				{ year: "2023", title: "Infinity Light", text: "A ideia de iluminar o quarto combinava fitas de LED, ESP8266, PWM e controle pelo celular." },
				{ year: "2023", title: "Primeira execução", text: "Cerca de 13 metros de fita funcionaram, mas a instalação com fontes e fiação expostas não era segura nem definitiva." },
				{ year: "2023", title: "Documentação interrompida", text: "Testes, placa e planejamento avançaram, mas a execução era mais natural do que transformar o processo em um registro consistente." },
				{ year: "2026", title: "Do quarto à bancada", text: "O escopo mudou para uma iluminação PWM útil na bancada construída com materiais reaproveitados." },
				{ year: "2026", title: "Revisão do driver", text: "Medições levaram ao ajuste dos pull-ups, à troca do regulador linear por buck, à simplificação do circuito e à substituição de um IRFZ44N danificado." },
				{ year: "AGORA", title: "Controle unificado", text: "Interface web, WebSocket e automações experimentais compartilham comandos SET:0 a SET:100." },
			],
			specifications: [
				{ name: "Controlador", value: "ESP8266 / NodeMCU" },
				{ name: "Potência", value: "Driver de MOSFET / IRFZ44N" },
				{ name: "Iluminação", value: "Fita de LED 12 V" },
				{ name: "PWM", value: "D2 / GPIO4 · 14 bits · 1 kHz" },
				{ name: "Correção de brilho", value: "Gamma 2,2" },
				{ name: "Interface", value: "Web + WebSocket" },
				{ name: "Comando lógico", value: "SET:0 a SET:100" },
				{ name: "Estado", value: "Último percentual em EEPROM" },
			],
		},
	},
	{
		id: "gtr-01",
		type: "PROJETO",
		number: "001",
		title: "GUITARRA",
		description: "Instrumentos, elétrica, modificações e restauração.",
		image: "/images/gtr-01/guitarra-estado-atual.webp",
		path: "/projetos/gtr-01/",
		categories: [
			{ label: "LUTHIERIA", tone: "luthieria" },
			{ label: "ÁUDIO", tone: "audio" },
			{ label: "ELETRÔNICA", tone: "eletronica" },
		],
		keywords: ["guitarra", "captadores", "humbucker", "mini humbucker", "single coil", "bambu", "blindagem", "JFET", "ponte", "luthieria elétrica"],
		page: {
			code: "GTR-01",
			subtitle: "Uma guitarra em constante reconstrução. Um projeto que começou muito antes de existir um lugar para documentá-lo.",
			status: [
				{ label: "STATUS", value: "● EM DESENVOLVIMENTO", tone: "luthieria" },
				{ label: "INÍCIO", value: "DÉCADA DE 2010" },
				{ label: "ÚLTIMA ATUALIZAÇÃO", value: "2026" },
			],
			timeline: [
				{
					year: "—",
					title: "Antes da Galeria",
					text: "A guitarra já carregava uma história de anos, passando por uso, modificações e períodos parada. Esta página começa como uma tentativa de reconstruir e documentar essa trajetória.",
				},
				{
					year: "2026",
					title: "Retomando o projeto",
					text: "Desmontagem, limpeza e avaliação geral do instrumento. A partir daqui, as alterações deixam de existir apenas como lembranças e começam a ser registradas.",
				},
				{
					year: "2026",
					title: "Nova configuração elétrica",
					text: "Revisão completa da elétrica, substituição de componentes, blindagem e experimentação com diferentes configurações de captadores e controles.",
				},
				{
					year: "2026",
					title: "Peças e acabamento",
					text: "Quatro peças de bambu foram cortadas para formar duas molduras finais e instaladas em caráter experimental; colagem em pares, parafusos, correção do buraco no corpo e acabamentos finais continuam pendentes.",
				},
				{
					year: "AGORA",
					title: "Eletrônica ativa",
					text: "Desenvolvimento e experimentação com pré-amplificadores JFET, buscando novas possibilidades sonoras sem abandonar a personalidade do instrumento.",
				},
			],
			specifications: [
				{ name: "Captador do braço", value: "Mini humbucker / dual rail" },
				{ name: "Captador da ponte", value: "Humbucker" },
				{ name: "Potenciômetros", value: "500 kΩ" },
				{ name: "Tone", value: "3,3 nF" },
				{ name: "Controles", value: "Volumes independentes" },
				{ name: "Pré-amplificador", value: "Em desenvolvimento" },
			],
		},
	},
	{
		id: "555-discreto",
		type: "PROJETO",
		number: "002",
		title: "555 DISCRETO",
		description: "Um temporizador 555 reconstruído com transistores e resistores para estudar o circuito por dentro.",
		image: "/images/555-discreto/placa-montada.jpg",
		path: "/projetos/555-discreto/",
		categories: [
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["555 discreto", "NE555", "timer", "temporizador", "transistores", "eletrônica analógica", "Fritzing", "PCB", "circuito discreto", "Three Fives", "Eric Schlaepfer"],
		page: {
			code: "555 DISCRETO",
			subtitle: "Uma tentativa de reconstruir o temporizador 555 em escala visível para entender a roda por dentro — inclusive onde ela deixou de girar.",
			status: [
				{ label: "STATUS", value: "● EM RECUPERAÇÃO", tone: "experimentacao" },
				{ label: "INÍCIO", value: "2020" },
				{ label: "RESULTADO", value: "REV. 1 EM DIAGNÓSTICO" },
			],
			timeline: [
				{ year: "22/02/2020", title: "Inspiração física", text: "O Three Fives mostrou como os blocos internos e os oito sinais do 555 poderiam se tornar um objeto didático em escala visível." },
				{ year: "2020", title: "Redesenho", text: "O circuito de referência foi refeito no Fritzing e organizado como uma placa didática de componentes PTH." },
				{ year: "2020", title: "Fabricação", text: "Dez placas foram fabricadas no exterior depois que o orçamento nacional se mostrou incompatível com o caráter de protótipo do projeto." },
				{ year: "MONTAGEM", title: "Estrutura em escala", text: "Bornes banana e pernas impressas em 3D aproximaram visualmente a placa de um circuito integrado de oito pinos." },
				{ year: "TESTE", title: "Um pulso e travamento", text: "Na configuração astável, o circuito produziu um único acionamento próximo ao intervalo RC esperado e depois permaneceu travado." },
				{ year: "RECUPERAÇÃO", title: "Diagnóstico por blocos", text: "A Rev. 1 será preservada e investigada por blocos antes da migração para KiCad ou de qualquer nova fabricação." },
			],
			specifications: [
				{ name: "Arquitetura", value: "555 com componentes discretos" },
				{ name: "Montagem", value: "Transistores e resistores PTH" },
				{ name: "Placa", value: "75 × 100 mm" },
				{ name: "Conexões", value: "Bornes banana fêmea" },
				{ name: "Projeto eletrônico", value: "Fritzing" },
				{ name: "Lote fabricado", value: "10 PCBs" },
			],
		},
	},
	{
		id: "dms-portable-logger",
		type: "PROJETO",
		number: "006",
		title: "DMS PORTABLE LOGGER",
		description: "Dois ED100 transformando dados reais de uma bateria DMS em diagnóstico, ajustes e ensaios comparáveis.",
		image: "/images/dms-portable-logger/prototipo-instalado.png",
		path: "/projetos/dms-portable-logger/",
		categories: [
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "AUTOMAÇÃO", tone: "automacao" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["DMS Portable Logger", "DMS", "ED100", "ESP32", "JBD", "BMS", "RS485", "UART", "gateway", "logger", "DMS-Link", "LittleFS", "DMSLOG2", "RTC", "read-only", "diagnóstico de bateria", "SOC", "telemetria", "motocicleta elétrica"],
		page: {
			code: "DMS PORTABLE LOGGER",
			subtitle: "Logger portátil com dois ED100 para registrar um BMS JBD em movimento, manter o painel original e transformar dados de campo em diagnóstico e ajustes de bateria.",
			status: [
				{ label: "STATUS", value: "● EM DESENVOLVIMENTO", tone: "programacao" },
				{ label: "FIRMWARE DOCUMENTADO", value: "v0.1.0 PRE-RELEASE" },
				{ label: "CORREÇÕES", value: "UNRELEASED / REVALIDAÇÃO PENDENTE" },
			],
			timeline: [
				{ year: "20/08/2026", title: "Estrutura inicial", text: "A arquitetura com dois ED100, os barramentos separados e o formato de registro começou a ser organizada." },
				{ year: "21/08/2026", title: "Validação estacionária", text: "BMS, DMS-Link, resposta ao painel e gravação foram verificados com a motocicleta parada." },
				{ year: "21/08/2026", title: "v0.1.0 pre-release", text: "A primeira versão documentada do firmware foi publicada para preservar o estado testado." },
				{ year: "TESTE DE CAMPO", title: "Percurso de aproximadamente 60 km", text: "O ensaio chegou a 0% de carga e revelou perda prolongada de comunicação com o BMS, reinicialização do Master e uma inconsistência na listagem dos logs." },
				{ year: "PÓS-TESTE", title: "Recuperação e consolidação", text: "Treze DMSLOG2 válidos foram recuperados do LittleFS e os segmentos Master e Slave foram correlacionados." },
				{ year: "24–25/09/2026", title: "Ensaios após os ajustes", text: "Com capacidade configurada em 48 Ah e limite Sport de 72 A, dois conjuntos de dados chegaram a 0% e 0 Ah sem nova ocorrência de CellUV_P." },
				{ year: "UNRELEASED", title: "Correções implementadas", text: "Listagem, exclusão, rotação e política de cache foram corrigidas no código; a revalidação física em bancada permanece pendente." },
			],
			specifications: [
				{ name: "Controladores", value: "2 × ED100 / ESP32-WROOM-32E" },
				{ name: "BMS e painel", value: "RS485 · 9600 baud · 8N1" },
				{ name: "DMS-Link", value: "UART · 230400 baud" },
				{ name: "Armazenamento", value: "LittleFS · DMSLOG2" },
				{ name: "Relógio", value: "PCF8563" },
				{ name: "Política", value: "Somente leitura no BMS" },
			],
		},
	},
	{
		id: "pd-01",
		type: "PROJETO",
		number: "004",
		title: "MINI FUZZ DO BERTOLA",
		description: "Meu primeiro pedal: um fuzz em placa universal, funcional na eletrônica e inacabado na mecânica.",
		image: "/images/pd-01/montagem-fechada.jpg",
		path: "/projetos/pd-01/",
		categories: [
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "ÁUDIO", tone: "audio" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["fuzz", "pedal", "guitarra", "baixo", "áudio analógico", "transistor", "Darlington", "C945", "placa universal", "GTR-01", "Bertola", "Darta Effects"],
		page: {
			code: "PD-01",
			subtitle: "Meu primeiro pedal: um fuzz construído em placa universal, modificado com os componentes que eu tinha e testado na guitarra e no baixo.",
			status: [
				{ label: "CIRCUITO", value: "● FUNCIONAL", tone: "audio" },
				{ label: "DESIGN NO FRITZING", value: "DOCUMENTADO" },
				{ label: "USO EM SHOW", value: "REALIZADO / 21.06.2024" },
				{ label: "ESQUEMÁTICO FINAL", value: "PENDENTE" },
			],
			timeline: [
				{ year: "2024", title: "Construção do PD-01", text: "O circuito foi redesenhado no Fritzing e montado em placa universal com os componentes disponíveis, provavelmente por volta de março." },
				{ year: "2024", title: "Testes na GTR-01", text: "A eletrônica funcional foi registrada em uso com a guitarra." },
				{ year: "2024", title: "Testes no baixo", text: "O fuzz também foi testado no instrumento que motivou parte da experiência." },
				{ year: "21/06/2024", title: "Show em Guaíra", text: "O PD-01 foi usado no baixo durante uma apresentação real da banda." },
				{ year: "FUTURO", title: "Completar a documentação", text: "Localizar ou reconstruir com segurança o esquemático correspondente exatamente à versão montada." },
			],
			specifications: [
				{ name: "Circuito-base", value: "Mini Fuzz do Bertola" },
				{ name: "Transistores", value: "2 × C945 em Darlington" },
				{ name: "Diodo", value: "1N4148" },
				{ name: "Capacitores de sinal", value: "220 nF na entrada e na saída" },
				{ name: "Controles", value: "Volume e ganho" },
				{ name: "Montagem", value: "Placa universal" },
				{ name: "Alimentação", value: "Bateria de 9 V" },
			],
		},
	},
	{
		id: "pd-02",
		type: "PROJETO",
		number: "005",
		title: "AMPLIFICADOR JFET",
		description: "Um pré-amplificador simples que mudou a forma como eu ouvia minha guitarra e despertou novas perguntas sobre amplificação.",
		image: "/images/pd-02/montagem-completa.jpg",
		path: "/projetos/pd-02/",
		categories: [
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "ÁUDIO", tone: "audio" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["PD-02", "JFET", "BF245C", "pré-amplificador", "amplificador", "guitarra", "baixo", "áudio", "eletrônica analógica", "common source", "fonte comum", "clipping", "hard clipping", "soft clipping", "distorção", "9 V", "placa universal", "Professor Bairros"],
		page: {
			code: "PD-02",
			subtitle: "Um pré-amplificador simples com JFET que transformou o som da minha guitarra e abriu meus ouvidos para outra forma de amplificação.",
			status: [
				{ label: "CIRCUITO", value: "● FUNCIONAL", tone: "audio" },
				{ label: "MONTAGEM EM PLACA", value: "CONCLUÍDA" },
				{ label: "GABINETE", value: "NÃO DESENVOLVIDO" },
				{ label: "DOCUMENTAÇÃO", value: "HISTÓRICA" },
			],
			timeline: [
				{ year: "ORIGEM", title: "Circuito do Professor Bairros", text: "Um estágio JFET simples de 9 V se tornou o ponto de partida para a montagem." },
				{ year: "MONTAGEM", title: "Placa universal", text: "O circuito funcional foi transferido para uma placa perfurada com potenciômetro, jacks e bateria externos." },
				{ year: "GUITARRA", title: "Uma resposta marcante", text: "O som limpo e a transição para a distorção despertaram interesse por JFETs, válvulas e clipping." },
				{ year: "BAIXO", title: "Outra resposta", text: "O resultado mais quadrado e desagradável levantou hipóteses sobre nível de entrada, polarização e headroom." },
				{ year: "ESTADO ATUAL", title: "Funcional, sem gabinete", text: "O circuito cumpriu sua função nos testes domésticos, mas nunca recebeu case definitivo nem foi usado em show." },
			],
			specifications: [
				{ name: "Topologia", value: "JFET em fonte comum" },
				{ name: "Transistor de referência", value: "BF245C" },
				{ name: "Alimentação", value: "9 V" },
				{ name: "RD / RS / RG", value: "1 kΩ / 220 Ω / 120 kΩ" },
				{ name: "C1 / C2", value: "10 µF / 10 µF" },
				{ name: "Construção", value: "Placa universal sem gabinete" },
			],
		},
	},
	{
		id: "inverter-modbus-lib",
		type: "PROJETO",
		number: "007",
		title: "INVERTER MODBUS LIB",
		description: "Uma camada comum para ler e controlar inversores fotovoltaicos via Modbus RTU.",
		image: "/images/inverter-modbus-lib-arquitetura.png",
		path: "/projetos/inverter-modbus-lib/",
		categories: [
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "AUTOMAÇÃO", tone: "automacao" },
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["InverterModbusLib", "Modbus", "Modbus RTU", "RS485", "Arduino", "C++", "ESP8266", "ESP32", "inversor", "inversor fotovoltaico", "energia solar", "export limit", "generation scheduling", "geração programada", "controle de geração", "potência ativa", "setPowerLimit", "setPowerLimitPercent", "map", "descriptor", "feature", "handler", "monitoramento", "controle"],
		page: {
			code: "INVERTER MODBUS LIB",
			subtitle: "Uma biblioteca Arduino/C++ criada para organizar mapas Modbus, padronizar leituras e preparar aplicações de controle de geração com múltiplos inversores.",
			status: [
				{ label: "STATUS", value: "● ALPHA / EM DESENVOLVIMENTO", tone: "programacao" },
				{ label: "PLATAFORMA ATUAL", value: "ESP8266" },
				{ label: "BRANCH ATIVA", value: "refactor/nonblocking-modbus" },
			],
			timeline: [
				{ year: "ORIGEM", title: "Mapas específicos", text: "Leituras e comandos eram adaptados novamente a cada fabricante, modelo e mapa Modbus." },
				{ year: "BIBLIOTECA", title: "API comum", text: "Maps, descriptors e features passaram a concentrar as diferenças dos equipamentos." },
				{ year: "AGORA", title: "Barramento não bloqueante", text: "A branch ativa reorganiza as transações para vários inversores compartilharem um barramento sem paralisar o loop principal." },
				{ year: "OBJETIVO", title: "Controle coordenado", text: "A abstração deve servir como base para geração programada e export limit multi-inversor." },
			],
			specifications: [
				{ name: "Linguagem", value: "Arduino / C++" },
				{ name: "Protocolo", value: "Modbus RTU sobre RS485" },
				{ name: "Plataforma validada", value: "ESP8266" },
				{ name: "ESP32", value: "Compatibilidade planejada" },
				{ name: "Arquitetura atual", value: "Não bloqueante por barramento" },
				{ name: "Licença", value: "BSD 3-Clause" },
			],
		},
	},
	{
		id: "optimus-sun",
		type: "PROJETO",
		number: "003",
		title: "OPTIMUS SUN",
		description: "Suíte para pesquisar equipamentos, calcular arranjos e comparar combinações entre módulos e inversores fotovoltaicos.",
		image: "/images/optimus-sun/identidade.png",
		path: "/projetos/optimus-sun/",
		categories: [
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "AUTOMAÇÃO", tone: "automacao" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["Optimus Sun", "fotovoltaico", "energia solar", "inversor", "módulo fotovoltaico", "dimensionamento", "Excel", "VBA", "Python"],
		page: {
			code: "OPTIMUS SUN",
			subtitle: "Uma ferramenta criada para transformar o dimensionamento entre módulos e inversores fotovoltaicos em um processo mais rápido, reproduzível e fácil de consultar.",
			status: [
				{ label: "STATUS", value: "● EM DESENVOLVIMENTO", tone: "programacao" },
				{ label: "INÍCIO", value: "2022" },
				{ label: "VERSÃO ATUAL", value: "v2.6.0" },
			],
			timeline: [
				{ year: "2022", title: "Excel", text: "Primeira versão criada para agilizar verificações recorrentes entre módulos e inversores." },
				{ year: "POSTERIORMENTE", title: "VBA", text: "Automações foram adicionadas conforme a necessidade de repetir e organizar os cálculos aumentou." },
				{ year: "DEPOIS", title: "Python", text: "Novas formas de organizar e executar os cálculos passaram a ser experimentadas em Python." },
				{ year: "v2.5.0", title: "Motor reutilizável e matriz", text: "O cálculo de compatibilidade ganhou um motor reutilizável, e a comparação de várias combinações passou a ter um aplicativo próprio." },
				{ year: "11 SET 2026", title: "Versão 2.6.0", text: "A suíte passou a reunir pesquisa avançada, cadastros unificados e uma interface revisada nos três aplicativos para Windows." },
			],
			specifications: [],
		},
	},
] satisfies Project[]).sort((first, second) => Number(second.number ?? 0) - Number(first.number ?? 0));

export function getProject(id: string): Project | undefined {
	return projects.find((project) => project.id === id);
}
