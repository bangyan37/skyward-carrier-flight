// Sortie logic: which ring is next, whether the crate fell inside the village
// circle, when a fuel drum is collected, and what the score is. Rendering and
// flying live elsewhere; this file only judges what the plane has done.

import { SCORING, WORLD } from './config.js';
import { DROP_ZONE } from './world.js';

export function createMissionState(mission, rings) {
  return {
    mission,
    rings,
    nextRing: 0,
    ringsFlown: 0,
    perfectRings: 0,
    crateDropped: false,
    crateHit: false,
    pickups: 0,
    score: 0,
    timeLeft: mission.timeLimit,
    finished: false,
    failed: false,
    failReason: '',
    message: mission.brief,
  };
}

const distance3 = (plane, point) => {
  const dx = plane.x - point.x;
  const dz = plane.z - point.z;
  const dy = plane.altitude - point.y;
  return Math.sqrt(dx * dx + dz * dz + dy * dy);
};

export function stepMission(state, plane, intent, dt, pickups) {
  if (state.finished || state.failed) return state;
  state.timeLeft -= dt;
  if (state.timeLeft <= 0) {
    state.failed = true;
    state.failReason = 'Out of time. The archipelago keeps its own schedule — fly the direct line.';
    return state;
  }
  if (plane.fuel <= 0 && plane.altitude <= 30) {
    state.failed = true;
    state.failReason = 'Out of fuel. Green drums refill 35 — detour when the gauge runs low.';
    return state;
  }

  // Rings: crossing the ring's plane inside its circle counts; sailing past
  // it wide marks it missed and the course moves on without its points.
  const ring = state.rings[state.nextRing];
  if (ring) {
    if (!ring.countedZ && plane.z >= ring.z) {
      ring.countedZ = true;
      const dx = plane.x - ring.x;
      const dy = plane.altitude - ring.y;
      const radial = Math.sqrt(dx * dx + dy * dy);
      if (radial <= ring.radius) {
        ring.passed = true;
        state.ringsFlown++;
        state.score += SCORING.ringPoints;
        if (radial <= ring.radius * 0.42) {
          state.perfectRings++;
          state.score += SCORING.ringPerfectBonus;
          state.message = 'Perfect centre! +' + (SCORING.ringPoints + SCORING.ringPerfectBonus);
        } else {
          state.message = 'Ring cleared! +' + SCORING.ringPoints;
        }
      } else {
        ring.missed = true;
        state.message = 'Ring missed — the next one is lit ahead.';
      }
      state.nextRing++;
    }
  }

  for (const drum of pickups) {
    if (!drum.taken && distance3(plane, drum) < drum.radius) {
      drum.taken = true;
      state.pickups++;
      plane.fuel = Math.min(100, plane.fuel + 35);
      state.score += SCORING.pickupPoints;
      state.message = 'Fuel drum collected: +35 fuel, +' + SCORING.pickupPoints;
    }
  }

  if (state.mission.kind === 'drop' && state.nextRing >= state.rings.length && !state.crateDropped) {
    state.message = `Drop zone ahead: below ${DROP_ZONE.maxAltitude} m and slower than ${DROP_ZONE.maxSpeed}, press SPACE over Kite Village.`;
    if (intent.dropPressed) {
      state.crateDropped = true;
      const dx = plane.x - DROP_ZONE.x;
      const dz = plane.z - DROP_ZONE.z;
      const inside = Math.sqrt(dx * dx + dz * dz) <= DROP_ZONE.radius && plane.altitude <= DROP_ZONE.maxAltitude && plane.speed <= DROP_ZONE.maxSpeed;
      if (inside) {
        state.crateHit = true;
        state.score += SCORING.dropPoints + Math.round(state.timeLeft) * 2;
        state.finished = true;
        state.message = 'Crate away — right into the village circle!';
      } else {
        state.failed = true;
        state.failReason = 'The crate fell outside the drop conditions. Low, slow and over the circle — all three at once.';
      }
    }
  }

  if (state.mission.kind === 'rings' && state.nextRing >= state.rings.length) {
    state.score += Math.round(state.timeLeft) * SCORING.secondBonus;
    state.finished = true;
  }

  if (state.mission.kind === 'landing') {
    if (plane.landed) {
      const centreBonus = Math.max(0, Math.round((WORLD.runwayHalfWidth - Math.abs(plane.x)) * SCORING.landingCentrePerMetre));
      state.score += SCORING.landingBase + centreBonus;
      state.finished = true;
      state.message = 'Touchdown! The strip crew waves you in.';
    }
  }
  return state;
}
