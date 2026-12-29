import * as THREE from 'three';
import { assetUrl } from './assetUrl';
import { closeLook } from './closeLook';

export type TreeSpecies = 'oak' | 'pine';

export interface TreeSpot {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  species: TreeSpecies;
  tint: THREE.Color;
  // De 0 a 1: cuánta nieve carga la copa.
  snow: number;
}

type Rand = () => number;

const TEXTURE_BASE = assetUrl('models/arboles/');
// Más cerca de esto se usa la copa detallada.
const DETAIL_DISTANCE = 72;
const REFRESH_SECONDS = 0.12;
const CULL_MARGIN = 9;
const TREE_HEIGHT = 8;

function seeded(seed: number): Rand {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

class MeshBuilder {
  private position: number[] = [];
  private normal: number[] = [];
  private uv: number[] = [];
  private color: number[] = [];
  private index: number[] = [];
  // Hacia dónde mira la lámina; en cero para lo que se puede ver de canto.
  private face: number[] = [];

  vertex(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, shade: number, face?: THREE.Vector3): number {
    this.position.push(p.x, p.y, p.z);
    this.normal.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.color.push(shade, shade, shade);
    this.face.push(face?.x ?? 0, face?.y ?? 0, face?.z ?? 0);
    return this.position.length / 3 - 1;
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.index.push(a, b, c, a, c, d);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    g.setAttribute('aFace', new THREE.Float32BufferAttribute(this.face, 3));
    g.setIndex(this.index);
    return g;
  }
}

// Tubo que sigue unos puntos; la corteza de cada especie ocupa media textura.
function limb(b: MeshBuilder, points: THREE.Vector3[], r0: number, r1: number, sides: number, half: 0 | 1): void {
  const dir = new THREE.Vector3();
  const u = new THREE.Vector3();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  let length = 0;
  let previous: number[] = [];
  points.forEach((p, i) => {
    dir.subVectors(points[Math.min(i + 1, points.length - 1)], points[Math.max(0, i - 1)]).normalize();
    u.set(dir.y, -dir.x, 0.001).normalize();
    v.crossVectors(dir, u).normalize();
    if (i) length += p.distanceTo(points[i - 1]);
    const r = THREE.MathUtils.lerp(r0, r1, i / (points.length - 1)) * (i === 0 ? 1.25 : 1);
    const ring: number[] = [];
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      n.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
      ring.push(b.vertex(p.clone().addScaledVector(n, r), n, half * 0.5 + 0.02 + (s / sides) * 0.46, length * 0.32, 1));
    }
    if (i) for (let s = 0; s < sides; s++) b.quad(previous[s], ring[s], ring[s + 1], previous[s + 1]);
    previous = ring;
  });
}

