// O avião como item (lib/item_aviao.js): colocar no chão com o combustível do
// item, marcar o item recém-fabricado como vazio e soltar o item ao quebrar.
// Baú, flutuadores, turbo e corante vão anotados no item; a bagagem, guardada pela carga_jogo.js.
import * as mc from "@minecraft/server";
import {
  ITEM_DO_AVIAO, AVIAO_DO_ITEM, DUR_MAX, danoDoTanque, tanqueDoDano, loreDoTanque, LORE_MARCA, nasceNaAgua, superficie,
  P_PECAS, P_CARGA, pecasDoVeiculo, lerPecas, loreDeDentro,
} from "./lib/item_aviao.js";
import { pecasEm } from "./lib/tela.js";
import { containerDo, mostrarPecas } from "./tela_jogo.js";
import { WATER_IDS } from "./agua_jogo.js";
import { tanqueDe, carregarTanque, esquecer } from "./combustivel_jogo.js";
import { guardarCarga, entregarCarga, descartarCarga, instalarCarga } from "./carga_jogo.js";
import { log, registro } from "./lib/log.js";

// conferido = já tem a descrição do tanque (nova, traduzida, ou a antiga em texto)
const conferido = (item) =>
  item.getRawLore().some((l) => l.rawtext?.[0]?.text === LORE_MARCA) || item.getLore().some((l) => l.startsWith(LORE_MARCA));

function tanqueDoItem(item) {
  if (!conferido(item)) return 0; // recém-fabricado: tanque vazio
  const d = item.getComponent("minecraft:durability");
  return d ? tanqueDoDano(d.damage) : 0;
}

/** Cria o item do avião com a barra e a descrição do tanque. */
export function itemComTanque(aviaoId, tanque) {
  const item = new mc.ItemStack(ITEM_DO_AVIAO[aviaoId], 1);
  const d = item.getComponent("minecraft:durability");
  if (d) d.damage = danoDoTanque(tanque);
  item.setLore(loreDoTanque(tanque));
  return item;
}

// Onde o avião nasce: em cima do bloco, ou ao lado se clicou na lateral.
const DESLOCA = {
  [mc.Direction.Up]: { x: 0, y: 1, z: 0 },
  [mc.Direction.North]: { x: 0, y: 0, z: -1 },
  [mc.Direction.South]: { x: 0, y: 0, z: 1 },
  [mc.Direction.East]: { x: 1, y: 0, z: 0 },
  [mc.Direction.West]: { x: -1, y: 0, z: 0 },
};

// segurar o clique dispara o uso várias vezes: um avião por jogador a cada 10 ticks
const ultimoUso = new Map();

function colocar(ev) {
  const b = ev.block.location;
  // lancha mirando na água (liquid_clipped): nasce na superfície da coluna
  if (WATER_IDS.has(ev.block.typeId) && nasceNaAgua(ev.itemStack?.typeId)) {
    const topo = superficie(b.y, (yy) => WATER_IDS.has(ev.block.dimension.getBlock({ x: b.x, y: yy, z: b.z })?.typeId));
    if (topo !== undefined) nascer(ev.source, ev.itemStack, { x: b.x + 0.5, y: topo, z: b.z + 0.5 });
    return;
  }
  const d = DESLOCA[ev.blockFace];
  if (!d) return;
  nascer(ev.source, ev.itemStack, { x: b.x + d.x + 0.5, y: b.y + d.y, z: b.z + d.z + 0.5 });
}

// Lancha com a mira na água aberta (sem bloco sólido): nasce na superfície do que o olhar acerta.
function colocarNaAgua(ev) {
  const player = ev.source;
  const item = ev.itemStack;
  if (!nasceNaAgua(item?.typeId) || player?.typeId !== "minecraft:player") return;
  const hit = player.getBlockFromViewDirection({ maxDistance: 7, includeLiquidBlocks: true, includePassableBlocks: false });
  if (!hit || !WATER_IDS.has(hit.block.typeId)) return;
  const { x, y, z } = hit.block.location;
  const topo = superficie(y, (yy) => WATER_IDS.has(player.dimension.getBlock({ x, y: yy, z })?.typeId));
  if (topo === undefined) return;
  nascer(player, item, { x: x + 0.5, y: topo, z: z + 0.5 });
}

