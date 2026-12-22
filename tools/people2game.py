"""Turns Quaternius' free (CC0) character packs into the small files the game loads.

  Universal Base Characters (Standard)  -> assets/people/people.json
      the man and the woman: body, eyes and eyebrows skinned to the 65-bone skeleton,
      the skin texture (512 px), the eye texture, and the hairstyles fixed to the head
  Universal Animation Library 1 and 2 (Standard) -> assets/people/moves.json
      the motions the townspeople use

  python3 tools/people2game.py <Universal Base Characters[Standard]> <UAL1 folder> <UAL2 folder> assets/people

Arrays are packed small (int16 positions, int8 normals, uint8 skin weights), deflated and base64
encoded; src/three/people.ts unpacks them.
"""
import base64, io, json, os, struct, sys, zlib

import numpy as np
from PIL import Image

CT = {5126: np.float32, 5123: np.uint16, 5121: np.uint8, 5125: np.uint32, 5122: np.int16, 5120: np.int8}
N = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


class Gltf:
    def __init__(self, path):
        self.dir = os.path.dirname(path)
        if path.endswith('.glb'):
            raw = open(path, 'rb').read()
            jl = struct.unpack_from('<I', raw, 12)[0]
            self.d = json.loads(raw[20:20 + jl])
            self.bin = raw[20 + jl + 8:]
        else:
            self.d = json.load(open(path))
            self.bin = open(os.path.join(self.dir, self.d['buffers'][0]['uri']), 'rb').read()
        self.nodes = self.d['nodes']

    def acc(self, i):
        a = self.d['accessors'][i]
        v = self.d['bufferViews'][a['bufferView']]
        t = np.dtype(CT[a['componentType']])
        n = N[a['type']]
        off = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        stride = v.get('byteStride', 0) or n * t.itemsize
        rows = [np.frombuffer(self.bin, t, n, off + k * stride) for k in range(a['count'])] if stride != n * t.itemsize else None
        out = np.array(rows) if rows is not None else np.frombuffer(self.bin, t, a['count'] * n, off).reshape(a['count'], n).copy()
        if a.get('normalized') and t != np.float32:
            out = out / np.iinfo(t).max
        return out

    def node(self, name):
        return next(i for i, n in enumerate(self.nodes) if n.get('name') == name)


def trs(n):
    t = np.array(n.get('translation', [0, 0, 0]), float)
    x, y, z, w = n.get('rotation', [0, 0, 0, 1])
    s = np.array(n.get('scale', [1, 1, 1]), float)
    r = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    m = np.eye(4)
    m[:3, :3] = r * s
    m[:3, 3] = t
    return m


def worlds(g):
    parent = {}
    for i, n in enumerate(g.nodes):
        for c in n.get('children', []):
            parent[c] = i
    cache = {}

    def w(i):
        if i not in cache:
            cache[i] = (w(parent[i]) if i in parent else np.eye(4)) @ trs(g.nodes[i])
        return cache[i]
    return w, parent


def pack(arr):
    return base64.b64encode(zlib.compress(np.ascontiguousarray(arr).tobytes(), 9)).decode()


def mesh_out(pos, nrm, idx, uv=None, joints=None, weights=None):
    lo, hi = pos.min(0), pos.max(0)
    q = np.round((pos - lo) / np.maximum(hi - lo, 1e-6) * 65535).astype(np.uint16)
    out = {'count': len(pos), 'lo': lo.round(5).tolist(), 'hi': hi.round(5).tolist(), 'pos': pack(q),
           'nrm': pack(np.round(nrm / np.linalg.norm(nrm, axis=1, keepdims=True) * 127).astype(np.int8)),
           'idx': pack(idx.astype(np.uint16))}
    if uv is not None:
        out['uv'] = pack(np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16))
    if joints is not None:
        w = np.round(weights / weights.sum(1, keepdims=True) * 255).astype(int)
        w[np.arange(len(w)), w.argmax(1)] += 255 - w.sum(1)  # each vertex sums to exactly 255
        out['joints'] = pack(joints.astype(np.uint8))
        out['weights'] = pack(w.astype(np.uint8))
    return out


