import { FIELD, FIRE, PROPS, clamp } from "./simulation.mjs";

const TAU = Math.PI * 2;
const circle = (ctx, x, y, radius, color) => ellipse(ctx, x, y, radius, radius, color);

function ellipse(ctx, x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}

function polygon(ctx, color, points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
  ctx.fill();
}

function line(ctx, color, width, ...points) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.stroke();
}

function glow(ctx, x, y, radius, inner, outer) {
  const color = ctx.createRadialGradient(x, y, 0, x, y, radius);
  color.addColorStop(0, inner);
  color.addColorStop(1, outer);
  circle(ctx, x, y, radius, color);
}

function tree(ctx, x, y, size, shade) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ellipse(ctx, 11, 3, 26, 10, "#0817147e");
  ctx.fillStyle = "#2d342a";
  ctx.fillRect(-3, -17, 6, 20);
  for (const [height, width] of [[10, 26], [24, 21], [37, 15]]) {
    polygon(ctx, shade ? "#254d3c" : "#1c3b32", [[0, -height - 20], [-width, -height + 13], [width, -height + 16]]);
    polygon(ctx, "#0d2b23", [[0, -height - 20], [width, -height + 16], [5, -height + 8]]);
  }
  ctx.restore();
}

function drawTerrain() {
  const terrain = document.createElement("canvas");
  terrain.width = FIELD.width;
  terrain.height = FIELD.height;
  const ctx = terrain.getContext("2d");
  ctx.lineCap = "round";
  let seed = 9147;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  ctx.fillStyle = "#253c32";
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const clearing = ctx.createRadialGradient(540, 370, 80, 540, 370, 510);
  clearing.addColorStop(0, "#6b6850");
  clearing.addColorStop(0.58, "#405344");
  clearing.addColorStop(1, "#18342c");
  ctx.fillStyle = clearing;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.strokeStyle = "#69705a";
  ctx.lineWidth = 76;
  ctx.beginPath();
  ctx.moveTo(-40, 581);
  ctx.bezierCurveTo(285, 549, 250, 355, 515, 365);
  ctx.bezierCurveTo(700, 387, 770, 487, 1120, 245);
  ctx.stroke();
  ctx.strokeStyle = "#777863";
  ctx.lineWidth = 42;
  ctx.stroke();
  ctx.strokeStyle = "#636955";
  ctx.lineWidth = 41;
  ctx.beginPath();
  ctx.moveTo(690, 765);
  ctx.quadraticCurveTo(552, 542, 548, 372);
  ctx.quadraticCurveTo(556, 245, 428, -20);
  ctx.stroke();
  ellipse(ctx, 539, 370, 110, 86, "#797762");
  ellipse(ctx, 539, 370, 92, 73, "#837d65");

  for (let i = 0; i < 5200; i += 1) {
    const x = random() * FIELD.width;
    const y = random() * FIELD.height;
    const length = random() * 4 + 1;
    if (i % 6 === 0) {
      line(ctx, "#9ba77932", 1, [x, y], [x + length, y - length * 1.1]);
    } else {
      ctx.fillStyle = i % 2 ? "#d4cda620" : "#142e2757";
      ctx.fillRect(x, y, length, length * 0.55);
    }
  }

  const trees = [];
  for (let i = 0; i < 178; i += 1) {
    const x = random() * FIELD.width;
    const y = 22 + random() * (FIELD.height - 10);
    if (x > 108 && x < 968 && y > 104 && y < 646) continue;
    if ((x > 390 && x < 480 && y < 120) || (x > 645 && x < 735 && y > 640)) continue;
    trees.push({ x, y, size: 0.54 + random() * 0.9, shade: random() > 0.45 });
  }
  for (const item of trees.sort((a, b) => a.y - b.y)) tree(ctx, item.x, item.y, item.size, item.shade);
  return terrain;
}

