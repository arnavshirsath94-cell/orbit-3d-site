import * as THREE from 'three';
import { STATION_SPACING } from './palette';
import type { DragState, PointerState } from './types';

interface Keyframe {
  readonly at: number;
  readonly position: THREE.Vector3;
  readonly target: THREE.Vector3;
  readonly fov: number;
}

const S = STATION_SPACING;

/**
 * Camera flight path mapped to scroll progress 0 → 1.
 * Dwell keyframes sit on the station centres (0, .25, .5, .75, 1) with paired
 * motion keyframes so the camera drifts while you read each section. Station
 * keyframes hold the model close and right-of-centre so it sits in front of
 * the viewer beside the copy column.
 */
const KEYFRAMES: readonly Keyframe[] = [
  // Hero — sculpture at z = 0, biased right of the headline
  { at: 0.0, position: new THREE.Vector3(0.45, 0.55, 8.7), target: new THREE.Vector3(-0.55, 0.02, 0), fov: 44 },
  { at: 0.11, position: new THREE.Vector3(2.5, 1.1, 6.5), target: new THREE.Vector3(-0.45, 0.08, 0), fov: 42 },
  // Materials lab at z = -40 — the orb cluster owns the right two thirds.
  { at: 0.11, position: new THREE.Vector3(-1.1, 1.35, -S + 9.2), target: new THREE.Vector3(-2.12, 0.32, -S), fov: 43 },
  { at: 0.25, position: new THREE.Vector3(-1.3, 1.05, -S + 9.0), target: new THREE.Vector3(-2.12, 0.3, -S), fov: 42 },
  { at: 0.34, position: new THREE.Vector3(0.15, 0.62, -S + 9.0), target: new THREE.Vector3(-2.12, 0.28, -S), fov: 42 },
  // Orrery at z = -80
  { at: 0.47, position: new THREE.Vector3(-1.0, 3.4, -2 * S + 11.9), target: new THREE.Vector3(-2.6, 0.15, -2 * S), fov: 45 },
  { at: 0.56, position: new THREE.Vector3(-4.4, 2.0, -2 * S + 11.3), target: new THREE.Vector3(-2.6, 0.15, -2 * S), fov: 44 },
  // Instance field at z = -120 — the target sits left of the grid so the
  // vivid dune core stays right of the copy and only its faded apron overlaps.
  { at: 0.7, position: new THREE.Vector3(-4.0, 6.0, -3 * S + 14.4), target: new THREE.Vector3(-9.2, -0.25, -3 * S - 1.2), fov: 44 },
  { at: 0.8, position: new THREE.Vector3(0.4, 5.3, -3 * S + 14.0), target: new THREE.Vector3(-9.2, -0.2, -3 * S - 1.2), fov: 44 },
  // Portal at z = -160
  { at: 0.92, position: new THREE.Vector3(-0.6, 1.3, -4 * S + 9.9), target: new THREE.Vector3(-2.15, 0.3, -4 * S), fov: 43 },
  { at: 1.0, position: new THREE.Vector3(-2.0, 0.85, -4 * S + 10.2), target: new THREE.Vector3(-2.15, 0.32, -4 * S), fov: 44 },
];

const PARALLAX_X = 0.55;
const PARALLAX_Y = 0.35;
/** Lowest camera height while orbiting, so inspection never dips under a floor. */
const MIN_CAMERA_Y = -1.2;

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const WORLD_RIGHT = new THREE.Vector3(1, 0, 0);

function easeInOutCubic(value: number): number {
  return value < 0.5 ? 4 * value * value * value : 1 - Math.pow(-2 * value + 2, 3) / 2;
}

/**
 * Drives the camera from scroll progress, layers a damped drag-to-orbit
 * inspection offset around the current target, then adds pointer parallax.
 * On narrow (portrait) viewports the camera pulls back along its view axis
 * and slides out the right-of-centre bias so each station stays framed.
 */
export class CameraRig {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly reducedMotion: boolean;

