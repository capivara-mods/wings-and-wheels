#!/usr/bin/env python3
"""Os cinco veículos: esculturas de tools/modelos -> geometria do Bedrock, uma textura por cor e a aparência no cliente
(luzes que piscam, vidro, partes que mexem). Os oito aviões antigos usam o mesmo modelo.

Uso: python3 tools/gerar_modelos.py
"""
import importlib
import json
import shutil
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RP = ROOT / 'Aviaore'
sys.path.insert(0, str(ROOT / 'tools/modelos'))
from kit import FACES, hx, luz, mix, monta, mul  # noqa: E402
from pecas import CORANTES  # noqa: E402

CORES = ['padrao', *CORANTES]  # a posição é o valor de aviao:cor (scripts/lib/cores.js)
AVIOES = ['plane', 'plane_oak', 'plane_spruce', 'plane_birch', 'plane_cherry', 'plane_dark_oak', 'plane_jungle', 'plane_acacia']

BAU = {'bau': "q.property('aviao:bau')"}
TREM = {'rodas': "q.property('aviao:trem') == 'rodas'", 'flutuadores': "q.property('aviao:trem') == 'flutuadores'"}
NOITE = '(q.time_of_day < 0.25 || q.time_of_day > 0.75)'   # meia-noite = 0, nascer = 0.25, pôr do sol = 0.75
PLANEIO = "q.property('aviao:planeio')"
# parte -> quando aparece (vale também para o que estiver preso nela)
PARTES = {
    'aviao': {**TREM, **BAU},
    'girocoptero': {**TREM, **BAU, 'disco_helice': 'q.has_rider', 'disco_rotor': 'q.has_rider'},
    'buggy': BAU,
    'lancha': {**BAU, 'espuma': f"q.property('aviao:agua') && {PLANEIO} > 0"},
    'balao': {**BAU, 'chama': "q.property('aviao:queimando')"},
}

# v.curva: de -1 (virando à esquerda) a 1 (à direita), pela volta que o veículo dá, suavizada
CURVA = {'initialize': ['v.yaw = 0;', 'v.curva = 0;'], 'pre_animation': [
    't.giro = math.min_angle(q.body_y_rotation - v.yaw) / math.max(q.delta_time, 0.005);', 'v.yaw = q.body_y_rotation;',
    'v.curva = math.lerp(v.curva, math.clamp(t.giro / 60, -1, 1), math.min(q.delta_time * 5, 1));']}


def gira(raio):
    """Roda no próprio eixo conforme anda: a do buggy de 6 px sempre girou 150 graus por passo."""
    return f'q.modified_distance_moved * {round(900 / raio)}'