export interface TreeShape {
  bark: THREE.BufferGeometry;
  leaves: THREE.BufferGeometry;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// Contornos ajustados al dibujo de cada textura: las esquinas vacías también costarían tiempo de pintado.
const CLUSTER_OUTLINE: Array<[number, number]> = [
  [-0.5, -0.2], [-0.2, -0.5], [0.2, -0.5], [0.5, -0.2], [0.5, 0.2], [0.2, 0.5], [-0.2, 0.5], [-0.5, 0.2],
];
const BOUGH_ROWS: Array<[number, number]> = [[0, 0.93], [0.35, 0.95], [1, 0.2]];

// Roble: tronco con ramas abiertas y racimos de hojas repartidos sobre una copa irregular.
export function buildOak(detail: boolean): TreeShape {
  const rand = seeded(21);
  const bark = new MeshBuilder();
  const leaves = new MeshBuilder();
  const sides = detail ? 7 : 4;
  limb(bark, [V(0, -0.35, 0), V(0.05, 0.7, 0.02), V(0.16, 1.7, 0.08), V(0.06, 3, 0.02)], 0.34, 0.15, sides, 0);
  const lobes: Array<{ c: THREE.Vector3; r: number }> = [{ c: V(0, 4.75, 0), r: 1.35 }];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rand() * 0.5;
    const reach = 1.15 + rand() * 0.45;
    const tip = V(Math.cos(a) * reach, 3.2 + rand() * 0.95, Math.sin(a) * reach);
    lobes.push({ c: tip, r: 1.0 + rand() * 0.3 });
    if (detail) limb(bark, [V(0.12, 1.6 + rand() * 0.8, 0.05), V(tip.x * 0.5, 2.7, tip.z * 0.5), tip], 0.13, 0.05, 4, 0);
  }
  const center = V(0, 3.6, 0);
  const n = V(0, 0, 0);
  const out = V(0, 0, 0);
  const q = new THREE.Quaternion();
  const spin = new THREE.Quaternion();
  lobes.forEach((lobe, l) => {
    const cards = detail ? (l ? 11 : 15) : l ? 4 : 5;
    for (let i = 0; i < cards; i++) {
      // Reparto parejo sobre la esfera del lóbulo, con más láminas arriba.
      const y = 1 - ((i + 0.5) / cards) * 1.65;
      const a = i * 2.39996 + l;
      const s = Math.sqrt(Math.max(0, 1 - y * y));
      out.set(Math.cos(a) * s, y, Math.sin(a) * s);
      const p = lobe.c.clone().addScaledVector(out, lobe.r * (0.5 + rand() * 0.22));
      const size = (detail ? 1.75 : 2.6) * (0.85 + rand() * 0.3);
      // La lámina mira hacia afuera pero ladeada, para que no se vea como una bola lisa.
      out.x += (rand() - 0.5) * 0.9;
      out.y += (rand() - 0.5) * 0.7;
      out.z += (rand() - 0.5) * 0.9;
      q.setFromUnitVectors(V(0, 0, 1), out.normalize()).multiply(spin.setFromAxisAngle(V(0, 0, 1), rand() * 6.28));
      const ids = CLUSTER_OUTLINE.map(([x, z]) => {
        const at = V(x * size, z * size, -0.18 * size).applyQuaternion(q).add(p);
        n.subVectors(at, center).normalize();
        n.y += 0.35;
        const depth = Math.min(1, at.distanceTo(center) / 2.1);
        const shade = (0.5 + 0.5 * depth) * THREE.MathUtils.clamp(0.62 + (at.y - 2.1) * 0.13, 0.55, 1);
        return leaves.vertex(at, n.normalize(), 0.004 + (x + 0.5) * 0.492, z + 0.5, shade, out);
      });
      for (let k = 0; k < 6; k += 2) leaves.quad(ids[0], ids[k + 1], ids[k + 2], ids[(k + 3) % 8]);
    }
  });
  return { bark: bark.build(), leaves: leaves.build() };
}

// Pino: pisos de ramas que caen, cada una doblada por el tallo como un tejado.
export function buildPine(detail: boolean): TreeShape {
  const rand = seeded(8);
  const bark = new MeshBuilder();
  const leaves = new MeshBuilder();
  limb(bark, [V(0, -0.35, 0), V(0.03, 2.2, 0), V(0, 6.2, 0)], 0.25, 0.03, detail ? 7 : 4, 1);
  const tiers = detail ? 13 : 7;
  const n = V(0, 0, 0);
  for (let t = 0; t < tiers; t++) {
    const k = t / (tiers - 1);
    const y = 1.3 + k * 4.95 + (rand() - 0.5) * 0.12;
    const reach = (2.15 * (1 - k) ** 0.85 + 0.42) * (0.92 + rand() * 0.16);
    const boughs = detail ? Math.round(7 - k * 2) : 5;
    const turn = t * 1.1 + rand();
    for (let i = 0; i < boughs; i++) {
      const a = turn + (i / boughs) * Math.PI * 2 + (rand() - 0.5) * 0.3;
      const long = reach * (0.86 + rand() * 0.26);
      const wide = long * (detail ? 0.62 : 0.85);
      const drop = THREE.MathUtils.lerp(0.5, -0.35, k) * long + (rand() - 0.5) * 0.34;
      const dir = V(Math.cos(a), 0, Math.sin(a));
      const side = V(-dir.z, 0, dir.x);
      const shadeIn = 0.5;
      const shadeOut = 0.92 + rand() * 0.08;
      const row = BOUGH_ROWS.map(([end, half]) =>
        [-half, 0, half].map((s) => {
          const at = dir.clone().multiplyScalar(end * long).addScaledVector(side, s * wide * 0.8);
          at.y = y - end * drop - Math.abs(s) * wide * 0.3;
          n.copy(dir).multiplyScalar(0.55).addScaledVector(side, s * 0.45);
          n.y += 0.75;
          return leaves.vertex(at, n.normalize(), 0.75 + s * 0.246, end * 0.99, THREE.MathUtils.lerp(shadeIn, shadeOut, end));
        }),
      );
      for (let k = 0; k < 2; k++) {
        leaves.quad(row[k][0], row[k][1], row[k + 1][1], row[k + 1][0]);
        leaves.quad(row[k][1], row[k][2], row[k + 1][2], row[k + 1][1]);
      }
    }
  }
  // Punta: dos láminas cruzadas de pie.
  for (const a of [0.4, 0.4 + Math.PI / 2]) {
    const side = V(Math.cos(a), 0, Math.sin(a));
    const ids = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([s, h]) => {
      const at = side.clone().multiplyScalar(s * 0.5);
      at.y = 5.75 + h * 1.45;
      return leaves.vertex(at, n.set(side.x * s * 0.6, 0.8, side.z * s * 0.6).normalize(), 0.75 + s * 0.246, h * 0.99, 0.85 + h * 0.15);
    });
    leaves.quad(ids[0], ids[1], ids[2], ids[3]);
  }
  return { bark: bark.build(), leaves: leaves.build() };
}

