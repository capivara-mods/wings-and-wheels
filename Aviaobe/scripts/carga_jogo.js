// Bagagem dentro do item do veículo: vai para uma estrutura salva no mundo, e o item leva só o código dela.
// A caixa invisível (aviao:bagagem) nasce e some no mesmo tick; quem guarda os itens é sempre a estrutura.
import * as mc from "@minecraft/server";
import { iguais, lugarLivre } from "./lib/item_aviao.js";
import { containerDo } from "./tela_jogo.js";
import { log } from "./lib/log.js";

const TIPO = "aviao:bagagem";
const P_ID = "aviao:carga";
const OPCOES = { includeBlocks: false, includeEntities: true };
const estrutura = (id) => `aviao:carga_${id}`;
// Entregue só ganha esta marca; a estrutura sai quando o servidor liga de novo. O jogo apaga estrutura na hora, mas
// salva o mundo depois: numa queda o item voltava para a mão e a bagagem já não existia (medido em 2026-12-29).
const ENTREGUE = "aviao:entregue_";

// O heightRange já veio 320 no Nether (visto na Mochila); fora do limite a estrutura não salva.
const TOPO = { "minecraft:overworld": 320, "minecraft:nether": 128, "minecraft:the_end": 256 };
const topo = (dim) => Math.min(dim.heightRange.max, TOPO[dim.id] ?? Infinity) - 2;

/** Põe uma cópia da caixa no mundo e a devolve (undefined se o jogo não a pôs na hora). */
function abrir(dim, id, lugar) {
  mc.world.structureManager.place(estrutura(id), dim, lugar, OPCOES);
  return dim.getEntities({ type: TIPO }).find((e) => e.getDynamicProperty(P_ID) === id);
}

/** Guarda estes espaços do veículo, sem esvaziá-lo. Devolve o código só depois de ler tudo de volta igual. */
export function guardarCarga(plane, espacos) {
  const dim = plane.dimension, c = containerDo(plane), sm = mc.world.structureManager;
  // a estrutura copia toda entidade que encosta na área: sem lugar livre, a bagagem cai no chão
  const outras = dim.getEntities({ excludeTypes: ["minecraft:player"] }).map((e) => ({ typeId: e.typeId, ...e.location }));
  const lugar = lugarLivre(plane.location, topo(dim), outras);
  if (!lugar) return undefined;
  const id = Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
  let caixa;
  try {
    caixa = dim.spawnEntity(TIPO, { x: lugar.x + 0.5, y: lugar.y + 0.3, z: lugar.z + 0.5 });
    caixa.setDynamicProperty(P_ID, id);
    for (const i of espacos) containerDo(caixa).setItem(i, c.getItem(i));
    sm.createFromWorld(estrutura(id), dim, lugar, lugar, { ...OPCOES, saveMode: mc.StructureSaveMode.World });
    caixa.remove();
    caixa = abrir(dim, id, lugar);
    if (caixa && iguais(c, containerDo(caixa), espacos)) return id;
    log("guardar bagagem", "a cópia não voltou igual; a bagagem cai no chão");
  } catch (e) {
    log("guardar bagagem", e);
  } finally {
    if (caixa?.isValid) caixa.remove();
  }
  descartarCarga(id);
  return undefined;
}

export function descartarCarga(id) {
  const sm = mc.world.structureManager;
  if (sm.get(estrutura(id))) sm.delete(estrutura(id));
}

/** Passa a bagagem para o veículo recém-colocado. false = o jogo não a abriu agora; ela continua guardada. */
export function entregarCarga(plane, id) {
  if (mc.world.getDynamicProperty(ENTREGUE + id) || !mc.world.structureManager.get(estrutura(id))) {
    log("entregar bagagem", `${id} já foi entregue (item copiado?)`);
    return true;
  }
  const dim = plane.dimension, l = plane.location;
  const caixa = abrir(dim, id, { x: Math.floor(l.x), y: Math.min(topo(dim), Math.max(dim.heightRange.min, Math.floor(l.y))), z: Math.floor(l.z) });
  if (!caixa) return false;
  const de = containerDo(caixa), para = containerDo(plane);
  for (let i = 0; i < de.size; i++) {
    const it = de.getItem(i);
    if (!it) continue;
    try { para.setItem(i, it); } catch { dim.spawnItem(it, l); }
  }
  mc.world.setDynamicProperty(ENTREGUE + id, true);
  caixa.remove();
  return true;
}

export function instalarCarga() {
  mc.world.afterEvents.worldLoad.subscribe(() => {
    for (const p of mc.world.getDynamicPropertyIds()) {
      if (!p.startsWith(ENTREGUE)) continue;
      try {
        descartarCarga(p.slice(ENTREGUE.length));
        mc.world.setDynamicProperty(p);
      } catch (e) { log("limpar bagagem entregue", e); }
    }
  });
  // Caixa que aparece depois do tick dela (o jogo atrasou a cópia): sai, para nada voltar em dobro.
  const sobra = ({ entity }) => {
    try {
      if (!entity.isValid || entity.typeId !== TIPO) return;
      entity.remove();
      log("bagagem", "cópia atrasada removida");
    } catch (e) { log("cópia de bagagem", e); }
  };
  mc.world.afterEvents.entitySpawn.subscribe(sobra);
  mc.world.afterEvents.entityLoad.subscribe(sobra);
}
