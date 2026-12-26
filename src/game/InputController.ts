import * as THREE from 'three';
import type { CameraRig } from './CameraRig';
import type { ControlScheme, GameScreenState, SquadOrder, WeaponId, WorldZoneLocation } from './types';

export type GameplayKeyAction =
  | { kind: 'dash' }
  | { kind: 'attack' }
  | { kind: 'special' }
  | { kind: 'commanderSkill' }
  | { kind: 'interactOrConfirm' }
  | { kind: 'interact' }
  | { kind: 'confirmPlacement' }
  | { kind: 'togglePlacement' }
  | { kind: 'startNight' }
  | { kind: 'squadOrder'; order: SquadOrder };

// Teclas de acción única: si el navegador las repite por mantenerlas presionadas, se ignoran.
const REPEAT_BLOCKED_KEYS = new Set([
  'Space',
  'ShiftLeft',
  'ShiftRight',
  'KeyE',
  'KeyR',
  'KeyF',
  'KeyX',
  'KeyH',
  'KeyJ',
  'KeyQ',
  'KeyC',
  'KeyK',
  'KeyB',
  'KeyN',
  'KeyM',
  'KeyZ',
  'KeyV',
  'KeyU',
]);

export function isRepeatBlocked(code: string, scheme: ControlScheme): boolean {
  return REPEAT_BLOCKED_KEYS.has(code) || (scheme === 'classic' && (code === 'KeyS' || code === 'KeyD' || code === 'KeyW'));
}

const WEAPON_KEYS: Record<string, WeaponId> = {
  Digit1: 'sword',
  Digit2: 'bow',
  Digit3: 'staff',
};

export function resolveWeaponKey(code: string): WeaponId | null {
  return WEAPON_KEYS[code] ?? null;
}

// Acción de juego de cada tecla según el esquema. WASD: Espacio/Shift dash, Q especial, R comandante,
// E interactuar o confirmar, B cimiento, N noche, J atacar, Z/X/C/V/U órdenes. Flechas: A atacar,
// S/Espacio especial, D dash, F comandante, Q cimiento, W confirmar, C interactuar, K noche, E/X/H/J/U órdenes.
export function resolveGameplayKey(code: string, scheme: ControlScheme): GameplayKeyAction | null {
  if (scheme === 'wasd') {
    switch (code) {
      case 'Space':
      case 'ShiftLeft':
      case 'ShiftRight':
        return { kind: 'dash' };
      case 'KeyQ':
        return { kind: 'special' };
      case 'KeyR':
        return { kind: 'commanderSkill' };
      case 'KeyE':
        return { kind: 'interactOrConfirm' };
      case 'KeyB':
        return { kind: 'togglePlacement' };
      case 'KeyN':
        return { kind: 'startNight' };
      case 'KeyJ':
        return { kind: 'attack' };
      case 'KeyZ':
        return { kind: 'squadOrder', order: 'follow' };
      case 'KeyX':
        return { kind: 'squadOrder', order: 'charge' };
      case 'KeyC':
        return { kind: 'squadOrder', order: 'hold' };
      case 'KeyV':
        return { kind: 'squadOrder', order: 'retreat' };
      case 'KeyU':
        return { kind: 'squadOrder', order: 'wall' };
      default:
        return null;
    }
  }

  switch (code) {
    case 'KeyA':
      return { kind: 'attack' };
    case 'KeyS':
    case 'Space':
      return { kind: 'special' };
    case 'KeyF':
      return { kind: 'commanderSkill' };
    case 'KeyD':
      return { kind: 'dash' };
    case 'KeyQ':
      return { kind: 'togglePlacement' };
    case 'KeyW':
      return { kind: 'confirmPlacement' };
    case 'KeyC':
      return { kind: 'interact' };
    case 'KeyK':
      return { kind: 'startNight' };
    case 'KeyE':
      return { kind: 'squadOrder', order: 'follow' };
    case 'KeyX':
      return { kind: 'squadOrder', order: 'charge' };
    case 'KeyH':
      return { kind: 'squadOrder', order: 'hold' };
    case 'KeyJ':
      return { kind: 'squadOrder', order: 'retreat' };
    case 'KeyU':
      return { kind: 'squadOrder', order: 'wall' };
    default:
      return null;
  }
}

