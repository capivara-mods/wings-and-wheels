// Trem de pouso: o que cada um deixa fazer (spec 5.6). Sem @minecraft/server.

export const MAX_MULT_FLUTUADORES = 1.75;

export function multEfetivo(mult, trem) {
  return trem === "flutuadores" ? Math.min(mult, MAX_MULT_FLUTUADORES) : mult;
}

/** Rodas decolam só da terra; flutuadores (anfíbios) da terra e da água. Nada decola sem combustível. */
export function podeDecolar({ temCombustivel, trem, naAgua }) {
  if (!temCombustivel) return false;
  return trem === "flutuadores" || !naAgua;
}

/**
 * Sem empuxo só sem combustível. Na água o avião está "pousado": quem para o
 * empuxo é o controlador de animação (propriedade aviao:agua), como em terra.
 */
export function motorCortado({ temCombustivel }) {
  return !temCombustivel;
}

/** Sem combustível não anda no chão. No ar continua planando; na água, quem manda é o barco (lib/agua.js). */
export function travadoNoChao({ temCombustivel, noChao, naAgua }) {
  return !temCombustivel && noChao && !naAgua;
}