def texture(path, size, quant=4):
    im = Image.open(path).convert('RGB').resize((size, size), Image.LANCZOS)
    a = np.asarray(im)
    a = (a // quant) * quant + quant // 2  # a few bits less: deflates far smaller, still smooth
    return {'size': size, 'rgb': pack(np.clip(a, 0, 255).astype(np.uint8)[::-1])}  # row 0 at the bottom


def character(path, tex):
    g = Gltf(path)
    w, _ = worlds(g)
    skin = g.d['skins'][0]
    joints = skin['joints']
    names = [g.nodes[j]['name'] for j in joints]
    pos_of = {j: i for i, j in enumerate(joints)}
    parent = {}
    for i, n in enumerate(g.nodes):
        for c in n.get('children', []):
            parent[c] = i
    bones = []
    for j in joints:
        n = g.nodes[j]
        bones.append({'name': n['name'], 'parent': pos_of.get(parent.get(j), -1),
                      't': [round(x, 6) for x in n.get('translation', [0, 0, 0])],
                      'r': [round(x, 7) for x in n.get('rotation', [0, 0, 0, 1])]})
    # the bind pose must be the rest pose, as three.js will compute the inverses from it
    ibm = g.acc(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    err = max(np.abs(np.linalg.inv(w(j)) - ibm[k]).max() for k, j in enumerate(joints))
    assert err < 1e-3, f'bind pose differs from the rest pose by {err}'

    parts = {}
    for i, n in enumerate(g.nodes):
        if 'mesh' not in n:
            continue
        pr = g.d['meshes'][n['mesh']]['primitives']
        assert len(pr) == 1
        p = pr[0]['attributes']
        s = g.d['skins'][n['skin']]['joints']
        remap = np.array([names.index(g.nodes[j]['name']) for j in s])
        key = 'eyes' if 'Eye' in n['name'] and 'brow' not in n['name'].lower() else 'brows' if 'brow' in n['name'].lower() else 'body'
        if g.d['meshes'][n['mesh']]['name'] == 'Face.001':
            key = 'eyes'
        elif g.d['meshes'][n['mesh']]['name'] == 'Face':
            key = 'brows'
        parts[key] = mesh_out(g.acc(p['POSITION']), g.acc(p['NORMAL']), g.acc(pr[0]['indices']).ravel(),
                              g.acc(p['TEXCOORD_0']) if key != 'brows' else None,
                              remap[g.acc(p['JOINTS_0']).astype(int)], g.acc(p['WEIGHTS_0']))
    head = w(joints[names.index('Head')])
    return {'bones': bones, 'parts': parts, 'tex': texture(tex, 512)}, head


def hairstyle(path):
    """a hairstyle (or beard, or eyebrows) in the head bone's own space"""
    g = Gltf(path)
    skin = g.d['skins'][0]
    hj = [g.nodes[j]['name'] for j in skin['joints']].index('Head')
    ibm = g.acc(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)[hj]
    n = next(n for n in g.nodes if 'mesh' in n)
    p = g.d['meshes'][n['mesh']]['primitives'][0]
    pos = g.acc(p['attributes']['POSITION'])
    nrm = g.acc(p['attributes']['NORMAL'])
    pos = (np.c_[pos, np.ones(len(pos))] @ ibm.T)[:, :3]
    nrm = nrm @ ibm[:3, :3].T
    return mesh_out(pos, nrm, g.acc(p['indices']).ravel())


MOVES = {
    'UAL1_Standard.glb': ['Idle_Loop', 'Idle_Talking_Loop', 'Walk_Loop', 'Walk_Formal_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop',
                          'PickUp_Table', 'Interact', 'Crouch_Idle_Loop', 'Sitting_Idle_Loop', 'Push_Loop', 'Dance_Loop'],
    'UAL2_Standard.glb': ['Idle_FoldArms_Loop', 'Idle_TalkingPhone_Loop', 'Walk_Carry_Loop', 'Yes', 'Idle_No_Loop',
                          'Idle_Rail_Loop', 'Idle_Rail_Call', 'Consume'],
}


def moves(path, wanted):
    g = Gltf(path)
    skin = g.d['skins'][0]
    names = {j: g.nodes[j]['name'] for j in skin['joints']}
    out = {}
    for a in g.d['animations']:
        if a['name'] not in wanted:
            continue
        tracks = []
        dur = 0
        for ch in a['channels']:
            j, path_ = ch['target']['node'], ch['target']['path']
            if j not in names or path_ == 'scale':
                continue
            if path_ == 'translation' and names[j] != 'pelvis':
                continue  # every body keeps its own bone lengths
            s = a['samplers'][ch['sampler']]
            t = g.acc(s['input']).ravel()
            v = g.acc(s['output'])
            dur = max(dur, float(t[-1]))
            if path_ == 'translation':
                v = v - np.array(g.nodes[j].get('translation', [0, 0, 0]))  # pelvis: the move away from rest
            if np.abs(v - v[0]).max() < 1e-4:
                t, v = t[:1], v[:1]  # never moves: one key
            tracks.append({'bone': names[j], 'path': 'r' if path_ == 'rotation' else 't', 'step': int(s.get('interpolation') == 'STEP'),
                           'times': pack(np.round(t * 1000).astype(np.uint16)),
                           'values': pack(np.round(v * (32767 if path_ == 'rotation' else 10000)).astype(np.int16)), 'n': len(t)})
        out[a['name']] = {'duration': round(dur, 3), 'tracks': tracks}
    return out


def main():
    ubc, ual1, ual2, out = sys.argv[1:5]
    base = os.path.join(ubc, 'Base Characters', 'Godot - UE')
    man, head_m = character(os.path.join(base, 'Superhero_Male_FullBody.gltf'), os.path.join(base, 'T_Superhero_Male_Dark.png'))
    woman, head_w = character(os.path.join(base, 'Superhero_Female_FullBody.gltf'), os.path.join(base, 'T_Superhero_Female_Dark_BaseColor.png'))
    hair_dir = os.path.join(ubc, 'Hairstyles', 'Rigged to Head Bone', 'glTF (Godot -Unreal)')
    hair = {f[:-5]: hairstyle(os.path.join(hair_dir, f)) for f in sorted(os.listdir(hair_dir)) if f.endswith('.gltf')}
    eye = texture(os.path.join(base, 'T_Eye_Brown.png'), 128, 2)
    os.makedirs(out, exist_ok=True)
    src = 'Universal Base Characters (Standard) by Quaternius, CC0 1.0 - https://quaternius.com'
    json.dump({'source': src, 'man': man, 'woman': woman, 'hair': hair, 'eye': eye}, open(os.path.join(out, 'people.json'), 'w'), separators=(',', ':'))
    mv = {}
    for f, names in MOVES.items():
        mv.update(moves(os.path.join(ual1 if f.startswith('UAL1') else ual2, 'Unreal-Godot', f), names))
    json.dump({'source': 'Universal Animation Library 1 and 2 (Standard) by Quaternius, CC0 1.0 - https://quaternius.com', 'moves': mv},
              open(os.path.join(out, 'moves.json'), 'w'), separators=(',', ':'))
    for f in ('people.json', 'moves.json'):
        print(f, os.path.getsize(os.path.join(out, f)) // 1024, 'KB')
    for who, c in (('man', man), ('woman', woman)):
        print(who, {k: v['count'] for k, v in c['parts'].items()}, len(c['bones']), 'bones')
    print('hair', {k: v['count'] for k, v in hair.items()})
    print('moves', {k: (v['duration'], len(v['tracks'])) for k, v in mv.items()})


main()
