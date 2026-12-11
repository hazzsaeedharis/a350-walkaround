import * as T from "three";
import { advanceFlight, initialFlight, type Flight } from "./flight";
export function flyingScene() {
  const map = new T.TextureLoader().load(
    import.meta.env.BASE_URL + "environment/islands.webp",
  );
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const ground = new T.Group();
  const ocean = new T.Mesh(
    new T.PlaneGeometry(150000, 150000),
    new T.MeshBasicMaterial({ color: 0x152e41, depthWrite: false }),
  );
  ocean.rotation.x = -Math.PI / 2;
  // Draw water first so it never competes with the island at the same depth.
  ocean.renderOrder = -1;
  ground.add(ocean);
  const island = new T.Mesh(
    new T.PlaneGeometry(70500, 42100),
    new T.MeshBasicMaterial({ map }),
  );
  island.rotation.x = -Math.PI / 2;
  ground.add(island);
  let state = initialFlight();
  const keys = new Set<string>();
  const heading = new T.Vector3(0, 1, 0),
    pitch = new T.Vector3(0, 0, 1),
    bank = new T.Vector3(1, 0, 0),
    rotation = new T.Quaternion();
  return {
    ground,
    keys,
    throttle: 0.45,
    paused: false,
    reset() {
      state = initialFlight();
      keys.clear();
      this.throttle = 0.45;
      this.paused = false;
    },
    step(dt: number, aircraft: T.Object3D) {
      if (!this.paused)
        advanceFlight(
          state,
          {
            pitch: Number(keys.has("up")) - Number(keys.has("down")),
            bank: Number(keys.has("right")) - Number(keys.has("left")),
            throttle: this.throttle,
          },
          dt,
        );
      ground.position.y = -state.altitude - 4.9;
      island.position.set(14500 - state.x, 0, 3600 - state.z);
      aircraft.quaternion
        .setFromAxisAngle(heading, -state.heading)
        .multiply(rotation.setFromAxisAngle(pitch, state.pitch))
        .multiply(rotation.setFromAxisAngle(bank, state.bank));
      return state;
    },
  };
}
export function instruments(s: Flight) {
  return {
    knots: Math.round(s.speed * 1.94384),
    feet: Math.round(s.altitude * 3.28084),
    heading: (90 + Math.round((s.heading * 180) / Math.PI)) % 360,
    ended: s.ended,
  };
}
