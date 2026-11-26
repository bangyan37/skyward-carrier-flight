// The renderer: a pseudo-3D chase view drawn with plain canvas paths. The
// world is projected from behind and above the seaplane, then the cockpit
// instruments and the HUD are laid over it — what the screenshots show is
// exactly what the pilot sees, because both come from this one function.

import { WORLD } from './config.js';
import { DROP_ZONE } from './world.js';

const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

function project(plane, x, y, z, width, height) {
  const dx = x - plane.x;
  const dz = z - plane.z;
  const sin = Math.sin(-plane.heading);
  const cos = Math.cos(-plane.heading);
  const camX = dx * cos - dz * sin;
  const camZ = dx * sin + dz * cos;
  if (camZ < 8) return null;
  const horizon = height * 0.46 + plane.pitch * height * 0.34;
  const scale = (height * 1.05) / camZ;
  return {
    x: width / 2 + (camX * scale) + plane.bank * camZ * 0.012,
    y: horizon - (y - plane.altitude) * scale,
    scale,
    camZ,
  };
}

function skyColours(weather) {
  if (weather === 'storm') return ['#31445c', '#5d748c', '#8aa0b2'];
  if (weather === 'dusk') return ['#2c3a63', '#b45a7a', '#f2a65a'];
  if (weather === 'breeze') return ['#2f7fc4', '#79b8e6', '#d8f1ff'];
  return ['#1f6fc2', '#6fb6ec', '#dff4ff'];
}

export function drawScene(ctx, width, height, view) {
  const { plane, world, state, screen } = view;
  const weather = state ? state.mission.weather : 'clear';
  drawSky(ctx, width, height, weather, plane);
  drawSeaAndIslands(ctx, width, height, view);
  drawClouds(ctx, width, height, view);
  if (weather === 'storm') drawRain(ctx, width, height, plane);
  drawDropZone(ctx, width, height, view);
  drawRunway(ctx, width, height, view);
  drawRings(ctx, width, height, view);
  drawFuelDrums(ctx, width, height, view);
  drawSeaplane(ctx, width, height, view);
  drawCockpit(ctx, width, height, view);
  drawHud(ctx, width, height, view);
  if (screen === 'title') drawTitle(ctx, width, height, view);
  if (screen === 'paused') drawCentredPanel(ctx, width, height, 'PAUSED', 'Press P to resume · R restarts the sortie');
  if (screen === 'sortie-complete') drawEndPanel(ctx, width, height, view, true);
  if (screen === 'crashed') drawEndPanel(ctx, width, height, view, false);
  if (screen === 'campaign-complete') drawCampaignPanel(ctx, width, height, view);
}

function drawSky(ctx, width, height, weather, plane) {
  const colours = skyColours(weather);
  const gradient = ctx.createLinearGradient(0, 0, 0, height * 0.62);
  gradient.addColorStop(0, colours[0]);
  gradient.addColorStop(0.65, colours[1]);
  gradient.addColorStop(1, colours[2]);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  // Sun, low and warm, always a little left of the course.
  const sunX = width * 0.30 - plane.heading * 60;
  const sunY = height * (weather === 'dusk' ? 0.34 : 0.18);
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 130);
  glow.addColorStop(0, 'rgba(255,244,190,0.95)');
  glow.addColorStop(0.25, 'rgba(255,214,120,0.55)');
  glow.addColorStop(1, 'rgba(255,214,120,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath(); ctx.arc(sunX, sunY, 24, 0, Math.PI * 2); ctx.fill();
}

