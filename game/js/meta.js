"use strict";
/* Meta 层：金币 / 皮肤商店 / 属性强化 / 技能 / 成就墙。
   全部本地保存（localStorage），零网络、零付费：金币只靠游玩与成就获得。
   平衡原则：强化有上限（每项 3 级、小幅），技能每场各 1 次，
   AI 也有对应技能次数，避免人机无解。 */
const Meta = {
  KEY: "jiu-curling-meta-v1",
  SKINS: [
    { id: "classic", name: "经典红", en: "Classic Red", cost: 0,   ring: ["#f06666", "#c22f2f"], glow: "#f5c542" },
    { id: "goldpaw", name: "金爪",   en: "Gold Paw",    cost: 80,  ring: ["#ffd964", "#e8a81c"], glow: "#fff3c4" },
    { id: "violet",  name: "紫瞳",   en: "Violet Eyes", cost: 120, ring: ["#b18cff", "#6d3fd4"], glow: "#d9c8ff" },
    { id: "mint",    name: "薄荷冰", en: "Mint Ice",    cost: 120, ring: ["#6fe3c1", "#14957a"], glow: "#c9f7ea" },
    { id: "midnight",name: "午夜黑猫", en: "Midnight Cat", cost: 200, ring: ["#4a5a75", "#141f30"], glow: "#f5c542" },
  ],
  UPGRADES: [
    { id: "sweep",  name: "扫冰效率", en: "Sweep Power", desc: "扫冰时滑得更远", costs: [60, 100, 160] },
    { id: "aim",    name: "瞄准辅助", en: "Aim Assist",  desc: "预计轨迹显示更完整", costs: [60, 100, 160] },
    { id: "steady", name: "力量稳定", en: "Steady Hand", desc: "落点预测标注更精确", costs: [60, 100, 160] },
  ],
  ACHIEVEMENTS: [
    { id: "first_draw",  icon: "🎯", name: "初入大本营", desc: "一壶停进大本营" },
    { id: "button",      icon: "🐾", name: "正中猫爪心", desc: "一壶停进中心圈" },
    { id: "takeout",     icon: "💥", name: "大力击飞",   desc: "把对方壶击出场外" },
    { id: "sweep_save",  icon: "🧹", name: "扫冰救球",   desc: "扫冰后一壶停进大本营" },
    { id: "big_end",     icon: "🔥", name: "一局大胜",   desc: "单局得 3 分或以上" },
    { id: "blank_guard", icon: "🛡️", name: "守卫大师",   desc: "一局放下 2 颗守卫壶" },
    { id: "first_win",   icon: "🏆", name: "首胜",       desc: "赢下一场十局比赛" },
    { id: "shutout",     icon: "❄️", name: "零封之夜",   desc: "整场不让 AI 得分" },
    { id: "comeback",    icon: "🌙", name: "绝地反击",   desc: "落后 3 分后逆转获胜" },
    { id: "hard_win",    icon: "👑", name: "击败老手",   desc: "困难难度获胜" },
    { id: "skill_user",  icon: "✨", name: "技能初试",   desc: "使用任意一个技能" },
    { id: "collector",   icon: "🎨", name: "皮肤收藏家", desc: "拥有 3 款皮肤" },
  ],
  data: null,
  fresh() {
    return { coins: 120, ownedSkins: ["classic"], skin: "classic",
             upgrades: { sweep: 0, aim: 0, steady: 0 },
             achievements: [], wins: 0, matches: 0, coinsEarned: 0 };
  },
  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      this.data = raw ? Object.assign(this.fresh(), JSON.parse(raw)) : this.fresh();
    } catch (e) { this.data = this.fresh(); }
    if (!this.data.ownedSkins.includes(this.data.skin)) this.data.skin = "classic";
    return this.data;
  },
  save() { try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); } catch (e) {} },
  skin() { return this.SKINS.find(s => s.id === this.data.skin) || this.SKINS[0]; },
  /* 强化效果（有上限、小幅）：扫冰摩擦倍率 / 轨迹显示比例 */
  sweepFriction() { return Phys.sweepFriction - 0.018 * this.data.upgrades.sweep; },
  previewRatio() { return Math.min(1, 0.82 + 0.06 * this.data.upgrades.aim); },
  earn(n, why) {
    if (n <= 0) return "";
    this.data.coins += n; this.data.coinsEarned += n; this.save();
    return `+${n} 金币${why ? "（" + why + "）" : ""}`;
  },
  unlock(id) {
    if (this.data.achievements.includes(id)) return null;
    const a = this.ACHIEVEMENTS.find(x => x.id === id);
    if (!a) return null;
    this.data.achievements.push(id);
    this.data.coins += 20; this.data.coinsEarned += 20;
    this.save();
    return a;
  },
  buySkin(id) {
    const s = this.SKINS.find(x => x.id === id);
    if (!s) return false;
    if (this.data.ownedSkins.includes(id)) { this.data.skin = id; this.save(); return true; }
    if (this.data.coins < s.cost) return false;
    this.data.coins -= s.cost; this.data.ownedSkins.push(id); this.data.skin = id;
    this.save();
    if (this.data.ownedSkins.length >= 3) this.unlock("collector");
    return true;
  },
  buyUpgrade(id) {
    const u = this.UPGRADES.find(x => x.id === id);
    const lv = this.data.upgrades[id];
    if (!u || lv >= 3 || this.data.coins < u.costs[lv]) return false;
    this.data.coins -= u.costs[lv]; this.data.upgrades[id]++;
    this.save(); return true;
  },
};
Meta.load();
