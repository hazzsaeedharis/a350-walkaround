import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Vector3, PerspectiveCamera } from "three";
import { stops } from "../src/tour.ts";
import { assemblies, homeSeparation } from "../src/assemblies.ts";
import { advanceFlight, initialFlight } from "../src/flight.ts";
const read = (p) => readFileSync(new URL("../public/" + p, import.meta.url));
test("the homepage reveal stages assemblies before fragments and restores both at zero", () => {
  assert.deepEqual(homeSeparation(0), { spread: 0, detail: 0 });
  assert.deepEqual(homeSeparation(0.1), { spread: 0.1, detail: 0 });
  const midway = homeSeparation(0.5);
  assert.ok(midway.detail > 0 && midway.detail < midway.spread);
  assert.deepEqual(homeSeparation(1), { spread: 1, detail: 1 });
});
const raw = read("model/a350-900.glb"),
  n = raw.readUInt32LE(12),
  g = JSON.parse(raw.toString("utf8", 20, 20 + n)),
  bin = raw.subarray(28 + n);
test("all source triangles and assembly assignments survive conversion", () => {
  assert.deepEqual(
    g.nodes.map((n) => n.name).sort(),
    Object.keys(assemblies).sort(),
  );
  assert.equal(
    g.meshes
      .flatMap((m) => m.primitives)
      .reduce((sum, p) => sum + g.accessors[p.indices].count / 3, 0),
    74462,
  );
  assert.equal(
    new Set(g.nodes.flatMap((n) => n.extras.sourceObjects)).size,
    137,
  );
  assert.ok(
    g.nodes
      .find((n) => n.name === "gear")
      .extras.sourceObjects.includes("left.strut.low"),
  );
});
test("each selectable piece maps to complete triangles in its assembly", () => {
  for (const node of g.nodes) {
    const pieces = new Set();
    for (const primitive of g.meshes[node.mesh].primitives) {
      let end = 0;
      for (const [name, [start, count]] of Object.entries(
        primitive.extras.sourceRanges,
      )) {
        assert.equal(start, end);
        assert.ok(count > 0 && count % 3 === 0);
        end += count;
        pieces.add(name);
      }
      assert.equal(end, g.accessors[primitive.indices].count);
    }
    assert.deepEqual([...pieces].sort(), node.extras.sourceObjects);
  }
});
for (const [i, s] of stops.entries())
  test(s.name + " registers on its own assembly and remains in frame", () => {
    const key = ["glass", "wingsL", "enginesL", "body"][i];
    const node = g.nodes.find((n) => n.name === key),
      anchor = new Vector3(...s.anchor);
    let dist = Infinity;
    for (const p of g.meshes[node.mesh].primitives) {
      const a = g.accessors[p.attributes.POSITION],
        v = g.bufferViews[a.bufferView];
      for (let i = 0; i < a.count; i++) {
        const j = v.byteOffset + 12 * i;
        dist = Math.min(
          dist,
          anchor.distanceTo(
            new Vector3(
              bin.readFloatLE(j),
              bin.readFloatLE(j + 4),
              bin.readFloatLE(j + 8),
            ),
          ),
        );
      }
    }
    assert.ok(dist < 0.35, "anchor distance " + dist);
    for (const aspect of [390 / 289, 950 / 505]) {
      const cam = new PerspectiveCamera(33, aspect, 0.25, 850),
        t = new Vector3(...s.target);
      cam.position
        .fromArray(s.eye)
        .sub(t)
        .multiplyScalar(Math.max(1, 1.25 / aspect))
        .add(t);
      cam.lookAt(t);
      cam.updateMatrixWorld();
      const v = anchor.clone().project(cam);
      assert.ok(
        Math.abs(v.x) < 0.94 && Math.abs(v.y) < 0.9 && Math.abs(v.z) < 1,
      );
    }
    assert.equal(
      read("images/" + s.id + ".webp").toString("ascii", 8, 12),
      "WEBP",
    );
  });
test("pitch, bank and throttle affect flight and releasing the controls levels the aircraft", () => {
  const f = initialFlight(),
    other = initialFlight();
  for (let i = 0; i < 600; i++) {
    advanceFlight(f, { pitch: 1, bank: 1, throttle: 1 }, 1 / 60);
    advanceFlight(other, { pitch: 0, bank: 0, throttle: 0 }, 1 / 60);
  }
  assert.ok(
    f.altitude > other.altitude &&
      f.heading > 0 &&
      f.speed > other.speed &&
      f.z > other.z,
  );
  for (let i = 0; i < 600; i++)
    advanceFlight(f, { pitch: 0, bank: 0, throttle: 0.5 }, 1 / 60);
  assert.ok(Math.abs(f.bank) < 0.001 && Math.abs(f.pitch) < 0.001);
});
test("ground contact stops the simulation until restarted", () => {
  const f = { ...initialFlight(), altitude: 0.1, pitch: -0.2 };
  advanceFlight(f, { pitch: -1, bank: 0, throttle: 0 }, 0.08);
  assert.equal(f.ended, true);
  assert.equal(f.altitude, 0);
  const snapshot = { ...f };
  advanceFlight(f, { pitch: 1, bank: 1, throttle: 1 }, 0.08);
  assert.deepEqual(f, snapshot);
});

