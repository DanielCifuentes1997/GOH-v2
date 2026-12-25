import * as THREE from 'three';
import { caveBounds, caveDepth, caveWallSpots } from './maps/caveSystem';
import { getSurfaceBumpTexture } from './ProceduralModels';
import type { CaveSystemLayout, CaveTunnel, Vec2 } from './types';
import { createLavaMaterial, type LavaClock } from './VolcanoScenery';

const THEMES = {
  cenote: { floor: 0x5b5850, wall: 0x57534e, wallDark: 0x3a3733, chamberLight: 0xfff1c4 },
  crypt: { floor: 0x4a4334, wall: 0x3f3a2e, wallDark: 0x2a261e, chamberLight: 0xffb35c },
  limestone: { floor: 0x6b675f, wall: 0x6b665c, wallDark: 0x47433c, chamberLight: 0xbfe3ff },
  seacave: { floor: 0x5d6670, wall: 0x4f5964, wallDark: 0x323a44, chamberLight: 0xcfeaff },
  crevasse: { floor: 0x9fb8cc, wall: 0x7fa6c4, wallDark: 0x4d7394, chamberLight: 0x9fdcff },
  glacier: { floor: 0xa9c4d8, wall: 0x8cb6d6, wallDark: 0x5584ab, chamberLight: 0xb8e6ff },
  mine: { floor: 0x4a4440, wall: 0x4d4741, wallDark: 0x2e2a27, chamberLight: 0xffa94d },
  sulfur: { floor: 0x6b6340, wall: 0x5c5536, wallDark: 0x3b3622, chamberLight: 0xfde047 },
  lavatube: { floor: 0x6e5c54, wall: 0x54453f, wallDark: 0x332a27, chamberLight: 0xff7a3d },
  magma: { floor: 0x75503f, wall: 0x5c3b32, wallDark: 0x38231d, chamberLight: 0xff5a1f },
} as const;

// Cuevas con lava: usan la lava animada del Cráter y luces más fuertes, porque la roca es oscura.
const LAVA_THEMES: ReadonlyArray<CaveSystemLayout['theme']> = ['lavatube', 'magma'];

// Líquido de las pozas y del río: agua o aguas de azufre.
const LIQUIDS: Partial<Record<CaveSystemLayout['theme'], { color: number; emissive: number; intensity: number; opacity: number }>> = {
  sulfur: { color: 0xb5a332, emissive: 0x5c5208, intensity: 0.6, opacity: 0.85 },
};

const ICE_THEMES: ReadonlyArray<CaveSystemLayout['theme']> = ['seacave', 'crevasse', 'glacier'];

function mat(color: number, roughness = 0.9, metalness = 0.05, emissive = 0x000000, emissiveIntensity = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true, emissive, emissiveIntensity });
}

