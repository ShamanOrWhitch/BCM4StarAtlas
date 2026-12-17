#!/usr/bin/env python3
"""T-37 contact sheet: the stones of the Warp tube, seen in isometric and from above.

The sheet renders every GLB of mini-sim/assets/mesh/warp_tube_rocks/ twice: a
big isometric view (how the stone looks while it flies through the corridor)
and a small top view (the silhouette from above, so the shapes can be told
apart at a glance).  The renderer is a plain software rasteriser - numpy for
the pixels, Pillow for the sheet - so it needs no browser and no three.js.

Usage: python3 tools/warp-tube-rocks/contact_sheet.py [library] [out.png]
"""
import json
import os
import struct
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
LIB = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "mini-sim/assets/mesh/warp_tube_rocks")
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, "updates/T37-warp-tube-rocks-contact.png")

BG = (18, 20, 24)
PANEL = (26, 29, 34)
GRID = (46, 50, 57)
TEXT = (232, 228, 216)
DIM = (140, 146, 156)
ACCENT = (255, 176, 84)

COMP = {5120: "i1", 5121: "u1", 5122: "i2", 5123: "u2", 5125: "u4", 5126: "f4"}
NCOMP = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


# --------------------------------------------------------------------- glb --
def load_glb(path):
    with open(path, "rb") as fh:
        data = fh.read()
    if data[:4] != b"glTF":
        raise ValueError("%s is not a GLB" % path)
    js, blob, off = None, None, 12
    while off < len(data):
        clen, ctype = struct.unpack("<II", data[off:off + 8])
        chunk = data[off + 8:off + 8 + clen]
        if ctype == 0x4E4F534A:
            js = json.loads(chunk.decode("utf-8"))
        elif ctype == 0x004E4942:
            blob = chunk
        off += 8 + clen
    return js, blob


def accessor(js, blob, index):
    acc = js["accessors"][index]
    view = js["bufferViews"][acc["bufferView"]]
    fmt = COMP[acc["componentType"]]
    ncomp = NCOMP[acc["type"]]
    count = acc["count"] * ncomp
    start = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
    arr = np.frombuffer(blob, dtype=np.dtype(fmt), count=count, offset=start)
    if acc.get("normalized"):
        if acc["componentType"] == 5121:
            arr = arr.astype(np.float32) / 255.0
        elif acc["componentType"] == 5122:
            arr = arr.astype(np.float32) / 32767.0
    return arr.reshape(-1, ncomp) if ncomp > 1 else arr


def model_arrays(path):
    """Every triangle of the model: positions, normals, colour, emissive, metal."""
    js, blob = load_glb(path)
    pos, nrm, col, emi, met, rough = [], [], [], [], [], []
    for node in js.get("nodes", []):
        mesh = js["meshes"][node["mesh"]]
        for prim in mesh["primitives"]:
            material = js["materials"][prim["material"]] if prim.get("material") is not None else {}
            pbr = material.get("pbrMetallicRoughness", {})
            base = pbr.get("baseColorFactor", [1, 1, 1, 1])
            emissive = material.get("emissiveFactor", [0, 0, 0])
            metallic = float(pbr.get("metallicFactor", 0.0))
            rgh = float(pbr.get("roughnessFactor", 0.8))
            P = accessor(js, blob, prim["attributes"]["POSITION"]).astype(np.float32)
            N = accessor(js, blob, prim["attributes"]["NORMAL"]).astype(np.float32)
            K = accessor(js, blob, prim["attributes"]["COLOR_0"]).astype(np.float32)
            idx = accessor(js, blob, prim["indices"]).astype(np.int64).reshape(-1, 3)
            for tri in idx:
                a, b, c = P[tri[0]], P[tri[1]], P[tri[2]]
                n = np.cross(b - a, c - a)
                norm = np.linalg.norm(n)
                if norm < 1e-9:
                    continue
                pos.append([a, b, c])
                nrm.append(n / norm)
                col.append([K[tri[0], :3] * base[:3], K[tri[1], :3] * base[:3], K[tri[2], :3] * base[:3]])
                emi.append([emissive] * 3)
                met.append(metallic)
                rough.append(rgh)
    return {
        "pos": np.array(pos, dtype=np.float32),
        "nrm": np.array(nrm, dtype=np.float32),
        "col": np.array(col, dtype=np.float32),
        "emi": np.array(emi, dtype=np.float32),
        "met": np.array(met, dtype=np.float32),
        "rough": np.array(rough, dtype=np.float32),
    }


