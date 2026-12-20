import * as THREE from 'three';

export interface GroundOptions {
  /** Adds a fading grid at this size (must be >= radius * 2 to cover the disc). */
  readonly grid?: number;
  readonly y?: number;
  /** Keeps the floor nearly black so bright scenes do not wash it grey. */
  readonly dim?: boolean;
  /** Fades the floor to black at its rim so the disc edge melts into the fog. */
  readonly fade?: boolean;
}

/**
 * Dark, softly reflective floor disc that receives shadows.
 * Shared by the stations so they feel like one continuous world.
 */
export function createGround(radius: number, options: GroundOptions = {}): THREE.Group {
  const group = new THREE.Group();
  const y = options.y ?? -2.6;

  const floorGeometry = new THREE.CircleGeometry(radius, 96);

  // Vertex colours fade the disc from a lit pool at the centre to pure black
  // at the rim, so the floor never shows a hard circular horizon line.
  if (options.fade) {
    const position = floorGeometry.getAttribute('position');
    const colors = new Float32Array(position.count * 3);
    const base = new THREE.Color(options.dim ? 0x0b1024 : 0x18224a);
    for (let index = 0; index < position.count; index += 1) {
      const px = position.getX(index);
      const py = position.getY(index);
      const distance = Math.min(1, Math.hypot(px, py) / radius);
      const fade = 1 - THREE.MathUtils.smoothstep(distance, 0.2, 0.68);
      colors[index * 3] = base.r * fade;
      colors[index * 3 + 1] = base.g * fade;
      colors[index * 3 + 2] = base.b * fade;
    }
    floorGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }

  // Dim and faded floors use a Lambert material on purpose: a PBR floor picks
  // up a broad grazing-angle specular sheen from the key light and turns grey
  // even when its albedo is near black.
  const floorMaterial =
    options.dim || options.fade
      ? new THREE.MeshLambertMaterial({
          color: options.fade ? 0xffffff : 0x080b18,
          vertexColors: options.fade === true,
        })
      : new THREE.MeshStandardMaterial({
          color: 0x0a0c16,
          metalness: 0.55,
          roughness: 0.62,
          envMapIntensity: 0.55,
        });
  const floor = new THREE.Mesh(floorGeometry, floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = y;
  floor.receiveShadow = true;
  group.add(floor);

  if (options.grid !== undefined && options.grid > 0) {
    const divisions = options.grid / 2;
    const grid = new THREE.GridHelper(options.grid, divisions, 0x1f2748, 0x11152b);
    grid.position.y = y + 0.011;
    const gridMaterial = grid.material as THREE.Material;
    gridMaterial.transparent = true;
    gridMaterial.opacity = 0.5;
    group.add(grid);
  }

  return group;
}
