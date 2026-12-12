// Нагрудная реликвия Лича и её падение после разрушения.
"use strict";
window.DWR = window.DWR || {};

DWR.LichRelics = (() => {
  const ashColors = ["#6e6970", "#91898b", "#49444e", "#aaa09b"];
  // На обеих иллюстрациях 160×203 центр камня (85, 112), отверстие ушка (75, 20).
  const gemX = 85 / 160, gemY = 112 / 203;
  const pendantWidth = boss => boss.h * 0.091;

  function worn(ctx, unit, motion, time) {
    const art = DWR.Assets.img["lich-amulet"];
    const point = DWR.ForgeMotion.lichChestPoint(unit, motion.pose, motion.poseT);
    const w = pendantWidth(unit);
    const h = w * art.naturalHeight / art.naturalWidth;
    ctx.save();
    ctx.translate(point.x, unit.y + point.y);
    // У трёхчетвертного силуэта дальняя половина цепи уходит под ворот раньше ближней.
    const direction = -unit.facing;
    const bailX = w * ((75 / 160) - gemX);
    const bailY = h * ((20 / 203) - gemY);
    ctx.beginPath();
    ctx.moveTo(-direction * w * 0.54, -w * 0.95);
    ctx.quadraticCurveTo(-direction * w * 0.33, bailY - w * 0.08, bailX, bailY);
    ctx.quadraticCurveTo(direction * w * 0.39, bailY - w * 0.13, direction * w * 0.72, -w * 1.08);
    ctx.strokeStyle = "#3e2d24"; ctx.lineWidth = 2.8; ctx.stroke();
    ctx.setLineDash([2.2, 1.4]);
    ctx.strokeStyle = "#ba9764"; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.shadowColor = unit.amuletSelected ? "#fff2c6" : unit.amuletExposed ? "#eeb95f" : "#241c1c";
    const pulse = unit.reduceMotion ? 0.5 : (1 + Math.sin(time * 3.5)) / 2;
    ctx.shadowBlur = unit.amuletSelected ? 8 : unit.amuletExposed ? 3 + 3 * pulse : 2;
    ctx.shadowOffsetY = unit.amuletExposed ? 0 : 1.5;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(art, -w * gemX, -h * gemY, w, h);
    ctx.restore();
  }

  function ashes(ctx, boss, floor, elapsed, reduced) {
    const fall = Math.min(1, elapsed / 1.25);
    ctx.save(); ctx.translate(boss.x, floor);
    for (let i = 0; i < 74; i++) {
      const spread = Math.sin(i * 43.1) * (12 + (i % 19) * 2.4);
      const progress = reduced ? 1 : Math.min(1, fall * fall + (i % 11) * 0.045);
      const y = -(1 - progress) * boss.h * ((i % 19) / 22) - (i % 6);
      ctx.fillStyle = ashColors[i % ashColors.length];
      ctx.fillRect(spread * (0.32 + progress * 0.68), y, 3 + i % 5, 2 + i % 3);
    }
    ctx.save();
    ctx.translate(-10, -2 - (reduced ? 0 : (1 - fall * fall) * boss.h * 0.85));
    ctx.rotate(-0.15 * fall);
    // Корона из первого кадра того же атласа, в масштабе головы Лича.
    const scale = boss.h / 132;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(DWR.Assets.img.lich, 164, 64, 27, 19, -13 * scale, -18 * scale, 27 * scale, 19 * scale);
    ctx.restore();
    const pose = DWR.ForgeMotion.lichWindowPose;
    const chest = DWR.ForgeMotion.lichChestPoint(boss, pose.pose, pose.poseT);
    const t = reduced ? 1 : fall * fall;
    const w = pendantWidth(boss);
    const art = DWR.Assets.img["lich-amulet-broken"];
    const h = w * art.naturalHeight / art.naturalWidth;
    ctx.translate((chest.x - boss.x) * (1 - t) + 37 * t, chest.y * (1 - t) - 7 * t);
    ctx.scale(1, 1 - 0.57 * t);
    ctx.rotate(-0.65 * fall);
    ctx.shadowColor = "#221b19"; ctx.shadowBlur = 2; ctx.shadowOffsetY = 2;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(art, -w * gemX, -h * gemY, w, h);
    ctx.restore();
  }

  return { worn, ashes };
})();
