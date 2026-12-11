import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Vector3, PerspectiveCamera } from "three";
import { stops } from "../src/tour.ts";
import { assemblies } from "../src/assemblies.ts";
import { advanceFlight, initialFlight } from "../src/flight.ts";
const read = (p) => readFileSync(new URL("../public/" + p, import.meta.url));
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
