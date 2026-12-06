/**
 * Núcleos de consulta do Projurista MCP sem Obsidian e sem dados embutidos, para servidores que
 * carregam as bases por conta própria (os JSON de `dados/`) e as informam no contexto das ferramentas.
 */
export * as sumulas from "./sumulas/nucleo";
export * as precedentes from "./precedentes/nucleo";
export { ErroFerramenta } from "./mcp/tipos-nucleo";
export type { Acesso, AnotacoesFerramenta, ConteudoTexto, ContextoNucleo, EsquemaJson, FerramentaNucleo, ResultadoFerramenta } from "./mcp/tipos-nucleo";