function drawSeaAndIslands(ctx, width, height, view) {
  const { plane, world } = view;
  const horizon = height * 0.46 + plane.pitch * height * 0.34;
  ctx.fillStyle = view.state && view.state.mission.weather === 'storm' ? '#20506e' : '#17719e';
  ctx.fillRect(0, horizon, width, height - horizon);
  // Sun glitter on the water.
  ctx.fillStyle = 'rgba(255,240,170,0.20)';
  for (let i = 0; i < 7; i++) {
    const y = horizon + 14 + i * ((height - horizon) / 7);
    ctx.fillRect(width * 0.22, y, width * 0.17 * (1 - i * 0.08), 3);
  }
  // Island silhouettes, far to near, as filled ridge lines.
  const sorted = [...world.islands].sort((a, b) => (b.z - plane.z) - (a.z - plane.z));
  for (const island of sorted) {
    const base = project(plane, island.x, 0, island.z, width, height);
    if (!base || base.camZ > 15000) continue;
    const left = project(plane, island.x - island.radiusX, 0, island.z, width, height);
    const right = project(plane, island.x + island.radiusX, 0, island.z, width, height);
    const peak = project(plane, island.x, island.peak + 14, island.z, width, height);
    if (!left || !right || !peak) continue;
    ctx.fillStyle = base.camZ > 8000 ? '#4d8a68' : '#2f7a4e';
    // Sample the island's own height function across its width so the ridge
    // the pilot sees is the ridge the ground collision uses.
    ctx.beginPath();
    ctx.moveTo(left.x, left.y);
    for (let step = 0; step <= 14; step++) {
      const wx = island.x - island.radiusX + (step / 14) * island.radiusX * 2;
      const wy = view.world.groundHeight(wx, island.z);
      const sample = project(plane, wx, wy, island.z, width, height);
      if (sample) ctx.lineTo(sample.x, sample.y);
    }
    ctx.lineTo(right.x, right.y);
    ctx.closePath(); ctx.fill();
    // A sunlit front slope so the island reads as land, not a line.
    ctx.fillStyle = base.camZ > 8000 ? 'rgba(90,160,105,0.55)' : 'rgba(64,150,90,0.65)';
    ctx.beginPath();
    ctx.moveTo(left.x, left.y);
    for (let step = 0; step <= 14; step++) {
      const wx = island.x - island.radiusX + (step / 14) * island.radiusX * 2;
      const wy = view.world.groundHeight(wx, island.z + island.radiusZ * 0.35) * 0.7;
      const sample = project(plane, wx, wy, island.z + island.radiusZ * 0.35, width, height);
      if (sample) ctx.lineTo(sample.x, sample.y);
    }
    ctx.lineTo(right.x, right.y + Math.max(4, base.scale * 26));
    ctx.lineTo(left.x, left.y + Math.max(4, base.scale * 26));
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(244,222,160,0.9)';
    ctx.beginPath();
    ctx.moveTo(left.x, left.y); ctx.lineTo(right.x, right.y); ctx.lineTo(right.x, right.y + Math.max(3, base.scale * 8)); ctx.lineTo(left.x, left.y + Math.max(3, base.scale * 8)); ctx.closePath(); ctx.fill();
    if (base.camZ < 9000) {
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = `bold ${clamp(base.scale * 26, 10, 22)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(island.name.toUpperCase(), peak.x, peak.y - 8);
    }
  }
  // Palm trees on near shores.
  ctx.strokeStyle = '#1d5c36';
  ctx.fillStyle = '#2e9e57';
  for (const tree of world.trees) {
    const p = project(plane, tree.x, world.groundHeight(tree.x, tree.z), tree.z, width, height);
    if (!p || p.camZ > 4200) continue;
    const size = clamp(p.scale * tree.h, 3, 30);
    ctx.lineWidth = Math.max(1, size * 0.12);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - size); ctx.stroke();
    ctx.beginPath(); ctx.arc(p.x, p.y - size, size * 0.55, 0, Math.PI * 2); ctx.fill();
  }
  // White lighthouse on Lighthouse Rock.
  const rock = world.islands[4];
  const lp = project(plane, rock.x + 260, rock.peak + 70, rock.z, width, height);
  if (lp && lp.camZ < 12000) {
    const s = clamp(lp.scale * 30, 4, 34);
    ctx.fillStyle = '#f4f4f4'; ctx.fillRect(lp.x - s * 0.22, lp.y - s * 2.2, s * 0.44, s * 2.2);
    ctx.fillStyle = '#d64545'; ctx.fillRect(lp.x - s * 0.22, lp.y - s * 1.7, s * 0.44, s * 0.4);
    ctx.fillStyle = '#ffe98a'; ctx.beginPath(); ctx.arc(lp.x, lp.y - s * 2.35, s * 0.28, 0, Math.PI * 2); ctx.fill();
  }
}

function drawClouds(ctx, width, height, view) {
  const { plane, world } = view;
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  for (const cloud of world.clouds) {
    const p = project(plane, cloud.x + (plane.z * 0.01 * cloud.drift) % 300, cloud.y, cloud.z, width, height);
    if (!p || p.camZ > 11000) continue;
    const s = clamp(p.scale * cloud.size, 8, 130);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, s, s * 0.32, 0, 0, Math.PI * 2);
    ctx.ellipse(p.x - s * 0.5, p.y + s * 0.08, s * 0.6, s * 0.24, 0, 0, Math.PI * 2);
    ctx.ellipse(p.x + s * 0.5, p.y + s * 0.06, s * 0.62, s * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRain(ctx, width, height, plane) {
  ctx.strokeStyle = 'rgba(210,230,245,0.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 70; i++) {
    const x = ((i * 173 + Math.floor(plane.z)) % width);
    const y = ((i * 97 + Math.floor(plane.z * 2)) % height);
    ctx.moveTo(x, y); ctx.lineTo(x - 7, y + 22);
  }
  ctx.stroke();
}

function drawRings(ctx, width, height, view) {
  const { plane, state } = view;
  if (!state) return;
  state.rings.forEach((ring, index) => {
    const p = project(plane, ring.x, ring.y, ring.z, width, height);
    if (!p || p.camZ > 12000) return;
    const radius = ring.radius * p.scale;
    const isNext = index === state.nextRing;
    ctx.lineWidth = clamp(radius * 0.13, 2, 15);
    ctx.strokeStyle = ring.passed ? '#39d97e' : ring.missed ? 'rgba(200,70,60,0.55)' : isNext ? '#ffd23e' : 'rgba(255,210,62,0.55)';
    ctx.beginPath(); ctx.arc(p.x, p.y, radius, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = Math.max(1, radius * 0.03);
    ctx.beginPath(); ctx.arc(p.x, p.y, radius * 0.82, 0, Math.PI * 2); ctx.stroke();
    if (isNext) {
      ctx.fillStyle = '#ffd23e';
      ctx.font = `bold ${clamp(radius * 0.34, 12, 30)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('NEXT RING ' + Math.round(p.camZ) + ' m', p.x, p.y - radius - 12);
    }
  });
}

