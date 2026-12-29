// ============================================================================
// BASTIÓN DEL ALBA — Procedural Low-Poly 3D Models (Composite 3-12 Part Groups)
// All materials use MeshStandardMaterial({ flatShading: true }) with varied
// roughness/metalness, bottom-center pivots, and soft radial contact shadows.
// ============================================================================

import * as THREE from 'three';
import { ENEMIES } from './config';
import { COMMANDERS } from './phase4Data';
import type { AllyUnitType, BuildingType, ChestTier, CommanderId, EnemyType, WeaponId } from './types';

// ----------------------------------------------------------------------------
// Shared Procedural Textures (Zero External Assets)
// ----------------------------------------------------------------------------

let cachedShadowTex: THREE.CanvasTexture | null = null;
let cachedBumpTex: THREE.CanvasTexture | null = null;

export function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedShadowTex) return cachedShadowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(6, 10, 14, 0.62)');
  grad.addColorStop(0.55, 'rgba(6, 10, 14, 0.28)');
  grad.addColorStop(1, 'rgba(6, 10, 14, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  cachedShadowTex = new THREE.CanvasTexture(canvas);
  cachedShadowTex.needsUpdate = true;
  return cachedShadowTex;
}

export function getSurfaceBumpTexture(): THREE.CanvasTexture {
  if (cachedBumpTex) return cachedBumpTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 128;
    const y = Math.random() * 128;
    const v = 96 + Math.floor(Math.random() * 64);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2 + Math.random() * 4, 2 + Math.random() * 4);
  }
  cachedBumpTex = new THREE.CanvasTexture(canvas);
  cachedBumpTex.wrapS = THREE.RepeatWrapping;
  cachedBumpTex.wrapT = THREE.RepeatWrapping;
  cachedBumpTex.repeat.set(2, 2);
  cachedBumpTex.needsUpdate = true;
  return cachedBumpTex;
}

export function createContactShadow(radius: number): THREE.Mesh {
  const geo = new THREE.CircleGeometry(radius, 16);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.03;
  return mesh;
}

function makeMat(
  color: number,
  roughness = 0.75,
  metalness = 0.08,
  emissive = 0x000000,
  emissiveIntensity = 0,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    flatShading: true,
    emissive,
    emissiveIntensity,
  });
}

function setShadow(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = cast;
      c.receiveShadow = receive;
    }
  });
}

function addTorch(parent: THREE.Group, x: number, y: number, z: number, torches: THREE.Mesh[]): void {
  const stick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.08, 0.55, 5),
    makeMat(0x543822, 0.9, 0.05),
  );
  stick.position.set(x, y, z);
  parent.add(stick);

  const flame = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    makeMat(0xffb83d, 0.2, 0.0, 0xff7b1c, 0.25),
  );
  flame.position.set(x, y + 0.36, z);
  flame.userData.isTorchFlame = true;
  parent.add(flame);
  torches.push(flame);
}

// ----------------------------------------------------------------------------
// 1. HERO MODEL (Composite Knight + Swappable 3D Weapons)
// ----------------------------------------------------------------------------

export interface HeroModelRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  cape: THREE.Mesh;
  weaponSlots: Record<WeaponId, THREE.Group>;
}

export function createHeroModel(commanderId: CommanderId = 'aldric'): HeroModelRig {
  const cmdCfg = COMMANDERS[commanderId] ?? COMMANDERS.aldric;
  const root = new THREE.Group();
  root.add(createContactShadow(0.95));

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const armorMat = makeMat(
    commanderId === 'torvald' ? 0x94a3b8 : commanderId === 'lyra' ? 0x475569 : 0xcbd5e1,
    0.32,
    0.68,
  );
  const goldMat = makeMat(cmdCfg.crestColor, 0.24, 0.82);
  const tunicMat = makeMat(cmdCfg.capeColor, 0.82, 0.05);
  const capeMat = makeMat(cmdCfg.capeColor, 0.86, 0.04);
  const skinMat = makeMat(0xf0c29e, 0.78, 0.04);
  const bootMat = makeMat(0x3b2c23, 0.88, 0.08);

  // Legs
  const legGeo = new THREE.BoxGeometry(0.28, 0.62, 0.3);
  const leftLeg = new THREE.Mesh(legGeo, bootMat);
  leftLeg.position.set(-0.2, 0.31, 0);
  bodyPivot.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, bootMat);
  rightLeg.position.set(0.2, 0.31, 0);
  bodyPivot.add(rightLeg);

  // Torso (cuirass + tunic)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.32, 0.82, 6), armorMat);
  torso.position.y = 0.96;
  bodyPivot.add(torso);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.16, 6), goldMat);
  belt.position.y = 0.68;
  bodyPivot.add(belt);

  const tabard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.44), tunicMat);
  tabard.position.set(0, 0.88, 0.04);
  bodyPivot.add(tabard);

  // Pauldrons (shoulder guards)
  const pauldronGeo = new THREE.DodecahedronGeometry(0.24, 0);
  const leftPauldron = new THREE.Mesh(pauldronGeo, goldMat);
  leftPauldron.position.set(-0.46, 1.24, 0);
  bodyPivot.add(leftPauldron);

  const rightPauldron = new THREE.Mesh(pauldronGeo, goldMat);
  rightPauldron.position.set(0.46, 1.24, 0);
  bodyPivot.add(rightPauldron);

  // Cape
  const cape = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.96, 0.08), capeMat);
  cape.position.set(0, 0.86, -0.34);
  cape.rotation.x = 0.16;
  bodyPivot.add(cape);

  // Head + Knight Helm + Sun Crest
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), skinMat);
  head.position.y = 1.62;
  bodyPivot.add(head);

  const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.33, 0.34, 6), armorMat);
  helm.position.y = 1.72;
  bodyPivot.add(helm);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 0.12), makeMat(0x1b222c, 0.4, 0.5));
  visor.position.set(0, 1.65, 0.25);
  bodyPivot.add(visor);

  if (commanderId === 'torvald') {
    // Twin forged steel horns
    const hornGeo = new THREE.ConeGeometry(0.08, 0.38, 5);
    const leftHorn = new THREE.Mesh(hornGeo, goldMat);
    leftHorn.position.set(-0.28, 1.88, 0);
    leftHorn.rotation.z = 0.75;
    bodyPivot.add(leftHorn);
    const rightHorn = new THREE.Mesh(hornGeo, goldMat);
    rightHorn.position.set(0.28, 1.88, 0);
    rightHorn.rotation.z = -0.75;
    bodyPivot.add(rightHorn);
  } else if (commanderId === 'valerius') {
    // Glowing arcane halo ring above helm
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.045, 5, 10),
      makeMat(0x38bdf8, 0.2, 0.3, 0x38bdf8, 0.65),
    );
    halo.position.set(0, 2.04, 0);
    halo.rotation.x = Math.PI / 2;
    bodyPivot.add(halo);
  } else if (commanderId === 'lyra') {
    // Ranger hood + swept feather
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.42, 6), capeMat);
    hood.position.set(0, 1.94, -0.04);
    hood.rotation.x = -0.18;
    bodyPivot.add(hood);
    const feather = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.36, 4), goldMat);
    feather.position.set(0.18, 2.05, -0.1);
    feather.rotation.z = -0.5;
    bodyPivot.add(feather);
  } else if (commanderId === 'kaelen') {
    // Wolf-fang silver crest
    const wolfCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), goldMat);
    wolfCrest.scale.set(0.8, 1.35, 1.4);
    wolfCrest.position.set(0, 2.0, 0.02);
    bodyPivot.add(wolfCrest);
  } else {
    // Ser Aldric royal golden sun crest
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.44, 5), goldMat);
    crest.position.set(0, 2.02, -0.02);
    crest.rotation.x = -0.22;
    bodyPivot.add(crest);
  }

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.48, 1.18, 0);
  const leftArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.58, 0.22), armorMat);
  leftArmMesh.position.y = -0.24;
  leftArm.add(leftArmMesh);
  // Small buckler shield on left arm
  const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.09, 6), tunicMat);
  shield.rotation.z = Math.PI / 2;
  shield.position.set(-0.14, -0.34, 0.12);
  leftArm.add(shield);
  const shieldRim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.04, 5, 6), goldMat);
  shieldRim.rotation.y = Math.PI / 2;
  shieldRim.position.set(-0.17, -0.34, 0.12);
  leftArm.add(shieldRim);
  bodyPivot.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.48, 1.18, 0);
  const rightArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.58, 0.22), armorMat);
  rightArmMesh.position.y = -0.24;
  rightArm.add(rightArmMesh);
  bodyPivot.add(rightArm);

  // --- 3 Swappable 3D Weapons ---
  // 1) Royal Sword
  const swordGroup = new THREE.Group();
  swordGroup.position.set(0.04, -0.45, 0.18);
  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.32, 5), makeMat(0x523420, 0.9, 0.1));
  hilt.rotation.x = Math.PI / 2;
  swordGroup.add(hilt);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.09, 0.1), goldMat);
  guard.position.z = 0.16;
  swordGroup.add(guard);
  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.05, 1.25),
    makeMat(0xeef6ff, 0.18, 0.9, 0x3b82f6, 0.15),
  );
  blade.position.z = 0.82;
  swordGroup.add(blade);
  const bladeTip = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 4), makeMat(0xffffff, 0.15, 0.92));
  bladeTip.rotation.x = Math.PI / 2;
  bladeTip.position.z = 1.56;
  swordGroup.add(bladeTip);
  rightArm.add(swordGroup);

  // 2) Hunter Bow
  const bowGroup = new THREE.Group();
  bowGroup.position.set(0.06, -0.4, 0.28);
  const bowWoodMat = makeMat(0x8a5228, 0.78, 0.06);
  const bowArc = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.055, 5, 10, Math.PI), bowWoodMat);
  bowArc.rotation.y = Math.PI / 2;
  bowArc.rotation.x = -Math.PI / 2;
  bowGroup.add(bowArc);
  const bowString = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.12, 4), makeMat(0xf4ecd8, 0.9, 0));
  bowString.position.z = -0.02;
  bowGroup.add(bowString);
  const bowTipTop = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), goldMat);
  bowTipTop.position.set(0, 0.56, 0);
  bowGroup.add(bowTipTop);
  const bowTipBot = bowTipTop.clone();
  bowTipBot.position.set(0, -0.56, 0);
  bowGroup.add(bowTipBot);
  bowGroup.visible = false;
  rightArm.add(bowGroup);

  // 3) Arcane Staff
  const staffGroup = new THREE.Group();
  staffGroup.position.set(0.05, -0.35, 0.22);
  const staffShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.07, 1.75, 6),
    makeMat(0x462d59, 0.72, 0.2),
  );
  staffShaft.rotation.x = Math.PI / 3;
  staffShaft.position.set(0, 0.15, 0.35);
  staffGroup.add(staffShaft);
  const staffCrown = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.04, 5, 6), goldMat);
  staffCrown.position.set(0, 0.62, 1.05);
  staffGroup.add(staffCrown);
  const staffOrb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.19, 0),
    makeMat(0x63f5ff, 0.15, 0.1, 0x38bdf8, 0.9),
  );
  staffOrb.position.set(0, 0.64, 1.05);
  staffGroup.add(staffOrb);
  staffGroup.visible = false;
  rightArm.add(staffGroup);

  setShadow(bodyPivot, true, true);

  return {
    root,
    bodyPivot,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    cape,
    weaponSlots: {
      sword: swordGroup,
      bow: bowGroup,
      staff: staffGroup,
    },
  };
}

// ----------------------------------------------------------------------------
// 2. CASTLE MODEL (Levels 1 - 3, Visible Upgrades + Rooftop Turret)
// ----------------------------------------------------------------------------

