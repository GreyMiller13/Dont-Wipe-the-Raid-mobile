// Советы выбираются один раз при открытии паузы. Боевая симуляция и её генератор случайных чисел не участвуют.
"use strict";
window.DWR = window.DWR || {};

DWR.PauseTips = (function () {
  const history = new WeakMap();
  const count = 5;

  function collect(raid, actions) {
    const S = DWR.State, M = DWR.Sim, C = DWR.CONFIG;
    const { sim, location, tempPanel: panel, items } = raid;
    const { priest, ranger } = sim.heroes;
    const room = C.rooms[raid.seq[raid.roomIdx]];
    const stats = S.data.raidStats.locations[location] ?? {};
    const battle = M.inBattle(sim);
    const ready = id => panel.includes(id) && M.skillStatus(sim, id).ready;
    const touch = DWR.PLATFORM.touch;
    const bound = code => S.data.settings.skillHotkeys.some(key => key.code === code);
    const ground = type => items.some(item => item.type === type && item.grounded);
    const full = !panel.includes(null);
    const tips = [];
    const add = (id, text, priority = 0) => tips.push({ id, text, priority });

    // В первую очередь — то, что игрок может сделать сразу после снятия паузы.
    const frozen = Object.values(sim.heroes).some(h => h.alive && h.effects.has("frozen"));
    if (frozen && ready("dispel")) {
      add("thaw", "Чтобы снять заморозку, нажмите [dispel] и выберите портрет замёрзшего героя.", 10);
    } else if (frozen && S.hasSkill("dispel") && !panel.includes("dispel")) {
      add("thaw", "Возьмите в следующий рейд «Рассеять заклинание». Жрица сможет снять заморозку с союзника.", 5);
    } else if (ready("dispel") && sim.enemies.some(M.canDispelEnemy)) {
      add("dispel", "Жрица может снять усиление врага. Нажмите [dispel] и выберите противника на поле боя.", 7);
    }
    if (actions.canInterrupt && panel.includes("noiseBomb")) {
      add("interrupt", "Враг готовит атаку. Нажмите [noiseBomb] и бросьте шумовую бомбу ему под ноги до конца подготовки.", 10);
    }
    if (ground("potion")) {
      add("floorPotion", full && !panel.includes("potion")
        ? "Панель заполнена. Перетащите зелье с земли на раненого героя или на его портрет слева."
        : touch ? "Коснитесь зелья, чтобы подобрать его. Для немедленного лечения перетащите зелье на героя."
        : "Задержите курсор над зельем, чтобы подобрать его. Для немедленного лечения перетащите зелье на героя.", 9);
    }
    if (ground("lich-book") || ground("rune-manuscript")) {
      add("find", "Нажмите на находку на земле. Когда отряд заберёт её, откроется путь дальше.", 9);
    }
    if (room.chest && !raid.chestOpened && S.treasureAvailable(location)) {
      add("chest", S.treasureUnopened(location)
        ? "Нажмите на сундук, чтобы забрать золото и руну. За руну можно открыть новый навык в «Прокачке»."
        : "В сундуке осталась находка. Откройте его и нажмите на выпавший предмет.", 8);
    }
    if (!sim.stats.autoCoins && ground("coin")) {
      add("coins", "Проведите по монетам, чтобы забрать всё золото. При переходе в следующую комнату вы получите лишь 80% остатка.", battle ? 4 : 8);
    }
    if (actions.canAdvance) {
      const arrow = touch || bound("ArrowRight") ? "Нажмите на стрелку справа" : "Нажмите [→] или выберите стрелку справа";
      add("next", arrow + (raid.roomIdx + 1 < raid.seq.length
        ? ", чтобы перейти в следующую комнату." : ", чтобы перейти к итогам рейда."), 4);
    }

    if (battle) {
      const heal = M.skillStatus(sim, "heal");
      const lowMana = priest.alive && priest.mana <= Math.max(heal.cost, priest.manaMax * 0.2);
      const wounded = Object.values(sim.heroes).filter(h => h.alive && h.hp < h.maxHp);
      if (lowMana && sim.autoSkills.has("fireTornado")) {
        add("mana", "У жрицы мало маны. Отключите «Огненный смерч» долгим нажатием, чтобы сберечь ману для лечения.", 8);
      } else if (lowMana && panel.includes("heal")) {
        add("mana", "Оставляйте жрице хотя бы " + heal.cost + " ед. маны на «Лечение». Между боями мана сама не восстанавливается.", 7);
      }
      if (panel.includes("potion") && sim.potionsLeft > 0 && wounded.length && !ground("potion")) {
        add("potion", "Зелье не тратит ману жрицы. Нажмите [potion] и выберите портрет раненого героя.", !heal.ready ? 6 : 1);
      }
      if (heal.ready && panel.includes("heal")) {
        add("heal", "Нажмите [heal] и выберите портрет раненого героя слева. Это удобно, когда герои стоят рядом.", wounded.length ? 5 : 0);
      }
      if (ready("massHeal") && wounded.length > 1) {
        const healAction = touch ? "[massHeal]" : "«Массовое восстановление» [massHeal]";
        add("massHeal", "Ранены сразу несколько героев. " + healAction + " лечит весь отряд за одно применение.", 6);
      }
      if (ready("block")) {
        add("block", "Перед сильным ударом нажмите [block]. «Глухая оборона» снизит прямой урон по воину на 75%.", 2);
      }
      if (ready("taunt")) {
        add("taunt", "Враги добрались до жрицы или лучника? Нажмите [taunt], чтобы воин отвлёк их «Провокацией».", 1);
      }
      if (ready("hunterMark")) {
        add("mark", "Нажмите [hunterMark] и выберите врага. «Метка охотника» увеличит урон всего отряда по этой цели.", 2);
      }
      if (panel.includes("bomb") && M.canThrowBomb(sim)) {
        add("bomb", "Дождитесь, пока враги соберутся вместе. Нажмите [bomb] и укажите точку между ними для броска бомбы.", 1);
      }
      if (priest.alive && sim.autoSkills.has("heal")) {
        add("autoHeal", "В авторежиме жрица бережёт ману при лёгких ранах и лечит героя с наименьшей долей здоровья.");
      }
      const locked = panel.find(id => sim.autoSkills.has(id) && C.skills[id]?.manualWhileAuto === false);
      if (locked) {
        add("auto", "Чтобы самому выбрать цель для навыка «" + C.skills[locked].name + "», отключите авто долгим нажатием.", 2);
      } else if (panel.some(id => C.skills[id]?.auto)) {
        add("auto", "Удерживайте значок навыка с авторежимом, чтобы включить или выключить «Авто».");
      }
      if (panel.some(id => ["targeted", "ally", "ground"].includes(C.skills[id]?.type) &&
          (!sim.autoSkills.has(id) || C.skills[id].manualWhileAuto !== false))) {
        add("aim", "Перетащите значок навыка на цель или коснитесь навыка и выберите цель. Повторное касание навыка отменяет прицеливание.");
      }
      if (raid.maxSpeed > 1) add("slow", "Перед трудным боем верните скорость «×1» под карточками героев. Так будет больше времени на выбор цели.");
    }

    if (actions.canRetreat) {
      add("retreat", "Между боями можно отступить через стрелку слева на поле. Собранная добыча останется у отряда.");
    }
    if (stats.bossWipes >= 2 && !S.locationCleared(location)) {
      add("boss", "Перед новой попыткой откройте «Бестиарий» и изучите способности босса. Подберите под них навыки отряда.", 6);
    }
    if (stats.warriorFirstWipes >= 2 && !S.locationCleared(location)) {
      add("defence", "Воин часто падает первым. В «Прокачке» проверьте его здоровье и броню, а у жрицы — «Силу света».", 6);
    }
    if (stats.bossReached && raid.maxSpeed === 1 && !room.chest && !S.locationCleared(location)) {
      add("speed", sim.stats.battleSpeed
        ? "Вы встретили босса. Со следующего рейда в этой локации можно ускорять бои под карточками героев."
        : "Вы встретили босса. Изучите «Скорость боя» в ветке «Рейд», чтобы ускорять следующие попытки в этой локации.", stats.bossReached === 1 ? 5 : 1);
    }
    if (!sim.stats.autoCoins && !room.chest && !ground("coin") && (raid.runCoins || S.data.raidStats.coins)) {
      add("pickup", "В ветке «Рейд» есть «Автоподбор монет». С ним золото попадает в добычу, как только монеты касаются земли.");
    }
    if (full) {
      add("panel", "В разделе «Панель навыков» выберите новую карточку, затем занятую ячейку. Так можно заменить навык на полной панели.");
      if (panel.length < C.skillBar.maxSlots) add("slots", "Нужна ещё одна ячейка для навыка? Изучите «Дополнительный слот» в ветке «Рейд».");
    }
    if (ranger.alive && !room.chest && (S.nodeCount("rDmg") < 10 || S.nodeCount("rSpeed") < 10)) {
      add("damage", "В «Прокачке» лучника «Урон стрел» усиливает попадания, а «Скорость атаки» сокращает паузу между ними.");
    }
    if (sim.combatReports.length && !raid.treasureOnly) {
      add("report", "На экране итогов откройте «Статистику боя». Можно посмотреть, сколько урона получил каждый герой в отдельной комнате.");
    }
    if (S.data.bestiary[location]?.length && !tips.some(t => t.id === "boss")) {
      add("bestiary", "После встречи с новым врагом загляните в «Бестиарий». Там можно изучить его способности до следующего рейда.");
    }
    if (!touch) add("keys", "Чтобы назначить удобные клавиши навыков, откройте в главном меню «Настройки» и выберите «Горячие клавиши».");
    add("tree", "В «Прокачке» выберите навык. На его карточке видно, какие улучшения откроются на следующем ранге.");
    if (!full) add("panel", "В разделе «Панель навыков» перетаскивайте карточки между ячейками, чтобы разместить нужные умения под рукой.");
    if (S.nodeCount("purchasedRunes") < S.nodeDef("purchasedRunes").max) {
      add("runes", "Руны открывают новые навыки. За всю кампанию можно купить до трёх рун в ветке «Рейд».");
    }
    add("shop", "Раздел «Можно изучить» в «Прокачке» появляется, когда монет или рун хватает на улучшение.");
    add("stats", "В главном меню откройте «Статистику», чтобы посмотреть число попыток и время в рейдах.");
    return tips;
  }

  // Раскладку берём из текущей панели, включая подобранные в рейде зелья.
  function renderText(element, text, panel) {
    element.replaceChildren();
    // На сенсорной панели вместо клавиш показываем названия навыков.
    if (DWR.PLATFORM.touch) {
      text = text.replace(/\[(\w+)\]/g, (_, id) => "«" + DWR.CONFIG.skills[id].name + "»");
    }
    for (const part of text.split(/(«[^»]+»|\[[^\]]+\])/g)) {
      if (part.startsWith("[")) {
        const key = document.createElement("kbd");
        const id = part.slice(1, -1);
        key.textContent = DWR.State.data.settings.skillHotkeys[panel.indexOf(id)]?.label ?? id;
        element.append(key);
      } else if (part.startsWith("«")) {
        const accent = document.createElement("strong");
        accent.textContent = part;
        element.append(accent);
      } else element.append(part);
    }
  }

  function create(raid, actions) {
    const player = DWR.State.data;
    if (!history.has(player)) history.set(player, { seen: new Map(), leads: [], turn: 0 });
    const recent = history.get(player);
    const candidates = collect(raid, actions);
    candidates.sort((a, b) => b.priority - a.priority || (recent.seen.get(a.id) ?? 0) - (recent.seen.get(b.id) ?? 0));
    // Уже показанный важный совет остаётся в подборке, но не открывает каждую паузу.
    const fresh = candidates.filter(tip => !recent.leads.includes(tip.id));
    const first = fresh.find(tip => tip.id !== recent.last) ?? fresh[0];
    recent.leads = [first.id, ...recent.leads].slice(0, count - 1);
    const tips = [first, ...candidates.filter(tip => tip !== first)].slice(0, count);

    const dialog = document.createElement("dialog");
    dialog.className = "scr-dialog scr-pause";
    dialog.setAttribute("aria-labelledby", "scr-pause-title");
    dialog.innerHTML = `
      <h2 class="scr-h2" id="scr-pause-title">Пауза</h2>
      <section class="scr-advice" aria-labelledby="scr-advice-title">
        <h3 id="scr-advice-title">
          <svg width="26" height="26" viewBox="0 0 28 28" fill="none" stroke="currentColor"
              stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
            <path fill="#624428" d="M7 4h16a3 3 0 0 1 3 3v2h-5V7a3 3 0 0 1 2-3"/>
            <path fill="#493522" d="M23 4H8a3 3 0 0 0-3 3v14a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7a3 3 0 0 1 2-3Z"/>
            <path fill="#624428" d="M2 19h13v2a3 3 0 0 0 3 3H5a3 3 0 0 1-3-3Z"/>
            <path d="M9 9h8m-8 3h8m-8 3h5"/>
          </svg>
          Совет главы гильдии
        </h3>
        <p aria-live="polite" aria-atomic="true"><span></span></p>
        <div class="scr-advice-nav" role="group" aria-label="Советы главы гильдии">
          <button class="scr-advice-arrow" aria-label="Предыдущий совет" aria-keyshortcuts="ArrowLeft"></button>
          ${tips.map((_, i) => `<button class="scr-advice-dot" aria-label="Совет ${i + 1} из ${count}"></button>`).join("")}
          <button class="scr-advice-arrow" aria-label="Следующий совет" aria-keyshortcuts="ArrowRight"></button>
        </div>
      </section>
      <button class="btn btn-gold scr-pause-resume" autofocus>Продолжить</button>`;
    const body = dialog.querySelector(".scr-advice p span");
    const dots = dialog.querySelectorAll(".scr-advice-dot");
    let index = 0;
    function show(i) {
      index = (i + count) % count;
      const tip = tips[index];
      recent.last = tip.id;
      recent.seen.set(tip.id, ++recent.turn);
      renderText(body, tip.text, raid.tempPanel);
      dots.forEach((dot, n) => dot.setAttribute("aria-current", String(n === index)));
      if (dialog.open && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        body.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 180, easing: "ease-out" });
      }
    }
    dialog.querySelector(".scr-pause-resume").onclick = actions.resume;
    const [prev, next] = dialog.querySelectorAll(".scr-advice-arrow");
    prev.onclick = () => show(index - 1);
    next.onclick = () => show(index + 1);
    dots.forEach((dot, i) => { dot.onclick = () => { if (index !== i) show(i); }; });
    dialog.addEventListener("keydown", event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      if (!event.repeat) show(index + (event.key === "ArrowRight" ? 1 : -1));
    });
    dialog.addEventListener("cancel", event => { event.preventDefault(); actions.resume(); });
    show(0);
    return dialog;
  }

  return { create };
})();
