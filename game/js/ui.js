"use strict";
/* UI 层：计分牌、回合指示、控件同步。只读 game 状态并写 DOM。 */
const UI = {
  els: {},
  init() {
    for (const id of ["scoreboard", "turn-indicator", "hammer-indicator",
                      "stones-red", "stones-blue", "aim", "power", "aim-val",
                      "power-val", "btn-throw", "btn-sweep", "banner",
                      "spin-left", "spin-right", "difficulty", "coin-label", "ach-progress",
                      "ach-grid", "skin-grid", "upgrade-grid", "meta-toast",
                      "intent-label", "predict-label", "stage-label",
                      "skill-sweep", "skill-precision", "skill-steady"]) {
      this.els[id] = document.getElementById(id);
    }
  },
  render(game) {
    // 计分牌：10 局 + 总分（加赛局并入总分并在局号处提示）
    let head = "<tr><th>队伍</th>";
    for (let e = 1; e <= 10; e++) head += `<th>${e}</th>`;
    head += "<th>总分</th></tr>";
    const row = (team, name) => {
      let cells = `<td class="team">${name}</td>`;
      for (let e = 1; e <= 10; e++) {
        const v = game.scores[e - 1] ? game.scores[e - 1][team] : "";
        const cur = game.end === e && game.phase !== "over" ? ' class="current"' : "";
        cells += `<td${cur}>${v === 0 ? "0" : v}</td>`;
      }
      return `<tr>${cells}<td class="total">${game.total[team]}</td></tr>`;
    };
    this.els.scoreboard.innerHTML = head + row("red", "🔴 你") + row("blue", "🔵 AI");
    this.els["turn-indicator"].textContent =
      game.phase === "over" ? "🏁 比赛结束"
      : game.phase === "moving" ? (game.turn === "red" ? "🔴 冰壶滑行中…" : "🔵 AI 冰壶滑行中…")
      : game.phase === "endPause" ? "🧮 本局计分中"
      : game.turn === "red" ? "🔴 轮到你投壶" : "🔵 AI 思考中…";
    this.els["hammer-indicator"].textContent =
      `后手：${game.hammer === "red" ? "你 🔨" : "AI 🔨"}`;
    const pips = (team) => {
      const left = game.stonesLeft[team];
      return "●".repeat(left) + "○".repeat(Math.max(0, 8 - left));
    };
    this.els["stones-red"].textContent = pips("red");
    this.els["stones-blue"].textContent = pips("blue");
    this.els["aim-val"].textContent = game.aimDeg.toFixed(1) + "°";
    this.els["power-val"].textContent = Math.round(game.power);
    if (document.activeElement !== this.els.aim) this.els.aim.value = game.aimDeg;
    if (document.activeElement !== this.els.power) this.els.power.value = game.power;
    this.els["spin-left"].classList.toggle("active", game.spin < 0);
    this.els["spin-right"].classList.toggle("active", game.spin > 0);
    this.els["btn-throw"].disabled = !(game.phase === "aim" && game.turn === "red");
    this.els["btn-sweep"].classList.toggle("sweeping", !!game.sweeping);
    this.renderMeta(game);
  },
  /* 收藏面板：签名不变不重建 DOM，保证按钮可点（render 每帧调用） */
  renderMeta(game) {
    const d = Meta.data;
    this.els["coin-label"].textContent = `🪙 ${d.coins}`;
    this.els["ach-progress"].textContent = `已解锁 ${d.achievements.length}/${Meta.ACHIEVEMENTS.length} · 每个 +20 金币`;
    this.els["intent-label"].textContent = game.intentLabel || "";
    this.els["predict-label"].textContent = game.predictLabel || "";
    const rivals = { easy: "奶猫陪练 · 你胜率≈98%", normal: "橘猫对手 · 你胜率≈52%", hard: "山猫老手 · 你胜率≈35%" };
    this.els["stage-label"].textContent =
      `🏟️ 小屋杯 · 第 ${Math.min(game.end, 10)}/10 局 · 对手：${rivals[game.difficulty]} · 后手 ${game.hammer === "red" ? "你 🔨" : "AI 🔨"}`;
    for (const [id, key] of [["skill-sweep", "sweep"], ["skill-precision", "precision"], ["skill-steady", "steady"]]) {
      const b = this.els[id];
      b.disabled = game.skills[key] <= 0 || !(game.phase === "aim" && game.turn === "red");
      b.classList.toggle("armed", game.armedSkill === key);
    }
    const sig = [d.coins, d.skin, d.ownedSkins.join(","), d.achievements.join(","),
                 d.upgrades.sweep, d.upgrades.aim, d.upgrades.steady].join("|");
    if (sig === this._metaSig) return;
    this._metaSig = sig;
    // 已解锁成就前置放大展示，未解锁排后面
    const ordered = [...Meta.ACHIEVEMENTS].sort((a, b) =>
      (d.achievements.includes(b.id) ? 1 : 0) - (d.achievements.includes(a.id) ? 1 : 0));
    this.els["ach-grid"].innerHTML = ordered.map(a => {
      const got = d.achievements.includes(a.id);
      return `<div class="ach${got ? "" : " locked"}" title="${a.name}：${a.desc}">${a.icon}<small>${a.name}</small></div>`;
    }).join("");
    this.els["skin-grid"].innerHTML = Meta.SKINS.map(sk => {
      const owned = d.ownedSkins.includes(sk.id), eq = d.skin === sk.id;
      const label = eq ? "使用中" : owned ? "换上" : `🪙 ${sk.cost}`;
      return `<button class="shop-btn${eq ? " equipped" : ""}" data-skin="${sk.id}" type="button" ${!owned && d.coins < sk.cost ? "disabled" : ""}>● ${sk.name} <small>${sk.en}</small><br><small>${label}</small></button>`;
    }).join("");
    this.els["upgrade-grid"].innerHTML = Meta.UPGRADES.map(u => {
      const lv = d.upgrades[u.id], maxed = lv >= 3;
      const label = maxed ? "已满级" : `升级 🪙 ${u.costs[lv]}`;
      return `<button class="shop-btn" data-upgrade="${u.id}" type="button" ${maxed || d.coins < u.costs[lv] ? "disabled" : ""}>${u.name} ${"★".repeat(lv)}${"☆".repeat(3 - lv)}<br><small>${u.desc} · ${label}</small></button>`;
    }).join("");
  },
  showBanner(text) {
    this.els.banner.textContent = text;
    this.els.banner.classList.remove("hidden");
  },
  hideBanner() { this.els.banner.classList.add("hidden"); },
};
