"use strict";
/* 主逻辑：比赛状态机（10 局、轮流投壶、计分、后手轮换、自由防守区、加赛）、
   玩家输入（键盘/鼠标/滑杆）、AI 调度、扫冰。 */
const canvas = document.getElementById("rink");
const ctx = canvas.getContext("2d");

const game = {
  phase: "aim",            // aim | moving | endPause | over
  end: 1, turn: "red", hammer: "blue", // 首局 AI 后手，玩家先投
  stones: [], activeStone: null,
  stonesLeft: { red: 8, blue: 8 },
  thrownThisEnd: 0,
  scores: [], total: { red: 0, blue: 0 },
  aimDeg: 0, power: 42, spin: 1,
  sweeping: false, sweepKey: false, sweepMouse: false, aiSweep: false,
  message: "瞄准后按空格投壶",
  particles: [],
  snapshot: null, aiTimer: 0, pauseTimer: 0,
  difficulty: "normal",
  intent: "draw", intentLabel: "进营 Draw", predictLabel: "",
  skills: { sweep: 1, precision: 1, steady: 1 },       // 玩家技能：每场各 1 次
  aiSkills: { sweep: 1, precision: 1 },                // AI 对应技能，防无解
  armedSkill: null, sweptThisThrow: false, maxDeficit: 0,
};

