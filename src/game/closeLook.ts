import * as THREE from 'three';

// Lo que solo se nota con la cámara cerca del suelo. Vale 0 en la vista de arriba, que queda igual que siempre.
export const closeLook = {
  amount: { value: 0 },
};

let grainTexture: THREE.DataTexture | null = null;

// Ruido suave que se repite sin costuras: manchas grandes en el rojo y grano fino en el verde.
function getGrainTexture(): THREE.DataTexture {
  if (grainTexture) return grainTexture;
  const size = 128;
  const lattice = (cells: number, seed: number) => {
    const v = Array.from({ length: cells * cells }, (_, i) => {
      const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
      return s - Math.floor(s);
    });
    return (x: number, y: number) => {
      const fx = (x / size) * cells;
      const fy = (y / size) * cells;
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const tx = THREE.MathUtils.smoothstep(fx - x0, 0, 1);
      const ty = THREE.MathUtils.smoothstep(fy - y0, 0, 1);
      const at = (i: number, j: number) => v[(j % cells) * cells + (i % cells)];
      return THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(at(x0, y0), at(x0 + 1, y0), tx),
        THREE.MathUtils.lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), tx),
        ty,
      );
    };
  };
  const wide = [lattice(4, 1), lattice(9, 2), lattice(19, 3)];
  const fine = [lattice(32, 4), lattice(64, 5), lattice(128, 6)];
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      data[i] = 255 * (wide[0](x, y) * 0.5 + wide[1](x, y) * 0.3 + wide[2](x, y) * 0.2);
      data[i + 1] = 255 * (fine[0](x, y) * 0.4 + fine[1](x, y) * 0.35 + fine[2](x, y) * 0.25);
      data[i + 3] = 255;
    }
  }
  grainTexture = new THREE.DataTexture(data, size, size);
  grainTexture.wrapS = THREE.RepeatWrapping;
  grainTexture.wrapT = THREE.RepeatWrapping;
  grainTexture.magFilter = THREE.LinearFilter;
  grainTexture.minFilter = THREE.LinearMipmapLinearFilter;
  grainTexture.generateMipmaps = true;
  grainTexture.anisotropy = 4;
  grainTexture.needsUpdate = true;
  return grainTexture;
}

// Da textura de tierra a un suelo de color liso; se desvanece con la distancia.
export function addGroundGrain(mat: THREE.MeshStandardMaterial): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCloseUp = closeLook.amount;
    shader.uniforms.uGrain = { value: getGrainTexture() };
    shader.vertexShader = `varying vec3 vGrainAt;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvGrainAt = (modelMatrix * vec4(position, 1.0)).xyz;',
    );
    shader.fragmentShader = `uniform float uCloseUp;\nuniform sampler2D uGrain;\nvarying vec3 vGrainAt;\n${shader.fragmentShader}`.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      {
        float away = length(vGrainAt - cameraPosition);
        float soil = texture2D(uGrain, vGrainAt.xz * 0.06).r;
        float patchy = texture2D(uGrain, vGrainAt.zx * 0.017 + 0.37).r;
        float grit = texture2D(uGrain, vGrainAt.xz * 0.24).g;
        float shade = (soil - 0.5) * 0.55 + (patchy - 0.5) * 0.45 + (grit - 0.5) * 0.75 * (1.0 - smoothstep(6.0, 34.0, away));
        diffuseColor.rgb *= 1.0 + shade * uCloseUp * (1.0 - 0.6 * smoothstep(40.0, 150.0, away));
      }`,
    );
  };
  mat.customProgramCacheKey = () => 'goh-suelo';
}

const SKY_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
    gl_Position.z = gl_Position.w * 0.99999;
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uNight;
  uniform float uClouds;
  uniform float uTime;
  uniform sampler2D uGrain;
  varying vec3 vDir;

  float puffs(vec2 at) {
    float n = texture2D(uGrain, at).r * 0.55 + texture2D(uGrain, at * 2.3 + 0.31).r * 0.3 + texture2D(uGrain, at * 5.1 + 0.67).r * 0.15;
    return n;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float up = max(dir.y, 0.0);
    vec3 color = mix(uHorizon, uZenith, smoothstep(0.0, 0.32, up));
    color *= 1.0 - 0.22 * smoothstep(0.3, 1.0, up);

    float sun = max(dot(dir, uSunDir), 0.0);
    color += uSunColor * (pow(sun, 900.0) * 1.6 + pow(sun, 40.0) * 0.16) * (1.0 - uNight * 0.55);

    if (dir.y > 0.015) {
      vec2 at = dir.xz / (dir.y + 0.18) * 0.085 + uTime * 0.0006;
      float n = puffs(at);
      float cover = smoothstep(0.62 - uClouds * 0.2, 0.86 - uClouds * 0.18, n);
      float lit = clamp(0.62 + (n - puffs(at + uSunDir.xz * 0.02)) * 4.0, 0.0, 1.0);
      vec3 cloud = mix(uHorizon * 0.8, mix(uHorizon, vec3(1.0), 0.72 * (1.0 - uNight)), lit);
      color = mix(color, cloud, cover * 0.8 * smoothstep(0.015, 0.16, dir.y));

      if (uNight > 0.55) {
        vec2 grid = dir.xz / (dir.y + 0.35) * 70.0;
        vec2 cell = floor(grid);
        float pick = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
        float star = step(0.975, pick) * (1.0 - smoothstep(0.0, 0.12, length(fract(grid) - 0.5)));
        color += vec3(0.85, 0.9, 1.0) * star * smoothstep(0.55, 1.0, uNight) * (1.0 - smoothstep(0.4, 0.9, uClouds)) * (1.0 - cover) * smoothstep(0.05, 0.3, dir.y);
      }
    }
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

export interface SkyFrame {
  sky: THREE.Color;
  fog: THREE.Color;
  sunColor: THREE.Color;
  sunDir: THREE.Vector3;
  night: number;
  clouds: number;
  elapsed: number;
}

// Cielo con degradado, sol o luna, nubes y estrellas. El horizonte usa el color de la niebla para que el mapa se funda con él.
export class CloseSky {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;

  constructor() {
    this.material = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      uniforms: {
        uZenith: { value: new THREE.Color() },
        uHorizon: { value: new THREE.Color() },
        uSunColor: { value: new THREE.Color() },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uNight: { value: 0 },
        uClouds: { value: 0.4 },
        uTime: { value: 0 },
        uGrain: { value: getGrainTexture() },
      },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.visible = false;
  }

  update(frame: SkyFrame): void {
    const u = this.material.uniforms;
    u.uZenith.value.copy(frame.sky);
    u.uHorizon.value.copy(frame.fog);
    u.uSunColor.value.copy(frame.sunColor);
    u.uSunDir.value.copy(frame.sunDir).normalize();
    u.uNight.value = frame.night;
    u.uClouds.value = frame.clouds;
    u.uTime.value = frame.elapsed;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
