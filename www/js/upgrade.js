// DWR :: upgrade.js — карта прокачки, камера и покупка узлов.
"use strict";
window.DWR = window.DWR || {};

DWR.Upgrade = (function () {
  const S = DWR.State;
  const BACKGROUND_URL = new URL("assets/backgrounds/skill-tree-cemetery-v2-optimized.webp?v=2", document.baseURI).href;
  let backgroundImage;

  function preloadBackground() {
    if (backgroundImage) return;
    backgroundImage = new Image();
    backgroundImage.fetchPriority = "low";
    backgroundImage.src = BACKGROUND_URL;
  }

  const NODE_SIZE = 88, STEP_X = 226, STEP_Y = 101;
  const COLORS = {
    warrior: { color: "#f1a58b", line: "#ac6c61", pixels: ["#663a46", "#bd694c", "#ed9d68", "#fff1b9"] },
    priest: { color: "#dbc2ff", line: "#8e76b3", pixels: ["#5a416e", "#a379c2", "#d9aef2", "#fff0fd"] },
    ranger: { color: "#a3d6a4", line: "#689977", pixels: ["#325c4c", "#64a866", "#b4d881", "#fff5b7"] },
    raid: { color: "#efcb86", line: "#ac8857", pixels: ["#694837", "#b87a42", "#eaba5e", "#fff1b0"] }
  };
  const SKILL_ICONS = {
    wDmg: "blade", wTempo: "swift", wStride: "boot", wStrike: "sweep", powerStrikeHaste: "hourglass",
    wDmgMastery: "criticalBlade", wBossGuard: "shield", healBarrier: "shield",
    fireDmgMastery: "flame", rDmgMastery: "arrow", rPrecisionMastery: "preciseShot", rAreaGuard: "armor",
    wHpMastery: "heart", pHpMastery: "heart", rHpMastery: "heart",
    powerStrikeCost: "efficiency", powerStrikeRefund: "burst", blockDur: "shield", blockHaste: "hourglass",
    blockCost: "efficiency", blockHeal: "heart", wHp: "heart", wArmor: "armor", wRageKill: "flame", wRageRegen: "cycle",
    sacrificeDuration: "shield", sacrificeHaste: "hourglass", dispelCost: "efficiency", dispelHaste: "hourglass",
    righteousFuryHeal: "heart", righteousFuryCost: "efficiency", tauntHaste: "hourglass", tauntCost: "efficiency",
    healPow: "heal", healHaste: "hourglass", healCost: "efficiency", healWard: "shield", healOverflow: "heart",
    fireDmg: "fireball", fireballHaste: "hourglass", fireballCost: "spark", fireballBlast: "burst",
    massHealPower: "glow", massHealCost: "efficiency", massHealHaste: "hourglass",
    fireTornadoDamage: "flame", fireTornadoCost: "efficiency", fireTornadoHaste: "hourglass",
    bombStock: "chest", bombDamage: "burst", bombRadius: "spread",
    noiseBombStock: "chest", noiseBombRadius: "spread", noiseBombStun: "hourglass",
    fireballUnlock: "vessel", manaPool: "drop", manaRegen: "cycle", manaOnKill: "spark", manaOnRoom: "door",
    potionLuck: "vessel", potionStr: "flask", pHp: "heart", potionSquadHeal: "squad",
    rDmg: "arrow", rSpeed: "swift", rHp: "heart", rFan: "fan", multishotHaste: "hourglass",
    multishotCost: "efficiency", rExtraArrow: "spread", rPrecision: "arrow", preciseShotHaste: "hourglass",
    preciseShotCost: "efficiency", preciseBoss: "skull", rFocusKill: "target", rFocusRegen: "cycle",
    hunterMarkDamage: "burst", hunterMarkDuration: "hourglass", hunterMarkHaste: "swift",
    raidCoins: "coin", bossCoins: "skull", chestCoins: "chest", roomCoins: "scroll", raidVictoryCoins: "trophy",
    lootReach: "hand", autoCoins: "magnet", panelSlots: "slots", battleSpeed: "hourglass", purchasedRunes: "rune",
    wCrit: "criticalBlade", pCrit: "glow", rCrit: "eye"
  };
  const ICON_PATHS = {
    squad: "M3 18v-3l3-2m12 0 3 2v3M8 20v-3l4-3 4 3v3zM14 9a2 2 0 1 1-4 0 2 2 0 1 1 4 0zM8 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0zM20 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0z",
    blade: "M5 19l4-4m-4-3 7 7m-5-5 9-11h5v5L10 17M4 20l-1 1",
    criticalBlade: "M3 21l8-8m-6 0 6 6m-3-4 7-8 5-1-1 5-8 7M6 3v6M3 6h6m11 8v6m-3-3h6",
    powerStrike: "M4 20l6-6m-4-3 7 7m-5-5 7-9 6-1-1 6-9 7m-7-9 3-3m4 0 2-2m3 16 2-2m-1 5 4-4",
    swift: "M13 2 5 13h6l-1 9 9-12h-7z",
    boot: "M9 3h8v10l4 3v4H3v-5l6-2zM4 17h16M9 8h4m-4 3h4",
    sweep: "M3 16q10 3 18-11-1 13-15 15zm7-7 2-5m-6 9-3-1",
    hourglass: "M6 3h12M6 21h12M7 3v4l5 5 5-5V3M7 21v-4l5-5 5 5v4M9 18h6",
    efficiency: "M12 3v14m-5-5 5 5 5-5M5 21h14M4 6h3m10 0h3",
    burst: "M12 2l2 6 6-4-3 7 5 2-6 2 3 5-6-3-2 5-2-6-6 3 4-6-5-2 6-2-3-5 6 4z",
    shield: "M12 3l8 3v5q0 7-8 10-8-3-8-10V6zM12 7v9m-4-4h8",
    block: "M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM12 6l4 2v3q0 4-4 7-4-3-4-7V8z",
    sacrifice: "M12 3l8 3v5q0 7-8 10-8-3-8-10V6zM8 12l3 3 5-6",
    righteousFury: "M12 2c-4 6 0 7-4 9l-3-3c-3 7 1 13 7 13 6 0 9-6 5-12l-1 3c-1-4-4-5-4-10zM12 13v6m-3-3h6",
    taunt: "M12 4v10m0 4v2M7 6 4 9v6l3 3m10-12 3 3v6l-3 3M3 5l-2 3v8l2 3M21 5l2 3v8l-2 3",
    dispel: "M4 19 18 5m-5 0h5v5M5 7l3 3m-5 4h4m10 3 3 3m-9-1v3",
    massHeal: "M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6zM4 4v4m-2-2h4m14 12v4m-2-2h4",
    fireTornado: "M3 4c0 5 18 5 18 0M6 10c0 5 12 5 12 0M9 16c0 5 6 5 6 0m-3 1v5",
    bomb: "M16 8a7 7 0 1 1-10 10 7 7 0 0 1 10-10zm-2 0 2-3 4 3-2 3m1-4 3-4m-4 0h3",
    noiseBomb: "M5 10l4-4 4 4v9l-4 3-4-3zM7 7V4h4v3m5 4q4 4 0 8m3-11q7 7 0 14",
    heart: "M12 20 4 12c-5-6 3-12 8-6 5-6 13 0 8 6zM6 11h3l2-2 2 4h3",
    glow: "M10 6h4v4h4v4h-4v4h-4v-4H6v-4h4zM12 2v1m9 9h1m-10 9v1M2 12h1M5 5l1 1m12 12 1 1m0-14-1 1M6 18l-1 1",
    heal: "M9 4h6v5h5v6h-5v5H9v-5H4V9h5z",
    armor: "M9 3 3 6v7h4v8h10v-8h4V6l-6-3-3 4zM9 12h6",
    flame: "M12 2c-3 7 0 10-4 10l-2-3c-6 8-1 13 6 13 8 0 10-6 7-11l-2 4c1-5-3-5-5-13z",
    fireball: "M21 8q1 5-3 9-5 5-9 1-4-4 1-9 4-4 9-3zM9 18l-5 3m2-7-4 2m8-8-4 2m9-2-2 4 2 3 3-3z",
    cycle: "M19 8A8 8 0 0 0 5 7l-2 3m0-5v5h5M5 16a8 8 0 0 0 14 1l2-3m0 5v-5h-5",
    drop: "M12 2c-2 4-7 9-7 13a7 7 0 0 0 14 0c0-4-5-9-7-13zM8 15q0 3 3 4",
    vessel: "M8 3h8m-7 0v6l-5 5v6h16v-6l-5-5V3M4 15h16M10 18h4",
    flask: "M8 3h8m-6 0v7l-6 8 1 3h14l1-3-6-8V3m-7 13h10m-6 2h2",
    potion: "M9 3h6v5l4 5q2 2 1 4l-3 4H7l-3-4q-1-2 1-4l4-5zM9 6h6m-3 7v5m-2.5-2.5h5",
    spark: "M12 3q0 7 7 9-7 0-7 7-2-7-9-7 7-2 9-9zM19 3v4m-2-2h4M4 18v3m-1-1h3",
    door: "M4 21h16m-14 0V5l12-2v18M9 14h2",
    arrow: "M3 21 20 4m-8 1 8-1-1 8M4 14h6v6",
    fan: "M3 20 20 4m-6 0h6v6M4 15l1-11m-3 3 3-3 3 3M9 20l11-1m-3-3 3 3-3 3",
    multishot: "M3 19 20 4m-5 0h5v5M3 13l8-9M7 4h4v4M10 20l10-9m-5 0h5v5",
    spread: "M3 12h18m-4-4 4 4-4 4M8 12l7-8m-4 0h4v4M8 12l7 8m-4 0h4v-4",
    target: "M12 3v4m0 10v4M3 12h4m10 0h4M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0zM14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0z",
    preciseShot: "M3 21 20 4m-6 0h6v6M20 13a8 8 0 1 1-7-9M17 14a5 5 0 1 1-7-7",
    eye: "M2 12q10-12 20 0-10 12-20 0zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0z",
    skull: "M7 21v-4l-3-2V8l3-4h10l3 4v7l-3 2v4zM7 11h2m6 0h2m-6 4h2m-3 3v3m4-3v3",
    scroll: "M6 4h13v13m-13-13H3v4h3m0-4v16h13l2-3h-9l-2 3m-1-9h7m-7 3h5",
    coin: "M16 10a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0zM18 8a6.5 6.5 0 1 1-7 11M9.5 7v6m-2-3h4",
    rune: "M7 3h10l3 4v10l-4 4H8l-4-4V7zM9 17V8l6 4-6 2m3-1 3 4",
    chest: "M3 11q0-6 5-6h8q5 0 5 6v8H3zM3 11h18m-11 0v4h4v-4M7 6v5m10-5v5",
    trophy: "M7 3h10v8l-2 4H9l-2-4zm0 3H3v4l4 3m10-7h4v4l-4 3m-5 2v5m-5 1h10",
    slots: "M3 5h8v6H3zm0 9h8v6H3zM14 5h7v6h-7zm3.5 9v6m-3-3h6",
    hand: "M5 21v-5l-3-4 2-2 4 3V5h3v6-8h3v8-6h3v7-4h3v9l-4 4z",
    magnet: "M4 4h5v10a3 3 0 0 0 6 0V4h5v10a8 8 0 0 1-16 0zM4 8h5m6 0h5"
  };
  const glyphs = new Map();
  const camera = { x: 0, y: 0, scale: 1, overview: false };
  let selectedId = null;
  let pinned = false;
  let world;

  function escapeHtml(value) {
    return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function layoutWorld() {
    const skills = new Map(), vertices = [];
    function vertex(kind, name, owner, children = []) {
      const node = { kind, name, owner, children };
      vertices.push(node);
      return node;
    }

    const root = vertex("root", "Отряд");
    const branches = Object.fromEntries(Object.entries(DWR.CONFIG.trees).map(([owner, tree]) => {
      const branch = vertex("branch", tree.name, owner);
      root.children.push(branch);
      for (const group of tree.branches) {
        for (const def of group.nodes) {
          const locked = !S.nodeUnlocked(def.id);
          // Показываем первый закрытый шаг каждого пути, но не его закрытых потомков.
          if (locked && !S.nodeUnlocked(def.parent)) continue;
          const skill = vertex("skill", def.name, owner);
          skill.id = def.id;
          skill.group = group.name;
          skill.locked = locked;
          let ancestor = def;
          while (group.subgroups && ancestor && !group.subgroups[ancestor.id]) {
            ancestor = S.nodeDef(ancestor.parent);
          }
          skill.subgroup = group.subgroups?.[ancestor?.id];
          skills.set(def.id, skill);
        }
      }
      for (const group of tree.branches) {
        for (const def of group.nodes) {
          const skill = skills.get(def.id);
          if (!skill) continue;
          const parent = skills.get(def.parent) || branch;
          parent.children.push(skill);
        }
      }
      return [owner, branch];
    }));

    // Листья занимают отдельные строки, а каждый родитель центрируется между своими детьми.
    let row = 0;
    function place(node, depth, direction) {
      node.x = (STEP_X * depth + 72) * direction;
      if (node.children.length) {
        node.children.forEach(child => place(child, depth + 1, direction));
        node.y = (node.children[0].y + node.children.at(-1).y) / 2;
      } else {
        node.y = row;
        row += STEP_Y;
      }
    }

    const middleGap = 58;
    for (const [top, bottom, direction] of [["warrior", "ranger", -1], ["priest", "raid", 1]]) {
      row = 0;
      place(branches[top], 1, direction);
      const topHeight = row + middleGap / 2;
      function offset(node) {
        node.y -= topHeight;
        node.children.forEach(offset);
      }
      offset(branches[top]);
      row = middleGap / 2;
      place(branches[bottom], 1, direction);
    }
    root.x = root.y = 0;

    const margin = 28 + NODE_SIZE / 2;
    const minX = Math.min(...vertices.map(node => node.x)) - margin;
    const minY = Math.min(...vertices.map(node => node.y)) - margin;
    const width = Math.ceil(Math.max(...vertices.map(node => node.x)) + margin - minX);
    const height = Math.ceil(Math.max(...vertices.map(node => node.y)) + margin - minY);
    for (const node of vertices) {
      node.x -= minX;
      node.y -= minY;
    }
    return { root, branches, vertices, skills, width, height };
  }

  function drawPixelIcon(name, palette) {
    const size = 20;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.save();
    ctx.scale(size / 24, size / 24);
    ctx.lineWidth = 2.1;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke(new Path2D(ICON_PATHS[name]));
    ctx.restore();
    const rgba = ctx.getImageData(0, 0, size, size).data;
    const pixels = new Uint8Array(size * size);
    for (let i = 0; i < pixels.length; i++) pixels[i] = rgba[i * 4 + 3] >= 115 ? 1 : 0;

    // Отмечаем прозрачную область снаружи, чтобы замкнутые контуры получили заливку.
    const outside = [0];
    pixels[0] = 2;
    for (let i = 0; i < outside.length; i++) {
      const at = outside[i], x = at % size;
      for (const next of [x > 0 ? at - 1 : -1, x < size - 1 ? at + 1 : -1, at - size, at + size]) {
        if (pixels[next] !== 0) continue;
        pixels[next] = 2;
        outside.push(next);
      }
    }

    ctx.clearRect(0, 0, size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const left = x > 0 && pixels[i - 1] === 1, top = pixels[i - size] === 1;
        const right = x < size - 1 && pixels[i + 1] === 1, bottom = pixels[i + size] === 1;
        const pixel = pixels[i];
        if (pixel === 2 && !left && !top && !right && !bottom) continue;
        ctx.fillStyle = palette[pixel === 2 ? 0 : pixel === 0 ? 1 : !top && (!left || bottom) ? 3 : 2];
        ctx.fillRect(x, y, 1, 1);
      }
    }
    return canvas.toDataURL();
  }

  function nodeIcon(name, owner) {
    const key = owner + ":" + name;
    if (!glyphs.has(key)) glyphs.set(key, drawPixelIcon(name, COLORS[owner].pixels));
    return `<img class="up-node-icon up-pixel-glyph" src="${glyphs.get(key)}" alt="" draggable="false">`;
  }

  function skillIcon(node, owner) {
    if (node.id === "hunterMark") return nodeIcon("target", owner);
    return nodeIcon(node.effect.unlockSkill || SKILL_ICONS[node.id] || SKILL_ICONS[node.effect.stat] || "spark", owner);
  }

  function drawLinks(canvas) {
    const ctx = canvas.getContext("2d");
    ctx.scale(2, 2);
    ctx.globalAlpha = 0.95;
    for (const parent of world.vertices) for (const child of parent.children) {
      const fromX = parent.x;
      const fromY = parent.y + (parent === world.root ? Math.sign(child.y - parent.y) * 13 : 0);
      const toX = child.x;
      const middle = (fromX + toX) / 2;
      ctx.strokeStyle = COLORS[child.owner].line;
      ctx.lineWidth = child.kind === "branch" ? 5 : 3.3;
      ctx.setLineDash(child.locked ? [10, 8] : []);
      ctx.beginPath();
      ctx.moveTo(fromX, fromY);
      ctx.bezierCurveTo(middle, fromY, middle, child.y, toX, child.y);
      ctx.stroke();
    }
  }

  function unlockRequirement(node) {
    const parent = S.nodeDef(node.parent);
    return parent.max === 1 ? `Изучите «${parent.name}»`
      : `Нужен ранг ${node.requiresLevel} навыка «${parent.name}» (сейчас ${S.nodeCount(parent.id)})`;
  }

  function renderWorld() {
    return world.vertices.map(vertex => {
      const { owner, kind, x, y, id } = vertex;
      const name = escapeHtml(vertex.name);
      const position = `left:${x - NODE_SIZE / 2}px;top:${y - NODE_SIZE / 2}px`;
      if (kind === "root") {
        return `<div class="up-vertex up-root" style="${position}">${nodeIcon("squad", "raid")}<span class="up-node-label">${name}</span></div>`;
      }
      const theme = COLORS[owner];
      const style = `${position};--branch:${theme.color};--branch-line:${theme.line}`;
      if (kind === "branch") {
        const image = owner === "raid" ? `<img class="up-node-icon" src="${DWR.Assets.assetUrl("coin.png")}" alt="" draggable="false">`
          : `<span class="scr-portrait"><img src="${DWR.Assets.portraitUrl(owner)}" alt="" draggable="false"></span>`;
        return `<div class="up-vertex up-branch" style="${style}">${image}<h3 class="up-node-label">${name}</h3></div>`;
      }
      const node = S.nodeDef(id), count = S.nodeCount(id);
      const buyable = S.nodeBuyable(id);
      const rune = buyable && S.nodeCurrency(id) === "runes";
      const label = count >= node.max && node.max === 1 ? "Изучено" : count + " / " + node.max;
      const state = vertex.locked ? "locked" : count >= node.max ? "full" : count > 0 ? "learned"
        : buyable ? "buyable" : "open";
      const icon = skillIcon(node, owner);
      const active = DWR.nodeHeroSkill(node) ? " up-socket-active" : "";
      const tierLabel = node.tier === 2 ? " · Тир II" : "";
      const availability = vertex.locked ? ` · Закрыто. ${escapeHtml(unlockRequirement(node))}`
        : buyable ? ` · Доступно за ${rune ? "руны" : "монеты"}` : "";
      return `<button class="up-vertex up-socket up-socket-${state}${active}" data-node="${id}" style="${style}"
          aria-label="${name}${tierLabel} · ${label}${availability}" aria-current="${id === selectedId}"
          aria-pressed="${pinned && id === selectedId}" aria-controls="up-details">
          ${node.tier === 2 ? '<span class="up-tier-mark" aria-hidden="true">II</span>' : ""}
          ${icon}${count > 0 ? `<small aria-hidden="true">${count}/${node.max}</small>` : ""}
          ${vertex.locked ? '<span class="up-lock" aria-hidden="true"></span>' : ""}
          ${buyable ? `<img class="up-currency-badge" src="${DWR.Assets.assetUrl(rune ? "rune.png" : "coin.png")}" alt="" draggable="false">` : ""}</button>`;
    }).join("");
  }

  const activePriority = ["preciseShot", "block", "fireball", "massHeal", "bomb", "noiseBomb", "dispel", "fireTornado", "sacrifice", "powerStrike"];
  // Пороги определяют только порядок подсказок. Доступность и цена всегда берутся из состояния игры.
  const rankGoals = [
    { wHp: 2, rDmg: 3, wDmg: 2, healPow: 2 },
    { healPow: 3, wDmg: 3, wHp: 3, potionStock: 1, rSpeed: 1, panelSlots: 1 },
    { wHp: 5, rDmg: 5, wDmg: 4, rSpeed: 2, wArmor: 1, healHaste: 1, healPow: 4, rPrecision: 1 },
    { healPow: 5, rDmg: 6, rSpeed: 3, wDmg: 5, wHp: 6, healWard: 1, wTempo: 1, rHp: 1, pHp: 1, rPrecision: 2, panelSlots: 2 },
    { potionStock: 2, healHaste: 2, fireballUnlock: 1, wArmor: 2, preciseBoss: 1, rSpeed: 4, rDmg: 7, wDmg: 6, wHp: 7, healPow: 6 },
    { rDmg: 8, healHaste: 3, wHp: 8, wTempo: 2, panelSlots: 3, wDmg: 7, rHp: 2, pHp: 2, fireDmg: 2, blockDur: 1, wRageKill: 2, rFocusKill: 2, potionStock: 3 },
    { wHp: 9, rDmg: 9, wDmg: 8, rSpeed: 5, preciseBoss: 2, manaOnKill: 2, manaOnRoom: 2, panelSlots: 4, healPow: 7, healHaste: 4, noiseBombStock: 1, rHp: 3, pHp: 3, wArmor: 3, manaPool: 2, manaRegen: 1 },
    { panelSlots: 5, wHp: 10, rDmg: 10, wDmg: 9, wTempo: 3, potionStock: 4, rSpeed: 6, healPow: 8, rFocusRegen: 1, blockDur: 2, fireDmg: 3, potionStr: 2, noiseBombStock: 2, manaRegen: 3 },
    { rSpeed: 7, healWard: 2, healPow: 9, pHp: 4, rHp: 4, rPrecision: 3, wDmg: 10, wArmor: 4, rFocusRegen: 2, manaOnRoom: 3, wRageRegen: 2, fireDmg: 4 },
    { healPow: 10, preciseBoss: 4, rPrecision: 4, rCrit: 3, wCrit: 3, potionStock: 5, wTempo: 4, blockHeal: 2, healWard: 4, rDmgMastery: 2, wHpMastery: 2, massHealPower: 1, noiseBombStock: 3, fireTornadoDamage: 3, rFocusRegen: 3, rPrecisionMastery: 2, healBarrier: 2, wBossGuard: 2, manaPool: 4, fireDmg: 5, fireballHaste: 4, wDmgMastery: 2, rSpeed: 10 }
  ];

  function renderSuggestions() {
    const choices = new Set();
    function offer(id, target = Infinity) {
      if (choices.size < 3 && world.skills.has(id) && S.nodeCount(id) < target && S.nodeBuyable(id)) choices.add(id);
    }
    for (const id of activePriority) offer(id);
    for (const goal of rankGoals) {
      if (choices.size === 3) break;
      for (const [id, rank] of Object.entries(goal)) offer(id, rank);
    }
    for (const id of world.skills.keys()) offer(id);
    if (!choices.size) return '<p class="up-no-suggestions">Сейчас нет доступных покупок. Выберите навык на карте, чтобы посмотреть условия.</p>';
    return `<section class="up-suggestions" aria-label="Рекомендации">
      <div><strong>Можно изучить</strong><small>Нажмите для просмотра</small></div>
      ${[...choices].map(id => {
        const node = S.nodeDef(id), owner = world.skills.get(id).owner;
        const rune = S.nodeCurrency(id) === "runes";
        return `<button class="btn up-suggestion" data-suggestion="${id}" style="--branch:${COLORS[owner].color}">
          ${skillIcon(node, owner)}<span>${escapeHtml(node.name)}<small>${escapeHtml(world.branches[owner].name)} · ранг ${S.nodeCount(id) + 1} из ${node.max}</small></span>
          <b><img src="${DWR.Assets.assetUrl(rune ? "rune.png" : "coin.png")}" alt="${rune ? "Руны" : "Монеты"}"> ${S.nodePrice(id).toLocaleString("ru-RU")}</b>
        </button>`;
      }).join("")}</section>`;
  }

  function renderDetails() {
    if (!selectedId) return renderSuggestions();
    const node = S.nodeDef(selectedId);
    const skill = world.skills.get(selectedId);
    const { owner, group, subgroup } = skill;
    const path = [world.branches[owner].name, group];
    if (subgroup && subgroup !== group) path.push(subgroup);
    if (node.tier === 2) path.push("Тир II");
    const theme = COLORS[owner];
    const count = S.nodeCount(node.id);
    let action;
    if (skill.locked) {
      action = `<div class="up-requirement up-prerequisite"><strong>Для открытия</strong>${escapeHtml(unlockRequirement(node))}</div>`;
    } else if (count >= node.max) {
      const label = node.effect.stat === "purchasedRunes" ? "Все руны куплены" : "Изучено полностью";
      action = `<div class="up-requirement up-complete">✓ ${label}</div>`;
    } else {
      const price = S.nodePrice(node.id), buyable = S.nodeBuyable(node.id), rune = S.nodeCurrency(node.id) === "runes";
      const label = buyable ? (pinned ? (rune ? "Открыть" : "Купить") : "Закрепите навык")
        : rune ? "Нужна руна" : `Не хватает ${(price - S.data.coins).toLocaleString("ru-RU")}`;
      action = `<button class="btn btn-gold up-buy"${pinned && buyable ? "" : " disabled"}>${label}
        <span><img src="${DWR.Assets.assetUrl(rune ? "rune.png" : "coin.png")}" alt="${rune ? "Руны навыков" : "Монеты"}">${price.toLocaleString("ru-RU")}</span></button>`;
    }
    const upcoming = skill.children.filter(child => child.locked).map(child => S.nodeDef(child.id));
    const nextRank = Math.min(...upcoming.map(child => child.requiresLevel));
    const nextNames = upcoming.filter(child => child.requiresLevel === nextRank).map(child => escapeHtml(child.name));
    const skillId = node.effect.unlockSkill;
    if (skillId && S.hasSkill(skillId)) {
      const slot = S.data.panel.indexOf(skillId);
      const position = slot >= 0 ? `На панели · клавиша ${escapeHtml(S.data.settings.skillHotkeys[slot].label)}`
        : S.data.panel.includes(null) ? "Добавьте в «Панели навыков»" : "Панель полна · замените навык в «Панели навыков»";
      action = `<div class="up-equipped">${action}<small>${position}</small></div>`;
    }
    return `<section class="up-detail" style="--branch:${theme.color};--branch-line:${theme.line}">
      <div class="up-detail-name"><p class="up-detail-path">${path.map(escapeHtml).join(" · ")}</p>
        <h3>${skillIcon(node, owner)}${escapeHtml(node.name)}</h3></div>
      <p class="up-detail-description">${escapeHtml(node.desc)}</p>
      <div class="up-detail-rank">
        <label for="up-rank">Уровень <strong>${count} / ${node.max}</strong></label>
        <progress id="up-rank" max="${node.max}" value="${count}"></progress>
        <button class="btn up-dismiss" type="button" title="Закрыть карточку (Esc)">К подсказкам</button>
      </div>${action}
      ${nextNames.length ? `<p class="up-next"><strong>${nextNames.length === 1 ? "Откроется" : "Откроются"} на ранге ${nextRank}</strong> · ${nextNames.join(" · ")}</p>` : ""}</section>`;
  }

  function bindCamera(screen, initial, showNode) {
    const map = screen.querySelector(".up-map"), canvas = map.querySelector(".up-world");
    const zoomOut = screen.querySelector(".up-zoom-out"), zoomIn = screen.querySelector(".up-zoom-in");
    const zoomStep = 1.2, maxScale = 1.85;
    let press = null, ignoreClick = false;
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const fitScale = () => Math.min(1, (map.clientWidth - 24) / world.width, (map.clientHeight - 24) / world.height);

    function paint() {
      camera.x = clamp(camera.x, 72 - world.width * camera.scale, map.clientWidth - 72);
      camera.y = clamp(camera.y, 72 - world.height * camera.scale, map.clientHeight - 72);
      canvas.style.transform = `translate(${camera.x}px,${camera.y}px) scale(${camera.scale})`;
      zoomOut.disabled = camera.scale <= fitScale() + 1e-6;
      zoomIn.disabled = camera.scale >= maxScale;
    }
    function fitWorld() {
      camera.scale = fitScale();
      camera.x = (map.clientWidth - world.width * camera.scale) / 2;
      camera.y = (map.clientHeight - world.height * camera.scale) / 2;
      camera.overview = true;
      paint();
    }
    function centerOn(x, y, scale) {
      camera.overview = false;
      camera.scale = Math.max(fitScale(), scale);
      camera.x = map.clientWidth / 2 - x * camera.scale;
      camera.y = map.clientHeight / 2 - y * camera.scale;
      paint();
    }
    function startView() {
      // Положение врождённых навыков меняется при раскрытии соседних ветвей.
      const innate = [...world.skills.values()].filter(node => DWR.CONFIG.skills[node.id]?.innate);
      const ys = innate.map(node => node.y);
      const top = Math.min(...ys), bottom = Math.max(...ys);
      const scale = (map.clientHeight - 32) / (bottom - top + NODE_SIZE);
      centerOn(world.root.x, (top + bottom) / 2, Math.min(0.8, Math.max(0.3, scale)));
    }
    function zoomAt(factor, x, y) {
      const next = clamp(camera.scale * factor, fitScale(), maxScale);
      if (next === camera.scale) return;
      camera.overview = false;
      camera.x = x - (x - camera.x) * next / camera.scale;
      camera.y = y - (y - camera.y) * next / camera.scale;
      camera.scale = next;
      paint();
    }
    function zoomAroundCenter(factor) {
      zoomAt(factor, map.clientWidth / 2, map.clientHeight / 2);
    }
    function pointer(e) {
      const bounds = map.getBoundingClientRect();
      const scale = bounds.width / map.offsetWidth;
      return { x: (e.clientX - bounds.left) / scale - map.clientLeft,
        y: (e.clientY - bounds.top) / scale - map.clientTop };
    }
    map.addEventListener("wheel", e => {
      e.preventDefault();
      const { x, y } = pointer(e);
      const factor = Math.exp(-clamp(e.deltaY * (e.deltaMode === 1 ? 16 : 1), -220, 220) * 0.0025);
      zoomAt(factor, x, y);
    }, { passive: false });

    // Мобильное: двумя пальцами — щипковый зум карты, одним — панорамирование.
    // Зум инкрементальный: масштаб меняется маленькими шагами от движения пальцев
    // между событиями, без скачка к отношению с начальным расстоянием. Кламп шага
    // гасит редкие крупные события, не замедляя сам зум.
    const pointers = new Map();
    let pinch = null;
    const PINCH_STEP_LIMIT = 1.1;
    map.addEventListener("pointerdown", e => {
      if (e.button !== 0) return;
      pointers.set(e.pointerId, pointer(e));
      if (pointers.size >= 2) {
        press = null;
        ignoreClick = true;
        map.classList.remove("up-map-panning");
        const [a, b] = [...pointers.values()];
        // Старт щипка: фиксируем позиции пальцев, масштаб не меняем — без прыжка.
        pinch = { ax: a.x, ay: a.y, bx: b.x, by: b.y };
        ignoreClick = true;
        return;
      }
      const { x, y } = pointer(e);
      press = { pointerId: e.pointerId, x, y, cameraX: camera.x, cameraY: camera.y, moving: false };
      ignoreClick = false;
    });
    map.addEventListener("pointermove", e => {
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, pointer(e));
      if (pinch && pointers.size >= 2) {
        const [a, b] = [...pointers.values()];
        const prev = Math.hypot(pinch.ax - pinch.bx, pinch.ay - pinch.by);
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (prev > 0 && dist > 0) {
          const factor = clamp(dist / prev, 1 / PINCH_STEP_LIMIT, PINCH_STEP_LIMIT);
          zoomAt(factor, mid.x, mid.y);
        }
        pinch = { ax: a.x, ay: a.y, bx: b.x, by: b.y };
        return;
      }
      if (!press || press.pointerId !== e.pointerId) return;
      const cursor = pointer(e), dx = cursor.x - press.x, dy = cursor.y - press.y;
      if (!press.moving) {
        if (Math.hypot(dx, dy) < 5) return;
        press.moving = true;
        camera.overview = false;
        ignoreClick = true;
        map.setPointerCapture(e.pointerId);
        map.classList.add("up-map-panning");
      }
      camera.x = press.cameraX + dx;
      camera.y = press.cameraY + dy;
      paint();
    });
    const release = e => {
      if (e) pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      press = null;
      map.classList.remove("up-map-panning");
    };
    map.addEventListener("pointerup", release);
    map.addEventListener("pointercancel", release);
    map.addEventListener("pointerleave", () => { if (!press?.moving) release(); });
    map.addEventListener("dragstart", e => e.preventDefault());
    map.addEventListener("click", e => {
      if (ignoreClick && e.detail > 0) {
        ignoreClick = false;
        e.stopPropagation();
        e.preventDefault();
      }
    }, true);
    map.addEventListener("keydown", e => {
      const offsets = { ArrowLeft: [90, 0], ArrowRight: [-90, 0], ArrowUp: [0, 90], ArrowDown: [0, -90] };
      if (offsets[e.key]) {
        e.preventDefault();
        const [dx, dy] = offsets[e.key];
        camera.overview = false;
        camera.x += dx;
        camera.y += dy;
        paint();
      } else if (e.key === "+" || e.key === "=" || e.key === "-") {
        e.preventDefault();
        zoomAroundCenter(e.key === "-" ? 1 / zoomStep : zoomStep);
      }
    });
    map.addEventListener("focusin", e => {
      if (!e.target.matches("[data-node]:focus-visible")) return;
      const area = map.getBoundingClientRect(), node = e.target.getBoundingClientRect();
      const scale = area.width / map.offsetWidth;
      const dx = node.left < area.left ? area.left - node.left + 12 :
        node.right > area.right ? area.right - node.right - 12 : 0;
      const dy = node.top < area.top ? area.top - node.top + 12 :
        node.bottom > area.bottom ? area.bottom - node.bottom - 12 : 0;
      if (dx || dy) {
        camera.overview = false;
        camera.x += dx / scale;
        camera.y += dy / scale;
        paint();
      }
    });
    zoomOut.addEventListener("click", () => zoomAroundCenter(1 / zoomStep));
    zoomIn.addEventListener("click", () => zoomAroundCenter(zoomStep));
    screen.querySelector(".up-fit").addEventListener("click", fitWorld);
    for (const button of screen.querySelectorAll("[data-branch]")) {
      button.addEventListener("click", event => {
        const branch = world.branches[button.dataset.branch];
        const target = branch.children.reduce((nearest, node) =>
          Math.abs(node.y - branch.y) < Math.abs(nearest.y - branch.y) ? node : nearest);
        // Короткие ветки показываем целиком, на больших сохраняем читаемый размер узлов.
        const nodes = [...world.skills.values()].filter(node => node.owner === branch.owner);
        const top = Math.min(...nodes.map(node => node.y));
        const bottom = Math.max(...nodes.map(node => node.y));
        const scale = (map.clientHeight - 32) / (bottom - top + NODE_SIZE);
        centerOn(target.x, scale >= 0.55 ? (top + bottom) / 2 : branch.y, clamp(scale, 0.55, 0.8));
        const socket = canvas.querySelector(`[data-node="${target.id}"]`);
        if (event.detail === 0) socket.focus({ preventScroll: true });
        showNode(socket);
      });
    }
    if (initial) startView();
    else if (camera.overview) fitWorld();
    else paint();
    return node => centerOn(node.x, node.y, 0.9);
  }

  function bindHelp(page) {
    const button = page.querySelector(".up-help-button"), toast = page.querySelector(".up-help-toast");
    let timeout;
    function show(visible) {
      clearTimeout(timeout);
      toast.hidden = !visible;
      button.setAttribute("aria-expanded", String(visible));
      if (visible) timeout = setTimeout(() => show(false), 8000);
    }
    button.addEventListener("click", () => show(toast.hidden));
    page.addEventListener("keydown", event => {
      if (event.key === "Escape" && !toast.hidden) {
        event.preventDefault();
        show(false);
      }
    });
  }

  function resetDialog() {
    const { cost, invested, purchasedRunes, hasPurchases, affordable } = S.skillResetInfo();
    return `<dialog class="scr-dialog" id="up-reset-dialog" aria-labelledby="up-reset-title" aria-describedby="up-reset-cost up-reset-refund">
      <form method="dialog">
        <header class="scr-dialog-header">
          <h2 class="scr-h2" id="up-reset-title">Сбросить навыки?</h2>
          <button class="btn scr-dialog-close" aria-label="Закрыть подтверждение"></button>
        </header>
        <div class="scr-confirm-description up-reset-description">
          <p id="up-reset-cost">Стоимость сброса — <strong>${cost.toLocaleString("ru-RU")} монет</strong>.</p>
          <p id="up-reset-refund">${hasPurchases
            ? `Возврат вложений — монеты <strong>${invested.coins.toLocaleString("ru-RU")}</strong> · руны <strong>${invested.runes.toLocaleString("ru-RU")}</strong>.
              ${purchasedRunes ? `<br>Купленные руны будут списаны (<strong>${purchasedRunes.toLocaleString("ru-RU")}</strong>).` : ""}
              <br>Панель навыков вернётся к стартовой.`
            : "В дереве пока нет покупок для сброса."}</p>
          ${hasPurchases && !affordable ? "<p class='up-reset-shortfall'>На балансе недостаточно монет для оплаты сброса.</p>" : ""}
        </div>
        <footer class="scr-dialog-footer scr-confirm-actions">
          <button class="btn" autofocus>Отмена</button>
          <button class="btn btn-gold up-confirm-reset" type="button" ${hasPurchases && affordable ? "" : "disabled"}>Сбросить</button>
        </footer>
      </form>
    </dialog>`;
  }

  function redraw() {
    let previous = world?.skills.get(selectedId) ?? world?.root;
    world = layoutWorld();
    if (selectedId && !world.skills.has(selectedId)) {
      selectedId = null;
      pinned = false;
      previous = null;
    }
    if (previous && !camera.overview) {
      // При открытии ветви выбранный узел остаётся на том же месте экрана.
      const anchor = world.skills.get(selectedId) ?? world.root;
      camera.x += (previous.x - anchor.x) * camera.scale;
      camera.y += (previous.y - anchor.y) * camera.scale;
    }
    const el = document.getElementById("screen-upgrade");
    el.innerHTML = `
      <main class="up-page up-tree-page">
        <header class="up-header">
          <h2 class="scr-h2">Дерево навыков</h2>
          <div class="up-branches" role="group" aria-label="Перейти к ветке">
            ${Object.entries(world.branches).map(([owner, branch]) =>
              `<button class="btn" data-branch="${owner}" style="--branch:${COLORS[owner].color}">${escapeHtml(branch.name)}</button>`).join("")}
          </div>
          <div class="up-map-controls" role="group" aria-label="Управление картой">
            <div class="up-zoom-controls" role="group" aria-label="Масштаб">
              <button type="button" class="btn up-zoom-out" aria-label="Уменьшить масштаб" title="Уменьшить масштаб"><span class="up-zoom-icon" aria-hidden="true"></span></button>
              <button type="button" class="btn up-zoom-in" aria-label="Увеличить масштаб" title="Увеличить масштаб"><span class="up-zoom-icon" aria-hidden="true"></span></button>
            </div>
            <button type="button" class="btn up-fit">Вся карта</button>
            <div class="up-help">
              <button type="button" class="btn up-help-button" aria-label="Как управлять картой" aria-controls="up-help-toast" aria-expanded="false">?</button>
              <div class="up-help-toast" id="up-help-toast" role="status" hidden>
                <p>Кнопки «−», «+» и колесо мыши меняют масштаб.</p>
                <p>Зажмите ЛКМ и потяните, чтобы переместиться.</p>
                <p>ЛКМ закрепляет карточку. ПКМ или Esc возвращает подсказки.</p>
              </div>
            </div>
          </div>
          <div class="up-header-right">
            <div class="up-wallet" role="group" aria-label="Баланс">
              <span class="up-balance"><img src="${DWR.Assets.assetUrl("coin.png")}" alt=""> <b>${S.data.coins}</b> монет</span>
              <span class="up-balance up-balance-runes" title="Руны открывают активные навыки. Их можно получить из сундуков или купить в ветке «Рейд»"><img src="${DWR.Assets.assetUrl("rune.png")}" alt="">Руны <b>${S.data.runes}</b></span>
            </div>
            <button type="button" class="btn up-reset" title="Сброс навыков" aria-label="Сброс навыков"
              aria-haspopup="dialog" aria-controls="up-reset-dialog">
              <img src="${DWR.Assets.assetUrl("menu-skill-reset.png")}" alt="">
            </button>
            <button class="btn up-back">Назад</button>
          </div>
        </header>
        <div class="up-details" id="up-details">${renderDetails()}</div>
        <div class="up-map" tabindex="0" role="region" aria-label="Карта навыков">
          <div class="up-world" style="width:${world.width}px;height:${world.height}px;--node-size:${NODE_SIZE}px">
            <canvas class="up-links" aria-hidden="true" width="${world.width * 2}" height="${world.height * 2}"></canvas>${renderWorld()}
          </div>
        </div>
      </main>
      ${resetDialog()}`;
    el.querySelector(".up-map").style.setProperty("--up-map-background", `url("${BACKGROUND_URL}")`);
    drawLinks(el.querySelector(".up-links"));
    const page = el.querySelector(".up-tree-page");
    bindHelp(page);
    el.querySelector(".up-back").addEventListener("click", () => DWR.showScreen("location"));
    const confirmReset = el.querySelector("#up-reset-dialog");
    el.querySelector(".up-reset").addEventListener("click", () => confirmReset.showModal());
    confirmReset.querySelector(".up-confirm-reset").addEventListener("click", () => {
      if (!S.resetSkills()) return;
      confirmReset.close();
      selectedId = null;
      pinned = false;
      world = null;
      redraw();
      el.querySelector(".up-reset").focus({ preventScroll: true });
    });
    const details = el.querySelector(".up-details");
    const mapWorld = el.querySelector(".up-world");
    const centerSkill = bindCamera(el, !previous, showNode);
    function showNode(socket, pin = false) {
      if (!socket || (selectedId === socket.dataset.node && pinned === pin)) return;
      const previous = mapWorld.querySelector('[aria-current="true"]');
      previous?.setAttribute("aria-current", "false");
      previous?.setAttribute("aria-pressed", "false");
      selectedId = socket.dataset.node;
      pinned = pin;
      socket.setAttribute("aria-current", "true");
      socket.setAttribute("aria-pressed", pin);
      details.innerHTML = renderDetails();
    }
    mapWorld.addEventListener("pointermove", event => {
      if (!event.movementX && !event.movementY) return;
      if (!pinned && event.pointerType !== "touch" && event.buttons === 0) showNode(event.target.closest("[data-node]"));
    });
    mapWorld.addEventListener("focusin", event => {
      if (!pinned && event.target.matches("[data-node]:focus-visible")) showNode(event.target);
    });
    mapWorld.addEventListener("click", event => {
      const socket = event.target.closest("[data-node]");
      if (!socket) return;
      showNode(socket, true);
      if (event.detail === 0) details.querySelector(".up-buy:not(:disabled)")?.focus({ preventScroll: true });
    });
    function unpinNode(event) {
      if (!selectedId) return;
      event.preventDefault();
      const socket = mapWorld.querySelector('[aria-current="true"]');
      socket?.setAttribute("aria-current", "false");
      socket?.setAttribute("aria-pressed", "false");
      selectedId = null;
      pinned = false;
      details.innerHTML = renderDetails();
      (details.querySelector(".up-suggestion") || page.querySelector(".up-map")).focus({ preventScroll: true });
    }
    page.addEventListener("contextmenu", unpinNode);
    page.addEventListener("keydown", event => {
      if (event.key === "Escape" && !event.defaultPrevented && !confirmReset.open) unpinNode(event);
    });
    details.addEventListener("click", event => {
      if (event.target.closest(".up-dismiss")) return unpinNode(event);
      const suggestion = event.target.closest("[data-suggestion]");
      if (suggestion) {
        const id = suggestion.dataset.suggestion;
        const socket = mapWorld.querySelector(`[data-node="${id}"]`);
        showNode(socket, true);
        centerSkill(world.skills.get(id));
        const focus = event.detail === 0 ? details.querySelector(".up-buy:not(:disabled)") : socket;
        (focus || socket).focus({ preventScroll: true });
        return;
      }
      if (!pinned || !event.target.closest(".up-buy") || !S.buyNode(selectedId)) return;
      redraw();
      (el.querySelector(".up-buy:not(:disabled)") || el.querySelector('[data-node][aria-current="true"]')).focus({ preventScroll: true });
    });
  }

  function openTree() {
    selectedId = null;
    pinned = false;
    redraw();
  }
  return { redraw: openTree, preloadBackground };
})();
