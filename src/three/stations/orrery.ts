import * as THREE from 'three';
import { createTickRing } from '../instruments';
import { stationCenter } from '../palette';
import { createGlowTexture, createPlanetTexture, createRingTexture } from '../textures';
import type { PlanetTextureOptions } from '../textures';
import type { Station, StationContext } from '../types';

interface PlanetSpec {
  readonly orbitRadius: number;
  readonly tiltX: number;
  readonly tiltZ: number;
  readonly ringColor: number;
  readonly ringOpacity: number;
  readonly planetRadius: number;
  readonly palette: readonly [string, string, string, string];
  readonly bandCount: number;
  readonly turbulence: number;
  readonly axialTilt: number;
  readonly spin: number;
  readonly speed: number;
  readonly phase: number;
  readonly seed: number;
  readonly storm?: {
    readonly lon: number;
    readonly lat: number;
    readonly size: number;
    readonly color: string;
  };
  readonly hasMoon: boolean;
  readonly hasSaturnRing: boolean;
}

const PLANETS: readonly PlanetSpec[] = [
  {
    // Inner ice world.
    orbitRadius: 1.85,
    tiltX: 0.34,
    tiltZ: 0.12,
    ringColor: 0x4fd1ff,
    ringOpacity: 0.5,
    planetRadius: 0.25,
    palette: ['#e8fbff', '#8fe0ff', '#3aa6e8', '#1c5ca8'],
    bandCount: 2.4,
    turbulence: 1.5,
    axialTilt: 0.2,
    spin: 0.4,
    speed: 0.55,
    phase: 0.4,
    seed: 3,
    hasMoon: false,
    hasSaturnRing: false,
  },
  {
    // Violet gas giant with a bright storm and one moon.
    orbitRadius: 2.75,
    tiltX: -0.28,
    tiltZ: 0.22,
    ringColor: 0x8b7cff,
    ringOpacity: 0.48,
    planetRadius: 0.44,
    palette: ['#efe4ff', '#b49bff', '#6f55e8', '#3a2a9c'],
    bandCount: 7,
    turbulence: 0.85,
    axialTilt: 0.35,
    spin: 0.55,
    speed: 0.36,
    phase: 2.1,
    seed: 11,
    storm: { lon: 2.2, lat: 0.42, size: 0.34, color: '#f3e8ff' },
    hasMoon: true,
    hasSaturnRing: false,
  },
  {
    // Pink ringed giant.
    orbitRadius: 3.7,
    tiltX: 0.16,
    tiltZ: -0.3,
    ringColor: 0xff8bd0,
    ringOpacity: 0.42,
    planetRadius: 0.36,
    palette: ['#fff0f8', '#ffb7e0', '#e866b6', '#9c3f8c'],
    bandCount: 6,
    turbulence: 0.95,
    axialTilt: -0.42,
    spin: 0.45,
    speed: 0.27,
    phase: 0.9,
    seed: 23,
    storm: { lon: 5.0, lat: -0.5, size: 0.3, color: '#fff2cf' },
    hasMoon: false,
    hasSaturnRing: true,
  },
  {
    // Outer deep-blue ice giant with a pale storm.
    orbitRadius: 4.65,
    tiltX: -0.12,
    tiltZ: 0.08,
    ringColor: 0x6fd6ff,
    ringOpacity: 0.36,
    planetRadius: 0.48,
    palette: ['#dff1ff', '#7fb4ff', '#3f66e0', '#1c2f8c'],
    bandCount: 5,
    turbulence: 1.0,
    axialTilt: 0.28,
    spin: 0.3,
    speed: 0.17,
    phase: 4.0,
    seed: 37,
    storm: { lon: 1.2, lat: 0.3, size: 0.42, color: '#c9f0ff' },
    hasMoon: false,
    hasSaturnRing: false,
  },
];

interface OrbitingPlanet {
  readonly anchor: THREE.Group;
  readonly planet: THREE.Mesh;
  readonly moonOrbit: THREE.Group | null;
  readonly spec: PlanetSpec;
}

