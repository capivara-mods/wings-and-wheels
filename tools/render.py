"""Renderizador isométrico de modelos Bedrock (cubos em pixels).

- render_bedrock(geo_json, texture_png): modelo real com box-UV.
- render_cubes(cubes): cubos com material procedural (propostas).
"""
import json, math, random
import numpy as np
from PIL import Image

SCALE = 6  # px de tela por pixel de modelo


def norm(v):
    v = np.array(v, float)
    return v / np.linalg.norm(v)


class Cam:
    def __init__(self, d=(-1.0, 0.8, -1.25)):
        self.d = norm(d)                      # aponta da cena para a câmera
        up = np.array([0, 1.0, 0])
        self.right = norm(np.cross(up, self.d))
        self.up = norm(np.cross(self.d, self.right))

    def proj(self, p):
        p = np.array(p, float)
        return np.array([p @ self.right, -(p @ self.up)]) * SCALE

    def depth(self, p):
        return float(np.array(p, float) @ self.d)


def rot_matrix(rx, ry, rz):
    rx, ry, rz = map(math.radians, (rx, ry, rz))
    Rx = np.array([[1, 0, 0], [0, math.cos(rx), -math.sin(rx)], [0, math.sin(rx), math.cos(rx)]])
    Ry = np.array([[math.cos(ry), 0, math.sin(ry)], [0, 1, 0], [-math.sin(ry), 0, math.cos(ry)]])
    Rz = np.array([[math.cos(rz), -math.sin(rz), 0], [math.sin(rz), math.cos(rz), 0], [0, 0, 1]])
    return Rz @ Ry @ Rx


def cube_faces(origin, size, rotation=None, pivot=None):
    """Devolve faces: nome -> (A topo-esq, B topo-dir, C baixo-esq, normal) em 3D."""
    x0, y0, z0 = origin
    w, h, d = size
    x1, y1, z1 = x0 + w, y0 + h, z0 + d
    P = lambda x, y, z: np.array([x, y, z], float)
    f = {
        # vista de fora; A=top-left, B=top-right, C=bottom-left
        'north': (P(x1, y1, z0), P(x0, y1, z0), P(x1, y0, z0), P(0, 0, -1)),
        'south': (P(x0, y1, z1), P(x1, y1, z1), P(x0, y0, z1), P(0, 0, 1)),
        'east':  (P(x1, y1, z1), P(x1, y1, z0), P(x1, y0, z1), P(1, 0, 0)),
        'west':  (P(x0, y1, z0), P(x0, y1, z1), P(x0, y0, z0), P(-1, 0, 0)),
        'up':    (P(x1, y1, z1), P(x0, y1, z1), P(x1, y1, z0), P(0, 1, 0)),
        'down':  (P(x1, y0, z0), P(x0, y0, z0), P(x1, y0, z1), P(0, -1, 0)),
    }
    if rotation:
        R = rot_matrix(*rotation)
        pv = np.array(pivot, float)
        f = {k: tuple((R @ (v - pv) + pv) if i < 3 else (R @ v) for i, v in enumerate(t)) for k, t in f.items()}
    return f


SHADE = {'up': 1.0, 'north': 0.86, 'south': 0.86, 'east': 0.74, 'west': 0.74, 'down': 0.55}


def shade_patch(patch, k):
    a = np.array(patch.convert('RGBA'), float)
    a[..., :3] *= k
    return Image.fromarray(np.clip(a, 0, 255).astype('uint8'), 'RGBA')


class Canvas:
    def __init__(self, cam):
        self.cam = cam
        self.items = []  # (prio, depth, patch, A, B, C)

    def add_face(self, patch, A, B, C, normal, name, prio=0, both=False, force=False):
        n = np.array(normal, float)
        facing = n @ self.cam.d
        if facing <= 0 and not both and not force:
            return
        if patch.width == 0 or patch.height == 0:
            return
        k = SHADE.get(name, 0.8)
        if both and facing < 0:
            k *= 0.8
        center = (A + B + C + (B + C - A)) / 4
        self.items.append((prio, self.cam.depth(center), shade_patch(patch, k), A, B, C))

    def render(self, pad=24):
        pts = [self.cam.proj(p) for it in self.items for p in (it[3], it[4], it[5], it[4] + it[5] - it[3])]
        pts = np.array(pts)
        mn, mx = pts.min(0) - pad, pts.max(0) + pad
        W, H = int(mx[0] - mn[0]), int(mx[1] - mn[1])
        out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        for prio, dep, patch, A, B, C in sorted(self.items, key=lambda t: (t[0], t[1])):
            a, b, c = (self.cam.proj(p) - mn for p in (A, B, C))
            w, h = patch.size
            M = np.column_stack([(b - a) / w, (c - a) / h])  # tela = a + M @ (s,t)
            if abs(np.linalg.det(M)) < 1e-6:
                continue
            Mi = np.linalg.inv(M)
            off = -Mi @ a
            data = (Mi[0, 0], Mi[0, 1], off[0], Mi[1, 0], Mi[1, 1], off[1])
            layer = patch.transform((W, H), Image.AFFINE, data, resample=Image.NEAREST)
            out.alpha_composite(layer)
        return out


