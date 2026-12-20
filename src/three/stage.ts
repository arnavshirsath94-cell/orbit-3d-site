import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { FilmPass } from 'three/addons/postprocessing/FilmPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/**
 * Multiplicative vignette. The stock VignetteShader mixes toward a flat grey,
 * which lights up transparent pixels on an alpha canvas; this one only scales
 * RGB, so empty pixels stay at (0, 0, 0, 0) and the page background shows.
 */
const VignetteShader = {
  name: 'VignetteShader',
  uniforms: {
    tDiffuse: { value: null },
    offset: { value: 1.0 },
    darkness: { value: 1.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float offset;
    uniform float darkness;
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec2 uv = (vUv - vec2(0.5)) * vec2(offset);
      float vfact = 1.0 - darkness * smoothstep(0.08, 0.82, dot(uv, uv));
      gl_FragColor = vec4(texel.rgb * vfact, texel.a);
    }
  `,
};

export interface FrameInfo {
  /** Seconds since the previous frame, clamped to avoid huge jumps after tab switches. */
  delta: number;
  /** Seconds since the stage started. */
  elapsed: number;
}

export type FrameHandler = (frame: FrameInfo) => void;

export interface Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly composer: EffectComposer;
  onFrame(handler: FrameHandler): void;
  start(): void;
  stop(): void;
  dispose(): void;
}

const MAX_PIXEL_RATIO = 2;

/**
 * Owns the renderer, camera, post-processing chain and the animation loop.
 * Keeps the DOM concerns (mounting, resize, visibility) in one place.
 */
export function createStage(mount: HTMLElement): Stage {
  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 260);
  camera.position.set(0.45, 0.55, 8.7);

  // Transparent canvas: the page background shows through empty pixels, so
  // the stage can sit above the copy on desktop and the models render in
  // front of the text. The post chain keeps alpha intact end to end.
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.domElement.className = 'stage-canvas';
  mount.appendChild(renderer.domElement);

  // --- Post-processing chain ---------------------------------------------
  // RenderPass, bloom, vignette, film and output all preserve alpha, so the
  // glow composites over the page while untouched pixels stay transparent.
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));

  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.32, 0.6, 0.9);
  composer.addPass(bloom);

  const vignette = new ShaderPass(VignetteShader);
  const vignetteOffset = vignette.uniforms.offset;
  if (vignetteOffset) vignetteOffset.value = 1.05;
  const vignetteDarkness = vignette.uniforms.darkness;
  if (vignetteDarkness) vignetteDarkness.value = 0.88;
  composer.addPass(vignette);

  const film = new FilmPass(0.06, false);
  composer.addPass(film);

  composer.addPass(new OutputPass());

  const timer = new THREE.Timer();
  timer.connect(document);
  const handlers: FrameHandler[] = [];
  let frameId = 0;
  let running = false;

  const renderFrame = (timestamp?: number): void => {
    frameId = requestAnimationFrame(renderFrame);

    timer.update(timestamp);
    const delta = Math.min(timer.getDelta(), 1 / 20);
    const elapsed = timer.getElapsed();

    for (const handler of handlers) handler({ delta, elapsed });

    composer.render();
  };

  const start = (): void => {
    if (running) return;
    running = true;
    timer.reset();
    renderFrame();
  };

  const stop = (): void => {
    running = false;
    cancelAnimationFrame(frameId);
  };

  const resize = (): void => {
    const width = mount.clientWidth || window.innerWidth;
    const height = mount.clientHeight || window.innerHeight;
    const pixelRatio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);

    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(width, height);
  };

  const observer = new ResizeObserver(resize);
  observer.observe(mount);

  const onVisibilityChange = (): void => {
    if (document.hidden) stop();
    else start();
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  resize();

  return {
    renderer,
    scene,
    camera,
    composer,
    onFrame: (handler) => {
      handlers.push(handler);
    },
    start,
    stop,
    dispose: () => {
      stop();
      timer.dispose();
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);

      scene.traverse((object) => {
        const mesh = object as Partial<THREE.Mesh>;
        mesh.geometry?.dispose();
        const material = mesh.material;
        if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
        else material?.dispose();
      });

      composer.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
