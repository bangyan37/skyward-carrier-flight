// Skyward Carrier — central tuning for the aircraft, the world and the sorties.
// Every number the flight model and the missions share lives in this one file,
// so the feel of the plane can be retuned without hunting through the renderer.

export const WORLD = {
  length: 26000,          // metres of archipelago ahead of the start line
  width: 5200,            // metres across, centred on x = 0
  seaLevel: 0,
  ceiling: 1900,
  runwayZ: 23800,         // the island strip the final sortie lands on
  runwayHalfWidth: 55,
  runwayLength: 950,
};

export const PLANE = {
  startSpeed: 62,         // m/s when a sortie begins
  minSpeed: 24,           // below this the wing stalls and the nose drops
  maxSpeed: 148,
  startAltitude: 430,
  startFuel: 100,
  fuelBurnPerSecond: 0.62,
  fuelBurnBoost: 1.65,
  turnRate: 0.92,         // radians per second at full bank
  pitchRate: 0.62,
  rollRate: 2.4,
  crashSpeed: 34,         // touching ground faster than this breaks the plane
  landMaxSpeed: 58,
  landMaxSink: 7.5,
  landMaxBank: 0.16,
};

export const SCORING = {
  ringPoints: 250,
  ringPerfectBonus: 120,
  dropPoints: 700,
  pickupPoints: 300,
  landingBase: 900,
  landingCentrePerMetre: 9,
  secondBonus: 12,
};

// The four sorties of one campaign, flown in order. Each names its own goal so
// the HUD, the mission logic and the end screen all read the same brief. Each
// sortie is one segment of the archipelago: startZ is where its flight begins
// and ringStart/ringEnd bound its course, sized so a well-flown sortie fits
// its time limit and its fuel with the drums as the only detour.
export const MISSIONS = [
  {
    id: 'ring-run',
    name: 'Sortie 1 · Ring Run over Pelican Bay',
    brief: 'Fly through all 8 golden rings over the bay. Centre hits pay a bonus.',
    kind: 'rings',
    rings: 8,
    timeLimit: 150,
    weather: 'clear',
    startZ: 300,
    startAltitude: 430,
    ringStart: 2200,
    ringEnd: 10200,
  },
  {
    id: 'rescue-drop',
    name: 'Sortie 2 · Rescue Drop at Kite Village',
    brief: 'Cross 4 guide rings, then fly low and slow over the village drop zone and press SPACE to drop the medicine crate.',
    kind: 'drop',
    rings: 4,
    timeLimit: 150,
    weather: 'breeze',
    startZ: 4200,
    startAltitude: 460,
    ringStart: 5200,
    ringEnd: 7800,
  },
  {
    id: 'storm-patrol',
    name: 'Sortie 3 · Storm Patrol to Lighthouse Rock',
    brief: 'Thread 7 rings in crosswind and rain. Gusts push you sideways — bank into them and guard your fuel.',
    kind: 'rings',
    rings: 7,
    timeLimit: 150,
    weather: 'storm',
    startZ: 9800,
    startAltitude: 520,
    ringStart: 10800,
    ringEnd: 18800,
  },
  {
    id: 'final-landing',
    name: 'Sortie 4 · Land on Tern Island Strip',
    brief: 'Fly 3 approach rings, line up on the runway, bleed speed on final, sink gently and touch down on the strip.',
    kind: 'landing',
    rings: 3,
    timeLimit: 180,
    weather: 'dusk',
    startZ: 15200,
    startAltitude: 520,
    ringStart: 16200,
    ringEnd: 20800,
  },
];

export const CONTROLS_TEXT = [
  'W / S or ↑ / ↓ — pitch and throttle trim',
  'A / D or ← / → — bank and turn',
  'SHIFT — boost (burns fuel fast) · SPACE — drop crate',
  'Mouse — steer gently toward the pointer',
  'P — pause · R — restart sortie · Enter — start / next',
];
