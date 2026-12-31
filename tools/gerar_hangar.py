#!/usr/bin/env python3
"""Hangar de Montagem (quadro 10): bloco 2x1 com mesa de trabalho própria.

Gera: Aviaobe/blocks/hangar.json, Aviaobe/items/hangar.json, loot vazio,
Aviaore/models/blocks/hangar_{a,b}.json, o atlas Aviaore/textures/blocks/hangar.png,
terrain_texture.json, ícone e nomes. Quem junta as duas metades é scripts/hangar_jogo.js.

Uso: python3 tools/gerar_hangar.py
"""
import json
import shutil
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import render  # noqa: E402
from hangar_modelo import hangar, MESA  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
BP, RP = ROOT / 'Aviaobe', ROOT / 'Aviaore'
ATLAS = 256
UV = 16 / ATLAS  # a geometria usa texture_width 16 (o tamanho das texturas da mesa do jogo)
ESPELHAR_X = True  # na geometria Bedrock o +x aparece no -x do mundo
# face do modelo -> face na geometria (espelhar x troca leste e oeste)
FACE = {'north': 'north', 'south': 'south', 'up': 'up', 'down': 'down',
        'east': 'west' if ESPELHAR_X else 'east', 'west': 'east' if ESPELHAR_X else 'west'}
TAMANHO = {'north': (0, 1), 'south': (0, 1), 'east': (2, 1), 'west': (2, 1), 'up': (0, 2), 'down': (0, 2)}
# mesa de trabalho do jogo: face -> (material, uv, tamanho) em px da textura 16x16
MESA_UV = {'north': ('mesa_frente', [1, 4], [15, 12]), 'south': ('mesa_frente', [1, 4], [15, 12]),
           'east': ('mesa_lado', [1, 4], [14, 12]), 'west': ('mesa_lado', [1, 4], [14, 12]),
           'up': ('mesa_topo', [1, 1], [15, 14]), 'down': ('mesa_baixo', [1, 1], [15, 14])}
DIRECAO = {'north': 0, 'west': 90, 'south': 180, 'east': -90}  # frente do modelo (norte) -> direção do bloco


class Atlas:
    def __init__(self):
        self.img = Image.new('RGBA', (ATLAS, ATLAS))
        self.x = self.y = self.linha = 0

    def por(self, patch):
        w, h = patch.size
        if self.x + w > ATLAS:
            self.x, self.y, self.linha = 0, self.y + self.linha, 0
        assert self.y + h <= ATLAS, 'atlas do Hangar cheio: aumentar ATLAS'
        self.img.alpha_composite(patch, (self.x, self.y))
        u, v = self.x, self.y
        self.x += w
        self.linha = max(self.linha, h)
        return u, v


def cortar(cubo, x0, x1):
    """Pedaço do cubo entre x0 e x1 (px do modelo), ou None."""
    o, s = cubo['o'], cubo['s']
    a, b = max(o[0], x0), min(o[0] + s[0], x1)
    if b - a <= 1e-6:
        return None
    if cubo.get('r'):
        assert a == o[0] and b == o[0] + s[0], 'cubo girado na emenda'
        return cubo
    return dict(cubo, o=[a, o[1], o[2]], s=[b - a, s[1], s[2]])


def cubo_geo(c, centro, atlas, seed):
    o, s = c['o'], c['s']
    gx = centro - o[0] - s[0] if ESPELHAR_X else o[0] - centro
    cube = {'origin': [round(gx, 4), o[1], round(o[2] - 8, 4)], 'size': s, 'uv': {}}
    for face, (i, j) in TAMANHO.items():
        g = FACE[face]
        if c['m'] == MESA:
            mat, uv, tam = MESA_UV[face]
            cube['uv'][g] = {'uv': uv, 'uv_size': tam, 'material_instance': mat}
            continue
        w, h = s[i], s[j]
        pw, ph = max(1, round(w)), max(1, round(h))
        fn = c.get('f', {}).get(face)
        patch = fn(pw, ph) if fn else render.make_patch(c['m'], pw, ph, face, seed)
        u, v = atlas.por(patch.resize((pw, ph)))
        cube['uv'][g] = {'uv': [u * UV, v * UV], 'uv_size': [pw * UV, ph * UV]}
    if c.get('r'):
        rx, ry, rz = c['r']
        px, py, pz = c['p']
        cube['rotation'] = [rx, -ry, -rz] if ESPELHAR_X else [rx, ry, rz]
        cube['pivot'] = [round(centro - px if ESPELHAR_X else px - centro, 4), py, round(pz - 8, 4)]
    return cube


def geometrias():
    atlas = Atlas()
    out = {}
    cubos = hangar()
    for metade, (x0, x1, centro) in (('a', (0, 16, 8)), ('b', (16, 32, 24))):
        cs = []
        for n, c in enumerate(cubos):
            p = cortar(c, x0, x1)
            if p:
                cs.append(cubo_geo(p, centro, atlas, seed=n * 7 + (0 if metade == 'a' else 3)))
        out[metade] = {'format_version': '1.12.0', 'minecraft:geometry': [{
            'description': {'identifier': f'geometry.aviao_hangar_{metade}', 'texture_width': 16, 'texture_height': 16,
                            'visible_bounds_width': 3, 'visible_bounds_height': 3, 'visible_bounds_offset': [0, 1, 0]},
            'bones': [{'name': 'hangar', 'pivot': [0, 0, 0], 'cubes': cs}]}]}
    return out, atlas.img


