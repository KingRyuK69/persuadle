import { ConeGeometry, CylinderGeometry, Group, Mesh, MeshLambertMaterial } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { enchant } from "./enchant";
import { groundHeight } from "./ground";
import { seededRandom } from "./noise";
import { distanceBetween, QUARRY, type Spot } from "./places";

const CLUSTERS = 9;
const STRENGTH = 2;
const REGROW_SECONDS = 22;

interface Cluster extends Spot {
  mesh: Mesh;
  strength: number;
  regrow: number;
  shake: number;
}

function createCrystals(seed: number) {
  const random = seededRandom(seed);
  const shards = Array.from({ length: 6 }, (_, i) => {
    const height = 0.6 + random() * 1.0 - i * 0.07;
    const radius = 0.13 + random() * 0.09;
    const shaft = new CylinderGeometry(radius, radius * 0.8, height, 6).translate(0, height / 2, 0);
    const tip = new ConeGeometry(radius, radius * 1.9, 6).translate(0, height + radius * 0.95, 0);
    const shard = mergeGeometries([shaft, tip]).toNonIndexed();
    const lean = 0.18 + random() * 0.42;
    shard.rotateX(i === 0 ? 0.05 : lean).rotateY((i / 6) * Math.PI * 2 + random());
    shard.computeVertexNormals();
    return shard;
  });
  return mergeGeometries(shards);
}

export class Songstone {
  readonly group = new Group();
  private readonly clusters: Cluster[];

  constructor() {
    const material = enchant(new MeshLambertMaterial({ color: "#1fa99b" }), {
      surface: "diffuseColor.rgb *= 0.75 + valueNoise(vWorld.xy * 9.0 + vWorld.z * 7.0) * 0.5;",
      light: /* glsl */ `
        vec3 worldNormal = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
        float edge = pow(1.0 - max(dot(normalize(cameraPosition - vWorld), worldNormal), 0.0), 2.0);
        outgoingLight += vec3(0.08, 0.75, 0.68) * (edge * 0.7 + 0.12 + 0.08 * sin(uTime * 2.0 + vWorld.x));
      `,
    });
    this.clusters = Array.from({ length: CLUSTERS }, (_, i) => {
      const angle = (i / CLUSTERS) * Math.PI * 2 + 0.3;
      const distance = QUARRY.radius * (i % 2 ? 0.42 : 0.72);
      const spot = {
        x: QUARRY.x + Math.cos(angle) * distance,
        z: QUARRY.z + Math.sin(angle) * distance,
      };
      const mesh = new Mesh(createCrystals(i + 5), material);
      mesh.position.set(spot.x, groundHeight(spot.x, spot.z) - 0.08, spot.z);
      mesh.castShadow = true;
      this.group.add(mesh);
      return { ...spot, mesh, strength: STRENGTH, regrow: 0, shake: 0 };
    });
  }

  /** Returns where songstone broke off. */
  strike(from: Spot, reach: number): { touched: Spot[]; broken: Spot[] } {
    const touched = this.clusters.filter(
      (cluster) => cluster.regrow <= 0 && distanceBetween(cluster, from) < reach + 0.7,
    );
    for (const cluster of touched) {
      cluster.strength--;
      cluster.shake = 1;
      if (cluster.strength <= 0) cluster.regrow = REGROW_SECONDS;
    }
    return { touched, broken: touched.filter((cluster) => cluster.strength <= 0) };
  }

  update(delta: number): void {
    for (const cluster of this.clusters) {
      cluster.shake = Math.max(0, cluster.shake - delta * 5);
      if (cluster.regrow > 0) {
        cluster.regrow -= delta;
        if (cluster.regrow <= 0) cluster.strength = STRENGTH;
      }
      const grown = cluster.regrow <= 0 ? 1 : Math.max(0.12, 1 - cluster.regrow / 3);
      cluster.mesh.scale.setScalar(
        grown * (1 + Math.sin(cluster.shake * 20) * 0.05 * cluster.shake),
      );
    }
  }
}
