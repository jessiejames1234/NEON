// ============================================================================
// NEON OUTPOST — Static Geometry Batcher (Zero Visual Degradation)
// Merges static meshes that share identical material + vertex attribute layout
// into single draw-call BufferGeometries, preserving exact world transforms,
// normals, UVs, vertex colors, and triangle winding (even under negative scale).
// ============================================================================

import * as THREE from "three";

const _invRoot = new THREE.Matrix4();
const _relMatrix = new THREE.Matrix4();
const _normalMatrix = new THREE.Matrix3();
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();

/**
 * Merges static eligible THREE.Mesh instances inside `rootGroup` grouped by
 * (material, hasUv, hasColor, bucketTag).
 *
 * @param {THREE.Object3D} rootGroup
 * @param {object} options
 * @param {Set<THREE.Object3D>} [options.skipRoots] - Subtrees to never merge or traverse into
 * @param {function(THREE.Mesh): boolean} [options.shouldSkip] - Optional predicate returning true to skip a mesh
 * @param {function(THREE.Mesh): string} [options.getBucketTag] - Optional extra bucket separator (e.g. "shootable" vs "deco")
 * @param {function(THREE.Mesh, string, THREE.Mesh[]): void} [options.onMerged] - Callback receiving (mergedMesh, bucketTag, sourceMeshes)
 * @param {Set<THREE.BufferGeometry>} [options.sharedGeometries] - Geometries that must NOT be disposed when sources are removed
 */
