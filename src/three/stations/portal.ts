import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createTickRing } from '../instruments';
import { stationCenter } from '../palette';
import { createGlowTexture } from '../textures';
import type { Station, StationContext } from '../types';

const PORTAL_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PORTAL_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float a = atan(p.y, p.x);
    float t = uTime;

    // Spiral arms wind tighter toward the rim.
    float spiral = a + r * 2.4 - t * 0.55 + sin(r * 5.0 - t * 1.2) * 0.45;
    float arms = sin(spiral * 3.0) * 0.5 + 0.5;
    float arms2 = sin(spiral * 5.0 + 1.3 + sin(a * 2.0 + t * 0.4)) * 0.5 + 0.5;
    float rings = sin(r * 11.0 - t * 2.0 + arms * 2.2) * 0.5 + 0.5;
    float core = smoothstep(0.62, 0.0, r);
    float coreRing = smoothstep(0.2, 0.0, abs(r - 0.3 - sin(t * 0.8) * 0.04));

    vec3 col = mix(uColorA, uColorB, smoothstep(0.08, 0.82, r * 0.85 + arms * 0.25));
    col = mix(col, uColorC, arms2 * 0.5 * smoothstep(0.95, 0.2, r));

    float energy = 0.22 + 0.4 * arms * arms2 + 0.24 * rings * (1.0 - core);
    energy += core * 0.38 + coreRing * 0.42;
    energy *= smoothstep(1.0, 0.86, r);
    // Bright seam where the membrane meets the ring.
    energy += smoothstep(0.78, 0.96, r) * smoothstep(1.0, 0.97, r) * 0.55;

    gl_FragColor = vec4(col * energy, 1.0);
  }
