"""Synthesise an original lateral elbow radiograph (child, about 10 years, 90 degrees flexion).

Shapes are defined in the homepage figure's coordinate system (viewBox 70 0 340 400).
Each structure's projected thickness is derived from its outline (cylinder/sphere chord model,
cortical shell over trabecular core), summed as attenuation, and mapped through a film curve.
"""
import asyncio, sys
import numpy as np, cv2
from playwright.async_api import async_playwright

S = 2.5                      # px per unit
VB = (70, 0, 340, 400)
W, H = int(VB[2] * S), int(VB[3] * S)
OUT = sys.argv[1] if len(sys.argv) > 1 else "elbow.png"

SHAPES = {
  "arm":      ('path', "M108 -30 L298 -30 C301 80 304 160 312 194 C320 212 348 222 470 222 L470 366 L252 366 C210 362 172 350 158 324 C148 302 148 276 144 246 C134 186 116 100 108 -30 Z"),
  "humerus":  ('path', "M180 -30 L222 -30 L222 150 C224 172 230 194 238 212 C244 224 250 232 254 239 C254 243 252 246 248 248 C238 252 224 255 210 256 C202 256 196 255 192 252 C184 246 178 236 176 222 C175 206 176 180 180 150 Z"),
  "fossa":    ('path', "M193 176 C198 190 202 200 204 208 C200 218 201 228 206 234 C212 239 221 237 225 230 C226 222 222 214 216 206 C217 196 218 186 217 176 C210 170 200 170 193 176 Z"),
  "capit":    ('circle', (226, 276, 19.5)),
  "troch1":   ('ellipse', (209, 273, 10, 8)),
  "troch2":   ('ellipse', (206.5, 289, 8, 6.5)),
  "medepi":   ('ellipse', (188, 231, 8, 11)),
  "ulna":     ('path', "M236.5 267 C242 274 250 282 262 288 C274 290 290 291 304 292 C350 295 400 298 470 301 L470 316 C400 319 350 321 300 325 C270 330 250 334 232 334 C206 334 186 328 176 316 C168 300 165 282 166 268 C167 260 172 255 180 253 C188 252 196 253 200 255 C201.5 255.6 202.5 256 203 256.4 A26 26 0 1 0 236.5 267 Z"),
  "olecapo":  ('path', "M172 246 C176 240 188 238 196 241 C200 243 200 248 196 249.5 C188 251 178 251 173 249.5 Z"),
  "radius":   ('path', "M258.5 263 C264 265 270 266 276 267 C284 268 290 268 296 268 C340 268 390 272 470 279 L470 292 C390 288 340 284 304 283 C298 288 290 289 285 284 C276 283 268 284 258.5 286 C257 278 257 270 258.5 263 Z"),
  "radhead":  ('path', "M247 263 C249 260 254 259.5 256.5 261.5 C257.6 270 257.6 279 256.5 287.5 C254 289.5 249 289 247 286 C245.2 278 245.2 270 247 263 Z"),
  "fatpad":   ('path', "M226 176 C230 192 236 206 244 218 C248 220 250 216 248 210 C242 198 236 186 232 172 Z"),
  "hglines":  ('stroke', ["M189 162 C195 186 195 212 201 230", "M220 162 C218 186 223 210 228 228", "M201 228 C203 242 214 246 222 241 C227 237 229 232 228 227"]),
}

def svg_for(kind, spec):
    if kind == 'path':   body = f'<path d="{spec}" fill="#fff"/>'
    elif kind == 'circle': body = f'<circle cx="{spec[0]}" cy="{spec[1]}" r="{spec[2]}" fill="#fff"/>'
    elif kind == 'ellipse': body = f'<ellipse cx="{spec[0]}" cy="{spec[1]}" rx="{spec[2]}" ry="{spec[3]}" fill="#fff"/>'
    else: body = ''.join(f'<path d="{d}" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>' for d in spec)
    return (f'<html><body style="margin:0;background:#000"><svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" '
            f'viewBox="{VB[0]} {VB[1]} {VB[2]} {VB[3]}" style="display:block">{body}</svg></body></html>')

async def masks():
    out = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': W, 'height': H})
        for k, (kind, spec) in SHAPES.items():
            await pg.set_content(svg_for(kind, spec))
            buf = await pg.screenshot(type='png')
            img = cv2.imdecode(np.frombuffer(buf, np.uint8), cv2.IMREAD_GRAYSCALE)
            out[k] = img.astype(np.float32) / 255.0
        await b.close()
    return out

M = asyncio.run(masks())
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
ux, uy = xx / S + VB[0], yy / S + VB[1]          # unit coordinates
rng = np.random.default_rng(7)

def chord(mask, kmax):
    """Projected thickness (units) through a body whose outline is `mask`, as a cylinder/sphere."""
    m = (mask > 0.5).astype(np.uint8)
    d = cv2.distanceTransform(m, cv2.DIST_L2, 5)
    k = int(kmax * S) | 1
    R = cv2.dilate(d, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * k + 1, 2 * k + 1)))
    R = cv2.GaussianBlur(R, (0, 0), k / 3)
    R = np.maximum(R, d)
    return d, R

