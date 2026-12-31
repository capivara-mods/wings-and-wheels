// Combustível de fornalha para o avião (spec 5.5). Sem @minecraft/server: roda no Node.

const MADEIRAS = ["oak", "spruce", "birch", "jungle", "acacia", "dark_oak", "mangrove", "cherry", "pale_oak", "poplar"];
const EPS = 1e-9;

const TABELA = new Map([
  ["minecraft:lava_bucket", 1000],
  ["minecraft:coal_block", 800],
  ["minecraft:dried_kelp_block", 200],
  ["minecraft:blaze_rod", 120],
  ["minecraft:coal", 80],
  ["minecraft:charcoal", 80],
  ["minecraft:bamboo_raft", 60],
  ["minecraft:bamboo_chest_raft", 60],
  ["minecraft:bamboo_planks", 15],
  ["minecraft:bamboo_block", 15],
  ["minecraft:stripped_bamboo_block", 15],
  ["minecraft:chest", 15],
  ["minecraft:trapped_chest", 15],
  ["minecraft:crafting_table", 15],
  ["minecraft:ladder", 15],
  ["minecraft:barrel", 15],
  ["minecraft:bookshelf", 15],
  ["minecraft:bow", 15],
  ["minecraft:crossbow", 15],
  // carvalho tem ids sem o nome da madeira no Bedrock
  ["minecraft:trapdoor", 15],
  ["minecraft:fence_gate", 15],
  ["minecraft:wooden_door", 10],
  ["minecraft:wooden_button", 5],
  ["minecraft:wooden_pickaxe", 10],
  ["minecraft:wooden_axe", 10],
  ["minecraft:wooden_shovel", 10],
  ["minecraft:wooden_hoe", 10],
  ["minecraft:wooden_sword", 10],
  ["minecraft:stick", 5],
  ["minecraft:bowl", 5],
  ["minecraft:mangrove_propagule", 5],
  ["minecraft:bamboo", 2.5],
  ["minecraft:scaffolding", 2.5],
]);
for (const w of MADEIRAS) {
  for (const id of [`${w}_planks`, `${w}_log`, `stripped_${w}_log`, `${w}_wood`, `stripped_${w}_wood`,
    `${w}_stairs`, `${w}_fence`, `${w}_fence_gate`, `${w}_trapdoor`]) TABELA.set(`minecraft:${id}`, 15);
  for (const id of [`${w}_door`, `${w}_sign`, `${w}_hanging_sign`]) TABELA.set(`minecraft:${id}`, 10);
  TABELA.set(`minecraft:${w}_boat`, 60);
  TABELA.set(`minecraft:${w}_chest_boat`, 60);
  TABELA.set(`minecraft:${w}_button`, 5);
  TABELA.set(`minecraft:${w}_sapling`, 5);
}
const TAGS = [["minecraft:planks", 15], ["minecraft:logs", 15], ["minecraft:boat", 60], ["minecraft:wool", 5]];

/** Segundos de fornalha do item; 0 se não é combustível. */
export function burnSeconds(item) {
  if (!item) return 0;
  const s = TABELA.get(item.typeId);
  if (s !== undefined) return s;
  if (/crimson|warped/.test(item.typeId)) return 0; // madeira do Nether não queima
  if (item.typeId.endsWith("_wool")) return 5;
  for (const [tag, seg] of TAGS) {
    try { if (item.hasTag?.(tag)) return seg; } catch { /* item sem tags */ }
  }
  return 0;
}

/** Combustível gasto a cada empuxo (a cada 2 ticks): 0,1 s × m². */
export function gastoPorEmpuxo(mult) {
  return 0.1 * mult * mult;
}

/** Capacidade do tanque, em segundos de voo a 1,0x (20 min = 15 carvões). */
export const TANQUE_MAX = 1200;
const BALDE = "minecraft:bucket";

/**
 * Despeja no tanque os itens do espaço de combustível, um a um, enquanto
 * couberem inteiros. A lava deixa o balde, que volta para o jogador.
 * Puro: não muda as entradas.
 * @returns {{tanque: number, slot, devolver}}
 */
export function abastecer(tanque, slot) {
  if (slot?.typeId === BALDE) return { tanque, slot: undefined, devolver: { typeId: BALDE, amount: slot.amount } };
  const seg = burnSeconds(slot);
  if (!slot || seg <= 0) return { tanque, slot, devolver: undefined };
  const cabem = Math.min(slot.amount, Math.floor((TANQUE_MAX - tanque + EPS) / seg));
  if (cabem <= 0) return { tanque, slot, devolver: undefined };
  const resto = slot.amount - cabem;
  const novoSlot = resto > 0 ? { typeId: slot.typeId, amount: resto } : undefined;
  const devolver = slot.typeId === "minecraft:lava_bucket" ? { typeId: BALDE, amount: cabem } : undefined;
  return { tanque: tanque + cabem * seg, slot: novoSlot, devolver };
}

/** Tira do tanque o gasto de um empuxo. */
export function gastar(tanque, gasto) {
  const t = tanque - gasto;
  return t <= EPS ? 0 : t;
}

export function formatTempo(s) {
  const t = Math.ceil(s);
  if (t < 60) return `${t} s`;
  return `${Math.floor(t / 60)} min ${String(t % 60).padStart(2, "0")} s`;
}

/** Multiplicador no idioma do jogador: 1,25x em pt_BR; nos outros o jogo mostra o inglês, 1.25x. */
export function formatMult(m, locale) {
  const n = m.toFixed(2);
  return `${locale === "pt_BR" ? n.replace(".", ",") : n}x`;
}

/** Tanque de lava (espaço 4 da tela): níveis 0 (vazio) a 12 (cheio). */
export const POSICOES_MOSTRADOR = 13;

export function posicaoMostrador(tanque) {
  if (tanque <= EPS) return 0;
  const f = Math.min(1, tanque / TANQUE_MAX);
  return Math.max(1, Math.min(POSICOES_MOSTRADOR - 1, Math.round((POSICOES_MOSTRADOR - 1) * f)));
}
