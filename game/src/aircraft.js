// The flight model: a forgiving but honest little seaplane. Speed feeds lift,
// bank feeds the turn, stalls drop the nose, and ground contact is judged by
// speed, sink, bank and place — a landing is a decision, not a coin flip.

import { PLANE, WORLD } from './config.js';

export function createAircraft() {
  return {
    x: 0,
    z: 300,
    altitude: PLANE.startAltitude,
    heading: 0,               // radians, 0 = straight down the archipelago
    pitch: 0,
    bank: 0,
    speed: PLANE.startSpeed,
    throttle: 0.55,
    verticalSpeed: 0,
    fuel: PLANE.startFuel,
    damage: 0,
    boostHeat: 0,
    gearDown: true,
    stalled: false,
    crashed: false,
    landed: false,
    crashReason: '',
    distanceFlown: 0,
  };
}

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export function stepAircraft(plane, intent, dt, weather, groundHeight) {
  if (plane.crashed || plane.landed) return plane;

  // Controls: bank and pitch ease toward the pilot's intent, mouse adds a
  // gentle steer on top so the plane answers at every speed.
  const bankTarget = clamp(intent.bank + (intent.mouseSteer ? intent.mouseSteer.x * 0.5 : 0), -1, 1) * 1.05;
  const pitchTarget = clamp(intent.pitch + (intent.mouseSteer ? intent.mouseSteer.y * 0.4 : 0), -1, 1) * 0.52;
  plane.bank += clamp(bankTarget - plane.bank, -PLANE.rollRate * dt, PLANE.rollRate * dt);
  plane.pitch += clamp(pitchTarget - plane.pitch, -PLANE.pitchRate * dt, PLANE.pitchRate * dt);

  plane.throttle = clamp(plane.throttle + intent.throttleDelta * dt * 0.5 + (intent.boost ? dt * 0.9 : 0), 0, 1);

  // Thrust against drag, gravity along the flight path, and the stall.
  const thrust = plane.throttle * 26;
  const drag = 0.0016 * plane.speed * plane.speed + 3.2;
  plane.speed += (thrust - drag - Math.sin(plane.pitch) * 21) * dt;
  plane.stalled = plane.speed < PLANE.minSpeed;
  if (plane.stalled) plane.pitch -= dt * 0.35;
  plane.speed = clamp(plane.speed, 6, PLANE.maxSpeed + (intent.boost ? 26 : 0));

  // A banked wing turns the nose; a storm shoves the whole plane sideways.
  plane.heading += Math.sin(plane.bank) * PLANE.turnRate * dt * clamp(plane.speed / 60, 0.45, 1.3);
  const gust = weather === 'storm' ? Math.sin(plane.z * 0.004) * 26 + Math.sin(plane.z * 0.017) * 9 : weather === 'breeze' ? Math.sin(plane.z * 0.003) * 7 : 0;
  const vx = Math.sin(plane.heading) * plane.speed + gust * dt * 8;
  const vz = Math.cos(plane.heading) * plane.speed;
  plane.x += vx * dt;
  plane.z += vz * dt;
  plane.distanceFlown += plane.speed * dt;

  const lift = clamp((plane.speed - PLANE.minSpeed) / 40, 0, 1.15);
  plane.verticalSpeed = (Math.sin(plane.pitch) * plane.speed * 0.72 - (1 - lift) * 13) * Math.cos(plane.bank * 0.7);
  plane.altitude += plane.verticalSpeed * dt;

  const burn = PLANE.fuelBurnPerSecond * (0.45 + plane.throttle) * (intent.boost ? PLANE.fuelBurnBoost : 1);
  plane.fuel = Math.max(0, plane.fuel - burn * dt);
  if (plane.fuel <= 0) {
    plane.throttle = Math.max(0, plane.throttle - dt * 0.4);
    if (plane.speed < 30 && plane.altitude < 60) plane.damage += dt * 6;
  }
  plane.boostHeat = clamp(plane.boostHeat + (intent.boost ? dt * 0.5 : -dt * 0.35), 0, 1);

  plane.x = clamp(plane.x, -WORLD.width, WORLD.width);
  plane.altitude = Math.min(plane.altitude, WORLD.ceiling);

  judgeGroundContact(plane, groundHeight);
  return plane;
}

// Ground contact is where sorties end: on the strip, gently, it is a landing;
// anywhere else, or too fast or too steep, it is a crash with a reason.
function judgeGroundContact(plane, groundHeight) {
  const ground = groundHeight(plane.x, plane.z);
  if (plane.altitude > ground + 2) return;
  plane.altitude = ground;
  const onRunway = Math.abs(plane.x) < WORLD.runwayHalfWidth && plane.z > WORLD.runwayZ - 60 && plane.z < WORLD.runwayZ + WORLD.runwayLength;
  const sink = -plane.verticalSpeed;
  if (onRunway && plane.speed <= PLANE.landMaxSpeed && sink <= PLANE.landMaxSink && Math.abs(plane.bank) <= PLANE.landMaxBank && Math.abs(Math.sin(plane.heading)) < 0.22) {
    plane.landed = true;
    plane.speed = 0;
    return;
  }
  plane.crashed = true;
  if (ground <= 1) plane.crashReason = 'You ditched in the sea. Keep altitude until the strip is under you.';
  else if (onRunway && plane.speed > PLANE.landMaxSpeed) plane.crashReason = `Too fast for the strip: ${Math.round(plane.speed)} over a limit of ${PLANE.landMaxSpeed}. Bleed speed on approach.`;
  else if (onRunway && sink > PLANE.landMaxSink) plane.crashReason = 'You hit the strip too hard. Flatten the descent before the threshold.';
  else if (onRunway) plane.crashReason = 'Off line or banked on touchdown. Straighten up on final approach.';
  else plane.crashReason = 'You struck the island terrain. Climb early — the hills rise faster than they look.';
}