def cyl(d, R):
    return 2 * np.sqrt(np.clip(d * (2 * R - d), 0, None)) / S

def bone(mask, kmax, frac, mu_c=0.07, mu_t=0.012, tex=None):
    d, R = chord(mask, kmax)
    t = R * frac
    outer = cyl(d, R)
    din = d - t
    inner = np.where(din > 0, cyl(np.clip(din, 0, None), np.clip(R - t, 1e-3, None)), 0)
    shell = np.clip(outer - inner, 0, None)
    core = inner * (1 + (tex if tex is not None else 0))
    return mu_c * shell + mu_t * core

def streaks(sx, sy, amp):
    n = rng.standard_normal((H, W)).astype(np.float32)
    n = cv2.GaussianBlur(n, (0, 0), sigmaX=sx, sigmaY=sy)
    n /= n.std() + 1e-6
    lo = cv2.GaussianBlur(rng.standard_normal((H, W)).astype(np.float32), (0, 0), 10); lo /= lo.std() + 1e-6
    return amp * (0.75 * n + 0.25 * lo)

A = np.zeros((H, W), np.float32)

# soft tissue: fat envelope plus denser muscle core, and the anterior fat pad
arm = M['arm']
d_arm, R_arm = chord(cv2.resize(arm, (W // 4, H // 4)), 30)  # coarse for speed
armb = cv2.GaussianBlur(arm, (0, 0), 2.5)
soft = cv2.resize(cyl(d_arm, R_arm) * 4, (W, H), interpolation=cv2.INTER_CUBIC) * armb
mus = cv2.erode((arm > 0.5).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(18 * S), int(18 * S))))
d_m, R_m = chord(cv2.resize(mus.astype(np.float32), (W // 4, H // 4)), 30)
musb = cv2.GaussianBlur(mus.astype(np.float32), (0, 0), 4)
muscle = cv2.resize(cyl(d_m, R_m) * 4, (W, H), interpolation=cv2.INTER_CUBIC) * musb
mu_f, mu_m = 0.0035, 0.0058
A += mu_f * soft + (mu_m - mu_f) * muscle
pad = cv2.GaussianBlur(M['fatpad'], (0, 0), 1.5)
A -= 0.9 * pad * (mu_m - mu_f) * 40

# humerus: cortex thick in the diaphysis, thinning through the metaphysis
f_h = np.interp(uy, [0, 120, 200, 250], [0.30, 0.28, 0.12, 0.07]).astype(np.float32)
hum = bone(M['humerus'], 42, f_h, tex=streaks(1.6, 7, 0.32))
fossa = cv2.GaussianBlur(M['fossa'], (0, 0), 7)
hum *= (1 - 0.42 * fossa)
A += hum
A += 0.5 * cv2.GaussianBlur(M['hglines'], (0, 0), 1.8)

# ulna and radius: thin cortex proximally, thicker down the shaft
f_u = np.interp(ux, [200, 260, 340, 470], [0.07, 0.10, 0.22, 0.26]).astype(np.float32)
A += 0.95 * bone(M['ulna'], 30, f_u, tex=streaks(7, 1.6, 0.32))
f_r = np.interp(ux, [260, 300, 350, 470], [0.10, 0.14, 0.24, 0.27]).astype(np.float32)
A += 0.9 * bone(M['radius'], 14, f_r, tex=streaks(7, 1.6, 0.28))

# secondary ossification centres: spheres with thin rims and denser trabeculae
iso = streaks(2.2, 2.2, 0.25)
for k, km, w in [('capit', 22, 1.0), ('radhead', 8, 1.15), ('olecapo', 6, 1.15), ('troch1', 11, 1.0), ('troch2', 9, 0.95), ('medepi', 12, 0.75)]:
    A += w * bone(M[k], km, 0.16, mu_c=0.085, mu_t=0.032, tex=iso)

def at(x,y): return float(A[int((y-VB[1])*S), int((x-VB[0])*S)])
print('soft mid-arm', round(at(280,120),3), 'forearm', round(at(380,340),3), 'hum edge', round(at(184,100),3), 'hum centre', round(at(201,100),3), 'capit', round(at(226,276),3), 'ulna mid', round(at(380,310),3))
# film: attenuation -> optical brightness, mild blur, edge enhancement, grain
I = 1 - np.exp(-0.55 * A)
I = cv2.GaussianBlur(I, (0, 0), 0.7)
blur = cv2.GaussianBlur(I, (0, 0), 6)
I = I + 0.55 * (I - blur)
lo_, hi_ = 0.02, 0.93
I = np.clip((I - lo_) / (hi_ - lo_), 0, 1) ** 1.12
I += rng.normal(0, 0.012, I.shape).astype(np.float32)
vig = 1 - 0.18 * (((xx / W - 0.45) ** 2 + (yy / H - 0.5) ** 2) / 0.5)
I = np.clip(I * vig, 0, 1)
base = np.array([0.03, 0.035, 0.045])
tint = np.array([0.93, 0.95, 0.97])
rgb = base + I[..., None] * (tint - base)
cv2.imwrite(OUT, (rgb[..., ::-1] * 255).astype(np.uint8))
print("wrote", OUT, W, H)