export function createCastleModel(level: number, torches: THREE.Mesh[]): THREE.Group {
  const g = new THREE.Group();
  g.add(createContactShadow(6.0));

  const stoneMat = makeMat(0xc7bca8, 0.88, 0.05);
  stoneMat.bumpMap = getSurfaceBumpTexture();
  stoneMat.bumpScale = 0.08;
  const darkStone = makeMat(0x6e6960, 0.92, 0.06);
  const roofMat = makeMat(level === 3 ? 0xc98a26 : 0x1f4d94, 0.52, level === 3 ? 0.45 : 0.14);
  const goldMat = makeMat(0xf0be4a, 0.25, 0.78);
  const woodMat = makeMat(0x5e3c24, 0.88, 0.05);
  const windowMat = makeMat(0xffd275, 0.2, 0.0, 0xffaa33, 0.65);

  // Heavy foundation plinth
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(5.1, 5.6, 1.1, 8), darkStone);
  plinth.position.y = 0.55;
  g.add(plinth);

  // Main Keep body (taller at higher levels)
  const keepHeight = 3.8 + level * 1.1;
  const keep = new THREE.Mesh(new THREE.BoxGeometry(5.4, keepHeight, 5.4), stoneMat);
  keep.position.y = 1.1 + keepHeight / 2;
  g.add(keep);

  // Wooden Gatehouse Archway on front (+Z)
  const gateFrame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.4, 0.7), darkStone);
  gateFrame.position.set(0, 2.2, 2.75);
  g.add(gateFrame);
  const gateDoor = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.9, 0.78), woodMat);
  gateDoor.position.set(0, 2.0, 2.78);
  g.add(gateDoor);

  // 4 Corner Towers
  const towerHeight = 4.6 + level * 1.25;
  const corners = [
    [-2.8, -2.8],
    [2.8, -2.8],
    [-2.8, 2.8],
    [2.8, 2.8],
  ];
  corners.forEach(([cx, cz]) => {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.2, towerHeight, 7), stoneMat);
    tower.position.set(cx, 1.1 + towerHeight / 2, cz);
    g.add(tower);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.38, 2.1, 7), roofMat);
    roof.position.set(cx, 1.1 + towerHeight + 1.0, cz);
    g.add(roof);

    if (level >= 2) {
      const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), goldMat);
      finial.position.set(cx, 1.1 + towerHeight + 2.15, cz);
      g.add(finial);
    }
  });

  // Glowing castle windows
  for (let side = 0; side < 4; side++) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.9, 0.16), windowMat);
    const angle = (side * Math.PI) / 2;
    win.position.set(Math.sin(angle) * 2.72, 1.1 + keepHeight * 0.65, Math.cos(angle) * 2.72);
    win.rotation.y = angle;
    win.userData.isTorchFlame = true;
    torches.push(win);
    g.add(win);
  }

  // Central Spire & Banner
  const spireBase = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.1, 1.8, 6), stoneMat);
  spireBase.position.y = 1.1 + keepHeight + 0.9;
  g.add(spireBase);

  const spireRoof = new THREE.Mesh(new THREE.ConeGeometry(2.2, 2.8, 6), roofMat);
  spireRoof.position.y = 1.1 + keepHeight + 3.2;
  g.add(spireRoof);

  // Integrated Rooftop Turret (Levels 2 & 3)
  if (level >= 2) {
    const turretRing = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 0.55, 8), goldMat);
    turretRing.position.y = 1.1 + keepHeight + 0.35;
    g.add(turretRing);

    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(level === 3 ? 0.72 : 0.52, 0),
      makeMat(0xffe07d, 0.15, 0.2, 0xffaa2b, 0.95),
    );
    crystal.position.y = 1.1 + keepHeight + 5.1;
    crystal.userData.spinSpeed = 1.8;
    g.add(crystal);
  }

  // Front entrance torches
  addTorch(g, -1.5, 1.4, 3.25, torches);
  addTorch(g, 1.5, 1.4, 3.25, torches);

  setShadow(g, true, true);
  return g;
}

// ----------------------------------------------------------------------------
// 3. BUILDINGS (All 8 Types x Levels 1 - 3)
// ----------------------------------------------------------------------------

