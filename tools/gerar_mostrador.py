#!/usr/bin/env python3
"""Tanque de lava do painel de combustível (versão 1 do canvas, escolhida pelo usuário em 2026-12-29).

A lava é a textura do próprio jogo (tools/lava_still.png, do bedrock-samples), animada pela tela (gerar_tela.py). Aqui saem:
- a lava deitada (textures/ui/aviao_lava.png): a animação da tela anda para a direita, e a do jogo é uma tira para baixo;
- 13 itens de tela aviao:mostrador_N, de 0 (vazio) a 12 (cheio), que escondem a parte vazia do tubo;
- o vidro com as tampas e as marcas (textures/ui/aviao_tanque.png) e a gota (textures/ui/aviao_gota.png).
Uso: python3 tools/gerar_mostrador.py
"""
import json
import subprocess
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
BP, RP = ROOT / 'Aviaobe', ROOT / 'Aviaore'
LAVA = ROOT / 'tools/lava_still.png'
LAVA_URL = 'https://raw.githubusercontent.com/Mojang/bedrock-samples/main/resource_pack/textures/blocks/lava_still.png'
POSICOES = 13
LADO = 128                        # item quadrado; o tubo fica no centro
TUBO = (20, 122)                  # tampas de 5 px; por dentro, 16 x 112 (7 lavas de 16)
TAMPA, MIOLO = 5, (16, 112)
ESCURO, SUPERFICIE = (30, 34, 40, 255), (255, 226, 120, 255)
GOTA = ('....#....', '....#....', '...###...', '...###...', '..#####..', '.#######.', '.#######.',
        '#########', '#########', '.#######.', '..#####..')


def tampa_do_vazio(pos):
    """Cobre do topo até o nível, com a linha clara da superfície; embaixo é transparente e a lava aparece."""
    img = Image.new('RGBA', (LADO, LADO))
    x, y = (LADO - MIOLO[0]) // 2, (LADO - MIOLO[1]) // 2
    vazio = round(MIOLO[1] * (1 - pos / (POSICOES - 1)))
    img.paste(ESCURO, (x, y, x + MIOLO[0], y + vazio))
    if pos:
        img.paste(SUPERFICIE, (x, y + vazio, x + MIOLO[0], y + vazio + 1))
    return img


def vidro():
    w, h = TUBO
    img = Image.new('RGBA', TUBO)
    px = img.load()
    for topo in (0, h - TAMPA):
        for y in range(TAMPA):
            for x in range(w):
                if x in (0, w - 1) and topo + y in (0, h - 1):
                    continue
                borda = x in (0, w - 1) or y in (0, TAMPA - 1)
                px[x, topo + y] = (58, 62, 66, 255) if borda else (196, 202, 206, 255) if y == 1 else (140, 147, 152, 255)
    for y in range(TAMPA, h - TAMPA):
        px[1, y] = px[w - 2, y] = (52, 60, 68, 255)
        px[3, y] = (255, 255, 255, 97)
        px[w - 3, y] = (60, 10, 0, 90)
        if TAMPA + 3 < y < TAMPA + 16:
            px[4, y] = (255, 255, 255, 56)
    for k in (1, 2, 3):
        y = h - TAMPA - 1 - round(MIOLO[1] * k / 4)
        for x in range(w - (6 if k == 2 else 4), w - 2):
            px[x, y] = (235, 235, 230, 255)
    return img


def lava():
    """Os quadros da lava lado a lado, cada um já com a altura do tanque."""
    if not LAVA.exists():
        subprocess.run(['curl', '-sfL', '-o', str(LAVA), LAVA_URL], check=True)
    tira = Image.open(LAVA).convert('RGB')
    w, h = MIOLO
    img = Image.new('RGB', (tira.height // w * w, h))
    for q in range(tira.height // w):
        quadro = tira.crop((0, q * w, w, (q + 1) * w))
        for y in range(0, h, w):
            img.paste(quadro, (q * w, y))
    return img


def gota():
    img = Image.new('RGBA', (9, 11))
    for y, linha in enumerate(GOTA):
        for x, ch in enumerate(linha):
            if ch == '#':
                img.putpixel((x, y), (251, 217, 168, 255) if (x, y) in ((3, 5), (2, 6), (2, 7))
                             else (190, 114, 25, 255) if x + y > 13 else (244, 160, 38, 255))
    return img


def main():
    tex = json.loads((RP / 'textures/item_texture.json').read_text())
    for pos in range(POSICOES):
        nome = f'aviao_mostrador_{pos}'
        tampa_do_vazio(pos).save(RP / f'textures/items/{nome}.png')
        tex['texture_data'][nome] = {'textures': f'textures/items/{nome}'}
        item = {'format_version': '1.21.90', 'minecraft:item': {
            'description': {'identifier': f'aviao:mostrador_{pos}', 'menu_category': {'category': 'none'}},
            'components': {'minecraft:icon': nome, 'minecraft:max_stack_size': 1,
                           'minecraft:display_name': {'value': 'aviao.item.mostrador'}}}}
        (BP / f'items/mostrador_{pos}.json').write_text(json.dumps(item, indent=2, ensure_ascii=False) + '\n')
    (RP / 'textures/item_texture.json').write_text(json.dumps(tex, indent=2, ensure_ascii=False) + '\n')
    (RP / 'textures/ui').mkdir(exist_ok=True)
    lava().save(RP / 'textures/ui/aviao_lava.png', optimize=True)
    vidro().save(RP / 'textures/ui/aviao_tanque.png')
    gota().save(RP / 'textures/ui/aviao_gota.png')
    for lang, txt in (('pt_BR', 'Combustível'), ('en_US', 'Fuel')):
        p = RP / f'texts/{lang}.lang'
        linhas = [l for l in p.read_text(encoding='utf-8').splitlines() if not l.startswith('aviao.item.mostrador=')]
        linhas.append(f'aviao.item.mostrador={txt}')
        p.write_text('\n'.join(linhas) + '\n', encoding='utf-8')
    print(f'{POSICOES} mostradores gerados')


if __name__ == '__main__':
    main()
