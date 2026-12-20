import * as THREE from 'three';

export interface TickRingOptions {
  /** Number of ticks spaced evenly around the circle. */
  readonly count: number;
  readonly radius: number;
  /** Every Nth tick is longer and brighter. Use 0 for uniform ticks. */
  readonly majorEvery?: number;
  readonly length?: number;
  readonly majorLength?: number;
  readonly thickness?: number;
  readonly height?: number;
  readonly minorColor?: number;
  readonly majorColor?: number;
  readonly minorScale?: number;
  readonly majorScale?: number;
  readonly opacity?: number;
}

/**
 * Precision graduation marks laid out in the XZ plane, evenly spaced around
 * a circle. The inner end of every tick sits on `radius`; major ticks grow
 * outward. Rotate the mesh by PI/2 on X to lay the ring in the XY plane.
 */
export function createTickRing(options: TickRingOptions): THREE.InstancedMesh {
  const count = options.count;
  const radius = options.radius;
  const length = options.length ?? 0.1;
  const majorLength = options.majorLength ?? length * 1.8;
  const thickness = options.thickness ?? 0.014;
  const height = options.height ?? 0.008;
  const majorEvery = options.majorEvery ?? 6;
  const minorColor = new THREE.Color(options.minorColor ?? 0x9db6ff);
  const majorColor = new THREE.Color(options.majorColor ?? 0xe8f0ff);
  const minorScale = options.minorScale ?? 0.85;
  const majorScale = options.majorScale ?? 1.5;

  const geometry = new THREE.BoxGeometry(length, height, thickness);
  const material = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: options.opacity ?? 0.6,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const ticks = new THREE.InstancedMesh(geometry, material, count);
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const tint = new THREE.Color();

  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2;
    const major = majorEvery > 0 && index % majorEvery === 0;
    // Growing the tick from its inner end keeps the ring's inner edge crisp.
    const mid = radius + (major ? (majorLength - length) * 0.5 : 0);
    position.set(Math.cos(angle) * mid, 0, Math.sin(angle) * mid);
    euler.set(0, -angle, 0);
    quaternion.setFromEuler(euler);
    scale.set(major ? majorLength / length : 1, 1, 1);
    matrix.compose(position, quaternion, scale);
    ticks.setMatrixAt(index, matrix);

    tint.copy(major ? majorColor : minorColor).multiplyScalar(major ? majorScale : minorScale);
    ticks.setColorAt(index, tint);
  }

  ticks.instanceMatrix.needsUpdate = true;
  if (ticks.instanceColor) ticks.instanceColor.needsUpdate = true;
  return ticks;
}
