// Снежный перевал. Опорная точка всех кадров совпадает с линией пола.
"use strict";
window.DWR = window.DWR || {};

DWR.FrostPassSprites = (() => {
  const cell = { w: 512, h: 384, x: 256, y: 352 };
  const modelIds = {
    iceSpirit: ["ice-spirit"], whiteWolf: ["white-wolf"], whiteWolfAdd: ["white-wolf"],
    snowYeti: ["snow-yeti"], iceElemental: ["ice-elemental-armored", "ice-elemental-bare"]
  };
  const castClips = {
    frostBolt: "cast", packCall: "howl", yetiRoar: "roar", yetiSlam: "slam",
    iceVortex: "vortex", iceBreath: "breath"
  };
  const outlineOffsets = [[-3, 0], [3, 0], [0, -3], [0, 3], [-2, -2], [2, -2], [-2, 2], [2, 2]];
  let outlineBuffers;

  function model(id, dimensions, actions) {
    const clips = {};
    for (const [action, name, ms, loop = false] of actions) {
      const frames = ms.length;
      const file = id + "-" + action + (frames > 1 ? "-atlas" : "") + ".webp";
      clips[action] = { name, file, frames, ms, loop, duration: ms.reduce((total, frame) => total + frame, 0) };
    }
    return { ...dimensions, clips };
  }

  const models = {
    "ice-spirit": model("ice-spirit", {
      name: "Ледяной дух", height: 181, bodyHeight: 211, lift: 22, room: 6,
      silhouetteShadow: "#082036", bounds: [-114, 84]
    }, [
      ["idle", "Стойка", [1000], true],
      ["fly", "Полёт", [150, 140, 165, 155], true],
      ["cast", "Ледяной шар", [260, 320, 120, 240]],
      ["death", "Рассеивание", [180, 200, 230, 370]]
    ]),
    "white-wolf": model("white-wolf", {
      name: "Белый волк", height: 172, bodyHeight: 154, lift: 0, room: 3, bounds: [-145, 169]
    }, [
      ["idle", "Стойка", [1000], true],
      ["walk", "Бег", [120, 100, 120, 100], true],
      ["attack", "Укус", [160, 100, 95, 210]],
      ["howl", "Призыв стаи", [250, 350, 630, 240]],
      ["death", "Падение", [160, 190, 220, 500]]
    ]),
    "snow-yeti": model("snow-yeti", {
      name: "Снежный йети", height: 272, bodyHeight: 247, lift: 0, room: 4, bounds: [-125, 108]
    }, [
      ["idle", "Стойка", [1000], true],
      ["walk", "Тяжёлый шаг", [235, 195, 235, 195], true],
      ["attack", "Удар лапой", [215, 185, 120, 300]],
      ["roar", "Оглушающий рёв", [280, 350, 520, 260]],
      ["slam", "Удар о землю", [240, 460, 105, 360]],
      ["death", "Падение", [200, 260, 280, 550]]
    ]),
    "ice-elemental-armored": model("ice-elemental-armored", {
      name: "Ледяной элементаль · в латах", height: 286, bodyHeight: 258, lift: 0, room: 10, bounds: [-148, 88]
    }, [
      ["idle", "Стойка", [1000], true],
      ["walk", "Шаг в латах", [245, 200, 245, 200], true],
      ["sword", "Удар мечом", [270, 400, 130, 320]],
      ["vortex", "Ледяной вихрь", [280, 360, 360, 240]],
      ["shatter", "Разрушение лат", [200, 250, 180, 400]]
    ]),
    "ice-elemental-bare": model("ice-elemental-bare", {
      name: "Ледяной элементаль · без лат", height: 272, bodyHeight: 247, lift: 0, room: 10, bounds: [-92, 102]
    }, [
      ["idle", "Стойка", [1000], true],
      ["walk", "Быстрый шаг", [105, 95, 105, 95], true],
      ["punch", "Удар кулаком", [125, 95, 75, 180]],
      ["breath", "Ледяное дыхание", [210, 280, 320, 210]],
      ["vortex", "Быстрый вихрь", [140, 180, 180, 120]],
      ["death", "Раскалывание", [200, 220, 250, 460]]
    ])
  };

  const has = kind => Object.hasOwn(modelIds, kind);
  // Атлас разрушения лат доступен в галерее спрайтов. В рейде осколки рисует эффект удара.
  const files = kind => modelIds[kind].flatMap(id => Object.entries(models[id].clips)
    .filter(([action]) => action !== "shatter").map(([, clip]) => clip.file));
  const file = id => "../sprites/frost-pass/" + id;
  const clamp = value => Math.max(0, Math.min(1, value));

  function unitModel(unit) {
    const ids = modelIds[unit.kind];
    const bare = ids.length > 1 && (!unit.alive || unit.iceElemental?.phase === "frenzy");
    return models[ids[bare ? 1 : 0]];
  }

  function geometry(unit) {
    const model = unitModel(unit);
    const height = unit.kind === "iceElemental" ? unit.h * model.height / models[modelIds.iceElemental[0]].height : unit.h;
    const scale = height / model.bodyHeight;
    return { model, height, scale };
  }

  function targetBounds(unit) {
    const { model, height, scale } = geometry(unit);
    const facing = -unit.facing;
    const [a, b] = model.bounds.map(edge => edge * scale * facing);
    return { left: unit.x + Math.min(a, b) - 8, right: unit.x + Math.max(a, b) + 8,
      top: -height - 9, bottom: 10 };
  }

  const height = unit => geometry(unit).height;
  const deathDuration = unit => unitModel(unit).clips.death.duration / 1000;

  function animation(unit, model, time, death, reduce) {
    if (!unit.alive) return [model.clips.death, death * model.clips.death.duration];
    if (unit.effects.has("frozen") || unit.effects.has("stunned")) return [model.clips.idle, 0];
    if (unit.attack) {
      const { attack } = unit;
      const action = castClips[attack.frostMove] ?? (model.clips.sword ? "sword" : model.clips.punch ? "punch" : "attack");
      const clip = model.clips[action] ?? model.clips.idle;
      if (clip.frames === 1) return [clip, 0];
      // Третий кадр — выпуск заклинания или касание цели. У дыхания он держится до конца выдоха.
      const windup = clip.ms[0] + clip.ms[1];
      const sinceRelease = attack.t - attack.windup;
      const active = attack.active ?? 0;
      const elapsed = !attack.hit ? windup * Math.min(0.999, clamp(attack.t / attack.windup))
        : active && sinceRelease < active ? windup + clip.ms[2] * clamp(sinceRelease / active) * 0.999
        : active ? windup + clip.ms[2] + clip.ms[3] * clamp((sinceRelease - active) / Math.max(0.001, attack.recovery - active))
        : windup + (clip.duration - windup) * clamp(sinceRelease / attack.recovery);
      return [clip, elapsed];
    }
    const clip = unit.walking && !reduce ? model.clips.fly ?? model.clips.walk : model.clips.idle;
    return [clip, (time * 1000 + unit.uid * 31) % clip.duration];
  }

  function drawOutline(ctx, paint, x, y, scale) {
    outlineBuffers ??= Array.from({ length: 2 }, () => document.createElement("canvas").getContext("2d"));
    const [mask, contour] = outlineBuffers;
    const padding = 6;
    const w = Math.ceil(cell.w * scale) + 2 * padding, h = Math.ceil(cell.h * scale) + 2 * padding;
    for (const buffer of outlineBuffers) {
      if (buffer.canvas.width !== w || buffer.canvas.height !== h) {
        buffer.canvas.width = w;
        buffer.canvas.height = h;
      } else buffer.clearRect(0, 0, w, h);
    }
    const left = Math.floor(x - cell.x * scale) - padding;
    const top = Math.floor(y - cell.y * scale) - padding;
    mask.save();
    mask.translate(-left, -top);
    paint(mask);
    mask.restore();
    contour.save();
    for (const [dx, dy] of outlineOffsets) contour.drawImage(mask.canvas, dx, dy);
    contour.globalCompositeOperation = "source-in";
    contour.fillStyle = "#ffd07b";
    contour.fillRect(0, 0, w, h);
    contour.globalCompositeOperation = "destination-out";
    contour.drawImage(mask.canvas, 0, 0);
    contour.restore();
    ctx.drawImage(contour.canvas, left, top);
  }

  function draw(ctx, images, unit, { floor, time, death, flash, outlined, reduce }) {
    const { model, scale } = geometry(unit);
    const [clip, elapsed] = animation(unit, model, time, death, reduce);
    const atlas = images[clip.file];
    if (!atlas?.naturalWidth) return;
    let remaining = elapsed, frame = 0;
    while (frame < clip.frames - 1 && remaining >= clip.ms[frame]) {
      remaining -= clip.ms[frame];
      frame++;
    }
    const x = unit.x;
    const y = model.clips.fly && clip === model.clips.idle && !reduce ? floor + Math.sin(time * 3.4 + x * 0.015) * 2.8 : floor;
    function paint(target, decorated = false) {
      target.save();
      target.translate(x, y);
      target.scale(-unit.facing * scale, scale);
      target.imageSmoothingEnabled = true;
      if (decorated && model.silhouetteShadow) {
        target.shadowColor = model.silhouetteShadow;
        target.shadowBlur = 4;
        target.shadowOffsetY = 1;
      }
      if (decorated && flash) target.filter = `brightness(${1 + flash * 0.38})`;
      target.drawImage(atlas, frame % 2 * cell.w, Math.floor(frame / 2) * cell.h, cell.w, cell.h,
        -cell.x, -cell.y, cell.w, cell.h);
      target.restore();
    }
    ctx.save();
    if (!unit.alive && unit.kind === "iceSpirit") ctx.globalAlpha *= 1 - clamp((death - 0.55) / 0.45);
    if (outlined) drawOutline(ctx, paint, x, y, scale);
    paint(ctx, true);
    ctx.restore();
  }

  return { cell, models, has, files, file, targetBounds, height, deathDuration, draw };
})();
