// Velocidade e empuxo do avião. Sem @minecraft/server: roda no Node.

// Velocidade por slot da hotbar (0..8). Slot 4 (meio) = velocidade de sempre.
// Sem turbo o máximo é 1,35x; com o Motor Turbo (espaço 3 da tela) os slots acima
// do meio vão até 2,0x, que é o teto do avião (decisão do usuário, 2026-11-29).
export const SPEED_PRESETS = [0.5, 0.6, 0.7, 0.8, 1.0, 1.05, 1.15, 1.25, 1.35];
export const SPEED_PRESETS_TURBO = [0.5, 0.6, 0.7, 0.8, 1.0, 1.25, 1.5, 1.75, 2.0];
export const DEFAULT_MULT = 1.0;
export const BASE_SPEED = 1.8;

// O gasto sobe com o quadrado da velocidade, então andar no turbo gasta mais.
export function presetFor(slot, turbo = false) {
  return (turbo ? SPEED_PRESETS_TURBO : SPEED_PRESETS)[slot] ?? DEFAULT_MULT;
}

// O avião anda na direção do olhar a uma velocidade S (igual em todas as
// direções). Equivale ao applyKnockback(view.x, view.z, S·|xz|, S·view.y) da 1.x.
export function knockbackFor(view, S) {
  return { horizontal: { x: view.x * S, z: view.z * S }, vertical: S * view.y };
}

// Velocidade do avião por slot da hotbar, em blocos por segundo. Sem @minecraft/server.
// Ideia do usuário (2026-11-30): slots 1 a 6 vêm de fábrica, o 5 um pouco mais
// rápido que o girocóptero (11 b/s) e o 6 mais um pouco; o Motor Turbo libera
// os slots 7 a 9. Sem turbo, 7 a 9 ficam na velocidade do 6.
export const VEL_AVIAO = Object.freeze({ base: [5, 7, 9, 11, 13, 15], turbo: [20, 26, 32] });
export const VEL_REF = VEL_AVIAO.base[4]; // slot 5 = 1,0x (gasto e autonomia)

export function velAviao(slot, turbo, tab = VEL_AVIAO) {
  if (!Number.isInteger(slot) || slot < 0 || slot > 8) return tab.base[4];
  if (slot < 6) return tab.base[slot];
  return turbo ? tab.turbo[slot - 6] : tab.base[5];
}

export function multAviao(slot, turbo, tab = VEL_AVIAO) {
  return velAviao(slot, turbo, tab) / VEL_REF;
}

/** Avião sem piloto no ar (o piloto pulou): cai devagar, como o girocóptero, e não quebra no chão. */
export function quedaSemPiloto({ temPiloto, noChao, naAgua }) {
  return !temPiloto && !noChao && !naAgua;
}

/** Queda sem piloto: o efeito slow_falling não pega no avião, então o script segura a vertical. */
export const QUEDA_MAX = 0.15; // blocos por tick = 3 b/s
export function vyQueda(vy) {
  return vy < -QUEDA_MAX ? -QUEDA_MAX : null;
}
