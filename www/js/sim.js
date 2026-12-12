// DWR :: sim.js — симуляция боя: чистая логика без DOM (проверяется headless в Node).
// Контракт: DWR.Sim.createRun/spawnRoom/tick/useTargeted/useHeal/useInstant/setAuto/usePotion.
// Рендер (run.js) читает эффекты кадра и события исхода боя.
"use strict";
window.DWR = window.DWR || {};

DWR.Sim = (function () {
  const C = () => DWR.CONFIG;
  let uidSeq = 1;
  const HERO_H = 210; // рост героев на канвасе; соотношения по договорённости: гоблины 0.79, король ×1.8
  const SWORD_RANGE = 140;
  const AUTO_MOTION = { warrior: 0.58, ranger: 0.60, priest: 0.94 };
  const SKILL_SWING = { multishot: 0.63, preciseShot: 0.75, powerStrike: 0.72 };
  function stunned(unit) {
    const vines = unit.effects.get("dryadVines");
    return unit.effects.has("stunned") || unit.effects.has("swampSleep") ||
      Boolean(vines && vines.left > vines.duration - C().effects.dryadVines.stun);
  }
  const controlled = unit => stunned(unit) || unit.effects.has("frozen") || unit.effects.has("riftImpaled");
  const arrowShots = new Set(["arrow", "enemyArrow", "multi", "precise"]);
  const bossSpecialAttacks = new Set(["smash", "stunStrike", "dragonPaw", "dragonBreath", "swampMark", "swampVolley",
    "silverSentinelBeam", "silverSentinelDischarge", "iceVortex", "iceBreath", "lifeDrain"]);
  const areaAttacks = new Set(["smash", "claw", "clawWave", "riftFireball", "dragonBreath", "swampVolley", "swampSmash",
    "dryadSpore", "dryadVines", "sentinelDischarge", "sentinelBreath", "sealDeathBurst",
    "silverSentinelBeam", "silverSentinelDischarge", "yetiSlam", "iceVortex", "iceBreath", "plagueAura", "plagueBurst"]);
  const attackSkills = { fire: "fireball", slash: "powerStrike", multi: "multishot", precise: "preciseShot" };
  const targetedRiftMoves = new Set(["melee", "boulder", "fireball", "spike"]);
  const canRaise = kind => kind === "skeletonW" || kind === "skeletonA";
  const isSummonedWhelp = enemy => enemy.kind === "black-whelp" && enemy.summonedBy !== undefined;
  const iceFrenzy = enemy => enemy.iceElemental?.phase === "frenzy" ? enemy.def.iceElemental.frenzy : null;
  const enemySpeed = enemy => (enemy.def.speed ?? 170) * (iceFrenzy(enemy)?.speedMul ?? 1);
  const acceptsFire = enemy => enemy.def.fireDamageMultiplier !== 0;
  const acceptsBasicAttack = enemy => !enemy.def.autoAttackImmune;
  const amuletSkills = new Set(["fireball", "preciseShot", "multishot", "fireTornado", "bomb"]);
  const reflectsDamage = enemy => enemy?.effects.has("swampReflect");
  const bombChargeKey = id => id === "noiseBomb" ? "noiseBombsLeft" : "bombsLeft";
  const soundCue = (run, cue, x) => run.fx.push({ type: "sound", cue, x });

  // --- Создание забега: герои с статами из купленных узлов; ресурсы с нуля ---
  function createRun() {
    const st = DWR.State.stats();
    const hpUpgrades = { warrior: st.wHp, priest: st.pHp, ranger: st.rHp };
    const cfg = C();
    const equipped = new Set(DWR.State.data.panel.filter(id => id && DWR.State.hasSkill(id)));
    const autoSkills = new Set([...equipped].filter(DWR.State.autoEnabled));
    const heroes = {};
    for (const id of cfg.heroOrder) {
      const h = cfg.heroes[id];
      const maxHp = h.hp + (hpUpgrades[id] || 0);
      const manaMax = id === "priest" ? cfg.resources.mana.max + st.manaPool : 0;
      heroes[id] = {
        id, kind: id, x: h.x * cfg.canvas.w, facing: 1, h: HERO_H,
        maxHp, hp: maxHp, alive: true, atkT: 0.5, walkDistance: 0,
        critChance: Math.max(0, Math.min(cfg.critical.maxChance, h.critChance + (st[h.critStat] || 0))),
        dmg: id === "warrior" ? h.dmg + st.wDmg : id === "ranger" ? h.dmg + st.rDmg : 0,
        interval: id === "ranger"
          ? Math.max(0.35, h.interval * (1 + st.rSpeed))
          : id === "warrior" ? h.interval * (1 - st.wTempo) : 0,
        heal: (h.heal || 0) + st.healPow,
        rage: 0, focus: 0,
        manaMax, mana: manaMax, manaTick: 0,
        blockT: 0, effects: new Map()
      };
    }
    return {
      heroes, heroOrder: cfg.heroOrder.slice(),
      enemies: [], fx: [], events: [], attacks: [], groundWaves: [], tornadoes: [], bombThrows: [],
      combatReports: [], combatRoom: null, fusion: null, sealHealT: 0, coldDps: 0, coldT: 0,
      equipped, autoSkills, skillCooldowns: new Map(), over: null,
      potionsLeft: DWR.State.data.panel.includes("potion") ? st.potionStock : 0,
      bombsLeft: equipped.has("bomb") ? DWR.State.bombStock(st) : 0,
      noiseBombsLeft: equipped.has("noiseBomb") ? DWR.State.bombStock(st, "noiseBomb") : 0,
      stats: st
    };
  }

  function inBattle(run) { return Boolean(run.fusion) || run.enemies.some(e => e.alive || e.deathBurst); }
  const targetable = enemy => enemy?.alive && !enemy.rift?.hidden && !enemy.attack?.hidden &&
    (enemy.arrivalX === undefined || (enemy.x >= 0 && enemy.x <= C().canvas.w));
  const vulnerable = enemy => targetable(enemy) && !enemy.amuletWindow && !enemy.effects.has("riftStone");
  function rollCritical(unit) {
    return Math.random() < unit.critChance;
  }

  function restoreHealth(run, hero, value, { potion = false, critical = false, massHeal = false, caster, skill } = {}) {
    if (critical) value *= C().critical.multiplier;
    const amount = Math.min(hero.maxHp - hero.hp, value);
    if (amount <= 0) return;
    hero.hp += amount;
    const report = run.combatRoom?.heroes[hero.id];
    if (report) {
      report.healingReceived += amount;
      if (potion) report.potionHealing += amount;
      if (caster) {
        const healing = run.combatRoom.heroes[caster.id].healing;
        healing[skill] = (healing[skill] ?? 0) + amount;
      }
    }
    run.fx.push({ type: "heal", unit: hero, amount, potion, critical, massHeal });
    return amount;
  }

  function castPriestAuto(run, priest, battle) {
    if (priest.attackPose || controlled(priest)) return;
    if (run.autoSkills.has("dispel") && skillStatus(run, "dispel").ready) {
      const target = dispelTarget(run) ?? nearestEnemy(run, priest.x, canDispelEnemy);
      if (target && useDispel(run, target.id ?? target.uid)) return;
    }
    if (!battle && !hasHeroDamageEffect(run)) return;
    if (run.autoSkills.has("massHeal") && skillStatus(run, "massHeal").ready) {
      const { heal } = C().skills.massHeal;
      const wounded = Object.values(run.heroes).filter(hero => hero.alive && hero.hp < hero.maxHp);
      if (wounded.length >= 2 && wounded.reduce((missing, hero) => missing + hero.maxHp - hero.hp, 0) >= heal &&
          useInstant(run, "massHeal")) return;
    }
    const autoHeal = run.autoSkills.has("heal");
    if (autoHeal && skillStatus(run, "heal").ready) {
      let target = null;
      for (const id of run.heroOrder) {
        const hero = run.heroes[id];
        // Мелкие тики стужи не должны забирать лечение у раненого воина.
        if (!hero.alive || hero.hp >= hero.maxHp) continue;
        if (hero.hp > hero.maxHp * 0.65 && hero.maxHp - hero.hp < priest.heal * 0.6) continue;
        if (!target || hero.hp / hero.maxHp < target.hp / target.maxHp) target = hero;
      }
      if (target && useHeal(run, target.id)) return;
    }
    const autoFireball = run.autoSkills.has("fireball");
    const autoTornado = run.autoSkills.has("fireTornado");
    if (!autoFireball && !autoTornado) return;
    const { rear, target } = priestFireTarget(run, priest.x);
    if (rear || run.enemies.some(enemy => targetable(enemy) && enemy.x < priest.x)) priest.facing = -1;
    if (!target) return;
    const reserve = autoHeal ? skillStatus(run, "heal").cost : 0;
    const canFireball = autoFireball && priest.mana >= skillStatus(run, "fireball").cost + reserve;
    if ((rear || target.flanking) && canFireball && useTargeted(run, "fireball", target.uid)) return;
    if (autoTornado && beginPriestCast(run, "fireTornado", target.x)) return;
    if (canFireball) useTargeted(run, "fireball", target.uid);
  }
  function frontHero(run) {
    for (const id of run.heroOrder) if (run.heroes[id].alive) return run.heroes[id];
    return null;
  }
  function nearestEnemy(run, x, include = () => true) {
    let best = null, bd = Infinity;
    for (const e of run.enemies) if (targetable(e) && include(e)) {
      const d = Math.abs(e.x - x);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  const raisedShield = enemy => Boolean(enemy.def.guard?.armor && enemy.armor > 0);

  function activeShield(run, x, direction = 0, distance = Infinity) {
    return nearestEnemy(run, x, enemy => {
      const gap = enemy.x - x;
      return raisedShield(enemy) && !enemy.bypass && (!direction || gap * direction >= 0) &&
        Math.abs(gap) <= distance;
    });
  }

  function redirectHeroAttack(run, hero, target) {
    const direction = hero.id === "warrior" ? Math.sign(target.x - hero.x) || hero.facing : 0;
    return activeShield(run, hero.x, direction) ?? target;
  }

  function supportBetween(run, fromX, toX) {
    const { priest, ranger } = run.heroes;
    const direction = Math.sign(toX - fromX);
    return [priest, ranger].filter(hero => hero.alive && direction &&
      (hero.x - fromX) * direction >= 0 && (toX - hero.x) * direction >= 0)
      .sort((a, b) => (a.x - b.x) * direction);
  }

  function warriorObstructed(run, enemy) {
    return supportBetween(run, run.heroes.warrior.x, enemy.x).length > 0;
  }

  function warriorTarget(run, warrior) {
    const nearest = include => nearestEnemy(run, warrior.x, enemy => acceptsBasicAttack(enemy) && include(enemy));
    return activeShield(run, warrior.x, 1) ??
      nearest(enemy => enemy.x >= warrior.x && vulnerable(enemy)) ??
      nearest(enemy => enemy.x >= warrior.x) ??
      activeShield(run, warrior.x, -1) ??
      nearest(enemy => vulnerable(enemy) && !warriorObstructed(run, enemy)) ??
      nearest(() => true) ??
      nearestEnemy(run, warrior.x, enemy => enemy.kind !== "lichAmulet");
  }
  const canWarriorTarget = (run, enemy) => {
    const x = run.heroes.warrior.x;
    return enemy.kind !== "lichAmulet" && !run.heroes.warrior.bypass && !enemy.bypass && !warriorObstructed(run, enemy) &&
      (enemy.x >= x || !run.enemies.some(unit => targetable(unit) && unit.x >= x));
  };
  function warriorAttackTarget(run, warrior) {
    const target = warriorTarget(run, warrior);
    if (!reflectsDamage(target)) return target;
    // Автоудар можно перенаправить только в пределах досягаемости и текущего строя.
    return nearestEnemy(run, warrior.x, enemy => acceptsBasicAttack(enemy) && !reflectsDamage(enemy) && vulnerable(enemy) &&
      withinSwordRange(run, enemy) && canWarriorTarget(run, enemy)) ?? target;
  }
  function rangedTarget(run, x, include = () => true) {
    const closest = matches => nearestEnemy(run, x, enemy => enemy.flanking && matches(enemy)) ?? nearestEnemy(run, x, matches);
    const canHit = enemy => vulnerable(enemy) && include(enemy);
    return activeShield(run, x) ?? closest(enemy => canHit(enemy) && !reflectsDamage(enemy)) ?? closest(canHit);
  }

  function priestFireTarget(run, x) {
    const shield = activeShield(run, x);
    const rear = !shield && nearestEnemy(run, x, enemy => enemy.x < x && vulnerable(enemy) && acceptsFire(enemy) &&
      !reflectsDamage(enemy));
    return { rear, target: shield || rear || rangedTarget(run, x, acceptsFire) };
  }

  function enemyTarget(run, enemy) {
    if (!enemy.flanking) return frontHero(run);
    const { warrior, priest, ranger } = run.heroes;
    const rear = priest.alive && (!ranger.alive || Math.abs(priest.x - enemy.x) <= Math.abs(ranger.x - enemy.x))
      ? priest : ranger.alive ? ranger : null;
    if (!rear) return frontHero(run);
    // Ближайший герой на пути закрывает проход к цели.
    const tankBlocks = warrior.alive && !warrior.bypass &&
      warrior.x >= Math.min(enemy.x, rear.x) && warrior.x <= Math.max(enemy.x, rear.x);
    return tankBlocks ? warrior : rear;
  }

  const canTaunt = enemy => enemy.alive && !enemy.taunted && !enemy.def.stationary && !enemy.escape && !enemy.silverSentinel;

  function tauntTarget(run, enemy) {
    const warrior = run.heroes.warrior;
    return enemy.taunted && !enemy.silverSentinel && warrior.alive ? warrior : null;
  }

  // --- Заспавнить комнату (roomIndex — индекс в CONFIG.rooms) ---
  function spawnRoom(run, roomIndex) {
    const cfg = C();
    const room = cfg.rooms[roomIndex];
    const heroes = Object.fromEntries(run.heroOrder.map(id => [id, {
      damage: {}, healing: {}, healingReceived: 0, potionHealing: 0, death: null
    }]));
    run.combatRoom = { roomIndex, heroes };
    run.combatReports.push(run.combatRoom);
    run.sealHealT = 0;
    run.coldDps = room.coldDps ?? 0;
    run.coldT = 0;
    for (const id of run.heroOrder) {
      const hero = run.heroes[id];
      if (hero.alive) {
        hero.x = cfg.heroes[id].x * cfg.canvas.w;
        hero.facing = 1;
      }
      hero.walking = false;
      hero.walkDistance = 0;
      hero.attackPose = null;
      hero.bypass = null;
    }
    run.heroes.warrior.returnToFormation = false;
    const isCombat = !room.boss && !room.chest;
    const mm = isCombat ? 1 + cfg.enemyGrowthPerRoom * (room.tier ?? roomIndex) : 1;
    run.enemies = [];
    const list = room.enemies;
    const first = cfg.enemies[list[0]];
    const spawnTo = room.enemyXTo ?? (first?.city ? 0.85 : first?.rift ? 0.885 : cfg.battle.enemyXTo);
    list.forEach((kind, i) => {
      const span = spawnTo - cfg.battle.enemyXFrom;
      const frac = list.length === 1 ? 0.5 : i / (list.length - 1);
      const def = cfg.enemies[kind];
      const x = (def.spawnX ?? def.city?.spawnX ?? (cfg.battle.enemyXFrom + span * frac)) * cfg.canvas.w;
      run.enemies.push(createEnemy(kind, x, mm, i));
    });
    run.fusion = room.fusion ? { kind: room.fusion, parts: run.enemies.slice(), delay: null } : null;
    run.fx = []; run.events = []; run.attacks = []; run.groundWaves = []; run.tornadoes = []; run.bombThrows = [];
    const priest = run.heroes.priest;
    if (priest.alive) priest.mana = Math.min(priest.manaMax, priest.mana + (run.stats.manaOnRoom || 0));
  }

  function createEnemy(kind, x, multiplier, index) {
    const def = C().enemies[kind];
    const hp = Math.round(def.hp * multiplier);
    const goblinScale = kind === "goblinW" || kind === "goblinA" ? 0.79 : 1;
    const enemy = {
      uid: uidSeq++, kind, def, x, multiplier, facing: -1, boss: !!def.boss,
      h: Math.round(HERO_H * def.sizeMul * goblinScale),
      hp, maxHp: hp, dmg: def.dmg * multiplier, interval: def.interval,
      armor: def.armor ?? 0, maxArmor: def.armor ?? Math.round((def.guard?.armor ?? 0) * multiplier),
      alive: true, atkT: 1.2 + index * 0.3, walking: false,
      walkDistance: 0, attack: null,
      effects: new Map(), buffT: def.buff?.initial ?? 0,
      guardT: def.guard?.initial ?? 0, stunStrikeT: def.stunStrike?.initial ?? 0,
      tornadoT: def.tornado?.initial ?? 0, shieldLowerT: 0,
      furnaceT: def.furnace?.interval ?? 0,
      summonT: def.summon?.initial ?? def.dragon?.summon?.initial ?? 0,
      smashT: def.smash ? (def.smash.initial ?? def.smash.everySec) + (def.smash.stagger ?? 0) * index : 0,
      howlT: def.howl?.initial ?? 0, freezeT: def.freeze?.initial ?? 0,
      lane: (def.formationGap ?? (kind === "skeletonW" ? 36 : 0)) * (index % 2)
    };
    if (def.swamp) Object.assign(enemy, { summonWave: 0, swampPhase: false, swampCastT: 0, swampVolleyQueued: false,
      swampMarkT: def.swamp.mark.initial, swampVolleyT: def.swamp.volley.initial });
    if (def.finalDuel) Object.assign(enemy, { amuletWindow: 0, amuletHp: C().enemies.lichAmulet.hp,
      drainT: def.finalDuel.drain.initial, volleyDelay: Infinity, secondPhase: false });
    const ancientSpell = def.vines ?? def.breath ?? def.support;
    if (ancientSpell) enemy.ancientT = ancientSpell.initial + (ancientSpell.stagger ?? 0) * index;
    if (def.sleep) enemy.sleepT = 0;
    for (const move of ["bansheeTeleport", "bansheeScream"]) {
      const spec = def[move];
      if (spec) enemy[move + "T"] = spec.initial + (spec.stagger ?? 0) * index;
    }
    if (def.silverSentinel) enemy.silverSentinel = {
      phase: "armored", dashT: def.silverSentinel.dash.initial, beamT: def.silverSentinel.beam.initial,
      repairDamageLeft: 0, targetIndex: -1, dashSide: 1
    };
    if (def.rift) enemy.rift = {
      cooldowns: Object.fromEntries(def.rift.moves.map(move => [move, riftMoveTiming(enemy, move).initial])),
      motion: null, hidden: false, nextFire: false
    };
    if (def.iceElemental) {
      enemy.iceElemental = { phase: "armored" };
      enemy.frostMoves = { iceBreath: def.iceElemental.breath, iceVortex: def.iceElemental.vortex };
    } else if (def.yetiRoar) enemy.frostMoves = { yetiRoar: def.yetiRoar, yetiSlam: def.yetiSlam };
    else if (def.packCall) enemy.frostMoves = { packCall: def.packCall };
    if (enemy.frostMoves) {
      enemy.frostCooldowns = Object.fromEntries(Object.entries(enemy.frostMoves).filter(([, move]) => move.cooldown)
        .map(([id, move]) => [id, move.initial + (move.stagger ?? 0) * index]));
    }
    if (def.fusionPart || def.noLoot) enemy.noLoot = true;
    return enemy;
  }

  function summonPopulation(run, lord) {
    const ritual = lord.ritual;
    let count = ritual?.kind === "summon" && !ritual.hit ? ritual.minions.length : 0;
    for (const unit of run.enemies) {
      if (!unit.alive) continue;
      if (unit.summonedBy === lord.uid) count++;
      if (unit.ritual?.corpse?.summonedBy === lord.uid && !unit.ritual.hit) count++;
    }
    return count;
  }

  function hasRoomToRaise(run, corpse) {
    if (!corpse.summonedBy) return true;
    const lord = run.enemies.find(unit => unit.uid === corpse.summonedBy && unit.alive);
    return !lord?.def.summon || summonPopulation(run, lord) < lord.def.summon.maxActive;
  }

  function tickRitual(run, caster, dt) {
    const { summon, raise } = caster.def;
    if (summon) caster.summonT -= dt;
    const ritual = caster.ritual;
    if (ritual) {
      ritual.t += dt;
      if (!ritual.hit && ritual.t + 1e-9 >= ritual.duration) {
        ritual.hit = true;
        if (ritual.kind === "raise") finishRaise(run, caster, ritual.corpse);
        else finishSummon(run, caster, ritual);
      }
      if (ritual.t >= ritual.duration + C().battle.castReleaseFlash) caster.ritual = null;
      return true;
    }
    if (caster.attack || caster.swampVolleyQueued) return false;

    if (summon && caster.summonT <= 0) {
      const minions = summon.waves?.[caster.summonWave] ?? summon.minions;
      if (summonPopulation(run, caster) + minions.length > summon.maxActive) return false;
      if (summon.unique?.some(kind => minions.includes(kind) &&
          run.enemies.some(unit => unit.alive && unit.summonedBy === caster.uid && unit.kind === kind))) return false;
      const reinforcements = Boolean(caster.summoned);
      const spawnPoints = summon.spawnAtFront ? minions.map((_, i) =>
        Math.max(40, caster.x - (minions.length - i) * 52)) : summon.waves && minions.map((_, i) =>
        Math.min(C().canvas.w - 40, Math.max(caster.x - (minions.length - i) * 102, frontHero(run).x + 56 + 65 * i)));
      caster.ritual = { kind: "summon", t: 0, duration: reinforcements ? summon.repeatSeconds : summon.seconds,
        hit: false, reinforcements, minions, spawnPoints };
      caster.summonT = caster.swampPhase ? summon.phaseCooldown : summon.cooldown;
      return true;
    }
    if (!raise || (caster.raiseCount ?? 0) >= (raise.maxCasts ?? 1)) return false;
    const corpse = run.enemies.find(unit => !unit.alive && !unit.deathBurst &&
      (raise.targets ? raise.targets.includes(unit.kind) : canRaise(unit.kind)) &&
      !unit.raised && (raise.maxCasts !== undefined || !unit.reanimated) && !unit.raiseBy && hasRoomToRaise(run, unit));
    if (!corpse) return false;
    corpse.raiseBy = caster;
    caster.facing = Math.sign(corpse.x - caster.x) || caster.facing;
    caster.ritual = { kind: "raise", t: 0, duration: raise.seconds, hit: false, corpse };
    return true;
  }

  function cancelRitual(unit) {
    if (unit.ritual?.corpse?.raiseBy === unit) unit.ritual.corpse.raiseBy = null;
    unit.ritual = null;
  }

  function finishRaise(run, caster, corpse) {
    corpse.raised = true;
    corpse.raiseBy = null;
    caster.raiseCount = (caster.raiseCount ?? 0) + 1;
    const unit = createEnemy(corpse.kind, corpse.x, corpse.multiplier, 0);
    unit.reanimated = unit.noLoot = true;
    unit.summonedBy = corpse.summonedBy;
    const warrior = run.heroes.warrior;
    unit.flanking = corpse.flanking || (warrior.alive && corpse.x < warrior.x);
    unit.facing = Math.sign(enemyTarget(run, unit).x - unit.x) || unit.facing;
    unit.appearT = 0.4;
    run.enemies.push(unit);
    run.fx.push({ type: "raise", unit, corpse });
  }

  function finishSummon(run, lord, ritual) {
    const { reinforcements, spawnPoints } = ritual;
    const rearX = Math.min(...Object.values(run.heroes).filter(hero => hero.alive).map(hero => hero.x));
    const minions = ritual.minions.map((kind, i, types) => {
      const flankFromRear = !spawnPoints && reinforcements && canRaise(kind);
      const x = spawnPoints ? spawnPoints[i]
        : flankFromRear ? Math.max(48 + 65 * i, rearX - 132 + 65 * i) : lord.x - (types.length - i) * 102;
      const warrior = run.heroes.warrior;
      const flanking = flankFromRear || Boolean(lord.def.summon.spawnAtFront && warrior.alive && x < warrior.x);
      const unit = createEnemy(kind, x, lord.def.summon.multiplier ?? 1, i);
      unit.flanking = flanking;
      unit.summonedBy = lord.uid;
      unit.noLoot = Boolean(spawnPoints) || reinforcements;
      unit.facing = flanking ? 1 : -1;
      unit.appearT = 0.4;
      return unit;
    });
    if (lord.def.swamp) {
      lord.summonWave = (lord.summonWave + 1) % lord.def.summon.waves.length;
      lord.swampVolleyT = Math.max(lord.swampVolleyT, lord.def.swamp.volley.afterSummon);
    }
    if (lord.secondPhase && lord.def.finalDuel) lord.volleyDelay = lord.def.finalDuel.volley.afterSummon;
    lord.summoned = true;
    run.enemies.push(...minions);
    run.fx.push({ type: "summon", minions, caster: lord });
  }

  // --- Урон ---
  function masteryAdjustedDamage(run, hero, damage, enemy, ability) {
    const effect = C().effects[ability];
    if (hero.id === "warrior" && C().enemies[enemy]?.boss && (effect?.bossSpecial || bossSpecialAttacks.has(ability))) {
      return damage * (1 - (run.stats.wBossGuard || 0));
    }
    if (hero.id === "ranger" && (effect?.area || areaAttacks.has(ability))) {
      return damage * (1 - (run.stats.rAreaGuard || 0));
    }
    return damage;
  }

  function hitHero(run, target, dmg, enemy, ability) {
    if (!target.alive) return;
    const hero = damageRecipient(run, target);
    let d = masteryAdjustedDamage(run, hero, dmg, enemy.kind, ability);
    if (hero.id === "warrior") {
      d *= 1 - (run.stats.wArmor || 0);
      if (hero.blockT > 0) d *= (1 - C().skills.block.dmgReduce);
    }
    for (const id of hero.effects.keys()) d *= C().effects[id]?.damageTakenMultiplier ?? 1;
    return damageHero(run, hero, Math.max(1, Math.round(d)), enemy.kind, ability, target);
  }

  function damageRecipient(run, hero) {
    const warrior = run.heroes.warrior;
    if (hero === warrior || !warrior.alive || !warrior.effects.has("sacrifice")) return hero;
    run.fx.push({ type: "sacrificeRedirect", from: hero, to: warrior });
    return warrior;
  }
  function damageHero(run, hero, amount, enemy, ability, target, kind) {
    const barrier = hero.effects.get("healBarrier");
    if (barrier?.capacity > 0) {
      const absorbed = Math.min(amount, barrier.capacity);
      barrier.capacity -= absorbed;
      if (barrier.capacity <= 1e-9) hero.effects.delete("healBarrier");
      run.fx.push({ type: "absorb", unit: hero, amount: absorbed });
      amount -= absorbed;
      if (amount <= 1e-9) return;
    }
    const dealt = Math.min(amount, hero.hp);
    hero.hp -= amount;
    run.fx.push({ type: "hurt", unit: hero, amount, kind });
    if (hero.hp <= 0) {
      hero.hp = 0; hero.alive = false;
      if (hero.id === "warrior") for (const unit of run.enemies) {
        unit.taunted = false;
        if (unit.attack?.provoked && !unit.attack.hit) unit.attack = null;
      }
      if (run.combatRoom) {
        run.combatRoom.heroes[hero.id].death = { enemy, ability, redirectedFrom: target === hero ? null : target.id };
      }
      run.events.push({ type: "heroDead", hero });
      if (!frontHero(run)) { run.over = "wipe"; run.events.push({ type: "wipe" }); }
    }
    return dealt;
  }
  function hitEnemy(run, e, dmg, critical, caster, skill, melee = false) {
    if (run.over || !vulnerable(e)) return false;
    if (e.kind === "lichAmulet" && !amuletSkills.has(skill)) return false;
    if ((skill === "sword" || skill === "arrow") && !acceptsBasicAttack(e)) return false;
    if (skill === "fireball" || skill === "fireTornado") {
      if (!acceptsFire(e)) return false;
      dmg *= iceFrenzy(e)?.fireDamageMultiplier ?? e.def.fireDamageMultiplier ?? 1;
    }
    if (critical) dmg *= C().critical.multiplier;
    dmg = effectMultiplier(e, "damageTakenMultiplier", dmg);
    if (dmg > 0 && reflectsDamage(e)) {
      const lockedTarget = e.attack?.lockedTarget;
      const target = lockedTarget?.alive ? lockedTarget : tauntTarget(run, e) ?? enemyTarget(run, e);
      if (target) {
        const amount = hitHero(run, target, dmg, e, "swampReflect");
        run.fx.push({ type: "swampReflect", caster: e, unit: target, amount });
      }
      return false;
    }
    const armored = e.armor > 0;
    const sentinel = e.silverSentinel;
    if (sentinel && !armored) {
      if (sentinel.phase !== "repair" || sentinel.repairDamageLeft <= 1e-9) return false;
      dmg = Math.min(dmg, sentinel.repairDamageLeft);
    }
    // Удар, пересекающий сценарный порог, наносит урон ровно до него, включая критические удары.
    if (e.def.finalDuel) {
      // Проклятие ужаса: const fear = run.lichFinal?.planSeen && run.lichFinal.route === "fear";
      // const floor = e.maxHp * (fear ? e.def.finalDuel.secondPhase : e.def.finalDuel.exposeAt);
      const floor = e.maxHp * e.def.finalDuel.exposeAt;
      dmg = Math.min(dmg, Math.max(0, e.hp - floor));
    }
    const dealt = Math.min(dmg, armored ? e.armor : e.hp);
    if (run.combatRoom && dealt > 0) {
      const abilities = run.combatRoom.heroes[caster.id].damage;
      const damage = abilities[skill] ??= { health: 0, armor: 0 };
      damage[armored ? "armor" : "health"] += dealt;
    }
    if (e.furnaceCast) {
      e.furnaceCast.remaining = Math.max(0, e.furnaceCast.remaining - dealt);
      if (e.furnaceCast.remaining <= 1e-9) {
        e.furnaceCast = null;
        run.fx.push({ type: "furnaceInterrupt", unit: e });
      }
    }
    if (armored) {
      // Последний удар по пластинам разрушает броню целиком. Следующий уже снимает здоровье.
      e.armor -= dealt;
      run.fx.push({ type: "hurt", unit: e, amount: Math.round(dealt), critical, kind: "armor" });
      if (e.armor === 0) {
        if (e.def.guard?.armor) {
          e.shieldLowerT = e.def.guard.recovery;
          e.attack = null;
          run.fx.push({ type: "shieldBroken", unit: e });
        } else if (e.kind === "krag") grantStatus(run, e, "kragRage");
        if (e.iceElemental) enterIceFrenzy(run, e);
        else if (sentinel) startSilverSentinelDischarge(run, e);
        else if (e.def.discharge && !e.discharged) startSentinelDischarge(run, e);
      }
      return false;
    }
    if (sentinel) sentinel.repairDamageLeft -= dealt;
    e.hp -= sentinel ? dealt : dmg;
    run.fx.push({ type: "hurt", unit: e, amount: Math.round(sentinel ? dealt : dmg), critical });
    if (e.def.finalDuel) handleLichThreshold(run, e);
    if (e.kind === "lichAmulet" && e.hp <= 0) {
      e.alive = false;
      e.despawned = true;
      e.hp = 0;
      const boss = run.enemies.find(unit => unit.amulet === e);
      // Новый Лич: finishLichFight(run, boss, run.lichFinal.route === "priestess" ? "priestess" : "victory");
      finishLichFight(run, boss, "victory");
      return true;
    }
    if (dmg > 0 && melee && caster.alive && e.effects.has("riftCloak")) stackRiftCloak(run, caster, e);
    if (e.hp <= (sentinel ? 1e-9 : 0)) {
      e.hp = 0; e.alive = false;
      e.furnaceCast = null;
      cancelRitual(e);
      if (e.def.escape) {
        e.attack = null;
        e.escape = { elapsed: 0 };
        if (e.def.swamp) stopSwampFight(run, e);
        soundCue(run, "teleport", e.x);
      } else {
        if (e.rift) { e.attack = null; e.rift.motion = null; }
        if (e.def.dragon || sentinel || e.iceElemental || e.attack?.frostMove || e.attack?.castleMove) e.attack = null;
        if (e.def.deathBurst) {
          e.attack = null;
          e.walking = false;
          e.deathBurst = { x: e.x, elapsed: 0 };
          soundCue(run, "castLight", e.x);
        }
        run.events.push({ type: "kill", unit: e, boss: e.boss && !e.def.fusionPart });
        if (!e.def.noLoot) grantDefeatResources(run);
        // Если дальнобойные герои пали, оставшийся в живых воин всё ещё может
        // разрушить обелиск, уничтожая его стражу. Обычные удары по камню не работают.
        if (e.summonedBy) {
          const obelisk = run.enemies.find(unit => unit.uid === e.summonedBy && unit.alive && unit.def.guardLoss);
          if (obelisk) {
            const loss = obelisk.def.guardLoss;
            obelisk.guardsLost = (obelisk.guardsLost ?? 0) + 1;
            if (obelisk.guardsLost > loss.reserve)
              hitEnemy(run, obelisk, obelisk.maxHp * loss.fraction, false, caster, "guardLoss");
          }
        }
      }
      return true;
    }
    const regen = e.def.regen;
    if (regen && !e.regenUsed && e.hp <= e.maxHp * regen.threshold) {
      e.regenUsed = true;
      applyStatus(e, regen.status, regen.duration);
      e.regenT = regen.interval;
      run.fx.push({ type: "status", unit: e, id: regen.status });
    }
    return false;
  }

  function grantDefeatResources(run) {
    const resources = C().resources;
    const { warrior, ranger, priest } = run.heroes;
    if (warrior.alive) warrior.rage = Math.min(resources.rage.max, warrior.rage + resources.rage.perKill + (run.stats.wRageKill || 0));
    if (ranger.alive) {
      let earned = resources.focus.perKill + (run.stats.rFocusKill || 0);
      if (run.autoSkills.has("multishot")) earned = earned * C().skills.multishot.focusOnKillMultiplier + (run.stats.multishotKillFocus || 0);
      ranger.focus = Math.min(resources.focus.max, ranger.focus + earned);
    }
    if (priest.alive) priest.mana = Math.min(priest.manaMax, priest.mana + (run.stats.manaOnKill || 0));
  }

  function stopSwampFight(run, lord) {
    const associated = unit => unit && (unit === lord || unit.summonedBy === lord.uid);
    for (const enemy of run.enemies) {
      if (enemy.alive && enemy.summonedBy === lord.uid) {
        enemy.alive = false;
        enemy.hp = 0;
        enemy.despawned = true;
        enemy.attack = null;
        enemy.effects.clear();
        run.fx.push({ type: "swampDespawn", unit: enemy, caster: lord });
      }
    }
    for (const attack of run.attacks) {
      if (associated(attack.caster)) attack.cancelled = true;
    }
    run.groundWaves = run.groundWaves.filter(wave => !associated(wave.caster));
    for (const hero of Object.values(run.heroes)) {
      for (const id of ["swampMark", "swampSleep", "stunned"]) {
        if (associated(hero.effects.get(id)?.caster)) hero.effects.delete(id);
      }
    }
  }

  function tickEscape(run, enemy, dt) {
    const { escape } = enemy;
    if (!escape || escape.finished) return;
    const { duration } = enemy.def.escape;
    escape.elapsed = Math.min(duration, escape.elapsed + dt);
    if (escape.elapsed + 1e-9 < duration) return;
    escape.elapsed = duration;
    escape.finished = true;
    for (const attack of run.attacks) {
      if (attack.caster === enemy && attack.kind === "frost") attack.cancelled = true;
    }
    for (const hero of Object.values(run.heroes)) {
      if (hero.effects.get("frozen")?.source === enemy.kind) thawHero(run, hero);
    }
    if (enemy.def.finalDuel) finishLichFight(run, enemy, "unknown");
    else {
      grantDefeatResources(run);
      run.events.push({ type: "bossEscaped", unit: enemy });
    }
  }

  function finishLichFight(run, boss, outcome) {
    if (run.over) return;
    run.over = "lichFinale";
    run.lichEscaping = null;
    boss.amuletWindow = 0;
    boss.amulet = null;
    boss.attack = null;
    cancelRitual(boss);
    stopSwampFight(run, boss);
    // if (outcome === "fear") boss.fearCast = true;
    if (outcome === "victory" /* || outcome === "priestess" */) {
      boss.alive = false;
      boss.hp = 0;
      boss.reducedToAsh = true;
    }
    run.events.push({ type: "lichFinale", unit: boss, outcome });
  }

  function handleLichThreshold(run, boss) {
    const duel = boss.def.finalDuel;
    if (!boss.secondPhase && boss.hp <= boss.maxHp * duel.secondPhase) {
      // if (run.lichFinal?.planSeen && run.lichFinal.route === "fear") {
      //   finishLichFight(run, boss, "fear");
      //   return;
      // }
      boss.secondPhase = true;
    }
    if (boss.hp > boss.maxHp * duel.exposeAt) return;
    cancelRitual(boss);
    boss.attack = null;
    boss.volleyDelay = Infinity;
    boss.swampVolleyQueued = false;
    if (!run.lichFinal?.planSeen) {
      boss.alive = false;
      boss.escape = { elapsed: 0 };
      run.lichEscaping = boss;
      stopSwampFight(run, boss);
      soundCue(run, "teleport", boss.x);
      return;
    }
    boss.amuletWindow = duel.window;
    // У каждого открытия свой объект цели: запоздалый снаряд из прошлого окна не может попасть.
    const mount = DWR.LichCastle.amuletMount(boss);
    const amulet = createEnemy("lichAmulet", mount.x, 1, 0);
    amulet.liftOffset = torsoY(amulet) - mount.y;
    amulet.hp = boss.amuletHp;
    boss.amulet = amulet;
    run.enemies.push(amulet);
    soundCue(run, "castLight", amulet.x);
  }

  function tickAmuletWindow(run, boss, dt) {
    boss.amuletWindow = Math.max(0, boss.amuletWindow - dt);
    if (boss.amuletWindow > 1e-9) return;
    boss.amuletWindow = 0;
    const amulet = boss.amulet;
    boss.amuletHp = amulet.hp;
    boss.amulet = null;
    amulet.alive = false;
    amulet.despawned = true;
    run.enemies = run.enemies.filter(unit => unit !== amulet);
    restoreHealth(run, boss, boss.maxHp * boss.def.finalDuel.recoverTo - boss.hp);
    boss.atkT = boss.interval;
  }

  function tickLichCast(run, boss, target, dt) {
    const { drain } = boss.def.finalDuel;
    boss.drainT -= dt;
    boss.volleyDelay -= dt;
    if (boss.volleyDelay <= 0) {
      boss.swampVolleyQueued = true;
      boss.volleyDelay = Infinity;
    }
    if (boss.attack?.swampMove || !boss.attack && boss.swampVolleyQueued) {
      return tickSwampCast(run, boss, target, dt);
    }
    if (!boss.attack && boss.drainT <= 0 && !Number.isFinite(boss.volleyDelay)) {
      boss.attack = { lichMove: "lifeDrain", beam: true, lockedTarget: target, windup: drain.windup,
        recovery: (drain.pulses - 1) * drain.interval, targetX: target.x, targetY: torsoY(target),
        t: 0, pulses: 0, hit: false };
      boss.drainT = drain.cooldown;
      soundCue(run, "castLight", boss.x);
    }
    const attack = boss.attack;
    if (!attack?.lichMove) return false;
    const victim = attack.lockedTarget;
    attack.t += dt;
    while (victim.alive && attack.pulses < drain.pulses &&
        attack.t + 1e-9 >= drain.windup + attack.pulses * drain.interval) {
      attack.pulses++;
      attack.hit = true;
      const dealt = hitHero(run, victim, attackDamage(boss, drain.damage), boss, "lifeDrain");
      if (dealt > 0) restoreHealth(run, boss, dealt);
      run.fx.push({ type: "necroticBeam", caster: boss, x: victim.x, y: torsoY(victim) });
    }
    if (!victim.alive || attack.pulses === drain.pulses) {
      boss.attack = null;
      boss.atkT = boss.interval;
    }
    return true;
  }

  const grounded = { lift: 0, height: 0 };
  function spikeElevation(unit) {
    const effect = unit.effects.get("riftImpaled");
    if (!effect || !unit.alive) return grounded;
    const growth = Math.min(1, (effect.duration - effect.left) / 0.19, effect.left / 0.34);
    const height = effect.height * 0.94 * growth * growth * (3 - 2 * growth);
    return { height, sourceHeight: effect.height, lift: Math.max(0, height - unit.h * 0.52) };
  }

  // Координаты корпусов для визуальных линий (y — смещение от пола).
  const bypassFloorOffset = unit => unit.bypass ? -unit.bypass.depth : 0;
  const airLift = unit => (unit.def?.city?.lift ?? unit.def?.lift ?? 0) + (unit.liftOffset ?? 0);
  const torsoY = unit => bypassFloorOffset(unit) - airLift(unit) - unit.h * 0.55 - spikeElevation(unit).lift;
  const amuletCenter = unit => ({ x: unit.x, y: torsoY(unit) });

  function cityReleasePoint(enemy, x = enemy.x, facing = enemy.facing) {
    const { anchor, artHeight, release } = enemy.def.city;
    const scale = enemy.h / artHeight;
    return { x: x + (anchor[0] - release[0]) * scale * facing,
      y: torsoY(enemy) + enemy.h * 0.55 + (release[1] - anchor[1]) * scale };
  }

  function meleeImpact(run, caster, target, kind) {
    const side = Math.sign(caster.x - target.x) || -caster.facing;
    const reach = target.def?.rift ? Math.min(target.h * 0.36, Math.abs(caster.x - target.x) * 0.7)
      : Math.min(22, target.h * 0.12);
    const x = target.x + side * reach;
    run.fx.push({ type: "meleeImpact", kind, x, y: torsoY(target), side, blocked: target.blockT > 0 });
  }

  function applyStatus(unit, id, duration = C().effects[id]?.duration, source) {
    if (duration > 0) unit.effects.set(id, { id, duration, left: duration, source, untilTick: unit.effects.get(id)?.untilTick });
  }

  function grantStatus(run, unit, id, source) {
    applyStatus(unit, id, undefined, source);
    run.fx.push({ type: "status", unit, id });
  }

  function stackRiftCloak(run, hero, source) {
    const id = "riftCloakBurn";
    const stacks = Math.min(C().effects[id].maxStacks, (hero.effects.get(id)?.stacks ?? 0) + 1);
    grantStatus(run, hero, id, source.kind);
    hero.effects.get(id).stacks = stacks;
  }

  function activeStatuses(unit) {
    const statuses = [...unit.effects.values()];
    if (unit.blockT > 0) statuses.push({ id: "block", left: unit.blockT,
      duration: unit.blockDuration || C().skills.block.durSec });
    return statuses;
  }

  function tickStatuses(unit, dt) {
    let next;
    for (const [id, status] of unit.effects) {
      if (id === "swampMark") continue;
      status.left -= dt;
      if (status.left <= 1e-9) {
        unit.effects.delete(id);
        const after = C().effects[id]?.after;
        if (after) next = after;
      }
    }
    if (next) applyStatus(unit, next);
  }

  function hasHeroDamageEffect(run) {
    return run.heroOrder.some(id => {
      const hero = run.heroes[id];
      return hero.alive && [...hero.effects.keys()].some(effect => C().effects[effect]?.tickSec);
    });
  }

  function thawHero(run, hero) {
    if (hero.effects.delete("frozen")) run.fx.push({ type: "thaw", unit: hero });
  }

  function tickHeroDamage(run, hero, dt) {
    for (const status of hero.effects.values()) {
      const { tickSec, healthFraction } = C().effects[status.id] ?? {};
      if (!tickSec) continue;
      const frozen = status.id === "frozen";
      status.untilTick = (status.untilTick ?? tickSec) - Math.min(dt, status.left);
      while (hero.alive && status.untilTick <= 1e-9) {
        const recipient = damageRecipient(run, hero);
        const amount = masteryAdjustedDamage(run, recipient, hero.maxHp * healthFraction * (status.stacks ?? 1),
          status.source, status.id);
        damageHero(run, recipient, amount, status.source, status.id, hero, frozen ? "frost" : status.id);
        status.untilTick += tickSec;
      }
      if (frozen && (!hero.alive || status.left <= dt + 1e-9)) thawHero(run, hero);
    }
  }

  function tickFrostPassCold(run, dt) {
    if (!run.coldDps || !run.enemies.some(enemy => enemy.alive)) return;
    run.coldT += dt;
    while (!run.over && run.coldT + 1e-9 >= 1) {
      run.coldT = Math.max(0, run.coldT - 1);
      for (const id of run.heroOrder) {
        const hero = run.heroes[id];
        if (hero.alive) damageHero(run, hero, run.coldDps, "frostPassCold", "frostPassCold", hero, "frostPassCold");
      }
    }
  }

  function interruptHero(run, hero, id, duration, source) {
    applyStatus(hero, id, duration, source);
    hero.attackPose = null;
    hero.walking = false;
    // Уже выпущенные снаряды долетают. Отмечаем отмену в том числе внутри resolveAttacks.
    for (const attack of run.attacks) {
      if (attack.caster === hero && attack.startX === null) attack.cancelled = true;
    }
  }

  function applyFrostEffects(run, hero, caster, { frostbiteChance, freezeChance, freezeDuration }) {
    if (!hero.alive) return;
    if (frostbiteChance && (frostbiteChance >= 1 || Math.random() < frostbiteChance)) {
      grantStatus(run, hero, "frostbite", caster.kind);
    }
    if (freezeChance && (freezeChance >= 1 || Math.random() < freezeChance)) {
      interruptHero(run, hero, "frozen", freezeDuration, caster.kind);
      run.fx.push({ type: "freeze", unit: hero });
    }
  }

  function applyEnemyMeleeEffects(run, enemy, hero, damage) {
    const { drain, lifeSteal, sleep } = enemy.def;
    if (drain && hero.alive) {
      const resource = { warrior: "rage", ranger: "focus", priest: "mana" }[hero.id];
      const amount = Math.min(hero[resource], drain[resource]);
      if (amount > 0) {
        hero[resource] -= amount;
        const type = enemy.kind === "castleBanshee" ? "bansheeDrain" : "swampDrain";
        run.fx.push({ type, caster: enemy, unit: hero, resource, amount });
      }
    }
    if (lifeSteal && enemy.hp < enemy.maxHp && Math.random() < lifeSteal.chance) {
      const amount = restoreHealth(run, enemy, damage * lifeSteal.fraction);
      if (amount > 0) run.fx.push({ type: "swampLifeSteal", caster: enemy, unit: hero, amount });
    }
    if (sleep && enemy.sleepT <= 0 && hero.alive && !controlled(hero) && Math.random() < sleep.chance) {
      interruptHero(run, hero, "swampSleep", undefined, enemy.kind);
      hero.effects.get("swampSleep").caster = enemy;
      enemy.sleepT = sleep.cooldown;
      run.fx.push({ type: "status", unit: hero, id: "swampSleep" });
    }
  }

  function tickRegeneration(run, enemy, dt) {
    const regen = enemy.def.regen;
    if (!regen || !enemy.alive || !enemy.effects.has(regen.status)) return;
    enemy.regenT -= dt;
    while (enemy.regenT <= 1e-9) {
      enemy.regenT += regen.interval;
      restoreHealth(run, enemy, enemy.maxHp * regen.healthFraction);
    }
  }

  function attackDamage(unit, value) {
    return effectMultiplier(unit, "damageMultiplier", value);
  }

  function meleeRange(enemy, base) {
    return base + (enemy.def.rift ? Math.max(0, enemy.h - 180) * 0.42 : enemy.def.city?.meleePadding ?? 0);
  }

  function withinSwordRange(run, enemy) {
    return Math.abs(enemy.x - run.heroes.warrior.x) <= meleeRange(enemy, SWORD_RANGE);
  }

  function riftStopRange(enemy) {
    return Math.max(enemy.def.stopRange, meleeRange(enemy, C().battle.warriorStopRange)) + enemy.lane;
  }

  function effectMultiplier(unit, stat, value = 1) {
    for (const [id, status] of unit.effects) value *= status[stat] ?? C().effects[id]?.[stat] ?? 1;
    return value;
  }

  function startAttackPose(caster, duration, contact, pose = "attack") {
    caster.attackPose = { name: pose, duration, t: 0 };
    return duration * contact;
  }

  function interruptAutoAttack(run, caster, kind) {
    // Навык отменяет только незавершённый замах автоатаки.
    run.attacks = run.attacks.filter(a => a.caster !== caster || a.kind !== kind || a.startX !== null);
  }

  function queueAttack(run, caster, target, kind, damage,
    { windup = 0, flight = 0, arc = 0, offsetX = 0, offsetY = 0, skillId, burnChance = 0 } = {}) {
    const direction = Math.sign(target.x - caster.x) || caster.facing;
    if (target.kind === "lichAmulet") {
      offsetX = 0;
      offsetY = 0;
    } else offsetX *= caster.id ? direction : -direction;
    const attack = { caster, target, kind, facing: caster.facing, damage: attackDamage(caster, damage), windup, flight, arc, offsetX, offsetY,
      skillId, burnChance, t: 0, startX: null, x: target.x + offsetX, y: torsoY(target) + offsetY };
    if (kind === "sword" || kind === "powerStrike" || kind === "slash") soundCue(run, "swing", caster.x);
    if (windup <= 0) releaseAttack(run, attack);
    run.attacks.push(attack);
  }

  function releaseAttack(run, attack) {
    if (attack.caster.id) {
      const target = redirectHeroAttack(run, attack.caster, attack.target);
      if (target !== attack.target) {
        attack.target = target;
        attack.facing = Math.sign(target.x - attack.caster.x) || attack.facing;
        attack.caster.facing = attack.facing;
      }
    }
    attack.startX = attack.caster.x;
    if (attack.kind === "cityFireball") attack.origin = cityReleasePoint(attack.caster);
    if (attack.kind === "dryadSpore") {
      attack.x = attack.target.x;
      attack.y = 0;
    }
    if (attack.skillId) startSkillCooldown(run, attack.skillId);
    const cue = attack.kind === "frostBolt" ? "frost"
      : attack.kind === "riftFireball" || attack.kind === "cityFireball" ? "firebolt"
      : attack.kind === "riftBoulder" ? "swing"
      : attack.kind === "swampMark" || attack.kind === "swampVolley" || attack.kind === "sealBeam" ? "necroticOrb"
      : attack.kind === "dryadSpore" ? "swing" : attack.kind;
    if (attack.flight > 0 && attack.kind !== "slash") soundCue(run, cue, attack.startX);
  }

  function resolveAttacks(run, dt) {
    if (!run.attacks.length) return;
    run.attacks = run.attacks.filter(attack => {
      if (run.over || run.lichEscaping || attack.resolved || attack.cancelled) return false;
      if (attack.startX === null && !attack.caster.alive) return false;
      attack.t += dt;
      if (attack.t < attack.windup) return true;
      if (attack.startX === null) releaseAttack(run, attack);
      if (attack.caster.id && attack.flight > 0) {
        const gap = attack.target.x - attack.startX;
        attack.target = activeShield(run, attack.startX, Math.sign(gap), Math.abs(gap)) ?? attack.target;
      }
      if (attack.kind !== "dryadSpore") {
        attack.x = attack.target.x + attack.offsetX;
        attack.y = torsoY(attack.target) + attack.offsetY;
      }
      if (attack.t < attack.windup + attack.flight) return true;
      if (targetable(attack.target) && arrowShots.has(attack.kind)) soundCue(run, "arrowHit", attack.target.x);
      if (attack.target.alive && attack.kind === "firebolt") soundCue(run, "fireImpact", attack.target.x);

      if (attack.kind === "frost") {
        const hero = attack.target;
        if (hero.alive) {
          interruptHero(run, hero, "frozen", undefined, attack.caster.kind);
          run.fx.push({ type: "freeze", unit: hero });
        }
        return false;
      }
      if (attack.kind === "frostBolt") {
        const hero = attack.target;
        if (hero.alive) {
          run.fx.push({ type: "frostBoltImpact", unit: hero, x: attack.x, y: attack.y });
          hitHero(run, hero, attack.damage, attack.caster, attack.kind);
          applyFrostEffects(run, hero, attack.caster, attack.caster.def.attack);
        }
        return false;
      }
      if (attack.kind === "riftBoulder" || attack.kind === "riftFireball") {
        resolveRiftProjectile(run, attack);
        return false;
      }
      if (attack.kind === "dryadSpore") {
        resolveDryadSpore(run, attack);
        return false;
      }
      if (attack.target.id) {
        if (attack.damage > 0) hitHero(run, attack.target, attack.damage, attack.caster, attack.kind);
        if (attack.kind === "firebolt" && attack.target.alive) grantStatus(run, attack.target, "ember", attack.caster.kind);
        if (attack.kind === "cityFireball" && attack.target.alive && Math.random() < attack.burnChance) {
          grantStatus(run, attack.target, "whelpBurn", attack.caster.kind);
        }
      } else {
        const skill = attackSkills[attack.kind] ?? attack.kind;
        const splash = attack.kind === "fire" ? run.stats.fireballBlast : 0;
        const neighbors = splash > 0 && !raisedShield(attack.target) ? run.enemies.filter(enemy =>
          vulnerable(enemy) && enemy !== attack.target && Math.abs(enemy.x - attack.target.x) <= 110) : [];
        const melee = attack.kind === "sword" || attack.kind === "powerStrike";
        const direct = attack.damage > 0 && vulnerable(attack.target) &&
          (!melee || (!attack.caster.bypass && !attack.target.bypass && !warriorObstructed(run, attack.target))) &&
          (attack.kind !== "sword" || withinSwordRange(run, attack.target));
        // Взрыв фаербола использует один бросок крита для всех задетых целей.
        const critical = (direct || neighbors.length > 0) && rollCritical(attack.caster);
        if (direct) {
          const power = attack.kind === "powerStrike" || attack.kind === "slash";
          if (attack.kind === "sword" || power) meleeImpact(run, attack.caster, attack.target, power ? "power" : "sword");
          if (hitEnemy(run, attack.target, attack.damage, critical, attack.caster, skill, melee) && attack.caster.alive && power) {
            attack.caster.rage = Math.min(C().resources.rage.max, attack.caster.rage + (run.stats.powerStrikeRefund || 0));
          }
        }
        for (const enemy of neighbors) hitEnemy(run, enemy, splash, critical, attack.caster, skill);
      }
      if (attack.kind === "fire" || attack.kind === "cityFireball") run.fx.push({ type: "fireImpact", x: attack.x, y: attack.y });
      const necrotic = attack.kind === "necroticOrb" || attack.kind === "swampMark" ||
        attack.kind === "swampVolley" || attack.kind === "sealBeam";
      if (necrotic) run.fx.push({ type: "necroticImpact", kind: attack.kind, x: attack.x, y: attack.y });
      // Стрела остаётся в кадре попадания; шар сменяется взрывом.
      attack.resolved = attack.flight > 0 && !necrotic && !["fire", "cityFireball"].includes(attack.kind);
      return attack.resolved;
    });
  }

  function walkTo(unit, destination, distance) {
    const direction = Math.sign(destination - unit.x);
    const remaining = Math.abs(destination - unit.x);
    const step = Math.min(remaining, distance);
    if (step <= 0) return;
    unit.facing = direction;
    unit.x = step === remaining ? destination : unit.x + direction * step;
    unit.walkDistance += step;
    unit.walking = true;
  }

  // Сначала уходим вглубь сцены, затем пересекаем строй и возвращаемся на линию боя.
  function beginBypass(unit, destination) {
    unit.facing = Math.sign(destination - unit.x);
    unit.bypass = { destination, direction: unit.facing, depth: 0, crossed: false };
  }

  function advanceBypass(unit, speed, dt, destination = unit.bypass.destination) {
    const path = unit.bypass, maxDepth = C().battle.bypassDepth;
    let step = speed * dt;
    if (!path.crossed) {
      const entry = Math.min(step, maxDepth - path.depth);
      path.depth += entry;
      unit.walkDistance += entry;
      step -= entry;
      const crossing = Math.max(0, (destination - unit.x) * path.direction);
      const moved = Math.min(step, crossing);
      if (moved > 0) walkTo(unit, destination, moved);
      step -= moved;
      path.crossed = moved >= crossing;
    }
    if (path.crossed && step > 0) {
      const exit = Math.min(path.depth, step);
      path.depth -= exit;
      unit.walkDistance += exit;
      if (path.depth === 0) unit.bypass = null;
    }
    unit.walking = true;
  }

  function bypassDestination(lastSupport, target, range, spacing = 0.5) {
    const gap = lastSupport.x - target.x;
    return target.x + Math.sign(gap) * Math.min(range, Math.abs(gap) * spacing);
  }

  function advanceWarrior(run, dt) {
    const warrior = run.heroes.warrior;
    warrior.walking = false;
    if (!warrior.alive || warrior.attackPose || controlled(warrior) || warrior.effects.has("dryadVines") || dt <= 0) return;
    const { warriorAdvanceSpeed, warriorStopRange, warriorRearGap } = C().battle;
    const speed = warriorAdvanceSpeed + (run.stats.wStride || 0);
    if (warrior.bypass) {
      const { destination, direction } = warrior.bypass;
      const obstacle = nearestEnemy(run, warrior.x, enemy =>
        (enemy.x - warrior.x) * direction >= 0 && (destination - enemy.x) * direction >= 0);
      advanceBypass(warrior, speed, dt, obstacle ? obstacle.x - direction * 16 : destination);
      return;
    }
    if (!inBattle(run) && warrior.returnToFormation) {
      const home = C().heroes.warrior.x * C().canvas.w;
      if (warrior.x === home) {
        warrior.returnToFormation = false;
        warrior.facing = 1;
      } else if (supportBetween(run, warrior.x, home).length) {
        beginBypass(warrior, home);
        advanceBypass(warrior, speed, dt);
      } else walkTo(warrior, home, speed * dt);
      return;
    }
    const target = warriorTarget(run, warrior);
    if (!target) return;
    warrior.facing = Math.sign(target.x - warrior.x) || warrior.facing;
    const direction = warrior.facing;
    const blockers = supportBetween(run, warrior.x, target.x);
    const range = meleeRange(target, warriorStopRange);
    const clearOtherSide = !run.enemies.some(enemy => enemy.alive && (enemy.x - warrior.x) * direction <= 0);
    // Летающие дракончики стреляют через строй, а щитоносец под щитом стоит на месте.
    const willBypass = tauntTarget(run, target) && !isSummonedWhelp(target) && !raisedShield(target) && !target.def.dragon;
    if (blockers.length && clearOtherSide && !willBypass && !target.bypass) {
      warrior.returnToFormation = true;
      beginBypass(warrior, bypassDestination(blockers.at(-1), target, range));
      advanceBypass(warrior, speed, dt);
      return;
    }
    const distance = Math.abs(target.x - warrior.x) - range;
    const space = blockers.length ? Math.abs(blockers[0].x - warrior.x) - warriorRearGap : Infinity;
    const travel = Math.min(distance, space);
    if (travel > 0) walkTo(warrior, travel === distance ? target.x - direction * range : warrior.x + direction * travel, speed * dt);
  }

  function advanceEnemyBypass(run, enemy, dt) {
    if (isSummonedWhelp(enemy)) return false;
    if (!enemy.bypass) {
      const target = tauntTarget(run, enemy);
      if (!target) return false;
      const blockers = supportBetween(run, enemy.x, target.x);
      if (!blockers.length) return false;
      const range = enemy.def.ranged ? SWORD_RANGE : (enemy.def.stopRange ?? 95) + enemy.lane;
      const spacing = enemy.def.ranged ? 0.75 : 0.5;
      beginBypass(enemy, bypassDestination(blockers.at(-1), target, range, spacing));
    }
    advanceBypass(enemy, enemySpeed(enemy), dt);
    return true;
  }

  function specialAttackKey(unit) {
    const attack = unit.attack;
    if (attack?.lichMove) return attack.lichMove;
    if (attack?.castleMove) return attack.castleMove;
    if (attack?.frostMove) return attack.frostMove;
    if (attack?.ancientMove) return attack.ancientMove;
    if (attack?.swampMove) return attack.swampMove;
    if (attack?.riftMove) return C().riftMoves[attack.riftMove]?.cast ?? null;
    if (attack?.dragonMove === "breath") return "dragonBreath";
    if (attack?.dragonMove === "summon") return "dragonSummon";
    return attack?.freezing ? "frost" : attack?.howling ? "howl"
      : attack?.heavy ? (unit.def.smash?.field ? "swampSmash" : "smash")
      : attack?.buffing ? (unit.def.buff.id === "boneFury" ? "buff" : unit.def.buff.id)
      : attack?.tornado ? "cityTornado"
      : attack?.guarding ? (unit.def.guard.armor ? "cityGuard" : unit.def.guard.status ?? "orcGuard")
      : attack?.stunning ? "hammerStun" : null;
  }

  function noiseBombHit(run, enemy, stun) {
    if (enemy.def.interruptImmune || enemy.effects.has("riftStone")) return;
    if (enemy.silverSentinel && enemy.attack?.ancientMove !== "silverSentinelBeam") return;
    let interrupted = false;
    if (enemy.ritual && !enemy.ritual.hit) {
      cancelRitual(enemy);
      interrupted = true;
    }
    if (enemy.attack && !enemy.attack.hit) {
      const special = specialAttackKey(enemy);
      const timer = {
        frost: "freeze", howl: "howl", smash: "smash", swampSmash: "smash", orcWarCry: "buff", buff: "buff", bloodlust: "buff",
        orcGuard: "guard", cityGuard: "guard", swampReflect: "guard", cityTornado: "tornado", hammerStun: "stunStrike"
      }[special];
      if (special && enemy.attack.riftMove) {
        cancelRiftCast(enemy);
        interrupted = true;
      } else if (timer) {
        enemy[timer + "T"] = enemy.def[timer].cooldown ?? enemy.def[timer].everySec;
        interrupted = true;
      } else if (special === "dragonBreath" || special === "dragonSummon" || enemy.attack.swampMove ||
          enemy.attack.ancientMove || enemy.attack.frostMove || enemy.attack.castleMove || enemy.attack.lichMove) {
        interrupted = true;
      }
      if (special || !enemy.boss) {
        enemy.attack = null;
        enemy.atkT = enemy.interval;
      }
    }
    if (interrupted) run.fx.push({ type: "castInterrupted", unit: enemy });
    if (enemy.boss) return;
    applyStatus(enemy, "stunned", stun);
    enemy.walking = false;
    enemy.attack = null;
  }

  function advanceSpellProjectiles(run, dt) {
    run.tornadoes = run.tornadoes.filter(tornado => {
      const { direction, caster, launch, radius = 0, seconds = Infinity } = tornado;
      const edge = direction < 0 ? 0 : C().canvas.w;
      const elapsed = tornado.elapsed ?? 0;
      const step = Math.min(dt, seconds - elapsed);
      if (step <= 0) return false;
      const distance = Math.min(Math.abs(edge - tornado.x), tornado.speed * step);
      let next = tornado.x + direction * distance;
      if (launch && launch.elapsed < launch.duration) {
        launch.elapsed += dt;
        if (launch.elapsed < launch.duration) return true;
        next = launch.landingX;
      }
      const shield = caster.id && activeShield(run, tornado.origin, direction);
      const units = caster.id ? (shield ? [shield] : run.enemies.slice()) : Object.values(run.heroes);
      for (const unit of units) {
        if (!(caster.id ? vulnerable(unit) : unit.alive) || tornado.hit.has(unit) ||
            (unit.x - tornado.origin) * direction < 0 ||
            (unit.x - tornado.x) * direction < -Math.max(28, radius) || (unit.x - next) * direction > radius) continue;
        tornado.hit.add(unit);
        if (caster.id) hitEnemy(run, unit, tornado.damage, rollCritical(caster), caster, "fireTornado");
        else hitHero(run, unit, tornado.damage, caster, tornado.kind ?? "cityTornado");
        run.fx.push({ type: "tornadoHit", unit, kind: tornado.kind });
        if (unit === shield) return false;
      }
      tornado.x = next;
      if (tornado.kind === "iceVortex") tornado.elapsed = elapsed + step;
      return (edge - next) * direction > 0 && elapsed + step < seconds;
    });
    run.bombThrows = run.bombThrows.filter(bomb => {
      bomb.t += dt;
      if (bomb.t + 1e-9 < bomb.flight) return true;
      const shield = bomb.id === "bomb" && activeShield(run, bomb.origin);
      if (shield) bomb.x = shield.x;
      for (const enemy of shield ? [shield] : run.enemies.slice()) {
        if (targetable(enemy) && Math.abs(enemy.x - bomb.x) <= bomb.radius) {
          if (bomb.id === "noiseBomb") noiseBombHit(run, enemy, bomb.stun);
          else hitEnemy(run, enemy, bomb.damage, rollCritical(bomb.caster), bomb.caster, "bomb");
        }
      }
      run.fx.push({ type: bomb.id === "noiseBomb" ? "noiseBombImpact" : "bombImpact", x: bomb.x, radius: bomb.radius });
      return false;
    });
  }

  function buffAllies(run, buff) {
    return run.enemies.filter(unit => unit.alive && (!buff.targets || buff.targets.includes(unit.kind)));
  }

  function launchCityTornado(run, enemy, target, spec) {
    const point = cityReleasePoint(enemy);
    const direction = castDirection(enemy, target.x);
    const edge = direction < 0 ? 0 : C().canvas.w;
    const landingX = point.x + direction * spec.dropDistance;
    run.tornadoes.push({
      caster: enemy, origin: enemy.x, x: enemy.x, direction, speed: spec.speed,
      damage: attackDamage(enemy, enemy.dmg * spec.damage), hit: new Set(),
      launch: { ...point, duration: spec.landing, elapsed: 0, landingX: direction < 0
        ? Math.max(edge, landingX) : Math.min(edge, landingX) }
    });
    soundCue(run, "tornado", enemy.x);
  }

  function howlAtParty(run, enemy) {
    for (const hero of Object.values(run.heroes)) {
      if (hero.alive) interruptHero(run, hero, enemy.def.howl.status);
    }
    run.fx.push({ type: "howl", unit: enemy });
  }

  function advanceGroundWaves(run, dt) {
    run.groundWaves = run.groundWaves.filter(wave => {
      const next = Math.min(wave.range, wave.distance + wave.speed * dt);
      const start = wave.field ? 0 : wave.contactReach ? -wave.contactReach : wave.distance;
      for (const id of run.heroOrder) {
        const hero = run.heroes[id];
        const offset = (hero.x - wave.origin) * wave.direction;
        if (!hero.alive || wave.hit.has(id) || offset < start || offset > next) continue;
        wave.hit.add(id);
        if (wave.damage > 0) {
          meleeImpact(run, wave.caster, hero, wave.kind);
          const ability = wave.field ? "swampSmash" : wave.kind === "claw" ? "clawWave" : wave.kind;
          hitHero(run, hero, wave.damage, wave.caster, ability);
        }
        if (hero.alive && wave.stun) {
          const source = wave.field || wave.kind === "yetiSlam" ? wave.caster.kind : undefined;
          interruptHero(run, hero, "stunned", wave.stun, source);
          if (wave.field) hero.effects.get("stunned").caster = wave.caster;
        }
        if (hero.alive && wave.status) grantStatus(run, hero, wave.status, wave.caster.kind);
      }
      wave.distance = next;
      return next < wave.range;
    });
  }

  function tickFurnace(run, boss, dt) {
    const spec = boss.def.furnace;
    boss.furnaceT -= dt;
    if (boss.furnaceCast) {
      boss.furnaceCast.elapsed += dt;
      if (boss.furnaceCast.elapsed + 1e-9 < spec.duration) return;
      const edge = C().canvas.w;
      run.groundWaves.push({ kind: "furnace", caster: boss, origin: edge, range: edge, direction: -1,
        speed: spec.speed, distance: 0, damage: 0, status: spec.status, hit: new Set() });
      soundCue(run, "furnaceWave", boss.x);
      boss.furnaceCast = null;
    }
    if (boss.furnaceT <= 1e-9) {
      boss.furnaceT += spec.interval;
      boss.furnaceCast = { elapsed: 0, remaining: spec.interruptDamage };
      soundCue(run, "furnaceCharge", boss.x);
      // Молот продолжает обычный цикл, пока независимо заполняется полоса горна.
      if (boss.attack?.stunning && !boss.attack.hit) boss.attack = null;
    }
  }

  function chooseHero(run, include) {
    const candidates = run.heroOrder.map(id => run.heroes[id]).filter(hero => hero.alive && include(hero));
    return candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : null;
  }

  function resolveRiftProjectile(run, attack) {
    const { caster, target, damage, kind } = attack;
    if (kind === "riftBoulder") {
      if (!target.alive) return;
      const move = C().riftMoves.boulder;
      meleeImpact(run, caster, target, "smash");
      hitHero(run, target, damage, caster, kind);
      if (target.alive && Math.random() < move.stunChance) interruptHero(run, target, "stunned", move.stun, caster.kind);
      return;
    }
    const move = C().riftMoves.fireball;
    run.fx.push({ type: "fireImpact", x: attack.x, y: attack.y });
    for (const hero of Object.values(run.heroes)) {
      if (!hero.alive || Math.abs(hero.x - target.x) > move.radius) continue;
      hitHero(run, hero, damage * (hero === target ? 1 : move.splash), caster, kind);
      if (hero.alive && Math.random() < move.burnChance) grantStatus(run, hero, "riftBurn", caster.kind);
    }
  }

  function resolveDryadSpore(run, attack) {
    const { caster, damage, x, y } = attack;
    const { radius } = caster.def.attack;
    run.fx.push({ type: "dryadSporeImpact", caster, x, y, radius });
    for (const id of run.heroOrder) {
      const hero = run.heroes[id];
      if (!hero.alive || Math.abs(hero.x - x) > radius) continue;
      hitHero(run, hero, damage, caster, "dryadSpore");
      // Повторное попадание продлевает яд с сохранением интервала между тиками.
      if (hero.alive) grantStatus(run, hero, "dryadPoison", caster.kind);
    }
  }

  function startSentinelDischarge(run, caster) {
    const { windup, recovery } = caster.def.discharge;
    caster.discharged = true;
    caster.walking = false;
    caster.attack = { ancientMove: "sentinelDischarge", originX: caster.x, windup, recovery, t: 0, hit: false };
    run.fx.push({ type: "sentinelArmorBroken", caster, x: caster.x });
    soundCue(run, "castLight", caster.x);
  }

  function startSilverSentinelMove(enemy, ancientMove, { windup, recovery }, details = {}) {
    enemy.attack = { ancientMove, windup, recovery, t: 0, hit: false,
      originX: enemy.x, direction: enemy.facing, ...details };
  }

  function startSilverSentinelDischarge(run, enemy) {
    const { discharge } = enemy.def;
    enemy.silverSentinel.phase = "discharge";
    startSilverSentinelMove(enemy, "silverSentinelDischarge", discharge, { radius: discharge.radius });
    run.fx.push({ type: "sentinelArmorBroken", caster: enemy, x: enemy.x });
    soundCue(run, "castLight", enemy.x);
  }

  function nextSilverSentinelTarget(run, sentinel) {
    for (let step = 1; step <= run.heroOrder.length; step++) {
      const index = (sentinel.targetIndex + step) % run.heroOrder.length;
      const hero = run.heroes[run.heroOrder[index]];
      if (!hero.alive) continue;
      sentinel.targetIndex = index;
      return hero;
    }
    return null;
  }

  function startSilverSentinelDash(run, enemy, target) {
    const { dash } = enemy.def.silverSentinel;
    const sentinel = enemy.silverSentinel;
    const { w } = C().canvas;
    // При развороте у края арены корпус и шкалы должны оставаться в кадре.
    const margin = enemy.h * 0.45;
    const landing = side => Math.max(margin, Math.min(w - margin, target.x + side * dash.gap));
    let side = sentinel.dashSide;
    let targetX = landing(side);
    if (Math.abs(targetX - enemy.x) < dash.gap * 0.5) {
      side = -side;
      targetX = landing(side);
    }
    sentinel.dashSide = -side;
    sentinel.dashT = dash.cooldown;
    enemy.facing = Math.sign(targetX - enemy.x) || enemy.facing;
    startSilverSentinelMove(enemy, "silverSentinelDash", dash, { targetX, duration: dash.duration, lockedTarget: target });
    run.fx.push({ type: "silverSentinelDash", caster: enemy, unit: target, x: enemy.x, targetX,
      direction: enemy.facing, duration: dash.windup + dash.duration + dash.recovery });
  }

  function releaseSilverSentinelAttack(run, enemy, attack) {
    const { ancientMove, originX, direction, lockedTarget, radius } = attack;
    if (ancientMove === "silverSentinelSword") {
      const move = enemy.def.attack;
      if (!lockedTarget.alive || Math.abs(lockedTarget.x - enemy.x) > move.range) return;
      meleeImpact(run, enemy, lockedTarget, "enemy");
      hitHero(run, lockedTarget, attackDamage(enemy, enemy.dmg * (move.damageMul ?? 1)), enemy, ancientMove);
      run.fx.push({ type: ancientMove, caster: enemy, unit: lockedTarget, x: lockedTarget.x, direction,
        targetX: attack.targetX, targetY: attack.targetY });
      return;
    }
    const discharge = ancientMove === "silverSentinelDischarge";
    if (!discharge && ancientMove !== "silverSentinelBeam") return;
    const move = discharge ? enemy.def.discharge : enemy.def.silverSentinel.beam;
    const damage = attackDamage(enemy, enemy.dmg * move.damageMul);
    run.fx.push({ type: ancientMove, caster: enemy, x: originX, direction, radius });
    for (const id of run.heroOrder) {
      const hero = run.heroes[id];
      if (hero.alive && (!discharge || Math.abs(hero.x - originX) <= radius)) hitHero(run, hero, damage, enemy, ancientMove);
    }
  }

  function tickSilverSentinelAttack(run, enemy, dt) {
    const { attack, silverSentinel: sentinel } = enemy;
    const { ancientMove, windup, recovery } = attack;
    const movement = attack.duration ?? 0;
    const contact = windup + movement;
    attack.t += dt;
    if (ancientMove === "silverSentinelDash" && !attack.hit && attack.t >= windup) {
      const progress = Math.min(1, (attack.t - windup) / movement);
      enemy.x = attack.originX + (attack.targetX - attack.originX) * progress;
    } else if (ancientMove === "silverSentinelSword" && !attack.hit) {
      attack.targetX = attack.lockedTarget.x;
      attack.targetY = torsoY(attack.lockedTarget);
    }
    if (!attack.hit && attack.t + 1e-9 >= contact) {
      attack.hit = true;
      if (movement) enemy.x = attack.targetX;
      releaseSilverSentinelAttack(run, enemy, attack);
    }
    if (run.over || attack.t + 1e-9 < contact + recovery) return;

    enemy.attack = null;
    const { repair } = enemy.def.silverSentinel;
    if (ancientMove === "silverSentinelDischarge") {
      // Окно урона открывается после разряда и остаётся ограниченным на весь каст.
      sentinel.phase = "repair";
      sentinel.repairDamageLeft = enemy.maxHp / 4;
      startSilverSentinelMove(enemy, "silverSentinelRepair", { windup: repair.windup, recovery: 0 });
      run.fx.push({ type: "silverSentinelRepair", caster: enemy, x: enemy.x, duration: repair.windup });
      soundCue(run, "guard", enemy.x);
    } else if (ancientMove === "silverSentinelRepair") {
      sentinel.phase = "armored";
      sentinel.repairDamageLeft = 0;
      enemy.armor = enemy.maxArmor;
      startSilverSentinelMove(enemy, "silverSentinelRestore", { windup: 0, recovery: repair.recovery }, { hit: true });
      run.fx.push({ type: "silverSentinelRestore", caster: enemy, x: enemy.x, duration: repair.recovery });
    }
  }

  function tickSilverSentinel(run, enemy, dt) {
    const sentinel = enemy.silverSentinel;
    const { beam } = enemy.def.silverSentinel;
    sentinel.dashT -= dt;
    sentinel.beamT -= dt;
    enemy.atkT -= dt * effectMultiplier(enemy, "attackSpeedMultiplier");
    if (enemy.attack) {
      tickSilverSentinelAttack(run, enemy, dt);
      return;
    }
    if (controlled(enemy)) return;
    const dashReady = sentinel.dashT <= 1e-9;
    const previousTarget = run.heroes[run.heroOrder[sentinel.targetIndex]];
    const target = dashReady || !previousTarget?.alive ? nextSilverSentinelTarget(run, sentinel) : previousTarget;
    if (!target) return;
    enemy.facing = Math.sign(target.x - enemy.x) || enemy.facing;
    if (dashReady) {
      startSilverSentinelDash(run, enemy, target);
    } else if (sentinel.beamT <= 1e-9) {
      sentinel.beamT = beam.cooldown;
      startSilverSentinelMove(enemy, "silverSentinelBeam", beam, { lockedTarget: target });
      soundCue(run, "castFire", enemy.x);
    } else if (enemy.atkT <= 1e-9 && Math.abs(target.x - enemy.x) <= enemy.def.attack.range) {
      enemy.atkT = enemy.interval;
      startSilverSentinelMove(enemy, "silverSentinelSword", enemy.def.attack,
        { lockedTarget: target, targetX: target.x, targetY: torsoY(target) });
      soundCue(run, "swing", enemy.x);
    }
  }

  function tickDeathBurst(run, caster, dt) {
    const burst = caster.deathBurst;
    const { id = "sealDeathBurst", windup, radius, damageMul } = caster.def.deathBurst;
    burst.elapsed += dt;
    if (burst.elapsed + 1e-9 < windup) return;
    caster.deathBurst = null;
    const { x } = burst;
    const damage = caster.dmg * damageMul;
    run.fx.push({ type: id, caster, x, radius });
    for (const heroId of run.heroOrder) {
      const hero = run.heroes[heroId];
      if (hero.alive && Math.abs(hero.x - x) <= radius) hitHero(run, hero, damage, caster, id);
    }
  }

  function tickPlagueAura(run, caster, dt) {
    const { tickSec, radius, damageMul } = caster.def.plagueAura;
    caster.plagueAuraT = (caster.plagueAuraT ?? tickSec) - dt;
    while (!run.over && caster.plagueAuraT <= 1e-9) {
      caster.plagueAuraT += tickSec;
      run.fx.push({ type: "plagueAura", caster, x: caster.x, radius });
      for (const id of run.heroOrder) {
        const hero = run.heroes[id];
        if (hero.alive && Math.abs(hero.x - caster.x) <= radius) {
          hitHero(run, hero, caster.dmg * damageMul, caster, "plagueAura");
        }
      }
    }
  }

  function resolveBansheeCast(run, enemy, move, spec) {
    if (move === "bansheeScream") {
      run.fx.push({ type: move, caster: enemy, x: enemy.x, radius: spec.radius });
      for (const id of run.heroOrder) {
        const hero = run.heroes[id];
        if (hero.alive && Math.abs(hero.x - enemy.x) <= spec.radius) {
          interruptHero(run, hero, "stunned", spec.stun, enemy.kind);
        }
      }
      return;
    }
    const x = burrowExit(run, enemy);
    if (!Number.isFinite(x)) return;
    const fromX = enemy.x;
    enemy.x = x;
    enemy.bypass = null;
    const { warrior } = run.heroes;
    enemy.flanking = warrior.alive && x < warrior.x;
    const target = tauntTarget(run, enemy) ?? enemyTarget(run, enemy);
    enemy.facing = Math.sign(target.x - x) || enemy.facing;
    run.fx.push({ type: move, unit: enemy, fromX, x });
    soundCue(run, "teleport", x);
  }

  function tickBansheeCast(run, enemy, dt) {
    enemy.bansheeTeleportT -= dt;
    enemy.bansheeScreamT -= dt;
    const attack = enemy.attack;
    if (!attack) {
      const move = enemy.bansheeScreamT <= 0 ? "bansheeScream" : enemy.bansheeTeleportT <= 0 ? "bansheeTeleport" : null;
      if (!move) return false;
      const { cooldown, windup, recovery, radius } = enemy.def[move];
      enemy[move + "T"] = cooldown;
      enemy.attack = { castleMove: move, windup, recovery, radius, t: 0, hit: false };
      enemy.walking = false;
      soundCue(run, "castLight", enemy.x);
      return true;
    }
    const move = attack.castleMove;
    if (!move) return false;
    attack.t += dt;
    if (move === "bansheeTeleport") {
      attack.hidden = attack.t >= attack.windup * 0.8 && attack.t < attack.windup + attack.recovery * 0.5;
    }
    if (!attack.hit && attack.t + 1e-9 >= attack.windup) {
      attack.hit = true;
      resolveBansheeCast(run, enemy, move, enemy.def[move]);
    }
    if (attack.t + 1e-9 >= attack.windup + attack.recovery) enemy.attack = null;
    return true;
  }

  function startRiftMotion(enemy, name, extras) {
    enemy.attack = null;
    enemy.walking = false;
    enemy.rift.motion = { name, elapsed: 0, duration: C().riftMotion[name], ...extras };
  }

  function riftMoveTiming(enemy, move) {
    return enemy.def.rift.moveTiming?.[move] ?? C().riftMoves[move];
  }

  function resetRiftCooldown(enemy, move) {
    if (Object.hasOwn(enemy.rift.cooldowns, move)) enemy.rift.cooldowns[move] = riftMoveTiming(enemy, move).cooldown;
  }

  function cancelRiftCast(enemy) {
    resetRiftCooldown(enemy, enemy.attack.riftMove);
    enemy.attack = null;
    enemy.atkT = enemy.interval;
  }

  function endStone(enemy) {
    const motion = enemy.rift.motion;
    const remaining = motion?.name === "petrify" ? 1 - motion.elapsed / motion.duration : 0;
    enemy.effects.delete("riftStone");
    startRiftMotion(enemy, "unstone", { elapsed: remaining * C().riftMotion.unstone });
  }

  function tickRiftStone(run, enemy, dt) {
    const stone = enemy.effects.get("riftStone");
    if (!enemy.alive || !stone) return;
    const spec = C().effects.riftStone;
    stone.untilTick = (stone.untilTick ?? spec.tickSec) - Math.min(dt, stone.left);
    while (stone.untilTick <= 1e-9) {
      restoreHealth(run, enemy, enemy.maxHp * spec.regenFraction);
      stone.untilTick += spec.tickSec;
    }
    if (stone.left <= dt + 1e-9) endStone(enemy);
  }

  function tickFusion(run, dt) {
    const fusion = run.fusion;
    if (!fusion || fusion.parts.some(part => part.alive)) return;
    if (fusion.delay === null) fusion.delay = Math.max(...fusion.parts.map(part => part.def.fall.duration));
    fusion.delay -= dt;
    if (fusion.delay > 1e-9) return;
    const [earth, fire] = fusion.parts;
    const x = Math.max(210, Math.min((earth.x + fire.x) / 2, C().canvas.w - 205));
    const enemy = createEnemy(fusion.kind, x, 1, 0);
    earth.merged = true;
    fire.merged = true;
    enemy.rift.hidden = true;
    startRiftMotion(enemy, "merge", { sources: { earth, fire } });
    run.enemies.push(enemy);
    run.fusion = null;
    soundCue(run, "armorBreak", x);
  }

  function burrowExit(run, enemy) {
    const { ranger, priest } = run.heroes;
    const rear = Math.min(ranger.x, priest.x), front = Math.max(ranger.x, priest.x);
    const options = [0.075, 0.46, 0.69, 0.85].map(part => C().canvas.w * part)
      .filter(x => (x < rear || x > front) && Math.abs(x - enemy.x) > 184);
    const clear = options.filter(x => Object.values(run.heroes).every(hero => !hero.alive || Math.abs(hero.x - x) > 85));
    const places = clear.length ? clear : options;
    return places[Math.floor(Math.random() * places.length)];
  }

  function tickRiftMotion(run, enemy, dt) {
    const { rift } = enemy;
    const motion = rift.motion;
    motion.elapsed += dt;
    if (motion.name === "burrow") {
      const t = motion.elapsed / motion.duration;
      rift.hidden = t >= 0.27 && t < 0.85;
      if (t >= 0.59) {
        enemy.x = motion.exitX;
        enemy.flanking = run.heroes.warrior.alive && enemy.x < run.heroes.warrior.x;
      }
    }
    if (motion.elapsed + 1e-9 < motion.duration) return;
    rift.hidden = false;
    rift.motion = null;
  }

  function resolveRiftMove(run, enemy, attack) {
    const { lockedTarget: target, riftMove: move } = attack;
    const spec = C().riftMoves[move];
    resetRiftCooldown(enemy, move);
    if (move === "petrify") {
      grantStatus(run, enemy, "riftStone");
      startRiftMotion(enemy, "petrify");
    } else if (move === "burrow") {
      startRiftMotion(enemy, "burrow", { originX: enemy.x, exitX: burrowExit(run, enemy) });
    } else if (move === "cloak") {
      grantStatus(run, enemy, "riftCloak");
    } else if (target?.alive) {
      if (move === "boulder" || move === "fireball") {
        queueAttack(run, enemy, target, move === "boulder" ? "riftBoulder" : "riftFireball",
          enemy.dmg * spec.damage, { flight: spec.flight, arc: spec.arc });
      } else if (move === "spike") {
        interruptHero(run, target, "riftImpaled", undefined, enemy.kind);
        target.effects.get("riftImpaled").height = enemy.h;
        soundCue(run, "smash", target.x);
      } else if (Math.abs(target.x - enemy.x) <= riftStopRange(enemy) + 28) {
        meleeImpact(run, enemy, target, "enemy");
        hitHero(run, target, attackDamage(enemy, enemy.dmg), enemy, "melee");
        if (target.alive && enemy.def.rift.melee.burn) grantStatus(run, target, "riftBurn", enemy.kind);
      }
    }
    if (enemy.def.rift.alternate && (move === "melee" || move === "fireball")) enemy.rift.nextFire = move === "melee";
  }

  function tickRiftEnemy(run, enemy, dt) {
    const { rift } = enemy;
    const def = enemy.def.rift;
    for (const move of def.moves) rift.cooldowns[move] -= dt;
    if (rift.motion) { tickRiftMotion(run, enemy, dt); return; }
    if (controlled(enemy) || enemy.effects.has("riftStone")) return;
    enemy.atkT -= dt;
    const attack = enemy.attack;
    const provoked = tauntTarget(run, enemy);
    const petrify = def.petrifyAt !== undefined && !rift.petrifyUsed && enemy.hp <= enemy.maxHp * def.petrifyAt;
    // Начатый бросок выпускает валун. Замах окаменения стартует в том же тике.
    if (attack && (!petrify || (attack.riftMove === "boulder" && !attack.hit))) {
      if (!attack.hit && provoked && targetedRiftMoves.has(attack.riftMove)) {
        attack.lockedTarget = provoked;
        attack.provoked = true;
        enemy.facing = Math.sign(provoked.x - enemy.x) || enemy.facing;
      }
      attack.t += dt;
      if (!attack.hit && attack.t + 1e-9 >= attack.windup) {
        attack.hit = true;
        resolveRiftMove(run, enemy, attack);
      }
      if (attack.t + 1e-9 >= attack.windup + attack.recovery) enemy.attack = null;
      if (!petrify || !attack.hit || run.over) return;
    }
    if (!enemy.attack && !petrify && advanceEnemyBypass(run, enemy, dt)) return;
    const target = provoked ?? enemyTarget(run, enemy);
    if (!target) return;
    enemy.facing = Math.sign(target.x - enemy.x) || enemy.facing;
    const gap = Math.abs(target.x - enemy.x) - riftStopRange(enemy);
    const ready = def.moves.find(move => rift.cooldowns[move] <= 0);
    const fallback = rift.nextFire || (enemy.def.ranged && gap > 0) ? "fireball" : "melee";
    const move = petrify ? "petrify" : ready ?? fallback;
    if (petrify || (enemy.atkT <= 0 && (move !== "melee" || gap <= 1e-9))) {
      const spec = move === "melee" ? def.melee : C().riftMoves[move];
      const targeted = targetedRiftMoves.has(move);
      const aimed = !provoked && targeted && move !== "melee"
        ? chooseHero(run, () => true) : target;
      enemy.facing = Math.sign(aimed.x - enemy.x) || enemy.facing;
      enemy.walking = false;
      enemy.atkT = enemy.interval;
      enemy.attack = { riftMove: move, windup: spec.windup, recovery: spec.recovery,
        lockedTarget: aimed, provoked: Boolean(provoked && targeted), t: 0, hit: false };
      if (petrify) rift.petrifyUsed = true;
      soundCue(run, move === "melee" ? "swing" : move === "petrify" ? "guard" : move === "cloak" || move === "fireball" ? "castFire" : "castLight", enemy.x);
    } else if (!enemy.def.ranged && gap > 0) {
      const step = Math.min(gap, enemy.def.speed * dt);
      enemy.x += enemy.facing * step;
      enemy.walkDistance += step;
      enemy.walking = true;
    } else enemy.walking = false;
  }

  function dragonPawReach(enemy, target) {
    const gap = enemy.x - target.x;
    return gap >= 0 && gap <= enemy.def.dragon.paw.reach;
  }

  function expandingBreathReach(age, reach, expand, active = Infinity) {
    return reach * Math.min(1, Math.max(0, Math.min(age, active)) / expand);
  }

  function* breathTargets(run, attack, originX, direction, reach) {
    for (const id of run.heroOrder) {
      const hero = run.heroes[id];
      const offset = (hero.x - originX) * direction;
      if (!hero.alive || offset < 0 || offset > reach || attack.hitHeroes.has(id)) continue;
      attack.hitHeroes.add(id);
      yield hero;
    }
  }

  function releaseDragonSummon(run, dragon, summon) {
    const { w } = C().canvas;
    const leftFirst = !dragon.nextSummonFromRight;
    for (let i = 0; i < 3; i++) {
      const left = i === 1 ? !leftFirst : leftFirst;
      const stagger = i === 2 ? 1 : 0;
      const offscreen = 138 + stagger * 72;
      const whelp = createEnemy(summon.minion, left ? -offscreen : w + offscreen, 1, i);
      whelp.arrivalX = left ? 46 + stagger * 50 : w - 184;
      whelp.lane = left ? 0 : stagger * 60;
      whelp.liftOffset = stagger * 46;
      whelp.flanking = left;
      whelp.facing = left ? 1 : -1;
      whelp.walking = true;
      whelp.summonedBy = dragon.uid;
      whelp.noLoot = true;
      run.enemies.push(whelp);
    }
    dragon.nextSummonFromRight = leftFirst;
    soundCue(run, "summon", dragon.x);
  }

  function tickDragon(run, enemy, dt) {
    const { paw, breath, summon } = enemy.def.dragon;
    const attack = enemy.attack;
    enemy.atkT -= dt;
    enemy.summonT -= dt;
    if (!attack) {
      if (summon && enemy.summonT <= 1e-9) {
        const { windup, recovery } = summon;
        enemy.summonT = summon.cooldown;
        enemy.attack = { dragonMove: "summon", windup, recovery, t: 0, hit: false };
        return;
      }
      if (enemy.atkT > 1e-9) return;
      const provoked = tauntTarget(run, enemy);
      const target = provoked ?? enemyTarget(run, enemy);
      if (!target) return;
      const usePaw = !enemy.nextDragonBreath && dragonPawReach(enemy, target);
      const { windup, recovery } = usePaw ? paw : breath;
      enemy.attack = { dragonMove: usePaw ? "paw" : "breath", lockedTarget: target,
        provoked: usePaw && !!provoked, windup, recovery, t: 0, hit: false,
        hitHeroes: usePaw ? null : new Set() };
      soundCue(run, usePaw ? "swing" : "castFire", enemy.x);
      return;
    }

    const previousT = attack.t;
    attack.t += dt;
    if (!attack.hit) {
      if (attack.t + 1e-9 < attack.windup) return;
      attack.hit = true;
      attack.t = Math.max(attack.windup, attack.t);
      if (attack.dragonMove === "summon") {
        releaseDragonSummon(run, enemy, summon);
      } else {
        enemy.atkT = enemy.interval;
        enemy.nextDragonBreath = attack.dragonMove === "paw";
        if (attack.dragonMove === "paw") {
          const target = attack.lockedTarget;
          if (target.alive && dragonPawReach(enemy, target)) {
            meleeImpact(run, enemy, target, "claw");
            hitHero(run, target, attackDamage(enemy, enemy.dmg), enemy, "dragonPaw");
          }
        } else soundCue(run, "furnaceWave", enemy.x);
      }
    }

    if (attack.dragonMove === "breath" && previousT < attack.windup + breath.active - 1e-9) {
      const age = attack.t - attack.windup;
      const reach = expandingBreathReach(age, breath.range, breath.expand);
      const mouthX = cityReleasePoint(enemy).x;
      for (const hero of breathTargets(run, attack, mouthX, -1, reach)) {
        hitHero(run, hero, attackDamage(enemy, enemy.dmg * breath.damageMul), enemy, "dragonBreath");
      }
      if (age + 1e-9 >= breath.active) grantStatus(run, enemy, "dragonExposed");
    }
    if (attack.t + 1e-9 >= attack.windup + attack.recovery) enemy.attack = null;
  }

  function tickSwampTimers(run, enemy, dt) {
    enemy.swampMarkT -= dt;
    enemy.swampVolleyT -= dt;
    enemy.swampCastT -= dt;
    if (!enemy.swampPhase && enemy.hp <= enemy.maxHp * enemy.def.swamp.phaseAt) {
      enemy.swampPhase = true;
      enemy.swampVolleyQueued = true;
      const { cooldown, phaseCooldown } = enemy.def.summon;
      enemy.summonT = Math.max(0, enemy.summonT - Math.max(0, cooldown - phaseCooldown));
      run.fx.push({ type: "swampPhase", unit: enemy });
    }
  }

  function swampVolleyAdds(run, enemy) {
    return run.enemies.filter(unit => unit.alive && unit.summonedBy === enemy.uid);
  }

  function updateSwampVolley(run, attack, volley, livingAdds) {
    attack.volleyBonus = Math.min(volley.maxBonus, livingAdds.length * volley.perSummon);
    const targets = run.heroOrder.map(id => run.heroes[id]).filter(hero => hero.alive);
    const spareOne = !attack.volleyAdds.length || attack.volleyAdds.some(unit => !unit.alive);
    const spared = spareOne ? targets.reduce((lowest, hero) =>
      !lowest || hero.hp / hero.maxHp < lowest.hp / lowest.maxHp ? hero : lowest, null) : null;
    attack.volleyTargets = targets.filter(hero => hero !== spared);
    return spared;
  }

  function tickSwampCast(run, enemy, target, dt) {
    const { mark, volley, castGap = 0 } = enemy.def.swamp ?? enemy.def.finalDuel;
    let attack = enemy.attack;
    if (!attack) {
      if (!enemy.swampVolleyQueued && enemy.swampCastT > 0) return false;
      const fireVolley = enemy.swampVolleyQueued || enemy.swampVolleyT <= 0;
      const marked = !fireVolley && enemy.swampMarkT <= 0 ? chooseHero(run, hero => hero.id !== "warrior") : null;
      if (!fireVolley && !marked) return false;
      const spell = fireVolley ? volley : mark;
      const aimed = marked || target;
      attack = enemy.attack = { swampMove: fireVolley ? "swampVolley" : "swampMark",
        windup: spell.windup, recovery: spell.recovery, t: 0, hit: false, lockedTarget: marked,
        targetX: aimed.x, targetY: torsoY(aimed) };
      enemy.facing = Math.sign(aimed.x - enemy.x) || enemy.facing;
      if (fireVolley) {
        attack.volleyAdds = swampVolleyAdds(run, enemy);
        updateSwampVolley(run, attack, volley, attack.volleyAdds);
        enemy.swampVolleyQueued = false;
        if (enemy.def.swamp) enemy.swampVolleyT = spell.cooldown;
      } else enemy.swampMarkT = spell.cooldown;
      soundCue(run, "castLight", enemy.x);
      return true;
    }
    if (!attack.swampMove) return false;
    const fireVolley = attack.swampMove === "swampVolley";
    attack.t += dt;
    if (!attack.hit) {
      const spared = fireVolley ? updateSwampVolley(run, attack, volley, swampVolleyAdds(run, enemy)) : null;
      if (!fireVolley) {
        attack.targetX = attack.lockedTarget.x;
        attack.targetY = torsoY(attack.lockedTarget);
      }
      if (attack.t + 1e-9 >= attack.windup) {
        attack.hit = true;
        enemy.atkT = enemy.interval;
        if (fireVolley) {
          const damage = volley.damage * enemy.multiplier * (1 + attack.volleyBonus);
          if (spared) run.fx.push({ type: "swampVolleyShielded", unit: spared, caster: enemy });
          for (const hero of attack.volleyTargets) queueAttack(run, enemy, hero, "swampVolley", damage, { flight: volley.flight, arc: 22 });
          enemy.swampCastT = volley.flight + castGap;
        } else if (attack.lockedTarget.alive) {
          const hero = attack.lockedTarget;
          grantStatus(run, hero, "swampMark", enemy.kind);
          const status = hero.effects.get("swampMark");
          status.caster = enemy;
          enemy.swampCastT = status.duration + mark.flight + castGap;
        }
      }
    }
    if (attack.t + 1e-9 >= attack.windup + attack.recovery) enemy.attack = null;
    return true;
  }

  function tickSwampMark(run, hero, dt) {
    const mark = hero.effects.get("swampMark");
    if (!mark) return;
    mark.left -= dt;
    if (mark.left > 1e-9 && hero.alive && mark.caster?.alive) return;
    hero.effects.delete("swampMark");
    const enemy = mark.caster;
    if (!hero.alive || !enemy?.alive) return;
    const spell = enemy.def.swamp.mark;
    queueAttack(run, enemy, hero, "swampMark", spell.damage * enemy.multiplier, { flight: spell.flight, arc: 14 });
  }

  function releaseAncientCast(run, caster, attack) {
    const { ancientMove, direction, lockedTarget: unit, originX: x } = attack;
    if (ancientMove === "dryadVines") {
      const damage = attackDamage(caster, caster.dmg * caster.def.vines.damageMul);
      for (const id of run.heroOrder) {
        const hero = run.heroes[id];
        if (!hero.alive) continue;
        hitHero(run, hero, damage, caster, ancientMove);
        if (hero.alive) {
          interruptHero(run, hero, ancientMove, undefined, caster.kind);
          run.fx.push({ type: "status", unit: hero, id: ancientMove });
        }
      }
      return;
    }
    if (ancientMove === "sentinelDischarge") {
      const { radius, damageMul } = caster.def.discharge;
      const damage = attackDamage(caster, caster.dmg * damageMul);
      run.fx.push({ type: ancientMove, caster, x, radius });
      for (const id of run.heroOrder) {
        const hero = run.heroes[id];
        if (hero.alive && Math.abs(hero.x - x) <= radius) hitHero(run, hero, damage, caster, ancientMove);
      }
      return;
    }
    if (ancientMove === "sentinelBreath") {
      const { range, damageMul } = caster.def.breath;
      const damage = attackDamage(caster, caster.dmg * damageMul);
      run.fx.push({ type: ancientMove, caster, x, direction, range });
      soundCue(run, "furnaceWave", x);
      for (const id of run.heroOrder) {
        const hero = run.heroes[id];
        const gap = (hero.x - x) * direction;
        if (hero.alive && gap >= 0 && gap <= range) hitHero(run, hero, damage, caster, ancientMove);
      }
      return;
    }
    if (!targetable(unit)) return;
    let amount;
    if (ancientMove === "sealEmpower") {
      if (unit.effects.has("sealEmpower")) return;
      grantStatus(run, unit, "sealEmpower", caster.kind);
    } else {
      amount = restoreHealth(run, unit, unit.maxHp * caster.def.support.healFraction);
      if (!amount) return;
      unit.repairs = (unit.repairs ?? 0) + 1;
    }
    run.fx.push({ type: ancientMove, caster, unit, x: unit.x, y: torsoY(unit), amount });
  }

  function tickAncientCast(run, enemy, target, dt) {
    const { vines, breath, support } = enemy.def;
    enemy.ancientT -= dt;
    const attack = enemy.attack;
    if (!attack) {
      if (enemy.bypass) return false;
      let spell, move;
      let aimed = target;
      if (vines && enemy.ancientT <= 1e-9) {
        spell = vines;
        move = "dryadVines";
      } else if (breath && enemy.ancientT <= 1e-9 && Math.abs(enemy.x - target.x) <= breath.range) {
        spell = breath;
        move = "sentinelBreath";
      } else if (support && !tauntTarget(run, enemy)) {
        spell = support;
        const canSupport = (unit, ability) => unit.kind === "bronzeSentinel" && !run.enemies.some(ally =>
          ally.alive && ally.attack?.ancientMove === ability && !ally.attack.hit && ally.attack.lockedTarget === unit);
        move = "sealHeal";
        aimed = run.sealHealT <= 1e-9 ? nearestEnemy(run, enemy.x, unit =>
          (unit.repairs ?? 0) < support.maxRepairs &&
          unit.hp <= unit.maxHp * support.healAt && canSupport(unit, "sealHeal")) : null;
        if (!aimed && enemy.ancientT <= 1e-9) {
          move = "sealEmpower";
          aimed = nearestEnemy(run, enemy.x, unit => !unit.effects.has("sealEmpower") && canSupport(unit, "sealEmpower"));
        }
        if (!aimed) return false;
      } else return false;

      const direction = Math.sign(aimed.x - enemy.x) || enemy.facing;
      enemy.facing = direction;
      enemy.walking = false;
      if (move === "sealHeal") run.sealHealT = support.healCooldown;
      else enemy.ancientT = spell.cooldown;
      enemy.attack = { ancientMove: move, windup: spell.windup, recovery: spell.recovery, t: 0, hit: false,
        targetX: aimed.x, targetY: torsoY(aimed), direction, originX: enemy.x, lockedTarget: aimed };
      soundCue(run, move === "sentinelBreath" ? "castFire" : "castLight", enemy.x);
      return true;
    }
    if (!attack.ancientMove) return false;
    attack.t += dt;
    if (support && !attack.hit) {
      if (!targetable(attack.lockedTarget)) {
        enemy.attack = null;
        return false;
      }
      attack.targetX = attack.lockedTarget.x;
      attack.targetY = torsoY(attack.lockedTarget);
    }
    if (!attack.hit && attack.t + 1e-9 >= attack.windup) {
      attack.hit = true;
      if (!support) enemy.atkT = enemy.interval;
      releaseAncientCast(run, enemy, attack);
    }
    if (attack.t + 1e-9 >= attack.windup + attack.recovery) enemy.attack = null;
    return true;
  }

  function enterIceFrenzy(run, enemy) {
    enemy.iceElemental.phase = "frenzy";
    enemy.interval = enemy.atkT = iceFrenzy(enemy).interval;
    enemy.attack = null;
    run.fx.push({ type: "armorShatter", unit: enemy });
  }

  function startFrostCast(run, enemy, target, id, spec) {
    const direction = Math.sign(target.x - enemy.x) || enemy.facing;
    const width = C().canvas.w;
    enemy.facing = direction;
    enemy.walking = false;
    const attack = { frostMove: id, windup: spec.windup, recovery: spec.recovery, t: 0, hit: false,
      direction, originX: enemy.x, targetX: target.x, targetY: torsoY(target), lockedTarget: target };
    if (id === "packCall") {
      enemy.packCallUsed = true;
      const gap = 66 * (spec.minions.length - 1);
      const min = 42 + (direction > 0 ? gap : 0);
      const max = width - 42 - (direction < 0 ? gap : 0);
      const first = Math.min(max, Math.max(min, enemy.x - direction * 58));
      attack.spawnPoints = spec.minions.map((_, i) => first - direction * i * 66);
    } else if (id === "yetiSlam") {
      attack.originX = Math.min(width, Math.max(0, enemy.x + direction * enemy.h * 0.29));
      attack.reach = spec.range ?? width;
    } else if (id === "iceVortex") {
      if (iceFrenzy(enemy)) attack.windup *= 0.5;
      const gap = direction < 0 ? enemy.x : width - enemy.x;
      attack.reach = Math.min(gap, spec.speed * (spec.seconds ?? Infinity));
    } else if (id === "iceBreath") {
      attack.originX = enemy.x + direction * enemy.h * 0.29;
      attack.targetY = -enemy.h * 0.76;
      attack.reach = spec.reach;
      attack.expand = spec.expand;
      attack.active = spec.active;
      attack.hitHeroes = new Set();
    }
    if (spec.cooldown) enemy.frostCooldowns[id] = spec.cooldown;
    enemy.attack = attack;
    soundCue(run, id === "yetiSlam" ? "swing" : id === "packCall" || id === "yetiRoar" ? "castLight" : "frost", enemy.x);
  }

  function releaseFrostCast(run, enemy, attack, spec) {
    const { frostMove, originX, direction } = attack;
    if (frostMove === "packCall") {
      const minions = spec.minions.map((kind, i) => {
        const unit = createEnemy(kind, attack.spawnPoints[i], enemy.multiplier, i);
        unit.facing = direction;
        unit.flanking = direction > 0;
        unit.summonedBy = enemy.uid;
        unit.appearT = 0.4;
        return unit;
      });
      run.enemies.push(...minions);
      run.fx.push({ type: "summon", kind: frostMove, minions, caster: enemy });
    } else if (frostMove === "yetiRoar") {
      for (const id of run.heroOrder) {
        const hero = run.heroes[id];
        if (hero.alive) interruptHero(run, hero, "stunned", spec.stun, enemy.kind);
      }
      run.fx.push({ type: "yetiRoar", unit: enemy });
    } else if (frostMove === "yetiSlam") {
      const hit = new Set();
      const damage = attackDamage(enemy, enemy.dmg * spec.dmgMul);
      for (const side of [-1, 1]) {
        const range = Math.min(attack.reach, side < 0 ? originX : C().canvas.w - originX);
        run.groundWaves.push({ kind: frostMove, caster: enemy, damage, origin: originX, range,
          speed: spec.speed, distance: 0, direction: side, stun: spec.stun, contactReach: spec.contactReach, hit });
      }
      run.fx.push({ type: "yetiSlam", unit: enemy, x: originX, y: 0 });
    } else if (frostMove === "iceVortex") {
      run.tornadoes.push({ kind: frostMove, caster: enemy, origin: originX, x: originX, direction,
        speed: spec.speed, radius: spec.radius, seconds: spec.seconds, elapsed: 0,
        damage: attackDamage(enemy, enemy.dmg * spec.dmgMul), hit: new Set() });
      soundCue(run, "tornado", originX);
    } else if (frostMove === "iceBreath") soundCue(run, "furnaceWave", originX);
  }

  function tickFrostCast(run, enemy, target, dt) {
    const { frostMoves, frostCooldowns } = enemy;
    for (const id of Object.keys(frostCooldowns)) {
      if (id !== "iceBreath" || iceFrenzy(enemy)) frostCooldowns[id] -= dt;
    }
    const attack = enemy.attack;
    if (!attack) {
      if (enemy.bypass) return false;
      const id = Object.keys(frostMoves).find(move => move === "packCall"
        ? !enemy.packCallUsed && enemy.hp <= enemy.maxHp * frostMoves.packCall.at
        : frostCooldowns[move] <= 1e-9 && (move !== "iceBreath" || iceFrenzy(enemy)));
      if (!id) return false;
      startFrostCast(run, enemy, target, id, frostMoves[id]);
      return true;
    }
    const spec = frostMoves[attack.frostMove];
    if (!spec) return false;

    const previousT = attack.t;
    attack.t += dt;
    if (!attack.hit && attack.t + 1e-9 >= attack.windup) {
      attack.hit = true;
      enemy.atkT = enemy.interval;
      releaseFrostCast(run, enemy, attack, spec);
    }
    if (attack.frostMove === "iceBreath" && attack.hit && previousT < attack.windup + attack.active - 1e-9) {
      const damage = attackDamage(enemy, enemy.dmg * spec.damageMul);
      const reach = expandingBreathReach(attack.t - attack.windup, attack.reach, attack.expand, attack.active);
      for (const hero of breathTargets(run, attack, attack.originX, attack.direction, reach)) {
        hitHero(run, hero, damage, enemy, "iceBreath");
        applyFrostEffects(run, hero, enemy, spec);
      }
    }
    if (attack.t + 1e-9 >= attack.windup + attack.recovery) enemy.attack = null;
    return true;
  }

  function enemyAttack(run, e, target, dt, justStopped) {
    const attackDt = dt * effectMultiplier(e, "attackSpeedMultiplier");
    e.atkT -= attackDt;
    const { buff, howl, smash, freeze, guard, stunStrike, bleed, tornado } = e.def;
    const frenzy = iceFrenzy(e);
    const basicAttack = frenzy?.attack ?? e.def.attack;
    if (buff) e.buffT -= dt;
    if (smash?.field) e.smashT -= dt;
    if (howl) e.howlT -= dt;
    if (freeze) e.freezeT -= dt;
    if (guard) e.guardT -= dt;
    if (stunStrike) e.stunStrikeT -= dt;
    if (tornado) e.tornadoT -= dt;
    if (e.def.sleep) e.sleepT -= dt;
    if (e.walking) {
      e.attack = null;
      return;
    }
    if (e.attack?.hit) {
      e.attack.t += attackDt;
      if (e.attack.t >= e.attack.windup + e.attack.recovery) e.attack = null;
      return;
    }
    const provoked = tauntTarget(run, e);
    const turnsToAim = e.def.city || e.def.vines || e.def.support || basicAttack?.frostMove;
    if (!e.attack) {
      const heavy = !!smash && e.smashT <= (smash.field ? 0 : e.interval);
      const buffing = !!buff && e.buffT <= 0 && buffAllies(run, buff).length > 0;
      const howling = !!howl && e.howlT <= 0;
      const freezing = !!freeze && e.freezeT <= 0;
      const guarding = !!guard && e.guardT <= 0 && (e.guardsRaised ?? 0) < (guard.maxCasts ?? Infinity);
      const stunning = !!stunStrike && e.stunStrikeT <= 0 && !e.furnaceCast;
      const castingTornado = !!tornado && !buffing && e.tornadoT <= 0;
      const move = howling ? howl : freezing ? freeze : buffing ? buff : heavy ? smash
        : guarding ? guard : stunning ? stunStrike : castingTornado ? tornado : basicAttack;
      // Старая конфигурация из кэша может не содержать параметров анимации.
      const windup = move?.windup ?? (e.def.ranged ? 0.55 : 0.42);
      const recovery = move?.recovery ?? 0.33;
      if (e.atkT > windup) return;
      // Первый удар в ближнем бою получает полный замах после подхода.
      if (justStopped || (heavy && smash.field)) e.atkT = windup;
      let lockedTarget = null;
      if ((freezing || stunning) && !provoked) lockedTarget = chooseHero(run, () => true);
      else if (!provoked && (move?.aimRear || move?.aimRearChance && Math.random() < move.aimRearChance)) {
        lockedTarget = isSummonedWhelp(e) ? target : chooseHero(run, hero => hero.id !== "warrior") ?? target;
      }
      if (turnsToAim) e.facing = Math.sign((lockedTarget ?? target).x - e.x) || e.facing;
      e.attack = { windup, recovery, heavy, buffing, howling, freezing, guarding, stunning, lockedTarget,
        tornado: castingTornado, frostMove: move?.frostMove,
        beam: !!move?.beam, projectile: move?.projectile,
        impact: move?.impact, wave: move?.wave, party: move?.party,
        groundX: heavy ? Math.min(C().canvas.w, Math.max(0,
          e.x + (smash.field ? e.facing : -1) * e.h * smash.contactOffset)) : null, hit: false, t: 0 };
      if (castingTornado || move?.projectile === "cityFireball" || buffing && buff.id === "bloodlust") soundCue(run, "castFire", e.x);
      else if (freezing || move?.frostMove || (buffing && buff.id !== "orcWarCry")) soundCue(run, "castLight", e.x);
      else if (guarding && guard.armor) soundCue(run, "guard", e.x);
      else if (heavy || stunning || !e.def.ranged && !buffing && !howling && !guarding) soundCue(run, "swing", e.x);
    }
    const attack = e.attack;
    if (provoked && !(attack.heavy || attack.buffing || attack.howling || attack.guarding || attack.party)) {
      attack.lockedTarget = provoked;
      attack.provoked = true;
    }
    const aimed = attack.lockedTarget ?? target;
    if (turnsToAim && e.def.ranged && !attack.buffing) {
      e.facing = Math.sign(aimed.x - e.x) || e.facing;
    }
    attack.targetX = aimed.x;
    attack.targetY = torsoY(aimed);
    if (attack.frostMove === "frostBolt") {
      attack.originX = e.x;
      attack.direction = e.facing;
    }
    attack.t = attack.windup - Math.max(0, e.atkT);
    if (e.atkT > 0) return;

    attack.hit = true;
    e.atkT = e.interval;
    if (attack.howling) {
      e.howlT = howl.cooldown;
      e.atkT = howl.nextAttackDelay ?? e.interval;
      howlAtParty(run, e);
      return;
    }
    if (attack.freezing) {
      e.freezeT = freeze.cooldown;
      if (aimed.alive) queueAttack(run, e, aimed, "frost", 0, { flight: freeze.flight, arc: 44 });
      return;
    }
    if (attack.buffing) {
      e.buffT = buff.cooldown;
      for (const unit of buffAllies(run, buff)) grantStatus(run, unit, buff.id);
      return;
    }
    if (attack.tornado) {
      e.tornadoT = tornado.cooldown;
      launchCityTornado(run, e, aimed, tornado);
      return;
    }
    if (attack.guarding) {
      e.guardT = guard.cooldown;
      if (guard.armor) {
        e.guardsRaised = (e.guardsRaised ?? 0) + 1;
        e.armor = e.maxArmor;
        e.attack = null;
      } else grantStatus(run, e, guard.status);
      return;
    }
    if (attack.stunning) {
      e.stunStrikeT = stunStrike.cooldown;
      if (aimed.alive) {
        meleeImpact(run, e, aimed, attack.impact);
        hitHero(run, aimed, attackDamage(e, e.dmg), e, "stunStrike");
        if (aimed.alive) interruptHero(run, aimed, "stunned", stunStrike.stun);
      }
      return;
    }
    if (attack.heavy) {
      e.smashT = smash.everySec;
      const origin = attack.groundX;
      // Обе стороны волны одного удара используют общий набор уже задетых героев.
      const hit = new Set();
      const damage = attackDamage(e, e.dmg * smash.dmgMul);
      for (const direction of smash.field ? [-1, 1] : [-1]) {
        const range = direction < 0 ? origin : C().canvas.w - origin;
        run.groundWaves.push({ kind: "smash", field: smash.field, caster: e, damage, origin, range,
          speed: smash.speed, distance: 0, direction, stun: smash.stun, contactReach: smash.contactReach, hit });
      }
      run.fx.push({ type: "groundSmash", x: origin });
      return;
    }
    if (smash && !smash.field) e.smashT -= e.interval;
    const dmg = e.dmg * (frenzy?.damageMul ?? 1);
    if (e.def.ranged && !attack.beam) {
      if (attack.frostMove === "frostBolt") {
        const { flight, arc } = e.def.attack;
        if (aimed.alive) queueAttack(run, e, aimed, "frostBolt", dmg, { flight, arc });
      } else if (attack.projectile === "firebolt") {
        if (aimed.alive) queueAttack(run, e, aimed, "firebolt", dmg, { flight: 0.42, arc: 11 });
      } else if (attack.projectile === "cityFireball") {
        const { flight, arc, burnChance } = e.def.attack;
        if (aimed.alive) queueAttack(run, e, aimed, "cityFireball", dmg, { flight, arc, burnChance });
      } else if (attack.projectile === "necroticOrb") {
        queueAttack(run, e, aimed, "necroticOrb", dmg, { flight: 0.40, arc: 8 });
      } else if (attack.projectile === "dryadSpore" || attack.projectile === "sealBeam") {
        const { flight, arc } = e.def.attack;
        if (aimed.alive) queueAttack(run, e, aimed, attack.projectile, dmg, { flight, arc });
      } else {
        queueAttack(run, e, aimed, "enemyArrow", dmg, { flight: 0.28, arc: 18, offsetX: 18 });
      }
    } else if (attack.beam) {
      run.fx.push({ type: "necroticBeam", caster: e, x: attack.targetX, y: attack.targetY });
      hitHero(run, aimed, attackDamage(e, dmg), e, "necroticBeam");
    } else {
      const targets = attack.party
        ? run.heroOrder.map(id => run.heroes[id]).filter(h => h.alive)
        : [aimed];
      const damage = attackDamage(e, dmg);
      const ability = e.kind === "orc-axe" ? "axe"
        : e.kind === "krag" || e.kind === "drakonid-warrior" ? "hammer"
        : smash?.field ? "melee" : attack.impact ?? "melee";
      for (const hero of targets) {
        meleeImpact(run, e, hero, attack.impact || "enemy");
        const dealt = hitHero(run, hero, damage, e, ability);
        if (dealt > 0 && (e.def.drain || e.def.lifeSteal || e.def.sleep)) applyEnemyMeleeEffects(run, e, hero, dealt);
        if (hero.alive && bleed && Math.random() < bleed.chance) grantStatus(run, hero, bleed.status, e.kind);
        if (hero.alive && basicAttack?.stunChance && Math.random() < basicAttack.stunChance) {
          interruptHero(run, hero, "stunned", basicAttack.stun, e.kind);
        }
      }
      if (attack.wave && !run.over) {
        run.groundWaves.push({ ...attack.wave, kind: "claw", caster: e, damage, origin: aimed.x, distance: 0,
          direction: Math.sign(aimed.x - e.x) || e.facing, hit: new Set([aimed.id]) });
      }
    }
  }

  // --- Тик ---
  function tick(run, dt) {
    if (run.over) return;
    if (run.lichEscaping) { tickEscape(run, run.lichEscaping, dt); return; }
    const cfg = C();
    run.sealHealT = Math.max(0, run.sealHealT - dt);
    for (const [id, left] of run.skillCooldowns) {
      if (left <= dt + 1e-9) run.skillCooldowns.delete(id);
      else run.skillCooldowns.set(id, left - dt);
    }
    for (const enemy of run.enemies) {
      if (enemy.amuletWindow > 0) tickAmuletWindow(run, enemy, dt);
      if (enemy.rift) tickRiftStone(run, enemy, dt);
      tickRegeneration(run, enemy, dt);
      tickStatuses(enemy, dt);
      tickEscape(run, enemy, dt);
      if (enemy.deathBurst) tickDeathBurst(run, enemy, dt);
      if (enemy.alive && enemy.def.plagueAura && !run.over) tickPlagueAura(run, enemy, dt);
    }
    if (run.over) return;
    for (const id of run.heroOrder) {
      const hero = run.heroes[id], pose = hero.attackPose;
      tickHeroDamage(run, hero, dt);
      tickStatuses(hero, dt);
      if (!pose) continue;
      pose.t += dt;
      if (hero.alive && pose.spell && !pose.released && pose.t + 1e-9 >= C().skills[pose.spell].castTime) {
        pose.released = true;
        releasePriestCast(run, hero, pose);
      }
      if (pose.t >= pose.duration) hero.attackPose = null;
    }
    if (run.over) return;
    for (const id of run.heroOrder) tickSwampMark(run, run.heroes[id], dt);
    resolveAttacks(run, dt);
    if (run.over || run.lichEscaping) return;
    advanceSpellProjectiles(run, dt);
    if (run.groundWaves.length) advanceGroundWaves(run, dt);
    if (run.over) return;
    tickFrostPassCold(run, dt);
    if (run.over) return;
    tickFusion(run, dt);
    advanceWarrior(run, dt);
    const battle = inBattle(run);
    const warrior = run.heroes.warrior, priest = run.heroes.priest, ranger = run.heroes.ranger;

    // Ресурсы: реген ТОЛЬКО в бою (спека: между комнатами ничего не восстанавливается)
    if (battle) {
      const R = cfg.resources;
      if (warrior.alive) warrior.rage = Math.min(R.rage.max, warrior.rage + (R.rage.regenPerSec + (run.stats.wRageRegen || 0)) * dt);
      if (ranger.alive) {
        let focusRegen = R.focus.regenPerSec + (run.stats.rFocusRegen || 0);
        if (run.autoSkills.has("multishot")) {
          focusRegen = focusRegen * cfg.skills.multishot.focusRegenMultiplier + (run.stats.multishotHaste || 0);
        }
        ranger.focus = Math.min(R.focus.max, ranger.focus + focusRegen * dt);
      }
      if (priest.alive && priest.manaMax > 0) {
        priest.manaTick += dt;
        const period = Math.max(0.5, cfg.resources.mana.tickSec + run.stats.manaRegen);
        while (priest.manaTick >= period) {
          priest.manaTick -= period;
          priest.mana = Math.min(priest.manaMax, priest.mana + cfg.resources.mana.regenPerTick);
        }
      }
    }
    if (warrior.blockT > 0) warrior.blockT = Math.max(0, warrior.blockT - dt);

    if (battle) {
      // Воин: ближняя атака ближайшего
      if (warrior.alive) {
        warrior.atkT -= dt;
        if (run.autoSkills.has("righteousFury") && warrior.maxHp - warrior.hp >= skillAmount(run, "righteousFury")) {
          useInstant(run, "righteousFury");
        }
        const tgt = warriorAttackTarget(run, warrior);
        if (!controlled(warrior) && !warrior.walking && !warrior.attackPose && warrior.atkT <= 0 &&
            vulnerable(tgt) && !tgt.bypass && !warriorObstructed(run, tgt) && withinSwordRange(run, tgt)) {
          warrior.atkT = warrior.interval;
          const power = run.autoSkills.has("powerStrike") && castTargeted(run, "powerStrike", tgt);
          if (!power && acceptsBasicAttack(tgt)) {
            const windup = startAttackPose(warrior, Math.min(warrior.interval, AUTO_MOTION.warrior), cfg.battle.warriorContact);
            queueAttack(run, warrior, tgt, "sword", warrior.dmg, { windup });
          }
        }
      }
      // Лучник: стрельба по ближайшему к нему
      if (ranger.alive) {
        ranger.atkT -= dt;
        const special = run.autoSkills.has("preciseShot") || run.autoSkills.has("multishot");
        const tgt = rangedTarget(run, ranger.x, acceptsBasicAttack) ?? (special && rangedTarget(run, ranger.x));
        if (!controlled(ranger) && !ranger.attackPose && !rangerSpecialInFlight(run) && ranger.atkT <= 0 && tgt) {
          const precise = run.autoSkills.has("preciseShot") && castTargeted(run, "preciseShot", tgt);
          const multi = !precise && run.autoSkills.has("multishot") && useMultishot(run, tgt);
          if (!precise && !multi && acceptsBasicAttack(tgt)) {
            ranger.facing = Math.sign(tgt.x - ranger.x) || ranger.facing;
            const windup = startAttackPose(ranger, Math.min(ranger.interval, AUTO_MOTION.ranger), C().battle.rangerRelease);
            queueAttack(run, ranger, tgt, "arrow", ranger.dmg, { windup, flight: 0.22, arc: 26, offsetX: -12 });
          }
          ranger.atkT = Math.max(ranger.interval, precise ? SKILL_SWING.preciseShot : 0);
        }
      }
    }
    if (priest.alive) castPriestAuto(run, priest, battle);

    // Тыловые враги разворачиваются к герою, который удерживает их сторону построения.
    for (const e of run.enemies) {
      if (!e.alive) continue;
      if (e.amuletWindow > 0) continue;
      if (e.rift) { tickRiftEnemy(run, e, dt); continue; }
      if (e.silverSentinel) { tickSilverSentinel(run, e, dt); continue; }
      if (e.shieldLowerT > 0) e.shieldLowerT = Math.max(0, e.shieldLowerT - dt);
      if (controlled(e) || e.shieldLowerT > 0) { e.walking = false; continue; }
      if (e.def.dragon) { tickDragon(run, e, dt); continue; }
      if (e.arrivalX !== undefined) {
        walkTo(e, e.arrivalX, e.def.speed * dt);
        if (e.x === e.arrivalX) delete e.arrivalX;
        continue;
      }
      const provoked = tauntTarget(run, e);
      const target = provoked ?? enemyTarget(run, e);
      if (!target) break;
      if (raisedShield(e)) {
        e.facing = Math.sign(target.x - e.x) || e.facing;
        e.walking = false;
        continue;
      }
      if (e.def.furnace) tickFurnace(run, e, dt);
      if (e.appearT > 0) { e.appearT -= dt; continue; }
      if (e.def.swamp) tickSwampTimers(run, e, dt);
      if ((e.def.summon || e.def.raise) && tickRitual(run, e, dt)) continue;
      if (e.def.stationary) { e.walking = false; continue; }
      if (e.def.finalDuel && tickLichCast(run, e, target, dt)) continue;
      if (e.def.bansheeTeleport && tickBansheeCast(run, e, dt)) continue;
      if (e.def.swamp && tickSwampCast(run, e, target, dt)) continue;
      if (e.ancientT !== undefined && tickAncientCast(run, e, target, dt)) continue;
      if (e.frostMoves && tickFrostCast(run, e, target, dt)) continue;
      const followDuringWindup = provoked && !e.def.ranged && !e.attack?.hit && !e.attack?.howling;
      if ((!e.attack || followDuringWindup) && advanceEnemyBypass(run, e, dt)) {
        enemyAttack(run, e, target, dt, false);
        continue;
      }
      const approachesAtRange = e.def.approachToCast || e.def.city || e.def.ranged && e.ancientT !== undefined;
      if (provoked || (e.flanking || e.def.raise || approachesAtRange) && (!approachesAtRange || !e.attack)) {
        e.facing = Math.sign(target.x - e.x) || e.facing;
      }
      const wasWalking = e.walking;
      if (e.def.ranged && (!approachesAtRange || e.attack)) e.walking = false;
      else if (!e.attack?.howling) {
        const gap = (target.x - e.x) * e.facing - (e.def.stopRange ?? 95) - e.lane;
        if (gap > 0) {
          const step = Math.min(gap, enemySpeed(e) * dt);
          e.x += e.facing * step;
          e.walkDistance += step;
          e.walking = true;
        } else e.walking = false;
      }
      enemyAttack(run, e, target, dt, wasWalking && !e.walking);
    }
  }

  // --- Активные действия ---
  function skillAmount(run, id, target) {
    const { heroes, stats } = run;
    const spec = C().skills[id];
    switch (id) {
      case "powerStrike": return spec.dmg + (stats.wStrike || 0);
      case "fireball": return spec.dmg + (stats.fireDmg || 0);
      case "fireTornado": return spec.dmg + (stats.fireTornadoDamage || 0);
      case "bomb": return spec.dmg + (stats.bombDamage || 0);
      case "preciseShot":
        return (spec.dmg + (stats.rPrecision || 0)) * (1 + (target?.boss ? stats.preciseBoss || 0 : 0));
      case "multishot":
        return heroes.ranger.dmg * (spec.arrowDamage + (stats.rFan || 0) * 0.02);
      case "heal":
        return heroes.priest.heal + (target && target.hp / target.maxHp <= 0.35 ? stats.healOverflow || 0 : 0);
      case "massHeal": return spec.heal + (stats.massHealPower || 0);
      case "righteousFury": return heroes.warrior.maxHp * (spec.healFraction + (stats.righteousFuryHeal || 0));
      case "potion": return C().loot.potionHealBase + stats.potionStr;
      default: return null;
    }
  }

  // В подсказке — сила основного эффекта до крита и защиты цели.
  function skillEffect(run, id, target) {
    if (id === "hunterMark") {
      const mark = C().skills.hunterMark;
      return { damageBonus: mark.damageBonus + (run.stats.hunterMarkDamage || 0),
        duration: mark.durSec + (run.stats.hunterMarkDuration || 0) };
    }
    const amount = skillAmount(run, id, target);
    if (amount === null) return null;
    const spec = C().skills[id];
    const damage = spec.dmg !== undefined || id === "multishot";
    return { damage, amount: damage ? attackDamage(run.heroes[spec.owner], amount) : amount };
  }

  function rangerSpecialInFlight(run) {
    return run.attacks.some(shot => !shot.resolved && (shot.kind === "multi" || shot.kind === "precise"));
  }

  function skillStatus(run, skillId) {
    const s = C().skills[skillId], h = run.heroes[s.owner];
    const cost = s.cost === 0 ? 0 : Math.max(1, s.cost - (run.stats[skillId + "Cost"] || 0));
    const left = s.type === "auto" ? Math.max(0, h.atkT) : (run.skillCooldowns.get(skillId) || 0);
    const cooldown = skillId === "heal" ? C().heroes.priest.healCD : s.cooldown;
    const duration = s.type === "auto" ? h.interval : Math.max(1, cooldown - (run.stats[skillId + "Haste"] || 0));
    const frozen = h.effects.has("frozen"), impaled = h.effects.has("riftImpaled");
    const casting = s.owner === "priest" && Boolean(h.attackPose) ||
      run.attacks.some(shot => shot.skillId === skillId && shot.startX === null && !shot.cancelled);
    const volley = skillId === "preciseShot" && rangerSpecialInFlight(run);
    return { cost, left, duration, frozen, stunned: stunned(h), impaled, casting, volley,
      ready: run.equipped.has(skillId) && h.alive && !controlled(h) && !casting && !volley && left === 0 && h[s.res] >= cost &&
        (skillId !== "taunt" || run.enemies.some(canTaunt)) };
  }

  function startSkillCooldown(run, skillId, duration = skillStatus(run, skillId).duration) {
    run.skillCooldowns.set(skillId, duration);
  }

  function spendSkill(run, skillId, hero, resource, { deferCooldown = false } = {}) {
    const state = skillStatus(run, skillId);
    if (!state.ready) return false;
    hero[resource] -= state.cost;
    if (!deferCooldown && C().skills[skillId].type !== "auto") startSkillCooldown(run, skillId, state.duration);
    return true;
  }

  function useTargeted(run, skillId, enemyUid) {
    if (run.over || !inBattle(run)) return false;
    const e = run.enemies.find(x => x.uid === enemyUid && vulnerable(x));
    const s = C().skills[skillId];
    if (!e || s?.type !== "targeted" || (s.manualWhileAuto === false && run.autoSkills.has(skillId))) return false;
    return castTargeted(run, skillId, e);
  }

  function castTargeted(run, skillId, e) {
    const s = C().skills[skillId];
    if (e.kind === "lichAmulet" && !amuletSkills.has(skillId)) return false;
    const h = run.heroes[s.owner];
    if (skillId === "hunterMark") {
      if (!spendSkill(run, skillId, h, s.res)) return false;
      const { damageBonus, duration } = skillEffect(run, skillId);
      applyStatus(e, skillId, duration);
      e.effects.get(skillId).damageTakenMultiplier = 1 + damageBonus;
      return true;
    }
    if (s.owner === "warrior" && !canWarriorTarget(run, e)) return false;
    e = redirectHeroAttack(run, h, e);
    if (s.owner === "warrior" && !canWarriorTarget(run, e)) return false;
    if (!spendSkill(run, skillId, h, s.res, { deferCooldown: true })) return false;
    h.facing = Math.sign(e.x - h.x) || h.facing;
    if (skillId === "fireball") {
      soundCue(run, "castFire", h.x);
      const windup = startAttackPose(h, AUTO_MOTION.priest, s.release);
      queueAttack(run, h, e, "fire", skillAmount(run, skillId),
        { windup, flight: s.flight, offsetX: -12, skillId });
      return true;
    }
    const duration = SKILL_SWING[skillId];
    h.atkT = Math.max(h.atkT, duration);
    if (skillId === "powerStrike") {
      interruptAutoAttack(run, h, "sword");
      const windup = startAttackPose(h, duration, C().battle.warriorContact, skillId);
      // Умение остаётся прицельным на любой дистанции. Вдали видна летящая дуга удара.
      const distant = Math.abs(e.x - h.x) >= meleeRange(e, SWORD_RANGE);
      queueAttack(run, h, e, distant ? "slash" : "powerStrike", skillAmount(run, skillId),
        { windup, flight: distant ? 0.24 : 0, skillId });
    } else { // preciseShot
      interruptAutoAttack(run, h, "arrow");
      const windup = startAttackPose(h, duration, C().battle.rangerRelease, skillId);
      const precise = skillAmount(run, skillId, e);
      queueAttack(run, h, e, "precise", precise, { windup, flight: 0.20, arc: 5, skillId });
    }
    return true;
  }

  function useHeal(run, heroId) {
    const target = run.heroes[heroId];
    const priest = run.heroes.priest;
    const s = C().skills.heal;
    if (run.over || !target?.alive) return false;
    if (target.hp >= target.maxHp) return "full";
    if (!spendSkill(run, "heal", priest, s.res)) return false;
    priest.attackPose = { name: "heal", duration: s.animation, t: 0 };
    const healthFraction = target.hp / target.maxHp;
    restoreHealth(run, target, skillAmount(run, "heal", target), { critical: rollCritical(priest), caster: priest, skill: "heal" });
    applyStatus(target, "healWard", run.stats.healWard);
    if (healthFraction < 0.35 && run.stats.healBarrier > 0) {
      grantStatus(run, target, "healBarrier", priest.id);
      target.effects.get("healBarrier").capacity = run.stats.healBarrier;
    }
    return true;
  }

  function highestPriorityDebuff(hero) {
    let best, priority = 0;
    for (const status of hero.effects.values()) {
      const weight = C().effects[status.id]?.dispelPriority || 0;
      if (weight > priority || (weight && weight === priority && status.left > best.left)) {
        best = status;
        priority = weight;
      }
    }
    return best;
  }

  function dispelTarget(run) {
    let best, bestEffect;
    for (const id of run.heroOrder) {
      const hero = run.heroes[id];
      const effect = hero.alive && highestPriorityDebuff(hero);
      if (!effect) continue;
      const priority = C().effects[effect.id].dispelPriority;
      const bestPriority = bestEffect ? C().effects[bestEffect.id].dispelPriority : 0;
      if (priority > bestPriority || (priority === bestPriority && effect.left > bestEffect.left)) {
        best = hero;
        bestEffect = effect;
      }
    }
    return best;
  }

  const preparingBloodlust = enemy => enemy.def.buff?.id === "bloodlust" && enemy.attack?.buffing && !enemy.attack.hit;
  const preparingReflection = enemy => enemy.def.guard?.status === "swampReflect" && enemy.attack?.guarding && !enemy.attack.hit;

  function canDispelEnemy(enemy) {
    return targetable(enemy) && (preparingBloodlust(enemy) || preparingReflection(enemy) ||
      [...enemy.effects.keys()].some(id => C().effects[id]?.dispelBuff));
  }

  function dispelEffects(run, target, enemy) {
    if (enemy ? !targetable(target) : !target?.alive) return;
    let removed = false;
    if (enemy && (preparingBloodlust(target) || preparingReflection(target))) {
      if (preparingBloodlust(target)) target.buffT = target.def.buff.cooldown;
      else target.guardT = target.def.guard.cooldown;
      target.attack = null;
      target.atkT = target.interval;
      run.fx.push({ type: "castInterrupted", unit: target });
      removed = true;
    }
    for (const id of target.effects.keys()) {
      const effect = C().effects[id];
      if (!(enemy ? effect?.dispelBuff : effect?.dispelPriority)) continue;
      if (id === "riftStone") endStone(target);
      else if (id === "frozen") thawHero(run, target);
      else target.effects.delete(id);
      removed = true;
    }
    if (removed) run.fx.push({ type: "dispel", unit: target });
  }

  function beginPriestCast(run, skillId, target) {
    const priest = run.heroes.priest;
    if (run.over || !spendSkill(run, skillId, priest, "mana", { deferCooldown: true })) return false;
    const spec = C().skills[skillId];
    const name = skillId === "fireTornado" ? "attack" : "heal";
    if (skillId === "fireTornado") priest.facing = castDirection(priest, target);
    priest.attackPose = { name, duration: spec.castTime + spec.recovery, t: 0, spell: skillId, target };
    soundCue(run, skillId === "fireTornado" ? "castFire" : "castLight", priest.x);
    return true;
  }

  function releasePriestCast(run, priest, pose) {
    startSkillCooldown(run, pose.spell);
    if (pose.spell === "dispel") {
      const enemy = typeof pose.target === "number";
      const target = enemy ? run.enemies.find(unit => unit.uid === pose.target) : run.heroes[pose.target];
      dispelEffects(run, target, enemy);
    } else if (pose.spell === "massHeal") {
      for (const hero of Object.values(run.heroes)) {
        if (!hero.alive) continue;
        restoreHealth(run, hero, skillAmount(run, pose.spell), {
          critical: rollCritical(priest), massHeal: true, caster: priest, skill: pose.spell
        });
        run.fx.push({ type: "massHeal", unit: hero });
      }
    } else {
      const damage = attackDamage(priest, skillAmount(run, pose.spell));
      run.tornadoes.push({ caster: priest, origin: priest.x, x: priest.x, direction: priest.facing,
        speed: C().skills[pose.spell].speed, damage, hit: new Set() });
      soundCue(run, "tornado", priest.x);
    }
  }

  function useDispel(run, id) {
    if (typeof id === "number") {
      if (run.over || !canDispelEnemy(run.enemies.find(enemy => enemy.uid === id))) return false;
      return beginPriestCast(run, "dispel", id);
    }
    const target = run.heroes[id];
    if (run.over || !target?.alive) return false;
    if (!highestPriorityDebuff(target)) return "clean";
    return beginPriestCast(run, "dispel", id);
  }

  function bombCharges(run, id) {
    return run[bombChargeKey(id)];
  }

  function canThrowBomb(run, id = "bomb") {
    const ranger = run.heroes.ranger;
    return bombCharges(run, id) > 0 && ranger.alive && !controlled(ranger);
  }

  function bombRadius(run, id = "bomb") {
    return C().skills[id].radius + (run.stats[id + "Radius"] || 0);
  }

  function castDirection(caster, targetX) {
    return Math.sign(targetX - caster.x) || caster.facing;
  }

  function useGround(run, skillId, x) {
    if (run.over || !inBattle(run) || !Number.isFinite(x) || x < 0 || x > C().canvas.w) return false;
    const spec = C().skills[skillId];
    if (spec?.type !== "ground" || !spec.stock || !canThrowBomb(run, skillId)) return false;
    const ranger = run.heroes.ranger;
    if (skillId === "bomb") x = activeShield(run, ranger.x)?.x ?? x;
    run[bombChargeKey(skillId)]--;
    const direction = castDirection(ranger, x);
    // Бросок не должен разворачивать лучника посреди выстрела.
    if (!ranger.attackPose) {
      ranger.facing = direction;
      startAttackPose(ranger, 0.38, 0, "bomb");
    }
    soundCue(run, "bombThrow", ranger.x);
    const damage = spec.dmg ? attackDamage(ranger, skillAmount(run, skillId)) : 0;
    run.bombThrows.push({ id: skillId, caster: ranger, origin: ranger.x + direction * 30, y: torsoY(ranger), x, t: 0,
      flight: spec.flight, radius: bombRadius(run, skillId), damage, stun: (spec.stun || 0) + (run.stats.noiseBombStun || 0) });
    return true;
  }

  function useInstant(run, skillId) {
    if (run.over) return false;
    if (skillId === "massHeal") {
      if (!Object.values(run.heroes).some(hero => hero.alive && hero.hp < hero.maxHp)) return "full";
      return beginPriestCast(run, skillId);
    }
    if (!inBattle(run)) return false;
    if (skillId === "fireTornado") {
      const { target } = priestFireTarget(run, run.heroes.priest.x);
      return Boolean(target) && beginPriestCast(run, skillId, target.x);
    }
    const s = C().skills[skillId];
    if (s?.type !== "instant") return false;
    const h = run.heroes[s.owner];
    if (skillId === "righteousFury" && h.hp >= h.maxHp) return "full";
    if (skillId === "sacrifice" && !run.heroOrder.some(id => id !== h.id && run.heroes[id].alive)) return false;
    if (!spendSkill(run, skillId, h, s.res)) return false;
    if (skillId === "taunt") {
      for (const enemy of run.enemies) if (canTaunt(enemy)) enemy.taunted = true;
      run.fx.push({ type: "taunt", unit: h });
      return true;
    }
    if (skillId === "righteousFury") {
      restoreHealth(run, h, skillAmount(run, skillId), { caster: h, skill: skillId });
      run.fx.push({ type: "righteousFury", unit: h });
      return true;
    }
    if (skillId === "sacrifice") {
      applyStatus(h, skillId, s.durSec + (run.stats.sacrificeDuration || 0));
      run.fx.push({ type: "status", unit: h, id: skillId });
      return true;
    }
    h.blockT = s.durSec + run.stats.blockDur;
    h.blockDuration = h.blockT;
    soundCue(run, "guard", h.x);
    restoreHealth(run, h, run.stats.blockHeal || 0, { caster: h, skill: skillId });
    return true;
  }

  function useMultishot(run, first) {
    const id = "multishot", s = C().skills[id], ranger = run.heroes.ranger;
    if (!spendSkill(run, id, ranger, s.res)) return false;
    const others = run.enemies.filter(enemy => !raisedShield(first) && vulnerable(enemy) &&
      enemy !== first && !reflectsDamage(enemy))
      .sort((a, b) => Math.abs(a.x - ranger.x) - Math.abs(b.x - ranger.x));
    const targets = [first, ...others].slice(0, s.targets);
    ranger.facing = Math.sign(first.x - ranger.x) || ranger.facing;
    const windup = startAttackPose(ranger, Math.min(ranger.interval, SKILL_SWING.multishot), C().battle.rangerRelease, id);
    const damage = skillAmount(run, id);
    for (let i = 0; i < s.targets; i++) {
      const targetIndex = i % targets.length, lane = i === 1 ? -1 : i === 2 ? 1 : 0;
      const repeats = targetIndex + targets.length < s.targets;
      const bonus = repeats ? (run.stats.rExtraArrow || 0) * 0.03 : 0;
      queueAttack(run, ranger, targets[targetIndex], "multi", damage + ranger.dmg * bonus, {
        windup, flight: 0.28, arc: 27 + lane * 15, offsetY: repeats ? lane * 10 : 0
      });
    }
    return true;
  }

  function setAuto(run, id, enabled) {
    if (!C().skills[id]?.auto || !run.equipped.has(id) || run.over) return;
    if (enabled) run.autoSkills.add(id);
    else run.autoSkills.delete(id);
  }

  // Зелье; запрет при полном HP → "full"
  function usePotion(run, heroId, { fromFloor = false } = {}) {
    const h = run.heroes[heroId];
    if (run.over || !h?.alive || (!fromFloor && run.potionsLeft <= 0)) return false;
    if (h.hp >= h.maxHp) return "full";
    if (!fromFloor) run.potionsLeft--;
    restoreHealth(run, h, skillAmount(run, "potion"), { potion: true });
    const splash = run.stats.potionSquadHeal || 0;
    if (splash > 0) for (const hero of Object.values(run.heroes)) {
      if (hero !== h && hero.alive) restoreHealth(run, hero, splash, { potion: true });
    }
    return true;
  }

  return { createRun, spawnRoom, tick, useTargeted, useInstant, useHeal, useDispel, useGround, canThrowBomb, bombRadius, bombCharges, setAuto,
           specialAttackKey, targetable, canDispelEnemy, spikeElevation, bypassFloorOffset, airLift, amuletCenter, cityReleasePoint, redirectHeroAttack,
           usePotion, inBattle, frontHero, nearestEnemy, canWarriorTarget, skillStatus, skillEffect, activeStatuses, applyStatus, hasHeroDamageEffect };
})();
