// Girocóptero (voo todo por script, lib/giro.js) e buggy (anda como o rover).
import * as mc from "@minecraft/server";
import { GIRO, passoGiro, vyGiro, motorTrabalhando, efeitosGiro } from "./lib/giro.js";
import { girar, direcao, vySuperficie } from "./lib/agua.js";
import { formatTempo, formatMult, TANQUE_MAX } from "./lib/combustivel.js";
import { presetFor } from "./lib/voo.js";
import { meioDe, passoLancha, passoRumo, vyLancha, gastoPorSegundo, pose } from "./lib/lancha.js";
import { isOnWater, topoDaAgua } from "./agua_jogo.js";
import { pilotoDe } from "./tela_jogo.js";
import { temCombustivel, tanqueDe, gastarEmpuxo, gastarTempo, abastecerAviao, salvarTanque } from "./combustivel_jogo.js";
import { BALAO, passoBalao, vyBalao, gastoBalao } from "./lib/balao.js";
import { log, registro } from "./lib/log.js";
import { lentidaoBuggy, gastoNoChao, tipoDe, proximoQuieto, soltoTerminou } from "./lib/veiculos.js";

const GIROCOPTERO = "aviao:girocoptero";
const BUGGY = "aviao:buggy";
const LANCHA_ID = "aviao:lancha";
const BALAO_ID = "aviao:balao";

const voo = new Map(); // id -> { v, yaw }
const barcos = new Map(); // lancha id -> { v, yaw, pos, mult }
const teste = new Map(); // id -> { f, espaco, ate } (scriptevent aviao:teste_veiculo)
const ultimaPos = new Map(); // buggy id -> posição 1 s atrás
const baloes = new Map(); // balão id -> { v, yaw }

function setProp(e, nome, valor) {
  if (e.getProperty(nome) !== valor) e.setProperty(nome, valor);
}

function entrada(g) {
  const t = teste.get(g.id);
  if (t && mc.system.currentTick <= t.ate) return { f: t.f, espaco: t.espaco, yaw: g.getRotation().y, slot: t.slot, teste: true };
  if (t) teste.delete(g.id);
  const p = pilotoDe(g);
  if (!p) return undefined;
  const mv = p.inputInfo.getMovementVector();
  // O pulo de quem está montado pode chegar por 3 caminhos; vale qualquer um.
  const botao = p.inputInfo.getButtonState(mc.InputButton.Jump) === mc.ButtonState.Pressed;
  const evento = pulando.get(p.id) === true;
  const pulo = p.isJumping === true;
  return { f: mv.y, espaco: botao || evento || pulo, yaw: p.getRotation().y, slot: p.selectedSlotIndex };
}

// Estado do Jump pelo evento playerButtonInput (playerId -> apertado).
const pulando = new Map();

function passoGirocoptero(g) {
  const agua = isOnWater(g);
  setProp(g, "aviao:agua", agua);
  const noAr = !g.isOnGround && !agua;
  let ent = entrada(g);
  const semPiloto = !ent;
  if (!ent) {
    if (!noAr) { voo.delete(g.id); return; } // parado no chão ou boiando: física normal
    ent = { f: 0, espaco: false, yaw: g.getRotation().y, slot: 4 }; // piloto saiu no ar: cai rápido
  }
  const temComb = temCombustivel(g);
  const trem = g.getProperty("aviao:trem") ?? "rodas";
  let e = voo.get(g.id);
  if (!e) {
    const v0 = g.getVelocity();
    e = { v: Math.hypot(v0.x, v0.z), yaw: g.getRotation().y };
    voo.set(g.id, e);
  }
  e.v = passoGiro({ v: e.v, f: ent.f, noAr, temCombustivel: temComb });
  e.yaw = girar(e.yaw, ent.yaw, GIRO.GIRO);
  let vy = vyGiro({ espaco: ent.espaco, noAr, temCombustivel: temComb, naAgua: agua, trem, semPiloto, f: ent.f });
  if (vy === null) {
    const topo = agua ? topoDaAgua(g) : undefined;
    vy = topo === undefined ? g.getVelocity().y : vySuperficie(g.location.y, topo);
  }
  if (temComb && motorTrabalhando({ espaco: ent.espaco, f: ent.f, noAr }) && mc.system.currentTick % 2 === 0) {
    gastarEmpuxo(g, 1); // 1 s de tanque por segundo, como o avião a 1,0x
  }
  const d = direcao(e.yaw);
  g.setRotation({ x: 0, y: e.yaw });
  // Horizontal por impulso (como o barco do avião, que anda com piloto). A vertical
  // vai também por efeito (levitação), que o jogo de quem pilota simula:
  // montado, o impulso do servidor sozinho não fazia subir.
  const ef = efeitosGiro({ vy, noAr, semPiloto });
  const vyAtual = g.getVelocity().y;
  const vyImpulso = ef.levitacao ? Math.max(vyAtual, vy) : vy;
  if (ef.knockback) g.applyKnockback({ x: d.x * e.v, z: d.z * e.v }, vy);
  else {
    g.clearVelocity();
    g.applyImpulse({ x: d.x * e.v, y: vyImpulso, z: d.z * e.v });
  }
  if (ef.levitacao) g.addEffect("levitation", 5, { amplifier: GIRO.AMP_LEVITACAO, showParticles: false });
  else g.removeEffect("levitation");
  if (ent.teste && mc.system.currentTick % 5 === 0) {
    const l = g.location;
    console.warn(`[aviao] teste_veiculo v=${e.v.toFixed(3)} vy=${vy.toFixed(3)} y=${l.y.toFixed(3)} x=${l.x.toFixed(2)} z=${l.z.toFixed(2)} noAr=${noAr} agua=${agua}`);
  }
}