const SUN_VERTEX = /* glsl */ `
  varying vec3 vObj;
  varying vec3 vNormalW;
  varying vec3 vViewDir;
  void main() {
    vObj = normalize(position);
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SUN_FRAGMENT = /* glsl */ `
  uniform float uTime;
  varying vec3 vObj;
  varying vec3 vNormalW;
  varying vec3 vViewDir;

  float hash(vec3 p) {
    return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
  }

  float noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash(i);
    float n100 = hash(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash(i + vec3(1.0, 1.0, 1.0));
    float x00 = mix(n000, n100, f.x);
    float x10 = mix(n010, n110, f.x);
    float x01 = mix(n001, n101, f.x);
    float x11 = mix(n011, n111, f.x);
    return mix(mix(x00, x10, f.y), mix(x01, x11, f.y), f.z);
  }

  float fbm(vec3 p) {
    float sum = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
      sum += amp * noise(p);
      p = p * 2.03 + vec3(1.7, 2.3, 0.9);
      amp *= 0.5;
    }
    return sum;
  }

  void main() {
    vec3 p = vObj * 2.6;
    float flow = uTime * 0.12;
    float n = fbm(p + vec3(0.0, flow, flow * 0.6));
    float cells = fbm(p * 2.1 - vec3(flow * 0.8, 0.0, flow * 0.5));
    float heat = smoothstep(0.28, 0.82, n * 0.62 + cells * 0.38);
    vec3 col = mix(vec3(0.82, 0.15, 0.015), vec3(1.0, 0.5, 0.09), heat);
    col = mix(col, vec3(1.0, 0.86, 0.56), smoothstep(0.72, 1.0, heat));
    float rim = pow(1.0 - max(dot(normalize(vNormalW), normalize(vViewDir)), 0.0), 2.2);
    col += vec3(1.0, 0.42, 0.08) * rim * 0.85;
    col *= 1.02 + 0.5 * heat;
    gl_FragColor = vec4(col, 1.0);
  }
