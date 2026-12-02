/** All visual and simulation settings live here. No runtime dependencies. */
export const FLUID_CONFIG = {
  colors: ["#21678E", "#38A3C5", "#6BAFC6", "#1A5272"],
  background: "#2E2E2E",
  lightBackground: "#f5f5f5",
  opacity: 0.82,
  overlayOpacity: 0.26,
  resolution: 512, // cells on longest side at standard density
  maxResolution: 512, // cap high-density screens to keep the simulation responsive
  maxFps: 40,
  pressureIterations: 18,
  curl: 24,
  velocityDissipation: 0.9,
  dyeDissipation: 0.6,
  pointerRadius: 0.045, // fraction of the shorter side
  pointerForce: 0.5,
  dyeAmount: 1.25,
  ambient: true, // subtle autonomous motion when no pointer is moving
  ambientStrength: 0.6,
  respectReducedMotion: true,
} as const;
