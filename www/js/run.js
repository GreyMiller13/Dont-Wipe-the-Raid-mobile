// DWR :: run.js — сцена забега: комнаты, fade-переходы, лут, сундук, легенда, бургер-меню, отрисовка.
// Симуляция — в sim.js; ввод — в input.js (вызывает Run.onMouse*); панель — panel.js.
"use strict";
window.DWR = window.DWR || {};

DWR.Run = (function () {
  const CV = () => DWR.CONFIG.canvas;
  const FLOOR = 540;                 // линия пола в координатах боя
  const BASE_BOARD_WIDTH = 960;
  const BOARD = { x: 286, y: 108, w: BASE_BOARD_WIDTH, h: 443, scale: 0.75 };
  let extraWidth = 0;
  const screenWidth = () => CV().w + extraWidth;
  const arenaEdge = () => extraWidth / (2 * BOARD.scale);
  const ROOM_CONTROL_SIZE = 72;
  const NEXT = { x: BOARD.x + BOARD.w - 24 - ROOM_CONTROL_SIZE, y: BOARD.y + (BOARD.h - ROOM_CONTROL_SIZE) / 2,
    w: ROOM_CONTROL_SIZE, h: ROOM_CONTROL_SIZE };
  const RETREAT = { ...NEXT, x: BOARD.x + 24 };
  const NEXT_LABEL = { x: NEXT.x - 8, y: NEXT.y + NEXT.h - 9, w: NEXT.w + 16, h: 21 };
  const RETREAT_LABEL = { ...NEXT_LABEL, x: RETREAT.x - 8 };
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const BURGER = { x: 1130, y: 37, w: 116, h: 42 };
  const HEADER_CONTROL_Y = BURGER.y + BURGER.h / 2;
  const MAP_STEP = 30;
  const firstMapX = roomCount => BURGER.x - 32 - (roomCount - 1) * MAP_STEP;
  const RETREAT_CONFIRM = {
    yes: { x: 444, y: 368, w: 188, h: 50 },
    no: { x: 648, y: 368, w: 188, h: 50 }
  };
  const PARTY = {
    warrior: ["Ярость", "rage", "#754136"],
    priest: ["Мана", "mana", "#465b95"],
    ranger: ["Фокус", "focus", "#546638"]
  };
  const PARTY_CARD = { x: 34, y: BOARD.y, w: 230, h: 100 };
  const PARTY_GAP = 5;
  const PRIEST_CARD_EXTRA = 12;
  const partyCard = i => ({
    ...PARTY_CARD,
    y: PARTY_CARD.y + i * (PARTY_CARD.h + PARTY_GAP) + (i > 1 ? PRIEST_CARD_EXTRA : 0),
    h: PARTY_CARD.h + (i === 1 ? PRIEST_CARD_EXTRA : 0)
  });
  const LOOT_CARD = { ...partyCard(Object.keys(PARTY).length), h: 53 };
  const SPEED_CARD_Y = LOOT_CARD.y + LOOT_CARD.h + PARTY_GAP;
  const SPEED_BUTTONS = [1, 1.5, 2, 2.5].map((speed, index) => ({
    speed, x: PARTY_CARD.x + 9 + index * 54, y: SPEED_CARD_Y + 23, w: 49, h: 28
  }));
  const partyNumber = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });
  const LOOT_ART = {
    coin: { size: 40, reach: 43, color: "#ffd07b" },
    potion: { size: 52, reach: 49, color: "#ff938a" },
    "lich-book": { size: 94, height: 66, floorOffset: 12, reach: 53, color: "#ffd092", prompt: "Открыть книгу лича" },
    "rune-manuscript": { size: 96, height: 64, floorOffset: 8, reach: 54, color: "#ffe2a6", prompt: "Подобрать манускрипт" }
  };
  const lootFloorY = art => FLOOR + 2 + (art.floorOffset ?? 0);
  const POTION_PICKUP_DELAY = 0.24;
  const PICKUP_REACH = 64, SWIPE_REACH = 90;
  const MARCH_SPEED = 195, MARCH_GATHER_SPEED = 350, MARCH_GAP = 100;
  const ICE_GROW = 0.42, ICE_THAW = 0.62, ICE_IMPACT = 0.4, GROUND_IMPACT = 0.46;
  const ICE_BLOCK = new Path2D("M-76 -8 -81 -86 -58 -167 -20 -217 23 -214 65 -173 82 -102 74 -14 51 2 -55 2Z");
  const ICE_FACETS = [
    [new Path2D("M-76 -8 -81 -86 -58 -167 -37 -148 -42 -54 -55 2Z"), "#5ab1ec8a"],
    [new Path2D("M-58 -167 -20 -217 23 -214 41 -184 -37 -148Z"), "#d0f5ffad"],
    [new Path2D("M41 -184 65 -173 82 -102 74 -14 51 2 51 -77Z"), "#4f9ee69c"],
    [new Path2D("M-37 -148 41 -184 51 -77 13 -52 -42 -54Z"), "#6ad3ef3d"],
    [new Path2D("M-55 2 -42 -54 13 -52 51 -77 51 2Z"), "#a0e1ff4e"]
  ];
  const CAST_ART = {
    smash: ["Удар по земле", "#ffd29a", "m5 4 5 1 9 10-4 4L5 9zM3 20h5m12-3 2 2m-11 0-2 3"],
    buff: ["Некротическое усиление", "#edc286", "M12 21V3l-6 6m6-6 6 6M4 19v-5m16 5v-5"],
    howl: ["Вой", "#ffe1a5", "M3 10h4l5-5v14l-5-5H3zm13-2q4 4 0 8m3-11q7 7 0 14"],
    frost: ["Заморозка", "#bceaff", null],
    orcWarCry: ["Боевой клич", "#ffa55c", "M3 10h4l5-5v14l-5-5H3zm13-2q4 4 0 8m3-11q7 7 0 14"],
    orcGuard: ["Поднять щит", "#a8cce7", "M12 3l8 3v6q0 6-8 9-8-3-8-9V6zM12 7v9m-3-5h6"],
    cityGuard: ["Заслон щитом", "#a8cce7", "M12 3l8 3v6q0 6-8 9-8-3-8-9V6zM12 7v9m-3-5h6"],
    cityTornado: ["Огненный вихрь", "#ffae62", "M3 5c0 5 18 5 18 0M6 11c0 5 12 5 12 0M9 17c0 4 6 4 6 0"],
    dragonBreath: ["Огненное дыхание", "#ffae62", "M20 11l-5 2-4-4-4 1-3-4m15 8-6 2-7-2-3 2m15 0-4 4H9"],
    dragonSummon: ["Призыв дракончиков", "#ffd092", "M3 7l4-2 5 4 5-4 4 2M4 13l4-2 4 4 4-4 4 2M6 19l3-2 3 3 3-3 3 2"],
    bloodlust: ["Жажда крови", "#fb7969", "M12 3c0 4 7 10 7 14a7 7 0 0 1-14 0c0-4 7-10 7-14zM8 17q0 3 3 4"],
    hammerStun: ["Оглушающий удар", "#ffcf7b", "M4 8l4-5 7 5-4 5zM13 11l7 8-2 2-7-8M3 16l3-1m1 5 2-2"],
    furnace: ["Выброс горна", "#ff9860", "M12 3c3 4 1 6 5 7l2-3c2 4 4 8 0 12-4 4-12 2-14-2-2-4 0-7 3-10 0 3 2 4 3 2 1-2 0-4 1-6z"],
    dispel: ["Рассеивание", "#a8f2f0", "M3 17 19 3m-4 0h4v4M5 7l2 3m10 4 3 2M8 19l1 2"],
    massHeal: ["Массовое восстановление", "#ffeab3", "M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z"],
    fireTornado: ["Огненный смерч", "#ffae62", "M3 5c0 5 18 5 18 0M6 11c0 5 12 5 12 0M9 17c0 4 6 4 6 0"],
    frostBolt: ["Ледяной шар", "#83dfff", null],
    packCall: ["Призыв стаи", "#f6d697", "M4 20l5-8 3 2 3-2 5 8M7 6l3 2m4 0 3-2m-5-3v4"],
    yetiRoar: ["Оглушающий рёв", "#deb2f7", "M3 10h4l5-5v14l-5-5H3zm13-2q4 4 0 8m3-11q7 7 0 14"],
    yetiSlam: ["Удар о землю", "#ffac80", "M4 9l4-6 7 5-4 5zM13 11l7 8-2 2-7-8M3 16l3-1m1 5 2-2"],
    iceVortex: ["Ледяной вихрь", "#b0c7ff", "M3 5c0 5 18 5 18 0M6 11c0 5 12 5 12 0M9 17c0 4 6 4 6 0"],
    iceBreath: ["Ледяное дыхание", "#7af5e6", "M20 11l-5 2-4-4-4 1-3-4m15 8-6 2-7-2-3 2m15 0-4 4H9"],
    riftBoulder: ["Бросок валуна", "#e1ccaf", "M3 15l4-8 8-3 6 7-2 8-9 2zM7 7l4 7 8 5m-8-5 10-3"],
    riftPetrify: ["Окаменение", "#e1ccaf", "M3 20V9l7-6 8 2 3 7v8zM10 3l-1 9 5 8m-5-8 9-7"],
    riftBurrow: ["Уход под землю", "#ffb077", "M3 20h18M12 3v12m-5-5 5 5 5-5"],
    riftSpike: ["Земляной кол", "#dbc5a7", "M9 20l2-8 3-9 2 12 2 5zM3 20h18"],
    riftCloak: ["Огненный плащ", "#ff9860", "M5 20l2-7-1-4 4 3 3-9 4 9 2-2 1 10m-15 0h15"],
    summon: ["Призыв скелетов", "#d1b0fb", "M7 20v-4l-3-2V8l3-4h10l3 4v6l-3 2v4zM8 10h2m4 0h2m-6 6v4m4-4v4"],
    raise: ["Поднятие скелета", "#d1b0fb", "M4 20h16M7 14l5-5 5 5M7 8l5-5 5 5m-5 1v8"],
    swampSummon: ["Призыв нежити", "#d1a7ff", "M3 21l5-9 4 3 3-8 6 14M12 8V3m-5 7L4 6m15 5 2-4"],
    swampMark: ["Печать могилы", "#ee9eef", "M12 3l8 9-8 9-8-9zm0 5v8m-3-5h6"],
    swampVolley: ["Погребальный залп", "#ffb27d", "M3 6l17 6M3 12h17M3 18l17-6m-6-3 6 3-6 3"],
    swampReflect: ["Отражение урона", "#e0e6ea", "M12 3l7 3v6q0 5-7 9-7-4-7-9V6zM8 15l8-7m-4 0h4v4"],
    dryadSpore: ["Бросок спор", "#e2ce74", "M11 19c-4-1-7-6-4-10 3-5 12-5 12 1 0 4-5 9-8 9zM9 16l7-6M7 5l-2-2m-1 9H2"],
    dryadVines: ["Опутывающие лианы", "#99c579", "M6 21q9-4 2-10T15 3M9 17q8-9 11-5M8 11q-7-1-5-6m12 4 5-4"],
    sentinelDischarge: ["Электрический разряд", "#a8dfff", "M13 2 5 14h6l-1 8 9-12h-6z"],
    silverSentinelDash: ["Рывок", "#a8dfff", "M2 6h11m-7 6h14m-6-5 6 5-6 5M2 18h11"],
    silverSentinelSword: ["Удар мечом", "#a8dfff", "M4 20l5-5m-2-2 4 4m-3-3L18 4l2 0v2L10 16"],
    silverSentinelBeam: ["Луч по всей арене", "#a8dfff", "M3 12h18m-5-5 5 5-5 5M8 7l-5 5 5 5"],
    silverSentinelDischarge: ["Электрический разряд", "#a8dfff", "M13 2 5 14h6l-1 8 9-12h-6z"],
    silverSentinelRepair: ["Ремонт брони", "#9fe4d6", "M12 3l8 3v6q0 6-8 9-8-3-8-9V6zM12 8v8m-4-4h8"],
    sentinelBreath: ["Огненное дыхание", "#ffae62", "M20 11l-5 2-4-4-4 1-3-4m15 8-6 2-7-2-3 2m15 0-4 4H9"],
    sealEmpower: ["Усиление дозорного", "#fad382", "M12 3l8 9-8 9-8-9zm0 13V8m-3 3 3-3 3 3"],
    sealHeal: ["Ремонт дозорного", "#a9e39b", "M12 4v16M4 12h16M5 8l3-3m8 14 3-3M5 16l3 3m8-14 3 3"],
    sealBeam: ["Некротический луч", "#d9a8ff", "M4 18 20 6m-6 0h6v6M5 12l-2-2m10 9 2 2"],
    sealDeathBurst: ["Взрыв смотрителя", "#ffae72", "M12 3l2 6 6-2-3 5 4 4-6-1-3 6-2-6-7 1 5-4-3-6 5 3z"]
  };
  for (const art of Object.values(CAST_ART)) if (art[2]) art[2] = new Path2D(art[2]);
  CAST_ART.swampSmash = ["Сокрушающий удар", ...CAST_ART.smash.slice(1)];
  CAST_ART.plagueBurst = ["Чумной взрыв", "#bfdd62", CAST_ART.sealDeathBurst[2]];
  CAST_ART.bansheeScream = ["Крик банши", "#b8e3f0", CAST_ART.howl[2]];
  CAST_ART.bansheeTeleport = ["Исчезновение", "#c5b7f2", CAST_ART.dispel[2]];
  CAST_ART.raiseUndead = ["Поднятие нежити", ...CAST_ART.raise.slice(1)];
  CAST_ART.lifeDrain = ["Похищение жизни", "#d4a0ed", CAST_ART.sealBeam[2]];
  const CASTLE_FX_DURATION = { plagueAura: 0.26, plagueBurst: 0.65, bansheeScream: 0.7, bansheeTeleport: 0.65, bansheeDrain: 0.45 };
  const brokenShield = new Path2D("M5 5l6-2-1 6 3 2-3 4 2 6c-5-2-8-6-8-10zm9-2 6 2v6c0 4-2 7-5 9l-1-5 3-4-4-3z");
  const STATUS_PATH = {
    orcWarCry: CAST_ART.orcWarCry[2], orcGuard: CAST_ART.orcGuard[2],
    orcExposed: brokenShield, dragonExposed: brokenShield,
    bleeding: new Path2D("M12 3c0 4 7 10 7 14a7 7 0 0 1-14 0c0-4 7-10 7-14zM8 17q0 3 3 4"),
    healBarrier: new Path2D("M12 3l8 3v5q0 7-8 10-8-3-8-10V6zM12 7v8m-4-4h8"),
    burning: CAST_ART.furnace[2], ember: CAST_ART.furnace[2], whelpBurn: CAST_ART.furnace[2],
    bloodlust: CAST_ART.bloodlust[2], kragRage: CAST_ART.hammerStun[2],
    riftBurn: CAST_ART.furnace[2], riftCloakBurn: CAST_ART.furnace[2],
    riftStone: CAST_ART.riftPetrify[2], riftImpaled: CAST_ART.riftSpike[2], riftCloak: CAST_ART.riftCloak[2],
    sacrifice: new Path2D("M12 3l8 3v6q0 6-8 9-8-3-8-9V6zm0 13-4-4q-3-4 1-4 2 0 3 2 1-2 3-2 4 0 1 4z"),
    swampMark: CAST_ART.swampMark[2], swampReflect: CAST_ART.swampReflect[2],
    swampSleep: new Path2D("M14 3a9 9 0 1 0 7 12Q9 18 14 3zM6 5h3m-1.5-1.5v3"),
    dryadPoison: CAST_ART.dryadSpore[2], dryadVines: CAST_ART.dryadVines[2], sealEmpower: CAST_ART.sealEmpower[2]
  };
  const SWAMP_SHOTS = new Set(["swampMark", "swampVolley"]);
  const SWAMP_TRANSFERS = {
    swampDrain: "#89dbc7", swampLifeSteal: "#dd6e84", swampReflect: CAST_ART.swampReflect[1]
  };
  const BLOCK_SPHERE = {
    shell: ["#f4c2510b", "#ed9c311a", "#f3ac4858", "#ffe09ca8"],
    edge: "#ffd27f", flash: "#fff9d9", glow: "#ffb745", highlight: "#fff0bd", sparks: "#ffe8a4"
  };
  const REFLECTION_SPHERE = {
    shell: ["#ffffff00", "#ffffff05", "#e9f0f424", "#f0f3f780"],
    edge: "#e4ebedb3", flash: "#f8fcff", glow: "#f1f5f869", highlight: "#f7fcffe0", sparks: "#f6fafb80"
  };
  const MELEE_ART = {
    sword: { tint: "#ffbb72", core: "#fff1ce", duration: 0.24, scale: 1 },
    power: { tint: "#ffa052", core: "#fff1bc", duration: 0.32, scale: 1.35 },
    enemy: { tint: "#f27769", core: "#ffe1cb", duration: 0.24, scale: 1 },
    bite: { tint: "#e8b17a", core: "#ffe9c5", duration: 0.23, scale: 0.83 },
    claw: { tint: "#ce84cf", core: "#ffdef3", duration: 0.32, scale: 1.10 },
    smash: { tint: "#ff8d59", core: "#fff2ba", duration: 0.42, scale: 1.45 },
    guard: { tint: "#80baff", core: "#e3f4ff", duration: 0.26, scale: 1 }
  };
  const FX_SOUNDS = {
    fireImpact: "fireImpact", necroticImpact: "necroticImpact", necroticBeam: "beam", groundSmash: "smash",
    howl: "howl", bansheeScream: "howl", plagueBurst: "bombImpact",
    freeze: "freeze", thaw: "thaw", summon: "summon", raise: "summon", dispel: "dispel",
    massHeal: "massHeal", bombImpact: "bombImpact", noiseBombImpact: "noiseBombImpact",
    furnaceInterrupt: "guard", shieldBroken: "armorBreak", sealDeathBurst: "bombImpact",
    armorShatter: "armorBreak", yetiRoar: "howl", yetiSlam: "smash", frostBoltImpact: "freeze",
    silverSentinelDash: "swing", silverSentinelBeam: "beam", silverSentinelDischarge: "smash", silverSentinelRestore: "thaw"
  };
  const STATUS_SOUNDS = { orcWarCry: "warCry", orcGuard: "guard", kragRage: "armorBreak", sacrifice: "sacrifice" };
  let R = null;                      // состояние текущего забега

  function resize(viewWidth) {
    extraWidth = Math.max(0, viewWidth - CV().w);
    BOARD.w = BASE_BOARD_WIDTH + extraWidth;
    NEXT.x = BOARD.x + BOARD.w - 24 - NEXT.w;
    NEXT_LABEL.x = NEXT.x - 8;
    BURGER.x = screenWidth() - 150;
  }

  function roomSeq(id, treasureOnly) {
    const location = DWR.CONFIG.locations[id];
    if (treasureOnly) return [location.treasure];
    const seq = location.rooms.slice();
    if (DWR.State.treasureUnopened(id) || DWR.State.treasureAvailable(id)) seq.push(location.treasure);
    return seq;
  }

  function canReplayThrone(location) {
    return location === "lichCastle" && DWR.State.data.lichEndings.length > 0;
  }

  function start(location = "dungeon", treasureOnly = false, throneOnly = false) {
    if (treasureOnly && !DWR.State.treasureAvailable(location)) return false;
    if (throneOnly && (treasureOnly || !canReplayThrone(location))) return false;
    const sim = DWR.Sim.createRun();
    if (location === "lichCastle") {
      sim.lichFinal = {
        // route: DWR.State.lichEndingRoute(),
        planSeen: DWR.State.data.lichBattlePlanSeen
      };
    }
    const tempPanel = DWR.State.data.panel.map(id => id === "potion" && sim.potionsLeft === 0 ? null : id);
    const seq = throneOnly ? [DWR.CONFIG.locations[location].rooms.at(-1)] : roomSeq(location, treasureOnly);
    const bossSeen = DWR.State.locationCleared(location) || DWR.State.data.raidStats.locations[location]?.bossReached > 0;
    const maxSpeed = !treasureOnly && bossSeen ? 1 + sim.stats.battleSpeed : 1;
    R = {
      sim,
      location, treasureOnly, throneOnly, seq, roomIdx: 0,
      battleSpeed: 1, maxSpeed,
      phase: "fadein", phaseT: 0,          // fadein | room | fadeout | wipeDelay
      nextRoomReady: false,
      items: [], floaters: [], auras: [], explosions: [], beams: [], meleeImpacts: [], deaths: new Map(), landingLoot: new Set(),
      runCoins: 0, runRunes: 0, chestCoins: 0, baseEnemyLoot: 0, coinBonusCarry: 0, tempPanel,
      chestOpened: false, chestRect: { x: 532, y: FLOOR - 132, w: 170, h: 132 },
      menu: null,                           // null | pause | retreat
      aim: null,                            // press задан, пока ЛКМ удерживается на пути от слота или зелья
      hoverTarget: null, potionHover: null, march: null, time: 0, flash: new Map()
    };
    DWR.State.beginRaid(location, treasureOnly);
    loadRoom(0);
    return true;
  }

  function curRoom() { return DWR.CONFIG.rooms[R.seq[R.roomIdx]]; }
  function roomFloorOffset() { return (curRoom().floorY ?? FLOOR) - FLOOR; }
  function chestLocked() {
    return curRoom().chest && !R.chestOpened && !DWR.State.treasureAvailable(R.location);
  }
  const isStoryLoot = item => Boolean(LOOT_ART[item.type].prompt);
  function locationLoot() { return DWR.CONFIG.locations[R.location].loot; }
  function hasFrozenHero() {
    return R.sim.heroOrder.some(id => {
      const hero = R.sim.heroes[id];
      return hero.alive && hero.effects.has("frozen");
    });
  }

  function deathProgress(unit) {
    const since = R.deaths.get(unit);
    const duration = unit.def?.death?.duration ?? unit.def?.fall?.duration ??
      (DWR.FrostPassSprites?.has(unit.kind) ? DWR.FrostPassSprites.deathDuration(unit)
        : ({ ranger: 0.55, priest: 0.8, warrior: 0.59 }[unit.id] ?? 0.43));
    return since === undefined ? 1 : Math.min(1, (R.time - since) / duration);
  }

  function hasFallingBoss() {
    return R.sim.enemies.some(unit => unit.boss && !unit.alive && deathProgress(unit) < 1);
  }

  const keepsCorpse = unit => !unit.alive && !unit.despawned && (unit.def?.city ||
    unit.kind === "swampKnight" || unit.kind === "swampVampire" ||
    DWR.FrostPassSprites?.has(unit.kind) || DWR.LichCastleMotion.has(unit.kind) ||
    unit.def?.fall && DWR.AncientMagicMotion.has(unit.kind));
  const hasSwampFall = unit => !unit.alive && !unit.despawned && unit.def?.motion?.[0]?.startsWith("swamp") && !unit.boss;
  function hasFinishingDeath() {
    return R.sim.enemies.some(unit => (keepsCorpse(unit) || hasSwampFall(unit)) && deathProgress(unit) < 1) ||
      R.auras.some(effect => effect.ancientFx === "sealDeathBurst");
  }

  function hasEscapingBoss() {
    return R.sim.enemies.some(unit => unit.escape && !unit.escape.finished);
  }

  function hasExitHazard() {
    return hasFrozenHero() || R.sim.heroOrder.some(id => {
      const hero = R.sim.heroes[id];
      return hero.alive && hero.effects.has("riftImpaled");
    }) || (R.roomIdx === R.seq.length - 1 && DWR.Sim.hasHeroDamageEffect(R.sim));
  }

  function priestCasting() {
    const priest = R.sim.heroes.priest, cast = priest.attackPose;
    return priest.alive && cast?.spell && !cast.released;
  }

  function roomReady() {
    return R.phase === "room" && !DWR.Sim.inBattle(R.sim) && !R.sim.over && !R.sim.groundWaves.length &&
      !(R.sim.heroes.warrior.alive && R.sim.heroes.warrior.returnToFormation) &&
      !hasExitHazard() && !hasFallingBoss() && !hasFinishingDeath() && !hasEscapingBoss() && !priestCasting() &&
      !R.sim.bombThrows.length &&
      !R.sim.attacks.some(attack => attack.target.id && !attack.resolved &&
        (attack.target.alive || attack.kind === "riftFireball" || attack.kind === "dryadSpore")) &&
      !R.sim.tornadoes.some(tornado => !tornado.caster.id) &&
      !R.items.some(isStoryLoot) &&
      (!curRoom().chest || R.chestOpened || chestLocked());
  }

  function canAdvance() {
    return !R.march && roomReady();
  }

  function nextTargetAt(x, y) {
    return inRect(x, y, NEXT) || inRect(x, y, NEXT_LABEL);
  }

  function canRetreat() {
    return curRoom().enemies.length > 0 && !DWR.State.data.raidStats.active?.bossDefeated && canAdvance();
  }

  function retreatTargetAt(x, y) {
    return inRect(x, y, RETREAT) || inRect(x, y, RETREAT_LABEL);
  }

  function worldPoint(x, y) {
    if (!inRect(x, y, BOARD)) return null;
    const worldX = (x - BOARD.x - extraWidth / 2) / BOARD.scale;
    if (worldX < 0 || worldX > CV().w) return null;
    return { x: worldX, y: (y - BOARD.y) / BOARD.scale - roomFloorOffset() };
  }

  function loadRoom(i) {
    R.roomIdx = i;
    R.nextRoomReady = false;
    R.phase = "fadein"; R.phaseT = 0; R.items = []; R.explosions = [];
    R.deaths.clear();
    R.landingLoot.clear();
    R.flash.clear();
    R.floaters = []; R.auras = []; R.beams = []; R.meleeImpacts = [];
    R.potionHover = null;
    R.march = null;
    R.chestOpened = false;
    R.encounteredCount = 0;
    DWR.Sim.spawnRoom(R.sim, R.seq[i]);
  }

  function recordEncounters() {
    const enemies = R.sim.enemies;
    if (enemies.length === R.encounteredCount) return;
    DWR.State.recordEncounters(R.location, enemies.slice(R.encounteredCount)
      .filter(enemy => enemy.kind !== "lichAmulet").map(enemy => enemy.kind));
    R.encounteredCount = enemies.length;
  }

  // --- Завершение забега ---
  function finalize(reason, lichOutcome) {
    let victoryTrophies = 0;
    if (reason === "win" && !R.treasureOnly) {
      const rates = DWR.CONFIG.loot.victoryTrophyRates;
      const rank = Math.min(Math.floor(R.sim.stats.victoryTrophyRank ?? 0), rates.length - 1);
      victoryTrophies = Math.round(R.baseEnemyLoot * (rates[rank] ?? 0) / 100);
      R.runCoins += R.sim.stats.raidVictoryCoins + victoryTrophies;
    }
    if (lichOutcome) DWR.State.finishLichRaid(lichOutcome, R.runCoins);
    else DWR.State.finishRaid(reason === "explored" ? null : reason, R.runCoins - R.chestCoins);
    const lichEscape = lichOutcome === "unknown";
    const currentCleared = !lichEscape && (curRoom().chest ? R.chestOpened : !DWR.Sim.inBattle(R.sim) && !hasEscapingBoss());
    const result = {
      reason, coins: R.runCoins, runes: R.runRunes, victoryTrophies,
      lichEnding: lichOutcome === "victory" ? lichOutcome : undefined,
      lichEscape,
      roomsCleared: R.roomIdx + Number(currentCleared), roomsTotal: R.seq.length,
      roomId: curRoom().id, location: R.location, treasureOnly: R.treasureOnly,
      combatReports: R.sim.combatReports,
      party: R.sim.heroOrder.map(id => {
        const { hp, maxHp, alive } = R.sim.heroes[id];
        return { id, hp, maxHp, alive };
      })
    };
    if (lichOutcome === "victory") {
      R.endingResult = result;
      R.phase = "epilogue";
      R.phaseT = 0;
      cancelAim(DWR.Input.x, DWR.Input.y);
      return;
    }
    showRaidResult(result);
  }

  function showRaidResult(result) {
    R = null;
    DWR.showResults(result);
  }

  // --- Дроп лута за убийство ---
  function dropLoot(e) {
    if (e.noLoot || e.kind === "whiteWolfAdd") return;
    const loot = DWR.CONFIG.loot, stats = R.sim.stats;
    const local = locationLoot();
    const piles = e.boss ? 8 : 4;
    const base = e.boss ? (local?.boss ?? loot.coinPerBoss) : (local?.normal ?? loot.coinPerGoblin);
    R.baseEnemyLoot += base;
    let value;
    if (e.boss) value = base + stats.bossCoins;
    else {
      // Остаток хранится в сотых долях монеты между комнатами одного рейда.
      const bonus = R.coinBonusCarry + base * stats.raidCoins;
      value = base + Math.floor(bonus / 100);
      R.coinBonusCarry = bonus % 100;
    }
    for (let i = 0; i < piles; i++) {
      spawnItem("coin", e.x, Math.floor((i + 1) * value / piles) - Math.floor(i * value / piles));
    }
    if (!e.boss && Math.random() < R.sim.stats.potionLuck) spawnItem("potion", e.x, 1);
  }
  function spawnItem(type, x, value) {
    R.items.push({
      type, value,
      x: x + (Math.random() * 60 - 30), y: FLOOR - 200 - Math.random() * 60,
      vx: Math.random() * 120 - 60, vy: -60 - Math.random() * 80,
      grounded: false
    });
  }

  // --- Обновление ---
  // Фазы применения заклинаний берём из симуляции.
  const EXPLOSION_SECONDS = 0.52;

  function update(dt) {
    if (R.menu || waitingForRoom()) return;
    R.time += dt;
    // визуальные таймеры
    for (const [u, t] of R.flash) if (t > 0) R.flash.set(u, t - dt);
    for (const burst of R.explosions) burst.t += dt;
    R.explosions = R.explosions.filter(burst => burst.t < EXPLOSION_SECONDS);
    for (const beam of R.beams) beam.t += dt;
    R.beams = R.beams.filter(beam => beam.t < 0.34);
    for (const impact of R.meleeImpacts) impact.t += dt;
    R.meleeImpacts = R.meleeImpacts.filter(({ t, art }) => t < art.duration);
    for (const f of R.floaters) { f.t -= dt; f.y -= 34 * dt; }
    R.floaters = R.floaters.filter(f => f.t > 0);
    for (const a of R.auras) a.t -= dt;
    R.auras = R.auras.filter(a => a.t > 0);

    if (R.phase === "epilogue") {
      R.phaseT += dt;
      if (R.phaseT >= 2.4) showRaidResult(R.endingResult);
      return;
    }

    // падение лута
    for (const it of R.items) {
      if (it.grounded) continue;
      it.vy += 900 * dt;
      it.x = Math.max(26, Math.min(CV().w - 26, it.x + it.vx * dt));
      it.y += it.vy * dt;
      const art = LOOT_ART[it.type];
      const groundY = lootFloorY(art) - (art.height ?? art.size) / 2;
      if (it.y >= groundY) { it.y = groundY; it.grounded = true; it.vx = 0; it.vy = 0; }
    }
    if (R.sim.stats.autoCoins) {
      for (let i = R.items.length - 1; i >= 0; i--) {
        const item = R.items[i];
        if (item.type === "coin" && item.grounded) pickUp(item);
      }
    }

    if (R.phase === "fadein") {
      R.phaseT += dt;
      if (R.phaseT >= DWR.CONFIG.fadeSec) {
        R.phase = "room";
        const next = R.seq[R.roomIdx + 1];
        // Запрашиваем только соседнюю комнату. При сбое переход повторит загрузку.
        if (next !== undefined) DWR.Assets.preloadRoom(next, { priority: "low" }).catch(() => {});
        if (curRoom().boss && DWR.Sim.inBattle(R.sim)) DWR.State.reachRaidBoss();
        recordEncounters();
      }
      return;
    }
    if (R.phase === "wipeDelay") {
      R.phaseT += dt;
      if (R.phaseT >= 1.4) finalize("wipe");
      return;
    }
    if (R.phase === "fadeout") {
      marchSquad(dt);
      R.phaseT += dt;
      if (R.phaseT >= DWR.CONFIG.fadeSec) {
        if (R.roomIdx + 1 >= R.seq.length) {
          finalize(DWR.State.locationCleared(R.location) ? "win" : "explored");
          return;
        }
        if (R.nextRoomReady) loadRoom(R.roomIdx + 1);
      }
      return;
    }
    // phase === room: бой (если враги)
    const sim = R.sim;
    if (sim.over === "wipe") {
      R.phase = "wipeDelay"; R.phaseT = 0;
      cancelAim(DWR.Input.x, DWR.Input.y);
      return;
    }
    const wasInBattle = DWR.Sim.inBattle(sim);
    DWR.Sim.tick(sim, dt);
    // После зачистки зала босса огонь и яды не должны добивать отряд в сокровищнице.
    if (wasInBattle && curRoom().boss && !DWR.Sim.inBattle(sim)) {
      for (const hero of Object.values(sim.heroes)) {
        for (const key of hero.effects.keys()) {
          if (key !== "frozen" && DWR.CONFIG.effects[key]?.tickSec) hero.effects.delete(key);
        }
      }
    }
    recordEncounters();
    if (wasInBattle && !sim.over && !curRoom().boss && !DWR.Sim.inBattle(sim) && sim.stats.roomCoins > 0) {
      R.runCoins += sim.stats.roomCoins;
      floater(CV().w / 2, FLOOR - 170, "Зачистка +" + sim.stats.roomCoins, "#ffd092");
    }
    if (DWR.PLATFORM.touch) collectSquadLoot();
    else collectHoveredLoot();

    // события симуляции → дроп и визуал
    for (const ev of sim.events) {
      if (ev.type === "lichFinale") {
        const victory = ev.outcome === "victory"; // || ev.outcome === "priestess"
        DWR.Audio.play(victory ? "down" : "castLight", ev.unit.x);
        sim.events.length = 0;
        finalize(victory ? "win" : "story", ev.outcome);
        return;
      }
      if (ev.type === "kill") {
        const { unit } = ev;
        R.deaths.set(unit, R.time);
        const land = (unit.def.death ?? unit.def.fall)?.land;
        // Лут появляется ближе к концу анимации и не заслоняет падение.
        const groundEnemy = (keepsCorpse(unit) || hasSwampFall(unit)) && !DWR.Sim.airLift(unit);
        if (unit.deathBurst || (land != null && (ev.boss || groundEnemy))) R.landingLoot.add(unit);
        else {
          if (!unit.noLoot) dropLoot(unit);
          DWR.Audio.play("down", unit.x);
        }
        if (ev.boss) DWR.State.completeLocation(R.location);
      }
      if (ev.type === "bossEscaped") {
        DWR.State.completeLocation(R.location);
        dropLoot(ev.unit);
        if (ev.unit.kind === "swampLich" && DWR.State.lichDiaryAvailable(R.location)) {
          spawnItem("lich-book", ev.unit.x + 112);
        }
        floater(ev.unit.x, FLOOR - ev.unit.h - 8, "Лич скрылся", ev.unit.def.escape.tint);
      }
      if (ev.type === "heroDead") {
        R.firstFallen ??= ev.hero.id;
        R.deaths.set(ev.hero, R.time);
        DWR.Audio.play("down", ev.hero.x);
        floater(ev.hero.x, FLOOR - 230, "Герой пал", "#d06a5a");
      }
    }
    if (sim.over === "wipe") DWR.State.markRaidWipe(R.firstFallen);
    sim.events.length = 0;
    for (const unit of R.landingLoot) {
      const land = (unit.def.death ?? unit.def.fall)?.land;
      if (unit.deathBurst || (land != null && deathProgress(unit) < land)) continue;
      R.landingLoot.delete(unit);
      if (!unit.noLoot) dropLoot(unit);
      if (!unit.def.deathBurst) DWR.Audio.play(unit.kind === "silverSentinel" ? "bombImpact" : "down", unit.x);
    }

    // Визуальные эффекты удара возникают только после расчёта попадания.
    for (const f of sim.fx) {
      const cue = f.type === "sound" ? f.cue
        : f.type === "meleeImpact" ? (f.blocked ? "guard" : f.kind === "sentinelFist" ? "enemy" : f.kind)
        : f.type === "status" ? STATUS_SOUNDS[f.id]
        : f.type === "heal" && !f.massHeal ? (f.potion ? "potion" : "heal") : FX_SOUNDS[f.type];
      if (cue) DWR.Audio.play(cue, f.x ?? f.unit?.x ?? f.caster?.x);
      if (f.type === "sound") continue;
      const ancientEffect = DWR.AncientMagicMotion.effectFromEvent(f, FLOOR);
      if (CASTLE_FX_DURATION[f.type]) {
        const duration = CASTLE_FX_DURATION[f.type];
        // Отсчитываем оседание тела зомби от фактического взрыва, после завершения подготовки.
        if (f.type === "plagueBurst") R.deaths.set(f.caster, R.time);
        R.auras.push({ ...f, castleFx: true, duration, t: duration });
      } else if (ancientEffect) {
        R.auras.push(ancientEffect);
      }
      else if (f.type === "armorShatter" || f.type === "yetiRoar" || f.type === "yetiSlam" || f.type === "frostBoltImpact" ||
          f.type === "tornadoHit" && f.kind === "iceVortex") {
        const duration = f.type === "armorShatter" ? 0.9 : 0.62;
        const caster = f.unit ?? f.caster;
        const key = f.type === "frostBoltImpact" ? "frostBolt" : f.kind ?? f.type;
        const color = f.type === "armorShatter" ? "#ffe2a9" : CAST_ART[key][1];
        R.auras.push({ ...f, frostPassFx: true, color, duration, t: duration });
        if (f.type === "armorShatter" && caster) floater(caster.x, FLOOR - caster.h * 0.63, "Броня разбита", color);
      }
      else if (f.type === "sentinelArmorBroken") floater(f.x, FLOOR - f.caster.h * 0.65, "Броня пробита", "#a8dfff");
      else if (f.type === "fireImpact") R.explosions.push({ x: f.x, y: FLOOR + f.y, t: 0 });
      else if (f.type === "meleeImpact") {
        // Волна йети использует анимацию тяжёлого удара, включая кольцо на земле.
        const kind = f.kind === "yetiSlam" ? "smash" : f.kind;
        R.meleeImpacts.push({ ...f, kind, t: 0, art: f.blocked ? MELEE_ART.guard : MELEE_ART[kind] ?? MELEE_ART.enemy });
      }
      else if (f.type === "necroticImpact") {
        R.auras.push({ x: f.x, y: FLOOR + f.y, t: 0.35, necrotic: true, color: CAST_ART[f.kind]?.[1] });
      }
      else if (f.type === "status") {
        R.auras.push({ unit: f.unit, t: 0.55, status: f.id });
        if (f.id === "kragRage") floater(f.unit.x, FLOOR - f.unit.h * 0.6, "Броня разбита", "#ffba83");
        if (f.id === "dragonExposed") floater(f.unit.x, FLOOR - f.unit.h * 0.6, "Дракон уязвим", DWR.CONFIG.effects[f.id].color);
      }
      else if (f.type === "necroticBeam") R.beams.push({ ...f, t: 0 });
      else if (f.type === "howl") {
        const { x, y } = DWR.ForgeMotion.howlGeometry(f.unit);
        R.auras.push({ x, y: FLOOR + y, t: 0.82, howl: true });
      }
      else if (f.type === "groundSmash") R.auras.push({ x: f.x, t: GROUND_IMPACT, groundSmash: true });
      else if (f.type === "freeze" || f.type === "thaw") {
        const { x, h } = f.unit;
        R.auras.push({ x, h, t: f.type === "freeze" ? ICE_IMPACT : ICE_THAW, ice: f.type });
      }
      else if (f.type === "summon") {
        for (const unit of f.minions) {
          if (unit.flanking) floater(unit.x, FLOOR - unit.h - 16, "В тылу", "#e6ceff");
        }
        const summonArt = CAST_ART[f.caster.kind === "whiteWolf" ? "packCall" : f.caster.def.swamp ? "swampSummon" : "summon"];
        floater(f.caster.x, FLOOR - f.caster.h + 18, summonArt[0], summonArt[1]);
      }
      else if (f.type === "raise") {
        R.deaths.delete(f.corpse);
        const label = f.unit.kind.startsWith("skeleton") ? (f.unit.flanking ? "Поднят в тылу" : "Скелет поднят") : "Нежить поднята";
        floater(f.unit.x, FLOOR - f.unit.h - 16, label, "#c8a4ff");
      }
      else if (f.type === "furnaceInterrupt") floater(f.unit.x, FLOOR - f.unit.h * 0.42, "Выброс прерван", "#ffd092");
      else if (f.type === "shieldBroken") floater(f.unit.x, FLOOR - f.unit.h * 0.65, "Заслон разбит", "#a8cce7");
      else if (f.type === "castInterrupted") floater(f.unit.x, FLOOR - f.unit.h * 0.65, "Каст прерван", "#d4f8ff");
      else if (f.type === "taunt") floater(f.unit.x, FLOOR - f.unit.h - 22, "Провокация", "#ffd092");
      else if (SWAMP_TRANSFERS[f.type]) {
        const duration = 0.45;
        R.auras.push({ ...f, transfer: SWAMP_TRANSFERS[f.type], duration, t: duration });
        if (f.type === "swampDrain") {
          const resource = { rage: "ярости", mana: "маны", focus: "фокуса" }[f.resource];
          const amount = partyNumber.format(f.amount);
          floater(f.unit.x, FLOOR - f.unit.h - 28, "−" + amount + " " + resource, SWAMP_TRANSFERS[f.type]);
        } else if (f.type === "swampLifeSteal") {
          floater(f.caster.x, FLOOR - f.caster.h - 8, "+" + partyNumber.format(f.amount), SWAMP_TRANSFERS[f.type]);
        }
      }
      else if (f.type === "swampDespawn") {
        R.deaths.set(f.unit, R.time);
        R.auras.push({ x: f.unit.x, y: FLOOR - f.unit.h * 0.45, t: 0.35, necrotic: true });
      }
      else if (f.type === "swampPhase") {
        floater(f.unit.x, FLOOR - f.unit.h * 0.59, "Призыв ускоряется", CAST_ART.swampSummon[1]);
      }
      else if (f.type === "swampVolleyShielded") floater(f.unit.x, FLOOR - f.unit.h * 0.65, "Сфера погасла", "#a9f3dd");
      else if (f.type === "absorb") floater(f.unit.x, FLOOR - f.unit.h - 22,
        "Щит поглотил " + f.amount.toLocaleString("ru-RU", { maximumFractionDigits: 2 }), "#c9e9ff");
      else if (["dispel", "massHeal", "tornadoHit", "bombImpact", "noiseBombImpact", "righteousFury", "sacrificeRedirect"].includes(f.type)) {
        const duration = f.type === "massHeal" ? 0.86 : f.type === "dispel" ? 0.66 : 0.42;
        R.auras.push({ ...f, spellEffect: f.type, duration, t: duration });
      }
      else if (f.type === "hurt") {
        if (f.kind !== "frostPassCold") R.flash.set(f.unit, 0.18);
        const effect = DWR.CONFIG.effects[f.kind === "frost" ? "frozen" : f.kind];
        const amount = Number.isInteger(f.amount) ? f.amount : f.amount.toLocaleString("ru-RU", { maximumFractionDigits: 2 });
        floater(f.unit.x, FLOOR - f.unit.h - 8 - DWR.Sim.airLift(f.unit), (f.critical ? "Крит " : "") + "−" + amount,
          effect?.color ?? (f.kind === "frostPassCold" ? "#9bd8f8" : f.kind === "armor" ? "#a8cce7" : f.critical ? "#ffd092" : "#e88"));
      }
      else if (f.type === "heal") {
        R.auras.push({ unit: f.unit, t: 0.9, potion: f.potion });
        floater(f.unit.x, FLOOR - f.unit.h - 8, (f.critical ? "Крит " : "") + "+" + Math.round(f.amount), f.critical ? "#dbf5a1" : "#8ed0a0");
      }
    }
    sim.fx.length = 0;
    marchSquad(dt);
  }

  function floater(x, y, text, color) { R.floaters.push({ x, y, text, color, t: 1 }); }

  // --- Ввод (вызывает input.js) ---
  function onMouseMove(x, y, isTouch = false) {
    if (!R) return;
    const press = R.aim?.press;
    if (press && Math.hypot(x - press.x, y - press.y) > 5) press.moved = true;
    updateCursor(x, y);
    if (R.phase === "room" && !R.menu) {
      if (isTouch) collectTouchLoot(x, y);
      else if (!DWR.PLATFORM.touch) collectHoveredLoot();
    }
  }

  const nearLoot = (p, it) => Math.hypot(it.x - p.x, it.y - p.y) <=
    LOOT_ART[it.type].reach + (isStoryLoot(it) ? 0 : R.sim.stats.lootReach);

  // Сюжетные предметы подбирает игрок. Зелье без места остаётся на полу и доступно для перетаскивания.
  function collectSquadLoot() {
    const reach = PICKUP_REACH + R.sim.stats.lootReach;
    for (let i = R.items.length - 1; i >= 0; i--) {
      const item = R.items[i];
      if (!item.grounded || isStoryLoot(item) || item === R.aim?.item) continue;
      if (R.sim.heroOrder.some(id => {
        const hero = R.sim.heroes[id];
        return hero.alive && Math.abs(hero.x - item.x) <= reach;
      })) pickUp(item);
    }
  }

  function collectTouchLoot(x, y) {
    const p = !R.aim && worldPoint(x, y);
    if (!p) return;
    const reach = SWIPE_REACH + R.sim.stats.lootReach;
    for (let i = R.items.length - 1; i >= 0; i--) {
      const item = R.items[i];
      if (item.grounded && !isStoryLoot(item) && Math.hypot(item.x - p.x, item.y - p.y) <= reach) pickUp(item);
    }
  }

  function collectHoveredLoot() {
    const p = !R.aim && worldPoint(DWR.Input.x, DWR.Input.y);
    // Быстрое движение мыши через кучку тоже должно подбирать всю сумму в радиусе.
    const coins = p && R.items.filter(it => it.type === "coin" && it.grounded && nearLoot(p, it));
    const item = !coins?.length && p && R.items.find(it => it.type === "potion" && it.grounded && nearLoot(p, it));
    if (!item) {
      R.potionHover = null;
      if (coins?.length) {
        const [first, ...rest] = coins;
        for (const coin of rest) {
          first.value += coin.value;
          R.items.splice(R.items.indexOf(coin), 1);
        }
        pickUp(first);
      }
      return;
    }
    // При заполненной панели зелье можно перетащить с пола прямо на героя.
    if (!R.tempPanel.includes("potion") && !R.tempPanel.includes(null)) return;
    // Короткая задержка даёт возможность подхватить зелье с пола ЛКМ.
    if (R.potionHover?.item !== item) R.potionHover = { item, since: R.time };
    else if (R.time - R.potionHover.since >= POTION_PICKUP_DELAY) {
      pickUp(item);
      R.potionHover = null;
    }
  }

  function speedButtonAt(x, y) {
    if (!R.treasureOnly) return SPEED_BUTTONS.find(button => inRect(x, y, button));
  }

  function updateCursor(x, y) {
    if (DWR.PLATFORM.touch) return;
    const cv = document.getElementById("game-canvas");
    if (R.phase === "room" && !R.menu &&
        (speedButtonAt(x, y)?.speed <= R.maxSpeed || (retreatTargetAt(x, y) && canRetreat()))) {
      cv.style.cursor = "pointer";
      return;
    }
    if (R.aim) {
      cv.style.cursor = `url("${DWR.Assets.assetUrl("cursor-target.png")}") 16 16, crosshair`;
      return;
    }
    const p = worldPoint(x, y);
    const pointer = R.phase === "room" && !R.menu && (
      inRect(x, y, BURGER) || (canAdvance() && nextTargetAt(x, y)) ||
      R.tempPanel[DWR.Panel.slotAt(R, x, y)] || (p && (
        (curRoom().chest && !R.chestOpened && inRect(p.x, p.y, R.chestRect)) ||
        R.items.some(it => it.grounded && nearLoot(p, it))
      ))
    );
    cv.style.cursor = pointer ? "pointer" : "default";
  }
  function pickUp(it) {
    if (it.type === "coin") R.runCoins += it.value;
    else {
      if (!DWR.Panel.equipRunSkill(R, "potion")) return;
      R.sim.potionsLeft++;
    }
    R.items.splice(R.items.indexOf(it), 1);
    DWR.Audio.play(it.type, it.x);
    floater(it.x, it.y - 20, it.type === "coin" ? "+" + it.value : "Зелье", LOOT_ART[it.type].color);
  }

  // Цель под курсором: враг для прицельного скилла, герой для зелья
  function dropTargetAt(x, y) {
    if (!R) return null;
    const p = worldPoint(x, y);
    if (R.aim?.kind === "ground") return p;
    if (R.aim && ["ally", "potion", "floorPotion"].includes(R.aim.kind)) {
      for (const [i, id] of R.sim.heroOrder.entries()) {
        const h = R.sim.heroes[id];
        if (h.alive && (inRect(x, y, partyCard(i)) || (p && isUnitTarget(p, h)))) return h;
      }
      return DWR.CONFIG.skills[R.aim.id]?.targetEnemies && p
        ? R.sim.enemies.find(e => DWR.Sim.canDispelEnemy(e) && isUnitTarget(p, e)) ?? null
        : null;
    }
    if (!p) return null;
    const warriorSkill = R.aim?.id === "powerStrike";
    const allowed = enemy => !enemy.amuletWindow && (!warriorSkill || DWR.Sim.canWarriorTarget(R.sim, enemy)) &&
      (enemy.kind !== "lichAmulet" || R.aim?.id === "fireball" || R.aim?.id === "preciseShot");
    const underCursor = e => DWR.Sim.targetable(e) && isUnitTarget(p, e) && allowed(e);
    // Скелеты перед обелиском перекрывают его центр. Нижняя часть остаётся для выбора скелетов.
    const obelisk = R.sim.enemies.find(e => e.kind === "castleObelisk" && underCursor(e) && p.y < FLOOR - e.h * 0.42);
    if (obelisk) return obelisk;
    let target = R.sim.enemies.find(e => e.kind === "lichAmulet" && underCursor(e)) ?? R.sim.enemies.find(underCursor);
    if (target?.def.dragon) {
      // Летящего перед боссом дракончика можно выбрать поверх его широкой области.
      target = R.sim.enemies.find(e => !e.def.dragon && underCursor(e)) ?? target;
    } else if (target && target.kind !== "lichAmulet" && (R.location === "lichCastle" ||
        DWR.AncientMagicMotion.has(target.kind) || DWR.FrostPassSprites?.has(target.kind))) {
      // При перекрытии фигур выбираем ту, которую сцена рисует поверх остальных.
      for (const e of R.sim.enemies) {
        if (underCursor(e) && DWR.Sim.bypassFloorOffset(e) >= DWR.Sim.bypassFloorOffset(target)) target = e;
      }
    }
    const owner = DWR.CONFIG.skills[R.aim?.id]?.owner;
    if (!target || !owner || R.aim?.id === "hunterMark") return target ?? null;
    const redirected = DWR.Sim.redirectHeroAttack(R.sim, R.sim.heroes[owner], target);
    return allowed(redirected) ? redirected : null;
  }

  function isUnitTarget(p, unit) {
    if (unit.kind === "lichAmulet") {
      const center = DWR.Sim.amuletCenter(unit);
      return Math.hypot((p.x - center.x) / (unit.h * 0.52), (p.y - FLOOR - center.y) / (unit.h * 0.62)) <= 1;
    }
    const ground = FLOOR + DWR.Sim.bypassFloorOffset(unit) - DWR.Sim.spikeElevation(unit).lift - DWR.Sim.airLift(unit);
    if (DWR.FrostPassSprites?.has(unit.kind)) {
      const { left, right, top, bottom } = DWR.FrostPassSprites.targetBounds(unit);
      return p.x > left && p.x < right && p.y > ground + top && p.y < ground + bottom;
    }
    if (unit.def?.dragon) {
      return p.x > unit.x - unit.h * 0.63 && p.x < unit.x + unit.h * 1.22 &&
        p.y > ground - unit.h - 10 && p.y < ground + 10;
    }
    const halfWidth = DWR.LichCastleMotion.has(unit.kind) ? DWR.LichCastleMotion.targetHalfWidth(unit)
      : DWR.AncientMagicMotion.has(unit.kind) ? DWR.AncientMagicMotion.targetHalfWidth(unit)
      : unit.def?.rift || unit.def?.city ? Math.max(55, unit.h * 0.37) : 55;
    const height = unit.effects.has("riftStone") ? unit.h * 0.72 : unit.h;
    return Math.abs(p.x - unit.x) < halfWidth && p.y > ground - height - 10 && p.y < ground + 10;
  }

  function onClick(x, y, isTouch = false) {
    if (!R || R.phase !== "room") return;
    if (R.menu) { menuClick(x - extraWidth / 2, y); return; }
    if (inRect(x, y, BURGER)) {
      togglePause(x, y);
      return;
    }
    if (retreatTargetAt(x, y) && openRetreat(x, y)) return;
    const speed = speedButtonAt(x, y)?.speed;
    if (speed !== undefined) {
      if (speed <= R.maxSpeed && R.battleSpeed !== speed) {
        R.battleSpeed = speed;
        DWR.Audio.play("ui");
      } else if (speed > R.maxSpeed) {
        toast(speed > 1 + R.sim.stats.battleSpeed ? "Изучите «Скорость боя» в ветке «Рейд»"
          : "Ускорение откроется в новом рейде после встречи с боссом");
      }
      return;
    }
    const i = DWR.Panel.slotAt(R, x, y);
    if (i >= 0) {
      cancelAim(x, y);
      const id = R.tempPanel[i];
      if (DWR.CONFIG.skills[id]?.type === "instant") useInstantSkill(id);
      else if (DWR.CONFIG.skills[id]?.type === "auto") toggleAuto(id);
      return;
    }
    if (R.aim) {
      const target = dropTargetAt(x, y);
      if (target) finishAim(x, y, target);
      return;
    }
    if (nextTargetAt(x, y) && advance(isTouch)) return;
    const p = worldPoint(x, y);
    if (p && curRoom().chest && !R.chestOpened && inRect(p.x, p.y, R.chestRect)) { openChest(); return; }
    const item = p && R.items.find(it => isStoryLoot(it) && it.grounded && nearLoot(p, it));
    if (!item) {
      if (isTouch) collectTouchLoot(x, y);
      return;
    }
    const S = DWR.State;
    const isDiary = item.type === "lich-book";
    const take = isDiary ? S.takeLichDiary : S.takeRuneManuscript;
    if (!take(R.location)) return;
    R.items.splice(R.items.indexOf(item), 1);
    DWR.Audio.play("chest", item.x);
    if (isDiary) DWR.showScreen("lich-book");
    else toast(S.data.lichDiaryFound ? "Манускрипт найден. Дневник Лича расшифрован" : "Манускрипт найден");
  }

  function useInstantSkill(id) {
    const result = DWR.Sim.useInstant(R.sim, id);
    if (result === "full") toast("Здоровье отряда уже полное");
    else if (!result) skillNotice(id);
  }

  function aimFromSlot(slot, x, y, press = null) {
    const id = R.tempPanel[slot];
    const skill = DWR.CONFIG.skills[id];
    if (!skill || !["targeted", "ally", "ground", "potion"].includes(skill.type)) return false;
    if (skill.manualWhileAuto === false && R.sim.autoSkills.has(id)) {
      toast(DWR.PLATFORM.touch ? "Чтобы отключить авто, удерживайте навык" : "Для ручного применения отключите авто правой кнопкой мыши");
      return false;
    }
    if (id === "potion" && !R.sim.potionsLeft) { toast("Зелья закончились"); return false; }
    if (skill.stock && !DWR.Sim.canThrowBomb(R.sim, id)) {
      const charges = id === "noiseBomb" ? R.sim.noiseBombsLeft : R.sim.bombsLeft;
      toast(!charges ? "Бомбы этого типа закончились" : R.sim.heroes.ranger.alive ? "Лучник не может бросить бомбу" : "Лучник пал");
      return false;
    }
    R.aim = { kind: skill.type, id, slot, press };
    R.hoverTarget = R.potionHover = null;
    updateCursor(x, y);
    return true;
  }

  function onSkillKey(slot, x, y) {
    if (!R || R.phase !== "room" || R.menu || R.aim?.press) return false;
    const id = R.tempPanel[slot];
    if (DWR.CONFIG.skills[id]?.type === "auto") {
      cancelAim(x, y);
      toggleAuto(id);
      return true;
    }
    if (DWR.CONFIG.skills[id]?.type !== "instant") return aimFromSlot(slot, x, y);
    cancelAim(x, y);
    useInstantSkill(id);
    return true;
  }

  function onDown(x, y) {
    if (!R || R.phase !== "room" || R.menu) return;
    const i = DWR.Panel.slotAt(R, x, y);
    const press = { x, y, moved: false };
    if (i >= 0) {
      if (R.aim?.slot === i && !R.aim.press) cancelAim(x, y);
      else aimFromSlot(i, x, y, press);
      return;
    }
    if (R.aim) return;
    const p = worldPoint(x, y);
    const item = p && R.items.find(it => it.type === "potion" && it.grounded && nearLoot(p, it));
    if (!item) return;
    R.aim = { kind: "floorPotion", item, press };
    R.potionHover = null;
    updateCursor(x, y);
  }

  function toggleAuto(id) {
    const enabled = !R.sim.autoSkills.has(id);
    DWR.Sim.setAuto(R.sim, id, enabled);
    DWR.State.setAuto(id, enabled);
    return enabled;
  }

  function onContextMenu(x, y) {
    if (!R || R.phase !== "room" || R.menu) return false;
    const id = R.tempPanel[DWR.Panel.slotAt(R, x, y)];
    const skill = DWR.CONFIG.skills[id];
    if (!skill?.auto) return false;
    if (toggleAuto(id) && R.aim?.id === id && skill.manualWhileAuto === false) cancelAim(x, y);
    return true;
  }

  function cancelAim(x, y) {
    if (!R?.aim) return false;
    R.aim = null;
    R.hoverTarget = null;
    updateCursor(x, y);
    return true;
  }

  function onUp(x, y, isTouch = false) {
    const aim = R?.aim;
    if (!aim?.press) return false;
    // Короткий клик по исходному слоту оставляет прицел активным до выбора цели.
    if (!aim.press.moved && DWR.Panel.slotAt(R, x, y) === aim.slot) {
      aim.press = null;
    } else {
      const target = R.phase === "room" && !R.menu ? dropTargetAt(x, y) : null;
      if (!target && isTouch && aim.kind === "floorPotion" && !aim.press.moved) pickUp(aim.item);
      finishAim(x, y, target);
    }
    return true;
  }

  function finishAim(x, y, tgt) {
    const aim = R.aim;
    cancelAim(x, y);
    if (!tgt) return;
    if (aim.kind === "targeted") {
      if (tgt.effects.has("riftStone")) toast("Элементаль защищён каменной формой");
      else if (!DWR.Sim.useTargeted(R.sim, aim.id, tgt.uid)) skillNotice(aim.id);
    } else if (aim.kind === "ally") {
      const result = aim.id === "dispel" ? DWR.Sim.useDispel(R.sim, tgt.id ?? tgt.uid) : DWR.Sim.useHeal(R.sim, tgt.id);
      if (result === "full") toast("Здоровье уже полное");
      else if (result === "clean") toast("На герое нет негативных эффектов");
      else if (!result) skillNotice(aim.id);
    } else if (aim.kind === "ground") {
      if (!DWR.Sim.useGround(R.sim, aim.id, tgt.x)) {
        if (DWR.CONFIG.skills[aim.id].stock) toast("Бросок недоступен");
        else skillNotice(aim.id);
      }
    } else {
      const fromFloor = aim.kind === "floorPotion";
      const index = fromFloor ? R.items.indexOf(aim.item) : -1;
      if (fromFloor && index < 0) return;
      const result = DWR.Sim.usePotion(R.sim, tgt.id, { fromFloor });
      if (result === "full") toast("Здоровье уже полное");
      else if (result && fromFloor) R.items.splice(index, 1);
    }
  }

  // Мобильное: старт проходки — по кнопке перехода. Сначала ЖИВЫЕ собираются в строй
  // (порядок воин → жрица → лучник, фронт у самого правого героя), затем идут вправо
  // вместе и уходят за край. Затемнение комнаты — когда последний герой строя дошёл до края.
  function marchSquad(dt) {
    if (R.menu || !R.march) return;
    if (R.phase !== "room" && R.phase !== "fadeout") return;
    if (R.phase === "room" && !roomReady()) {
      // Поздняя волна или отложенный эффект — стоим и ждём чистой комнаты.
      for (const id of R.sim.heroOrder) R.sim.heroes[id].walking = false;
      return;
    }
    const alive = R.sim.heroOrder.map(id => R.sim.heroes[id]).filter(hero => hero.alive);
    if (!alive.length) {
      goNextRoom();
      return;
    }
    if (!R.march.gathered) {
      // Фаза сбора: каждый живой идёт к своему месту в строю.
      const frontX = Math.max(...alive.map(hero => hero.x));
      let gathered = true;
      alive.forEach((hero, i) => {
        const slot = frontX - i * MARCH_GAP;
        const distance = slot - hero.x;
        if (Math.abs(distance) > 2) {
          gathered = false;
          const step = Math.min(Math.abs(distance), MARCH_GATHER_SPEED * dt);
          hero.facing = Math.sign(distance) || 1;
          hero.x += hero.facing * step;
          hero.walkDistance += step;
          hero.walking = true;
        } else hero.walking = false;
      });
      if (gathered) R.march.gathered = true;
      return;
    }
    // Фаза хода: строй движется с общей скоростью — интервалы фиксированы, обгонов нет.
    const step = MARCH_SPEED * dt;
    for (const hero of alive) {
      hero.facing = 1;
      hero.x += step;
      hero.walkDistance += step;
      hero.walking = true;
    }
    if (R.phase === "room" && Math.min(...alive.map(hero => hero.x)) >= CV().w + arenaEdge()) {
      goNextRoom();                       // затемнение комнаты и переход
    }
  }

  function goNextRoom() {
    R.sim.attacks.length = 0;
    DWR.Audio.play("door");
    // Учитываем забытые монеты только после загрузки следующей комнаты.
    // Повторная попытка при ошибке сети не должна засчитывать их дважды.
    const collect = () => {
      if (R !== raid) return;
      const missed = raid.items.filter(it => it.type === "coin").reduce((sum, item) => sum + item.value, 0);
      raid.runCoins += raid.sim.stats.autoCoins ? missed : Math.floor(missed * 0.8);
      raid.nextRoomReady = true;
    };
    R.phase = "fadeout"; R.phaseT = 0;
    const raid = R, next = raid.seq[raid.roomIdx + 1];
    if (next !== undefined) {
      DWR.Assets.preloadRoom(next).then(collect, () => {
        if (R !== raid) return;
        R.phase = "room";
        // Если отряд уже прошёл за край, вернём его к началу проходки.
        if (R.march) {
          R.sim.heroOrder.forEach((id, i) => {
            const hero = R.sim.heroes[id];
            if (hero.alive) {
              hero.x = R.march.positions[i];
              hero.walking = false;
            }
          });
          R.march = null;
        }
        toast("Комната не загрузилась. Нажмите «В бой» ещё раз");
        updateCursor(DWR.Input.x, DWR.Input.y);
      });
    } else collect();
    updateCursor(DWR.Input.x, DWR.Input.y);
  }

  function advance(isTouch = false) {
    if (!R || R.menu || R.aim || !canAdvance()) return false;
    if (isTouch && !reducedMotion.matches) {
      const positions = R.sim.heroOrder.map(id => R.sim.heroes[id].x);
      R.march = { gathered: false, positions };
    } else goNextRoom();
    return true;
  }
  function openChest() {
    if (chestLocked()) { toast("Сундук откроется после победы над боссом"); return; }
    if (R.chestOpened) return;
    const S = DWR.State;
    const manuscript = S.runeManuscriptAvailable(R.location);
    // Если вкладку закрыли сразу после бегства Лича, дневник можно забрать из сокровищницы.
    const diary = S.lichDiaryAvailable(R.location);
    const coins = locationLoot()?.chest ?? DWR.CONFIG.loot.coinPerChest;
    const firstOpening = S.openTreasure(R.location, coins);
    if (!firstOpening && !manuscript && !diary) return;
    R.chestOpened = true;
    const x = R.chestRect.x + R.chestRect.w / 2;
    DWR.Audio.play("chest", x);
    if (manuscript || diary) {
      R.items.push({ type: diary ? "lich-book" : "rune-manuscript", x, y: R.chestRect.y + 44, vx: 260, vy: -235, grounded: false });
    }
    if (!firstOpening) return;
    R.runRunes++;
    R.runeDrop = { x, y: R.chestRect.y + 29, since: R.time };
    floater(x, R.chestRect.y - 4, "+1 руна навыка", "#ddd3ff");
    R.chestCoins = coins;
    R.runCoins += coins;
    floater(x, R.chestRect.y + 38, "+" + coins + " монет", "#ffd07b");
  }
  function skillNotice(id) {
    const status = DWR.Sim.skillStatus(R.sim, id);
    const skill = DWR.CONFIG.skills[id], hero = R.sim.heroes[skill.owner];
    toast(!hero.alive ? "Герой пал" : status.frozen ? "Герой заморожен" : status.stunned ? "Герой оглушён"
      : status.impaled ? "Герой на земляном колу"
      : status.volley ? "Лучник завершает выстрел" : status.casting ? "Герой завершает действие"
      : status.left > 0 ? "Перезарядка · " + Math.ceil(status.left) + " с"
      : hero[skill.res] < status.cost ? PARTY[skill.owner][0] + " · нужно " + status.cost + ", есть " + Math.floor(hero[skill.res])
      : id === "taunt" ? "Нет новых целей для провокации" : "Навык недоступен");
  }

  function openRetreat(x, y) {
    if (!R || R.menu || !canRetreat()) return false;
    R.menu = "retreat";
    cancelAim(x, y);
    DWR.Audio.play("ui");
    return true;
  }

  function togglePause(x, y, sound = true) {
    if (!R || R.phase !== "room" || R.sim.over) return false;
    R.menu = R.menu ? null : "pause";
    cancelAim(x, y);
    updateCursor(x, y);
    if (R.menu === "pause") {
      R.pauseDialog = DWR.PauseTips.create(R, {
        resume: () => togglePause(DWR.Input.x, DWR.Input.y, false),
        canAdvance: canAdvance(),
        canRetreat: canRetreat(),
        canInterrupt: canInterruptWithBomb(R.sim)
      });
      document.getElementById("stage").append(R.pauseDialog);
      R.pauseDialog.showModal();
    } else if (R.pauseDialog) {
      R.pauseDialog.close();
      R.pauseDialog.remove();
      R.pauseDialog = null;
    }
    if (sound) DWR.Audio.play("ui");
    return true;
  }

  function menuClick(x, y) {
    if (R.menu !== "retreat") return;
    if (inRect(x, y, RETREAT_CONFIRM.yes)) finalize("retreat");
    else if (inRect(x, y, RETREAT_CONFIRM.no)) togglePause(x, y);
  }
  function toast(text) { R.notice = { text, until: R.time + 1.5 }; }
  const inRect = (x, y, r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

  // --- Отрисовка ---
  function draw(ctx) {
    R.hoverTarget = R.aim ? dropTargetAt(DWR.Input.x, DWR.Input.y) : null;
    const { width, height } = ctx.canvas;
    ctx.resetTransform();
    ctx.fillStyle = "#101118";
    ctx.fillRect(0, 0, width, height);
    ctx.translate(0, (height - CV().h) / 2);
    ctx.save();
    roundRect(ctx, BOARD.x, BOARD.y, BOARD.w, BOARD.h, 12);
    ctx.clip();
    ctx.translate(BOARD.x + extraWidth / 2, BOARD.y);
    ctx.scale(BOARD.scale, BOARD.scale);
    drawRoom(ctx);
    if (R.location === "lichCastle") DWR.LichCastleLight.draw(ctx, curRoom(), R.time, reducedMotion.matches);
    const cold = curRoom().coldDps && R.phase === "room" && DWR.Sim.inBattle(R.sim) && !R.sim.over ? curRoom().coldDps : 0;
    if (cold > 0) DWR.FrostPassMotion.drawCold(ctx, cold, CV().w, CV().h, R.time, reducedMotion.matches);
    // Бой и ввод используют одну систему координат, фон остаётся привязан к рамке комнаты.
    ctx.save();
    ctx.translate(0, roomFloorOffset());
    if (curRoom().chest) drawChest(ctx);
    drawThreats(ctx);
    for (const wave of R.sim.groundWaves) {
      if (wave.kind === "furnace") drawFurnaceWave(ctx, wave);
    }
    if (DWR.CONFIG.skills[R.aim?.id]?.stock && R.hoverTarget) {
      drawBombArea(ctx, R.hoverTarget.x, DWR.Sim.bombRadius(R.sim, R.aim.id), R.aim.id === "noiseBomb");
    }
    drawSacrifice(ctx);
    drawUnits(ctx);
    for (const enemy of R.sim.enemies) {
      if (enemy.def.dragon) DWR.CityMotion.drawDragonFire(ctx, DWR.Assets.img, enemy, FLOOR);
      if (enemy.alive && enemy.attack?.frostMove === "iceBreath" && enemy.attack.hit) {
        DWR.FrostPassMotion.drawBreath(ctx, enemy.attack, FLOOR, R.time, reducedMotion.matches);
      }
      if (enemy.kind === "silverSentinel") {
        const floor = FLOOR + DWR.Sim.bypassFloorOffset(enemy) - DWR.Sim.airLift(enemy);
        DWR.AncientMagicMotion.drawSilverAttackFx(ctx, DWR.Assets.img, enemy, floor, CV().w);
      }
    }
    for (const tornado of R.sim.tornadoes) {
      if (tornado.kind === "iceVortex") DWR.FrostPassMotion.drawVortex(ctx, tornado, FLOOR, CV().w, R.time, reducedMotion.matches);
      else drawFireTornado(ctx, tornado);
    }
    drawCastBars(ctx);
    drawLoot(ctx);
    drawFx(ctx);
    /* Проклятие ужаса: эффект при отступлении по сюжету.
    if (R.endingResult?.lichEnding === "fear") {
      const progress = Math.min(1, R.phaseT / 1.15);
      if (!reducedMotion.matches && progress < 1) {
        const x = CV().w * (0.8 - progress);
        const veil = ctx.createLinearGradient(x - 65, 0, x + 140, 0);
        veil.addColorStop(0, "#43264400"); veil.addColorStop(0.42, "#9976a669"); veil.addColorStop(1, "#43264400");
        ctx.fillStyle = veil; ctx.fillRect(x - 65, 0, 205, FLOOR + 12);
      }
      text(ctx, "Проклятие ужаса", CV().w / 2, 60, "700 26px", "#f0d7ff", "center");
    }
    */
    ctx.restore();
    if (cold > 0) {
      box(ctx, 22, 18, 163, 28, "#102630dc", "#81c4e6", 6);
      drawSnowflake(ctx, 37, 32, 7, "#b9ecff", 1.4);
      text(ctx, `Стужа −${cold.toLocaleString("ru-RU")} ОЗ/с`, 53, 37, "600 13px", "#e1f7ff");
    }
    drawFade(ctx);
    ctx.restore();

    roundRect(ctx, BOARD.x, BOARD.y, BOARD.w, BOARD.h, 12);
    ctx.strokeStyle = "#45404c"; ctx.lineWidth = 1; ctx.stroke();
    drawHeader(ctx);
    drawParty(ctx);
    if (!R.treasureOnly) drawSpeed(ctx);
    drawButton(ctx, BURGER, "Пауза");
    DWR.Panel.draw(ctx, R);
    if (canAdvance()) {
      if (!R.menu) {
        drawNextArrow(ctx);
        if (canRetreat()) drawRetreatArrow(ctx);
      }
    }
    else {
      const battle = DWR.Sim.inBattle(R.sim);
      const warrior = R.sim.heroes.warrior;
      const storyLoot = R.items.find(isStoryLoot);
      const finalBoss = curRoom().enemies.includes("castleLich") && R.sim.enemies.find(e => e.kind === "castleLich");
      const status = waitingForRoom() ? "Загрузка комнаты…"
        : R.phase === "fadeout" || R.march ? "Переход между комнатами"
        // : R.phase === "epilogue" ? (finalBoss.fearCast ? "Проклятие ужаса" : "Лич рассыпается в прах")
        : R.phase === "epilogue" ? "Лич рассыпается в прах"
        : finalBoss?.amuletWindow > 0 ? "Лич неуязвим · цельтесь в грудь дальним навыком"
        : hasEscapingBoss() ? "Лич открывает портал"
        : R.sim.fusion?.delay > 0 || R.sim.enemies.some(enemy => enemy.rift?.motion?.name === "merge") ? "Слияние стихий"
        : !battle && hasFrozenHero() ? "Герой оттаивает"
        : !battle && hasExitHazard() ? "Эффекты ещё действуют"
        : !battle && priestCasting() ? "Жрица произносит заклинание"
        : !battle && hasFallingBoss() ? "Босс повержен"
        : !battle && hasFinishingDeath() ? "Завершение боя"
        : !battle && warrior.alive && warrior.returnToFormation ? "Отряд перестраивается"
        : !battle && R.sim.tornadoes.some(tornado => tornado.kind === "iceVortex") ? "Ледяной вихрь ещё действует"
        : R.sim.tornadoes.some(tornado => !tornado.caster.id) && !battle ? "Огненный вихрь ещё действует"
        : R.sim.enemies.some(e => e.alive && e.kind === "castleObelisk") ? "Бейте обелиск навыками или уничтожайте стражу"
        : storyLoot ? LOOT_ART[storyLoot.type].prompt
        : curRoom().chest ? (chestLocked() ? "Сундук заперт" : "Откройте сундук") : battle ? combatHint() : "Бой завершён";
      if (!R.aim && !R.tempPanel[DWR.Panel.slotAt(R, DWR.Input.x, DWR.Input.y)]) {
        text(ctx, status, width - 59, 593, "14px", "#c5bfce", "right");
      }
    }
    drawAimHint(ctx);
    drawMenu(ctx);
  }

  const interruptHints = new Set(["howl", "bloodlust", "dragonBreath", "swampVolley", "riftSpike", "silverSentinelBeam",
    "yetiSlam", "iceBreath", "iceVortex", "bansheeScream", "lifeDrain"]);
  function canInterruptWithBomb(sim) {
    return DWR.Sim.canThrowBomb(sim, "noiseBomb") && !sim.bombThrows.length &&
      sim.enemies.some(e => e.alive && e.attack && !e.attack.hit && !e.def.interruptImmune && !e.effects.has("riftStone") &&
        e.attack.windup - e.attack.t > DWR.CONFIG.skills.noiseBomb.flight &&
        interruptHints.has(DWR.Sim.specialAttackKey(e)));
  }
  function combatHint() {
    const sim = R.sim;
    const key = id => {
      const slot = R.tempPanel.indexOf(id);
      if (slot < 0) return null;
      return DWR.PLATFORM.touch ? "«" + DWR.Panel.skillLabel(id) + "»" : DWR.State.data.settings.skillHotkeys[slot]?.label;
    };
    if (sim.enemies.some(e => e.alive && e.furnaceCast)) return "Бейте Крага, чтобы сорвать волну горна";
    if (sim.enemies.some(e => e.alive && e.silverSentinel?.phase === "repair")) return "Ядро открыто · примените сильные атаки";
    if (key("dispel") && DWR.Sim.skillStatus(sim, "dispel").ready) {
      const target = sim.heroOrder.find(id => sim.heroes[id].alive &&
        (sim.heroes[id].effects.has("frozen") || sim.heroes[id].effects.has("swampMark")));
      if (target) return "Снимите эффект · " + key("dispel") + " и портрет героя «" + DWR.CONFIG.heroes[target].name + "»";
    }
    if (key("noiseBomb") && canInterruptWithBomb(sim)) {
      return "Прервите атаку · " + key("noiseBomb") + " и нажатие под врагом";
    }
    if (R.location === "dungeon" && !DWR.State.locationCleared("dungeon") && key("hunterMark") &&
        DWR.Sim.skillStatus(sim, "hunterMark").ready) return DWR.PLATFORM.touch ? "Нажмите «Метку охотника», затем на врага" : "Метка охотника · нажмите " + key("hunterMark") + ", затем на врага";
    return "Бой в комнате";
  }

  function drawFade(ctx) {
    let a = 0;
    if (R.phase === "fadein") a = 1 - R.phaseT / DWR.CONFIG.fadeSec;
    else if (R.phase === "fadeout") a = Math.min(1, R.phaseT / DWR.CONFIG.fadeSec);
    else if (R.phase === "wipeDelay") a = Math.min(0.85, R.phaseT / 1.2);
    if (a > 0) {
      ctx.fillStyle = "rgba(8,6,4," + a + ")";
      ctx.fillRect(-arenaEdge(), 0, CV().w + 2 * arenaEdge(), CV().h);
    }
    if (R.phase === "wipeDelay" && R.phaseT > 0.5) {
      ctx.fillStyle = "#d06a5a"; ctx.font = "44px Segoe UI"; ctx.textAlign = "center";
      ctx.fillText("Отряд пал…", CV().w / 2, 320);
    }
  }

  function drawRoom(ctx) {
    const room = curRoom();
    const bg = DWR.Assets.img["room" + (room.art ?? room.id)];
    const edge = arenaEdge();
    const roomWidth = CV().w + 2 * edge;
    if (bg?.naturalWidth) {
      // Расширяем вид комнаты, сохраняя пропорции изображения и положение пола.
      const zoom = roomWidth / CV().w;
      const floor = room.floorY ?? FLOOR;
      ctx.drawImage(bg, -edge, floor * (1 - zoom), roomWidth, CV().h * zoom);
    } else {
      ctx.fillStyle = "#26211a";
      ctx.fillRect(-edge, 0, roomWidth, CV().h);
    }
  }

  function drawChest(ctx) {
    const r = R.chestRect, x = r.x + r.w / 2;
    standingShadow(ctx, x, r.w * 0.37, r.w * 0.44);
    const img = DWR.Assets.img["chest-v2"];
    if (img?.naturalWidth) {
      // Обе позы имеют общую опору на нижней границе кадра.
      const frame = img.naturalWidth / 2, height = img.naturalHeight * r.w / frame;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, R.chestOpened ? frame : 0, 0, frame, img.naturalHeight,
        r.x, FLOOR - height, r.w, height);
      ctx.restore();
    }
    if (!R.chestOpened) {
      ctx.font = "15px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffd092";
      ctx.fillText(chestLocked() ? "Сундук заперт" : "Открыть сундук", x, r.y + 11);
    }
  }

  function unitPose(u) {
    if (!u.alive) return { pose: "dead", poseT: deathProgress(u) };
    if (u.effects.has("frozen")) return { pose: "frozen", poseT: 0 };
    if (u.effects.has("swampSleep")) return { pose: "idle", poseT: 0 };
    if (u.attackPose) return { pose: u.attackPose.name, poseT: u.attackPose.t / u.attackPose.duration };
    if (u.walking) return { pose: "walk", poseT: DWR.Chars.walkProgress(u) };
    return { pose: "idle", poseT: 0 };
  }

  function riftPose(enemy) {
    if (!enemy.alive) return unitPose(enemy);
    const { motion } = enemy.rift;
    if (motion) {
      const { name, elapsed, duration, originX, exitX, sources } = motion;
      const remnant = part => ({ x: part.x, y: FLOOR, h: part.h });
      return { pose: name, poseT: Math.min(1, elapsed / duration), x: originX ?? enemy.x, exitX,
        sources: sources ? { earth: remnant(sources.earth), fire: remnant(sources.fire) } : undefined };
    }
    if (enemy.effects.has("riftStone")) return { pose: "stone", poseT: 0 };
    const attack = enemy.attack;
    if (!attack) {
      const pose = unitPose(enemy);
      if (pose.pose === "idle") pose.poseT = (R.time / 1.7) % 1;
      return pose;
    }
    const move = attack.riftMove;
    const pose = move === "petrify" || move === "burrow" || move === "cloak" ? "charge" : move;
    const clip = DWR.RiftMotion.clips[pose];
    const contact = clip?.release ?? clip?.contact ?? 0.5;
    const aimed = attack.lockedTarget;
    const target = !attack.hit && aimed?.alive ? { x: aimed.x, y: FLOOR, h: aimed.h } : null;
    return { pose, target, poseT: attack.hit
      ? contact + (1 - contact) * Math.min(1, (attack.t - attack.windup) / attack.recovery)
      : contact * attack.t / attack.windup };
  }

  // Тень-эллипс под ногами — привязывает фигуру к полу
  function shadow(ctx, x, w, y = FLOOR + 6, h = 10) {
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath(); ctx.ellipse(x, y, w, h, 0, 0, 7); ctx.fill();
  }

  function standingShadow(ctx, x, radius, contactRadius) {
    // На плитах сокровищницы тень примыкает к подошвам и обеим ножкам сундука.
    if (curRoom().contactShadows) shadow(ctx, x, contactRadius, FLOOR + 1, 4);
    else shadow(ctx, x, radius);
  }

  const showsBossName = e => e.boss && (e.def.spritePoses || e.def.motion || e.def.rift || e.def.dragon ||
    DWR.AncientMagicMotion.has(e.kind) || DWR.FrostPassSprites?.has(e.kind));

  function enemyArtHeight(e) {
    if (DWR.LichCastleMotion.has(e.kind)) return DWR.LichCastleMotion.height(e);
    if (DWR.FrostPassSprites?.has(e.kind)) return DWR.FrostPassSprites.height(e);
    return DWR.ForgeMotion.howlGeometry(e).height;
  }

  function drawUnits(ctx) {
    const sim = R.sim;
    const floorOffset = DWR.Sim.bypassFloorOffset;
    const units = [...sim.enemies, ...sim.heroOrder.map(id => sim.heroes[id])];
    units.sort((a, b) => floorOffset(a) - floorOffset(b) || Number(keepsCorpse(b)) - Number(keepsCorpse(a)));
    for (const unit of units) {
      ctx.save();
      ctx.translate(0, floorOffset(unit));
      if (unit.id) drawHeroUnit(ctx, unit);
      else drawEnemyUnit(ctx, unit);
      ctx.restore();
    }
  }

  function drawEnemyUnit(ctx, e) {
    if (e.raised || e.merged || e.summonedBy && (R.endingResult || R.sim.lichEscaping)) return;
    if (e.kind === "lichAmulet") {
      if (e.alive && !R.sim.over) {
        const { x, y } = DWR.Sim.amuletCenter(e);
        const top = FLOOR + y + e.h * 0.7;
        bar(ctx, x, top, 78, 17, e.hp / e.maxHp, "#76572d");
        text(ctx, Math.ceil(e.hp) + " / " + e.maxHp, x, top + 13, "700 14px", "#fff4d8", "center");
      }
      return;
    }
    if (e.reducedToAsh) {
      const age = R.phaseT;
      if (age < 0.9) {
        ctx.save();
        ctx.globalAlpha *= 1 - age / 0.9;
        DWR.Chars.draw(ctx, { kind: e.kind, x: e.x, y: FLOOR, h: e.h, facing: e.facing,
          ...DWR.ForgeMotion.lichWindowPose, shatteredAmulet: true }, R.time);
        ctx.restore();
      }
      DWR.LichRelics.ashes(ctx, e, FLOOR, age, reducedMotion.matches);
      return;
    }
    if (e.escape) {
      if (!e.escape.finished) drawBossEscape(ctx, e);
      return;
    }
    const p = e.amuletWindow /* || e.fearCast */ ? DWR.ForgeMotion.lichWindowPose : e.rift ? riftPose(e) : unitPose(e);
    if (e.amuletWindow > 0) drawLichPortal(ctx, e, 1, R.time);
    const visible = DWR.Sim.targetable(e);
    const airLift = DWR.Sim.airLift(e);
    const ancient = DWR.AncientMagicMotion.has(e.kind);
    const frostPass = DWR.FrostPassSprites?.has(e.kind);
    const silver = e.kind === "silverSentinel";
    const silverFalling = silver && !e.alive && p.poseT < e.def.death.land;
    if (e.def.dragon) {
      const landed = p.pose === "dead" && p.poseT >= e.def.fall.land;
      shadow(ctx, e.x + e.h * (landed ? 0.17 : 0.30), e.h * (landed ? 0.68 : 0.53));
    } else if (ancient && (visible || keepsCorpse(e) || e.deathBurst || silverFalling)) {
      ctx.save();
      if (airLift) ctx.globalAlpha *= 0.58;
      shadow(ctx, e.x, e.h * (silver || e.kind === "bronzeSentinel" ? 0.36 : 0.26));
      ctx.restore();
    } else if (e.kind === "castleObelisk") {
      shadow(ctx, e.x, e.h * 0.25, FLOOR - 2, 4);
    } else if (frostPass && (visible || keepsCorpse(e))) {
      ctx.save();
      if (e.kind === "iceSpirit") ctx.globalAlpha *= e.alive ? 0.58 : 0.58 * (1 - p.poseT);
      const radius = e.kind === "whiteWolf" || e.kind === "whiteWolfAdd" ? e.h * 0.45 : e.h * 0.25;
      standingShadow(ctx, e.x, radius, radius * 0.8);
      ctx.restore();
    } else if (visible || !e.alive && e.def.city) shadow(ctx, e.x, e.h * 0.22);
    const outlined = R.hoverTarget === e, flash = (R.flash.get(e) || 0) / 0.18;
    ctx.save();
    if (e.appearT > 0) ctx.globalAlpha = 1 - e.appearT / 0.4;
    if (frostPass) {
      DWR.FrostPassSprites.draw(ctx, DWR.Assets.img, e, { floor: FLOOR - airLift, time: R.time,
        death: p.poseT, flash, outlined, reduce: reducedMotion.matches || R.phase === "fadein" });
    } else if (ancient) {
      DWR.AncientMagicMotion.draw(ctx, DWR.Assets.img, e, { ...p, floor: FLOOR, lift: airLift,
        time: R.time, flash, outlined });
    } else {
      const drawUnit = outlined ? DWR.Chars.drawOutlined : DWR.Chars.draw;
      const attack = e.ritual ? { ritual: true, t: e.ritual.t, windup: e.ritual.duration } : e.attack;
      const cloak = e.effects.get("riftCloak");
      drawUnit(ctx, { kind: e.kind, x: e.x, y: FLOOR - airLift, airLift, h: e.h, facing: e.facing, attack, ...p,
        reduceMotion: reducedMotion.matches || R.phase === "fadein",
        amuletExposed: e.amuletWindow > 0, amuletSelected: Boolean(e.amulet && R.hoverTarget === e.amulet),
        uid: e.uid, immobilized: e.effects.has("stunned"), burstCharge: e.deathBurst && e.deathBurst.elapsed / e.def.deathBurst.windup,
        externalEffects: true, despawned: e.despawned, shieldRaised: e.def.guard?.armor && e.armor > 0,
        shieldLowering: e.shieldLowerT > 0,
        cloakT: cloak && e.alive ? (cloak.duration - cloak.left) / DWR.RiftMotion.clips.burning.duration : undefined,
        enraged: e.kind === "krag" && e.armor === 0, fallForward: e.x + e.h > CV().w, flash }, R.time);
    }
    ctx.restore();
    if (visible || p.pose === "burrow") {
      const height = (p.pose === "stone" ? e.h * 0.72 : enemyArtHeight(e)) + airLift;
      const barY = FLOOR - height - (e.maxArmor ? 20 : 12);
      const width = e.def.dragon ? 150 : e.def.swamp || e.def.finalDuel || silver ? 132 : e.maxArmor ? 116 : 74;
      ctx.save();
      // Во время перемещения сохраняем видимым остаток здоровья того же элементаля.
      if (!visible) ctx.globalAlpha *= 0.55;
      bar(ctx, e.x, barY, width, 8, e.hp / e.maxHp, e.amuletWindow ? "#a99ad9" : e.taunted ? "#e1a05e" : "#b8563e");
      if (e.armor > 0 || silver) bar(ctx, e.x, barY + 10, width, 6, e.armor / e.maxArmor, "#a8cce7");
      const showName = showsBossName(e);
      if (showName) text(ctx, e.def.name, e.x, barY - 10, "600 18px", "#f6ddcf", "center");
      if (visible) {
        if (e.effects.has("swampReflect")) drawSwampReflect(ctx, e, true);
        const statusOffset = showName ? 23 : 0;
        drawStatusBadges(ctx, e, statusOffset, height);
        if (e.effects.has("hunterMark")) {
          const top = e.effects.size > 1 ? statusBadgeY(height, statusOffset) : barY - statusOffset;
          drawHunterMark(ctx, e.x, top);
        }
      }
      ctx.restore();
    } else if (!silver && !frostPass && e.def.death && p.poseT < 1) drawBossDeathFx(ctx, e, p.poseT);
  }

  function drawHeroUnit(ctx, h) {
    if (!h.alive && !R.deaths.has(h)) return;
    const { id } = h;
    /* Проклятие ужаса: отряд покидает зал.
    if (h.alive && R.endingResult?.lichEnding === "fear") {
      const t = Math.max(0, Math.min(1, (R.phaseT - 0.5) / 1.5));
      const x = h.x - (h.x + h.h) * t * t;
      const actorX = reducedMotion.matches ? h.x : x;
      if (reducedMotion.matches) ctx.globalAlpha *= 1 - t;
      standingShadow(ctx, actorX, 52, 40);
      DWR.Chars.draw(ctx, { kind: id, x: actorX, y: FLOOR, h: h.h, facing: t > 0 ? -1 : h.facing,
        pose: t > 0 && !reducedMotion.matches ? "walk" : "idle", poseT: (R.phaseT * 2.4) % 1 }, R.time);
      return;
    }
    */
    const p = unitPose(h);
    if ((id === "priest" || id === "ranger") && R.phase === "fadein" && p.pose === "idle") {
      const progress = Math.min(1, R.phaseT / DWR.CONFIG.fadeSec);
      ctx.translate((progress - 1) * h.h * 0.6, 0);
      p.pose = "walk";
      p.poseT = progress;
    }
    if (h.alive) standingShadow(ctx, h.x, 52, 40);
    else if (curRoom().floorY !== undefined && p.poseT > 0.7) {
      ctx.save();
      ctx.globalAlpha *= (p.poseT - 0.7) / 0.3;
      const offset = id === "ranger" ? 0 : 0.22;
      shadow(ctx, h.x + h.facing * h.h * offset, h.h * 0.43);
      ctx.restore();
    }
    const spike = DWR.Sim.spikeElevation(h);
    if (spike.height > 0) DWR.RiftMotion.drawSpike(ctx, h.x, FLOOR, spike.sourceHeight, spike.height);
    const cast = h.attackPose?.spell && h.attackPose;
    if (cast && h.alive) {
      const { castTime, recovery } = DWR.CONFIG.skills[cast.spell];
      p.poseT = cast.released ? 0.5 + 0.5 * (cast.t - castTime) / recovery : 0.5 * cast.t / castTime;
      if (!cast.released && cast.spell !== "fireTornado") drawSpellCharge(ctx, h, cast.spell, p.poseT, FLOOR - spike.lift);
    } else if (id === "priest" && p.pose === "attack") {
      const release = DWR.CONFIG.skills.fireball.release;
      p.poseT = p.poseT < release ? 0.5 * p.poseT / release : 0.5 + 0.5 * (p.poseT - release) / (1 - release);
    }
    const drawUnit = R.hoverTarget === h ? DWR.Chars.drawOutlined : DWR.Chars.draw;
    drawUnit(ctx, { kind: id, x: h.x, y: FLOOR - spike.lift, h: h.h, facing: h.facing, ...p,
      flash: (R.flash.get(h) || 0) / 0.18 }, R.time);
    if (h.alive) {
      if (cast?.spell === "fireTornado" && !cast.released) drawSpellCharge(ctx, h, cast.spell, p.poseT, FLOOR - spike.lift);
      DWR.AncientMagicMotion.drawVines(ctx, h, FLOOR);
      ctx.save();
      ctx.translate(0, -spike.lift);
      if (h.blockT > 0) drawBlockBubble(ctx, h);
      const barrier = h.effects.get("healBarrier");
      if (barrier) drawHealBarrier(ctx, h, barrier);
      const ice = h.effects.get("frozen");
      if (ice) drawIceBlock(ctx, h.x, h.h, Math.min(1, (ice.duration - ice.left) / ICE_GROW));
      const frostbite = h.effects.get("frostbite");
      if (frostbite) DWR.FrostPassMotion.drawFrostbite(ctx, h, frostbite, FLOOR, R.time, reducedMotion.matches);
      if (h.effects.has("burning") || h.effects.has("ember") || h.effects.has("whelpBurn") || h.effects.has("riftBurn") ||
          h.effects.has("riftCloakBurn")) drawBurning(ctx, h);
      ctx.restore();
      drawStatusBadges(ctx, h, spike.lift);
    }
  }

  function drawVolleySummons(ctx, adds) {
    ctx.save();
    ctx.lineJoin = "round";
    for (const add of adds) {
      if (!add.alive) continue;
      const floor = FLOOR + DWR.Sim.bypassFloorOffset(add);
      const radius = add.h * 0.25;
      ctx.beginPath(); ctx.ellipse(add.x, floor, radius, radius * 0.24, 0, 0, Math.PI * 2);
      ctx.strokeStyle = CAST_ART.swampVolley[1]; ctx.lineWidth = 2.5; ctx.stroke();
      const top = floor - add.h - DWR.Sim.airLift(add) - 17;
      ctx.beginPath(); ctx.moveTo(add.x - 8, top - 10); ctx.lineTo(add.x + 8, top - 10);
      ctx.lineTo(add.x, top); ctx.closePath();
      ctx.fillStyle = CAST_ART.swampVolley[1]; ctx.fill();
      ctx.strokeStyle = "#34222a"; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.restore();
  }

  function drawCastBars(ctx) {
    const rows = [], w = 142, h = 21, iconSize = 25, total = w + iconSize + 5;
    for (const e of R.sim.enemies) {
      const attack = e.attack;
      if (attack?.hidden) continue;
      const finished = attack?.hit && attack.t > attack.windup + DWR.CONFIG.battle.castReleaseFlash;
      if (!e.deathBurst && (!e.alive || !e.furnaceCast && !e.ritual && (!attack || finished))) continue;
      const ancient = DWR.AncientMagicMotion.has(e.kind);
      const key = e.deathBurst ? (e.def.deathBurst.id ?? "sealDeathBurst") : e.furnaceCast ? "furnace"
        : e.ritual ? (e.kind === "lichPriest" ? "raiseUndead" : e.def.swamp ? "swampSummon" : e.ritual.kind)
        : attack?.frostMove ?? DWR.AncientMagicMotion.attackKey(e) ?? DWR.Sim.specialAttackKey(e);
      if (!CAST_ART[key]) continue;
      if (key === "swampVolley" && !attack.hit) drawVolleySummons(ctx, attack.volleyAdds);
      const progress = Math.min(1, e.deathBurst ? e.deathBurst.elapsed / e.def.deathBurst.windup
        : e.furnaceCast ? e.furnaceCast.elapsed / e.def.furnace.duration
        : e.ritual ? e.ritual.t / e.ritual.duration : attack.t / attack.windup);
      const x = Math.max(8, Math.min(e.x - total / 2, CV().w - total - 8));
      const aboveName = showsBossName(e) ? 23 : 0;
      const frostPass = DWR.FrostPassSprites?.has(e.kind);
      const height = enemyArtHeight(e) +
        (frostPass || ancient || DWR.LichCastleMotion.has(e.kind) ? DWR.Sim.airLift(e) : 0);
      const minY = frostPass ? Math.max(6, 6 - roomFloorOffset()) : 6;
      let y = Math.max(minY, FLOOR + (frostPass ? DWR.Sim.bypassFloorOffset(e) : 0) - height - (e.effects.size ? 77 : 47) - aboveName);
      while (y > minY && rows.some(row => Math.abs(row.y - y) < iconSize + 4 && Math.abs(row.x - x) < total + 4)) {
        y = Math.max(minY, y - iconSize - 4);
      }
      rows.push({ x, y });
      const details = e.furnaceCast ? " · " + Math.ceil(e.furnaceCast.remaining)
        : attack?.volleyBonus > 0 ? " +" + Math.round(attack.volleyBonus * 100) + "%" : "";
      drawCastBar(ctx, x, y, iconSize, w, h, CAST_ART[key], progress, details);
    }
    const priest = R.sim.heroes.priest, cast = priest.attackPose;
    if (priest.alive && cast?.spell && !cast.released) {
      const x = Math.max(8, Math.min(priest.x - total / 2, CV().w - total - 8));
      const hasStatus = priest.effects.size > 0;
      drawCastBar(ctx, x, FLOOR - priest.h - (hasStatus ? 78 : 46), iconSize, w, h, CAST_ART[cast.spell],
        Math.min(1, cast.t / DWR.CONFIG.skills[cast.spell].castTime), "");
    }
  }

  function drawCastBar(ctx, x, y, iconSize, w, h, [name, color, icon], progress, details) {
    ctx.save();
    box(ctx, x, y, iconSize, iconSize, "#181723", color, 5);
    if (icon) {
      ctx.save();
      ctx.translate(x + 3, y + 3);
      ctx.scale(0.79, 0.79);
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.lineJoin = "round"; ctx.lineCap = "round";
      ctx.stroke(icon);
      ctx.restore();
    } else drawSnowflake(ctx, x + iconSize / 2, y + iconSize / 2, 8, color, 1.8);

    const left = x + iconSize + 5, top = y + (iconSize - h) / 2;
    box(ctx, left, top, w, h, "#181723", color, 5);
    ctx.save();
    roundRect(ctx, left + 1, top + 1, w - 2, h - 2, 4);
    ctx.clip();
    const filled = (w - 2) * progress;
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.48;
    ctx.fillRect(left + 1, top + 1, filled, h - 2);
    if (filled > 2) {
      ctx.globalAlpha = 0.95;
      ctx.fillRect(left + filled - 1, top + 1, 2, h - 2);
    }
    ctx.restore();
    ctx.font = "600 12px Segoe UI"; ctx.textAlign = "left";
    ctx.fillStyle = "#fff5ea";
    ctx.fillText(name + details, left + 7, top + 15, w - 13);
    ctx.restore();
  }

  function drawBossDeathFx(ctx, boss, progress) {
    const { x, h, kind, facing, def } = boss;
    const { land, tint } = def.death;
    const age = (progress - land) / (1 - land);
    if (age < 0) return;
    const fallsForward = def.death.forward || kind === "lycan";
    const impactX = x + facing * (fallsForward ? 1 : -1) * h * 0.24;
    ctx.save();
    ctx.translate(impactX, FLOOR);
    const flash = 1 - age;
    const dust = ctx.createRadialGradient(0, 0, 2, 0, 0, h * (0.18 + age * 0.28));
    dust.addColorStop(0, tint + "ab"); dust.addColorStop(1, tint + "00");
    ctx.fillStyle = dust;
    ctx.globalAlpha = flash * 0.85;
    ctx.beginPath(); ctx.ellipse(0, 0, h * (0.18 + age * 0.28), 10 + age * 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = tint;
    ctx.lineWidth = 1 + flash * 3;
    ctx.beginPath();
    ctx.ellipse(0, 2, h * (0.13 + age * 0.39), 6 + age * 15, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 21; i++) {
      const px = Math.sin(i * 2.37) * h * (0.09 + age * 0.43);
      const py = -4 - Math.sin(Math.PI * age) * (16 + (i % 6) * 12);
      const size = (4 + i % 5) * (1 - age * 0.65);
      ctx.fillStyle = i % 3 ? tint : "#fff1d6";
      ctx.globalAlpha = flash * (0.43 + (i % 3) * 0.22);
      ctx.fillRect(Math.round(px), Math.round(py), size, size);
    }
    ctx.restore();
  }

  function drawLichPortal(ctx, boss, open, t) {
    const { tint } = boss.def.escape;
    const x = Math.max(72, Math.min(CV().w - 72, boss.x - boss.facing * boss.h * 0.19));
    const y = FLOOR - boss.h * 0.48;
    const width = 2 + 57 * open, height = 6 + boss.h * 0.47 * open;

    ctx.save();
    if (open > 0) {
      const portal = ctx.createLinearGradient(x - width, y, x + width, y);
      portal.addColorStop(0, "#332451");
      portal.addColorStop(0.44, "#141125");
      portal.addColorStop(0.63, "#2b1b4e");
      portal.addColorStop(1, "#8f68cb");
      ctx.globalAlpha = Math.min(1, open * 2);
      ctx.beginPath(); ctx.ellipse(x, y, width, height, 0, 0, Math.PI * 2);
      ctx.fillStyle = portal; ctx.fill();
      ctx.strokeStyle = tint; ctx.lineWidth = 3;
      ctx.shadowColor = "#b68dff"; ctx.shadowBlur = 20; ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.ellipse(x, FLOOR + 1, width * 1.58, width * 0.23, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "#b393e8"; ctx.lineWidth = 2; ctx.stroke();
      for (let i = 0; i < 16; i++) {
        const turn = i * Math.PI / 8 + (reducedMotion.matches ? 0 : t * 2.4);
        const px = x + Math.cos(turn) * (width + 9 + i % 3 * 6);
        const py = y + Math.sin(turn) * (height + 3);
        ctx.fillStyle = i % 3 ? tint : "#e8eaff";
        ctx.fillRect(Math.round(px), Math.round(py), 3 + i % 3, 3);
      }
    }
    ctx.restore();
    return x;
  }

  function drawBossEscape(ctx, boss) {
    const t = boss.escape.elapsed / boss.def.escape.duration;
    const ease = (start, end) => {
      const k = Math.max(0, Math.min(1, (t - start) / (end - start)));
      return k * k * (3 - 2 * k);
    };
    const open = ease(0.06, 0.44) * (1 - ease(0.75, 1));
    const x = drawLichPortal(ctx, boss, open, t);
    const transit = ease(0.30, 0.75);
    const motion = reducedMotion.matches ? 0 : transit;
    if (transit >= 1) return;
    ctx.save();
    ctx.globalAlpha = 1 - ease(0.49, 0.75);
    ctx.translate(boss.x + (x - boss.x) * motion, FLOOR - 26 * motion);
    ctx.scale(1 - 0.72 * motion, 1 - 0.14 * motion);
    DWR.Chars.draw(ctx, {
      kind: boss.kind, x: 0, y: 0, h: boss.h, facing: boss.facing, pose: "escape", poseT: t, flash: 0
    }, R.time);
    ctx.restore();
  }

  const statusBadgeY = (height, offset) => Math.max(3, FLOOR - height - 46 - offset);

  function drawHunterMark(ctx, x, top) {
    const icon = DWR.Assets.statusIcons.hunterMark;
    if (!icon?.naturalWidth) return;
    const size = 36;
    const y = Math.max(3, top - size - 4 + 2 * Math.sin(R.time * 6));
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(icon, x - size / 2, y, size, size);
    ctx.restore();
  }

  function drawStatusBadges(ctx, unit, offset = 0, height = unit.h) {
    const statuses = DWR.Sim.activeStatuses(unit).filter(status => status.id !== "hunterMark");
    const size = 27, advance = size + 5;
    const y = statusBadgeY(height, offset);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    for (const [i, status] of statuses.entries()) {
      const x = unit.x + (i - (statuses.length - 1) / 2) * advance - size / 2;
      const image = status.id === "block" ? DWR.Assets.icons.block : DWR.Assets.statusIcons[status.id];
      const border = DWR.CONFIG.effects[status.id]?.color ?? (status.id === "block" ? "#f1c887" : "#c5a3ec");
      box(ctx, x, y, size, size, "#292234", border, 5);
      if (image?.naturalWidth) ctx.drawImage(image, x + 3, y + 3, size - 6, size - 6);
      else {
        ctx.fillStyle = border;
        if (status.id === "stunned") {
          ctx.beginPath();
          ctx.moveTo(x + 15, y + 4); ctx.lineTo(x + 7, y + 15); ctx.lineTo(x + 13, y + 15);
          ctx.lineTo(x + 11, y + 23); ctx.lineTo(x + 20, y + 11); ctx.lineTo(x + 14, y + 11);
          ctx.closePath(); ctx.fill();
        } else if (status.id === "frozen" || status.id === "frostbite") {
          drawSnowflake(ctx, x + size / 2, y + size / 2, 9, border, 2);
        } else if (STATUS_PATH[status.id]) {
          ctx.save();
          ctx.translate(x + 3, y + 3); ctx.scale(0.87, 0.87);
          ctx.strokeStyle = border; ctx.lineWidth = 2; ctx.lineJoin = "round";
          ctx.stroke(STATUS_PATH[status.id]);
          ctx.restore();
        } else if (status.id === "lycanRegen") {
          ctx.fillRect(x + 11, y + 5, 5, 17);
          ctx.fillRect(x + 5, y + 11, 17, 5);
        }
      }
      if (Number.isFinite(status.duration)) {
        ctx.globalAlpha = Math.min(0.9, 0.9 * (1 - status.left / status.duration));
        ctx.beginPath(); ctx.roundRect(x, y, size, size, 5);
        ctx.fillStyle = "#0c0914"; ctx.fill();
        ctx.globalAlpha = 1;
      }
      if (status.stacks) text(ctx, String(status.stacks), x + size - 3, y + size - 3, "600 12px", "#fff5de", "right");
      else if (status.id === "swampMark" || status.id === "dragonExposed") text(ctx, String(Math.ceil(status.left)), x + size - 3, y + size - 3,
        "700 14px", "#fff5f5", "right");
    }
    ctx.restore();
  }

  function drawThreats(ctx) {
    for (const e of R.sim.enemies) {
      if (DWR.LichCastleMotion.has(e.kind)) {
        DWR.LichCastleMotion.drawGround(ctx, e, FLOOR, R.time, reducedMotion.matches);
      } else if (e.deathBurst) {
        const { windup, radius } = e.def.deathBurst;
        drawGroundThreat(ctx, e.deathBurst.x, radius, e.deathBurst.elapsed / windup, CAST_ART.sealDeathBurst[1], "#c7523580");
      }
      if (!e.alive) continue;
      if (e.appearT > 0) drawSummonCircle(ctx, e);
      if (DWR.AncientMagicMotion.has(e.kind)) drawAncientThreat(ctx, e);
      else if ((e.ritual && !e.ritual.hit) || ((e.attack?.beam || e.attack?.freezing || e.attack?.swampMove || e.attack?.lichMove) && !e.attack.hit)) {
        drawNecroticCharge(ctx, e);
      }
      if (e.def.guard?.status === "swampReflect" && e.attack?.guarding && !e.attack.hit) drawSwampReflect(ctx, e, false);
      if ((e.attack?.howling || e.attack?.buffing && e.def.buff.id === "orcWarCry") && !e.attack.hit) {
        const phase = Math.min(1, e.attack.t / e.attack.windup);
        const { x, y } = DWR.ForgeMotion.howlGeometry(e);
        drawHowlWave(ctx, x, FLOOR + y, phase, true);
      }
      const attack = e.attack, target = attack?.lockedTarget;
      if (attack?.frostMove && !attack.hit) drawFrostPassThreat(ctx, e, attack);
      if (target?.alive && !attack.hit && (attack.stunning || attack.projectile === "firebolt")) {
        const strength = Math.max(0, Math.min(1, attack.t / attack.windup));
        ctx.save();
        ctx.beginPath(); ctx.ellipse(target.x, FLOOR + 3, 42, 15, 0, 0, Math.PI * 2);
        ctx.fillStyle = "#8d32174d"; ctx.fill();
        ctx.strokeStyle = "#ffac6d"; ctx.globalAlpha = 0.4 + strength * 0.6; ctx.lineWidth = 3; ctx.stroke();
        ctx.restore();
      }
      if (e.kind === "skeletonM" && e.attack && !e.attack.hit) {
        const staff = DWR.Chars.staffPoint(e);
        if (staff) drawMageOrb(ctx, staff.x, FLOOR + staff.y, e.attack.t / e.attack.windup, e.attack.buffing);
      }
    }
    for (const shot of R.sim.attacks) {
      if (shot.kind === "dryadSpore" && shot.startX !== null && !shot.resolved) {
        const { color } = DWR.CONFIG.effects.dryadPoison;
        drawAncientArea(ctx, shot.x, FLOOR, shot.caster.def.attack.radius, color, 0.9);
      }
    }
    for (const { alive, attack, x: enemyX, facing, def } of R.sim.enemies) {
      if (!alive || !attack || attack.hit || attack.frostMove || !(attack.heavy || attack.wave || attack.party)) continue;
      const k = attack.t / attack.windup;
      const direction = Math.sign(attack.targetX - enemyX) || facing;
      const range = attack.wave?.range ?? 0;
      const fullField = attack.heavy && def.smash.field;
      const x = fullField ? CV().w / 2 : attack.heavy ? (attack.groundX + def.smash.contactReach) / 2
        : attack.party ? CV().w / 2 : attack.targetX + range * direction / 2;
      const radius = fullField ? CV().w / 2 - 4
        : attack.heavy ? Math.max(4, x) : attack.party ? CV().w / 2 - 18 : range / 2 || 90;
      drawGroundThreat(ctx, x, radius, k, attack.heavy ? "#ff9569" : "#e78dc4", attack.heavy ? "#c7523549" : "#ba529666");
    }
  }

  function drawGroundThreat(ctx, x, radius, progress, color, fill) {
    ctx.save();
    ctx.globalAlpha = 0.28 + 0.65 * progress;
    ctx.beginPath();
    ctx.ellipse(x, FLOOR + 2, radius, 22, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = color; ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x, FLOOR + 2, (radius - 1) * progress, 21 * progress, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "#ffd092"; ctx.stroke();
    ctx.restore();
  }

  function drawFrostPassThreat(ctx, enemy, attack) {
    const key = attack.frostMove;
    const color = CAST_ART[key][1];
    const charge = Math.max(0, Math.min(1, attack.t / attack.windup));
    const ground = FLOOR + DWR.Sim.bypassFloorOffset(enemy);
    const target = attack.lockedTarget;
    if (key === "packCall") {
      for (const x of attack.spawnPoints) drawAncientArea(ctx, x, FLOOR, 40, color, charge);
      drawAncientArea(ctx, enemy.x, ground, enemy.h * 0.48, color, charge);
    } else if (key === "yetiRoar") {
      for (const hero of Object.values(R.sim.heroes)) {
        if (hero.alive) drawAncientArea(ctx, hero.x, FLOOR + DWR.Sim.bypassFloorOffset(hero), 39, color, charge);
      }
    } else if (key === "yetiSlam") {
      const { originX, reach } = attack;
      const left = Math.max(0, originX - reach), right = Math.min(CV().w, originX + reach);
      drawFrostDirection(ctx, originX, left, -1, color, charge);
      drawFrostDirection(ctx, originX, right, 1, color, charge);
      drawAncientArea(ctx, originX, FLOOR, 35, color, charge);
    } else if (key === "iceVortex" || key === "iceBreath") {
      const { originX, reach, direction } = attack;
      drawFrostDirection(ctx, originX, Math.max(0, Math.min(CV().w, originX + direction * reach)), direction, color, charge);
    } else if (key === "frostBolt") {
      const bolt = DWR.FrostPassMotion.boltOrigin(enemy);
      const y = ground + bolt.y - DWR.Sim.airLift(enemy);
      const endX = target?.x ?? attack.targetX;
      const endY = target ? FLOOR + DWR.Sim.bypassFloorOffset(target) - target.h * 0.52 : FLOOR + attack.targetY;
      ctx.save();
      ctx.strokeStyle = color; ctx.lineWidth = 2;
      ctx.globalAlpha *= 0.24 + 0.55 * charge;
      ctx.setLineDash([6, 9]);
      ctx.beginPath(); ctx.moveTo(bolt.x, y); ctx.lineTo(endX, endY); ctx.stroke();
      ctx.restore();
      DWR.FrostPassMotion.drawBolt(ctx, bolt.x, y, Math.atan2(endY - y, endX - bolt.x), charge);
      if (target?.alive) drawAncientArea(ctx, target.x, FLOOR + DWR.Sim.bypassFloorOffset(target), 38, color, charge);
    }
  }

  function drawFrostDirection(ctx, originX, endX, direction, color, charge) {
    const radius = Math.max(1, Math.abs(endX - originX) / 2);
    drawAncientArea(ctx, (originX + endX) / 2, FLOOR, radius, color, charge);
    ctx.save();
    ctx.globalAlpha *= 0.25 + 0.75 * charge;
    ctx.strokeStyle = color; ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.lineJoin = "round";
    const step = Math.max(37, radius / 5);
    for (let distance = 21; distance < 2 * radius - 5; distance += step) {
      const x = originX + direction * distance;
      ctx.beginPath(); ctx.moveTo(x - direction * 7, FLOOR - 1); ctx.lineTo(x, FLOOR + 4);
      ctx.lineTo(x - direction * 7, FLOOR + 9); ctx.stroke();
    }
    ctx.restore();
  }

  function drawAncientArea(ctx, x, y, radius, color, progress) {
    ctx.save();
    ctx.globalAlpha *= 0.32 + 0.55 * progress;
    ctx.beginPath(); ctx.ellipse(x, y + 4, radius, 14, 0, 0, Math.PI * 2);
    ctx.fillStyle = color + "26"; ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.restore();
  }

  function drawAncientThreat(ctx, enemy) {
    const attack = enemy.attack;
    const key = DWR.AncientMagicMotion.attackKey(enemy);
    if (!key || attack.hit || !CAST_ART[key]) return;
    const color = CAST_ART[key][1];
    const charge = Math.min(1, attack.t / attack.windup);
    if (key === "dryadVines") {
      for (const hero of Object.values(R.sim.heroes)) {
        if (hero.alive) drawAncientArea(ctx, hero.x, FLOOR + DWR.Sim.bypassFloorOffset(hero), 34, color, charge);
      }
    } else if (key === "sentinelDischarge") {
      drawGroundThreat(ctx, attack.originX, enemy.def.discharge.radius, charge, color, "#527fb866");
    } else if (key === "sentinelBreath") {
      const radius = enemy.def.breath.range / 2;
      drawGroundThreat(ctx, attack.originX + attack.direction * radius, radius, charge, color, "#c7523549");
    } else if (key === "dryadSpore") {
      drawAncientArea(ctx, attack.lockedTarget?.x ?? attack.targetX, FLOOR, enemy.def.attack.radius, color, charge);
    } else if (key === "silverSentinelBeam") {
      drawGroundThreat(ctx, CV().w / 2, CV().w / 2 - 3, charge, color, "#4778c25c");
    } else if (key === "silverSentinelDash" && attack.t < attack.windup) {
      const path = attack.targetX - attack.originX;
      drawGroundThreat(ctx, attack.originX + path / 2, Math.max(14, Math.abs(path) / 2), charge, color, "#4778c25c");
    } else if (key === "silverSentinelSword" && attack.lockedTarget?.alive) {
      drawAncientArea(ctx, attack.lockedTarget.x, FLOOR + DWR.Sim.bypassFloorOffset(attack.lockedTarget), 42, color, charge);
    } else if (key === "sealEmpower" || key === "sealHeal" || key === "sealBeam") {
      const origin = DWR.AncientMagicMotion.releasePoint(enemy, key, FLOOR);
      ctx.save();
      ctx.globalAlpha *= 0.26 + charge * 0.64;
      ctx.strokeStyle = color; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(origin.x, origin.y, 8 + 12 * charge, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([6, 9]);
      ctx.lineDashOffset = reducedMotion.matches ? 0 : -R.time * 42;
      ctx.beginPath(); ctx.moveTo(origin.x, origin.y); ctx.lineTo(attack.targetX, FLOOR + attack.targetY); ctx.stroke();
      ctx.restore();
    }
  }

  function drawHowlWave(ctx, x, y, progress, charging = false) {
    const count = charging ? 2 : 3;
    ctx.save();
    ctx.strokeStyle = charging ? "#ffd98d" : "#ffe6ad";
    ctx.lineWidth = charging ? 3 : 5;
    for (let i = 0; i < count; i++) {
      const k = charging ? (1 - progress) * 0.70 + i * 0.24 : progress - i * 0.14;
      if (k < 0) continue;
      ctx.globalAlpha = charging ? (0.35 + progress * 0.48) : Math.max(0, 0.82 * (1 - progress));
      ctx.beginPath();
      ctx.ellipse(x, y, 24 + k * (charging ? 84 : 560), 16 + k * (charging ? 50 : 160), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSummonCircle(ctx, unit) {
    const phase = 1 - unit.appearT / 0.4;
    const wolves = unit.kind === "whiteWolfAdd";
    ctx.save();
    ctx.globalAlpha = 1 - 0.8 * phase;
    ctx.beginPath();
    ctx.ellipse(unit.x, FLOOR + 1, 26 + phase * 29, 8 + phase * 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = wolves ? "#9c7d4270" : "#6a3fbc70"; ctx.fill();
    ctx.strokeStyle = wolves ? CAST_ART.packCall[1] : "#d0a5ff"; ctx.lineWidth = 3; ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const x = unit.x - 33 + i * 13;
      const y = FLOOR - 9 - phase * (42 + (i % 3) * 17);
      ctx.fillStyle = wolves ? "#f6dda9" : i % 2 ? "#b98bff" : "#9daeea";
      ctx.fillRect(x, y, 4, 5);
    }
    ctx.restore();
  }

  function drawSwampFracture(ctx, x, charge) {
    ctx.save();
    ctx.globalAlpha = 0.27 + 0.61 * charge;
    ctx.translate(x, FLOOR + 1);
    ctx.scale(0.5 + charge * 0.5, 1);
    ctx.beginPath();
    ctx.moveTo(-51, 6); ctx.lineTo(-23, -4); ctx.lineTo(-10, 3); ctx.lineTo(0, -2);
    ctx.lineTo(17, 5); ctx.lineTo(29, -4); ctx.lineTo(53, 4);
    ctx.moveTo(0, -2); ctx.lineTo(-3, -11); ctx.lineTo(19, -16);
    ctx.moveTo(17, 5); ctx.lineTo(7, 12);
    ctx.strokeStyle = "#56377b"; ctx.lineWidth = 8; ctx.stroke();
    ctx.strokeStyle = CAST_ART.swampSummon[1]; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }

  function drawSwampReflect(ctx, unit, active) {
    const effect = active ? unit.effects.get("swampReflect") : null;
    const progress = active ? 1 : Math.min(1, unit.attack.t / unit.attack.windup);
    const age = reducedMotion.matches ? 0 : R.time;
    const opacity = active ? Math.min(1, effect.left / 0.23) : 0.2 + 0.42 * progress;
    const size = unit.h * (0.4 + 0.6 * progress) * (1 + 0.012 * Math.sin(age * 6.5));
    drawDefenseSphere(ctx, unit.x, FLOOR - DWR.Sim.airLift(unit) - unit.h * 0.51,
      size, age, 0, opacity, REFLECTION_SPHERE);
  }

  function drawSnowflake(ctx, x, y, radius, color, width, rotation = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      ctx.moveTo(0, 0); ctx.lineTo(radius, 0);
      ctx.moveTo(radius * 0.49, -radius * 0.26); ctx.lineTo(radius * 0.69, 0);
      ctx.lineTo(radius * 0.49, radius * 0.26);
      ctx.rotate(Math.PI / 3);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawNecroticCharge(ctx, enemy) {
    const attack = enemy.ritual ? { ritual: true, t: enemy.ritual.t, windup: enemy.ritual.duration } : enemy.attack;
    const staff = DWR.Chars.staffPoint(enemy, attack);
    if (!staff) return;
    const y = FLOOR + staff.y;
    const charge = Math.min(1, attack.t / attack.windup);
    const spell = CAST_ART[attack.swampMove];
    ctx.save();
    ctx.globalAlpha = 0.28 + charge * 0.62;
    ctx.beginPath(); ctx.arc(staff.x, y, 12 + charge * 14, 0, Math.PI * 2);
    ctx.strokeStyle = spell?.[1] ?? (attack.ritual ? "#d0a1ff" : attack.freezing ? "#9fddff" : "#96ffe0");
    ctx.lineWidth = 3; ctx.stroke();
    const corpse = enemy.ritual?.corpse;
    if (corpse) {
      ctx.beginPath(); ctx.ellipse(corpse.x, FLOOR + 1, 33 + charge * 12, 9 + charge * 5, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#6a3fbc70"; ctx.fill(); ctx.stroke();
      ctx.setLineDash([4, 8]);
      ctx.lineDashOffset = -R.time * 40;
      ctx.beginPath(); ctx.moveTo(staff.x, y); ctx.quadraticCurveTo((staff.x + corpse.x) / 2, y - 30, corpse.x, FLOOR);
      ctx.lineWidth = 2; ctx.stroke();
    }
    for (const spawnX of enemy.ritual?.spawnPoints ?? []) drawSwampFracture(ctx, spawnX, charge);
    if (attack.swampMove === "swampVolley") {
      ctx.beginPath(); ctx.ellipse(enemy.x, FLOOR + 2, 64 + charge * 34, 11 + 4 * charge, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#6d2e5499"; ctx.fill(); ctx.stroke();
      ctx.setLineDash([6, 9]);
      ctx.lineDashOffset = reducedMotion.matches ? 0 : -R.time * 55;
      ctx.beginPath();
      for (const target of attack.volleyTargets ?? []) {
        if (!target.alive) continue;
        ctx.moveTo(staff.x, y);
        ctx.lineTo(target.x, FLOOR - target.h * 0.55 - DWR.Sim.airLift(target));
      }
      ctx.lineWidth = 1.8; ctx.stroke();
    } else if (!attack.ritual) {
      ctx.setLineDash([6, 9]);
      ctx.lineDashOffset = -R.time * 55;
      ctx.beginPath(); ctx.moveTo(staff.x, y); ctx.lineTo(attack.targetX, FLOOR + attack.targetY);
      ctx.lineWidth = 1.5; ctx.stroke();
    }
    if (attack.freezing) {
      const glow = ctx.createRadialGradient(staff.x, y, 2, staff.x, y, 32 + charge * 12);
      glow.addColorStop(0, "#ccf9ffbc"); glow.addColorStop(1, "#479fff00");
      ctx.fillStyle = glow;
      ctx.fillRect(staff.x - 45, y - 45, 90, 90);
      ctx.setLineDash([]);
      drawSnowflake(ctx, staff.x, y, 11 + charge * 10, "#eafdff", 2.6, charge * Math.PI / 2);
      drawSnowflake(ctx, attack.targetX, FLOOR + attack.targetY, 12 + charge * 7, "#bceaff", 2.3);
    }
    ctx.restore();
  }

  function drawNecroticBeams(ctx) {
    for (const beam of R.beams) {
      const staff = DWR.Chars.staffPoint(beam.caster);
      if (!staff) continue;
      const startY = FLOOR + staff.y, endY = FLOOR + beam.y;
      const fade = Math.max(0, 1 - beam.t / 0.34);
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(staff.x, startY);
      for (let i = 1; i < 10; i++) {
        const k = i / 10;
        const ripple = Math.sin(R.time * 55 + i * 1.9) * 8 * Math.sin(k * Math.PI);
        ctx.lineTo(staff.x + (beam.x - staff.x) * k, startY + (endY - startY) * k + ripple);
      }
      ctx.lineTo(beam.x, endY);
      ctx.strokeStyle = "#773bc8"; ctx.lineWidth = 27 * fade + 4; ctx.stroke();
      ctx.strokeStyle = "#68e2c6"; ctx.lineWidth = 12 * fade + 2; ctx.stroke();
      ctx.strokeStyle = "#f1fff1"; ctx.lineWidth = 4 * fade + 1; ctx.stroke();
      ctx.beginPath(); ctx.arc(beam.x, endY, 10 + 34 * (1 - fade), 0, Math.PI * 2);
      ctx.strokeStyle = "#b29eef"; ctx.lineWidth = 3; ctx.stroke();
      ctx.restore();
    }
  }

  function drawMageOrb(ctx, x, y, strength, buffing = false, direction = 0) {
    const radius = 5 + 10 * strength;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(direction);
    ctx.beginPath(); ctx.arc(0, 0, radius + 5, 0, Math.PI * 2);
    ctx.fillStyle = buffing ? "#efb56f42" : "#7162e863"; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-radius * 2.2, 0); ctx.lineTo(-radius, -radius * 0.58);
    ctx.lineTo(-radius * 0.43, -radius); ctx.lineTo(radius * 0.60, -radius * 0.75);
    ctx.lineTo(radius, 0); ctx.lineTo(radius * 0.60, radius * 0.75);
    ctx.lineTo(-radius * 0.43, radius); ctx.lineTo(-radius, radius * 0.50); ctx.closePath();
    ctx.fillStyle = buffing ? "#d58855" : "#7041b5"; ctx.fill();
    ctx.beginPath(); ctx.arc(radius * 0.14, 0, radius * 0.66, 0, Math.PI * 2);
    ctx.fillStyle = buffing ? "#ffe4a2" : "#7be3d1"; ctx.fill();
    ctx.fillStyle = buffing ? "#fff3c9" : "#e0ffec";
    ctx.fillRect(0, -radius * 0.23, radius * 0.45, radius * 0.45);
    ctx.restore();
  }

  function drawNecroticBurst(ctx, x, y, progress, color) {
    const radius = 12 + 25 * progress;
    ctx.save();
    ctx.globalAlpha = 1 - progress;
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = color; ctx.lineWidth = 4 * (1 - progress) + 1; ctx.stroke();
    ctx.fillStyle = color;
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4 + progress;
      ctx.fillRect(x + Math.cos(angle) * radius - 2, y + Math.sin(angle) * radius - 2, 4, 4);
    }
    ctx.restore();
  }

  function drawMeleeImpact(ctx, { x, y, kind, side, art, t }) {
    const age = t / art.duration;
    ctx.save();
    if (kind === "smash") {
      ctx.globalAlpha = 0.75 * (1 - age);
      ctx.strokeStyle = art.tint;
      ctx.lineWidth = 5 * (1 - age) + 1;
      ctx.beginPath();
      ctx.ellipse(x, FLOOR - 5, 26 + 122 * age, 9 + 20 * age, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.translate(x, FLOOR + y);
    ctx.scale(side * art.scale, art.scale);
    ctx.fillStyle = art.tint;
    ctx.globalAlpha = Math.max(0, 1 - age * 1.6);
    ctx.strokeStyle = art.core;
    ctx.lineWidth = 2.5;
    for (const offset of kind === "claw" ? [-15, 0, 15] : [0]) {
      ctx.save();
      ctx.translate(offset * 0.8, offset);
      ctx.beginPath();
      ctx.moveTo(42, -43 + 16 * age);
      ctx.quadraticCurveTo(14, -40, -31, 33);
      ctx.quadraticCurveTo(kind === "claw" ? 3 : -3, -28, 42, -43 + 16 * age);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(26, -34);
      ctx.quadraticCurveTo(2, -19, -20, 16);
      ctx.stroke();
      ctx.restore();
    }

    ctx.globalAlpha = (1 - age) ** 1.35;
    for (let i = 0; i < 9; i++) {
      const angle = -2.6 + i * 0.63;
      const travel = 10 + age * (40 + i % 4 * 14);
      const size = Math.max(2, (i % 3 + 3) * (1 - age));
      ctx.fillStyle = i % 3 ? art.tint : art.core;
      const dx = Math.cos(angle) * travel;
      const dy = Math.sin(angle) * travel + 16 * age ** 2;
      ctx.fillRect(Math.round(dx), Math.round(dy), size, size);
    }
    ctx.fillStyle = art.core;
    ctx.globalAlpha = Math.max(0, 1 - age * 4);
    ctx.fillRect(-3, -15, 6, 30);
    ctx.fillRect(-12, -3, 24, 6);
    ctx.restore();
  }

  function drawBlockBubble(ctx, hero) {
    const age = hero.blockDuration - hero.blockT;
    const grow = 1 - (1 - Math.min(1, age / 0.26)) ** 3;
    const fade = Math.min(1, hero.blockT / 0.34);
    const hit = Math.max(0, (R.flash.get(hero) || 0) / 0.18);
    const pulse = Math.sin(age * 6.5);
    const x = hero.x, y = FLOOR - hero.h * 0.51;
    const size = hero.h * (0.4 + 0.6 * grow) * (0.99 + 0.014 * pulse + 0.027 * hit);
    drawDefenseSphere(ctx, x, y, size, age, hit, Math.min(1, age / 0.08) * fade, BLOCK_SPHERE);
  }

  function drawDefenseSphere(ctx, x, y, size, age, hit, opacity, palette) {
    const rx = size * 0.52, ry = size * 0.56;

    ctx.save();
    ctx.globalAlpha *= opacity;
    ctx.translate(x, y);
    ctx.scale(rx, ry);

    const shell = ctx.createRadialGradient(-0.17, -0.13, 0.17, 0, 0, 1);
    shell.addColorStop(0, palette.shell[0]);
    shell.addColorStop(0.68, palette.shell[1]);
    shell.addColorStop(0.91, palette.shell[2]);
    shell.addColorStop(1, palette.shell[3]);
    ctx.fillStyle = shell;
    ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = hit > 0.45 ? palette.flash : palette.edge;
    ctx.shadowColor = palette.glow;
    ctx.shadowBlur = 9 + 9 * hit;
    ctx.lineWidth = 2.2 / rx;
    ctx.stroke();

    ctx.lineCap = "round";
    ctx.lineWidth = (2.2 + 1.6 * hit) / rx;
    ctx.strokeStyle = palette.highlight;
    for (let i = 0; i < 2; i++) {
      const phase = age * 1.45 + i * Math.PI - 2.45;
      ctx.beginPath(); ctx.arc(0, 0, 0.98, phase, phase + 0.64); ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = palette.sparks;
    for (let i = 0; i < 8; i++) {
      const a = age * (1.5 + i % 2 * 0.16) + i * Math.PI / 4;
      const r = 1.02 + 0.075 * Math.sin(age * 4 + i);
      const spark = (2.4 + 1.1 * Math.sin(age * 7 + i * 2)) / rx;
      ctx.fillRect(Math.cos(a) * r - spark / 2, Math.sin(a) * r - spark / 2, spark, spark);
    }
    ctx.restore();
  }

  function bar(ctx, cx, y, w, hgt, frac, color) {
    ctx.fillStyle = "#141210"; ctx.fillRect(cx - w / 2 - 1, y - 1, w + 2, hgt + 2);
    ctx.fillStyle = color; ctx.fillRect(cx - w / 2, y, Math.max(0, w * Math.min(1, frac)), hgt);
  }

  function drawHealBarrier(ctx, hero, barrier) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, barrier.left / 0.40);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#c9e9ff";
    ctx.fillStyle = "#a4dcff22";
    ctx.shadowColor = "#7bbbf7";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.ellipse(hero.x, FLOOR - hero.h * 0.5, hero.h * 0.33, hero.h * 0.53, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function drawLoot(ctx) {
    const p = !R.aim && worldPoint(DWR.Input.x, DWR.Input.y);
    for (const it of R.items) {
      const art = LOOT_ART[it.type];
      const { size, height = size, color } = art;
      const floorY = lootFloorY(art);
      const storyOnFloor = art.prompt && it.grounded;
      if (storyOnFloor) shadow(ctx, it.x, size * 0.43, floorY - 5, 7);
      if (p && it.grounded && nearLoot(p, it)) {
        ctx.fillStyle = color + "32";
        ctx.beginPath(); ctx.ellipse(it.x, floorY, size * 0.54, 7, 0, 0, Math.PI * 2); ctx.fill();
      }
      if (it.type === "potion") DWR.Panel.drawIcon(ctx, "potion", it.x - size / 2, it.y - size / 2, size);
      else {
        const image = DWR.Assets.img[it.type];
        if (image?.naturalWidth) ctx.drawImage(image, it.x - size / 2, it.y - height / 2, size, height);
      }
      if (storyOnFloor) {
        text(ctx, art.prompt, it.x, it.y - height / 2 - 4, "600 16px", color, "center");
      }
    }
    const rune = DWR.Assets.img.rune;
    if (R.runeDrop && rune?.naturalWidth) {
      const { x, y, since } = R.runeDrop;
      const age = (R.time - since) / 1.1;
      if (age < 1) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, 4 * (1 - age));
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(rune, x - 24, y - 66 * Math.sin(age * Math.PI / 2), 48, 48);
        ctx.restore();
      }
    }
  }

  const ARROW_ART = {
    arrow: ["arrow", 52],
    multi: ["arrow-multishot", 66],
    precise: ["arrow-precise", 108]
  };

  function drawArrow(ctx, kind, x, y, angle, anchor = 0.5) {
    const [sprite, length] = ARROW_ART[kind] || ARROW_ART.arrow;
    const special = DWR.Assets.img[sprite];
    const img = special?.naturalWidth ? special : DWR.Assets.img.arrow;
    if (!img?.naturalWidth) return;
    const height = length * img.naturalHeight / img.naturalWidth;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, -length * anchor, -height / 2, length, height);
    ctx.restore();
  }

  function drawFireFrame(ctx, name, progress, x, y, anchorX, anchorY, angle = 0) {
    const clip = DWR.Assets.frames[name];
    const image = clip?.[Math.min(clip.length - 1, Math.floor(progress * clip.length))];
    if (!image?.naturalWidth) return false;
    const scale = 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, -anchorX * scale, -anchorY * scale, image.naturalWidth * scale, image.naturalHeight * scale);
    ctx.restore();
    return true;
  }

  function projectileOrigin(attack) {
    if (attack.origin) return attack.origin;
    const { caster, kind, facing } = attack;
    if (kind === "dryadSpore" || kind === "sealBeam") {
      return DWR.AncientMagicMotion.releasePoint(caster, kind, 0, attack.startX, facing);
    }
    const source = { kind: caster.kind, h: caster.h, x: attack.startX, facing };
    if (kind === "frostBolt") {
      const { x, y } = DWR.FrostPassMotion.boltOrigin(source);
      return { x, y: y + DWR.Sim.bypassFloorOffset(caster) - DWR.Sim.airLift(caster) };
    }
    if (kind === "riftFireball" || kind === "riftBoulder") {
      return DWR.RiftMotion.projectileOrigin({ ...source, y: 0 }, kind === "riftFireball" ? "fireball" : "boulder");
    }
    if (kind === "firebolt") return { x: source.x + facing * source.h * 0.47, y: -source.h * 0.75 };
    let grip;
    if (kind === "fire") grip = DWR.Chars.fireRelease(source);
    else if (kind === "enemyArrow") grip = DWR.Chars.enemyBowRelease(source);
    else if (kind === "necroticOrb" || kind === "frost") {
      grip = DWR.Chars.staffPoint(source, { t: 1, windup: 1, freezing: kind === "frost" });
    }
    else if (SWAMP_SHOTS.has(kind)) grip = DWR.Chars.staffPoint(source, { t: 1, windup: 1, swampMove: kind });
    else if (kind === "arrow" || kind === "multi" || kind === "precise") grip = DWR.Chars.bowRelease(source);
    return {
      x: grip?.x ?? source.x + 30 * facing,
      y: grip?.y ?? -caster.h * 0.55
    };
  }

  function drawProjectile(ctx, shot) {
    const { kind, arc } = shot;
    const start = projectileOrigin(shot);
    const k = Math.min(1, (shot.t - shot.windup) / shot.flight);
    const dx = shot.x - start.x, dy = shot.y - start.y;
    const x = start.x + dx * k, y = FLOOR + start.y + dy * k - arc * 4 * k * (1 - k);
    const angle = Math.atan2(dy - arc * 4 * (1 - 2 * k), dx);
    if (kind === "frostBolt") {
      DWR.FrostPassMotion.drawBolt(ctx, x, y, angle);
    } else if (kind === "dryadSpore") {
      DWR.AncientMagicMotion.drawSpore(ctx, x, y, angle, shot.t - shot.windup);
    } else if (kind === "sealBeam") {
      DWR.AncientMagicMotion.drawSealBeam(ctx, x, y, angle, k);
    } else if (kind === "riftFireball" || kind === "riftBoulder") {
      DWR.RiftMotion.drawProjectile(ctx, { x, y, h: shot.caster.h, facing: Math.sign(dx) || shot.facing,
        progress: k, fire: kind === "riftFireball" });
    } else if (kind === "fire" || kind === "cityFireball") {
      const emerge = kind === "cityFireball" ? 0.52 + 0.48 * Math.min(1, (shot.t - shot.windup) / 0.08) : 1;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(emerge, emerge);
      if (!drawFireFrame(ctx, "fireball-flight", k, 0, 0, 70, 18, angle)) {
        ctx.fillStyle = "#ff9b49";
        ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    } else if (kind === "firebolt") {
      ctx.save();
      ctx.translate(x, y); ctx.rotate(angle);
      ctx.shadowColor = "#ff7c42"; ctx.shadowBlur = 12;
      ctx.strokeStyle = "#ff924e"; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(-32, 0); ctx.lineTo(3, 0); ctx.stroke();
      ctx.fillStyle = "#fff5b7"; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-5, 4); ctx.lineTo(-5, -4);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    } else if (kind === "necroticOrb") {
      drawMageOrb(ctx, x, y, 0.91, false, angle);
    } else if (SWAMP_SHOTS.has(kind)) {
      ctx.save();
      ctx.translate(x, y); ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(-38, 0); ctx.lineTo(-5, -8); ctx.lineTo(14, 0); ctx.lineTo(-5, 8); ctx.closePath();
      ctx.fillStyle = CAST_ART[kind][1]; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-11, 0); ctx.lineTo(2, -4); ctx.lineTo(12, 0); ctx.lineTo(2, 4); ctx.closePath();
      ctx.fillStyle = "#fff5e7"; ctx.fill();
      ctx.restore();
    } else if (kind === "frost") {
      ctx.save();
      ctx.translate(x, y); ctx.rotate(angle);
      ctx.beginPath(); ctx.moveTo(-55, 0); ctx.lineTo(-5, -13); ctx.lineTo(24, 0);
      ctx.lineTo(-5, 13); ctx.closePath();
      ctx.fillStyle = "#69c5fb80"; ctx.fill();
      ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(-3, -9); ctx.lineTo(22, 0);
      ctx.lineTo(-3, 9); ctx.closePath();
      ctx.fillStyle = "#dcfbff"; ctx.fill();
      ctx.restore();
      drawSnowflake(ctx, x, y, 13, "#d3f2ff", 2, k * Math.PI);
    } else if (kind === "slash") {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(-15, -28); ctx.quadraticCurveTo(35, 0, -15, 28);
      ctx.quadraticCurveTo(14, 0, -15, -28);
      ctx.fillStyle = "#ffd092"; ctx.fill();
      ctx.restore();
    } else {
      // При выстреле в маленький камень в точку попадания приходит наконечник.
      drawArrow(ctx, kind, x, y, angle, shot.target.kind === "lichAmulet" ? 0.5 + 0.5 * k : 0.5);
    }
  }

  function drawClawWave(ctx, wave) {
    const x = wave.origin + wave.direction * wave.distance;
    const fade = Math.min(1, (wave.range - wave.distance) / 42);
    ctx.save();
    ctx.translate(x, FLOOR - 8);
    ctx.scale(wave.direction, 1);
    ctx.globalAlpha = fade;

    const ground = ctx.createRadialGradient(-12, 0, 2, -12, 0, 52);
    ground.addColorStop(0, "#d57cca9e");
    ground.addColorStop(1, "#a24d9100");
    ctx.fillStyle = ground;
    ctx.beginPath();
    ctx.ellipse(-12, 0, 54, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 2; i >= 0; i--) {
      const tail = -i * 15, height = 100 - i * 15;
      ctx.globalAlpha = fade * (1 - i * 0.23);
      ctx.fillStyle = "#d98ace";
      ctx.beginPath();
      ctx.moveTo(tail - 20, -height);
      ctx.quadraticCurveTo(tail + 18, -height * 0.67, tail, -8);
      ctx.quadraticCurveTo(tail - 3, -height * 0.55, tail - 20, -height);
      ctx.fill();
      ctx.strokeStyle = "#ffe2f4";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(tail - 16, -height + 5);
      ctx.quadraticCurveTo(tail + 12, -height * 0.69, tail, -16);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSmashWave(ctx, wave) {
    const x = wave.origin + wave.direction * wave.distance;
    ctx.save();
    ctx.translate(x, FLOOR - 1);
    ctx.scale(wave.direction, 1);
    ctx.globalAlpha = Math.min(1, 0.15 + (wave.range - wave.distance) / 65);
    const glow = ctx.createLinearGradient(0, -82, 0, 13);
    glow.addColorStop(0, "#ffbd5c09"); glow.addColorStop(0.72, "#ed794a77"); glow.addColorStop(1, "#ffe1a1dc");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.moveTo(-105, 4); ctx.lineTo(-77, -21); ctx.lineTo(-55, -19);
    ctx.lineTo(-38, -50); ctx.lineTo(-22, -39); ctx.lineTo(-15, -78); ctx.lineTo(4, -49);
    ctx.lineTo(17, -26); ctx.lineTo(24, 2); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#ffd18c"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-95, 3); ctx.lineTo(-65, -3); ctx.lineTo(-43, 5); ctx.lineTo(-22, -4);
    ctx.lineTo(-5, 3); ctx.lineTo(22, 0); ctx.lineTo(7, -29); ctx.lineTo(-9, -48); ctx.stroke();
    for (let i = 0; i < 9; i++) {
      const age = (wave.distance / 94 + i * 0.37) % 1;
      ctx.fillStyle = i % 2 ? "#835039" : "#dfb180";
      ctx.fillRect(-16 - 65 * age + (i % 3) * 9, -4 - Math.sin(age * Math.PI) * (15 + i * 4), 4 + i % 4, 4 + i % 4);
    }
    ctx.restore();
  }

  function drawGroundSmash(ctx, x, progress) {
    ctx.save();
    ctx.globalAlpha = 1 - progress;
    ctx.strokeStyle = "#ffd18c";
    ctx.lineWidth = 6 - 4 * progress;
    ctx.beginPath(); ctx.ellipse(x, FLOOR, 16 + 108 * progress, 5 + 20 * progress, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#fff0b5";
    ctx.beginPath(); ctx.ellipse(x, FLOOR - 1, 39 * (1 - progress) + 2, 10 * (1 - progress) + 1, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawIceBlock(ctx, x, height, rise, opacity = 1) {
    const scale = height / 210;
    ctx.save();
    ctx.translate(x, FLOOR);
    ctx.scale(scale, scale);
    ctx.globalAlpha = opacity;
    const visible = 222 * rise * (2 - rise);
    ctx.beginPath(); ctx.rect(-90, -visible, 180, visible + 6); ctx.clip();
    const tint = ctx.createLinearGradient(-66, 0, 51, -202);
    tint.addColorStop(0, "#3873aa9b"); tint.addColorStop(0.54, "#509cd96e"); tint.addColorStop(1, "#b0edffb5");
    ctx.fillStyle = tint; ctx.fill(ICE_BLOCK);
    for (const [facet, color] of ICE_FACETS) {
      ctx.fillStyle = color; ctx.fill(facet);
    }
    ctx.strokeStyle = "#a2e8ffa8"; ctx.lineWidth = 3; ctx.lineJoin = "round"; ctx.stroke(ICE_BLOCK);
    ctx.strokeStyle = "#e0f9ffb0"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-55, -155); ctx.lineTo(-16, -205); ctx.lineTo(15, -204);
    ctx.moveTo(64, -148); ctx.lineTo(69, -98); ctx.lineTo(63, -61);
    ctx.moveTo(-40, -75); ctx.lineTo(-17, -97); ctx.lineTo(-3, -124); ctx.stroke();
    ctx.restore();
  }

  function drawIceParticles(ctx, { x, h }, progress, thawing) {
    ctx.save();
    ctx.globalAlpha = 1 - progress;
    for (let i = 0; i < 14; i++) {
      const dx = Math.cos(i * 2.4) * (thawing ? 44 : 14) + Math.cos(i * 2.4) * progress * 48;
      const y = thawing ? -h * (0.16 + (i % 7) * 0.12) + 160 * progress ** 1.6
        : -h * 0.56 + Math.sin(i * 2.4) * (12 + progress * 85);
      const size = 3 + i % 4;
      ctx.fillStyle = i % 2 ? "#80c6f3" : "#dcfbff";
      ctx.beginPath(); ctx.moveTo(x + dx, FLOOR + y - size);
      ctx.lineTo(x + dx + size, FLOOR + y); ctx.lineTo(x + dx - 1, FLOOR + y + size * 1.5);
      ctx.lineTo(x + dx - size, FLOOR + y); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function drawBurning(ctx, hero) {
    ctx.save();
    ctx.translate(hero.x, FLOOR);
    const fire = ctx.createLinearGradient(0, 2, 0, -58);
    fire.addColorStop(0, "#ffe09faa"); fire.addColorStop(0.42, "#ff7f427c"); fire.addColorStop(1, "#c1451900");
    ctx.fillStyle = fire;
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 17;
      const tip = 36 + 21 * Math.sin(R.time * 16 + i * 2);
      ctx.beginPath(); ctx.moveTo(x - 10, 3); ctx.quadraticCurveTo(x - 5, -tip * 0.5, x + 3, -tip);
      ctx.quadraticCurveTo(x + 14, -tip * 0.55, x + 13, 3); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function drawFurnaceWave(ctx, wave) {
    const x = wave.origin + wave.distance * wave.direction;
    const time = R.time * (reducedMotion.matches ? 4 : 14);
    ctx.save();
    ctx.translate(x, FLOOR);
    ctx.scale(-wave.direction, 1);
    ctx.globalAlpha = Math.min(1, (wave.range - wave.distance) / 94);

    const floorHeat = ctx.createLinearGradient(0, 0, 350, 0);
    floorHeat.addColorStop(0, "#ffe2aacc");
    floorHeat.addColorStop(0.2, "#ff9147aa");
    floorHeat.addColorStop(1, "#f54d1900");
    ctx.fillStyle = floorHeat;
    ctx.beginPath(); ctx.ellipse(157, 3, 171, 20, 0, 0, Math.PI * 2); ctx.fill();

    const curtain = ctx.createLinearGradient(0, 7, 0, -242);
    curtain.addColorStop(0, "#ffce78");
    curtain.addColorStop(0.22, "#ff9a43f0");
    curtain.addColorStop(0.62, "#e44b1cdf");
    curtain.addColorStop(1, "#a2232088");
    ctx.fillStyle = curtain;
    ctx.beginPath(); ctx.moveTo(0, 8);
    for (let i = 0; i < 8; i++) {
      const foot = i * 41;
      const peak = (1 - i / 8) ** 0.65 * (202 + 22 * Math.sin(time + i * 2.4));
      ctx.bezierCurveTo(foot + 2, -peak * 0.42, foot - 4, -peak * 0.76, foot + 24, -peak);
      ctx.bezierCurveTo(foot + 16, -peak * 0.52, foot + 42, -peak * 0.30, foot + 41, 1);
    }
    ctx.lineTo(342, 10); ctx.closePath(); ctx.fill();

    const core = ctx.createLinearGradient(0, 8, 0, -145);
    core.addColorStop(0, "#fffcce");
    core.addColorStop(0.44, "#ffc564e8");
    core.addColorStop(1, "#ff723100");
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.moveTo(0, 7);
    for (let i = 0; i < 7; i++) {
      const foot = i * 34 + 4;
      const peak = (1 - i / 7) * (116 + 19 * Math.sin(time * 1.18 + i * 1.7));
      ctx.quadraticCurveTo(foot + 2, -peak * 0.70, foot + 20, -peak);
      ctx.quadraticCurveTo(foot + 15, -peak * 0.38, foot + 34, 2);
    }
    ctx.lineTo(249, 9); ctx.closePath(); ctx.fill();

    for (let i = 0; i < 26; i++) {
      const life = (i * 0.179 + time * 0.05) % 1;
      const dx = (i * 47 % 230) + life * 74;
      const dy = -18 - life * (132 + i % 5 * 14);
      const size = (2 + i % 4) * (1 - life * 0.55);
      ctx.fillStyle = i % 3 ? "#ff9f54a8" : "#ffefb8d1";
      ctx.fillRect(Math.round(dx), Math.round(dy), size * 1.6, size);
    }
    ctx.restore();
  }

  function drawBombArea(ctx, x, radius, noise) {
    ctx.save();
    ctx.beginPath(); ctx.ellipse(x, FLOOR, radius, 24, 0, 0, Math.PI * 2);
    ctx.fillStyle = noise ? "#7fcfef33" : "#fa784333"; ctx.fill();
    ctx.setLineDash([7, 5]); ctx.strokeStyle = noise ? "#b9edff" : "#ffac70"; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }

  function drawSacrifice(ctx) {
    const { warrior, priest, ranger } = R.sim.heroes;
    if (!warrior.alive || !warrior.effects.has("sacrifice")) return;
    ctx.save();
    ctx.lineCap = "round";
    for (const ally of [priest, ranger]) {
      if (!ally.alive) continue;
      const y = FLOOR - ally.h * 0.54, end = FLOOR - warrior.h * 0.58;
      ctx.beginPath(); ctx.moveTo(ally.x, y); ctx.quadraticCurveTo((ally.x + warrior.x) / 2, Math.min(y, end) - 47, warrior.x, end);
      ctx.lineWidth = 8; ctx.strokeStyle = "#f6be7744"; ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = "#ffca80"; ctx.setLineDash([4, 10]);
      ctx.lineDashOffset = -R.time * 54; ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.restore();
  }

  function drawSpellCharge(ctx, hero, skill, poseT, baseY) {
    const progress = Math.min(1, poseT * 2);
    const [ , color] = CAST_ART[skill];
    ctx.save();
    if (skill === "fireTornado") {
      const orb = DWR.Chars.fireRelease(hero, poseT);
      ctx.translate(orb.x, baseY + orb.y);
      const scale = hero.h / 600;
      ctx.scale(scale, scale);
    } else {
      ctx.translate(hero.x + hero.h * 0.10, baseY - hero.h * 0.62);
    }
    ctx.globalAlpha = 0.26 + 0.58 * progress;
    ctx.strokeStyle = color; ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      ctx.rotate(0.12);
      const radius = 15 + (1 - progress) * 22 + i * 8;
      ctx.beginPath(); ctx.ellipse(0, 0, radius, radius * 0.53, 0, R.time * 4 + i, R.time * 4 + i + 4.1);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFireTornado(ctx, tornado) {
    const { launch } = tornado;
    let progress = 1, x = tornado.x, y = FLOOR;
    if (launch && launch.elapsed < launch.duration) {
      progress = launch.elapsed / launch.duration;
      x = launch.x + (launch.landingX - launch.x) * progress;
      y += launch.y * (1 - progress ** 1.48);
    } else if (tornado.caster.id === "priest") {
      // Начальная дуга меняет только рисунок. Попадания по-прежнему определяет симуляция.
      progress = Math.min(1, Math.abs(x - tornado.origin) / (tornado.speed * 0.28));
      if (progress < 1) {
        const orb = DWR.Chars.fireRelease({ x: tornado.origin, h: tornado.caster.h, facing: tornado.direction });
        x += (orb.x - tornado.origin) * (1 - progress);
        y += orb.y * (1 - progress ** 1.48);
      }
    }
    const scale = 0.075 + 0.925 * progress ** 1.65;
    const edge = tornado.direction < 0 ? 0 : CV().w;
    const growth = Math.min(1, Math.abs(x - (launch?.x ?? tornado.origin)) / 95);
    const fade = Math.min(1, Math.abs(edge - x) / 95);
    const height = 244 + 70 * growth, time = R.time * (reducedMotion.matches ? 6 : 15);
    ctx.save();
    if (tornado.caster.id === "priest") y += height * 0.5 * 0.075 * (1 - progress);
    ctx.translate(x, y);
    ctx.scale(tornado.direction * scale, scale);
    ctx.globalAlpha = fade;

    const glow = ctx.createRadialGradient(0, 0, 5, 0, 0, 87);
    glow.addColorStop(0, "#fff2b3eb"); glow.addColorStop(0.28, "#ff993f9e"); glow.addColorStop(1, "#fd541900");
    ctx.save(); ctx.scale(1, 0.26);
    ctx.fillStyle = glow; ctx.fillRect(-87, -87, 174, 174);
    ctx.restore();

    const funnel = ctx.createLinearGradient(0, 5, 0, -height);
    funnel.addColorStop(0, "#fff2b7ee"); funnel.addColorStop(0.25, "#ff9445c9");
    funnel.addColorStop(0.62, "#f86a26a8"); funnel.addColorStop(1, "#d8402119");
    ctx.fillStyle = funnel;
    ctx.beginPath(); ctx.moveTo(-22, 0);
    ctx.bezierCurveTo(-13, -height * 0.27, -88, -height * 0.58, -118, -height);
    ctx.bezierCurveTo(-57, -height * 1.05, 35, -height * 1.03, 79, -height * 0.97);
    ctx.bezierCurveTo(35, -height * 0.65, 43, -height * 0.28, 22, 0);
    ctx.closePath(); ctx.fill();

    ctx.lineCap = "round";
    for (let i = 0; i < 14; i++) {
      const rise = (i / 14 + time * 0.10) % 1;
      const phase = time + i * 2.25, radius = 20 + rise * 84;
      const cx = -28 * rise + Math.sin(phase * 0.7) * (4 + rise * 6);
      const cy = -rise * height;
      ctx.globalAlpha = fade * (0.92 - rise * 0.39);
      ctx.lineWidth = 4 + 6 * (1 - rise);
      ctx.strokeStyle = i % 3 ? "#ff8741" : "#ffcb72";
      ctx.beginPath(); ctx.ellipse(cx, cy, radius, 7 + rise * 14, -0.09, phase, phase + 4.5); ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = "#fff5bc";
      ctx.beginPath(); ctx.ellipse(cx, cy, radius, 7 + rise * 14, -0.09, phase + 1.1, phase + 2.3); ctx.stroke();
    }

    for (let i = 0; i < 24; i++) {
      const rise = (i * 0.17 + time * 0.075) % 1;
      const orbit = time * 1.35 + i * 2.399;
      const x = Math.cos(orbit) * (29 + 92 * rise) - 35 * rise;
      const y = -rise * (height + 25) + Math.sin(orbit) * 12;
      ctx.globalAlpha = fade * (0.85 - rise * 0.48);
      ctx.fillStyle = i % 3 ? "#ffab5d" : "#fff6be";
      const size = 2 + i % 4;
      ctx.fillRect(Math.round(x), Math.round(y), size, size * 1.6);
    }
    ctx.restore();
  }

  function drawSpellProjectiles(ctx) {
    for (const bomb of R.sim.bombThrows) {
      const t = bomb.t / bomb.flight;
      const x = bomb.origin + (bomb.x - bomb.origin) * t;
      const y = FLOOR + bomb.y * (1 - t) - 356 * t * (1 - t);
      ctx.save();
      ctx.translate(x, y); ctx.rotate(t * 5.2);
      DWR.Panel.drawIcon(ctx, bomb.id, -17, -17, 34);
      ctx.fillStyle = bomb.id === "noiseBomb" ? "#b9edff" : "#ffcf6b";
      for (let i = 0; i < 3; i++) {
        ctx.globalAlpha = 0.9 - i * 0.2;
        ctx.fillRect(5 + i * 6, -15 - i * 3 + Math.sin(R.time * 28 + i) * 4, 3, 3);
      }
      ctx.restore();
    }
  }

  function drawSpellImpact(ctx, effect) {
    const t = 1 - effect.t / effect.duration;
    if (effect.spellEffect === "sacrificeRedirect") {
      const x = effect.from.x + (effect.to.x - effect.from.x) * t;
      drawNecroticBurst(ctx, x, FLOOR - effect.to.h * 0.57, t * 0.8, "#f9ce8a");
      return;
    }
    if (effect.spellEffect === "bombImpact" || effect.spellEffect === "noiseBombImpact") {
      const noise = effect.spellEffect === "noiseBombImpact";
      if (!noise) drawFireFrame(ctx, "fireball-impact", t, effect.x, FLOOR - 36, 45, 41);
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = noise ? "#b9edff" : "#ffaf69"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(effect.x, FLOOR, Math.max(3, effect.radius * t), 8 + 16 * t, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      return;
    }
    const unit = effect.unit, x = unit.x, y = FLOOR - unit.h * 0.52 - DWR.Sim.airLift(unit);
    if (effect.spellEffect === "tornadoHit") {
      drawFireFrame(ctx, "fireball-impact", t, x, y, 45, 41);
      drawNecroticBurst(ctx, x, y, t, "#ff9d63");
      return;
    }
    const dispel = effect.spellEffect === "dispel";
    ctx.save(); ctx.translate(x, y);
    ctx.globalAlpha = Math.min(1, t * 6) * (1 - t);
    ctx.strokeStyle = dispel ? "#a3f5eb" : "#ffe8a1"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 45 - t * 88, 34 + t * 43, 15 + t * 10, 0, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const angle = i * Math.PI * 2 / 7;
      const dx = Math.cos(angle) * (20 + 50 * t), dy = Math.sin(angle) * 28 - 42 * t;
      const size = dispel ? 3 : 5;
      ctx.beginPath(); ctx.moveTo(dx - size, dy); ctx.lineTo(dx + size, dy);
      ctx.moveTo(dx, dy - size); ctx.lineTo(dx, dy + size); ctx.stroke();
    }
    ctx.restore();
  }

  function drawSwampTransfer(ctx, aura) {
    const reflect = aura.type === "swampReflect";
    const from = reflect ? aura.caster : aura.unit, to = reflect ? aura.unit : aura.caster;
    const fromY = FLOOR - from.h * 0.56 - DWR.Sim.airLift(from);
    const toY = FLOOR - to.h * 0.56 - DWR.Sim.airLift(to);
    const t = 1 - aura.t / aura.duration, bend = reflect ? 11 : 24;
    ctx.save();
    ctx.strokeStyle = aura.transfer;
    ctx.globalAlpha = 0.8 * (1 - t);
    ctx.lineWidth = reflect ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(from.x, fromY);
    ctx.quadraticCurveTo((from.x + to.x) / 2, (fromY + toY) / 2 - bend * 2, to.x, toY);
    ctx.stroke();
    if (!reducedMotion.matches) {
      ctx.fillStyle = "#fff5f7";
      for (let i = 0; i < 3; i++) {
        const k = Math.max(0, Math.min(1, t * 1.4 - i * 0.15));
        ctx.fillRect(from.x + (to.x - from.x) * k - 2,
          fromY + (toY - fromY) * k - bend * 4 * k * (1 - k) - 2, 4, 4);
      }
    }
    ctx.restore();
  }

  function drawFx(ctx) {
    drawNecroticBeams(ctx);
    drawSpellProjectiles(ctx);
    for (const shot of R.sim.attacks) {
      if (shot.target.kind === "lichAmulet" && !shot.target.alive) continue;
      if (shot.flight > 0 && shot.startX !== null) drawProjectile(ctx, shot);
    }
    for (const wave of R.sim.groundWaves) {
      if (wave.kind === "smash") drawSmashWave(ctx, wave);
      else if (wave.kind === "claw") drawClawWave(ctx, wave);
      else if (wave.kind === "yetiSlam") DWR.FrostPassMotion.drawSlamWave(ctx, wave, FLOOR);
    }
    for (const { x, y, t } of R.explosions)
      drawFireFrame(ctx, "fireball-impact", t / EXPLOSION_SECONDS, x, y, 45, 41);
    for (const hit of R.meleeImpacts) drawMeleeImpact(ctx, hit);
    for (const a of R.auras) {
      // лечение — мягкое свечение вокруг героя (не глухая плашка поверх спрайта)
      if (a.castleFx) {
        DWR.LichCastleMotion.drawFx(ctx, a, FLOOR, R.time, reducedMotion.matches);
      } else if (a.ancientFx) {
        DWR.AncientMagicMotion.drawEffect(ctx, a, FLOOR);
      } else if (a.frostPassFx) {
        DWR.FrostPassMotion.drawImpact(ctx, a, FLOOR, a.color);
      } else if (a.spellEffect) {
        drawSpellImpact(ctx, a);
      } else if (a.transfer) {
        drawSwampTransfer(ctx, a);
      } else if (a.howl) {
        drawHowlWave(ctx, a.x, a.y, 1 - a.t / 0.82);
      } else if (a.groundSmash) {
        drawGroundSmash(ctx, a.x, 1 - a.t / GROUND_IMPACT);
      } else if (a.ice === "freeze") {
        drawIceParticles(ctx, a, 1 - a.t / ICE_IMPACT, false);
      } else if (a.ice === "thaw") {
        const remaining = a.t / ICE_THAW;
        drawIceBlock(ctx, a.x, a.h, remaining ** 1.6, remaining);
        drawIceParticles(ctx, a, 1 - remaining, true);
      } else if (a.necrotic) {
        drawNecroticBurst(ctx, a.x, a.y, 1 - a.t / 0.35, a.color ?? "#8ff3d2");
      } else if (a.status) {
        const color = DWR.CONFIG.effects[a.status]?.color ?? "#d8a2fc";
        drawNecroticBurst(ctx, a.unit.x, FLOOR - a.unit.h * 0.55, 1 - a.t / 0.55, color);
      } else if (a.unit) {
        const k = Math.min(1, a.t * 2.5);
        const r = (a.unit.h || 210) * 0.55;
        const g = ctx.createRadialGradient(a.unit.x, FLOOR - (a.unit.h || 210) * 0.45, r * 0.2,
                                           a.unit.x, FLOOR - (a.unit.h || 210) * 0.45, r);
        g.addColorStop(0, a.potion ? "rgba(142,208,160," + 0.45 * k + ")" : "rgba(232,240,208," + 0.40 * k + ")");
        g.addColorStop(1, "rgba(142,208,160,0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(a.unit.x, FLOOR - (a.unit.h || 210) * 0.45, r, 0, 7); ctx.fill();
      }
    }
    ctx.font = "bold 20px Segoe UI"; ctx.textAlign = "center";
    for (const f of R.floaters) {
      ctx.globalAlpha = Math.min(1, f.t * 1.6);
      ctx.strokeStyle = "#121119"; ctx.lineWidth = 4; ctx.lineJoin = "round";
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
      ctx.globalAlpha = 1;
    }
  }

  function text(ctx, label, x, y, font, color, align = "left") {
    ctx.font = font + " Segoe UI";
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(label, x, y);
  }

  function box(ctx, x, y, w, h, fill, border, radius = 8) {
    roundRect(ctx, x, y, w, h, radius);
    ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = border; ctx.lineWidth = 1; ctx.stroke();
  }

  function drawButton(ctx, r, label, primary = false) {
    const hover = DWR.Input && inRect(DWR.Input.x, DWR.Input.y, r);
    box(ctx, r.x, r.y, r.w, r.h, primary ? (hover ? "#ffe3ba" : "#ffd092") : (hover ? "#30313e" : "#22232f"),
        primary || hover ? "#ffd092" : "#454451");
    text(ctx, label, r.x + r.w / 2, r.y + r.h / 2 + 5, "600 15px", primary ? "#201713" : "#f5eee5", "center");
  }

  function drawNextArrow(ctx) {
    drawRoomArrow(ctx, NEXT, nextTargetAt(DWR.Input.x, DWR.Input.y));
    const next = DWR.CONFIG.rooms[R.seq[R.roomIdx + 1]];
    const label = next ? (next.chest ? "К сундуку" : next.boss ? "К боссу" : "В бой") : "К итогам";
    drawArrowLabel(ctx, NEXT_LABEL, label);
  }

  function drawRetreatArrow(ctx) {
    drawRoomArrow(ctx, RETREAT, retreatTargetAt(DWR.Input.x, DWR.Input.y), -1);
    drawArrowLabel(ctx, RETREAT_LABEL, "Отступить");
  }

  function drawArrowLabel(ctx, { x, y, w, h }, label) {
    box(ctx, x, y, w, h, "#19151dea", "#a27d4d", 5);
    text(ctx, label, x + w / 2, y + 15, "600 12px", "#ffe4ab", "center");
  }

  function drawRoomArrow(ctx, { x, y, w, h }, hover, direction = 1) {
    const pulse = reducedMotion.matches ? 0 : (1 - Math.cos(R.time * 2 * Math.PI / 1.6)) / 2;
    const scale = 1 + pulse * 0.12 + (hover ? 0.05 : 0);

    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(scale * direction, scale);
    ctx.beginPath();
    ctx.moveTo(-25, -8);
    ctx.lineTo(-1, -8);
    ctx.lineTo(-1, -20);
    ctx.lineTo(26, 0);
    ctx.lineTo(-1, 20);
    ctx.lineTo(-1, 8);
    ctx.lineTo(-25, 8);
    ctx.closePath();
    ctx.lineJoin = "round";
    ctx.shadowColor = "#edaf6090";
    ctx.shadowBlur = 7 + pulse * 9;
    ctx.fillStyle = hover ? "#6b492d" : "#332523";
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#19151d";
    ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = hover ? "#ffe4ab" : "#eec179";
    ctx.stroke();
    ctx.restore();
  }

  function drawHeader(ctx) {
    const room = curRoom();
    const subtitle = room.zone ? room.zone + " · " + room.name
      : room.chest ? "Сокровищница" : room.name || (room.boss ? "Босс" : "");
    if (subtitle) text(ctx, subtitle, 34, 37, room.zone ? "600 14px" : "600 12px", "#ffd092");
    ctx.fillStyle = "#f5eee5"; ctx.font = "34px Georgia"; ctx.textAlign = "left";
    ctx.fillText(DWR.CONFIG.locations[R.location].name, 34, subtitle ? 76 : HEADER_CONTROL_Y + 11);
    const x0 = firstMapX(R.seq.length), y = HEADER_CONTROL_Y;
    for (const [i, roomId] of R.seq.entries()) {
      const x = x0 + i * MAP_STEP;
      const active = i === R.roomIdx, passed = i < R.roomIdx;
      const step = DWR.CONFIG.rooms[roomId];
      if (i > 0) {
        ctx.fillStyle = passed || active ? "#a17c57" : "#353542";
        ctx.fillRect(x - 20, y - 0.5, 10, 1);
      }
      const icon = step.boss ? DWR.Assets.img["map-boss"] : step.chest ? DWR.Assets.img["map-chest"] : null;
      const fill = icon ? (step.boss ? "#37202a" : "#332922") : active ? "#ffd092" : "#20212a";
      box(ctx, x - 10, y - 10, 20, 20, fill, active ? "#ffd092" : passed ? "#a17c57" : "#454451", 5);
      if (icon?.naturalWidth) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha = passed ? 0.75 : 1;
        ctx.drawImage(icon, x - 7, y - 7, 14, 14);
        ctx.restore();
      } else if (passed) {
        text(ctx, "✓", x, y + 4, "600 12px", "#ffd092", "center");
      } else if (active) {
        text(ctx, "◆", x, y + 4, "12px", "#201713", "center");
      }
    }
  }

  function drawPartyBar(ctx, x, y, w, label, value, max, color, roundValue) {
    const height = 16, fraction = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
    box(ctx, x, y, w, height, "#11151d", "#454653", 4);
    if (fraction > 0) {
      ctx.save();
      roundRect(ctx, x + 1, y + 1, w - 2, height - 2, 3);
      ctx.clip();
      ctx.fillStyle = color;
      ctx.fillRect(x + 1, y + 1, (w - 2) * fraction, height - 2);
      ctx.restore();
    }
    text(ctx, label, x + 7, y + 12, "600 11px", "#f5eee5");
    text(ctx, `${Math.max(0, roundValue(value))} / ${max}`, x + w - 7, y + 12, "600 11px", "#f5eee5", "right");
  }

  function drawPartyAuto(ctx, hero, left, y, right) {
    const labels = hero.alive ? R.tempPanel
      .filter(id => R.sim.autoSkills.has(id) && DWR.CONFIG.skills[id]?.owner === hero.id)
      .map(DWR.Panel.skillLabel) : [];
    text(ctx, "Авто", left, y, "11px", "#b0aaba");
    let start = left + 29;
    const font = "600 11px";
    ctx.font = font + " Segoe UI";
    let line = "";
    for (const label of labels) {
      const next = line ? line + " · " + label : label;
      if (line && ctx.measureText(next).width > right - start) {
        text(ctx, line, start, y, font, "#a9dfc2");
        start = left;
        line = label;
        y += 12;
      } else line = next;
    }
    text(ctx, line || (hero.alive ? "выкл." : "—"), start, y, font, line ? "#a9dfc2" : "#b0aaba");
  }

  function drawParty(ctx) {
    for (const [i, id] of R.sim.heroOrder.entries()) {
      const h = R.sim.heroes[id];
      const r = partyCard(i), right = r.x + r.w - 9;
      const [resource, key, color] = PARTY[id];
      const hp = h.hp / h.maxHp;
      const border = R.hoverTarget === h ? "#ffd092" : (R.flash.get(h) || 0) > 0 ? "#bf7473" : "#353542";
      box(ctx, r.x, r.y, r.w, r.h, "#191a23", border);
      const portrait = { x: r.x + 10, y: r.y + 10, w: 49, h: 56 };
      const left = portrait.x + portrait.w + 11;
      box(ctx, portrait.x, portrait.y, portrait.w, portrait.h, "#262632", "#353542", 6);
      const img = DWR.Assets.img[id];
      if (img?.naturalWidth) {
        ctx.save();
        roundRect(ctx, portrait.x, portrait.y, portrait.w, portrait.h, 6); ctx.clip();
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha = h.alive ? 1 : 0.35;
        ctx.drawImage(img, 57, 38, 38, 43, portrait.x, portrait.y, portrait.w, portrait.h);
        ctx.restore();
      }
      text(ctx, DWR.CONFIG.heroes[id].name, left, r.y + 19, "600 15px", "#f5eee5");
      if (!h.alive) text(ctx, "Вне боя", right, r.y + 19, "12px", "#ff938a", "right");
      drawPartyBar(ctx, left, r.y + 26, right - left, "Здоровье", h.hp, h.maxHp,
        hp > 0.35 ? "#32675c" : "#7a4149", Math.ceil);
      const max = key === "mana" ? h.manaMax : DWR.CONFIG.resources[key].max;
      drawPartyBar(ctx, left, r.y + 45, right - left, resource, h[key], max,
        h.alive ? color : "#353440", Math.floor);

      const damageLabel = "Урон авто";
      text(ctx, damageLabel, left, r.y + 73, "12px", "#b0aaba");
      text(ctx, id === "priest" ? "—" : partyNumber.format(h.dmg),
        left + ctx.measureText(damageLabel).width + 6, r.y + 73, "600 12px", "#f5eee5");
      text(ctx, `Крит ${partyNumber.format(h.critChance * 100)}%`, right, r.y + 73, "12px", "#ffd092", "right");
      drawPartyAuto(ctx, h, left, r.y + 85, right);
    }
    const { x, y: lootY, w, h } = LOOT_CARD;
    box(ctx, x, lootY, w, h, "#191a23", "#353542");
    text(ctx, "Добыча за рейд", x + 9, lootY + 16, "600 13px", "#f5eee5");
    text(ctx, R.runCoins + " монет", x + 9, lootY + 33, "600 14px", "#ffd092");
    text(ctx, "Руны " + R.runRunes, x + w - 9, lootY + 33, "600 13px", "#ddd3ff", "right");
    text(ctx, R.sim.stats.autoCoins ? "Монеты собираются автоматически" : DWR.PLATFORM.touch ? "Касанием — всё, при переходе — 80%" : "Курсором — всё, при переходе — 80%", x + 9, lootY + 48, "11px", "#c9c4d2");
  }

  function drawSpeed(ctx) {
    const y = SPEED_CARD_Y, { x, w } = PARTY_CARD;
    box(ctx, x, y, w, BOARD.y + BOARD.h - y, "#191a23", "#353542");
    text(ctx, "Скорость боя", x + 9, y + 17, "600 13px", "#f5eee5");
    for (const button of SPEED_BUTTONS) {
      const label = "×" + partyNumber.format(button.speed);
      if (button.speed <= R.maxSpeed) drawButton(ctx, button, label, button.speed === R.battleSpeed);
      else drawLockedSpeed(ctx, button, label);
    }
  }

  function drawLockedSpeed(ctx, { x, y, w, h }, label) {
    const color = "#8e8898";
    box(ctx, x, y, w, h, "#171821", "#2d2c37");
    text(ctx, label, x + 6, y + 19, "600 12px", color);
    const lockX = x + w - 12;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(lockX, y + 12, 2.5, Math.PI, 0);
    ctx.stroke();
    roundRect(ctx, lockX - 4, y + 12, 8, 7, 1.5);
    ctx.stroke();
  }

  function drawMenu(ctx) {
    if (R.menu !== "retreat") return;
    const { width, height } = ctx.canvas;
    ctx.fillStyle = "#090910bb";
    ctx.fillRect(0, (CV().h - height) / 2, width, height);
    ctx.save();
    ctx.translate(extraWidth / 2, 0);
    box(ctx, 376, 241, 528, 206, "#191a23", "#75604d", 14);
    ctx.fillStyle = "#f5eee5"; ctx.font = "35px Georgia"; ctx.textAlign = "center";
    ctx.fillText("Отступить?", 640, 299);
    text(ctx, "Подобранная добыча сохранится", 640, 327, "15px", "#b0aaba", "center");
    drawButton(ctx, RETREAT_CONFIRM.yes, "Отступить", true);
    drawButton(ctx, RETREAT_CONFIRM.no, "Отмена");
    ctx.restore();
  }

  function drawAimHint(ctx) {
    let label = R.notice?.until > R.time ? R.notice.text : "";
    if (R.aim) {
      const skill = DWR.CONFIG.skills[R.aim.id];
      const target = R.aim.kind === "targeted" ? "врага"
        : R.aim.kind === "ground" ? "точку на поле боя"
        : skill?.targetEnemies ? "героя, его карточку или врага" : "героя или его карточку";
      label = (R.aim.press ? "Перетащите на " : DWR.PLATFORM.touch ? "Коснитесь цели: " : "ЛКМ — выбрать ") + target;
    }
    if (!label) return;
    const center = BOARD.x + BOARD.w / 2;
    const top = BOARD.y + 14;
    ctx.font = "600 14px Segoe UI";
    const width = Math.max(300, ctx.measureText(label).width + 36);
    box(ctx, center - width / 2, top, width, 32, "#1a1923", "#8a7060");
    text(ctx, label, center, top + 21, "600 14px", "#ffd092", "center");
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // --- Кадр (вызывает main.js) ---
  function battlePlaybackSpeed() {
    return R.battleSpeed > 1 && R.phase === "room" && !R.menu && !R.sim.over &&
      !(R.sim.lichFinal && R.sim.enemies.some(enemy => enemy.amuletWindow > 0)) &&
      (DWR.Sim.inBattle(R.sim) || hasEscapingBoss()) ? R.battleSpeed : 1;
  }

  function waitingForRoom() {
    return R.phase === "fadeout" && R.phaseT >= DWR.CONFIG.fadeSec &&
      R.roomIdx + 1 < R.seq.length && !R.nextRoomReady;
  }

  function frame(dt, elapsed = dt) {
    if (!R) return;
    if (R.phase !== "wipeDelay" && !waitingForRoom() && !R.sim.over && !R.menu && !document.hidden) DWR.State.advanceRaidTime(elapsed);
    if (!DWR.Run._frameCtx)
      DWR.Run._frameCtx = document.getElementById("game-canvas").getContext("2d");
    const ctx = DWR.Run._frameCtx;
    // Ускоряем бой короткими шагами, сохраняя точность движения снарядов и таймеров.
    const steps = Math.ceil(battlePlaybackSpeed());
    for (let step = 0; step < steps && R; step++) update(dt * battlePlaybackSpeed() / steps);
    if (R) draw(ctx);
  }

  function onBackButton() {
    if (!R) return false;
    const { x, y } = DWR.Input;
    if (R.menu || !cancelAim(x, y)) togglePause(x, y);
    return true;
  }

  return {
    start, frame, canReplayThrone, togglePause, advance, resize, width: screenWidth, onBackButton,
    get state() { return R; },
    onMouseMove, onDown, onUp, onClick, onContextMenu, onSkillKey, openRetreat, cancelAim, dropTargetAt,
    _frameCtx: null
  };
})();