// Lancha (lib/lancha.js): barco a motor todo por script.
function passoLanchaJogo(l) {
  const naAgua = isOnWater(l);
  setProp(l, "aviao:agua", naAgua);
  const meio = meioDe({ naAgua, noChao: l.isOnGround });
  const ent = entrada(l);
  if (!ent) {
    barcos.delete(l.id);
    setProp(l, "aviao:planeio", 0);
    setProp(l, "aviao:curva", 0);
    return;
  }
  const temComb = temCombustivel(l);
  const mult = presetFor(ent.slot ?? 4, l.getProperty("aviao:turbo") === true);
  const pos = l.location;
  let e = barcos.get(l.id);
  if (!e) {
    const v0 = l.getVelocity();
    e = { v: Math.hypot(v0.x, v0.z), yaw: l.getRotation().y, pos };
    barcos.set(l.id, e);
  }
  const vReal = Math.hypot(pos.x - e.pos.x, pos.z - e.pos.z);
  e.pos = pos;
  e.mult = mult;
  e.v = passoLancha({ v: e.v, f: ent.f, mult, temCombustivel: temComb, meio, vReal });
  const r = passoRumo({ yaw: e.yaw, alvo: ent.yaw, v: e.v, meio });
  e.yaw = r.yaw;
  const vy = vyLancha({ y: pos.y, topoAgua: naAgua ? topoDaAgua(l) : undefined, vyAtual: l.getVelocity().y });
  const d = direcao(e.yaw);
  l.setRotation({ x: 0, y: e.yaw });
  l.clearVelocity();
  l.applyImpulse({ x: d.x * e.v, y: vy, z: d.z * e.v });
  if (mc.system.currentTick % 2 === 0) {
    const gasto = gastoPorSegundo({ f: ent.f, mult, meio, temCombustivel: temComb });
    if (gasto > 0) gastarTempo(l, gasto / 10);
    const p = pose({ v: e.v, virou: r.virou, meio });
    setProp(l, "aviao:planeio", p.planeio);
    setProp(l, "aviao:curva", p.curva);
  }
  if (ent.teste && mc.system.currentTick % 5 === 0) {
    console.warn(`[aviao] teste_lancha v=${e.v.toFixed(3)} mult=${mult} y=${pos.y.toFixed(3)} x=${pos.x.toFixed(2)} z=${pos.z.toFixed(2)} meio=${meio}`);
  }
}

