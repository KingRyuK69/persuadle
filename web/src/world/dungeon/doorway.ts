import {
  BoxGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { enchant, GLSL_NOISE, shared } from "../enchant";
import { seededRandom } from "../noise";

const WIDTH = 2.6;
const HEIGHT = 3.7;

export interface Doorway {
  root: Group;
  setOpen(isOpen: boolean): void;
  update(delta: number): void;
}

/** An old stone arch. Mist fills it while the way is open. */
export function createDoorway(): Doorway {
  const random = seededRandom(23);
  const stones = [-1, 1].flatMap((side) =>
    Array.from({ length: 6 }, (_, i) =>
      new BoxGeometry(0.86 + random() * 0.14, HEIGHT / 6 - 0.02, 0.95 + random() * 0.14).translate(
        side * (WIDTH / 2 + 0.42),
        (i + 0.5) * (HEIGHT / 6),
        0,
      ),
    ),
  );
  const arch = Array.from({ length: 9 }, (_, i) => {
    const angle = (i / 8 - 0.5) * Math.PI * 0.94;
    return new BoxGeometry(0.74, 0.78 + (i === 4 ? 0.34 : random() * 0.08), 1.0 + random() * 0.1)
      .translate(0, WIDTH / 2 + 0.42, 0)
      .rotateZ(-angle)
      .translate(0, HEIGHT - 0.05, 0);
  });
  const step = new BoxGeometry(WIDTH + 2.4, 0.16, 2.1).translate(0, 0.02, 0.35);
  const frame = new Mesh(
    mergeGeometries([...stones, ...arch, step]),
    enchant(new MeshStandardMaterial({ color: "#9a948a", roughness: 0.95 }), {
      surface: /* glsl */ `
        float grain = layeredNoise(vWorld.xy * 2.2 + vWorld.z * 1.7);
        float moss = smoothstep(0.55, 0.75, layeredNoise(vWorld.xz * 1.3 + vWorld.y * 0.8)) * smoothstep(3.4, 0.0, vWorld.y);
        diffuseColor.rgb *= 0.5 + grain * 0.85;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.2, 0.09), moss * 0.5);
      `,
    }),
  );
  frame.castShadow = true;
  frame.receiveShadow = true;

  const open = { value: 0 };
  const veil = new Mesh(
    new PlaneGeometry(WIDTH + 0.2, HEIGHT + 1.5).translate(0, (HEIGHT + 1.5) / 2, 0),
    new ShaderMaterial({
      side: DoubleSide,
      uniforms: { uTime: shared.uTime, uNoise: shared.uNoise, uOpen: open },
      vertexShader:
        "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uOpen;
        varying vec2 vUv;
        ${GLSL_NOISE}
        void main() {
          vec2 p = vUv - 0.5;
          float turn = 2.6 * exp(-length(p) * 3.0) + uTime * 0.16;
          vec2 spun = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p;
          float swirl = layeredNoise(spun * 5.5 + vec2(0.0, uTime * 0.08));
          float core = smoothstep(0.62, 0.0, length(p * vec2(1.0, 0.8)));
          vec3 ember = mix(vec3(0.02, 0.018, 0.022), vec3(1.0, 0.5, 0.16), smoothstep(0.35, 0.8, swirl) * core);
          vec3 slab = vec3(0.055, 0.056, 0.06) * (0.5 + layeredNoise(vUv * 9.0));
          gl_FragColor = vec4(mix(slab, ember, uOpen), 1.0);
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  const root = new Group();
  root.add(frame, veil);
  let target = 0;
  return {
    root,
    setOpen(isOpen) {
      target = isOpen ? 1 : 0;
    },
    update(delta) {
      open.value += (target - open.value) * (1 - Math.exp(-delta * 2.5));
    },
  };
}