function drawFuelDrums(ctx, width, height, view) {
  const { plane, pickups } = view;
  if (!pickups) return;
  for (const drum of pickups) {
    if (drum.taken) continue;
    const p = project(plane, drum.x, drum.y, drum.z, width, height);
    if (!p || p.camZ > 9000) continue;
    const radius = drum.radius * p.scale * 0.55;
    ctx.lineWidth = clamp(radius * 0.16, 2, 10);
    ctx.strokeStyle = '#39d97e';
    ctx.beginPath(); ctx.arc(p.x, p.y, radius, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#39d97e';
    ctx.font = `bold ${clamp(radius * 0.5, 11, 24)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('FUEL +35', p.x, p.y + 5);
  }
}

function drawDropZone(ctx, width, height, view) {
  const { plane, state } = view;
  if (!state || state.mission.kind !== 'drop') return;
  const p = project(plane, DROP_ZONE.x, 26, DROP_ZONE.z, width, height);
  if (!p) return;
  const radius = DROP_ZONE.radius * p.scale;
  ctx.strokeStyle = '#ff8a3e';
  ctx.lineWidth = clamp(radius * 0.06, 2, 9);
  ctx.beginPath(); ctx.ellipse(p.x, p.y, radius, radius * 0.30, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffb37a';
  ctx.font = `bold ${clamp(radius * 0.16, 12, 24)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('KITE VILLAGE · DROP ZONE', p.x, p.y - radius * 0.4);
  // Village huts inside the circle.
  ctx.fillStyle = '#8a5a33';
  for (let i = -1; i <= 1; i++) {
    const hut = project(plane, DROP_ZONE.x + i * 120, 22, DROP_ZONE.z + (i % 2) * 90, width, height);
    if (hut) ctx.fillRect(hut.x - 9, hut.y - 12, 18, 12);
  }
}

function drawRunway(ctx, width, height, view) {
  const { plane } = view;
  const corners = [
    project(plane, -WORLD.runwayHalfWidth, 13, WORLD.runwayZ, width, height),
    project(plane, WORLD.runwayHalfWidth, 13, WORLD.runwayZ, width, height),
    project(plane, WORLD.runwayHalfWidth, 13, WORLD.runwayZ + WORLD.runwayLength, width, height),
    project(plane, -WORLD.runwayHalfWidth, 13, WORLD.runwayZ + WORLD.runwayLength, width, height),
  ];
  if (corners.some((c) => !c)) return;
  ctx.fillStyle = '#565d63';
  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.setLineDash([18, 14]);
  ctx.beginPath();
  const midNear = project(plane, 0, 13, WORLD.runwayZ + 30, width, height);
  const midFar = project(plane, 0, 13, WORLD.runwayZ + WORLD.runwayLength - 30, width, height);
  if (midNear && midFar) { ctx.moveTo(midNear.x, midNear.y); ctx.lineTo(midFar.x, midFar.y); }
  ctx.stroke();
  ctx.setLineDash([]);
  const label = project(plane, 0, 16, WORLD.runwayZ + 120, width, height);
  if (label && label.camZ < 9000) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${clamp(label.scale * 60, 13, 34)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('TERN ISLAND · RUNWAY 09', label.x, label.y);
  }
  // Approach lights.
  ctx.fillStyle = '#ffe066';
  for (let i = 0; i < 6; i++) {
    const light = project(plane, -WORLD.runwayHalfWidth - 18, 14, WORLD.runwayZ - i * 70, width, height);
    if (light) { ctx.beginPath(); ctx.arc(light.x, light.y, clamp(light.scale * 9, 2, 7), 0, Math.PI * 2); ctx.fill(); }
  }
}

// The seaplane from behind: fuselage, high wing, twin floats, a spinning prop
// arc and a bank that visibly rolls the whole airframe.
function drawSeaplane(ctx, width, height, view) {
  const { plane } = view;
  const cx = width / 2 + plane.bank * width * 0.05;
  const cy = height * 0.585 + Math.sin(plane.z * 0.05) * 2;
  const s = height / 680;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.bank * 0.55);
  ctx.scale(s, s);
  // Wing shadow and wing.
  ctx.fillStyle = '#d94f30';
  ctx.beginPath();
  ctx.moveTo(-168, -52); ctx.lineTo(168, -52); ctx.lineTo(146, -26); ctx.lineTo(-146, -26); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f26722';
  ctx.beginPath();
  ctx.moveTo(-168, -58); ctx.lineTo(168, -58); ctx.lineTo(146, -32); ctx.lineTo(-146, -32); ctx.closePath(); ctx.fill();
  // Tailplane.
  ctx.fillStyle = '#d94f30';
  ctx.beginPath();
  ctx.moveTo(-74, 62); ctx.lineTo(74, 62); ctx.lineTo(60, 80); ctx.lineTo(-60, 80); ctx.closePath(); ctx.fill();
  // Fuselage.
  const body = ctx.createLinearGradient(-40, 0, 40, 0);
  body.addColorStop(0, '#c93b22'); body.addColorStop(0.5, '#ff7a45'); body.addColorStop(1, '#c93b22');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-34, -66); ctx.lineTo(34, -66); ctx.lineTo(27, 78); ctx.quadraticCurveTo(0, 96, -27, 78); ctx.closePath(); ctx.fill();
  // Cockpit glass with two helmeted crew.
  ctx.fillStyle = '#bfe9ff';
  ctx.beginPath(); ctx.ellipse(0, -38, 24, 20, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#243447';
  ctx.beginPath(); ctx.arc(-9, -40, 7, 0, Math.PI * 2); ctx.arc(10, -40, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath(); ctx.arc(-9, -45, 7.5, Math.PI, Math.PI * 2); ctx.arc(10, -45, 7.5, Math.PI, Math.PI * 2); ctx.fill();
  // Tail fin and rescue cross.
  ctx.fillStyle = '#f26722';
  ctx.beginPath(); ctx.moveTo(-6, 58); ctx.lineTo(6, 58); ctx.lineTo(4, 18); ctx.lineTo(-4, 18); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-11, 30, 22, 7); ctx.fillRect(-3.5, 22, 7, 22);
  // Twin floats on struts.
  ctx.strokeStyle = '#5b6670'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-52, 40); ctx.lineTo(-64, 92); ctx.moveTo(52, 40); ctx.lineTo(64, 92); ctx.stroke();
  ctx.fillStyle = '#e8edf0';
  ctx.beginPath();
  ctx.ellipse(-70, 100, 34, 10, 0, 0, Math.PI * 2);
  ctx.ellipse(70, 100, 34, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  // Prop blur above the nose line of the pusher engine.
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, -74, 44, 7, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  if (plane.stalled) {
    ctx.fillStyle = '#ff5147';
    ctx.font = `bold ${Math.round(height * 0.032)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('⚠ STALL — NOSE DOWN, ADD SPEED', width / 2, height * 0.30);
  }
}

// The cockpit panel: six lit instruments along the bottom of the screen.
function drawCockpit(ctx, width, height, view) {
  const { plane } = view;
  const panelH = height * 0.205;
  const top = height - panelH;
  ctx.fillStyle = 'rgba(16,24,32,0.92)';
  ctx.fillRect(0, top, width, panelH);
  ctx.fillStyle = '#2c3e4e';
  ctx.fillRect(0, top, width, 5);
  const cy = top + panelH * 0.55;
  const r = panelH * 0.36;
  drawHorizonDial(ctx, width * 0.16, cy, r, plane);
  drawGauge(ctx, width * 0.335, cy, r, 'AIRSPEED', plane.speed * 1.94, 0, 290, 'kt', plane.speed < 24 ? '#ff5147' : '#7dff9a');
  drawGauge(ctx, width * 0.50, cy, r, 'ALTITUDE', plane.altitude * 3.28, 0, 6200, 'ft', '#7dff9a');
  drawGauge(ctx, width * 0.665, cy, r, 'VERT SPEED', plane.verticalSpeed * 196, -2000, 2000, 'fpm', plane.verticalSpeed < -8 ? '#ffb84d' : '#7dff9a');
  drawFuelAndThrottle(ctx, width * 0.80, top, panelH, plane);
  drawCompassDial(ctx, width * 0.925, cy, r * 0.92, plane);
}

function dialFace(ctx, x, y, r, label) {
  ctx.fillStyle = '#0d151d';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8fb6cc'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#9fc6da';
  ctx.font = `bold ${Math.max(9, r * 0.20)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + r + 13 > y ? y - r * 0.98 + 11 : y);
}

function drawHorizonDial(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.bank * 0.8);
  const shift = clamp(plane.pitch * r * 2.2, -r, r);
  ctx.fillStyle = '#3f9be0'; ctx.fillRect(-r, -r + shift, r * 2, r * 2);
  ctx.fillStyle = '#8a5a33'; ctx.fillRect(-r, shift, r * 2, r * 2);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r, shift); ctx.lineTo(r, shift); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x - r * 0.15, y); ctx.lineTo(x, y + r * 0.16); ctx.lineTo(x + r * 0.15, y); ctx.lineTo(x + r * 0.55, y); ctx.stroke();
  ctx.fillStyle = '#9fc6da'; ctx.font = `bold ${Math.max(9, r * 0.2)}px sans-serif`; ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', x, y + r + 14);
}

