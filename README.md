# Orbit — scroll-driven 3D website (Three.js + TypeScript + Vite)

A standalone WebGL landing page built with the `threejs-webgl` skill. One canvas, one
continuous world: the camera flies down `-Z` through **five 3D stations** while the page
scrolls, and every station can be **dragged to orbit and inspected up close**. All scenes
are original procedural geometry — no template or external asset is copied.

## Run

```powershell
cd 3d-site
npm install      # only needed once
npm run dev      # http://localhost:5173
```

If another project already holds port 5173, pick a free one:
`npm run dev -- --port 5174 --strictPort --host 127.0.0.1`.

| Script              | What it does                              |
| ------------------- | ----------------------------------------- |
| `npm run build`     | Typecheck + production build into `dist/` |
| `npm run preview`   | Serve the production build locally        |
| `npm run typecheck` | `tsc --noEmit` only                       |

## Art direction

The page follows a restrained, Apple-like dark system: deep graphite (`#050507`), one ink
white (`#f5f5f7`), muted grey tiers, and a single blue accent (`#2997ff`, `#0071e3`). Type is
an SF-style system stack with tight display tracking; chrome is limited to a hairline frosted
header, solid blue pill buttons and ghost pills, hairline spec rows, frosted glass copy panels
with a muted-orange code label, and a quiet top progress bar.

On desktop the **3D is layered in front of the text** (`#stage` z-index 4, `pointer-events:
none`) so models, rings and glows pass over the copy; the DOM stays fully interactive
underneath. Below 960px the stage drops behind the page (`z-index: 0`) and the copy cards,
and the field's metric tiles, take frosted glass so type stays crisp.

Layer order: `.scrim` 1 → `main` 2 → `#stage` 4 → `.footer` 6 → `.orbit-hint` 40 →
`.rail` 45 → `.header` 50 → `.progress` 60 → `.loader` 100. It is documented at the top of
`src/style.css` too.

### Transparent canvas rules

The renderer is created with `alpha: true`, `setClearColor(0x000000, 0)` and no scene
background. The post chain keeps alpha intact end to end:

`RenderPass → UnrealBloomPass(0.32, 0.6, 0.9) → Vignette(offset 1.05, darkness 0.88) →
FilmPass(0.06, false) → OutputPass`.

- **Multiplicative vignette** — stock `VignetteShader` mixes toward `vec3(1.0 - darkness)`
  and leaves alpha untouched, which lights empty pixels up as flat grey. `stage.ts` ships a
  local replacement that only scales RGB (`texel.rgb * vfact`) and passes alpha through, so
  empty pixels stay `(0, 0, 0, 0)` and the graphite page shows through.
- **`FilmPass` and `OutputPass`** already preserve alpha; bloom is additive.
- **No opaque ground discs.** A flat opaque plane writes alpha 1 and would hide the copy on
  desktop, so stations avoid them: the hero uses a faint additive `GridHelper`, the materials
  pedestal is a low satin lathe disc filling only its own corner, and the field's bars shrink
  their height *and* footprint to zero at the rim and along the left edge.
- Anything new that is opaque (`transparent: false`) drawn in WebGL will cover text on
  desktop — keep decorative objects additive/transparent or clear of the copy column.

## The five stations

Each station is a self-contained `THREE.Group` spaced `STATION_SPACING = 40` apart along
`-Z` (centres at `z = 0, -40, -80, -120, -160`). Only stations inside the current scroll
window (`STATION_REACH = 0.17`) are switched on, and the shared light rig travels with the
camera. Desktop keyframes hold each model close and right-of-centre so it fills the open
side of the screen in front of the copy column.

