const world = { w: 24, h: 14 };
const treePositions = [
  [1.1,2.0],[2.8,4.5],[3.5,1.8],[4.8,3.2],[5.9,1.0],[7.4,2.3],[8.2,4.1],[9.4,2.0],
  [10.8,4.2],[11.7,0.9],[12.9,2.9],[13.1,4.6],[14.5,2.1],[16.2,1.4],[17.4,3.5],
  [18.6,1.8],[19.8,3.1],[21.8,1.5],[23.2,3.0],[0.9,11.8],[2.6,13.4],[3.9,10.9],
  [5.5,12.4],[6.7,10.7],[8.1,12.8],[9.2,11.8],[10.7,13.6],[12.2,11.6],[14.0,13.0],
  [15.5,11.6],[17.4,12.9],[19.3,11.9],[21.3,11.4],[22.8,12.7],
];
const leaves = Array.from({length: 240}, (_, i) => ({
  x: ((i * 619 + 89) % 2377) / 100, y: ((i * 947 + 23) % 1391) / 100,
  count: 2 + i % 3, tone: i % 3,
}));
const tones = ["#426152", "#4c634a", "#2c473d"];

export class Arena {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.camera = { x: 0, y: 0, scale: 1 };
    this.viewport = { width: 1, height: 1, pixel: 1 };
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  resize() {
    const bounds = this.canvas.getBoundingClientRect();
    const pixel = Math.min(2, window.devicePixelRatio || 1);
    this.viewport = { width: bounds.width, height: bounds.height, pixel };
    this.canvas.width = Math.max(1, Math.round(bounds.width * pixel));
    this.canvas.height = Math.max(1, Math.round(bounds.height * pixel));
  }

  point(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const {x, y, scale} = this.camera;
    return {x: (clientX - rect.left - x) / scale, y: (clientY - rect.top - y) / scale};
  }

  draw(state, time) {
    const c = this.ctx;
    const {width, height, pixel} = this.viewport;
    if (width < 1 || height < 1 || state.camp) return;
    const scale = Math.max(13, Math.min(71, Math.max(width / 24.8, height / 13.5)));
    const offset = (center, span, available) => available >= span * scale
      ? (available - span * scale) / 2 : Math.min(0, Math.max(available - span * scale, available / 2 - center * scale));
    const x = offset(state.at.x, world.w, width);
    const y = offset(state.at.y, world.h, height);
    this.camera = {x, y, scale};
    c.setTransform(pixel, 0, 0, pixel, 0, 0);
    c.fillStyle = "#172922";
    c.fillRect(0, 0, width, height);
    c.translate(x, y);
    c.scale(scale, scale);
    this.ground();

    const objects = treePositions.map((at, index) => ({y: at[1], draw: () => this.tree(at, index)}));
    for (const drop of state.ground) objects.push({y: drop.at.y, draw: () => this.drop(drop, time)});
    for (const enemy of state.enemies) objects.push({y: enemy.at.y, draw: () => this.enemy(enemy, time)});
    objects.push({y: state.at.y, draw: () => this.hero(state, time)});
    objects.sort((a, b) => a.y - b.y);
    for (const object of objects) object.draw();

    for (const shot of state.shots) {
      const {x, y} = shot.at;
      this.halo(x, y - .22, shot.bursts ? .72 : .45, shot.bursts ? "#a4f9e1a0" : "#ffd897a0");
      c.save();
      c.translate(x, y - .22);
      c.rotate(time * (shot.bursts ? 4 : 12));
      c.fillStyle = shot.bursts ? "#a7f8d0" : "#ffdb9a";
      c.fillRect(-.13, -.17, .26, .34);
      c.strokeStyle = "#f4ffe1";
      c.lineWidth = .04;
      c.strokeRect(-.22, -.24, .44, .48);
      c.restore();
    }
    if (state.destination) this.ring(state.destination.x, state.destination.y, .22, "#cce5aa88", .04);
    if (state.impactTime > 0) this.impact(state);
    c.setTransform(pixel, 0, 0, pixel, 0, 0);
    const vignette = c.createRadialGradient(width * .5, height * .48, Math.min(width, height) * .2,
      width * .5, height * .5, Math.max(width, height) * .78);
    vignette.addColorStop(0, "#183f2a00");
    vignette.addColorStop(1, "#071a18c9");
    c.fillStyle = vignette;
    c.fillRect(0, 0, width, height);
  }