function drawGauge(ctx, x, y, r, label, value, min, max, unit, colour) {
  dialFace(ctx, x, y, r, '');
  const angle = Math.PI * 0.75 + (clamp(value, min, max) - min) / (max - min) * Math.PI * 1.5;
  ctx.strokeStyle = '#e8f4fa'; ctx.lineWidth = 2;
  for (let i = 0; i <= 6; i++) {
    const a = Math.PI * 0.75 + (i / 6) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
    ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
    ctx.stroke();
  }
  ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(angle) * r * 0.74, y + Math.sin(angle) * r * 0.74); ctx.stroke();
  ctx.fillStyle = colour;
  ctx.font = `bold ${Math.max(11, r * 0.30)}px sans-serif`; ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(value)), x, y + r * 0.52);
  ctx.fillStyle = '#9fc6da';
  ctx.font = `bold ${Math.max(8, r * 0.17)}px sans-serif`;
  ctx.fillText(label + ' ' + unit, x, y + r + 14);
}

function drawFuelAndThrottle(ctx, x, top, panelH, plane) {
  const barW = 120;
  ctx.fillStyle = '#9fc6da'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('FUEL', x - barW / 2, top + panelH * 0.30);
  ctx.fillStyle = '#26343f'; ctx.fillRect(x - barW / 2, top + panelH * 0.36, barW, 14);
  ctx.fillStyle = plane.fuel < 25 ? '#ff5147' : '#39d97e';
  ctx.fillRect(x - barW / 2, top + panelH * 0.36, barW * (plane.fuel / 100), 14);
  ctx.fillStyle = '#9fc6da';
  ctx.fillText('THROTTLE', x - barW / 2, top + panelH * 0.62);
  ctx.fillStyle = '#26343f'; ctx.fillRect(x - barW / 2, top + panelH * 0.68, barW, 14);
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(x - barW / 2, top + panelH * 0.68, barW * plane.throttle, 14);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 15px sans-serif';
  ctx.fillText(Math.round(plane.fuel) + '%', x + barW / 2 + 8, top + panelH * 0.36 + 13);
}

