// Ember Ridge Grand Prix — configuration: track shape, cars, race rules.
// All art, names and sounds in this game are original, made for this entry.
export const CONFIG = {
  canvasWidth: 1280,
  canvasHeight: 720,
  lapsToWin: 3,
  // Track centreline control points (world units, y down). A ridge loop:
  // long start straight, hairpin, S-curves, a sweeping bowl, back straight.
  trackPoints: [
    [0, -620], [420, -620], [760, -560], [980, -380], [1020, -120],
    [880, 60], [900, 300], [700, 470], [420, 520], [120, 470],
    [-120, 300], [-260, 420], [-520, 430], [-760, 300], [-900, 60],
    [-860, -240], [-640, -460], [-320, -580],
  ],
  trackHalfWidth: 92,
  curbWidth: 14,
  // Car physics (world units per second).
  carTopSpeed: 620,
  carAccel: 460,
  carBrake: 700,
  carReverseSpeed: 180,
  carGrip: 6.5,
  carTurnRate: 3.1,
  offTrackDrag: 0.55,
  // AI rivals: original names, distinct silhouettes and colours.
  rivals: [
    { name: 'VERA', color: '#e5484d', accent: '#ffb3b5', skill: 0.97, aggression: 0.55 },
    { name: 'KIKO', color: '#2f9e44', accent: '#b2f2bb', skill: 0.93, aggression: 0.7 },
    { name: 'DAX', color: '#1971c2', accent: '#a5d8ff', skill: 0.9, aggression: 0.45 },
  ],
  player: { name: 'YOU', color: '#f08c00', accent: '#ffe066' },
  // Countdown and race timing.
  countdownSeconds: 3,
  raceSeed: 20261202,
};

export const VIEW = {
  // Camera zoom (world units per screen pixel is 1/zoom) and lookahead.
  zoom: 0.62,
  lookahead: 90,
};
