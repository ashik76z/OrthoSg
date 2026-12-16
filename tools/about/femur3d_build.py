"""Builds /img/about-femur.bin: a stylised but anatomically proportioned proximal femur of a child (about 8-10 years),
with an open capital physis and greater trochanteric apophysis, for the About page 3D figures.

Modelling: smooth union of capsules and ellipsoids (signed distance fields), grooves at the growth plates,
a cut shaft showing the medullary canal, marching cubes, then decimation.
Axes: +X lateral, +Y superior, +Z anterior (a left femur in a right-handed frame). Units roughly mm.
Run:  python3 tools/about/femur3d_build.py   (needs numpy, scikit-image, fast-simplification)
Binary layout (little endian):
  char[4] 'OSGF'; uint32 nVert; uint32 nIdx; float32[3] min; float32[3] max
  int16[3*nVert] positions (quantised to the bounding box); int8[3*nVert] normals; uint8[nVert] region; uint8[nVert] occlusion
  uint16|uint32[nIdx] triangle indices (uint32 only if nVert > 65535)
Regions: 0 diaphysis, 1 metaphysis, 2 physis, 3 epiphysis, 4 apophysis.
"""
import numpy as np, struct, sys, os
from skimage.measure import marching_cubes
import fast_simplification

def norm(v): v = np.asarray(v, float); return v / np.linalg.norm(v)

# ---- anatomy (child proportions) ----
H = np.array([0.0, 0.0, 0.0]); RH = 17.5                       # femoral head centre and radius
NSA, ANTE = np.radians(136), np.radians(20)                     # neck-shaft angle, femoral anteversion
up = np.cos(np.pi - NSA)                                        # head direction from neck: elevation component
U = norm([-np.sqrt(1 - up**2) * np.cos(ANTE), up, np.sqrt(1 - up**2) * np.sin(ANTE)])   # towards the head
N = H - U * 46                                                  # neck base on the shaft
S_TOP = np.array([N[0] + 4, N[1] - 6, N[2] - 3])                # top of shaft axis
S_MID = np.array([S_TOP[0] + 3, -120.0, S_TOP[2] + 3])          # gentle anterior bow
S_BOT = np.array([S_TOP[0] + 5, -200.0, S_TOP[2] - 1])
CUT_Y = -165.0
PHY_S = 7.0                                                     # capital physis: distance from head centre along -U
G = np.array([N[0] + 14, N[1] + 24, N[2] - 3])                   # greater trochanter centre (posterolateral)
LT = np.array([S_TOP[0] - 12, -50.0, S_TOP[2] - 8])             # lesser trochanter (posteromedial)

def capsule(p, a, b, ra, rb):
    pa, ba = p - a, b - a
    h = np.clip((pa @ ba) / (ba @ ba), 0, 1)
    r = ra + (rb - ra) * h
    return np.linalg.norm(pa - h[..., None] * ba, axis=-1) - r

def ellipsoid(p, c, r):
    q = (p - c) / r
    k0 = np.linalg.norm(q, axis=-1); k1 = np.linalg.norm(q / r, axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)

def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)

def neck(p):
    # elliptical neck: taller (supero-inferior) than deep (antero-posterior)
    e2 = norm(np.cross(U, [0, 0, 1.0])); e3 = np.cross(U, e2)
    q = p - H
    t = np.clip((q @ -U) / 46.0, 0, 1)
    along = (q @ -U)[..., None] * -U
    perp = q - along
    a = perp @ e2; b = perp @ e3
    r = 10.5 + 3.5 * t ** 2
    d = np.sqrt((a / 1.12) ** 2 + (b / 0.86) ** 2) - r
    return np.maximum(d, np.maximum(-(q @ -U) + 4, (q @ -U) - 50))

def shaft(p):
    # one smooth tapered shaft with a gentle anterior bow (quadratic Bezier sampled as short capsules)
    pts = [(1-t)**2*S_TOP + 2*(1-t)*t*S_MID + t**2*S_BOT for t in np.linspace(0, 1, 7)]
    rad = [12.0, 10.4, 9.6, 9.4, 9.5, 9.7, 9.9]
    d = None
    for i in range(6):
        c = capsule(p, pts[i], pts[i+1], rad[i], rad[i+1])
        d = c if d is None else np.minimum(d, c)
    return d

