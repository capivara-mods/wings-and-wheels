// Log no content log do servidor, com prefixo para achar com grep.
export function log(msg, err) {
  console.warn(`[aviao] ${msg}${err !== undefined ? `: ${err?.stack ?? err}` : ""}`);
}

// Registro de veículo (caça à duplicação): o quê, quem, onde e o jogador mais perto.
export function registro(acao, e, extra = "") {
  try {
    const l = e.location;
    const p = e.dimension.getPlayers({ location: l, closest: 1 })[0];
    const perto = p ? `${p.name} a ${Math.round(Math.hypot(p.location.x - l.x, p.location.y - l.y, p.location.z - l.z))}` : "ninguém";
    console.warn(`[aviao-reg] ${acao} ${e.typeId} id=${e.id} ${e.dimension.id.replace("minecraft:", "")} ${Math.round(l.x)} ${Math.round(l.y)} ${Math.round(l.z)} perto=${perto}${extra ? " " + extra : ""}`);
  } catch (err) {
    console.warn(`[aviao-reg] ${acao} (sem detalhes: ${err})`);
  }
}