CHAO = "!q.property('aviao:voando')"
VOO = "q.property('aviao:voando')"
# veículo -> animação -> (quando toca, ossos). Giro x e y do Bedrock têm o sinal contrário da página 3D.
ANIMS = {
    'aviao': {
        # no chão: nariz levemente para cima (bequilha), hélice e rodas giram conforme anda
        'chao': (CHAO, {'bone': {'rotation': [-2.5, 0, 0]}, 'helice': {'rotation': [0, 0, 'q.modified_distance_moved * 1200']},
                        'roda_e': {'rotation': [gira(5), 0, 0]}, 'roda_d': {'rotation': [gira(5), 0, 0]},
                        'leme': {'rotation': [0, 'v.curva * -14', 0]}}),
        # no ar: inclinado com o olhar do piloto e para dentro da curva; ailerons, leme e profundor acompanham
        'voo': (VOO, {'helice': {'rotation': [0, 0, 'q.life_time * 2000']}, 'root': {'rotation': ['q.target_x_rotation', 0, 0]},
                      'bone': {'rotation': [0, 0, 'v.curva * -14']},
                      'aileron_d': {'rotation': ['v.curva * 16', 0, 0]}, 'aileron_e': {'rotation': ['v.curva * -16', 0, 0]},
                      'leme': {'rotation': [0, 'v.curva * -14', 0]},
                      'profundor': {'rotation': ['math.clamp(q.target_x_rotation * -0.4, -14, 14)', 0, 0]}})},
    'girocoptero': {
        'rotor': (None, {'rotor': {'rotation': [0, 'q.has_rider ? q.life_time * 900 : 0', 0]},
                         'helice': {'rotation': ['q.has_rider ? q.life_time * 1400 : 0', 0, 0]},
                         'bone': {'rotation': [0, 0, 'q.is_on_ground ? 0 : v.curva * -8']}})},
    'buggy': {
        # as da frente e o volante viram na curva; a antena balança quando anda
        'rodas': (None, {'roda_te': {'rotation': [gira(8), 0, 0]}, 'roda_td': {'rotation': [gira(8), 0, 0]},
                         'roda_fe': {'rotation': [gira(6), 'v.curva * 24', 0]}, 'roda_fd': {'rotation': [gira(6), 'v.curva * 24', 0]},
                         'volante': {'rotation': [0, 0, 'v.curva * -70']},
                         'antena': {'rotation': ['math.sin(q.life_time * 340) * 7 * math.min(q.modified_move_speed, 1)', 0,
                                                 'math.sin(q.life_time * 250) * 5 * math.min(q.modified_move_speed, 1)']}})},
    'lancha': {
        'helice': (None, {'helice': {'rotation': [0, 0, f'q.has_rider ? q.life_time * (400 + 500 * {PLANEIO}) : 0']},
                          'volante': {'rotation': [0, 0, "q.property('aviao:curva') * 35"]},
                          'bandeira': {'rotation': [0, f'math.sin(q.life_time * (115 + 115 * {PLANEIO})) * (6 + 5 * {PLANEIO})', 0]},
                          'bandeira2': {'rotation': [0, f'math.sin(q.life_time * (115 + 115 * {PLANEIO}) - 63) * (10 + 8 * {PLANEIO})', 0]},
                          'espuma': {'scale': [1, 1, '1 + math.sin(q.life_time * 515) * 0.06']}}),
        'pose': (None, {'bone': {
            'rotation': [f'-2 * {PLANEIO}', 0, f"5 * q.property('aviao:curva') + (q.property('aviao:agua') && {PLANEIO} == 0 ? math.sin(q.life_time * 90) * 1.5 : 0)"],
            'position': [0, "q.property('aviao:agua') ? math.sin(q.life_time * 70) * 0.5 : 0", 0]}})},
    'balao': {
        # o envelope e as flâmulas balançam de leve; a chama pulsa
        'balanco': (None, {'envelope': {'rotation': ['math.sin(q.life_time * 40) * 1.2', 0, 'math.cos(q.life_time * 33) * 1.2']},
                           'chama': {'scale': [1, '1 + math.sin(q.life_time * 900) * 0.18', 1]},
                           'flamulas': {'rotation': ['math.sin(q.life_time * 120) * 1.6', 'math.sin(q.life_time * 52) * 1.5',
                                                     'math.sin(q.life_time * 97) * 1.6']}})},
}


def escrever(caminho, dados, recuo=2):
    caminho.parent.mkdir(parents=True, exist_ok=True)
    caminho.write_text(json.dumps(dados, indent=recuo, ensure_ascii=False, separators=None if recuo else (',', ':')) + '\n')


def esculpe(nome, cor):
    """O veículo numa cor. Cada luz ganha a lâmpada apagada e, por cima, a acesa (que a animação mostra e esconde)."""
    v = getattr(importlib.import_module(nome), nome)(cor)
    for o in [o for o in v.o.values() if o.tipo == 'pisca']:
        p, c = o.pl[0], hx(o.luz[0])
        p['cor'] = mul(c, .5)
        v.osso('acesa_' + o.nome, o.piv, o.nome).placa([q - .15 for q in p['o']], [t + .3 for t in p['s']], luz(mix(c, '#ffffff', .5)))
    return v


def limpa(n):
    n = round(n, 3) + 0.0
    return int(n) if n == int(n) else n


def cubo(c):
    """Da página (x para a direita) para o arquivo do Bedrock (x espelhado), igual ao exportador do Blockbench."""
    x, y, z, w, h, d, faces, *giro = c
    uv = {}
    for f, r in zip(FACES, faces):
        if r is None:
            continue
        u, v, us, vs = r
        uv[f] = {'uv': [u + us, v + vs], 'uv_size': [-us, -vs]} if f in ('up', 'down') else {'uv': [u, v], 'uv_size': [us, vs]}
    q = {'origin': [limpa(-(x + w)), limpa(y), limpa(z)], 'size': [limpa(w), limpa(h), limpa(d)]}
    if giro:
        r, p = giro
        q |= {'pivot': [limpa(-p[0]), limpa(p[1]), limpa(p[2])], 'rotation': [limpa(-r[0]), limpa(-r[1]), limpa(r[2])]}
    return q | {'uv': uv}


# o avião inclina em volta dos olhos do piloto: em volta do chão, a cabine ia para a frente da câmera
PIVO = {'aviao': [0, 31.7, 4]}