// Pseudoazar fijo por posición, para que la cueva salga igual cada vez.
function hash(x: number, z: number): number {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

// Piso: cuadros de 2 m donde la cueva es caminable (y un poco más, para que quede bajo las rocas).
function buildFloor(sys: CaveSystemLayout, color: number): THREE.Mesh {
  const b = caveBounds(sys, 4);
  const cell = 2;
  const positions: number[] = [];
  const colors: number[] = [];
  const base = new THREE.Color(color);
  const tint = new THREE.Color();
  for (let x = b.minX; x < b.maxX; x += cell) {
    for (let z = b.minZ; z < b.maxZ; z += cell) {
      if (caveDepth(sys, x + cell / 2, z + cell / 2) < -4) continue;
      const quad = [
        [x, z],
        [x, z + cell],
        [x + cell, z],
        [x + cell, z],
        [x, z + cell],
        [x + cell, z + cell],
      ];
      for (const [qx, qz] of quad) {
        positions.push(qx, -0.02, qz);
        tint.copy(base).offsetHSL(0, 0, (hash(qx, qz) - 0.5) * 0.06);
        colors.push(tint.r, tint.g, tint.b);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const floorMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.06, flatShading: true });
  floorMat.bumpMap = getSurfaceBumpTexture();
  floorMat.bumpScale = 0.08;
  const floor = new THREE.Mesh(geo, floorMat);
  floor.receiveShadow = true;
  return floor;
}

// Paredes: una fila de rocas en el borde y otra más alta detrás, para que se lea como roca maciza.
function buildWalls(sys: CaveSystemLayout, wallHex: number, darkHex: number): THREE.InstancedMesh {
  const inner = caveWallSpots(sys, 3.4, 2.6, 1.6);
  const outer = caveWallSpots(sys, 5.2, 7.5, 6.2);
  const all = [...inner.map((p) => ({ ...p, outer: false })), ...outer.map((p) => ({ ...p, outer: true }))];
  const mesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), mat(0xffffff, 0.94, 0.06), all.length);
  const dummy = new THREE.Object3D();
  const cA = new THREE.Color(wallHex);
  const cB = new THREE.Color(darkHex);
  const c = new THREE.Color();
  all.forEach((p, i) => {
    const k = hash(p.x, p.z);
    const w = p.outer ? 4.2 + k * 1.6 : 2.9 + k * 1.3;
    const h = p.outer ? 11 + k * 5 : 6.5 + k * 5.5;
    dummy.position.set(p.x, h * 0.38, p.z);
    dummy.rotation.set((k - 0.5) * 0.4, k * Math.PI * 2, (hash(p.z, p.x) - 0.5) * 0.4);
    dummy.scale.set(w, h * 0.55, w * (0.85 + hash(p.z, p.x) * 0.3));
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    c.copy(p.outer ? cB : cA).lerp(cB, k * 0.5);
    mesh.setColorAt(i, c);
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

// Cristales del color del bioma, metidos entre las rocas de algunas paredes.
function buildCrystals(sys: CaveSystemLayout, accent: number): THREE.InstancedMesh {
  const spots = caveWallSpots(sys, 3.4, 1.2, 0.4).filter((p) => hash(p.x, p.z) < 0.14);
  const mesh = new THREE.InstancedMesh(new THREE.ConeGeometry(0.55, 2.5, 5), mat(accent, 0.2, 0.22, accent, 1.1), spots.length);
  const dummy = new THREE.Object3D();
  spots.forEach((p, i) => {
    const k = hash(p.z, p.x);
    dummy.position.set(p.x, 1.1, p.z);
    dummy.rotation.set((k - 0.5) * 0.6, k * 6, (hash(p.x, p.z) - 0.5) * 0.6);
    dummy.scale.setScalar(0.8 + k * 0.7);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.computeBoundingSphere();
  return mesh;
}

function buildPillar(theme: CaveSystemLayout['theme'], p: { x: number; z: number; r: number }, stone: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.position.set(p.x, 0, p.z);
  if (theme === 'crypt' && p.r >= 3) {
    // Tumba del rey antiguo, con la espada clavada encima.
    const tomb = new THREE.Mesh(new THREE.BoxGeometry(p.r * 1.9, 1.5, p.r * 1.1), stone);
    tomb.position.y = 0.75;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(p.r * 2.0, 0.35, p.r * 1.2), mat(0x8a8170, 0.85));
    lid.position.y = 1.68;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.6, 0.5), mat(0xcbd5e1, 0.3, 0.7));
    blade.position.set(0, 3.0, 0);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.16, 0.2), mat(0xd99f3b, 0.35, 0.65));
    guard.position.set(0, 4.25, 0);
    g.add(tomb, lid, blade, guard);
  } else if (theme === 'crypt') {
    // Estatua de guardián sobre su pedestal.
    const base = new THREE.Mesh(new THREE.BoxGeometry(p.r * 1.6, 1.1, p.r * 1.6), stone);
    base.position.y = 0.55;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(p.r * 0.42, p.r * 0.6, 3.6, 6), stone);
    body.position.y = 2.9;
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(p.r * 0.38, 0), stone);
    head.position.y = 5.05;
    g.add(base, body, head);
  } else if (ICE_THEMES.includes(theme)) {
    // Columna de hielo.
    const h = 7 + hash(p.x, p.z) * 4;
    const ice = new THREE.Mesh(
      new THREE.CylinderGeometry(p.r * 0.8, p.r * 1.05, h, 6),
      mat(0xc7e9ff, 0.18, 0.12, 0x5fb3ff, 0.25),
    );
    ice.position.y = h / 2;
    ice.rotation.y = hash(p.z, p.x) * Math.PI;
    g.add(ice);
  } else if (theme === 'sulfur') {
    // Racimo de cristales de azufre.
    const crystal = mat(0xfacc15, 0.35, 0.1, 0xca8a04, 0.45);
    for (let k = 0; k < 3; k++) {
      const h = 3.5 + hash(p.x + k, p.z) * 3;
      const c = new THREE.Mesh(new THREE.ConeGeometry(p.r * (0.55 - k * 0.1), h, 5), crystal);
      c.position.set((k - 1) * p.r * 0.45, h / 2, (hash(p.z, k) - 0.5) * p.r * 0.6);
      c.rotation.z = (k - 1) * 0.22;
      g.add(c);
    }
  } else if (theme === 'lavatube' || theme === 'magma') {
    // Columna de basalto con brasas en la base.
    const h = 6 + hash(p.x, p.z) * 4;
    const basalt = new THREE.Mesh(new THREE.CylinderGeometry(p.r * 0.85, p.r * 1.05, h, 6), stone);
    basalt.position.y = h / 2;
    const ember = new THREE.Mesh(new THREE.CylinderGeometry(p.r * 1.15, p.r * 1.2, 0.25, 6), mat(0xf97316, 0.5, 0.1, 0xea580c, 1.2));
    ember.position.y = 0.12;
    g.add(basalt, ember);
  } else if (theme === 'mine') {
    // Puntal de madera con su viga.
    const wood = mat(0x6b4528, 0.9, 0.04);
    const post = new THREE.Mesh(new THREE.BoxGeometry(p.r * 0.7, 6.5, p.r * 0.7), wood);
    post.position.y = 3.25;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(p.r * 3.2, 0.6, 0.7), wood);
    beam.position.y = 6.3;
    beam.rotation.y = hash(p.x, p.z) * Math.PI;
    g.add(post, beam);
  } else {
    // Estalagmita.
    const h = 6 + hash(p.x, p.z) * 4;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(p.r * 1.1, h, 6), stone);
    cone.position.y = h / 2;
    g.add(cone);
  }
  return g;
}

