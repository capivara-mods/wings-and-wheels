#!/usr/bin/env python3
"""Peças e receitas em etapas (quadro 8 do canvas, aprovado pelo usuário).

As peças (motor, hélice, roda...) saem da mesa de trabalho comum; a Chapa de Metal
sai do cortador de pedra e o Hangar de Montagem da mesa comum. Todo o resto (peças,
veículos, Flutuadores e Motor Turbo) só sai do Hangar (etiqueta `hangar_montagem`),
pedido do usuário em 2026-11-30.

Uso: python3 tools/gerar_crafts.py
"""
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BP, RP = ROOT / 'Aviaobe', ROOT / 'Aviaore'
ICONES = ROOT / 'tools/icones_crafts'  # 64x64, desenhados com o quadro 8
HANGAR = 'hangar_montagem'

# nome -> (pt_BR, en_US)
PECAS = {
    'chapa': ('Chapa de Metal', 'Metal Sheet'),
    'motor': ('Motor', 'Engine'),
    'helice': ('Hélice', 'Propeller'),
    'rotor': ('Rotor', 'Rotor'),
    'roda': ('Roda', 'Wheel'),
    'banco': ('Banco', 'Seat'),
    'painel': ('Painel de Instrumentos', 'Instrument Panel'),
    'vidro_reforcado': ('Vidro Reforçado', 'Reinforced Glass'),
    'chassi': ('Chassi Tubular', 'Tube Chassis'),
    'bagageiro': ('Bagageiro', 'Luggage Rack'),
    'lona': ('Lona Encerada', 'Waxed Canvas'),
    'queimador': ('Queimador', 'Burner'),
    'cesto': ('Cesto de Vime', 'Wicker Basket'),
}

# letra da receita -> ingrediente
V = {
    'alavanca': {'item': 'minecraft:lever'}, 'alga_seca': {'item': 'minecraft:dried_kelp'},
    'barco': {'tag': 'minecraft:boat'}, 'barril': {'item': 'minecraft:barrel'},
    'bussola': {'item': 'minecraft:compass'}, 'cobre': {'item': 'minecraft:copper_ingot'},
    'couro': {'item': 'minecraft:leather'}, 'diamante': {'item': 'minecraft:diamond'},
    'favo': {'item': 'minecraft:honeycomb'}, 'ferro': {'item': 'minecraft:iron_ingot'},
    'fogueira': {'item': 'minecraft:campfire'}, 'fornalha': {'item': 'minecraft:furnace'},
    'grade_ferro': {'item': 'minecraft:iron_bars'}, 'graveto': {'item': 'minecraft:stick'},
    'la': {'tag': 'minecraft:wool'}, 'laje': {'tag': 'minecraft:wooden_slabs'},
    'linha': {'item': 'minecraft:string'}, 'painel_vidro': {'item': 'minecraft:glass_pane'},
    'pepita': {'item': 'minecraft:iron_nugget'}, 'pistao': {'item': 'minecraft:piston'},
    'redstone': {'item': 'minecraft:redstone'}, 'redstone_bloco': {'item': 'minecraft:redstone_block'},
    'relogio': {'item': 'minecraft:clock'}, 'tabuas': {'tag': 'minecraft:planks'},
    'vidro': {'item': 'minecraft:glass'}, 'netherita': {'item': 'minecraft:netherite_ingot'},
    'alto_forno': {'item': 'minecraft:blast_furnace'}, 'bigorna': {'item': 'minecraft:anvil'},
    'mesa': {'item': 'minecraft:crafting_table'},
}
for p in PECAS:
    V[p] = {'item': f'aviao:{p}'}

# peça -> (padrão, legenda, quantidade). A Chapa vem do cortador de pedra.
RECEITAS_PECAS = {
    'motor': (['HPH', 'PNP', 'HRH'], {'H': 'chapa', 'P': 'pistao', 'N': 'fornalha', 'R': 'redstone_bloco'}, 1),
    'helice': (['P P', ' I ', 'P P'], {'P': 'tabuas', 'I': 'ferro'}, 1),
    'rotor': (['HEH', ' D ', 'HEH'], {'H': 'chapa', 'E': 'helice', 'D': 'diamante'}, 1),
    'roda': (['KKK', 'KIK', 'KKK'], {'K': 'alga_seca', 'I': 'ferro'}, 2),
    'banco': (['L ', 'LW', 'SS'], {'L': 'couro', 'W': 'la', 'S': 'laje'}, 1),
    'painel': (['GGG', 'KLO', 'CRC'], {'G': 'painel_vidro', 'K': 'bussola', 'L': 'alavanca', 'O': 'relogio',
                                        'C': 'cobre', 'R': 'redstone'}, 1),
    'vidro_reforcado': (['NGN', 'GGG', 'NGN'], {'N': 'pepita', 'G': 'vidro'}, 2),
    'chassi': (['BHB', 'H H', 'BHB'], {'B': 'grade_ferro', 'H': 'chapa'}, 1),
    'bagageiro': (['B B', 'BSB', 'BBB'], {'B': 'grade_ferro', 'S': 'linha'}, 1),
    'lona': (['WSW', 'WHW', 'WSW'], {'W': 'la', 'S': 'linha', 'H': 'favo'}, 3),
    'queimador': (['IFI', 'INI'], {'I': 'ferro', 'F': 'fogueira', 'N': 'fornalha'}, 1),
    'cesto': (['T T', 'TAT', 'TTT'], {'T': 'graveto', 'A': 'barril'}, 1),
}