// Balão (lib/balao.js): 6 lugares, sobe no espaço e desce solto.
function passoBalaoJogo(b) {
  const agua = isOnWater(b);
  setProp(b, "aviao:agua", agua);
  const noAr = !b.isOnGround && !agua;
  let ent = entrada(b);
  if (!ent) {
    setProp(b, "aviao:queimando", false);
    if (!noAr) { baloes.delete(b.id); return; } // pousado: física normal
    ent = { f: 0, espaco: false, yaw: b.getRotation().y }; // vazio no ar: desce devagar
  }
  const temComb = temCombustivel(b);
  let e = baloes.get(b.id);
  if (!e) {
    const v0 = b.getVelocity();
    e = { v: Math.hypot(v0.x, v0.z), yaw: b.getRotation().y };
    baloes.set(b.id, e);
  }
  e.v = passoBalao({ v: e.v, f: ent.f, noAr, naAgua: agua, temCombustivel: temComb });
  e.yaw = girar(e.yaw, ent.yaw, BALAO.GIRO);
  let vy = vyBalao({ espaco: ent.espaco, noAr, temCombustivel: temComb });
  const queimando = vy !== null && vy > 0;
  setProp(b, "aviao:queimando", queimando);
  if (vy === null) {
    const topo = agua ? topoDaAgua(b) : undefined;
    vy = topo === undefined ? b.getVelocity().y : vySuperficie(b.location.y, topo);
  }
  if (temComb && mc.system.currentTick % 20 === 0) {
    const gasto = gastoBalao({ espaco: queimando, noAr });
    if (gasto > 0) gastarTempo(b, gasto);
  }
  const d = direcao(e.yaw);
  b.setRotation({ x: 0, y: e.yaw });
  const ef = efeitosGiro({ vy, noAr });
  const vyImpulso = ef.levitacao ? Math.max(b.getVelocity().y, vy) : vy;
  b.clearVelocity();
  b.applyImpulse({ x: d.x * e.v, y: vyImpulso, z: d.z * e.v });
  if (ef.levitacao) b.addEffect("levitation", 5, { amplifier: BALAO.AMP_LEVITACAO, showParticles: false });
  else b.removeEffect("levitation");
  if (queimando && mc.system.currentTick % 3 === 0) {
    const l = b.location; // boca do queimador: 3,5 blocos acima do fundo do cesto, acima das cabeças
    try { b.dimension.spawnParticle("minecraft:basic_flame_particle", { x: l.x, y: l.y + 3.6, z: l.z }); } catch {}
  }
  if (ent.teste && mc.system.currentTick % 5 === 0) {
    const l = b.location;
    console.warn(`[aviao] teste_balao v=${e.v.toFixed(3)} vy=${vy.toFixed(3)} y=${l.y.toFixed(3)} x=${l.x.toFixed(2)} z=${l.z.toFixed(2)} noAr=${noAr} agua=${agua}`);
  }
}

function abastecerComPiloto(v, piloto) {
  abastecerAviao(v, (item) => {
    const sobra = piloto.getComponent("minecraft:inventory").container.addItem(item);
    if (sobra) v.dimension.spawnItem(sobra, piloto.location);
  });
  salvarTanque(v);
}

function textoBarra(v, player) {
  const t = tanqueDe(v);
  if (t <= 0) return { translate: "aviao.barra.sem_combustivel" };
  if (v.typeId === LANCHA_ID) {
    const e = barcos.get(v.id);
    const mult = e?.mult ?? 1;
    return { translate: "aviao.barra.lancha", with: [formatMult(mult, player.clientSystemInfo.locale), String(Math.round((e?.v ?? 0) * 20)), formatTempo(t)] };
  }
  const tempo = formatTempo(t); // o mesmo número da tela e do item
  if (t < 0.1 * TANQUE_MAX) return { translate: "aviao.barra.acabando", with: [tempo] };
  return { translate: "aviao.barra.veiculo", with: [tempo] };
}

// Quem roda neste tick (sugestão 0.2): os veículos com jogador montado, em qualquer
// dimensão, mais os "soltos" (o piloto saiu, ou acabou de ser colocado) até assentarem.
// Veículo estacionado não custa nada.
const soltos = new Map(); // id -> { e, quietos }
let montados = new Map(); // id -> entidade, do tick anterior
let rodada = { tick: -1, lista: [] };

export function marcarSolto(e) {
  if (e?.isValid && !soltos.has(e.id)) soltos.set(e.id, { e, quietos: 0 });
}

export function veiculosDaVez() {
  const tick = mc.system.currentTick;
  if (rodada.tick === tick) return rodada.lista;
  const agora = new Map();
  for (const p of mc.world.getPlayers()) {
    const v = p.getComponent("minecraft:riding")?.entityRidingOn;
    if (v?.isValid && tipoDe(v.typeId)) agora.set(v.id, v);
  }
  for (const [id, e] of montados) if (!agora.has(id)) marcarSolto(e);
  for (const id of agora.keys()) soltos.delete(id);
  montados = agora;
  const lista = [...agora.values()];
  for (const [id, t] of teste) if (t.e?.isValid && tick <= t.ate && !agora.has(id)) lista.push(t.e);
  for (const [id, s] of soltos) {
    if (!s.e.isValid) { soltos.delete(id); continue; }
    if (!teste.has(id)) lista.push(s.e);
    s.quietos = proximoQuieto(s.quietos, s.e.isOnGround || isOnWater(s.e));
    if (soltoTerminou(s.quietos)) soltos.delete(id); // roda uma última vez neste tick
  }
  rodada = { tick, lista };
  return lista;
}

const doTipo = (tipo) => veiculosDaVez().filter((v) => v.typeId === tipo);

