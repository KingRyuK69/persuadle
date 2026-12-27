import {
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  SphereGeometry,
  TorusGeometry,
} from "three";
import { enchant } from "./enchant";
import { lerp } from "./noise";

const FLAME = new Color("#ffb45a");

export interface Lantern {
  root: Group;
  update(time: number, lit: number): void;
}

export function createLantern(): Lantern {
  const root = new Group();
  const metal = enchant(
    new MeshStandardMaterial({ color: "#4a3a26", roughness: 0.55, metalness: 0.55 }),
  );
  const wood = enchant(new MeshStandardMaterial({ color: "#5a3f28", roughness: 0.9 }));
  const glass = new MeshBasicMaterial({
    color: "#5b6660",
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  const flame = new MeshBasicMaterial({ color: FLAME.clone() });
  const add = (
    geometry: ConstructorParameters<typeof Mesh>[0],
    material: ConstructorParameters<typeof Mesh>[1],
    x: number,
    y: number,
  ) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, 0);
    mesh.castShadow = material !== glass && material !== flame;
    root.add(mesh);
    return mesh;
  };
  add(new CylinderGeometry(0.045, 0.065, 2.15, 10), wood, 0, 1.0);
  add(new CylinderGeometry(0.028, 0.034, 0.62, 8), wood, 0.24, 2.0).rotation.z = Math.PI / 2;
  const hanging = 1.66;
  add(new TorusGeometry(0.06, 0.009, 8, 20), metal, 0.48, hanging + 0.27);
  add(new CylinderGeometry(0.03, 0.135, 0.1, 8), metal, 0.48, hanging + 0.18);
  add(new CylinderGeometry(0.12, 0.135, 0.045, 8), metal, 0.48, hanging - 0.17);
  add(new CylinderGeometry(0.105, 0.105, 0.29, 8), glass, 0.48, hanging);
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + 0.4;
    const bar = add(
      new CylinderGeometry(0.008, 0.008, 0.3, 6),
      metal,
      0.48 + Math.cos(angle) * 0.11,
      hanging,
    );
    bar.position.z = Math.sin(angle) * 0.11;
  }
  const fire = add(new SphereGeometry(0.052, 14, 12), flame, 0.48, hanging - 0.04);
  const light = new PointLight(FLAME, 0, 16, 1.7);
  light.position.set(0.48, hanging, 0.1);
  root.add(light);

  return {
    root,
    update(time, lit) {
      const flicker = 0.88 + Math.sin(time * 11) * 0.06 + Math.sin(time * 23.7) * 0.05;
      light.intensity = lit * flicker * 26;
      fire.visible = lit > 0.01;
      fire.scale.set(lit, lit * (1.45 + Math.sin(time * 13) * 0.12), lit);
      flame.color.copy(FLAME).multiplyScalar(1 + lit * 3.5);
      glass.color.set("#5b6660").lerp(FLAME, lit);
      glass.opacity = lerp(0.35, 0.5, lit);
    },
  };
}
