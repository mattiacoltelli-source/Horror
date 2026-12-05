#!/usr/bin/env python3
"""Deterministic, surgical Agnese upgrade. No image editing or new textures.

Default input is the immutable production GLB in git; --source accepts a copy.
Geometry, original clips and packed images remain in their original buffers.
Only mask triangles are removed. A compact aligned colour attribute and small feature
bones are added, retaining one material / one draw and the original vertex count.
"""
import argparse
import collections
import hashlib
import json
import math
from pathlib import Path
import struct
import subprocess

BASELINE = '0aa1b4f532ee90ae04222088594e52058377f4b1'
ASSET = 'assets/models/agnese/suor-agnese.glb'
ROOT = Path(__file__).resolve().parents[2]
SIZES = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
TYPES = {5121: 'B', 5123: 'H', 5125: 'I', 5126: 'f'}


def matrix_mul(a, b):
    return [sum(a[k * 4 + r] * b[c * 4 + k] for k in range(4))
            for c in range(4) for r in range(4)]


def translate(v):
    return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, *v, 1]


def point(m, p):
    return [sum(m[k * 4 + r] * p[k] for k in range(3)) + m[12 + r]
            for r in range(3)]


def direction(m, p):
    v = [sum(m[k * 4 + r] * p[k] for k in range(3)) for r in range(3)]
    norm = math.sqrt(sum(x * x for x in v))
    return [x / norm for x in v]