export function createBuildingModel(
  type: BuildingType,
  level: number,
  torches: THREE.Mesh[],
): { group: THREE.Group; animPart?: THREE.Object3D } {
  const g = new THREE.Group();
  g.add(createContactShadow(2.8));

  const stoneMat = makeMat(0x9ca3af, 0.86, 0.08);
  const darkStone = makeMat(0x646b75, 0.9, 0.08);
  const woodMat = makeMat(0x7c4d2c, 0.85, 0.04);
  const roofRed = makeMat(0xb84635, 0.72, 0.05);
  const roofBlue = makeMat(0x2d609e, 0.65, 0.12);
  const goldMat = makeMat(0xeab344, 0.26, 0.8);
  const iceMat = makeMat(0x7ee8ff, 0.18, 0.15, 0x38bdf8, 0.55);

  let animPart: THREE.Object3D | undefined;

  if (type === 'farm') {
    // Wheat patch base
    const plot = new THREE.Mesh(
      new THREE.CylinderGeometry(2.55, 2.7, 0.24, 8),
      makeMat(0xd4a442, 0.92, 0.02),
    );
    plot.position.y = 0.12;
    g.add(plot);

    // Mill tower
    const millH = 2.6 + level * 0.65;
    const millBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 1.35, millH, 6),
      makeMat(0xe8dec8, 0.84, 0.03),
    );
    millBody.position.y = 0.24 + millH / 2;
    g.add(millBody);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.15, 6), roofRed);
    roof.position.y = 0.24 + millH + 0.55;
    g.add(roof);

    // Spinning windmill blades
    const blades = new THREE.Group();
    blades.position.set(0, 0.24 + millH - 0.35, 1.05);
    const bladeLen = 1.55 + level * 0.25;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.25, 6), woodMat);
    hub.rotation.x = Math.PI / 2;
    blades.add(hub);
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = (i * Math.PI) / 2;
      const spar = new THREE.Mesh(new THREE.BoxGeometry(0.1, bladeLen, 0.08), woodMat);
      spar.position.y = bladeLen / 2;
      arm.add(spar);
      const sail = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, bladeLen * 0.72, 0.04),
        makeMat(0xf7efe0, 0.8, 0.02),
      );
      sail.position.set(0.2, bladeLen * 0.58, 0.02);
      arm.add(sail);
      blades.add(arm);
    }
    g.add(blades);
    animPart = blades;

    if (level >= 2) {
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.65, 2.0, 6), woodMat);
      silo.position.set(-1.55, 1.1, -0.5);
      g.add(silo);
      const siloCap = new THREE.Mesh(new THREE.ConeGeometry(0.72, 0.65, 6), goldMat);
      siloCap.position.set(-1.55, 2.4, -0.5);
      g.add(siloCap);
    }
    if (level === 3) {
      const trim = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.09, 5, 8), goldMat);
      trim.rotation.x = Math.PI / 2;
      trim.position.y = 0.24 + millH;
      g.add(trim);
    }
    addTorch(g, 1.35, 0.5, 1.25, torches);
  } else if (type === 'mine') {
    // Stone quarry workshop + glowing gold ore cart
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.4, 3.2), darkStone);
    base.position.y = 0.2;
    g.add(base);

    const rockArch = new THREE.Mesh(new THREE.DodecahedronGeometry(1.75 + level * 0.15, 0), stoneMat);
    rockArch.scale.set(1.1, 0.95, 0.9);
    rockArch.position.set(-0.3, 1.55, -0.4);
    g.add(rockArch);

    const beamL = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.8, 0.25), woodMat);
    beamL.position.set(-0.85, 1.2, 0.9);
    g.add(beamL);
    const beamR = beamL.clone();
    beamR.position.x = 0.85;
    g.add(beamR);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.28, 0.35), woodMat);
    lintel.position.set(0, 2.1, 0.9);
    g.add(lintel);

    const tunnel = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.5, 0.4), makeMat(0x16181e, 0.95, 0));
    tunnel.position.set(0, 1.15, 0.72);
    g.add(tunnel);

    // Gold ore nuggets
    for (let i = 0; i < level + 1; i++) {
      const ore = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32 + level * 0.05, 0),
        makeMat(0xffca42, 0.22, 0.85, 0x996500, 0.25),
      );
      ore.position.set(1.15 - i * 0.55, 0.65, 1.25);
      g.add(ore);
    }

    if (level >= 2) {
      const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 2.2 + level * 0.5, 6), darkStone);
      chimney.position.set(1.2, 1.6, -0.8);
      g.add(chimney);
    }
    addTorch(g, -1.25, 0.65, 1.2, torches);
  } else if (type === 'market') {
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.65, 0.3, 8), stoneMat);
    floor.position.y = 0.15;
    g.add(floor);

    const stall = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.15, 1.9), woodMat);
    stall.position.set(0, 0.88, 0);
    g.add(stall);

    const awning = new THREE.Mesh(
      new THREE.ConeGeometry(2.35 + level * 0.18, 1.3, 4),
      makeMat(level === 3 ? 0xd98e2b : 0xb8354b, 0.78, 0.05),
    );
    awning.rotation.y = Math.PI / 4;
    awning.position.y = 2.4 + level * 0.25;
    g.add(awning);

    // Corner posts
    [
      [-1.15, -0.85],
      [1.15, -0.85],
      [-1.15, 0.85],
      [1.15, 0.85],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.85 + level * 0.25, 5), woodMat);
      post.position.set(px, 1.2 + level * 0.12, pz);
      g.add(post);
    });

    // Gold coin emblem on roof
    const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.12, 8), goldMat);
    emblem.rotation.x = Math.PI / 2;
    emblem.position.set(0, 3.25 + level * 0.25, 0);
    g.add(emblem);
    animPart = emblem;
    addTorch(g, 1.4, 0.55, 1.15, torches);
  } else if (type === 'archer') {
    const h = 3.2 + level * 0.9;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.6, 0.7, 6), darkStone);
    base.position.y = 0.35;
    g.add(base);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.2, h, 6), stoneMat);
    shaft.position.y = 0.7 + h / 2;
    g.add(shaft);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.45, 2.3), woodMat);
    deck.position.y = 0.7 + h + 0.15;
    g.add(deck);

    // Roof canopy
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.45, 4), roofBlue);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 0.7 + h + 1.55;
    g.add(roof);

    // Supporting pillars
    [
      [-0.85, -0.85],
      [0.85, -0.85],
      [-0.85, 0.85],
      [0.85, 0.85],
    ].forEach(([px, pz]) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.95, 0.16), woodMat);
      p.position.set(px, 0.7 + h + 0.75, pz);
      g.add(p);
    });

    if (level >= 2) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.22, 2.5), goldMat);
      trim.position.y = 0.7 + h - 0.1;
      g.add(trim);
    }
    addTorch(g, 0, 0.7 + h + 0.45, 1.25, torches);
  } else if (type === 'cannon') {
    const h = 2.1 + level * 0.55;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.1, h, 8), darkStone);
    base.position.y = h / 2;
    g.add(base);

    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.92, 1.85, 0.45, 8), stoneMat);
    ring.position.y = h + 0.2;
    g.add(ring);

    // Turret swivel group
    const turret = new THREE.Group();
    turret.position.y = h + 0.65;
    const ironMat = makeMat(0x2d333b, 0.32, 0.84);
    const carriage = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.55, 1.4), woodMat);
    turret.add(carriage);

    const barrelCount = level === 3 ? 2 : 1;
    for (let b = 0; b < barrelCount; b++) {
      const offsetX = barrelCount === 2 ? (b === 0 ? -0.34 : 0.34) : 0;
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28 + level * 0.04, 0.38 + level * 0.04, 1.85 + level * 0.2, 8),
        ironMat,
      );
      barrel.rotation.x = Math.PI / 2 - 0.22;
      barrel.position.set(offsetX, 0.42, 0.65);
      turret.add(barrel);

      const band = new THREE.Mesh(new THREE.TorusGeometry(0.32 + level * 0.04, 0.05, 5, 8), goldMat);
      band.position.set(offsetX, 0.56, 1.35);
      turret.add(band);
    }
    g.add(turret);
    animPart = turret;
    addTorch(g, 1.5, h + 0.2, 0.9, torches);
  } else if (type === 'ice') {
    const h = 2.8 + level * 0.75;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.65, h, 6), makeMat(0x526b87, 0.68, 0.25));
    base.position.y = h / 2;
    g.add(base);

    // Floating spinning ice crystal spire
    const crystalGroup = new THREE.Group();
    crystalGroup.position.y = h + 1.25;
    const mainCrystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.75 + level * 0.14, 0),
      iceMat,
    );
    mainCrystal.scale.set(0.85, 1.55, 0.85);
    crystalGroup.add(mainCrystal);

    for (let i = 0; i < level + 1; i++) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), iceMat);
      const a = (i / (level + 1)) * Math.PI * 2;
      shard.position.set(Math.cos(a) * 1.15, -0.25, Math.sin(a) * 1.15);
      crystalGroup.add(shard);
    }
    g.add(crystalGroup);
    animPart = crystalGroup;
  } else if (type === 'wall') {
    const h = 2.0 + level * 0.6;
    const mainWall = new THREE.Mesh(new THREE.BoxGeometry(4.4, h, 1.45), stoneMat);
    mainWall.position.y = h / 2;
    g.add(mainWall);

    // Merlons (battlements)
    for (let i = -1.6; i <= 1.65; i += 0.8) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 1.55), darkStone);
      merlon.position.set(i, h + 0.25, 0);
      g.add(merlon);
    }

    // Reinforcing iron/gold spikes at Level 2-3
    if (level >= 2) {
      const spikeMat = level === 3 ? goldMat : makeMat(0x4b5563, 0.35, 0.78);
      for (let i = -1.4; i <= 1.45; i += 0.7) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.75, 4), spikeMat);
        spike.rotation.x = Math.PI / 2;
        spike.position.set(i, h * 0.55, 0.95);
        g.add(spike);
      }
    }
  } else if (type === 'barracks') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.35, 3.0), darkStone);
    base.position.y = 0.175;
    g.add(base);

    const hallH = 1.85 + level * 0.35;
    const hall = new THREE.Mesh(new THREE.BoxGeometry(2.9, hallH, 2.4), stoneMat);
    hall.position.y = 0.35 + hallH / 2;
    g.add(hall);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.45, 1.55, 4), roofBlue);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 0.35 + hallH + 0.78;
    g.add(roof);

    // Banner flagpole
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 5), woodMat);
    pole.position.set(1.55, 1.55, 1.25);
    g.add(pole);
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.55, 0.06),
      makeMat(level === 3 ? 0xeab344 : 0x2d68c4, 0.75, 0.1),
    );
    flag.position.set(1.98, 2.4, 1.25);
    g.add(flag);
    addTorch(g, -1.4, 0.65, 1.35, torches);
  } else if (type === 'archery_camp') {
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.7, 0.28, 8), makeMat(0x5a6b3e, 0.9, 0.04));
    floor.position.y = 0.14;
    g.add(floor);

    const greenCanvas = makeMat(level === 3 ? 0x20805c : 0x2d6e46, 0.78, 0.05);
    const tentH = 2.0 + level * 0.35;
    const tent = new THREE.Mesh(new THREE.ConeGeometry(1.95, tentH, 4), greenCanvas);
    tent.rotation.y = Math.PI / 4;
    tent.position.set(-0.35, 0.28 + tentH / 2, -0.3);
    g.add(tent);

    // Timber posts
    const post1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.8, 5), woodMat);
    post1.position.set(1.2, 1.0, 0.8);
    g.add(post1);

    // Archery Bullseye Target
    const targetStand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.45, 0.18), woodMat);
    targetStand.position.set(1.35, 0.82, -0.55);
    g.add(targetStand);
    const targetOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.14, 10), makeMat(0xf4ead2, 0.88, 0.02));
    targetOuter.rotation.x = Math.PI / 2;
    targetOuter.position.set(1.35, 1.38, -0.42);
    g.add(targetOuter);
    const targetRed = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.16, 10), makeMat(0xd93838, 0.75, 0.04));
    targetRed.rotation.x = Math.PI / 2;
    targetRed.position.set(1.35, 1.38, -0.41);
    g.add(targetRed);
    const bullseye = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.18, 8), goldMat);
    bullseye.rotation.x = Math.PI / 2;
    bullseye.position.set(1.35, 1.38, -0.4);
    g.add(bullseye);

    if (level >= 2) {
      const watchStand = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 1.1), woodMat);
      watchStand.position.set(-1.35, 1.85, 0.95);
      g.add(watchStand);
      const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), goldMat);
      finial.position.set(-0.35, 0.38 + tentH, -0.3);
      g.add(finial);
    }
    addTorch(g, 0.85, 0.55, 1.35, torches);
  } else if (type === 'stables') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.32, 3.4), makeMat(0x7d6546, 0.92, 0.03));
    base.position.y = 0.16;
    g.add(base);

    const barnH = 1.9 + level * 0.35;
    const barn = new THREE.Mesh(new THREE.BoxGeometry(2.8, barnH, 2.2), makeMat(0x8c5630, 0.86, 0.04));
    barn.position.set(-0.2, 0.32 + barnH / 2, -0.35);
    g.add(barn);

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(2.45, 1.45, 4),
      makeMat(level === 3 ? 0xc78924 : 0x9e3b2e, 0.74, 0.1),
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.set(-0.2, 0.32 + barnH + 0.72, -0.35);
    g.add(roof);

    // Paddock fence rails + golden hay bale
    const fenceCoords: Array<[number, number, number]> = [
      [1.45, 0.6, 0],
      [-1.45, 1.35, 0],
      [0.1, 1.45, Math.PI / 2],
    ];
    for (const [fx, fz, rot] of fenceCoords) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 1.55), woodMat);
      rail.position.set(fx, 0.92, fz);
      rail.rotation.y = rot;
      g.add(rail);
    }
    const hay = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.56, 0.65), makeMat(0xdcb044, 0.95, 0.02));
    hay.position.set(1.1, 0.6, 0.95);
    g.add(hay);

    if (level >= 2) {
      const crest = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.07, 5, 10, Math.PI * 1.4), goldMat);
      crest.position.set(-0.2, 0.32 + barnH - 0.1, 0.8);
      crest.rotation.z = Math.PI * 0.8;
      g.add(crest);
    }
    addTorch(g, -1.5, 0.6, 1.35, torches);
  } else if (type === 'kennel') {
    const isBearLair = level >= 2;
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(2.55, 2.75, 0.34, 8),
      isBearLair ? darkStone : makeMat(0x6e5b43, 0.92, 0.04),
    );
    base.position.y = 0.17;
    g.add(base);

    if (!isBearLair) {
      // Lv.1 War Dog Den (Timber + dark kennel archway)
      const house = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.55, 2.1), woodMat);
      house.position.set(0, 1.08, -0.2);
      g.add(house);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.15, 1.25, 4), makeMat(0x8a3a2b, 0.78, 0.05));
      roof.rotation.y = Math.PI / 4;
      roof.position.set(0, 2.48, -0.2);
      g.add(roof);
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.05, 0.25), makeMat(0x171412, 0.96, 0));
      door.position.set(0, 0.85, 0.85);
      g.add(door);
      // Bone emblem
      const bone = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.16, 0.16), makeMat(0xf0e9d8, 0.82, 0.02));
      bone.position.set(0, 1.68, 0.92);
      g.add(bone);
    } else {
      // Lv.2-3 Armored War Bear Den (Stone cavern lodge + bear-claw gold crest!)
      const denRock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.95 + (level - 2) * 0.25, 0), stoneMat);
      denRock.scale.set(1.18, 0.92, 1.02);
      denRock.position.set(0, 1.65, -0.35);
      g.add(denRock);
      const arch = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.65, 0.6), makeMat(0x16141a, 0.98, 0));
      arch.position.set(0, 1.12, 1.05);
      g.add(arch);
      const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 2.0, 0.45), darkStone);
      pillarL.position.set(-1.05, 1.25, 1.15);
      g.add(pillarL);
      const pillarR = pillarL.clone();
      pillarR.position.x = 1.05;
      g.add(pillarR);
      const crestMat = level === 3 ? goldMat : makeMat(0xc47a35, 0.35, 0.7);
      for (let c = -1; c <= 1; c++) {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.65, 4), crestMat);
        claw.position.set(c * 0.32, 2.55, 1.22);
        claw.rotation.x = 0.25;
        g.add(claw);
      }
    }
    addTorch(g, -1.45, 0.65, 1.35, torches);
    if (isBearLair) addTorch(g, 1.45, 0.65, 1.35, torches);
  } else if (type === 'infirmary') {
    // White-stone royal apothecary & healing pavilion with glowing emerald cross
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.75, 0.32, 8), stoneMat);
    floor.position.y = 0.16;
    g.add(floor);

    const wallMat = makeMat(0xeef2f6, 0.72, 0.08);
    const emeraldRoof = makeMat(level === 3 ? 0x10b981 : 0x1e7a56, 0.68, 0.12);
    const bodyH = 1.9 + level * 0.35;
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.75, bodyH, 2.35), wallMat);
    body.position.y = 0.32 + bodyH / 2;
    g.add(body);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.5, 4), emeraldRoof);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 0.32 + bodyH + 0.75;
    g.add(roof);

    // Glowing emerald healing cross emblem (rotates gently as animPart)
    const crossGroup = new THREE.Group();
    crossGroup.position.set(0, 0.32 + bodyH + 1.85, 0);
    const healMat = makeMat(0x4ade80, 0.25, 0.2, 0x22c55e, 1.15);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.82, 0.22), healMat);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.24, 0.22), healMat);
    crossGroup.add(crossV, crossH);
    g.add(crossGroup);
    animPart = crossGroup;

    // Ground healing aura ring
    const auraRing = new THREE.Mesh(
      new THREE.RingGeometry(2.65, 2.95, 20),
      makeMat(0x4ade80, 0.4, 0.1, 0x22c55e, 0.75),
    );
    auraRing.rotation.x = -Math.PI / 2;
    auraRing.position.y = 0.08;
    g.add(auraRing);
    addTorch(g, 1.4, 0.6, 1.25, torches);
  } else if (type === 'spike_trap') {
    // Ground timber-and-iron spike pit trap
    const frameMat = makeMat(0x4b3828, 0.88, 0.08);
    const metalMat = level === 3 ? goldMat : makeMat(0x94a3b8, 0.3, 0.82);
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.22, 3.8), frameMat);
    base.position.y = 0.11;
    g.add(base);

    const innerPit = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.26, 3.25), darkStone);
    innerPit.position.y = 0.12;
    g.add(innerPit);

    const grid = level === 3 ? 4 : 3;
    const spikeH = 0.85 + level * 0.18;
    for (let ix = 0; ix < grid; ix++) {
      for (let iz = 0; iz < grid; iz++) {
        const sx = -1.2 + (ix / (grid - 1)) * 2.4;
        const sz = -1.2 + (iz / (grid - 1)) * 2.4;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.18, spikeH, 4), metalMat);
        spike.position.set(sx, 0.22 + spikeH / 2, sz);
        g.add(spike);
      }
    }
  } else if (type === 'ballista_tower') {
    // Tall stone bastion with rotating heavy torsion ballista turret
    const h = 2.6 + level * 0.65;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.9, h, 6), stoneMat);
    base.position.y = h / 2;
    g.add(base);

    const platform = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.75, 0.42, 6), darkStone);
    platform.position.y = h + 0.21;
    g.add(platform);

    const turret = new THREE.Group();
    turret.position.y = h + 0.62;
    const ironMat = makeMat(0x3a424d, 0.32, 0.82);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.38, 2.25), woodMat);
    stock.position.set(0, 0.25, 0.25);
    turret.add(stock);

    // Wide torsion bow arms
    const armL = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.22, 0.22), level === 3 ? goldMat : woodMat);
    armL.position.set(-0.78, 0.34, 0.92);
    armL.rotation.y = 0.28;
    turret.add(armL);
    const armR = armL.clone();
    armR.position.x = 0.78;
    armR.rotation.y = -0.28;
    turret.add(armR);

    // Loaded giant steel bolt
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.1, 5), ironMat);
    bolt.rotation.x = Math.PI / 2;
    bolt.position.set(0, 0.48, 0.52);
    turret.add(bolt);
    const boltTip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.45, 4), goldMat);
    boltTip.rotation.x = Math.PI / 2;
    boltTip.position.set(0, 0.48, 1.65);
    turret.add(boltTip);

    g.add(turret);
    animPart = turret;
    addTorch(g, -1.4, h + 0.25, 0.9, torches);
  } else if (type === 'brazier_tower') {
    // Iron-clad fire tower topped by blazing ember cauldron
    const h = 2.7 + level * 0.65;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.85, h, 8), darkStone);
    base.position.y = h / 2;
    g.add(base);

    const ironMat = makeMat(0x2c3038, 0.38, 0.78);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 0.95, 0.95, 8), ironMat);
    bowl.position.y = h + 0.48;
    g.add(bowl);

    // Blazing fire core (animPart pulses/spins)
    const flameGroup = new THREE.Group();
    flameGroup.position.y = h + 1.15;
    const fireMat = makeMat(0xff6b1a, 0.3, 0.05, 0xff4500, 1.45);
    const coreMat = makeMat(0xffe066, 0.2, 0.05, 0xffb703, 1.55);
    const mainFlame = new THREE.Mesh(new THREE.OctahedronGeometry(0.88 + level * 0.12, 0), fireMat);
    mainFlame.scale.set(0.95, 1.4, 0.95);
    flameGroup.add(mainFlame);
    const innerFlame = new THREE.Mesh(new THREE.OctahedronGeometry(0.52, 0), coreMat);
    innerFlame.position.y = 0.25;
    flameGroup.add(innerFlame);
    g.add(flameGroup);
    animPart = flameGroup;
    addTorch(g, 1.35, h + 0.2, 0.95, torches);
  } else if (type === 'war_banner') {
    // Heroic Casa Vaelor War Standard granting damage aura
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.85, 0.75, 6), stoneMat);
    plinth.position.y = 0.375;
    g.add(plinth);

    const poleH = 4.4 + level * 0.65;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, poleH, 6), level >= 2 ? goldMat : woodMat);
    pole.position.y = 0.75 + poleH / 2;
    g.add(pole);

    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.14), goldMat);
    crossBar.position.y = 0.75 + poleH - 0.35;
    g.add(crossBar);

    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), goldMat);
    finial.position.y = 0.75 + poleH + 0.25;
    g.add(finial);

    // Waving crimson & gold war standard cloth (animPart)
    const clothGroup = new THREE.Group();
    clothGroup.position.set(0, 0.75 + poleH - 0.42, 0);
    const bannerCloth = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 2.15, 0.09),
      makeMat(level === 3 ? 0xd97706 : 0xb91c1c, 0.65, 0.15, 0x7f1d1d, 0.35),
    );
    bannerCloth.position.y = -1.1;
    clothGroup.add(bannerCloth);
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), goldMat);
    crest.scale.set(1, 1.25, 0.3);
    crest.position.set(0, -1.0, 0.08);
    clothGroup.add(crest);
    g.add(clothGroup);
    animPart = clothGroup;

    // Warm golden aura ring on the ground
    const aura = new THREE.Mesh(
      new THREE.RingGeometry(2.3, 2.65, 20),
      makeMat(0xfbbf24, 0.3, 0.4, 0xf59e0b, 0.8),
    );
    aura.rotation.x = -Math.PI / 2;
    aura.position.y = 0.08;
    g.add(aura);
    addTorch(g, -1.1, 0.8, 1.0, torches);
    addTorch(g, 1.1, 0.8, 1.0, torches);
  } else if (type === 'sanctuary') {
    // Arcane Chapel training Clerics & Battle Mages
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.35, 3.2), stoneMat);
    base.position.y = 0.175;
    g.add(base);

    const naveH = 2.1 + level * 0.45;
    const nave = new THREE.Mesh(new THREE.BoxGeometry(2.6, naveH, 2.5), makeMat(0xdbd5c8, 0.76, 0.06));
    nave.position.y = 0.35 + naveH / 2;
    g.add(nave);

    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(1.95, 2.2 + level * 0.35, 4),
      makeMat(level === 3 ? 0x7c3aed : 0x4f46e5, 0.65, 0.18),
    );
    spire.rotation.y = Math.PI / 4;
    spire.position.y = 0.35 + naveH + 1.1 + level * 0.17;
    g.add(spire);

    // Floating arcane focus crystal
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45 + level * 0.08, 0),
      makeMat(0xa78bfa, 0.2, 0.3, 0x8b5cf6, 1.25),
    );
    orb.position.set(0, 0.35 + naveH + 2.45 + level * 0.35, 0);
    g.add(orb);
    animPart = orb;
    addTorch(g, -1.35, 0.65, 1.35, torches);
    addTorch(g, 1.35, 0.65, 1.35, torches);
  } else if (type === 'siege_workshop') {
    // Timber engineering crane & wheelwright workshop for Mobile Ballistas
    const floor = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.32, 3.5), darkStone);
    floor.position.y = 0.16;
    g.add(floor);

    const shed = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8 + level * 0.3, 2.2), woodMat);
    shed.position.set(-0.35, 0.32 + (1.8 + level * 0.3) / 2, -0.35);
    g.add(shed);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.35, 1.35, 4), makeMat(0x57534e, 0.8, 0.12));
    roof.rotation.y = Math.PI / 4;
    roof.position.set(-0.35, 0.32 + 1.8 + level * 0.3 + 0.68, -0.35);
    g.add(roof);

    // Crane arm & spare spoked siege wheel
    const cranePost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.8 + level * 0.3, 5), woodMat);
    cranePost.position.set(1.35, 1.55, 0.85);
    g.add(cranePost);
    const craneBeam = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 0.18), woodMat);
    craneBeam.position.set(0.85, 2.85 + level * 0.3, 0.85);
    g.add(craneBeam);

    const wheel = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.1, 6, 10),
      level === 3 ? goldMat : woodMat,
    );
    wheel.position.set(1.35, 0.88, -0.75);
    wheel.rotation.y = Math.PI / 2;
    g.add(wheel);
    addTorch(g, -1.5, 0.65, 1.35, torches);
  }

  setShadow(g, true, true);
  return { group: g, animPart };
}

