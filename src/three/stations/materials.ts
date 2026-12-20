import * as THREE from 'three';
import { createTickRing } from '../instruments';
import { stationCenter } from '../palette';
import type { Station, StationContext } from '../types';

interface FloatingOrb {
  readonly mesh: THREE.Mesh;
  readonly baseY: number;
  readonly phase: number;
  readonly spinSpeed: number;
}

/** Evenly spaced metallic beads on the XZ plane, with every Nth bead enlarged. */
function createBeadRing(
  count: number,
  radius: number,
  majorEvery: number,
  minorColor: number,
  majorColor: number,
): THREE.InstancedMesh {
  const geometry = new THREE.SphereGeometry(0.048, 14, 10);
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.95,
    roughness: 0.22,
    envMapIntensity: 1.25,
  });
  const beads = new THREE.InstancedMesh(geometry, material, count);
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const tint = new THREE.Color();
  const minor = new THREE.Color(minorColor);
  const major = new THREE.Color(majorColor);

  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2;
    const isMajor = index % majorEvery === 0;
    position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    scale.setScalar(isMajor ? 1.62 : 1);
    matrix.compose(position, quaternion, scale);
    beads.setMatrixAt(index, matrix);
    tint.copy(isMajor ? major : minor).multiplyScalar(isMajor ? 1.15 : 0.95);
    beads.setColorAt(index, tint);
  }

  beads.instanceMatrix.needsUpdate = true;
  if (beads.instanceColor) beads.instanceColor.needsUpdate = true;
  return beads;
}

/**
 * Station 1 — the materials lab: five polished spheres (refractive glass with
 * a refracted inner armillary, mirror chrome, iridescent clearcoat, warm gold
 * and a porcelain sheen pearl) floating over a lathe-turned pedestal, ringed
 * by two graduated bead orbits.
 */