test("every connected fragment covers complete source triangles without crossing UV or material seams", () => {
  let total = 0;
  for (const node of g.nodes) {
    const ids = new Map();
    for (const primitive of g.meshes[node.mesh].primitives) {
      for (const [name, runs] of Object.entries(
        primitive.extras.sourceFragments,
      )) {
        const [start, count] = primitive.extras.sourceRanges[name];
        let cursor = start;
        for (const [id, index, length] of runs) {
          assert.equal(index, cursor);
          assert.ok(id > 0 && length > 0 && length % 3 === 0);
          cursor += length;
          if (!name.startsWith("fan2_")) {
            if (!ids.has(name)) ids.set(name, new Set());
            ids.get(name).add(id);
          }
        }
        assert.equal(cursor, start + count);
      }
    }
    if (node.name.startsWith("fans"))
      assert.equal([...ids.values()].find((set) => set.size > 1).size, 22);
    if (node.name === "glass") assert.equal(ids.get("Windshield").size, 6);
    total += [...ids.values()].reduce((sum, set) => sum + set.size, 0);
  }
  assert.equal(total, 823);
});

test("displaced fan blades retain their picking positions, bounds and original assembled vertices", async () => {
  const {
    BufferGeometry,
    BufferAttribute,
    Group,
    Mesh,
    MeshBasicMaterial,
    DoubleSide,
    Box3,
    Raycaster,
    Triangle,
  } = await import("three");
  const { indexAssembly } = await import("../src/fragments.ts");
  const node = g.nodes.find((n) => n.name === "fansL"),
    group = new Group();
  const original = new Map();
  for (const p of g.meshes[node.mesh].primitives) {
    if (g.materials[p.material].alphaMode === "BLEND") continue;
    const geometry = new BufferGeometry();
    function data(id, ArrayType) {
      const a = g.accessors[id],
        v = g.bufferViews[a.bufferView];
      const bytes = bin.subarray(v.byteOffset, v.byteOffset + v.byteLength);
      return new ArrayType(Uint8Array.from(bytes).buffer);
    }
    const position = new BufferAttribute(
      data(p.attributes.POSITION, Float32Array),
      3,
    );
    geometry.setAttribute("position", position);
    geometry.setIndex(new BufferAttribute(data(p.indices, Uint16Array), 1));
    geometry.userData = p.extras;
    original.set(geometry, position.array.slice());
    group.add(new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide })));
  }
  const assembly = indexAssembly(group),
    blade = assembly.pieces.get("fan_eng1").fragments.get(11);
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    point = new Vector3(),
    normal = new Vector3();
  for (const fine of [0.25, 1]) {
    assembly.update(fine, "fan_eng1", 11);
    const box = new Box3().setFromPoints(assembly.corners);
    const count = group.children.reduce(
      (sum, m) => sum + m.geometry.drawRange.count,
      0,
    );
    assert.equal(count, blade.triangles * 3);
    const mesh = group.children.find((m) => m.geometry.drawRange.count);
    const geo = mesh.geometry,
      start = geo.drawRange.start,
      positions = geo.attributes.position;
    for (const [i, v] of [a, b, c].entries()) {
      const index = geo.index.getX(start + i);
      v.fromBufferAttribute(positions, index);
      assert.ok(box.clone().expandByScalar(1e-5).containsPoint(v));
      const reference = new Vector3()
        .fromArray(original.get(geo), index * 3)
        .addScaledVector(blade.offset, fine);
      assert.ok(reference.distanceTo(v) < 2e-6);
    }
    new Triangle(a, b, c).getMidpoint(point);
    Triangle.getNormal(a, b, c, normal);
    const hit = new Raycaster(
      point.clone().addScaledVector(normal, 0.01),
      normal.negate(),
    ).intersectObjects(group.children)[0];
    assert.ok(hit && hit.point.distanceTo(point) < 0.011);
  }
  assembly.update(0, "", 0);
  for (const [geo, initial] of original)
    assert.deepEqual(geo.attributes.position.array, initial);
});