// ----------------------------------------------------------------------------
// 4. ALLIED ARMY UNIT MODELS — 12 Iconic Casa Vaelor Troops (1★–3★ Visual Evolution!)
// 1★: Rustic forest-green tunic & timber/iron gear
// 2★: Reinforced leather pauldrons, steel helms & steel weapons
// 3★: Gleaming silver/gold plate armor, flowing royal cloaks & gilded crests!
// ----------------------------------------------------------------------------

export function createAllyUnitModel(unitType: AllyUnitType, level = 1): THREE.Group {
  const g = new THREE.Group();
  const lv = Math.max(1, Math.min(3, Math.floor(level)));

  // Casa Vaelor 1★ -> 2★ -> 3★ Visual Evolution Material Palette
  const tunicMat =
    lv === 1
      ? makeMat(0x2f6e3e, 0.86, 0.04) // 1★ Rustic Casa Vaelor Green Tunic
      : lv === 2
        ? makeMat(0x25537a, 0.62, 0.25) // 2★ Reinforced Steel-Blue Guard Mail
        : makeMat(0xd4dce6, 0.28, 0.72); // 3★ Gleaming Silver Plate Armor!
  const accentMat =
    lv === 1
      ? makeMat(0x7c5332, 0.86, 0.06) // 1★ Leather
      : lv === 2
        ? makeMat(0x9aa8b8, 0.35, 0.72) // 2★ Polished Steel
        : makeMat(0xebb942, 0.24, 0.84); // 3★ Royal Gold Trim!
  const capeMat = makeMat(lv === 3 ? 0xb91c1c : 0x1e5c3a, 0.78, 0.06);
  const skinMat = makeMat(0xf0c29e, 0.78, 0.04);
  const woodMat = makeMat(0x7c4b27, 0.85, 0.05);
  const steelMat = makeMat(0xcbd5e1, 0.26, 0.82);
  const goldMat = makeMat(0xe8b948, 0.24, 0.84);

  const addStarGear = (hasPauldrons = true, hasCape = true, headY = 1.32) => {
    if (lv >= 2 && hasPauldrons) {
      const pGeo = new THREE.BoxGeometry(0.18, 0.16, 0.24);
      const pL = new THREE.Mesh(pGeo, accentMat);
      pL.position.set(-0.32, headY - 0.32, 0);
      const pR = pL.clone();
      pR.position.x = 0.32;
      g.add(pL, pR);
    }
    if (lv === 3) {
      if (hasCape) {
        const cape = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.78, 0.07), capeMat);
        cape.position.set(0, headY - 0.62, -0.26);
        cape.rotation.x = 0.16;
        g.add(cape);
      }
      const plume = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.32, 4), goldMat);
      plume.position.set(0, headY + 0.3, -0.02);
      g.add(plume);
    }
  };

  if (unitType === 'shield_infantry') {
    g.add(createContactShadow(0.7));
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.27, 0.78, 6), tunicMat);
    torso.position.y = 0.74;
    g.add(torso);

    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), lv === 1 ? skinMat : accentMat);
    head.position.y = 1.32;
    g.add(head);

    if (lv >= 2) {
      const helm = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.28, 6), accentMat);
      helm.position.y = 1.48;
      g.add(helm);
    }
    addStarGear(true, true, 1.32);

    // Tall Tower Shield (signature silhouette!)
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.82, 0.56), lv === 1 ? woodMat : accentMat);
    shield.position.set(-0.38, 0.78, 0.22);
    g.add(shield);
    const shieldBoss = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), goldMat);
    shieldBoss.position.set(-0.47, 0.78, 0.22);
    g.add(shieldBoss);

    // Short Gladius
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.14), steelMat);
    blade.position.set(0.36, 0.86, 0.26);
    blade.rotation.x = 0.6;
    g.add(blade);
  } else if (unitType === 'pikeman') {
    g.add(createContactShadow(0.66));
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.25, 0.76, 6), tunicMat);
    torso.position.y = 0.74;
    g.add(torso);

    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.21, 0), lv === 1 ? skinMat : steelMat);
    head.position.y = 1.31;
    g.add(head);

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.08, 6), accentMat);
    brim.position.y = 1.44;
    g.add(brim);
    addStarGear(true, true, 1.31);

    // Extra-long Anti-Heavy Pike + Pennant
    const pike = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.35, 5), woodMat);
    pike.rotation.x = 0.52;
    pike.position.set(0.32, 1.24, 0.45);
    g.add(pike);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.42, 4), lv === 3 ? goldMat : steelMat);
    tip.rotation.x = 0.52;
    tip.position.set(0.32, 2.22, 1.05);
    g.add(tip);
  } else if (unitType === 'shock_swordsman') {
    g.add(createContactShadow(0.68));
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.24, 0.78, 6), tunicMat);
    torso.position.y = 0.75;
    g.add(torso);

    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), lv === 1 ? skinMat : steelMat);
    head.position.y = 1.32;
    g.add(head);
    addStarGear(true, true, 1.32);

    // Twin Heavy Blades (high-DPS flanker silhouette!)
    const bladeGeo = new THREE.BoxGeometry(0.09, 0.95, 0.16);
    const bladeL = new THREE.Mesh(bladeGeo, lv === 3 ? goldMat : steelMat);
    bladeL.position.set(-0.36, 0.92, 0.32);
    bladeL.rotation.x = 0.78;
    bladeL.rotation.z = 0.18;
    const bladeR = new THREE.Mesh(bladeGeo, lv === 3 ? goldMat : steelMat);
    bladeR.position.set(0.36, 0.92, 0.32);
    bladeR.rotation.x = 0.78;
    bladeR.rotation.z = -0.18;
    g.add(bladeL, bladeR);
  } else if (unitType === 'archer') {
    g.add(createContactShadow(0.6));
    const cloak = lv === 3 ? makeMat(0x1e6b4a, 0.65, 0.18) : makeMat(0x2b7346, 0.82, 0.04);
    const torso = new THREE.Mesh(new THREE.ConeGeometry(0.33, 0.92, 6), cloak);
    torso.position.y = 0.68;
    g.add(torso);

    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.21, 0), skinMat);
    head.position.y = 1.3;
    g.add(head);

    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.38, 6), lv === 3 ? goldMat : cloak);
    hood.position.set(0, 1.5, -0.04);
    hood.rotation.x = -0.22;
    g.add(hood);
    addStarGear(true, false, 1.3);

    const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.56, 5), woodMat);
    quiver.position.set(-0.18, 0.96, -0.24);
    quiver.rotation.z = 0.3;
    g.add(quiver);

    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 5, 8, Math.PI), lv === 3 ? goldMat : woodMat);
    bow.rotation.y = Math.PI / 2;
    bow.rotation.x = -Math.PI / 2;
    bow.position.set(0.3, 0.88, 0.32);
    g.add(bow);
  } else if (unitType === 'crossbowman') {
    g.add(createContactShadow(0.64));
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.78, 6), tunicMat);
    torso.position.y = 0.74;
    g.add(torso);

    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.21, 0), steelMat);
    head.position.y = 1.31;
    g.add(head);
    addStarGear(true, true, 1.31);

    // Heavy Arbalest Crossbow
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.82), woodMat);
    stock.position.set(0.26, 0.92, 0.45);
    g.add(stock);
    const prod = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.09, 0.11), lv === 3 ? goldMat : steelMat);
    prod.position.set(0.26, 0.95, 0.74);
    g.add(prod);
  } else if (unitType === 'scout_rider' || unitType === 'heavy_knight') {
    const isHeavy = unitType === 'heavy_knight';
    const scale = isHeavy ? (lv === 3 ? 1.15 : 1.08) : 0.94;
    g.add(createContactShadow(1.12 * scale));

    const horseMat = makeMat(isHeavy ? (lv === 3 ? 0xeef2f7 : 0x4b3b34) : 0x7c4e2e, 0.78, 0.08);
    const maneMat = makeMat(0x231812, 0.9, 0.04);
    const bardingMat = lv === 3 ? goldMat : isHeavy ? steelMat : tunicMat;

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 1.48), horseMat);
    body.position.set(0, 0.95, 0);
    g.add(body);

    if (isHeavy || lv >= 2) {
      const barding = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.44, 1.54), bardingMat);
      barding.position.set(0, 1.02, 0.02);
      g.add(barding);
    }

    const legGeo = new THREE.BoxGeometry(0.16, 0.72, 0.18);
    [
      [-0.24, -0.52],
      [0.24, -0.52],
      [-0.24, 0.52],
      [0.24, 0.52],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(legGeo, horseMat);
      leg.position.set(lx, 0.36, lz);
      g.add(leg);
    });

    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.72, 0.36), horseMat);
    neck.position.set(0, 1.38, 0.66);
    neck.rotation.x = 0.36;
    g.add(neck);

    const horseHead = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 0.58), isHeavy ? bardingMat : horseMat);
    horseHead.position.set(0, 1.62, 0.96);
    horseHead.rotation.x = 0.25;
    g.add(horseHead);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.58, 0.16), maneMat);
    tail.position.set(0, 0.92, -0.82);
    tail.rotation.x = -0.35;
    g.add(tail);

    const riderTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.23, 0.68, 6), tunicMat);
    riderTorso.position.set(0, 1.72, -0.04);
    g.add(riderTorso);

    const riderHelm = new THREE.Mesh(new THREE.IcosahedronGeometry(0.21, 0), isHeavy || lv >= 2 ? steelMat : skinMat);
    riderHelm.position.set(0, 2.22, -0.04);
    g.add(riderHelm);

    if (isHeavy || lv === 3) {
      const crest = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.35, 4), goldMat);
      crest.position.set(0, 2.5, -0.04);
      g.add(crest);
      const cape = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.75, 0.08), capeMat);
      cape.position.set(0, 1.68, -0.36);
      cape.rotation.x = 0.32;
      g.add(cape);
    }

    if (isHeavy) {
      const lance = new THREE.Mesh(new THREE.ConeGeometry(0.075, 2.35, 5), lv === 3 ? goldMat : steelMat);
      lance.rotation.x = Math.PI / 2 - 0.1;
      lance.position.set(0.36, 1.68, 0.96);
      g.add(lance);
      const shield = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.65, 0.45), accentMat);
      shield.position.set(-0.38, 1.7, 0.18);
      g.add(shield);
    } else {
      const saber = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.12), steelMat);
      saber.position.set(0.34, 1.82, 0.36);
      saber.rotation.x = 0.65;
      g.add(saber);
    }
    g.scale.setScalar(scale);
  } else if (unitType === 'war_dog') {
    g.add(createContactShadow(0.65));
    const fur = makeMat(lv === 3 ? 0x3b302a : 0x524034, 0.88, 0.04);
    const belly = makeMat(0x876c54, 0.88, 0.04);
    const collar = makeMat(lv === 3 ? 0xe8b948 : 0xc93030, 0.45, 0.45);

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.92), fur);
    body.position.set(0, 0.56, 0);
    g.add(body);

    if (lv >= 2) {
      const vest = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.24, 0.54), accentMat);
      vest.position.set(0, 0.68, 0.06);
      g.add(vest);
    }

    const legGeo = new THREE.BoxGeometry(0.11, 0.42, 0.12);
    [
      [-0.14, -0.32],
      [0.14, -0.32],
      [-0.14, 0.32],
      [0.14, 0.32],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(legGeo, belly);
      leg.position.set(lx, 0.21, lz);
      g.add(leg);
    });

    const collarMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.12, 6), collar);
    collarMesh.rotation.x = Math.PI / 2;
    collarMesh.position.set(0, 0.68, 0.44);
    g.add(collarMesh);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.36), fur);
    head.position.set(0, 0.78, 0.56);
    g.add(head);

    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.24), belly);
    snout.position.set(0, 0.72, 0.78);
    g.add(snout);

    const earGeo = new THREE.ConeGeometry(0.07, 0.22, 4);
    const earL = new THREE.Mesh(earGeo, fur);
    earL.position.set(-0.12, 0.98, 0.54);
    const earR = earL.clone();
    earR.position.x = 0.12;
    g.add(earL, earR);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.38, 4), fur);
    tail.rotation.x = -0.7;
    tail.position.set(0, 0.74, -0.54);
    g.add(tail);
  } else if (unitType === 'war_bear') {
    const scale = lv >= 3 ? 1.15 : 1.02;
    g.add(createContactShadow(1.22 * scale));
    const fur = makeMat(lv >= 3 ? 0x3b2c25 : 0x5c3e2b, 0.9, 0.04);
    const snoutMat = makeMat(0x8c684d, 0.86, 0.04);
    const plateMat = lv >= 3 ? goldMat : makeMat(0xb8763a, 0.35, 0.72);

    const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.84, 0), fur);
    torso.scale.set(1.05, 0.92, 1.38);
    torso.position.set(0, 1.05, 0);
    g.add(torso);

    const legGeo = new THREE.BoxGeometry(0.32, 0.72, 0.34);
    [
      [-0.46, -0.58],
      [0.46, -0.58],
      [-0.48, 0.56],
      [0.48, 0.56],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(legGeo, fur);
      leg.position.set(lx, 0.36, lz);
      g.add(leg);
    });

    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 0), fur);
    head.position.set(0, 1.32, 0.98);
    g.add(head);

    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.36), snoutMat);
    snout.position.set(0, 1.22, 1.38);
    g.add(snout);

    const earGeo = new THREE.DodecahedronGeometry(0.14, 0);
    const earL = new THREE.Mesh(earGeo, fur);
    earL.position.set(-0.32, 1.66, 0.92);
    const earR = earL.clone();
    earR.position.x = 0.32;
    g.add(earL, earR);

    const backPlate = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.32, 0.98), plateMat);
    backPlate.position.set(0, 1.56, 0.14);
    g.add(backPlate);

    const browPlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.42), plateMat);
    browPlate.position.set(0, 1.62, 1.08);
    g.add(browPlate);
    g.scale.setScalar(scale);
  } else if (unitType === 'cleric') {
    // Emerald & white Healing Cleric with glowing restoration staff
    g.add(createContactShadow(0.64));
    const robeMat = makeMat(lv === 3 ? 0xf8fafc : 0xe2e8f0, 0.72, 0.08);
    const emeraldTrim = makeMat(0x10b981, 0.45, 0.25, 0x059669, 0.5);
    const robe = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.02, 6), robeMat);
    robe.position.y = 0.65;
    g.add(robe);

    const stole = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.72, 0.34), emeraldTrim);
    stole.position.y = 0.85;
    g.add(stole);

    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.21, 0), skinMat);
    head.position.y = 1.32;
    g.add(head);

    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.29, 0.42, 6), lv === 3 ? goldMat : emeraldTrim);
    hood.position.set(0, 1.52, -0.04);
    g.add(hood);

    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.65, 5), goldMat);
    staff.position.set(0.36, 0.96, 0.24);
    g.add(staff);
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      makeMat(0x4ade80, 0.2, 0.1, 0x22c55e, 1.35),
    );
    crystal.position.set(0.36, 1.88, 0.24);
    g.add(crystal);
  } else if (unitType === 'battle_mage') {
    // Violet & gold Arcane Battle Mage with floating spell crystal
    g.add(createContactShadow(0.66));
    const robeMat = makeMat(lv === 3 ? 0x6d28d9 : 0x4c1d95, 0.7, 0.15);
    const robe = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.04, 6), robeMat);
    robe.position.y = 0.66;
    g.add(robe);

    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.21, 0), skinMat);
    head.position.y = 1.32;
    g.add(head);

    // Classic pointed wizard hat
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.4, 0.07, 6), robeMat);
    brim.position.y = 1.48;
    const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.56, 6), lv === 3 ? goldMat : robeMat);
    hatCone.position.set(0, 1.78, -0.05);
    hatCone.rotation.x = -0.18;
    g.add(brim, hatCone);
    addStarGear(true, false, 1.32);

    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.7, 5), woodMat);
    staff.position.set(0.36, 0.98, 0.28);
    g.add(staff);
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      makeMat(0xc084fc, 0.18, 0.2, 0xa855f7, 1.45),
    );
    orb.position.set(0.36, 1.92, 0.28);
    g.add(orb);
  } else {
    // MOBILE BALLISTA — Wheeled expedition siege carriage!
    const scale = lv === 3 ? 1.12 : 1.0;
    g.add(createContactShadow(1.25 * scale));
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.34, 1.75), woodMat);
    chassis.position.set(0, 0.65, 0);
    g.add(chassis);

    // 4 spoked wheels
    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.16, 8);
    const wheelMat = lv === 3 ? goldMat : woodMat;
    [
      [-0.66, -0.58],
      [0.66, -0.58],
      [-0.66, 0.58],
      [0.66, 0.58],
    ].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.42, wz);
      g.add(w);
    });

    // Torsion bow arms + giant iron bolt
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.18), lv >= 2 ? accentMat : woodMat);
    armL.position.set(-0.62, 1.02, 0.55);
    armL.rotation.y = 0.25;
    const armR = armL.clone();
    armR.position.x = 0.62;
    armR.rotation.y = -0.25;
    g.add(armL, armR);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 1.85), woodMat);
    rail.position.set(0, 0.98, 0.18);
    g.add(rail);

    const bolt = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.45, 4), lv === 3 ? goldMat : steelMat);
    bolt.rotation.x = Math.PI / 2;
    bolt.position.set(0, 1.16, 0.62);
    g.add(bolt);

    // Engineer crewman standing behind the carriage
    const crewTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.6, 6), tunicMat);
    crewTorso.position.set(0, 0.85, -1.05);
    const crewHead = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 0), lv >= 2 ? steelMat : skinMat);
    crewHead.position.set(0, 1.32, -1.05);
    g.add(crewTorso, crewHead);
    g.scale.setScalar(scale);
  }

  setShadow(g, true, true);
  return g;
}

