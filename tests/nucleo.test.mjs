import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sumulas, precedentes } from "../dist/nucleo.mjs";

const ler = (arquivo) => JSON.parse(readFileSync(new URL(`../dados/${arquivo}`, import.meta.url), "utf8"));
const fonte = readFileSync(new URL("../dist/nucleo.mjs", import.meta.url), "utf8");

const baseSumulas = sumulas.montarBase(ler("sumulas.json"));
const brutaStj = ler("precedentes-stj.json");
const brutaStf = ler("precedentes-stf.json");
const basePrecedentes = precedentes.montarBase(brutaStj, brutaStf);

const ferramenta = (lista, nome) => lista.find((f) => f.name === nome);
const chamar = async (lista, nome, args, contexto) => (await ferramenta(lista, nome).executar(args, contexto)).content[0].text;
const acesso = (permitidos, orientacao) => ({ chave: [...permitidos].sort().join(","), permite: (s) => permitidos.includes(s), orientacao });

test("o núcleo não leva Obsidian nem dados embutidos", () => {
	assert.ok(!/from\s*"obsidian"|require\("obsidian"\)/.test(fonte));
	assert.ok(fonte.length < 400_000, `núcleo com ${fonte.length} caracteres: a base foi embutida?`);
	assert.ok(!fonte.includes('"sha256_texto":"'));
});

test("sem base no contexto, a ferramenta falha em vez de usar outra base", async () => {
	await assert.rejects(async () => ferramenta(sumulas.FERRAMENTAS_SUMULAS_PURAS, "obter_sumula").executar({ tribunal: "STJ", numero: 7 }, {}));
	await assert.rejects(async () => ferramenta(precedentes.FERRAMENTAS_PRECEDENTES_PURAS, "obter_precedente").executar({ numero: 1150 }, {}));
});

test("súmulas: base lida do disco responde como a embutida", async () => {
	const saida = await chamar(sumulas.FERRAMENTAS_SUMULAS_PURAS, "obter_sumula", { tribunal: "STJ", numero: 7 }, { baseSumulas });
	assert.ok(saida.includes(baseSumulas.obter("STJ", "comum", 7).enunciado));
	assert.ok(saida.includes("Citação pronta"));
});

test("súmulas: conjunto fora do acesso não é consultado, buscado nem conferido", async () => {
	const contexto = { baseSumulas, acesso: acesso(["STF:SV", "STF:SUM", "STJ:SUM"], "Inclua a coleção na sua conta.") };
	const tjpe = baseSumulas.obter("TJPE", "comum", 130);

	const obtida = await chamar(sumulas.FERRAMENTAS_SUMULAS_PURAS, "obter_sumula", { tribunal: "TJPE", numero: 130 }, contexto);
	assert.ok(obtida.startsWith("NÃO INCLUÍDA NO SEU PLANO"));
	assert.ok(obtida.includes("Inclua a coleção na sua conta."));
	assert.ok(!obtida.includes(tjpe.enunciado));
	assert.ok(!obtida.includes("TJPE 1 a"), "o rodapé não anuncia o conjunto fora do acesso");

	const permitida = await chamar(sumulas.FERRAMENTAS_SUMULAS_PURAS, "obter_sumula", { tribunal: "STJ", numero: 7 }, contexto);
	assert.ok(permitida.includes(baseSumulas.obter("STJ", "comum", 7).enunciado));

	const palavra = tjpe.enunciado.split(/\s+/).find((p) => p.length > 6);
	const buscada = await chamar(sumulas.FERRAMENTAS_SUMULAS_PURAS, "buscar_sumulas", { termo: palavra, tribunal: "TJPE" }, contexto);
	assert.ok(!buscada.includes("TJPE:SUM:"));

	const relatorio = JSON.parse(
		await chamar(
			sumulas.FERRAMENTAS_SUMULAS_PURAS,
			"verificar_citacoes_sumulas",
			{ texto: `Incide a Súmula n. 130 do TJPE: “${tjpe.enunciado}”. Aplica-se a Súmula n. 7 do STJ.`, formato: "json" },
			contexto,
		),
	);
	assert.equal(relatorio.veredito, "VERIFICADO_COM_RESSALVAS");
	assert.deepEqual(relatorio.referencias.map((r) => r.resultado).sort(), ["FORA_DO_PLANO", "SEM_TRANSCRICAO"]);
	const fora = relatorio.referencias.find((r) => r.resultado === "FORA_DO_PLANO");
	assert.equal(fora.oficial, undefined);
	assert.equal(fora.citado, undefined);
});

