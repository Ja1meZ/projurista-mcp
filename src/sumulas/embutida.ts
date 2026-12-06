import dados from "../../dados/sumulas.json";
import type { Ferramenta } from "../mcp/tipos";
import { Base, montarBase } from "./base";
import { FERRAMENTAS_SUMULAS_PURAS } from "./ferramentas";

let instancia: Base | null = null;

/** Base embutida, carregada e conferida no primeiro uso. */
export function baseSumulas(): Base {
	if (!instancia) instancia = montarBase(dados);
	return instancia;
}

/** As ferramentas do núcleo, já ligadas à base embutida (plugin e servidor avulso). */
export const FERRAMENTAS_SUMULAS_NUCLEO: Ferramenta[] = FERRAMENTAS_SUMULAS_PURAS.map((f) => ({
	...f,
	executar: (argumentos, contexto) => f.executar(argumentos, { ...contexto, baseSumulas: baseSumulas() }),
}));

const peloNome = (nome: string): Ferramenta => FERRAMENTAS_SUMULAS_NUCLEO.find((f) => f.name === nome)!;

export const obterSumula = peloNome("obter_sumula");
export const buscarSumulas = peloNome("buscar_sumulas");
export const verificarCitacoesSumulas = peloNome("verificar_citacoes_sumulas");