const shared = {
  time: { value: 0 },
  hero: { value: new THREE.Vector3(0, -999, 0) },
};

// Ancho del hueco que se abre entre la cámara y el héroe: de cerca basta uno angosto.
const REVEAL_CLOSE = 0.24;

const WIND_VERTEX = /* glsl */ `
  #include <begin_vertex>
  vec3 treeAt = instanceMatrix[3].xyz;
  float swayPhase = treeAt.x * 0.31 + treeAt.z * 0.27;
  float bend = max(0.0, position.y - 0.6) * 0.012;
  transformed.x += sin(uTime * 1.45 + swayPhase) * bend * position.y * 0.45;
  transformed.z += cos(uTime * 1.1 + swayPhase * 1.7) * bend * position.y * 0.3;
  #ifdef TREE_LEAVES
    float flutter = sin(uTime * 3.6 + swayPhase * 3.0 + position.x * 3.1 + position.z * 2.7);
    transformed.y += flutter * 0.022 * length(position.xz);
    vSnow = aSnow;
  #endif
  vTreeWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
  #ifdef TREE_LEAVES
    // Un racimo de roble visto de canto se volvería una raya: se desvanece.
    vec3 face = mat3(modelMatrix) * mat3(instanceMatrix) * aFace;
    float faced = length(face);
    vEdge = faced < 0.01 ? 1.0 : smoothstep(0.03, 0.2, abs(dot(face / faced, normalize(cameraPosition - vTreeWorld))));
  #endif
`;

// El árbol que queda entre la cámara y el héroe se deshace en puntos para no taparlo.
const REVEAL_FRAGMENT = /* glsl */ `
  #include <clipping_planes_fragment>
  {
    vec3 toHero = uHero - cameraPosition;
    float reach = length(toHero);
    vec3 ray = toHero / reach;
    vec3 rel = vTreeWorld - cameraPosition;
    float along = dot(rel, ray);
    if (along < reach - 0.8) {
      float gap = length(rel - ray * along);
      float narrow = mix(1.0, ${REVEAL_CLOSE}, uCloseUp);
      float hide = (1.0 - smoothstep(1.3 * narrow, 2.7 * narrow, gap)) * mix(0.82, 1.0, uCloseUp);
      float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      if (grain < hide) discard;
    }
  }
`;

// De lejos la textura se achica y las hojas se perderían: se refuerza según la distancia.
const LEAF_CUT = /* glsl */ `
  #include <alphamap_fragment>
  {
    vec2 texel = vAlphaMapUv * vec2(1024.0, 512.0);
    vec2 dx = dFdx(texel);
    vec2 dy = dFdy(texel);
    float level = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
    diffuseColor.a *= 1.0 + level * 0.28;
    diffuseColor.a *= vEdge;
  }
`;

const LEAF_COLOR = /* glsl */ `
  {
    float light = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    // Brillo apagado de la cara de la hoja, más fuerte donde mira al cielo.
    diffuseColor.rgb += vec3(0.021, 0.016, 0.018) * smoothstep(0.1, 0.9, vTreeUp);
    // La nieve queda en las puntas claras de la rama; el fondo oscuro sigue verde.
    float cap = vSnow * smoothstep(0.035, 0.13, light) * smoothstep(0.1, 0.5, vTreeUp) * 0.92;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.91, 0.98), cap);
  }
`;

const SUN_THROUGH_LEAVES = /* glsl */ `
  #if NUM_DIR_LIGHTS > 0
    totalEmissiveRadiance += diffuseColor.rgb * 0.2 * clamp(directionalLights[0].color.g / 1.5, 0.0, 1.0);
  #endif
`;

