import * as mc from "@minecraft/server";
import "./guia.js";
import { knockbackFor, DEFAULT_MULT, quedaSemPiloto, vyQueda } from "./lib/voo.js";
import { VEL_REF, multAviao } from "./lib/voo.js";
import { log } from "./lib/log.js";
import { passoVoo } from "./lib/decolagem.js";
import { instalarVeiculos, veiculosDaVez } from "./veiculos_jogo.js";
import { instalarSons } from "./sons_jogo.js";
import { instalarHangar } from "./hangar_jogo.js";
import { isOnWater, topoDaAgua } from "./agua_jogo.js";
import { instalarTela, pilotoDe as pilotOf } from "./tela_jogo.js";
import { multEfetivo, podeDecolar, motorCortado, travadoNoChao } from "./lib/trem.js";
import { gastoNoChao } from "./lib/veiculos.js";
import { AGUA, passoAgua, girar, direcao, querDecolar, vySuperficie } from "./lib/agua.js";
import { instalarItem, soltarItemDoAviao } from "./item_jogo.js";
import { formatTempo, formatMult, TANQUE_MAX } from "./lib/combustivel.js";
import {
  ehCombustivel, temCombustivel, gastarEmpuxo, gastarTempo, medidor, tanqueDe, abastecerAviao, salvarTanque, esquecer,
} from "./combustivel_jogo.js";


const selectedSlot = (player) => player.selectedSlotIndex;

// blocos/s por unidade de empuxo (calibrado no jogo)
const CAL = 19;
const turboDe = (plane) => plane.getProperty("aviao:turbo") === true;

// Multiplicador de velocidade = slot da hotbar do piloto, com o slot 5 = 1,0x.
function speedMult(plane) {
  try {
    const pilot = pilotOf(plane);
    if (!pilot) return DEFAULT_MULT;
    return multAviao(selectedSlot(pilot), turboDe(plane));
  } catch (e) {
    log("speedMult", e);
    return DEFAULT_MULT;
  }
}

const tremDe = (plane) => plane.getProperty("aviao:trem") ?? "rodas";

// Situação do avião para as regras do trem de pouso (lib/trem.js).
function situacao(plane) {
  const pilot = pilotOf(plane);
  return {
    pilot,
    trem: tremDe(plane),
    naAgua: isOnWater(plane),
    temCombustivel: temCombustivel(plane),
    temPiloto: !!pilot,
    pitch: pilot ? pilot.getViewDirection().y : 0,
  };
}

// Empuxo unificado: o avião se move na DIREÇÃO DO OLHAR a uma velocidade S
// (a mesma pra frente, cima e baixo), escalada pelo multiplicador. Gasta
// combustível a cada empuxo; sem combustível, o motor corta.
function thrust(plane) {
  const sit = situacao(plane);
  if (motorCortado(sit)) {
    plane.removeEffect("levitation");
    return;
  }
  const mult = multEfetivo(speedMult(plane), sit.trem);
  const view = plane.getViewDirection();
  const k = knockbackFor(view, (mult * VEL_REF) / CAL);
  plane.applyKnockback(k.horizontal, k.vertical);
  // cancela a gravidade ao nivelar/subir; descendo deixa cair limpo
  if (view.y < -0.05) {
    plane.removeEffect("levitation");
  } else {
    plane.addEffect("levitation", 10, { amplifier: 0, showParticles: false });
  }
  gastarEmpuxo(plane, mult);
}

// Voo: fases em lib/decolagem.js, 1 passo por tick para cada avião (laço da água abaixo).
const fases = new Map(); // planeId -> estado do voo
// mob perto vira carona só no chão com piloto (rideable do grupo aviao:puxar)
const puxando = new Map(); // planeId -> bool
const ultimaPos = new Map(); // planeId -> posição 1 s atrás

function passoVooJogo(plane) {
  const pilot = pilotOf(plane);
  const r = passoVoo(fases.get(plane.id), {
    temPiloto: !!pilot,
    w: !!pilot && pilot.inputInfo.getMovementVector().y > 0.5,
    olhandoAcima: !!pilot && pilot.getRotation().x <= 0,
    decola: plane.getProperty("aviao:decola") === true,
    decolando: plane.getProperty("aviao:decolando") === true,
    noChao: plane.isOnGround,
    naAgua: plane.getProperty("aviao:agua") === true,
  });
  fases.set(plane.id, r.est);
  if (r.levitar) plane.addEffect("levitation", 20, { amplifier: 1, showParticles: false });
  setProp(plane, "aviao:voando", r.voando);
  if (r.empuxo) thrust(plane);
  const puxar = !!pilot && plane.isOnGround;
  if (puxando.get(plane.id) !== puxar) {
    puxando.set(plane.id, puxar);
    plane.triggerEvent(puxar ? "aviao:puxar_liga" : "aviao:puxar_desliga");
  }
}

function aviaoDoPiloto(player) {
  const plane = player.getComponent("minecraft:riding")?.entityRidingOn;
  if (!plane || !plane.isValid || !plane.matches({ families: ["plane"] })) return undefined;
  return pilotOf(plane)?.id === player.id ? plane : undefined;
}