def build(source):
    size, kind = struct.unpack_from('<II', source, 12)
    assert source[:4] == b'glTF' and kind == 0x4E4F534A
    gltf = json.loads(source[20:20 + size])
    bin_start = 28 + size
    bin_size = struct.unpack_from('<I', source, 20 + size)[0]
    binary = bytearray(source[bin_start:bin_start + bin_size])
    primitive = gltf['meshes'][0]['primitives'][0]

    def read(index):
        accessor = gltf['accessors'][index]
        view = gltf['bufferViews'][accessor['bufferView']]
        offset = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
        n = SIZES[accessor['type']]
        fmt = '<' + TYPES[accessor['componentType']] * n
        stride = view.get('byteStride', struct.calcsize(fmt))
        return [list(struct.unpack_from(fmt, binary, offset + i * stride))
                for i in range(accessor['count'])]

    def overwrite(index, values):
        accessor = gltf['accessors'][index]
        view = gltf['bufferViews'][accessor['bufferView']]
        offset = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
        fmt = '<' + TYPES[accessor['componentType']] * SIZES[accessor['type']]
        stride = view.get('byteStride', struct.calcsize(fmt))
        for i, value in enumerate(values):
            struct.pack_into(fmt, binary, offset + i * stride, *value)

    def append(values, component_type, shape, target=None, normalized=False):
        while len(binary) % 4:
            binary.append(0)
        offset = len(binary)
        fmt = '<' + TYPES[component_type] * SIZES[shape]
        for value in values:
            binary.extend(struct.pack(fmt, *value))
        view = {'buffer': 0, 'byteOffset': offset, 'byteLength': len(binary) - offset}
        if target:
            view['target'] = target
        gltf['bufferViews'].append(view)
        accessor = {'bufferView': len(gltf['bufferViews']) - 1,
                    'componentType': component_type, 'count': len(values), 'type': shape}
        if normalized:
            accessor['normalized'] = True
        gltf['accessors'].append(accessor)
        return len(gltf['accessors']) - 1

    position_index = primitive['attributes']['POSITION']
    positions = read(position_index)
    joints = read(primitive['attributes']['JOINTS_0'])
    weights = read(primitive['attributes']['WEIGHTS_0'])
    index_accessor = gltf['accessors'][primitive['indices']]
    indices = [row[0] for row in read(primitive['indices'])]
    inverse_binds = read(gltf['skins'][0]['inverseBindMatrices'])
    original_triangle_count = len(indices) // 3

    # Weld for classification only: preserve every UV-split vertex in the asset.
    parent = list(range(len(positions)))
    seen = {}

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for i, p in enumerate(positions):
        key = tuple(round(v, 5) for v in p)
        if key in seen:
            parent[find(i)] = find(seen[key])
        else:
            seen[key] = i
    for i in range(0, len(indices), 3):
        r = find(indices[i])
        parent[find(indices[i + 1])] = r
        parent[find(indices[i + 2])] = r
    groups = collections.defaultdict(list)
    for i in range(len(positions)):
        groups[find(i)].append(i)
    islands = sorted(groups.values(), key=lambda ids: -len(ids))
    assert len(islands) == 69, 'Unexpected source topology; audit before rebuilding.'
    assert len(islands[0]) == 3751 and len(islands[18]) == 310

    # The source has a stiff rectangular surgical mask. Remove its separate
    # front, rim and tie islands, exposing the actual face beneath it.
    removed = {v for island in (18, 29, 32, 49, 50) for v in islands[island]}
    triangles = [indices[i:i + 3] for i in range(0, len(indices), 3)]
    kept = [v for tri in triangles if not any(v in removed for v in tri) for v in tri]
    # Reuse the source index allocation; trailing unused bytes remain harmless
    # padding and do not require a second 180 KiB index buffer.
    overwrite(primitive['indices'], [[i] for i in kept])
    index_accessor.update(count=len(kept), min=[min(kept)], max=[max(kept)])

    # The hidden source face was a forward-projecting shield under its mask.
    # Sculpt the EXISTING skin surface into a calm human profile. Analytic
    # relief is evaluated offline once; it creates no shader or frame work.
    def smooth(a, b, x):
        t = max(0, min(1, (x - a) / (b - a)))
        return t * t * (3 - 2 * t)

    def gaussian(x, y, sx, sy):
        return math.exp(-((x / sx) ** 2 + (y / sy) ** 2))

    source_positions = [p[:] for p in positions]
    face_ids = set(islands[0])
    for i in islands[0]:
        p = positions[i]
        x, y, z = p
        dx = x + .13
        frontal = smooth(.105, .165, z)
        lower = 1 - smooth(1.553, 1.575, y)
        if frontal > 0 and y < 1.575:
            base = .174 + .009 * math.exp(-((y - 1.55) / .035) ** 2)
            base -= .008 * math.exp(-((y - 1.445) / .018) ** 2)
            target = base - .024 * (dx / .077) ** 2
            target += .0117 * gaussian(dx, y - 1.548, .011, .023)  # bridge
            target += .02125 * gaussian(dx, y - 1.532, .015, .012)  # tip
            target += .0045 * (gaussian(dx - .012, y - 1.527, .007, .005)
                              + gaussian(dx + .012, y - 1.527, .007, .005))
            mouth_y = 1.496 - .0025 * (abs(dx) / .027) ** 2
            mouth_width = math.exp(-(dx / .026) ** 4)
            target += .006 * mouth_width * math.exp(-((y - mouth_y) / .009) ** 2)
            target += .003 * mouth_width * math.exp(-((y - mouth_y - .003) / .0027) ** 2)
            target += .0035 * mouth_width * math.exp(-((y - mouth_y + .0034) / .003) ** 2)
            target -= .002 * mouth_width * math.exp(-((y - mouth_y) / .0017) ** 2)
            # Cheek tension / nasolabial fold, softly unequal on either side.
            fold_x = .021 + max(0, 1.529 - y) * .19
            target -= .0017 * gaussian(abs(dx) - fold_x, y - 1.515, .0034, .024)
            target += .002 * gaussian(dx + .043, y - 1.546, .018, .020)
            target += .0013 * gaussian(dx - .041, y - 1.543, .018, .021)
            target += .006 * gaussian(dx, y - 1.464, .031, .017)
            k = .88 * frontal * lower
            p[2] += (target - z) * k
            jaw = (1 - smooth(1.475, 1.530, y)) * frontal
            p[0] = -.13 + dx * (1 - .055 * jaw)
            p[1] += .006 * math.exp(-((y - 1.443) / .009) ** 2) * frontal

    # Round just the nose tip / lower chin, using the existing welded topology.
    # Keep UV-split copies coincident; no extra face vertices or subdivision.
    face_weld = collections.defaultdict(list)
    for i in face_ids:
        face_weld[tuple(round(v, 4) for v in source_positions[i])].append(i)
    vertex_key = {i: key for key, ids in face_weld.items() for i in ids}
    neighbors = collections.defaultdict(set)
    centers = {key: [sum(positions[i][k] for i in ids) / len(ids) for k in range(3)]
               for key, ids in face_weld.items()}
    for start in range(0, len(kept), 3):
        tri = kept[start:start + 3]
        if not all(i in face_ids for i in tri):
            continue
        for i in tri:
            neighbors[vertex_key[i]].update(vertex_key[j] for j in tri if vertex_key[j] != vertex_key[i])
    for key, ids in face_weld.items():
        x, y, z = key
        dx = x + .13
        region = max(.22 * gaussian(dx, y - 1.532, .024, .022),
                     .16 * gaussian(dx, y - 1.452, .045, .018)) * smooth(.12, .17, z)
        center = centers[key]
        if region > .001 and neighbors[key]:
            avg = [sum(centers[n][k] for n in neighbors[key]) / len(neighbors[key]) for k in range(3)]
            center = [a + (b - a) * region for a, b in zip(center, avg)]
        for i in ids:
            positions[i] = center[:]

    # Tiny unpadded source UV islands sample black atlas gutters on the exposed
    # cheek, nose and chin (the mask previously hid them). Reuse a verified
    # existing 7x7-pixel pale-skin patch for undersized frontal skin triangles.
    # This changes UVs only: all packed texture bytes remain identical.
    uv_index = primitive['attributes']['TEXCOORD_0']
    uvs = read(uv_index)
    # Work on whole UV charts. Moving a vertex within a larger chart would
    # stretch neighboring UV triangles across unrelated atlas regions.
    uv_parent = {i: i for i in face_ids}

    def uv_find(i):
        while uv_parent[i] != i:
            uv_parent[i] = uv_parent[uv_parent[i]]
            i = uv_parent[i]
        return i

    for start in range(0, len(kept), 3):
        tri = kept[start:start + 3]
        if all(i in face_ids for i in tri):
            parent_id = uv_find(tri[0])
            uv_parent[uv_find(tri[1])] = parent_id
            uv_parent[uv_find(tri[2])] = parent_id
    uv_charts = collections.defaultdict(list)
    for i in face_ids:
        uv_charts[uv_find(i)].append(i)
    remapped = set()
    for ids in uv_charts.values():
        center = [sum(source_positions[i][k] for i in ids) / len(ids) for k in range(3)]
        if len(ids) <= 40 and 1.438 < center[1] < 1.61 and center[2] > .13:
            remapped.update(ids)
    for i in remapped:
        x, y, z = source_positions[i]
        uvs[i] = [.02195257 + (x + .13) * .002, .31615812 + (y - 1.53) * .002]
    overwrite(uv_index, uvs)

    # Three unequal gravity folds, not a repeating sinusoidal cloth pattern.
    cloth_ids = set(islands[1])
    for i in cloth_ids:
        x, y, z = positions[i]
        waist = (1 - smooth(1.045, 1.11, y)) * smooth(.28, .42, y)
        if not waist:
            continue
        drift = (1.05 - y) * .024
        folds = (.0018 * math.exp(-((x + .19 - drift) / .014) ** 2)
                 - .0013 * math.exp(-((x + .065 + drift * .5) / .019) ** 2)
                 + .0011 * math.exp(-((x - .067 - drift * .3) / .012) ** 2))
        positions[i][2] += folds * waist * (1 if z > .075 else -.65)

    # Reduce the overlong exposed neck without changing shoulder/cornette shape.
    # The existing head pivot is retained; the small pose angles remain stable.
    neck_shift = .043
    for i, p in enumerate(positions):
        bone = joints[i][0]
        if bone == 3:
            p[1] -= neck_shift
        elif bone == 2:
            t = max(0, min(1, (p[1] - 1.335) / .16))
            p[1] -= neck_shift * t
    overwrite(position_index, positions)
    gltf['accessors'][position_index]['min'] = [min(p[k] for p in positions) for k in range(3)]
    gltf['accessors'][position_index]['max'] = [max(p[k] for p in positions) for k in range(3)]

    # Rebuild smooth, area-weighted normals across UV seams on edited skin and
    # cloth only; preserve the historical cornette's crisp fold normals.
    normal_index = primitive['attributes']['NORMAL']
    normals = read(normal_index)
    edited = face_ids | cloth_ids | {i for i in range(len(positions)) if joints[i][0] == 2}
    sums = collections.defaultdict(lambda: [0., 0., 0.])
    keys = [tuple(round(x, 5) for x in p) for p in positions]
    for start in range(0, len(kept), 3):
        ia, ib, ic = kept[start:start + 3]
        if not any(i in edited for i in (ia, ib, ic)):
            continue
        p, q, r = positions[ia], positions[ib], positions[ic]
        u = [q[k] - p[k] for k in range(3)]
        v = [r[k] - p[k] for k in range(3)]
        n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
        for i in (ia, ib, ic):
            if i in edited:
                total = sums[keys[i]]
                for k in range(3):
                    total[k] += n[k]
    for i in edited:
        n = sums[keys[i]]
        length = math.sqrt(sum(x * x for x in n))
        if length > 1e-10:
            normals[i] = [x / length for x in n]
    overwrite(normal_index, normals)

    # A single RGBA8 colour attribute separates skin, fabric and warm off-white.
    # Existing albedo/blood maps and normal/roughness maps remain byte-identical.
    colors = []
    for i, p in enumerate(positions):
        bone = joints[i][0]
        if bone in (2, 3):
            tint = (.255, .252, .235)
        elif bone in (5, 7):
            tint = (.29, .282, .26)
        elif bone in (9, 11):
            tint = (.18, .19, .20)
        else:
            tint = (.19, .195, .205)
        if i in face_ids:
            x, y, z = source_positions[i]
            dx = x + .13
            front = smooth(.12, .17, z)
            if y > 1.615 or z < .10:
                tint = (.35, .345, .325)
            elif front:
                orbit = (gaussian(dx + .030, y - 1.563, .023, .017)
                         + gaussian(dx - .029, y - 1.562, .023, .016))
                crease = (gaussian(dx + .030, y - 1.581, .023, .003)
                          + gaussian(dx - .029, y - 1.580, .023, .003))
                shadow = min(.40, .25 * orbit + .065 * crease)
                tint = tuple(v * (1 - shadow * front) for v in tint)
                mouth_y = 1.496 - .0025 * (abs(dx) / .027) ** 2
                width = math.exp(-(dx / .026) ** 4)
                lip = width * math.exp(-((y - mouth_y) / .0055) ** 2) * front
                line = width * math.exp(-((y - mouth_y) / .0018) ** 2) * front
                # Grey rose, no blood. The thin closed seam is desaturated.
                tint = tuple(v * (1 - lip * .8) + l * lip * .8
                             for v, l in zip(tint, (.21, .155, .148)))
                tint = tuple(v * (1 - line * .65) for v in tint)
                # Restrained nostril and lower-cheek shading, not painted eyes.
                nostril = (gaussian(dx - .010, y - 1.525, .004, .0025)
                           + gaussian(dx + .010, y - 1.525, .004, .0025))
                tint = tuple(v * (1 - .24 * nostril * front) for v in tint)
        colors.append([round(max(0, min(1, v)) * 255) for v in tint] + [255])
    # Cornette/veil is the source's same continuous textile island. Existing
    # texture preserves its light/dark folds; tint slightly less than the habit.
    for i in islands[9]:
        colors[i] = [91, 90, 85, 255]
    for i in islands[37] + islands[40]:  # brows: muted, not red
        colors[i] = [88, 91, 87, 255]
    primitive['attributes']['COLOR_0'] = append(colors, 5121, 'VEC4', 34962, True)
    material = gltf['materials'][0]
    material['pbrMetallicRoughness']['roughnessFactor'] = .96
    material['extras'] = {'agneseRevision': 3, 'noEmissiveEyes': True}

    # Lightweight feature bones. Their bind transform equals the old parent at
    # rest, so no unrelated part or original clip changes its starting pose.
    skin = gltf['skins'][0]
    bone_specs = []

    def add_bone(name, old_joint, center, ids, axis=(1, 0, 0), blend=None):
        parent_node = skin['joints'][old_joint]
        local_center = point(inverse_binds[old_joint], center)
        inverse = matrix_mul(translate([-v for v in local_center]), inverse_binds[old_joint])
        ni = len(gltf['nodes'])
        ji = len(skin['joints'])
        motion_axis = direction(inverse_binds[old_joint], axis)
        gltf['nodes'].append({'name': name, 'translation': local_center,
                              'extras': {'agneseFeature': name, 'motionAxis': motion_axis}})
        gltf['nodes'][parent_node].setdefault('children', []).append(ni)
        skin['joints'].append(ni)
        inverse_binds.append(inverse)
        for i in ids:
            w = blend(positions[i]) if blend else 1
            w = max(0, min(1, w))
            joints[i] = [ji, old_joint, 0, 0]
            weights[i] = [w, 1 - w, 0, 0]
        bone_specs.append({'name': name, 'parent': gltf['nodes'][parent_node]['name'],
                           'center': center, 'motionAxis': motion_axis, 'vertices': len(ids)})

    for side, eye, iris, pupil, upper, lower in [('L', 30, 39, 51, 33, 34), ('R', 31, 38, 52, 36, 35)]:
        ids = islands[eye] + islands[iris] + islands[pupil]
        center = [(-.160 if side == 'L' else -.101), (1.5707 if side == 'L' else 1.5700) - neck_shift, .176]
        add_bone('eye.' + side, 3, center, ids, (0, 1, 0))
        # Upper lid rotates down around the existing globe. Lower lid remains
        # anchored, reducing unnatural whole-eye squeezing during blinks.
        add_bone('lid.' + side, 3, center, islands[upper], (1, 0, 0))

    for side, old_joint in [('L', 5), ('R', 7)]:
        # Choose the four separate finger islands by size and parent instead of
        # brittle sorted IDs. The thumb remains naturally connected to palm.
        fingers = [ids for ids in islands if 150 <= len(ids) <= 260 and joints[ids[0]][0] == old_joint]
        fingers.sort(key=lambda ids: sum(positions[i][2] for i in ids) / len(ids))
        assert len(fingers) == 4
        assigned = set(v for ids in fingers for v in ids)
        details = [ids for ids in islands if len(ids) < 150 and joints[ids[0]][0] == old_joint]
        for n, ids in enumerate(fingers, 1):
            xs = [positions[i][0] for i in ids]; ys = [positions[i][1] for i in ids]; zs = [positions[i][2] for i in ids]
            center = [sum(xs) / len(xs), max(ys) - .003, sum(zs) / len(zs)]
            # Nail/detail islands follow the nearest underlying finger.
            for detail in details:
                c = [sum(positions[i][k] for i in detail) / len(detail) for k in range(3)]
                def distance(f):
                    return sum((c[k] - sum(positions[i][k] for i in f) / len(f)) ** 2 for k in (0, 2))
                if min(range(len(fingers)), key=lambda k: distance(fingers[k])) == n - 1:
                    ids = ids + detail
            add_bone(f'finger{n}.{side}', old_joint, center, ids, (1, 0, 0),
                     lambda p, y=center[1]: (y - p[1]) / .012)

    skin['inverseBindMatrices'] = append(inverse_binds, 5126, 'MAT4')
    overwrite(primitive['attributes']['JOINTS_0'], joints)
    overwrite(primitive['attributes']['WEIGHTS_0'], weights)
    gltf.setdefault('extras', {})['agneseCharacter'] = {
        'revision': 3, 'sourceCommit': BASELINE, 'maskRemoved': True,
        'features': bone_specs, 'notes': 'Original clips, textures and one-draw mesh retained.'}
    while len(binary) % 4:
        binary.append(0)
    gltf['buffers'][0]['byteLength'] = len(binary)
    js = json.dumps(gltf, separators=(',', ':'), ensure_ascii=False).encode()
    js += b' ' * ((-len(js)) % 4)
    result = struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(binary))
    result += struct.pack('<II', len(js), 0x4E4F534A) + js
    result += struct.pack('<II', len(binary), 0x004E4942) + binary
    report = {'sourceCommit': BASELINE, 'sourceSHA256': hashlib.sha256(source).hexdigest(),
              'sourceBytes': len(source), 'outputBytes': len(result),
              'trianglesBefore': original_triangle_count, 'trianglesAfter': len(kept) // 3,
              'vertices': len(positions), 'drawCalls': 1,
              'bonesBefore': 12, 'bonesAfter': len(skin['joints']),
              'textures': 3, 'textureImagesUnchanged': True,
              'originalClips': [a['name'] for a in gltf['animations']],
              'remappedSkinVertices': len(remapped), 'features': bone_specs}
    return result, report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path)
    parser.add_argument('--output', type=Path, default=ROOT / ASSET)
    parser.add_argument('--report', type=Path)
    args = parser.parse_args()
    source = args.source.read_bytes() if args.source else subprocess.check_output(
        ['git', 'show', f'{BASELINE}:{ASSET}'], cwd=ROOT)
    result, report = build(source)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_bytes(result)
    if args.report:
        args.report.write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps(report, indent=2))


if __name__ == '__main__':
    main()
