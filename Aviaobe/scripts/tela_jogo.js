// Liga as regras da tela (lib/tela.js) aos eventos do jogo.
import * as mc from "@minecraft/server";
import { conferir, limparItensDeTela, esvaziarTela, UI_IDS, BAU, FLUTUADORES, P_TANQUE_MOSTRADOR } from "./lib/tela.js";
import { corDe } from "./lib/cores.js";
import { loreDoTanque } from "./lib/item_aviao.js";
import { TITULOS } from "./lib/titulos.js";
import { temTrem, temTurbo, FAMILIA } from "./lib/veiculos.js";
import { log, registro } from "./lib/log.js";

const RAIO_JOGADORES = 8;
const RAIO_CHAO = 6;
const RAIO_RECUPERAR = 3;

// planeId -> { plane, viewers: Set<playerId>, ultimo: playerId }
const telaAberta = new Map();
// aviões entre o evento de quebrar e a transformação: não conferir mais
const quebrando = new Set();

// Ganchos que o combustível preenche (instalarTela).
let ganchos = {
  ehCombustivel: () => false,
  abastecer: () => {},
  medidor: () => ({ pos: 0, tanque: 0 }),
  aoQuebrar: () => {},
};

const ehAviao = (e) => {
  try { return !!e?.isValid && e.matches({ families: [FAMILIA] }); } catch { return false; }
};

export function containerDo(plane) {
  return plane.getComponent("minecraft:inventory")?.container;
}

export function pilotoDe(plane) {
  const rideable = plane.getComponent("minecraft:rideable");
  if (!rideable) return undefined;
  return rideable.getRiders().find((r) => r?.typeId === "minecraft:player");
}

function jogadorPorId(id) {
  return id ? mc.world.getPlayers().find((p) => p.id === id) : undefined;
}

function devolverPara(player, plane, item) {
  try {
    const sobra = player?.isValid ? player.getComponent("minecraft:inventory").container.addItem(item) : item;
    if (sobra) (player?.isValid ? player : plane).dimension.spawnItem(sobra, (player?.isValid ? player : plane).location);
  } catch (e) {
    log("devolver item", e);
  }
}

// Tira 1 item do tipo do cursor ou do inventário do jogador. Devolve se achou.
function tirarUm(player, typeId) {
  if (!player?.isValid) return false;
  const cursor = player.getComponent("minecraft:cursor_inventory");
  const noCursor = cursor?.item;
  if (noCursor?.typeId === typeId) {
    const resto = noCursor.amount - 1;
    cursor.clear();
    if (resto > 0) {
      const volta = noCursor.clone();
      volta.amount = resto;
      devolverPara(player, player, volta);
    }
    return true;
  }
  const inv = player.getComponent("minecraft:inventory").container;
  for (let i = 0; i < inv.size; i++) {
    const it = inv.getItem(i);
    if (it?.typeId !== typeId) continue;
    if (it.amount > 1) { it.amount -= 1; inv.setItem(i, it); } else inv.setItem(i);
    return true;
  }
  return false;
}

// Tira 1 item do tipo de um item caído perto do avião.
function tirarDoChao(plane, typeId) {
  for (const e of plane.dimension.getEntities({ type: "minecraft:item", location: plane.location, maxDistance: RAIO_RECUPERAR })) {
    const stack = e.getComponent("minecraft:item")?.itemStack;
    if (stack?.typeId !== typeId) continue;
    const loc = e.location;
    e.remove();
    if (stack.amount > 1) {
      const resto = stack.clone();
      resto.amount = stack.amount - 1;
      plane.dimension.spawnItem(resto, loc);
    }
    return true;
  }
  return false;
}

// Procura o item que saiu da tela em quem está com ela aberta e no chão.
// Nunca cria item: se não achar, ele sumiu de vez.
function recuperar(plane, viewerIds, typeId) {
  try {
    for (const id of viewerIds) if (tirarUm(jogadorPorId(id), typeId)) return true;
    return tirarDoChao(plane, typeId);
  } catch (e) {
    log("recuperar item da tela", e);
    return false;
  }
}

function setPropSeMudou(plane, prop, valor) {
  if (plane.getProperty(prop) !== valor) plane.setProperty(prop, valor);
}

/** Passa para o modelo o que está encaixado: baú, flutuadores, Motor Turbo e a cor. */
export function mostrarPecas(plane, { bau, trem, turbo, tinta }) {
  setPropSeMudou(plane, "aviao:cor", corDe(tinta, plane.typeId));
  setPropSeMudou(plane, "aviao:bau", bau);
  if (temTrem(plane.typeId)) setPropSeMudou(plane, "aviao:trem", trem);
  if (temTurbo(plane.typeId)) setPropSeMudou(plane, "aviao:turbo", turbo);
}

export function aplicarTitulo(plane) {
  const titulo = TITULOS[plane.typeId];
  if (titulo && plane.nameTag !== titulo) plane.nameTag = titulo;
}

function limparChao(dimension, location) {
  for (const e of dimension.getEntities({ type: "minecraft:item", location, maxDistance: RAIO_CHAO })) {
    try {
      if (UI_IDS.has(e.getComponent("minecraft:item")?.itemStack?.typeId)) e.remove();
    } catch (err) {
      log("limpar item de tela do chão", err);
    }
  }
}