# ------------------------------------------------------------------ camera --
def basis(mode):
    """The right and up vectors of the view, and the direction into the screen."""
    if mode == "top":
        # straight down on the stone: +X to the right, +Z (the front) to the top
        return np.array([1, 0, 0], np.float32), np.array([0, 0, 1], np.float32), np.array([0, -1, 0], np.float32)
    az = np.radians(45.0)
    el = np.radians(28.0)
    cam = np.array([np.cos(el) * np.cos(az), np.sin(el), np.cos(el) * np.sin(az)], np.float32)
    direction = -cam
    right = np.cross(direction, np.array([0, 1, 0], np.float32))
    right /= np.linalg.norm(right)
    up = np.cross(right, direction)
    up /= np.linalg.norm(up)
    return right.astype(np.float32), up.astype(np.float32), direction.astype(np.float32)


def to_srgb(linear):
    linear = np.clip(linear, 0.0, 1.0)
    return np.where(linear <= 0.0031308, linear * 12.92, 1.055 * linear ** (1 / 2.4) - 0.055)


def render(model, mode, width, height, margin=10):
    """A flat shaded orthographic render with a z-buffer."""
    right, up, direction = basis(mode)
    pos = model["pos"]
    if not len(pos):
        return Image.new("RGB", (width, height), PANEL)
    flat = pos.reshape(-1, 3)
    sx = flat @ right
    sy = flat @ up
    depth = flat @ direction
    lo_x, hi_x = float(sx.min()), float(sx.max())
    lo_y, hi_y = float(sy.min()), float(sy.max())
    span_x = max(hi_x - lo_x, 1e-6)
    span_y = max(hi_y - lo_y, 1e-6)
    scale = min((width - 2 * margin) / span_x, (height - 2 * margin) / span_y)
    ox = (width - span_x * scale) / 2 - lo_x * scale
    # the screen y grows downwards, so the model is centred on the far edge
    oy = (height - span_y * scale) / 2 + hi_y * scale
    px = (sx * scale + ox).reshape(-1, 3)
    py = (-sy * scale + oy).reshape(-1, 3)
    pz = depth.reshape(-1, 3)

    if mode == "top":
        light = np.array([-0.45, 1.0, 0.45], np.float32)
    else:
        light = np.array([-0.42, 0.82, 0.39], np.float32)
    light /= np.linalg.norm(light)
    eye = -direction

    n = model["nrm"]
    lam = np.clip(n @ light, 0, 1)
    fill = np.clip(n @ np.array([0.55, 0.25, -0.45], np.float32), 0, 1)
    ambient = 0.36
    half = light + eye
    half /= np.linalg.norm(half)
    spec = np.clip(n @ half, 0, 1) ** (4 + 64 * (1 - model["rough"]))
    base = model["col"].mean(axis=1)
    shade = base * (ambient + (1 - ambient) * lam[:, None] + 0.10 * fill[:, None])
    luma = base.mean(axis=1)
    shade = shade + (spec * model["met"] * 0.30 * (0.35 + 0.65 * luma))[:, None]
    shade = shade + model["emi"].mean(axis=1) * 0.62

    img = np.zeros((height, width, 3), np.float32)
    zbuf = np.full((height, width), 1e9, np.float32)
    order = np.argsort(-pz.mean(axis=1))          # far first, the z-buffer decides
    for t in order:
        x0, x1 = px[t].min(), px[t].max()
        y0, y1 = py[t].min(), py[t].max()
        ix0, ix1 = int(np.floor(x0)), int(np.ceil(x1))
        iy0, iy1 = int(np.floor(y0)), int(np.ceil(y1))
        if ix1 < 0 or iy1 < 0 or ix0 >= width or iy0 >= height:
            continue
        ix0, iy0 = max(ix0, 0), max(iy0, 0)
        ix1, iy1 = min(ix1, width), min(iy1, height)
        if ix1 <= ix0 or iy1 <= iy0:
            continue
        ax, ay = px[t][0], py[t][0]
        bx, by = px[t][1], py[t][1]
        cx, cy = px[t][2], py[t][2]
        det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(det) < 1e-9:
            continue
        xs = np.arange(ix0, ix1) + 0.5
        ys = np.arange(iy0, iy1) + 0.5
        gx, gy = np.meshgrid(xs, ys)
        l1 = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / det
        l2 = ((cy - ay) * (gx - cx) + (ax - cx) * (gy - cy)) / det
        l3 = 1.0 - l1 - l2
        mask = (l1 >= -1e-6) & (l2 >= -1e-6) & (l3 >= -1e-6)
        if not mask.any():
            continue
        z = l1 * pz[t][0] + l2 * pz[t][1] + l3 * pz[t][2]
        sub = zbuf[iy0:iy1, ix0:ix1]
        keep = mask & (z < sub)
        if not keep.any():
            continue
        sub[keep] = z[keep]
        img[iy0:iy1, ix0:ix1][keep] = shade[t]
    rgb = (to_srgb(img) * 255.0).astype(np.uint8)
    return Image.fromarray(rgb, "RGB")


