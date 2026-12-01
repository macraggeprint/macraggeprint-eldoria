import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    grain: { value: 0.045 },
    vignette: { value: 0.42 },
    aberration: { value: 0.0016 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float time;
    uniform float grain;
    uniform float vignette;
    uniform float aberration;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7)) + time * 43.7) * 43758.5453);
    }

    void main() {
      vec2 uv = vUv;
      vec2 fromCenter = uv - 0.5;
      float d = dot(fromCenter, fromCenter);

      float ab = aberration * (0.4 + d * 3.0);
      float r = texture2D(tDiffuse, uv + fromCenter * ab).r;
      vec4 c4 = texture2D(tDiffuse, uv);
      float b = texture2D(tDiffuse, uv - fromCenter * ab).b;
      vec3 col = vec3(r, c4.g, b);

      col *= 1.0 - vignette * d * 2.1;

      float n = hash(uv * vec2(1920.0, 1080.0));
      col += (n - 0.5) * grain;

      gl_FragColor = vec4(col, c4.a);
    }
  `,
};

export function createComposer(renderer, scene, camera, bloomEnabled = true) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));

  let bloom = null;
  if (bloomEnabled) {
    bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.32, 0.55, 0.82);
    composer.addPass(bloom);
  }

  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);

  composer.addPass(new OutputPass());

  return {
    composer,
    grade,
    setSize(w, h) {
      composer.setSize(w, h);
      if (bloom) bloom.setSize(w, h);
    },
    update(t) {
      grade.uniforms.time.value = t;
    },
  };
}
