"""Rebuild the exhibit GLB with Python 3 and NumPy from the bundled FlightGear source zip."""

import json, pathlib, struct, zipfile
from collections import defaultdict
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parents[1]
source = zipfile.ZipFile(ROOT / "public/model/flightgear-source.zip")
ac = source.read("A350XWB-900.ac").decode()
doc = dict(
    asset=dict(version="2.0", generator="A350 Walkaround"),
    scene=0,
    scenes=[dict(nodes=[])],
    nodes=[],
    meshes=[],
    materials=[],
    accessors=[],
    bufferViews=[],
    textures=[],
    images=[],
    extensionsUsed=["KHR_materials_clearcoat"],
)
blob = bytearray()


def view(data):
    blob.extend(bytes((-len(blob)) % 4))
    doc["bufferViews"].append(
        dict(buffer=0, byteOffset=len(blob), byteLength=len(data))
    )
    blob.extend(data)
    return len(doc["bufferViews"]) - 1


def accessor(array, dtype, kind, component):
    array = np.asarray(array, dtype=dtype)
    desc = dict(
        bufferView=view(array.tobytes()),
        componentType=component,
        type=kind,
        count=len(array),
    )
    if kind == "VEC3":
        desc.update(min=array.min(axis=0).tolist(), max=array.max(axis=0).tolist())
    doc["accessors"].append(desc)
    return len(doc["accessors"]) - 1


textures = {}
for key, filename in [
    ("a350xwb.png", "F-WXWB.png"),
    ("landinggear.png", "landinggear.png"),
    ("wings.png", "wings.png"),
]:
    textures[key] = len(doc["images"])
    doc["textures"].append(dict(source=len(doc["images"])))
    doc["images"].append(
        dict(
            bufferView=view(source.read(filename)), mimeType="image/png", name=filename
        )
    )


def assembly(name):
    if name.startswith(("fan", "cone_eng")):
        return "fans"
    if name.startswith(("Engine", "engine", "eng.", "Nacelle")) or name in [
        "Cube",
        "Cube.001",
        "Cube.002",
        "Cube.003",
        "Cube.004",
        "Cube.030",
    ]:
        return "engines"
    if (
        name.startswith(
            (
                "tyres",
                "nose.",
                "front.",
                "lgdoor",
                "left.",
                "right.",
                "lamp_chrome",
                "lamps",
            )
        )
        and "wing" not in name
    ):
        return "gear"
    if name.startswith(("slat", "flap", "aileron", "sb")):
        return "controls"
    if name.startswith(("wing", "right.wing", "left.wing")):
        return "wings"
    if name.startswith(("hstab", "elevator", "rudder")):
        return "tail"
    if name.startswith(("Windshield", "wiper", "cabin.windows")):
        return "glass"
    return "body"


materials = {}


def connected_components(points, faces):
    """Use the source vertex IDs, before UV seams or material splits duplicate vertices."""
    parent = list(range(len(points)))

    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for _, refs in faces:
        anchor = root(refs[0][0])
        for i, _, _ in refs[1:]:
            parent[root(i)] = anchor
    labels = {}
    return [labels.setdefault(root(refs[0][0]), len(labels) + 1) for _, refs in faces]


def material(name, texture, original):
    kind = "paint"
    if name in ["Windshield", "cabin.windows"]:
        kind = "glass"
    elif name.startswith("tyres"):
        kind = "rubber"
    elif name.startswith(("fan", "cone_eng", "engine_chrome", "lamp_chrome")):
        kind = "metal"
    elif name.startswith("wiper"):
        kind = "rubber"
    blade = name.startswith("fan_eng")
    overlay = name.startswith("fan2_")
    key = kind, texture, original, blade, overlay
    if key not in materials:
        rgb = {
            "paint": [1, 1, 1],
            "rubber": [0.11, 0.12, 0.13],
            "glass": [0.039, 0.074, 0.102],
            "metal": [0.47, 0.5, 0.53],
        }[kind]
        pbr = dict(
            baseColorFactor=rgb + [1],
            roughnessFactor={"paint": 0.3, "glass": 0.12, "rubber": 0.83, "metal": 0.3}[
                kind
            ],
            metallicFactor={"paint": 0.12, "glass": 0.54, "rubber": 0, "metal": 0.72}[
                kind
            ],
        )
        if texture in textures and kind != "glass" and not blade:
            pbr["baseColorTexture"] = dict(index=textures[texture])
        materials[key] = len(doc["materials"])
        m = dict(name=kind, pbrMetallicRoughness=pbr, doubleSided=True)
        if kind == "paint":
            m["extensions"] = {
                "KHR_materials_clearcoat": {
                    "clearcoatFactor": 0.60,
                    "clearcoatRoughnessFactor": 0.19,
                }
            }
        # The source simulator uses a translucent spinning-fan overlay. Keep it clear in the inspection pose.
        if overlay:
            pbr["baseColorFactor"][3] = 0
            m["alphaMode"] = "BLEND"
        doc["materials"].append(m)
    return materials[key]


