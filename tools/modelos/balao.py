from pecas import *

CREM = '#f3e9d0'
GOMOS, BOCA = 16, 62


def raio(y):
    """Perfil de gota: boca em BOCA, barriga mais alta, topo redondo."""
    P = [(0, 20), (14, 32), (30, 45), (48, 57), (66, 66), (84, 71.5), (98, 72.5), (112, 69.5), (126, 61), (138, 48), (147, 32), (152.5, 14), (154, 3)]
    t = y - BOCA
    for i in range(len(P) - 1):
        a, b = P[i], P[i + 1]
        if t <= b[0]:
            p, n = P[max(0, i - 1)], P[min(len(P) - 1, i + 2)]
            h = b[0] - a[0]; u = (t - a[0]) / h
            ma = (b[1] - p[1]) / (b[0] - p[0]) * h; mb = (n[1] - a[1]) / (n[0] - a[0]) * h
            return (2 * u ** 3 - 3 * u * u + 1) * a[1] + (u ** 3 - 2 * u * u + u) * ma + (3 * u * u - 2 * u ** 3) * b[1] + (u ** 3 - u * u) * mb
    return P[-1][1]


def pano(gomo, u, y, VERM, AMAR, MAR, SEG):
    """Cor do tecido: u de -1 a 1 na largura do gomo, y = altura. A mesma pintura de faixa de hoje, com raios e ziguezague."""
    t = y - BOCA
    zig = 5 * abs(u)
    if 78 + zig < t < 108 - zig: return MAR if not (81 + zig < t < 83.5 + zig or 102.5 - zig < t < 105 - zig) else AMAR
    if 74 + zig < t < 112 - zig: return CREM
    if t > 142: return VERM
    if t < 7: return MAR
    return [VERM, SEG, CREM, SEG][gomo % 4]


