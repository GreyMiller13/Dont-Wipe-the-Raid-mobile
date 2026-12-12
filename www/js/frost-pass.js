// Линия опоры стоп для каждого фона указана в координатах исходной сцены 1280×720.
"use strict";
window.DWR = window.DWR || {};

const frostWolf = {
  hp: 186, dmg: 19, interval: 2.15, sizeMul: 172 / 210, speed: 270, stopRange: 107, formationGap: 18,
  fireDamageMultiplier: 1.25, fall: { duration: 1.07, land: 0.66 },
  attack: { windup: 0.46, recovery: 0.36, impact: "bite" }
};

DWR.FrostPass = {
  enemies: {
    whiteWolf: { ...frostWolf, name: "Белый волк",
      packCall: { at: 0.4, windup: 1.325, recovery: 0.55, minions: ["whiteWolfAdd", "whiteWolfAdd"] } },
    whiteWolfAdd: { ...frostWolf, name: "Волк из стаи", noLoot: true, bestiaryKind: "whiteWolf" },
    iceSpirit: { name: "Ледяной дух", hp: 162, dmg: 16, interval: 3.85, sizeMul: 181 / 210,
      ranged: true, speed: 128, stopRange: 405, lift: 22, fireDamageMultiplier: 1.25,
      fall: { duration: 0.98, land: 0.8 },
      attack: { frostMove: "frostBolt", windup: 1.12, recovery: 0.49, flight: 0.52, arc: 30,
        frostbiteChance: 0.40, freezeChance: 1 / 3, freezeDuration: 2.4 } },
    snowYeti: { name: "Снежный йети", hp: 431, dmg: 27, interval: 3.65, sizeMul: 272 / 210,
      speed: 115, stopRange: 146, formationGap: 26, fireDamageMultiplier: 1.25, fall: { duration: 1.29, land: 0.72 },
      attack: { windup: 0.75, recovery: 0.47, impact: "smash", stunChance: 0.45, stun: 0.95 },
      yetiRoar: { initial: 7.8, cooldown: 21, windup: 1.3, recovery: 0.75, stun: 3 },
      yetiSlam: { initial: 15.5, cooldown: 21, windup: 1.85, recovery: 0.78, stun: 3, speed: 740, contactReach: 32, dmgMul: 0.78 } },
    iceElemental: { name: "Ледяной элементаль", hp: 2430, armor: 1250, dmg: 50, interval: 3.8,
      sizeMul: 286 / 210, boss: true, speed: 100, stopRange: 150, spawnX: 0.75, fireDamageMultiplier: 0.65,
      fall: { duration: 1.13, land: 0.72 }, attack: { windup: 0.98, recovery: 0.54, impact: "smash" },
      iceElemental: {
        frenzy: { speedMul: 1.9, interval: 1.375, damageMul: 0.50, fireDamageMultiplier: 1.15,
          attack: { windup: 0.36, recovery: 0.28, impact: "enemy" } },
        vortex: { initial: 5.2, cooldown: 13.5, windup: 2.2, recovery: 0.56, radius: 45, seconds: 2.5,
          speed: 430, dmgMul: 0.78 },
        breath: { initial: 4.8, cooldown: 13, windup: 1.8, recovery: 0.95, active: 0.75, expand: 0.25,
          reach: 500, damageMul: 0.74, frostbiteChance: 1, freezeChance: 0.5, freezeDuration: 3 }
      } }
  },
  rooms: [
    { name: "Хвойная опушка", art: "frost-pass-01", floorY: 386, tier: 1, coldDps: 0.55, enemies: ["whiteWolf", "whiteWolf"] },
    { name: "Первый иней", art: "frost-pass-02", floorY: 380, tier: 2, coldDps: 0.75, enemies: ["whiteWolf", "iceSpirit"] },
    { name: "Заснеженный ельник", art: "frost-pass-03", floorY: 392, tier: 2, coldDps: 0.99, enemies: ["whiteWolf", "iceSpirit", "whiteWolf"] },
    { name: "Ветровой уступ", art: "frost-pass-04", floorY: 374, tier: 2, coldDps: 1.23, enemies: ["snowYeti", "whiteWolf"] },
    { name: "Пасть ледника", art: "frost-pass-05", floorY: 392, tier: 3, coldDps: 1.43, enemies: ["whiteWolf", "iceSpirit", "whiteWolf"] },
    { name: "Зал сосулек", art: "frost-pass-06", floorY: 382, tier: 3, coldDps: 1.65, enemies: ["iceSpirit", "snowYeti"] },
    { name: "Ледяной разлом", art: "frost-pass-07", floorY: 398, tier: 4, coldDps: 1.88, enemies: ["whiteWolf", "iceSpirit", "iceSpirit"] },
    { name: "Голубой грот", art: "frost-pass-08", floorY: 386, tier: 3, coldDps: 2.12, enemies: ["snowYeti", "whiteWolf", "iceSpirit"] },
    { name: "Верхний перевал", art: "frost-pass-09", floorY: 390, tier: 4, coldDps: 2.46, enemies: ["snowYeti", "whiteWolf", "iceSpirit"] },
    { name: "Арена Ледяного элементаля", art: "frost-pass-10", floorY: 384, coldDps: 2.55, boss: true, enemies: ["iceElemental"] },
    { name: "Дорога к замку Лича", art: "frost-pass-11", floorY: 384, chest: true, enemies: [] }
  ].map((room, i) => ({ ...room, id: 91 + i, contactShadows: true }))
};

if (typeof module !== "undefined") module.exports = DWR.FrostPass;