/* 粒子：碰撞冰屑 + 得分庆祝爪印 */
function spawnParticles(x, y, n, colors, paw) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = paw ? 30 + Math.random() * 90 : 40 + Math.random() * 170;
    game.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (paw ? 70 : 30),
      size: paw ? 9 + Math.random() * 8 : 1.4 + Math.random() * 2.4,
      color: colors[i % colors.length], paw: !!paw, rot: Math.random() * 6.3,
      life: 0, maxLife: paw ? 1.6 + Math.random() : 0.45 + Math.random() * 0.4,
    });
  }
  if (game.particles.length > 260) game.particles.splice(0, game.particles.length - 260);
}
function stepParticles(dt) {
  for (const p of game.particles) {
    p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += (p.paw ? 55 : 260) * dt; p.vx *= 0.985;
  }
  game.particles = game.particles.filter(p => p.life < p.maxLife);
}
Phys.onCollide = (x, y, strength) => {
  Sound.collide(strength);
  if (strength > 0.12) spawnParticles(x, y, Math.round(4 + strength * 12),
    ["#ffffff", "#cfe6fb", "#f5c542"], false);
};
function newMatch() {
  game.end = 1; game.hammer = "blue";
  game.skills = { sweep: 1, precision: 1, steady: 1 };
  game.aiSkills = { sweep: 1, precision: 1 };
  game.armedSkill = null; game.maxDeficit = 0;
  game.scores = []; game.total = { red: 0, blue: 0 };
  startEnd();
  UI.hideBanner();
}
function startEnd() {
  game.stones = []; game.activeStone = null;
  game.stonesLeft = { red: 8, blue: 8 };
  game.thrownThisEnd = 0;
  game.turn = game.hammer === "red" ? "blue" : "red"; // 非后手先投
  game.phase = "aim";
  game.message = game.end > 10 ? "加赛局！" : `第 ${game.end} 局开始`;
  maybeAiTurn();
}
function throwStone(team, angleDeg, power, spin) {
  // 自由防守区执法需要投前快照
  game.snapshot = game.stones.map(s => ({ ...s, trail: [] }));
  const s = makeStone(team, Rink.releaseX, Rink.centerY);
  const a = angleDeg * Math.PI / 180, v = powerToSpeed(power);
  s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v;
  s.spin = spin; s.thrown = true; s.moving = true;
  game.stones.push(s);
  game.activeStone = s;
  game.stonesLeft[team]--;
  game.thrownThisEnd++;
  game.phase = "moving";
  Sound.throwStone();
  spawnParticles(Rink.releaseX, Rink.centerY, 8, ["#ffffff", "#cfe6fb"], false);
  game.aiSweep = team === "blue" && Math.random() < 0.55;
  game.sweptThisThrow = false;
  if (team === "red") {
    Phys.activeSweepFriction = Meta.sweepFriction() * (game.armedSkill === "sweep" ? 0.7 : 1);
    if (game.armedSkill) {
      game.skills[game.armedSkill]--;
      const a = Meta.unlock("skill_user");
      if (a) toast(`🏅 成就解锁：${a.icon} ${a.name} +20 金币`);
      game.armedSkill = null;
    }
  } else if (game.aiSkills.sweep > 0 && Math.random() < 0.3) {
    game.aiSkills.sweep--; game.aiSweep = true;
    Phys.activeSweepFriction = Phys.sweepFriction * 0.7;
    game.message = "AI 使用技能：强力扫冰！";
  } else Phys.activeSweepFriction = Phys.sweepFriction;
  game.message = team === "red" ? "冰壶滑行中…按住 S 扫冰！" : game.message;
}
function playerThrow() {
  if (game.phase !== "aim" || game.turn !== "red") return;
  throwStone("red", game.aimDeg, game.power, game.spin);
}
function maybeAiTurn() {
  if (game.phase === "aim" && game.turn === "blue") game.aiTimer = 0.9;
}
function settleThrow() {
  const thrown = game.activeStone;
  // 1) 自由防守区：本局前 4 壶内，对方守卫被击出 -> 恢复局面，投掷壶移出
  if (game.thrownThisEnd <= 4 && game.snapshot) {
    const guards = game.snapshot.filter(s => s.team !== thrown.team && inFreeGuardZone(s));
    // 守卫被击出界（移出比赛）才算犯规；被撞进大本营仍在场内，不犯规
    const guardGone = guards.some(g => {
      const now = game.stones.find(s => s.id === g.id);
      return !now || isOutOfPlay(now);
    });
    if (guardGone) {
      game.stones = game.snapshot.map(s => ({ ...s, vx: 0, vy: 0, moving: false, thrown: false }));
      game.message = "自由防守区犯规！守卫恢复，投掷壶移出";
      finishTurn(); return;
    }
  }
  // 2) 出界壶移出
  game.stones = game.stones.filter(s => !isOutOfPlay(s));
  // 3) 前掷线犯规：投掷壶未过远端前掷线且未碰到任何壶
  if (thrown && game.stones.includes(thrown) &&
      thrown.x < Rink.farHogX && !thrown.hitSomething) {
    game.stones = game.stones.filter(s => s !== thrown);
    game.message = "未过前掷线，冰壶移出";
  }
  for (const s of game.stones) { s.thrown = false; s.trail = []; }
  Phys.activeSweepFriction = null;
  if (thrown && thrown.team === "red" && game.stones.includes(thrown)) {
    if (inHouse(thrown)) award("first_draw");
    if (distToButton(thrown) <= Rink.house.rButton + Rink.stoneR) award("button");
    if (game.sweptThisThrow && inHouse(thrown)) award("sweep_save");
  }
  if (thrown && thrown.team === "red" && game.snapshot) {
    const before = game.snapshot.filter(x => x.team === "blue").length;
    const after = game.stones.filter(x => x.team === "blue").length;
    if (after < before) award("takeout");
  }
  game.activeStone = null;
  finishTurn();
}
function finishTurn() {
  game.activeStone = null; game.sweeping = false;
  if (game.stonesLeft.red === 0 && game.stonesLeft.blue === 0) { scoreEnd(); return; }
  game.turn = game.turn === "red" ? "blue" : "red";
  game.phase = "aim";
  if (game.turn === "red") game.message = "轮到你：瞄准、定力度、投壶";
  maybeAiTurn();
}
function scoreEnd() {
  const inPlay = game.stones.filter(inHouse)
    .sort((a, b) => distToButton(a) - distToButton(b));
  let red = 0, blue = 0;
  if (inPlay.length) {
    const winner = inPlay[0].team;
    const oppBest = inPlay.find(s => s.team !== winner);
    const limit = oppBest ? distToButton(oppBest) : Infinity;
    const pts = inPlay.filter(s => s.team === winner && distToButton(s) < limit).length;
    if (winner === "red") red = pts; else blue = pts;
    game.hammer = winner === "red" ? "blue" : "red"; // 得分方下局先手
  }
  if (game.end <= 10) game.scores[game.end - 1] = { red, blue };
  game.total.red += red; game.total.blue += blue;
  const blank = red === 0 && blue === 0;
  game.maxDeficit = Math.max(game.maxDeficit, game.total.blue - game.total.red);
  if (red >= 3) award("big_end");
  if (game.stones.filter(x => x.team === "red" && inFreeGuardZone(x)).length >= 2) award("blank_guard");
  const coinMsg = red > 0 ? Meta.earn(red * 10, "本局得分") : "";
  game.message = blank ? "空白局，后手不变"
    : `${red > 0 ? "你" : "AI"} 本局得 ${Math.max(red, blue)} 分`;
  UI.showBanner(`第 ${game.end} 局结束\n${game.message}\n总分 你 ${game.total.red} : ${game.total.blue} AI${coinMsg ? "\n🪙 " + coinMsg : ""}`);
  if (red > 0) { Sound.score(true); spawnParticles(Rink.house.x, Rink.house.y, 42, ["#f5c542", "#d93a3a", "#ffffff"], true); }
  else if (blue > 0) Sound.score(false);
  game.phase = "endPause"; game.pauseTimer = 2.6;
}
function afterEndPause() {
  UI.hideBanner();
  if (game.end >= 10 && game.total.red !== game.total.blue) {
    game.phase = "over";
    const win = game.total.red > game.total.blue;
    Meta.data.matches++;
    if (win) {
      Meta.data.wins++; Meta.earn(50, "赢下比赛");
      award("first_win");
      if (game.total.blue === 0) award("shutout");
      if (game.maxDeficit >= 3) award("comeback");
      if (game.difficulty === "hard") award("hard_win");
    }
    Meta.save();
    UI.showBanner(win ? `🏆 你赢了！\n${game.total.red} : ${game.total.blue}\n小黑猫为你骄傲`
                      : `AI 获胜\n${game.total.red} : ${game.total.blue}\n再来一局？`);
    if (win) { Sound.win(); spawnParticles(Rink.house.x, Rink.house.y, 70, ["#f5c542", "#d93a3a", "#2f6fd0", "#ffffff"], true); }
    game.message = "比赛结束，点「新比赛」再来";
    return;
  }
  game.end++;
  startEnd();
}