export function batchStaticGroup(rootGroup, {
  skipRoots = null,
  shouldSkip = null,
  getBucketTag = null,
  onMerged = null,
  sharedGeometries = null,
} = {}) {
  if (!rootGroup) return { mergedBuckets: 0, beforeCount: 0, afterCount: 0 };

  rootGroup.updateMatrixWorld(true);
  _invRoot.copy(rootGroup.matrixWorld).invert();

  const buckets = new Map();
  let beforeCount = 0;

  const collect = (obj) => {
    if (skipRoots && skipRoots.has(obj)) return;
    if (obj !== rootGroup && !obj.visible) return;

    if (
      obj.isMesh &&
      !obj.isSkinnedMesh &&
      !obj.isInstancedMesh &&
      obj.geometry &&
      obj.material &&
      !Array.isArray(obj.material) &&
      (!shouldSkip || !shouldSkip(obj))
    ) {
      const geo = obj.geometry;
      const posAttr = geo.attributes?.position;
      if (posAttr && posAttr.count > 0) {
        const hasUv = Boolean(geo.attributes?.uv);
        const hasColor = Boolean(geo.attributes?.color);
        const tag = getBucketTag ? String(getBucketTag(obj) || "") : "";
        let matMap = buckets.get(obj.material);
        if (!matMap) {
          matMap = new Map();
          buckets.set(obj.material, matMap);
        }
        const layoutKey = `${hasUv ? 1 : 0}:${hasColor ? 1 : 0}:${tag}`;
        let list = matMap.get(layoutKey);
        if (!list) {
          list = { material: obj.material, hasUv, hasColor, tag, meshes: [] };
          matMap.set(layoutKey, list);
        }
        list.meshes.push(obj);
        beforeCount += 1;
      }
      // Still traverse children in case a static mesh has attached children (unlikely, handled safely)
    }

    const children = obj.children;
    for (let i = 0; i < children.length; i += 1) {
      collect(children[i]);
    }
  };

  collect(rootGroup);

  let mergedBuckets = 0;
  let removedCount = 0;

  for (const matMap of buckets.values()) {
    for (const bucket of matMap.values()) {
      const { material, hasUv, hasColor, tag, meshes } = bucket;
      if (meshes.length < 2) continue;

      // Skip any mesh that itself contains unmerged children so we don't detach them
      const safeMeshes = meshes.filter((m) => m.children.length === 0);
      if (safeMeshes.length < 2) continue;

      // Pass 1: count total triangle vertices (converting indexed -> non-indexed cleanly)
      let totalVerts = 0;
      for (let i = 0; i < safeMeshes.length; i += 1) {
        const geo = safeMeshes[i].geometry;
        const idx = geo.index;
        totalVerts += idx ? idx.count : geo.attributes.position.count;
      }
      if (totalVerts <= 0) continue;

      const positions = new Float32Array(totalVerts * 3);
      const normals = new Float32Array(totalVerts * 3);
      const uvs = hasUv ? new Float32Array(totalVerts * 2) : null;
      const colors = hasColor ? new Float32Array(totalVerts * 3) : null;

      let vOffset = 0;
      for (let mIdx = 0; mIdx < safeMeshes.length; mIdx += 1) {
        const mesh = safeMeshes[mIdx];
        const geo = mesh.geometry;
        if (!geo.attributes.normal) geo.computeVertexNormals();
        const posAttr = geo.attributes.position;
        const normAttr = geo.attributes.normal;
        const uvAttr = hasUv ? geo.attributes.uv : null;
        const colAttr = hasColor ? geo.attributes.color : null;
        const idx = geo.index;
        const count = idx ? idx.count : posAttr.count;

        _relMatrix.multiplyMatrices(_invRoot, mesh.matrixWorld);
        _normalMatrix.getNormalMatrix(_relMatrix);
        const flipWinding = _relMatrix.determinant() < 0;

        for (let t = 0; t < count; t += 3) {
          const i0 = idx ? idx.getX(t) : t;
          const i1 = idx ? idx.getX(t + (flipWinding ? 2 : 1)) : (t + (flipWinding ? 2 : 1));
          const i2 = idx ? idx.getX(t + (flipWinding ? 1 : 2)) : (t + (flipWinding ? 1 : 2));
          const tri = [i0, i1, i2];
          for (let k = 0; k < 3; k += 1) {
            const vi = tri[k];
            const out3 = vOffset * 3;
            _v.fromBufferAttribute(posAttr, vi).applyMatrix4(_relMatrix);
            positions[out3] = _v.x;
            positions[out3 + 1] = _v.y;
            positions[out3 + 2] = _v.z;

            if (normAttr) {
              _n.fromBufferAttribute(normAttr, vi).applyMatrix3(_normalMatrix).normalize();
              normals[out3] = _n.x;
              normals[out3 + 1] = _n.y;
              normals[out3 + 2] = _n.z;
            } else {
              normals[out3] = 0;
              normals[out3 + 1] = 1;
              normals[out3 + 2] = 0;
            }

            if (uvs && uvAttr) {
              const out2 = vOffset * 2;
              uvs[out2] = uvAttr.getX(vi);
              uvs[out2 + 1] = uvAttr.getY(vi);
            }

            if (colors && colAttr) {
              colors[out3] = colAttr.getX(vi);
              colors[out3 + 1] = colAttr.getY(vi);
              colors[out3 + 2] = colAttr.getZ(vi);
            }
            vOffset += 1;
          }
        }
      }

      const mergedGeo = new THREE.BufferGeometry();
      mergedGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      mergedGeo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
      if (uvs) mergedGeo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
      if (colors) mergedGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      mergedGeo.computeBoundingBox();
      mergedGeo.computeBoundingSphere();

      const mergedMesh = new THREE.Mesh(mergedGeo, material);
      mergedMesh.name = `batched-${tag || "static"}`;
      rootGroup.add(mergedMesh);

      for (let i = 0; i < safeMeshes.length; i += 1) {
        const src = safeMeshes[i];
        src.parent?.remove(src);
        if (src.geometry && (!sharedGeometries || !sharedGeometries.has(src.geometry))) {
          src.geometry.dispose();
        }
      }

      if (onMerged) onMerged(mergedMesh, tag, safeMeshes);
      mergedBuckets += 1;
      removedCount += safeMeshes.length - 1;
    }
  }

  return { mergedBuckets, beforeCount, afterCount: beforeCount - removedCount };
}