groups = defaultdict(
    lambda: defaultdict(
        lambda: dict(
            vertices={},
            pos=[],
            normal=[],
            uv=[],
            indices=[],
            ranges={},
            fragments=defaultdict(list),
        )
    )
)
names = defaultdict(set)
for block in ac.split("OBJECT poly")[1:]:
    lines = iter(block.strip().splitlines())
    name = texture = ""
    location = np.zeros(3)
    points = None
    faces = []
    for line in lines:
        if line.startswith("name "):
            name = line[6:-1]
        elif line.startswith("texture "):
            texture = line[9:-1]
        elif line.startswith("loc "):
            location = np.fromstring(line[4:], sep=" ")
        elif line.startswith("numvert "):
            points = np.array(
                [list(map(float, next(lines).split())) for _ in range(int(line[8:]))]
            )
        elif line.startswith("SURF "):
            mat = int(next(lines).split()[1])
            count = int(next(lines).split()[1])
            refs = [next(lines).split() for _ in range(count)]
            faces.append((mat, [(int(i), float(u), 1 - float(v)) for i, u, v in refs]))
    if not faces:
        continue
    points = (points + location) * [-1, 1, -1] + [33.5, 0, 0]
    neighbors = defaultdict(list)
    normals = []
    for mat, refs in faces:
        a, b, c = (points[p[0]] for p in refs[:3])
        normal = np.cross(b - a, c - a)
        normal /= max(1e-12, np.linalg.norm(normal))
        normals.append(normal)
        for i, _, _ in refs:
            neighbors[i].append(normal)
    part = assembly(name)
    components = connected_components(points, faces)
    for face in sorted(range(len(faces)), key=components.__getitem__):
        mat, refs = faces[face]
        normal = normals[face]
        fragment = components[face]
        side = np.mean([points[i, 2] for i, _, _ in refs])
        lane = (
            ("L" if side < 0 else "R")
            if part in ("fans", "engines", "controls", "wings")
            else ""
        )
        node = part + lane
        names[node].add(name)
        prim = groups[node][material(name, texture, mat)]
        ids = []
        for i, u, v in refs:
            ns = np.array(neighbors[i])
            smooth = ns[ns @ normal >= 0.7071].sum(axis=0)
            smooth /= max(np.linalg.norm(smooth), 1e-12)
            key = (name, i, u, v, *np.round(smooth, 4))
            if key not in prim["vertices"]:
                prim["vertices"][key] = len(prim["pos"])
                prim["pos"].append(points[i])
                prim["normal"].append(smooth)
                prim["uv"].append([u, v])
            ids.append(prim["vertices"][key])
        span = prim["ranges"].setdefault(name, [len(prim["indices"]), 0])
        assert sum(span) == len(prim["indices"])
        runs = prim["fragments"][name]
        if not runs or runs[-1][0] != fragment:
            runs.append([fragment, len(prim["indices"]), 0])
        for j in range(1, len(ids) - 1):
            prim["indices"].extend([ids[0], ids[j], ids[j + 1]])
        span[1] = len(prim["indices"]) - span[0]
        runs[-1][2] = len(prim["indices"]) - runs[-1][1]
triangles = 0
for node, prims in groups.items():
    primitives = []
    for mat, g in prims.items():
        attr = {
            key: accessor(g[field], "<f4", typ, 5126)
            for key, field, typ in [
                ("POSITION", "pos", "VEC3"),
                ("NORMAL", "normal", "VEC3"),
                ("TEXCOORD_0", "uv", "VEC2"),
            ]
        }
        assert len(g["pos"]) < 65536
        primitives.append(
            dict(
                attributes=attr,
                material=mat,
                indices=accessor(g["indices"], "<u2", "SCALAR", 5123),
                extras=dict(sourceRanges=g["ranges"], sourceFragments=g["fragments"]),
            )
        )
        triangles += len(g["indices"]) // 3
    doc["scenes"][0]["nodes"].append(len(doc["nodes"]))
    doc["nodes"].append(
        dict(
            name=node,
            mesh=len(doc["meshes"]),
            extras=dict(sourceObjects=sorted(names[node])),
        )
    )
    doc["meshes"].append(dict(name=node, primitives=primitives))
blob.extend(bytes((-len(blob)) % 4))
doc["buffers"] = [dict(byteLength=len(blob))]
header = json.dumps(doc, separators=(",", ":")).encode()
header += b" " * ((-len(header)) % 4)
out = (
    struct.pack("<4sII", b"glTF", 2, 28 + len(header) + len(blob))
    + struct.pack("<I4s", len(header), b"JSON")
    + header
    + struct.pack("<I4s", len(blob), b"BIN\0")
    + blob
)
(ROOT / "public/model/a350-900.glb").write_bytes(out)
print(
    len(set.union(*names.values())),
    "source objects,",
    triangles,
    "triangles,",
    len(groups),
    "assemblies,",
    len(out),
    "bytes",
)
