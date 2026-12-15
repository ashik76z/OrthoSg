"""Synthetic radiograph renderer for the OrthoSG Arcade.

Every image is SYNTHETIC: procedurally modelled bone densities integrated into
an attenuation map, then given film response, grain and blur. Ground truth
(vertebral tilts, Cobb angles, tibiofemoral angles) is known by construction and
written to JSON next to the images. Deterministic: same seed, same film.
"""
import json, math, pathlib, sys
import numpy as np, cv2

OUT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "out")


def rng(seed):
    return np.random.default_rng(seed)


def tex(h, w, r, scale, amp):
    """Trabecular-like texture: band-passed noise."""
    n = r.standard_normal((h // scale + 2, w // scale + 2)).astype(np.float32)
    n = cv2.resize(n, (w, h), interpolation=cv2.INTER_CUBIC)
    fine = cv2.GaussianBlur(r.standard_normal((h, w)).astype(np.float32), (0, 0), 1.2)
    return 1 + amp * (0.6 * n + 0.4 * fine)


def shell(mask, cortex_px, cortex_gain):
    """Density for a bone from its mask: cortex brighter than medulla, soft edges."""
    m = mask.astype(np.float32)
    dist = cv2.distanceTransform(mask.astype(np.uint8), cv2.DIST_L2, 3)
    cortex = np.clip(1 - dist / cortex_px, 0, 1) * m
    return cv2.GaussianBlur(m + cortex_gain * cortex, (0, 0), 0.8)


def develop(mu, r, label, extra=None):
    """Attenuation -> film: exponential, characteristic curve, grain, blur, vignette."""
    h, w = mu.shape
    i = np.exp(-mu)                      # transmitted intensity
    film = 1 - i                         # exposed film is dark where intensity is high
    film = 1 / (1 + np.exp(-6 * (film - 0.42)))   # H&D-like S curve
    film = cv2.GaussianBlur(film, (0, 0), 0.9)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    vign = 1 - 0.18 * (((xx - w / 2) / (w / 2)) ** 2 + ((yy - h / 2) / (h / 2)) ** 2)
    film = film * vign + 0.03
    film += r.normal(0, 0.018, film.shape).astype(np.float32)
    film += cv2.GaussianBlur(r.normal(0, 0.05, film.shape).astype(np.float32), (0, 0), 2.2) * 0.25
    img = np.clip(film * 255, 0, 255).astype(np.uint8)
    img = cv2.cvtColor(img, cv2.COLOR_GRAY2BGR)
    cv2.putText(img, "SYNTHETIC", (int(w * 0.04), int(h * 0.035)), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (235, 235, 235), 1, cv2.LINE_AA)
    cv2.putText(img, label, (int(w * 0.04), int(h * 0.065)), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (200, 200, 200), 1, cv2.LINE_AA)
    if extra:
        extra(img)
    return img


def marker(img, x, y, ch="R"):
    cv2.rectangle(img, (x - 14, y - 18), (x + 14, y + 10), (245, 245, 245), -1)
    cv2.putText(img, ch, (x - 9, y + 6), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (30, 30, 30), 2, cv2.LINE_AA)


# ---------------------------------------------------------------- spine (PA)
LEVELS = [f"T{i}" for i in range(1, 13)] + [f"L{i}" for i in range(1, 6)]


def spine(seed, curves):
    """curves: list of (centre_index, amplitude_px, width_levels). Positive amplitude = convex to patient's right
    (image left on a PA film viewed as AP convention: we draw the patient's right on image left)."""
    r = rng(seed)
    W, H = 720, 1120
    mu = np.zeros((H, W), np.float32)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    # torso soft tissue
    body = (((xx - W / 2) / (W * 0.42)) ** 2 + ((yy - H * 0.52) / (H * 0.62)) ** 2) < 1
    mu += 0.55 * cv2.GaussianBlur(body.astype(np.float32), (0, 0), 25)
    # lungs: lower attenuation
    for sx in (-1, 1):
        lung = (((xx - W / 2 - sx * W * 0.2) / (W * 0.16)) ** 2 + ((yy - H * 0.33) / (H * 0.25)) ** 2) < 1
        mu -= 0.28 * cv2.GaussianBlur(lung.astype(np.float32), (0, 0), 18)
    n = len(LEVELS)
    heights = np.linspace(34, 50, n)
    ys = 140 + np.concatenate([[0], np.cumsum(heights[:-1] + 10)])
    idx = np.arange(n, dtype=np.float32)

    def lateral(t):
        return sum(a * math.exp(-((t - c) / wd) ** 2) for c, a, wd in curves)

    xs = np.array([W / 2 - lateral(t) for t in idx])  # patient's right drawn on image left
    # tilt from slope of the centre line (dx/dy), in degrees; positive = clockwise in image
    tilts = []
    for k in range(n):
        d = 0.5
        dx = (W / 2 - lateral(k + d)) - (W / 2 - lateral(k - d))
        dy = (heights[k] + 10)
        tilts.append(math.degrees(math.atan2(dx, dy)))
    tilts = np.array(tilts) + r.normal(0, 0.4, n)
    bone = np.zeros((H, W), np.float32)
    verts = []
    for k, lv in enumerate(LEVELS):
        cx, cy, hgt = float(xs[k]), float(ys[k]), float(heights[k])
        wid = 52 + k * 2.6
        ang = -tilts[k]
        m = np.zeros((H, W), np.uint8)
        box = cv2.boxPoints(((cx, cy), (wid, hgt), ang))
        cv2.fillPoly(m, [np.int32(box)], 1)
        m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
        dens = shell(m, 5, 0.9) * tex(H, W, r, 6, 0.12)
        # pedicles: shift towards concavity with rotation (lateral displacement drives rotation)
        rot = float(np.clip(lateral(k) / 90, -0.35, 0.35))
        for sx in (-1, 1):
            px = cx + sx * wid * 0.32 + rot * wid * 0.5
            pm = np.zeros((H, W), np.uint8)
            cv2.ellipse(pm, ((px, cy - hgt * 0.12), (wid * 0.16, hgt * 0.38), ang), 1, -1)
            dens += 0.55 * shell(pm, 3, 1.4)
        # spinous process
        sm = np.zeros((H, W), np.uint8)
        cv2.ellipse(sm, ((cx + rot * wid * 0.7, cy + hgt * 0.15), (wid * 0.1, hgt * 0.5), ang), 1, -1)
        dens += 0.35 * shell(sm, 3, 1.0)
        # transverse processes / ribs for thoracic levels
        if lv.startswith("T"):
            for sx in (-1, 1):
                rib = np.zeros((H, W), np.uint8)
                start = (int(cx + sx * wid * 0.55), int(cy - hgt * 0.1))
                pts = []
                for s in np.linspace(0, 1, 30):
                    ex = cx + sx * (wid * 0.55 + s * W * 0.33)
                    ey = cy - hgt * 0.1 + 70 * s * s - 40 * s + (k * 3) * s
                    pts.append((int(ex), int(ey)))
                cv2.polylines(rib, [np.int32(pts)], False, 1, 9)
                dens += 0.33 * shell(rib, 2, 1.2)
        else:
            for sx in (-1, 1):
                tp = np.zeros((H, W), np.uint8)
                cv2.ellipse(tp, ((cx + sx * wid * 0.72, cy), (wid * 0.5, hgt * 0.22), ang), 1, -1)
                dens += 0.25 * shell(tp, 2, 1.0)
        bone += dens
        c = math.cos(math.radians(ang)); s = math.sin(math.radians(ang))
        verts.append({"level": lv, "x": round(cx, 1), "y": round(cy, 1), "w": round(wid, 1), "h": round(hgt, 1), "tilt": round(float(tilts[k]), 2)})
    # pelvis and sacrum
    base = ys[-1] + heights[-1] * 0.5 + 18
    cxp = float(xs[-1])
    pel = np.zeros((H, W), np.uint8)
    cv2.ellipse(pel, ((cxp, base + 40), (70, 90), 0), 1, -1)
    for sx in (-1, 1):
        cv2.ellipse(pel, ((W / 2 + sx * 150, base + 70), (220, 150), sx * 25), 1, -1)
    hole = np.zeros((H, W), np.uint8)
    for sx in (-1, 1):
        cv2.ellipse(hole, ((W / 2 + sx * 110, base + 150), (110, 110), 0), 1, -1)
    pel = pel & (1 - hole)
    bone += 0.8 * shell(pel, 6, 0.8) * tex(H, W, r, 8, 0.1)
    mu += 1.05 * bone
    img = develop(mu, r, "PA standing spine")
    marker(img, 46, H - 40, "R")
    # Cobb ground truth: largest difference between two vertebrae (upper above lower)
    t = tilts
    best = (0, 0, 0)
    for a in range(n):
        for b in range(a + 2, n):
            d = abs(t[a] - t[b])
            if d > best[0]:
                best = (d, a, b)
    return img, {"vertebrae": verts, "cobb": round(float(best[0]), 1), "upper": LEVELS[best[1]], "lower": LEVELS[best[2]], "w": W, "h": H}


# ---------------------------------------------------------------- long-leg standing AP
def legs(seed, age, tfa_r, tfa_l):
    """tfa: tibiofemoral angle in degrees, positive = valgus, negative = varus.
    Image left = patient's right."""
    r = rng(seed)
    W, H = 640, 1440
    s = 0.62 + 0.05 * min(age, 10)          # scale with age
    mu = np.zeros((H, W), np.float32)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    bone = np.zeros((H, W), np.float32)
    phys_gap = 7 if age < 12 else 0
    truth = {}
    pelvis_y = 150
    for side, tfa, sx in (("R", tfa_r, -1), ("L", tfa_l, 1)):
        hip = np.array([W / 2 + sx * 95 * s, pelvis_y + 40], np.float32)
        femur_len = 560 * s
        tib_len = 470 * s
        hip_half = 95 * s
        # phi = inclination of a segment from vertical towards the midline (degrees).
        # Valgus (tfa > 0): tibia inclines less medially than the femur by tfa degrees.
        phi_f = 2 + tfa / 2
        knee_half = hip_half - femur_len * math.sin(math.radians(phi_f))
        if knee_half < 50 * s:                      # knees touch: soft tissue stops further approach
            knee_half = 50 * s
            phi_f = math.degrees(math.asin((hip_half - knee_half) / femur_len))
        phi_t = phi_f - tfa
        ankle_half = knee_half - tib_len * math.sin(math.radians(phi_t))
        knee = np.array([W / 2 + sx * knee_half, hip[1] + femur_len * math.cos(math.radians(phi_f))], np.float32)
        ankle = np.array([W / 2 + sx * ankle_half, knee[1] + tib_len * math.cos(math.radians(phi_t))], np.float32)
        tib_ang = math.radians(-phi_t) * -sx * -1
        # femur
        m = np.zeros((H, W), np.uint8)
        f0 = hip + 0.12 * (knee - hip); f1 = hip + 0.9 * (knee - hip)
        cv2.line(m, tuple(np.int32(f0)), tuple(np.int32(f1)), 1, int(34 * s))
        cv2.ellipse(m, (tuple(np.float32(knee - [0, 18 * s])), (100 * s, 60 * s), 0), 1, -1)
        cv2.circle(m, tuple(np.int32(hip)), int(30 * s), 1, -1)
        cv2.line(m, tuple(np.int32(hip)), tuple(np.int32(hip + [sx * -12 * s, 45 * s])), 1, int(26 * s))
        # physes as gaps
        cut = np.zeros((H, W), np.uint8)
        if phys_gap:
            cv2.line(cut, tuple(np.int32(knee + [-60 * s, -36 * s])), tuple(np.int32(knee + [60 * s, -36 * s])), 1, phys_gap)
            cv2.line(cut, tuple(np.int32(hip + [-34 * s, 8 * s])), tuple(np.int32(hip + [34 * s, -2 * s])), 1, max(3, phys_gap - 2))
        m = m & (1 - cut)
        bone += shell(m, 6 * s, 1.0) * tex(H, W, r, 7, 0.1)
        # tibia and fibula
        t = np.zeros((H, W), np.uint8)
        top = knee + [0, 22 * s]
        cv2.ellipse(t, (tuple(np.float32(top)), (96 * s, 34 * s), math.degrees(-sx * tib_ang)), 1, -1)
        t0 = top + 0.06 * (ankle - top); t1 = top + 0.94 * (ankle - top)
        cv2.line(t, tuple(np.int32(t0)), tuple(np.int32(t1)), 1, int(30 * s))
        cv2.ellipse(t, (tuple(np.float32(ankle - [0, 16 * s])), (54 * s, 34 * s), 0), 1, -1)
        cut = np.zeros((H, W), np.uint8)
        if phys_gap:
            cv2.line(cut, tuple(np.int32(top + [-55 * s, 10 * s])), tuple(np.int32(top + [55 * s, 10 * s])), 1, phys_gap)
            cv2.line(cut, tuple(np.int32(ankle + [-35 * s, -30 * s])), tuple(np.int32(ankle + [35 * s, -30 * s])), 1, phys_gap)
        t = t & (1 - cut)
        bone += shell(t, 6 * s, 1.0) * tex(H, W, r, 7, 0.1)
        f = np.zeros((H, W), np.uint8)
        cv2.line(f, tuple(np.int32(top + [sx * 36 * s, 22 * s])), tuple(np.int32(ankle + [sx * 26 * s, 6 * s])), 1, int(13 * s))
        bone += 0.8 * shell(f, 3, 1.0)
        # talus / foot hint
        ft = np.zeros((H, W), np.uint8)
        cv2.ellipse(ft, (tuple(np.float32(ankle + [0, 26 * s])), (70 * s, 38 * s), 0), 1, -1)
        bone += 0.7 * shell(ft, 4, 0.8)
        # soft-tissue limb
        limb = np.zeros((H, W), np.uint8)
        cv2.line(limb, tuple(np.int32(hip)), tuple(np.int32(knee)), 1, int(130 * s))
        cv2.line(limb, tuple(np.int32(knee)), tuple(np.int32(ankle)), 1, int(95 * s))
        mu += 0.5 * cv2.GaussianBlur(limb.astype(np.float32), (0, 0), 14)
        # true anatomical axes for scoring (shaft midlines)
        fa0 = hip + 0.3 * (knee - hip); fa1 = hip + 0.85 * (knee - hip)
        ta0 = top + 0.15 * (ankle - top); ta1 = top + 0.85 * (ankle - top)
        vf = fa1 - fa0; vt = ta1 - ta0
        drawn = math.degrees(math.atan2(vt[0], vt[1]) - math.atan2(vf[0], vf[1])) * (-1 if sx < 0 else 1)
        truth[side] = {"tfa": tfa, "drawnTfa": round(drawn, 1), "hip": hip.round(1).tolist(), "knee": knee.round(1).tolist(), "ankle": ankle.round(1).tolist(),
                       "femAxis": [fa0.round(1).tolist(), fa1.round(1).tolist()], "tibAxis": [ta0.round(1).tolist(), ta1.round(1).tolist()]}
    # pelvis
    pel = np.zeros((H, W), np.uint8)
    cv2.ellipse(pel, ((W / 2, pelvis_y - 20), (360 * s, 200 * s), 0), 1, -1)
    hole = np.zeros((H, W), np.uint8)
    for sx in (-1, 1):
        cv2.ellipse(hole, ((W / 2 + sx * 55 * s, pelvis_y + 50), (70 * s, 80 * s), 0), 1, -1)
        cv2.circle(hole, (int(W / 2 + sx * 95 * s), pelvis_y + 40), int(31 * s), 1, -1)
    pel = pel & (1 - hole)
    bone += 0.8 * shell(pel, 6, 0.8)
    mu += 1.0 * bone
    img = develop(mu, r, f"Standing AP lower limbs, age {age}")
    marker(img, 40, H - 40, "R")
    return img, {"age": age, "w": W, "h": H, "legs": truth}


def save(img, meta, name, q=82):
    OUT.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(OUT / f"{name}.jpg"), img, [cv2.IMWRITE_JPEG_QUALITY, q, cv2.IMWRITE_JPEG_PROGRESSIVE, 1])
    return {"img": f"{name}.jpg", **meta}


if __name__ == "__main__":
    manifest = {"spine": [], "legs": []}
    SPINES = [  # (centre level index, amplitude px, width levels) ; T1=0 ... L5=16
        [(7, 60, 3.2)], [(7, 95, 3.4), (13, -55, 2.4)], [(12, -70, 3.0)], [(6, 25, 3.0)],
        [(7, 130, 3.6), (14, -70, 2.4)], [(8, 45, 2.8)], [(5, 75, 2.6), (11, -75, 2.6)], [(11, 18, 3.0)],
        [(8, 110, 3.0)], [(13, -40, 2.6)], [(6, 55, 2.8), (12, -60, 2.8)], [(8, 160, 3.8)]]
    for i, c in enumerate(SPINES):
        img, meta = spine(1000 + i, c)
        manifest["spine"].append(save(img, meta, f"spine-{i:02d}"))
    LEGS = [(1, -10, -10), (1.5, 0, 0), (3, 8, 8), (4, 10, 10), (3, -10, -10), (5, 18, 18), (2.5, -15, 0), (7, 6, 6), (6, 16, 4), (4, -4, -4)]
    for i, (age, a, b) in enumerate(LEGS):
        img, meta = legs(2000 + i, age, a, b)
        manifest["legs"].append(save(img, meta, f"legs-{i:02d}"))
    (OUT / "films.json").write_text(json.dumps(manifest, separators=(",", ":")))
    print("spines", [m["cobb"] for m in manifest["spine"]]); print("legs", [(m["legs"]["R"]["tfa"], m["legs"]["R"]["drawnTfa"], m["legs"]["L"]["tfa"], m["legs"]["L"]["drawnTfa"]) for m in manifest["legs"]])
