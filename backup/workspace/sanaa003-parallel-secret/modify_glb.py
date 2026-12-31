#!/usr/bin/env python3
"""Parallel local edit: pull belt/jambiya protrusion within capsule radius.

Radial smooth compression restricted to the waist band (y fraction
0.38-0.66, full weight 0.42-0.62) and to vertices whose scaled
horizontal radius exceeds 0.30 m at 1.75 m character height.
Mapping r' = 0.30 + (r-0.30)*s with s chosen so the previous maximum
(0.40345) lands at 0.348 m, safely under the 0.35 capsule limit.
Normals are recomputed from triangles; tangents are re-orthogonalised.
Original file is never touched.
"""
import hashlib, json, math, pathlib, struct
import numpy as np

HERE = pathlib.Path(__file__).parent
SRC = HERE / "sanaa-003-character-second-gear-variant.glb"
DST = HERE / "sanaa-003-character-second-gear-variant-capsule035.glb"
TARGET_H = 1.75
LIMIT = 0.35
TARGET_MAX = 0.348
KNEE = 0.30


def parse(data):
    magic, ver, length = struct.unpack("<III", data[:12])
    assert magic == 0x46546C67 and ver == 2 and length == len(data)
    cl, ct = struct.unpack("<II", data[12:20])
    assert ct == 0x4E4F534A
    gltf = json.loads(data[20:20 + cl])
    off = 20 + cl
    bl, bt = struct.unpack("<II", data[off:off + 8])
    assert bt == 0x004E4942
    return gltf, bytearray(data[off + 8:off + 8 + bl]), cl


