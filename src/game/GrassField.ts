import * as THREE from 'three';
import { closeLook } from './closeLook';

export interface GrassSpot {
  y: number;
  // 0 no crece nada; 1 pasto tupido.
  density: number;
  color: THREE.Color;
}

export type GrassGround = (x: number, z: number, out: GrassSpot) => void;

// Cuadrícula de matas alrededor de la cámara: al caminar, las que quedan atrás pasan adelante.
export const GRASS_CELLS = 54;
export const GRASS_CELL_SIZE = 0.8;
const REACH = (GRASS_CELLS * GRASS_CELL_SIZE) / 2;
const BLADES = 8;

const _matrix = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _axis = new THREE.Vector3(0, 1, 0);
const _tint = new THREE.Color();

function hash(x: number, z: number, k: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

function tuftGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const normal: number[] = [];
  const shade: number[] = [];
  for (let i = 0; i < BLADES; i++) {
    const a = (i / BLADES) * Math.PI * 2 + hash(i, 1, 0);
    const r = 0.06 + hash(i, 2, 0) * 0.42;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const h = 0.16 + hash(i, 3, 0) * 0.2;
    const turn = hash(i, 4, 0) * Math.PI;
    const wx = Math.cos(turn) * 0.022;
    const wz = Math.sin(turn) * 0.022;
    const lean = 0.04 + hash(i, 5, 0) * 0.09;
    pos.push(x - wx, -0.03, z - wz, x + wx, -0.03, z + wz, x + Math.cos(a) * lean, h, z + Math.sin(a) * lean);
    for (let v = 0; v < 3; v++) normal.push(0, 1, 0);
    shade.push(0.72, 0.72, 1.3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geo.setAttribute('aShade', new THREE.Float32BufferAttribute(shade, 1));
  return geo;
}

// Pasto que solo existe en la vista cercana, del mismo color del suelo donde crece.
export class GrassField {
  readonly mesh: THREE.InstancedMesh;
  private readonly placed = new Int32Array(GRASS_CELLS * GRASS_CELLS * 2).fill(0x7fffffff);
  private readonly spot: GrassSpot = { y: 0, density: 0, color: new THREE.Color() };
  private readonly time = { value: 0 };

  constructor(private readonly ground: GrassGround) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uCloseUp = closeLook.amount;
      shader.uniforms.uTime = this.time;
      shader.vertexShader = `uniform float uCloseUp;\nuniform float uTime;\nattribute float aShade;\nvarying float vShade;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 tuftAt = instanceMatrix[3].xyz;
        float grown = uCloseUp * (1.0 - smoothstep(${(REACH * 0.62).toFixed(2)}, ${(REACH * 0.97).toFixed(2)}, distance(tuftAt.xz, cameraPosition.xz)));
        transformed *= grown;
        float gust = sin(uTime * 1.7 + tuftAt.x * 0.4 + tuftAt.z * 0.33) + 0.4 * sin(uTime * 4.1 + tuftAt.x * 1.9);
        transformed.x += gust * 0.05 * max(position.y, 0.0) / 0.3 * grown;
        vShade = aShade;`,
      );
      shader.fragmentShader = `varying float vShade;\n${shader.fragmentShader}`
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vShade;')
        .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
    };
    mat.customProgramCacheKey = () => 'goh-pasto';
    this.mesh = new THREE.InstancedMesh(tuftGeometry(), mat, GRASS_CELLS * GRASS_CELLS);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(GRASS_CELLS * GRASS_CELLS * 3), 3);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
  }

  // Reubica solo las matas de las casillas nuevas; devuelve cuántas cambió.
  update(elapsed: number, x: number, z: number): number {
    this.time.value = elapsed;
    const cx = Math.round(x / GRASS_CELL_SIZE);
    const cz = Math.round(z / GRASS_CELL_SIZE);
    const half = GRASS_CELLS / 2;
    let moved = 0;
    for (let gz = cz - half; gz < cz + half; gz++) {
      for (let gx = cx - half; gx < cx + half; gx++) {
        const i = (((gz % GRASS_CELLS) + GRASS_CELLS) % GRASS_CELLS) * GRASS_CELLS + (((gx % GRASS_CELLS) + GRASS_CELLS) % GRASS_CELLS);
        if (this.placed[i * 2] === gx && this.placed[i * 2 + 1] === gz) continue;
        this.placed[i * 2] = gx;
        this.placed[i * 2 + 1] = gz;
        this.plant(i, gx, gz);
        moved++;
      }
    }
    if (moved > 0) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.mesh.instanceColor!.needsUpdate = true;
    }
    return moved;
  }

  // Obliga a sembrar todo de nuevo, por ejemplo al cambiar de lugar.
  reset(): void {
    this.placed.fill(0x7fffffff);
  }

  private plant(i: number, gx: number, gz: number): void {
    const x = (gx + hash(gx, gz, 1) - 0.5) * GRASS_CELL_SIZE;
    const z = (gz + hash(gx, gz, 2) - 0.5) * GRASS_CELL_SIZE;
    this.ground(x, z, this.spot);
    const grows = hash(gx, gz, 3) < this.spot.density;
    const size = grows ? 0.7 + hash(gx, gz, 4) * 0.75 : 0;
    _quat.setFromAxisAngle(_axis, hash(gx, gz, 5) * Math.PI * 2);
    this.mesh.setMatrixAt(i, _matrix.compose(_pos.set(x, this.spot.y, z), _quat, _scale.setScalar(size)));
    _tint.copy(this.spot.color).multiplyScalar(0.85 + hash(gx, gz, 6) * 0.35);
    this.mesh.instanceColor!.setXYZ(i, _tint.r, _tint.g, _tint.b);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
