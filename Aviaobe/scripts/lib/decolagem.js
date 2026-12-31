// Fases do voo do avião, 1 passo por tick. Sem @minecraft/server.
// chao -> taxi (W seguro, olhando reto/para cima, decolagem liberada) -> subindo
// (levitação, pose de voo) -> voo (empuxo a cada 2 ticks) -> chao ao pousar.

export const DECOLAGEM = {
  TAXI: 20, // ticks de W seguro no chão até sair (1 s)
  ESPERA: 40, // ticks para sair do chão depois do pulo; senão volta (2 s)
};

const novo = (fase) => ({ fase, t: 0 });

/**
 * est: estado anterior (undefined = chão).
 * e: { temPiloto, w, olhandoAcima, decola, decolando, noChao, naAgua }.
 * Devolve { est, levitar (pulo da decolagem), empuxo, voando (pose do cliente) }.
 */
export function passoVoo(est, e) {
  let s = est ?? novo("chao");
  let levitar = false;
  let empuxo = false;
  const subir = () => { s = novo("subindo"); levitar = true; };
  switch (s.fase) {
    case "chao":
      if (e.decolando) subir();
      else if (e.temPiloto && e.w && e.olhandoAcima && e.decola) s = { fase: "taxi", t: 1 };
      break;
    case "taxi":
      if (!e.temPiloto || !e.w) s = novo("chao");
      else if (s.t >= DECOLAGEM.TAXI) subir();
      else s = { fase: "taxi", t: s.t + 1 };
      break;
    case "subindo":
      if (!e.noChao && !e.naAgua) s = novo("voo");
      else if (s.t + 1 >= DECOLAGEM.ESPERA) s = novo("chao");
      else s = { fase: "subindo", t: s.t + 1 };
      break;
    case "voo":
      if (e.noChao || e.naAgua || !e.temPiloto) s = novo("chao");
      else {
        s = { fase: "voo", t: s.t + 1 };
        empuxo = s.t % 2 === 1; // o 1º tick no ar não empurra, o 2º sim (como antes)
      }
      break;
    default:
      s = novo("chao");
  }
  return { est: s, levitar, empuxo, voando: s.fase === "subindo" || s.fase === "voo" };
}
