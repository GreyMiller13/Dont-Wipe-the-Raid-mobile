// DWR :: skill-tree-data.js — данные дерева навыков и зависимости между узлами.
"use strict";
window.DWR = window.DWR || {};

(function () {
// Для коротких серий цена растёт быстрее. Отдельные множители используются для дорогих специализаций.
const growthByRanks = { 1: 1, 2: 2.26, 3: 1.84, 4: 1.64, 5: 1.44, 10: 1.23 };
const upgradeNode = (id, name, desc, price, max, effect, parent = null, requiresLevel = 1) => {
  const [base, mul] = Array.isArray(price) ? price : [price, growthByRanks[max]];
  return { id, name, desc, base, mul, max, effect, parent, requiresLevel };
};
const upgradeStat = (stat, add) => ({ stat, add });
const masteryNode = (id, name, desc, price, effect, parent, requiredRank) =>
  ({ ...upgradeNode(id, name, desc, price, 3, effect, parent, requiredRank), tier: 2 });
const activeNode = (id, name, desc, parent = null, requiresLevel = 1) =>
  upgradeNode(id, name, desc, 0, 1, { unlockSkill: id, unlockAt: 1 }, parent, requiresLevel);
const costReduction = (id, name, desc, add, parent, max = 2) => ({
  ...upgradeNode(id, name, desc, 500, max, upgradeStat(id, add), parent),
  prices: [500, 1500, 3000].slice(0, max)
});

// Внутри ветки parent задаёт связь, requiresLevel — порог покупки дочернего узла.
DWR.SKILL_TREES = {
  warrior: { name: "Воин", branches: [
    { id: "sword", name: "Меч и темп", nodes: [
      upgradeNode("wDmg", "Урон меча", "+2 к урону автоатаки воина за ранг.", 16, 10, upgradeStat("wDmg", 2)),
      masteryNode("wDmgMastery", "Кованая сталь", "+4 к урону автоатаки воина за ранг.", 800, upgradeStat("wDmg", 4), "wDmg", 10),
      upgradeNode("wTempo", "Темп боя", "−6% от базового интервала между автоатаками воина за ранг.", 80, 5, upgradeStat("wTempo", 0.06), "wDmg", 3),
      upgradeNode("wCrit", "Слабое место", "Шанс крита меча и «Мощного удара» растёт с 5% до 20% (+3 п. п. за ранг). Крит наносит 150% урона.", 85, 5, upgradeStat("wCrit", 0.03), "wDmg", 2),
      upgradeNode("wStride", "Решительный шаг", "+20 ед./с к скорости сближения воина с врагом за ранг.", 55, 3, upgradeStat("wStride", 20))
    ] },
    { id: "strike", name: "Мощный удар", nodes: [
      activeNode("powerStrike", "Мощный удар", "Наносит выбранному врагу 40 урона. Для ручного удара выключите авто.\n50 ярости · перезарядка 6,5 с · вручную / авто"),
      upgradeNode("wStrike", "Рассекающий удар", "+8 к урону «Мощного удара» за ранг.", 75, 3, upgradeStat("wStrike", 8), "powerStrike"),
      upgradeNode("powerStrikeHaste", "Быстрый замах", "−0,8 с к перезарядке «Мощного удара» за ранг.", 65, 4, upgradeStat("powerStrikeHaste", 0.8), "powerStrike"),
      costReduction("powerStrikeCost", "Отточенный удар", "−4 ярости к стоимости «Мощного удара» за ранг.", 4, "powerStrike", 3),
      upgradeNode("powerStrikeRefund", "Решающий удар", "Убийство «Мощным ударом» возвращает по 7 ярости за ранг.", 90, 3, upgradeStat("powerStrikeRefund", 7), "wStrike", 2)
    ] },
    { id: "guard", name: "Глухая оборона", subgroups: {
      block: "Блок",
      sacrifice: "Защита союзников",
      righteousFury: "Самолечение"
    }, nodes: [
      activeNode("block", "Глухая оборона", "Снижает прямой урон по воину на 75% на 3 с.\n40 ярости · перезарядка 9 с · вручную"),
      upgradeNode("blockDur", "Стойкость блока", "+1 с к длительности «Глухой обороны» за ранг.", 70, 3, upgradeStat("blockDur", 1), "block"),
      upgradeNode("blockHaste", "Быстрая защита", "−0,6 с к перезарядке «Глухой обороны» за ранг.", 75, 4, upgradeStat("blockHaste", 0.6), "block"),
      costReduction("blockCost", "Экономный блок", "−4 ярости к стоимости «Глухой обороны» за ранг.", 4, "block", 3),
      upgradeNode("blockHeal", "Второе дыхание", "При активации «Глухой обороны» воин восстанавливает по 8 ОЗ за ранг.", 85, 3, upgradeStat("blockHeal", 8), "blockDur", 2),
      activeNode("sacrifice", "Жертвенность", "На 4 с воин принимает весь урон за жрицу и лучника.\n45 ярости · перезарядка 36 с · вручную", "block"),
      upgradeNode("sacrificeDuration", "Долг защитника", "+1 с к длительности «Жертвенности» за ранг.", [150, 1.84], 3, upgradeStat("sacrificeDuration", 1), "sacrifice"),
      upgradeNode("sacrificeHaste", "Несокрушимая клятва", "−2,5 с к перезарядке «Жертвенности» за ранг.", [220, 1.84], 3, upgradeStat("sacrificeHaste", 2.5), "sacrifice"),
      activeNode("righteousFury", "Праведная ярость", "Восстанавливает воину 3% от его максимума ОЗ.\n20 ярости · перезарядка 5 с · вручную / авто", "block"),
      upgradeNode("righteousFuryHeal", "Стойкость духа", "«Праведная ярость» за каждый ранг восстанавливает ещё 1% от максимума ОЗ воина.", [280, 1.9], 4, upgradeStat("righteousFuryHeal", 0.01), "righteousFury"),
      costReduction("righteousFuryCost", "Сдержанная ярость", "−2 ярости к стоимости «Праведной ярости» за ранг.", 2, "righteousFury", 3)
    ] },
    { id: "taunt", name: "Провокация", nodes: [
      activeNode("taunt", "Провокация", "Враги на поле переключаются на воина, пока он жив.\nСеребряный дозорный игнорирует провокацию.\n25 ярости · перезарядка 25 с · вручную"),
      upgradeNode("tauntHaste", "Боевой вызов", "−2 с к перезарядке «Провокации» за ранг.", 75, 4, upgradeStat("tauntHaste", 2), "taunt"),
      costReduction("tauntCost", "Экономная провокация", "−3 ярости к стоимости «Провокации» за ранг.", 3, "taunt", 3)
    ] },
    { id: "resolve", name: "Выживаемость", nodes: [
      upgradeNode("wHp", "Здоровье", "+18 к максимуму ОЗ воина за ранг.", 15, 10, upgradeStat("wHp", 18)),
      masteryNode("wHpMastery", "Крепкое здоровье", "+18 к максимуму ОЗ воина за ранг.", 700, upgradeStat("wHp", 18), "wHp", 10),
      upgradeNode("wArmor", "Закалённая броня", "−4% прямого урона по воину за ранг.", 90, 4, upgradeStat("wArmor", 0.04), "wHp", 3),
      masteryNode("wBossGuard", "Стойкость ветерана", "−5% урона воину от спецатак боссов за ранг (до −15%).", 850, upgradeStat("wBossGuard", 0.05), "wArmor", 4)
    ] },
    { id: "rage", name: "Ярость", nodes: [
      upgradeNode("wRageKill", "Жажда боя", "+4 ярости за ранг, когда отряд убивает врага.", 68, 4, upgradeStat("wRageKill", 4)),
      upgradeNode("wRageRegen", "Боевой пыл", "+1 ед. ярости в секунду за ранг, пока идёт бой.", 110, 3, upgradeStat("wRageRegen", 1), "wRageKill", 2)
    ] }
  ] },
  priest: { name: "Жрица", branches: [
    { id: "light", name: "Лечение", subgroups: {
      heal: "Одиночное лечение",
      massHeal: "Массовое лечение"
    }, nodes: [
      activeNode("heal", "Лечение", "Восстанавливает герою 25 ОЗ. Авто включено по умолчанию.\nАвто бережёт ману при лёгких ранах и лечит по наименьшей доле ОЗ.\n4 маны · перезарядка 8 с · вручную / авто"),
      upgradeNode("healPow", "Сила света", "«Лечение» восстанавливает на 8 ОЗ больше за ранг.", 17, 10, upgradeStat("healPow", 8), "heal"),
      masteryNode("healBarrier", "Последний свет", "Если перед «Лечением» у героя меньше 35% ОЗ, он получает щит на 3 с. Щит поглощает по 8 урона за ранг. Новый щит заменяет прежний.", 900, upgradeStat("healBarrier", 8), "healPow", 10),
      upgradeNode("healHaste", "Быстрая молитва", "−0,65 с к перезарядке «Лечения» за ранг.", 75, 4, upgradeStat("healHaste", 0.65), "healPow", 3),
      costReduction("healCost", "Тихая молитва", "−1 маны к стоимости «Лечения» за ранг.", 1, "healPow"),
      upgradeNode("pCrit", "Благодать", "Шанс крита лечащих и огненных заклинаний растёт с 5% до 20% (+3 п. п. за ранг). Крит даёт 150% лечения или урона.", 85, 5, upgradeStat("pCrit", 0.03), "healPow", 2),
      upgradeNode("healWard", "Покров света", "После «Лечения» герой получает на 14% меньше прямого урона. Защита длится по 1,25 с за ранг.", 85, 4, upgradeStat("healWard", 1.25), "healHaste"),
      upgradeNode("healOverflow", "Экстренная помощь", "«Лечение» восстанавливает на 8 ОЗ больше за ранг, если перед ним у героя 35% ОЗ или меньше.", 65, 4, upgradeStat("healOverflow", 8), "healPow", 2),
      activeNode("massHeal", "Массовое восстановление", "Восстанавливает по 50 ОЗ всем живым героям.\nАвто срабатывает при 2 и более раненых с общей потерей от 50 ОЗ.\n18 маны · перезарядка 24 с · вручную / авто", "healPow", 3),
      { ...upgradeNode("massHealPower", "Изобилие света", "«Массовое восстановление» даёт каждому герою на 10 ОЗ больше за ранг.", [800, 3], 3, upgradeStat("massHealPower", 10), "massHeal"), prices: [800, 2400, 5800] },
      costReduction("massHealCost", "Милость света", "−3 маны к стоимости «Массового восстановления» за ранг.", 3, "massHeal"),
      upgradeNode("massHealHaste", "Ясная молитва", "−2,5 с к перезарядке «Массового восстановления» за ранг.", [220, 1.84], 3, upgradeStat("massHealHaste", 2.5), "massHeal")
    ] },
    { id: "flame", name: "Фаербол", subgroups: {
      fireball: "Фаербол",
      fireTornado: "Огненный смерч"
    }, nodes: [
      activeNode("fireball", "Фаербол", "Наносит выбранному врагу 20 урона огнём.\n3 маны · перезарядка 4,2 с · вручную / авто"),
      upgradeNode("fireDmg", "Раскалённое ядро", "+4 к урону «Фаербола» по основной цели за ранг.", 65, 5, upgradeStat("fireDmg", 4), "fireball"),
      masteryNode("fireDmgMastery", "Белое пламя", "+8 к урону «Фаербола» по основной цели за ранг.", 800, upgradeStat("fireDmg", 8), "fireDmg", 5),
      upgradeNode("fireballHaste", "Беглое пламя", "−0,3 с к перезарядке «Фаербола» за ранг.", 70, 4, upgradeStat("fireballHaste", 0.30), "fireDmg"),
      costReduction("fireballCost", "Малая искра", "−1 маны к стоимости «Фаербола» за ранг.", 1, "fireDmg"),
      upgradeNode("fireballBlast", "Огненная волна", "«Фаербол» наносит по 3 урона за ранг другим врагам в радиусе 110 от цели. Поднятый щит останавливает взрыв.", 90, 4, upgradeStat("fireballBlast", 3), "fireDmg", 2),
      activeNode("fireTornado", "Огненный смерч", "После 2,8 с подготовки смерч наносит по 100 урона врагам на пути.\nЛетит в сторону врага до края комнаты или поднятого щита.\n20 маны · перезарядка 22 с · вручную / авто", "fireDmg", 2),
      upgradeNode("fireTornadoDamage", "Пылающий вихрь", "+8 к урону «Огненного смерча» за ранг.", [180, 1.66], 4, upgradeStat("fireTornadoDamage", 8), "fireTornado"),
      costReduction("fireTornadoCost", "Тлеющий поток", "−2 маны к стоимости «Огненного смерча» за ранг.", 2, "fireTornado"),
      upgradeNode("fireTornadoHaste", "Цикл пламени", "−2 с к перезарядке «Огненного смерча» за ранг.", [185, 1.84], 3, upgradeStat("fireTornadoHaste", 2), "fireTornado")
    ] },
    { id: "purification", name: "Очищение", nodes: [
      activeNode("dispel", "Рассеять заклинание", "Снимает вредные эффекты с героя или усиления с врага.\nСрывает жажду крови и отражение. Регенерация Ликантропа сохраняется.\n10 маны · перезарядка 12 с · вручную / авто"),
      costReduction("dispelCost", "Экономное очищение", "−2 маны к стоимости рассеивания за ранг.", 2, "dispel"),
      upgradeNode("dispelHaste", "Быстрое очищение", "−1,5 с к перезарядке рассеивания за ранг.", 110, 3, upgradeStat("dispelHaste", 1.5), "dispel")
    ] },
    { id: "mana", name: "Мана", nodes: [
      upgradeNode("fireballUnlock", "Глубокий резерв", "+20 к максимуму маны жрицы.", 230, 1, upgradeStat("manaPool", 20)),
      upgradeNode("manaPool", "Резерв маны", "+10 к максимуму маны жрицы за ранг.", [145, 1.85], 5, upgradeStat("manaPool", 10), "fireballUnlock"),
      upgradeNode("manaRegen", "Поток маны", "В бою жрица восстанавливает 1 ману каждые 2 с. Каждый ранг сокращает интервал на 0,5 с.", 190, 3, upgradeStat("manaRegen", -0.5), "manaPool", 2),
      upgradeNode("manaOnKill", "Сбор искр", "+1 маны за ранг, когда отряд убивает врага.", 110, 3, upgradeStat("manaOnKill", 1), "fireballUnlock"),
      upgradeNode("manaOnRoom", "Глоток эфира", "+2 маны за ранг при входе в комнату.", 85, 4, upgradeStat("manaOnRoom", 2), "manaOnKill")
    ] },
    { id: "alchemy", name: "Зелья", nodes: [
      upgradeNode("potionStock", "Зелье лечения", "Восстанавливает выбранному герою 40 ОЗ.\nНа панели даёт по 1 зелью за ранг на старте рейда.\n1 зелье · без перезарядки · вручную", [60, 1.65], 5, { unlockSkill: "potion", unlockAt: 1, ...upgradeStat("potionStock", 1) }),
      upgradeNode("potionLuck", "Зельеварение", "+2 п. п. к шансу выпадения зелья с обычного врага за ранг (с 4% до 10%).", 105, 3, upgradeStat("potionLuck", 0.02), "potionStock"),
      upgradeNode("potionStr", "Крепкие зелья", "Зелье восстанавливает цели на 20 ОЗ больше за ранг.", 120, 3, upgradeStat("potionStr", 20), "potionStock"),
      upgradeNode("potionSquadHeal", "Целебные пары", "При лечении зельем остальные живые герои получают по 5 ОЗ за ранг.", 150, 3, upgradeStat("potionSquadHeal", 5), "potionStr")
    ] },
    { id: "survival", name: "Выживаемость", nodes: [
      upgradeNode("pHp", "Здоровье", "+16 к максимуму ОЗ жрицы за ранг.", 80, 4, upgradeStat("pHp", 16)),
      masteryNode("pHpMastery", "Крепкое здоровье", "+16 к максимуму ОЗ жрицы за ранг.", 700, upgradeStat("pHp", 16), "pHp", 4)
    ] }
  ] },
  ranger: { name: "Лучник", branches: [
    { id: "hunterMark", name: "Метка охотника", nodes: [
      activeNode("hunterMark", "Метка охотника", "На 5 с увеличивает урон отряда по выбранному врагу на 15%. Действует на боссов.\nБез затрат · перезарядка 18 с · вручную"),
      upgradeNode("hunterMarkDamage", "Уязвимая цель", "+1 п. п. к бонусу урона «Метки охотника» за ранг (с 15% до 20%).", 65, 5, upgradeStat("hunterMarkDamage", 0.01), "hunterMark"),
      upgradeNode("hunterMarkDuration", "Стойкая метка", "+0,5 с к длительности «Метки охотника» за ранг (с 5 до 7 с).", 55, 4, upgradeStat("hunterMarkDuration", 0.5), "hunterMark"),
      upgradeNode("hunterMarkHaste", "Быстрая метка", "−1 с к перезарядке «Метки охотника» за ранг (с 18 до 15 с).", 85, 3, upgradeStat("hunterMarkHaste", 1), "hunterMark")
    ] },
    { id: "shoot", name: "Стрельба", nodes: [
      upgradeNode("rDmg", "Урон стрел", "+1,5 к урону автоатаки лучника за ранг. От него зависит и урон стрел «Мультивыстрела».", 17, 10, upgradeStat("rDmg", 1.5)),
      masteryNode("rDmgMastery", "Кованые наконечники", "+3 к урону автоатаки лучника за ранг. От него зависит и урон стрел «Мультивыстрела».", 800, upgradeStat("rDmg", 3), "rDmg", 10),
      upgradeNode("rSpeed", "Скорость атаки", "−5% от базового интервала между автоатаками лучника за ранг.", 48, 10, upgradeStat("rSpeed", -0.05), "rDmg", 3),
      upgradeNode("rCrit", "Острый глаз", "Шанс крита стрел и обычной бомбы растёт с 10% до 25% (+3 п. п. за ранг). Крит наносит 150% урона.", 95, 5, upgradeStat("rCrit", 0.03), "rDmg", 2)
    ] },
    { id: "survival", name: "Выживаемость", nodes: [
      upgradeNode("rHp", "Здоровье", "+16 к максимуму ОЗ лучника за ранг.", 58, 4, upgradeStat("rHp", 16)),
      masteryNode("rHpMastery", "Крепкое здоровье", "+16 к максимуму ОЗ лучника за ранг.", 700, upgradeStat("rHp", 16), "rHp", 4),
      masteryNode("rAreaGuard", "Полевое укрытие", "−5% урона лучнику от атак по области за ранг (до −15%). Действует и на ударные волны.", 700, upgradeStat("rAreaGuard", 0.05), "rHp", 4)
    ] },
    { id: "volley", name: "Мультивыстрел", nodes: [
      activeNode("multishot", "Мультивыстрел", "Выпускает вместо автоатаки три стрелы по 60% её урона каждая.\nПока включён, даёт 50% обычного фокуса в секунду и 20% за убийства.\n10 фокуса · интервал автоатаки (базово 1,2 с) · только авто"),
      upgradeNode("rFan", "Усиленный залп", "+2% от урона автоатаки каждой стреле «Мультивыстрела» за ранг.", 65, 4, upgradeStat("rFan", 1), "multishot"),
      upgradeNode("multishotHaste", "Мерный залп", "+0,2 фокуса в секунду за ранг, пока включён «Мультивыстрел».", 85, 4, upgradeStat("multishotHaste", 0.2), "multishot"),
      upgradeNode("multishotCost", "Отточенный залп", "+1 фокус за ранг при убийстве врага отрядом, пока включён «Мультивыстрел».", [125, 2.1], 3, upgradeStat("multishotKillFocus", 1), "multishot"),
      upgradeNode("rExtraArrow", "Плотный залп", "Если несколько стрел залпа летят в одну цель, каждая получает ещё 3% урона автоатаки за ранг.", 74, 2, upgradeStat("rExtraArrow", 1), "rFan", 2)
    ] },
    { id: "aim", name: "Меткий выстрел", nodes: [
      activeNode("preciseShot", "Меткий выстрел", "Наносит выбранному врагу 50 урона. Для ручного выстрела выключите авто.\nВ авторежиме стреляет раньше «Мультивыстрела».\n60 фокуса · перезарядка 8 с · вручную / авто"),
      upgradeNode("rPrecision", "Пробивная стрела", "+10 к урону «Меткого выстрела» за ранг.", 72, 4, upgradeStat("rPrecision", 10), "preciseShot"),
      masteryNode("rPrecisionMastery", "Стрела возмездия", "+15 к урону «Меткого выстрела» за ранг.", 750, upgradeStat("rPrecision", 15), "rPrecision", 4),
      upgradeNode("preciseShotHaste", "Мгновенный прицел", "−0,8 с к перезарядке «Меткого выстрела» за ранг.", 85, 4, upgradeStat("preciseShotHaste", 0.8), "preciseShot"),
      costReduction("preciseShotCost", "Выверенный бросок", "−5 фокуса к стоимости «Меткого выстрела» за ранг.", 5, "preciseShot", 3),
      upgradeNode("preciseBoss", "Охотник на великанов", "+15% к урону «Меткого выстрела» по боссам за ранг.", 95, 4, upgradeStat("preciseBoss", 0.15), "rPrecision", 2)
    ] },
    { id: "focus", name: "Фокус", nodes: [
      upgradeNode("rFocusKill", "Добыча охотника", "+4 фокуса за ранг, когда отряд убивает врага.", 70, 4, upgradeStat("rFocusKill", 4)),
      upgradeNode("rFocusRegen", "Сосредоточение", "+1 ед. фокуса в секунду за ранг, пока идёт бой.", 110, 3, upgradeStat("rFocusRegen", 1), "rFocusKill", 2)
    ] },
    { id: "traps", name: "Мастер ловушек", subgroups: {
      bomb: "Обычная бомба",
      noiseBomb: "Шумовая бомба"
    }, nodes: [
      activeNode("bomb", "Бомба", "Наносит 38 урона врагам в радиусе 118. Щитоносец может перехватить бомбу.\n1 бомба на старте при экипировке · без перезарядки · вручную"),
      upgradeNode("bombStock", "Запас бомб", "+1 бомба на старте рейда за ранг, если она на панели.", 95, 4, upgradeStat("bombStock", 1), "bomb"),
      upgradeNode("bombDamage", "Мощный заряд", "+8 к урону обычной бомбы за ранг.", 110, 4, upgradeStat("bombDamage", 8), "bomb"),
      upgradeNode("bombRadius", "Широкий взрыв", "+18 к радиусу взрыва обычной бомбы за ранг.", 90, 4, upgradeStat("bombRadius", 18), "bomb"),
      activeNode("noiseBomb", "Шумовая бомба", "В радиусе 118 срывает умения без урона. Оглушает обычных врагов на 3 с.\nКраг и враги в камне защищены. У Серебряного дозорного срывает лишь луч.\n1 бомба на старте при экипировке · без перезарядки · вручную", "bomb"),
      upgradeNode("noiseBombStock", "Запас шумовых бомб", "+1 шумовая бомба на старте рейда за ранг, если она на панели.", 95, 3, upgradeStat("noiseBombStock", 1), "noiseBomb"),
      upgradeNode("noiseBombRadius", "Звуковая волна", "+18 к радиусу шумовой бомбы за ранг.", 90, 3, upgradeStat("noiseBombRadius", 18), "noiseBomb"),
      upgradeNode("noiseBombStun", "Оглушительный хлопок", "+1 с к оглушению от шумовой бомбы за ранг (с 3 до 5 с).", 140, 2, upgradeStat("noiseBombStun", 1), "noiseBomb")
    ] }
  ] },
  raid: { name: "Рейд", branches: [
    { id: "bounty", name: "Трофеи", nodes: [
      upgradeNode("raidCoins", "Горсть монет", "+4% к базовой награде за обычного врага за ранг. Доли монет накапливаются в течение рейда.", 70, 5, upgradeStat("raidCoins", 4)),
      upgradeNode("bossCoins", "Награда за босса", "+8 монет за убийство босса за ранг.", [24, 1.22], 4, upgradeStat("bossCoins", 8), "raidCoins", 2),
      // Идентификатор узла сохраняет купленные ранги «Находки в сундуке».
      { ...upgradeNode("chestCoins", "Трофеи победителя", "При победе в рейде отряд получает ещё 15%, 25% или 35% от базовой награды за врагов и босса. Бонус зависит от ранга.", 90, 3, upgradeStat("victoryTrophyRank", 1), "raidCoins"),
        prices: [90, 180, 330] }
    ] },
    { id: "contract", name: "Оплата за рейд", nodes: [
      upgradeNode("roomCoins", "Плата за зачистку", "+1 монета за ранг сразу после зачистки обычной боевой комнаты.", 99, 4, upgradeStat("roomCoins", 1)),
      upgradeNode("raidVictoryCoins", "Премия за победу", "+12 монет за ранг при победе в рейде.", [36, 1.22], 4, upgradeStat("raidVictoryCoins", 12), "roomCoins", 2)
    ] },
    { id: "pickup", name: "Подбор", nodes: [
      upgradeNode("lootReach", "Длинные руки", "+12 к радиусу подбора монет и зелий за ранг. Для зелий бонус действует и после открытия автоподбора монет.", 35, 4, upgradeStat("lootReach", 12)),
      upgradeNode("autoCoins", "Автоподбор монет", "Монеты автоматически попадают в добычу рейда, как только касаются пола.", 180, 1, upgradeStat("autoCoins", 1), "lootReach", 4)
    ] },
    { id: "loadout", name: "Снаряжение", nodes: [
      upgradeNode("panelSlots", "Дополнительный слот", "+1 ячейка на общей панели навыков за ранг (с 5 до 10).", [120, 1.55], 5, upgradeStat("panelSlots", 1))
    ] },
    { id: "pace", name: "Темп рейда", nodes: [
      upgradeNode("battleSpeed", "Скорость боя", "После первой встречи с боссом можно ускорять следующие рейды в этой локации. Ранги открывают ×1,5, ×2 и ×2,5 по очереди.", 60, 3, upgradeStat("battleSpeed", 0.5))
    ] },
    { id: "runes", name: "Руны", nodes: [
      { ...upgradeNode("purchasedRunes", "Руны навыков", "Каждая покупка даёт 1 руну для открытия навыка героя. Доступно 3 покупки.", 1000, 3, upgradeStat("purchasedRunes", 1)),
        prices: [1000, 2500, 4000] }
    ] }
  ] }
};
})();

if (typeof module !== 'undefined' && module.exports) module.exports = DWR.SKILL_TREES;
