import * as THREE from 'three';
import type { GameScreenState } from './types';

export interface CameraFrame {
  screen: GameScreenState;
  viewportW: number;
  viewportH: number;
  rotateLeft: boolean;
  rotateRight: boolean;
  placingFoundation: boolean;
  placementPos: THREE.Vector3;
  heroPos: THREE.Vector3;
  inCave: boolean;
  shakeTrauma: number;
  // Vista cercana: detrás del héroe o desde sus ojos. Al construir o abrir el mapa vuelve sola a la de arriba.
  closeView?: boolean;
  // Punto donde la cámara cercana chocaría con el suelo, una pared o un edificio.
  isBlocked?: (x: number, y: number, z: number) => boolean;
}

// Zona de la pantalla que queda libre de paneles, en píxeles.
export interface ViewArea {
  left: number;
  top: number;
  width: number;
  height: number;
}

// Vista general: la cámara deja al héroe y encuadra un círculo del suelo.
export interface CameraOverview {
  x: number;
  z: number;
  // Altura del terreno en el punto que se mira.
  y?: number;
  radius: number;
  pitch: number;
  // Hasta dónde se puede mover la vista desde el centro inicial.
  panLimit: number;
}

const FOLLOW_PITCH = 0.72;
const TOP_NEAR = 0.5;

// Vista cercana, en metros y radianes.
export const CLOSE_VIEW = {
  eyeHeight: 1.98,
  pivotHeight: 1.9,
  shoulder: 0.62,
  defaultDistance: 4.4,
  minDistance: 2.2,
  maxDistance: 9,
  // Más cerca que esto ya son los ojos del héroe.
  firstPersonBelow: 1.1,
  pitchUp: -1.1,
  pitchDown: 1.2,
  near: 0.08,
  thirdFov: 58,
  firstFov: 68,
  // Segundos que tarda en pasar de una vista a la otra.
  blendSeconds: 0.45,
};
const TURN_PER_PIXEL = 0.0024;
const OVERVIEW_TOP_HEIGHT = 6;

// Distancia mínima para que un círculo del suelo, con edificios encima, quepa en la zona libre de la pantalla.
export function fitCircleDistance(
  radius: number,
  pitch: number,
  fovDeg: number,
  viewportH: number,
  area: Pick<ViewArea, 'width' | 'height'>,
): number {
  const focal = viewportH / 2 / Math.tan((fovDeg * Math.PI) / 360);
  const perX = focal / Math.max(1, area.width / 2);
  const perY = focal / Math.max(1, area.height / 2);
  let dist = 0;
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const side = Math.cos(a) * radius;
    const near = Math.sin(a) * radius;
    for (const h of [0, OVERVIEW_TOP_HEIGHT]) {
      const towardCamera = near * Math.cos(pitch) + h * Math.sin(pitch);
      const up = h * Math.cos(pitch) - near * Math.sin(pitch);
      dist = Math.max(dist, towardCamera + Math.max(Math.abs(side) * perX, Math.abs(up) * perY));
    }
  }
  return dist;
}

const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _closePos = new THREE.Vector3();
const _pivot = new THREE.Vector3();
const _closeQuat = new THREE.Quaternion();
const _topQuat = new THREE.Quaternion();
const _lookMatrix = new THREE.Matrix4();
const _closeEuler = new THREE.Euler(0, 0, 0, 'YXZ');

// Campo de visión según el tamaño de pantalla: celular vertical, celular horizontal o escritorio.
export function getResponsiveFov(w: number, h: number): number {
  if (w < h && w < 768) return 50;
  if (h < 520) return 46;
  return 46;
}

function getMobileCameraScale(viewportW: number, viewportH: number): number {
  if (viewportW < viewportH && viewportW < 768) return 1.05;
  if (viewportH < 520) return 0.88;
  return 1.0;
}

// Cámara en tercera persona: órbita en la pantalla de título y seguimiento suave del héroe o del cimiento en juego.
export class CameraRig {
  yaw = 0.55;
  distance = 30;
  readonly look = new THREE.Vector3(0, 1.6, 0);
  private pitch = FOLLOW_PITCH;
  private titleOrbitAngle = 0.4;
  private overview: (CameraOverview & { homeX: number; homeZ: number; zoom: number; dist: number }) | null = null;
  private viewArea: ViewArea | null = null;
  private offsetX = 0;
  private offsetY = 0;
  // Vista cercana: 0 de lejos, 1 metido del todo; la de arriba conserva aparte su propia posición.
  private closeBlend = 0;
  private closePitch = 0.14;
  private closeTarget = CLOSE_VIEW.defaultDistance;
  private closeDist = CLOSE_VIEW.defaultDistance;
  private closeActive = false;
  private eyeY: number | null = null;
  private readonly topPos = new THREE.Vector3();

