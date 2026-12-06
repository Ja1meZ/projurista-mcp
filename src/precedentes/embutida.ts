import dadosStf from "../../dados/precedentes-stf.json";
import dadosStj from "../../dados/precedentes-stj.json";
import type { Ferramenta } from "../mcp/tipos";
import { BasePrecedentes, montarBase } from "./base";
import { FERRAMENTAS_PRECEDENTES_PURAS } from "./ferramentas";
import type { BasePrecedentesBruta } from "./tipos";

let instancia: BasePrecedentes | null = null;

/** Bases embutidas (STJ e STF), carregadas e conferidas no primeiro uso. */
export function basePrecedentes(): BasePrecedentes {
	if (!instancia) instancia = montarBase(dadosStj as unknown as BasePrecedentesBruta, dadosStf as unknown as BasePrecedentesBruta);
	return instancia;
}

/** As ferramentas do núcleo, já ligadas às bases embutidas (plugin e servidor avulso). */
export const FERRAMENTAS_PRECEDENTES_NUCLEO: Ferramenta[] = FERRAMENTAS_PRECEDENTES_PURAS.map((f) => ({
	...f,
	executar: (argumentos, contexto) => f.executar(argumentos, { ...contexto, basePrecedentes: basePrecedentes() }),
}));

const peloNome = (nome: string): Ferramenta => FERRAMENTAS_PRECEDENTES_NUCLEO.find((f) => f.name === nome)!;

export const obterPrecedente = peloNome("obter_precedente");
export const buscarPrecedentes = peloNome("buscar_precedentes");
export const verificarCitacoesPrecedentes = peloNome("verificar_citacoes_precedentes");