function nascer(player, item, pos) {
  const agora = mc.system.currentTick;
  if (agora - (ultimoUso.get(player?.id) ?? -100) < 10) return;
  const aviaoId = AVIAO_DO_ITEM[item?.typeId];
  if (!aviaoId || player?.typeId !== "minecraft:player") return;
  const criativo = player.getGameMode() === mc.GameMode.Creative;
  const slot = player.selectedSlotIndex; // o item sai deste slot, mesmo se trocar de slot até o próximo tick
  ultimoUso.set(player.id, agora);
  mc.system.run(() => {
    try {
      const inv = player.getComponent("minecraft:inventory").container;
      const naMao = inv.getItem(slot);
      if (naMao?.typeId !== item.typeId) return; // o item saiu do slot: colocar agora duplicaria o veículo e a bagagem
      const plane = player.dimension.spawnEntity(aviaoId, pos);
      plane.setRotation({ x: 0, y: player.getRotation().y });
      carregarTanque(plane, tanqueDoItem(naMao));
      if (!encaixar(naMao, plane)) {
        esquecer(plane.id);
        plane.remove(); // o item fica na mão, com tudo dentro
        player.onScreenDisplay.setActionBar({ translate: "aviao.barra.bagagem" });
        return;
      }
      if (!criativo) inv.setItem(slot);
      else if (naMao.getDynamicProperty(P_CARGA)) { // no criativo o item fica na mão, mas a bagagem já saiu dele
        naMao.setDynamicProperty(P_CARGA);
        naMao.setLore([...loreDoTanque(tanqueDoItem(naMao)), ...loreDeDentro(lerPecas(naMao.getDynamicProperty(P_PECAS)).length, 0)]);
        inv.setItem(slot, naMao);
      }
      registro("colocado", plane, `por=${player.name}${criativo ? " criativo" : ""}`);
    } catch (e) {
      log("colocar avião", e);
    }
  });
}

// Veículo recém-colocado: recebe as peças e a bagagem que vieram no item. false = a bagagem não abriu agora.
function encaixar(item, plane) {
  const c = containerDo(plane);
  if (!c) return true;
  const carga = item.getDynamicProperty(P_CARGA);
  if (carga && !entregarCarga(plane, carga)) return false;
  for (const [i, id] of lerPecas(item.getDynamicProperty(P_PECAS))) c.setItem(i, new mc.ItemStack(id, 1));
  mostrarPecas(plane, pecasEm(c));
  return true;
}

/**
 * Item que caiu do veículo quebrado, com o tanque, as peças e a bagagem.
 * O veículo só esvazia depois de conferir que o item caído leva tudo; o que sobrar nele o jogo solta no chão.
 */
export function soltarItemDoAviao(plane) {
  const tanque = tanqueDe(plane);
  const c = containerDo(plane);
  const pecas = c ? pecasDoVeiculo(c) : [];
  const espacos = [];
  for (let i = 0; i < (c?.size ?? 0); i++) if (c.getItem(i) && !pecas.some(([p]) => p === i)) espacos.push(i);
  const carga = espacos.length ? guardarCarga(plane, espacos) : undefined;
  const item = itemComTanque(plane.typeId, tanque);
  if (pecas.length) item.setDynamicProperty(P_PECAS, JSON.stringify(pecas));
  if (carga) item.setDynamicProperty(P_CARGA, carga);
  item.setLore([...loreDoTanque(tanque), ...loreDeDentro(pecas.length, carga ? espacos.reduce((n, i) => n + c.getItem(i).amount, 0) : 0)]);
  const caido = plane.dimension.spawnItem(item, plane.location).getComponent("minecraft:item")?.itemStack;
  const anotadas = lerPecas(caido?.getDynamicProperty(P_PECAS));
  for (const [i] of anotadas) c.setItem(i);
  if (anotadas.length !== pecas.length) log("guardar no item", "o item caído não ficou com as peças; elas caem no chão");
  if (carga && caido?.getDynamicProperty(P_CARGA) === carga) {
    for (const i of espacos) c.setItem(i);
    registro("guardou", plane, `carga=${carga} espacos=${espacos.length}`);
  } else if (carga) {
    descartarCarga(carga);
    log("guardar no item", "o item caído não ficou com a bagagem; ela cai no chão");
  }
  esquecer(plane.id);
}

// Avião recém-fabricado não tem descrição: mostra a barra vazia e "vazio".
function marcarNovos() {
  for (const p of mc.world.getPlayers()) {
    try {
      const inv = p.getComponent("minecraft:inventory").container;
      for (let i = 0; i < inv.size; i++) {
        const it = inv.getItem(i);
        if (!it || !AVIAO_DO_ITEM[it.typeId] || conferido(it)) continue;
        const d = it.getComponent("minecraft:durability");
        if (d) d.damage = DUR_MAX;
        it.setLore(loreDoTanque(0));
        inv.setItem(i, it);
      }
    } catch (e) {
      log("marcar avião novo", e);
    }
  }
}

export function instalarItem() {
  mc.system.beforeEvents.startup.subscribe((ev) => {
    ev.itemComponentRegistry.registerCustomComponent("aviao:colocar", {
      onUseOn: (e) => {
        try { colocar(e); } catch (err) { log("colocar avião", err); }
      },
      onUse: (e) => {
        try { colocarNaAgua(e); } catch (err) { log("colocar na água", err); }
      },
    });
  });
  instalarCarga();
  mc.system.runInterval(marcarNovos, 40);
}