def balao(cor='padrao'):
    # gomos na cor, num tom claro dela e em creme; faixa escura com bordado
    VERM, AMAR, MAR, SEG = P = '#cf3a30', '#eeb02c', '#23365c', '#eeb02c'
    if cor != 'padrao':
        _, c0, _, fil = CORANTES[cor]
        VERM, AMAR, MAR, SEG = P = c0, (OURO if fil == CLARO else fil), escuro(cor), (fil if cor in PALIDAS else mix(c0, '#ffffff', .42))
    v = Veiculo(); c = v.osso('corpo', (0, 0, 0))
    e = v.osso('envelope', (0, BOCA, 0), 'corpo', 'lona')
    ys = [0, 9, 19, 30, 41, 53, 65, 77, 88, 99, 110, 120, 129, 137, 143.5, 148.5, 152]
    tg = math.tan(math.pi / GOMOS)
    for a, b in zip(ys, ys[1:]):
        ya, yb = BOCA + a, BOCA + b; ra, rb = raio(ya), raio(yb)
        L = math.hypot(yb - ya, rb - ra); incl = math.degrees(math.atan2(rb - ra, yb - ya)); W = math.ceil(2 * max(ra, rb) * tg + .6)
        for g in range(GOMOS):
            def pinta(f, u, w, Wd, H, g=g, ra=ra, rb=rb, ya=ya, yb=yb):
                if f != 'north': return None
                q = 1 - (w + .5) / H                       # 0 embaixo, 1 em cima
                meia = (ra + (rb - ra) * q) * tg + .55
                x = u + .5 - Wd / 2
                if abs(x) > meia: return None              # recorta o gomo na textura: encaixa sem degrau
                y = ya + (yb - ya) * q
                k = 1 - .13 * abs(x / meia) ** 3 + .03 * rnd(u // 2, w // 2, g)
                if abs(x) > meia - 1.3: return mul(hx(pano(g, x / meia, y, *P)), .68)     # fita de carga
                if w == H - 1: k *= .9
                sol = 1                                                             # emblema: sol na faixa
                if g % 4 == 2:
                    d, an = math.hypot(x, y - BOCA - 93), math.degrees(math.atan2(y - BOCA - 93, x))
                    if d < 4.6 or (d < 8.4 and abs((an + 360) % 45 - 22.5) > 13): return mul(hx(AMAR if d > 3 else CREM), k)
                return mul(hx(pano(g, x / meia, y, *P)), k)
            # placa em pé na frente (-z), deitada pela inclinação e levada ao lugar pelo giro
            e.placa([-W / 2, ya, -ra], [W, L, 0], pinta, [-incl, 0, 0], [0, ya, -ra])
            gira(e.pl[-1], g * 360 / GOMOS)
    e.disco('y', 0, BOCA + 152, 0, 15, 2, lambda x, y, z: hx(VERM) if math.hypot(x, z) < 8 else hx(CREM)); e.disco('y', 0, BOCA + 154, 0, 2.4, 2, liso(AMAR))
    # saia recortada em bandeirinhas
    for g in range(GOMOS):
        e.placa([-4.4, BOCA - 7, -19.6], [8.8, 8, 0], lambda f, u, w, W, H, g=g: None if f != 'north' or w > 3 + 4.5 * (1 - abs(u + .5 - W / 2) / (W / 2)) else hx(MAR if g % 2 else AMAR), [8, 0, 0], [0, BOCA, -19.6]); gira(e.pl[-1], g * 360 / GOMOS)
    # cesto de vime trançado, cantos redondos e borda de couro
    def canto(x, z, m): return max(abs(x), abs(z)) <= m and abs(x) + abs(z) <= 2 * m - 5
    def vime(x, y, z):
        u = x if abs(z + .5) > abs(x + .5) else z
        if y in (6, 11): return hx('#6e4522')
        return hx('#c18a50') if (u // 2 + y) % 2 == 0 else mul(hx('#96622f'), 1 + .08 * rnd(u // 2, y))
    c.onde(-24, 24, 0, 2, -24, 24, lambda x, y, z: canto(x, z, 24), lambda x, y, z: hx('#7a5028') if (x // 4) % 2 else hx('#8a5c30'))
    c.onde(-24, 24, 2, 15, -24, 24, lambda x, y, z: canto(x, z, 24) and not canto(x, z, 22), vime)
    c.onde(-25, 25, 14, 17, -25, 25, lambda x, y, z: canto(x, z, 25) and not canto(x, z, 21.5) and not (y > 16 and not canto(x, z, 24.4)), lambda x, y, z: hx(COURO_ESC) if (x + z) % 9 == 0 else liso(COURO)(x, y, z))
    # degrau do lado e alças
    c.cx(-5, 4, -25, 10, 3, 1, liso('#3a2616'))
    # bancos estofados nas mesmas alturas de hoje
    for z, y in ((-9, 10), (9, 16)):
        c.cx(-20, 2, z, 40, y - 4, 7, tabua('#9a6a3a')); c.cx(-20, y - 2, z, 40, 2, 7, lambda x, y, z: mul(hx(VERM), .8 if x % 5 == 0 else 1)); 
    # 4 postes encapados, cabos até a boca e lampiões acesos
    for sx in (1, -1):
        for sz in (1, -1):
            c.barra([sx * 21, 16, sz * 21], [sx * 17, 50, sz * 17], 2.2, anel(COURO, COURO_ESC, 3)); 
            c.barra([sx * 21, 16, sz * 21], [sx * 14.6, BOCA + 1, sz * 14.6], .7, corda); c.barra([sx * 17, 50, sz * 17], [sx * 19.5, BOCA + 1, sz * 5], .6, corda); c.barra([sx * 17, 50, sz * 17], [sx * 5, BOCA + 1, sz * 19.5], .6, corda)
            x, z = (24 if sx > 0 else -27), (14 if sz > 0 else -17)
            c.cx(x, 9, z, 3, 4, 3, lambda i, j, k: luz('#ffcf6b')); c.cx(x, 13, z, 3, 1, 3, liso(LATAO)); c.cx(x, 8, z, 3, 1, 3, liso(LATAO)); c.barra([x + 1.5, 14, z + 1.5], [x + 1.5 - sx * 2, 17, z + 1.5], .5, LATAO)
    # sacos de areia amarrados
    for x, z in ((-28, -3), (25, -3), (-28, 3), (25, 3), (-9, 25), (6, 25)):
        o = (x + 1.5, z + 1.5); c.ell(o[0], 6, o[1], 2.2, 3.2, 2.2, lambda i, j, k: hx('#8c7a52') if j == 8 else liso('#d3c295')(i, j, k)); c.barra([o[0], 9, o[1]], [o[0] * .93, 15, o[1] * .93], .6, corda)
    # queimador duplo com serpentina, no quadro acima das cabeças
    for a, b in (((-17, -17), (17, -17)), ((-17, 17), (17, 17)), ((-17, -17), (-17, 17)), ((17, -17), (17, 17)), ((-17, 0), (17, 0))): c.barra([a[0], 50, a[1]], [b[0], 50, b[1]], 1.4, ACO)
    for x in (-5, 5):
        c.disco('y', x, 48, 0, 2.4, 3, liso(LATAO)); c.disco('y', x, 51, 0, 3.6, 6, lambda i, j, k: hx(CROMO) if j % 2 else hx('#8a5a34'), dentro=2)
        c.barra([x, 48, 1], [x * 2.6, 36, 15], .6, BORRACHA)
        c.disco('y', x * 3.4, 2, 18.5, 2.8, 10, lambda i, j, k: hx(CROMO) if j not in (4, 9) else hx(VERM))
    f = v.osso('chama', (0, 55, 0))
    for x in (-5, 5):
        for r, h, q in ((2.6, 9, '#ff7a1c'), (1.7, 14, '#ffc23a'), (.9, 18, '#fff3b0')): f.ell(x, 55 + h / 2, 0, r, h / 2 + 1, r, lambda *k, q=q: luz(q))
    # flâmulas compridas na barriga do balão
    fl = v.osso('flamulas', (0, BOCA + 60, 0), 'envelope')
    for g in range(0, GOMOS, 4):
        R = raio(BOCA + 60) + .8
        fl.placa([-1.5, BOCA + 34, -R], [3, 26, 0], lambda f, u, w, W, H, g=g: None if w > H - 3 and u == 1 else hx(VERM if w // 4 % 2 else CREM), [0, 0, 0], [0, BOCA + 60, -R]); gira(fl.pl[-1], g * 360 / GOMOS + 180 / GOMOS)
    # oito luzes que correm em volta da barriga e uma vermelha no topo
    for i in range(8):
        a = math.radians(45 * i + 22.5); R = raio(BOCA + 66) + 1
        v.pisca(f'pisca_{i}', (round(R * math.sin(a), 2), BOCA + 66, round(-R * math.cos(a), 2)), '#fff0c0', [1.6, [[i * .2, .3]]], 1.9, 'envelope', (4, 4, 4))
    v.pisca('pisca_topo', (0, BOCA + max(k[1] for k in e.v) - BOCA + 2.5 if e.v else BOCA + 158, 0), '#ff3524', FAROL_VOO, 2.4, 'envelope', (4, 4, 4))
    b = v.osso('bau', (0, 8, 28)); bau(b, -6, 5, 25, 12, 9, 8); b.par([4.5, 14, 26], [4.5, 17, 24], .8, COURO, h=1.4)
    return v


def gira(p, ang):
    """Leva a placa ao lugar girando em volta do eixo y: move o pivô e soma o giro (x primeiro, depois y: a ordem do Bedrock)."""
    a = math.radians(ang); (x, y, z), o = p['p'], p['o']
    nx, nz = x * math.cos(a) + z * math.sin(a), -x * math.sin(a) + z * math.cos(a)
    p['o'] = [o[0] - x + nx, o[1], o[2] - z + nz]; p['p'] = [nx, y, nz]; p['r'] = [p['r'][0], ang, p['r'][2]]