// ----------------------------------------------------------------------------
// 5. ENEMY & BOSS MODELS (Distinct Low-Poly Silhouettes + Hit-Flash Ready)
// ----------------------------------------------------------------------------

export interface EnemyModelRig {
  root: THREE.Group;
  visualGroup: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
}

export function createEnemyModel(type: EnemyType): EnemyModelRig {
  const cfg = ENEMIES[type];
  const root = new THREE.Group();
  root.add(createContactShadow(cfg.radius * 1.15));

  const visualGroup = new THREE.Group();
  root.add(visualGroup);

  const glowingAccent =
    cfg.isBoss || type === 'wraith' || type === 'mage' || type === 'shaman' || type === 'pyromancer';
  const primaryMat = makeMat(cfg.primaryColor, 0.72, cfg.isBoss || type === 'shieldbearer' ? 0.34 : 0.08);
  const secondaryMat = makeMat(cfg.secondaryColor, 0.85, type === 'shieldbearer' ? 0.38 : 0.12);
  const accentMat = makeMat(
    cfg.accentColor,
    0.25,
    0.22,
    cfg.accentColor,
    glowingAccent ? 0.9 : 0.16,
  );
  const materials = [primaryMat, secondaryMat, accentMat];

  if (type === 'goblin') {
    const body = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), primaryMat);
    body.position.y = 0.62;
    visualGroup.add(body);
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 0), primaryMat);
    head.position.set(0, 1.1, 0.08);
    visualGroup.add(head);
    const earGeo = new THREE.ConeGeometry(0.11, 0.36, 4);
    const earL = new THREE.Mesh(earGeo, primaryMat);
    earL.rotation.z = 1.1;
    earL.position.set(-0.36, 1.16, 0.05);
    visualGroup.add(earL);
    const earR = new THREE.Mesh(earGeo, primaryMat);
    earR.rotation.z = -1.1;
    earR.position.set(0.36, 1.16, 0.05);
    visualGroup.add(earR);
    const sack = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), secondaryMat);
    sack.position.set(0, 0.72, -0.35);
    visualGroup.add(sack);
    const dagger = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.55), accentMat);
    dagger.position.set(0.38, 0.68, 0.35);
    visualGroup.add(dagger);
  } else if (type === 'orc') {
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.92, 0.58), primaryMat);
    torso.position.y = 0.92;
    visualGroup.add(torso);
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.28, 0.64), secondaryMat);
    pauldron.position.y = 1.26;
    visualGroup.add(pauldron);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.46, 0.46), primaryMat);
    head.position.set(0, 1.62, 0.04);
    visualGroup.add(head);
    const helmet = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.34, 5), accentMat);
    helmet.position.set(0, 1.95, 0.04);
    visualGroup.add(helmet);
    const axeHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.35, 5), secondaryMat);
    axeHandle.rotation.x = Math.PI / 3;
    axeHandle.position.set(0.58, 0.98, 0.42);
    visualGroup.add(axeHandle);
    const axeHead = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.44), accentMat);
    axeHead.position.set(0.58, 1.25, 0.95);
    visualGroup.add(axeHead);
  } else if (type === 'skirmisher') {
    // Agile tribal javelin thrower with feathered mohawk crest + quiver + raised javelin
    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.42), secondaryMat);
    legs.position.y = 0.32;
    visualGroup.add(legs);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.85, 6), primaryMat);
    torso.position.y = 0.95;
    visualGroup.add(torso);
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 0), primaryMat);
    head.position.set(0, 1.56, 0.04);
    visualGroup.add(head);
    // Feathered war crest
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.52), accentMat);
    crest.position.set(0, 1.88, -0.04);
    visualGroup.add(crest);
    // Back quiver of javelins
    const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.78, 5), secondaryMat);
    quiver.rotation.z = 0.32;
    quiver.position.set(-0.22, 1.15, -0.34);
    visualGroup.add(quiver);
    // Raised throwing javelin in right hand
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.8, 5), secondaryMat);
    shaft.rotation.x = Math.PI / 2.2;
    shaft.position.set(0.46, 1.38, 0.32);
    visualGroup.add(shaft);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.38, 4), accentMat);
    tip.rotation.x = Math.PI / 2.2;
    tip.position.set(0.46, 1.48, 1.28);
    visualGroup.add(tip);
  } else if (type === 'crossbowman') {
    // Iron Legion ranged marksman with sloped helm & wide horizontal T-crossbow
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.96, 0.48), primaryMat);
    torso.position.y = 0.86;
    visualGroup.add(torso);
    const cloak = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.88, 0.14), secondaryMat);
    cloak.position.set(0, 0.84, -0.28);
    visualGroup.add(cloak);
    const helm = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.52, 6), secondaryMat);
    helm.position.set(0, 1.66, 0);
    visualGroup.add(helm);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.12), accentMat);
    visor.position.set(0, 1.5, 0.25);
    visualGroup.add(visor);
    // Wide horizontal T-Crossbow
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.05), secondaryMat);
    stock.position.set(0.24, 1.08, 0.58);
    visualGroup.add(stock);
    const prod = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.09, 0.12), accentMat);
    prod.position.set(0.24, 1.1, 0.92);
    visualGroup.add(prod);
  } else if (type === 'shieldbearer') {
    // Heavy Iron Legion Vanguard carrying a massive frontal tower shield (blocks 45% ranged!)
    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.62, 0.62), secondaryMat);
    legs.position.y = 0.34;
    visualGroup.add(legs);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.04, 0.68), primaryMat);
    torso.position.y = 1.08;
    visualGroup.add(torso);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.48, 0.5), secondaryMat);
    head.position.set(0, 1.84, 0.04);
    visualGroup.add(head);
    const plume = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.56), accentMat);
    plume.position.set(0, 2.2, -0.02);
    visualGroup.add(plume);
    // Massive Frontal Tower Shield
    const shield = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.55, 0.18), secondaryMat);
    shield.position.set(-0.22, 1.02, 0.58);
    visualGroup.add(shield);
    const shieldStripe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.38, 0.22), accentMat);
    shieldStripe.position.set(-0.22, 1.02, 0.6);
    visualGroup.add(shieldStripe);
    // Short gladius in right hand
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.95), accentMat);
    blade.position.set(0.64, 0.96, 0.55);
    visualGroup.add(blade);
  } else if (type === 'berserker') {
    // Fast feral assassin with hunched posture, spiked shoulders & twin battle axes
    const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 0), primaryMat);
    torso.scale.set(1.1, 1.05, 0.85);
    torso.position.set(0, 0.88, 0.08);
    visualGroup.add(torso);
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 0), secondaryMat);
    head.position.set(0, 1.48, 0.2);
    visualGroup.add(head);
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 4), accentMat);
    hornL.rotation.z = 0.8;
    hornL.position.set(-0.32, 1.66, 0.18);
    visualGroup.add(hornL);
    const hornR = hornL.clone();
    hornR.rotation.z = -0.8;
    hornR.position.x = 0.32;
    visualGroup.add(hornR);
    // Twin curved axes
    for (const side of [-1, 1]) {
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.15, 5), secondaryMat);
      handle.rotation.x = Math.PI / 2.6;
      handle.rotation.z = side * -0.25;
      handle.position.set(side * 0.62, 0.96, 0.42);
      visualGroup.add(handle);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.38), accentMat);
      blade.position.set(side * 0.68, 1.16, 0.88);
      visualGroup.add(blade);
    }
  } else if (type === 'lancer') {
    // Lanza larga al frente, escudo redondo y casco con penacho
    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.44), secondaryMat);
    legs.position.y = 0.34;
    visualGroup.add(legs);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.46, 0.9, 7), primaryMat);
    torso.position.y = 1.02;
    visualGroup.add(torso);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.14, 7), secondaryMat);
    belt.position.y = 0.68;
    visualGroup.add(belt);
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.29, 0), primaryMat);
    head.position.set(0, 1.66, 0.04);
    visualGroup.add(head);
    const helm = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.42, 7), secondaryMat);
    helm.position.set(0, 1.88, 0.02);
    visualGroup.add(helm);
    const plume = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.44), accentMat);
    plume.position.set(0, 2.12, -0.08);
    visualGroup.add(plume);
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.1, 9), secondaryMat);
    shield.rotation.x = Math.PI / 2;
    shield.position.set(-0.42, 1.06, 0.4);
    visualGroup.add(shield);
    const boss = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), accentMat);
    boss.position.set(-0.42, 1.06, 0.48);
    visualGroup.add(boss);
    const spear = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 3.3, 6), secondaryMat);
    spear.rotation.x = Math.PI / 2 - 0.12;
    spear.position.set(0.46, 1.22, 0.85);
    visualGroup.add(spear);
    const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.46, 4), accentMat);
    spearTip.rotation.x = Math.PI / 2 - 0.12;
    spearTip.position.set(0.46, 1.44, 2.68);
    visualGroup.add(spearTip);
    const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.26, 0.5), accentMat);
    pennant.position.set(0.46, 1.22, 2.1);
    visualGroup.add(pennant);
  } else if (type === 'shaman') {
    // Support healer with horned ritual mask, emerald halo & glowing totem staff
    const robe = new THREE.Mesh(new THREE.ConeGeometry(0.56, 1.55, 6), primaryMat);
    robe.position.y = 0.78;
    visualGroup.add(robe);
    const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.56, 0.36, 6), secondaryMat);
    mantle.position.y = 1.38;
    visualGroup.add(mantle);
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.34), secondaryMat);
    mask.position.set(0, 1.72, 0.06);
    visualGroup.add(mask);
    // Ritual antlers
    for (const side of [-1, 1]) {
      const antler = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.56, 4), accentMat);
      antler.rotation.z = side * -0.55;
      antler.position.set(side * 0.3, 2.08, 0.02);
      visualGroup.add(antler);
    }
    // Glowing emerald healing totem staff
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.05, 5), secondaryMat);
    staff.position.set(0.52, 1.12, 0.24);
    visualGroup.add(staff);
    const totem = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), accentMat);
    totem.position.set(0.52, 2.26, 0.24);
    visualGroup.add(totem);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.04, 5, 14), accentMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 0.28, 0);
    visualGroup.add(halo);
  } else if (type === 'pyromancer') {
    // Ash Cult AoE bomber with glowing magma brazier backpack & fire-orb staff
    const robe = new THREE.Mesh(new THREE.ConeGeometry(0.58, 1.5, 6), primaryMat);
    robe.position.y = 0.76;
    visualGroup.add(robe);
    const cowl = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.56, 5), secondaryMat);
    cowl.position.y = 1.66;
    visualGroup.add(cowl);
    const eyes = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.1), accentMat);
    eyes.position.set(0, 1.54, 0.25);
    visualGroup.add(eyes);
    // Glowing magma tank on back
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.72, 6), secondaryMat);
    tank.position.set(0, 1.15, -0.38);
    visualGroup.add(tank);
    const emberTop = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), accentMat);
    emberTop.position.set(0, 1.62, -0.38);
    visualGroup.add(emberTop);
    // Fire bomb brazier staff
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 1.85, 5), secondaryMat);
    staff.position.set(0.48, 1.02, 0.28);
    visualGroup.add(staff);
    const fireOrb = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), accentMat);
    fireOrb.position.set(0.48, 2.08, 0.28);
    visualGroup.add(fireOrb);
  } else if (type === 'brute') {
    const legs = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.85, 0.85), secondaryMat);
    legs.position.y = 0.45;
    visualGroup.add(legs);
    const chest = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), primaryMat);
    chest.scale.set(1.15, 1.05, 0.95);
    chest.position.y = 1.5;
    visualGroup.add(chest);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.52, 0.56), primaryMat);
    head.position.set(0, 2.38, 0.22);
    visualGroup.add(head);
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.55, 4), accentMat);
    hornL.rotation.z = 0.7;
    hornL.position.set(-0.42, 2.65, 0.22);
    visualGroup.add(hornL);
    const hornR = hornL.clone();
    hornR.rotation.z = -0.7;
    hornR.position.x = 0.42;
    visualGroup.add(hornR);
    const ram = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.9, 6), secondaryMat);
    ram.rotation.x = Math.PI / 2;
    ram.position.set(0.85, 1.25, 0.75);
    visualGroup.add(ram);
  } else if (type === 'mage') {
    const robe = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.5, 6), primaryMat);
    robe.position.y = 0.75;
    visualGroup.add(robe);
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.58, 5), secondaryMat);
    hood.position.y = 1.66;
    visualGroup.add(hood);
    const eyes = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.1), accentMat);
    eyes.position.set(0, 1.52, 0.24);
    visualGroup.add(eyes);
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.8, 5), secondaryMat);
    staff.position.set(0.45, 1.0, 0.25);
    visualGroup.add(staff);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), accentMat);
    orb.position.set(0.45, 2.02, 0.25);
    visualGroup.add(orb);
  } else if (type === 'wraith') {
    const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.52, 1.45, 6), primaryMat);
    cloak.rotation.x = Math.PI;
    cloak.position.y = 2.65;
    visualGroup.add(cloak);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), accentMat);
    core.position.y = 3.25;
    visualGroup.add(core);
    const wingGeo = new THREE.BoxGeometry(1.15, 0.14, 0.5);
    const wingL = new THREE.Mesh(wingGeo, secondaryMat);
    wingL.position.set(-0.78, 3.25, -0.1);
    wingL.rotation.z = 0.35;
    visualGroup.add(wingL);
    const wingR = new THREE.Mesh(wingGeo, secondaryMat);
    wingR.position.set(0.78, 3.25, -0.1);
    wingR.rotation.z = -0.35;
    visualGroup.add(wingR);
  } else {
    // GIANT 3-PHASE FACTION BOSS (Gorr, El Tribuno de Hierro, La Señora de la Ceniza)
    const legGeo = new THREE.BoxGeometry(0.85, 1.65, 0.9);
    const legL = new THREE.Mesh(legGeo, secondaryMat);
    legL.position.set(-0.85, 0.85, 0);
    visualGroup.add(legL);
    const legR = new THREE.Mesh(legGeo, secondaryMat);
    legR.position.set(0.85, 0.85, 0);
    visualGroup.add(legR);

    const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(1.65, 0), primaryMat);
    torso.scale.set(1.15, 1.2, 0.92);
    torso.position.y = 2.95;
    visualGroup.add(torso);

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.74, 0), accentMat);
    core.position.set(0, 3.0, 1.2);
    visualGroup.add(core);

    const shoulderGeo = new THREE.DodecahedronGeometry(0.88, 0);
    const shL = new THREE.Mesh(shoulderGeo, secondaryMat);
    shL.position.set(-2.05, 3.7, 0);
    visualGroup.add(shL);
    const shR = shL.clone();
    shR.position.x = 2.05;
    visualGroup.add(shR);

    const armGeo = new THREE.BoxGeometry(0.82, 2.2, 0.82);
    const armL = new THREE.Mesh(armGeo, primaryMat);
    armL.position.set(-2.25, 2.35, 0.35);
    visualGroup.add(armL);
    const armR = armL.clone();
    armR.position.x = 2.25;
    visualGroup.add(armR);

    const head = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.95, 1.0), secondaryMat);
    head.position.set(0, 4.95, 0.2);
    visualGroup.add(head);

    for (let i = -1; i <= 1; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.25, 5), accentMat);
      spike.position.set(i * 0.48, 5.8, 0.1);
      spike.rotation.z = -i * 0.26;
      visualGroup.add(spike);
    }

    // Faction-signature boss silhouette accessories
    if (type === 'boss_golem') {
      // Gorr, el Rey Colmillo: huge curved bone tusks & war club
      for (const side of [-1, 1]) {
        const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.45, 5), accentMat);
        tusk.rotation.z = side * -0.8;
        tusk.rotation.x = 0.35;
        tusk.position.set(side * 1.1, 4.7, 0.95);
        visualGroup.add(tusk);
      }
      const warClub = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.22, 2.8, 6), secondaryMat);
      warClub.rotation.x = Math.PI / 3;
      warClub.position.set(2.45, 2.1, 1.4);
      visualGroup.add(warClub);
    } else if (type === 'boss_titan') {
      // El Tribuno de Hierro: giant tower shield + legion halberd
      const greatShield = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.9, 0.32), secondaryMat);
      greatShield.position.set(-2.45, 2.5, 1.1);
      visualGroup.add(greatShield);
      const shieldCrest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.5, 0.38), accentMat);
      shieldCrest.position.set(-2.45, 2.5, 1.12);
      visualGroup.add(shieldCrest);
      const halberd = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 4.8, 6), accentMat);
      halberd.position.set(2.55, 3.1, 0.8);
      visualGroup.add(halberd);
    } else if (type === 'boss_obsidian') {
      // La Señora de la Ceniza: floating obsidian ember halo behind back
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.16, 6, 18), accentMat);
      ring.position.set(0, 3.9, -0.85);
      visualGroup.add(ring);
    }
  }

  // Floating 3D Health Bar (hidden until enemy takes damage; boss uses top HUD bar too)
  const barY = cfg.isBoss ? 7.0 : type === 'wraith' ? 4.3 : type === 'brute' ? 3.2 : 2.45;
  const barW = cfg.isBoss ? 3.4 : 1.45;
  const hpBarBg = new THREE.Mesh(
    new THREE.PlaneGeometry(barW, 0.2),
    new THREE.MeshBasicMaterial({ color: 0x11151c, side: THREE.DoubleSide }),
  );
  hpBarBg.position.set(0, barY, 0);
  hpBarBg.visible = false;
  root.add(hpBarBg);

  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(barW - 0.08, 0.13),
    new THREE.MeshBasicMaterial({ color: 0xe63946, side: THREE.DoubleSide }),
  );
  hpBarFill.position.set(0, 0, 0.01);
  hpBarBg.add(hpBarFill);

  setShadow(visualGroup, true, true);

  return { root, visualGroup, materials, hpBarBg, hpBarFill };
}

