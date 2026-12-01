// DWR :: ancient-magic-motion.js — спрайты и эффекты противников Древней магии.
"use strict";
window.DWR = window.DWR || {};

DWR.AncientMagicMotion = (function () {
  const BODY_W = 256, BODY_H = 208, BODY_X = 128, GROUND_Y = 196;
  const FX_W = 256, FX_H = 144;
  const SILVER_BODY_HEIGHT = 156;
  const MODELS = {
    dryad: { id: "dryad", motion: "walk", height: 120, halfWidth: 0.38, fallBounds: [42, 170], idle: [561, 1243, 1217] },
    bronzeSentinel: { id: "bronze-sentinel", motion: "walk", height: 155, halfWidth: 0.52, fallBounds: [41, 195], idle: [631, 1192, 1152] },
    silverSentinel: { id: "silver-sentinel", height: SILVER_BODY_HEIGHT, halfWidth: 0.34 },
    sealKeeper: { id: "seal-keeper", motion: "flight", height: 87, halfWidth: 0.52, idle: [617, 1146, 1056], anchorY: 161 }
  };
  function silverClip(name, columns, ms, w = BODY_W, h = BODY_H, x = BODY_X, y = GROUND_Y) {
    const id = "silver-sentinel-" + name + "-atlas";
    const duration = ms.reduce((total, hold) => total + hold, 0) / 1000;
    return { id, columns, ms, duration, w, h, x, y };
  }
  // Длительность кадров соответствует GIF. Луч возникает на кадрах 4–7, взрыв — на кадре 7.
  const SILVER_CLIPS = {
    idle: silverClip("idle", 3, [160, 160, 160, 160, 160, 160]),
    silverSentinelDash: silverClip("dash", 4, [110, 90, 60, 50, 50, 70, 90, 350]),
    silverSentinelSword: silverClip("sword", 4, [90, 100, 110, 50, 60, 80, 100, 300], 320, 256, 174, 222),
    silverSentinelBeam: silverClip("beam", 4, [120, 160, 220, 70, 140, 120, 100, 280]),
    silverSentinelDischarge: silverClip("discharge", 4, [90, 140, 210, 70, 110, 140, 370]),
    silverSentinelRepair: silverClip("repair", 3, [170, 170, 170, 170, 170, 170]),
    silverSentinelRestore: silverClip("restore", 4, [100, 110, 110, 80, 70, 90, 80, 320]),
    death: silverClip("death", 5, [100, 130, 130, 150, 160, 90, 60, 110, 150, 360])
  };
  const SILVER_DEATH_FX = silverClip("death-fx", 5, SILVER_CLIPS.death.ms, 384, 256, 192, 213);
  const SILVER_CHARGE_FX = silverClip("discharge-fx", 4, SILVER_CLIPS.silverSentinelDischarge.ms.slice(0, 6),
    320, 224, 160, 194);
  const SILVER_BEAM_FX = "silver-sentinel-beam-fx-atlas";
  const ATTACK_ROWS = { dryadVines: 1, sentinelBreath: 2, sealHeal: 1, sealBeam: 2 };
  const FX_ID = "ancient-magic-attack-fx-atlas";
  const SEAL_CENTER = [128, 113];
  const SEAL_SHARDS = [
    { at: [104, 92], shape: [[79, 64], [115, 64], [124, 93], [106, 107], [79, 102]] },
    { at: [128, 88], shape: [[115, 64], [148, 64], [153, 94], [137, 107], [124, 93]] },
    { at: [155, 99], shape: [[148, 64], [177, 64], [177, 115], [137, 107], [153, 94]] },
    { at: [99, 121], shape: [[79, 102], [106, 107], [124, 93], [137, 107], [119, 128], [98, 137], [79, 131]] },
    { at: [152, 125], shape: [[137, 107], [177, 115], [177, 132], [159, 145], [119, 128]] },
    { at: [115, 143], shape: [[79, 131], [98, 137], [119, 128], [132, 163], [79, 163]] },
    { at: [145, 146], shape: [[119, 128], [159, 145], [177, 132], [177, 163], [132, 163]] }
  ];
  // Порядок строк, точки привязки и длительности кадров совпадают с attack-atlases.json.
  const EFFECTS = Object.fromEntries([
    ["sporePod", 128, 72, [40, 40, 40, 40, 40, 40]],
    ["dryadSporeImpact", 128, 114, [70, 85, 100, 115, 135, 110]],
    ["dryadVines", 128, 122, [65, 80, 100, 155, 165, 150]],
    ["sentinelFist", 128, 72, [35, 40, 45, 45, 45, 50]],
    ["sentinelDischarge", 128, 100, [50, 60, 80, 105, 105, 100]],
    ["sentinelBreath", 240, 74, [55, 65, 95, 125, 115, 100]],
    ["sealEmpower", 128, 72, [65, 80, 100, 150, 140, 100]],
    ["sealHeal", 240, 72, [55, 85, 115, 145, 135, 100]],
    ["sealBeam", 240, 73, [45, 55, 80, 105, 95, 80]]
  ].map(([id, x, y, ms], row) => [id, { x, y, ms, row, duration: ms.reduce((sum, value) => sum + value, 0) / 1000 }]));

  const has = kind => Object.hasOwn(MODELS, kind);
  const file = id => "../sprites/ancient-magic/" + id + ".png";
  function files(kind) {
    if (kind === "silverSentinel") return [
      ...Object.values(SILVER_CLIPS).map(({ id }) => id), SILVER_DEATH_FX.id, SILVER_CHARGE_FX.id, SILVER_BEAM_FX
    ];
    const { id, motion } = MODELS[kind];
    const atlases = [id + "-idle", id + "-" + motion + "-atlas", id + "-attack-atlas", FX_ID];
    if (MODELS[kind].fallBounds) atlases.push(id + "-death-atlas");
    return atlases;
  }

  function attackKey(unit) {
    const attack = unit.attack;
    if (attack?.ancientMove) return attack.ancientMove;
    if (attack?.projectile === "dryadSpore") return "dryadSpore";
    if (attack?.projectile === "sealBeam") return "sealBeam";
    return null;
  }

  function attackFrame(attack) {
    if (!attack.hit) return attack.t < attack.windup * 0.38 ? 0 : 1;
    return attack.t - attack.windup < attack.recovery * 0.55 ? 2 : 3;
  }

  function poseFrame(unit, pose, poseT, time) {
    const broken = unit.kind === "bronzeSentinel" && unit.discharged;
    if (pose === "dead") {
      if (MODELS[unit.kind].fallBounds) {
        const index = Math.min(5, Math.floor(poseT * 5 / unit.def.fall.land));
        return ["death", index % 3, Math.floor(index / 3)];
      }
      if (unit.kind === "sealKeeper") return ["flight", 0, 0];
      return broken ? ["attack", 3, 1] : ["attack", 0, 0];
    }
    if (unit.attack?.ancientMove === "sentinelDischarge") {
      const frame = unit.attack.hit ? attackFrame(unit.attack) : unit.attack.t < 0.08 ? 1 : 3;
      return ["attack", frame, 1];
    }
    if (unit.attack) return ["attack", attackFrame(unit.attack), ATTACK_ROWS[attackKey(unit)] ?? 0];
    if (unit.kind === "sealKeeper" && pose !== "frozen") {
      const frame = Math.floor((time + unit.x * 0.002) * 8) % 8;
      return ["flight", frame % 4, Math.floor(frame / 4)];
    }
    if (pose === "walk") return ["walk", Math.min(3, Math.floor(poseT * 4)), 0];
    if (broken) return ["attack", 3, 1];
    return ["idle", 0, 0];
  }

  const targetHalfWidth = unit => unit.h * MODELS[unit.kind].halfWidth + 10;
  const clamp01 = value => Math.max(0, Math.min(1, value));

  function clipCell(ctx, image, sx, sy, shape) {
    ctx.beginPath();
    ctx.moveTo(...shape[0]);
    for (let i = 1; i < shape.length; i++) ctx.lineTo(...shape[i]);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(image, sx, sy, BODY_W, BODY_H, 0, 0, BODY_W, BODY_H);
  }


  const sealDeathY = (floor, lift, progress) => floor - lift * (1 - progress * 0.30);

  const silverFacing = unit => unit.attack?.direction ?? unit.facing;

  function drawSilverCell(ctx, images, clip, frame, scaleX, scaleY = scaleX) {
    const image = images[clip.id];
    if (!image?.naturalWidth) return;
    const { w, h, x, y, columns } = clip;
    ctx.drawImage(image, frame % columns * w, Math.floor(frame / columns) * h, w, h,
      -x * scaleX, -y * scaleY, w * scaleX, h * scaleY);
  }

  function drawSilver(ctx, images, unit, { pose, poseT, floor, lift, time, flash, outlined }) {
    const dead = pose === "dead";
    if (dead && poseT >= 1) return;
    const attack = unit.attack;
    const clip = dead ? SILVER_CLIPS.death : SILVER_CLIPS[attack?.ancientMove] ?? SILVER_CLIPS.idle;
    const loop = clip === SILVER_CLIPS.idle || clip === SILVER_CLIPS.silverSentinelRepair;
    const age = dead ? poseT * clip.duration : attack?.t ?? (pose === "frozen" ? 0 : time);
    const frame = effectFrame(clip, (loop ? age % clip.duration : age) + 1e-9);
    const scale = unit.h / SILVER_BODY_HEIGHT;
    ctx.save();
    ctx.translate(unit.x, floor - lift);
    ctx.scale(-silverFacing(unit), 1);
    ctx.imageSmoothingEnabled = false;
    if (flash > 0) ctx.filter = "brightness(" + (1 + flash * 0.60) + ")";
    if (outlined) ctx.filter = (flash > 0 ? ctx.filter + " " : "") +
      "drop-shadow(0 0 4px #ffd07b) drop-shadow(0 0 2px #ffd07b)";
    if (!dead || frame < 6) drawSilverCell(ctx, images, clip, frame, scale);
    if (dead) {
      ctx.filter = "none";
      ctx.globalAlpha *= clamp01((1 - poseT) * 5);
      drawSilverCell(ctx, images, SILVER_DEATH_FX, frame, scale);
    }
    ctx.restore();
  }

  function drawSilverAttackFx(ctx, images, unit, floor, arenaWidth) {
    const attack = unit.attack;
    const clip = SILVER_CLIPS[attack?.ancientMove];
    if (!unit.alive || (clip !== SILVER_CLIPS.silverSentinelBeam && clip !== SILVER_CLIPS.silverSentinelDischarge)) return;
    const frame = effectFrame(clip, attack.t + 1e-9);
    const scale = unit.h / SILVER_BODY_HEIGHT;
    if (clip === SILVER_CLIPS.silverSentinelDischarge) {
      if (frame >= SILVER_CHARGE_FX.ms.length) return;
      ctx.save();
      ctx.translate(attack.originX, floor);
      ctx.scale(-silverFacing(unit), 1);
      ctx.imageSmoothingEnabled = false;
      // Внешний эллипс атласа доводим до игрового радиуса разряда.
      drawSilverCell(ctx, images, SILVER_CHARGE_FX, frame, attack.radius / 148, scale);
      ctx.restore();
      return;
    }
    const image = images[SILVER_BEAM_FX];
    if (!image?.naturalWidth || frame < 3 || frame > 6) return;
    const originX = Math.max(0, Math.min(arenaWidth, unit.x + 3 * scale * silverFacing(unit)));
    ctx.save();
    ctx.translate(originX, floor - 104 * scale);
    ctx.imageSmoothingEnabled = false;
    // Оба края арены получают луч независимо от того, куда повернут дозорный.
    const drawRay = extent => ctx.drawImage(image, (frame - 3) * 256, 0, 253, 80,
      -extent, -40 * scale, extent + 2, 80 * scale);
    drawRay(originX);
    ctx.scale(-1, 1);
    drawRay(arenaWidth - originX);
    ctx.restore();
  }

  function draw(ctx, images, unit, { pose, poseT, floor, lift, time, flash, outlined }) {
    if (unit.despawned) return;
    if (unit.kind === "silverSentinel") {
      drawSilver(ctx, images, unit, { pose, poseT, floor, lift, time, flash, outlined });
      return;
    }
    const dead = pose === "dead";
    const sealWindup = dead && unit.kind === "sealKeeper";
    if (sealWindup && !unit.deathBurst) return;
    const model = MODELS[unit.kind];
    const [clip, frame, row] = poseFrame(unit, pose, poseT, time);
    const cell = clip !== "idle" && images[model.id + "-" + clip + "-atlas"];
    const image = cell?.naturalWidth ? cell : images[model.id + "-idle"];
    if (!image?.naturalWidth) return;

    const atlas = image === cell;
    const [anchorX, anchorY, height] = atlas ? [BODY_X, model.anchorY ?? GROUND_Y, model.height] : model.idle;
    const w = atlas ? BODY_W : image.naturalWidth, h = atlas ? BODY_H : image.naturalHeight;
    const scale = unit.h / height;
    const facing = unit.facing === 1 ? 1 : -1;
    const sealCharge = sealWindup ? clamp01(unit.deathBurst.elapsed / unit.def.deathBurst.windup) : 0;
    const trembling = sealCharge ** 1.5 * Math.sin(sealCharge * 86);
    ctx.save();
    let x = unit.x + trembling * 6;
    if (clip === "death" && atlas) {
      const [left, right] = model.fallBounds;
      const front = (BODY_X - left) * scale, back = (right - BODY_X) * scale;
      x = Math.max(facing < 0 ? front : back, Math.min(x, DWR.CONFIG.canvas.w - (facing < 0 ? back : front)));
    }
    ctx.translate(x, sealWindup ? sealDeathY(floor, lift, sealCharge) : floor - lift);
    ctx.scale(-facing, 1);
    ctx.imageSmoothingEnabled = !atlas;
    const corpseShade = dead && !sealWindup ? Math.min(1, poseT) * 0.18 : 0;
    const brightness = 1 + flash * 0.6 - corpseShade + sealCharge * (1.05 + trembling * 0.38);
    const light = brightness !== 1 ? "brightness(" + brightness + ")" : "";
    const outline = outlined ? "drop-shadow(0 0 4px #ffd07b) drop-shadow(0 0 2px #ffd07b)" : "";
    const glow = sealCharge > 0.3 ? "drop-shadow(0 0 " + Math.round(sealCharge * 7) + "px #ffc464)" : "";
    if (light || outline || glow) ctx.filter = [light, outline, glow].filter(Boolean).join(" ");
    if (sealWindup) ctx.rotate(trembling * 0.08);
    ctx.drawImage(image, atlas ? frame * w : 0, atlas ? row * h : 0, w, h,
      -anchorX * scale, -anchorY * scale, w * scale, h * scale);
    ctx.restore();
  }

  function releasePoint(unit, kind, floor, x = unit.x, facing = unit.facing) {
    const model = MODELS[unit.kind];
    const [px, py] = kind === "dryadSpore" ? [67, 108] : kind === "sentinelBreath" ? [91, 91] : [101, 126];
    const scale = unit.h / model.height;
    const y = DWR.Sim.bypassFloorOffset(unit) - DWR.Sim.airLift(unit) + (py - (model.anchorY ?? GROUND_Y)) * scale;
    return { x: x + (BODY_X - px) * scale * facing, y: floor + y };
  }

  function effectFrame(clip, age) {
    let ms = age * 1000;
    for (const [frame, hold] of clip.ms.entries()) {
      if (ms < hold) return frame;
      ms -= hold;
    }
    return clip.ms.length - 1;
  }

  function drawCell(ctx, name, frame, x, y, scaleX, scaleY, angle = 0, mirror = false, alpha = 1) {
    const image = DWR.Assets.img[FX_ID];
    if (!image?.naturalWidth) return;
    const clip = EFFECTS[name];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(mirror ? -scaleX : scaleX, scaleY);
    ctx.globalAlpha *= alpha;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, frame * FX_W, clip.row * FX_H, FX_W, FX_H, -clip.x, -clip.y, FX_W, FX_H);
    ctx.restore();
  }

  function drawSpore(ctx, x, y, angle, age) {
    const clip = EFFECTS.sporePod;
    drawCell(ctx, "sporePod", effectFrame(clip, age % clip.duration), x, y, 1, 1, angle);
  }

  function drawSealBeam(ctx, x, y, angle, progress) {
    const length = 112 * Math.min(1, progress * 6);
    if (length <= 0) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    drawCell(ctx, "sealBeam", 2, -length, 0, length / 228, 0.85, 0, true);
    ctx.restore();
  }

  function effectFromEvent(event, floor) {
    const { type, caster, x, y, direction, range } = event;
    if (type === "sealDeathBurst") {
      const duration = caster.def.deathBurst.fxDuration;
      const scale = caster.h / MODELS.sealKeeper.height;
      const anchorY = sealDeathY(floor + DWR.Sim.bypassFloorOffset(caster), DWR.Sim.airLift(caster), 1);
      const burstY = anchorY + (SEAL_CENTER[1] - MODELS.sealKeeper.anchorY) * scale;
      return { ...event, ancientFx: type, duration, t: duration, burstY };
    }
    const name = type === "meleeImpact" && event.kind === "sentinelFist" ? "sentinelFist" : type;
    const clip = EFFECTS[name];
    if (!clip) return null;
    const effect = { ...event, ancientFx: name, duration: clip.duration, t: clip.duration };
    if (name === "sealHeal" || name === "sentinelBreath") {
      const facing = direction ?? (Math.sign(x - caster.x) || caster.facing);
      effect.origin = releasePoint(caster, name, floor, caster.x, facing);
      effect.end = name === "sentinelBreath" ? { x: x + range * facing, y: effect.origin.y + 28 }
        : { x, y: floor + y };
    }
    return effect;
  }

  function drawSealShards(ctx, effect, floor, progress) {
    const { caster, x, burstY, radius } = effect;
    const image = DWR.Assets.img["seal-keeper-flight-atlas"];
    if (!image?.naturalWidth) return;
    const scale = caster.h / MODELS.sealKeeper.height;
    const mirror = caster.facing === 1 ? -1 : 1;
    const travel = 1 - (1 - progress) ** 1.7;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha *= Math.min(1, (1 - progress) * 4);
    if (progress < 0.40) ctx.filter = "brightness(" + (2.2 - progress * 3) + ")";
    for (const [i, shard] of SEAL_SHARDS.entries()) {
      const [cx, cy] = shard.at;
      const dx = cx - SEAL_CENTER[0], dy = cy - SEAL_CENTER[1];
      const shardX = x + mirror * dx * (scale + radius * travel / 52);
      const shardY = Math.min(floor - 10 * scale,
        burstY + dy * scale + (dy * 2 - 55) * travel + 162 * progress ** 2);
      ctx.save();
      ctx.translate(shardX, shardY);
      ctx.scale(mirror * scale, scale);
      ctx.rotate((i % 2 === 0 ? -1 : 1) * (1.4 + i * 0.25) * progress);
      ctx.translate(-cx, -cy);
      clipCell(ctx, image, 0, 0, shard.shape);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawSealDeathBurst(ctx, effect, floor) {
    const { x, burstY, radius, duration, t } = effect;
    const progress = clamp01(1 - t / duration);
    const sweep = clamp01(progress / 0.37);
    const reach = radius * (1 - (1 - sweep) ** 2 * 0.87);
    ctx.save();
    const opacity = ctx.globalAlpha;
    ctx.globalAlpha = opacity * (1 - progress);
    ctx.beginPath();
    ctx.ellipse(x, floor, reach, Math.max(5, reach * 0.15), 0, 0, Math.PI * 2);
    ctx.strokeStyle = "#ff9f39";
    ctx.lineWidth = 6 * (1 - progress) + 1;
    ctx.stroke();
    ctx.strokeStyle = "#fff0b0";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const flare = Math.max(0, 1 - progress * 3.2);
    if (flare > 0) {
      const glowRadius = Math.max(22, radius * (0.30 + progress));
      const glow = ctx.createRadialGradient(x, burstY, 1, x, burstY, glowRadius);
      glow.addColorStop(0, "#fff3ce");
      glow.addColorStop(0.32, "#ffc36d");
      glow.addColorStop(1, "rgba(255, 138, 54, 0)");
      ctx.globalAlpha = opacity * flare * 0.95;
      ctx.fillStyle = glow;
      ctx.fillRect(x - glowRadius, burstY - glowRadius, glowRadius * 2, glowRadius * 2);
    }
    ctx.globalAlpha = opacity;
    drawSealShards(ctx, effect, floor, progress);

    const drift = 1 - (1 - progress) ** 2;
    ctx.globalAlpha *= (1 - progress) ** 1.45;
    for (let i = 0; i < 16; i++) {
      const angle = i * 2.4;
      const distance = radius * (0.24 + (i % 5) * 0.12) * drift;
      const sx = x + Math.cos(angle) * distance, sy = burstY + Math.sin(angle) * distance * 0.8;
      ctx.strokeStyle = i % 3 === 0 ? "#fff3ba" : "#ffad57";
      ctx.lineWidth = i % 3 === 0 ? 2.6 : 1.6;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - Math.cos(angle) * 12 * (1 - progress), sy - Math.sin(angle) * 8 * (1 - progress));
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawEffect(ctx, effect, floor) {
    const { ancientFx: name, origin, end, caster, unit, x, y, radius, duration, t } = effect;
    if (name === "sealDeathBurst") {
      drawSealDeathBurst(ctx, effect, floor);
      return;
    }
    const age = duration - t;
    const frame = effectFrame(EFFECTS[name], age);
    const alpha = Math.min(1, t / 0.12);
    if (origin) {
      const dx = end.x - origin.x, dy = end.y - origin.y, direction = Math.sign(dx) || caster.facing;
      const angle = Math.atan2(dy * direction, dx * direction);
      const extent = name === "sealHeal" ? 208 : 228;
      drawCell(ctx, name, frame, origin.x, origin.y, Math.max(0.04, Math.hypot(dx, dy) / extent),
        name === "sentinelBreath" ? 1.65 : 1.25, angle, direction > 0, alpha);
      return;
    }
    if (name === "dryadSporeImpact") drawCell(ctx, name, frame, x, floor, radius * 2 / 170, 1.05, 0, false, alpha);
    else if (name === "sentinelDischarge") drawCell(ctx, name, frame, x, floor, radius * 2 / 232, 1.35, 0, false, alpha);
    else if (name === "sentinelFist") drawCell(ctx, name, frame, x, floor + y, 1.55, 1.55, 0, effect.side > 0, alpha);
    else if (name === "sealEmpower") {
      drawCell(ctx, name, frame, unit.x, floor + DWR.Sim.bypassFloorOffset(unit) - 6, 1, 0.72, 0, false, alpha);
    }
  }

  function drawVines(ctx, unit, floor) {
    const status = unit.effects.get("dryadVines");
    if (!status) return;
    const name = "dryadVines";
    const frame = status.left <= 0.18 ? 5 : Math.min(4, effectFrame(EFFECTS[name], status.duration - status.left));
    drawCell(ctx, name, frame, unit.x, floor, 1, 1.15, 0, false, Math.min(1, status.left / 0.14));
  }

  return {
    has, files, file, draw, attackKey, targetHalfWidth, releasePoint,
    drawSpore, drawSealBeam, drawSilverAttackFx, effectFromEvent, drawEffect, drawVines
  };
})();
