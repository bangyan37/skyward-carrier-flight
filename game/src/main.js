// Skyward Carrier — the game loop and the campaign. Four sorties over one
// seeded archipelago: rings, a rescue drop, a storm patrol and a runway
// landing, with fuel and time turning every sortie into decisions.

import { MISSIONS, CONTROLS_TEXT, WORLD } from './config.js';
import { buildWorld, buildRings, FUEL_PICKUPS } from './world.js';
import { createAircraft, stepAircraft } from './aircraft.js';
import { createMissionState, stepMission } from './missions.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { drawScene } from './render.js';
import { readShotRequest, applyShotScene } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const input = createInput(canvas);
const audio = createAudio();
const SEED = 20261126;

const world = buildWorld(SEED);
let pickups = freshPickups();
let plane = createAircraft();
let missionIndex = 0;
let state = startSortie(0);
let screen = 'title';
let campaign = freshCampaign();
let lastRingCount = 0;
let lastPickupCount = 0;
let shotMode = readShotRequest(window.location.search);

function freshPickups() {
  return FUEL_PICKUPS.map((drum) => ({ ...drum, taken: false }));
}

function freshCampaign() {
  return { totalScore: 0, rings: 0, perfect: 0, sortiesDone: 0 };
}

function startSortie(index) {
  missionIndex = index;
  plane = createAircraft();
  const mission = MISSIONS[index];
  plane.z = mission.startZ;
  plane.altitude = mission.startAltitude;
  pickups = freshPickups();
  const rings = buildRings(SEED + index * 977, mission.rings, mission.weather, mission.ringStart, mission.ringEnd);
  lastRingCount = 0;
  lastPickupCount = 0;
  return createMissionState(mission, rings);
}

function resize() {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * ratio);
  canvas.height = Math.floor(window.innerHeight * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}
window.addEventListener('resize', resize);
resize();

if (shotMode && !shotMode.title) {
  const sceneMission = MISSIONS[shotMode.missionIndex];
  state = startSortie(shotMode.missionIndex);
  applyShotScene(plane, shotMode);
  state.timeLeft = shotMode.time;
  // Rings behind the camera count as flown, so the lit NEXT RING is the one
  // framed ahead in the screenshot, exactly as in a real flight at that point.
  state.rings.forEach((ring) => {
    if (ring.z < plane.z) { ring.passed = true; ring.countedZ = true; state.nextRing++; state.ringsFlown++; }
  });
  campaign.totalScore = shotMode.missionIndex * 1450;
  screen = 'playing';
} else if (shotMode && shotMode.title) {
  screen = 'title';
}

let previousTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - previousTime) / 1000);
  previousTime = now;
  const intent = input.read();
  const width = window.innerWidth;
  const height = window.innerHeight;

  if (!shotMode) update(dt, intent);

  drawScene(ctx, width, height, { plane, world, state, screen, campaign, pickups, controls: CONTROLS_TEXT });
  requestAnimationFrame(frame);
}

function update(dt, intent) {
  if (screen === 'title' && intent.startPressed) {
    campaign = freshCampaign();
    state = startSortie(0);
    screen = 'playing';
    audio.startEngine();
    return;
  }
  if (screen === 'campaign-complete' && intent.startPressed) {
    campaign = freshCampaign();
    state = startSortie(0);
    screen = 'playing';
    return;
  }
  if (intent.pausePressed && (screen === 'playing' || screen === 'paused')) {
    screen = screen === 'playing' ? 'paused' : 'playing';
    return;
  }
  if (screen === 'sortie-complete' && intent.startPressed) {
    campaign.totalScore += state.score;
    campaign.rings += state.ringsFlown;
    campaign.perfect += state.perfectRings;
    campaign.sortiesDone++;
    if (missionIndex + 1 >= MISSIONS.length) screen = 'campaign-complete';
    else { state = startSortie(missionIndex + 1); screen = 'playing'; }
    return;
  }
  if ((screen === 'crashed' || screen === 'sortie-complete') && intent.restartPressed) {
    state = startSortie(missionIndex);
    screen = 'playing';
    return;
  }
  if (screen === 'crashed' && intent.startPressed) {
    state = startSortie(missionIndex);
    screen = 'playing';
    return;
  }
  if (screen !== 'playing') return;

  const wasDropped = state.crateDropped;
  stepAircraft(plane, intent, dt, state.mission.weather, world.groundHeight);
  stepMission(state, plane, intent, dt, pickups);
  audio.updateEngine(plane.throttle, plane.speed);
  if (state.ringsFlown > lastRingCount) { audio.ring(state.perfectRings > 0); lastRingCount = state.ringsFlown; }
  if (state.pickups > lastPickupCount) { audio.pickup(); lastPickupCount = state.pickups; }
  if (state.crateDropped && !wasDropped) audio.drop();

  if (plane.crashed) { screen = 'crashed'; audio.crash(); }
  else if (state.failed) { screen = 'crashed'; }
  else if (state.finished) { screen = 'sortie-complete'; audio.success(); }

  if (status) status.textContent = `${state.mission.name}. Altitude ${Math.round(plane.altitude)} metres, speed ${Math.round(plane.speed * 1.94)} knots, fuel ${Math.round(plane.fuel)} percent. ${state.message}`;
}

requestAnimationFrame(frame);