type TreePart = 'corteza' | 'silueta' | 'hojas';

const VARYINGS = 'varying vec3 vTreeWorld;\nvarying float vSnow;\nvarying float vTreeUp;\nvarying float vEdge;\n';

function patch(mat: THREE.Material, part: TreePart): void {
  const leaves = part !== 'corteza';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.time;
    shader.uniforms.uHero = shared.hero;
    shader.uniforms.uCloseUp = closeLook.amount;
    // La silueta y el color deben caer en la misma profundidad exacta.
    const head = leaves ? '#define TREE_LEAVES\ninvariant gl_Position;\nattribute float aSnow;\nattribute vec3 aFace;\n' : '';
    shader.vertexShader =
      `${head}uniform float uTime;\n${VARYINGS}` +
      shader.vertexShader.replace('#include <begin_vertex>', `${WIND_VERTEX}\nvTreeUp = normal.y;`);
    let frag = `uniform vec3 uHero;\nuniform float uCloseUp;\n${VARYINGS}${shader.fragmentShader}`;
    if (part !== 'hojas') frag = frag.replace('#include <clipping_planes_fragment>', REVEAL_FRAGMENT);
    if (part === 'silueta') frag = frag.replace('#include <alphamap_fragment>', LEAF_CUT);
    if (part === 'hojas')
      frag = frag
        .replace('#include <alphamap_fragment>', LEAF_COLOR)
        // Luz del sol que atraviesa las hojas: sin esto la copa se ve negra a contraluz.
        .replace('#include <emissivemap_fragment>', SUN_THROUGH_LEAVES)
        // Las dos caras de la hoja reciben la misma luz.
        .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
    shader.fragmentShader = frag;
  };
  mat.customProgramCacheKey = () => `goh-${part}`;
}

interface TreeKit {
  bark: THREE.Material;
  // Las hojas van en dos pasadas: la silueta recorta y marca cuál queda adelante; el color ilumina solo esa.
  cutout: THREE.Material;
  leaves: THREE.Material;
  near: Record<TreeSpecies, TreeShape>;
  far: Record<TreeSpecies, TreeShape>;
}

let kit: TreeKit | null = null;

