"use strict";
/* 渲染层：俯视冰道、大本营、冰壶、真实轨迹瞄准预览、扫冰/碰撞/庆祝粒子。
   全部 Canvas 手绘，原创美术（小猫爪印主题）。 */
const Render = {
  draw(ctx, game) {
    ctx.clearRect(0, 0, Rink.W, Rink.H);
    this.sheet(ctx);
    this.house(ctx);
    this.lines(ctx);
    if (game.phase === "aim" && game.turn === "red") this.aimGuide(ctx, game);
    for (const s of game.stones) this.trail(ctx, s);
    const sorted = [...game.stones].sort((a, b) => a.y - b.y);
    for (const s of sorted) this.stone(ctx, s, game);
    if (game.sweeping && game.activeStone) this.sweepFx(ctx, game.activeStone);
    this.particles(ctx, game);
    this.hud(ctx, game);
  },
  sheet(ctx) {
    const sh = Rink.sheet;
    const g = ctx.createLinearGradient(0, sh.y, sh.w, sh.y + sh.h);
    g.addColorStop(0, "#eef7ff"); g.addColorStop(0.45, "#d9ecfc"); g.addColorStop(1, "#bcdcf6");
    ctx.fillStyle = g;
    roundRect(ctx, sh.x, sh.y, sh.w, sh.h, 14); ctx.fill();
    ctx.save(); roundRect(ctx, sh.x, sh.y, sh.w, sh.h, 14); ctx.clip();
    // 冰面斜纹（打磨痕）
    ctx.strokeStyle = "rgba(140,180,220,0.15)"; ctx.lineWidth = 1;
    for (let x = sh.x + 24; x < sh.x + sh.w; x += 34) {
      ctx.beginPath(); ctx.moveTo(x, sh.y); ctx.lineTo(x - 18, sh.y + sh.h); ctx.stroke();
    }
    // 确定性冰晶微粒（伪随机固定种子，每帧一致不闪烁）
    let seed = 9726;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    for (let i = 0; i < 260; i++) {
      const x = sh.x + rnd() * sh.w, y = sh.y + rnd() * sh.h, r = 0.7 + rnd() * 1.7;
      ctx.fillStyle = rnd() < 0.5 ? "rgba(255,255,255,0.55)" : "rgba(150,195,235,0.28)";
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    }
    // 斜向冰面光泽
    const sheen = ctx.createLinearGradient(sh.x, sh.y, sh.x + sh.w, sh.y + sh.h);
    sheen.addColorStop(0.32, "rgba(255,255,255,0)");
    sheen.addColorStop(0.5, "rgba(255,255,255,0.20)");
    sheen.addColorStop(0.68, "rgba(255,255,255,0)");
    ctx.fillStyle = sheen; ctx.fillRect(sh.x, sh.y, sh.w, sh.h);
    // 左侧小屋装饰（原创手绘：屋顶+猫耳烟囱+爪印门），填补空白冰面
    ctx.save(); ctx.translate(150, 148); ctx.globalAlpha = 0.16;
    ctx.fillStyle = "#2f6fd0";
    ctx.beginPath(); ctx.moveTo(-58, 6); ctx.lineTo(0, -52); ctx.lineTo(58, 6); ctx.closePath(); ctx.fill();
    ctx.fillRect(-44, 6, 88, 58);
    ctx.beginPath(); ctx.moveTo(26, -38); ctx.lineTo(34, -62); ctx.lineTo(44, -40); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ffffff"; roundRect(ctx, -15, 26, 30, 38, 13); ctx.fill();
    ctx.fillStyle = "#f5c542";
    ctx.beginPath(); ctx.ellipse(0, 48, 7, 5.4, 0, 0, 7); ctx.fill();
    for (const [tx, ty] of [[-8.6, 38], [-3, 34.6], [3, 34.6], [8.6, 38]]) {
      ctx.beginPath(); ctx.ellipse(tx, ty, 2.6, 3.4, 0, 0, 7); ctx.fill();
    }
    ctx.restore();
    ctx.save(); ctx.fillStyle = "rgba(47,111,208,0.30)"; ctx.font = "bold 15px sans-serif";
    ctx.textAlign = "center"; ctx.fillText("九的小屋", 150, 240); ctx.restore();
    // 小猫爪印水印（原创装饰）
    ctx.fillStyle = "rgba(90,140,200,0.13)";
    for (const [px, py, r] of [[210, 170, -0.4], [330, 452, 0.3], [470, 150, -0.2], [560, 470, 0.45]]) {
      ctx.save(); ctx.translate(px, py); ctx.rotate(r); ctx.scale(1.6, 1.6);
      ctx.beginPath(); ctx.ellipse(0, 8, 11, 8.5, 0, 0, 7); ctx.fill();
      for (const [tx, ty] of [[-13, -3], [-5, -9], [4, -9], [12, -3]]) {
        ctx.beginPath(); ctx.ellipse(tx, ty, 4.2, 5.6, 0, 0, 7); ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
    ctx.strokeStyle = "#9dbfdd"; ctx.lineWidth = 2;
    roundRect(ctx, sh.x, sh.y, sh.w, sh.h, 14); ctx.stroke();
    // 踏板 hack
    ctx.fillStyle = "#33475e";
    roundRect(ctx, Rink.hackX - 26, Rink.centerY - 30, 16, 60, 5); ctx.fill();
    ctx.fillStyle = "#5b7a9c"; ctx.font = "12px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("踏板", Rink.hackX - 18, Rink.centerY + 52);
  },
  house(ctx) {
    const h = Rink.house;
    const rings = [
      [h.rOuter, "#1f6fe0", "#0f4fae"], [h.rMid, "#ffffff", "#dcecfa"],
      [h.rInner, "#f03030", "#b80f1e"], [h.rButton, "#fff7d6", "#f5c542"],
    ];
    for (const [r, c1, c2] of rings) {
      const g = ctx.createRadialGradient(h.x - r * 0.3, h.y - r * 0.35, r * 0.15, h.x, h.y, r);
      g.addColorStop(0, c1); g.addColorStop(1, c2);
      ctx.beginPath(); ctx.arc(h.x, h.y, r, 0, 7); ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = "rgba(30,60,100,0.28)"; ctx.lineWidth = 1.5; ctx.stroke();
    }
    // 中心小爪印（主题细节）
    ctx.save(); ctx.translate(h.x, h.y); ctx.fillStyle = "rgba(16,35,59,0.75)";
    ctx.beginPath(); ctx.ellipse(0, 3.4, 5.2, 4.1, 0, 0, 7); ctx.fill();
    for (const [tx, ty] of [[-6.4, -1.6], [-2.2, -4.6], [2.2, -4.6], [6.4, -1.6]]) {
      ctx.beginPath(); ctx.ellipse(tx, ty, 1.9, 2.6, 0, 0, 7); ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = "rgba(16,35,59,0.55)"; ctx.font = "bold 13px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("大本营", h.x, h.y - h.rOuter - 10);
  },
  lines(ctx) {
    const sh = Rink.sheet;
    ctx.lineWidth = 3;
    const vline = (x, color, label, dash) => {
      ctx.strokeStyle = color; ctx.setLineDash(dash || []);
      ctx.beginPath(); ctx.moveTo(x, sh.y + 6); ctx.lineTo(x, sh.y + sh.h - 6); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = color; ctx.font = "12px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(label, x, sh.y + sh.h + 22);
    };
    vline(Rink.nearHogX, "#7fa8cc", "前掷线");
    vline(Rink.farHogX, "#d93a3a", "远端前掷线");
    vline(Rink.house.x, "rgba(16,35,59,0.35)", "中心线", [6, 6]);
    vline(Rink.backLineX, "#7fa8cc", "底线");
    ctx.strokeStyle = "rgba(16,35,59,0.28)"; ctx.lineWidth = 2; ctx.setLineDash([8, 7]);
    ctx.beginPath(); ctx.moveTo(sh.x + 8, Rink.centerY); ctx.lineTo(sh.x + sh.w - 8, Rink.centerY); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(47,111,208,0.55)"; ctx.font = "12px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("自由防守区", (Rink.farHogX + Rink.house.x - Rink.house.rOuter) / 2 + 30, sh.y + 26);
  },
  /* 瞄准预览：用真实物理模拟整条轨迹（含弧线与碰撞），虚线点 + 落点标记。
     预览长度按力度截断后段，保留一点判断空间。 */
  aimGuide(ctx, game) {
    const sim = game.stones.map(s => ({ ...s, trail: [] }));
    const s = makeStone("red", Rink.releaseX, Rink.centerY);
    const a = game.aimDeg * Math.PI / 180, v = powerToSpeed(game.power);
    s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v;
    s.spin = game.spin; s.thrown = true; s.moving = true;
    sim.push(s);
    const pts = [{ x: s.x, y: s.y }];
    for (let i = 0; i < 320 && sim.some(x => x.moving); i++) {
      stepPhysics(sim, 1 / 30, null);
      if (i % 2 === 0) pts.push({ x: s.x, y: s.y });
    }
    ctx.save();
    const ratio = game.armedSkill === "precision" ? 1 : Meta.previewRatio();
    const show = Math.max(8, Math.floor(pts.length * ratio));
    for (let i = 1; i < show; i++) {
      const t = i / pts.length;
      ctx.beginPath(); ctx.arc(pts[i].x, pts[i].y, 4.6 - t * 2, 0, 7);
      ctx.fillStyle = `rgba(240,48,48,${0.95 - t * 0.5})`; ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 1.2; ctx.stroke();
    }
    // 预计落点：半透明幽灵壶 + 猫爪印 + 量化标注（距中心/力度/预计得分）
    const end = pts[pts.length - 1];
    ctx.globalAlpha = 0.5;
    this.stoneShape(ctx, end.x, end.y, "red", 0.5, false);
    ctx.globalAlpha = 1;
    ctx.save(); ctx.translate(end.x, end.y); ctx.fillStyle = "rgba(184,15,30,0.92)";
    ctx.beginPath(); ctx.ellipse(0, 4, 7, 5.4, 0, 0, 7); ctx.fill();
    for (const [tx, ty] of [[-8.6, -2], [-3, -6], [3, -6], [8.6, -2]]) {
      ctx.beginPath(); ctx.ellipse(tx, ty, 2.6, 3.4, 0, 0, 7); ctx.fill();
    }
    ctx.restore();
    const inPlay = sim.filter(x => !isOutOfPlay(x) && inHouse(x))
      .sort((a, b) => distToButton(a) - distToButton(b));
    let estPts = 0;
    if (inPlay.length && inPlay[0].team === "red") {
      const opp = inPlay.find(x => x.team === "blue");
      const limit = opp ? distToButton(opp) : Infinity;
      estPts = inPlay.filter(x => x.team === "red" && distToButton(x) < limit).length;
    }
    const label = `距中心 ${Math.round(distToButton(s) / 10) * 10} · 力度 ${Math.round(game.power)}%` +
      (estPts > 0 ? ` · 预计 +${estPts} 分` : "");
    ctx.font = "bold 14px sans-serif";
    const tw = ctx.measureText(label).width + 18;
    const lx = Math.max(Rink.sheet.x + 4, Math.min(end.x - tw / 2, Rink.sheet.x + Rink.sheet.w - tw - 4));
    const ly = end.y > Rink.centerY ? end.y - Rink.stoneR - 42 : end.y + Rink.stoneR + 12;
    ctx.fillStyle = "rgba(13,31,54,0.92)"; roundRect(ctx, lx, ly, tw, 26, 8); ctx.fill();
    ctx.strokeStyle = "#f5c542"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = "#ffd964"; ctx.textAlign = "center";
    ctx.fillText(label, lx + tw / 2, ly + 18);
    ctx.restore();
    // 待投冰壶（带呼吸高光）
    const pulse = 0.5 + 0.5 * Math.sin(Date.now() / 320);
    ctx.save();
    ctx.beginPath(); ctx.arc(Rink.releaseX, Rink.centerY, Rink.stoneR + 5 + pulse * 3, 0, 7);
    ctx.strokeStyle = `rgba(245,197,66,${0.35 + pulse * 0.4})`; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.restore();
    this.stoneShape(ctx, Rink.releaseX, Rink.centerY, "red", game.spin > 0 ? 0.5 : -0.5, true);
    ctx.fillStyle = "rgba(16,35,59,0.65)"; ctx.font = "13px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(game.spin > 0 ? "右旋 ↻" : "左旋 ↺", Rink.releaseX, Rink.centerY + 44);
  },
  trail(ctx, s) {
    if (s.trail.length < 2) return;
    ctx.save();
    for (let i = 1; i < s.trail.length; i++) {
      ctx.strokeStyle = `rgba(120,170,225,${0.05 + 0.2 * i / s.trail.length})`;
      ctx.lineWidth = Rink.stoneR * 1.5 * i / s.trail.length;
      ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(s.trail[i - 1].x, s.trail[i - 1].y);
      ctx.lineTo(s.trail[i].x, s.trail[i].y); ctx.stroke();
    }
    ctx.restore();
  },
  stone(ctx, s, game) {
    const isActive = game.activeStone === s;
    this.stoneShape(ctx, s.x, s.y, s.team, s.angle, isActive);
    if (game.phase === "aim" && inHouse(s)) {
      ctx.fillStyle = "rgba(16,35,59,0.5)"; ctx.font = "11px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(Math.round(distToButton(s) / 10) + "", s.x, s.y - Rink.stoneR - 6);
    }
  },
  stoneShape(ctx, x, y, team, angle, highlight) {
    const r = Rink.stoneR;
    ctx.save(); ctx.translate(x, y);
    // 投影
    ctx.beginPath(); ctx.ellipse(3.5, 6.5, r * 1.02, r * 0.94, 0, 0, 7);
    ctx.fillStyle = "rgba(16,35,59,0.38)"; ctx.fill();
    // 花岗岩壶身
    const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.2, 0, 0, r);
    g.addColorStop(0, "#ffffff"); g.addColorStop(0.55, "#d3dde8"); g.addColorStop(1, "#879cb2");
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = highlight ? (team === "red" ? Meta.skin().glow : "#f5c542") : "#5f748c"; ctx.lineWidth = highlight ? 3 : 1.6; ctx.stroke();
    // 队色环
    const cg = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r * 0.7);
    if (team === "red") { const sk = Meta.skin(); cg.addColorStop(0, sk.ring[0]); cg.addColorStop(1, sk.ring[1]); }
    else { cg.addColorStop(0, "#5b93e6"); cg.addColorStop(1, "#2563b8"); }
    ctx.beginPath(); ctx.arc(0, 0, r * 0.68, 0, 7); ctx.fillStyle = cg; ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = 1; ctx.stroke();
    // 手柄
    ctx.rotate(angle);
    ctx.fillStyle = "rgba(16,35,59,0.25)";
    roundRect(ctx, -r * 0.52, -1.6, r * 1.04, 6.8, 3.4); ctx.fill();
    const hg = ctx.createLinearGradient(0, -4, 0, 4);
    hg.addColorStop(0, "#ffffff"); hg.addColorStop(1, "#c9d6e4");
    ctx.fillStyle = hg;
    roundRect(ctx, -r * 0.52, -3.4, r * 1.04, 6.8, 3.4); ctx.fill();
    ctx.strokeStyle = "rgba(16,35,59,0.35)"; ctx.lineWidth = 1; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 3.2, 0, 7); ctx.fillStyle = "#10233b"; ctx.fill();
    ctx.rotate(-angle);
    // 壶身高光
    ctx.beginPath(); ctx.ellipse(-r * 0.38, -r * 0.48, r * 0.34, r * 0.18, -0.6, 0, 7);
    ctx.fillStyle = "rgba(255,255,255,0.75)"; ctx.fill();
    ctx.restore();
  },
  sweepFx(ctx, s) {
    const sp = stoneSpeed(s); if (sp < 8) return;
    const ux = s.vx / sp, uy = s.vy / sp, px = -uy, py = ux;
    const fx = s.x + ux * (Rink.stoneR + 16), fy = s.y + uy * (Rink.stoneR + 16);
    ctx.save();
    const g = ctx.createRadialGradient(fx, fy, 2, fx, fy, 52);
    g.addColorStop(0, "rgba(255,240,180,0.85)"); g.addColorStop(1, "rgba(255,240,180,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(fx, fy, 52, 0, 7); ctx.fill();
    // 刷毛（摆动更明显）+ 冰屑飞溅
    ctx.strokeStyle = "#e8a81c"; ctx.lineWidth = 3.2; ctx.lineCap = "round";
    for (let i = -3; i <= 3; i++) {
      const wob = Math.sin(Date.now() / 22 + i * 1.3) * 10;
      ctx.beginPath();
      ctx.moveTo(fx + px * i * 7 - ux * 6, fy + py * i * 7 - uy * 6);
      ctx.lineTo(fx + px * (i * 7 + wob) + ux * 22, fy + py * (i * 7 + wob) + uy * 22);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    for (let i = 0; i < 10; i++) {
      const t = (Date.now() / 9 + i * 37) % 60;
      ctx.beginPath();
      ctx.arc(fx + px * ((i * 53) % 44 - 22) + ux * t * 0.5,
              fy + py * ((i * 53) % 44 - 22) + uy * t * 0.5 - t * 0.22,
              1.8, 0, 7); ctx.fill();
    }
    ctx.fillStyle = "#b8860b"; ctx.font = "bold 18px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("扫冰中！", s.x, s.y - Rink.stoneR - 24);
    ctx.restore();
  },
  particles(ctx, game) {
    if (!game.particles) return;
    ctx.save();
    for (const p of game.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      if (p.paw) { // 庆祝小爪印
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot || 0); ctx.scale(p.size / 10, p.size / 10);
        ctx.beginPath(); ctx.ellipse(0, 3, 6, 4.8, 0, 0, 7); ctx.fill();
        for (const [tx, ty] of [[-7, -2], [-2.4, -5.4], [2.4, -5.4], [7, -2]]) {
          ctx.beginPath(); ctx.ellipse(tx, ty, 2.2, 3, 0, 0, 7); ctx.fill();
        }
        ctx.restore();
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
      }
    }
    ctx.restore();
  },
  hud(ctx, game) {
    ctx.fillStyle = "#10233b"; ctx.font = "bold 19px sans-serif"; ctx.textAlign = "left";
    ctx.fillText(`🏟️ 小屋杯 · 第 ${game.end} 局 / 共 10 局`, 40, 44);
    ctx.font = "15px sans-serif"; ctx.fillStyle = "#3c5878";
    const turnText = game.phase === "over" ? "比赛结束"
      : game.phase === "moving" ? (game.turn === "red" ? "你的冰壶滑行中" : "AI 冰壶滑行中")
      : game.phase === "endPause" ? "本局计分中"
      : game.turn === "red" ? "轮到你投壶（红队）" : "AI 投壶中（蓝队）";
    ctx.fillText(turnText, 40, 68);
    ctx.textAlign = "right"; ctx.font = "bold 19px sans-serif"; ctx.fillStyle = "#10233b";
    ctx.fillText(`你 ${game.total.red} : ${game.total.blue} AI`, Rink.W - 40, 44);
    ctx.font = "14px sans-serif"; ctx.fillStyle = "#3c5878";
    ctx.fillText(game.message || "", Rink.W - 40, 68);
    ctx.textAlign = "left"; ctx.font = "bold 14px sans-serif"; ctx.fillStyle = "#b8860b";
    ctx.fillText(`🪙 ${Meta.data.coins} 金币 · 成就 ${Meta.data.achievements.length}/${Meta.ACHIEVEMENTS.length}` +
      (game.intent ? ` · 意图：${game.intentLabel}` : ""), 40, Rink.H - 18);
    ctx.textAlign = "right"; ctx.fillStyle = "#3c5878"; ctx.font = "13px sans-serif";
    ctx.fillText(`皮肤：${Meta.skin().name} · 技能剩余 强扫${game.skills.sweep} 精准${game.skills.precision} 定心${game.skills.steady}`, Rink.W - 40, Rink.H - 18);
  },
};
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
