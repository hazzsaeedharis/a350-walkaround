import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { GroundedSkybox } from "three/addons/objects/GroundedSkybox.js";
import { createApron } from "./apron";
import { indexAssembly } from "./fragments";
import { assemblies, homeSeparation } from "./assemblies";
import { flyingScene, instruments } from "./flight-scene";
import { stops, type Point } from "./tour";

const vec = (p: Point) => new T.Vector3(...p);
export function createViewer(
  host: HTMLDivElement,
  pins: HTMLButtonElement[],
  ready: () => void,
  failed: () => void,
  onPick: (
    key: string,
    piece: string,
    fragment: number,
    homeAmount?: number,
  ) => void,
  onFlight: (data: ReturnType<typeof instruments>) => void,
) {
  const renderer = new T.WebGLRenderer({
    alpha: true,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setClearColor(0, 0);
  const gl = renderer.getContext();
  const maxRenderSize: number = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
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
    camera = new T.PerspectiveCamera(33, 1, 0.25, 2300);
  const pmrem = new T.PMREMGenerator(renderer),
    room = new RoomEnvironment(),
    env = pmrem.fromScene(room, 0.05);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.8;
  let disposedHDR = false,
    hdr: T.DataTexture | undefined,
    panorama: GroundedSkybox | undefined;
  let hangarRequested = false;
  let location: "apron" | "hangar" = "apron";
  const apron = createApron(renderer, () => {
    if (!dead) atmosphere();
  });
  scene.add(apron.group);
  function loadHangar() {
    new HDRLoader().load(
      import.meta.env.BASE_URL + "environment/hangar.hdr",
      (texture) => {
        if (disposedHDR) {
          texture.dispose();
          return;
        }
        hdr = texture;
        hdr.mapping = T.EquirectangularReflectionMapping;
        atmosphere();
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

        panorama = new GroundedSkybox(texture, 17, 245, 48);
        panorama.position.y = 12;
        panorama.rotation.y = 1.85;
        panorama.material.color.setScalar(0.52);
        scene.add(panorama);
        atmosphere();
      },
      undefined,
      () => {},
    );
  }
  pmrem.dispose();
  room.dispose();
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = true;
  controls.minDistance = 3;
  controls.maxDistance = 225;
  controls.maxPolarAngle = Math.PI * 0.5;
  const light = new T.DirectionalLight(0xffdfae, 2.25);
  light.position.set(45, 80, -30);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  light.castShadow = true;
  const shadowSize = matchMedia("(max-width: 680px)").matches ? 1024 : 2048;
  light.shadow.mapSize.set(shadowSize, shadowSize);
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
  grid.position.y = -20;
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
  shadow.position.y = -4.88;
  scene.add(shadow);
  let frame = 0,
    dead = false,
    aircraft: T.Object3D | undefined,
    selected = -1,
    reserve = -1,
    w = 0,
    h = 0,
    displayDensity = 0;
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
    fragment = 0,
    fine = 0,
    flight: ReturnType<typeof flyingScene> | undefined,
    last = 0,
    lastHUD = 0;
  let parts: T.Object3D[] = [];
  let homeAmount = 0,
    homeZoom = 1;
  const homeCenter = new T.Vector3(),
    homePan = new T.Vector3();
  const assembledTarget = new T.Vector3();
  let assembledDistance = 1;
  let homeDistance = 1;
  let homeMotion: { from: number; to: number; start: number } | undefined;
  const geometry = new Map<T.Object3D, ReturnType<typeof indexAssembly>>();
  function layout() {
    const home = homeSeparation(homeAmount);
    for (const part of parts) {
      const shown = mode === "parts" && (!isolation || part.name === isolation);
      geometry
        .get(part)!
        .update(
          shown ? fine : home.detail,
          shown ? piece : "",
          shown ? fragment : 0,
        );
    }
    showParts();
  }
  function atmosphere() {
    const sunset =
      mode === "flight" || (mode === "walk" && location === "apron");
    const onApron = sunset && mode === "walk";
    apron.group.visible = onApron;
    if (panorama) panorama.visible = mode === "walk" && !onApron;
    scene.background = sunset
      ? apron.sky.image
        ? apron.sky
        : new T.Color(0x899cac)
      : null;
    // Rotate the photographed sunset into the camera's opening sightline.
    const yaw = -1.35;
    scene.backgroundRotation.y = yaw;
    scene.environmentRotation.y = sunset
      ? yaw
      : location === "hangar" && mode === "walk"
        ? 1.85
        : 0;
    scene.backgroundIntensity = 0.88;
    scene.environment = sunset
      ? (apron.light ?? env.texture)
      : mode === "walk"
        ? (hdr ?? env.texture)
        : env.texture;
    scene.environmentIntensity = sunset ? 0.73 : 0.68;
    renderer.toneMappingExposure = sunset ? 0.96 : 0.91;
    light.color.setHex(sunset ? 0xffc28d : 0xffe6c6);
    light.intensity = sunset ? 1.95 : 2;
    light.position.set(sunset ? -36 : 45, sunset ? 17 : 80, sunset ? 59 : -30);
    rim.color.setHex(sunset ? 0xa2c8ff : 0x9acaee);
    rim.intensity = sunset ? 0.6 : 1.15;
    scene.fog = sunset
      ? new T.FogExp2(
          mode === "flight" ? 0xc1b2a7 : 0x92949d,
          mode === "flight" ? 0.000055 : 0.0025,
        )
      : null;
    contact.visible = mode === "walk" && !homeAmount && !onApron;
    queue();
  }
  const headingDir = new T.Vector3(),
    chase = new T.Vector3();
  function showParts() {
    let bottom = Infinity;
    for (const obj of parts) {
      const offset = assemblies[obj.name].offset;
      obj.position
        .fromArray(offset)
        .multiplyScalar(mode === "parts" ? spread : homeAmount);
      obj.visible =
        mode === "parts"
          ? !isolation || isolation === obj.name
          : !(mode === "flight" && obj.name === "gear");
      if (homeAmount) {
        for (const corner of geometry.get(obj)!.corners)
          bottom = Math.min(bottom, corner.y + obj.position.y);
      }
    }
    const homeLift = Math.max(0, -4.9 - bottom);
    if (homeLift) for (const obj of parts) obj.position.y += homeLift;
    aircraft?.updateMatrixWorld(true);
  }

  function applyHome(amount: number) {
    const previous = homeAmount;
    if (previous) {
      homeZoom = camera.position.distanceTo(controls.target) / homeDistance;
      homePan.copy(controls.target).sub(homeCenter);
    } else {
      homeZoom = 1;
      homePan.set(0, 0, 0);
      assembledTarget.copy(controls.target);
      assembledDistance = camera.position.distanceTo(controls.target);
    }
    homeAmount = amount;
    layout();
    // Fit the displaced geometry while retaining orbit, pan and relative zoom.
    const orbit = new T.Spherical().setFromVector3(
      temp.copy(camera.position).sub(controls.target),
    );
    orbit.phi = T.MathUtils.clamp(
      orbit.phi - (amount - previous) * 0.27,
      0.02,
      controls.maxPolarAngle,
    );
    camera.position.setFromSpherical(orbit).add(controls.target);
    if (amount) fitParts(true);
    else {
      controls.target.copy(assembledTarget).add(homePan);
      orbit.radius = assembledDistance * homeZoom;
      camera.position.setFromSpherical(orbit).add(controls.target);
      controls.update();
    }
    shadow.visible = !amount;
    contact.visible = !amount && location === "hangar";
    queue();
  }
  function explodeHome(value: number, animate = false) {
    if (mode !== "walk") return;
    homeMotion = undefined;
    if (homeAmount === value) return;
    move = undefined;
    if (animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      homeMotion = { from: homeAmount, to: value, start: performance.now() };
      queue();
    } else applyHome(value);
  }
  function fitParts(keepAngle = false) {
    if (!aircraft) return;
    const box = new T.Box3();
    for (const part of parts)
      if (part.visible)
        for (const v of geometry.get(part)!.corners)
          box.expandByPoint(temp.copy(v).add(part.position));
    if (box.isEmpty()) return;
    const center = box.getCenter(new T.Vector3()),
      dir = keepAngle
        ? camera.position.clone().sub(controls.target).normalize()
        : new T.Vector3(
            isolation.startsWith("fans") ? 2.3 : 0.73,
            isolation.startsWith("fans") ? 0.15 : 0.55,
            -1,
          ).normalize();
    const right = new T.Vector3().crossVectors(camera.up, dir).normalize(),
      up = new T.Vector3().crossVectors(dir, right);
    const tan = Math.tan(T.MathUtils.degToRad(camera.fov / 2));
    let distance =
      mode === "walk" ? 12 : fragment ? 0.1 : piece ? 0.4 : isolation ? 2 : 12;
    for (const part of parts)
      if (part.visible)
        for (const v of geometry.get(part)!.corners) {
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
    // Narrow views can need more clearance than the initial orbit limit.
    controls.maxDistance = Math.max(controls.maxDistance, distance);
    if (mode === "walk") {
      homeCenter.copy(center);
      homeDistance = distance;
      center.add(homePan);
      distance *= homeZoom;
    }
    move = undefined;
    controls.target.copy(center);
    camera.position.copy(center).addScaledVector(dir, distance);
    controls.update();
    queue();
  }
  function changeMode(value: typeof mode) {
    explodeHome(0);
    mode = value;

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

    camera.far = value === "flight" ? 68000 : 2300;
    camera.near = value === "flight" ? 5 : value === "parts" ? 0.008 : 0.25;
    controls.minDistance = value === "parts" ? 0.08 : 3;
    controls.maxPolarAngle = value === "parts" ? Math.PI : Math.PI * 0.5;
    camera.updateProjectionMatrix();
    controls.enabled = value !== "flight";
    controls.enablePan = value !== "flight";
    grid.visible = value === "parts";
    shadow.visible = value === "walk";
    atmosphere();
    renderer.shadowMap.enabled = value === "walk";
    renderer.domElement.setAttribute(
      "aria-label",
      value === "flight"
        ? "Flight view. Use arrow keys to climb, descend and bank."
        : "Airbus A350 exterior. Drag or use arrow keys to rotate. Scroll or pinch to zoom. Tour stops are also available below.",
    );
    aircraft?.rotation.set(0, 0, 0);
    layout();
    if (value === "parts") fitParts();
    else if (value === "walk") pose(selected, false);
    queue();
  }
  const vertices: T.Vector3[] = [];
  function render(now: number) {
    frame = 0;
    if (dead) return;
    if (displayDensity !== window.devicePixelRatio) resize();
    if (homeMotion) {
      const { from, to, start } = homeMotion;
      const t = T.MathUtils.clamp((now - start) / 650, 0, 1);
      applyHome(t === 1 ? to : T.MathUtils.lerp(from, to, t * t * (3 - 2 * t)));
      if (t === 1) homeMotion = undefined;
    }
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
        !homeAmount &&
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
      const dir = new T.Vector3(0.78, 0.13, -1).normalize(),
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
      controls.maxDistance = Math.max(controls.maxDistance, distance);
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
    if (!nw || !nh) return;
    displayDensity = window.devicePixelRatio;
    // Keep ultrawide canvases full size while limiting GPU work to one 4K frame.
    const ratio = Math.min(
      displayDensity, 2, Math.sqrt((3840 * 2160) / (nw * nh)),
      maxRenderSize / Math.max(nw, nh),
    );
    const panelWidth = Math.min(
      parseFloat(getComputedStyle(host).getPropertyValue("--reserve")) || 0,
      400 / nw,
    );
    if (w !== nw || h !== nh || renderer.getPixelRatio() !== ratio) {
      renderer.setDrawingBufferSize(nw, nh, ratio);
      queue();
    }
    if (w === nw && h === nh && reserve === panelWidth) return;
    w = nw;
    h = nh;
    reserve = panelWidth;
    const previousAspect = camera.aspect;
    const inset = Math.round(w * reserve);
    camera.setViewOffset(w - inset, h, -inset, 0, w, h);
    camera.updateProjectionMatrix();
    if (homeAmount) {
      assembledDistance *=
        Math.max(1, 1.3 / camera.aspect) / Math.max(1, 1.3 / previousAspect);
      fitParts(true);
    } else if (mode === "parts") fitParts(true);
    else if (mode === "walk") pose(selected, false);
    else queue();
  }
  renderer.domElement.addEventListener("keydown", (event) => {
    if (
      !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
    )
      return;
    if (mode === "flight") return;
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
  function clearFlight() {
    flight?.keys.clear();
    last = 0;
  }
  window.addEventListener("blur", clearFlight);
  let pressX = 0,
    pressY = 0;
  renderer.domElement.addEventListener("pointerdown", (e) => {
    pressX = e.clientX;
    pressY = e.clientY;
  });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (
      (mode !== "parts" && !homeAmount) ||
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
        if (homeAmount) {
          onPick(node.name, "", 0, homeAmount);
          return;
        }
        let name = "",
          id = 0;
        if (
          node.name === isolation &&
          hit.object instanceof T.Mesh &&
          hit.faceIndex != null
        ) {
          const index = hit.faceIndex * 3;
          const ranges: Record<string, [number, number]> =
            hit.object.geometry.userData.sourceRanges;
          name =
            Object.keys(ranges).find((key) => {
              const [start, count] = ranges[key];
              return index >= start && index < start + count;
            }) ?? "";
          if (name && name === piece) {
            const runs: [number, number, number][] =
              hit.object.geometry.userData.sourceFragments[name];
            id =
              runs.find(
                ([, start, count]) => index >= start && index < start + count,
              )?.[0] ?? 0;
          }
        }
        onPick(node.name, name, id);
      }
    }
  });
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  let resolution: MediaQueryList;
  function watchResolution() {
    resolution = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    resolution.addEventListener("change", watchResolution, { once: true });
    resize();
  }
  watchResolution();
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
    import.meta.env.BASE_URL + "model/a350-900.glb?v=2",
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
            if (child.material.map)
              child.material.map.anisotropy = Math.min(
                8,
                renderer.capabilities.getMaxAnisotropy(),
              );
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
        geometry.set(part, indexAssembly(part));
        vertices.push(...samples);
      }
      atmosphere();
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
    explodeHome,
    focus() {
      renderer.domElement.focus({ preventScroll: true });
    },
    objects(key: string): string[] {
      const names: string[] =
        parts.find((part) => part.name === key)?.userData.sourceObjects ?? [];
      return names.filter((name) => !name.startsWith("fan2_"));
    },
    fragments(key: string, name: string) {
      const part = parts.find((p) => p.name === key);
      return part
        ? [
            ...(geometry.get(part)?.pieces.get(name)?.fragments.values() ?? []),
          ].sort((a, b) => a.id - b.id)
        : [];
    },
    inspect(
      key: string,
      name: string,
      id: number,
      amount = spread,
      detail = fine,
    ) {
      const keepAngle = isolation === key && piece === name && fragment === id;
      isolation = key;
      piece = name;
      fragment = id;
      spread = amount;
      fine = detail;
      layout();
      fitParts(keepAngle);
    },
    environment(value: typeof location) {
      if (value === "hangar" && !hangarRequested) {
        hangarRequested = true;
        loadHangar();
      }
      location = value;
      atmosphere();
    },
    resize,
    clearFlight,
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
      apron.dispose();
      cancelAnimationFrame(frame);
      observer.disconnect();
      resolution.removeEventListener("change", watchResolution);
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
