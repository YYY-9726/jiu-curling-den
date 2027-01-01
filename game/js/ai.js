"use strict";
/* AI 层：候选投壶模拟 + 局面评估（中/困难档），简单档为启发式战术。
   难度校准原则：AI 保留真实失误（高斯误差），不做完美落点——
   简单档玩家明显占优，普通档势均力敌，困难档有挑战但可战胜。
   返回 { angleDeg, power, spin, label }，与玩家走同一物理通道。 */
const AI = {
  error: {
    easy:   { angle: 1.35, power: 5.8 },
    normal: { angle: 0.92, power: 3.9 },
    hard:   { angle: 0.72, power: 3.3 },
  },
  gauss(sd) { // 近似正态误差
    return ((Math.random() + Math.random() + Math.random()) / 1.5 - 1) * sd;
  },
  /* 由目标点反推瞄准角与力度：摩擦公式估初速，再补偿弧线偏移。 */
  aimAt(tx, ty, extraSpeed, spin) {
    const dx = tx - Rink.releaseX, dy = ty - Rink.centerY;
    const dist = Math.hypot(dx, dy);
    const v = Math.sqrt(2 * Phys.friction * dist) + (extraSpeed || 0);
    const power = Math.max(4, Math.min(100, (v - 296) / 3.45));
    const curlDrift = spin * Math.min(46, dist * 0.055);
    const angleDeg = Math.atan2(dy - curlDrift, dx) * 180 / Math.PI;
    return { angleDeg, power, spin };
  },
  /* ---------- 局面评估（team 视角，越大越好） ---------- */
  evaluate(stones, team) {
    const foe = team === "blue" ? "red" : "blue";
    const inPlay = stones.filter(inHouse)
      .sort((a, b) => distToButton(a) - distToButton(b));
    let score = 0;
    if (inPlay.length) {
      const winner = inPlay[0].team;
      const oppBest = inPlay.find(s => s.team !== winner);
      const limit = oppBest ? distToButton(oppBest) : Infinity;
      const pts = inPlay.filter(s => s.team === winner && distToButton(s) < limit).length;
      score += (winner === team ? pts : -pts) * 12;
      score += inPlay[0].team === team ? 2.2 : -2.2; // 占最近壶
    }
    for (const s of stones) {
      const d = distToButton(s), mine = s.team === team;
      if (inHouse(s)) score += (mine ? 1 : -1) * (1 - d / (Rink.house.rOuter + Rink.stoneR)) * 2.4;
      else if (inFreeGuardZone(s)) {
        const lane = 1 - Math.min(1, Math.abs(s.y - Rink.centerY) / 150);
        score += (mine ? 1 : -1) * (0.35 + lane * 0.75); // 中路守卫更有价值
      }
    }
    return score;
  },
  /* 模拟一投的最终局面并评分（含出界/前掷线/自由防守区执法近似）。 */
  simulate(stones, team, plan, thrownThisEnd) {
    const sim = stones.map(s => ({ ...s, trail: [] }));
    const guardsBefore = sim.filter(s => s.team !== team && inFreeGuardZone(s)).map(s => s.id);
    const s = makeStone(team, Rink.releaseX, Rink.centerY);
    const a = plan.angleDeg * Math.PI / 180, v = powerToSpeed(plan.power);
    s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v;
    s.spin = plan.spin; s.thrown = true; s.moving = true;
    sim.push(s);
    for (let i = 0; i < 300 && sim.some(x => x.moving); i++) stepPhysics(sim, 1 / 30, null);
    let penalty = 0;
    if (thrownThisEnd !== undefined && thrownThisEnd < 4) {
      const gone = guardsBefore.some(id => {
        const now = sim.find(x => x.id === id);
        return !now || isOutOfPlay(now);
      });
      if (gone) penalty += 30; // 自由防守区犯规：局面恢复+白丢一壶
    }
    let final = sim.filter(x => !isOutOfPlay(x));
    if (final.includes(s) && s.x < Rink.farHogX && !s.hitSomething) {
      final = final.filter(x => x !== s); penalty += 1.2;
    }
    if (!final.includes(s)) penalty += 0.5; // 投掷壶出界的轻微代价（击打换壶可接受）
    return this.evaluate(final, team) - penalty;
  },
  candidates(stones, team, full) {
    const foe = team === "blue" ? "red" : "blue";
    const list = [];
    const add = (plan, label) => list.push({ ...plan, label });
    const spins = full ? [1, -1] : [Math.random() < 0.5 ? 1 : -1];
    // 进营落点网格
    const draws = full
      ? [[-26, 0], [-8, -34], [-8, 34], [14, -52], [14, 52], [30, 0], [-44, -58], [-44, 58]]
      : [[-16, 0], [0, -40], [0, 40], [24, 0]];
    for (const spin of spins)
      for (const [ox, oy] of draws)
        add(this.aimAt(Rink.house.x + ox, Rink.centerY + oy, 4, spin), "AI 投壶进营");
    // 守卫
    const guards = full ? [[-173, 0], [-178, -62], [-178, 62]] : [[-173, 0]];
    for (const spin of spins)
      for (const [ox, oy] of guards)
        add(this.aimAt(Rink.house.x + ox, Rink.centerY + oy, 0, spin), "AI 放下守卫壶");
    // 击打对方营内/守卫壶（两种力度）与贴壶
    const targets = stones.filter(s => s.team === foe && (inHouse(s) || inFreeGuardZone(s)))
      .sort((a, b) => distToButton(a) - distToButton(b)).slice(0, full ? 4 : 2);
    for (const t of targets) {
      for (const spin of spins) {
        add(this.aimAt(t.x, t.y, 145, spin), "AI 选择击打！");
        if (full) add(this.aimAt(t.x, t.y, 95, spin), "AI 轻打清壶");
      }
      if (inHouse(t)) add(this.aimAt(t.x - 46, t.y, 6, spins[0]), "AI 贴壶防守");
    }
    return list;
  },
  decideFor(stones, team, difficulty, stonesLeftMine, thrownThisEnd) {
    const err = this.error[difficulty] || this.error.normal;
    let plan;
    if (difficulty === "easy" && Math.random() < 0.55) {
      plan = this.heuristic(stones, team, stonesLeftMine);
    } else {
      const full = difficulty === "hard";
      const cands = this.candidates(stones, team, false) // 候选集与普通档同规模，防搜索碾压玩家
        .map(c => ({ ...c, value: this.simulate(stones, team, c, thrownThisEnd) }))
        .sort((a, b) => b.value - a.value);
      {
        // 不总选最优：在前几名里带随机地挑（真人式判断失误，困难档更偏向前列）
        const top = cands.slice(0, difficulty === "easy" ? 6 : full ? 4 : 5);
        const weights = top.map((c, i) => Math.exp(-i * (difficulty === "easy" ? 0.45 : full ? 1.9 : 0.85)));
        let r = Math.random() * weights.reduce((a, b) => a + b, 0);
        plan = top[0];
        for (let i = 0; i < top.length; i++) { r -= weights[i]; if (r <= 0) { plan = top[i]; break; } }
      }
    }
    // 真实失误：所有难度都加，困难档也保留
    plan = { ...plan };
    plan.angleDeg += this.gauss(err.angle);
    plan.power = Math.max(2, Math.min(100, plan.power + this.gauss(err.power)));
    return plan;
  },
  heuristic(stones, team, stonesLeftMine) {
    const foe = team === "blue" ? "red" : "blue";
    const mine = stones.filter(s => s.team === team);
    const theirs = stones.filter(s => s.team === foe && inHouse(s))
      .sort((a, b) => distToButton(a) - distToButton(b));
    const myBest = mine.filter(inHouse).sort((a, b) => distToButton(a) - distToButton(b))[0];
    const spin = Math.random() < 0.5 ? 1 : -1;
    let plan;
    if (theirs.length && (!myBest || distToButton(theirs[0]) < distToButton(myBest)) && Math.random() < 0.75) {
      plan = this.aimAt(theirs[0].x, theirs[0].y, 150, spin);
      plan.label = "AI 选择击打！";
    } else if (Math.random() < 0.3 && mine.length < 3) {
      plan = this.aimAt(Rink.house.x - 173, Rink.centerY + (Math.random() * 90 - 45), 0, spin);
      plan.label = "AI 放下守卫壶";
    } else {
      plan = this.aimAt(Rink.house.x - 12, Rink.centerY + (Math.random() * 80 - 40), 4, spin);
      plan.label = "AI 投壶进营";
    }
    return plan;
  },
  decide(stones, difficulty, stonesLeftMine, thrownThisEnd) {
    return this.decideFor(stones, "blue", difficulty, stonesLeftMine, thrownThisEnd);
  },
};