function drawProp(ctx, prop) {
  const { x, y, kind, color } = prop;
  ctx.save();
  ctx.translate(x, y);
  if (kind === "tent") {
    ellipse(ctx, 6, 9, 51, 31, "#15241fc4");
    line(ctx, "#d2d2ad91", 1, [-49, 29], [-14, -10], [45, 20]);
    polygon(ctx, "#253c36", [[-39, 17], [-25, -23], [25, -30], [43, 8], [19, 27]]);
    polygon(ctx, color, [[-36, 16], [-20, -25], [23, -30], [18, 24]]);
    polygon(ctx, "#668271", [[23, -30], [41, 8], [18, 24]]);
    polygon(ctx, "#1c3934", [[-9, 19], [-1, -17], [14, 23]]);
    polygon(ctx, "#f3bb76", [[-6, 16], [0, -11], [9, 18]]);
    line(ctx, "#f4fbeb61", 1.5, [-20, -25], [23, -30], [18, 24], [41, 8]);
  } else if (kind === "van") {
    ctx.rotate(-0.23);
    ellipse(ctx, 5, 8, 50, 30, "#11261fc4");
    for (const wx of [-28, 28]) {
      ctx.fillStyle = "#132720";
      ctx.fillRect(wx - 6, -25, 12, 49);
    }
    ctx.fillStyle = "#859b94";
    ctx.beginPath();
    ctx.roundRect(-43, -22, 87, 44, [7, 15, 15, 7]);
    ctx.fill();
    ctx.fillStyle = "#bac9be";
    ctx.fillRect(-35, -17, 47, 33);
    polygon(ctx, "#213e3c", [[18, -18], [33, -15], [37, 13], [18, 16]]);
    ctx.fillStyle = "#466461";
    ctx.fillRect(-25, -13, 28, 13);
    line(ctx, "#becbc4", 1.4, [12, -19], [12, 20]);
    line(ctx, "#ffcc82", 3, [38, -14], [40, -10]);
    line(ctx, "#ffcc82", 3, [40, 10], [38, 14]);
  } else if (kind === "table") {
    ellipse(ctx, 3, 3, 31, 18, "#15241faa");
    for (const offset of [-17, 17]) line(ctx, "#a68d65", 5, [-24, offset], [24, offset - 4]);
    polygon(ctx, "#b0986e", [[-24, -10], [23, -13], [24, 8], [-21, 12]]);
    line(ctx, "#836f53", 1.5, [-22, 0], [23, -4]);
    ctx.fillStyle = "#cbd4a9";
    ctx.fillRect(5, -6, 8, 5);
  } else {
    glow(ctx, 0, -8, 72, "#ffd79b60", "#ffd79b00");
    line(ctx, "#3a433a", 4, [0, 2], [0, -25], [5, -28]);
    circle(ctx, 6, -26, 4, "#fff0ba");
  }
  ctx.restore();
}

function drawFire(ctx, game) {
  const { x, y } = FIRE;
  const time = game.time;
  const strength = 0.35 + 0.65 * game.fire.hp / FIRE.maxHp;
  ctx.save();
  ctx.globalAlpha = strength;
  glow(ctx, x, y - 8, 130 + Math.sin(time * 5) * 5, "#ffa64c81", "#ffa64c00");
  ctx.restore();
  ellipse(ctx, x, y + 3, 34, 24, "#483e2c");
  for (let i = 0; i < 12; i += 1) {
    const angle = i * TAU / 12;
    ellipse(ctx, x + Math.cos(angle) * 25, y + Math.sin(angle) * 17, 6, 4.5, i % 2 ? "#9c9277" : "#b7a58a");
  }
  line(ctx, "#7c4c30", 6, [x - 14, y + 6], [x + 13, y - 3]);
  line(ctx, "#58382b", 6, [x + 11, y + 8], [x - 14, y - 5]);
  if (!game.fire.hp) return;
  const sway = Math.sin(time * 11) * 5;
  polygon(ctx, "#ff8c46", [[x - 14, y], [x - 11, y - 13], [x - 4, y - 9], [x + sway, y - 33 * strength], [x + 10, y - 17], [x + 14, y - 2], [x + 4, y + 4]]);
  polygon(ctx, "#ffe39a", [[x - 8, y + 1], [x - 4, y - 8], [x + sway * 0.5, y - 22 * strength], [x + 7, y - 7], [x + 8, y + 2]]);
  for (let i = 0; i < 7; i += 1) {
    const life = (time * 0.63 + i * 0.161) % 1;
    circle(ctx, x + Math.sin(i * 2.5 + life * 2) * life * 24, y - 17 - life * 55, 1.9 - life, "#ffca81");
  }
}