# ---------------------------------------------------------------- modelo real
def box_uv_rects(u, v, w, h, d):
    return {
        'east': (u, v + d, d, h), 'north': (u + d, v + d, w, h),
        'west': (u + d + w, v + d, d, h), 'south': (u + 2 * d + w, v + d, w, h),
        'up': (u + d, v, w, d), 'down': (u + d + w, v, w, d),
    }


def render_bedrock(geo_path, tex_path, cam=None):
    cam = cam or Cam()
    geo = json.load(open(geo_path))['minecraft:geometry'][0]
    tex = Image.open(tex_path).convert('RGBA')
    cv = Canvas(cam)
    for bone in geo['bones']:
        for c in bone.get('cubes', []):
            w, h, d = c['size']
            rects = box_uv_rects(*c['uv'], math.ceil(w), math.ceil(h), math.ceil(d))
            faces = cube_faces(c['origin'], c['size'], c.get('rotation'), c.get('pivot'))
            flat = 0 in (w, h, d)
            for name, (A, B, C, n) in faces.items():
                x, y, rw, rh = rects[name]
                if rw < 1 or rh < 1:
                    continue
                patch = tex.crop((int(x), int(y), int(x + rw), int(y + rh)))
                if name in ('east', 'west') and c.get('mirror'):
                    name2 = 'west' if name == 'east' else 'east'
                    x, y, rw, rh = rects[name2]
                    patch = tex.crop((int(x), int(y), int(x + rw), int(y + rh))).transpose(Image.FLIP_LEFT_RIGHT)
                if name == 'down':
                    patch = patch.transpose(Image.FLIP_TOP_BOTTOM)
                if patch.getextrema()[3][1] == 0:
                    continue
                cv.add_face(patch, A, B, C, n, name, both=flat)
    return cv.render()


# ---------------------------------------------------------------- materiais
def hexrgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def jitter(c, amt, rnd):
    k = 1 + rnd.uniform(-amt, amt)
    return tuple(max(0, min(255, int(v * k))) for v in c)