  constructor(private readonly camera: THREE.PerspectiveCamera) {}

  startOverview(view: CameraOverview): void {
    this.overview = { ...view, homeX: view.x, homeZ: view.z, zoom: this.overview?.zoom ?? 1, dist: this.overview?.dist ?? this.distance };
  }

  endOverview(): void {
    this.overview = null;
  }

  isOverview(): boolean {
    return this.overview !== null;
  }

  // Distancia real de la vista general; null cuando la cámara sigue al héroe.
  overviewDistance(): number | null {
    return this.overview ? this.overview.dist : null;
  }

  // Centra lo que mira la cámara en la zona libre de paneles; null vuelve a usar toda la pantalla.
  setViewArea(area: ViewArea | null): void {
    this.viewArea = area;
  }

  // Mueve la vista general en la dirección de la pantalla; de lejos avanza más rápido.
  panOverview(moveX: number, moveZ: number, dt: number): void {
    const view = this.overview;
    if (!view) return;
    const len = Math.max(1, Math.hypot(moveX, moveZ));
    const step = (view.dist * 0.4 * dt) / len;
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const dx = view.x + (moveX * cosY + moveZ * sinY) * step - view.homeX;
    const dz = view.z + (-moveX * sinY + moveZ * cosY) * step - view.homeZ;
    const over = Math.max(1, Math.hypot(dx, dz) / view.panLimit);
    view.x = view.homeX + dx / over;
    view.z = view.homeZ + dz / over;
  }

  isCloseView(): boolean {
    return this.closeActive;
  }

  // La cámara está en los ojos del héroe: hay que esconder lo que la taparía.
  isFirstPerson(): boolean {
    return this.closeActive && this.closeDist < CLOSE_VIEW.firstPersonBelow && this.closeBlend > 0.85;
  }

  // Qué tan metida está la cámara en la vista cercana: 0 arriba, 1 del todo.
  get closeAmount(): number {
    return this.closeBlend;
  }

  get lookPitch(): number {
    return this.closePitch;
  }

  // Gira la vista cercana; las cantidades son píxeles de ratón o de dedo.
  turnClose(dx: number, dy: number, perPixel = TURN_PER_PIXEL): void {
    this.yaw -= dx * perPixel;
    this.closePitch = THREE.MathUtils.clamp(this.closePitch + dy * perPixel, CLOSE_VIEW.pitchUp, CLOSE_VIEW.pitchDown);
  }

  // Dirección en la que se mira en la vista cercana.
  closeDirection(out: THREE.Vector3): THREE.Vector3 {
    const flat = Math.cos(this.closePitch);
    return out.set(-Math.sin(this.yaw) * flat, -Math.sin(this.closePitch), -Math.cos(this.yaw) * flat);
  }

  // Entre los ojos del héroe y la distancia mínima no hay puntos intermedios: se salta de una a otra.
  private setCloseDistance(dist: number): void {
    if (dist >= CLOSE_VIEW.minDistance) this.closeTarget = Math.min(dist, CLOSE_VIEW.maxDistance);
    else this.closeTarget = dist < this.closeTarget ? 0 : CLOSE_VIEW.minDistance;
  }

  // Rueda del ratón: metros en la cámara normal, proporción en la vista general.
  wheelZoom(deltaY: number): void {
    if (this.closeActive) {
      if (deltaY !== 0) this.setCloseDistance(this.closeTarget + deltaY * 0.007);
    } else if (this.overview) this.setOverviewZoom(this.overview.zoom * Math.exp(deltaY * 0.0009));
    else this.distance = THREE.MathUtils.clamp(this.distance + deltaY * 0.015, 18, 64);
  }

  // Distancia pedida al héroe en la vista cercana.
  get closeRange(): number {
    return this.closeTarget;
  }

  getPinchBase(): number {
    if (this.closeActive) return Math.max(this.closeTarget, CLOSE_VIEW.minDistance * 0.8);
    return this.overview ? this.overview.zoom : this.distance;
  }

  pinchZoom(base: number, ratio: number): void {
    if (this.closeActive) this.setCloseDistance(base * ratio);
    else if (this.overview) this.setOverviewZoom(base * ratio);
    else this.distance = THREE.MathUtils.clamp(base * ratio, 18, 52);
  }

