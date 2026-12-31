#!/usr/bin/env python3
"""Ícones 32x32 dos Flutuadores, do Motor Turbo e da barra de combustível, em voxels (os dos veículos saem de retrato.py).

Uso: python3 tools/gerar_icones.py
"""
import random
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
N = 32

CANVAS = "#E8DFC8"
STRUT = "#4F3218"
DARK = "#4A5056"
METAL = "#8A949C"
RUBBER = "#26292C"
GLASS = "#A8D8EE"
LEATHER = "#5A3A24"
PROP = "#9A6A3A"


def rgb(h):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


def tom(c, f):
    r, g, b, a = c
    return (min(255, int(r * f)), min(255, int(g * f)), min(255, int(b * f)), a)


def modelo_flutuadores():
    """Dois flutuadores brancos com faixa azul, ligados por montantes e travessas de ferro."""
    branco, faixa, ferro, escuro = rgb("#F1F3F2"), rgb("#2E5E9E"), rgb("#9AA3AA"), rgb(DARK)
    V = {}
    for z0 in (0, 7):
        for x in range(0, 18):
            for y in range(0, 4):
                for z in range(z0, z0 + 3):
                    V[(x, y, z)] = branco
            for z in range(z0, z0 + 3):
                V[(x, 3, z)] = faixa
            V[(x, 0, z0 + 1)] = escuro if x % 3 == 0 else branco  # quilha
        for y in range(0, 3):  # proa afinando para cima
            for z in range(z0, z0 + 3):
                V[(18, y + 1, z)] = branco
        V[(19, 2, z0 + 1)] = branco
        V[(19, 3, z0 + 1)] = faixa
    for x in (4, 13):  # montantes e travessa
        for z in (1, 8):
            for y in range(4, 9):
                V[(x, y, z)] = ferro
        for z in range(1, 9):
            V[(x, 9, z)] = ferro
    rnd = random.Random(5)
    return {k: tom(c, 1 + rnd.uniform(-0.03, 0.03)) for k, c in V.items()}


CORES_BARRA = {"vermelho": "#D23B2E", "laranja": "#E8862A", "amarelo": "#E8C62A", "verde": "#4CBB3A", "vazio": "#3A3A3A"}


def pedaco_barra(cor):
    """Um pedaço da barra de combustível: faixa de ponta a ponta, para os 6 encostarem numa barra só."""
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    px = img.load()
    base = rgb(cor)
    for x in range(16):
        px[x, 3] = (20, 20, 20, 255)
        px[x, 12] = (20, 20, 20, 255)
        for y in range(4, 12):
            f = 1.25 if y == 4 else 0.8 if y >= 10 else 1.0
            px[x, y] = tom(base, f)
    return img


def render(V, borda):
    S = 8  # desenha 8x maior e reduz sem suavizar
    big = Image.new("RGBA", (N * S, N * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(big)
    pts = [(x + a + z + c, -(y + b) - 0.5 * (z + c)) for (x, y, z) in V for a in (0, 1) for b in (0, 1) for c in (0, 1)]
    minx, maxx = min(q[0] for q in pts), max(q[0] for q in pts)
    miny, maxy = min(q[1] for q in pts), max(q[1] for q in pts)
    ox = round((N - (maxx - minx)) / 2 - minx)
    oy = round(((N - (maxy - miny)) / 2 - miny) * 2) / 2
    P = lambda x, y, z: ((ox + x + z) * S, (oy - y - 0.5 * z) * S)
    for (x, y, z) in sorted(V, key=lambda k: (-k[2], k[0], k[1])):  # de trás para a frente
        c = V[(x, y, z)]
        if (x + 1, y, z) not in V:
            d.polygon([P(x + 1, y, z), P(x + 1, y, z + 1), P(x + 1, y + 1, z + 1), P(x + 1, y + 1, z)], fill=tom(c, 0.62))
        if (x, y + 1, z) not in V:
            d.polygon([P(x, y + 1, z), P(x + 1, y + 1, z), P(x + 1, y + 1, z + 1), P(x, y + 1, z + 1)], fill=c)
        if (x, y, z - 1) not in V:
            d.polygon([P(x, y, z), P(x + 1, y, z), P(x + 1, y + 1, z), P(x, y + 1, z)], fill=tom(c, 0.86))
    out = big.resize((N, N), Image.NEAREST)
    ap = out.split()[3].load()
    res = out.copy()
    op = res.load()
    for yy in range(N):  # contorno de 1 px por fora
        for xx in range(N):
            if ap[xx, yy] == 0 and any(0 <= xx + a < N and 0 <= yy + b < N and ap[xx + a, yy + b] > 0
                                       for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                op[xx, yy] = borda
    return res


VANILLA = "https://raw.githubusercontent.com/Mojang/bedrock-samples/main/resource_pack/textures"


def vanilla(caminho):
    """Textura do jogo (bedrock-samples), guardada em tools/vanilla/."""
    import subprocess
    local = ROOT / "tools/vanilla" / caminho.replace("/", "_")
    if not local.exists():
        local.parent.mkdir(exist_ok=True)
        subprocess.run(["curl", "-sfL", "-o", str(local), f"{VANILLA}/{caminho}"], check=True)
    return Image.open(local)


def _caixa(V, x0, x1, y0, y1, z0, z1, c):
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            for z in range(z0, z1 + 1):
                V[(x, y, z)] = c


def modelo_turbo():
    """Motor Turbo: bloco escuro com cilindros cromados, turbina azul e chama."""
    esc, cro, az = rgb(DARK), rgb("#D5DADF"), rgb("#3A7BD5")
    V = {}
    _caixa(V, 0, 9, 0, 5, 0, 6, esc)
    for x in (1, 4, 7):
        _caixa(V, x, x + 1, 6, 8, 1, 2, cro)
        _caixa(V, x, x + 1, 6, 8, 4, 5, cro)
    _caixa(V, 10, 12, 1, 4, 1, 5, az)            # turbina
    _caixa(V, 13, 13, 2, 3, 2, 4, rgb("#FF9A2E"))  # chama
    V[(14, 2, 3)] = rgb("#FFE08A")
    rnd = random.Random(17)
    return {k: tom(c, 1 + rnd.uniform(-0.04, 0.04)) for k, c in V.items()}


def main():
    out = ROOT / "Aviaore/textures/items"
    render(modelo_turbo(), rgb("#2A2E33")).save(out / "aviao_motor_turbo.png")
    flut = render(modelo_flutuadores(), rgb("#2A2E33"))
    flut.save(out / "aviao_flutuadores.png")
    for nome, cor in CORES_BARRA.items():
        pedaco_barra(cor).save(out / f"aviao_medidor_{nome}.png")


if __name__ == "__main__":
    main()