`;

/**
 * Station 2 — the orrery: a plasma-shader sun wrapped in a soft corona, four
 * textured planets on tilted additive orbits (one with a moon, one with a ring
 * system), an asteroid belt and a slow starfield. Scroll pushes time forward.
 */
export function createOrreryStation(): Station {
  const group = new THREE.Group();
  const center = stationCenter(2);

  const root = new THREE.Group();
  root.position.y = 0.1;
  group.add(root);

  // --- Sun ---------------------------------------------------------------
  const sunTime = { value: 0 };
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(0.74, 72, 56),
    new THREE.ShaderMaterial({
      uniforms: { uTime: sunTime },
      vertexShader: SUN_VERTEX,
      fragmentShader: SUN_FRAGMENT,
    }),
  );
  root.add(sun);

  // Camera-facing radial sprites give the corona a soft falloff without the
  // hard silhouette a glow sphere would show against the dark sky.
  const glowTexture = createGlowTexture();
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  glow.scale.setScalar(4.4);
  root.add(glow);

  const wideGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: 0xff9a5a,
      opacity: 0.09,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  wideGlow.scale.setScalar(9.0);
  root.add(wideGlow);

  // --- Orbits & planets ---------------------------------------------------
  const ringTexture = createRingTexture();
  const moonPalette: readonly [string, string, string, string] = ['#f6f6ff', '#d4d8ea', '#a3abc6', '#737c9c'];
  const planets: OrbitingPlanet[] = [];

  for (const spec of PLANETS) {
    const orbitGroup = new THREE.Group();
    orbitGroup.rotation.set(spec.tiltX, 0, spec.tiltZ);
    root.add(orbitGroup);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(spec.orbitRadius, 0.01, 6, 260),
      new THREE.MeshBasicMaterial({
        color: spec.ringColor,
        transparent: true,
        opacity: spec.ringOpacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    orbitGroup.add(ring);

    const anchor = new THREE.Group();
    anchor.position.set(Math.cos(spec.phase) * spec.orbitRadius, 0, Math.sin(spec.phase) * spec.orbitRadius);
    orbitGroup.add(anchor);

    // Axial tilt lives on its own group so the planet can spin freely.
    const tiltGroup = new THREE.Group();
    tiltGroup.rotation.z = spec.axialTilt;
    anchor.add(tiltGroup);

    const textureOptions: PlanetTextureOptions = {
      seed: spec.seed,
      bands: spec.bandCount,
      turbulence: spec.turbulence,
      ...(spec.storm ? { storm: spec.storm } : {}),
    };
    const planetTexture = createPlanetTexture(spec.palette, textureOptions);
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(spec.planetRadius, 64, 48),
      new THREE.MeshStandardMaterial({
        map: planetTexture,
        emissiveMap: planetTexture,
        emissive: 0xffffff,
        emissiveIntensity: 0.1,
        roughness: 0.6,
        metalness: 0.02,
        envMapIntensity: 0.45,
      }),
    );
    planet.castShadow = true;
    planet.receiveShadow = true;
    tiltGroup.add(planet);

    let moonOrbit: THREE.Group | null = null;
    if (spec.hasMoon) {
      moonOrbit = new THREE.Group();
      moonOrbit.rotation.x = 0.35;
      const moonTexture = createPlanetTexture(moonPalette, {
        seed: spec.seed + 101,
        bands: 1.3,
        turbulence: 2.4,
      });
      const moon = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 32, 24),
        new THREE.MeshStandardMaterial({
          map: moonTexture,
          emissiveMap: moonTexture,
          emissive: 0xffffff,
          emissiveIntensity: 0.1,
          roughness: 0.8,
          metalness: 0.05,
          envMapIntensity: 0.4,
        }),
      );
      moon.position.set(spec.planetRadius + 0.6, 0, 0);
      moon.castShadow = true;
      moonOrbit.add(moon);
      anchor.add(moonOrbit);
    }

    if (spec.hasSaturnRing) {
      const saturnRing = new THREE.Mesh(
        new THREE.RingGeometry(spec.planetRadius * 1.35, spec.planetRadius * 2.15, 96, 1),
        new THREE.MeshBasicMaterial({
          map: ringTexture,
          transparent: true,
          opacity: 0.95,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      saturnRing.rotation.x = Math.PI / 2;
      tiltGroup.add(saturnRing);
    }

    planets.push({ anchor, planet, moonOrbit, spec });
  }

  // --- Ecliptic astrolabe: outer ring with graduated ticks -----------------
  const astrolabe = new THREE.Group();
  astrolabe.position.y = 0.02;
  root.add(astrolabe);

  const eclipticRing = new THREE.Mesh(
    new THREE.TorusGeometry(5.05, 0.016, 8, 280),
    new THREE.MeshBasicMaterial({
      color: 0x8fd8ff,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  eclipticRing.rotation.x = Math.PI / 2;
  astrolabe.add(eclipticRing);

  const eclipticInner = new THREE.Mesh(
    new THREE.TorusGeometry(4.86, 0.008, 6, 260),
    new THREE.MeshBasicMaterial({
      color: 0x6fa8ff,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  eclipticInner.rotation.x = Math.PI / 2;
  astrolabe.add(eclipticInner);

  astrolabe.add(
    createTickRing({
      count: 72,
      radius: 5.0,
      majorEvery: 6,
      length: 0.13,
      majorLength: 0.22,
      thickness: 0.014,
      height: 0.008,
      minorColor: 0x9fd8ff,
      majorColor: 0xffd9a0,
      minorScale: 0.8,
      majorScale: 1.35,
      opacity: 0.64,
    }),
  );

  // --- Asteroid belt between orbits 2 and 3 --------------------------------
  const beltCount = 220;
  const belt = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.032, 0),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.2,
      roughness: 0.8,
      emissive: 0x1a1440,
      emissiveIntensity: 0.22,
      envMapIntensity: 0.5,
    }),
    beltCount,
  );
  const beltGroup = new THREE.Group();
  beltGroup.rotation.set(0.1, 0, -0.06);
  beltGroup.position.y = 0.03;
  root.add(beltGroup);
  {
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const tint = new THREE.Color();
    const dustA = new THREE.Color(0x9db4ff);
    const dustB = new THREE.Color(0x8b7cff);
    const dustC = new THREE.Color(0x6fd6ff);
    for (let index = 0; index < beltCount; index += 1) {
      // Even angles with a small jitter keep the belt reading as a ring
      // instead of random clumps.
      const angle = (index / beltCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.07;
      const radius = 3.12 + Math.random() * 0.26;
      position.set(Math.cos(angle) * radius, (Math.random() - 0.5) * 0.07, Math.sin(angle) * radius);
      euler.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      quaternion.setFromEuler(euler);
      scale.setScalar(0.45 + Math.random() * 0.55);
      matrix.compose(position, quaternion, scale);
      belt.setMatrixAt(index, matrix);
      tint
        .copy(dustA)
        .lerp(dustB, Math.random())
        .lerp(dustC, Math.random() * 0.4)
        .multiplyScalar(0.4 + Math.random() * 0.22);
      belt.setColorAt(index, tint);
    }
    belt.instanceMatrix.needsUpdate = true;
    if (belt.instanceColor) belt.instanceColor.needsUpdate = true;
  }
  beltGroup.add(belt);

  // --- Distant starfield ---------------------------------------------------
  const starCount = 210;
  const starPositions = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  const starTint = new THREE.Color();
  for (let index = 0; index < starCount; index += 1) {
    const radius = 15 + Math.random() * 17;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(Math.random() * 2 - 1);
    starPositions[index * 3] = radius * Math.sin(phi) * Math.cos(theta);
    starPositions[index * 3 + 1] = radius * Math.cos(phi) * 0.7;
    starPositions[index * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    starTint
      .setRGB(0.75, 0.82, 1)
      .lerp(new THREE.Color(1, 0.86, 0.66), Math.random() * 0.5)
      .multiplyScalar(0.45 + Math.random() * 0.65);
    starColors[index * 3] = starTint.r;
    starColors[index * 3 + 1] = starTint.g;
    starColors[index * 3 + 2] = starTint.b;
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starGeometry.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
  const stars = new THREE.Points(
    starGeometry,
    new THREE.PointsMaterial({
      size: 0.16,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      fog: false,
    }),
  );
  root.add(stars);

  // --- Lights -------------------------------------------------------------
  const sunLight = new THREE.PointLight(0xffc27a, 38, 30, 2);
  sunLight.position.set(0, 0.3, 0.8);
  group.add(sunLight);

  const rimLight = new THREE.PointLight(0x5ad1ff, 18, 24, 2);
  rimLight.position.set(-6, 3, 5);
  group.add(rimLight);

  const update = (context: StationContext): void => {
    const { delta, elapsed, scroll, motion } = context;

    // Scroll pushes time forward: planets speed up as you move through the page.
    const time = elapsed * motion + scroll * 10;
    sunTime.value = time;

    for (const { anchor, planet, moonOrbit, spec } of planets) {
      const angle = spec.phase + time * spec.speed;
      anchor.position.set(Math.cos(angle) * spec.orbitRadius, 0, Math.sin(angle) * spec.orbitRadius);
      planet.rotation.y += delta * spec.spin * motion;
      if (moonOrbit) moonOrbit.rotation.y += delta * 1.8 * motion;
    }

    beltGroup.rotation.y += delta * 0.1 * motion;
    root.rotation.y = elapsed * 0.04 * motion;
    const breathe = 1 + Math.sin(elapsed * 1.7) * 0.05 * motion;
    glow.scale.setScalar(4.4 * breathe);
    wideGlow.scale.setScalar(9.0 * (1 + Math.sin(elapsed * 0.9 + 1.3) * 0.04 * motion));
    sunLight.intensity = 38 + Math.sin(elapsed * 1.7) * 4.5 * motion;
  };

  return { group, center, update };
}
