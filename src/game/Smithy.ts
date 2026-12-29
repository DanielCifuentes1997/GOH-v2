// La herrería del patio: dónde queda, su modelo y la zona donde se puede tocar.
import * as THREE from 'three';
import { createContactShadow } from './ProceduralModels';
import { validateFoundationPlacement } from './rules';
import type { BiomeId, ObstacleCircle, Vec2 } from './types';

export const SMITHY_RADIUS = 2.1;
export const SMITHY_INTERACT_RADIUS = 4.2;

// Alrededor del castillo, primero las de adelante, que se ven al empezar.
const SPOT_ANGLES = [125, 55, 150, 30, 180, 0, 210, 330, 240, 300];
const SPOT_DISTANCES = [9.4, 14, 19];

// Las partidas guardadas pueden tener edificios en el patio: se usa el primer lugar libre.
export function chooseSmithySpot(biomeId: BiomeId, foundations: Vec2[], obstacles: ObstacleCircle[]): Vec2 {
  const spots = SPOT_DISTANCES.flatMap((d) =>
    SPOT_ANGLES.map((deg) => {
      const a = (deg * Math.PI) / 180;
      return { x: Math.cos(a) * d, z: Math.sin(a) * d };
    }),
  );
  return spots.find((s) => validateFoundationPlacement(s.x, s.z, biomeId, foundations, obstacles).valid) ?? spots[0];
}

export interface SmithyModel {
  group: THREE.Group;
  clickProxy: THREE.Mesh;
  fires: THREE.Mesh[];
}

// El frente abierto mira hacia +z.
export function createSmithyModel(): SmithyModel {
  const mat = (color: number, roughness = 0.88, metalness = 0.05) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true });
  const stone = mat(0x8b857a);
  const darkStone = mat(0x5f5a53, 0.92);
  const wood = mat(0x6b4529);
  const roof = mat(0x7a3b2c, 0.8);
  const iron = mat(0x4b525c, 0.45, 0.7);
  const steel = mat(0xb9c2cc, 0.3, 0.8);
  const fire = new THREE.MeshStandardMaterial({ color: 0xff8a2a, emissive: 0xff5a12, emissiveIntensity: 1.1, roughness: 0.4 });

  const group = new THREE.Group();
  group.add(createContactShadow(2.9));
  const add = (geo: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, rot?: [number, number, number]) => {
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, z);
    if (rot) mesh.rotation.set(...rot);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  add(new THREE.CylinderGeometry(2.35, 2.5, 0.22, 9), stone, 0, 0.11, 0);
  for (const [x, z, h] of [[-1.55, 1.25, 1.9], [1.55, 1.25, 1.9], [-1.55, -1.25, 2.5], [1.55, -1.25, 2.5]]) {
    add(new THREE.BoxGeometry(0.2, h, 0.2), wood, x, 0.2 + h / 2, z);
  }
  // Techo de una sola agua, más alto atrás, con tablas sueltas para que no se vea como una lámina lisa.
  for (let i = 0; i < 6; i++) {
    const wobble = ((i * 37) % 5) * 0.012;
    add(new THREE.BoxGeometry(0.62, 0.12, 3.5 + wobble * 6), roof, -1.6 + i * 0.64, 2.52 + wobble, 0, [0.235, 0, wobble]);
  }

  // Horno de piedra con chimenea, al fondo.
  add(new THREE.BoxGeometry(1.7, 1.25, 1.0), darkStone, -0.55, 0.84, -0.95);
  add(new THREE.CylinderGeometry(0.34, 0.5, 2.5, 6), stone, -0.55, 2.6, -1.1);
  add(new THREE.CylinderGeometry(0.42, 0.38, 0.22, 6), darkStone, -0.55, 3.9, -1.1);
  const mouth = add(new THREE.BoxGeometry(0.8, 0.5, 0.12), fire, -0.55, 0.92, -0.43);
  const embers = add(new THREE.IcosahedronGeometry(0.2, 0), fire, -0.55, 0.85, -0.34);

  // Yunque sobre un tronco, con la espada que se está forjando.
  add(new THREE.CylinderGeometry(0.34, 0.4, 0.55, 8), wood, 0.45, 0.48, 0.55);
  add(new THREE.BoxGeometry(0.34, 0.2, 0.24), iron, 0.45, 0.85, 0.55);
  add(new THREE.BoxGeometry(0.72, 0.18, 0.34), iron, 0.45, 1.03, 0.55);
  add(new THREE.ConeGeometry(0.13, 0.42, 5), iron, 0.02, 1.03, 0.55, [0, 0, Math.PI / 2]);
  add(new THREE.BoxGeometry(0.95, 0.035, 0.1), steel, 0.6, 1.14, 0.55, [0, 0.35, 0]);

  // Armas terminadas contra el poste, y balde de agua.
  add(new THREE.BoxGeometry(0.09, 1.25, 0.03), steel, 1.35, 0.95, -0.1, [0.22, 0, 0.08]);
  add(new THREE.BoxGeometry(0.34, 0.06, 0.07), iron, 1.35, 0.5, -0.02, [0.22, 0, 0.08]);
  add(new THREE.CylinderGeometry(0.06, 0.06, 1.7, 5), wood, 1.32, 1.05, 0.35, [0.18, 0, -0.06]);
  add(new THREE.ConeGeometry(0.1, 0.32, 4), steel, 1.38, 2.04, 0.2, [0.18, 0, -0.06]);
  add(new THREE.CylinderGeometry(0.34, 0.28, 0.5, 8), wood, -1.2, 0.46, 0.75);
  add(new THREE.CylinderGeometry(0.29, 0.29, 0.04, 8), mat(0x3f7fa8, 0.2), -1.2, 0.7, 0.75);

  const clickProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(2.4, 2.4, 3.6, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  clickProxy.position.y = 1.8;
  clickProxy.userData.foundationId = 'smithy';
  group.add(clickProxy);

  return { group, clickProxy, fires: [mouth, embers] };
}

// El fuego respira; de noche se nota más.
export function animateSmithy(model: SmithyModel, elapsed: number, nightBlend: number): void {
  const glow = 0.85 + nightBlend * 0.9 + Math.sin(elapsed * 7.3) * 0.12 + Math.sin(elapsed * 12.7) * 0.08;
  (model.fires[0].material as THREE.MeshStandardMaterial).emissiveIntensity = glow;
}
