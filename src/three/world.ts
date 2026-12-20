import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FOG_DENSITY, STATION_SPACING } from './palette';
import { createFieldStation } from './stations/field';
import { createHeroStation } from './stations/hero';
import { createMaterialsStation } from './stations/materials';
import { createOrreryStation } from './stations/orrery';
import { createPortalStation } from './stations/portal';
import type { PointerState, Station, StationContext } from './types';

export interface WorldInput {
  /** Damped scroll progress 0 → 1. */
  scroll: number;
  reducedMotion: boolean;
  pointer: PointerState;
}

export interface World {
  readonly stationCount: number;
  update(delta: number, elapsed: number, input: WorldInput): void;
}

interface StationEntry {
  readonly station: Station;
  /** Scroll progress at which this station is centred. */
  readonly at: number;
}

/** How far (in scroll progress) a station stays alive around its centre. */
const STATION_REACH = 0.17;

/**
 * Owns the whole 3D world: environment lighting, the travelling light rig and
 * the five stations laid out along -Z. Stations outside the current scroll
 * window are switched off, so only the active scene renders.
 */
export function createWorld(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
): World {
  scene.fog = new THREE.FogExp2(0x050507, FOG_DENSITY);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.85;
  pmrem.dispose();

  // --- Stations ----------------------------------------------------------
  const factories = [
    createHeroStation,
    createMaterialsStation,
    createOrreryStation,
    createFieldStation,
    createPortalStation,
  ];
  const lastIndex = Math.max(1, factories.length - 1);
  const entries: StationEntry[] = factories.map((factory, index) => {
    const station = factory();
    station.group.position.copy(station.center);
    scene.add(station.group);
    return { station, at: index / lastIndex };
  });

  // --- Shared lights -----------------------------------------------------
  const ambient = new THREE.AmbientLight(0x2b3350, 0.95);
  scene.add(ambient);

  // The rig follows the active station along -Z so shadows and rim lights
  // stay useful for all five scenes.
  const rig = new THREE.Group();
  scene.add(rig);

  const key = new THREE.DirectionalLight(0xffffff, 2.9);
  key.position.set(5, 9, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 45;
  key.shadow.camera.left = -9;
  key.shadow.camera.right = 9;
  key.shadow.camera.top = 9;
  key.shadow.camera.bottom = -9;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  rig.add(key);
  rig.add(key.target);

  const rim = new THREE.PointLight(0x5ad1ff, 52, 45, 2);
  rim.position.set(-7, 3.5, 6);
  rig.add(rim);

  const fill = new THREE.PointLight(0xff4fa3, 38, 40, 2);
  fill.position.set(7, -2.5, 5);
  rig.add(fill);

  const update = (delta: number, elapsed: number, input: WorldInput): void => {
    const { scroll, reducedMotion, pointer } = input;
    const motion = reducedMotion ? 0 : 1;

    rig.position.z = -STATION_SPACING * lastIndex * scroll;
    rim.intensity = 50 + Math.sin(elapsed * 1.1) * 9 * motion;
    fill.intensity = 36 + Math.cos(elapsed * 0.9) * 7 * motion;

    const context: StationContext = {
      delta,
      elapsed,
      scroll,
      motion,
      camera,
      pointer,
    };

    for (const entry of entries) {
      const visible = Math.abs(scroll - entry.at) <= STATION_REACH;
      entry.station.group.visible = visible;
      if (visible) entry.station.update(context);
    }
  };

  return { stationCount: entries.length, update };
}
