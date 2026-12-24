"""Tiny glTF-binary reader for skeletal clips."""
import json, struct
import numpy as np
C = {5120: "i1", 5121: "u1", 5122: "<i2", 5123: "<u2", 5125: "<u4", 5126: "<f4"}; K = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)
def qmat(q): x, y, z, w = np.moveaxis(np.asarray(q, float), -1, 0); return np.stack([np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], -1), np.stack([2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], -1), np.stack([2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1)], -2)
class Clip:
    def __init__(s, path):
        b = open(path, "rb").read(); n = struct.unpack("<I", b[12:16])[0]; j = s.j = json.loads(b[20:20 + n]); s.bin = b[28 + n:]; s.names = [q.get("name", "") for q in j["nodes"]]; s.par = [-1] * len(s.names)
        for i, q in enumerate(j["nodes"]):
            for c in q.get("children", []): s.par[c] = i
        s.order = []; st = [i for i, p in enumerate(s.par) if p < 0]
        while st: i = st.pop(0); s.order.append(i); st += j["nodes"][i].get("children", [])
        sk = j["skins"][0]; ibm = s.acc(sk["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1); s.bind = {s.names[q]: np.linalg.inv(m.astype(float)) for q, m in zip(sk["joints"], ibm)}; s.id = {n_: i for i, n_ in enumerate(s.names)}
    def acc(s, i):
        a = s.j["accessors"][i]; v = s.j["bufferViews"][a["bufferView"]]; o = v.get("byteOffset", 0) + a.get("byteOffset", 0); d = np.frombuffer(s.bin, C[a["componentType"]], a["count"] * K[a["type"]], o).reshape(a["count"], -1).squeeze(); return d.astype(float) / {5120: 127, 5122: 32767, 5121: 255, 5123: 65535}[a["componentType"]] if a.get("normalized") else d
    def sample(s, fps=30, k=0):
        """global 4x4 of every node for every frame"""
        an = s.j["animations"][k]; ch = [(c["target"]["node"], c["target"]["path"], s.acc(an["samplers"][c["sampler"]]["input"]), s.acc(an["samplers"][c["sampler"]]["output"]), an["samplers"][c["sampler"]].get("interpolation", "LINEAR")) for c in an["channels"]]; T = max(np.atleast_1d(c[2])[-1] for c in ch); nf = max(2, int(round(T * fps)) + 1); t = np.linspace(0, T, nf); nn = len(s.names); L = {}
        for i, q in enumerate(s.j["nodes"]): L[i] = dict(translation=np.tile(q.get("translation", [0, 0, 0]), (nf, 1)).astype(float), rotation=np.tile(q.get("rotation", [0, 0, 0, 1]), (nf, 1)).astype(float), scale=np.tile(q.get("scale", [1, 1, 1]), (nf, 1)).astype(float))
        for n, p, ti, v, ip in ch:
            ti = np.atleast_1d(ti); v = v.reshape(len(ti), -1) if ip != "CUBICSPLINE" else v.reshape(len(ti), 3, -1)[:, 1]
            if p == "rotation":
                v = v.copy()
                for a in range(1, len(v)):
                    if v[a] @ v[a - 1] < 0: v[a] = -v[a]
            o = np.stack([np.interp(t, ti, v[:, c]) for c in range(v.shape[1])], 1); L[n][p] = o / np.linalg.norm(o, axis=1, keepdims=True) if p == "rotation" else o
        G = np.zeros((nn, nf, 4, 4))
        for i in s.order: m = np.zeros((nf, 4, 4)); m[:, 3, 3] = 1; m[:, :3, :3] = qmat(L[i]["rotation"]) * L[i]["scale"][:, None, :]; m[:, :3, 3] = L[i]["translation"]; G[i] = m if s.par[i] < 0 else G[s.par[i]] @ m
        return t, G