export function instalarVeiculos() {
  // recém-colocado (ou carregado por script): roda até assentar
  mc.world.afterEvents.entitySpawn.subscribe((ev) => {
    try {
      if (!tipoDe(ev.entity.typeId)) return;
      marcarSolto(ev.entity);
      registro("nasceu", ev.entity, `causa=${ev.cause}`);
    } catch (e) { log("veículo novo", e); }
  });
  // volta de área descarregada (ou troca de dimensão): par do "removido", que também sai nesses casos
  mc.world.afterEvents.entityLoad.subscribe((ev) => {
    try { if (tipoDe(ev.entity.typeId)) registro("voltou", ev.entity); } catch (e) { log("veículo que voltou", e); }
  });
  mc.world.beforeEvents.entityRemove.subscribe((ev) => {
    try { if (tipoDe(ev.removedEntity.typeId)) registro("removido", ev.removedEntity); } catch (e) { log("veículo removido", e); }
  });
  mc.world.afterEvents.playerButtonInput.subscribe((ev) => {
    try { pulando.set(ev.player.id, ev.newButtonState === mc.ButtonState.Pressed); } catch (e) { log("botão de pulo", e); }
  }, { buttons: [mc.InputButton.Jump] });

  // voo do girocóptero, todo tick
  mc.system.runInterval(() => {
    for (const g of doTipo(GIROCOPTERO)) {
      try { if (g.isValid) passoGirocoptero(g); } catch (e) { log("girocóptero", e); }
    }
    for (const l of doTipo(LANCHA_ID)) {
      try { if (l.isValid) passoLanchaJogo(l); } catch (e) { log("lancha", e); }
    }
    for (const b of doTipo(BALAO_ID)) {
      try { if (b.isValid) passoBalaoJogo(b); } catch (e) { log("balão", e); }
    }
  }, 1);

  // 1x por segundo: abastecer do espaço de combustível, gasto e trava do buggy
  mc.system.runInterval(() => {
    for (const v of [...doTipo(GIROCOPTERO), ...doTipo(BUGGY), ...doTipo(LANCHA_ID), ...doTipo(BALAO_ID)]) {
      try {
        if (!v.isValid) continue;
        const p = pilotoDe(v);
        if (!p) {
          ultimaPos.delete(v.id);
          if (teste.has(v.id)) { // teste sem piloto: abastece do espaço de combustível também
            abastecerAviao(v, (item) => v.dimension.spawnItem(item, v.location));
            salvarTanque(v);
          }
          continue;
        }
        abastecerComPiloto(v, p);
        if (v.typeId !== BUGGY) continue;
        if (!temCombustivel(v)) continue; // a lentidão vem do laço de 5 ticks
        const l = v.location, a = ultimaPos.get(v.id);
        ultimaPos.set(v.id, { x: l.x, z: l.z });
        const gasto = gastoNoChao(a, l);
        if (gasto > 0) gastarTempo(v, gasto);
      } catch (e) {
        log("veículo por segundo", e);
      }
    }
  }, 20);

  // buggy pilotado: sem combustível não anda; na água não vira barco
  mc.system.runInterval(() => {
    for (const v of doTipo(BUGGY)) {
      try {
        if (!pilotoDe(v)) continue;
        const nivel = lentidaoBuggy({ naAgua: isOnWater(v), temCombustivel: temCombustivel(v) });
        if (nivel === null) v.removeEffect("slowness");
        else v.addEffect("slowness", 10, { amplifier: nivel, showParticles: false });
      } catch (e) {
        log("buggy na água", e);
      }
    }
  }, 5);

  // barra de ação de quem pilota
  mc.system.runInterval(() => {
    for (const p of mc.world.getPlayers()) {
      try {
        const v = p.getComponent("minecraft:riding")?.entityRidingOn;
        if (!v?.isValid || ![GIROCOPTERO, BUGGY, LANCHA_ID, BALAO_ID].includes(v.typeId)) continue;
        if (pilotoDe(v)?.id === p.id) p.onScreenDisplay.setActionBar(textoBarra(v, p));
      } catch (e) {
        log("barra do veículo", e);
      }
    }
  }, 5);

  // Teste sem piloto: /execute as @e[type=aviao:girocoptero] run scriptevent aviao:teste_veiculo <ticks> <frente> <espaço 0|1>
  mc.system.afterEvents.scriptEventReceive.subscribe((ev) => {
    if (ev.id !== "aviao:teste_veiculo" || !ev.sourceEntity) return;
    const [ticks, f, espaco] = ev.message.split(" ").map(Number);
    const slot = Number(ev.message.split(" ")[3] ?? 4);
    teste.set(ev.sourceEntity.id, { e: ev.sourceEntity, f: f || 0, espaco: espaco === 1, slot, ate: mc.system.currentTick + (ticks || 100) });
    console.warn(`[aviao] teste_veiculo início ${ev.message}`);
  });
}