function drawPlayer(ctx, game) {
  const player = game.player;
  const { x, y, facing } = player;
  const color = game.role.color;
  const pose = Math.sin(game.time * 22) * Math.min(player.move || 0, 1);
  ctx.save();
  ctx.translate(x, y);
  if (player.grace > 0 && Math.floor(game.time * 22) % 2 === 0) ctx.globalAlpha = 0.63;
  ellipse(ctx, 4, 3, 18, 10, "#112c27a2");
  ctx.rotate(Math.atan2(facing.y, facing.x) + Math.PI / 2);
  line(ctx, "#182c2d", 5, [-6, 4 + pose * 4], [-6, 11 + pose * 4]);
  line(ctx, "#182c2d", 5, [6, 4 - pose * 4], [6, 11 - pose * 4]);
  ellipse(ctx, 0, 0, game.roleId === "athlete" ? 14 : 11, 9, color);
  line(ctx, "#2b4240", 2, [-4, -4], [-5, 6]);
  line(ctx, "#2b4240", 2, [4, -4], [5, 6]);
  circle(ctx, 0, -8, 6.2, "#f6cfab");
  ellipse(ctx, 0, -11, 6, 3, "#233b39");
  if (game.roleId === "taoist") {
    line(ctx, "#f0e9c1", 4, [10, 0], [12, -12]);
    circle(ctx, 12, -13, 4, "#a3fff1");
  } else if (game.roleId === "athlete") {
    line(ctx, "#bad1bb", 4, [12, 2], [17, -3]);
  } else {
    line(ctx, "#303b53", 6, [9, 0], [10, -12]);
    circle(ctx, 10, -13, 2.5, "#f0d9f8");
  }
  ctx.restore();
  polygon(ctx, color, [[x, y - 27], [x - 4, y - 34], [x + 4, y - 34]]);
}

function drawEnemy(ctx, enemy) {
  const { x, y, radius, spec } = enemy;
  const colors = { scout: "#9caaca", ram: "#b381a0", warden: "#b079bb" };
  const height = radius * 1.14 + Math.sin(enemy.time * 11) * 2;
  ellipse(ctx, x + 4, y + 2, radius * 1.1, radius * 0.65, "#10202dbb");
  glow(ctx, x, y - 8, radius * 1.6, "#bf94ec39", "#bf94ec00");
  polygon(ctx, enemy.flash > 0 ? "#f7f7e4" : colors[enemy.type], [
    [x, y - height - radius * 0.35], [x - radius * 0.86, y - height * 0.56], [x - radius * 0.68, y + 5],
    [x + radius * 0.72, y + 3], [x + radius, y - height * 0.54],
  ]);
  polygon(ctx, "#272b45", [
    [x - radius * 0.49, y - height * 0.66], [x + radius * 0.55, y - height * 0.72],
    [x + radius * 0.34, y - height * 0.07], [x - radius * 0.34, y - height * 0.07],
  ]);
  const eyeX = x + enemy.facing.x * 4;
  const eyeY = y - height * 0.5 + enemy.facing.y * 2;
  circle(ctx, eyeX - radius * 0.19, eyeY, Math.max(1.7, radius * 0.10), "#fff5c2");
  circle(ctx, eyeX + radius * 0.22, eyeY, Math.max(1.7, radius * 0.10), "#fff5c2");
  if (enemy.hp < spec.hp || enemy.type === "warden") {
    ctx.fillStyle = "#293439";
    ctx.fillRect(x - radius, y - height - 17, radius * 2, 4);
    ctx.fillStyle = "#f3a6a7";
    ctx.fillRect(x - radius, y - height - 17, radius * 2 * enemy.hp / spec.hp, 4);
  }
}

function drawMarker(ctx, game, camera, width, height, scale) {
  const hazard = game.enemies.reduce((near, enemy) =>
    Math.abs(enemy.x - FIRE.x) < Math.abs(near.x - FIRE.x) ? enemy : near, game.enemies[0]);
  for (const [point, color] of [[FIRE, "#ffba74"], [hazard, "#ffacac"]]) {
    if (!point) continue;
    const x = (point.x - camera.x) * scale + width / 2;
    const y = (point.y - camera.y) * scale + height / 2;
    if (x > 23 && x < width - 23 && y > 42 && y < height - 42) continue;
    const edgeX = clamp(x, 20, width - 20);
    const edgeY = clamp(y, 126, height - 116);
    ctx.save();
    ctx.translate(edgeX, edgeY);
    ctx.rotate(Math.atan2(y - edgeY, x - edgeX));
    circle(ctx, 0, 0, 12, "#10221d");
    polygon(ctx, color, [[5, 0], [-4, -4], [-4, 4]]);
    ctx.restore();
  }
}

