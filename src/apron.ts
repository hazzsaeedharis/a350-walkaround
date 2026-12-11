import * as T from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { Reflector } from "three/addons/objects/Reflector.js";

export function createApron(renderer: T.WebGLRenderer, changed: () => void) {
  const base = import.meta.env.BASE_URL + "environment/";
  const group = new T.Group();
  let active = true;
  const loader = new T.TextureLoader();
  const texture = (file: string, color: boolean, tiled = false) => {
    const map = loader.load(base + file, () => {
      if (active) changed();
    });
    if (color) map.colorSpace = T.SRGBColorSpace;
    if (tiled) {
      map.wrapS = map.wrapT = T.RepeatWrapping;
      map.repeat.set(240, 240);
      map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    }
    return map;
  };
  const sky = texture("apron-sky.webp", true);
  sky.mapping = T.EquirectangularReflectionMapping;
  let light: T.DataTexture | undefined;
  new HDRLoader().load(base + "apron-sunset.hdr", (map) => {
    if (!active) {
      map.dispose();
      return;
    }
    map.mapping = T.EquirectangularReflectionMapping;
    light = map;
    changed();
  });
  const floor = new T.Mesh(
    new T.PlaneGeometry(2400, 2400),
    new T.MeshStandardMaterial({
      map: texture("asphalt.webp", true, true),
      normalMap: texture("asphalt-normal.webp", false, true),
      normalScale: new T.Vector2(0.35, 0.35),
      roughness: 0.67,
      metalness: 0.06,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -4.9;
  floor.receiveShadow = true;
  group.add(floor);
  const reflection = new Reflector(new T.PlaneGeometry(200, 200), {
    textureWidth: 512,
    textureHeight: 384,
    multisample: 0,
    clipBias: 0.002,
    shader: {
      name: "Damp apron",
      uniforms: {
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        grain: { value: null },
      },
      vertexShader: `
        uniform mat4 textureMatrix;
        varying vec4 projected;
        varying vec2 ground;
        void main() {
          projected = textureMatrix * vec4(position,1.);
          ground = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }`,
      fragmentShader: `
        uniform sampler2D tDiffuse, grain;
        varying vec4 projected;
        varying vec2 ground;
        void main(){
          vec2 ripple = texture2D(grain,ground * .12).rg - .5;
          vec2 uv = projected.xy / projected.w + ripple * .0035;
          vec3 reflected = texture2D(tDiffuse, uv).rgb * .5;
          reflected += texture2D(tDiffuse, uv + vec2(.003,.002)).rgb * .25;
          reflected += texture2D(tDiffuse, uv - vec2(.003,.002)).rgb * .25;
          float wet = .18 + .17 * sin(ground.x * .14 + sin(ground.y * .32));
          gl_FragColor = vec4(reflected, wet * (1.-smoothstep(48.,98.,length(ground))));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  });
  const sheen = reflection.material as T.ShaderMaterial;
  sheen.uniforms.grain.value = floor.material.normalMap;
  sheen.transparent = true;
  sheen.depthWrite = false;
  reflection.rotation.x = -Math.PI / 2;
  reflection.position.y = -4.895;
  group.add(reflection);
  const stripes = new T.MeshStandardMaterial({
    color: 0xc7953f,
    roughness: 0.84,
    metalness: 0.03,
  });
  for (const z of [-0.16, 0.16]) {
    const marking = new T.Mesh(new T.PlaneGeometry(145, 0.11), stripes);
    marking.rotation.x = -Math.PI / 2;
    marking.position.set(0, -4.89, z);
    marking.receiveShadow = true;
    group.add(marking);
  }
  const lamps = new T.MeshBasicMaterial({ color: 0xb4e4ff, toneMapped: false });
  const lampRows = new T.InstancedMesh(
    new T.SphereGeometry(0.24, 8, 6),
    lamps,
    48,
  );
  const matrix = new T.Matrix4();
  for (let i = 0; i < 48; i++) {
    matrix.makeTranslation(((i % 24) - 12) * 18, -4.62, i < 24 ? -62 : 62);
    lampRows.setMatrixAt(i, matrix);
  }
  group.add(lampRows);
  // Distant airport scenery gives the horizon scale in every orbit.
  const ridge: number[] = [];
  for (let i = 0; i <= 192; i++) {
    const theta = (i * Math.PI) / 96;
    const x = 820 * Math.cos(theta),
      z = 820 * Math.sin(theta);
    const crest =
      8 +
      4 * Math.sin(theta * 5) +
      3 * Math.cos(theta * 11) +
      2 * Math.sin(theta * 29);
    ridge.push(x, -6, z, x, crest, z);
  }
  const ridgeGeometry = new T.BufferGeometry();
  ridgeGeometry.setAttribute(
    "position",
    new T.Float32BufferAttribute(ridge, 3),
  );
  const faces: number[] = [];
  for (let i = 0; i < 384; i += 2)
    faces.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
  ridgeGeometry.setIndex(faces);
  group.add(
    new T.Mesh(
      ridgeGeometry,
      new T.MeshBasicMaterial({ color: 0x69717d, side: T.DoubleSide }),
    ),
  );
  const distant = new T.MeshStandardMaterial({
    color: 0x879098,
    roughness: 0.85,
  });
  const building = (
    x: number,
    y: number,
    z: number,
    length: number,
    height: number,
    width: number,
    material = distant,
  ) => {
    const mesh = new T.Mesh(new T.BoxGeometry(length, height, width), material);
    mesh.position.set(x, y, z);
    group.add(mesh);
  };
  for (const [x, z, width] of [
    [-167, 145, 62],
    [-122, 152, 20],
    [-52, 180, 42],
    [72, 225, 75],
  ]) {
    building(x, -1, z, width, 8, 24);
    building(x, 3.3, z, width + 1, 0.75, 25);
  }
  building(-104, 5, 170, 3, 20, 3);
  building(
    -104,
    15,
    170,
    8.5,
    2.4,
    8.5,
    new T.MeshStandardMaterial({
      color: 0x3c5965,
      metalness: 0.4,
      roughness: 0.27,
    }),
  );
  building(-104, 16.5, 170, 9, 0.6, 9);
  return {
    group,
    sky,
    get light() {
      return light;
    },
    dispose() {
      active = false;
      sky.dispose();
      light?.dispose();
      floor.material.normalMap?.dispose();
      reflection.dispose();
    },
  };
}