export function createMaterialsStation(): Station {
  const group = new THREE.Group();
  const center = stationCenter(1);

  // --- Lathe-turned pedestal ----------------------------------------------
  const profile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(2.9, 0.0),
    new THREE.Vector2(3.06, 0.04),
    new THREE.Vector2(3.12, 0.14),
    new THREE.Vector2(3.02, 0.26),
    new THREE.Vector2(2.82, 0.34),
    new THREE.Vector2(2.48, 0.37),
    new THREE.Vector2(2.36, 0.37),
    new THREE.Vector2(2.31, 0.33),
    new THREE.Vector2(0.0, 0.33),
  ];
  const pedestal = new THREE.Mesh(
    new THREE.LatheGeometry(profile, 128),
    new THREE.MeshPhysicalMaterial({
      color: 0x05060a,
      metalness: 0.3,
      roughness: 0.6,
      clearcoat: 0.3,
      clearcoatRoughness: 0.35,
      envMapIntensity: 0.2,
    }),
  );
  pedestal.position.y = -2.6;
  pedestal.receiveShadow = true;
  group.add(pedestal);

  const goldTrim = new THREE.Mesh(
    new THREE.TorusGeometry(2.92, 0.024, 12, 200),
    new THREE.MeshStandardMaterial({
      color: 0xdfa862,
      metalness: 1,
      roughness: 0.22,
      emissive: 0x2a1600,
      emissiveIntensity: 0.25,
      envMapIntensity: 1.1,
    }),
  );
  goldTrim.rotation.x = Math.PI / 2;
  goldTrim.position.y = -2.255;
  group.add(goldTrim);

  const lowerTrim = new THREE.Mesh(
    new THREE.TorusGeometry(3.1, 0.016, 10, 200),
    new THREE.MeshStandardMaterial({ color: 0x8b93c8, metalness: 0.9, roughness: 0.3, envMapIntensity: 0.85 }),
  );
  lowerTrim.rotation.x = Math.PI / 2;
  lowerTrim.position.y = -2.47;
  group.add(lowerTrim);

  const recessGlow = new THREE.Mesh(
    new THREE.TorusGeometry(2.34, 0.028, 10, 200),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0x7fe6ff).multiplyScalar(1.1),
      toneMapped: false,
    }),
  );
  recessGlow.rotation.x = Math.PI / 2;
  recessGlow.position.y = -2.245;
  group.add(recessGlow);

  // Graduated measuring ring set into the top of the pedestal.
  const pedestalTicks = createTickRing({
    count: 72,
    radius: 2.62,
    majorEvery: 6,
    length: 0.12,
    majorLength: 0.2,
    thickness: 0.013,
    height: 0.008,
    minorColor: 0xc7d2ff,
    majorColor: 0xffdca8,
    minorScale: 0.75,
    majorScale: 1.3,
    opacity: 0.7,
  });
  pedestalTicks.position.y = -2.238;
  group.add(pedestalTicks);

  // --- Halo rings ---------------------------------------------------------
  const haloInner = new THREE.Mesh(
    new THREE.TorusGeometry(3.34, 0.018, 8, 220),
    new THREE.MeshBasicMaterial({
      color: 0x8fa4ff,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  haloInner.rotation.x = Math.PI / 2;
  haloInner.position.y = -2.16;
  group.add(haloInner);

  const haloOuter = new THREE.Mesh(
    new THREE.TorusGeometry(3.88, 0.013, 8, 240),
    new THREE.MeshBasicMaterial({
      color: 0x4fd1ff,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  haloOuter.rotation.x = Math.PI / 2;
  haloOuter.position.y = -2.54;
  group.add(haloOuter);

  const backRing = new THREE.Mesh(
    new THREE.TorusGeometry(3.55, 0.02, 10, 220),
    new THREE.MeshBasicMaterial({
      color: 0x8fa4ff,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  backRing.position.set(0, 0.25, -2.4);
  group.add(backRing);

  // --- The orbs -----------------------------------------------------------
  const orbs: FloatingOrb[] = [];
  const addOrb = (mesh: THREE.Mesh, phase: number, spinSpeed: number): void => {
    group.add(mesh);
    orbs.push({ mesh, baseY: mesh.position.y, phase, spinSpeed });
  };

  // 1 — Glass with a refracted gold armillary ring and glowing pearls.
  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(1.0, 96, 64),
    new THREE.MeshPhysicalMaterial({
      color: 0xf4fbff,
      transmission: 1,
      thickness: 1.6,
      ior: 1.5,
      roughness: 0.015,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      attenuationColor: 0x4fd1ff,
      attenuationDistance: 3.2,
      envMapIntensity: 1.25,
      specularIntensity: 1,
    }),
  );
  glass.position.set(-1.95, 0.5, 0.3);
  addOrb(glass, 0.0, 0.16);

  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.54, 0.026, 12, 96),
    new THREE.MeshStandardMaterial({
      color: 0xffc46b,
      metalness: 1,
      roughness: 0.2,
      emissive: 0x3a1c00,
      emissiveIntensity: 0.3,
      envMapIntensity: 1.0,
    }),
  );
  innerRing.rotation.set(1.05, 0.4, 0);
  glass.add(innerRing);

  const pearl = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.27, 0),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0x9fe8ff).multiplyScalar(1.65),
      toneMapped: false,
    }),
  );
  pearl.position.set(0.28, 0.18, 0.0);
  glass.add(pearl);

  const ember = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.14, 0),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xff8bd0).multiplyScalar(1.55),
      toneMapped: false,
    }),
  );
  ember.position.set(-0.32, -0.16, 0.1);
  glass.add(ember);

  // 2 — Mirror chrome.
  const chrome = new THREE.Mesh(
    new THREE.SphereGeometry(0.82, 96, 64),
    new THREE.MeshStandardMaterial({
      color: 0xc7d2f2,
      metalness: 1,
      roughness: 0.05,
      envMapIntensity: 0.72,
    }),
  );
  chrome.position.set(0.3, 1.25, -0.55);
  chrome.castShadow = true;
  chrome.receiveShadow = true;
  addOrb(chrome, 1.7, 0.22);

  // 3 — Iridescent clearcoat.
  const iridescent = new THREE.Mesh(
    new THREE.SphereGeometry(0.9, 96, 64),
    new THREE.MeshPhysicalMaterial({
      color: 0x5f52ff,
      metalness: 1,
      roughness: 0.16,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      iridescence: 1,
      iridescenceIOR: 1.45,
      iridescenceThicknessMinimum: 120,
      iridescenceThicknessMaximum: 520,
      envMapIntensity: 0.82,
    }),
  );
  iridescent.position.set(1.9, 0.3, 0.15);
  iridescent.castShadow = true;
  iridescent.receiveShadow = true;
  addOrb(iridescent, 3.1, 0.19);

  // 4 — Warm gold.
  const gold = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 64, 48),
    new THREE.MeshStandardMaterial({
      color: 0xffa53a,
      metalness: 1,
      roughness: 0.16,
      envMapIntensity: 0.95,
      emissive: 0x3a1c00,
      emissiveIntensity: 0.35,
    }),
  );
  gold.position.set(0.15, -1.05, 0.9);
  gold.castShadow = true;
  gold.receiveShadow = true;
  addOrb(gold, 4.4, 0.3);

  // 5 — Porcelain pearl with a pink sheen.
  const porcelain = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 64, 48),
    new THREE.MeshPhysicalMaterial({
      color: 0xf2ecff,
      metalness: 0,
      roughness: 0.14,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      sheen: 1,
      sheenColor: 0xff9ad8,
      sheenRoughness: 0.45,
      ior: 1.6,
      envMapIntensity: 0.9,
    }),
  );
  porcelain.position.set(1.45, 2.0, -0.85);
  porcelain.castShadow = true;
  porcelain.receiveShadow = true;
  addOrb(porcelain, 2.4, 0.24);

  // --- Two precision bead orbits with thin guide rings --------------------
  const beadOrbits = new THREE.Group();
  beadOrbits.position.y = 0.15;
  group.add(beadOrbits);

  const guideMaterial = new THREE.MeshBasicMaterial({
    color: 0x8fa8ff,
    transparent: true,
    opacity: 0.26,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const orbitA = new THREE.Group();
  orbitA.rotation.x = 0.22;
  const guideA = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.006, 6, 240), guideMaterial);
  guideA.rotation.x = Math.PI / 2;
  orbitA.add(guideA);
  orbitA.add(createBeadRing(36, 3.2, 6, 0xa9bfff, 0xffd08f));
  beadOrbits.add(orbitA);

  const orbitB = new THREE.Group();
  orbitB.rotation.x = -0.28;
  const guideB = new THREE.Mesh(new THREE.TorusGeometry(3.72, 0.006, 6, 260), guideMaterial);
  guideB.rotation.x = Math.PI / 2;
  orbitB.add(guideB);
  orbitB.add(createBeadRing(48, 3.72, 6, 0x8f9fe8, 0xd6e4ff));
  beadOrbits.add(orbitB);

  // --- Local accent lights ------------------------------------------------
  const coolLight = new THREE.PointLight(0x4fd1ff, 8, 14, 2);
  coolLight.position.set(-3.3, 1.2, 2.2);
  group.add(coolLight);
  const warmLight = new THREE.PointLight(0xff8bd0, 7, 14, 2);
  warmLight.position.set(3.3, 0.7, 2.2);
  group.add(warmLight);
  const lowWarm = new THREE.PointLight(0xffb45e, 4.5, 10, 2);
  lowWarm.position.set(0.4, -0.9, 2.0);
  group.add(lowWarm);

  const update = (context: StationContext): void => {
    const { delta, elapsed, motion } = context;

    for (const orb of orbs) {
      orb.mesh.position.y = orb.baseY + Math.sin(elapsed * 0.8 + orb.phase) * 0.1 * motion;
      orb.mesh.rotation.y += delta * orb.spinSpeed * motion;
    }
    innerRing.rotation.z += delta * 0.35 * motion;

    beadOrbits.rotation.y += delta * 0.055 * motion;
    backRing.rotation.z += delta * 0.05 * motion;

    const pulse = 1 + Math.sin(elapsed * 1.4) * 0.015 * motion;
    haloInner.scale.setScalar(pulse);
    coolLight.intensity = 8 + Math.sin(elapsed * 1.2) * 2.2 * motion;
    warmLight.intensity = 7 + Math.cos(elapsed * 1.0) * 1.8 * motion;
    lowWarm.intensity = 4.5 + Math.sin(elapsed * 1.6 + 1.2) * 1.2 * motion;
  };

  return { group, center, update };
}
