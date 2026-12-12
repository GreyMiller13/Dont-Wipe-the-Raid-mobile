// Замок Лича. Комнаты идут от внешних ворот до верхнего тронного крыла.
"use strict";
window.DWR = window.DWR || {};

DWR.LichCastle = (() => {
  // Смещение камня от опорной точки кадра crypt-lich: 132 пикселя по высоте тела.
  // Окно уязвимости проходит в фиксированной позе каста, на кадре 11.
  const chestOffsets = { 0: [-14, -84], 4: [-13, -83], 5: [-9, -86], 6: [-13, -84],
    11: [-16, -84], 12: [-21, -75] };

  function amuletMount(boss, frame = 11, offset = 0, stretch = 1) {
    const [dx, dy] = chestOffsets[frame] ?? chestOffsets[0];
    const scale = boss.h / 132;
    return { x: boss.x + boss.facing * (offset * boss.h - dx * scale), y: dy * scale * stretch };
  }

  const enemies = {
    castleObelisk: {
      name: "Некро-обелиск", hp: 700, dmg: 0, interval: 1, sizeMul: 1.38, spawnX: 0.80,
      stationary: true, autoAttackImmune: true,
      guardLoss: { reserve: 10, fraction: 0.04 },
      summon: { initial: 0.4, seconds: 1, repeatSeconds: 1, cooldown: 2.6, maxActive: 6,
        minions: ["skeletonW", "skeletonA"], multiplier: 1.25, spawnAtFront: true },
      fall: { duration: 0.95 }
    },
    plagueZombie: {
      name: "Чумной зомби", hp: 460, dmg: 23, interval: 3.5, sizeMul: 1.77,
      speed: 76, stopRange: 105, formationGap: 26, fall: { duration: 1.1 },
      attack: { windup: 0.8, recovery: 0.55, impact: "enemy" },
      plagueAura: { radius: 260, tickSec: 1, damageMul: 0.16 },
      deathBurst: { id: "plagueBurst", windup: 1.25, radius: 210, damageMul: 1.25, fxDuration: 0.65 }
    },
    castleBanshee: {
      name: "Банши", hp: 275, dmg: 19, interval: 2, sizeMul: 0.94,
      speed: 170, stopRange: 96, lift: 17, fall: { duration: 0.8 },
      attack: { windup: 0.48, recovery: 0.34, impact: "claw" },
      drain: { mana: 6, rage: 22, focus: 22 },
      bansheeTeleport: { initial: 3.6, stagger: 1.1, cooldown: 9, windup: 0.75, recovery: 0.45 },
      bansheeScream: { initial: 6.4, stagger: 1.6, cooldown: 13, windup: 1.8, recovery: 0.6, radius: 1280, stun: 3 }
    },
    lichPriest: {
      name: "Жрец культа Лича", hp: 320, dmg: 24, interval: 3.2, sizeMul: 1.03,
      ranged: true, approachToCast: true, speed: 115, stopRange: 430, fall: { duration: 0.9 },
      attack: { windup: 0.83, recovery: 0.44, projectile: "necroticOrb" },
      guard: { initial: 5.8, cooldown: 13, windup: 1.15, recovery: 0.4, status: "swampReflect" },
      raise: { seconds: 1.9, maxCasts: 3, targets: ["skeletonW", "skeletonA", "plagueZombie", "castleBanshee"] }
    },
    castleLich: {
      name: "Лич", hp: 5690, dmg: 145, interval: 3.1, sizeMul: 1.86, boss: true,
      ranged: true, spawnX: 0.75, motion: ["lich"], attack: { windup: 1.08, recovery: 0.46, beam: true },
      escape: { duration: 1.8, tint: "#cfb3ff" },
      summon: { initial: 4, seconds: 1.45, repeatSeconds: 1.45, cooldown: 15, maxActive: 3,
        minions: ["skeletonW", "skeletonA", "skeletonM"], multiplier: 1.55, spawnAtFront: true },
      finalDuel: {
        secondPhase: 0.5, exposeAt: 0.1, recoverTo: 0.25, window: 10,
        drain: { initial: 9, cooldown: 15, windup: 1.4, interval: 1, pulses: 3, damage: 82 },
        volley: { afterSummon: 4, windup: 2.4, recovery: 0.55, flight: 0.5, damage: 96, perSummon: 0.65, maxBonus: 1.8 }
      }
    },
    lichAmulet: {
      name: "Амулет Лича", hp: 120, dmg: 0, interval: 1, sizeMul: 0.22,
      stationary: true, autoAttackImmune: true, interruptImmune: true, noLoot: true
    }
  };
  const gate = "Ворота и парадный двор", crypt = "Родовая усыпальница";
  const residence = "Жилое крыло", throne = "Тронное крыло";
  const rooms = [
    { zone: gate, name: "Надвратный проезд", tier: 5, enemies: ["skeletonW", "skeletonW", "skeletonA", "skeletonM"] },
    { zone: gate, name: "Двор с фонтаном", tier: 2, enemies: ["plagueZombie", "skeletonA"] },
    { zone: gate, name: "Каретная галерея", tier: 3, enemies: ["skeletonW", "plagueZombie", "skeletonM"] },
    { zone: crypt, name: "Лестница предков", tier: 5, enemies: ["skeletonW", "skeletonW", "skeletonM", "skeletonA", "skeletonA"] },
    { zone: crypt, name: "Зал саркофагов", tier: 1, enemies: ["castleObelisk"] },
    { zone: crypt, name: "Костница", tier: 2, enemies: ["castleObelisk", "skeletonM"] },
    { zone: crypt, name: "Нижняя часовня", tier: 3, enemies: ["castleBanshee", "skeletonW", "skeletonM"] },
    { zone: residence, name: "Портретная галерея", tier: 4, enemies: ["castleBanshee", "skeletonW", "castleBanshee", "skeletonA"] },
    { zone: residence, name: "Пиршественный зал", tier: 3, enemyXTo: 0.85, enemies: ["plagueZombie", "plagueZombie"] },
    { zone: residence, name: "Малая молельня", tier: 3, enemies: ["skeletonW", "castleBanshee", "lichPriest"] },
    { zone: residence, name: "Зимний сад", tier: 4, enemyXTo: 0.92, enemies: ["plagueZombie", "plagueZombie", "castleBanshee"] },
    { zone: throne, name: "Зал присяг", tier: 7, enemies: ["skeletonW", "skeletonM", "skeletonA", "lichPriest"] },
    { zone: throne, name: "Галерея короны", tier: 4, enemies: ["castleBanshee", "castleObelisk"] },
    { zone: throne, name: "Предтронный зал", tier: 6, enemies: ["plagueZombie", "castleBanshee", "lichPriest"] },
    { zone: throne, name: "Тронный зал", boss: true, enemies: ["castleLich"] }
  ].map((room, i) => ({
    ...room, id: 102 + i, art: "lich-castle-" + String(i + 1).padStart(2, "0"), floorY: 550, contactShadows: true
  }));
  return { enemies, rooms, amuletMount };
})();

if (typeof module !== "undefined") module.exports = DWR.LichCastle;
