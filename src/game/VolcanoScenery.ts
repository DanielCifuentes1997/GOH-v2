import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { coastDistance, ellipseNorm, LAVA_SURFACE_ABOVE_BED, lavaDistance, lavaRiverSurface, shapeTerrainHeight, type Ellipse, type WorldShape } from './maps/worldShape';
import type { Vec2 } from './types';

// Aspecto del Cráter: lava animada, riscos de la caldera, humo, brasas, árboles quemados y color del suelo.

const LAVA_VERTEX = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  varying vec2 vLavaPos;
  varying float vAcross;
  varying float vCamDist;
  varying float vFade;
  #ifdef FLOW
    attribute vec3 flow;
  #endif
  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    #ifdef FLOW
      vLavaPos = vec2(flow.x * 9.0, flow.y);
      vAcross = abs(flow.x);
      vFade = flow.z;
    #else
      vLavaPos = worldPosition.xz;
      vAcross = 0.0;
      vFade = 1.0;
    #endif
    vec4 mvPosition = viewMatrix * worldPosition;
    vCamDist = -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const LAVA_FRAGMENT = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  uniform float time;
  uniform float speed;
  uniform float scale;
  uniform vec3 crust;
  uniform vec3 hot;
  uniform vec3 core;
  varying vec2 vLavaPos;
  varying float vAcross;
  varying float vCamDist;
  varying float vFade;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 345.45));
    p += dot(p, p + 34.345);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  void main() {
    vec2 p = vLavaPos * scale;
    #ifdef FLOW
      p.y -= time * speed;
    #else
      p += vec2(time * speed * 0.35, time * speed * 0.2);
    #endif
    // Grietas incandescentes entre placas de costra.
    float warp = noise(p * 0.55 + time * 0.03);
    float a = noise(p + warp * 1.7);
    float b = noise(p * 2.3 - warp * 2.1 + 11.0);
    float crack = 1.0 - abs(2.0 * (a * 0.7 + b * 0.3) - 1.0);
    float heat = smoothstep(0.66, 0.97, crack);
    heat = max(heat, smoothstep(0.55, 0.85, warp) * 0.55);
    // La corriente es más caliente en el centro y se enfría en las orillas.
    #ifdef FLOW
      heat = clamp(heat + 0.38 * (1.0 - smoothstep(0.1, 0.8, vAcross)), 0.0, 1.0);
      heat *= 1.0 - 0.75 * smoothstep(0.72, 1.0, vAcross);
    #endif
    // De lejos el detalle se promedia para que no titile.
    float broad = noise(p * 0.16 + 3.0) * 0.6 + noise(p * 0.37 - 5.0) * 0.4;
    heat = mix(heat, 0.05 + 0.42 * smoothstep(0.25, 0.8, broad), smoothstep(140.0, 480.0, vCamDist));
    heat *= 0.92 + 0.08 * sin(time * 0.9 + warp * 6.0);
    vec3 col = mix(crust, hot, smoothstep(0.0, 0.62, heat));
    col = mix(col, core, smoothstep(0.62, 1.0, heat));
    gl_FragColor = vec4(col, vFade);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

// Reloj compartido por todas las lavas del mapa.
export interface LavaClock {
  value: number;
}

export function createLavaMaterial(clock: LavaClock, options: { flow?: boolean; scale?: number; speed?: number } = {}): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: LAVA_VERTEX,
    fragmentShader: LAVA_FRAGMENT,
    fog: true,
    transparent: options.flow ?? false,
    defines: options.flow ? { FLOW: '' } : {},
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        speed: { value: options.speed ?? 0.3 },
        scale: { value: options.scale ?? 0.11 },
        crust: { value: new THREE.Color(0x2a0f0a) },
        hot: { value: new THREE.Color(0xff4a0d) },
        core: { value: new THREE.Color(0xffa22e).multiplyScalar(1.15) },
      },
    ]),
  });
  mat.uniforms.time = clock;
  return mat;
}

