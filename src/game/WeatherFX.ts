// ============================================================================
// BASTIÓN DEL ALBA — WeatherFX (Lightweight 3D Dynamic Weather System)
// Renders Rain droplets, Fog mist motes, Blood Moon embers, or Golden Dawn motes
// around the hero with a single Points draw call (zero GPU overhead).
// ============================================================================

import * as THREE from 'three';
import type { WeatherId } from './types';

export interface WeatherAtmosphere {
  skyTint: THREE.Color;
  skyTintStrength: number;
  fogDensityMult: number;
  sunIntensityMult: number;
}

const ATMOSPHERES: Record<WeatherId, WeatherAtmosphere> = {
  clear: {
    skyTint: new THREE.Color(0xffffff),
    skyTintStrength: 0,
    fogDensityMult: 1.0,
    sunIntensityMult: 1.0,
  },
  rain: {
    skyTint: new THREE.Color(0x476582),
    skyTintStrength: 0.42,
    fogDensityMult: 1.35,
    sunIntensityMult: 0.78,
  },
  fog: {
    skyTint: new THREE.Color(0x9fb3c4),
    skyTintStrength: 0.52,
    fogDensityMult: 2.05,
    sunIntensityMult: 0.84,
  },
  blood_moon: {
    skyTint: new THREE.Color(0x881337),
    skyTintStrength: 0.45,
    fogDensityMult: 1.4,
    sunIntensityMult: 0.92,
  },
  golden_dawn: {
    skyTint: new THREE.Color(0xfbbf24),
    skyTintStrength: 0.24,
    fogDensityMult: 0.92,
    sunIntensityMult: 1.14,
  },
};

export function getWeatherAtmosphere(weatherId: WeatherId): WeatherAtmosphere {
  return ATMOSPHERES[weatherId] ?? ATMOSPHERES.clear;
}

export class WeatherFX {
  public root = new THREE.Group();
  private points: THREE.Points;
  private geo: THREE.BufferGeometry;
  private mat: THREE.PointsMaterial;
  private count: number;
  private velocities: Float32Array;
  private weatherId: WeatherId = 'clear';
  private areaSpan = 56;
  private maxHeight = 24;

  constructor(isSoftwareGl: boolean) {
    this.count = isSoftwareGl ? 85 : 190;
    const positions = new Float32Array(this.count * 3);
    this.velocities = new Float32Array(this.count * 3);

    for (let i = 0; i < this.count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * this.areaSpan;
      positions[i * 3 + 1] = Math.random() * this.maxHeight;
      positions[i * 3 + 2] = (Math.random() - 0.5) * this.areaSpan;
    }

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.mat = new THREE.PointsMaterial({
      color: 0x93c5fd,
      size: 0.34,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.root.add(this.points);
    this.setWeather('clear');
  }

  public setWeather(weatherId: WeatherId): void {
    this.weatherId = weatherId;
    if (weatherId === 'clear') {
      this.points.visible = false;
      return;
    }
    this.points.visible = true;

    if (weatherId === 'rain') {
      this.mat.color.setHex(0xbae6fd);
      this.mat.size = 0.26;
      this.mat.opacity = 0.75;
    } else if (weatherId === 'fog') {
      this.mat.color.setHex(0xe2e8f0);
      this.mat.size = 0.75;
      this.mat.opacity = 0.32;
    } else if (weatherId === 'blood_moon') {
      this.mat.color.setHex(0xfb7185);
      this.mat.size = 0.38;
      this.mat.opacity = 0.85;
    } else if (weatherId === 'golden_dawn') {
      this.mat.color.setHex(0xfde047);
      this.mat.size = 0.34;
      this.mat.opacity = 0.78;
    }

    for (let i = 0; i < this.count; i++) {
      if (weatherId === 'rain') {
        this.velocities[i * 3] = -2.8;
        this.velocities[i * 3 + 1] = -24 - Math.random() * 8;
        this.velocities[i * 3 + 2] = 1.6;
      } else if (weatherId === 'fog') {
        this.velocities[i * 3] = 1.8 + Math.random() * 1.4;
        this.velocities[i * 3 + 1] = (Math.random() - 0.5) * 0.4;
        this.velocities[i * 3 + 2] = 0.9 + Math.random() * 0.8;
      } else if (weatherId === 'blood_moon') {
        this.velocities[i * 3] = (Math.random() - 0.5) * 2.2;
        this.velocities[i * 3 + 1] = 2.6 + Math.random() * 2.5;
        this.velocities[i * 3 + 2] = (Math.random() - 0.5) * 2.2;
      } else {
        // golden_dawn
        this.velocities[i * 3] = (Math.random() - 0.5) * 1.4;
        this.velocities[i * 3 + 1] = 1.1 + Math.random() * 1.2;
        this.velocities[i * 3 + 2] = (Math.random() - 0.5) * 1.4;
      }
    }
  }

  public update(dt: number, anchorX: number, anchorZ: number, inCave: boolean): void {
    if (this.weatherId === 'clear' || inCave) {
      this.points.visible = false;
      return;
    }
    this.points.visible = true;
    this.root.position.set(anchorX, 0, anchorZ);

    const attr = this.geo.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const half = this.areaSpan * 0.5;

    for (let i = 0; i < this.count; i++) {
      const idx = i * 3;
      arr[idx] += this.velocities[idx] * dt;
      arr[idx + 1] += this.velocities[idx + 1] * dt;
      arr[idx + 2] += this.velocities[idx + 2] * dt;

      if (arr[idx] > half) arr[idx] -= this.areaSpan;
      if (arr[idx] < -half) arr[idx] += this.areaSpan;
      if (arr[idx + 2] > half) arr[idx + 2] -= this.areaSpan;
      if (arr[idx + 2] < -half) arr[idx + 2] += this.areaSpan;

      if (arr[idx + 1] < 0.5) {
        arr[idx + 1] = this.maxHeight;
      } else if (arr[idx + 1] > this.maxHeight) {
        arr[idx + 1] = 1.2;
      }
    }
    attr.needsUpdate = true;
  }

  public dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}