function buildWaterStrip(t: CaveTunnel, water: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < t.pts.length - 1; i++) {
    const a = t.pts[i];
    const b = t.pts[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const segGeo = new THREE.PlaneGeometry(t.width, len);
    segGeo.rotateX(-Math.PI / 2);
    const seg = new THREE.Mesh(segGeo, water);
    seg.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
    seg.position.set((a.x + b.x) / 2, 0.03, (a.z + b.z) / 2);
    g.add(seg);
    const joint = new THREE.Mesh(new THREE.CircleGeometry(t.width / 2, 10), water);
    joint.rotation.x = -Math.PI / 2;
    joint.position.set(b.x, 0.031, b.z);
    g.add(joint);
  }
  return g;
}

function buildExitArch(stone: THREE.Material, pos: Vec2, faceTo: Vec2): { group: THREE.Group; vortex: THREE.Mesh } {
  const group = new THREE.Group();
  group.position.set(pos.x, 0, pos.z);
  group.rotation.y = Math.atan2(faceTo.x - pos.x, faceTo.z - pos.z);
  const pL = new THREE.Mesh(new THREE.BoxGeometry(0.75, 3.8, 0.85), stone);
  pL.position.set(-1.75, 1.9, 0);
  const pR = pL.clone();
  pR.position.x = 1.75;
  const arch = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.85, 0.95), stone);
  arch.position.set(0, 3.9, 0);
  const vortex = new THREE.Mesh(new THREE.OctahedronGeometry(1.25, 0), mat(0x52f2c8, 0.15, 0.1, 0x2dd4bf, 1.35));
  vortex.scale.set(1.1, 1.3, 0.3);
  vortex.position.set(0, 2.0, 0);
  const light = new THREE.PointLight(0x5eead4, 2.2, 16, 1.7);
  light.position.set(0, 3.4, 0.8);
  group.add(pL, pR, arch, vortex, light);
  return { group, vortex };
}

