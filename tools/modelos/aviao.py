from pecas import *

Y = 18   # altura do eixo do motor
# os olhos do piloto ficam em (0, 31.7, 4), medido por foto do jogo: nada pode ficar na frente deles
ASA = 46   # altura da asa de cima


def aviao(cor='padrao'):
    # sem corante: carvalho com vermelho. Com corante: corpo, capô, pontas e cauda na cor, flecha lateral no contraste
    corpo, dest, flecha, borda = '#B8945F', '#B3312C', '#B3312C', CREME
    if cor != 'padrao':
        _, corpo, flecha, borda = CORANTES[cor]; dest = borda if cor in PALIDAS else corpo
    desc = mul(hx(dest), .72)
    v = Veiculo(); c = v.osso('corpo', (0, Y, 0))
    est = [(-11, 8.2, Y, 8.2, 2.3), (-4, 8, Y, 8.4, 2.5), (12, 7.6, Y, 8.6, 2.6), (26, 6.8, Y + .6, 7.8, 2.4), (38, 4.2, Y + 2.5, 5, 2.2), (51, 1.6, Y + 5, 2.4, 2)]
    tb = tabua(corpo)

    def pele(x, y, z):
        cy = secao(est, z + .5)[1]
        q = y - round(cy)
        if z < -5: return liso(dest)(x, y, z) if z not in (-6,) else hx(LATAO)      # capô do motor
        if abs(x) > 1 and q in (0, 1, 2) and z < 46: return liso(flecha)(x, y, z)       # flecha lateral
        if abs(x) > 1 and q in (-1, 3) and z < 46: return hx(borda)
        return tb(x, y, z)
    c.casco(est, pele)
    c.onde(-2, 2, 24, 31, 27, 44, lambda x, y, z: y < 28.4 - (z - 27) * .16 and abs(x) < 2.1 - (z - 27) * .05, liso(corpo))      # lombo atrás do 2º banco
    # 2 cabines abertas com borda de couro, no lugar dos bancos de hoje
    for z0, z1 in ((-2, 10), (14, 26)):
        c.cava(lambda x, y, z: abs(x) < 5 and y > 17 and z0 < z < z1)
        c.pinta(lambda x, y, z, q: '#3b2a1c' if abs(x + .5) < 5 and y == 16 and z0 < z < z1 else None)
        for x in range(-6, 6):
            for z in range(z0 - 1, z1 + 1):
                if x in (-6, 5) or z in (z0 - 1, z1):
                    t = max([k[1] for k in c.v if k[0] == x and k[2] == z], default=24)
                    c.v[x, t + 1, z] = c.v[x, t, z] = hx(COURO)
        e = estofado(COURO)
        c.cx(-5, 17, z1 - 9, 10, 2, 7, e); c.cx(-5, 17, z1 - 2, 10, 9, 2, e)
        c.cx(-5, 21, z0, 10, 4, 1, lambda x, y, z: luz('#9ff0c0') if y in (22, 23) and x % 4 in (0, 1) else hx('#33261b'))
        c.barra([0, 17, z0 + 4], [0, 23, z0 + 5], .8, ACO_ESC); c.cx(-1, 23, z0 + 5, 1, 1, 1, liso(dest))
    # motor em estrela: capota redonda, 9 cilindros à vista e miolo
    c.disco('z', 0, Y, -17, 9.2, 6, lambda x, y, z: hx(LATAO) if z == -17 else liso(dest)(x, y, z), dentro=7.2)
    c.disco('z', 0, Y, -12, 7.3, 1, liso('#1d2023'))
    c.disco('z', 0, Y, -17, 2.9, 5, liso(ACO))
    for i in range(9):
        t = math.radians(i * 40 + 90); d = (math.cos(t), math.sin(t))
        c.barra([d[0] * 2.5, Y + d[1] * 2.5, -14.5], [d[0] * 7, Y + d[1] * 7, -14.5], 2.6, anel('#6c757c', '#30363b', 1), h=2.6)
        c.barra([d[0] * 6, Y + d[1] * 6, -16.2], [d[0] * 2.5, Y + d[1] * 2.5, -16.6], .6, CROMO)
    c.cano([[7.6, 12, -12], [8.8, 11, -8], [8.8, 10.6, 2], [9.6, 10, 6]], 1.8, '#7b5a45'); c.cano([[-7.6, 12, -12], [-8.8, 11, -8], [-8.8, 10.6, 2], [-9.6, 10, 6]], 1.8, '#7b5a45')
    # asas de lona com nervuras, ponta redonda e bordo de fuga recortado
    def asa(o, meia, y, z0, z1, dy=lambda ax: 0, corte=None, so=None):
        cz, fundo = (z0 + z1) / 2, (z1 - z0) / 2
        for x in range(-meia, meia):
            ax = abs(x + .5)
            r = 1 if ax < meia - 9 else math.sqrt(max(0, 1 - ((ax - meia + 9) / 9) ** 2))
            zf = cz + fundo * r - (1 if int(ax) % 8 in (3, 4, 5) else 0)
            for z in range(z0, z1):
                if not cz - fundo * r <= z + .5 <= zf or (corte and corte(ax, z)) or (so and not so(ax, z)): continue
                lona = mul(hx(CREME), (.87 if int(ax) % 8 == 0 else 1.0) * (1 + .03 * rnd(x, z)))
                p = ax + (z - z0) * .35
                q = hx(dest) if p > meia - 9 or meia - 15 < p < meia - 12 else lona
                if z <= z0 + 1: q = mul(q, .93) if q != lona else hx(mix(corpo, CREME, .25))
                for e in (0, 1):
                    if e == 1 and (z < z0 + 1 or z > z1 - 5): continue      # perfil: fino na frente e atrás
                    o.v[x, y + dy(ax) + e, z] = q if e or not (z < z0 + 1 or z > z1 - 5) else q
    ail = lambda ax, z: 22 <= ax < 42 and z >= -1
    asa(c, 48, ASA, -15, 4, corte=lambda ax, z: ail(ax, z) or (ax < 7 and z > -4))                      # de cima: mais alta e recortada
    asa(c, 45, 11, -7, 9, dy=lambda ax: int(ax > 16) + int(ax > 32))
    for n, s in (('aileron_e', -1), ('aileron_d', 1)):
        a = v.osso(n, (0, ASA + 1, -1))
        asa(a, 48, ASA, -15, 4, so=lambda ax, z: ail(ax, z)); a.cava(lambda x, y, z: x * s < 0)
    # montantes em N, cabana (atrás do piloto, para não tapar a visão) e cabos cruzados
    for z in (-10, 1):
        c.par([33, 13, z + 5], [35, ASA + 1, z], 1.6, corpo, h=2.4)
    c.par([33, 13, 6], [35, ASA + 1, -10], 1.1, corpo)
    c.par([6, 25, 12], [10, ASA + 1, 2], 1.3, ACO_ESC)
    for z in (-7, 2):
        c.par([8, 15, z + 2], [34, ASA, z], .35, '#c9ced2'); c.par([10, ASA, z], [33, 14, z + 3], .35, '#c9ced2')
    # luzes: vermelha na esquerda, verde na direita, farol na asa de baixo
    c.cx(-49, ASA, -8, 1, 2, 3, lambda *k: VERM_LUZ); c.cx(48, ASA, -8, 1, 2, 3, lambda *k: VERDE_LUZ)
    c.disco('z', -20, 11.6, -9, 2.3, 2, lambda x, y, z: FAROL if z == -9 else hx(LATAO))
    # luzes que piscam: duas brancas nas pontas da asa, uma vermelha no leme e outra na barriga
    for s, n in ((-1, 'e'), (1, 'd')): v.pisca('pisca_asa_' + n, (s * 49, ASA + 1, -3), '#ffffff', ESTROBO, .9)
    v.pisca('pisca_barriga', (0, min(k[1] for k in c.v if k[0] == 0 and k[2] == 14) - .6, 14), '#ff3524', FAROL_VOO, .8)
    # cauda redonda, com leme e profundor que se mexem
    fx = lambda ax, z: int(z) % 5 < 3
    def est_h(o, z0, z1):
        for x in range(-18, 18):
            for z in range(z0, z1):
                ax = abs(x + .5)
                if (ax / 18) ** 2.4 + (max(0, 46 - z) / 9) ** 2 <= 1 and (ax / 18) ** 3 + (max(0, z - 46) / 8) ** 2.4 <= 1 and not (z >= 48 and ax < 1.5):
                    o.v[x, 23, z] = hx(dest) if ax > 13.5 else hx(CREME) if ax > 12 else mul(hx(CREME), .87 if int(ax) % 6 == 0 else 1)
    est_h(c, 37, 48); est_h(v.osso('profundor', (0, 23.5, 48)), 48, 54)
    def deriva(o, z0, z1):
        for y in range(23, 42):
            for z in range(z0, z1):
                zi = 39 + max(0, y - 24) * .55
                if z + .5 >= zi and ((y - 23) / 18.5) ** 2.6 + (max(0, z - 47) / 8) ** 2.4 <= 1:
                    q = hx(dest)
                    if z >= 48 and (y // 3) % 2: q = hx(CREME)
                    for x in (-1, 0): o.v[x, y, z] = q
    deriva(c, 38, 48); deriva(v.osso('leme', (0, 24, 48)), 48, 56)
    v.pisca('pisca_cauda', (0, 42.6, 51), '#ff3524', FAROL_VOO, 1, 'leme')
    # hélice de madeira laminada, com torção, ponta de latão e bico redondo
    h = v.osso('helice', (0, Y, -20))
    h.ell(0, Y, -19, 3.2, 3.2, 5.4, lambda x, y, z: hx(LATAO) if z < -22 else liso(dest)(x, y, z)); h.cava(lambda x, y, z: z > -18)
    for s in (1, -1):
        for a, b, w, g in ((2, 7, 2.6, 38), (7, 13, 3.4, 26), (13, 17, 2.8, 17)):
            pa = lambda f, u, vv, W, H, a=a: hx(LATAO) if a == 13 and (vv > H - 3 if s > 0 else vv < 2) and f in ('north', 'south') else hx('#a9713a') if u % 2 else hx('#7e5026')
            y0 = Y + a if s > 0 else Y - b
            h.placa([-w / 2, y0, -20.4], [w, b - a, .8], pa, [0, g * s, 0], [0, Y, -20])
    # vidros curvos de verdade nas duas cabines; o do piloto é baixo, porque a moldura ficava na altura dos olhos
    g = v.osso('vidro', (0, 0, 0), 'corpo', 'vidro')
    for z, alto in ((-3, 3), (13, 6)):
        t = 26
        g.placa([-4, t, z], [8, alto, .5], vidro_placa(LATAO), [24, 0, 0], [0, t, z])
        for s in (1, -1):
            g.placa([-2.5 + s * 5.4, t, z + 1.4], [4, alto - 1, .5], vidro_placa(LATAO), [20, -s * 48, 0], [s * 5.4, t, z + 1.4])
    # trem: rodas com raios, calota da cor do avião e pernas em V
    r = v.osso('rodas', (0, 5, -5))
    for s in (1, -1):
        w = v.osso('roda_' + 'ed'[s > 0], (s * 11, 5, -5), 'rodas')
        roda(w, s, 9 if s > 0 else -12, 5, -5, 5, 3, dest, LATAO, tala=False)
        r.barra([s * 5, 11, -10], [s * 10, 5, -5], 1.3, corpo, h=2); r.barra([s * 5, 11, 1], [s * 10, 5, -5], 1.3, corpo, h=2)
    r.barra([-9, 5, -5], [9, 5, -5], 1, ACO_ESC)
    r.barra([0, 21, 46], [0, 16.5, 51], 1.1, ACO_ESC); r.disco('x', -1, 15.5, 51, 2, 2, liso(BORRACHA))
    # flutuadores com quilha e degrau
    f = v.osso('flutuadores', (0, 0, 0)); m = Osso('m', 0, 0, 0)
    fe = [(-27, .8, 2.4, .9, 2), (-20, 3, 1.6, 2.4, 2.3), (-8, 3.8, 1.2, 3.2, 2.6), (8, 3.8, 1.2, 3.2, 2.6), (22, 2.8, 1.9, 2.4, 2.4), (32, 1.2, 3, 1.1, 2)]
    m.casco(fe, lambda x, y, z: hx(dest) if y == 1 else hx(MARINHO) if y < 0 else mul(hx('#f3f1ea'), .9 if z % 12 == 0 else 1))
    m.cava(lambda x, y, z: z > 9 and y < -1)
    for (x, y, z), q in m.v.items(): f.v[x + 15, y, z] = q
    f.espelha()
    for z in (-10, 8):
        f.par([14, 4, z], [6, 11, z], 1.2, ACO, h=2)
        f.par([16, 4, z], [22, 12, z + 2], 1, ACO)
    f.barra([-13, 4.5, -10], [13, 4.5, -10], 1, ACO); f.barra([-13, 4.5, 8], [13, 4.5, 8], 1, ACO)
    f.par([15, 5, 31], [15, -1, 33], 1, ACO_ESC, h=3)
    b = v.osso('bau', (0, 24, 33)); bau(b, -5, 26, 28, 10, 8, 9)
    b.par([5.4, 30, 30], [5.4, 24, 30], .8, COURO, h=1.6)
    return v


def disco_giro(r, borda, cor):
    """Borrão translúcido da pá em alta rotação (só aparece com o motor ligado)."""
    b, q = hx(borda), hx(cor)

    def f(face, u, v, w, h):
        d = math.hypot(u + .5 - w / 2, v + .5 - h / 2) / (w / 2) * r
        if d > r: return None
        return (*b, 62) if d > r - 2 else (*q, 30) if d > 4 else None
    return f
