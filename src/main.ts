import './style.css';
import { CameraRig } from './three/cameraRig';
import { createStage } from './three/stage';
import { createWorld } from './three/world';
import { initHud } from './ui/hud';

const mount = document.querySelector<HTMLElement>('#stage');
if (!mount) throw new Error('Missing #stage mount element');

const loader = document.querySelector<HTMLElement>('[data-loader]');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const stage = createStage(mount);
const world = createWorld(stage.renderer, stage.scene, stage.camera);
const rig = new CameraRig(stage.camera, reducedMotion);
const hud = initHud(reducedMotion);

const pointer = { x: 0, y: 0 };
const pointerTarget = { x: 0, y: 0 };
const drag = { x: 0, y: 0 };
const dragTarget = { x: 0, y: 0 };
let scrollProgress = 0;
let scrollTarget = 0;
let firstFrame = true;

// --- Pointer parallax -----------------------------------------------------
window.addEventListener(
  'pointermove',
  (event) => {
    pointerTarget.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointerTarget.y = (event.clientY / window.innerHeight) * 2 - 1;
  },
  { passive: true },
);

// --- Drag to orbit-inspect the active station --------------------------------
// Press + drag on the open scene swings the camera around the model (yaw and
// clamped pitch). Copy cards, code panels, nav and buttons are excluded so
// reading and selecting text still behaves normally.
const INTERACTIVE =
  'a, button, input, textarea, select, [data-no-drag], .section__stack, .hero__copy, .cta__inner, .header, .rail, .footer';
const INSPECT_YAW_LIMIT = 0.95;
const INSPECT_PITCH_LIMIT = 0.34;
const STATION_BOUNDARIES = [0.125, 0.375, 0.625, 0.875] as const;

let dragging = false;
let lastX = 0;
let lastY = 0;

const resetInspect = (): void => {
  dragTarget.x = 0;
  dragTarget.y = 0;
};

const isInteractive = (event: Event): boolean => {
  const target = event.target as Element | null;
  return Boolean(target?.closest(INTERACTIVE));
};

window.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'touch') return;
  if (event.button !== 0) return;
  if (isInteractive(event)) return;

  dragging = true;
  lastX = event.clientX;
  lastY = event.clientY;
  document.body.classList.add('is-dragging');
});

window.addEventListener(
  'pointermove',
  (event) => {
    if (!dragging) return;
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;

    dragTarget.x = Math.max(-INSPECT_YAW_LIMIT, Math.min(INSPECT_YAW_LIMIT, dragTarget.x - dx * 0.0058));
    dragTarget.y = Math.max(-INSPECT_PITCH_LIMIT, Math.min(INSPECT_PITCH_LIMIT, dragTarget.y + dy * 0.0042));
  },
  { passive: true },
);

const endDrag = (): void => {
  if (!dragging) return;
  dragging = false;
  document.body.classList.remove('is-dragging');
};
window.addEventListener('pointerup', endDrag);
window.addEventListener('pointercancel', endDrag);
window.addEventListener('blur', endDrag);

window.addEventListener('dblclick', (event) => {
  if (isInteractive(event)) return;
  resetInspect();
});

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') resetInspect();
});

// --- Scroll ----------------------------------------------------------------
const readScroll = (): void => {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  scrollTarget = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
  // Fade the orbit hint away at the very bottom so it never fights the footer.
  document.body.classList.toggle('is-end', max > 0 && window.scrollY >= max - 8);
};
window.addEventListener('scroll', readScroll, { passive: true });
window.addEventListener('resize', readScroll);
readScroll();
scrollProgress = scrollTarget;

// --- Frame loop -------------------------------------------------------------
let activeStation = -1;

stage.onFrame(({ delta, elapsed }) => {
  const damp = 1 - Math.exp(-delta * 4.2);
  pointer.x += (pointerTarget.x - pointer.x) * damp;
  pointer.y += (pointerTarget.y - pointer.y) * damp;

  const scrollDamp = 1 - Math.exp(-delta * 6);
  scrollProgress += (scrollTarget - scrollProgress) * scrollDamp;

  // Travelling to another station eases the inspection orbit back to its
  // authored framing.
  let station = 0;
  for (const boundary of STATION_BOUNDARIES) {
    if (scrollProgress >= boundary) station += 1;
  }
  if (station !== activeStation) {
    if (activeStation !== -1) resetInspect();
    activeStation = station;
  }

  const dragDamp = 1 - Math.exp(-delta * 6);
  drag.x += (dragTarget.x - drag.x) * dragDamp;
  drag.y += (dragTarget.y - drag.y) * dragDamp;

  document.body.classList.toggle('is-draggable', !dragging);

  rig.update(delta, scrollProgress, pointer, drag);
  world.update(delta, elapsed, { scroll: scrollProgress, reducedMotion, pointer });
  hud.update(scrollProgress);

  if (firstFrame) {
    firstFrame = false;
    loader?.classList.add('is-hidden');
  }
});

stage.renderer.domElement.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  stage.stop();
  loader?.classList.remove('is-hidden');
  const label = loader?.querySelector<HTMLElement>('[data-loader-label]');
  if (label) label.textContent = 'WebGL context lost — reload to restore the scene.';
});

window.addEventListener('pagehide', () => {
  hud.dispose();
  stage.dispose();
});

stage.start();