function limparJogadores(dimension, location) {
  for (const p of dimension.getPlayers({ location, maxDistance: RAIO_JOGADORES })) {
    try {
      const cursor = p.getComponent("minecraft:cursor_inventory");
      if (cursor?.item && UI_IDS.has(cursor.item.typeId)) cursor.clear();
      limparItensDeTela(p.getComponent("minecraft:inventory").container);
    } catch (e) {
      log("limpar itens de tela do jogador", e);
    }
  }
}

/** Uma conferência completa da tela de um avião. */
export function conferirAviao(plane, playerId, viewerIds = [playerId]) {
  if (quebrando.has(plane.id)) return;
  const c = containerDo(plane);
  if (!c) return;
  aplicarTitulo(plane);
  const player = jogadorPorId(playerId);
  const quem = viewerIds.filter(Boolean);
  ganchos.abastecer(plane, (item) => devolverPara(player, plane, item));
  const ctx = {
    bauAntes: plane.getProperty("aviao:bau") === true,
    tremAntes: temTrem(plane.typeId) ? plane.getProperty("aviao:trem") ?? "rodas" : "rodas",
    noAr: !(plane.isOnGround || plane.isInWater),
    ehCombustivel: ganchos.ehCombustivel,
    devolver: (item) => devolverPara(player, plane, item),
    recuperarBau: () => recuperar(plane, quem, BAU),
    recuperarFlutuadores: () => recuperar(plane, quem, FLUTUADORES),
    avisar: (chave) => { try { player?.onScreenDisplay.setActionBar({ translate: chave }); } catch (e) { log("avisar", e); } },
    item: (typeId, amount = 1, tanque) => {
      const it = new mc.ItemStack(typeId, amount);
      if (tanque !== undefined) { // mostrador: a descrição é traduzida no idioma de quem olha
        it.setLore(loreDoTanque(tanque));
        it.setDynamicProperty(P_TANQUE_MOSTRADOR, tanque);
      }
      return it;
    },
    medidor: ganchos.medidor(plane),
    semTrem: !temTrem(plane.typeId),
    comTurbo: temTurbo(plane.typeId),
  };
  mostrarPecas(plane, conferir(c, ctx));
  limparJogadores(plane.dimension, plane.location);
  limparChao(plane.dimension, plane.location);
}

/** Liga os eventos da tela. Os ganchos vêm do combustível. */
export function instalarTela(novosGanchos = {}) {
  ganchos = { ...ganchos, ...novosGanchos };

  mc.world.afterEvents.entityContainerOpened.subscribe((ev) => {
    try {
      if (!ehAviao(ev.entity)) return;
      const quem = ev.openSource?.entity?.id;
      const aberta = telaAberta.get(ev.entity.id) ?? { plane: ev.entity, viewers: new Set(), ultimo: quem };
      if (quem) { aberta.viewers.add(quem); aberta.ultimo = quem; }
      telaAberta.set(ev.entity.id, aberta);
      conferirAviao(ev.entity, aberta.ultimo, [...aberta.viewers]);
    } catch (e) {
      log("tela aberta", e);
    }
  });

  mc.world.afterEvents.entityContainerClosed.subscribe((ev) => {
    try {
      const quem = ev.closeSource?.entity?.id;
      const aberta = telaAberta.get(ev.entity?.id);
      if (aberta) {
        aberta.viewers.delete(quem);
        if (aberta.ultimo === quem) aberta.ultimo = [...aberta.viewers].pop();
        if (aberta.viewers.size === 0) telaAberta.delete(ev.entity.id);
      }
      if (ehAviao(ev.entity)) conferirAviao(ev.entity, quem, [quem, ...(aberta?.viewers ?? [])]);
    } catch (e) {
      log("tela fechada", e);
    }
  });

  mc.system.runInterval(() => {
    for (const [id, { plane, viewers, ultimo }] of telaAberta) {
      if (!plane.isValid) { telaAberta.delete(id); continue; }
      try { conferirAviao(plane, ultimo, [...viewers]); } catch (e) { log("conferir tela", e); }
    }
  }, 4);

  // Ao carregar também: veículo de antes da 1.0.1 tem outro nome, e a primeira abertura saía com a tela errada.
  const nomear = ({ entity }) => {
    try { if (ehAviao(entity)) aplicarTitulo(entity); } catch (e) { log("nome do veículo", e); }
  };
  mc.world.afterEvents.entitySpawn.subscribe(nomear);
  mc.world.afterEvents.entityLoad.subscribe(nomear);

  // Quebrar: antes da transformação (2 ticks), tira medidor e barreiras e solta o item com o resto dentro.
  mc.world.afterEvents.dataDrivenEntityTrigger.subscribe((ev) => {
    try {
      const plane = ev.entity;
      const id = plane.id;
      if (quebrando.has(id)) { registro("quebrar-repetido", plane); return; } // um item só, mesmo com dano repetido (fogo)
      registro("quebrou", plane);
      quebrando.add(id);
      telaAberta.delete(id);
      const c = containerDo(plane);
      if (c) esvaziarTela(c); // antes do item: medidor e barreiras não podem ir junto
      ganchos.aoQuebrar(plane);
      const dim = plane.dimension, loc = plane.location;
      for (const t of [1, 4]) {
        mc.system.runTimeout(() => {
          try {
            limparJogadores(dim, loc);
            limparChao(dim, loc);
          } catch (e) { log("limpar ao quebrar", e); }
        }, t);
      }
      mc.system.runTimeout(() => quebrando.delete(id), 40);
    } catch (e) {
      log("quebrar avião", e);
    }
  }, { eventTypes: ["aviao:quebrar"], entityTypes: Object.keys(TITULOS) });
}