# ------------------------------------------------------------------- sheet --
def font(size):
    for path in ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
                 "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"):
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def main():
    manifest_path = os.path.join(LIB, "manifest.json")
    with open(manifest_path) as fh:
        manifest = json.load(fh)
    files = manifest["files"]
    os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)

    cell_w, cell_h = 320, 290
    cols = 4
    rows = (len(files) + cols - 1) // cols
    header = 92
    width = cols * cell_w + 24
    height = header + rows * cell_h + 24
    sheet = Image.new("RGB", (width, height), BG)
    draw = ImageDraw.Draw(sheet)
    f_title = font(30)
    f_body = font(15)
    f_small = font(12)

    draw.text((24, 18), "T-37 warp tube stones - IDEA-012", fill=TEXT, font=f_title)
    draw.text((24, 56), "%d stones, %d triangles, %d B - every stone flies through the tube, "
                        "so its middle sits in (0, 0, 0)"
               % (manifest["totals"]["files"], manifest["totals"]["triangles"], manifest["totals"]["bytes"]),
           fill=DIM, font=f_body)

    for index, entry in enumerate(files):
        col, row = index % cols, index // cols
        x = 12 + col * cell_w
        y = header + row * cell_h
        draw.rectangle([x + 4, y + 4, x + cell_w - 8, y + cell_h - 8], outline=GRID)
        model = model_arrays(os.path.join(ROOT, "mini-sim/assets/mesh", entry["file"]))
        iso = render(model, "iso", cell_w - 24, 190)
        top = render(model, "top", 112, 112)
        sheet.paste(iso, (x + 14, y + 14))
        sheet.paste(top, (x + cell_w - 14 - 112, y + 120))
        draw.text((x + 14, y + 212), entry["model"], fill=TEXT, font=f_body)
        draw.text((x + 14, y + 232), "%d tris  %.2f m  %s" % (
            entry["triangles"], max(entry["size"]), entry["kind"]), fill=DIM, font=f_small)
        draw.text((x + 14, y + 250), "%d B" % entry["bytes"], fill=DIM, font=f_small)
        draw.rectangle([x + cell_w - 14 - 112, y + 120, x + cell_w - 14, y + 232], outline=GRID)

    sheet.save(OUT)
    print("contact sheet: %s (%d x %d)" % (OUT, width, height))


if __name__ == "__main__":
    main()