export function buildLavaBodies(shape: WorldShape, clock: LavaClock): THREE.Group {
  const group = new THREE.Group();
  const riverMat = createLavaMaterial(clock, { flow: true, scale: 0.2, speed: 0.9 });
  for (const river of shape.lavaRivers ?? []) {
    const line = lavaRiverSurface(shape, river);
    // Un poco más ancha que el cauce: los bordes quedan bajo la orilla.
    const half = river.width / 2 + 1.5;
    const positions: number[] = [];
    const flow: number[] = [];
    const indices: number[] = [];
    line.forEach((p, i) => {
      const prev = line[Math.max(0, i - 1)];
      const next = line[Math.min(line.length - 1, i + 1)];
      const len = Math.hypot(next.x - prev.x, next.z - prev.z) || 1;
      const nx = -(next.z - prev.z) / len;
      const nz = (next.x - prev.x) / len;
      // En la orilla se funde con el mar de lava.
      const fade = THREE.MathUtils.smoothstep(coastDistance(shape, p.x, p.z), -5, 9);
      for (const side of [1, 0, -1]) {
        positions.push(p.x + nx * half * side, p.y, p.z + nz * half * side);
        flow.push(side, p.along, fade);
      }
      if (i === 0) return;
      const o = (i - 1) * 3;
      for (const k of [0, 1]) indices.push(o + k, o + k + 3, o + k + 1, o + k + 1, o + k + 3, o + k + 4);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 3));
    geo.setIndex(indices);
    group.add(new THREE.Mesh(geo, riverMat));
  }
  const lake = shape.volcano?.lavaLake;
  if (lake) {
    const geo = new THREE.CircleGeometry(lake.radius + 2.5, 32);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, createLavaMaterial(clock, { scale: 0.24, speed: 0.5 }));
    mesh.position.set(lake.x, shapeTerrainHeight(shape, lake.x, lake.z) + LAVA_SURFACE_ABOVE_BED + 0.1, lake.z);
    group.add(mesh);
  }
  return group;
}

export interface RimCrag {
  x: number;
  z: number;
  radius: number;
  height: number;
  yaw: number;
}

// Riscos en la cresta: dejan libres los caminos, los ríos y el saliente, y paso entre uno y otro.
export function calderaRimCrags(shape: WorldShape, routeDistance: (x: number, z: number) => number, launch?: Vec2): RimCrag[] {
  const v = shape.volcano;
  if (!v) return [];
  const crags: RimCrag[] = [];
  for (let i = 0; i < 40; i++) {
    const k = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
    const j = Math.abs(Math.sin(i * 78.233) * 12345.678) % 1;
    const a = ((i + k * 0.5) / 40) * Math.PI * 2;
    const r = v.rimRadius - 1 + j * 5;
    const x = v.x + Math.sin(a) * r;
    const z = v.z + Math.cos(a) * r;
    const radius = 2.1 + k * 1.5;
    if (routeDistance(x, z) < radius + 6) continue;
    if (lavaDistance(shape, x, z) < radius + 1) continue;
    if (launch && Math.hypot(x - launch.x, z - launch.z) < 24) continue;
    if (crags.some((c) => Math.hypot(c.x - x, c.z - z) < c.radius + radius + 2.4)) continue;
    crags.push({ x, z, radius, height: 5 + j * 6, yaw: a });
  }
  return crags;
}