def make_patch(mat, w, h, face, seed):
    w, h = max(1, int(round(w))), max(1, int(round(h)))
    rnd = random.Random(seed)
    kind = mat[0]
    base = hexrgb(mat[1])
    img = Image.new('RGBA', (w, h))
    px = img.load()
    alpha = 255
    for yy in range(h):
        for xx in range(w):
            c = jitter(base, 0.05, rnd)
            if kind == 'planks':
                if yy % 4 == 3:
                    c = tuple(int(v * 0.72) for v in base)
                elif (xx + (yy // 4) * 7) % 13 == 0:
                    c = tuple(int(v * 0.8) for v in base)
            elif kind == 'canvas':
                if xx % 6 == 0:
                    c = tuple(int(v * 0.9) for v in base)
            elif kind == 'metal':
                c = jitter(base, 0.03, rnd)
                if (xx in (1, w - 2) or yy in (1, h - 2)) and (xx + yy) % 3 == 0 and w > 4 and h > 4:
                    c = tuple(min(255, int(v * 1.25)) for v in base)
            elif kind == 'wicker':
                c = base if (xx // 2 + yy // 2) % 2 == 0 else tuple(int(v * 0.78) for v in base)
            elif kind == 'stripes':
                alt = hexrgb(mat[2])
                c = jitter(base if (xx // 4) % 2 == 0 else alt, 0.04, rnd)
            elif kind == 'glass':
                # Painel com alfa 0 e moldura opaca: o material entity_alphatest é de
                # recorte (alfa > ~0,5 fica opaco), então vidro "meio transparente" vira parede.
                borda = xx in (0, w - 1) or yy in (0, h - 1)
                alpha = 255 if borda else 0
                c = tuple(int(v * 0.8) for v in base) if borda else base
            elif kind == 'glow':
                c = jitter(base, 0.12, rnd)
            elif kind == 'rubber':
                c = jitter(base, 0.08, rnd)
            elif kind == 'water':
                alpha = 200
                c = jitter(base, 0.04, rnd)
                if rnd.random() < 0.03:
                    c = (200, 230, 245)
            # contorno sutil
            if kind not in ('glass', 'water', 'glow') and (xx in (0, w - 1) or yy in (0, h - 1)) and w > 2 and h > 2:
                c = tuple(int(v * 0.82) for v in c)
            px[xx, yy] = (*c, alpha)
    return img


def render_cubes(cubes, cam=None):
    cam = cam or Cam()
    cv = Canvas(cam)
    for i, c in enumerate(cubes):
        o, s, mat = c['o'], c['s'], c['m']
        faces = cube_faces(o, s, c.get('r'), c.get('p'))
        w, h, d = s
        dims = {'north': (w, h), 'south': (w, h), 'east': (d, h), 'west': (d, h), 'up': (w, d), 'down': (w, d)}
        flat = 0 in (w, h, d)
        for name, (A, B, C, n) in faces.items():
            fw, fh = dims[name]
            if fw <= 0 or fh <= 0:
                continue
            patch = make_patch(mat, fw, fh, name, seed=i * 10 + len(name))
            cv.add_face(patch, A, B, C, n, name, prio=c.get('prio', 0), both=flat)
    return cv.render()


# ---------------------------------------------------------------- misto
_TEX_CACHE = {}


def tex_patch(path, rect, w, h):
    """Ladrilha um recorte da textura original até w×h."""
    if path not in _TEX_CACHE:
        _TEX_CACHE[path] = Image.open(path).convert('RGBA')
    src = _TEX_CACHE[path].crop((rect[0], rect[1], rect[0] + rect[2], rect[1] + rect[3]))
    w, h = max(1, int(round(w))), max(1, int(round(h)))
    out = Image.new('RGBA', (w, h))
    for yy in range(0, h, src.height):
        for xx in range(0, w, src.width):
            out.paste(src, (xx, yy))
    return out


def add_bedrock(cv, geo_path, tex_path, skip=()):
    geo = json.load(open(geo_path))['minecraft:geometry'][0]
    tex = Image.open(tex_path).convert('RGBA')
    n = -1
    for bone in geo['bones']:
        for c in bone.get('cubes', []):
            n += 1
            if n in skip:
                continue
            w, h, d = c['size']
            rects = box_uv_rects(*c['uv'], w, h, d)
            faces = cube_faces(c['origin'], c['size'], c.get('rotation'), c.get('pivot'))
            flat = 0 in (w, h, d)
            for name, (A, B, C, nn) in faces.items():
                x, y, rw, rh = rects[name]
                if rw <= 0 or rh <= 0:
                    continue
                if name in ('east', 'west') and c.get('mirror'):
                    x, y, rw, rh = rects['west' if name == 'east' else 'east']
                    patch = tex.crop((int(x), int(y), int(x + rw), int(y + rh))).transpose(Image.FLIP_LEFT_RIGHT)
                else:
                    patch = tex.crop((int(x), int(y), int(x + rw), int(y + rh)))
                if name == 'down':
                    patch = patch.transpose(Image.FLIP_TOP_BOTTOM)
                if patch.getextrema()[3][1] == 0:
                    continue
                cv.add_face(patch, A, B, C, nn, name, both=flat)


def add_cubes(cv, cubes):
    for i, c in enumerate(cubes):
        o, s, mat = c['o'], c['s'], c['m']
        faces = cube_faces(o, s, c.get('r'), c.get('p'))
        w, h, d = s
        dims = {'north': (w, h), 'south': (w, h), 'east': (d, h), 'west': (d, h), 'up': (w, d), 'down': (w, d)}
        flat = 0 in (w, h, d)
        for name, (A, B, C, n) in faces.items():
            fw, fh = dims[name]
            if fw <= 0 or fh <= 0:
                continue
            if mat[0] == 'tex':
                patch = tex_patch(mat[1], mat[2] if name != 'up' or len(mat) < 4 else mat[3], fw, fh)
            else:
                patch = make_patch(mat, fw, fh, name, seed=i * 10 + len(name))
            cv.add_face(patch, A, B, C, n, name, prio=c.get('prio', 0), both=flat)