function drawCompassDial(ctx, x, y, r, plane) {
  dialFace(ctx, x, y, r, '');
  const degrees = ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
  ctx.fillStyle = '#ffffff'; ctx.font = `bold ${Math.max(11, r * 0.3)}px sans-serif`; ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(degrees)).padStart(3, '0') + '°', x, y + r * 0.18);
  ctx.fillStyle = '#9fc6da'; ctx.font = `bold ${Math.max(8, r * 0.17)}px sans-serif`;
  ctx.fillText('HEADING', x, y + r + 14);
  ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x, y - r * 0.92); ctx.lineTo(x - 5, y - r * 0.62); ctx.lineTo(x + 5, y - r * 0.62); ctx.closePath(); ctx.stroke();
}

// Top HUD: mission brief, score, timer, the big readouts and the course map.
function drawHud(ctx, width, height, view) {
  const { plane, state, campaign } = view;
  ctx.fillStyle = 'rgba(10,20,30,0.66)';
  ctx.fillRect(14, 12, width * 0.46, 86);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 17px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(state ? state.mission.name : 'SKYWARD CARRIER', 26, 36);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '13.5px sans-serif';
  const brief = state ? state.message : '';
  // Word-wrap the message into two lines so no word is ever cut in half.
  const words = brief.split(' ');
  const lines = [''];
  for (const word of words) {
    const current = lines[lines.length - 1];
    if ((current + ' ' + word).trim().length > 84 && lines.length < 2) lines.push(word);
    else lines[lines.length - 1] = (current + ' ' + word).trim();
  }
  ctx.fillText(lines[0] || '', 26, 58);
  ctx.fillText(lines[1] || '', 26, 76);
  // Readout chips on the right.
  const chips = [
    ['ALT', Math.round(plane.altitude) + ' m'],
    ['SPD', Math.round(plane.speed * 1.94) + ' kt'],
    ['HDG', String(Math.round(((plane.heading * 180 / Math.PI) % 360 + 360) % 360)).padStart(3, '0') + '°'],
    ['SCORE', String(campaign ? campaign.totalScore + (state ? state.score : 0) : 0)],
    ['TIME', state ? Math.max(0, Math.ceil(state.timeLeft)) + ' s' : '—'],
    ['RINGS', state ? state.ringsFlown + '/' + state.rings.length : '—'],
  ];
  chips.forEach(([label, value], i) => {
    const x = width - 118 - (chips.length - 1 - i) * 0; // stacked in one column
    const cx = width - 128;
    const cy = 12 + i * 0;
    void x; void cy;
    const boxY = 12 + i * 35;
    ctx.fillStyle = 'rgba(10,20,30,0.66)';
    ctx.fillRect(cx, boxY, 114, 30);
    ctx.fillStyle = '#9fc6da'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(label, cx + 8, boxY + 19);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(value, cx + 106, boxY + 20);
  });
  drawCourseMap(ctx, width, height, view);
}

