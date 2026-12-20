import type * as THREE from 'three';

export interface PointerState {
  x: number;
  y: number;
}

/** Damped orbit-inspection offset in radians (yaw, pitch). */
export interface DragState {
  x: number;
  y: number;
}

export interface StationContext {
  /** Seconds since previous frame (clamped). */
  delta: number;
  /** Seconds since start. */
  elapsed: number;
  /** Damped scroll progress 0 → 1. */
  scroll: number;
  /** 0 when prefers-reduced-motion is set, otherwise 1. */
  motion: number;
  camera: THREE.PerspectiveCamera;
  pointer: PointerState;
}

/** One self-contained 3D scene along the scroll journey. */
export interface Station {
  readonly group: THREE.Group;
  /** World-space anchor used to move shadows and the key light rig. */
  readonly center: THREE.Vector3;
  update(context: StationContext): void;
}