  private readonly smoothPosition = new THREE.Vector3();
  private readonly smoothTarget = new THREE.Vector3();
  private readonly desiredPosition = new THREE.Vector3();
  private readonly desiredTarget = new THREE.Vector3();
  private readonly offset = new THREE.Vector3();

  private smoothFov: number;

  constructor(camera: THREE.PerspectiveCamera, reducedMotion: boolean) {
    this.camera = camera;
    this.reducedMotion = reducedMotion;
    this.smoothFov = camera.fov;

    const first = KEYFRAMES[0];
    if (first) {
      this.smoothPosition.copy(first.position);
      this.smoothTarget.copy(first.target);
      camera.position.copy(first.position);
      camera.lookAt(first.target);
    }
  }

  update(delta: number, scroll: number, pointer: PointerState, orbit: DragState): void {
    const progress = THREE.MathUtils.clamp(scroll, 0, 1);
    const [from, to, local] = this.segment(progress);

    const eased = easeInOutCubic(local);
    this.desiredPosition.lerpVectors(from.position, to.position, eased);
    this.desiredTarget.lerpVectors(from.target, to.target, eased);

    const aspect = this.camera.aspect;
    const fit = THREE.MathUtils.clamp(0.72 / Math.max(aspect, 0.35), 1, 1.9);
    if (fit > 1) {
      this.offset.subVectors(this.desiredPosition, this.desiredTarget).multiplyScalar(fit);
      this.desiredPosition.copy(this.desiredTarget).add(this.offset);
    }

    // The keyframes bias the target left so stations sit beside the copy on
    // desktop. On narrow screens slide that bias out so the station is centred
    // behind the stacked cards.
    const narrow = THREE.MathUtils.clamp((0.95 - aspect) / 0.4, 0, 1);
    const recentre = -this.desiredTarget.x * narrow;
    this.desiredTarget.x += recentre;
    this.desiredPosition.x += recentre;

    // Drag inspection: walk the camera around the target so every side of the
    // model can be seen. Dragging right swings the camera left (the model
    // turns with the cursor); dragging down lifts the camera to reveal the top.
    this.offset.subVectors(this.desiredPosition, this.desiredTarget);
    this.offset.applyAxisAngle(WORLD_UP, -orbit.x);
    this.offset.applyAxisAngle(WORLD_RIGHT, -orbit.y);
    this.desiredPosition.copy(this.desiredTarget).add(this.offset);
    if (this.desiredPosition.y < MIN_CAMERA_Y) this.desiredPosition.y = MIN_CAMERA_Y;

    const motion = this.reducedMotion ? 0 : 1;
    this.desiredPosition.x += pointer.x * PARALLAX_X * motion;
    this.desiredPosition.y -= pointer.y * PARALLAX_Y * motion;

    const alpha = 1 - Math.exp(-delta * 3.6);
    this.smoothPosition.lerp(this.desiredPosition, alpha);
    this.smoothTarget.lerp(this.desiredTarget, alpha);

    const desiredFov = THREE.MathUtils.lerp(from.fov, to.fov, eased);
    this.smoothFov = THREE.MathUtils.lerp(this.smoothFov, desiredFov, alpha);

    this.camera.position.copy(this.smoothPosition);
    this.camera.lookAt(this.smoothTarget);

    if (Math.abs(this.camera.fov - this.smoothFov) > 0.01) {
      this.camera.fov = this.smoothFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private segment(progress: number): readonly [Keyframe, Keyframe, number] {
    const first = KEYFRAMES[0];
    const last = KEYFRAMES[KEYFRAMES.length - 1];
    if (!first || !last) throw new Error('Camera path needs at least one keyframe');

    if (progress <= first.at) return [first, first, 0];
    if (progress >= last.at) return [last, last, 0];

    for (let index = 0; index < KEYFRAMES.length - 1; index += 1) {
      const from = KEYFRAMES[index];
      const to = KEYFRAMES[index + 1];
      if (!from || !to) continue;
      if (progress >= from.at && progress <= to.at) {
        const span = to.at - from.at;
        const local = span === 0 ? 0 : (progress - from.at) / span;
        return [from, to, local];
      }
    }

    return [last, last, 0];
  }
}
