// DWR :: общая отрисовка покадровых атласов противников.
"use strict";
window.DWR = window.DWR || {};

DWR.ForgeMotion = (function () {
  const forgeCell = { w: 200, h: 160, x: 108, feet: 155, columns: 5, body: 120 };
  const largeCell = { w: 352, h: 208, x: 187, feet: 198, columns: 5, body: 132 };
  const swampCell = { w: 256, h: 208, feet: 196, columns: 5 };
  const models = {
    goblinW: { file: "dungeon-goblin-warrior-v2.webp", heights: [134, 119, 98, 57],
      bounds: [[107, 235], [115, 265], [100, 273], [84, 291]] },
    goblinA: { file: "dungeon-goblin-archer.webp", arrow: [125, 104], heights: [133, 118, 104, 68],
      bounds: [[131, 229], [127, 232], [120, 242], [96, 278]] },
    goblinKing: { file: "dungeon-goblin-king.webp", heights: [132, 138, 101, 63],
      bounds: [[111, 247], [112, 250], [96, 277], [88, 287]] },
    skeletonW: { file: "crypt-swordsman.webp", heights: [133, 96, 79, 44],
      bounds: [[122, 219], [126, 248], [115, 260], [97, 277]] },
    skeletonA: { file: "crypt-archer.webp", arrow: [139, 101], heights: [132, 104, 89, 51],
      bounds: [[144, 224], [136, 223], [121, 243], [109, 264]] },
    skeletonM: { file: "crypt-mage.webp", castFrame: 11,
      staff: { 0: [144, 101], 4: [123, 88], 5: [91, 113], 6: [144, 101], 11: [146, 59] },
      heights: [132, 104, 76, 46], bounds: [[136, 217], [118, 236], [89, 244], [109, 266]] },
    swampGhost: { file: "swampGhost.webp", cell: { ...swampCell, body: 112, x: 140 }, walkFrames: 8 },
    swampVampire: { file: "swampVampire.webp", cell: { ...swampCell, body: 116, x: 137 }, walkFrames: 4 },
    swampKnight: { file: "swampKnight.webp", cell: { ...swampCell, body: 130, x: 140 }, walkFrames: 4,
      fallFrames: [0, 10, 11, 12], heights: [130, 95, 78, 44],
      bounds: [[40, 193], [50, 193], [42, 200], [49, 231]] },
    lich: { file: "crypt-lich.webp", castFrame: 11, escapeFrame: 12,
      staff: { 0: [147, 86], 4: [121, 73], 5: [158, 84], 6: [147, 86], 11: [135, 63] } },
    wolfhound: { file: "wilds-wolfhound.webp", heights: [132, 116, 90, 72],
      bounds: [[86, 297], [84, 298], [75, 320], [55, 319]] },
    werewolf: { file: "wilds-werewolf.webp", heights: [131, 105, 82, 47], fallOffset: 0.12,
      bounds: [[150, 226], [97, 232], [116, 271], [86, 288]] },
    lycan: { file: "wilds-lycan.webp", heights: [132, 121, 104, 69], fallOffset: 0.14,
      bounds: [[129, 237], [111, 237], [104, 270], [76, 297]],
      howl: { height: 147, muzzle: { 0: [137, 104], 11: [167, 65] } } }
  };
  models.swampLich = models.lich;
  models.castleLich = models.lich;
  const deathHeights = {
    "orc-shield": [120, 110, 98, 57],
    "orc-firebolt": [120, 103, 90, 47],
    "orc-axe": [120, 104, 83, 54],
    "krag-armored": [120, 103, 85, 51],
    "krag-enraged": [120, 100, 84, 51]
  };
  const steps = [1, 2, 3, 2], fall = [0, 7, 8, 9];
  const contact = 0.52;
  const clamp = value => Math.max(0, Math.min(1, value));
  const ease = value => value * value * (3 - 2 * value);

  function attackPose(attack) {
    const cast = attack.ritual || attack.buffing || attack.guarding || attack.swampMove || attack.lichMove;
    const pose = attack.howling ? "howl" : attack.heavy ? "smash" : cast ? "cast" : "attack";
    // В момент попадания показан тот же кадр, из которого стартует снаряд.
    const poseT = attack.hit
      ? contact + (1 - contact) * clamp((attack.t - attack.windup) / attack.recovery)
      : contact * clamp(attack.t / attack.windup);
    return { pose, poseT };
  }

  function sample(kind, pose, progress) {
    const model = models[kind];
    const t = clamp(progress);
    if (model?.walkFrames && (pose !== "dead" || !model.fallFrames)) {
      const frame = pose === "walk" ? 5 + Math.min(model.walkFrames - 1, Math.floor(t * model.walkFrames))
        : pose === "attack" || pose === "smash"
          ? (t < 0.07 ? 0 : t < 0.35 ? 1 : t < contact ? 2 : t < (pose === "smash" ? 0.78 : 0.68) ? 3 : t < 0.92 ? 4 : 0)
        : pose === "cast" && t >= 0.16 && t < 0.88 ? 1 : 0;
      return { frame, stretch: 1, offset: 0 };
    }
    if (pose === "walk") {
      const frame = steps[Math.floor(t * steps.length) % steps.length];
      const spring = kind === "wolfhound" ? 0.032 : 0.017;
      return { frame, stretch: 1 + Math.sin(t * Math.PI * 4) * spring, offset: 0 };
    }
    if (pose === "attack" || pose === "smash") {
      const smash = pose === "smash";
      const frame = t < 0.12 ? 0 : t < contact ? 4 : t < (smash ? 0.78 : 0.75) ? (smash ? 10 : 5) : t < 0.94 ? 6 : 0;
      const reach = t < contact ? ease(t / contact) : 1 - ease((t - contact) / (1 - contact));
      const lunge = kind === "orc-firebolt" || model?.arrow ? -0.022 : model ? 0.024 : 0.055;
      return { frame, stretch: 1, offset: smash ? 0 : lunge * reach };
    }
    if (pose === "cast") {
      const frame = t < 0.16 ? 0 : t < 0.78 ? model?.castFrame ?? 4 : t < 0.94 ? 6 : 0;
      return { frame, stretch: 1, offset: 0 };
    }
    if (pose === "howl") {
      return { frame: t < 0.14 || t >= 0.86 ? 0 : 11, stretch: 1 + Math.sin(Math.PI * t) * 0.025, offset: 0 };
    }
    if (pose === "escape") return { frame: t < 0.13 ? 0 : model?.escapeFrame ?? 0, stretch: 1, offset: 0 };
    if (pose === "dead") {
      const heights = model?.heights ?? deathHeights[kind];
      if (!heights) return { frame: 0, stretch: 1, offset: 0 };
      const frames = model?.fallFrames ?? fall;
      const brace = kind === "lycan" ? 0.27 : 0;
      const land = kind === "lycan" ? DWR.CONFIG.enemies.lycan.death.land
        : kind === "goblinKing" ? 0.94 : DWR.CONFIG.enemies[kind]?.fall?.land ?? 0.85;
      const phase = ease(clamp((t - brace) / (land - brace))) * (frames.length - 1);
      const start = Math.floor(phase), end = Math.min(start + 1, frames.length - 1);
      const index = Math.round(phase);
      const height = heights[start] + (heights[end] - heights[start]) * (phase - start);
      // При покачивании меняем перспективу вокруг опоры. Корпус не заваливается на бок.
      const sway = brace ? clamp(t / brace) : 0;
      const pitch = Math.sin(sway * Math.PI * 2) * Math.sin(sway * Math.PI);
      const stretch = Math.max(0.84, Math.min(1.18, height / heights[index])) - pitch * 0.055;
      const slide = model?.fallOffset ?? (kind === "goblinKing" ? -0.09 : model ? 0.06 : 0.16);
      return { frame: frames[index], stretch, spread: 1 + pitch * 0.12, offset: slide * phase / (frames.length - 1) };
    }
    return { frame: 0, stretch: 1, offset: 0 };
  }

  function drawVampireAsh(ctx, atlas, cell, t) {
    const opacity = ctx.globalAlpha;
    const ash = ease(clamp((t - 0.28) / 0.55));
    const colors = ["#4d484b", "#6c6365", "#928483"];
    ctx.globalAlpha = opacity * ash;
    for (let i = 0; i < 21; i++) {
      const x = (i * 17) % 61 - 30;
      const y = -2 - (i * 7) % Math.ceil(3 + 9 * (1 - Math.abs(x) / 31));
      ctx.fillStyle = colors[i % colors.length];
      ctx.fillRect(x, y, 3 + i % 6, 2 + i % 3);
    }
    if (t === 1) return;
    for (let row = 0; row < 12; row++) {
      for (let col = 0; col < 10; col++) {
        const seed = (row * 11 + col * 17) % 23 / 23;
        const phase = clamp((t - 0.09 - row * 0.018 - 0.12 * seed) / 0.57);
        if (phase === 1) continue;
        const x = 88 + col * 10;
        const y = 80 + row * 10;
        const baseX = x - cell.x, baseY = y - cell.feet;
        const settle = phase * phase;
        const size = 10 - 7 * phase;
        ctx.globalAlpha = opacity * (1 - phase ** 2);
        ctx.filter = phase ? "grayscale(1)" : "none";
        ctx.drawImage(atlas, x, y, 10, 10,
          baseX * (1 - 0.55 * settle) + (seed - 0.5) * 22 * Math.sin(Math.PI * phase),
          baseY * (1 - settle) - (2 + 12 * seed) * Math.sin(Math.PI * phase), size, size);
      }
    }
  }

  function draw(ctx, atlas, { kind, x, y, h, facing = -1, pose = "idle", poseT = 0, time = 0, despawned = false }) {
    const model = models[kind];
    if (!atlas?.naturalWidth || (!model && !deathHeights[kind])) return;
    const { frame, stretch, offset, spread = 1 } = sample(kind, despawned ? "idle" : pose, poseT);
    const cell = model?.cell ?? (model ? largeCell : forgeCell);
    const sx = (frame % cell.columns) * cell.w, sy = Math.floor(frame / cell.columns) * cell.h;
    const scale = h / cell.body;
    let origin = x + facing * offset * h;
    if (model?.bounds && pose === "dead" && !despawned) {
      const [left, right] = model.bounds[(model.fallFrames ?? fall).indexOf(frame)];
      const a = (left - cell.x) * -facing * scale * spread, b = (right - cell.x) * -facing * scale * spread;
      origin = Math.max(3 - Math.min(a, b), Math.min(origin, DWR.CONFIG.canvas.w - 3 - Math.max(a, b)));
    }
    ctx.save();
    const t = clamp(poseT);
    const dying = pose === "dead" && model?.walkFrames;
    ctx.imageSmoothingEnabled = false;
    if (dying && kind === "swampVampire" && !despawned) {
      ctx.translate(x, y);
      ctx.scale(-facing * scale, scale);
      drawVampireAsh(ctx, atlas, cell, t);
      ctx.restore();
      return;
    }
    if (dying && (!model.fallFrames || despawned)) ctx.globalAlpha *= 1 - ease(t);
    const hover = kind === "swampGhost" && pose === "idle" ? Math.sin(time * 3.6 + x * 0.02) * 2 : 0;
    ctx.translate(origin, y + hover - (dying && kind === "swampGhost" ? h * 0.17 * ease(t) : 0));
    ctx.scale(-facing * scale * spread, scale * stretch);
    ctx.drawImage(atlas, sx, sy, cell.w, cell.h, -cell.x, -cell.feet, cell.w, cell.h);
    ctx.restore();
  }

  function atlasPoint({ x, h, facing }, [originX, originY], { offset, stretch }) {
    const scale = h / largeCell.body;
    return { x: x + facing * (offset * h + (largeCell.x - originX) * scale),
      y: (originY - largeCell.feet) * scale * stretch };
  }

  function bowRelease(unit) {
    const arrow = models[unit.kind]?.arrow;
    return arrow ? atlasPoint(unit, arrow, sample(unit.kind, "attack", contact)) : null;
  }

  function lichChestPoint(unit, pose = "idle", poseT = 0) {
    const { frame, offset, stretch } = sample("lich", pose, poseT);
    return DWR.LichCastle.amuletMount(unit, frame, offset, stretch);
  }

  function staffPoint(unit, attack) {
    const staff = models[unit.kind]?.staff;
    if (!staff) return null;
    const { pose, poseT } = attack ? attackPose(attack) : { pose: "idle", poseT: 0 };
    const frame = sample(unit.kind, pose, poseT);
    return atlasPoint(unit, staff[frame.frame], frame);
  }

  function howlGeometry(unit) {
    const howl = models[unit.kind]?.howl;
    if (!howl || !unit.attack?.howling) return { x: unit.x, y: -unit.h * 0.84, height: unit.h };
    const { pose, poseT } = attackPose(unit.attack);
    const frame = sample(unit.kind, pose, poseT);
    const body = frame.frame === 11 ? howl.height : largeCell.body;
    return { ...atlasPoint(unit, howl.muzzle[frame.frame], frame), height: body * unit.h / largeCell.body * frame.stretch };
  }

  return { draw, attackPose, bowRelease, staffPoint, howlGeometry, lichChestPoint, lichWindowPose: { pose: "cast", poseT: 0.48 },
    atlasFile: kind => models[kind]?.file ?? `forge-${kind}.webp` };
})();
