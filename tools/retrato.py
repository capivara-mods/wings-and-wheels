#!/usr/bin/env python3
"""Retrato dos veículos a partir dos arquivos prontos do pack (modelo + textura): ícones dos itens, ícone do pack e conferência.

Uso: python3 tools/retrato.py [pasta]   # com pasta, salva também uma folha de conferência por veículo
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RP, BP = ROOT / 'Aviaore', ROOT / 'Aviaobe'
VEICULOS = ['aviao', 'girocoptero', 'buggy', 'lancha', 'balao']
SOL = np.array([.35, .8, -.5]) / np.linalg.norm([.35, .8, -.5])


def matriz(rx, ry, rz):
    a, b, c = (math.radians(v) for v in (rx, ry, rz))
    X = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    Y = np.array([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]])
    Z = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]])
    return Z @ Y @ X


def faces(nome, esconde=(), pose=None):
    """Quadriláteros (4 cantos, retângulo da textura, osso) lidos como o jogo lê: x espelhado e giros x e y invertidos. pose = {osso: giro}."""
    ossos = {b['name']: b for b in json.loads((RP / f'models/entity/{nome}.json').read_text())['minecraft:geometry'][0]['bones']}
    pose = pose or {}

    def some(b):
        return b['name'] in esconde or (b.get('parent') in ossos and some(ossos[b['parent']]))

    def ate_a_raiz(b, P):
        while b:
            if b['name'] in pose:
                p, r = np.array(b['pivot']) * [-1, 1, 1], pose[b['name']]
                P = (P - p) @ matriz(-r[0], -r[1], r[2]).T + p
            b = ossos.get(b.get('parent'))
        return P
    for b in ossos.values():
        if some(b):
            continue
        for c in b.get('cubes', []):
            (x, y, z), (w, h, d) = c['origin'], c['size']
            x0, x1, y0, y1, z0, z1 = -(x + w), -x, y, y + h, z, z + d
            cantos = {'north': [(x1, y1, z0), (x0, y1, z0), (x0, y0, z0), (x1, y0, z0)], 'south': [(x0, y1, z1), (x1, y1, z1), (x1, y0, z1), (x0, y0, z1)],
                      'east': [(x1, y1, z1), (x1, y1, z0), (x1, y0, z0), (x1, y0, z1)], 'west': [(x0, y1, z0), (x0, y1, z1), (x0, y0, z1), (x0, y0, z0)],
                      # em cima e embaixo o arquivo traz o retângulo de trás para a frente
                      'up': [(x1, y1, z1), (x0, y1, z1), (x0, y1, z0), (x1, y1, z0)], 'down': [(x1, y0, z0), (x0, y0, z0), (x0, y0, z1), (x1, y0, z1)]}
            for f, r in c['uv'].items():
                P = np.array(cantos[f], float)
                if 'rotation' in c:
                    a, p = c['rotation'], np.array(c['pivot']) * [-1, 1, 1]
                    P = (P - p) @ matriz(-a[0], -a[1], a[2]).T + p
                yield ate_a_raiz(b, P), (*r['uv'], *r['uv_size']), b['name']


def retrato(nome, cor='padrao', az=-35, el=20, lado=512, esconde=(), pose=None, margem=.04):
    """Vista em perspectiva paralela, fundo transparente. az: 0 = de frente para o nariz."""
    tex = np.array(Image.open(RP / f'textures/entity/{nome}/{cor}.png').convert('RGBA'), float)
    a, e = math.radians(az), math.radians(el)
    olho = np.array([math.sin(a) * math.cos(e), math.sin(e), -math.cos(a) * math.cos(e)])
    dir_ = np.cross([0, 1, 0], olho); dir_ /= np.linalg.norm(dir_)
    M = np.array([dir_, np.cross(olho, dir_), olho])
    qs = [(P @ M.T, P, r, osso) for P, r, osso in faces(nome, esconde, pose)]
    T = np.concatenate([q[0] for q in qs])
    mi, ma = T[:, :2].min(0), T[:, :2].max(0)
    k = lado * (1 - 2 * margem) / (ma - mi).max()
    off = lado / 2 - (mi + ma) / 2 * k
    img, prof = np.zeros((lado, lado, 4)), np.full((lado, lado), -1e9)

    def pinta(S, P, r, vidro):
        s = S[:, :2] * k + off
        o, U, V = s[0], s[1] - s[0], s[3] - s[0]
        det = U[0] * V[1] - U[1] * V[0]
        if abs(det) < 1e-6:
            return
        x0, y0 = np.maximum(np.floor(s.min(0)).astype(int), 0)
        x1, y1 = np.minimum(np.ceil(s.max(0)).astype(int) + 1, lado)
        if x0 >= x1 or y0 >= y1:
            return
        X, Y = np.meshgrid(np.arange(x0, x1) + .5 - o[0], np.arange(y0, y1) + .5 - o[1])
        u, v = (X * V[1] - Y * V[0]) / det, (Y * U[0] - X * U[1]) / det
        z = S[0, 2] + u * (S[1, 2] - S[0, 2]) + v * (S[3, 2] - S[0, 2])
        tx = np.clip(np.floor(r[0] + np.clip(u, 0, .9999) * r[2] - (r[2] < 0) * 1e-6), 0, tex.shape[1] - 1).astype(int)
        ty = np.clip(np.floor(r[1] + np.clip(v, 0, .9999) * r[3] - (r[3] < 0) * 1e-6), 0, tex.shape[0] - 1).astype(int)
        c = tex[ty, tx]
        n = np.cross(P[1] - P[0], P[3] - P[0]); n /= np.linalg.norm(n)
        if n @ olho < 0:
            n = -n
        luz = np.where(c[..., 3] > 200, .62 + .42 * max(0, n @ SOL), 1.08)[..., None]
        ok = (u >= 0) & (u < 1) & (v >= 0) & (v < 1) & (z > prof[y0:y1, x0:x1]) & (c[..., 3] > 10)
        alvo = img[y0:y1, x0:x1]
        if vidro:
            f = (c[..., 3:] / 255) * ok[..., None]
            alvo[..., :3] = alvo[..., :3] * (1 - f) + c[..., :3] * f
            alvo[..., 3:] = np.maximum(alvo[..., 3:], f * 255)
        else:
            alvo[ok] = np.concatenate([np.clip(c[..., :3] * luz, 0, 255), np.full((*c.shape[:2], 1), 255.)], -1)[ok]
            prof[y0:y1, x0:x1][ok] = z[ok]
    rc = json.loads((RP / f'render_controllers/{nome}.json').read_text())['render_controllers'][f'controller.render.aviao_{nome}']
    vidro = {n for m in rc['materials'] for n, q in m.items() if q == 'Material.vidro'}
    for S, P, r, osso in sorted(qs, key=lambda q: q[3] in vidro):   # o vidro vem depois do resto
        pinta(S, P, r, osso in vidro)
    return Image.fromarray(np.clip(img, 0, 255).astype('uint8')[::-1])


# o que não aparece no veículo parado e sem nada dentro
PARADO = ('bau', 'flutuadores', 'disco_helice', 'disco_rotor', 'espuma', 'chama')
VISTA = {'aviao': (-38, 24), 'girocoptero': (-48, 18), 'buggy': (-40, 24), 'lancha': (-48, 24), 'balao': (-30, 10)}


def icone(nome, lado=64):
    """Ícone do item: o próprio modelo, com contorno escuro de 1 px."""
    im = np.array(retrato(nome, az=VISTA[nome][0], el=VISTA[nome][1], lado=(lado - 2) * 6, esconde=PARADO, margem=0), float)
    f = im.reshape(lado - 2, 6, lado - 2, 6, 4)
    peso = f[..., 3:].sum((1, 3))
    cor = (f[..., :3] * f[..., 3:]).sum((1, 3)) / np.maximum(peso, 1)
    cheio = peso[..., 0] / 36 > 90
    out = np.zeros((lado, lado, 4))
    miolo = np.zeros((lado, lado), bool); miolo[1:-1, 1:-1] = cheio
    borda = np.zeros_like(miolo)
    for eixo in (0, 1):
        for p in (-1, 1):
            borda |= np.roll(miolo, p, eixo)
    out[borda & ~miolo] = (28, 26, 32, 255)
    out[1:-1, 1:-1][cheio] = np.concatenate([np.clip((cor - 128) * 1.12 + 134, 0, 255), np.full((*cor.shape[:2], 1), 255.)], -1)[cheio]
    return Image.fromarray(out.astype('uint8'))


def icone_do_pack():
    """O avião sobrevoando o buggy num céu de fim de tarde."""
    N = 256
    ceu = Image.new('RGBA', (N, N)); d = ImageDraw.Draw(ceu)
    for y in range(N):
        t = y / N
        d.line([(0, y), (N, y)], fill=(int(70 + 160 * t), int(140 + 60 * t), int(220 - 40 * t), 255))
    d.rectangle([0, 200, N, N], fill=(92, 140, 70, 255))
    for nome, lado, x, y in (('aviao', 900, 14, 2), ('buggy', 480, 128, 128)):
        im = retrato(nome, az=VISTA[nome][0], el=VISTA[nome][1], lado=lado, esconde=PARADO, margem=0)
        im = im.resize((lado // 4, lado // 4), Image.LANCZOS)
        ceu.alpha_composite(im, (x, y))
    return ceu.convert('RGB')


def main():
    tex = json.loads((RP / 'textures/item_texture.json').read_text())
    for nome in VEICULOS:
        icone(nome).save(RP / f'textures/items/{nome}.png')
        tex['texture_data'][nome] = {'textures': f'textures/items/{nome}'}
    (RP / 'textures/item_texture.json').write_text(json.dumps(tex, indent=2, ensure_ascii=False) + '\n')
    for p in (BP, RP):
        icone_do_pack().save(p / 'pack_icon.png')
    if len(sys.argv) > 1:
        for nome in VEICULOS:
            folha = Image.new('RGB', (1500, 500), (120, 160, 200))
            for i, (az, el, some) in enumerate(((*VISTA[nome], PARADO), (145, 22, ()), (-90, 2, ('bau', 'rodas')))):
                im = retrato(nome, 'padrao' if i != 1 else 'lime', az, el, 500, some)
                folha.paste(im, (i * 500, 0), im)
            folha.save(Path(sys.argv[1]) / f'conf_{nome}.png')


if __name__ == '__main__':
    main()