export function buildRimCrags(shape: WorldShape, crags: RimCrag[]): THREE.InstancedMesh {
  const main = new THREE.ConeGeometry(1, 1, 5, 2);
  // Picos torcidos en vez de conos perfectos.
  const pos = main.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) + 0.5;
    pos.setX(i, pos.getX(i) + y * y * 0.42);
    pos.setZ(i, pos.getZ(i) * (1 + 0.25 * Math.sin(y * 7)));
  }
  main.translate(0, 0.5, 0);
  const shoulder = new THREE.ConeGeometry(0.62, 0.6, 5);
  shoulder.translate(-0.72, 0.28, 0.35);
  const geo = mergeGeometries([main, shoulder]);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
  const mesh = new THREE.InstancedMesh(geo, mat, crags.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  crags.forEach((c, i) => {
    dummy.position.set(c.x, shapeTerrainHeight(shape, c.x, c.z) - 0.9, c.z);
    dummy.rotation.set(0, c.yaw - Math.PI / 2, 0);
    dummy.scale.set(c.radius, c.height + 0.9, c.radius);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, color.setHex(0x3a2f30).offsetHSL(0, 0, ((i % 5) - 2) * 0.012));
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

export interface BurntTree {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
}

// Tronco carbonizado con ramas peladas.
export function buildBurntTrees(trees: BurntTree[]): THREE.InstancedMesh {
  const parts: THREE.BufferGeometry[] = [];
  const trunk = new THREE.CylinderGeometry(0.08, 0.36, 4.6, 5);
  trunk.translate(0, 2.3, 0);
  parts.push(trunk);
  const branches: Array<[number, number, number, number]> = [
    [1.9, 0.4, 0.95, 1.5],
    [2.6, 2.6, 0.85, 1.3],
    [3.2, 4.4, 0.75, 1.1],
    [3.7, 1.4, 0.6, 0.8],
  ];
  for (const [h, yaw, tilt, len] of branches) {
    const g = new THREE.CylinderGeometry(0.03, 0.11, len, 4);
    g.translate(0, len / 2, 0);
    g.rotateZ(-tilt);
    g.rotateY(yaw);
    g.translate(0, h, 0);
    parts.push(g);
  }
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
  const mesh = new THREE.InstancedMesh(mergeGeometries(parts), mat, trees.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  trees.forEach((t, i) => {
    dummy.position.set(t.x, t.y - 0.1, t.z);
    dummy.rotation.set(Math.sin(i * 1.7) * 0.09, t.rotY, Math.cos(i * 2.3) * 0.09);
    dummy.scale.setScalar(t.scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, color.setHex(i % 4 === 0 ? 0x4a3731 : 0x231c1d));
  });
  mesh.castShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

// Humo de la caldera y brasas que suben del lago de lava.
export class VolcanoPlume {
  public readonly group = new THREE.Group();
  private puffs: THREE.InstancedMesh;
  private embers: THREE.Points;
  private emberSeeds: Array<{ a: number; r: number; s: number; o: number }> = [];
  private dummy = new THREE.Object3D();
  private static readonly PUFFS = 16;
  private static readonly EMBERS = 70;

  constructor(shape: WorldShape) {
    const lake = shape.volcano!.lavaLake;
    this.group.position.set(lake.x, shapeTerrainHeight(shape, lake.x, lake.z) + 1, lake.z);
    const puffMat = new THREE.MeshStandardMaterial({
      color: 0x3b3033,
      emissive: 0x4a1a0c,
      emissiveIntensity: 0.5,
      roughness: 1,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      flatShading: true,
    });
    this.puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), puffMat, VolcanoPlume.PUFFS);
    this.puffs.frustumCulled = false;
    this.group.add(this.puffs);

    const positions = new Float32Array(VolcanoPlume.EMBERS * 3);
    for (let i = 0; i < VolcanoPlume.EMBERS; i++) {
      const k = Math.abs(Math.sin(i * 91.17) * 7919.31) % 1;
      const j = Math.abs(Math.sin(i * 33.71) * 5237.77) % 1;
      this.emberSeeds.push({ a: k * Math.PI * 2, r: 2 + j * 22, s: 0.05 + k * 0.07, o: j });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.embers = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xffa040, size: 0.55, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }),
    );
    this.embers.frustumCulled = false;
    this.group.add(this.embers);
    this.update(0);
  }

  public update(elapsed: number): void {
    for (let i = 0; i < VolcanoPlume.PUFFS; i++) {
      const t = (elapsed * 0.022 + i / VolcanoPlume.PUFFS) % 1;
      const size = (2.5 + t * 15) * Math.min(1, t * 6) * Math.min(1, (1 - t) * 3.5);
      // El viento se lleva el humo hacia el noreste, lejos del camino al castillo.
      this.dummy.position.set(t * t * 38 + Math.sin(i * 2.4) * (2 + t * 7), 3 + t * 74, -t * t * 24 + Math.cos(i * 1.9) * (2 + t * 6));
      this.dummy.rotation.set(i, i * 1.3 + elapsed * 0.05, 0);
      this.dummy.scale.setScalar(Math.max(0.001, size));
      this.dummy.updateMatrix();
      this.puffs.setMatrixAt(i, this.dummy.matrix);
    }
    this.puffs.instanceMatrix.needsUpdate = true;
    const pos = this.embers.geometry.attributes.position as THREE.BufferAttribute;
    this.emberSeeds.forEach((e, i) => {
      const t = (elapsed * e.s + e.o) % 1;
      const a = e.a + elapsed * 0.15;
      pos.setXYZ(i, Math.cos(a) * e.r * (0.4 + t) + t * 6, t * 30, Math.sin(a) * e.r * (0.4 + t));
    });
    pos.needsUpdate = true;
  }
}