function textoBarra(plane, player) {
  const tanque = tanqueDe(plane);
  if (tanque <= 0) return { translate: "aviao.barra.sem_combustivel" };
  const m = multEfetivo(multAviao(selectedSlot(player), turboDe(plane)), tremDe(plane));
  const tempo = formatTempo(tanque); // o mesmo número da tela e do item; não muda com a velocidade escolhida
  if (tanque < 0.1 * TANQUE_MAX) return { translate: "aviao.barra.acabando", with: [tempo] };
  return { translate: "aviao.barra.voo", with: [formatMult(m, player.clientSystemInfo.locale), tempo] };
}

// Barra de ação do piloto (velocidade e combustível) e trava no chão sem combustível, como a do buggy.
mc.system.runInterval(() => {
  for (const player of mc.world.getPlayers()) {
    try {
      const plane = aviaoDoPiloto(player);
      if (!plane) continue;
      player.onScreenDisplay.setActionBar(textoBarra(plane, player));
      const travado = travadoNoChao({
        temCombustivel: temCombustivel(plane), noChao: plane.isOnGround, naAgua: plane.getProperty("aviao:agua") === true,
      });
      if (travado) plane.addEffect("slowness", 10, { amplifier: 255, showParticles: false });
      else plane.removeEffect("slowness");
    } catch (e) {
      log("barra de ação", e);
    }
  }
}, 5);

// 1x por segundo, só aviões com piloto: libera a decolagem, plana sem
// combustível e deixa os flutuadores lentos em terra.
mc.system.runInterval(() => {
  for (const player of mc.world.getPlayers()) {
    try {
      const plane = aviaoDoPiloto(player);
      if (!plane) continue;
      // o que ficou no espaço de combustível vai entrando no tanque conforme esvazia
      abastecerAviao(plane, (item) => {
        const sobra = player.getComponent("minecraft:inventory").container.addItem(item);
        if (sobra) plane.dimension.spawnItem(sobra, player.location);
      });
      const sit = situacao(plane);
      // rodar no chão e a corrida da decolagem gastam; no ar (thrust) e na água (passoBarco) já gastavam
      const l = plane.location;
      const gasto = sit.temCombustivel && !sit.naAgua && fases.get(plane.id)?.fase !== "voo" ? gastoNoChao(ultimaPos.get(plane.id), l) : 0;
      ultimaPos.set(plane.id, { x: l.x, z: l.z });
      if (gasto > 0) gastarTempo(plane, gasto);
      salvarTanque(plane);
      const decola = podeDecolar(sit);
      if (plane.getProperty("aviao:decola") !== decola) plane.setProperty("aviao:decola", decola);
      if (!plane.isOnGround && !sit.naAgua && !sit.temCombustivel) {
        plane.addEffect("slow_falling", 30, { amplifier: 0, showParticles: false });
      }
    } catch (e) {
      log("conferência por segundo", e);
    }
  }
}, 20);

// Água: o avião vira barco (lib/agua.js). O minecraft:buoyant segura na
// superfície; o script faz o resto, por tick:
// - aviao:agua diz ao voo (lib/decolagem.js) que o avião está "pousado" (sem empuxo);
// - acelerador com W, freio/ré com S, embalo ao soltar; vira atrás da câmera;
// - flutuador rápido + olhar um pouco para cima: liga aviao:decolando, que leva o
//   voo direto à subida, com impulso para cima.
// O andar de mob na água é 0 (underwater_movement) para não brigar com o script.
const barco = new Map(); // planeId -> { v, yaw, decolando }
const testeAgua = new Map(); // planeId -> { f, pitch, ate } (scriptevent aviao:teste_agua)

function setProp(plane, nome, valor) {
  if (plane.getProperty(nome) !== valor) plane.setProperty(nome, valor);
}

function entradaDoPiloto(plane, sit) {
  const t = testeAgua.get(plane.id);
  if (t && mc.system.currentTick <= t.ate) return { f: t.f, pitch: t.pitch, yaw: plane.getRotation().y, teste: true };
  if (t) testeAgua.delete(plane.id);
  if (!sit.pilot) return undefined;
  return {
    f: sit.pilot.inputInfo.getMovementVector().y,
    pitch: sit.pilot.getViewDirection().y,
    yaw: sit.pilot.getRotation().y,
  };
}

