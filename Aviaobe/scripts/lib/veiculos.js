// Que tipo é cada veículo do pack. Sem @minecraft/server.
import { TITULOS } from "./titulos.js";

export const TIPO = Object.fromEntries(Object.keys(TITULOS).map((id) => [
  id, id === "aviao:girocoptero" ? "giro" : id === "aviao:buggy" ? "buggy" : id === "aviao:lancha" ? "lancha" : id === "aviao:balao" ? "balao" : "aviao",
]));

export const tipoDe = (typeId) => TIPO[typeId];

/** Buggy, lancha e balão (o cesto boia) não têm espaço de Pouso (Flutuadores). */
export const temTrem = (typeId) => !["buggy", "lancha", "balao"].includes(tipoDe(typeId));

/** Família comum na entidade de todos: a tela, o item e o combustível usam esta. */
export const FAMILIA = "aviao_veiculo";

/** Avião e lancha têm o espaço do Motor Turbo (as duas usam as marchas da hotbar). */
export const temTurbo = (typeId) => ["aviao", "lancha"].includes(tipoDe(typeId));

/**
 * Nível de lentidão do buggy pilotado, ou null (anda normal). Na água o buggy boia
 * mas não é barco: lentidão 5 (-90%) só deixa se arrastar até a margem.
 */
export function lentidaoBuggy({ naAgua, temCombustivel }) {
  if (!temCombustivel) return 255;
  return naAgua ? 5 : null;
}

/** Segundos de tanque por segundo rodando no chão (buggy e avião): 1 carvão = 160 s. */
export const GASTO_NO_CHAO = 0.5;

/** O que gastar neste segundo: só se andou de verdade desde a última conferência. */
export const gastoNoChao = (antes, agora) => (antes && Math.hypot(agora.x - antes.x, agora.z - antes.z) > 0.5 ? GASTO_NO_CHAO : 0);

// Laços só de pilotados (sugestão 0.2): o veículo sem piloto roda como "solto" até
// assentar; parado no chão ou na água por QUIETO_TICKS seguidos, sai e custa zero.
export const QUIETO_TICKS = 20;
export const proximoQuieto = (quietos, assentado) => (assentado ? quietos + 1 : 0);
export const soltoTerminou = (quietos) => quietos >= QUIETO_TICKS;
