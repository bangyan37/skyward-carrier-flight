// Screenshot scenes: opening the game with ?shot=<name> freezes one honest
// moment of real gameplay — same world, same plane, same HUD — so the maker's
// screenshots are renders of the game itself, never a mock-up.

export const SHOT_SCENES = {
  // The cover: mid ring-run, next golden ring dead ahead, island and sea
  // below, every instrument lit.
  cover: { missionIndex: 0, z: 4117, x: -300, altitude: 340, speed: 74, heading: 0.01, time: 96 },
  // The rescue drop: low over Kite Village with the orange drop zone ringed.
  drop: { missionIndex: 1, z: 8400, x: 250, altitude: 208, speed: 58, heading: -0.02, time: 88 },
  // Storm patrol: rain, grey sky, a ring ahead and the lighthouse to port.
  storm: { missionIndex: 2, z: 14050, x: 430, altitude: 462, speed: 92, heading: 0.04, time: 74 },
  // Final approach: the Tern Island runway filling the windscreen, gear down.
  landing: { missionIndex: 3, z: 22900, x: 8, altitude: 150, speed: 50, heading: 0.0, time: 121 },
};

export function readShotRequest(locationSearch) {
  const params = new URLSearchParams(locationSearch || '');
  const name = params.get('shot');
  if (!name) return null;
  if (name === 'title') return { title: true };
  return SHOT_SCENES[name] || null;
}

export function applyShotScene(plane, scene) {
  plane.x = scene.x;
  plane.z = scene.z;
  plane.altitude = scene.altitude;
  plane.speed = scene.speed;
  plane.heading = scene.heading;
  plane.pitch = scene.missionIndex === 3 ? -0.06 : 0.03;
  plane.bank = scene.missionIndex === 2 ? 0.28 : 0.08;
  plane.throttle = scene.missionIndex === 3 ? 0.34 : 0.66;
  plane.fuel = scene.missionIndex === 2 ? 57 : 82;
  return plane;
}
