import * as THREE from 'three';

const NEAR = { gone: 1.7, whole: 3 };
const LINE = { gone: 0.9, whole: 1.7 };

export interface AllyFade {
  // 0 se ve completa y 1 desaparece.
  uniform: { value: number };
}

// Cuánto se desvanece una tropa: por estar pegada a la cámara o por quedar entre la cámara y el héroe.
export function allyCover(camera: THREE.Vector3, hero: THREE.Vector3, ally: THREE.Vector3): number {
  const rx = ally.x - camera.x;
  const ry = ally.y + 1 - camera.y;
  const rz = ally.z - camera.z;
  const near = 1 - THREE.MathUtils.smoothstep(Math.hypot(rx, ry, rz), NEAR.gone, NEAR.whole);
  const lx = hero.x - camera.x;
  const lz = hero.z - camera.z;
  const reach = Math.hypot(lx, lz);
  if (reach < 1.1) return near;
  const along = (rx * lx + rz * lz) / reach;
  if (along <= 0 || along >= reach - 0.4) return near;
  const gap = Math.abs(rx * lz - rz * lx) / reach;
  return Math.max(near, 1 - THREE.MathUtils.smoothstep(gap, LINE.gone, LINE.whole));
}

// Cada tropa tiene sus propios materiales: todos leen el mismo valor y se deshacen en puntos. La sombra se queda.
export function makeFadeable(model: THREE.Object3D): AllyFade {
  const uniform = { value: 0 };
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uGone = uniform;
        shader.fragmentShader = `uniform float uGone;\n${shader.fragmentShader}`.replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
          if (uGone > 0.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < uGone) discard;`,
        );
      };
      mat.customProgramCacheKey = () => 'goh-tropa';
    }
  });
  return { uniform };
}
