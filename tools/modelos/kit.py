"""Escultura dos veículos novos do Wings & Wheels (proposta visual).
Espaço do desenho = o que se vê na tela: +x é a DIREITA do veículo, y para cima, nariz em -z, 16 px = 1 bloco.
Voxels viram caixas (malha gulosa) com a sombra dos cantos já pintada na textura; barras e placas são cubos girados.
Tudo cabe no formato do Bedrock: cubos com UV por face e giro próprio (na exportação, x = -(x + largura))."""
import itertools, math
from PIL import Image

FACES = ('north', 'south', 'east', 'west', 'up', 'down')
N = {'north': (0, 0, -1), 'south': (0, 0, 1), 'east': (1, 0, 0), 'west': (-1, 0, 0), 'up': (0, 1, 0), 'down': (0, -1, 0)}


def hx(c):
    return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) if isinstance(c, str) else tuple(c)


def mul(c, k):
    return tuple(max(0, min(255, round(v * k))) for v in c[:3]) + tuple(c[3:])


def mix(a, b, t):
    a, b = hx(a), hx(b)
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def luz(c):
    """Cor que brilha no escuro (alfa 130 na textura)."""
    return (*hx(c)[:3], 130)


def rnd(x, y, z=0):
    return (((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & 0xffff) / 0xffff - .5


def liso(c, g=.05):
    """Material liso: só um grão bem leve."""
    c = hx(c)
    return lambda x, y, z: mul(c, 1 + g * rnd(x // 2, y // 2, z // 2))


def tabua(c, passo=3, comp=17):
    """Tábuas ao longo de z, com emenda."""
    c = hx(c)

    def f(x, y, z):
        i = y // passo
        k = 1 + .10 * rnd(i, 7) + .05 * rnd(x, y, z // 3)
        if y % passo == 0:
            k *= .86
        if (z + i * 7) % comp == 0:
            k *= .85
        return mul(c, k)
    return f


def _cor(cor, *p):
    return cor(*p) if callable(cor) else hx(cor)


class Osso:
    def __init__(s, nome, piv, pai, tipo):
        s.nome, s.piv, s.pai, s.tipo, s.v, s.pl, s.luz = nome, piv, pai, tipo, {}, [], None

    # ---- voxels ----
    def cx(s, x0, y0, z0, w, h, d, cor):
        for x in range(x0, x0 + w):
            for y in range(y0, y0 + h):
                for z in range(z0, z0 + d):
                    s.v[x, y, z] = _cor(cor, x, y, z)

    def onde(s, x0, x1, y0, y1, z0, z1, teste, cor):
        for x in range(x0, x1):
            for y in range(y0, y1):
                for z in range(z0, z1):
                    if teste(x + .5, y + .5, z + .5):
                        s.v[x, y, z] = _cor(cor, x, y, z)

    def ell(s, cx, cy, cz, rx, ry, rz, cor):
        s.onde(math.floor(cx - rx), math.ceil(cx + rx), math.floor(cy - ry), math.ceil(cy + ry), math.floor(cz - rz), math.ceil(cz + rz),
               lambda x, y, z: ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 <= 1, cor)

    def disco(s, eixo, cx, cy, cz, r, esp, cor, dentro=0):
        """Disco/anel de raio r e espessura esp (de c para +eixo)."""
        c = [cx, cy, cz]
        a = 'xyz'.index(eixo)
        o = [i for i in range(3) if i != a]
        lim = [None] * 3
        lim[a] = (c[a], c[a] + esp)
        for i in o:
            lim[i] = (math.floor(c[i] - r), math.ceil(c[i] + r))
        s.onde(*lim[0], *lim[1], *lim[2], lambda *p: dentro ** 2 <= sum((p[i] - c[i]) ** 2 for i in o) <= r * r, cor)

    def casco(s, est, cor, passo=1):
        """Corpo por seções: est = [(z, meia-largura, y do centro, meia-altura, quadrado)], super-elipse em cada z."""
        for z in range(est[0][0], est[-1][0]):
            q = secao(est, (z // passo) * passo + passo / 2)
            hw, cy, hh, n = q
            for x in range(-math.ceil(hw), math.ceil(hw)):
                for y in range(math.floor(cy - hh), math.ceil(cy + hh)):
                    if (abs(x + .5) / hw) ** n + (abs(y + .5 - cy) / hh) ** n <= 1:
                        s.v[x, y, z] = _cor(cor, x, y, z)

    def cava(s, teste):
        for k in [k for k in s.v if teste(k[0] + .5, k[1] + .5, k[2] + .5)]:
            del s.v[k]

    def pinta(s, fn):
        for k, c in s.v.items():
            n = fn(*k, c)
            if n is not None:
                s.v[k] = hx(n)

    def espelha(s, de=None):
        """Copia para o outro lado (x -> -x-1)."""
        for (x, y, z), c in list((de or s).v.items()):
            s.v[-x - 1, y, z] = c
        if de:
            for p in de.pl:
                q = dict(p); w = p['s'][0]
                q['o'] = [-(p['o'][0] + w), *p['o'][1:]]; q['p'] = [-p['p'][0], *p['p'][1:]]; q['r'] = [p['r'][0], -p['r'][1], -p['r'][2]]
                s.pl.append(q)

    # ---- cubos girados ----
    def placa(s, o, t, cor, r=(0, 0, 0), p=(0, 0, 0)):
        """cor: cor lisa, ou f(face, u, v, largura, altura) -> cor ou None (furo)."""
        s.pl.append(dict(o=list(o), s=list(t), r=list(r), p=list(p), cor=cor))

    def barra(s, a, b, w, cor, h=None, sobra=0, rola=0):
        """Tubo reto de a até b, com seção w por h."""
        h = h or w
        d = [b[i] - a[i] for i in range(3)]
        L = math.dist(a, b)
        s.placa([a[0] - w / 2, a[1] - h / 2, a[2] - sobra], [w, h, L + 2 * sobra], cor,
                [math.degrees(-math.asin(d[1] / L)), math.degrees(math.atan2(d[0], d[2])), 0], a)

    def cano(s, pts, w, cor):
        for a, b in zip(pts, pts[1:]):
            s.barra(a, b, w, cor, sobra=w * .3)

    def par(s, a, b, w, cor, h=None, sobra=0):
        s.barra(a, b, w, cor, h, sobra)
        s.barra([-a[0], *a[1:]], [-b[0], *b[1:]], w, cor, h, sobra)


def secao(est, z):
    for a, b in zip(est, est[1:]):
        if z <= b[0]:
            t = max(0, (z - a[0]) / (b[0] - a[0]))
            t = t * t * (3 - 2 * t) * .5 + t * .5
            return [a[i] + (b[i] - a[i]) * t for i in range(1, 5)]
    return est[-1][1:]


class Veiculo:
    def __init__(s):
        s.o = {}

    def osso(s, nome, piv=(0, 0, 0), pai='corpo', tipo='normal'):
        """tipo: normal, vidro (material translúcido) ou lona (acende por dentro com a chama)."""
        if nome not in s.o:
            s.o[nome] = Osso(nome, piv, None if nome == 'corpo' else pai, tipo)
        return s.o[nome]

    def pisca(s, nome, c, cor, ritmo, raio=.8, pai='corpo', t=(2, 2, 2)):
        """Luz que pisca: caixinha t com centro em c e um clarão de raio (em blocos). ritmo = [período, [[início, duração], ...]] em segundos."""
        o = s.osso(nome, c, pai, 'pisca')
        o.placa([c[i] - t[i] / 2 for i in range(3)], t, cor); o.luz = [cor, raio, *ritmo]


FAROL_VOO = [1.4, [[0, .3]]]                       # vermelha: um clarão por volta
ESTROBO = [1.4, [[.7, .07], [.88, .07]]]           # branca: dois toques rápidos
ALTERNA = [[1.1, [[0, .42]]], [1.1, [[.55, .42]]]]  # um lado, depois o outro


def gulosa(vox, ordem):
    occ = {tuple(k[i] for i in ordem) for k in vox}
    usado, sai = set(), []
    for k in sorted(occ, key=lambda k: (k[1], k[2], k[0])):
        if k in usado:
            continue
        x, y, z = k
        livre = lambda *q: q in occ and q not in usado
        x1 = x
        while livre(x1 + 1, y, z):
            x1 += 1
        z1 = z
        while all(livre(a, y, z1 + 1) for a in range(x, x1 + 1)):
            z1 += 1
        y1 = y
        while all(livre(a, y1 + 1, c) for a in range(x, x1 + 1) for c in range(z, z1 + 1)):
            y1 += 1
        usado.update(itertools.product(range(x, x1 + 1), range(y, y1 + 1), range(z, z1 + 1)))
        sai.append((x, y, z, x1 - x + 1, y1 - y + 1, z1 - z + 1))
    inv = [ordem.index(i) for i in range(3)]
    return [(*[b[i] for i in inv], *[b[3 + i] for i in inv]) for b in sai]


def caixas(vox):
    return min((gulosa(vox, o) for o in itertools.permutations(range(3))), key=len)


def pixels(f, b):
    """Voxels da face, linha a linha, como vistos de fora (da esquerda para a direita, de cima para baixo)."""
    x, y, z, w, h, d = b
    X, Y, Z = range(x, x + w), range(y, y + h), range(z, z + d)
    if f == 'north': return [[(i, j, z) for i in reversed(X)] for j in reversed(Y)]
    if f == 'south': return [[(i, j, z + d - 1) for i in X] for j in reversed(Y)]
    if f == 'east': return [[(x + w - 1, j, k) for k in reversed(Z)] for j in reversed(Y)]
    if f == 'west': return [[(x, j, k) for k in Z] for j in reversed(Y)]
    if f == 'up': return [[(i, y + h - 1, k) for i in X] for k in Z]
    return [[(i, y, k) for i in X] for k in reversed(Z)]


def sombra(occ, k, n):
    """Canto encostado em outra peça escurece; quina solta clareia."""
    a = [i for i in range(3) if n[i] == 0]
    fora = tuple(k[i] + n[i] for i in range(3))
    s = 1.0
    for i in a:
        for q in (-1, 1):
            v = list(fora); v[i] += q
            if tuple(v) in occ:
                s -= .11
            else:
                v = list(k); v[i] += q
                if tuple(v) not in occ:
                    s += .075 if (i == 1 and q == 1) or n[1] == 1 else .03
    for q in (-1, 1):
        for t in (-1, 1):
            v = list(fora); v[a[0]] += q; v[a[1]] += t
            if tuple(v) in occ:
                s -= .04
    return max(.6, min(1.16, s))


def coleta(v):
    """Caixas de cada osso com o pedaço de textura de cada face."""
    ossos, total = [], 0

    def mancha(lin):
        return (len(lin[0]), len(lin), bytes(b for l in lin for c in l for b in ((*c, 255) if len(c) == 3 else c)))
    for o in v.o.values():
        cubos, vox = [], o.v
        occ = set(vox)
        meio = [sum(k[i] for k in vox) / max(1, len(vox)) for i in range(3)]
        for b in caixas(vox) if vox else []:
            fs = []
            for f in FACES:
                n, lin = N[f], pixels(f, b)
                ab = [[tuple(k[i] + n[i] for i in range(3)) not in occ for k in l] for l in lin]
                if not any(map(any, ab)):
                    fs.append(None); continue
                if o.tipo == 'vidro':   # só o lado de fora: por dentro a vista fica limpa
                    if sum(n[i] * (b[i] + b[3 + i] / 2 - meio[i]) for i in range(3)) <= 0:
                        fs.append(None); continue
                    fs.append(mancha([[vox[k] for k in l] for l in lin])); continue
                # pixel tapado por outra caixa repete a cor sem sombra (não aparece)
                fs.append(mancha([[vox[k] if len(vox[k]) > 3 or not a else mul(vox[k], sombra(occ, k, n)) for k, a in zip(l, q)] for l, q in zip(lin, ab)]))
            if any(f is not None for f in fs):
                cubos.append([*b, fs])
        for p in o.pl:
            w, h, d = p['s']
            fs = []
            for f in FACES:
                a, b = {'n': (w, h), 's': (w, h), 'e': (d, h), 'w': (d, h), 'u': (w, d), 'd': (w, d)}[f[0]]
                a, b = max(1, math.ceil(a - .01)), max(1, math.ceil(b - .01))
                cor = p['cor']
                if callable(cor):
                    lin = [[cor(f, i, j, a, b) for i in range(a)] for j in range(b)]
                    if all(c is None for l in lin for c in l):
                        fs.append(None); continue
                    lin = [[(0, 0, 0, 0) if c is None else hx(c) for c in l] for l in lin]
                else:
                    lin = [[hx(cor)] * a] * b
                    lin = [[hx(cor)]]
                fs.append(mancha(lin))
            cubos.append([*[round(q, 3) for q in p['o'] + p['s']], fs, [round(q, 3) for q in p['r']], [round(q, 3) for q in p['p']]])
        total += len(cubos)
        ossos.append(dict(n=o.nome, p=o.pai, o=list(o.piv), t=o.tipo, c=cubos) | (dict(l=o.luz) if o.luz else {}))
    return ossos, total


def monta(vs, larg=256):
    """vs = o mesmo veículo em cada cor. Devolve (geometria para a página, uma imagem por cor, número de cubos)."""
    cols = [coleta(v) for v in vs]
    ossos, total = cols[0]
    manchas = {}
    for bi, o in enumerate(ossos):
        for ci, c in enumerate(o['c']):
            todas = [col[0][bi]['c'][ci] for col in cols]
            assert all(t[:6] == c[:6] for t in todas), 'a malha mudou com a cor'
            c[6] = [None if c[6][k] is None else manchas.setdefault((*c[6][k][:2], tuple(t[6][k][2] for t in todas)), len(manchas)) for k in range(6)]
    ordem = sorted(manchas, key=lambda m: (-m[1], -m[0]))
    while True:
        x = y = alt = 0
        lugar = {}
        for m in ordem:
            if x + m[0] > larg:
                x, y, alt = 0, y + alt, 0
            lugar[manchas[m]] = (x, y, m[0], m[1])
            x += m[0]; alt = max(alt, m[1])
        if y + alt <= larg:
            break
        larg *= 2
    imgs = [Image.new('RGBA', (larg, larg)) for _ in vs]
    for m in ordem:
        for i, dados in zip(imgs, m[2]):
            i.paste(Image.frombytes('RGBA', m[:2], dados), lugar[manchas[m]][:2])
    for o in ossos:
        for c in o['c']:
            c[6] = [None if f is None else list(lugar[f]) for f in c[6]]
    return dict(w=larg, h=larg, b=ossos), imgs, total
