// Grain is sampled in the sculpt's rest space so a scratch stays on its
// scale as the animal banks. Shared across the two broods and the fire.
import * as THREE from 'three';
import { mulberry32 } from '../noise.js';

let noise;
export function noiseField() {
  if (noise) return noise;
  const random = mulberry32(77933), n = 64;
  const bytes = Uint8Array.from({ length: n ** 3 }, () => 256 * random());
  noise = new THREE.Data3DTexture(bytes, n, n, n);
  noise.format = THREE.RedFormat;
  noise.magFilter = THREE.LinearFilter;
  noise.minFilter = THREE.LinearMipmapLinearFilter;
  noise.generateMipmaps = true;
  noise.wrapS = noise.wrapT = noise.wrapR = THREE.RepeatWrapping;
  noise.needsUpdate = true;
  return noise;
}

const grain = `
  vec3 hide = vRestPosition * vec3(1.,1.,grainScale.z);
  float mottle = texture(hideNoise, hide * .11).r - .5;
  float pores = texture(hideNoise, hide * .68).r - .5;
  float tooth = texture(hideNoise, hide.yzx * 1.64).r - .5;
  diffuseColor.rgb *= 1. + (mottle * .53 + pores * .37 + tooth * .27) * grainScale.x;
  roughnessFactor = clamp(roughnessFactor + (pores * .35 - mottle * .25) * grainScale.x, .2, .94);
  // A derivative of the actual displaced surface, independent of UV seams.
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 alongX = cross(sy, normal), alongY = cross(normal, sx);
  float height = (mottle * .0045 + pores * .0034 + tooth * .0015) * grainScale.y;
  float det = dot(sx, alongX);
  vec3 slope = (dFdx(height) * alongX + dFdy(height) * alongY) * sign(det);
  normal = normalize(max(abs(det), .0000001) * normal - slope);
  // Amber transmitted sunlight on the shaded face of the thin web.
  #if NUM_DIR_LIGHTS > 0
    float through = max(0., -dot(normal, directionalLights[0].direction)) * grainScale.w;
    totalEmissiveRadiance += through * directionalLights[0].color * diffuseColor.rgb * vec3(.17, .085, .036);
  #endif
`;
const materials = new Map();
export function surface(key) {
  if (materials.has(key)) return materials.get(key);
  const metal = key === 'iron' || key === 'brass', web = key === 'membrane', scale = key === 'enamel';
  const m = key === 'glow'
    ? new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
    : new THREE.MeshStandardMaterial({ vertexColors: true, metalness: metal ? 0.55 : 0.026,
      roughness: metal ? 0.375 : scale ? 0.49 : key === 'leather' ? 0.63 : 0.75 });
  if (key !== 'glow') {
    m.color.setScalar(metal ? 0.78 : scale ? 0.59 : web ? 0.62 : 0.71);
    const strength = new THREE.Vector4(metal ? 0.71 : web ? 1 : 0.864, metal ? 0.48 : 1, web ? 0.38 : metal ? 0.56 : 1, +web);
    const shared = m.onBeforeCompile;
    m.onBeforeCompile = (sh, renderer) => {
      shared.call(m, sh, renderer);
      sh.uniforms.hideNoise = { value: noiseField() };
      sh.uniforms.grainScale = { value: strength };
      const rest = 'varying vec3 vRestPosition;\n';
      sh.vertexShader = rest + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRestPosition = position;');
      sh.fragmentShader = rest + 'uniform highp sampler3D hideNoise;\nuniform vec4 grainScale;\n' +
        sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + grain);
    };
  }
  materials.set(key, m);
  return m;
}
