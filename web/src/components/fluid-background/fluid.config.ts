/** All visual and simulation settings live here. No runtime dependencies. */
export const FLUID_CONFIG = {
  colors: ['#367cff', '#8b47ff', '#18c7d4', '#e84caa'],
  background: '#09090b',
  opacity: 0.82,
  overlayOpacity: 0.26,
  resolution: 256, // cells on longest side at standard density
  maxResolution: 320, // cap high-density screens to keep the simulation responsive
  maxFps: 40,
  pressureIterations: 18,
  curl: 24,
  velocityDissipation: 0.9,
  dyeDissipation: 0.42,
  pointerRadius: 0.045, // fraction of the shorter side
  pointerForce: 0.85,
  dyeAmount: 1.25,
  ambient: true, // subtle autonomous motion when no pointer is moving
  ambientStrength: 0.6,
  respectReducedMotion: true,
} as const;