/* ---------- 主循环 ---------- */
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - lastT) / 1000); lastT = now;
  if (game.frozen) { Render.draw(ctx, game); UI.render(game); requestAnimationFrame(frame); return; }
  if (game.phase === "moving") {
    game.sweeping = (game.activeStone && game.activeStone.team === "red" &&
                     (game.sweepKey || game.sweepMouse)) ||
                    (game.activeStone && game.activeStone.team === "blue" && game.aiSweep);
    if (game.sweeping && game.activeStone.team === "red") game.sweptThisThrow = true;
    stepPhysics(game.stones, dt, game.sweeping ? game.activeStone.team : null);
    if (!game.stones.some(s => s.moving)) settleThrow();
  } else if (game.phase === "aim" && game.turn === "blue") {
    game.aiTimer -= dt;
    if (game.aiTimer <= 0) {
      const plan = AI.decide(game.stones, game.difficulty, game.stonesLeft.blue, game.thrownThisEnd);
      game.message = plan.label;
      throwStone("blue", plan.angleDeg, plan.power, plan.spin);
    }
  } else if (game.phase === "endPause") {
    game.pauseTimer -= dt;
    if (game.pauseTimer <= 0) afterEndPause();
  }
  stepParticles(dt);
  const fastest = game.stones.reduce((m, s) => Math.max(m, stoneSpeed(s)), 0);
  Sound.update(game.phase === "moving" ? fastest : 0, !!game.sweeping);
  Render.draw(ctx, game);
  UI.render(game);
  requestAnimationFrame(frame);
}

/* ---------- 输入 ---------- */
UI.init();
addEventListener("pointerdown", () => Sound.init(), { once: false });
addEventListener("keydown", () => Sound.init());
const muteBtn = document.getElementById("btn-mute");
if (muteBtn) muteBtn.addEventListener("click", () => {
  Sound.init();
  Sound.setMuted(!Sound.muted);
  muteBtn.textContent = Sound.muted ? "🔇 音效关" : "🔊 音效开";
  if (!Sound.muted) Sound.click();
});
const aimEl = document.getElementById("aim"), powerEl = document.getElementById("power");
aimEl.addEventListener("input", () => { game.aimDeg = parseFloat(aimEl.value); updatePredict(); });
powerEl.addEventListener("input", () => { game.power = parseFloat(powerEl.value); updatePredict(); });
document.getElementById("btn-throw").addEventListener("click", playerThrow);
document.getElementById("btn-new").addEventListener("click", newMatch);
document.getElementById("spin-left").addEventListener("click", () => { game.spin = -1; });
document.getElementById("spin-right").addEventListener("click", () => { game.spin = 1; });
document.getElementById("difficulty").addEventListener("change", (e) => {
  game.difficulty = e.target.value;
  game.message = "AI 难度已切换";
});
const sweepBtn = document.getElementById("btn-sweep");
sweepBtn.addEventListener("pointerdown", () => { game.sweepMouse = true; });
addEventListener("pointerup", () => { game.sweepMouse = false; });
/* 指针输入：瞄准阶段拖拽定方向+力度（触控/鼠标一致，松手保留，按投壶键发出）；
   滑行阶段按住冰面扫冰。 */
