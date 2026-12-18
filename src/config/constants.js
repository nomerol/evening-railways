// Shared metric dimensions (1 unit = 1 meter) and scene layout constants.

export const TRACK_LENGTH = 88;
export const TRACK_GAUGE = 1.52; // Russian broad gauge (1520 mm)
export const TRACK_CENTERS = [-2.05, 2.05]; // 4.10 m track spacing
export const EMBANKMENT_TOP_Y = 0.56;
export const SLEEPER_SPACING = 0.56;

export const TOWER_X = 5.55;
export const TRUSS_BOTTOM_Y = 6.75;
export const TRUSS_TOP_Y = 8.15;
export const TRUSS_DEPTH = 0.88;

export const BASE_FOG_DENSITY = 0.031;
export const SCENE_BG_COLOR = '#080e1a';

// Locked final look-dev defaults for the scene (no runtime sliders/toggles in HUD).
export const SCENE_DEFAULTS = Object.freeze({
  fogMul: 1.50,
  intensityMul: 1.19,
  lightTemp: 'mixed',
  flickerEnabled: false,
  dustEnabled: false,
});

// Effective exponential fog density corresponding to fogMul = 1.50:
// BASE_FOG_DENSITY * (0.62 + 0.38 * 1.50) = 0.031 * 1.19 = 0.03689
export const SCENE_FOG_DENSITY = BASE_FOG_DENSITY * (0.62 + 0.38 * SCENE_DEFAULTS.fogMul);

// Puddle locations shared between ballast wet darkening and organic noise-masked water patches.
// Inter-track puddles stay strictly inside |x| < 0.60 m (clear of sleeper ends at |x| = 0.69 m);
// between-sleeper puddles are centered exactly in sleeper gaps (z = -43.72 + (i + 0.5) * 0.56)
// with rz <= 0.145 m (strictly inside the 0.32 m gap between 0.24 m sleepers).
export const PUDDLE_SPOTS = [
  // Staggered organic drainage pockets in the inter-track trough (clear of all sleeper ends)
  { x: -0.10, z: 9.35,  rx: 0.44, rz: 1.05, rot: -0.14, y: 0.506 },
  { x:  0.14, z: 6.40,  rx: 0.42, rz: 0.88, rot:  0.16, y: 0.506 },
  { x: -0.12, z: 3.10,  rx: 0.46, rz: 1.12, rot:  0.12, y: 0.506 },
  { x:  0.15, z: 0.20,  rx: 0.38, rz: 0.72, rot: -0.18, y: 0.506 },
  { x: -0.10, z: -2.75, rx: 0.45, rz: 1.02, rot: -0.12, y: 0.506 },
  { x:  0.08, z: -5.90, rx: 0.41, rz: 0.86, rot:  0.15, y: 0.506 },
  // Small rainwater pockets centered precisely in sleeper bays (zero sleeper clipping)
  { x: -2.10, z: 4.72,  rx: 0.42, rz: 0.14, rot:  0.02, y: 0.556 },
  { x: -1.98, z: 6.96,  rx: 0.40, rz: 0.135, rot: -0.02, y: 0.556 },
  { x: -2.06, z: 1.36,  rx: 0.38, rz: 0.135, rot:  0.02, y: 0.556 },
  { x: -2.00, z: -2.56, rx: 0.40, rz: 0.135, rot: -0.02, y: 0.556 },
  { x:  2.08, z: 3.04,  rx: 0.42, rz: 0.14, rot: -0.02, y: 0.556 },
  { x:  1.99, z: 6.40,  rx: 0.39, rz: 0.135, rot:  0.02, y: 0.556 },
  { x:  2.07, z: -2.00, rx: 0.39, rz: 0.135, rot:  0.01, y: 0.556 },
  { x:  1.98, z: 0.80,  rx: 0.37, rz: 0.13, rot: -0.02, y: 0.556 },
];

export const CAMERA_PRESETS = {
  overview: {
    pos: [-7.4, 2.45, 17.2],
    target: [0.0, 3.85, -0.8],
  },
  tracks: {
    pos: [-0.04, 1.18, 18.4],
    target: [0.0, 3.65, -2.6],
  },
  catwalk: {
    pos: [5.05, 9.55, 2.05],
    target: [-1.45, 3.45, -2.8],
  },
};

export const LIGHT_PALETTE = Object.freeze({
  warm: '#ffcf94',
  cold: '#b5d5ff',
});