// Una puerta, un castillo o un arquero de la muralla: el modelo ya está en el mapa, aquí solo va su barra de vida.
export function createStructureRig(barY: number, scale: number): EnemyModelRig {
  const root = new THREE.Group();
  const visualGroup = new THREE.Group();
  const hpBarBg = new THREE.Mesh(
    new THREE.PlaneGeometry(1.45, 0.2),
    new THREE.MeshBasicMaterial({ color: 0x11151c, side: THREE.DoubleSide }),
  );
  hpBarBg.position.y = barY;
  hpBarBg.scale.setScalar(scale);
  hpBarBg.visible = false;
  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(1.37, 0.13),
    new THREE.MeshBasicMaterial({ color: 0xe63946, side: THREE.DoubleSide }),
  );
  hpBarFill.position.z = 0.01;
  hpBarBg.add(hpBarFill);
  root.add(visualGroup, hpBarBg);
  return { root, visualGroup, materials: [], hpBarBg, hpBarFill };
}

// ----------------------------------------------------------------------------
// 6. WORLD PROPS (Chests, Resource Nodes, Portals, Foundations)
// ----------------------------------------------------------------------------

export function createChestModel(tier: ChestTier = 'normal'): { group: THREE.Group; lid: THREE.Group; glow: THREE.Mesh } {
  const group = new THREE.Group();
  const scale = tier === 'boss' ? 1.55 : tier === 'epic' ? 1.2 : tier === 'hard' ? 1.08 : 1.0;
  group.add(createContactShadow(1.3 * scale));

  const bodyColor =
    tier === 'boss' ? 0x241729 : tier === 'epic' ? 0x1e3a6e : tier === 'hard' ? 0x4f3524 : 0x7c4620;
  const trimColor =
    tier === 'boss' ? 0xffc83d : tier === 'epic' ? 0xf5c84c : tier === 'hard' ? 0x9aa4b2 : 0xf2bd42;
  const glowColor =
    tier === 'boss' ? 0xff4560 : tier === 'epic' ? 0x52e5ff : tier === 'hard' ? 0xffa73b : 0xffe173;
  const glowEmissive =
    tier === 'boss' ? 0xff1e38 : tier === 'epic' ? 0x06b6d4 : tier === 'hard' ? 0xf59e0b : 0xffb703;

  const woodMat = makeMat(bodyColor, tier === 'boss' ? 0.42 : 0.82, tier === 'boss' ? 0.35 : 0.08);
  const goldMat = makeMat(trimColor, 0.24, 0.84, tier === 'boss' ? 0x995500 : 0x805500, tier === 'boss' ? 0.35 : 0.18);

  const box = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.72, 0.96), woodMat);
  box.position.y = 0.36;
  group.add(box);

  const bandL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.76, 1.02), goldMat);
  bandL.position.set(-0.48, 0.36, 0);
  group.add(bandL);
  const bandR = bandL.clone();
  bandR.position.x = 0.48;
  group.add(bandR);

  const lid = new THREE.Group();
  lid.position.set(0, 0.72, -0.48);
  const lidBody = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 1.46, 6, 1, false, 0, Math.PI), woodMat);
  lidBody.rotation.z = Math.PI / 2;
  lidBody.position.set(0, 0, 0.48);
  lid.add(lidBody);
  const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.14), goldMat);
  clasp.position.set(0, 0.02, 0.98);
  lid.add(clasp);

  if (tier === 'boss') {
    // Crowned golden horns & crimson-gold boss aura ring
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.56, 4), goldMat);
    hornL.position.set(-0.56, 0.46, 0.48);
    hornL.rotation.z = 0.32;
    lid.add(hornL);
    const hornR = hornL.clone();
    hornR.position.x = 0.56;
    hornR.rotation.z = -0.32;
    lid.add(hornR);

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(1.18, 1.52, 18),
      makeMat(0xff4560, 0.3, 0.1, 0xff2848, 0.9),
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.06;
    group.add(halo);
  }
  group.add(lid);

  const glow = new THREE.Mesh(
    new THREE.OctahedronGeometry(tier === 'boss' ? 0.44 : 0.32, 0),
    makeMat(glowColor, 0.15, 0.2, glowEmissive, tier === 'boss' ? 1.35 : 1.0),
  );
  glow.position.y = 1.65;
  group.add(glow);

  group.scale.setScalar(scale);
  setShadow(group, true, true);
  return { group, lid, glow };
}

