"use strict";
/* 物理层：冰道几何、冰壶运动（滑动/摩擦/旋转弧线）、碰撞与出界判定。
   坐标系：canvas 像素，冰壶自左向右滑向大本营。 */
const Rink = {
  W: 980, H: 620,
  sheet: { x: 36, y: 84, w: 908, h: 452 },      // 冰面
  centerY: 310,
  house: { x: 788, y: 310, rOuter: 152, rMid: 102, rInner: 56, rButton: 22 },
  hackX: 96,          // 踏板
  releaseX: 118,      // 出壶点
  nearHogX: 300,      // 近端前掷线
  farHogX: 604,       // 远端前掷线
  backLineX: 940,     // 底线
  stoneR: 17,
};
const Phys = {
  friction: 138,        // 冰面摩擦减速度 px/s^2
  sweepFriction: 0.52,  // 扫冰时摩擦倍率（滑得更远）
  curlAccel: 34,        // 旋转弧线侧向加速度峰值 px/s^2
  sweepCurl: 0.32,      // 扫冰时弧线倍率（线路更直）
  restitution: 0.94,    // 碰撞弹性
  stopSpeed: 4,         // 低于此速度视为停稳
  onCollide: null,      // 碰撞回调 (x,y,strength)，供音效/粒子用
};
function powerToSpeed(power) { return 296 + 3.45 * power; } // 力度0~100 -> 初速
let _stoneSeq = 0;
function makeStone(team, x, y) {
  return { id: ++_stoneSeq, team, x, y, vx: 0, vy: 0, spin: 1, angle: 0, moving: false,
           thrown: false, hitSomething: false, trail: [] };
}
function stoneSpeed(s) { return Math.hypot(s.vx, s.vy); }
/* 推进一帧物理。sweepingTeam：正在被扫冰的队伍（null 表示无人扫）。 */
function stepPhysics(stones, dt, sweepingTeam) {
  const sub = 4, h = dt / sub;
  for (let k = 0; k < sub; k++) {
    for (const s of stones) {
      const sp = stoneSpeed(s);
      if (sp <= 0) { s.moving = false; continue; }
      s.moving = true;
      const swept = sweepingTeam === s.team && s.thrown;
      // 摩擦减速（沿速度反方向）；activeSweepFriction 由强化/技能在投壶时设定
      const dec = Phys.friction * (swept ? (Phys.activeSweepFriction || Phys.sweepFriction) : 1);
      let nsp = Math.max(0, sp - dec * h);
      // 旋转弧线：速度越慢弧线越明显（真实冰壶特性），扫冰可压直
      const curlK = Phys.curlAccel * (1 - Math.min(1, sp / 640)) * (swept ? Phys.sweepCurl : 1);
      const px = -s.vy / sp, py = s.vx / sp; // 速度的左侧法向
      s.vx = (s.vx / sp) * nsp + px * s.spin * curlK * h;
      s.vy = (s.vy / sp) * nsp + py * s.spin * curlK * h;
      s.x += s.vx * h; s.y += s.vy * h;
      s.angle += s.spin * h * (0.6 + sp / 220);
      if (stoneSpeed(s) < Phys.stopSpeed) { s.vx = 0; s.vy = 0; s.moving = false; }
    }
    collide(stones);
  }
  for (const s of stones) {
    if (s.moving) {
      s.trail.push({ x: s.x, y: s.y });
      if (s.trail.length > 26) s.trail.shift();
    }
  }
}
function collide(stones) {
  const minD = Rink.stoneR * 2;
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i], b = stones[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minD * minD || d2 === 0) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      const overlap = (minD - d) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
      const vn = rvx * nx + rvy * ny;
      if (vn >= 0) continue;
      const impulse = -(1 + Phys.restitution) * vn / 2; // 等质量弹性碰撞
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      // 碰撞传递少量旋转
      b.spin = a.spin; b.angle = a.angle;
      if (Phys.onCollide) Phys.onCollide((a.x+b.x)/2, (a.y+b.y)/2, Math.min(1, -vn/420));
      if (a.thrown) a.hitSomething = true;
      if (b.thrown) b.hitSomething = true;
      a.moving = stoneSpeed(a) > 0; b.moving = stoneSpeed(b) > 0;
    }
  }
}
function isOutOfPlay(s) {
  const sh = Rink.sheet;
  return s.y < sh.y + 4 || s.y > sh.y + sh.h - 4 || s.x > Rink.backLineX + Rink.stoneR;
}
function inHouse(s) {
  return Math.hypot(s.x - Rink.house.x, s.y - Rink.house.y) <= Rink.house.rOuter + Rink.stoneR;
}
function inFreeGuardZone(s) {
  return s.x > Rink.farHogX && s.x < Rink.house.x && !inHouse(s) &&
         Math.abs(s.y - Rink.centerY) < Rink.sheet.h / 2;
}
function distToButton(s) { return Math.hypot(s.x - Rink.house.x, s.y - Rink.house.y); }