  ground() {
    const c = this.ctx;
    const earth = c.createLinearGradient(0, 0, 24, 14);
    earth.addColorStop(0, "#344d3d");
    earth.addColorStop(.56, "#3a5346");
    earth.addColorStop(1, "#233b33");
    c.fillStyle = earth;
    c.fillRect(0, 0, world.w, world.h);
    c.beginPath();
    c.moveTo(-2, 7.5);
    c.bezierCurveTo(6.5, 6.9, 10, 9.1, 16.7, 7.9);
    c.bezierCurveTo(20.2, 7.4, 21.6, 6.8, 25, 6.3);
    c.strokeStyle = "#425648";
    c.lineWidth = 4.5;
    c.stroke();
    c.strokeStyle = "#637061";
    c.lineWidth = 3.45;
    c.stroke();
    c.strokeStyle = "#8a857143";
    c.lineWidth = 2.3;
    c.stroke();

    for (const leaf of leaves) {
      c.strokeStyle = tones[leaf.tone];
      c.lineWidth = .025;
      for (let i = 0; i < leaf.count; i++) {
        c.beginPath();
        c.moveTo(leaf.x + i * .09, leaf.y);
        c.lineTo(leaf.x + i * .065 - .06, leaf.y - .13 - i * .04);
        c.stroke();
      }
    }
    for (const [x, y] of [[2.1, 8.9],[11.4, 7.1],[17.4, 6.7],[23, 5.7]]) {
      this.ellipse(x, y, .37, .21, "#313e37");
      this.ellipse(x - .09, y - .1, .28, .14, "#828b71");
      this.ellipse(x - .14, y - .17, .15, .07, "#a3a186");
    }
  }

  tree([x, y], index) {
    const c = this.ctx;
    const h = 1.55 + (index % 6) * .17;
    this.ellipse(x + .23,y + .05, h * .50, .22, "#172d28a0");
    c.fillStyle = "#524a37";
    c.fillRect(x - .10, y - h * .71, .23, h * .76);
    for (let layer = 0; layer < 3; layer++) {
      const tip = y - (1.03 - layer * .26) * h;
      const spread = h * (.29 + layer * .08);
      c.beginPath();
      c.moveTo(x, tip);
      c.lineTo(x - spread, tip + .53 * h);
      c.lineTo(x + spread, tip + .53 * h);
      c.closePath();
      c.fillStyle = ["#50715c", "#385d4b", "#2e5344"][layer];
      c.fill();
      c.beginPath();
      c.moveTo(x, tip);
      c.lineTo(x, tip + .53 * h);
      c.lineTo(x + spread, tip + .53 * h);
      c.closePath();
      c.fillStyle = "#1b3c33a3";
      c.fill();
    }
  }

  enemy(e, time) {
    const c = this.ctx, {x,y} = e.at;
    const size = e.boss ? .68 : .43;
    if (e.life <= 0) {
      if (e.fade < 1.1) this.ellipse(x, y, size + e.fade * .32, .25, "#b8e2ce" + Math.round((1 - e.fade / 1.1) * 100).toString(16).padStart(2, "0"));
      return;
    }
    if (e.pose === 1) {
      this.halo(x,y,e.reach,"#ff8e6740");
      this.ring(x,y,e.reach,"#ffae7ae4",.06);
      c.beginPath();
      c.arc(x, y, e.reach, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * e.phase);
      c.lineWidth = .10;
      c.strokeStyle = "#fff0bd";
      c.stroke();
    }
    this.ellipse(x,y+.02,size+.1,.24,"#102824bf");
    const bob = Math.sin(time * 5 + e.at.x * .8) * .045;
    this.halo(x, y - .38, size * 1.4, e.boss ? "#ffb98555" : "#cdb3ec4a");
    this.ellipse(x, y - .40 + bob, size, size * .93, e.flash > 0 ? "#f8ffdf" : e.boss ? "#995c5f" : "#786481");
    this.ellipse(x, y - .65 + bob, size * .62, size * .52, e.boss ? "#cd886a" : "#ba9fc4");
    this.ellipse(x - size*.25, y-.67+bob,.055,.055,"#fff1cc");
    this.ellipse(x + size*.25, y-.67+bob,.055,.055,"#fff1cc");
    const w = e.boss ? 1.7 : 1.11;
    c.fillStyle = "#1e2b27";
    c.fillRect(x-w/2,y-size-1.02,w,.08);
    c.fillStyle = e.boss ? "#ff936c" : "#e7acaf";
    c.fillRect(x-w/2,y-size-1.02,w*e.life/e.max,.08);
    if (e.boss) this.label(e.name,x,y-size-1.15,"#ffcfab",.28);
  }

