import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { GroundedSkybox } from "three/addons/objects/GroundedSkybox.js";
import { assemblies } from "./assemblies";
import { flyingScene, instruments } from "./flight-scene";
import { stops, type Point } from "./tour";

const vec = (p: Point) => new T.Vector3(...p);
export function createViewer(
  host: HTMLDivElement,
  pins: HTMLButtonElement[],
  ready: () => void,
  failed: () => void,
  onPick: (key: string, piece: string) => void,
  onFlight: (data: ReturnType<typeof instruments>) => void,
) {
  const renderer = new T.WebGLRenderer({
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  renderer.setClearColor(0, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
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
  let disposedHDR = false,
    hdr: T.DataTexture | undefined,
    panorama: GroundedSkybox | undefined;
  new HDRLoader().load(
    import.meta.env.BASE_URL + "environment/hangar.hdr",
    (texture) => {
      if (disposedHDR) {
        texture.dispose();
        return;
      }
      hdr = texture;
      hdr.mapping = T.EquirectangularReflectionMapping;
      scene.environment = hdr;
      queue();
    },
    undefined,
    () => {},
  );
  new T.TextureLoader().load(
    import.meta.env.BASE_URL + "environment/hangar.webp",
    (texture) => {
      if (disposedHDR) {
        texture.dispose();
        return;
      }
      texture.colorSpace = T.SRGBColorSpace;
      scene.environmentRotation.y = 1.85;
      panorama = new GroundedSkybox(texture, 17, 245, 48);
      panorama.position.y = 12;
      panorama.rotation.y = 1.85;
      panorama.material.color.setScalar(0.52);
      scene.add(panorama);
      panorama.visible = mode === "walk";
      queue();
    },
    undefined,
    () => {},
  );
  pmrem.dispose();
  room.dispose();
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.minDistance = 3;
  controls.maxDistance = 225;
  controls.maxPolarAngle = Math.PI * 0.57;
  const light = new T.DirectionalLight(0xffedda, 1.65);
  light.position.set(45, 80, -30);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  Object.assign(light.shadow.camera, {
    left: -43,
    right: 43,
    top: 43,
    bottom: -43,
    near: 1,
    far: 170,
  });
  light.shadow.bias = -0.00015;
  light.shadow.normalBias = 0.035;
  scene.add(light);
  const contact = new T.Mesh(
    new T.PlaneGeometry(230, 230),
    new T.ShadowMaterial({ opacity: 0.31 }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = -4.95;
  contact.receiveShadow = true;
  scene.add(contact);
  const rim = new T.DirectionalLight(0xc3e6ff, 0.85);
  rim.position.set(-25, 40, 60);
  scene.add(rim);
  scene.add(new T.HemisphereLight(0xf4f8ff, 0x697684, 0.55));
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
  let mode: "walk" | "parts" | "flight" = "walk",
    spread = 0,
    isolation = "",
    piece = "",
    flight: ReturnType<typeof flyingScene> | undefined,
    last = 0,
    lastHUD = 0;
  let parts: T.Object3D[] = [];
  const partPoints = new Map<T.Object3D, T.Vector3[]>();
  const pieceCorners: T.Vector3[] = [];

  function selectPiece(name: string) {
    piece = name;
    pieceCorners.length = 0;
    const box = new T.Box3();
    for (const part of parts) {
      part.traverse((child) => {
        if (!(child instanceof T.Mesh)) return;
        const geo = child.geometry;
        if (!piece || mode !== "parts" || part.name !== isolation) {
          geo.setDrawRange(0, Infinity);
          return;
        }
        const [start, count] = geo.userData.sourceRanges[piece] ?? [0, 0];
        geo.setDrawRange(start, count);
        for (let i = start; i < start + count; i++) {
          temp.fromBufferAttribute(geo.attributes.position, geo.index.getX(i));
          box.expandByPoint(temp);
        }
      });
    }
    if (!box.isEmpty())
      for (const x of [box.min.x, box.max.x])
        for (const y of [box.min.y, box.max.y])
          for (const z of [box.min.z, box.max.z])
            pieceCorners.push(new T.Vector3(x, y, z));
  }
  function fitPoints(part: T.Object3D) {
    return piece && part.name === isolation
      ? pieceCorners
      : partPoints.get(part)!;
  }

  const headingDir = new T.Vector3(),
    chase = new T.Vector3();
  function showParts() {
    for (const obj of parts) {
      const offset = assemblies[obj.name].offset;
      obj.position
        .fromArray(offset)
        .multiplyScalar(mode === "parts" ? spread : 0);
      obj.visible =
        mode === "parts"
          ? !isolation || isolation === obj.name
          : !(mode === "flight" && obj.name === "gear");
    }
    aircraft?.updateMatrixWorld(true);
  }
  function fitParts() {
    if (!aircraft) return;
    const box = new T.Box3();
    for (const part of parts)
      if (part.visible)
        for (const v of fitPoints(part))
          box.expandByPoint(temp.copy(v).add(part.position));
    if (box.isEmpty()) return;
    const center = box.getCenter(new T.Vector3()),
      dir = new T.Vector3(
        isolation.startsWith("fans") ? 2.3 : 0.73,
        isolation.startsWith("fans") ? 0.15 : 0.55,
        -1,
      ).normalize();
    const right = new T.Vector3().crossVectors(camera.up, dir).normalize(),
      up = new T.Vector3().crossVectors(dir, right);
    const tan = Math.tan(T.MathUtils.degToRad(camera.fov / 2));
    let distance = piece ? 0.4 : 12;
    for (const part of parts)
      if (part.visible)
        for (const v of fitPoints(part)) {
          const d = temp.copy(v).add(part.position).sub(center);
          distance = Math.max(
            distance,
            d.dot(dir) +
              Math.max(
                Math.abs(d.dot(right)) / (camera.aspect * tan * 0.86),
                Math.abs(d.dot(up)) / (tan * 0.77),
              ),
          );
        }
    move = undefined;
    controls.target.copy(center);
    camera.position.copy(center).addScaledVector(dir, distance);
    controls.update();
    queue();
  }
  function changeMode(value: typeof mode) {
    mode = value;
    selectPiece("");
    move = undefined;
    last = 0;
    if (value === "flight" && !flight) {
      flight = flyingScene();
      scene.add(flight.ground);
    }
    if (flight) {
      flight.ground.visible = value === "flight";
      flight.keys.clear();
      if (value === "flight") {
        flight.reset();
      }
    }
    scene.background = value === "flight" ? new T.Color(0xb4d8ec) : null;
    scene.fog = value === "flight" ? new T.FogExp2(0xb4d8ec, 0.000085) : null;
    camera.far = value === "flight" ? 68000 : 850;
    camera.near = value === "parts" ? 0.04 : 0.25;
    controls.minDistance = value === "parts" ? 0.35 : 3;
    controls.maxPolarAngle = value === "parts" ? Math.PI : Math.PI * 0.57;
    camera.updateProjectionMatrix();
    controls.enabled = value !== "flight";
    if (panorama) panorama.visible = value === "walk";
    grid.visible = value === "parts";
    shadow.visible = value === "walk";
    contact.visible = value === "walk";
    renderer.shadowMap.enabled = value === "walk";
    renderer.domElement.setAttribute(
      "aria-label",
      value === "flight"
        ? "Flight view. Use arrow keys to climb, descend and bank."
        : "Airbus A350 exterior. Drag or use arrow keys to rotate. Scroll or pinch to zoom. Tour stops are also available below.",
    );
    aircraft?.rotation.set(0, 0, 0);
    showParts();
    if (value === "parts") fitParts();
    else if (value === "walk") pose(selected, false);
    queue();
  }
  const vertices: T.Vector3[] = [];
  function render(now: number) {
    frame = 0;
    if (dead) return;
    if (mode === "flight" && flight && aircraft) {
      const dt = last ? (now - last) / 1000 : 0;
      last = now;
      const f = flight.step(dt, aircraft);
      headingDir.set(Math.cos(f.heading), 0, Math.sin(f.heading));
      const distance = 100 * Math.max(1, 1.3 / camera.aspect);
      chase.copy(headingDir).multiplyScalar(-distance);
      chase.y = distance * 0.29;
      chase.x -= headingDir.z * distance * 0.16;
      chase.z += headingDir.x * distance * 0.16;
      camera.position.copy(chase);
      camera.lookAt(headingDir.clone().multiplyScalar(15));
      if (now - lastHUD > 160 || !dt || f.ended) {
        onFlight(instruments(f));
        lastHUD = now;
      }
      if (!flight.paused && !f.ended) queue();
    }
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
        mode === "walk" &&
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
        const hit = ray.intersectObjects(
          parts.filter((o) => o.visible),
          true,
        )[0];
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
    if (mode === "parts") fitParts();
    else if (mode === "walk") pose(selected, false);
    else queue();
  }
  renderer.domElement.addEventListener("keydown", (event) => {
    if (
      !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
    )
      return;
    event.preventDefault();
    if (mode === "flight" && flight) {
      flight.keys.add(event.key.slice(5).toLowerCase());
      queue();
      return;
    }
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
  renderer.domElement.addEventListener("keyup", (e) =>
    flight?.keys.delete(e.key.slice(5).toLowerCase()),
  );
  function clearFlight() {
    flight?.keys.clear();
    last = 0;
  }
  window.addEventListener("blur", clearFlight);
  renderer.domElement.addEventListener("blur", clearFlight);
  let pressX = 0,
    pressY = 0;
  renderer.domElement.addEventListener("pointerdown", (e) => {
    pressX = e.clientX;
    pressY = e.clientY;
  });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (
      mode !== "parts" ||
      Math.hypot(e.clientX - pressX, e.clientY - pressY) > 5
    )
      return;
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        1 - ((e.clientY - r.top) / r.height) * 2,
      ),
      camera,
    );
    const hit = ray.intersectObjects(
      parts.filter((o) => o.visible),
      true,
    )[0];
    if (hit) {
      let node: T.Object3D | null = hit.object;
      while (node && !parts.includes(node)) node = node.parent;
      if (node) {
        let name = "";
        if (
          node.name === isolation &&
          hit.object instanceof T.Mesh &&
          hit.faceIndex != null
        ) {
          const index = hit.faceIndex * 3;
          const ranges: Record<string, [number, number]> =
            hit.object.geometry.userData.sourceRanges;
          name =
            Object.keys(ranges).find(
              (key) =>
                index >= ranges[key][0] &&
                index < ranges[key][0] + ranges[key][1],
            ) ?? "";
        }
        onPick(node.name, name);
      }
    }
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
    import.meta.env.BASE_URL + "model/a350-900.glb",
    (gltf) => {
      if (dead) {
        clean(gltf.scene);
        return;
      }
      aircraft = gltf.scene;
      scene.add(aircraft);
      aircraft.updateMatrixWorld(true);
      parts = aircraft.children.filter((o) =>
        Object.hasOwn(assemblies, o.name),
      );
      grid.visible = false;
      for (const part of parts) {
        const samples: T.Vector3[] = [];
        part.traverse((child) => {
          if (child instanceof T.Mesh) {
            child.visible = child.material.opacity !== 0;
            child.castShadow = child.visible;
            if (!child.visible) child.raycast = () => {};
            child.receiveShadow = true;
            const pos = child.geometry.attributes.position;
            // Exact extrema are used for registration; sparse samples keep slider updates cheap.
            child.geometry.computeBoundingBox();
            for (let i = 0; i < pos.count; i += 12)
              samples.push(
                new T.Vector3()
                  .fromBufferAttribute(pos, i)
                  .applyMatrix4(child.matrixWorld),
              );
          }
        });
        partPoints.set(part, samples);
        vertices.push(...samples);
      }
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
    changeMode,
    focus() {
      renderer.domElement.focus({ preventScroll: true });
    },
    objects(key: string): string[] {
      const names: string[] =
        parts.find((part) => part.name === key)?.userData.sourceObjects ?? [];
      return names.filter((name) => !name.startsWith("fan2_"));
    },
    isolate(key: string, name: string) {
      isolation = key;
      selectPiece(name);
      showParts();
      fitParts();
    },
    parts(amount: number, key: string, name: string) {
      spread = amount;
      const changed = isolation !== key || piece !== name;
      isolation = key;
      if (changed) selectPiece(name);
      showParts();
      fitParts();
    },
    command(key: string, down: boolean) {
      if (flight) {
        if (down) flight.keys.add(key);
        else flight.keys.delete(key);
        queue();
      }
    },
    throttle(value: number) {
      if (flight) flight.throttle = value;
    },
    pause(paused: boolean) {
      if (flight) {
        flight.paused = paused;
        last = 0;
        flight.keys.clear();
        queue();
      }
    },
    restart() {
      flight?.reset();
      last = 0;
      queue();
    },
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
      disposedHDR = true;
      window.removeEventListener("blur", clearFlight);
      hdr?.dispose();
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
