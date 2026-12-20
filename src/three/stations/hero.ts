import * as THREE from 'three';
import { createTickRing } from '../instruments';
import { ACCENT, ACCENT_ALT, SHARD_COUNT, stationCenter } from '../palette';
import { createGlowTexture } from '../textures';
import type { Station, StationContext } from '../types';

const DUST_COUNT = 140;

function seeded(index: number): number {
  const x = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Station 0 — the hero sculpture: a high-resolution iridescent torus knot with
 * a glowing core, graduation ticks along two orbit rings, a tilted satellite
 * ring, a field of elongated crystal shards and a pointer-following dust trail.
 */
export function createHeroStation(): Station {
  const group = new THREE.Group();
  const center = stationCenter(0);

  const hero = new THREE.Group();
  group.add(hero);

  // --- Main knot ---------------------------------------------------------
  const knotGeometry = new THREE.TorusKnotGeometry(1.05, 0.3, 320, 56, 2, 3);
  const knotMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x5a5cf5,
    metalness: 1,
    roughness: 0.14,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    iridescence: 1,
    iridescenceIOR: 1.45,
    iridescenceThicknessMinimum: 140,
    iridescenceThicknessMaximum: 520,
    envMapIntensity: 1.6,
  });
  const knot = new THREE.Mesh(knotGeometry, knotMaterial);
  knot.castShadow = true;
  knot.receiveShadow = true;
  hero.add(knot);

  // Fine latitude/longitude wire shell, kept barely visible so it reads as a
  // drafting overlay on the polished surface.
  const wireGeometry = new THREE.TorusKnotGeometry(1.05, 0.3, 160, 30, 2, 3);
  const wireMaterial = new THREE.MeshBasicMaterial({
    color: 0x9fe0ff,
    wireframe: true,
    transparent: true,
    opacity: 0.045,
    depthWrite: false,
  });
  const wireShell = new THREE.Mesh(wireGeometry, wireMaterial);
  wireShell.scale.setScalar(1.075);
  hero.add(wireShell);

  const coreGeometry = new THREE.IcosahedronGeometry(0.24, 1);
  const coreMaterial = new THREE.MeshBasicMaterial({ color: 0x5fd0ff, toneMapped: false });
  const core = new THREE.Mesh(coreGeometry, coreMaterial);
  hero.add(core);

  const coreGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createGlowTexture(
        'rgba(214, 244, 255, 0.7)',
        'rgba(86, 190, 255, 0.28)',
        'rgba(60, 90, 255, 0)',
        0.26,
      ),
      color: 0x86dcff,
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  coreGlow.scale.setScalar(1.9);
  hero.add(coreGlow);

  // --- Satellite ring: tilted guide, three glowing beads ------------------
  const satelliteOrbit = new THREE.Group();
  satelliteOrbit.rotation.set(1.0, 0, 0.15);
  hero.add(satelliteOrbit);

  const satelliteGuide = new THREE.Mesh(
    new THREE.TorusGeometry(2.1, 0.005, 6, 200),
    new THREE.MeshBasicMaterial({
      color: 0x9fb8ff,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  satelliteGuide.rotation.x = Math.PI / 2;
  satelliteOrbit.add(satelliteGuide);

  const satelliteGeometry = new THREE.SphereGeometry(0.062, 24, 24);
  const satelliteMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x5ad1ff,
    emissiveIntensity: 2.2,
    metalness: 0.4,
    roughness: 0.3,
  });
  const satellites = new THREE.Group();
  const satelliteCount = 3;
  for (let index = 0; index < satelliteCount; index += 1) {
    const satellite = new THREE.Mesh(satelliteGeometry, satelliteMaterial);
    const angle = (index / satelliteCount) * Math.PI * 2;
    satellite.position.set(Math.cos(angle) * 2.1, 0, Math.sin(angle) * 2.1);
    satellites.add(satellite);
  }
  satelliteOrbit.add(satellites);

  // --- Orbit rings carrying a glass orb and a chrome orb ------------------
  const orbitRingMaterial = new THREE.MeshBasicMaterial({
    color: 0x93a9ff,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const glassOrbit = new THREE.Group();
  glassOrbit.rotation.set(0.55, 0, 0.35);
  const glassOrbitRing = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.007, 6, 200), orbitRingMaterial);
  glassOrbitRing.rotation.x = Math.PI / 2;
  glassOrbit.add(glassOrbitRing);
  glassOrbit.add(
    createTickRing({
      count: 36,
      radius: 2.45,
      majorEvery: 6,
      length: 0.085,
      majorLength: 0.155,
      thickness: 0.012,
      height: 0.007,
      minorColor: 0x8fa8ff,
      majorColor: 0xe6eeff,
      minorScale: 0.85,
      majorScale: 1.6,
      opacity: 0.62,
    }),
  );

  const glassOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 48, 36),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transmission: 0.95,
      thickness: 1.1,
      ior: 1.46,
      roughness: 0.04,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      attenuationColor: 0x4fd1ff,
      attenuationDistance: 2.4,
      envMapIntensity: 1.4,
    }),
  );
  glassOrb.position.set(2.45, 0, 0);
  glassOrbit.add(glassOrb);
  hero.add(glassOrbit);

  const chromeOrbit = new THREE.Group();
  chromeOrbit.rotation.set(-0.35, 0, -0.6);
  const chromeOrbitRing = new THREE.Mesh(new THREE.TorusGeometry(2.85, 0.007, 6, 220), orbitRingMaterial);
  chromeOrbitRing.rotation.x = Math.PI / 2;
  chromeOrbit.add(chromeOrbitRing);
  chromeOrbit.add(
    createTickRing({
      count: 48,
      radius: 2.85,
      majorEvery: 6,
      length: 0.085,
      majorLength: 0.155,
      thickness: 0.012,
      height: 0.007,
      minorColor: 0x8fa8ff,
      majorColor: 0xe6eeff,
      minorScale: 0.85,
      majorScale: 1.6,
      opacity: 0.62,
    }),
  );

  const chromeOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 48, 36),
    new THREE.MeshStandardMaterial({
      color: 0xf4f6ff,
      metalness: 1,
      roughness: 0.05,
      envMapIntensity: 1.6,
    }),
  );
  chromeOrb.position.set(-2.85, 0, 0);
  chromeOrb.castShadow = true;
  chromeOrbit.add(chromeOrb);
  hero.add(chromeOrbit);

  // --- Shard field: small elongated octahedra drifting in the round -------
  const shardGeometry = new THREE.OctahedronGeometry(0.036, 0);
  const shardMaterial = new THREE.MeshStandardMaterial({
    metalness: 0.9,
    roughness: 0.3,
    envMapIntensity: 1.3,
  });
  const shards = new THREE.InstancedMesh(shardGeometry, shardMaterial, SHARD_COUNT);

  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const tint = new THREE.Color();

  for (let index = 0; index < SHARD_COUNT; index += 1) {
    // Re-roll shards that would land over the copy column (left of the
    // sculpture) so the text side stays quiet and the model owns the right.
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const radius = 3.4 + Math.random() * 5.8;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(THREE.MathUtils.randFloatSpread(2));

      position.set(
        radius * Math.sin(phi) * Math.cos(theta),
        radius * Math.cos(phi) * 0.55 + 0.1,
        radius * Math.sin(phi) * Math.sin(theta),
      );
      const overCopy = position.x < -1.0 && position.y > -2.9 && position.y < 2.5;
      if (!overCopy || attempt === 7) break;
    }

    euler.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    quaternion.setFromEuler(euler);
    const base = 0.36 + Math.random() * 0.7;
    scale.set(base * 0.5, base * 1.9, base * 0.5);

    matrix.compose(position, quaternion, scale);
    shards.setMatrixAt(index, matrix);

    tint.copy(ACCENT).lerp(ACCENT_ALT, Math.random()).multiplyScalar(0.68 + Math.random() * 0.34);
    shards.setColorAt(index, tint);
  }
  shards.instanceMatrix.needsUpdate = true;
  if (shards.instanceColor) shards.instanceColor.needsUpdate = true;
  group.add(shards);

  // --- Faint additive drafting grid ---------------------------------------
  const grid = new THREE.GridHelper(40, 40, 0x35457e, 0x1a2142);
  grid.position.y = -2.6;
  const gridMaterial = grid.material as THREE.Material;
  gridMaterial.transparent = true;
  gridMaterial.opacity = 0.18;
  gridMaterial.blending = THREE.AdditiveBlending;
  gridMaterial.depthWrite = false;
  group.add(grid);

  // --- Pointer-reactive dust trail ---------------------------------------
  const dustGeometry = new THREE.OctahedronGeometry(0.024, 0);
  const dustMaterial = new THREE.MeshBasicMaterial({
    color: 0xa9e8ff,
    toneMapped: false,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const dust = new THREE.InstancedMesh(dustGeometry, dustMaterial, DUST_COUNT);
  dust.frustumCulled = false;
  group.add(dust);

  const dustOrbitRadius = new Float32Array(DUST_COUNT);
  const dustAngle = new Float32Array(DUST_COUNT);
  const dustSpeed = new Float32Array(DUST_COUNT);
  const dustLift = new Float32Array(DUST_COUNT);
  const dustSize = new Float32Array(DUST_COUNT);
  for (let index = 0; index < DUST_COUNT; index += 1) {
    dustOrbitRadius[index] = 0.12 + seeded(index * 4 + 1) ** 1.6 * 1.3;
    dustAngle[index] = seeded(index * 4 + 2) * Math.PI * 2;
    dustSpeed[index] = 0.25 + seeded(index * 4 + 3) * 0.9;
    dustLift[index] = (seeded(index * 4 + 4) - 0.5) * 0.9;
    dustSize[index] = 0.45 + seeded(index * 4 + 5) * 1.1;
  }

  const anchor = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const dustPosition = new THREE.Vector3();
  const dustScale = new THREE.Vector3();
  const dustQuaternion = new THREE.Quaternion();
  const dustMatrix = new THREE.Matrix4();

  let spin = 0;

  const update = (context: StationContext): void => {
    const { delta, elapsed, scroll, motion, camera, pointer } = context;

    spin += delta * 0.12 * motion;
    hero.rotation.y = spin + scroll * Math.PI * 0.9;
    hero.rotation.x = Math.sin(elapsed * 0.22) * 0.12 * motion + scroll * 0.35;
    hero.position.y = Math.sin(elapsed * 0.6) * 0.08 * motion;
    hero.scale.setScalar(1 - scroll * 0.12);

    core.rotation.x -= delta * 0.5 * motion;
    core.rotation.y += delta * 0.7 * motion;
    core.scale.setScalar(1 + Math.sin(elapsed * 1.6) * 0.06 * motion);
    coreGlow.scale.setScalar(1.9 * (1 + Math.sin(elapsed * 1.6) * 0.08 * motion));

    satellites.rotation.y += delta * 0.5 * motion;

    glassOrbit.rotation.y += delta * 0.26 * motion;
    chromeOrbit.rotation.y -= delta * 0.19 * motion;
    glassOrb.rotation.y += delta * 0.4 * motion;
    chromeOrb.rotation.y += delta * 0.5 * motion;

    shards.rotation.y -= delta * 0.03 * motion;
    shards.rotation.x = Math.sin(elapsed * 0.1) * 0.08 * motion;

    // Dust clusters around a point projected in front of the camera,
    // offset by the pointer — the cursor appears to bend stardust.
    camera.getWorldDirection(direction);
    right.crossVectors(direction, camera.up).normalize();
    up.crossVectors(right, direction).normalize();

    anchor
      .copy(camera.position)
      .addScaledVector(direction, 4.2)
      .addScaledVector(right, pointer.x * 2.1)
      .addScaledVector(up, -pointer.y * 1.25);

    for (let index = 0; index < DUST_COUNT; index += 1) {
      const orbit = dustOrbitRadius[index] ?? 0.5;
      const angle = dustAngle[index] ?? 0;
      const speed = dustSpeed[index] ?? 0.5;
      const lift = dustLift[index] ?? 0;
      const size = dustSize[index] ?? 1;

      const theta = angle + elapsed * speed * motion;
      const swirl = Math.cos(theta) * orbit;
      const rise = Math.sin(theta * 1.3 + elapsed * 0.7) * orbit * 0.55 + lift * 0.4;

      dustPosition
        .copy(anchor)
        .addScaledVector(right, swirl)
        .addScaledVector(up, rise)
        .addScaledVector(direction, Math.sin(theta * 0.7 + elapsed * 0.9) * orbit * 0.45);

      const twinkle = 0.55 + 0.45 * Math.sin(elapsed * 2.6 + angle * 5.0);
      dustScale.setScalar(size * twinkle);
      dustMatrix.compose(dustPosition, dustQuaternion, dustScale);
      dust.setMatrixAt(index, dustMatrix);
    }
    dust.instanceMatrix.needsUpdate = true;
  };

  return { group, center, update };
}