  private setOverviewZoom(zoom: number): void {
    if (this.overview) this.overview.zoom = THREE.MathUtils.clamp(zoom, 0.35, 1.6);
  }

  private applyViewOffset(realDt: number, viewportW: number, viewportH: number): void {
    const area = this.viewArea;
    const wantX = area ? viewportW / 2 - (area.left + area.width / 2) : 0;
    const wantY = area ? viewportH / 2 - (area.top + area.height / 2) : 0;
    const damp = 1 - Math.exp(-10 * realDt);
    this.offsetX += (wantX - this.offsetX) * damp;
    this.offsetY += (wantY - this.offsetY) * damp;
    if (!area && Math.hypot(this.offsetX, this.offsetY) < 0.5) {
      this.offsetX = 0;
      this.offsetY = 0;
      if (this.camera.view?.enabled) this.camera.clearViewOffset();
      return;
    }
    this.camera.setViewOffset(viewportW, viewportH, this.offsetX, this.offsetY, viewportW, viewportH);
  }

  update(realDt: number, frame: CameraFrame): void {
    const camera = this.camera;
    const mobileScale = getMobileCameraScale(frame.viewportW, frame.viewportH);

    if (frame.screen === 'title') {
      this.overview = null;
      this.viewArea = null;
      this.closeActive = false;
      this.closeBlend = 0;
      this.setLens(getResponsiveFov(frame.viewportW, frame.viewportH), TOP_NEAR);
      this.applyViewOffset(1, frame.viewportW, frame.viewportH);
      this.titleOrbitAngle += realDt * 0.14;
      const isCompactLandscape = frame.viewportH < 520 && frame.viewportW > frame.viewportH;
      const dist = isCompactLandscape ? 33 : 36;
      camera.position.set(
        Math.sin(this.titleOrbitAngle) * dist,
        isCompactLandscape
          ? 19 + Math.sin(this.titleOrbitAngle * 0.5) * 1.8
          : 21 + Math.sin(this.titleOrbitAngle * 0.5) * 2.2,
        Math.cos(this.titleOrbitAngle) * dist,
      );
      camera.lookAt(isCompactLandscape ? 0 : frame.viewportW < 768 ? 0 : -5.5, 3.2, 0);
      return;
    }

    if (frame.rotateLeft) {
      this.yaw -= realDt * 1.95;
    }
    if (frame.rotateRight) {
      this.yaw += realDt * 1.95;
    }

    const wasClose = this.closeBlend > 0;
    this.closeActive = frame.closeView === true;
    const blendStep = realDt / CLOSE_VIEW.blendSeconds;
    this.closeBlend = THREE.MathUtils.clamp(this.closeBlend + (this.closeActive ? blendStep : -blendStep), 0, 1);
    if (!wasClose) this.topPos.copy(camera.position);

    const dampFactor = 1 - Math.exp(-8.5 * realDt);
    const view = this.overview;
    if (view) {
      _camTarget.set(view.x, view.y ?? 1.6, view.z);
    } else if (frame.placingFoundation) {
      _camTarget.set(frame.placementPos.x, frame.placementPos.y + 1.0, frame.placementPos.z);
    } else {
      _camTarget.set(frame.heroPos.x, frame.heroPos.y + 1.2, frame.heroPos.z);
    }
    this.look.lerp(_camTarget, dampFactor);

    this.applyViewOffset(realDt, frame.viewportW, frame.viewportH);
    this.pitch += ((view ? view.pitch : FOLLOW_PITCH) - this.pitch) * dampFactor;

    const baseDist = frame.inCave ? Math.min(this.distance, 29) : this.distance;
    let effectiveDist = baseDist * mobileScale;
    if (view) {
      const area = this.viewArea ?? { width: frame.viewportW, height: frame.viewportH };
      const fov = this.closeBlend > 0 ? getResponsiveFov(frame.viewportW, frame.viewportH) : camera.fov;
      view.dist = fitCircleDistance(view.radius, view.pitch, fov, frame.viewportH, area) * view.zoom;
      effectiveDist = view.dist;
    }
    const horiz = Math.cos(this.pitch) * effectiveDist;
    const vert = Math.sin(this.pitch) * effectiveDist;
    _camDesired.set(
      this.look.x + Math.sin(this.yaw) * horiz,
      this.look.y + vert,
      this.look.z + Math.cos(this.yaw) * horiz,
    );

    const shake = frame.shakeTrauma * frame.shakeTrauma * 0.85;
    if (shake > 0.002) {
      _camDesired.x += (Math.random() - 0.5) * shake;
      _camDesired.y += (Math.random() - 0.5) * shake * 0.7;
      _camDesired.z += (Math.random() - 0.5) * shake;
    }

    this.topPos.lerp(_camDesired, 1 - Math.exp(-12 * realDt));
    camera.position.copy(this.topPos);
    camera.lookAt(this.look);
    if (this.closeBlend === 0) {
      if (wasClose) this.setLens(getResponsiveFov(frame.viewportW, frame.viewportH), TOP_NEAR);
      this.eyeY = null;
      return;
    }
    this.applyCloseView(realDt, frame, shake);
  }

