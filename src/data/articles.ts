export type Article = {
	id: string;
	type: "ARTIGO / REFERÊNCIA TÉCNICA";
	code: string;
	label: string;
	title: string;
	description: string;
	image: string;
	imageFit?: "contain" | "cover";
	path: string;
	publishedOn?: string;
	updatedOn?: string;
	schemaType?: "Article" | "TechArticle";
	areas: { label: string; tone: string }[];
	keywords: string[];
};

export const articles: Article[] = [
	{
		id: "construcao-espectral",
		type: "ARTIGO / REFERÊNCIA TÉCNICA",
		code: "FOURIER / SINAIS",
		label: "ARTIGO / MATEMÁTICA APLICADA",
		title: "Construção Espectral",
		description: "Uma carga curta parecia voltar de madrugada. A pergunta abriu caminho para Fourier, timbre, correntes no neutro e um artigo que se constrói harmônica por harmônica.",
		image: "/images/artigos/construcao-espectral/osciloscopio.webp",
		imageFit: "contain",
		path: "/artigos/construcao-espectral/",
		publishedOn: "2026-12-01",
		updatedOn: "2026-12-02",
		areas: [
			{ label: "MATEMÁTICA APLICADA", tone: "matematica-aplicada" },
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "ÁUDIO", tone: "audio" },
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
		],
		keywords: ["Fourier", "FFT", "DTSU666", "potência ativa", "harmônicas", "sinais", "aliasing", "timbre", "séries de Fourier"],
	},
	{
		id: "rtc-ds1307",
		type: "ARTIGO / REFERÊNCIA TÉCNICA",
		code: "RTC / DS1307",
		label: "ARTIGO / FUNDAMENTOS DE ELETRÔNICA",
		title: "RTC — UM RELÓGIO QUE NÃO ESQUECE",
		description: "Do DS1302 nos primeiros ensaios ao DS1307 integrado ao SolarView: uma introdução a cristais de 32,768 kHz, BCD, registradores, I²C e leitura de datasheets.",
		image: "/images/artigos/rtc-ds1307/hero.webp",
		path: "/artigos/rtc-ds1307/",
		publishedOn: "2026-10-27",
		areas: [
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["RTC", "Real Time Clock", "DS1307", "DS1307Z", "DS1302", "I2C", "BCD", "32.768 kHz", "Arduino Nano", "Arduino Mega", "ESP-07", "ESP8266", "SolarView", "RTClib", "datasheet", "registradores", "memória RAM"],
	},
	{
		id: "greenway-bms-rs485",
		type: "ARTIGO / REFERÊNCIA TÉCNICA",
		code: "RS485 / BMS",
		label: "ARTIGO / ENGENHARIA REVERSA PARCIAL",
		title: "ENTRE O GREENWAY E O BMS — MAPEAMENTO PARCIAL DE UM PROTOCOLO RS485",
		description: "Uma solicitação de garantia levou a um conversor USB-RS485 comum, a um sniffer passivo e ao mapeamento experimental de frames, checksum e comandos de uma bateria de motocicleta elétrica.",
		image: "/images/artigos/greenway-bms-rs485/capa.webp",
		path: "/artigos/greenway-bms-rs485/",
		publishedOn: "2026-09-29",
		areas: [
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "DIAGNÓSTICO", tone: "diagnostico" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["Greenway", "BMS", "RS485", "engenharia reversa", "protocolo binário", "sniffer", "SUM8", "little-endian", "bateria", "motocicleta elétrica", "diagnóstico", "checksum"],
	},
	{
		id: "sniffing-usb-wireshark",
		type: "ARTIGO / REFERÊNCIA TÉCNICA",
		code: "USB / HID",
		label: "ARTIGO / INVESTIGAÇÃO DE PROTOCOLO",
		title: "DO MOVIMENTO AOS BYTES — EXPLORANDO USB HID COM WIRESHARK",
		description: "Um experimento com Wireshark e USBPcap que transformou movimentos do mouse, teclas e modificadores em bytes observáveis — e mostrou quanto trabalho existe entre capturar e compreender.",
		image: "/images/artigos/sniffing-usb-wireshark/wireshark-usb-hid-cover.png",
		path: "/artigos/sniffing-usb-wireshark/",
		publishedOn: "2026-09-24",
		areas: [
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["Wireshark", "USBPcap", "USB", "HID", "sniffer", "engenharia reversa", "protocolos", "mouse", "teclado", "URB_INTERRUPT", "PCAPNG", "diagnóstico"],
	},
	{
		id: "sk1-project",
		type: "ARTIGO / REFERÊNCIA TÉCNICA",
		code: "SK1",
		label: "ARTIGO / EXPERIÊNCIA OPEN SOURCE",
		title: "sK1 Project",
		description: "Uma ferramenta que entrou no meu trabalho em 2020 e, anos depois, tornou-se também uma comunidade open source para a qual comecei a contribuir.",
		image: "/images/artigos/sk1-project/sk1-project-logo.png",
		path: "/artigos/sk1-project/",
		publishedOn: "2026-09-11",
		updatedOn: "2026-09-24",
		schemaType: "Article",
		areas: [
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["sK1", "sK1 Project", "open source", "software livre", "GitHub", "Python", "wxPython", "contribuição", "comunidade", "IA", "Codex", "ChatGPT", "desenho vetorial", "energia solar"],
	},
	{
		id: "ed100-hardware-rs485",
		type: "ARTIGO / REFERÊNCIA TÉCNICA",
		code: "ED100",
		label: "ARTIGO / REFERÊNCIA TÉCNICA",
		title: "ED100 — DO PRIMEIRO BLINK A UMA PLATAFORMA DE EXPERIMENTAÇÃO",
		description: "Exploração independente do hardware ED100: do mapeamento e primeiro firmware próprio aos testes com LEDs que abriram caminho para projetos posteriores.",
		image: "/images/artigos/ed100/ed100-hardware.jpg",
		path: "/artigos/ed100-hardware-rs485/",
		publishedOn: "2026-08-18",
		updatedOn: "2026-10-22",
		areas: [
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "AUTOMAÇÃO", tone: "automacao" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["ED100", "ESP32", "ESP32-WROOM-32E", "firmware", "blink", "LED", "UART", "bootloader", "RS485", "mapeamento de hardware", "reaproveitamento", "engenharia reversa", "experimentação"],
	},
	{
		id: "solarview-ubox",
		type: "ARTIGO / REFERÊNCIA TÉCNICA",
		code: "UBOX",
		label: "ARTIGO / REFERÊNCIA TÉCNICA",
		title: "SOLARVIEW UBOX — DO PRIMEIRO LED AO MODBUS",
		description: "Mapeamento independente e reaproveitamento experimental de um datalogger baseado em ESP-07/ESP8266, do primeiro firmware próprio às ferramentas Modbus.",
		image: "/images/artigos/ubox/ubox-exterior.jpg",
		path: "/artigos/solarview-ubox/",
		publishedOn: "2026-08-27",
		areas: [
			{ label: "ELETRÔNICA", tone: "eletronica" },
			{ label: "PROGRAMAÇÃO", tone: "programacao" },
			{ label: "AUTOMAÇÃO", tone: "automacao" },
			{ label: "EXPERIMENTAÇÃO", tone: "experimentacao" },
		],
		keywords: ["SolarView", "uBox", "AWC", "AWC03", "ESP8266", "ESP-07", "datalogger", "Arduino", "GPIO2", "RS485", "Modbus", "firmware", "engenharia reversa", "mapeamento de hardware", "reaproveitamento"],
	},
];
