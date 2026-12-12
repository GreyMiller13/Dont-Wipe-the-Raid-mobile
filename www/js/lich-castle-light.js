"use strict";
window.DWR = window.DWR || {};

DWR.LichCastleLight = (() => {
  // Трещины в каменной инкрустации Галереи короны, в координатах фона 1280×720.
  const seams = [
    [[67, 398], [69, 405], [75, 409], [76, 415], [86, 420], [90, 427]],
    [[678, 231], [679, 222], [686, 215], [692, 215], [697, 210], [698, 204]],
    [[1047, 344], [1052, 337], [1052, 332], [1065, 325], [1063, 318], [1072, 312]],
    [[1066, 426], [1068, 417], [1073, 405], [1081, 396], [1079, 390], [1084, 385]]
  ];

  function draw(ctx, room, time, reduce) {
    if (room.art !== "lich-castle-02" && room.art !== "lich-castle-13") return;
    const glow = reduce ? 0.72 : 0.72 + 0.12 * Math.sin(time * 1.1);
    ctx.save();
    ctx.globalAlpha *= glow;
    if (room.art === "lich-castle-02") {
      ctx.translate(268, 308);
      ctx.scale(172, 16);
      const underIce = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      underIce.addColorStop(0, "rgba(122, 232, 175, 0.42)");
      underIce.addColorStop(0.52, "rgba(77, 188, 130, 0.23)");
      underIce.addColorStop(1, "rgba(51, 147, 104, 0)");
      ctx.fillStyle = underIce;
      ctx.fillRect(-1, -1, 2, 2);
    } else {
      ctx.beginPath();
      for (const [[x, y], ...points] of seams) {
        ctx.moveTo(x, y);
        for (const [px, py] of points) ctx.lineTo(px, py);
      }
      ctx.strokeStyle = "rgba(107, 218, 145, 0.65)";
      ctx.shadowColor = "#6eed9c";
      ctx.shadowBlur = 5;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();
  }
  return { draw };
})();