function texture(file: string, color: boolean): THREE.Texture {
  const t = typeof document === 'undefined' || !('Image' in globalThis) ? new THREE.Texture() : new THREE.TextureLoader().load(TEXTURE_BASE + file);
  t.anisotropy = 4;
  t.wrapT = THREE.RepeatWrapping;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Formas, texturas y materiales se crean una sola vez y los comparten todos los mapas.
function treeKit(): TreeKit {
  if (kit) return kit;
  const leafMap = texture('hojas.webp', true);
  const leafAlpha = texture('hojas_alfa.webp', false);
  leafMap.wrapT = leafAlpha.wrapT = THREE.ClampToEdgeWrapping;
  kit = {
    bark: new THREE.MeshLambertMaterial({ map: texture('corteza.webp', true), vertexColors: true }),
    cutout: new THREE.MeshBasicMaterial({ alphaMap: leafAlpha, alphaTest: 0.42, side: THREE.DoubleSide, colorWrite: false }),
    leaves: new THREE.MeshLambertMaterial({
      map: leafMap,
      vertexColors: true,
      side: THREE.DoubleSide,
      depthFunc: THREE.EqualDepth,
      depthWrite: false,
    }),
    near: { oak: buildOak(true), pine: buildPine(true) },
    far: { oak: buildOak(false), pine: buildPine(false) },
  };
  patch(kit.bark, 'corteza');
  patch(kit.cutout, 'silueta');
  patch(kit.leaves, 'hojas');
  return kit;
}

interface Batch {
  bark: THREE.InstancedMesh;
  cutout: THREE.InstancedMesh;
  leaves: THREE.InstancedMesh;
  snow: THREE.InstancedBufferAttribute;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const _sphere = new THREE.Sphere();
const _frustum = new THREE.Frustum();

// Bosque instanciado: solo dibuja lo que ve la cámara y usa copas simples para lo lejano.
export class TreeField {
  readonly root = new THREE.Group();
  private near: Record<TreeSpecies, Batch>;
  private far: Record<TreeSpecies, Batch>;
  private wait = 0;
  private matrices: THREE.Matrix4[];
  private order: number[];

  constructor(private spots: TreeSpot[]) {
    this.order = spots.map((_, i) => i);
    this.matrices = spots.map((t) =>
      new THREE.Matrix4().compose(_p.set(t.x, t.y - 0.05, t.z), _q.setFromEuler(_e.set(0, t.rotY, 0)), _s.setScalar(t.scale)),
    );
    const make = (species: TreeSpecies, level: 'near' | 'far'): Batch => {
      const k = treeKit();
      const count = Math.max(1, spots.filter((t) => t.species === species).length);
      const shape = k[level][species];
      const leafGeo = shape.leaves.clone();
      const snow = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
      leafGeo.setAttribute('aSnow', snow);
      const bark = new THREE.InstancedMesh(shape.bark, k.bark, count);
      const leaves = new THREE.InstancedMesh(leafGeo, k.leaves, count);
      leaves.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
      const cutout = new THREE.InstancedMesh(leafGeo, k.cutout, count);
      cutout.instanceMatrix = leaves.instanceMatrix;
      leaves.renderOrder = 1;
      for (const m of [bark, cutout, leaves]) {
        m.castShadow = m !== leaves;
        m.receiveShadow = m !== cutout;
        m.frustumCulled = false;
        m.count = 0;
        this.root.add(m);
      }
      return { bark, cutout, leaves, snow };
    };
    this.near = { oak: make('oak', 'near'), pine: make('pine', 'near') };
    this.far = { oak: make('oak', 'far'), pine: make('pine', 'far') };
    this.arrange(null);
  }

  update(dt: number, elapsed: number, camera: THREE.Camera, hero: THREE.Vector3): void {
    shared.time.value = elapsed;
    shared.hero.value.copy(hero);
    shared.hero.value.y += 1.1;
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = REFRESH_SECONDS;
    this.arrange(camera);
  }

  // Reparte los árboles visibles entre copa detallada y copa simple.
  arrange(camera: THREE.Camera | null): void {
    const used = { near: { oak: 0, pine: 0 }, far: { oak: 0, pine: 0 } };
    if (camera) {
      camera.updateMatrixWorld();
      _frustum.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      _p.setFromMatrixPosition(camera.matrixWorld);
    }
    // De cerca a lejos: lo que queda tapado ya no se pinta.
    if (camera) this.order.sort((a, b) => this.distance(a) - this.distance(b));
    for (const i of this.order) {
      const t = this.spots[i];
      let level: 'near' | 'far' = 'far';
      if (camera) {
        _sphere.center.set(t.x, t.y + TREE_HEIGHT * 0.4 * t.scale, t.z);
        _sphere.radius = TREE_HEIGHT * 0.6 * t.scale + CULL_MARGIN;
        if (!_frustum.intersectsSphere(_sphere)) continue;
        if (_sphere.center.distanceTo(_p) < DETAIL_DISTANCE) level = 'near';
      }
      const batch = this[level][t.species];
      const at = used[level][t.species]++;
      batch.bark.setMatrixAt(at, this.matrices[i]);
      batch.leaves.setMatrixAt(at, this.matrices[i]);
      batch.leaves.instanceColor!.setXYZ(at, t.tint.r, t.tint.g, t.tint.b);
      batch.snow.setX(at, t.snow);
    }
    for (const level of ['near', 'far'] as const)
      for (const species of ['oak', 'pine'] as const) {
        const b = this[level][species];
        for (const m of [b.bark, b.cutout, b.leaves]) {
          m.count = used[level][species];
          m.visible = m.count > 0;
        }
        b.bark.instanceMatrix.needsUpdate = true;
        b.leaves.instanceMatrix.needsUpdate = true;
        b.leaves.instanceColor!.needsUpdate = true;
        b.snow.needsUpdate = true;
      }
  }

  private distance(i: number): number {
    const t = this.spots[i];
    return (t.x - _p.x) ** 2 + (t.y - _p.y) ** 2 + (t.z - _p.z) ** 2;
  }

  get drawn(): { near: number; far: number } {
    return {
      near: this.near.oak.bark.count + this.near.pine.bark.count,
      far: this.far.oak.bark.count + this.far.pine.bark.count,
    };
  }

  dispose(): void {
    for (const level of [this.near, this.far])
      for (const b of [level.oak, level.pine]) {
        b.leaves.geometry.dispose();
        b.leaves.dispose();
        b.cutout.dispose();
        b.bark.dispose();
      }
  }
}
