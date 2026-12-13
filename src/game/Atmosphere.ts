import * as THREE from 'three';
import { BIOMES } from './config';
import type { BiomeId, WeatherId } from './types';
import { getWeatherAtmosphere } from './WeatherFX';

export interface AtmosphereRig {
  scene: THREE.Scene;
  fog: THREE.FogExp2;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  villageTorch: THREE.PointLight;
}

const _skyColorA = new THREE.Color();
const _skyColorB = new THREE.Color();
const _fogColorA = new THREE.Color();
const _fogColorB = new THREE.Color();
const _sunColorA = new THREE.Color();
const _sunColorB = new THREE.Color();
const _hemiSkyA = new THREE.Color();
const _hemiSkyB = new THREE.Color();
const _hemiGndA = new THREE.Color();
const _hemiGndB = new THREE.Color();

// Ajusta cielo, niebla y luces según el bioma, el clima y la mezcla día/noche (0 = día, 1 = noche).
export function applyAtmosphere(
  rig: AtmosphereRig,
  biomeId: BiomeId,
  weatherId: WeatherId,
  inCave: boolean,
  nightBlend: number,
): void {
  const { scene, fog, sun, hemi, villageTorch } = rig;

  if (inCave) {
    (scene.background as THREE.Color).setHex(0x0c1018);
    fog.color.setHex(0x0f1522);
    fog.density = 0.011;
    sun.color.setHex(0x88b4e6);
    sun.intensity = 0.65;
    hemi.color.setHex(0x4c688a);
    hemi.groundColor.setHex(0x1b1e26);
    hemi.intensity = 0.55;
    scene.environmentIntensity = 0.14;
    villageTorch.intensity = 0;
    return;
  }

  const p = BIOMES[biomeId].palette;
  const wAtmo = getWeatherAtmosphere(weatherId);

  _skyColorA.setHex(p.skyDay);
  _skyColorB.setHex(p.skyNight);
  _skyColorA.lerp(_skyColorB, nightBlend);
  if (wAtmo.skyTintStrength > 0) {
    _skyColorA.lerp(wAtmo.skyTint, wAtmo.skyTintStrength);
  }
  (scene.background as THREE.Color).copy(_skyColorA);

  _fogColorA.setHex(p.fogDay);
  _fogColorB.setHex(p.fogNight);
  _fogColorA.lerp(_fogColorB, nightBlend);
  if (wAtmo.skyTintStrength > 0) {
    _fogColorA.lerp(wAtmo.skyTint, wAtmo.skyTintStrength * 0.85);
  }
  fog.color.copy(_fogColorA);
  fog.density = (0.0023 + nightBlend * 0.0024) * wAtmo.fogDensityMult;

  _sunColorA.setHex(p.sunDay);
  _sunColorB.setHex(p.moonNight);
  _sunColorA.lerp(_sunColorB, nightBlend);
  sun.color.copy(_sunColorA);
  sun.intensity = (1.65 - nightBlend * 1.12) * wAtmo.sunIntensityMult;

  _hemiSkyA.setHex(p.hemiSkyDay);
  _hemiSkyB.setHex(p.hemiSkyNight);
  _hemiSkyA.lerp(_hemiSkyB, nightBlend);
  _hemiGndA.setHex(p.hemiGroundDay);
  _hemiGndB.setHex(p.hemiGroundNight);
  _hemiGndA.lerp(_hemiGndB, nightBlend);
  hemi.color.copy(_hemiSkyA);
  hemi.groundColor.copy(_hemiGndA);
  hemi.intensity = 0.64 - nightBlend * 0.4;

  scene.environmentIntensity = 0.36 * (1 - nightBlend) + 0.08 * nightBlend;
  villageTorch.intensity = 0.25 + nightBlend * 24.0;
}