export type WallPointerPhase = 'hover' | 'down' | 'move' | 'up' | 'cancel';

export interface InputHost {
  getScreen(): GameScreenState;
  isModalPaused(): boolean;
  getControlScheme(): ControlScheme;
  isPlacingFoundation(): boolean;
  isWallMode(): boolean;
  wallPointer(phase: WallPointerPhase, x: number, z: number): void;
  isSailing(): boolean;
  getLocationKind(): WorldZoneLocation['kind'];
  getClickProxies(): THREE.Object3D[];
  unlockAudio(): void;
  startFromTitle(): void;
  handleEscape(): void;
  toggleMute(): void;
  selectWeapon(weaponId: WeaponId): void;
  runKeyAction(action: GameplayKeyAction): void;
  updatePlacementPreview(x: number, z: number): void;
  commitPlacement(): void;
  cancelPlacement(): void;
  toggleFoundationSelection(foundationId: string): void;
  wallClicked(object: THREE.Object3D, instanceId: number | null): void;
  clearSelection(): void;
  clearSelectionAndBoatMenu(): void;
}

// Teclado, ratón, rueda y táctil del jugador. Guarda el estado de entrada que lee el bucle del juego.
export class InputController {
  readonly keysHeld = new Set<string>();
  virtualMoveX = 0;
  virtualMoveZ = 0;
  virtualAttackHeld = false;
  dashQueued = false;
  attackQueued = false;
  attackHeld = false;
  specialQueued = false;
  rightDragging = false;
  touchOrbitPointerId: number | null = null;
  pinchStartDist: number | null = null;
  readonly aimWorldPos = new THREE.Vector3();
  private wallDrawPointerId: number | null = null;

