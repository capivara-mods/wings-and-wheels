// Regras da tela do avião (spec 5.3 e 5.4). Sem @minecraft/server: roda no Node.
//
// O container é qualquer objeto {size, getItem(i), setItem(i, item?)} e os
// itens têm {typeId, amount, clone(), getDynamicProperty(id)}.
import { ehCorante } from "./cores.js";

export const SLOT = {
  BAU: 0,
  TREM: 1,
  COMB: 2,
  TURBO: 3,
  TINTA: 5,
  MEDIDOR: [4, 6, 7, 8],
  BAGAGEM: Array.from({ length: 18 }, (_, i) => 9 + i),
};

export const BAU = "minecraft:chest";
export const FLUTUADORES = "aviao:flutuadores";
export const MOTOR_TURBO = "aviao:motor_turbo";
export const CORES_BARRA = ["vermelho", "laranja", "amarelo", "verde"];
export const MEDIDOR_VAZIO = "aviao:medidor_vazio";
export const medidorCheio = (cor) => `aviao:medidor_${cor}`;
export const BARREIRA = "aviao:barreira";
export const SEM_POUSO = "aviao:sem_pouso"; // trava antiga do Pouso do buggy: só para limpar mundos velhos
export const mostrador = (pos) => `aviao:mostrador_${pos}`;
export const P_TANQUE_MOSTRADOR = "aviao:tanque"; // segundos que a descrição do mostrador diz
export const UI_IDS = new Set([...CORES_BARRA.map(medidorCheio), MEDIDOR_VAZIO, BARREIRA, SEM_POUSO,
  ...Array.from({ length: 13 }, (_, i) => mostrador(i))]);

// Chaves do .lang (o jogo traduz para o idioma de cada jogador).
export const AVISO_BAU = "aviao.aviso.bau";
export const AVISO_TREM = "aviao.aviso.trem";

const ehTela = (it) => !!it && UI_IDS.has(it.typeId);

// Tira o item do espaço. Item de tela some; o resto volta para o jogador.
function expulsar(c, i, ctx) {
  const it = c.getItem(i);
  if (!it) return;
  c.setItem(i, undefined);
  if (!ehTela(it)) ctx.devolver(it);
}

// Deixa só 1 do item no espaço e devolve o resto.
function soUm(c, i, ctx) {
  const it = c.getItem(i);
  if (!it || it.amount <= 1) return;
  const fica = it.clone();
  fica.amount = 1;
  const volta = it.clone();
  volta.amount = it.amount - 1;
  c.setItem(i, fica);
  ctx.devolver(volta);
}

// Espaço que aceita só um tipo de item, 1 unidade. Devolve se ficou com ele.
function espacoDeUm(c, i, typeId, ctx) {
  const it = c.getItem(i);
  if (it && it.typeId !== typeId) expulsar(c, i, ctx);
  soUm(c, i, ctx);
  return c.getItem(i)?.typeId === typeId;
}

function setIfDiff(c, i, typeId, ctx, tanque) {
  const cur = c.getItem(i);
  if (cur && cur.typeId === typeId && cur.amount === 1 && (tanque === undefined || cur.getDynamicProperty(P_TANQUE_MOSTRADOR) === tanque)) return;
  c.setItem(i, ctx.item(typeId, 1, tanque));
}

// Tira 1 item do tipo de algum dos espaços do próprio avião. Devolve se achou.
function pegarDoAviao(c, typeId, slots) {
  for (const i of slots) {
    const it = c.getItem(i);
    if (it?.typeId !== typeId) continue;
    if (it.amount > 1) {
      const resto = it.clone();
      resto.amount = it.amount - 1;
      c.setItem(i, resto);
    } else {
      c.setItem(i, undefined);
    }
    return true;
  }
  return false;
}

const temBagagem = (c) => SLOT.BAGAGEM.some((i) => { const it = c.getItem(i); return !!it && !ehTela(it); });

/**
 * Confere e arruma a tela do avião.
 * ctx: {bauAntes, tremAntes, noAr, ehCombustivel(item), devolver(item),
 *       recuperarBau(), recuperarFlutuadores(), avisar(msg),
 * recuperarBau/recuperarFlutuadores tiram 1 do jogador ou do chão e dizem se
 * acharam. Nunca se cria um item novo: o que sumiu de vez fica sumido.
 *       item(typeId, amount, tanque?), medidor: {pos, tanque}, semTrem?, comTurbo?}
 * @returns {{bau: boolean, trem: "rodas"|"flutuadores", turbo: boolean, tinta?: string}}
 */