  private setLens(fov: number, near: number): void {
    if (this.camera.fov === fov && this.camera.near === near) return;
    this.camera.fov = fov;
    this.camera.near = near;
    this.camera.updateProjectionMatrix();
  }

  // Coloca la cámara cercana; durante el cambio de vista mezcla con la de arriba, que ya quedó puesta.
  private applyCloseView(realDt: number, frame: CameraFrame, shake: number): void {
    const camera = this.camera;
    const hero = frame.heroPos;
    // La altura se suaviza para que los desniveles no den tirones; al teletransportarse salta de una vez.
    if (this.eyeY === null || Math.abs(this.eyeY - hero.y) > 3) this.eyeY = hero.y;
    else this.eyeY += (hero.y - this.eyeY) * (1 - Math.exp(-16 * realDt));

    const forward = this.closeDirection(_camTarget);
    const away = THREE.MathUtils.clamp(this.closeTarget / CLOSE_VIEW.minDistance, 0, 1);
    const side = CLOSE_VIEW.shoulder * away;
    _pivot.set(
      hero.x + Math.cos(this.yaw) * side,
      this.eyeY + THREE.MathUtils.lerp(CLOSE_VIEW.eyeHeight, CLOSE_VIEW.pivotHeight, away),
      hero.z - Math.sin(this.yaw) * side,
    );
    if (side > 0 && frame.isBlocked?.(_pivot.x, _pivot.y, _pivot.z)) {
      _pivot.x = hero.x;
      _pivot.z = hero.z;
    }

    const free = this.freeDistance(_pivot, forward, this.closeTarget, frame.isBlocked);
    // Al chocar se acerca de inmediato; al quedar libre se aleja con calma.
    if (free < this.closeDist) this.closeDist = this.closeTarget === 0 ? THREE.MathUtils.damp(this.closeDist, free, 14, realDt) : free;
    else this.closeDist = THREE.MathUtils.damp(this.closeDist, free, 8, realDt);

    _closePos.copy(_pivot).addScaledVector(forward, -this.closeDist);
    if (shake > 0.002) {
      _closePos.x += (Math.random() - 0.5) * shake * 0.12;
      _closePos.y += (Math.random() - 0.5) * shake * 0.12;
    }
    _closeQuat.setFromEuler(_closeEuler.set(-this.closePitch, this.yaw, 0));

    const k = THREE.MathUtils.smoothstep(this.closeBlend, 0, 1);
    _topQuat.setFromRotationMatrix(_lookMatrix.lookAt(this.topPos, this.look, camera.up));
    camera.position.lerpVectors(this.topPos, _closePos, k);
    camera.quaternion.slerpQuaternions(_topQuat, _closeQuat, k);
    const closeFov = this.closeDist < CLOSE_VIEW.firstPersonBelow ? CLOSE_VIEW.firstFov : CLOSE_VIEW.thirdFov;
    const wantFov = THREE.MathUtils.lerp(getResponsiveFov(frame.viewportW, frame.viewportH), closeFov, k);
    this.setLens(THREE.MathUtils.damp(camera.fov, wantFov, 12, realDt), k > 0.6 ? CLOSE_VIEW.near : TOP_NEAR);
  }

  // Hasta dónde puede retroceder la cámara desde el hombro sin meterse en algo.
  private freeDistance(from: THREE.Vector3, forward: THREE.Vector3, wanted: number, isBlocked: CameraFrame['isBlocked']): number {
    if (!isBlocked) return wanted;
    const step = 0.3;
    for (let d = step; d < wanted + step; d += step) {
      const at = Math.min(d, wanted);
      if (isBlocked(from.x - forward.x * at, from.y - forward.y * at, from.z - forward.z * at)) return Math.max(0, at - step - 0.1);
    }
    return wanted;
  }
}
