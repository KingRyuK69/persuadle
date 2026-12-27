import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
} from "three";
import { enchant } from "./enchant";

export interface Sword {
  root: Group;
  setLevel(level: number): void;
}

export function createSword(): Sword {
  const shine = { value: 0 };
  const steel = enchant(
    new MeshStandardMaterial({ color: "#dfe7ee", roughness: 0.28, metalness: 0.35 }),
    {
      uniforms: { uShine: shine },
      fragmentHeader: "uniform float uShine;",
      glow: "outgoingLight += vec3(0.2, 0.9, 0.8) * uShine * (0.7 + 0.3 * sin(uTime * 4.0 + vWorld.y * 9.0));",
    },
  );
  const gold = enchant(
    new MeshStandardMaterial({ color: "#d39a35", roughness: 0.45, metalness: 0.4 }),
  );
  const grip = enchant(new MeshStandardMaterial({ color: "#4a2f20", roughness: 0.9 }));
  const root = new Group();
  const add = (
    geometry: ConstructorParameters<typeof Mesh>[0],
    material: MeshStandardMaterial,
    y: number,
  ) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.y = y;
    mesh.castShadow = true;
    root.add(mesh);
    return mesh;
  };
  add(new CylinderGeometry(0.019, 0.019, 0.2, 10), grip, 0);
  add(new SphereGeometry(0.034, 12, 10), gold, -0.115);
  add(new BoxGeometry(0.24, 0.036, 0.05), gold, 0.11);
  add(new BoxGeometry(0.066, 0.76, 0.017), steel, 0.5);
  add(new ConeGeometry(0.047, 0.14, 4), steel, 0.945).scale.z = 0.27;
  root.rotation.x = Math.PI / 2 - 0.12;
  return {
    root,
    setLevel(level) {
      shine.value = (level - 1) * 0.13;
      root.scale.setScalar(1 + (level - 1) * 0.05);
    },
  };
}