export function makeScene(canvas) {
  const ctx = canvas.getContext("2d", { alpha: false });
  const terrain = drawTerrain();
  const camera = { x: FIRE.x, y: FIRE.y };
  const view = { width: 0, height: 0, ratio: 1 };
  const resize = () => {
    view.width = canvas.clientWidth;
    view.height = canvas.clientHeight;
    view.ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(view.width * view.ratio);
    canvas.height = Math.round(view.height * view.ratio);
  };
  new ResizeObserver(resize).observe(canvas);
  return {
    reset() { camera.x = FIRE.x; camera.y = FIRE.y; resize(); },
    draw(game) {
      const { width, height, ratio } = view;
      if (!width || !height) return;
      const scale = clamp(Math.min(width / 985, height / 664), width < 600 ? 0.82 : 0.68, 1.5);
      const halfWidth = width / scale / 2;
      const halfHeight = height / scale / 2;
      const targetX = halfWidth * 2 >= FIELD.width ? FIRE.x : clamp(game.player.x, halfWidth, FIELD.width - halfWidth);
      const targetY = halfHeight * 2 >= FIELD.height ? FIRE.y : clamp(game.player.y, halfHeight, FIELD.height - halfHeight);
      camera.x += (targetX - camera.x) * 0.16;
      camera.y += (targetY - camera.y) * 0.16;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.fillStyle = "#152b24";
      ctx.fillRect(0, 0, width, height);
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.scale(scale, scale);
      ctx.translate(-camera.x, -camera.y);
      ctx.lineCap = "round";
      ctx.drawImage(terrain, 0, 0);
      for (const prop of PROPS) drawProp(ctx, prop);
      drawFire(ctx, game);

      for (const enemy of game.enemies) {
        if (!enemy.strike) continue;
        const { point, left } = enemy.strike;
        circle(ctx, point.x, point.y, enemy.spec.reach, "#d66a5b57");
        circle(ctx, point.x, point.y, enemy.spec.reach * clamp(1 - left / enemy.spec.windup, 0, 1), "#da7c6565");
        ctx.strokeStyle = "#ffb1a3";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(point.x, point.y, enemy.spec.reach, 0, TAU);
        ctx.stroke();
      }
      for (const item of game.pickups) {
        const bob = Math.sin(game.time * 6 + item.x) * 3;
        glow(ctx, item.x, item.y, 16, "#ffcf686e", "#ffcf6800");
        polygon(ctx, "#ffe5a1", [[item.x, item.y - 7 + bob], [item.x + 5, item.y + bob], [item.x, item.y + 6 + bob], [item.x - 5, item.y + bob]]);
      }
      if (game.drone) {
        const { x, y } = game.drone;
        ellipse(ctx, x, y + 3, 11, 7, "#183632");
        circle(ctx, x, y - 5, 8, "#6c5476");
        circle(ctx, x, y - 5, 4, game.role.color);
        line(ctx, "#e6ccd8", 2, [x - 13, y - 8], [x - 5, y - 8], [x + 5, y - 8], [x + 13, y - 8]);
      }
      const actors = [...game.enemies, game.player].sort((a, b) => a.y - b.y);
      for (const actor of actors) {
        if (actor === game.player) drawPlayer(ctx, game);
        else drawEnemy(ctx, actor);
      }
      for (const shot of game.bolts) {
        line(ctx, shot.color, shot.radius, [shot.x, shot.y], [shot.x - shot.direction.x * 17, shot.y - shot.direction.y * 17]);
        circle(ctx, shot.x, shot.y, shot.radius * 0.65, "#f8ffe3");
      }
      for (const fx of game.effects) {
        const progress = 1 - fx.remaining / fx.life;
        ctx.globalAlpha = 1 - progress;
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = fx.kind === "sweep" ? 7 : 2.5;
        ctx.beginPath();
        if (fx.kind === "sweep") {
          ctx.arc(fx.x, fx.y, fx.radius * (0.67 + progress * 0.33), fx.angle - 1.24, fx.angle + 1.24);
        } else {
          ctx.arc(fx.x, fx.y, fx.radius * (0.3 + progress * 0.7), 0, TAU);
        }
        ctx.stroke();
      }
      ctx.restore();
      const vignette = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.29,
        width / 2, height / 2, Math.max(width, height) * 0.65);
      vignette.addColorStop(0, "#0b1c1900");
      vignette.addColorStop(1, "#091617b6");
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);
      drawMarker(ctx, game, camera, width, height, scale);
    },
  };
}