let dragging = false;
function canvasPoint(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * Rink.W / r.width,
           y: (e.clientY - r.top) * Rink.H / r.height };
}
function dragAim(e) {
  const { x: mx, y: my } = canvasPoint(e);
  if (mx > Rink.releaseX + 40) {
    const deg = Math.atan2(my - Rink.centerY, mx - Rink.releaseX) * 180 / Math.PI;
    game.aimDeg = Math.max(-12, Math.min(12, deg));
    // 拖拽距离映射力度：近=轻推守卫，远=大力击打
    const dist = Math.hypot(mx - Rink.releaseX, my - Rink.centerY);
    if (e.pointerType === "touch" || dragging) {
      game.power = Math.max(5, Math.min(100, Math.round((dist - 120) / 6.4)));
    }
  }
}
canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture && e.pointerId !== undefined && canvas.setPointerCapture(e.pointerId);
  if (game.phase === "moving") game.sweepMouse = true;
  else if (game.phase === "aim" && game.turn === "red") { dragging = true; dragAim(e); }
});
canvas.addEventListener("pointermove", (e) => {
  if (game.phase !== "aim" || game.turn !== "red") return;
  if (e.pointerType === "mouse" && !dragging) { // 鼠标悬停只瞄方向，不改力度
    const { x: mx, y: my } = canvasPoint(e);
    if (mx > Rink.releaseX + 60) {
      const deg = Math.atan2(my - Rink.centerY, mx - Rink.releaseX) * 180 / Math.PI;
      game.aimDeg = Math.max(-12, Math.min(12, deg));
    }
  } else if (dragging) dragAim(e);
});
addEventListener("pointerup", () => { dragging = false; });
canvas.addEventListener("pointercancel", () => { dragging = false; game.sweepMouse = false; });
addEventListener("keydown", (e) => {
  if (e.code === "Space") { e.preventDefault(); playerThrow(); }
  else if (e.key === "ArrowLeft") game.aimDeg = Math.max(-12, game.aimDeg - 0.4);
  else if (e.key === "ArrowRight") game.aimDeg = Math.min(12, game.aimDeg + 0.4);
  else if (e.key === "ArrowUp") { e.preventDefault(); game.power = Math.min(100, game.power + 2); }
  else if (e.key === "ArrowDown") { e.preventDefault(); game.power = Math.max(0, game.power - 2); }
  else if (e.key === "q" || e.key === "Q") game.spin = -1;
  else if (e.key === "e" || e.key === "E") game.spin = 1;
  else if (e.key === "s" || e.key === "S") game.sweepKey = true;
});
addEventListener("keyup", (e) => {
  if (e.key === "s" || e.key === "S") game.sweepKey = false;
});


