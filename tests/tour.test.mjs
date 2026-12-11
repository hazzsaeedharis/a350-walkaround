import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  Vector3,
  Matrix4,
  Quaternion,
  Triangle,
  PerspectiveCamera,
} from "three";
import { stops } from "../src/tour.ts";

const raw = readFileSync(
  new URL("../public/model/A350_nologo.glb", import.meta.url),
);
test("the bundled model matches the licensed revision", () => {
  assert.equal(
    createHash("sha256").update(raw).digest("hex"),
    "d91061ecff300c4e8951b571a476d6fcacd4d50dceb8e1d9a80cde7fa86b19f5",
  );
});
const jsonLength = raw.readUInt32LE(12),
  gltf = JSON.parse(raw.toString("utf8", 20, 20 + jsonLength)),
  binary = raw.subarray(28 + jsonLength);
const node = gltf.nodes[0],
  prim = gltf.meshes[node.mesh].primitives[0],
  positions = gltf.accessors[prim.attributes.POSITION],
  indices = gltf.accessors[prim.indices];
const matrix = new Matrix4().compose(
  new Vector3(...node.translation),
  new Quaternion(...node.rotation),
  new Vector3(...node.scale),
);
const posStart = gltf.bufferViews[positions.bufferView].byteOffset || 0,
  indexStart = gltf.bufferViews[indices.bufferView].byteOffset || 0;
const points = Array.from({ length: positions.count }, (_, i) =>
  new Vector3(
    ...[0, 4, 8].map((n) => binary.readFloatLE(posStart + i * 12 + n)),
  ).applyMatrix4(matrix),
);
for (const stop of stops) {
  test(
    stop.name +
      " has a surface marker inside both camera frames and a locally bundled still",
    () => {
      const marker = new Vector3(...stop.anchor),
        closest = new Vector3();
      let distance = Infinity;
      for (let i = 0; i < indices.count; i += 3) {
        const ids = [0, 1, 2].map((n) =>
          binary.readUInt16LE(indexStart + 2 * (i + n)),
        );
        const triangle = new Triangle(...ids.map((id) => points[id]));
        distance = Math.min(
          distance,
          triangle.closestPointToPoint(marker, closest).distanceTo(marker),
        );
      }
      assert.ok(distance < 1, stop.name + " too far from mesh: " + distance);
      for (const aspect of [390 / 289, 950 / 505]) {
        const camera = new PerspectiveCamera(33, aspect, 0.25, 850),
          target = new Vector3(...stop.target);
        camera.position
          .fromArray(stop.eye)
          .sub(target)
          .multiplyScalar(Math.max(1, 1.25 / aspect))
          .add(target);
        camera.lookAt(target);
        camera.updateMatrixWorld();
        const p = marker.clone().project(camera);
        assert.ok(
          Math.abs(p.x) < 0.94 && Math.abs(p.y) < 0.9 && Math.abs(p.z) < 1,
          stop.name + " outside frame",
        );
      }
      assert.equal(
        readFileSync(
          new URL("../public/images/" + stop.id + ".webp", import.meta.url),
        ).toString("ascii", 8, 12),
        "WEBP",
      );
    },
  );
}
