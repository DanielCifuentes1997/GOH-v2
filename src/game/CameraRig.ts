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
  private pitch = 0.72;
  private titleOrbitAngle = 0.4;

  constructor(private readonly camera: THREE.PerspectiveCamera) {}

  update(realDt: number, frame: CameraFrame): void {
    const camera = this.camera;
    const mobileScale = getMobileCameraScale(frame.viewportW, frame.viewportH);

    if (frame.screen === 'title') {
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
    if (frame.placingFoundation) {
      _camTarget.set(frame.placementPos.x, frame.placementPos.y + 1.0, frame.placementPos.z);
    } else {
      _camTarget.set(frame.heroPos.x, frame.heroPos.y + 1.2, frame.heroPos.z);
    }
    this.look.lerp(_camTarget, dampFactor);

    const baseDist = frame.inCave ? Math.min(this.distance, 29) : this.distance;
    const effectiveDist = baseDist * mobileScale;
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