def geometria(nome, g):
    ossos, longe, alto = [{'name': 'root', 'pivot': PIVO.get(nome, [0, 0, 0])}], 0, 0
    for o in g['b']:
        b = {'name': 'bone' if o['n'] == 'corpo' else o['n'], 'parent': {None: 'root', 'corpo': 'bone'}.get(o['p'], o['p']),
             'pivot': [limpa(-o['o'][0]), limpa(o['o'][1]), limpa(o['o'][2])]}
        if o['t'] == 'pisca':
            b['locators'] = {o['n']: b['pivot']}
        cubos = [cubo(c) for c in o['c'] if any(c[6])]
        if cubos:
            b['cubes'] = cubos
        for c in o['c']:
            longe = max(longe, abs(c[0]), abs(c[0] + c[3]), abs(c[2]), abs(c[2] + c[5]))
            alto = max(alto, c[1] + c[4])
        ossos.append(b)
    larg, alt = round(longe / 8 + 1.5, 1), round(alto / 16 + 1.5, 1)
    return {'format_version': '1.12.0', 'minecraft:geometry': [{'description': {
        'identifier': f'geometry.aviao_{nome}', 'texture_width': g['w'], 'texture_height': g['h'],
        'visible_bounds_width': larg, 'visible_bounds_height': alt, 'visible_bounds_offset': [0, round(alt / 2 - .5, 2), 0]}, 'bones': ossos}]}


def filhos(ossos, nome):
    return [nome] + [n for b in ossos if b.get('parent') == nome for n in filhos(ossos, b['name'])]


def controladores(nome, g, ossos):
    """Vidro num material translúcido; no balão, o tecido vai num segundo controlador, aceso por dentro, quando a chama está ligada."""
    quem = {n: quando for p, quando in PARTES[nome].items() for n in filhos(ossos, p)}
    quem |= {b['name']: ' && '.join([NOITE, *([quem[b['name']]] if b['name'] in quem else [])]) for b in ossos if b['name'].startswith('acesa_')}
    vis = [{'*': True}] + [{n: quando} for n, quando in quem.items()]
    vidros = [o['n'] for o in g['b'] if o['t'] == 'vidro']
    base = {'arrays': {'textures': {'Array.cores': [f'Texture.{c}' for c in CORES]}}, 'geometry': 'Geometry.default',
            'materials': [{'*': 'Material.default'}] + [{n: 'Material.vidro'} for n in vidros],
            'textures': ["Array.cores[q.property('aviao:cor')]"]}
    cs = {f'controller.render.aviao_{nome}': base | {'part_visibility': vis}}
    if nome == 'balao':
        vis.append({'envelope': "!q.property('aviao:queimando')"})
        cs['controller.render.aviao_balao_aceso'] = base | {
            'part_visibility': [{'*': False}, {'envelope': True}], 'ignore_lighting': True,
            'color': {'r': 1.0, 'g': '0.93 + math.sin(q.life_time * 740) * 0.03', 'b': '0.8 + math.sin(q.life_time * 740) * 0.03', 'a': 1.0}}
    return {'format_version': '1.8.0', 'render_controllers': cs}


def clarao(cor, raio, dura):
    """Clarão de uma luz: uma partícula virada para a câmera, que soma luz e apaga suave no fim."""
    nome = f"{cor[1:]}_{round(raio * 10)}_{round(dura * 100)}"
    tex = f'textures/particle/aviao_luz_{cor[1:]}'
    if not (RP / f'{tex}.png').exists():
        img, c = Image.new('RGBA', (32, 32)), hx(cor)
        for x in range(32):
            for y in range(32):
                d = max(0, 1 - (((x - 15.5) / 16) ** 2 + ((y - 15.5) / 16) ** 2) ** .5)
                img.putpixel((x, y), (*mix(c, '#ffffff', d ** 3 * .8), round(255 * min(1, d * d * .85 + d * .12))))
        (RP / tex).parent.mkdir(parents=True, exist_ok=True)
        img.save(RP / f'{tex}.png')
    escrever(RP / f'particles/luz_{nome}.json', {'format_version': '1.10.0', 'particle_effect': {
        'description': {'identifier': f'aviao:luz_{nome}', 'basic_render_parameters': {'material': 'particles_add', 'texture': tex}},
        'components': {
            'minecraft:emitter_local_space': {'position': True, 'rotation': False},
            'minecraft:emitter_rate_instant': {'num_particles': 1},
            'minecraft:emitter_lifetime_once': {'active_time': dura},
            'minecraft:emitter_shape_point': {},
            'minecraft:particle_lifetime_expression': {'max_lifetime': dura},
            'minecraft:particle_initial_speed': 0,
            'minecraft:particle_motion_dynamic': {},
            'minecraft:particle_appearance_billboard': {'size': [raio, raio], 'facing_camera_mode': 'lookat_xyz', 'uv': {
                'texture_width': 32, 'texture_height': 32, 'uv': [0, 0], 'uv_size': [32, 32]}},
            'minecraft:particle_appearance_tinting': {'color': [1, 1, 1, 'math.clamp((v.particle_lifetime - v.particle_age) / 0.09, 0, 1)']}}}})
    return nome


