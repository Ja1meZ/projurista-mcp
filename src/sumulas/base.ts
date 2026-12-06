import { createHash } from "crypto";
import type { Acesso } from "../mcp/tipos-nucleo";
import type { BaseSumulas, CoberturaConjunto, RegistroSumula, TipoSumula, Tribunal } from "./tipos";
import { chaveForma } from "./normalizar";

export interface Base {
	versao: string;
	geradoEm: string;
	aviso: string;
	cobertura: Record<string, CoberturaConjunto>;
	todas: RegistroSumula[];
	/** Registros descartados na carga porque o hash do enunciado não fechou. */
	adulterados: string[];
	obter(tribunal: Tribunal, tipo: TipoSumula, numero: number): RegistroSumula | undefined;
	/** Súmulas cujo enunciado tem exatamente estas palavras (qualquer tribunal). */
	porChaveForma(chave: string): RegistroSumula[];
	/** Só em visão restrita (restringirBase): a súmula existe na base completa, mas fora do acesso dado. */
	bloqueada?(tribunal: Tribunal, tipo: TipoSumula, numero: number): boolean;
	/** Só em visão restrita: frase de orientação para o que está fora do acesso. */
	orientacao?: string;
}

export function rotuloConjunto(tribunal: Tribunal, tipo: TipoSumula): string {
	return `${tribunal}:${tipo === "vinculante" ? "SV" : "SUM"}`;
}

function sha256(texto: string): string {
	return createHash("sha256").update(texto.trim(), "utf8").digest("hex");
}

export function montarBase(bruta: BaseSumulas): Base {
	const porId = new Map<string, RegistroSumula>();
	const porForma = new Map<string, RegistroSumula[]>();
	const adulterados: string[] = [];
	const todas: RegistroSumula[] = [];
	for (const registro of bruta.sumulas) {
		if (sha256(registro.enunciado) !== registro.sha256_texto) {
			adulterados.push(registro.id);
			continue;
		}
		porId.set(registro.id, registro);
		todas.push(registro);
		const chave = chaveForma(registro.enunciado);
		const lista = porForma.get(chave);
		if (lista) lista.push(registro);
		else porForma.set(chave, [registro]);
	}
	return {
		versao: bruta.versao_base,
		geradoEm: bruta.gerado_em,
		aviso: bruta.aviso,
		cobertura: bruta.cobertura,
		todas,
		adulterados,
		obter: (tribunal, tipo, numero) => porId.get(`${rotuloConjunto(tribunal, tipo)}:${numero}`),
		porChaveForma: (chave) => porForma.get(chave) ?? [],
	};
}

const visoes = new WeakMap<Base, Map<string, Base>>();

/**
 * Visão da base só com os conjuntos permitidos ("STF:SV", "STJ:SUM"…). O que fica de fora some da
 * consulta, da busca e da conferência; `bloqueada` diz se o item pedido existe na base completa.
 * A visão é guardada por base e por chave do acesso.
 */
export function restringirBase(base: Base, acesso: Acesso): Base {
	const conjuntoDe = (r: RegistroSumula) => rotuloConjunto(r.tribunal, r.tipo);
	if (Object.keys(base.cobertura).every((c) => acesso.permite(c)) && base.todas.every((r) => acesso.permite(conjuntoDe(r)))) return base;
	let daBase = visoes.get(base);
	if (!daBase) visoes.set(base, (daBase = new Map<string, Base>()));
	let visao = daBase.get(acesso.chave);
	if (!visao) {
		const permitido = (r: RegistroSumula | undefined): RegistroSumula | undefined => (r && acesso.permite(conjuntoDe(r)) ? r : undefined);
		visao = {
			versao: base.versao,
			geradoEm: base.geradoEm,
			aviso: base.aviso,
			cobertura: Object.fromEntries(Object.entries(base.cobertura).filter(([conjunto]) => acesso.permite(conjunto))),
			todas: base.todas.filter((r) => permitido(r)),
			adulterados: base.adulterados,
			obter: (tribunal, tipo, numero) => permitido(base.obter(tribunal, tipo, numero)),
			porChaveForma: (chave) => base.porChaveForma(chave).filter((r) => permitido(r)),
			bloqueada: (tribunal, tipo, numero) => !acesso.permite(rotuloConjunto(tribunal, tipo)) && (base.obter(tribunal, tipo, numero) !== undefined || rotuloConjunto(tribunal, tipo) in base.cobertura),
			orientacao: acesso.orientacao,
		};
		daBase.set(acesso.chave, visao);
	}
	return visao;
}

/** "Súmula n. 7 do STJ", "Súmula Vinculante n. 10", "Súmula n. 130 do TJPE". */
export function nomeSumula(tribunal: Tribunal, tipo: TipoSumula, numero: number): string {
	return tipo === "vinculante" ? `Súmula Vinculante n. ${numero}` : `Súmula n. ${numero} do ${tribunal}`;
}

export function resumoCobertura(base: Base): string {
	const nomes: Record<string, string> = { "STF:SV": "Súmulas Vinculantes", "STF:SUM": "Súmulas do STF", "STJ:SUM": "Súmulas do STJ", "TJPE:SUM": "Súmulas do TJPE" };
	return Object.entries(base.cobertura)
		.map(([conjunto, c]) => `${nomes[conjunto] ?? conjunto} ${c.de} a ${c.ate}`)
		.join("; ");
}
