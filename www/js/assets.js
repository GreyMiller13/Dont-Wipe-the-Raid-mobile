// DWR :: assets.js — загрузка производственных ассетов из assets/out/ (сборка: scripts/build_sprites.py).
// Общие ресурсы можно подготовить в фоне, ресурсы сцены загружаются по комнатам.
"use strict";
window.DWR = window.DWR || {};

DWR.Assets = (function () {
  const DIR = "assets/out/";
  // Версии загрузчика и графики независимы, чтобы обновление кода не сбрасывало кэш спрайтов.
  const versions = new URL(document.currentScript.src).searchParams;
  const version = versions.get("art"), heroVersion = versions.get("hero");
  const menuVersion = versions.get("menu"), cityVersion = versions.get("city"), knightVersion = versions.get("knight");
  const bookVersion = versions.get("book"), ancientVersion = versions.get("ancient");
  const HEROES = ["warrior", "priest", "ranger"];
  const HERO_ATLASES = {
    warrior: ["walk", "attack", "death"],
    priest: ["death"],
    ranger: ["attack", "death"]
  };

  const img = {}, frames = {}, enemyLayers = {}, icons = {}, statusIcons = {}, walk = {}, falls = {};
  const loads = new Map();
  const backgroundQueue = new Set();
  const BACKGROUND_LIMIT = 2;
  let backgroundActive = 0;
  let ready = false;

  function startImage(entry, priority) {
    backgroundQueue.delete(entry);
    entry.started = true;
    entry.background = priority === "low";
    if (entry.background) backgroundActive++;
    entry.image.fetchPriority = priority;
    entry.image.src = entry.url;
  }

  function drainBackgroundQueue() {
    while (backgroundActive < BACKGROUND_LIMIT && backgroundQueue.size) {
      startImage(backgroundQueue.values().next().value, "low");
    }
  }

  function loadImage(src, priority) {
    const url = new URL(assetUrl(src), document.baseURI).href;
    const cached = loads.get(url);
    if (cached) {
      if (priority === "high") {
        // Затребованный игрой файл получает тот же объект и сразу выходит из фоновой очереди.
        if (!cached.started) startImage(cached, priority);
        else if (!cached.image.complete) cached.image.fetchPriority = priority;
      }
      return cached;
    }

    const image = new Image();
    const loaded = new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
    });
    const entry = { image, url, started: false, background: false };
    const decoded = loaded.then(() => image.decode()).catch(() => {
      loads.delete(url);
      throw new Error("Не удалось загрузить изображение " + url);
    }).finally(() => {
      if (entry.background) {
        backgroundActive--;
        drainBackgroundQueue();
      }
    });
    entry.decoded = decoded;
    loads.set(url, entry);
    if (priority === "low") {
      backgroundQueue.add(entry);
      drainBackgroundQueue();
    } else startImage(entry, priority);
    return entry;
  }
  function assetUrl(src) {
    const revision = /^\.\.\/backgrounds\/dragon-city-\d{2}\.webp$/.test(src) ? cityVersion ?? version
      : /^\.\.\/(?:backgrounds\/ancient-magic-|sprites\/ancient-magic\/)/.test(src) ? ancientVersion ?? version
      : src === "swampKnight.webp" ? knightVersion ?? version
      : src === "lich-book.webp" ? bookVersion ?? version
      : src === "coin.png" ? "2"
      : src.startsWith("menu-") ? menuVersion ?? version
      : /^(warrior|ranger|priest)(?:-|\.png$)/.test(src) ? heroVersion ?? version : version;
    return DIR + src + (revision ? "?v=" + encodeURIComponent(revision) : "");
  }
  const iconFile = id => DWR.CONFIG.skills[id]?.icon ?? "skills/" + id + ".webp";
  const portraitFile = id => HEROES.includes(id) ? id + "-v2-portrait.webp" : id + ".png";
  const roomFile = art => typeof art === "string" ? "../backgrounds/" + art + ".webp" : "room" + art + ".jpg";
  const roomUrl = room => assetUrl(roomFile(room.art ?? room.id));

  function loadGroup(priority) {
    const pending = new Set();
    function add(target, id, src) {
      const { image, decoded } = loadImage(src, priority);
      pending.add(decoded);
      target[id] = image;
    }
    return {
      add,
      sprite: (id, src = id + ".png") => add(img, id, src),
      complete: () => Promise.all(pending)
    };
  }

  function encounterKinds(room) {
    const enemies = DWR.CONFIG.enemies;
    const kinds = new Set(room.enemies);
    if (room.fusion) kinds.add(room.fusion);
    // Set обходит и добавленные при обходе виды, в том числе призывы призванных врагов.
    for (const kind of kinds) {
      const { dragon, summon, packCall } = enemies[kind];
      if (dragon?.summon) kinds.add(dragon.summon.minion);
      for (const minion of summon?.waves?.flat() ?? summon?.minions ?? []) kinds.add(minion);
      for (const minion of packCall?.minions ?? []) kinds.add(minion);
    }
    return kinds;
  }

  function loadEnemy(group, kind, enemy) {
    if (DWR.LichCastleMotion.has(kind)) {
      for (const id of DWR.LichCastleMotion.files(kind)) group.sprite(id, DWR.LichCastleMotion.file(id));
    } else if (DWR.FrostPassSprites?.has(kind)) {
      for (const id of DWR.FrostPassSprites.files(kind)) group.sprite(id, DWR.FrostPassSprites.file(id));
    } else if (DWR.AncientMagicMotion.has(kind)) {
      for (const id of DWR.AncientMagicMotion.files(kind)) group.sprite(id, DWR.AncientMagicMotion.file(id));
    } else if (enemy.city) {
      for (const id of DWR.CityMotion.files(kind)) group.sprite(id, DWR.CityMotion.file(id));
    } else if (enemy.rift) {
      group.sprite(kind, DWR.RiftMotion.atlasFile(kind));
    } else if (enemy.motion) {
      for (const model of enemy.motion) group.sprite(model, DWR.ForgeMotion.atlasFile(model));
    } else if (enemy.spritePoses) {
      group.sprite(kind, kind + "-poses.png");
      if (enemy.fall) group.add(falls, kind, kind + "-fall.png");
    } else {
      group.sprite(kind);
      const layers = enemyLayers[kind] ??= {};
      group.add(layers, "body", kind + "-body.png");
      group.add(layers, "arm", kind + "-arm.png");
      if (!enemy.escape) group.add(falls, kind, kind + "-fall.png");
    }
  }

  function loadHeroAtlas(group, id, action) {
    group.sprite(id + "-" + action, id + "-v2-" + action + ".webp");
  }

  function loadFrames(group, id, count) {
    const clip = frames[id] ??= [];
    for (let i = 0; i < count; i++) group.add(clip, i, id + "-f" + (i + 1) + ".png");
  }

  function loadStatusIcon(group, id) {
    const file = DWR.CONFIG.effects[id]?.icon;
    if (file) group.add(statusIcons, id, file);
  }

  function loadRaidInterface(group, panel) {
    group.sprite("map-boss");
    group.sprite("map-chest");
    group.sprite("coin");
    group.sprite("cursor-target");
    for (const id of HEROES) {
      group.sprite(id, portraitFile(id));
      loadHeroAtlas(group, id, "idle");
    }
    for (const id of new Set(panel)) group.add(icons, id, iconFile(id));
  }

  function loadPartyMotion(group, equipped, combat) {
    loadHeroAtlas(group, "priest", "walk");
    loadHeroAtlas(group, "ranger", "walk");
    if (equipped.has("heal") || equipped.has("dispel") || equipped.has("massHeal")) {
      loadHeroAtlas(group, "priest", "heal");
    }
    if (equipped.has("heal")) loadStatusIcon(group, "healWard");
    if (!combat) return;

    for (const [id, actions] of Object.entries(HERO_ATLASES)) {
      for (const action of actions) loadHeroAtlas(group, id, action);
    }
    group.sprite("arrow");
    group.add(icons, "potion", iconFile("potion"));
    if (equipped.has("hunterMark")) loadStatusIcon(group, "hunterMark");
    if (equipped.has("fireball") || equipped.has("fireTornado")) loadHeroAtlas(group, "priest", "fire-cast");
    if (equipped.has("multishot")) {
      loadHeroAtlas(group, "ranger", "multishot");
      group.sprite("arrow-multishot");
    }
    if (equipped.has("preciseShot")) {
      loadHeroAtlas(group, "ranger", "precise");
      group.sprite("arrow-precise");
    }
  }

  function loadRaidAssets(group, kinds) {
    const panel = DWR.State.data.panel.filter(id => DWR.CONFIG.skills[id]);
    const equipped = new Set(panel.filter(DWR.State.hasSkill));
    const combat = !kinds || kinds.size > 0;
    loadRaidInterface(group, panel);
    loadPartyMotion(group, equipped, combat);
    if (!combat) return;

    const enemies = Array.from(kinds ?? [], kind => DWR.CONFIG.enemies[kind]);
    const cityFireball = enemies.some(enemy => enemy.attack?.projectile === "cityFireball");
    const riftFireball = enemies.some(enemy => enemy.rift?.moves?.includes("fireball"));
    if (equipped.has("fireball") || cityFireball) loadFrames(group, "fireball-flight", 3);
    if (equipped.has("fireball") || equipped.has("fireTornado") || equipped.has("bomb") || cityFireball || riftFireball) {
      loadFrames(group, "fireball-impact", 5);
    }
  }

  async function preload({ priority = "low" } = {}) {
    const group = loadGroup(priority);
    loadRaidAssets(group);
    await group.complete();
    ready = true;
  }

  async function preloadRoom(index, { priority = "high" } = {}) {
    const { rooms, enemies, locations } = DWR.CONFIG;
    const room = rooms[index];
    if (!room) throw new RangeError("Неизвестная комната " + index);
    const group = loadGroup(priority);
    const art = room.art ?? room.id;
    const kinds = encounterKinds(room);
    const diary = kinds.has("swampLich") && !DWR.State.data.lichDiaryFound;
    group.sprite("room" + art, roomFile(art));
    for (const kind of kinds) {
      const enemy = enemies[kind];
      loadEnemy(group, kind, enemy);
      if (enemy.buff) loadStatusIcon(group, enemy.buff.id);
    }
    if (kinds.has("castleLich")) {
      for (const id of ["lich-amulet", "lich-amulet-broken"]) {
        group.sprite(id, "../sprites/lich-castle/" + id + ".webp");
      }
    }
    if (room.chest) {
      group.sprite("chest-v2");
      group.sprite("rune");
      if (index === locations.ancientMagic.treasure && !DWR.State.data.lichDiaryDeciphered) {
        group.sprite("rune-manuscript", "rune-manuscript.webp");
      }
    }
    if (diary) group.sprite("lich-book", "lich-book.webp");
    loadRaidAssets(group, kinds);
    await group.complete();
    ready = true;

    if (diary) {
      const comic = loadImage("../backgrounds/lich-book-comic.webp", "low");
      img["lich-book-comic"] = comic.image;
      // Комикс понадобится при подборе книги. Экран повторит загрузку при необходимости.
      comic.decoded.catch(() => {});
    }
  }

  return {
    img, frames, enemyLayers, icons, statusIcons, walk, falls, assetUrl, roomUrl, preload, preloadRoom,
    iconUrl: id => assetUrl(iconFile(id)),
    portraitUrl: id => assetUrl(portraitFile(id)),
    get ready() { return ready; }
  };
})();
