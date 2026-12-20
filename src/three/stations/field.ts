import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createTickRing } from '../instruments';
import { stationCenter } from '../palette';
import type { Station, StationContext } from '../types';

const GRID = 36;
const SPACING = 0.6;
const COUNT = GRID * GRID;
const HALF_SPAN = ((GRID - 1) / 2) * SPACING;
const BASE_Y = -1.4;
const SPARK_COUNT = 48;
const TICK_COUNT = 72;

interface GimbalProbe {
  readonly group: THREE.Group;
  readonly ringA: THREE.Mesh;
  readonly ringB: THREE.Mesh;
  readonly core: THREE.Mesh;
  readonly radius: number;
  readonly speed: number;
  readonly phase: number;
  readonly height: number;
  readonly spinA: number;
  readonly spinB: number;
}

function waveHeight(x: number, z: number, time: number): number {
  const a = Math.sin(x * 0.55 + time * 1.05);
  const b = Math.cos(z * 0.48 + time * 0.8);
  const c = Math.sin((x + z) * 0.3 - time * 0.6);
  return 0.3 + ((a + b + c) * 0.5 + 1.5) * 0.36;
}

/**
 * Station 3 — the instance field: 1,296 rounded wave bars animated inside a
 * single InstancedMesh. Each bar has a baked bottom-to-top vertex gradient and
 * per-instance colours that brighten with the wave crest every frame, while
 * gimbal probes and a graduated datum ring frame the field like an instrument.
 */