  private rightDownX = 0;
  private rightDownY = 0;
  private lastPointerX = 0;
  private touchOrbitLastX = 0;
  private touchOrbitStartX = 0;
  private touchOrbitStartY = 0;
  private pinchStartZoom = 30;
  private raycaster = new THREE.Raycaster();
  private mouseNdc = new THREE.Vector2();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.6);

  constructor(
    private readonly dom: HTMLElement,
    private readonly camera: THREE.Camera,
    private readonly cameraRig: CameraRig,
    private readonly host: InputHost,
  ) {}

  bind(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    this.dom.addEventListener('contextmenu', this.onContextMenu);
    this.dom.addEventListener('wheel', this.onWheel, { passive: true });
    this.dom.addEventListener('touchstart', this.onTouchStart, { passive: true });
    this.dom.addEventListener('touchmove', this.onTouchMove, { passive: true });
    this.dom.addEventListener('touchend', this.onTouchEnd, { passive: true });
  }

  unbind(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.dom.removeEventListener('contextmenu', this.onContextMenu);
    this.dom.removeEventListener('wheel', this.onWheel);
    this.dom.removeEventListener('touchstart', this.onTouchStart);
    this.dom.removeEventListener('touchmove', this.onTouchMove);
    this.dom.removeEventListener('touchend', this.onTouchEnd);
  }

  private updatePointerRay(clientX: number, clientY: number): void {
    const rect = this.dom.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.mouseNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.mouseNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.mouseNdc, this.camera);
    this.groundPlane.constant = this.host.getLocationKind() === 'cave' ? 0 : -1.6;
    this.raycaster.ray.intersectPlane(this.groundPlane, this.aimWorldPos);
  }

  // Selecciona o deselecciona el cimiento o castillo bajo el puntero; devuelve true si había uno.
  private trySelectFoundationUnderPointer(): boolean {
    if (this.host.getLocationKind() !== 'main') return false;
    const hits = this.raycaster.intersectObjects(this.host.getClickProxies(), false);
    if (hits.length > 0) {
      const fid = hits[0].object.userData.foundationId as string | undefined;
      if (fid === 'wall') {
        this.host.wallClicked(hits[0].object, hits[0].instanceId ?? null);
        return true;
      }
      if (fid) {
        this.host.toggleFoundationSelection(fid);
        return true;
      }
    }
    return false;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    this.host.unlockAudio();
    const scheme = this.host.getControlScheme();
    const screen = this.host.getScreen();

    if (e.repeat && isRepeatBlocked(e.code, scheme)) {
      return;
    }

    // Evita que el navegador haga scroll o cambie el foco con flechas, Espacio y Tab mientras se juega.
    if (
      screen === 'playing' &&
      (e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space' ||
        (scheme === 'wasd' && e.code === 'Tab'))
    ) {
      e.preventDefault();
    }

    if (screen === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
      if (!document.querySelector('[data-modal-open="true"]')) {
        e.preventDefault();
        this.host.startFromTitle();
      }
      return;
    }

    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (document.querySelector('[data-modal-open="true"]')) {
        return;
      }
      this.host.handleEscape();
      return;
    }

    if ((scheme === 'wasd' && e.code === 'KeyM') || (scheme === 'classic' && e.code === 'KeyV')) {
      this.host.toggleMute();
      return;
    }

    if (screen !== 'playing' || this.host.isModalPaused()) return;

    this.keysHeld.add(e.code);

    const weaponId = resolveWeaponKey(e.code);
    if (weaponId) {
      this.host.selectWeapon(weaponId);
      return;
    }

    const action = resolveGameplayKey(e.code, scheme);
    if (!action) return;
    if (action.kind === 'dash') this.dashQueued = true;
    else if (action.kind === 'attack') this.attackQueued = true;
    else if (action.kind === 'special') this.specialQueued = true;
    else this.host.runKeyAction(action);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch') {
      this.host.unlockAudio();
    }
    if (this.host.getScreen() !== 'playing' || this.host.isSailing()) return;
    this.updatePointerRay(e.clientX, e.clientY);

    // En modo muralla el clic izquierdo o el dedo dibujan; el clic derecho sigue girando la cámara.
    if (this.host.isWallMode() && (e.pointerType === 'touch' || e.button === 0)) {
      if (this.wallDrawPointerId === null && this.pinchStartDist === null) {
        this.wallDrawPointerId = e.pointerId;
        this.host.wallPointer('down', this.aimWorldPos.x, this.aimWorldPos.z);
      }
      return;
    }

    // En táctil, arrastrar gira la cámara y un toque corto selecciona (se resuelve al soltar).
    if (e.pointerType === 'touch') {
      if (this.host.isPlacingFoundation()) {
        this.host.updatePlacementPreview(this.aimWorldPos.x, this.aimWorldPos.z);
        return;
      }
      if (this.touchOrbitPointerId === null) {
        this.touchOrbitPointerId = e.pointerId;
        this.touchOrbitLastX = e.clientX;
        this.touchOrbitStartX = e.clientX;
        this.touchOrbitStartY = e.clientY;
      }
      return;
    }

    if (e.button === 0) {
      if (this.host.isPlacingFoundation()) {
        this.host.updatePlacementPreview(this.aimWorldPos.x, this.aimWorldPos.z);
        this.host.commitPlacement();
        return;
      }
      if (this.trySelectFoundationUnderPointer()) return;

      this.host.clearSelectionAndBoatMenu();
      this.attackQueued = true;
      this.attackHeld = true;
    } else if (e.button === 2) {
      this.rightDragging = true;
      this.rightDownX = e.clientX;
      this.rightDownY = e.clientY;
      this.lastPointerX = e.clientX;
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.host.getScreen() !== 'playing') return;

    if (this.host.isWallMode()) {
      this.updatePointerRay(e.clientX, e.clientY);
      const drawing = this.wallDrawPointerId === e.pointerId;
      this.host.wallPointer(drawing ? 'move' : 'hover', this.aimWorldPos.x, this.aimWorldPos.z);
      if (drawing || e.pointerType === 'touch') return;
    }

    if (e.pointerType === 'touch') {
      if (this.host.isPlacingFoundation()) {
        this.updatePointerRay(e.clientX, e.clientY);
        this.host.updatePlacementPreview(this.aimWorldPos.x, this.aimWorldPos.z);
        return;
      }
      if (this.touchOrbitPointerId === e.pointerId) {
        const dx = e.clientX - this.touchOrbitLastX;
        this.touchOrbitLastX = e.clientX;
        this.cameraRig.yaw -= dx * 0.008;
      }
      return;
    }

    this.updatePointerRay(e.clientX, e.clientY);

    if (this.host.isPlacingFoundation()) {
      this.host.updatePlacementPreview(this.aimWorldPos.x, this.aimWorldPos.z);
    }

    if (this.rightDragging) {
      const dx = e.clientX - this.lastPointerX;
      this.lastPointerX = e.clientX;
      this.cameraRig.yaw -= dx * 0.0075;
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.wallDrawPointerId === e.pointerId) {
      this.wallDrawPointerId = null;
      this.host.wallPointer('up', this.aimWorldPos.x, this.aimWorldPos.z);
      return;
    }
    if (e.pointerType === 'touch') {
      if (this.touchOrbitPointerId === e.pointerId) {
        const moved = Math.hypot(e.clientX - this.touchOrbitStartX, e.clientY - this.touchOrbitStartY);
        this.touchOrbitPointerId = null;
        if (moved < 12 && this.host.getScreen() === 'playing' && !this.host.isSailing()) {
          this.updatePointerRay(e.clientX, e.clientY);
          if (this.trySelectFoundationUnderPointer()) return;
          this.host.clearSelection();
        }
      }
      return;
    }

    if (e.button === 0) {
      this.attackHeld = false;
    } else if (e.button === 2) {
      if (this.rightDragging) {
        const moved = Math.hypot(e.clientX - this.rightDownX, e.clientY - this.rightDownY);
        // Clic derecho corto: cancela el cimiento en colocación o lanza la habilidad especial del arma.
        if (moved < 8 && this.host.getScreen() === 'playing') {
          if (this.host.isPlacingFoundation()) {
            this.host.cancelPlacement();
          } else {
            this.specialQueued = true;
          }
        }
      }
      this.rightDragging = false;
    }
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.host.getScreen() !== 'playing') return;
    this.cameraRig.wheelZoom(e.deltaY);
  };

  private onTouchStart = (e: TouchEvent): void => {
    if (this.host.getScreen() !== 'playing') return;
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      this.pinchStartDist = Math.hypot(dx, dy);
      this.pinchStartZoom = this.cameraRig.getPinchBase();
      // Dos dedos en modo muralla son para acercar: se deshace lo que alcanzó a dibujar el primero.
      if (this.wallDrawPointerId !== null) {
        this.wallDrawPointerId = null;
        this.host.wallPointer('cancel', this.aimWorldPos.x, this.aimWorldPos.z);
      }
    }
  };

  private onTouchMove = (e: TouchEvent): void => {
    if (this.host.getScreen() !== 'playing' || e.touches.length !== 2 || this.pinchStartDist === null) return;
    const dx = e.touches[0].clientX - e.touches[1].clientX;
    const dy = e.touches[0].clientY - e.touches[1].clientY;
    const currentDist = Math.hypot(dx, dy);
    if (currentDist > 10 && this.pinchStartDist > 10) {
      this.cameraRig.pinchZoom(this.pinchStartZoom, this.pinchStartDist / currentDist);
    }
  };

  private onTouchEnd = (e: TouchEvent): void => {
    if (e.touches.length < 2) {
      this.pinchStartDist = null;
    }
  };
}