const GROUND = {
  ash: new THREE.Color(0x857d78),
  ashDark: new THREE.Color(0x5d5654),
  field: new THREE.Color(0x6d5c51),
  forest: new THREE.Color(0x231b1b),
  village: new THREE.Color(0x5e4c42),
  far: new THREE.Color(0x33222a),
  rock: new THREE.Color(0x2b2427),
  rockLight: new THREE.Color(0x574540),
  floor: new THREE.Color(0x1f191b),
  scorched: new THREE.Color(0x3a140b),
  ember: new THREE.Color(0xc8420f),
};

// Color del suelo del Cráter sobre el tono base; cada región se funde con la vecina con un borde irregular.
export function tintCraterGround(shape: WorldShape, x: number, z: number, farRadius: number, color: THREE.Color): void {
  const v = shape.volcano;
  if (!v) return;
  const step = THREE.MathUtils.smoothstep;
  const wobble = Math.sin(x * 0.13 + z * 0.05) * 0.05 + Math.sin(z * 0.17 - x * 0.07) * 0.05;
  const inside = (e: Ellipse) => 1 - step(ellipseNorm(e, x, z) + wobble, 0.78, 1.12);
  const r = Math.hypot(x, z);
  const patch = 0.5 + 0.5 * Math.sin(x * 0.075 + Math.sin(z * 0.06) * 1.6) * Math.cos(z * 0.083);

  color.lerp(GROUND.far, 0.65 * step(r, farRadius - 90, farRadius + 40));
  color.lerp(GROUND.forest, 0.7 * inside(shape.forest));
  for (const f of shape.ashFields ?? []) {
    const k = inside(f);
    color.lerp(GROUND.ashDark, 0.75 * k).lerp(GROUND.ash, 0.7 * step(patch, 0.3, 0.85) * k);
  }
  color.lerp(GROUND.field, 0.72 * inside(shape.battlefield));
  color.lerp(GROUND.village, 0.6 * (1 - step(r + wobble * 60, 28, 46)));

  const rv = Math.hypot(x - v.x, z - v.z);
  const cone = 1 - step(rv + wobble * 80, v.baseRadius - 22, v.baseRadius + 8);
  if (cone > 0) {
    // Vetas que bajan por la ladera.
    const a = Math.atan2(x - v.x, z - v.z);
    const streak = 0.5 + 0.5 * Math.sin(a * 23 + Math.sin(rv * 0.09) * 1.8);
    color.lerp(GROUND.rock, 0.86 * cone).lerp(GROUND.rockLight, 0.5 * streak * streak * cone);
    color.lerp(GROUND.floor, 0.8 * (1 - step(rv, v.floorRadius - 4, v.rimRadius)));
  }
  const lava = lavaDistance(shape, x, z);
  if (lava < 9) {
    color.lerp(GROUND.scorched, 0.9 * (1 - step(lava, 1, 9)));
    color.lerp(GROUND.ember, 0.75 * (1 - step(lava, -1.5, 2.5)));
  }
}
