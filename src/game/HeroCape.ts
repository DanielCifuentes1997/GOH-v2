import * as THREE from 'three';

const COLUMNS = 3;
const ROWS = 4;
const STEP = 1 / 120;
const DAMPING = 0.965;
const GRAVITY = 5.2;
const FLOOR = 0.012;

// Partes del cuerpo que la tela no puede atravesar: desde, hasta y radio.
const BODY_CAPSULES: Array<[string, string, number]> = [
  ['Hips', 'Spine2', 0.12],
  ['Spine2', 'Neck', 0.112],
  ['LeftUpLeg', 'LeftLeg', 0.082],
  ['RightUpLeg', 'RightLeg', 0.082],
  ['LeftLeg', 'LeftFoot', 0.067],
  ['RightLeg', 'RightFoot', 0.067],
];

const _inv = new THREE.Matrix4();
const _rel = new THREE.Matrix4();
const _scale = new THREE.Vector3();
const _d = new THREE.Vector3();
const _w = new THREE.Vector3();
const _back = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m0 = new THREE.Matrix4();
const _m1 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

function basis(out: THREE.Matrix4, along: THREE.Vector3, side: THREE.Vector3): THREE.Matrix4 {
  _y.copy(along).normalize();
  _x.copy(side).addScaledVector(_y, -side.dot(_y)).normalize();
  _z.crossVectors(_x, _y);
  return out.makeBasis(_x, _y, _z);
}

// Tela de tres columnas que cuelga de la espalda y mueve los huesos Capa_columna_fila del modelo.
export class HeroCape {
  private rest: THREE.Vector3[][] = [];
  private now: THREE.Vector3[][] = [];
  private before: THREE.Vector3[][] = [];
  private bones: THREE.Bone[][] = [];
  private world: THREE.Quaternion[][] = [];
  private spine: THREE.Object3D;
  private spineRest = new THREE.Matrix4();
  private spineRestQ = new THREE.Quaternion();
  private spineDelta = new THREE.Matrix4();
  private spineQ = new THREE.Quaternion();
  private capsules: Array<{ a: THREE.Object3D; b: THREE.Object3D; pa: THREE.Vector3; pb: THREE.Vector3; r: number }> = [];
  private wind = 0;
  private time = 0;
  private leftover = 0;
  private lastYaw: number | null = null;

  static create(model: THREE.Object3D, bone: (name: string) => THREE.Object3D | undefined): HeroCape | null {
    if (!bone('Capa_0_0') || !bone('Spine2')) return null;
    return new HeroCape(model, bone);
  }

  private constructor(private model: THREE.Object3D, bone: (name: string) => THREE.Object3D | undefined) {
    this.spine = bone('Spine2')!;
    model.updateWorldMatrix(true, true);
    _inv.copy(model.matrixWorld).invert();
    this.spineRest.multiplyMatrices(_inv, this.spine.matrixWorld);
    this.spineRestQ.setFromRotationMatrix(this.spineRest);
    this.spineRest.invert();
    for (let c = 0; c < COLUMNS; c++) {
      const bones: THREE.Bone[] = [];
      const points: THREE.Vector3[] = [];
      for (let r = 0; r < ROWS; r++) {
        const b = bone(`Capa_${c}_${r}`) as THREE.Bone;
        bones.push(b);
        points.push(new THREE.Vector3().setFromMatrixPosition(_rel.multiplyMatrices(_inv, b.matrixWorld)));
      }
      points.push(points[3].clone().addScaledVector(_d.subVectors(points[3], points[2]), 0.62));
      this.bones.push(bones);
      this.rest.push(points);
      this.now.push(points.map((p) => p.clone()));
      this.before.push(points.map((p) => p.clone()));
      this.world.push(bones.map(() => new THREE.Quaternion()));
    }
    for (const [from, to, r] of BODY_CAPSULES) {
      const a = bone(from);
      const b = bone(to);
      if (a && b) this.capsules.push({ a, b, pa: new THREE.Vector3(), pb: new THREE.Vector3(), r });
    }
  }

  // Se llama después de la animación: speed va de 0 (quieto) a 1 (corriendo).
  update(dt: number, speed: number, yaw: number): void {
    this.readBody();
    if (this.lastYaw !== null) this.lagTurn(yaw - this.lastYaw);
    this.lastYaw = yaw;
    this.wind += (speed * 7 - this.wind) * Math.min(1, dt * 4);
    this.leftover = Math.min(this.leftover + dt, STEP * 6);
    while (this.leftover >= STEP) {
      this.leftover -= STEP;
      this.time += STEP;
      this.step();
    }
    this.writeBones();
  }

  reset(): void {
    this.readBody();
    this.lastYaw = null;
    for (let c = 0; c < COLUMNS; c++)
      for (let r = 0; r <= ROWS; r++) {
        this.now[c][r].copy(this.rest[c][r]).applyMatrix4(this.spineDelta);
        this.before[c][r].copy(this.now[c][r]);
      }
    this.writeBones();
  }