def accessor_array(gltf, bin_data, idx, dtype, ncomp):
    acc = gltf["accessors"][idx]
    bv = gltf["bufferViews"][acc["bufferView"]]
    start = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    arr = np.frombuffer(bytes(bin_data), dtype=dtype,
                        count=acc["count"] * ncomp, offset=start)
    return acc, start, arr.reshape(acc["count"], ncomp).copy()


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def main():
    data = SRC.read_bytes()
    gltf, bin_data, _ = parse(data)
    prim = gltf["meshes"][0]["primitives"][0]
    pos_acc, pos_off, pos = accessor_array(
        gltf, bin_data, prim["attributes"]["POSITION"], "<f4", 3)
    pos = pos.astype(np.float64)
    idx_acc, _, idx = accessor_array(gltf, bin_data, prim["indices"], "<u4", 1)
    idx = idx.reshape(-1, 3).astype(np.int64)

    ymin, ymax = pos[:, 1].min(), pos[:, 1].max()
    height = ymax - ymin
    scale = TARGET_H / height
    yf = (pos[:, 1] - ymin) / height
    r = np.hypot(pos[:, 0], pos[:, 2]) * scale

    before_max = float(r.max())
    before_over = int((r > LIMIT).sum())
    s = (TARGET_MAX - KNEE) / (before_max - KNEE)
    w = smoothstep(0.38, 0.42, yf) * (1.0 - smoothstep(0.62, 0.66, yf))
    mask = (r > KNEE) & (w > 0)
    r_new = r.copy()
    compressed = KNEE + (r - KNEE) * s
    r_new[mask] = r[mask] + (compressed[mask] - r[mask]) * w[mask]
    factor = np.ones_like(r)
    nz = r > 0
    factor[nz] = r_new[nz] / r[nz]
    new_pos = pos.copy()
    new_pos[:, 0] *= factor
    new_pos[:, 2] *= factor
    moved = np.linalg.norm(new_pos - pos, axis=1) * scale
    changed = int((moved > 1e-9).sum())

    r_after = np.hypot(new_pos[:, 0], new_pos[:, 2]) * scale
    after_max = float(r_after.max())
    after_over = int((r_after > LIMIT).sum())
    assert after_over == 0 and after_max <= LIMIT, (after_max, after_over)
    # untouched outside waist band
    outside = (yf < 0.38) | (yf > 0.66)
    assert np.allclose(new_pos[outside], pos[outside])

    # write positions back (float32), update accessor min/max
    bin_data[pos_off:pos_off + new_pos.size * 4] = \
        new_pos.astype("<f4").tobytes()
    pos_acc["min"] = [float(v) for v in new_pos.min(axis=0)]
    pos_acc["max"] = [float(v) for v in new_pos.max(axis=0)]

    # recompute smooth vertex normals
    tri = new_pos[idx]
    fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    vn = np.zeros_like(new_pos)
    for c in range(3):
        np.add.at(vn, idx[:, c], fn)
    ln = np.linalg.norm(vn, axis=1, keepdims=True)
    zero = (ln[:, 0] == 0)
    ln[ln == 0] = 1.0
    vn = vn / ln
    n_acc, n_off, orig_n = accessor_array(
        gltf, bin_data, prim["attributes"]["NORMAL"], "<f4", 3)
    if zero.any():  # vertices unused by triangles keep original normal
        vn[zero] = orig_n[zero].astype(np.float64)
    bin_data[n_off:n_off + vn.size * 4] = vn.astype("<f4").tobytes()
    n_acc["min"] = [float(v) for v in vn.min(axis=0)]
    n_acc["max"] = [float(v) for v in vn.max(axis=0)]

    # re-orthogonalise tangents against new normals (keep handedness w)
    if "TANGENT" in prim["attributes"]:
        t_acc, t_off, tan = accessor_array(
            gltf, bin_data, prim["attributes"]["TANGENT"], "<i1", 4)
        t = tan[:, :3].astype(np.float64) / 127.0
        t = t - vn * np.sum(t * vn, axis=1, keepdims=True)
        tl = np.linalg.norm(t, axis=1, keepdims=True)
        bad = (tl[:, 0] < 1e-6)
        tl[tl == 0] = 1.0
        t = t / tl
        if bad.any():  # fallback: any perpendicular
            ref = np.tile([0.0, 1.0, 0.0], (bad.sum(), 1))
            t[bad] = np.cross(vn[bad], ref)
            t[bad] /= np.linalg.norm(t[bad], axis=1, keepdims=True)
        out = np.empty_like(tan)
        out[:, :3] = np.clip(np.round(t * 127), -127, 127).astype(np.int8)
        out[:, 3] = tan[:, 3]
        bin_data[t_off:t_off + out.size] = out.tobytes()

    # rebuild GLB (JSON padded with spaces, BIN padded with zeros)
    js = json.dumps(gltf, separators=(",", ":")).encode()
    js += b" " * ((4 - len(js) % 4) % 4)
    bin_pad = bytes(bin_data) + b"\x00" * ((4 - len(bin_data) % 4) % 4)
    total = 12 + 8 + len(js) + 8 + len(bin_pad)
    glb = struct.pack("<III", 0x46546C67, 2, total)
    glb += struct.pack("<II", len(js), 0x4E4F534A) + js
    glb += struct.pack("<II", len(bin_pad), 0x004E4942) + bin_pad
    DST.write_bytes(glb)

    report = {
        "source": SRC.name,
        "source_sha256": hashlib.sha256(data).hexdigest(),
        "modified": DST.name,
        "modified_sha256": hashlib.sha256(glb).hexdigest(),
        "vertices": int(len(pos)),
        "triangles": int(len(idx)),
        "raw_height": float(height),
        "scale_to_1.75m": float(scale),
        "max_radius_before_m": before_max,
        "vertices_over_0.35_before": before_over,
        "max_radius_after_m": after_max,
        "vertices_over_0.35_after": after_over,
        "vertices_changed": changed,
        "max_displacement_m": float(moved.max()),
        "mean_displacement_changed_m": float(moved[moved > 1e-9].mean()),
        "changed_y_fraction_range": [float(yf[moved > 1e-9].min()),
                                      float(yf[moved > 1e-9].max())],
        "method": ("radial smooth compression, knee 0.30 m, waist band "
                   "y-fraction 0.38-0.66 (full 0.42-0.62), target max "
                   "0.348 m; normals recomputed, tangents re-orthogonalised"),
    }
    (HERE / "measurement-report.json").write_text(
        json.dumps(report, indent=2, ensure_ascii=False))
    print(json.dumps(report, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