export function createFieldStation(): Station {
  const group = new THREE.Group();
  const center = stationCenter(3);

  // Rounded, beveled bars.
  const geometry = new RoundedBoxGeometry(0.46, 1, 0.46, 3, 0.085);
  {
    // Bake a vertical gradient: dark base, bright top. It multiplies with the
    // per-instance colour so even the flat apron reads as sculpted bars.
    const positionAttr = geometry.getAttribute('position');
    const shade = new Float32Array(positionAttr.count * 3);
    for (let index = 0; index < positionAttr.count; index += 1) {
      const t = THREE.MathUtils.clamp(positionAttr.getY(index) + 0.5, 0, 1);
      const value = 0.16 + 0.84 * Math.pow(t, 1.6);
      shade[index * 3] = value;
      shade[index * 3 + 1] = value;
      shade[index * 3 + 2] = value;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  }

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.3,
    roughness: 0.42,
    envMapIntensity: 0.3,
    emissive: 0x050817,
    emissiveIntensity: 0.24,
  });
  const field = new THREE.InstancedMesh(geometry, material, COUNT);
  field.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  field.frustumCulled = false;
  field.castShadow = true;
  field.receiveShadow = true;

  const dynamicColors = new Float32Array(COUNT * 3);
  const colorAttr = new THREE.InstancedBufferAttribute(dynamicColors, 3);
  colorAttr.setUsage(THREE.DynamicDrawUsage);
  field.instanceColor = colorAttr;
  group.add(field);

  const xs = new Float32Array(COUNT);
  const zs = new Float32Array(COUNT);
  /** 1 at the centre of the field, sinking toward 0 at the rim. */
  const packs = new Float32Array(COUNT);
  const baseColors = new Float32Array(COUNT * 3);
  const tint = new THREE.Color();
  const violet = new THREE.Color(0x3f3fd8);
  const azure = new THREE.Color(0x2a9df4);
  const pale = new THREE.Color(0x8fdcff);

  for (let index = 0; index < COUNT; index += 1) {
    const column = index % GRID;
    const row = Math.floor(index / GRID);
    const x = (column - (GRID - 1) / 2) * SPACING;
    const z = (row - (GRID - 1) / 2) * SPACING;
    xs[index] = x;
    zs[index] = z;

    // Bars sink to zero height at the rim so the field dissolves into the
    // void with a clean circular edge instead of a square of flat tiles. A
    // second fade along the left cuts the near-left corner away so the copy
    // column on desktop never has solid bars behind it.
    const rim = THREE.MathUtils.smoothstep(Math.hypot(x, z), 5.2, 8.6);
    const leftFade = THREE.MathUtils.smoothstep(x, -5.9, -4.3);
    packs[index] = (1 - rim) * leftFade;

    // Diagonal palette: deep indigo at the back-left sweeps through azure to
    // pale ice at the front-right. The outer flat apron sinks into near-black.
    const mix = THREE.MathUtils.clamp(0.5 + (x * 0.55 + z * 0.75) / (HALF_SPAN * 1.3), 0.02, 0.98);
    const depthFade = THREE.MathUtils.clamp((z + HALF_SPAN) / (HALF_SPAN * 2), 0, 1);
    tint
      .copy(violet)
      .lerp(azure, mix)
      .lerp(pale, THREE.MathUtils.smoothstep(mix, 0.62, 1.0) * 0.5)
      .multiplyScalar(
        (0.36 + 0.3 * (1 - rim) + (Math.random() - 0.5) * 0.04) *
          (0.76 + depthFade * 0.28) *
          (0.7 + 0.3 * leftFade),
      );
    baseColors[index * 3] = tint.r;
    baseColors[index * 3 + 1] = tint.g;
    baseColors[index * 3 + 2] = tint.b;
  }

  // --- Gimbal probes: glowing core inside two counter-spinning rings -------
  const probes: GimbalProbe[] = [];
  const probePalette = [0x5ad8ff, 0xff8bd0, 0xffc46b];
  for (let index = 0; index < 3; index += 1) {
    const color = probePalette[index] ?? 0x5ad8ff;
    const probe = new THREE.Group();

    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 24, 16),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(1.45),
        toneMapped: false,
      }),
    );
    const ringA = new THREE.Mesh(
      new THREE.TorusGeometry(0.2, 0.01, 8, 64),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.66,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    ringA.rotation.set(1.05, 0.2, 0.3);
    const ringB = new THREE.Mesh(
      new THREE.TorusGeometry(0.3, 0.008, 8, 72),
      new THREE.MeshBasicMaterial({
        color: 0xdfeaff,
        transparent: true,
        opacity: 0.46,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    ringB.rotation.set(-0.4, 0.5, 1.1);

    probe.add(core, ringA, ringB);
    group.add(probe);
    probes.push({
      group: probe,
      ringA,
      ringB,
      core,
      radius: 3.9 + index * 1.05,
      speed: 0.32 + index * 0.1,
      phase: (index * Math.PI * 2) / 3,
      height: 2.35 + index * 0.38,
      spinA: 0.9 + index * 0.18,
      spinB: 0.6 + index * 0.14,
    });
  }

  // --- Drifting sparks above the field -------------------------------------
  const sparks = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.026, 0),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    SPARK_COUNT,
  );
  sparks.frustumCulled = false;
  const sparkRadius = new Float32Array(SPARK_COUNT);
  const sparkAngle = new Float32Array(SPARK_COUNT);
  const sparkHeight = new Float32Array(SPARK_COUNT);
  const sparkSpeed = new Float32Array(SPARK_COUNT);
  const sparkPhase = new Float32Array(SPARK_COUNT);
  const sparkSize = new Float32Array(SPARK_COUNT);
  {
    const sparkTint = new THREE.Color();
    const sparkColors = [0x5ad8ff, 0xff8bd0, 0xffc46b, 0x3f3fd8];
    for (let index = 0; index < SPARK_COUNT; index += 1) {
      sparkRadius[index] = 1.2 + Math.sqrt(Math.random()) * 6.0;
      sparkAngle[index] = Math.random() * Math.PI * 2;
      sparkHeight[index] = 0.9 + Math.random() * 2.5;
      sparkSpeed[index] = (Math.random() - 0.5) * 0.45;
      sparkPhase[index] = Math.random() * Math.PI * 2;
      sparkSize[index] = 0.5 + Math.random() * 0.6;
      const swatch = sparkColors[index % sparkColors.length] ?? 0x5ad8ff;
      sparkTint.set(swatch).lerp(azure, Math.random() * 0.4).multiplyScalar(0.95 + Math.random() * 0.35);
      sparks.setColorAt(index, sparkTint);
    }
    if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
  }
  group.add(sparks);

  // --- Instrument rings and graduated tick marks around the field base -----
  const datumRing = new THREE.Mesh(
    new THREE.TorusGeometry(8.4, 0.022, 8, 240),
    new THREE.MeshBasicMaterial({
      color: 0x6fd6ff,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  datumRing.rotation.x = Math.PI / 2;
  datumRing.position.y = -1.59;
  group.add(datumRing);

  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(9.5, 0.012, 8, 260),
    new THREE.MeshBasicMaterial({
      color: 0x8b7cff,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  outerRing.rotation.x = Math.PI / 2;
  outerRing.position.y = -1.6;
  group.add(outerRing);

  const ticks = createTickRing({
    count: TICK_COUNT,
    radius: 8.9,
    majorEvery: 6,
    length: 0.18,
    majorLength: 0.32,
    thickness: 0.045,
    height: 0.02,
    minorColor: 0x6fc8ff,
    majorColor: 0xdfeaff,
    minorScale: 0.9,
    majorScale: 1.4,
    opacity: 0.64,
  });
  ticks.position.y = -1.585;
  group.add(ticks);

  const fieldLight = new THREE.PointLight(0x6fdcff, 6, 24, 2);
  fieldLight.position.set(0, 5.0, 2.5);
  group.add(fieldLight);

  const rimLight = new THREE.PointLight(0xff4fa3, 7, 22, 2);
  rimLight.position.set(6.5, 2.4, -5.5);
  group.add(rimLight);

  const matrix = new THREE.Matrix4();
  const sparkMatrix = new THREE.Matrix4();
  const sparkPosition = new THREE.Vector3();
  const sparkScale = new THREE.Vector3();
  const sparkQuaternion = new THREE.Quaternion();
  const sparkEuler = new THREE.Euler();
  let time = 0;

  const update = (context: StationContext): void => {
    const { delta, elapsed, motion } = context;
    time += delta * motion;

    for (let index = 0; index < COUNT; index += 1) {
      const x = xs[index] ?? 0;
      const z = zs[index] ?? 0;
      const raw = waveHeight(x, z, time);
      const pack = packs[index] ?? 1;
      const height = raw * pack;
      const centerY = BASE_Y + height / 2;
      // The footprint pinches to zero alongside the height at the rim, so
      // faded bars collapse to nothing instead of leaving flat tiles behind.
      const footprint = Math.min(1, pack * 2.5);

      // scale(footprint, height, footprint) + translate(x, centerY, z).
      matrix.set(
        footprint, 0, 0, x,
        0, height, 0, centerY,
        0, 0, footprint, z,
        0, 0, 0, 1,
      );
      field.setMatrixAt(index, matrix);

      // Colour follows the wave: troughs sit low and saturated, crests burn
      // brighter and shift toward pale ice.
      const crest = THREE.MathUtils.clamp((raw - 0.36) / 0.95, 0, 1);
      const glowT = crest * crest;
      const boost = 0.3 + 0.5 * glowT;
      const paleMix = glowT * 0.16;
      const offset = index * 3;
      dynamicColors[offset] = (baseColors[offset] ?? 0) * boost + pale.r * paleMix;
      dynamicColors[offset + 1] = (baseColors[offset + 1] ?? 0) * boost + pale.g * paleMix;
      dynamicColors[offset + 2] = (baseColors[offset + 2] ?? 0) * boost + pale.b * paleMix;
    }
    field.instanceMatrix.needsUpdate = true;
    colorAttr.needsUpdate = true;

    for (const probe of probes) {
      const angle = probe.phase + elapsed * probe.speed * motion;
      probe.group.position.set(
        Math.cos(angle) * probe.radius,
        probe.height + Math.sin(elapsed * 1.3 + probe.phase) * 0.35 * motion,
        Math.sin(angle) * probe.radius,
      );
      probe.group.rotation.y += delta * 0.5 * motion;
      probe.ringA.rotation.x += delta * probe.spinA * motion;
      probe.ringA.rotation.y += delta * 0.4 * motion;
      probe.ringB.rotation.y -= delta * probe.spinB * motion;
      probe.ringB.rotation.z += delta * 0.3 * motion;
      probe.core.scale.setScalar(1 + Math.sin(elapsed * 2.2 + probe.phase) * 0.1 * motion);
    }

    for (let index = 0; index < SPARK_COUNT; index += 1) {
      const angle = (sparkAngle[index] ?? 0) + elapsed * (sparkSpeed[index] ?? 0) * motion;
      const radius = sparkRadius[index] ?? 1;
      const bob = Math.sin(elapsed * 1.1 + (sparkPhase[index] ?? 0)) * 0.32 * motion;
      sparkPosition.set(Math.cos(angle) * radius, (sparkHeight[index] ?? 1) + bob, Math.sin(angle) * radius);
      const twinkle = 0.55 + 0.45 * Math.sin(elapsed * 2.2 * motion + (sparkPhase[index] ?? 0));
      const size = (sparkSize[index] ?? 1) * (0.7 + 0.5 * twinkle);
      sparkScale.setScalar(size);
      sparkEuler.set(0, elapsed * 0.6 + (sparkPhase[index] ?? 0), elapsed * 0.35);
      sparkQuaternion.setFromEuler(sparkEuler);
      sparkMatrix.compose(sparkPosition, sparkQuaternion, sparkScale);
      sparks.setMatrixAt(index, sparkMatrix);
    }
    sparks.instanceMatrix.needsUpdate = true;

    ticks.rotation.y -= delta * 0.035 * motion;
    datumRing.rotation.z += delta * 0.03 * motion;
    fieldLight.intensity = 6 + Math.sin(elapsed * 1.3) * 1.6 * motion;
  };

  return { group, center, update };
}
