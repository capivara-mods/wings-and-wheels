// O avião como item: a barra de durabilidade mostra o combustível do tanque.
import { TANQUE_MAX, formatTempo } from "./combustivel.js";
import { TITULOS } from "./titulos.js";
import { SLOT, BAU, FLUTUADORES, MOTOR_TURBO } from "./tela.js";
import { ehCorante } from "./cores.js";

/** entidade do avião -> item (mesmo id) */
export const ITEM_DO_AVIAO = Object.fromEntries(
  Object.keys(TITULOS).map((id) => [id, `aviao:${id.split(":")[1]}`]),
);
export const AVIAO_DO_ITEM = Object.fromEntries(Object.entries(ITEM_DO_AVIAO).map(([a, i]) => [i, a]));

// Uma unidade a mais que o tanque: com o tanque cheio o dano é 1 e a barra
// aparece cheia (com dano 0 o jogo esconde a barra).
export const DUR_MAX = TANQUE_MAX + 1;

const limitar = (v, min, max) => Math.min(max, Math.max(min, v));

export function danoDoTanque(tanque) {
  return limitar(DUR_MAX - Math.round(tanque), 1, DUR_MAX);
}

export function tanqueDoDano(dano) {
  return limitar(DUR_MAX - dano, 0, TANQUE_MAX);
}

// Cor da descrição; também marca o item como já conferido pelo script
// (item recém-fabricado não tem descrição e começa com o tanque vazio).
export const LORE_MARCA = "§r§7";

export function loreDoTanque(tanque) {
  const t = Math.round(tanque);
  const linha = t <= 0 ? { translate: "aviao.lore.vazio" } : { translate: "aviao.lore.combustivel", with: [formatTempo(t)] };
  return [{ rawtext: [{ text: LORE_MARCA }, linha] }];
}

// Peças encaixadas, anotadas no item. Não dá para usar minecraft:storage_item: o jogo limita a 64 de peso no
// total, e um Flutuador ou Motor Turbo sozinho já pesa 64 (medido na BDS 1.26.70, 2026-12-29).
export const P_PECAS = "aviao:pecas";
const EH_PECA = {
  [SLOT.BAU]: (id) => id === BAU, [SLOT.TREM]: (id) => id === FLUTUADORES,
  [SLOT.TURBO]: (id) => id === MOTOR_TURBO, [SLOT.TINTA]: ehCorante,
};

/** Peças que cabem na anotação: [[espaço, typeId]]. Com nome próprio ou em pilha fica de fora e cai no chão, para nada se perder. */
export const pecasDoVeiculo = (c) => Object.keys(EH_PECA).map(Number).flatMap((i) => {
  const it = c.getItem(i);
  return it && it.amount === 1 && !it.nameTag && EH_PECA[i](it.typeId) ? [[i, it.typeId]] : [];
});

/** Lê a anotação do item, sem confiar nela. */
export function lerPecas(texto) {
  try { return JSON.parse(texto).filter(([i, id]) => EH_PECA[i]?.(id)); } catch { return []; }
}

const linhaCom = (chave, n) => (n > 0 ? [{ rawtext: [{ text: LORE_MARCA }, { translate: chave, with: [String(n)] }] }] : []);

/** Linhas a mais na descrição: quantas peças e quantos itens de bagagem vão dentro. */
export const loreDeDentro = (pecas, bagagem) => [...linhaCom("aviao.lore.pecas", pecas), ...linhaCom("aviao.lore.bagagem", bagagem)];

// Código da bagagem guardada (carga_jogo.js).
export const P_CARGA = "aviao:carga";

/** Os espaços dados têm a mesma coisa nos dois lados? */
export const iguais = (a, b, espacos) => espacos.every((i) => {
  const x = a.getItem(i), y = b.getItem(i);
  return !!x && x.typeId === y?.typeId && x.amount === y.amount;
});

// Pontos do chunk do veículo (o único com certeza carregado) onde a caixa de bagagem pode nascer.
const PONTOS = [8, 2, 13, 5, 10];
/** Bloco perto do teto do mundo sem outra entidade por perto, ou undefined. A caixa da Mochila tem 128 de altura: vale a coluna toda. */
export function lugarLivre(l, y, outras) {
  const x0 = Math.floor(l.x / 16) * 16, z0 = Math.floor(l.z / 16) * 16;
  for (const dx of PONTOS) for (const dz of PONTOS) {
    const x = x0 + dx, z = z0 + dz;
    const perto = (o) => Math.abs(o.x - x - 0.5) < 4 && Math.abs(o.z - z - 0.5) < 4 && (Math.abs(o.y - y) < 20 || o.typeId.startsWith("moch:bau"));
    if (!outras.some(perto)) return { x, y, z };
  }
  return undefined;
}

// Veículos que nascem mirando direto na água (sem bloco sólido na mira): a lancha.
const NA_AGUA = new Set(["aviao:lancha"]);
export const nasceNaAgua = (itemId) => NA_AGUA.has(itemId);

/** y logo acima da água, subindo a coluna a partir de onde o olhar acertou (ou undefined). */
export function superficie(y, ehAgua) {
  for (let i = 0; i < 16; i++, y++) if (!ehAgua(y)) return y;
  return undefined;
}