/* ---------- 成就提示 / 投壶意图 / 技能 / 商店 ---------- */
function toast(text) {
  const el = document.getElementById("meta-toast");
  if (el) el.textContent = text;
  game.message = text;
}
function award(id) {
  const a = Meta.unlock(id);
  if (a) toast(`🏅 成就解锁：${a.icon} ${a.name} +20 金币`);
}
const INTENTS = {
  guard:   { label: "守卫 Guard" },
  draw:    { label: "进营 Draw" },
  freeze:  { label: "贴壶 Freeze" },
  takeout: { label: "击打 Takeout" },
};
function applyIntent(name) {
  game.intent = name; game.intentLabel = INTENTS[name].label;
  document.querySelectorAll(".intent-btn").forEach(b =>
    b.classList.toggle("active", b.dataset.intent === name));
  const blues = game.stones.filter(x => x.team === "blue" && (inHouse(x) || inFreeGuardZone(x)))
    .sort((a, b) => distToButton(a) - distToButton(b));
  let plan = null;
  if (name === "guard") plan = AI.aimAt(Rink.house.x - 173, Rink.centerY, 0, game.spin);
  else if (name === "draw") plan = AI.aimAt(Rink.house.x - 10, Rink.centerY, 4, game.spin);
  else if (name === "freeze" && blues.length) plan = AI.aimAt(blues[0].x - 46, blues[0].y, 6, game.spin);
  else if (name === "takeout" && blues.length) plan = AI.aimAt(blues[0].x, blues[0].y, 150, game.spin);
  if (plan) { game.aimDeg = Math.max(-12, Math.min(12, plan.angleDeg)); game.power = Math.round(plan.power); }
  else if (name === "freeze" || name === "takeout") toast("场上暂无对方壶，先进营占位");
  updatePredict();
}
/* 落点预测分类：真实物理模拟一遍，只报区域（定心技能/强化报精确距离） */
function updatePredict() {
  const sim = game.stones.map(x => ({ ...x, trail: [] }));
  const s = makeStone("red", Rink.releaseX, Rink.centerY);
  const a = game.aimDeg * Math.PI / 180, v = powerToSpeed(game.power);
  s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v;
  s.spin = game.spin; s.thrown = true; s.moving = true;
  sim.push(s);
  for (let i = 0; i < 320 && sim.some(x => x.moving); i++) stepPhysics(sim, 1 / 30, null);
  const hitBlue = sim.some(x => x.team === "blue" && isOutOfPlay(x));
  let zone;
  if (isOutOfPlay(s)) zone = "出界（移出）";
  else if (s.x < Rink.farHogX && !s.hitSomething) zone = "未过前掷线（移出）";
  else if (distToButton(s) <= Rink.house.rButton + Rink.stoneR) zone = "中心圈 🎯";
  else if (inHouse(s)) zone = "大本营内";
  else if (inFreeGuardZone(s)) zone = "自由防守区（守卫）";
  else zone = "营外";
  const exact = game.armedSkill === "steady" || Meta.data.upgrades.steady > 0;
  // 预判量化：距中心（定心技能/强化给精确值，否则约数）+ 力度% + 若现在结算的预计得分
  const inPlay = sim.filter(x => !isOutOfPlay(x) && inHouse(x))
    .sort((a, b) => distToButton(a) - distToButton(b));
  let estPts = 0;
  if (inPlay.length && inPlay[0].team === "red") {
    const opp = inPlay.find(x => x.team === "blue");
    const limit = opp ? distToButton(opp) : Infinity;
    estPts = inPlay.filter(x => x.team === "red" && distToButton(x) < limit).length;
  }
  const dist = Math.round(distToButton(s));
  game.predictLabel = `预计落点：${zone}` +
    (hitBlue ? " · 可击飞对方壶 💥" : "") +
    (!isOutOfPlay(s) ? ` · 距中心 ${exact ? dist : "约" + Math.round(dist / 10) * 10}` : "") +
    ` · 力度 ${Math.round(game.power)}%` +
    (estPts > 0 ? ` · 预计得分 +${estPts}` : "") +
    ` · 意图 ${game.intentLabel}`;
}
document.querySelectorAll(".intent-btn").forEach(b =>
  b.addEventListener("click", () => { Sound.init(); applyIntent(b.dataset.intent); }));
for (const [id, key] of [["skill-sweep", "sweep"], ["skill-precision", "precision"], ["skill-steady", "steady"]]) {
  document.getElementById(id).addEventListener("click", () => {
    if (game.skills[key] <= 0) return;
    game.armedSkill = game.armedSkill === key ? null : key;
    toast(game.armedSkill ? `技能已装填：${key === "sweep" ? "强力扫冰" : key === "precision" ? "精准一投" : "猫爪定心"}，投壶时生效` : "技能取消");
    updatePredict();
  });
}
document.getElementById("skin-grid").addEventListener("click", (e) => {
  const id = e.target.closest("[data-skin]")?.dataset.skin;
  if (id && Meta.buySkin(id)) toast(`皮肤已换上：${Meta.skin().name}`);
});
document.getElementById("upgrade-grid").addEventListener("click", (e) => {
  const id = e.target.closest("[data-upgrade]")?.dataset.upgrade;
  if (id && Meta.buyUpgrade(id)) toast("强化成功，下一壶生效");
});

