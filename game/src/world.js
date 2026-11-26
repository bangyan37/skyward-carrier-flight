// The archipelago itself: a chain of islands in a bright sea, generated from a
// seed so the course never changes between flights. This file owns the ground
// height, the islands, the rings, the drop zone and the runway — nothing here
// knows how the plane flies or how anything is drawn.

import { WORLD } from './config.js';
import { makeRandom } from './random.js';

// Smooth bumps give each island a readable silhouette from the air.
function islandHeight(island, x, z) {
  const dx = (x - island.x) / island.radiusX;
  const dz = (z - island.z) / island.radiusZ;
  const d2 = dx * dx + dz * dz;
  if (d2 >= 1) return 0;
  const dome = Math.cos(Math.sqrt(d2) * Math.PI * 0.5);
  return island.peak * dome * dome + island.ridge * Math.max(0, 1 - Math.abs(dx)) * (1 - d2);
}

export function buildWorld(seed) {
  const random = makeRandom(seed);
  const islands = [];
  const names = ['Pelican Bay', 'Kite Village', 'Palm Reach', 'Turtle Shoal', 'Lighthouse Rock', 'Coral Bend', 'Tern Island'];
  for (let i = 0; i < names.length; i++) {
    islands.push({
      name: names[i],
      x: random.range(-1500, 1500) * (i % 2 === 0 ? 1 : -0.7),
      z: 2400 + i * 3300 + random.range(-500, 500),
      radiusX: random.range(900, 1500),
      radiusZ: random.range(1200, 1900),
      peak: random.range(90, 260),
      ridge: random.range(10, 50),
    });
  }
  // Tern Island carries the runway: flatten its heart into a long, low field.
  const tern = islands[islands.length - 1];
  tern.x = 0;
  tern.z = WORLD.runwayZ - 300;
  tern.radiusX = 1250;
  tern.radiusZ = 2100;
  tern.peak = 42;
  tern.ridge = 6;

  const trees = [];
  for (const island of islands) {
    const count = 46;
    for (let i = 0; i < count; i++) {
      const x = island.x + random.range(-0.8, 0.8) * island.radiusX;
      const z = island.z + random.range(-0.8, 0.8) * island.radiusZ;
      if (islandHeight(island, x, z) > 4) trees.push({ x, z, h: random.range(16, 34) });
    }
  }

  const clouds = [];
  for (let i = 0; i < 90; i++) {
    clouds.push({
      x: random.range(-WORLD.width, WORLD.width),
      z: random.range(600, WORLD.length),
      y: random.range(650, 1450),
      size: random.range(120, 420),
      drift: random.range(2, 9),
    });
  }

  const groundHeight = (x, z) => {
    let height = 0;
    for (const island of islands) height = Math.max(height, islandHeight(island, x, z));
    // The runway is a flat concrete strip cut into Tern Island.
    if (Math.abs(x) < WORLD.runwayHalfWidth + 30 && z > WORLD.runwayZ - 120 && z < WORLD.runwayZ + WORLD.runwayLength) {
      height = Math.max(10, Math.min(height, 12));
      if (Math.abs(x) < WORLD.runwayHalfWidth) height = 12;
    }
    return height;
  };

  return { islands, trees, clouds, groundHeight, tern };
}

// The ring course for one mission: rings march down the archipelago, weaving
// side to side and up and down so throttle and bank both matter.
export function buildRings(seed, count, weather, ringStart = 2200, ringEnd = 10200) {
  const random = makeRandom(seed * 7 + count * 131);
  const rings = [];
  for (let i = 0; i < count; i++) {
    const t = (i + 1) / (count + 1);
    rings.push({
      x: Math.sin(t * Math.PI * 3.1 + seed) * random.range(420, 980),
      z: ringStart + t * (ringEnd - ringStart),
      y: random.range(210, 760) + (weather === 'storm' ? random.range(0, 180) : 0),
      radius: 95,
      passed: false,
      missed: false,
    });
  }
  return rings;
}

export const DROP_ZONE = { x: 260, z: 9200, radius: 330, maxAltitude: 240, maxSpeed: 78 };
export const FUEL_PICKUPS = [
  { x: -420, z: 7600, y: 320, radius: 110, taken: false },
  { x: 510, z: 15600, y: 420, radius: 110, taken: false },
  { x: -260, z: 20500, y: 300, radius: 110, taken: false },
];
