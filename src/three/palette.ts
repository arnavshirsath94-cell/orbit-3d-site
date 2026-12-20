import * as THREE from 'three';

export const ACCENT = new THREE.Color(0x8b7cff);
export const ACCENT_ALT = new THREE.Color(0x4fd1ff);
export const ACCENT_WARM = new THREE.Color(0xff8bd0);
export const ACCENT_GOLD = new THREE.Color(0xffc46b);

export const SHARD_COUNT = 260;

/** World-space distance between station centres along -Z. */
export const STATION_SPACING = 40;

export const FOG_DENSITY = 0.018;

export function stationCenter(index: number): THREE.Vector3 {
  return new THREE.Vector3(0, 0, -STATION_SPACING * index);
}