# um avião só, de qualquer tábua (a cor vem do corante na tela)
AVIAO = (['LTL', 'EMP', 'TBT'], {'L': 'lona', 'E': 'helice', 'M': 'motor', 'P': 'painel', 'B': 'banco', 'T': 'tabuas'})

# veículo -> (padrão, legenda). Todos no Hangar.
VEICULOS = {
    'balao': (['LLL', 'LQL', 'SCS'], {'L': 'lona', 'Q': 'queimador', 'S': 'linha', 'C': 'cesto'}),
    'buggy': (['RGR', 'BCA', 'RMR'], {'R': 'roda', 'G': 'painel_vidro', 'B': 'banco', 'C': 'chassi', 'A': 'bagageiro',
                                      'M': 'motor'}),
    'lancha': ([' V ', 'PQB', 'EME'], {'V': 'vidro_reforcado', 'P': 'painel', 'Q': 'barco', 'B': 'banco', 'E': 'helice',
                                       'M': 'motor'}),
    'girocoptero': (['HOH', 'VPV', 'BMB'], {'H': 'chapa', 'O': 'rotor', 'V': 'vidro_reforcado', 'P': 'painel',
                                            'B': 'banco', 'M': 'motor'}),
}

# acessórios (no Hangar) e o próprio Hangar (mesa comum)
ACESSORIOS = {
    'flutuadores': (['B B', 'HHH'], {'B': 'barco', 'H': 'chapa'}, 'aviao:flutuadores'),
    'motor_turbo': (['RPR', 'PNP', 'RFR'], {'R': 'redstone_bloco', 'P': 'pistao', 'N': 'netherita', 'F': 'alto_forno'},
                    'aviao:motor_turbo'),
    'hangar': (['CCC', 'PBP', 'CMC'], {'C': 'chapa', 'P': 'pistao', 'B': 'bigorna', 'M': 'mesa'}, 'aviao:hangar'),
}


def shaped(ident, tag, padrao, legenda, resultado, qtd=1, extra=None):
    chaves = {k: (V[v] if isinstance(v, str) else v) for k, v in legenda.items()}
    primeiro = next(iter(chaves.values()))
    return {'format_version': '1.20.10', 'minecraft:recipe_shaped': {
        'description': {'identifier': ident}, 'tags': [tag], 'pattern': padrao, 'key': chaves,
        'unlock': [primeiro if 'item' in primeiro else {'item': 'minecraft:crafting_table'}],
        'result': {'item': resultado, 'count': qtd}}}


def receitas():
    """nome do arquivo -> receita."""
    r = {}
    r['chapa'] = {'format_version': '1.20.10', 'minecraft:recipe_shapeless': {
        'description': {'identifier': 'aviao:chapa'}, 'tags': ['stonecutter'], 'priority': 0,
        'ingredients': [{'item': 'minecraft:iron_block'}], 'unlock': [{'item': 'minecraft:iron_block'}],
        'result': {'item': 'aviao:chapa', 'count': 8}}}
    for p, (pad, leg, qtd) in RECEITAS_PECAS.items():
        r[p] = shaped(f'aviao:{p}', HANGAR, pad, leg, f'aviao:{p}', qtd)
    r['aviao'] = shaped('aviao:aviao', HANGAR, *AVIAO, 'aviao:plane_oak')
    for v, (pad, leg) in VEICULOS.items():
        r[v] = shaped(f'aviao:{v}', HANGAR, pad, leg, f'aviao:{v}')
    for a, (pad, leg, res) in ACESSORIOS.items():
        r[a] = shaped(f'aviao:{a}', 'crafting_table' if a == 'hangar' else HANGAR, pad, leg, res)
    return r


def item(nome):
    return {'format_version': '1.21.90', 'minecraft:item': {
        'description': {'identifier': f'aviao:{nome}', 'menu_category': {'category': 'items'}},
        'components': {'minecraft:icon': f'aviao_{nome}', 'minecraft:display_name': {'value': f'aviao.item.{nome}'},
                       'minecraft:max_stack_size': 64}}}


def lang(caminho, novas):
    linhas = [l for l in caminho.read_text().splitlines() if l.split('=')[0] not in novas]
    linhas += [f'{k}={v}' for k, v in novas.items()]
    caminho.write_text('\n'.join(linhas) + '\n')


def main():
    for nome, rec in receitas().items():
        (BP / f'recipes/{nome}.json').write_text(json.dumps(rec, indent=2, ensure_ascii=False) + '\n')
    tex = json.loads((RP / 'textures/item_texture.json').read_text())
    for p in PECAS:
        (BP / f'items/{p}.json').write_text(json.dumps(item(p), indent=2) + '\n')
        shutil.copy(ICONES / f'{p}.png', RP / f'textures/items/{p}.png')
        tex['texture_data'][f'aviao_{p}'] = {'textures': f'textures/items/{p}'}
    (RP / 'textures/item_texture.json').write_text(json.dumps(tex, indent=2) + '\n')
    lang(RP / 'texts/pt_BR.lang', {f'aviao.item.{p}': pt for p, (pt, _en) in PECAS.items()})
    lang(RP / 'texts/en_US.lang', {f'aviao.item.{p}': en for p, (_pt, en) in PECAS.items()})
    print(f'{len(receitas())} receitas e {len(PECAS)} peças')


if __name__ == '__main__':
    main()