| # | Section        | Station        | What's in it |
| - | -------------- | -------------- | ------------ |
| 0 | `#overview`    | Sculpture      | Iridescent torus knot (`320×56`) with a barely-there wire shell (`160×30`, opacity 0.045), glowing core + sprite, three satellites on a tilted guide, a glass orbit (r 2.45, 36 ticks) carrying a glass orb and a chrome orbit (r 2.85, 48 ticks) carrying a chrome orb, a 260-shard `InstancedMesh` of slender octahedra (shards that would land over the copy column are re-rolled), 140-octahedron pointer-reactive dust, and a faint additive drafting grid at y = −2.6. |
| 1 | `#materials`   | Materials lab  | Lathe-turned satin-graphite pedestal with gold, steel and cyan trims, a 72-tick graduated measuring ring (r 2.62) and additive halo rings; five polished orbs — refractive glass holding a gold armillary ring and glowing pearls, mirror chrome, iridescent clearcoat, warm gold and a porcelain-sheen pearl; two tilted guide orbits carrying 36 + 48 instanced beads (every sixth warm/long). |
| 2 | `#motion`      | Orrery         | GLSL fbm plasma sun with layered amber corona sprites; four procedurally textured planets (banded palettes, oval storms; one with a moon, one with a textured Saturn ring + Cassini-style division) on tilted additive orbits; a 72-tick astrolabe ring (r 5.0) between ecliptic rings at 4.86 / 5.05; 220-instance dodecahedron asteroid belt on jittered rings; 210-point starfield. Scroll pushes time forward. |
| 3 | `#performance` | Instance field | 36×36 = **1,296** `RoundedBox(0.46, 1, 0.46, 3, 0.085)` wave bars in one `InstancedMesh`, each with a baked bottom-to-top vertex gradient and per-instance crest colours updated every frame. A smoothstep rim (5.2 → 8.6) and left fade (−5.9 → −4.3) sink the bars and pinch their footprint to zero so the field dissolves with a clean edge, clear of the copy. Three gimbal probes (glowing core inside counter-rotating rings), 48 drifting sparks, datum rings at r 8.4 / 9.5 and a graduated tick ring at r 8.9. |
| 4 | `#cta`         | Portal         | Machined gate ring with an HDR inner channel and outer collar; 14 rounded chevron blocks + 14 alternating cyan/pink gems; 60-tick vernier scale (r 2.625, every fifth warm) on a guide ring; spiral-arm GLSL membrane with a pulsing core glow; halo and orbit rings; 60 slender shards in three tilted `InstancedMesh` rings (22 / 22 / 16); six faceted six-sided lathe crystals with metal collars, glow rings and refracted cores; ground rings at r 4.6 / 6.2 and 60 rune ticks at r 5.6 (every fifth long). |

All surface detail — gas-giant band textures, the Saturn ring texture and glow sprites — is
generated at load time on 2D canvases in `src/three/textures.ts`, so the site ships no image
files. Graduated rings are built by `createTickRing` in `src/three/instruments.ts`.

## Interactions & polish

- **Scroll camera** — 11 keyframes mapped to scroll progress (`src/three/cameraRig.ts`) with
  cubic easing and exponential damping. Dwell keys sit on station centres with paired motion
  keys so the camera drifts while you read. Station keyframes aim at a point left of the
  model so the station sits right of the copy column: materials target x −2.12, orrery −2.6,
  field −9.2, portal −2.15.
- **Drag to orbit (every station)** — press and drag on the open scene to walk the camera
  around the active model: yaw is clamped to ±0.95 rad and pitch to ±0.34 rad, applied
  around the look-at target with exponential damping and a minimum camera height so
  inspection never dips under the floor. **Double-click** or **Esc** eases the orbit back to
  the authored framing, and so does travelling across a station boundary. Drag never starts
  over the hero copy, section stacks, CTA card, header, rail, footer or links, so text
  selection and buttons behave normally; touch pointers are skipped so mobile scrolling is
  unaffected. The stage itself is `pointer-events: none`, so DOM hit-testing is unchanged.
- **Orbit hint** — a small glass pill at the bottom of the page (`Drag to orbit ·
  Double-click to reset`) fades while dragging, hides near the footer (`body.is-end`), and is
  hidden on touch / ≤960px layouts.
- **Spotlight framing** — on narrow screens the camera bias is slid out (station recentred)
  and the camera pulls back for portrait aspect ratios.
- **Pointer parallax** on every station, plus cursor-following stardust and card tilt in the
  DOM (`data-tilt`).
- **Station rail** — five 6px dots with an 18px active pill and `aria-current`, tracking
  scroll boundaries (`0.125 / 0.375 / 0.625 / 0.875`), plus active nav links and a top
  progress bar.
- **Lighting** — `RoomEnvironment` via `PMREMGenerator` (intensity 0.85), one shadowed key
  light on a travelling rig, cyan rim + magenta fill lights, per-station local point lights,
  ACES filmic tone mapping (exposure 1.0).
