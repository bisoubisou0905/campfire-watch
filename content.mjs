export const ROLES = {
  taoist: {
    name: "道士", symbol: "符", color: "#82e8d9", description: "飞符穿过夜雾 · 雷阵覆盖怪群",
    hp: 92, speed: 233, weapon: "符匣", skillLabel: "雷阵",
    attack: { kind: "bolt", name: "飞符", windup: 0.12, interval: 0.51, damage: 23, range: 356 },
    skill: { kind: "storm", name: "引雷阵", windup: 0.23, interval: 5.2, damage: 49, range: 236, radius: 106, cost: 19 },
    auxiliary: { kind: "pulse", name: "定风印", windup: 0.18, interval: 5.8, damage: 32, range: 0, radius: 143, cost: 16, slow: 2.4 },
  },
  athlete: {
    name: "体育生", symbol: "冲", color: "#ffc377", description: "近身横扫 · 冲过怪群",
    hp: 128, speed: 258, weapon: "训练棍", skillLabel: "冲锋",
    attack: { kind: "sweep", name: "横扫", windup: 0.10, interval: 0.45, damage: 33, range: 91 },
    skill: { kind: "charge", name: "冲锋", windup: 0.09, interval: 4.6, damage: 45, range: 146, radius: 92, cost: 16 },
    auxiliary: { kind: "pulse", name: "稳步架势", windup: 0.08, interval: 5.5, damage: 34, range: 0, radius: 82, cost: 14, grace: 0.85 },
  },
  technician: {
    name: "营地技师", symbol: "械", color: "#e0b2f9", description: "快射脉冲 · 随行侦测无人机",
    hp: 107, speed: 231, weapon: "脉冲器", skillLabel: "无人机",
    attack: { kind: "bolt", name: "脉冲", windup: 0.07, interval: 0.30, damage: 13, range: 315 },
    skill: { kind: "drone", name: "随行无人机", windup: 0.18, interval: 8.1, damage: 15, range: 285, duration: 6, cadence: 0.53, cost: 23 },
    auxiliary: { kind: "pulse", name: "干扰环", windup: 0.13, interval: 5.8, damage: 36, range: 0, radius: 130, cost: 18, interrupt: true },
  },
};

export const ENEMIES = {
  stray: { name: "雾影", hp: 43, speed: 116, damage: 11, radius: 15, reach: 29, aggro: 253, windup: 0.41, interval: 1.45, xp: 12 },
  brute: { name: "重雾兽", hp: 88, speed: 91, damage: 20, radius: 23, reach: 42, aggro: 284, windup: 0.68, interval: 1.83, xp: 23 },
  flare: { name: "回声团", hp: 54, speed: 93, damage: 15, radius: 15, reach: 39, aggro: 310, windup: 0.69, interval: 1.85, xp: 16, ranged: 192 },
  elite: { name: "折光兽", hp: 161, speed: 106, damage: 23, radius: 26, reach: 45, aggro: 278, windup: 0.62, interval: 1.57, xp: 37 },
  boss: { name: "失频体", boss: true, hp: 432, speed: 108, damage: 29, radius: 35, reach: 56, aggro: 295, windup: 0.82, interval: 1.73, xp: 75 },
  core: { name: "谐振核", boss: true, hp: 612, speed: 98, damage: 33, radius: 38, reach: 53, aggro: 289, windup: 0.88, interval: 1.8, ranged: 164, xp: 108 },
};

const exits = {
  camp: { id: "trailhead", kind: "exit", x: 930, y: 265, name: "前往雾松步道", next: "trail", arrival: "south" },
  trail: { id: "station", kind: "exit", x: 1350, y: 178, name: "进入旧观测站", next: "station", arrival: "south" },
  home: { id: "home", kind: "exit", x: 174, y: 879, name: "返回松径露营地", next: "camp", arrival: "east" },
  back: { id: "back", kind: "exit", x: 577, y: 708, name: "返回雾松步道", next: "trail", arrival: "north" },
};

