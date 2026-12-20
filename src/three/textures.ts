import * as THREE from 'three';

/* Procedural canvas textures for the stations. Everything is generated at
 * load time, so the site ships no image assets. */

function parseHex(hex: string): readonly [number, number, number] {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function mixStops(
  stops: readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]],
  t: number,
): readonly [number, number, number] {
  const clamped = Math.min(1, Math.max(0, t));
  const scaled = clamped * 3;
  const index = Math.min(2, Math.floor(scaled));
  const local = scaled - index;
  const from = stops[index] ?? stops[0]!;
  const to = stops[index + 1] ?? stops[3]!;
  return [
    from[0] + (to[0] - from[0]) * local,
    from[1] + (to[1] - from[1]) * local,
    from[2] + (to[2] - from[2]) * local,
  ];
}

export interface PlanetTextureOptions {
  readonly seed: number;
  /** Number of latitude bands. Use a low number for mottled / rocky bodies. */
  readonly bands: number;
  /** How strongly turbulence warps the bands (radians). */
  readonly turbulence: number;
  readonly storm?: {
    /** Longitude of the storm centre, 0 → 2π. */
    readonly lon: number;
    /** Latitude of the storm centre, -π/2 → π/2. */
    readonly lat: number;
    readonly size: number;
    readonly color: string;
  };
}

function hash2(ix: number, iy: number, seed: number): number {
  const value = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453;
  return value - Math.floor(value);
}

function smooth(value: number): number {
  return value * value * (3 - 2 * value);
}

/** Value noise whose x axis wraps every `period` lattice cells. */
function periodicNoise(x: number, y: number, period: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const wrap = (value: number): number => ((value % period) + period) % period;
  const x0 = wrap(ix);
  const x1 = wrap(ix + 1);
  const bottom = THREE.MathUtils.lerp(hash2(x0, iy, seed), hash2(x1, iy, seed), fx);
  const top = THREE.MathUtils.lerp(hash2(x0, iy + 1, seed), hash2(x1, iy + 1, seed), fx);
  return THREE.MathUtils.lerp(bottom, top, fy);
}

function periodicFbm(x: number, y: number, period: number, seed: number, octaves: number): number {
  let sum = 0;
  let amplitude = 0.5;
  let frequency = 1;
  let periodX = period;
  let norm = 0;
  for (let octave = 0; octave < octaves; octave += 1) {
    sum += periodicNoise(x * frequency, y * frequency, periodX, seed + octave * 19) * amplitude;
    norm += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
    periodX *= 2;
  }
  return sum / norm;
}

/**
 * Paints an equirectangular gas-giant / ice-world texture: latitude bands
 * warped by periodic fbm turbulence, plus an optional oval storm.
 */
export function createPlanetTexture(
  palette: readonly [string, string, string, string],
  options: PlanetTextureOptions,
): THREE.CanvasTexture {
  const width = 384;
  const height = 192;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');

  if (context) {
    const image = context.createImageData(width, height);
    const data = image.data;
    const stops = [
      parseHex(palette[0]),
      parseHex(palette[1]),
      parseHex(palette[2]),
      parseHex(palette[3]),
    ] as const;
    const stormColor = options.storm ? parseHex(options.storm.color) : null;

    for (let py = 0; py < height; py += 1) {
      const v = py / height;
      const lat = (v - 0.5) * Math.PI;
      const polar = 1 - Math.pow(Math.abs(v - 0.5) * 2, 3) * 0.22;

      for (let px = 0; px < width; px += 1) {
        const u = px / width;
        const warp = periodicFbm(u * 6, v * 3, 6, options.seed, 4);
        const detail = periodicFbm(u * 12, v * 8, 12, options.seed + 31, 3);

        const latWarp = lat + (warp - 0.5) * options.turbulence;
        const band = Math.sin(latWarp * options.bands + (detail - 0.5) * 3.2);
        let tone = 0.5 + 0.5 * band + (detail - 0.5) * 0.55;
        // Subtle brightening at the equator so poles read cooler and darker.
        tone += Math.cos(lat) * 0.06;
        // Push contrast so bands and storms survive lighting + bloom.
        tone = 0.5 + (tone - 0.5) * 1.4;

        let [r, g, b] = mixStops(stops, tone);

        if (options.storm && stormColor) {
          let dLon = u * Math.PI * 2 - options.storm.lon;
          dLon = Math.atan2(Math.sin(dLon), Math.cos(dLon));
          const dLat = lat - options.storm.lat;
          const dist = Math.hypot(dLon / options.storm.size, dLat / (options.storm.size * 0.55));
          const blend = 1 - smooth(Math.min(1, dist));
          r += (stormColor[0] - r) * blend * 0.85;
          g += (stormColor[1] - g) * blend * 0.85;
          b += (stormColor[2] - b) * blend * 0.85;
        }

        const offset = (py * width + px) * 4;
        data[offset] = Math.min(255, Math.max(0, Math.round(r * polar)));
        data[offset + 1] = Math.min(255, Math.max(0, Math.round(g * polar)));
        data[offset + 2] = Math.min(255, Math.max(0, Math.round(b * polar)));
        data[offset + 3] = 255;
      }
    }

    context.putImageData(image, 0, 0);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/**
 * Planar ring-band texture for RingGeometry: pale ice bands with a dark
 * Cassini-style division and soft transparent inner and outer edges.
 */
export function createRingTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');

  if (context) {
    const half = size / 2;
    const gradient = context.createRadialGradient(half, half, 0, half, half, half);
    // RingGeometry's inner hole sits at ~0.64 of the outer radius.
    gradient.addColorStop(0, 'rgba(255, 255, 255, 0)');
    gradient.addColorStop(0.61, 'rgba(255, 255, 255, 0)');
    gradient.addColorStop(0.64, 'rgba(255, 214, 236, 0.85)');
    gradient.addColorStop(0.69, 'rgba(255, 170, 214, 0.92)');
    gradient.addColorStop(0.75, 'rgba(255, 226, 174, 0.78)');
    gradient.addColorStop(0.785, 'rgba(255, 226, 174, 0.18)');
    gradient.addColorStop(0.805, 'rgba(255, 214, 236, 0.02)');
    gradient.addColorStop(0.825, 'rgba(255, 244, 250, 0.7)');
    gradient.addColorStop(0.885, 'rgba(255, 182, 222, 0.42)');
    gradient.addColorStop(0.945, 'rgba(176, 150, 255, 0.16)');
    gradient.addColorStop(1, 'rgba(140, 120, 255, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/**
 * Soft radial glow painted into a canvas for additive sprites. Defaults to
 * the orrery's warm amber corona; pass colours for other hues.
 */
export function createGlowTexture(
  center = 'rgba(255, 234, 196, 0.9)',
  mid = 'rgba(255, 196, 116, 0.5)',
  outer = 'rgba(255, 90, 40, 0)',
  midStop = 0.3,
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (context) {
    const half = size / 2;
    const gradient = context.createRadialGradient(half, half, 0, half, half, half);
    gradient.addColorStop(0, center);
    gradient.addColorStop(midStop, mid);
    gradient.addColorStop(midStop + (1 - midStop) * 0.5, mid.replace(/[\d.]+\)$/, '0.06)'));
    gradient.addColorStop(1, outer);
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
