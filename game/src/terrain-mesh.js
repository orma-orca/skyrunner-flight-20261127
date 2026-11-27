// Turns the height field into things three.js can draw: the land mesh coloured by height and
// slope, the sea, and a few thousand low-poly trees standing on the grass.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './config.js';
import { createRandom } from './random.js';
import { fractalNoise, groundNormal, heightAt, RUNWAYS, runwayFrame } from './terrain.js';

const COLOR_SEABED = new THREE.Color(0x2b8fa3);
const COLOR_SHALLOW = new THREE.Color(0x58c3b8);
const COLOR_SAND = new THREE.Color(0xe4d49a);
const COLOR_GRASS_LOW = new THREE.Color(0x6aa646);
const COLOR_GRASS_HIGH = new THREE.Color(0x3f7d3a);
const COLOR_FOREST = new THREE.Color(0x2f6a35);
const COLOR_ROCK = new THREE.Color(0x8b8478);
const COLOR_ROCK_DARK = new THREE.Color(0x5f5a55);
const COLOR_SNOW = new THREE.Color(0xf2f5f7);

/** The colour of the ground at a point: sand on the shore, grass, forest, bare rock, snow on top. */
function groundColor(x, z, height, slope, out) {
  const grain = fractalNoise(x * 0.02, z * 0.02, 3);
  if (height < -1) {
    return out.copy(COLOR_SEABED).lerp(COLOR_SHALLOW, Math.min(1, (height + 12) / 11));
  }
  if (height < 5) return out.copy(COLOR_SAND).multiplyScalar(0.92 + grain * 0.14);
  const green = Math.min(1, Math.max(0, (height - 10) / 150));
  out.copy(COLOR_GRASS_LOW).lerp(COLOR_GRASS_HIGH, green);
  out.lerp(COLOR_FOREST, Math.min(1, Math.max(0, (fractalNoise(x * 0.006 + 9, z * 0.006, 3) - 0.5) * 3.2)));
  const rockness = Math.min(1, Math.max(0, (slope - 0.38) * 3.4 + (height - 230) / 160));
  out.lerp(grain > 0.5 ? COLOR_ROCK : COLOR_ROCK_DARK, rockness);
  if (height > 330) out.lerp(COLOR_SNOW, Math.min(1, (height - 330) / 60) * (1 - Math.min(1, slope * 0.7)));
  return out.multiplyScalar(0.9 + grain * 0.2);
}

export function createTerrainMesh() {
  const cells = WORLD.cells;
  const size = WORLD.half * 2;
  const stride = cells + 1;
  const positions = new Float32Array(stride * stride * 3);
  const colors = new Float32Array(stride * stride * 3);
  const color = new THREE.Color();
  const normal = { x: 0, y: 1, z: 0 };
  for (let j = 0; j <= cells; j += 1) {
    for (let i = 0; i <= cells; i += 1) {
      const x = -WORLD.half + (i / cells) * size;
      const z = -WORLD.half + (j / cells) * size;
      const height = heightAt(x, z);
      const index = (j * stride + i) * 3;
      positions[index] = x;
      positions[index + 1] = height;
      positions[index + 2] = z;
      groundNormal(x, z, normal);
      groundColor(x, z, height, 1 - normal.y, color);
      colors[index] = color.r;
      colors[index + 1] = color.g;
      colors[index + 2] = color.b;
    }
  }
  const indices = new Uint32Array(cells * cells * 6);
  let cursor = 0;
  for (let j = 0; j < cells; j += 1) {
    for (let i = 0; i < cells; i += 1) {
      const a = j * stride + i;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices[cursor++] = a;
      indices[cursor++] = c;
      indices[cursor++] = b;
      indices[cursor++] = b;
      indices[cursor++] = c;
      indices[cursor++] = d;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'land';
  return mesh;
}

export function createSea() {
  const geometry = new THREE.PlaneGeometry(40000, 40000, 1, 1);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshPhongMaterial({
    color: 0x1b78b0,
    specular: 0x9fd8ff,
    shininess: 70,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'sea';
  mesh.renderOrder = 1;
  return mesh;
}

/** True when a point is within `margin` metres of any runway's paved strip. */
export function nearRunway(x, z, margin) {
  for (let index = 0; index < RUNWAYS.length; index += 1) {
    const runway = RUNWAYS[index];
    const frame = runwayFrame(runway, x, z);
    if (Math.abs(frame.u) < runway.length / 2 + margin && Math.abs(frame.v) < runway.width / 2 + margin) return true;
  }
  return false;
}

/** One geometry from a trunk and a crown, each with its own vertex colour (the tint multiplies on top). */
function mergeTreeParts(trunk, crown) {
  const parts = [
    { geometry: trunk, color: new THREE.Color(0x6b4a2b) },
    { geometry: crown, color: new THREE.Color(0xffffff) },
  ];
  let vertexTotal = 0;
  let indexTotal = 0;
  for (const part of parts) {
    vertexTotal += part.geometry.attributes.position.count;
    indexTotal += part.geometry.index.count;
  }
  const positions = new Float32Array(vertexTotal * 3);
  const colors = new Float32Array(vertexTotal * 3);
  const indices = new Uint16Array(indexTotal);
  let vertexOffset = 0;
  let indexOffset = 0;
  for (const part of parts) {
    const source = part.geometry.attributes.position;
    positions.set(source.array, vertexOffset * 3);
    for (let index = 0; index < source.count; index += 1) {
      colors[(vertexOffset + index) * 3] = part.color.r;
      colors[(vertexOffset + index) * 3 + 1] = part.color.g;
      colors[(vertexOffset + index) * 3 + 2] = part.color.b;
    }
    for (let index = 0; index < part.geometry.index.count; index += 1) {
      indices[indexOffset + index] = part.geometry.index.array[index] + vertexOffset;
    }
    vertexOffset += source.count;
    indexOffset += part.geometry.index.count;
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  merged.computeVertexNormals();
  return merged;
}

/** Cone trees on grass: dense on the low slopes, none near a runway, none on rock or sand. */
export function createTrees(count) {
  const random = createRandom(7);
  const trunk = new THREE.CylinderGeometry(0.5, 0.7, 4, 5);
  trunk.translate(0, 2, 0);
  const crown = new THREE.ConeGeometry(4.2, 14, 6);
  crown.translate(0, 11, 0);
  const geometry = mergeTreeParts(trunk, crown);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const tint = new THREE.Color();
  const normal = { x: 0, y: 1, z: 0 };
  let placed = 0;
  let attempts = 0;
  while (placed < count && attempts < count * 40) {
    attempts += 1;
    const x = (random() * 2 - 1) * (WORLD.half - 100);
    const z = (random() * 2 - 1) * (WORLD.half - 100);
    const height = heightAt(x, z);
    if (height < 8 || height > 210) continue;
    groundNormal(x, z, normal);
    if (normal.y < 0.88) continue;
    if (fractalNoise(x * 0.006 + 9, z * 0.006, 3) < 0.42 && random() < 0.8) continue;
    if (nearRunway(x, z, 120)) continue;
    const grow = 0.7 + random() * 0.9;
    position.set(x, height - 0.3, z);
    quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, random() * Math.PI * 2);
    scale.set(grow, grow * (0.85 + random() * 0.5), grow);
    matrix.compose(position, quaternion, scale);
    mesh.setMatrixAt(placed, matrix);
    tint.setHSL(0.3 + random() * 0.05, 0.45, 0.3 + random() * 0.12);
    mesh.setColorAt(placed, tint);
    placed += 1;
  }
  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.name = 'trees';
  return mesh;
}