export function createResourceNodeModel(kind: 'gold' | 'crystal'): THREE.Group {
  const g = new THREE.Group();
  g.add(createContactShadow(1.5));

  const rockMat = makeMat(0x6e737b, 0.9, 0.06);
  const veinMat =
    kind === 'gold'
      ? makeMat(0xf5c038, 0.22, 0.86, 0x9c6c00, 0.25)
      : makeMat(0x52e5ff, 0.16, 0.2, 0x22d3ee, 0.72);

  const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 0), rockMat);
  boulder.scale.set(1.15, 0.85, 1.0);
  boulder.position.y = 0.65;
  g.add(boulder);

  for (let i = 0; i < 4; i++) {
    const shard = new THREE.Mesh(
      kind === 'gold' ? new THREE.DodecahedronGeometry(0.36, 0) : new THREE.ConeGeometry(0.24, 1.05, 5),
      veinMat,
    );
    const a = (i / 4) * Math.PI * 2 + 0.4;
    shard.position.set(Math.cos(a) * 0.65, 0.95 + (i % 2) * 0.25, Math.sin(a) * 0.65);
    shard.rotation.set(Math.sin(a) * 0.35, a, Math.cos(a) * 0.35);
    g.add(shard);
  }

  setShadow(g, true, true);
  return g;
}

export function createEnemyPortalModel(accentColor: number): { group: THREE.Group; vortex: THREE.Mesh } {
  const group = new THREE.Group();
  const stoneMat = makeMat(0x2d2833, 0.88, 0.12);
  const runeMat = makeMat(accentColor, 0.2, 0.1, accentColor, 1.15);

  const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.85, 4.4, 0.95), stoneMat);
  pillarL.position.set(-2.1, 2.2, 0);
  pillarL.rotation.z = -0.08;
  group.add(pillarL);

  const pillarR = new THREE.Mesh(new THREE.BoxGeometry(0.85, 4.4, 0.95), stoneMat);
  pillarR.position.set(2.1, 2.2, 0);
  pillarR.rotation.z = 0.08;
  group.add(pillarR);

  const arch = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.95, 1.1), stoneMat);
  arch.position.set(0, 4.45, 0);
  group.add(arch);

  const vortex = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.45, 0),
    makeMat(0xd9366a, 0.15, 0.05, 0xff2957, 1.2),
  );
  vortex.scale.set(1.0, 1.35, 0.35);
  vortex.position.set(0, 2.3, 0);
  group.add(vortex);

  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), runeMat);
  crystal.position.set(0, 5.2, 0);
  group.add(crystal);

  setShadow(group, true, true);
  return { group, vortex };
}

export function createFoundationPadModel(role: 'economy' | 'defense'): {
  group: THREE.Group;
  ring: THREE.Mesh;
} {
  const group = new THREE.Group();

  const stoneMat = makeMat(0x8c877c, 0.88, 0.06);
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.6, 0.28, 8), stoneMat);
  pad.position.y = 0.14;
  pad.receiveShadow = true;
  group.add(pad);

  const ringColor = role === 'economy' ? 0xf5c84c : 0x5cb3ff;
  const ringMat = makeMat(ringColor, 0.35, 0.1, ringColor, 0.55);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.11, 5, 16), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.3;
  group.add(ring);

  // Corner marker stones
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const corner = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.38, 0.45), makeMat(0x6c6860, 0.9, 0.05));
    corner.position.set(Math.cos(a) * 1.95, 0.26, Math.sin(a) * 1.95);
    group.add(corner);
  }

  return { group, ring };
}

// ----------------------------------------------------------------------------
// 7. NEW WORLD LANDMARKS: CAVE ENTRANCE, CAVE ROOM, HARBOR DOCK, BOAT & GHOST
// ----------------------------------------------------------------------------

export function createCaveEntranceModel(accentColor: number): {
  group: THREE.Group;
  crystal: THREE.Mesh;
} {
  const group = new THREE.Group();
  group.add(createContactShadow(4.6));

  const rockMat = makeMat(0x4b4f58, 0.92, 0.06);
  const darkRockMat = makeMat(0x30333b, 0.95, 0.08);
  const voidMat = makeMat(0x090b10, 1.0, 0.0);
  const woodMat = makeMat(0x6a4326, 0.88, 0.05);
  const crystalMat = makeMat(accentColor, 0.18, 0.18, accentColor, 1.05);

  // Rocky hillside mound forming the cave archway
  const moundL = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6, 0), rockMat);
  moundL.scale.set(1.0, 1.3, 1.1);
  moundL.position.set(-2.35, 2.0, -0.5);
  group.add(moundL);

  const moundR = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6, 0), rockMat);
  moundR.scale.set(1.0, 1.3, 1.1);
  moundR.position.set(2.35, 2.0, -0.5);
  group.add(moundR);

  const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(3.1, 0), darkRockMat);
  cap.scale.set(1.35, 0.85, 1.0);
  cap.position.set(0, 4.15, -0.75);
  group.add(cap);

  const backRock = new THREE.Mesh(new THREE.DodecahedronGeometry(2.8, 0), darkRockMat);
  backRock.scale.set(1.3, 1.1, 0.9);
  backRock.position.set(0, 2.2, -2.5);
  group.add(backRock);

  // Timber frame & dark tunnel mouth
  const beamL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.1, 0.36), woodMat);
  beamL.position.set(-1.38, 1.55, 0.95);
  group.add(beamL);

  const beamR = beamL.clone();
  beamR.position.x = 1.38;
  group.add(beamR);

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.38, 0.44), woodMat);
  lintel.position.set(0, 3.1, 0.95);
  group.add(lintel);

  const mouth = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.9, 0.8), voidMat);
  mouth.position.set(0, 1.45, 0.45);
  group.add(mouth);

  // Glowing cavern crystal marker above entrance
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.56, 0), crystalMat);
  crystal.position.set(0, 3.85, 1.18);
  group.add(crystal);

  // Warm entrance braziers
  const torches: THREE.Mesh[] = [];
  addTorch(group, -1.95, 0.7, 1.45, torches);
  addTorch(group, 1.95, 0.7, 1.45, torches);

  setShadow(group, true, true);
  return { group, crystal };
}

