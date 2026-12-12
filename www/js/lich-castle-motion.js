// Спрайты и боевые сигналы врагов Замка Лича.
"use strict";
window.DWR = window.DWR || {};

DWR.LichCastleMotion = (() => {
  // Все атласы имеют общую точку опоры, в том числе кадры после разрушения и падения.
  const cell = { w: 384, h: 320, x: 192, y: 294, body: 238 };
  const aspect = { castleObelisk: 324 / 640, plagueZombie: 612 / 640, castleBanshee: 601 / 640, lichPriest: 519 / 640 };
  const TAU = Math.PI * 2;
  const has = kind => Object.hasOwn(aspect, kind);
  const file = kind => "../sprites/lich-castle/" + kind + ".webp";
  const width = unit => unit.h * aspect[unit.kind];
  const targetHalfWidth = unit => width(unit) / 2 + 10;
  // В верхней точке ритуала навершие посоха доходит до y=6 в ячейке с опорой y=294.
  const height = unit => unit.kind === "lichPriest" ? unit.h * (cell.y - 6) / cell.body : unit.h;
  const clamp = t => Math.max(0, Math.min(1, t));
  const ease = t => t * t * (3 - 2 * t);
  const charge = attack => attack ? clamp(attack.t / attack.windup) : 0;
  const facing = unit => unit.facing === 1 ? -1 : 1;

  const clips = {
    castleObelisk: ["idle", "summon", "death"],
    plagueZombie: ["idle", "walk", "attack", "aura", "burst", "death"],
    castleBanshee: ["idle", "walk", "attack", "scream", "teleport", "death"],
    lichPriest: ["idle", "walk", "attack", "raise", "reflect", "death"]
  };
  const files = kind => clips[kind].map(clip => kind + "-" + clip);
  const idlePeriods = { castleObelisk: 2.4, plagueZombie: 1.8, castleBanshee: 1.45, lichPriest: 1.9 };
  // Кадр контакта или выпуска совпадает с применением эффекта в симуляции.
  const releaseFrame = { castleObelisk: { summon: 3 }, plagueZombie: { attack: 2 },
    castleBanshee: { attack: 2, scream: 2, teleport: 2 }, lichPriest: { attack: 3, raise: 3, reflect: 3 } };
  const staffTips = {
    attack: [[240, 53], [276, 54], [146, 60], [46, 115], [62, 118], [243, 56]],
    raise: [[229, 58], [230, 55], [237, 67], [228, 29], [247, 66], [228, 64]],
    reflect: [[228, 58], [207, 61], [114, 85], [83, 68], [107, 71], [221, 55]]
  };
  const phaseFrame = (progress, count) => Math.min(count - 1, Math.floor(clamp(progress) * count));

  function attackClip(unit, attack) {
    if (attack.ritual) return unit.kind === "castleObelisk" ? "summon" : "raise";
    if (attack.guarding) return "reflect";
    if (attack.castleMove === "bansheeTeleport") return "teleport";
    if (attack.castleMove === "bansheeScream") return "scream";
    return "attack";
  }

  function castFrame(kind, clip, attack, count) {
    const release = releaseFrame[kind][clip];
    const after = attack.t - attack.windup;
    if (!attack.hit && after < -1e-9) {
      const windup = clip === "teleport" ? attack.windup * 0.8 : attack.windup;
      return phaseFrame(attack.t / windup, release);
    }
    const recovery = attack.recovery ?? DWR.CONFIG.battle.castReleaseFlash;
    const progress = clip === "teleport" ? (after - recovery * 0.5) / (recovery * 0.5) : after / recovery;
    return release + phaseFrame(progress, count - release);
  }

  function staffPoint(unit, attack) {
    const clip = attack ? attackClip(unit, attack) : "attack";
    const tips = staffTips[clip];
    const frame = attack ? castFrame(unit.kind, clip, attack, tips.length) : 0;
    const [x, y] = tips[frame];
    const scale = unit.h / cell.body;
    return { x: unit.x + (x - cell.x) * scale * facing(unit), y: (y - cell.y) * scale };
  }

  function actionFor(unit) {
    if (unit.pose === "dead") {
      // После вспышки сначала доигрываем разрыв тела, затем оседают его остатки.
      return unit.kind === "plagueZombie" && (unit.burstCharge != null || unit.poseT < 0.25) ? "burst" : "death";
    }
    if (unit.pose === "frozen") return "idle";
    if (unit.attack) return attackClip(unit, unit.attack);
    return unit.pose === "walk" && unit.kind !== "castleObelisk" ? "walk" : "idle";
  }

  function frameFor(unit, clip, count, time) {
    if (clip === "burst") {
      if (unit.burstCharge != null) return phaseFrame(unit.burstCharge, 2);
      return 2 + phaseFrame(unit.poseT / 0.25, count - 2);
    }
    if (clip === "death") {
      const progress = unit.kind === "plagueZombie" ? (unit.poseT - 0.25) / 0.75 : unit.poseT;
      return phaseFrame(progress, count);
    }
    if (clip === "walk") return unit.reduceMotion ? 0 : phaseFrame(unit.poseT, count);
    if (clip === "idle") {
      if (unit.reduceMotion || unit.pose === "frozen" || unit.immobilized) return 0;
      const phase = time / idlePeriods[unit.kind] + (unit.uid ?? 0) * 0.17;
      return phaseFrame(phase % 1, count);
    }
    return castFrame(unit.kind, clip, unit.attack, count);
  }

  function runeLight(ctx, x, y, radius, color, strength) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, color);
    light.addColorStop(1, "transparent");
    ctx.save();
    ctx.globalAlpha *= strength;
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    ctx.fillStyle = "#edffe3";
    ctx.beginPath();
    ctx.moveTo(x, y - radius * 0.24);
    ctx.lineTo(x + radius * 0.12, y);
    ctx.lineTo(x, y + radius * 0.24);
    ctx.lineTo(x - radius * 0.12, y);
    ctx.fill();
    ctx.restore();
  }

  function drawFrame(ctx, image, frame, scale) {
    ctx.drawImage(image, frame * cell.w, 0, cell.w, cell.h,
      -cell.x * scale, -cell.y * scale, cell.w * scale, cell.h * scale);
  }

  function draw(ctx, images, unit, time) {
    if (unit.despawned || unit.attack?.hidden) return;
    const clip = actionFor(unit);
    const atlas = images[unit.kind + "-" + clip];
    if (!atlas?.naturalWidth) return;
    const count = atlas.naturalWidth / cell.w;
    const frame = frameFor(unit, clip, count, time);
    const scale = unit.h / cell.body;
    ctx.save();
    ctx.translate(unit.x, unit.y);
    // У обелиска фиксированы и основание, и ориентация граней.
    ctx.scale(unit.kind === "castleObelisk" ? 1 : facing(unit), 1);
    ctx.imageSmoothingEnabled = true;
    if (unit.kind === "castleBanshee" && clip === "death" && unit.poseT > 0.8) {
      ctx.globalAlpha *= clamp((1 - unit.poseT) / 0.2);
    }
    drawFrame(ctx, atlas, frame, scale);
    ctx.restore();
  }

  function ellipse(ctx, x, y, rx, ry) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  }

  function groundRing(ctx, x, floor, radius, height, color, alpha, line = 2) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = line;
    ellipse(ctx, x, floor, radius, height);
    ctx.stroke();
  }

  function plagueGround(ctx, x, floor, radius, strength, warning) {
    ellipse(ctx, x, floor, radius, 19);
    ctx.globalAlpha = 0.16 + 0.21 * strength;
    ctx.fillStyle = warning ? "#b35b25" : "#375c16";
    ctx.fill();
    if (!warning) ctx.setLineDash([6, 8]);
    groundRing(ctx, x, floor, radius, 19, warning ? "#ffae6c" : "#b6d671", 0.54 + 0.30 * strength, warning ? 3 : 1.5);
    ctx.setLineDash([]);
    if (warning && strength > 0) {
      groundRing(ctx, x, floor, radius * strength, 19 * strength, "#ffe8a6", 0.25 + 0.22 * strength);
    }
  }

  function portal(ctx, x, floor, radius, alpha) {
    groundRing(ctx, x, floor, radius, 11, "#dcb6ff", alpha, 2.5);
    groundRing(ctx, x, floor, radius * 0.72, 7, "#b08add", alpha * 0.8, 1.25);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#dfcaff";
    ctx.beginPath();
    for (const sign of [-1, 1]) {
      ctx.moveTo(x + sign * radius, floor);
      ctx.quadraticCurveTo(x + sign * radius * 0.7, floor - 32, x + sign * radius * 0.48, floor - 48);
    }
    ctx.stroke();
  }

  function drawGround(ctx, enemy, floor, time, reduce) {
    const { x, h, def, deathBurst, attack } = enemy;
    floor += 3;
    ctx.save();
    if (deathBurst && def.deathBurst.id === "plagueBurst") {
      plagueGround(ctx, deathBurst.x, floor, def.deathBurst.radius, clamp(deathBurst.elapsed / def.deathBurst.windup), true);
    } else if (enemy.alive && def.plagueAura) {
      const pulse = reduce ? 0.35 : 0.35 + Math.sin(time * 4 + x * 0.009) * 0.13;
      plagueGround(ctx, x, floor, def.plagueAura.radius, pulse, false);
    } else if (enemy.alive && attack?.castleMove && !attack.hit) {
      const progress = charge(attack);
      if (attack.castleMove === "bansheeScream") {
        const { radius } = attack, { w } = DWR.CONFIG.canvas;
        const left = Math.max(0, x - radius), right = Math.min(w, x + radius);
        const wash = ctx.createLinearGradient(0, floor - 19, 0, floor + 15);
        wash.addColorStop(0, "transparent");
        wash.addColorStop(0.55, "#694278");
        wash.addColorStop(1, "transparent");
        ctx.globalAlpha = 0.21 + 0.37 * progress;
        ctx.fillStyle = wash;
        ctx.fillRect(left, floor - 19, right - left, 34);
        ctx.strokeStyle = "#dab4fb";
        ctx.lineWidth = 2;
        ctx.setLineDash([16, 8]);
        ctx.beginPath(); ctx.moveTo(left, floor); ctx.lineTo(right, floor); ctx.stroke();
        ctx.setLineDash([]);
        const y = floor - (def.lift ?? 0) - h * 0.82;
        runeLight(ctx, x + facing(enemy) * h * 0.16, y, 22 + 15 * progress, "#dfa5ff", 0.35 + 0.45 * progress);
        const radiusX = (0.25 + 0.26 * progress) * h;
        groundRing(ctx, x, y, radiusX, 15 + 18 * progress, "#edd5ff", 0.32 + 0.55 * progress);
      } else {
        portal(ctx, x, floor, 39 * (1 - 0.60 * progress), 0.33 + 0.55 * progress);
      }
    }
    ctx.restore();
  }

  function plagueParticles(ctx, x, floor, radius, progress, alpha, phase) {
    ctx.globalAlpha = alpha;
    for (let i = 0; i < 16; i++) {
      const offset = (i / 15 * 2 - 1) * radius * progress;
      const rise = (18 + i * 31 % 53 + Math.sin(phase + i) * 4) * progress * (1 - 0.45 * Math.abs(offset) / radius);
      ctx.fillStyle = i % 3 ? "#91b54c" : "#dae28a";
      ellipse(ctx, x + offset, floor - rise, 2 + i % 3, 1 + i % 3);
      ctx.fill();
    }
  }

  function drawFx(ctx, effect, floor, time, reduce) {
    const { type, x, radius, caster, unit } = effect;
    const progress = clamp(1 - effect.t / effect.duration);
    const faded = 1 - progress;
    const motion = reduce ? 0.8 : 0.18 + ease(progress) * 0.82;
    ctx.save();
    if (type === "plagueAura" || type === "plagueBurst") {
      const burst = type === "plagueBurst";
      groundRing(ctx, x, floor + 3, radius * (burst ? motion : 1), 19, burst ? "#ffdc8d" : "#b3cd64",
        faded * (burst ? 0.93 : 0.36), burst ? 4 : 2);
      plagueParticles(ctx, x, floor, radius, burst ? motion : 0.7, faded * (burst ? 0.86 : 0.32), reduce ? 0 : time * 7);
      const aura = DWR.Assets.img["plagueZombie-aura"];
      if (!burst && caster.alive && aura?.naturalWidth) {
        ctx.save();
        ctx.globalAlpha = faded;
        ctx.translate(caster.x, floor);
        ctx.scale(facing(caster), 1);
        const frame = phaseFrame(progress, aura.naturalWidth / cell.w);
        drawFrame(ctx, aura, frame, caster.h / cell.body);
        ctx.restore();
      }
    } else if (type === "bansheeScream") {
      const y = floor - (caster.def.lift ?? 0) - caster.h * 0.82;
      for (let i = 0; i < 3; i++) {
        const wave = clamp(motion - i * 0.14);
        if (wave === 0) continue;
        groundRing(ctx, x, y, radius * wave, 20 + 36 * wave, "#e4c2ff", faded * (0.62 - i * 0.13), 3);
      }
    } else if (type === "bansheeTeleport") {
      portal(ctx, effect.fromX, floor + 3, 38 * (1 - 0.65 * motion), 0.56 * faded);
      portal(ctx, x, floor + 3, 40 * motion, 0.88 * faded);
      runeLight(ctx, x, floor - unit.h * 0.46, 22 + 28 * motion, "#b594f0", faded * 0.46);
    } else if (type === "bansheeDrain") {
      const fromY = floor - unit.h * 0.61, toY = floor - caster.h * 0.73;
      const midX = (unit.x + caster.x) / 2, high = Math.min(fromY, toY) - 27;
      const color = { mana: "#b7d9ff", rage: "#ff9178", focus: "#ead588" }[effect.resource];
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = faded * 0.65;
      ctx.beginPath(); ctx.moveTo(unit.x, fromY); ctx.quadraticCurveTo(midX, high, caster.x, toY); ctx.stroke();
      const f = motion, inv = 1 - f;
      runeLight(ctx, unit.x + (caster.x - unit.x) * f, inv * inv * fromY + 2 * f * inv * high + f * f * toY,
        13, color, faded);
    }
    ctx.restore();
  }

  return { has, file, files, height, targetHalfWidth, draw, staffPoint, drawGround, drawFx };
})();
