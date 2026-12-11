import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Mesh,
  Object3D,
  Vector3,
} from "three";

type Run = [id: number, start: number, count: number];
type Fragment = { id: number; box: Box3; offset: Vector3; triangles: number };
type Piece = { box: Box3; fragments: Map<number, Fragment> };
type Batch = {
  geometry: BufferGeometry;
  positions: BufferAttribute;
  original: Float32Array;
  records: {
    name: string;
    fragment: Fragment;
    start: number;
    count: number;
    vertices: number[];
  }[];
};

// The same indexed triangles drive displacement, picking and camera bounds.
export function indexAssembly(part: Object3D) {
  const pieces = new Map<string, Piece>();
  const bounds = new Box3(),
    point = new Vector3();
  const batches: Batch[] = [];
  part.traverse((child) => {
    if (!(child instanceof Mesh) || !child.visible) return;
    const geometry: BufferGeometry = child.geometry;
    const positions = geometry.getAttribute("position") as BufferAttribute;
    const index = geometry.getIndex()!;
    const batch: Batch = {
      geometry,
      positions,
      original: new Float32Array(positions.array),
      records: [],
    };
    batches.push(batch);
    const runs: Record<string, Run[]> = geometry.userData.sourceFragments;
    for (const [name, spans] of Object.entries(runs)) {
      let piece = pieces.get(name);
      if (!piece) {
        piece = { box: new Box3(), fragments: new Map() };
        pieces.set(name, piece);
      }
      for (const [id, start, count] of spans) {
        let fragment = piece.fragments.get(id);
        if (!fragment) {
          fragment = {
            id,
            box: new Box3(),
            offset: new Vector3(),
            triangles: 0,
          };
          piece.fragments.set(id, fragment);
        }
        const unique = new Set<number>();
        for (let i = start; i < start + count; i++) unique.add(index.getX(i));
        for (const i of unique)
          fragment.box.expandByPoint(point.fromBufferAttribute(positions, i));
        piece.box.union(fragment.box);
        bounds.union(fragment.box);
        fragment.triangles += count / 3;
        batch.records.push({
          name,
          fragment,
          start,
          count,
          vertices: [...unique],
        });
      }
    }
  });
  const center = bounds.getCenter(new Vector3());
  const extent = Math.max(1, bounds.getSize(new Vector3()).length());
  for (const piece of pieces.values()) {
    const pieceCenter = piece.box.getCenter(new Vector3());
    const pieceSize = piece.box.getSize(new Vector3()).length();
    const drift = pieceCenter
      .clone()
      .sub(center)
      .multiplyScalar(0.65)
      .clampLength(0, Math.min(11, extent * 0.52));
    for (const f of piece.fragments.values()) {
      const dir = f.box.getCenter(new Vector3()).sub(pieceCenter);
      if (piece.fragments.size > 1) {
        if (dir.lengthSq() < 0.00001)
          dir.set(Math.cos(f.id * 2.4), 0.45, Math.sin(f.id * 2.4));
        const spacing = Math.min(9, Math.max(0.16, pieceSize * 0.39));
        dir.normalize().multiplyScalar(spacing);
      }
      f.offset.copy(drift).add(dir);
    }
  }

  let amount = 0;
  let selectedPiece: string | undefined,
    selectedId = 0;
  let corners: Vector3[] = [];
  const moved = new Box3(),
    shift = new Vector3();
  function update(fine: number, name: string, id: number) {
    if (fine === amount && name === selectedPiece && id === selectedId) return;
    selectedPiece = name;
    selectedId = id;
    for (const batch of batches) {
      let start = Infinity,
        end = 0;
      for (const record of batch.records) {
        const { fragment } = record;
        if (fine !== amount) {
          shift.copy(fragment.offset).multiplyScalar(fine);
          for (const i of record.vertices) {
            batch.positions.setXYZ(
              i,
              batch.original[3 * i] + shift.x,
              batch.original[3 * i + 1] + shift.y,
              batch.original[3 * i + 2] + shift.z,
            );
          }
        }
        if ((!name || name === record.name) && (!id || id === fragment.id)) {
          start = Math.min(start, record.start);
          end = Math.max(end, record.start + record.count);
        }
      }
      if (fine !== amount) {
        batch.positions.needsUpdate = true;
        batch.geometry.computeBoundingSphere();
        batch.geometry.computeBoundingBox();
      }
      batch.geometry.setDrawRange(
        start === Infinity ? 0 : start,
        start === Infinity ? 0 : end - start,
      );
    }
    amount = fine;
    corners = [];
    for (const [key, piece] of pieces) {
      if (name && name !== key) continue;
      for (const f of piece.fragments.values()) {
        if (id && f.id !== id) continue;
        moved.copy(f.box).translate(shift.copy(f.offset).multiplyScalar(fine));
        for (const x of [moved.min.x, moved.max.x])
          for (const y of [moved.min.y, moved.max.y])
            for (const z of [moved.min.z, moved.max.z])
              corners.push(new Vector3(x, y, z));
      }
    }
  }
  update(0, "", 0);
  return {
    pieces,
    update,
    get corners() {
      return corners;
    },
  };
}