def body(p):
    d = np.linalg.norm(p - H, axis=-1) - RH                       # head
    d = smin(d, neck(p), 4.0)
    d = smin(d, capsule(p, N + U * 6, S_TOP, 13.0, 13.0), 7.0)   # metaphyseal flare / calcar
    d = smin(d, ellipsoid(p, G, np.array([11.0, 15.0, 11.5])), 7.0)
    d = smin(d, capsule(p, S_TOP + [7, -16, 1], G + [1, -6, 0], 9.0, 10.0), 8.0)   # lateral flare into the trochanter
    d = smin(d, capsule(p, G + [-2, -10, -6], LT + [3, 2, -1], 4.2, 3.4), 4.0)   # intertrochanteric crest
    d = smin(d, ellipsoid(p, LT, np.array([6.5, 7.5, 6.0])), 4.0)
    d = smin(d, shaft(p), 9.0)
    # linea aspera: low posterior ridge on the shaft
    d = smin(d, capsule(p, S_TOP + [0, -45, -8.4], S_BOT + [0, 10, -8.6], 1.6, 1.4), 6.0)
    # cut shaft with medullary canal
    d = np.maximum(d, CUT_Y - p[..., 1])
    canal = capsule(p, S_MID + [0, 15, 0], S_BOT + [0, -20, 0], 5.0, 5.4)
    d = np.maximum(d, -canal)
    # growth-plate grooves (cartilage shown as a recessed copper ring)
    s = (p - H) @ -U
    shell = -(d + 2.2)                                           # within 1.5 of the surface
    g1 = np.maximum(np.abs(s - PHY_S) - 1.3, shell)
    gp = norm([0.35, -1, 0.2])                                   # trochanteric apophyseal plane normal
    ga = (p - (G + [0, -6, 0])) @ gp
    g2 = np.maximum(np.maximum(np.abs(ga) - 1.0, shell), np.linalg.norm(p - G, axis=-1) - 17)
    d = np.maximum(d, -np.minimum(g1, g2))
    return d

def region(p):
    s = (p - H) @ -U
    gp = norm([0.35, -1, 0.2]); ga = (p - (G + [0, -6, 0])) @ gp
    r = np.ones(len(p), np.uint8)                                # metaphysis
    r[p[:, 1] < -78] = 0                                         # diaphysis
    r[(ga < -1.0) & (np.linalg.norm(p - G, axis=-1) < 19)] = 4   # apophysis
    r[s < PHY_S - 1.3] = 3                                       # epiphysis
    r[(np.abs(s - PHY_S) <= 1.6)] = 2                           # physis
    r[(np.abs(ga) <= 1.3) & (np.linalg.norm(p - G, axis=-1) < 17.5)] = 2
    return r

def build(step=0.9, target=0.72):
    lo = np.array([-24.0, CUT_Y - 2, -34.0]); hi = np.array([62.0, 24.0, 24.0])
    xs, ys, zs = [np.arange(lo[i], hi[i] + step, step) for i in range(3)]
    P = np.stack(np.meshgrid(xs, ys, zs, indexing='ij'), -1)
    rng = np.random.default_rng(7)
    d = body(P.reshape(-1, 3)).reshape(P.shape[:3])
    # fine surface texture (very low amplitude)
    from scipy.ndimage import gaussian_filter
    n = gaussian_filter(rng.standard_normal(d.shape), 2.2) * 0.9
    d = d + n
    v, f, _, _ = marching_cubes(d, 0.0, spacing=(step, step, step))
    v += lo
    v2, f2 = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target)
    # vertex normals
    nrm = np.zeros_like(v2)
    tri = v2[f2]; fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    for k in range(3): np.add.at(nrm, f2[:, k], fn)
    nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-9)
    # marching cubes on d gives outward normals pointing to +d; flip if needed so normals point outward
    c = v2.mean(0)
    if np.mean(np.einsum('ij,ij->i', nrm, v2 - c)) < 0: nrm = -nrm; f2 = f2[:, ::-1]
    # ambient occlusion from the distance field (no noise), sampled along the normal
    ao = np.zeros(len(v2))
    for k, dist in enumerate((1.5, 3.0, 6.0, 12.0)):
        ao += (dist - np.minimum(body(v2 + nrm * dist), dist)) / dist * (0.5 ** k)
    ao = np.clip(1 - ao * 0.9, 0.25, 1)
    return v2, f2, nrm, region(v2), ao

def write(path, v, f, n, r, ao):
    mn, mx = v.min(0), v.max(0)
    q = np.round((v - mn) / (mx - mn) * 65534 - 32767).astype('<i2')
    nq = np.round(n * 127).astype('i1')
    idx = f.astype('<u2' if len(v) <= 65535 else '<u4').ravel()
    with open(path, 'wb') as fh:
        fh.write(b'OSGF' + struct.pack('<II', len(v), idx.size) + struct.pack('<6f', *mn, *mx))
        fh.write(q.tobytes()); fh.write(nq.tobytes()); fh.write(r.astype('u1').tobytes()); fh.write(np.round(ao * 255).astype('u1').tobytes())
        if fh.tell() % 4 and idx.dtype.itemsize == 4: fh.write(b'\0' * (4 - fh.tell() % 4))
        fh.write(idx.tobytes())

if __name__ == '__main__':
    root = os.path.join(os.path.dirname(__file__), '..', '..')
    v, f, n, r, ao = build()
    out = os.path.join(root, 'img', 'about-femur.bin')
    write(out, v, f, n, r, ao)
    print(f'{len(v)} vertices, {len(f)} triangles, {os.path.getsize(out)} bytes -> {out}', np.bincount(r, minlength=5))
