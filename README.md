# 九的冰壶小屋 · Jiu's Curling Den

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/YYY-9726/jiu-curling-den/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/YYY-9726/jiu-curling-den/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

Built for the [make.fun curling bounty](https://make.fun/bounty/best-curling-game-20261228-2125).

一款俯视视角的冰壶小游戏：10 局 × 每局双方各 8 壶，你（红队）对三档 AI 对手（小猫陪练/认真对手/冰场老手），小屋杯进程、投壶意图决策、技能、成就墙、金币皮肤商店与属性强化一应俱全。
纯原生 HTML/CSS/JS，零依赖、零网络请求，打开 `game/index.html` 即可离线游玩。

## 玩法

- **瞄准**：拖拽冰面定方向+力度（触控同样），或鼠标移动/← → 调方向、↑ ↓/滑杆调力度。虚线为真实物理预计轨迹，✕ 为预计落点。
- **旋向**：Q 左旋、E 右旋，冰壶会沿弧线滑行，速度越慢弧线越明显。
- **投壶**：空格或「投壶」按钮。
- **扫冰**：冰壶滑行时按住 S、鼠标/手指按住冰面或扫冰按钮，冰壶滑得更远、线路更直。
- **音效**：WebAudio 全合成（滑行/碰撞/扫冰/得分），顶栏可静音，无音频文件。
- **投壶意图 Shot Call**：守卫 Guard / 进营 Draw / 贴壶 Freeze / 击打 Takeout 一键定战术，
  实时预计落点分类（中心圈/大本营/自由防守区/出界），意图与落点同屏呈现。
- **技能 Skills**：强力扫冰、精准一投（完整轨迹）、猫爪定心（精确落点距离），每场各 1 次；
  AI 也有对应技能次数，守住人机平衡。
- **成就 / 金币 / 皮肤 / 强化**：12 个成就（首胜、零封、绝地反击、正中猫爪心…），
  金币只靠游玩获得（无付费），可买 5 款冰壶皮肤与 3 项属性强化（每项上限 3 级、小幅提升），
  全部本地保存（localStorage），离线可用。
- **AI 难度**：简单 / 普通 / 困难。AI 用候选投壶模拟+局面评估选战术（进营/守卫/贴壶/击打），
  但保留真实失误，不做完美落点。模拟校准（中等玩家策略对打完整十局）：
  简单档玩家胜率约 98%，普通档约 52–53%，困难档约 33–40%——有挑战但可战胜。

## 规则

每局双方各投 8 壶轮流投掷，后手方投最后一壶。离大本营中心最近的一方
得分，每颗比对方最近壶更近的壶得 1 分。未过远端前掷线、滑出边线或
底线的壶移出；本局前 4 壶适用自由防守区规则（对方守卫不能被击出）。
得分方下一局先手，空白局后手不变；十局平局加赛一局。

## 结构

```
game/index.html      页面骨架
game/css/style.css   样式
game/js/physics.js   冰道几何与物理（摩擦/弧线/碰撞/出界）
game/js/ai.js        AI 候选模拟/局面评估与难度校准
game/js/audio.js     WebAudio 合成音效
game/js/render.js    Canvas 渲染（冰道/大本营/冰壶/扫冰特效）
game/js/meta.js      金币/皮肤商店/强化/技能/成就（本地保存）
game/js/ui.js        计分牌、控件与收藏面板同步
game/js/main.js      比赛状态机与输入
screenshots/         游戏截图
main.ts              MakeFun 交接程序：复制 game/+screenshots/ 并生成 dossier.json
vendor/makefun-game.ts  MakeFun kit 原样复制的 dossier 库（勿改）
```

MIT 许可，见 LICENSE。
