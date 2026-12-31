// Voo do girocóptero: tudo por script (a entidade não anda sozinha).
// Velocidades em blocos por tick. Sem @minecraft/server.

export const GIRO = {
  VMAX: 0.55, // ~11 blocos/s no ar, mais lento que o avião
  VMAX_CHAO: 0.12, // no chão (ou na água) só taxia
  ACCEL: 0.015,
  FREIO: 0.03,
  ARRASTO: 0.96,
  RE_MAX: -0.08,
  SOBE: 0.25, // segurando o espaço
  DESCE: 0.1, // solto, pilotado: + gravidade dá ~3 b/s (pedido do usuário, 2026-12-05; S desce ~10)
  DESCE_RAPIDO: 0.45, // S no ar: + gravidade dá ~10 b/s
  QUEDA_SEM_PILOTO: 0.5, // piloto saiu no ar: cai ~10 b/s até o chão (não quebra)
  GIRO: 5, // graus por tick atrás da câmera
  AMP_LEVITACAO: 4, // levitação sobe 0,05 × (amp + 1) por tick = 0,25 (o SOBE)
};

/** Um tick do acelerador. Sem combustível o rotor só freia o embalo. */
export function passoGiro({ v, f, noAr, temCombustivel }) {
  const max = noAr ? GIRO.VMAX : GIRO.VMAX_CHAO;
  let n;
  if (!temCombustivel || v > max) n = v * GIRO.ARRASTO;
  else if (f > 0.1) n = Math.min(max, v + GIRO.ACCEL * f);
  else if (f < -0.1 && !noAr) n = Math.max(GIRO.RE_MAX, v - GIRO.FREIO); // no ar o S é descer, não ré
  else n = v * GIRO.ARRASTO;
  return Math.abs(n) < 0.001 ? 0 : n;
}

/**
 * Velocidade vertical do tick, ou null quando o script não deve mexer
 * (parado no chão: gravidade; na água: o calado do barco).
 */
export function vyGiro({ espaco, noAr, temCombustivel, naAgua, trem, semPiloto = false, f = 0 }) {
  const sobe = espaco && temCombustivel && (!naAgua || trem === "flutuadores");
  if (sobe) return GIRO.SOBE;
  if (noAr && !naAgua) return semPiloto ? -GIRO.QUEDA_SEM_PILOTO : f < -0.1 ? -GIRO.DESCE_RAPIDO : -GIRO.DESCE;
  return null;
}

/** O motor gasta combustível no ar, subindo ou andando. */
export function motorTrabalhando({ espaco, f, noAr }) {
  return noAr || espaco || Math.abs(f) > 0.1;
}

/**
 * Montado, quem simula o movimento é o jogo do piloto: impulso do servidor na
 * vertical era ignorado. Por isso a subida é levitação (efeito que o próprio
 * cliente aplica), como a decolagem do avião, e a descida é knockback.
 */
export function efeitosGiro({ vy, noAr, semPiloto = false }) {
  if (vy > 0) return { levitacao: true, knockback: false };
  // descendo com piloto: knockback, que o jogo do piloto respeita (é o empuxo do avião);
  // a queda lenta tinha velocidade fixa e o impulso vertical era ignorado montado
  return { levitacao: false, knockback: noAr && vy < 0 && !semPiloto };
}