def bloco():
    perm = [{'condition': "q.block_state('aviao:metade') == 1",
             'components': {'minecraft:geometry': 'geometry.aviao_hangar_b'}},
            {'condition': "q.block_state('aviao:metade') == 0",
             'components': {'minecraft:geometry': 'geometry.aviao_hangar_a'}}]
    for d, ang in DIRECAO.items():
        perm.append({'condition': f"q.block_state('minecraft:cardinal_direction') == '{d}'",
                     'components': {'minecraft:transformation': {'rotation': [0, ang, 0]}}})
    caixa = {'origin': [-8, 0, -8], 'size': [16, 15, 16]}
    return {'format_version': '1.21.100', 'minecraft:block': {
        'description': {'identifier': 'aviao:hangar', 'menu_category': {'category': 'items'},
                        'states': {'aviao:metade': [0, 1]},
                        'traits': {'minecraft:placement_direction': {'enabled_states': ['minecraft:cardinal_direction'],
                                                                     'y_rotation_offset': 180}}},
        'components': {
            'minecraft:geometry': 'geometry.aviao_hangar_a',
            'minecraft:material_instances': {
                '*': {'texture': 'aviao_hangar', 'render_method': 'alpha_test'},
                'mesa_frente': {'texture': 'crafting_table_front', 'render_method': 'alpha_test'},
                'mesa_lado': {'texture': 'crafting_table_side', 'render_method': 'alpha_test'},
                'mesa_topo': {'texture': 'crafting_table_top', 'render_method': 'alpha_test'},
                'mesa_baixo': {'texture': 'crafting_table_bottom', 'render_method': 'alpha_test'}},
            'minecraft:crafting_table': {'crafting_tags': ['hangar_montagem'], 'table_name': 'tile.aviao:hangar.name'},
            'minecraft:collision_box': caixa, 'minecraft:selection_box': caixa,
            'minecraft:movable': {'movement_type': 'immovable'},
            'minecraft:loot': 'loot_tables/vazio.json',
            'minecraft:destructible_by_mining': {'seconds_to_destroy': 2.5},
            'minecraft:destructible_by_explosion': False,  # sem loot: explosão sumiria com o hangar
            'minecraft:light_emission': 4,
            'minecraft:light_dampening': 0,
            'minecraft:map_color': '#AEB6BC'},
        'permutations': perm}}


def lang(caminho, novas):
    linhas = [l for l in caminho.read_text().splitlines() if l.split('=')[0] not in novas]
    linhas += [f'{k}={v}' for k, v in novas.items()]
    caminho.write_text('\n'.join(linhas) + '\n')


def escrever(p, d):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(d, indent=1, ensure_ascii=False) + '\n')


def main():
    geos, img = geometrias()
    for m, g in geos.items():
        escrever(RP / f'models/blocks/hangar_{m}.json', g)
    (RP / 'textures/blocks').mkdir(parents=True, exist_ok=True)
    img.save(RP / 'textures/blocks/hangar.png')
    p = RP / 'textures/terrain_texture.json'
    terreno = json.loads(p.read_text()) if p.exists() else {
        'resource_pack_name': 'aviao', 'texture_name': 'atlas.terrain', 'padding': 8, 'num_mip_levels': 4, 'texture_data': {}}
    terreno['texture_data']['aviao_hangar'] = {'textures': 'textures/blocks/hangar'}
    escrever(p, terreno)
    escrever(BP / 'blocks/hangar.json', bloco())
    escrever(BP / 'loot_tables/vazio.json', {'pools': []})
    escrever(BP / 'items/hangar.json', {'format_version': '1.21.90', 'minecraft:item': {
        'description': {'identifier': 'aviao:hangar', 'menu_category': {'category': 'items'}},
        'components': {'minecraft:icon': 'aviao_hangar_item', 'minecraft:display_name': {'value': 'aviao.item.hangar'},
                       'minecraft:block_placer': {'block': 'aviao:hangar', 'replace_block_item': True},
                       'minecraft:max_stack_size': 64}}})
    shutil.copy(ROOT / 'tools/icones_crafts/hangar.png', RP / 'textures/items/hangar.png')
    p = RP / 'textures/item_texture.json'
    tex = json.loads(p.read_text())
    tex['texture_data']['aviao_hangar_item'] = {'textures': 'textures/items/hangar'}
    p.write_text(json.dumps(tex, indent=2) + '\n')
    lang(RP / 'texts/pt_BR.lang', {'tile.aviao:hangar.name': 'Hangar de Montagem', 'aviao.item.hangar': 'Hangar de Montagem'})
    lang(RP / 'texts/en_US.lang', {'tile.aviao:hangar.name': 'Assembly Hangar', 'aviao.item.hangar': 'Assembly Hangar'})
    n = sum(len(g['minecraft:geometry'][0]['bones'][0]['cubes']) for g in geos.values())
    print(f'Hangar: {n} cubos nas 2 metades')


if __name__ == '__main__':
    main()