/* ---------- 截图演示场景（?demo=1..4，用真实渲染与物理摆拍） ---------- */
function demoScene(n) {
  newMatch();
  // 摆拍展示收藏进度（仅内存，不写存档）
  Meta.data.coins = 260; Meta.data.skin = "goldpaw";
  Meta.data.ownedSkins = ["classic", "goldpaw", "violet"];
  Meta.data.achievements = ["first_draw", "button", "takeout", "sweep_save", "big_end", "skill_user"];
  Meta.data.upgrades = { sweep: 1, aim: 1, steady: 0 };
  game.scores = [{ red: 2, blue: 0 }, { red: 0, blue: 1 }, { red: 1, blue: 0 }];
  game.total = { red: 3, blue: 1 }; game.end = 4; game.hammer = "red";
  const put = (team, x, y, angle) => {
    const s = makeStone(team, x, y); s.angle = angle || 0.6; game.stones.push(s); return s;
  };
  if (n === 1) { // 封面：营内攻防 + 守卫，玩家瞄准中
    put("red", 772, 292); put("blue", 806, 330, 2.1); put("red", 828, 282, 1.2);
    put("blue", 742, 356, 0.2); put("red", 622, 238, 1.7); put("blue", 664, 392, 2.8);
    game.stonesLeft = { red: 5, blue: 5 }; game.turn = "red"; game.phase = "aim";
    game.spin = 1; game.armedSkill = "precision";
    applyIntent("draw");
    game.message = "第 4 局关键壶：精准一投已装填，瞄准进营！";
  } else if (n === 2) { // 运动中 + 扫冰
    put("blue", 782, 300, 1.9); put("red", 820, 344, 0.4); put("blue", 668, 386, 2.4);
    const s = put("red", 470, 300, 0.9);
    s.vx = 360; s.vy = -10; s.spin = 1; s.thrown = true; s.moving = true;
    for (let i = 0; i < 20; i++) stepPhysics(game.stones, 1 / 60, "red");
    game.activeStone = s; game.sweeping = true; game.phase = "moving"; game.turn = "red";
    game.stonesLeft = { red: 4, blue: 5 };
    game.skills.sweep = 0; // 强力扫冰技能已用出
    game.message = "🧹 强力扫冰技能发动！滑得更远、弧线更直";
  } else if (n === 3) { // 击打瞬间
    put("blue", 786, 306, 2.2); put("blue", 824, 338, 1.1); put("red", 752, 362, 0.3);
    const s = put("red", 716, 300, 1.4);
    s.vx = 470; s.vy = 6; s.spin = -1; s.thrown = true; s.moving = true;
    for (let i = 0; i < 7; i++) stepPhysics(game.stones, 1 / 60, null);
    game.activeStone = s; game.phase = "moving"; game.turn = "red";
    spawnParticles(786, 306, 22, ["#ffffff", "#cfe6fb", "#f5c542"], false);
    game.stonesLeft = { red: 3, blue: 4 };
    game.intent = "takeout"; game.intentLabel = "击打 Takeout"; game.message = "大力击打！击飞对方营内壶";
    document.querySelectorAll(".intent-btn").forEach(b =>
      b.classList.toggle("active", b.dataset.intent === "takeout"));
  } else if (n === 4) { // 局末计分
    put("red", 780, 300); put("red", 806, 326, 1.8); put("blue", 842, 288, 0.7);
    put("blue", 736, 348, 2.6); put("red", 660, 262, 1.3);
    game.stonesLeft = { red: 0, blue: 0 }; game.phase = "endPause";
    game.scores[3] = { red: 2, blue: 0 }; game.total = { red: 5, blue: 1 };
    game.message = "你本局得 2 分";
    UI.showBanner("第 4 局结束\n你本局得 2 分 · 🪙 +20 金币\n总分 你 5 : 1 AI");
    toast("🏅 成就解锁：🔥 一局大胜 +20 金币");
    for (const ox of [-150, -70, 30, 110])
      spawnParticles(Rink.house.x + ox, Rink.house.y - 130, 14, ["#f5c542", "#d93a3a", "#2f6fd0", "#ffffff"], true);
    for (let i = 0; i < 34; i++) stepParticles(1 / 60);
  }
  if (n === 2) game.power = 55;
  if (n === 3) game.power = 85;
  updatePredict();
  game.frozen = true; // 摆拍定格：只渲染不推进，保证截图稳定
  Render.draw(ctx, game); UI.render(game);
}
const demo = new URLSearchParams(location.search).get("demo");
if (demo) demoScene(parseInt(demo, 10)); else { newMatch(); updatePredict(); }
requestAnimationFrame(frame);