`;

interface SpinningRing {
  readonly group: THREE.Group;
  readonly speed: number;
}

interface CrystalEntry {
  readonly mesh: THREE.Mesh;
  readonly baseY: number;
  readonly phase: number;
  readonly spin: number;
}

/**
 * Station 4 — the portal: a machined gate ring with chevron tech-blocks and
 * glowing gems, a swirling plasma membrane shader, three orbiting shard rings,
 * glass-crystal monolith clusters with refracted cores and rune ticks on the
 * floor. The destination of the scroll journey.
 */
export function createPortalStation(): Station {
  const group = new THREE.Group();
  const center = stationCenter(4);

  const portalY = 0.25;

  // --- Gate ring assembly ---------------------------------------------------
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(2.35, 0.16, 28, 180),
    new THREE.MeshPhysicalMaterial({
      color: 0x8fa6c4,
      metalness: 1,
      roughness: 0.24,
      clearcoat: 0.6,
      clearcoatRoughness: 0.2,
      emissive: 0x1b4a66,
      emissiveIntensity: 0.15,
      envMapIntensity: 1.0,
    }),
  );
  ring.position.y = portalY;
  ring.castShadow = true;
  group.add(ring);

  const innerChannel = new THREE.Mesh(
    new THREE.TorusGeometry(2.185, 0.032, 10, 200),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0x8fe8ff).multiplyScalar(1.25),
      toneMapped: false,
    }),
  );
  innerChannel.position.set(0, portalY, 0.06);
  group.add(innerChannel);

  const outerCollar = new THREE.Mesh(
    new THREE.TorusGeometry(2.53, 0.05, 16, 200),
    new THREE.MeshStandardMaterial({ color: 0x46557a, metalness: 0.95, roughness: 0.28, envMapIntensity: 0.9 }),
  );
  outerCollar.position.y = portalY;
  group.add(outerCollar);

  // --- Chevron tech blocks + gems (rotate together) -------------------------
  const techRing = new THREE.Group();
  techRing.position.y = portalY;
  group.add(techRing);

  const blockCount = 14;
  const blocks = new THREE.InstancedMesh(
    new RoundedBoxGeometry(0.5, 0.2, 0.34, 2, 0.05),
    new THREE.MeshStandardMaterial({
      color: 0x5a6b90,
      metalness: 0.92,
      roughness: 0.3,
      emissive: 0x0a1430,
      emissiveIntensity: 0.3,
      envMapIntensity: 0.9,
    }),
    blockCount,
  );
  const gems = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.075, 0),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    blockCount,
  );
  {
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const position = new THREE.Vector3();
    const unit = new THREE.Vector3(1, 1, 1);
    const gemTint = new THREE.Color();
    const gemCyan = new THREE.Color(0x8fe8ff);
    const gemPink = new THREE.Color(0xff9bdc);
    for (let index = 0; index < blockCount; index += 1) {
      const angle = (index / blockCount) * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      euler.set(0, -angle - Math.PI / 2, 0);
      quaternion.setFromEuler(euler);

      position.set(cos * 2.74, 0, sin * 2.74);
      matrix.compose(position, quaternion, unit);
      blocks.setMatrixAt(index, matrix);

      position.set(cos * 2.95, 0, sin * 2.95);
      euler.set(index * 0.7, angle, index * 0.4);
      quaternion.setFromEuler(euler);
      matrix.compose(position, quaternion, unit);
      gems.setMatrixAt(index, matrix);
      gemTint.copy(index % 2 === 0 ? gemCyan : gemPink).multiplyScalar(1.45);
      gems.setColorAt(index, gemTint);
    }
    blocks.instanceMatrix.needsUpdate = true;
    gems.instanceMatrix.needsUpdate = true;
    if (gems.instanceColor) gems.instanceColor.needsUpdate = true;
  }
  techRing.add(blocks, gems);

  // Vernier scale on the collar: 60 fine ticks in the plane of the gate,
  // every fifth one longer and warm. It turns with the tech ring.
  const vernierGuide = new THREE.Mesh(
    new THREE.TorusGeometry(2.71, 0.006, 6, 220),
    new THREE.MeshBasicMaterial({
      color: 0x8fd8ff,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  vernierGuide.rotation.x = Math.PI / 2;
  techRing.add(vernierGuide);

  const vernierTicks = createTickRing({
    count: 60,
    radius: 2.625,
    majorEvery: 5,
    length: 0.07,
    majorLength: 0.125,
    thickness: 0.012,
    height: 0.008,
    minorColor: 0x9fd8ff,
    majorColor: 0xffdca8,
    minorScale: 0.8,
    majorScale: 1.35,
    opacity: 0.68,
  });
  vernierTicks.rotation.x = Math.PI / 2;
  techRing.add(vernierTicks);

  // --- Swirling membrane + core glow ---------------------------------------
  const uTime = { value: 0 };
  const membraneMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime,
      uColorA: { value: new THREE.Color(0x6f4dff) },
      uColorB: { value: new THREE.Color(0x22c4ff) },
      uColorC: { value: new THREE.Color(0xff6fc4) },
    },
    vertexShader: PORTAL_VERTEX,
    fragmentShader: PORTAL_FRAGMENT,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const membrane = new THREE.Mesh(new THREE.CircleGeometry(2.2, 128), membraneMaterial);
  membrane.position.set(0, portalY, -0.02);
  group.add(membrane);

  const coreGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createGlowTexture(
        'rgba(214, 244, 255, 0.72)',
        'rgba(96, 206, 255, 0.32)',
        'rgba(70, 110, 255, 0)',
        0.24,
      ),
      color: 0x9fe8ff,
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  coreGlow.scale.set(2.1, 2.1, 1);
  coreGlow.position.set(0, portalY, 0.22);
  group.add(coreGlow);

  // --- Halo rings around the gate ------------------------------------------
  const haloGroup = new THREE.Group();
  haloGroup.position.y = portalY;
  const haloOne = new THREE.Mesh(
    new THREE.TorusGeometry(3.15, 0.02, 8, 220),
    new THREE.MeshBasicMaterial({ color: 0x4fd1ff, transparent: true, opacity: 0.32 }),
  );
  const haloTwo = new THREE.Mesh(
    new THREE.TorusGeometry(3.66, 0.014, 8, 220),
    new THREE.MeshBasicMaterial({ color: 0x8b7cff, transparent: true, opacity: 0.2 }),
  );
  haloGroup.add(haloOne, haloTwo);
  group.add(haloGroup);

  // --- Orbiting wire rings + shard rings ------------------------------------
  const spinningRings: SpinningRing[] = [];
  const addOrbitRing = (radius: number, color: number, opacity: number, tiltX: number, speed: number): void => {
    const orbit = new THREE.Group();
    orbit.rotation.x = tiltX;
    orbit.position.y = portalY;
    const line = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.012, 8, 200),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    orbit.add(line);
    group.add(orbit);
    spinningRings.push({ group: orbit, speed });
  };
  addOrbitRing(3.25, 0x8fe3ff, 0.28, 1.18, 0.4);
  addOrbitRing(3.8, 0xff8bd0, 0.2, -0.92, -0.28);

  // 60 slender diamond shards across three tilted rings (three draw calls).
  const shardGeometry = new THREE.OctahedronGeometry(0.04, 0);
  const shardMaterial = new THREE.MeshBasicMaterial({ toneMapped: false });
  const shardSpecs = [
    { radius: 3.05, count: 22, tiltX: 1.12, tiltZ: 0.1, speed: 0.42, colors: [0x7fe6ff, 0x8b7cff] as const },
    { radius: 3.5, count: 22, tiltX: -0.95, tiltZ: 0.2, speed: -0.3, colors: [0xff8bd0, 0x7fe6ff] as const },
    { radius: 3.95, count: 16, tiltX: 0.32, tiltZ: 0.52, speed: 0.2, colors: [0x8b7cff, 0xff8bd0] as const },
  ];
  for (const spec of shardSpecs) {
    const orbit = new THREE.Group();
    orbit.position.y = portalY;
    orbit.rotation.set(spec.tiltX, 0, spec.tiltZ);
    const shards = new THREE.InstancedMesh(shardGeometry, shardMaterial, spec.count);
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const tint = new THREE.Color();
    for (let index = 0; index < spec.count; index += 1) {
      const angle = (index / spec.count) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
      const radius = spec.radius + (Math.random() - 0.5) * 0.14;
      position.set(Math.cos(angle) * radius, (Math.random() - 0.5) * 0.12, Math.sin(angle) * radius);
      euler.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      quaternion.setFromEuler(euler);
      const base = 0.6 + Math.random() * 0.85;
      scale.set(base * 0.5, base * 2.0, base * 0.5);
      matrix.compose(position, quaternion, scale);
      shards.setMatrixAt(index, matrix);
      const swatch = spec.colors[index % 2] ?? 0x7fe6ff;
      tint.set(swatch).multiplyScalar(1.15 + Math.random() * 0.4);
      shards.setColorAt(index, tint);
    }
    shards.instanceMatrix.needsUpdate = true;
    if (shards.instanceColor) shards.instanceColor.needsUpdate = true;
    orbit.add(shards);
    group.add(orbit);
    spinningRings.push({ group: orbit, speed: spec.speed });
  }

  // --- Crystal monolith clusters ---------------------------------------------
  // A six-sided lathe profile with a cut girdle gives each crystal crisp,
  // gem-like facets instead of a plain tapered prism.
  const crystalGeometry = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, -1.75),
      new THREE.Vector2(0.26, -0.9),
      new THREE.Vector2(0.36, -0.15),
      new THREE.Vector2(0.3, 0.45),
      new THREE.Vector2(0.14, 1.05),
      new THREE.Vector2(0.0, 1.55),
    ],
    6,
  );
  const crystalMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xbfe4ff,
    metalness: 0,
    roughness: 0.05,
    transmission: 0.86,
    thickness: 1.5,
    ior: 1.6,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    attenuationColor: 0x4fa8ff,
    attenuationDistance: 2.2,
    emissive: 0x2a2f9a,
    emissiveIntensity: 0.24,
    envMapIntensity: 1.5,
    specularIntensity: 1,
    flatShading: true,
  });
  const collarGeometry = new THREE.TorusGeometry(0.405, 0.024, 10, 64);
  const collarMaterial = new THREE.MeshStandardMaterial({
    color: 0xc7d2f2,
    metalness: 1,
    roughness: 0.22,
    emissive: 0x0a1b44,
    emissiveIntensity: 0.3,
    envMapIntensity: 1.1,
  });
  const collarGlowGeometry = new THREE.TorusGeometry(0.43, 0.009, 8, 64);
  const collarGlowMaterial = new THREE.MeshBasicMaterial({
    color: 0x9fe6ff,
    transparent: true,
    opacity: 0.7,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreGeometry = new THREE.OctahedronGeometry(0.16, 0);
  const crystals: CrystalEntry[] = [];
  const addCrystal = (
    x: number,
    baseY: number,
    z: number,
    scale: readonly [number, number, number],
    rotationZ: number,
    spin: number,
    phase: number,
    withCore: boolean,
  ): void => {
    const mesh = new THREE.Mesh(crystalGeometry, crystalMaterial);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    mesh.rotation.z = rotationZ;
    mesh.position.set(x, baseY, z);
    mesh.castShadow = true;
    if (withCore) {
      const core = new THREE.Mesh(
        coreGeometry,
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(x < 0 ? 0x7fe6ff : 0xff8bd0).multiplyScalar(1.6),
          toneMapped: false,
        }),
      );
      core.scale.set(1, 3.4, 1);
      core.position.y = 0.05;
      mesh.add(core);

      // Metal collar and thin light ring seated on the crystal's girdle.
      const collar = new THREE.Mesh(collarGeometry, collarMaterial);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = -0.15;
      mesh.add(collar);
      const collarGlow = new THREE.Mesh(collarGlowGeometry, collarGlowMaterial);
      collarGlow.rotation.x = Math.PI / 2;
      collarGlow.position.y = -0.15;
      mesh.add(collarGlow);
    }
    group.add(mesh);
    crystals.push({ mesh, baseY, phase, spin });
  };

  // Left cluster.
  addCrystal(-3.45, -0.45, -0.15, [0.95, 1.1, 0.95], -0.1, 0.35, 0.0, true);
  addCrystal(-2.9, -1.45, 0.15, [0.48, 0.62, 0.48], 0.32, -0.5, 1.4, false);
  addCrystal(-3.98, -1.55, -0.35, [0.36, 0.46, 0.36], -0.28, -0.42, 2.6, false);
  // Right cluster.
  addCrystal(3.45, -0.45, -0.15, [0.95, 1.1, 0.95], 0.1, -0.35, 0.8, true);
  addCrystal(2.9, -1.45, 0.15, [0.48, 0.62, 0.48], -0.32, 0.5, 2.0, false);
  addCrystal(3.98, -1.55, -0.35, [0.36, 0.46, 0.36], 0.28, 0.42, 3.1, false);

  // --- Ground rings, rune ticks & lights --------------------------------------
  const groundRingOne = new THREE.Mesh(
    new THREE.TorusGeometry(4.6, 0.018, 8, 240),
    new THREE.MeshBasicMaterial({
      color: 0x8b7cff,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  groundRingOne.rotation.x = Math.PI / 2;
  groundRingOne.position.y = -2.56;
  group.add(groundRingOne);

  const groundRingTwo = new THREE.Mesh(
    new THREE.TorusGeometry(6.2, 0.012, 8, 260),
    new THREE.MeshBasicMaterial({
      color: 0x4fd1ff,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  groundRingTwo.rotation.x = Math.PI / 2;
  groundRingTwo.position.y = -2.56;
  group.add(groundRingTwo);

  // 60 graduated rune ticks at radius 5.6; every fifth is long and ice-white.
  const runeRing = new THREE.Group();
  runeRing.position.y = -2.552;
  const runes = createTickRing({
    count: 60,
    radius: 5.6,
    majorEvery: 5,
    length: 0.26,
    majorLength: 0.42,
    thickness: 0.05,
    height: 0.02,
    minorColor: 0x8f9bff,
    majorColor: 0x9fe6ff,
    minorScale: 0.9,
    majorScale: 1.4,
    opacity: 0.52,
  });
  runeRing.add(runes);
  group.add(runeRing);

  const gateLight = new THREE.PointLight(0x4fd1ff, 8, 20, 2);
  gateLight.position.set(0, 0.4, 2.7);
  group.add(gateLight);

  const leftLight = new THREE.PointLight(0xff8bd0, 6, 18, 2);
  leftLight.position.set(-4.9, 1.8, 2.8);
  group.add(leftLight);

  const rightLight = new THREE.PointLight(0x8b7cff, 6, 18, 2);
  rightLight.position.set(4.9, 1.8, 2.8);
  group.add(rightLight);

  const update = (context: StationContext): void => {
    const { delta, elapsed, scroll, motion } = context;

    uTime.value = elapsed * motion + scroll * 6;

    const pulse = 1 + Math.sin(elapsed * 1.5) * 0.02 * motion;
    haloGroup.scale.setScalar(pulse);
    haloOne.rotation.z += delta * 0.08 * motion;
    haloTwo.rotation.z -= delta * 0.05 * motion;
    coreGlow.scale.setScalar(2.1 * (1 + Math.sin(elapsed * 1.9) * 0.06 * motion));

    techRing.rotation.y += delta * 0.1 * motion;
    runeRing.rotation.y -= delta * 0.03 * motion;

    for (const { group: orbit, speed } of spinningRings) {
      orbit.rotation.y += delta * speed * motion;
    }

    for (const crystal of crystals) {
      crystal.mesh.rotation.y += delta * crystal.spin * motion;
      crystal.mesh.position.y = crystal.baseY + Math.sin(elapsed * 0.9 + crystal.phase) * 0.12 * motion;
    }

    gateLight.intensity = 8 + Math.sin(elapsed * 1.6) * 1.8 * motion;
  };

  return { group, center, update };
}
