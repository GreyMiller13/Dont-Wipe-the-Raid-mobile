// DWR :: panel.js — панель навыков на canvas (низ экрана боя).
// Слоты на забег: копия State.data.panel с доступными расходниками.
// Панель использует слоты из состояния забега, редактор использует те же иконки.
"use strict";
window.DWR = window.DWR || {};

DWR.Panel = (function () {
  const SLOT = 92, GAP = 11, SLOT_H = 77;
  const Y0 = () => 608;

  const RES_COLOR = { rage: "#eb9478", focus: "#91cd94", mana: "#a6b8ff" };
  const RES_NAME = { rage: "ярость", focus: "фокус", mana: "мана" };
  const effectNumber = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });
  const LABEL = { powerStrike: "Удар", block: "Блок", taunt: "Провокация", multishot: "Мультивыстрел",
    preciseShot: "Меткий", heal: "Лечение", fireball: "Фаербол", potion: "Зелье",
    dispel: "Рассеивание", massHeal: "Масс. лечение", fireTornado: "Смерч", sacrifice: "Жертвенность", bomb: "Бомба",
    noiseBomb: "Шумовая бомба", righteousFury: "Праведная ярость", hunterMark: "Метка" };
  const skillLabel = id => LABEL[id] ?? DWR.CONFIG.skills[id]?.name ?? id;

  function slotRect(run, i) {
    const width = run.tempPanel.length * (SLOT + GAP) - GAP;
    const left = (DWR.Run.width() - width) / 2;
    return { x: left + i * (SLOT + GAP), y: Y0(), w: SLOT, h: SLOT_H };
  }

  function slotAt(run, x, y) {
    for (let i = 0; i < run.tempPanel.length; i++) {
      const r = slotRect(run, i);
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i;
    }
    return -1;
  }

  function equipRunSkill(run, id) {
    const p = run.tempPanel;
    if (p.includes(id)) return true;
    const i = p.indexOf(null);
    if (i === -1) return false;
    p[i] = id;
    return true;
  }

  // Доступен ли слот для активации с учётом ресурса и состояния владельца.
  function slotUsable(run, id) {
    if (id === "potion") return run.sim.potionsLeft > 0;
    if (DWR.CONFIG.skills[id]?.stock) return DWR.Sim.canThrowBomb(run.sim, id);
    return DWR.Sim.skillStatus(run.sim, id).ready;
  }

  function cooldownLabel(left) {
    return (Math.ceil(left * 10 - 1e-9) / 10).toFixed(1).replace(".", ",") + " с";
  }

  function drawIcon(ctx, id, left, top, size) {
    const image = DWR.Assets.icons[id];
    if (!image?.naturalWidth) return;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, left, top, size, size);
    ctx.restore();
  }

  function actionHint(skill, auto) {
    const T = DWR.PLATFORM.touch;
    if (!skill) return T ? "Коснитесь навыка, затем цели" : "Клавиша или ЛКМ · ПКМ для авто" +
      (DWR.State.data.settings.skillHotkeys.some(key => key.code === "Escape") ? "" : " · Esc для паузы");
    if (skill.type === "auto") return T ? "Долгое нажатие — переключить авто" : "ПКМ — переключить авто";
    if (auto && skill.manualWhileAuto === false)
      return T ? "Долгое нажатие — отключить авто" : "ПКМ — отключить авто для ручного применения";
    const action = skill.type === "instant"
      ? (T ? "Коснитесь, чтобы применить" : "ЛКМ — применить")
      : (T ? "Коснитесь и выберите цель" : "ЛКМ — прицел или перетаскивание");
    return skill.auto ? action + (T ? " · Долгое нажатие — авто" : " · ПКМ — переключить авто") : action;
  }

  function drawSkillHint(ctx, run, hoveredSkill) {
    const aim = run.aim;
    const id = aim ? aim.id ?? "potion" : hoveredSkill;
    const skill = DWR.CONFIG.skills[id];
    const hint = aim
      ? (aim.press ? (DWR.PLATFORM.touch ? "Отпустите палец на цели" : "Отпустите ЛКМ на цели")
        : DWR.PLATFORM.touch ? "Коснитесь цели · повторный тап по слоту — отмена"
          : "ЛКМ — выбрать цель · Esc — отменить")
      : actionHint(skill, run.sim.autoSkills.has(id));
    const effect = DWR.Sim.skillEffect(run.sim, id, aim ? run.hoverTarget : null);
    let x = 218;
    if (effect) {
      const mark = id === "hunterMark";
      const amount = effectNumber.format(mark ? effect.damageBonus * 100 : effect.amount);
      const suffix = id === "multishot" ? " за стрелу" : id === "bomb" || id === "fireTornado" ? " на цель" : "";
      const value = mark ? `+${amount}% урона отряда · ${effectNumber.format(effect.duration)} с`
        : effect.damage ? `${amount} урона${suffix}`
        : id === "massHeal" ? `${amount} ОЗ каждому герою` : `восстанавливает ${amount} ОЗ`;
      const label = `${skill.name} · ${value}`;
      ctx.font = "600 13px Segoe UI";
      ctx.fillStyle = mark ? DWR.CONFIG.effects.hunterMark.color : effect.damage ? "#ffd092" : "#aee3b6";
      ctx.fillText(label, x, 593);
      x += ctx.measureText(label).width + 18;
    }
    ctx.font = "13px Segoe UI";
    ctx.fillStyle = "#b0aaba";
    ctx.fillText(hint, x, 593);
  }

  function drawHotkey(ctx, slot, label) {
    ctx.font = "600 10px Segoe UI";
    const textWidth = Math.min(26, ctx.measureText(label).width);
    ctx.beginPath(); ctx.roundRect(slot.x + 4, slot.y + 4, Math.max(15, textWidth + 6), 15, 4);
    ctx.fillStyle = "#16141c"; ctx.fill();
    ctx.strokeStyle = "#71583f"; ctx.stroke();
    ctx.textAlign = "left"; ctx.fillStyle = "#ffd092";
    ctx.fillText(label, slot.x + 7, slot.y + 15, 26);
  }

  function draw(ctx, run) {
    ctx.beginPath(); ctx.roundRect(34, 568, DWR.Run.width() - 68, 126, 12);
    ctx.fillStyle = "#191a23"; ctx.fill();
    ctx.strokeStyle = "#353542"; ctx.lineWidth = 1; ctx.stroke();

    const hoveredSlot = DWR.Input ? slotAt(run, DWR.Input.x, DWR.Input.y) : -1;
    const hoveredSkill = run.tempPanel[hoveredSlot];
    ctx.textAlign = "left"; ctx.font = "600 16px Segoe UI"; ctx.fillStyle = "#f5eee5";
    ctx.fillText("Панель навыков", 55, 593);
    drawSkillHint(ctx, run, hoveredSkill);

    const hotkeys = DWR.State.data.settings.skillHotkeys;
    for (let i = 0; i < run.tempPanel.length; i++) {
      const r = slotRect(run, i), id = run.tempPanel[i];
      const enabled = id && slotUsable(run, id);
      const auto = run.sim.autoSkills.has(id);
      const hovering = id && hoveredSlot === i;
      ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 8);
      ctx.fillStyle = auto ? "#252d32" : id ? "#22232f" : "#15161e";
      ctx.fill();
      ctx.strokeStyle = hovering || run.aim?.slot === i ? "#ffd092" : auto ? "#90bd9d" : id ? "#454451" : "#393a47";
      if (!id) ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      if (!DWR.PLATFORM.touch) drawHotkey(ctx, r, hotkeys[i].label);
      ctx.textAlign = "center";
      const cx = r.x + r.w / 2;
      if (!id) {
        ctx.fillStyle = "#7f7b8c"; ctx.font = "21px Segoe UI";
        ctx.fillText("—", cx, r.y + 44);
        continue;
      }
      const skill = DWR.CONFIG.skills[id];
      const consumable = id === "potion" || skill.stock;
      const timing = consumable ? null : DWR.Sim.skillStatus(run.sim, id);
      const color = id === "potion" ? "#ff938a" : id === "noiseBomb" ? "#b9edff" : skill.stock ? "#ffc084" : RES_COLOR[skill.res];
      ctx.globalAlpha = enabled ? 1 : 0.52;
      drawIcon(ctx, id, cx - 17, r.y + 5, 34);
      ctx.globalAlpha = 1;
      if (timing?.left > 0 && (skill.type !== "auto" || auto)) {
        const readyPart = Math.max(0, 1 - timing.left / timing.duration);
        ctx.fillStyle = "rgba(12,9,20," + (1 - readyPart) * 0.65 + ")";
        ctx.fillRect(cx - 17, r.y + 5, 34, 34);
        ctx.fillStyle = "#ffd092"; ctx.fillRect(cx - 17, r.y + 40, 34 * readyPart, 2);
      }
      if (skill.auto) {
        ctx.font = "600 9px Segoe UI"; ctx.textAlign = "right"; ctx.fillStyle = auto ? "#aee3b6" : "#9f9caf";
        ctx.fillText(auto ? "АВТО" : skill.type === "auto" ? "ВЫКЛ" : "РУЧН.", r.x + r.w - 5, r.y + 14);
        ctx.textAlign = "center";
      }
      ctx.font = "600 12px Segoe UI"; ctx.fillStyle = enabled ? "#f5eee5" : "#aaa6b6";
      ctx.fillText(skillLabel(id), cx, r.y + 54, r.w - 8);
      ctx.font = "12px Segoe UI"; ctx.fillStyle = color;
      const detail = id === "potion" ? "×" + run.sim.potionsLeft
        : skill.stock ? "×" + DWR.Sim.bombCharges(run.sim, id)
        : timing.frozen ? "Заморозка" : timing.stunned ? "Оглушение" : timing.impaled ? "На колу"
        : timing.left > 0 && skill.type !== "auto" ? cooldownLabel(timing.left)
        : timing.cost === 0 ? "Без затрат" : timing.cost + " · " + RES_NAME[skill.res];
      ctx.fillText(detail, cx, r.y + 69);
    }
  }

  return { draw, drawIcon, actionHint, slotAt, equipRunSkill, slotUsable, skillLabel, Y0 };
})();