  private readBody(): void {
    this.model.updateWorldMatrix(true, true);
    _inv.copy(this.model.matrixWorld).invert();
    this.spineDelta.multiplyMatrices(_inv, this.spine.matrixWorld).multiply(this.spineRest);
    this.spineDelta.decompose(_d, this.spineQ, _scale);
    for (const k of this.capsules) {
      k.pa.setFromMatrixPosition(k.a.matrixWorld).applyMatrix4(_inv);
      k.pb.setFromMatrixPosition(k.b.matrixWorld).applyMatrix4(_inv);
    }
  }

  // Al girar el héroe la tela se queda atrás un momento.
  private lagTurn(delta: number): void {
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
    if (Math.abs(turn) < 1e-4) return;
    const angle = -THREE.MathUtils.clamp(turn, -0.5, 0.5) * 0.6;
    for (let c = 0; c < COLUMNS; c++)
      for (let r = 1; r <= ROWS; r++) {
        this.now[c][r].applyAxisAngle(UP, angle);
        this.before[c][r].applyAxisAngle(UP, angle);
      }
  }

  private step(): void {
    const { rest, now, before } = this;
    const dt2 = STEP * STEP;
    for (let c = 0; c < COLUMNS; c++)
      for (let r = 0; r <= ROWS; r++) {
        const p = now[c][r];
        const o = before[c][r];
        _d.subVectors(p, o).multiplyScalar(DAMPING);
        o.copy(p);
        if (r === 0) {
          p.copy(rest[c][0]).applyMatrix4(this.spineDelta);
          continue;
        }
        const gust = 0.25 * Math.sin(this.time * 3.1 + c * 1.3 + r * 0.9) * (0.4 + this.wind * 0.3);
        p.add(_d);
        p.y -= GRAVITY * dt2;
        p.z -= (this.wind + gust) * dt2 * (0.5 + r * 0.3);
      }
    _back.set(0, 0, -1).applyQuaternion(this.spineQ);
    for (let k = 0; k < 4; k++) {
      for (let c = 0; c < COLUMNS; c++)
        for (let r = 1; r <= ROWS; r++) {
          this.link(c, r - 1, c, r, r === 1);
          if (c > 0) this.link(c - 1, r, c, r, false);
        }
      for (let c = 0; c < COLUMNS; c++) for (let r = 1; r <= ROWS; r++) this.pushOut(now[c][r], before[c][r]);
    }
  }

  private link(c0: number, r0: number, c1: number, r1: number, firstFixed: boolean): void {
    const p = this.now[c0][r0];
    const q = this.now[c1][r1];
    const length = this.rest[c0][r0].distanceTo(this.rest[c1][r1]);
    _d.subVectors(q, p);
    const l = _d.length() || 1e-6;
    _d.multiplyScalar((l - length) / l);
    if (firstFixed) q.sub(_d);
    else {
      p.addScaledVector(_d, 0.5);
      q.addScaledVector(_d, -0.5);
    }
  }

  private pushOut(p: THREE.Vector3, o: THREE.Vector3): void {
    for (const k of this.capsules) {
      _d.subVectors(k.pb, k.pa);
      const u = THREE.MathUtils.clamp(_w.subVectors(p, k.pa).dot(_d) / _d.lengthSq(), 0, 1);
      _d.multiplyScalar(u).add(k.pa);
      _w.subVectors(p, _d);
      if (_w.lengthSq() >= k.r * k.r) continue;
      if (_w.dot(_back) < 0) _w.addScaledVector(_back, 0.05);
      p.copy(_d).addScaledVector(_w.normalize(), k.r);
    }
    if (p.y < FLOOR) {
      p.y = FLOOR;
      o.x += (p.x - o.x) * 0.6;
      o.z += (p.z - o.z) * 0.6;
    }
  }

  // Cada hueso apunta al siguiente punto de su columna; el ancho de la tela define hacia dónde mira.
  private writeBones(): void {
    const { rest, now, world } = this;
    const along = _d;
    const side = _w;
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLUMNS; c++) {
        const left = Math.max(0, c - 1);
        const right = Math.min(COLUMNS - 1, c + 1);
        basis(_m0, along.subVectors(rest[c][r + 1], rest[c][r]), side.subVectors(rest[right][r + 1], rest[left][r + 1]));
        basis(_m1, along.subVectors(now[c][r + 1], now[c][r]), side.subVectors(now[right][r + 1], now[left][r + 1]));
        const q = world[c][r].setFromRotationMatrix(_m1.multiply(_m0.transpose()));
        const parent = r > 0 ? world[c][r - 1] : _q.copy(this.spineQ).multiply(this.spineRestQ);
        this.bones[c][r].quaternion.copy(parent).invert().multiply(q);
      }
  }
}
