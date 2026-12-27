import { type BufferGeometry, type Material, Mesh, type Object3D } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

function join(meshes: readonly Mesh[], root?: Object3D): BufferGeometry {
  const isIndexed = meshes.every(({ geometry }) => geometry.index);
  const parts = meshes.map((mesh) => {
    const part =
      isIndexed || !mesh.geometry.index ? mesh.geometry.clone() : mesh.geometry.toNonIndexed();
    for (const name of Object.keys(part.attributes))
      if (name !== "position" && name !== "normal") part.deleteAttribute(name);
    if (root) return part.applyMatrix4(mesh.matrixWorld);
    mesh.updateMatrix();
    return part.applyMatrix4(mesh.matrix);
  });
  return mergeGeometries(parts);
}

/** Joins pieces that hang from the same joint and share a material, so each costs one draw. */
export function mergeParts(root: Object3D, keep: ReadonlySet<Object3D>): void {
  const joints: Object3D[] = [];
  root.traverse((part) => joints.push(part));
  for (const joint of joints) {
    const groups = new Map<Material, Mesh[]>();
    for (const part of joint.children) {
      if (!(part instanceof Mesh) || keep.has(part) || part.children.length > 0) continue;
      groups.set(part.material, [...(groups.get(part.material) ?? []), part]);
    }
    for (const [material, meshes] of groups) {
      if (meshes.length < 2) continue;
      const merged = new Mesh(join(meshes), material);
      merged.castShadow = true;
      merged.receiveShadow = true;
      joint.remove(...meshes);
      joint.add(merged);
    }
  }
}

/** Freezes everything visible under `root` in its current pose, as one mesh. */
export function freeze(root: Object3D, material: Material): Mesh {
  root.updateMatrixWorld(true);
  const meshes: Mesh[] = [];
  root.traverseVisible((part) => {
    if (part instanceof Mesh) meshes.push(part);
  });
  const statue = new Mesh(join(meshes, root), material);
  statue.castShadow = true;
  statue.receiveShadow = true;
  return statue;
}
