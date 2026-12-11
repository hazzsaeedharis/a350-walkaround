import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { stops, type Point } from "./tour";

const vec = (p: Point) => new T.Vector3(...p);
export function createViewer(
  host: HTMLDivElement,
  pins: HTMLButtonElement[],
  ready: () => void,
  failed: () => void,
) {
  const renderer = new T.WebGLRenderer({
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  renderer.setClearColor(0, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.domElement.tabIndex = 0;
  renderer.domElement.setAttribute("role", "img");
  renderer.domElement.setAttribute(
    "aria-label",
    "Airbus A350 exterior. Drag or use arrow keys to rotate. Scroll or pinch to zoom. Tour stops are also available below.",
  );
  host.prepend(renderer.domElement);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(33, 1, 0.25, 850);
  const pmrem = new T.PMREMGenerator(renderer),
    room = new RoomEnvironment(),
    env = pmrem.fromScene(room, 0.05);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.8;
  pmrem.dispose();
  room.dispose();
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.minDistance = 10;
  controls.maxDistance = 225;
  controls.maxPolarAngle = Math.PI * 0.57;
  const light = new T.DirectionalLight(0xffedda, 2.8);
  light.position.set(45, 80, -30);
  scene.add(light);
  const rim = new T.DirectionalLight(0xc3e6ff, 2);
  rim.position.set(-25, 40, 60);
  scene.add(rim);
  scene.add(new T.HemisphereLight(0xf4f8ff, 0x697684, 1.1));
  const grid = new T.GridHelper(180, 30, 0x6d7978, 0x4e5e62);
  grid.material.transparent = true;
  grid.material.opacity = 0.13;
  grid.position.y = -4.9;
  scene.add(grid);
  const shadowCanvas = document.createElement("canvas");
  shadowCanvas.width = shadowCanvas.height = 128;
  const ctx = shadowCanvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(0,0,0,.68)");
  grad.addColorStop(0.55, "rgba(0,0,0,.34)");
  grad.addColorStop(1, "transparent");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const shadowMat = new T.MeshBasicMaterial({
    map: new T.CanvasTexture(shadowCanvas),
    transparent: true,
    depthWrite: false,
  });
  const shadow = new T.Mesh(new T.PlaneGeometry(89, 52), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -4.8;
  scene.add(shadow);
  let frame = 0,
    dead = false,
    aircraft: T.Object3D | undefined,
    selected = -1,
    w = 0,
    h = 0;
  let move:
    | {
        from: T.Vector3;
        to: T.Vector3;
        start: T.Vector3;
        end: T.Vector3;
        time: number;
      }
    | undefined;
  const anchors = stops.map((s) => vec(s.anchor)),
    temp = new T.Vector3(),
    ray = new T.Raycaster();
  const vertices: T.Vector3[] = [];
  function render(now: number) {
    frame = 0;
    if (dead) return;
    if (move) {
      const t = Math.min(1, (now - move.time) / 750),
        s = t * t * (3 - 2 * t);
      camera.position.lerpVectors(move.from, move.to, s);
      controls.target.lerpVectors(move.start, move.end, s);
      controls.update();
      if (t === 1) move = undefined;
      else queue();
    }
    renderer.render(scene, camera);
    anchors.forEach((a, i) => {
      const p = temp.copy(a).project(camera);
      // The stop list stays usable when a marker rotates behind the aircraft.
      let visible =
        !!aircraft &&
        (selected === -1 || selected === i) &&
        p.z < 1 &&
        p.z > -1 &&
        Math.abs(p.x) < 0.94 &&
        Math.abs(p.y) < 0.9;
      if (visible && aircraft) {
        ray.set(
          camera.position,
          new T.Vector3().subVectors(a, camera.position).normalize(),
        );
        const hit = ray.intersectObject(aircraft, true)[0];
        visible = !hit || hit.distance + 1.35 >= camera.position.distanceTo(a);
      }
      const pin = pins[i];
      pin.hidden = !visible;
      if (visible) {
        pin.style.left = ((p.x + 1) * w) / 2 + "px";
        pin.style.top = ((1 - p.y) * h) / 2 + "px";
      }
    });
  }
  function queue() {
    if (!dead && !frame) frame = requestAnimationFrame(render);
  }
  function pose(id: number, animated = true) {
    selected = id;
    const stop = stops[id];
    const target = stop ? vec(stop.target) : new T.Vector3(0, 1.5, 0);
    let eye: T.Vector3;
    if (stop) {
      const offset = vec(stop.eye).sub(target);
      eye = offset
        .multiplyScalar(Math.max(1, 1.25 / camera.aspect))
        .add(target);
    } else {
      const dir = new T.Vector3(0.84, 0.34, -1).normalize(),
        right = new T.Vector3()
          .crossVectors(new T.Vector3(0, 1, 0), dir)
          .normalize(),
        up = new T.Vector3().crossVectors(dir, right);
      const tan = Math.tan(T.MathUtils.degToRad(camera.fov / 2));
      let distance = 58;
      for (const v of vertices) {
        const d = temp.copy(v).sub(target),
          along = d.dot(dir);
        distance = Math.max(
          distance,
          along +
            Math.max(
              Math.abs(d.dot(right)) / (camera.aspect * tan * 0.88),
              Math.abs(d.dot(up)) / (tan * 0.79),
            ),
        );
      }
      eye = dir.multiplyScalar(distance).add(target);
    }
    if (animated && !matchMedia("(prefers-reduced-motion: reduce)").matches)
      move = {
        from: camera.position.clone(),
        to: eye,
        start: controls.target.clone(),
        end: target,
        time: performance.now(),
      };
    else {
      move = undefined;
      controls.target.copy(target);
      camera.position.copy(eye);
      controls.update();
    }
    queue();
  }
  function resize() {
    const nw = host.clientWidth,
      nh = host.clientHeight;
    if (!nw || !nh || (w === nw && h === nh)) return;
    w = nw;
    h = nh;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    pose(selected, false);
  }
  renderer.domElement.addEventListener("keydown", (event) => {
    if (
      !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
    )
      return;
    event.preventDefault();
    move = undefined;
    const orbit = new T.Spherical().setFromVector3(
      camera.position.clone().sub(controls.target),
    );
    if (event.key === "ArrowLeft") orbit.theta -= 0.12;
    if (event.key === "ArrowRight") orbit.theta += 0.12;
    if (event.key === "ArrowUp") orbit.phi -= 0.12;
    if (event.key === "ArrowDown") orbit.phi += 0.12;
    orbit.phi = T.MathUtils.clamp(orbit.phi, 0.05, controls.maxPolarAngle);
    camera.position.setFromSpherical(orbit).add(controls.target);
    controls.update();
    queue();
  });
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  controls.addEventListener("change", queue);
  controls.addEventListener("start", () => {
    move = undefined;
  });
  renderer.domElement.addEventListener("webglcontextlost", failed);
  function clean(obj: T.Object3D) {
    obj.traverse((child) => {
      if (child instanceof T.Mesh) {
        child.geometry.dispose();
        const ms = Array.isArray(child.material)
          ? child.material
          : [child.material];
        for (const m of ms) {
          m.map?.dispose();
          m.dispose();
        }
      }
    });
  }
  new GLTFLoader().load(
    import.meta.env.BASE_URL + "model/A350_nologo.glb",
    (gltf) => {
      if (dead) {
        clean(gltf.scene);
        return;
      }
      aircraft = gltf.scene;
      scene.add(aircraft);
      aircraft.updateMatrixWorld(true);
      aircraft.traverse((obj) => {
        if (obj instanceof T.Mesh) {
          const pos = obj.geometry.attributes.position;
          for (let i = 0; i < pos.count; i++)
            vertices.push(
              new T.Vector3()
                .fromBufferAttribute(pos, i)
                .applyMatrix4(obj.matrixWorld),
            );
        }
      });
      pose(selected, false);
      ready();
    },
    undefined,
    () => {
      if (!dead) failed();
    },
  );
  return {
    pose,
    zoom(f: number) {
      move = undefined;
      const offset = camera.position.clone().sub(controls.target);
      offset.setLength(
        T.MathUtils.clamp(
          offset.length() * f,
          controls.minDistance,
          controls.maxDistance,
        ),
      );
      camera.position.copy(controls.target).add(offset);
      controls.update();
      queue();
    },
    dispose() {
      dead = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener("webglcontextlost", failed);
      controls.dispose();
      clean(scene);
      grid.geometry.dispose();
      grid.material.dispose();
      env.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      pins.forEach((p) => (p.hidden = true));
    },
  };
}
