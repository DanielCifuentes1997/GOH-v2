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

  // Rueda del ratón: metros en la cámara normal, proporción en la vista general.
  wheelZoom(deltaY: number): void {
    if (this.overview) this.setOverviewZoom(this.overview.zoom * Math.exp(deltaY * 0.0009));
    else this.distance = THREE.MathUtils.clamp(this.distance + deltaY * 0.015, 18, 64);
  }

  getPinchBase(): number {
    return this.overview ? this.overview.zoom : this.distance;
  }

  pinchZoom(base: number, ratio: number): void {
    if (this.overview) this.setOverviewZoom(base * ratio);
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
      view.dist = fitCircleDistance(view.radius, view.pitch, camera.fov, frame.viewportH, area) * view.zoom;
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

    camera.position.lerp(_camDesired, 1 - Math.exp(-12 * realDt));
    camera.lookAt(this.look);
  }
}