  hero(state, time) {
    const {x,y} = state.at;
    this.ellipse(x,y+.09,.49,.2,"#0e251dbb");
    if (state.down) {
      this.ellipse(x,y-.12,.62,.20,"#7d9b7c");
      return;
    }
    const bob = state.destination ? Math.sin(time * 16) * .07 : Math.sin(time * 3) * .028;
    const turn = Math.sign(state.aim.x-x) || 1;
    const lean = state.pose === 1 ? -.12 * state.phase * turn : state.pose === 2 ? .23*(1-state.phase)*turn : 0;
    this.ellipse(x+lean,y-.18+bob,.42,.43,state.flash > 0 ? "#faefd6" : "#70ad8d");
    this.ellipse(x+lean,y-.65+bob,.26,.27,"#dbdaad");
    this.ellipse(x+lean,y-.81+bob,.32,.115,"#e4dda9");
    this.ellipse(x+turn*.13+lean,y-.63+bob,.07,.057,"#446154");
    if (state.pose === 1) {
      this.ring(x,y,.56+state.phase*.26,"#ccefa9",.07);
      this.halo(x+turn*.34,y-.36,.65,"#d6f8a580");
    }
    this.label("道士",x,y+.42,"#d8f3b1",.25);
  }

  drop(g, time) {
    const {x,y} = g.at, c = this.ctx;
    this.halo(x,y,.83,g.color+"60");
    c.save();
    c.translate(x,y-.13-Math.sin(time*3.6)*.09);
    c.rotate(Math.PI/4);
    c.strokeStyle = g.color;
    c.lineWidth = .055;
    c.fillStyle = "#263e33";
    c.fillRect(-.15,-.15,.30,.30);
    c.strokeRect(-.15,-.15,.30,.30);
    c.restore();
    this.label(g.name,x,y+.37,g.color,.25);
  }

  impact(state) {
    const {x,y} = state.impact, c = this.ctx;
    const phase = 1 - state.impactTime / .30;
    c.save();
    c.globalAlpha = Math.max(0, 1 - phase);
    if (state.burst) {
      this.halo(x,y,1.8+phase*.7,"#b9fbd88c");
      this.ring(x,y,.38+phase*1.8,"#d0ffe1",.08);
      for (let i=0;i<6;i++) {
        const θ = i * Math.PI / 3;
        c.beginPath();
        c.moveTo(x+Math.cos(θ)*.3,y+Math.sin(θ)*.3);
        c.lineTo(x+Math.cos(θ+.24)*.8,y+Math.sin(θ+.24)*.8);
        c.lineTo(x+Math.cos(θ)*1.32,y+Math.sin(θ)*1.32);
        c.strokeStyle = "#dbffe5";
        c.lineWidth = .08;
        c.stroke();
      }
    } else {
      this.ring(x,y-.28,.16+phase*.35,"#ffdd9c",.07);
    }
    c.restore();
  }

  halo(x,y,r,color) {
    const c=this.ctx, grad=c.createRadialGradient(x,y,0,x,y,r);
    grad.addColorStop(0,color);
    grad.addColorStop(1,color.slice(0,7)+"00");
    this.ellipse(x,y,r,r,grad);
  }
  ring(x,y,r,color,width) {
    const c=this.ctx; c.beginPath(); c.arc(x,y,Math.max(0,r),0,Math.PI*2);
    c.strokeStyle=color; c.lineWidth=width; c.stroke();
  }
  ellipse(x,y,rx,ry,color) {
    const c=this.ctx; c.beginPath(); c.ellipse(x,y,rx,ry,0,0,Math.PI*2);
    c.fillStyle=color; c.fill();
  }
  label(text,x,y,color,size) {
    const c=this.ctx; c.textAlign="center"; c.font=`650 ${size}px system-ui`;
    c.strokeStyle="#112922"; c.lineWidth=.078; c.lineJoin="round"; c.strokeText(text,x,y);
    c.fillStyle=color; c.fillText(text,x,y);
  }
}