def piscas(nome, g):
    """Uma animação por ritmo: mostra a lâmpada acesa e solta o clarão nos mesmos instantes."""
    anims, efeitos = {}, {}
    for o in g['b']:
        if o['t'] != 'pisca':
            continue
        cor, raio, periodo, toques = o['l']
        a = anims.setdefault(f'pisca_{round(periodo * 10)}', {'loop': True, 'animation_length': periodo, 'bones': {}, 'particle_effects': {}})
        escala = {}
        if toques[0][0] > 0:
            escala['0.0'] = [0, 0, 0]
        for ini, dura in toques:
            fim = min(round(ini + dura, 3), round(periodo - .001, 3))
            escala[str(round(ini, 3) + 0.0)] = {'pre': [0, 0, 0], 'post': [1, 1, 1]}
            escala[str(fim)] = {'pre': [1, 1, 1], 'post': [0, 0, 0]}
            ef = clarao(cor, raio, dura)
            efeitos['luz_' + ef] = f'aviao:luz_{ef}'
            a['particle_effects'].setdefault(str(round(ini, 3) + 0.0), []).append({'effect': 'luz_' + ef, 'locator': o['n']})
        a['bones']['acesa_' + o['n']] = {'scale': escala}
    for a in anims.values():
        a['particle_effects'] = dict(sorted(a['particle_effects'].items(), key=lambda i: float(i[0])))
    return anims, efeitos


def cliente(ident, nome, efeitos, tocar):
    render = [f'controller.render.aviao_{nome}']
    if nome == 'balao':
        render.append({'controller.render.aviao_balao_aceso': "q.property('aviao:queimando')"})
    return {'format_version': '1.10.0', 'minecraft:client_entity': {'description': {
        'identifier': f'aviao:{ident}',
        'materials': {'default': 'entity_emissive_alpha', 'vidro': 'entity_alphablend'},
        'textures': {c: f'textures/entity/{nome}/{c}' for c in CORES},
        'geometry': {'default': f'geometry.aviao_{nome}'},
        'particle_effects': efeitos,
        'animations': {a: f'animation.aviao.{nome}.{a}' for a, _ in tocar},
        'scripts': {**CURVA, 'animate': [{a: q} if q else a for a, q in tocar]},
        'render_controllers': render,
        'enable_attachables': False}}}


def main():
    for p in ('particles', 'textures/particle', 'textures/entity', 'models/entity', 'render_controllers', 'animations', 'entity'):
        shutil.rmtree(RP / p, ignore_errors=True)   # tudo aqui sai deste gerador
    anims = {}
    for nome in PARTES:
        g, imgs, total = monta([esculpe(nome, c) for c in CORES])
        geo = geometria(nome, g)
        escrever(RP / f'models/entity/{nome}.json', geo, None)
        (RP / f'textures/entity/{nome}').mkdir(parents=True)
        for c, img in zip(CORES, imgs):
            img.save(RP / f'textures/entity/{nome}/{c}.png', optimize=True)
        escrever(RP / f'render_controllers/{nome}.json', controladores(nome, g, geo['minecraft:geometry'][0]['bones']))
        luzes, efeitos = piscas(nome, g)
        for a, (_, ossos) in ANIMS[nome].items():
            anims[f'animation.aviao.{nome}.{a}'] = {'loop': True, 'bones': ossos}
        for a, d in luzes.items():
            anims[f'animation.aviao.{nome}.{a}'] = d
        tocar = [(a, q) for a, (q, _) in ANIMS[nome].items()] + [(a, NOITE) for a in luzes]
        for ident in AVIOES if nome == 'aviao' else [nome]:
            escrever(RP / f'entity/{ident}.json', cliente(ident, nome, efeitos, tocar))
        print(nome, total, 'cubos,', f"textura {g['w']}")
    escrever(RP / 'animations/veiculos.animation.json', {'format_version': '1.8.0', 'animations': anims})


if __name__ == '__main__':
    main()