function passoBarco(plane) {
  const agua = isOnWater(plane);
  setProp(plane, "aviao:agua", agua);
  if (!agua) {
    barco.delete(plane.id);
    setProp(plane, "aviao:decolando", false);
    return;
  }
  const sit = situacao(plane);
  const ent = entradaDoPiloto(plane, sit);
  if (!ent) { // sem piloto: só boia
    barco.delete(plane.id);
    setProp(plane, "aviao:decolando", false);
    return;
  }
  let b = barco.get(plane.id);
  if (!b) { // chegou na água: mantém o embalo do pouso
    const v0 = plane.getVelocity();
    b = { v: Math.hypot(v0.x, v0.z), yaw: plane.getRotation().y, decolando: 0 };
    barco.set(plane.id, b);
  }
  const est = { trem: sit.trem, temCombustivel: sit.temCombustivel };
  b.v = passoAgua({ v: b.v, f: ent.f, ...est });
  b.yaw = girar(b.yaw, ent.yaw, AGUA.GIRO);
  if (ent.f > 0.1 && sit.temCombustivel && mc.system.currentTick % 2 === 0) gastarEmpuxo(plane, 1);
  const d = direcao(b.yaw);
  const topo = topoDaAgua(plane);
  // decolando: a vertical fica com a levitação; senão segura no calado
  const vy = b.decolando > 0 || topo === undefined ? plane.getVelocity().y : vySuperficie(plane.location.y, topo);
  plane.setRotation({ x: 0, y: b.yaw });
  plane.clearVelocity();
  if (b.decolando > 0) b.decolando--;
  if (b.decolando === 0 && querDecolar({ v: b.v, pitch: ent.pitch, ...est })) {
    b.decolando = 40; // 2 s para sair da água; se não sair, volta a ser barco
    setProp(plane, "aviao:decolando", true);
    plane.addEffect("levitation", 20, { amplifier: 1, showParticles: false });
    plane.applyImpulse({ x: d.x * b.v, y: 0.5, z: d.z * b.v });
  } else {
    if (b.decolando === 0) setProp(plane, "aviao:decolando", false);
    plane.applyImpulse({ x: d.x * b.v, y: vy, z: d.z * b.v });
  }
  if (ent.teste && mc.system.currentTick % 5 === 0) {
    const l = plane.location;
    console.warn(`[aviao] teste_agua v=${b.v.toFixed(3)} y=${l.y.toFixed(3)} x=${l.x.toFixed(2)} z=${l.z.toFixed(2)} decolando=${b.decolando}`);
  }
}

// Sem piloto no ar (pulou do avião): queda lenta até o chão, que não quebra mais o avião.
function cairDevagar(plane) {
  const riders = plane.getComponent("minecraft:rideable")?.getRiders() ?? [];
  const temPiloto = riders.some((r) => r.typeId === "minecraft:player");
  const naAgua = plane.getProperty("aviao:agua") === true;
  if (!quedaSemPiloto({ temPiloto, noChao: plane.isOnGround, naAgua })) return;
  const v = plane.getVelocity();
  const vy = vyQueda(v.y);
  if (vy === null) return;
  plane.clearVelocity();
  plane.applyImpulse({ x: v.x, y: vy, z: v.z });
}

mc.system.runInterval(() => {
  // só os pilotados e os soltos (veiculos_jogo.js), mais os de teste da água
  const planes = veiculosDaVez().filter((v) => v.matches({ families: ["plane"] }));
  for (const [id, t] of testeAgua) if (t.e?.isValid && !planes.some((p) => p.id === id)) planes.push(t.e);
  for (const plane of planes) {
    try {
      if (!plane.isValid) continue;
      passoBarco(plane);
      passoVooJogo(plane);
      cairDevagar(plane);
    } catch (e) {
      log("barco", e);
    }
  }
}, 1);

// Teste sem piloto: /execute as @e[family=plane,...] run scriptevent aviao:teste_agua <ticks> <frente> <pitch>
mc.system.afterEvents.scriptEventReceive.subscribe((ev) => {
  if (ev.id !== "aviao:teste_agua" || !ev.sourceEntity) return;
  const [ticks, f, pitch] = ev.message.split(" ").map(Number);
  testeAgua.set(ev.sourceEntity.id, { e: ev.sourceEntity, f: f || 0, pitch: pitch || 0, ate: mc.system.currentTick + (ticks || 100) });
  console.warn(`[aviao] teste_agua início ${ev.message}`);
});

// Soco de jogador tira as caronas mob do avião (o piloto nunca sai). Com alguém a
// bordo o damage_sensor não deixa o soco quebrar o avião.
mc.world.afterEvents.entityHitEntity.subscribe((ev) => {
  try {
    const plane = ev.hitEntity;
    if (ev.damagingEntity?.typeId !== "minecraft:player") return;
    if (!plane?.isValid || !plane.matches({ families: ["plane"] })) return;
    const rideable = plane.getComponent("minecraft:rideable");
    if (!rideable) return;
    for (const rider of rideable.getRiders()) {
      if (!rider?.isValid || rider.typeId === "minecraft:player") continue;
      rideable.ejectRider(rider);
    }
  } catch (e) {
    log("ejetar caronas", e);
  }
});

// Veículo saiu do mundo (quebrou ou o chunk descarregou): esquece o estado em memória.
// O tanque volta da entidade quando ela carregar de novo.
mc.world.afterEvents.entityRemove.subscribe((ev) => {
  const id = ev.removedEntityId;
  fases.delete(id);
  puxando.delete(id);
  ultimaPos.delete(id);
  barco.delete(id);
  testeAgua.delete(id);
  esquecer(id);
});

instalarTela({ ehCombustivel, medidor, abastecer: abastecerAviao, aoQuebrar: soltarItemDoAviao });
instalarItem();
instalarVeiculos();
instalarSons();
instalarHangar();
