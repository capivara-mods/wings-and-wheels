// Liga o tanque de combustível (lib/combustivel.js) ao avião no jogo.
import * as mc from "@minecraft/server";
import { burnSeconds, gastoPorEmpuxo, abastecer, gastar, posicaoMostrador } from "./lib/combustivel.js";
import { SLOT } from "./lib/tela.js";
import { log } from "./lib/log.js";

const P_TANQUE = "aviao:tanque";

// Valor em memória, gravado no máximo 1x por segundo (o empuxo roda a cada 2 ticks).
const emMemoria = new Map(); // planeId -> segundos no tanque

export function tanqueDe(plane) {
  const m = emMemoria.get(plane.id);
  if (m !== undefined) return m;
  const v = Number(plane.getDynamicProperty(P_TANQUE) ?? 0);
  emMemoria.set(plane.id, v);
  return v;
}

function definirTanque(plane, valor) {
  emMemoria.set(plane.id, valor);
}

/** Grava o tanque na entidade (chamado 1x por segundo e ao quebrar). */
export function salvarTanque(plane) {
  const v = emMemoria.get(plane.id);
  if (v === undefined) return;
  if (plane.getDynamicProperty(P_TANQUE) !== v) plane.setDynamicProperty(P_TANQUE, v);
}

/** Tanque do avião recém-colocado (vem do item). */
export function carregarTanque(plane, valor) {
  definirTanque(plane, valor);
  salvarTanque(plane);
}

export function esquecer(planeId) {
  emMemoria.delete(planeId);
}

function container(plane) {
  return plane.getComponent("minecraft:inventory")?.container;
}

export function ehCombustivel(item) {
  return burnSeconds(item) > 0 || item?.typeId === "minecraft:bucket";
}

export function temCombustivel(plane) {
  return tanqueDe(plane) > 0;
}

/**
 * Despeja o espaço de combustível no tanque, quanto couber.
 * `devolver(item)` recebe o balde que a lava deixa.
 */
export function abastecerAviao(plane, devolver) {
  const c = container(plane);
  if (!c) return;
  const atual = c.getItem(SLOT.COMB);
  if (!atual) return;
  const antes = tanqueDe(plane);
  const r = abastecer(antes, atual);
  if (r.tanque !== antes) {
    definirTanque(plane, r.tanque);
    salvarTanque(plane);
  }
  if (r.slot === atual) return;
  if (!r.slot) {
    c.setItem(SLOT.COMB);
  } else {
    const novo = atual.clone();
    novo.amount = r.slot.amount;
    c.setItem(SLOT.COMB, novo);
  }
  if (r.devolver) devolver(new mc.ItemStack(r.devolver.typeId, r.devolver.amount));
}

/** Gasta o combustível de um empuxo na velocidade `mult`. */
export function gastarEmpuxo(plane, mult) {
  definirTanque(plane, gastar(tanqueDe(plane), gastoPorEmpuxo(mult)));
}

/** Gasta `segundos` do tanque (o buggy gasta por tempo andando). */
export function gastarTempo(veiculo, segundos) {
  definirTanque(veiculo, gastar(tanqueDe(veiculo), segundos));
}

export function medidor(plane) {
  try {
    const t = tanqueDe(plane);
    return { pos: posicaoMostrador(t), tanque: Math.ceil(t) };
  } catch (err) {
    log("medidor", err);
    return { pos: 0, tanque: 0 };
  }
}