- **Post** — `EffectComposer`: `RenderPass → UnrealBloomPass(0.32, 0.6, 0.9) →
  VignetteShader(1.05, 0.88, multiplicative) → FilmPass(0.06) → OutputPass`. Four post passes
  after the scene render, matching the on-page metric.
- **Performance** — capped DPR (2×), off-screen stations switched off, `ResizeObserver`,
  `THREE.Timer` loop with clamped delta, pause when the tab is hidden, full geometry /
  material / composer / renderer dispose on `pagehide`.
- **Accessibility** — `prefers-reduced-motion` freezes ambient motion, collapses transitions
  and reveals and disables card tilt; the DOM page keeps every section readable without WebGL; the
  canvas mount and hint are `aria-hidden`, focus-visible rings use the accent blue.
- **Responsive** — desktop stacks a 460px copy column on the left with the station framed in
  front on the right; ≤960px collapses to a single column of frosted glass cards over a
  recentred, pulled-back camera, with frosted metric tiles and the rail reduced.

## Structure

```
3d-site/
├── index.html                  # markup: hero + four spotlight sections + loader/rail/hint, inline SVG favicon
├── vite.config.ts
├── tsconfig.json
└── src/
    ├── main.ts                 # wiring: stage, world, rig, input (parallax + orbit drag), HUD
    ├── style.css               # V4 design system, layer order, glass, responsive, reduced motion
    ├── three/
    │   ├── stage.ts            # alpha renderer, post chain (local multiplicative vignette), resize, Timer loop, dispose
    │   ├── world.ts            # environment, station manager, travelling light rig
    │   ├── cameraRig.ts        # scroll keyframes, aspect fit, recentre, orbit-inspect math
    │   ├── instruments.ts      # createTickRing — shared graduated tick rings
    │   ├── textures.ts         # procedural canvas textures (planets, Saturn ring, glows)
    │   ├── palette.ts          # accents, SHARD_COUNT, STATION_SPACING, fog density, helpers
    │   ├── ground.ts           # optional createGround helper (unused by the current stations)
    │   ├── types.ts            # PointerState, DragState (orbit yaw/pitch), StationContext, Station
    │   └── stations/
    │       ├── hero.ts         # station 0 — torus knot, orbits, shards, stardust
    │       ├── materials.ts    # station 1 — pedestal + five material orbs + bead orbits
    │       ├── orrery.ts       # station 2 — plasma sun, textured planets, belt, stars
    │       ├── field.ts        # station 3 — 1,296 rounded wave bars, gimbal probes, sparks
    │       └── portal.ts       # station 4 — machined gate, vernier, plasma membrane, crystals
    └── ui/
        └── hud.ts              # progress bar, nav state, rail dots, reveal, card tilt
```

## Customising

- **Add or swap a station**: write a `createXStation(): Station` in `src/three/stations/`
  returning `{ group, center, update }`, then add its factory to `factories` in
  `src/three/world.ts` and give it a keyframe group in `cameraRig.ts` (station `index` of
  `n - 1` maps to scroll `index / (n - 1)`). Add a rail dot in `index.html`.
- **Swap a model**: replace a station's geometry with a `GLTFLoader` model (cast/receive
  shadow on meshes). Orbit inspection works on whatever sits at the station centre. See the
  `blender-web-pipeline` skill.
- **Palette**: CSS custom properties `--bg`, `--ink`, `--muted`, `--accent`, `--accent-strong`,
  `--line`, `--glass*`, `--tok-*` in `style.css` and `ACCENT` / `ACCENT_ALT` /
  `SHARD_COUNT` in `src/three/palette.ts`.
- **Camera path**: edit `KEYFRAMES` in `src/three/cameraRig.ts` (`at` = scroll 0–1,
  `position`, `target`, `fov`). Orbit limits live in `main.ts`; parallax and minimum height
  in `cameraRig.ts`.
- **Layering**: the desktop "models in front of text" effect comes from `#stage { z-index: 4;
  pointer-events: none }` plus a transparent canvas. The mobile breakpoint sets `#stage
  { z-index: 0 }`.
- **Post look**: tune bloom / vignette / film values in `src/three/stage.ts`, keeping the
  vignette multiplicative so transparent pixels stay transparent.
- **Ground**: `ground.ts` is kept as an optional helper only; it draws an opaque floor, which
  would cover copy on desktop. Prefer additive rings / grids like `hero.ts` and `field.ts`.