export function createCaveRoomModel(
  radius: number,
  accentColor: number,
): {
  group: THREE.Group;
  exitPortalPos: THREE.Vector3;
  exitVortex: THREE.Mesh;
} {
  const group = new THREE.Group();

  const floorMat = makeMat(0x282d38, 0.92, 0.08);
  floorMat.bumpMap = getSurfaceBumpTexture();
  floorMat.bumpScale = 0.08;
  const wallMat = makeMat(0x3a3f4d, 0.94, 0.06);
  const darkWallMat = makeMat(0x222630, 0.96, 0.05);
  const crystalMat = makeMat(accentColor, 0.2, 0.22, accentColor, 1.1);

  // Sculpted circular cavern floor
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(radius + 1.5, radius + 3.5, 1.2, 24), floorMat);
  floor.position.y = -0.6;
  floor.receiveShadow = true;
  group.add(floor);

  // Central stone arena emblem
  const runeRing = new THREE.Mesh(
    new THREE.RingGeometry(4.5, 5.4, 16),
    makeMat(accentColor, 0.4, 0.2, accentColor, 0.35),
  );
  runeRing.rotation.x = -Math.PI / 2;
  runeRing.position.y = 0.04;
  group.add(runeRing);

  // Ring of jagged cavern walls around the perimeter
  const wallCount = 22;
  for (let i = 0; i < wallCount; i++) {
    const a = (i / wallCount) * Math.PI * 2;
    // Leave small visual niche at South (+Z) for the exit portal
    const wx = Math.sin(a) * (radius + 2.2);
    const wz = Math.cos(a) * (radius + 2.2);
    if (wz > radius - 1.5 && Math.abs(wx) < 3.4) continue;

    const h = 7.5 + ((i * 7) % 5) * 1.4;
    const w = 4.2 + ((i * 3) % 3) * 0.9;
    const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(w, 0), i % 2 === 0 ? wallMat : darkWallMat);
    boulder.scale.set(1.0, h / (w * 1.25), 0.95);
    boulder.position.set(wx, h * 0.42, wz);
    boulder.rotation.set(0.12 * (i % 3), a, -0.1 * ((i + 1) % 3));
    group.add(boulder);

    // Glowing mineral crystal cluster on every 3rd wall segment
    if (i % 3 === 0) {
      const crystal = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.5, 5), crystalMat);
      crystal.position.set(Math.sin(a) * (radius - 0.8), 1.25, Math.cos(a) * (radius - 0.8));
      crystal.rotation.set((i % 2 === 0 ? 1 : -1) * 0.22, a, 0.18);
      group.add(crystal);
    }
  }

  // Interior stone pillars scaled proportionally to large cavern radii
  const pInner = radius * 0.36;
  const pOuter = radius * 0.56;
  const pillarCoords = [
    [-pInner, -pInner * 0.65],
    [pInner, -pInner * 0.65],
    [-pOuter, pInner * 0.6],
    [pOuter, pInner * 0.6],
    [0, -pOuter * 0.88],
  ];
  const torches: THREE.Mesh[] = [];
  for (const [px, pz] of pillarCoords) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.7, 7.8, 6), darkWallMat);
    pillar.position.set(px, 3.9, pz);
    group.add(pillar);
    addTorch(group, px, 2.4, pz + 1.5, torches);
  }

  // Glowing Exit Archway back to Surface at +Z
  const exitPortalPos = new THREE.Vector3(0, 0, radius - 3.0);
  const exitGroup = new THREE.Group();
  exitGroup.position.copy(exitPortalPos);

  const pL = new THREE.Mesh(new THREE.BoxGeometry(0.75, 3.8, 0.85), wallMat);
  pL.position.set(-1.75, 1.9, 0);
  exitGroup.add(pL);
  const pR = pL.clone();
  pR.position.x = 1.75;
  exitGroup.add(pR);
  const arch = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.85, 0.95), wallMat);
  arch.position.set(0, 3.9, 0);
  exitGroup.add(arch);

  const exitVortex = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.25, 0),
    makeMat(0x52f2c8, 0.15, 0.1, 0x2dd4bf, 1.35),
  );
  exitVortex.scale.set(1.1, 1.3, 0.3);
  exitVortex.position.set(0, 2.0, 0);
  exitGroup.add(exitVortex);
  group.add(exitGroup);

  // Subtle cavern ambient point lights (warm center + teal exit)
  const centerLight = new THREE.PointLight(accentColor, 2.8, radius * 2.2, 1.6);
  centerLight.position.set(0, 7.5, -2);
  group.add(centerLight);

  const exitLight = new THREE.PointLight(0x5eead4, 2.4, 18, 1.7);
  exitLight.position.set(0, 3.4, radius - 3.6);
  group.add(exitLight);

  setShadow(group, true, true);
  return { group, exitPortalPos, exitVortex };
}

export function createDockModel(): THREE.Group {
  const group = new THREE.Group();
  const woodMat = makeMat(0x7c4e29, 0.86, 0.05);
  const darkWood = makeMat(0x4f3018, 0.9, 0.05);
  const lanternMat = makeMat(0xffd670, 0.2, 0.1, 0xffa726, 1.15);

  // Main wooden deck extending toward +Z (seaward)
  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.34, 8.2), woodMat);
  deck.position.set(0, 0.72, 2.0);
  group.add(deck);

  // Cross planks detail
  for (let i = -3; i <= 5; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(4.52, 0.1, 0.62), i % 2 === 0 ? woodMat : darkWood);
    plank.position.set(0, 0.92, i * 0.95 + 1.0);
    group.add(plank);
  }

  // Pilings
  const pilingPositions = [
    [-1.95, -1.6],
    [1.95, -1.6],
    [-1.95, 1.8],
    [1.95, 1.8],
    [-1.95, 5.4],
    [1.95, 5.4],
  ];
  for (const [px, pz] of pilingPositions) {
    const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 3.6, 6), darkWood);
    piling.position.set(px, 0.1, pz);
    group.add(piling);
  }

  // Harbor lamp post
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3.2, 5), darkWood);
  post.position.set(-2.0, 2.3, 5.1);
  group.add(post);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.12), darkWood);
  arm.position.set(-1.55, 3.82, 5.1);
  group.add(arm);
  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), lanternMat);
  lantern.position.set(-1.15, 3.45, 5.1);
  group.add(lantern);

  setShadow(group, true, true);
  return group;
}

export function createBoatModel(): THREE.Group {
  const group = new THREE.Group();
  const hullMat = makeMat(0x6e4120, 0.82, 0.06);
  const trimMat = makeMat(0xd99f3b, 0.35, 0.65);
  const sailMat = makeMat(0xf4ead5, 0.78, 0.02);
  const mastMat = makeMat(0x4f2e17, 0.88, 0.04);

  // Boat hull
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.95, 5.4), hullMat);
  hull.position.y = 0.52;
  group.add(hull);

  // Pointed bow (+Z)
  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.45, 2.2, 4), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(0.92, 1.0, 0.55);
  bow.position.set(0, 0.56, 3.55);
  group.add(bow);

  // Gold gunwale trim
  const trimL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 5.5), trimMat);
  trimL.position.set(-1.26, 1.05, 0);
  group.add(trimL);
  const trimR = trimL.clone();
  trimR.position.x = 1.26;
  group.add(trimR);

  // Mast + Yardarm + Billowing Sail
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 4.9, 6), mastMat);
  mast.position.set(0, 2.95, 0.2);
  group.add(mast);

  const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.3, 5), mastMat);
  yard.rotation.z = Math.PI / 2;
  yard.position.set(0, 4.45, 0.28);
  group.add(yard);

  const sail = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.65, 0.12), sailMat);
  sail.position.set(0, 3.15, 0.42);
  sail.rotation.x = -0.08;
  group.add(sail);

  // Red pennant at top of mast
  const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 1.15), makeMat(0xc43138, 0.7, 0.05));
  pennant.position.set(0, 5.25, -0.45);
  group.add(pennant);

  // Warm bow lantern
  const bowLamp = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.24, 0),
    makeMat(0xffdb78, 0.2, 0.1, 0xffa726, 1.2),
  );
  bowLamp.position.set(0, 1.35, 3.85);
  group.add(bowLamp);

  setShadow(group, true, true);
  return group;
}

// Saliente de piedra en la ladera del volcán desde donde se planea a las islas (+Z mira hacia el vacío).
export function createGlideLedgeModel(): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = makeMat(0x4a3f3c, 0.92, 0.04);
  const darkMat = makeMat(0x2b2422, 0.95, 0.04);
  const emberMat = makeMat(0xffb347, 0.3, 0.1, 0xf97316, 1.4);

  const slab = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.2, 9.5), stoneMat);
  slab.position.set(0, 0.2, 1.4);
  group.add(slab);
  // Lengua de roca que sale sobre el vacío.
  const lip = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.7, 3.2), darkMat);
  lip.position.set(0, 0.45, 7.2);
  lip.rotation.x = -0.08;
  group.add(lip);
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 2.6, 6), darkMat);
    post.position.set(side * 2.8, 1.9, -2.4);
    group.add(post);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.32, 0.55, 6), darkMat);
    bowl.position.set(side * 2.8, 3.4, -2.4);
    group.add(bowl);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.1, 5), emberMat);
    flame.position.set(side * 2.8, 4.1, -2.4);
    group.add(flame);
  }

  setShadow(group, true, true);
  return group;
}

// Planeador del Culto: armazón de madera con alas de tela; lleva al héroe y a su escuadrón (+Z es la proa).
export function createGliderModel(): THREE.Group {
  const group = new THREE.Group();
  const frameMat = makeMat(0x4f2e17, 0.88, 0.04);
  const deckMat = makeMat(0x6e4120, 0.84, 0.05);
  const clothMat = makeMat(0x8b1e1e, 0.75, 0.02);
  clothMat.side = THREE.DoubleSide;
  const trimMat = makeMat(0xd99f3b, 0.35, 0.6);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.28, 5.2), deckMat);
  deck.position.y = 0.5;
  group.add(deck);
  const keel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 7.2), frameMat);
  keel.position.set(0, 0.35, 0.4);
  group.add(keel);

  // Mástil corto que sostiene las alas sobre la tabla.
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 3.2, 6), frameMat);
  mast.position.set(0, 2.1, 0.3);
  group.add(mast);
  const spar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 15, 5), frameMat);
  spar.rotation.z = Math.PI / 2;
  spar.position.set(0, 3.7, 0.9);
  group.add(spar);

  // Cada ala es un triángulo de tela del mástil a la punta.
  for (const side of [-1, 1]) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 1.6);
    shape.lineTo(side * 7.5, 0);
    shape.lineTo(0, -2.6);
    shape.lineTo(0, 1.6);
    const wing = new THREE.Mesh(new THREE.ShapeGeometry(shape), clothMat);
    wing.rotation.x = -Math.PI / 2;
    wing.rotation.y = side * 0.08;
    wing.position.set(0, 3.65, 0.9);
    group.add(wing);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 1.1), trimMat);
    tip.position.set(side * 7.4, 3.72, 0.9);
    group.add(tip);
  }
  const tail = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 1.2), clothMat);
  tail.position.set(0, 1.2, -3.6);
  group.add(tail);

  setShadow(group, true, true);
  return group;
}

// Portal del Culto en cada isla: arco de piedra negra con un remolino de fuego que lleva junto al castillo.
export function createCultPortalModel(): { group: THREE.Group; vortex: THREE.Mesh } {
  const group = new THREE.Group();
  const stoneMat = makeMat(0x2f2826, 0.9, 0.05);
  const runeMat = makeMat(0xffb347, 0.3, 0.1, 0xf97316, 1.2);
  const vortexMat = new THREE.MeshStandardMaterial({
    color: 0xff7a3d,
    emissive: 0xf97316,
    emissiveIntensity: 1.3,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    flatShading: true,
  });

  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 5.4, 1.1), stoneMat);
    pillar.position.set(side * 2.3, 2.7, 0);
    group.add(pillar);
    const rune = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), runeMat);
    rune.position.set(side * 2.3, 3.6, 0.6);
    group.add(rune);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.0, 1.0, 1.3), stoneMat);
  lintel.position.set(0, 5.7, 0);
  group.add(lintel);
  const vortex = new THREE.Mesh(new THREE.CircleGeometry(1.75, 16), vortexMat);
  vortex.position.set(0, 2.6, 0);
  group.add(vortex);

  setShadow(group, true, false);
  return { group, vortex };
}

export function createPlacementPreviewPad(): {
  group: THREE.Group;
  discMat: THREE.MeshStandardMaterial;
  ringMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();

  const discMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.55,
    roughness: 0.4,
    flatShading: true,
  });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 0.28, 8), discMat);
  disc.position.y = 0.16;
  group.add(disc);

  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x6ee7b7,
    emissive: 0x34d399,
    emissiveIntensity: 0.9,
    transparent: true,
    opacity: 0.88,
    roughness: 0.3,
    flatShading: true,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.12, 5, 16), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.34;
  group.add(ring);

  group.visible = false;
  return { group, discMat, ringMat };
}