export function conferir(c, ctx) {
  // 1. espaço do baú
  let bau = espacoDeUm(c, SLOT.BAU, BAU, ctx);

  // 2. baú tirado com bagagem dentro: volta para o lugar, se for achado.
  // Se sumiu de vez, a bagagem fecha e os itens voltam ao jogador (passo 3).
  if (!bau && ctx.bauAntes && temBagagem(c)) {
    if (pegarDoAviao(c, BAU, [SLOT.COMB, SLOT.TREM, SLOT.TURBO, SLOT.TINTA, ...SLOT.MEDIDOR, ...SLOT.BAGAGEM]) || ctx.recuperarBau()) {
      c.setItem(SLOT.BAU, ctx.item(BAU, 1));
      bau = true;
    }
    ctx.avisar(AVISO_BAU);
  }

  // 3. bagagem: aberta com baú, trancada sem
  for (const i of SLOT.BAGAGEM) {
    const it = c.getItem(i);
    if (bau) {
      if (ehTela(it)) c.setItem(i, undefined);
    } else {
      if (it && !ehTela(it)) expulsar(c, i, ctx);
      setIfDiff(c, i, BARREIRA, ctx);
    }
  }

  // 4. trem de pouso: troca com o avião pousado (chão ou água), mesmo montado; no ar, não.
  // O buggy (ctx.semTrem) não tem esse espaço na tela: o que cair nele volta.
  if (ctx.semTrem) expulsar(c, SLOT.TREM, ctx);
  let flutuadores = !ctx.semTrem && espacoDeUm(c, SLOT.TREM, FLUTUADORES, ctx);
  if (ctx.noAr) {
    if (flutuadores && ctx.tremAntes === "rodas") {
      expulsar(c, SLOT.TREM, ctx);
      ctx.avisar(AVISO_TREM);
      flutuadores = false;
    } else if (!flutuadores && ctx.tremAntes === "flutuadores") {
      if (pegarDoAviao(c, FLUTUADORES, [SLOT.COMB, SLOT.BAU, SLOT.TURBO, SLOT.TINTA, ...SLOT.MEDIDOR, ...SLOT.BAGAGEM]) || ctx.recuperarFlutuadores()) {
        c.setItem(SLOT.TREM, ctx.item(FLUTUADORES, 1));
        flutuadores = true;
      }
      ctx.avisar(AVISO_TREM);
    }
  }

  // 4.1 Motor Turbo: só o avião (ctx.comTurbo) tem o espaço; nos outros, o que cair nele volta.
  const turbo = ctx.comTurbo ? espacoDeUm(c, SLOT.TURBO, MOTOR_TURBO, ctx) : (expulsar(c, SLOT.TURBO, ctx), false);

  // 4.2 tinta: 1 corante, em todo veículo, também no ar. O preenchimento antigo do espaço 5 some aqui.
  if (!ehCorante(c.getItem(SLOT.TINTA)?.typeId)) expulsar(c, SLOT.TINTA, ctx);
  soUm(c, SLOT.TINTA, ctx);

  // 5. combustível
  const comb = c.getItem(SLOT.COMB);
  if (comb && (ehTela(comb) || !ctx.ehCombustivel(comb))) expulsar(c, SLOT.COMB, ctx);

  // 6. medidor (item comum posto sobre ele volta para o jogador)
  SLOT.MEDIDOR.forEach((i, k) => {
    const it = c.getItem(i);
    if (it && !ehTela(it)) expulsar(c, i, ctx);
    // o 1º é o tanque de lava (o único desenhado); os outros só travam o espaço
    setIfDiff(c, i, k === 0 ? mostrador(ctx.medidor.pos) : MEDIDOR_VAZIO, ctx, k === 0 ? ctx.medidor.tanque : undefined);
  });

  return { bau, trem: flutuadores ? "flutuadores" : "rodas", turbo, tinta: tintaEm(c) };
}

function conteudo(it) {
  try { return it?.getComponent?.("minecraft:inventory")?.container; } catch { return undefined; }
}

/** Apaga itens de tela de um container qualquer, inclusive dentro de sacos. Devolve quantos apagou. */
export function limparItensDeTela(c) {
  let n = 0;
  for (let i = 0; i < c.size; i++) {
    const it = c.getItem(i);
    if (ehTela(it)) { c.setItem(i, undefined); n++; continue; }
    const dentro = conteudo(it);
    if (!dentro) continue;
    const k = limparItensDeTela(dentro);
    if (k > 0) { n += k; c.setItem(i, it); }
  }
  return n;
}

// typeId do corante no espaço da tinta, ou undefined
const tintaEm = (c) => {
  const id = c.getItem(SLOT.TINTA)?.typeId;
  return ehCorante(id) ? id : undefined;
};

/** O que está encaixado no veículo, sem mexer em nada (veículo recém-colocado, com as peças que vieram no item). */
export const pecasEm = (c) => ({
  bau: c.getItem(SLOT.BAU)?.typeId === BAU,
  trem: c.getItem(SLOT.TREM)?.typeId === FLUTUADORES ? "flutuadores" : "rodas",
  turbo: c.getItem(SLOT.TURBO)?.typeId === MOTOR_TURBO,
  tinta: tintaEm(c),
});

/** Antes de quebrar o avião: zera o medidor e as barreiras, mantém o resto. */
export function esvaziarTela(c) {
  limparItensDeTela(c);
}