export const AREAS = {
  camp: {
    name: "松径露营地", width: 1080, height: 740,
    spawns: { south: { x: 542, y: 472 }, east: { x: 843, y: 296 }, relay: { x: 647, y: 474 } },
    landmarks: [exits.camp, { id: "rest", kind: "rest", x: 463, y: 412, name: "补给营火" },
      { id: "camp-relay", kind: "relay", x: 678, y: 476, name: "营地中继点" },
      { id: "workshop", kind: "workshop", x: 396, y: 537, name: "使用营地工作台" }],
    props: [
      { kind: "tent", x: 307, y: 267, radius: 36, color: "#42948a" },
      { kind: "tent", x: 733, y: 535, radius: 37, color: "#a97b50" },
      { kind: "van", x: 757, y: 240, radius: 42 },
      { kind: "table", x: 330, y: 492, radius: 24 },
      { kind: "lamp", x: 415, y: 300, radius: 8 },
      { kind: "lamp", x: 664, y: 432, radius: 8 },
    ],
    enemies: [],
  },
  trail: {
    name: "雾松步道", width: 1500, height: 1020,
    spawns: { south: { x: 238, y: 829 }, north: { x: 1270, y: 235 }, relay: { x: 786, y: 484 } },
    landmarks: [
      exits.home, exits.trail,
      { id: "field-kit", kind: "cache", x: 593, y: 687, name: "打开巡护工具箱", loot: "weapon" },
      { id: "culvert", kind: "cache", x: 1040, y: 803, name: "打开涵洞物资箱", loot: "shell" },
      { id: "trail-relay", kind: "relay", x: 782, y: 456, name: "步道中继点" },
    ],
    props: [
      { kind: "rock", x: 451, y: 487, radius: 58 }, { kind: "rock", x: 834, y: 611, radius: 58 },
      { kind: "rock", x: 1000, y: 370, radius: 44 }, { kind: "rock", x: 674, y: 362, radius: 62 },
      { kind: "lamp", x: 541, y: 715, radius: 8 }, { kind: "lamp", x: 1108, y: 317, radius: 8 },
      { kind: "table", x: 1017, y: 856, radius: 24 },
    ],
    enemies: [
      ["stray", 360, 743], ["stray", 424, 800], ["stray", 478, 710],
      ["brute", 609, 556], ["stray", 649, 590], ["flare", 677, 514],
      ["stray", 982, 716], ["elite", 1074, 771], ["stray", 1131, 738],
      ["brute", 1092, 455], ["flare", 1173, 397], ["stray", 1245, 447],
      ["brute", 1279, 265], ["stray", 1334, 318],
    ],
  },
  station: {
    name: "旧观测站", width: 1150, height: 805,
    spawns: { south: { x: 575, y: 619 }, relay: { x: 478, y: 570 }, lift: { x: 747, y: 173 } },
    landmarks: [exits.back, { id: "terminal", kind: "terminal", x: 575, y: 144, name: "修复观测终端" },
      { id: "station-relay", kind: "relay", x: 444, y: 610, name: "观测站中继点" },
      { id: "lift", kind: "exit", x: 790, y: 152, name: "进入地下中继廊道", next: "tunnels", arrival: "south", needsRepair: true }],
    props: [
      { kind: "generator", x: 310, y: 550, radius: 41 },
      { kind: "generator", x: 844, y: 539, radius: 41 },
      { kind: "generator", x: 300, y: 212, radius: 42 },
      { kind: "generator", x: 854, y: 216, radius: 45 },
      { kind: "lamp", x: 442, y: 570, radius: 8 },
      { kind: "lamp", x: 717, y: 570, radius: 8 },
    ],
    enemies: [
      ["stray", 437, 498], ["flare", 696, 504], ["brute", 728, 424], ["stray", 461, 386],
      ["boss", 575, 267],
    ],
  },
};

export const FIRE = { x: 540, y: 370, radius: 26 };
export const BAG_LIMIT = 14;
export const SLOT_NAMES = { weapon: "主手", shell: "外套", charm: "挂件" };
export const QUALITY = {
  standard: { name: "普通", color: "#edf1e5" },
  tuned: { name: "改装", color: "#8adadb" },
  rare: { name: "稀有", color: "#ffd277" },
};