test("súmulas: acesso que cobre tudo usa a própria base; visão restrita é reaproveitada", () => {
	const tudo = acesso(Object.keys(baseSumulas.cobertura));
	assert.equal(sumulas.restringirBase(baseSumulas, tudo), baseSumulas);
	const parte = acesso(["STJ:SUM"]);
	const visao = sumulas.restringirBase(baseSumulas, parte);
	assert.notEqual(visao, baseSumulas);
	assert.equal(sumulas.restringirBase(baseSumulas, acesso(["STJ:SUM"])), visao);
	assert.ok(visao.todas.length > 0 && visao.todas.every((r) => r.tribunal === "STJ"));
	assert.deepEqual(Object.keys(visao.cobertura), ["STJ:SUM"]);
});

test("precedentes: duas bases no mesmo processo não misturam o índice de busca", async () => {
	const soStf = precedentes.montarBase(brutaStf);
	const naCompleta = await chamar(precedentes.FERRAMENTAS_PRECEDENTES_PURAS, "buscar_precedentes", { termo: "prescrição PASEP saque" }, { basePrecedentes });
	assert.ok(naCompleta.includes("STJ:TEMA:"));
	const noStf = await chamar(precedentes.FERRAMENTAS_PRECEDENTES_PURAS, "buscar_precedentes", { termo: "prescrição PASEP saque" }, { basePrecedentes: soStf });
	assert.ok(!noStf.includes("STJ:TEMA:"), "a busca na base só do STF devolveu tema do STJ");
	const deNovo = await chamar(precedentes.FERRAMENTAS_PRECEDENTES_PURAS, "buscar_precedentes", { termo: "prescrição PASEP saque" }, { basePrecedentes });
	assert.equal(deNovo, naCompleta);
});

test("precedentes: tribunal fora do acesso não é consultado, buscado nem conferido", async () => {
	const contexto = { basePrecedentes, acesso: acesso(["STJ"], "Inclua a coleção na sua conta.") };
	const lista = precedentes.FERRAMENTAS_PRECEDENTES_PURAS;
	const tema = basePrecedentes.obterTema(6, "STF");

	const obtido = await chamar(lista, "obter_precedente", { tribunal: "STF", numero: 6 }, contexto);
	assert.ok(obtido.startsWith("NÃO INCLUÍDO NO SEU PLANO"));
	assert.ok(obtido.includes("Inclua a coleção na sua conta."));
	assert.ok(!obtido.includes(tema.tese.slice(0, 60)));
	assert.ok(!obtido.includes("repercussão geral;"), "o rodapé não anuncia o tribunal fora do acesso");

	const doStj = await chamar(lista, "obter_precedente", { numero: 1150 }, contexto);
	assert.ok(doStj.includes("Tema Repetitivo n. 1.150 do STJ"));
	assert.ok(!doStj.includes("NÃO INCLUÍDO"));

	const buscaStf = await chamar(lista, "buscar_precedentes", { termo: "medicamento", tribunal: "STF" }, contexto);
	assert.ok(buscaStf.startsWith("NÃO INCLUÍDO NO SEU PLANO"));
	const buscaGeral = await chamar(lista, "buscar_precedentes", { termo: "medicamento não incorporado SUS" }, contexto);
	assert.ok(!buscaGeral.includes("STF:RG:"));

	const relatorio = JSON.parse(await chamar(lista, "verificar_citacoes_precedentes", { texto: "Aplica-se o Tema n. 6 da Repercussão Geral do STF e o Tema Repetitivo n. 1.150 do STJ.", formato: "json" }, contexto));
	const doStf = relatorio.referencias.find((r) => r.resultado === "FORA_DO_PLANO");
	assert.ok(doStf, JSON.stringify(relatorio.referencias.map((r) => r.resultado)));
	assert.equal(doStf.oficial, undefined);
	assert.equal(relatorio.veredito, "VERIFICADO_COM_RESSALVAS");
});