function drawCourseMap(ctx, width, height, view) {
  const { plane, world, state } = view;
  const mapW = 118;
  const mapH = 168;
  const x = width - mapW - 14;
  const y = height * 0.30;
  ctx.fillStyle = 'rgba(8,26,40,0.72)';
  ctx.fillRect(x, y, mapW, mapH);
  ctx.strokeStyle = '#8fb6cc'; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, mapW, mapH);
  ctx.fillStyle = '#bfe9ff'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('COURSE MAP', x + 7, y + 14);
  const toMap = (wx, wz) => [x + mapW / 2 + (wx / WORLD.width) * mapW * 0.9, y + mapH - 12 - (wz / WORLD.length) * (mapH - 30)];
  ctx.fillStyle = '#2f7a4e';
  for (const island of world.islands) {
    const [ix, iy] = toMap(island.x, island.z);
    ctx.beginPath(); ctx.ellipse(ix, iy, 7, 11, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (state) {
    ctx.fillStyle = '#ffd23e';
    for (const ring of state.rings) {
      const [rx, ry] = toMap(ring.x, ring.z);
      ctx.fillRect(rx - 2, ry - 2, 4, 4);
    }
  }
  const [px, py] = toMap(plane.x, plane.z);
  ctx.fillStyle = '#ff5147';
  ctx.beginPath(); ctx.arc(px, py, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.stroke();
}

function drawTitle(ctx, width, height, view) {
  ctx.fillStyle = 'rgba(6,18,30,0.55)';
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = `bold ${Math.round(height * 0.085)}px sans-serif`;
  ctx.fillText('SKYWARD CARRIER', width / 2, height * 0.26);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.round(height * 0.030)}px sans-serif`;
  ctx.fillText('ARCHIPELAGO AIR RESCUE — a four-sortie flight campaign', width / 2, height * 0.315);
  ctx.font = `${Math.round(height * 0.024)}px sans-serif`;
  ctx.fillText('Thread the golden rings · Drop medicine at Kite Village · Ride out the storm · Land on Tern Island', width / 2, height * 0.365);
  ctx.fillStyle = 'rgba(10,24,38,0.85)';
  const boxW = Math.min(620, width * 0.8);
  ctx.fillRect(width / 2 - boxW / 2, height * 0.41, boxW, 148);
  ctx.fillStyle = '#bfe9ff';
  ctx.font = '15.5px sans-serif';
  view.controls.forEach((line, i) => ctx.fillText(line, width / 2, height * 0.41 + 30 + i * 24));
  ctx.fillStyle = '#39d97e';
  ctx.font = `bold ${Math.round(height * 0.03)}px sans-serif`;
  ctx.fillText('Press ENTER or click to take off', width / 2, height * 0.68);
}

function drawCentredPanel(ctx, width, height, title, line) {
  ctx.fillStyle = 'rgba(6,18,30,0.62)';
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.round(height * 0.06)}px sans-serif`;
  ctx.fillText(title, width / 2, height * 0.46);
  ctx.font = `${Math.round(height * 0.024)}px sans-serif`;
  ctx.fillText(line, width / 2, height * 0.53);
}

function drawEndPanel(ctx, width, height, view, success) {
  const { state, plane } = view;
  ctx.fillStyle = 'rgba(6,18,30,0.60)';
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.fillStyle = success ? '#39d97e' : '#ff5147';
  ctx.font = `bold ${Math.round(height * 0.055)}px sans-serif`;
  ctx.fillText(success ? 'SORTIE COMPLETE' : 'SORTIE FAILED', width / 2, height * 0.36);
  ctx.fillStyle = '#ffffff';
  ctx.font = `${Math.round(height * 0.026)}px sans-serif`;
  const line = success ? state.message : (plane.crashed && plane.crashReason) || state.failReason || state.message;
  ctx.fillText(line.slice(0, 96), width / 2, height * 0.43);
  ctx.font = `${Math.round(height * 0.024)}px sans-serif`;
  ctx.fillText(`Rings ${state.ringsFlown}/${state.rings.length} · Perfect centres ${state.perfectRings} · Fuel drums ${state.pickups} · Sortie score ${state.score}`, width / 2, height * 0.49);
  ctx.fillStyle = '#ffd23e';
  ctx.font = `bold ${Math.round(height * 0.026)}px sans-serif`;
  ctx.fillText(success ? 'Press ENTER for the next sortie' : 'Press R to fly this sortie again · ENTER to retry', width / 2, height * 0.56);
}

function drawCampaignPanel(ctx, width, height, view) {
  const { campaign } = view;
  ctx.fillStyle = 'rgba(6,18,30,0.66)';
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = `bold ${Math.round(height * 0.06)}px sans-serif`;
  ctx.fillText('CAMPAIGN COMPLETE', width / 2, height * 0.34);
  ctx.fillStyle = '#ffffff';
  ctx.font = `${Math.round(height * 0.028)}px sans-serif`;
  ctx.fillText('The archipelago is supplied, the storm is charted, and the Carrier is home on the strip.', width / 2, height * 0.42);
  ctx.fillText(`Final score ${campaign.totalScore} · Rings flown ${campaign.rings} · Perfect centres ${campaign.perfect}`, width / 2, height * 0.48);
  ctx.fillStyle = '#39d97e';
  ctx.font = `bold ${Math.round(height * 0.026)}px sans-serif`;
  ctx.fillText('Press ENTER to fly the campaign again', width / 2, height * 0.56);
}
