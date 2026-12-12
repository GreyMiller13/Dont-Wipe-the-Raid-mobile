// DWR :: процедурные эффекты Снежного перевала в координатах боя.
"use strict";
window.DWR = window.DWR || {};

DWR.FrostPassMotion = (() => {
  const TAU = Math.PI * 2;
  const clamp = value => Math.max(0, Math.min(1, value));

  function drawCold(ctx, dps, width, height, time, reduce) {
    const strength = dps / (dps + 1.35);
    const mist = ctx.createLinearGradient(0, 0, 0, height * 0.63);
    mist.addColorStop(0, `rgba(91,170,210,${0.25 * strength})`);
    mist.addColorStop(0.65, `rgba(145,203,228,${0.13 * strength})`);
    mist.addColorStop(1, "#c2edff00");
    ctx.save();
    ctx.fillStyle = mist;
    ctx.fillRect(0, 0, width, height);
    ctx.lineCap = "round";
    ctx.strokeStyle = "#d8f6ff";
    const count = 9 + Math.round(32 * strength);
    const age = reduce ? 0 : time;
    for (let i = 0; i < count; i++) {
      const speed = 26 + 74 * strength + (i % 5) * 9;
      const x = width + 37 - (age * speed + i * 139.7) % (width + 74);
      const y = 16 + (age * (13 + i % 4) + i * 79.3) % (height * 0.76);
      const length = 2 + strength * 9 + i % 4;
      ctx.globalAlpha = (0.12 + (i % 6) * 0.056) * (0.35 + strength);
      ctx.lineWidth = i % 4 ? 1.4 : 2.4;
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x + length, y - length * 0.3); ctx.stroke();
    }
    ctx.restore();
  }

  function shard(ctx, x, y, width, height, angle, bright = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, -height); ctx.lineTo(width, height * 0.17);
    ctx.lineTo(-width * 0.27, height * 0.52); ctx.lineTo(-width, -height * 0.06);
    ctx.closePath();
    ctx.fillStyle = bright ? "#dcfaff" : "#71b9e2";
    ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, -height); ctx.lineTo(-width * 0.27, height * 0.52);
    ctx.lineWidth = 1.2; ctx.strokeStyle = "#f2fcff"; ctx.stroke();
    ctx.restore();
  }

  function drawFrostbite(ctx, unit, effect, floor, time, reduce) {
    const age = reduce ? 0 : time;
    const fade = clamp(effect.left / 0.22);
    const x = unit.x, y = floor - unit.h * 0.14;
    const glow = ctx.createRadialGradient(x, y, 4, x, y, unit.h * 0.32);
    glow.addColorStop(0, "#94dcff65"); glow.addColorStop(1, "#73addb00");
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.fillStyle = glow;
    ctx.fillRect(x - unit.h / 2, y - unit.h / 2, unit.h, unit.h);
    for (let i = 0; i < 7; i++) {
      const part = (age * 0.54 + i / 7) % 1;
      const side = i % 2 ? 1 : -1;
      ctx.globalAlpha = fade * Math.sin(part * Math.PI) * 0.85;
      shard(ctx, x + side * (19 + i % 3 * 9 + 12 * part), y - part * 54, 2.6, 4 + i % 4,
        side * (0.2 + i * 0.14), i % 2 === 0);
    }
    ctx.restore();
  }

  function boltOrigin(unit) {
    const height = unit.h;
    return { x: unit.x + unit.facing * height * 0.51, y: -height * 0.62 };
  }

  function drawBolt(ctx, x, y, angle, progress = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(0.35 + 0.65 * progress, 0.35 + 0.65 * progress);
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 25);
    glow.addColorStop(0, "#e4faff"); glow.addColorStop(0.4, "#71d9ffab"); glow.addColorStop(1, "#5ebcfa00");
    ctx.fillStyle = "#65caff68";
    ctx.beginPath(); ctx.moveTo(-44, 1); ctx.quadraticCurveTo(-11, -7, 2, -10);
    ctx.lineTo(13, 0); ctx.lineTo(2, 10); ctx.quadraticCurveTo(-11, 6, -44, 1); ctx.fill();
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 25, 0, TAU); ctx.fill();
    shard(ctx, 0, 0, 7, 10, Math.PI / 2, true);
    ctx.restore();
  }

  function drawVortex(ctx, vortex, floor, width, time, reduce) {
    const { x, origin, direction } = vortex;
    const age = reduce ? 0 : time * 8;
    const growth = clamp(Math.abs(x - origin) / 82);
    const fade = clamp(Math.abs((direction < 0 ? 0 : width) - x) / 72);
    const height = 115 + growth * 87;
    const baseWidth = vortex.radius ?? 36;
    ctx.save();
    ctx.translate(x, floor);
    ctx.scale(direction, 1);
    ctx.globalAlpha = (0.48 + 0.52 * growth) * fade;
    const opacity = ctx.globalAlpha;
    const wind = ctx.createLinearGradient(0, 4, 0, -height);
    wind.addColorStop(0, "#dbf7ffc5"); wind.addColorStop(0.45, "#8abdfa8e"); wind.addColorStop(1, "#9ba6ef16");
    ctx.fillStyle = wind;
    ctx.beginPath(); ctx.moveTo(-baseWidth, 0);
    ctx.bezierCurveTo(-baseWidth * 0.8, -height * 0.35, -72, -height * 0.56, -105, -height);
    ctx.quadraticCurveTo(-24, -height - 20, 72, -height * 0.93);
    ctx.bezierCurveTo(45, -height * 0.55, baseWidth * 0.72, -height * 0.28, baseWidth, 0);
    ctx.closePath(); ctx.fill();
    ctx.lineCap = "round";
    for (let i = 0; i < 10; i++) {
      const rise = (i / 10 + age * 0.09) % 1;
      const angle = age * 1.25 + i * 1.93;
      const radius = baseWidth + (74 - baseWidth) * rise;
      ctx.globalAlpha = opacity * (0.91 - rise * 0.56);
      ctx.strokeStyle = i % 2 ? "#d8f4ff" : "#8bbdf7";
      ctx.lineWidth = 2 + 3 * (1 - rise);
      ctx.beginPath(); ctx.ellipse(-16 * rise, -rise * height, radius, 6 + rise * 13, -0.07, angle, angle + 4.7); ctx.stroke();
      if (i % 2 === 0) shard(ctx, -16 * rise + Math.cos(angle) * radius,
        -rise * height + Math.sin(angle) * 12, 3, 5 + i % 3, angle, true);
    }
    ctx.restore();
  }

  function drawBreath(ctx, attack, floor, time, reduce) {
    const { originX, direction, targetY, reach, expand, active } = attack;
    const elapsed = attack.t - attack.windup;
    const spread = clamp(elapsed / expand);
    const length = reach * spread;
    const fade = clamp((active + 0.13 - elapsed) / 0.19);
    if (length <= 0 || !fade) return;
    const age = reduce ? 0 : time;
    ctx.save();
    ctx.translate(originX, floor + targetY);
    ctx.scale(direction, 1);
    const wind = ctx.createLinearGradient(0, 0, length, 0);
    wind.addColorStop(0, "#e8ffffed"); wind.addColorStop(0.35, "#98f8edc7"); wind.addColorStop(1, "#82c4ee25");
    ctx.globalAlpha = 0.76 * fade;
    ctx.fillStyle = wind;
    ctx.beginPath(); ctx.moveTo(0, -7);
    ctx.bezierCurveTo(length * 0.46, -15, length * 0.8, -52 * spread, length, -47 * spread);
    ctx.lineTo(length, 89 * spread);
    ctx.bezierCurveTo(length * 0.72, 81 * spread, length * 0.31, 31, 0, 8);
    ctx.closePath(); ctx.fill();
    ctx.globalAlpha = fade;
    ctx.lineCap = "round";
    for (let i = 0; i < 16; i++) {
      const phase = (age * 2.3 + i * 0.137) % 1;
      const fraction = Math.sin(i * 19.47);
      const dx = length * phase, dy = phase * spread * (23 + fraction * 62);
      ctx.strokeStyle = i % 3 ? "#d8fffa99" : "#ffffffbd";
      ctx.lineWidth = 1.5 + i % 3;
      ctx.beginPath(); ctx.moveTo(Math.max(0, dx - 27), dy * 0.76); ctx.lineTo(dx, dy); ctx.stroke();
      if (i % 3 === 0) shard(ctx, dx, dy, 3, 5, phase * TAU, true);
    }
    ctx.restore();
  }

  function drawSlamWave(ctx, wave, floor) {
    const { origin, direction, distance, range } = wave;
    const x = origin + direction * distance;
    ctx.save();
    ctx.translate(x, floor + 1);
    ctx.scale(direction, 1);
    ctx.globalAlpha = clamp((range - distance) / 40);
    const ice = ctx.createLinearGradient(0, 1, 0, -76);
    ice.addColorStop(0, "#dff6ff3d"); ice.addColorStop(0.63, "#88c7ecd0"); ice.addColorStop(1, "#f1ffffed");
    ctx.fillStyle = ice;
    ctx.strokeStyle = "#fddfcc";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-93, 4); ctx.lineTo(-59, -17); ctx.lineTo(-41, -14); ctx.lineTo(-24, -39);
    ctx.lineTo(-13, -29); ctx.lineTo(4, -73); ctx.lineTo(25, -14); ctx.lineTo(31, 4);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const phase = (distance / 73 + i * 0.33) % 1;
      shard(ctx, -6 - 68 * phase, -8 - Math.sin(phase * Math.PI) * (25 + i * 5), 3 + i % 3, 5 + i, -phase, i % 2 === 0);
    }
    ctx.restore();
  }

  function drawImpact(ctx, effect, floor, color) {
    const unit = effect.unit ?? effect.caster;
    const x = effect.x ?? unit?.x;
    if (!Number.isFinite(x)) return;
    const age = 1 - effect.t / effect.duration;
    const height = unit?.h ?? 180;
    const y = effect.type === "yetiSlam" ? floor : floor + (effect.y ?? -height * 0.58);
    ctx.save();
    ctx.globalAlpha = 1 - age;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    if (effect.type === "yetiRoar") {
      for (let i = 0; i < 3; i++) {
        const radius = 19 + 210 * Math.max(0, age - i * 0.17);
        ctx.beginPath(); ctx.ellipse(x, y, radius, radius * 0.44, 0, 0, TAU); ctx.stroke();
      }
    } else {
      const armor = effect.type === "armorShatter";
      for (let i = 0; i < (armor ? 17 : 10); i++) {
        const radius = 12 + age * ((armor ? 78 : 32) + i * 5);
        const angle = i * 2.399;
        const dx = Math.cos(angle) * radius;
        const dy = Math.sin(angle) * radius * (armor ? 0.56 : 0.47) + age * age * (armor ? 138 : 38);
        shard(ctx, x + dx, Math.min(floor - 3, y + dy), 3 + i % 4, 6 + i % 8, angle + age * 3, i % 3 === 0);
      }
    }
    ctx.restore();
  }

  return { drawCold, drawFrostbite, boltOrigin, drawBolt, drawVortex, drawBreath, drawSlamWave, drawImpact };
})();
