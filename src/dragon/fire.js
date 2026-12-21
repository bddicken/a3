// A column of burning gas, sampled from the camera ray through a box aligned
// to the snout and the target. Noise moves with the jet. The front arrives
// at the damage tick, then a separate pocket of fire boils up at the impact.
import * as THREE from 'three';
import { smoothstep } from '../noise.js';
import { noiseField } from './surface.js';

let box;
const Z = new THREE.Vector3(0, 0, 1);
const vertexShader = `
  varying vec3 origin, point;
  uniform vec3 size;
  void main() {
    origin = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz * size;
    point = position * size;
    origin.z -= .24; point.z -= .24;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;
const fragmentShader = `
  precision highp sampler3D;
  varying vec3 origin, point;
  uniform sampler3D field;
  uniform vec3 size, up;
  uniform float age, extent, aerial, red;
  float N(vec3 p) { return textureLod(field, p * (1. / 64.), 0.).r - .5; }
  float curl(vec3 p) {
    return N(p) * .89 + N(p.yzx * 2.31) * .57 + N(p.zxy * 4.83) * .31 + N(p * 9.72) * .18;
  }
  vec3 flame(float h) {
    vec3 c = mix(vec3(.15,.012,.007), vec3(1.96,.082,.006), smoothstep(.0,.24,h));
    c = mix(c, vec3(4.2,.98,.031), smoothstep(.2,.5,h));
    c = mix(c, vec3(5.7,3.17,.29), smoothstep(.47,.74,h));
    c = mix(c, vec3(7.4,6.15,3.65), smoothstep(.7,.93,h));
    return c * mix(vec3(1.), vec3(1.18,.57,.31), red);
  }
  void main() {
    vec3 ray = normalize(point - origin);
    vec3 lo = vec3(-size.xy*.5,-.24), hi = vec3(size.xy*.5,size.z-.24);
    vec3 a = (lo - origin) / ray, b = (hi - origin) / ray;
    vec3 enter = min(a,b), leave = max(a,b);
    float t0 = max(0.,max(enter.x,max(enter.y,enter.z))), t1 = min(leave.x,min(leave.y,leave.z));
    if(t0 >= t1) discard;
    float lead = clamp((age-.44)/.51,0.,1.075), trailing = clamp((age-1.34)/.55,0.,1.28);
    float flash = smoothstep(.89,1.03,age) * (1.-smoothstep(1.53-.35*aerial,2.2-.48*aerial,age));
    float power = smoothstep(.39,.55,age) * (1.-smoothstep(1.49,1.99,age));
    float stepSize = (t1 - t0) / 40.;
    float jitter = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.00584))));
    float depth = t0 + stepSize * jitter;
    vec4 result = vec4(0.);
    for(int i=0;i<40;i++) {
      vec3 q = origin + depth * ray;
      depth += stepSize;
      float v = clamp(q.z/extent,0.,1.);
      vec3 tip = q - vec3(0.,0.,extent);
      float surge = sin(v*15.-age*24.);
      float radius = .134 + v*(.41+.154*surge+.29*v)*(1.-.45*aerial);
      float cap = length(vec2(max(0.,q.z-lead*extent),max(0.,trailing*extent-q.z)));
      vec2 bend = vec2(sin(13.*v-age*19.),cos(16.*v-age*18.)) * v*.142;
      vec3 crossSection = vec3(q.xy - bend,cap);
      float r = length(crossSection);
      float height = dot(tip,up);
      vec3 lateral = tip - height * up;
      float splash = length(lateral + up * (height-.4*flash) * (.92+.09*height));
      if(r > radius*2.25 && splash > 2.-aerial*.68) continue;
      vec3 flow = vec3(q.xy*3.,(q.z-age*extent*1.72)*1.31);
      float grit = curl(flow + vec3(.8*surge*v,age,0.));
      float jet = (1.-r / radius + (1.15+.17*v)*grit) * power;
      vec3 pool = tip * 2.39 - up * (age*5.3);
      float tongues = curl(pool + lateral * (.48 + .62*height));
      float burst = flash * (1.-splash/(1.08-.48*aerial) + tongues*1.49);
      float fire = max(jet,burst);
      if(fire < .018) continue;
      float hot = clamp(fire*(1.2-.33*v) + .06*grit,0.,1.);
      float k = (1.-exp(-stepSize*(7.9*fire+.65)*smoothstep(.015,.17,fire))) * (1.-result.a);
      result += vec4(flame(hot)*k,k);
      if(result.a>.985) break;
    }
    if(result.a<.002)discard;
    gl_FragColor = vec4(result.rgb/result.a, result.a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function makeBreath(team) {
  const uniforms = {
    field: { value: noiseField() }, size: { value: new THREE.Vector3() }, up: { value: new THREE.Vector3() },
    age: { value: 0 }, extent: { value: 1 }, aerial: { value: 0 }, red: { value: team ? 1 : 0 },
  };
  const material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false });
  box ||= new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
  const mesh = new THREE.Mesh(box, material);
  mesh.userData.sharedGeo = true;
  mesh.renderOrder = 5;
  const direction = new THREE.Vector3(), inv = new THREE.Quaternion();
  return {
    mesh,
    draw(start, end, age, air) {
      const d = Math.max(0.2, direction.subVectors(end, start).length());
      direction.normalize();
      mesh.position.copy(start).addScaledVector(direction, -0.24);
      mesh.quaternion.setFromUnitVectors(Z, direction);
      mesh.scale.set(4.2, 4.2, d + 2.24);
      uniforms.size.value.copy(mesh.scale);
      uniforms.up.value.set(0, 1, 0).applyQuaternion(inv.copy(mesh.quaternion).invert());
      uniforms.age.value = age;
      uniforms.aerial.value = +air;
      uniforms.extent.value = d;
      mesh.visible = age > 0.4 && age < 2.2;
    },
    dispose() { mesh.removeFromParent(); material.dispose(); },
  };
}

// The same pair of lights follows the nearest firing dragon. A fixed number
// keeps Three from compiling new materials every time the rider takes a shot.
export class Firelight {
  constructor(root) {
    this.maw = new THREE.PointLight('#ff8c29', 0, 4.2, 1.8);
    this.burst = new THREE.PointLight('#ff7620', 0, 6.5, 1.72);
    root.add(this.maw, this.burst);
  }
  reset() { this.near = Infinity; this.maw.intensity = this.burst.intensity = 0; }
  shine(eye, start, end, age) {
    const d = eye.distanceToSquared(start);
    if (d > this.near) return;
    this.near = d;
    this.maw.position.copy(start);
    this.burst.position.copy(end).lerp(start, 0.1);
    const flicker = 1 + 0.15 * Math.sin(age * 56.89) + 0.11 * Math.sin(age * 35.3);
    this.maw.intensity = 4.61 * flicker * smoothstep(0.08, 0.41, age) * (1 - smoothstep(1.33, 1.64, age));
    this.burst.intensity = 29.5 * flicker * smoothstep(0.76, 0.97, age) * (1 - smoothstep(1.55, 2.2, age));
  }
}