// Cueva de varias salas: piso, paredes de roca, columnas, agua, luces y las dos salidas.
export function createCaveSystemModel(
  sys: CaveSystemLayout,
  accentColor: number,
  lavaClock: LavaClock,
): {
  group: THREE.Group;
  exitPortalPos: THREE.Vector3;
  exitVortex: THREE.Mesh;
  extraExits: Array<{ pos: THREE.Vector3; vortex: THREE.Mesh }>;
} {
  const theme = THEMES[sys.theme];
  const group = new THREE.Group();
  const stone = mat(theme.wall, 0.92, 0.06);
  const liquid = LIQUIDS[sys.theme];
  const hasLava = LAVA_THEMES.includes(sys.theme);
  const water: THREE.Material = hasLava ? createLavaMaterial(lavaClock, { scale: 0.32, speed: 0.4 }) : new THREE.MeshStandardMaterial({
    color: liquid?.color ?? 0x2f6f9f,
    emissive: liquid?.emissive ?? 0x0b3a5c,
    emissiveIntensity: liquid?.intensity ?? 0.5,
    roughness: 0.18,
    metalness: 0.1,
    transparent: (liquid?.opacity ?? 0.82) < 1,
    opacity: liquid?.opacity ?? 0.82,
    flatShading: true,
  });

  group.add(buildFloor(sys, theme.floor));
  group.add(buildWalls(sys, theme.wall, theme.wallDark));
  group.add(buildCrystals(sys, accentColor));
  for (const p of sys.pillars) group.add(buildPillar(sys.theme, p, stone));

  for (const pool of sys.pools) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 20), water);
    disc.rotation.x = -Math.PI / 2;
    disc.rotation.z = -pool.rot;
    disc.scale.set(pool.rx, pool.rz, 1);
    disc.position.set(pool.x, 0.035, pool.z);
    group.add(disc);
  }
  if (sys.river) group.add(buildWaterStrip(sys.river, water));

  // Una luz por sala; en el cenote la primera baja desde el hueco del techo.
  sys.chambers.forEach((ch, i) => {
    const big = Math.max(ch.rx, ch.rz);
    const color = i === 0 ? theme.chamberLight : ch.kind === 'boss' ? 0xff6b5c : accentColor;
    const light = new THREE.PointLight(color, i === 0 && sys.theme === 'cenote' ? 4.2 : hasLava ? 12 : 2.8, big * 2.4, 1.5);
    light.position.set(ch.x, 9 + big * 0.08, ch.z);
    group.add(light);
  });

  const bossRoom = sys.chambers.find((ch) => ch.kind === 'boss') ?? sys.chambers[sys.chambers.length - 1];
  const deepExit = buildExitArch(stone, sys.exit, { x: bossRoom.x, z: bossRoom.z });
  const backExit = buildExitArch(stone, sys.entranceExit, sys.spawn);
  group.add(deepExit.group, backExit.group);

  group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !(o as THREE.InstancedMesh).isInstancedMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  // El agua no proyecta sombra.
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && (m.material === water || (m.material as THREE.Material).transparent)) m.castShadow = false;
  });

  return {
    group,
    exitPortalPos: new THREE.Vector3(sys.exit.x, 0, sys.exit.z),
    exitVortex: deepExit.vortex,
    extraExits: [{ pos: new THREE.Vector3(sys.entranceExit.x, 0, sys.entranceExit.z), vortex: backExit.vortex }],
  };
}
