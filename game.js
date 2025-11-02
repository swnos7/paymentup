const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const minimapCanvas = document.getElementById("minimap");
const minimapCtx = minimapCanvas.getContext("2d");

const hud = {
  meterFill: document.getElementById("meter-fill"),
  score: document.getElementById("score"),
  invoices: document.getElementById("invoices"),
  distance: document.getElementById("distance"),
  best: document.getElementById("best-score"),
};

const overlays = {
  intro: document.getElementById("intro-overlay"),
  gameover: document.getElementById("gameover-overlay"),
};

const copyFields = {
  message: document.getElementById("gameover-message"),
  finalScore: document.getElementById("final-score"),
  finalBest: document.getElementById("final-best"),
  finalInvoices: document.getElementById("final-invoices"),
};

const buttons = {
  start: document.getElementById("start-btn"),
  restart: document.getElementById("restart-btn"),
  supportHud: document.getElementById("support-btn"),
  supportGameover: document.getElementById("gameover-support"),
};

const supportDialog = document.getElementById("support-dialog");
const closeDialog = document.getElementById("close-dialog");

const keys = new Set();
let lastTimestamp = 0;
let screenShake = 0;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const lerp = (a, b, t) => a + (b - a) * clamp(t, 0, 1);
const rand = (min, max) => Math.random() * (max - min) + min;
const distance = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);

const STORAGE_KEY = "invoice-pursuit-best-openworld";

const WORLD = {
  width: 2400,
  height: 2400,
};

const ROAD = {
  spacing: 320,
  offset: 180,
  width: 120,
};

const PROGRESS_TARGET = 140;
const BASE_RETainer_DRAIN = 5.2;

const Colors = {
  asphalt: "#121830",
  asphaltEdge: "#1c2442",
  sidewalk: "#0b0f1d",
  building: "#080b15",
  highlight: "#71f7d5",
  player: "#63f7d4",
  playerGlow: "#cafff1",
  client: "#ffb86c",
  clientGlow: "#ffd9a1",
  invoice: "#7bf9d0",
  invoiceGlow: "#d8fff1",
  hazard: "#ff5f7f",
  hazardAlt: "#ff8f58",
};

const verticalRoads = [];
const horizontalRoads = [];
for (let x = ROAD.offset; x <= WORLD.width - ROAD.offset; x += ROAD.spacing) {
  verticalRoads.push(x);
}
for (let y = ROAD.offset; y <= WORLD.height - ROAD.offset; y += ROAD.spacing) {
  horizontalRoads.push(y);
}

const intersections = [];
for (const x of verticalRoads) {
  for (const y of horizontalRoads) {
    intersections.push({ x, y });
  }
}

const Scene = Object.freeze({
  INTRO: "intro",
  PLAYING: "playing",
  GAMEOVER: "gameover",
});

const Game = {
  scene: Scene.INTRO,
  player: {
    x: WORLD.width / 2,
    y: WORLD.height - 320,
    angle: -Math.PI / 2,
    speed: 0,
    width: 60,
    length: 108,
    maxSpeed: 260,
    maxReverse: -90,
    acceleration: 220,
    turnSpeed: 2.4,
    drag: 0.98,
    boost: 0,
    hitRadius: 28,
  },
  client: {
    x: WORLD.width / 2,
    y: ROAD.offset,
    angle: Math.PI / 2,
    speed: 180,
    target: null,
  },
  camera: {
    x: WORLD.width / 2,
    y: WORLD.height - 320,
    zoom: 1,
  },
  meter: 100,
  score: 0,
  bestScore: Number(localStorage.getItem(STORAGE_KEY)) || 0,
  invoicesCollected: 0,
  progress: 0,
  invoiceTimer: 0,
  hazardTimer: 0,
  invoices: [],
  hazards: [],
  sparks: [],
  texts: [],
  init() {
    this.bindEvents();
    this.updateHud();
    requestAnimationFrame(this.loop.bind(this));
  },
  bindEvents() {
    window.addEventListener("keydown", (event) => {
      keys.add(event.key.toLowerCase());
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(event.key.toLowerCase())) {
        event.preventDefault();
      }
      if (event.key === "Enter" && this.scene === Scene.INTRO) {
        this.startGame();
      } else if (event.key === "Enter" && this.scene === Scene.GAMEOVER) {
        this.restart();
      }
    });

    window.addEventListener("keyup", (event) => {
      keys.delete(event.key.toLowerCase());
    });

    buttons.start.addEventListener("click", () => this.startGame());
    buttons.restart.addEventListener("click", () => this.restart());
    buttons.supportHud.addEventListener("click", () => this.openSupport());
    buttons.supportGameover.addEventListener("click", () => this.openSupport());
    closeDialog.addEventListener("click", () => supportDialog.close());
  },
  openSupport() {
    if (typeof supportDialog.showModal === "function") {
      supportDialog.showModal();
    } else {
      window.location.href = supportDialog.querySelector("a").href;
    }
  },
  setScene(scene) {
    this.scene = scene;
    overlays.intro.dataset.visible = scene === Scene.INTRO ? "true" : "false";
    overlays.gameover.dataset.visible = scene === Scene.GAMEOVER ? "true" : "false";
  },
  startGame() {
    this.reset();
    this.setScene(Scene.PLAYING);
  },
  restart() {
    this.reset();
    this.setScene(Scene.PLAYING);
  },
  reset() {
    this.meter = 100;
    this.score = 0;
    this.invoicesCollected = 0;
    this.progress = 0;
    this.invoiceTimer = 0;
    this.hazardTimer = 0.5;
    this.invoices.length = 0;
    this.hazards.length = 0;
    this.sparks.length = 0;
    this.texts.length = 0;

    this.player.x = WORLD.width / 2;
    this.player.y = WORLD.height - ROAD.offset;
    this.player.angle = -Math.PI / 2;
    this.player.speed = 0;
    this.player.boost = 0;

    this.client.x = WORLD.width / 2;
    this.client.y = ROAD.offset;
    this.client.angle = Math.PI / 2;
    this.client.speed = 200;
    this.client.target = pickNewTarget(this.client.x, this.client.y);

    this.camera.x = this.player.x;
    this.camera.y = this.player.y;

    for (let i = 0; i < 10; i++) {
      this.spawnInvoice();
    }
    for (let i = 0; i < 6; i++) {
      this.spawnHazard();
    }

    this.updateHud();
  },
  finish(success) {
    this.setScene(Scene.GAMEOVER);
    this.bestScore = Math.max(this.bestScore, this.score);
    localStorage.setItem(STORAGE_KEY, String(this.bestScore));

    copyFields.finalScore.textContent = this.score.toLocaleString();
    copyFields.finalBest.textContent = this.bestScore.toLocaleString();
    copyFields.finalInvoices.textContent = `${this.invoicesCollected}`;

    copyFields.message.textContent = success
      ? "You boxed them in and recovered every outstanding invoice. Support will restore access once finance confirms the transfer."
      : "They slipped the city while the retainer emptied out. Service stays locked until payment clears.";

    this.updateHud();
  },
  updateHud() {
    hud.meterFill.style.transform = `scaleX(${clamp(this.meter / 100, 0, 1)})`;
    hud.score.textContent = this.score.toLocaleString();
    hud.invoices.textContent = `${this.invoicesCollected}`;
    hud.best.textContent = this.bestScore.toLocaleString();
    const currentDistance = distance(this.player.x, this.player.y, this.client.x, this.client.y);
    hud.distance.textContent = `${Math.round(currentDistance)}m`;
  },
  loop(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = clamp((timestamp - lastTimestamp) / 1000, 0, 0.12);
    lastTimestamp = timestamp;

    this.update(dt);
    this.render();
    requestAnimationFrame(this.loop.bind(this));
  },
  update(dt) {
    if (this.scene !== Scene.PLAYING) return;

    this.handleInput(dt);
    this.updatePlayer(dt);
    this.updateClient(dt);
    this.updateInvoices(dt);
    this.updateHazards(dt);
    this.updateSparks(dt);
    this.updateTexts(dt);
    this.updateCamera(dt);
    this.spawnEntities(dt);
    this.updateProgress(dt);

    this.meter = clamp(this.meter - dt * BASE_RETainer_DRAIN, 0, 100);
    if (this.meter <= 0) {
      this.finish(false);
    }

    this.updateHud();
    this.drawMinimap();
  },
  handleInput(dt) {
    const forward = (keys.has("w") || keys.has("arrowup") ? 1 : 0) - (keys.has("s") || keys.has("arrowdown") ? 1 : 0);
    const turn = (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0);
    const boosting = keys.has("shift");

    if (forward !== 0) {
      this.player.speed += forward * this.player.acceleration * dt;
    } else {
      this.player.speed *= 1 - (1 - this.player.drag) * dt * 60;
    }

    if (boosting && this.meter > 20) {
      this.player.speed += 220 * dt;
      this.player.boost = clamp(this.player.boost + dt * 2.4, 0, 1);
      this.meter = clamp(this.meter - 14 * dt, 0, 100);
      this.addSpark(this.player.x, this.player.y, 8, Colors.playerGlow, 320);
    } else {
      this.player.boost = clamp(this.player.boost - dt * 2.8, 0, 1);
    }

    this.player.speed = clamp(this.player.speed, this.player.maxReverse, this.player.maxSpeed + this.player.boost * 80);

    const steerFactor = clamp(Math.abs(this.player.speed) / (this.player.maxSpeed * 0.75), 0, 1);
    if (turn !== 0 && Math.abs(this.player.speed) > 4) {
      this.player.angle += turn * this.player.turnSpeed * steerFactor * dt * Math.sign(this.player.speed);
    }
  },
  updatePlayer(dt) {
    const moveX = Math.cos(this.player.angle) * this.player.speed * dt;
    const moveY = Math.sin(this.player.angle) * this.player.speed * dt;
    this.player.x += moveX;
    this.player.y += moveY;

    this.player.x = clamp(this.player.x, 40, WORLD.width - 40);
    this.player.y = clamp(this.player.y, 40, WORLD.height - 40);

    if (!isOnRoad(this.player.x, this.player.y)) {
      this.player.speed *= 0.94;
      this.meter = clamp(this.meter - dt * 3.4, 0, 100);
    }
  },
  updateClient(dt) {
    if (!this.client.target || distance(this.client.x, this.client.y, this.client.target.x, this.client.target.y) < 12) {
      this.client.target = pickNewTarget(this.client.x, this.client.y);
    }

    const targetAngle = Math.atan2(this.client.target.y - this.client.y, this.client.target.x - this.client.x);
    const angleDiff = ((targetAngle - this.client.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    this.client.angle += clamp(angleDiff, -2.2 * dt, 2.2 * dt);

    const desiredSpeed = 180 + Math.random() * 40;
    this.client.speed = lerp(this.client.speed, desiredSpeed, dt * 0.6);

    this.client.x += Math.cos(this.client.angle) * this.client.speed * dt;
    this.client.y += Math.sin(this.client.angle) * this.client.speed * dt;
    this.client.x = clamp(this.client.x, 40, WORLD.width - 40);
    this.client.y = clamp(this.client.y, 40, WORLD.height - 40);
  },
  spawnEntities(dt) {
    this.invoiceTimer -= dt;
    if (this.invoiceTimer <= 0) {
      this.spawnInvoice();
      this.invoiceTimer = rand(3.4, 5.6);
    }

    this.hazardTimer -= dt;
    if (this.hazardTimer <= 0) {
      this.spawnHazard();
      this.hazardTimer = rand(5.5, 8);
    }
  },
  spawnInvoice() {
    const lane = intersections[Math.floor(Math.random() * intersections.length)];
    const angle = Math.random() < 0.5 ? 0 : Math.PI / 2;
    const offset = rand(-ROAD.spacing / 2 + 60, ROAD.spacing / 2 - 60);
    const x = angle === 0 ? clamp(lane.x + offset, 80, WORLD.width - 80) : lane.x;
    const y = angle === 0 ? lane.y : clamp(lane.y + offset, 80, WORLD.height - 80);
    this.invoices.push({
      x,
      y,
      pulse: rand(0, Math.PI * 2),
      value: rand(420, 700),
      radius: 22,
      drift: Math.random() < 0.4 ? rand(-24, 24) : 0,
    });
  },
  spawnHazard() {
    const choice = Math.random();
    if (choice < 0.55) {
      const lane = intersections[Math.floor(Math.random() * intersections.length)];
      const horizontal = Math.random() < 0.5;
      const offset = rand(-ROAD.spacing / 2 + 80, ROAD.spacing / 2 - 80);
      this.hazards.push({
        type: "block",
        x: horizontal ? clamp(lane.x + offset, 80, WORLD.width - 80) : lane.x,
        y: horizontal ? lane.y : clamp(lane.y + offset, 80, WORLD.height - 80),
        radius: 34,
        life: rand(8, 14),
      });
    } else {
      const lane = intersections[Math.floor(Math.random() * intersections.length)];
      const horizontal = Math.random() < 0.5;
      const startOffset = rand(-ROAD.spacing / 2 + 60, ROAD.spacing / 2 - 60);
      this.hazards.push({
        type: "drone",
        x: horizontal ? clamp(lane.x + startOffset, 80, WORLD.width - 80) : lane.x,
        y: horizontal ? lane.y : clamp(lane.y + startOffset, 80, WORLD.height - 80),
        vx: horizontal ? (Math.random() < 0.5 ? -1 : 1) * rand(120, 180) : 0,
        vy: horizontal ? 0 : (Math.random() < 0.5 ? -1 : 1) * rand(120, 180),
        radius: 26,
        life: rand(6, 10),
      });
    }
  },
  updateInvoices(dt) {
    this.invoices = this.invoices.filter((invoice) => {
      invoice.pulse += dt * 3;
      if (invoice.drift) {
        invoice.x += invoice.drift * dt;
        invoice.y += invoice.drift * 0.25 * dt;
      }

      if (!isOnRoad(invoice.x, invoice.y)) {
        invoice.x = clamp(invoice.x, ROAD.offset * 0.5, WORLD.width - ROAD.offset * 0.5);
        invoice.y = clamp(invoice.y, ROAD.offset * 0.5, WORLD.height - ROAD.offset * 0.5);
      }

      if (distance(invoice.x, invoice.y, this.player.x, this.player.y) < this.player.hitRadius + invoice.radius) {
        this.collectInvoice(invoice);
        return false;
      }

      return true;
    });
  },
  collectInvoice(invoice) {
    this.invoicesCollected += 1;
    this.progress += 8;
    this.score += Math.round(invoice.value);
    this.meter = clamp(this.meter + 14, 0, 100);
    this.addText("+ Invoice", invoice.x, invoice.y - 24, Colors.invoiceGlow);
    this.addSpark(invoice.x, invoice.y, 14, Colors.invoiceGlow, 200);
    screenShake = Math.min(screenShake + 10, 22);
  },
  updateHazards(dt) {
    this.hazards = this.hazards.filter((hazard) => {
      hazard.life -= dt;
      if (hazard.type === "drone") {
        hazard.x += hazard.vx * dt;
        hazard.y += hazard.vy * dt;
        if (!isOnRoad(hazard.x, hazard.y)) {
          hazard.vx *= -1;
          hazard.vy *= -1;
        }
      }

      const dist = distance(hazard.x, hazard.y, this.player.x, this.player.y);
      if (dist < hazard.radius + this.player.hitRadius) {
        this.meter = clamp(this.meter - (hazard.type === "block" ? 18 : 12), 0, 100);
        this.player.speed *= 0.6;
        this.progress = Math.max(0, this.progress - 4);
        screenShake = Math.min(screenShake + 18, 28);
        this.addText(hazard.type === "block" ? "Roadblock!" : "Drone Hit!", hazard.x, hazard.y, Colors.hazard);
        this.addSpark(hazard.x, hazard.y, 20, Colors.hazard, 140);
        hazard.life = 0;
      }
      return hazard.life > 0;
    });
  },
  updateSparks(dt) {
    this.sparks = this.sparks.filter((spark) => {
      spark.life -= dt;
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.vy += spark.gravity * dt;
      return spark.life > 0;
    });
  },
  updateTexts(dt) {
    this.texts = this.texts.filter((text) => {
      text.life -= dt;
      text.y -= dt * 42;
      return text.life > 0;
    });
  },
  updateCamera(dt) {
    const offsetX = Math.cos(this.player.angle) * 120;
    const offsetY = Math.sin(this.player.angle) * 80;
    const targetX = clamp(this.player.x + offsetX, canvas.width / 2, WORLD.width - canvas.width / 2);
    const targetY = clamp(this.player.y + offsetY, canvas.height / 2, WORLD.height - canvas.height / 2);
    this.camera.x = lerp(this.camera.x, targetX, dt * 2.8);
    this.camera.y = lerp(this.camera.y, targetY, dt * 2.8);
  },
  updateProgress(dt) {
    const dist = distance(this.player.x, this.player.y, this.client.x, this.client.y);
    if (dist < 260) {
      const proximity = clamp(1 - dist / 260, 0, 1);
      this.progress += dt * 18 * (1 + this.player.boost * 1.6) * proximity;
      this.score += Math.round(dt * 80 * proximity);
      this.meter = clamp(this.meter + dt * 12 * proximity, 0, 100);
    }

    if (this.progress >= PROGRESS_TARGET) {
      this.finish(true);
    }
  },
  addSpark(x, y, count, color, speed) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(angle) * rand(speed * 0.3, speed),
        vy: Math.sin(angle) * rand(speed * 0.3, speed),
        gravity: 320,
        life: rand(0.25, 0.6),
        color,
        size: rand(1.6, 3.4),
      });
    }
  },
  addText(text, x, y, color) {
    this.texts.push({
      text,
      x,
      y,
      color,
      life: 1.2,
    });
  },
  render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const shakeX = screenShake > 0 ? rand(-screenShake, screenShake) * 0.4 : 0;
    const shakeY = screenShake > 0 ? rand(-screenShake, screenShake) * 0.4 : 0;
    screenShake = Math.max(0, screenShake - 0.9);

    const originX = Math.floor(canvas.width / 2 - this.camera.x + shakeX);
    const originY = Math.floor(canvas.height / 2 - this.camera.y + shakeY);

    ctx.save();
    ctx.translate(originX, originY);

    this.drawWorld();
    this.drawInvoices();
    this.drawHazards();
    this.drawSparks();
    this.drawClient();
    this.drawPlayer();
    this.drawFloatingText();

    ctx.restore();

    this.drawProgressBar();
  },
  drawWorld() {
    ctx.fillStyle = Colors.building;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    ctx.fillStyle = Colors.sidewalk;
    ctx.fillRect(ROAD.offset / 2, ROAD.offset / 2, WORLD.width - ROAD.offset, WORLD.height - ROAD.offset);

    ctx.fillStyle = Colors.asphalt;
    for (const x of verticalRoads) {
      ctx.fillRect(x - ROAD.width / 2, 0, ROAD.width, WORLD.height);
    }
    for (const y of horizontalRoads) {
      ctx.fillRect(0, y - ROAD.width / 2, WORLD.width, ROAD.width);
    }

    ctx.strokeStyle = Colors.asphaltEdge;
    ctx.lineWidth = 6;
    ctx.setLineDash([24, 24]);
    for (const x of verticalRoads) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, WORLD.height);
      ctx.stroke();
    }
    for (const y of horizontalRoads) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD.width, y);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 2;
    for (const lane of intersections) {
      ctx.strokeRect(lane.x - ROAD.spacing / 2 + 46, lane.y - ROAD.spacing / 2 + 46, ROAD.spacing - 92, ROAD.spacing - 92);
    }
  },
  drawPlayer() {
    ctx.save();
    ctx.translate(this.player.x, this.player.y);
    ctx.rotate(this.player.angle);
    ctx.shadowColor = Colors.playerGlow;
    ctx.shadowBlur = 24 + this.player.boost * 30;
    ctx.fillStyle = Colors.player;
    roundedCar(ctx, -this.player.length / 2, -this.player.width / 2, this.player.length, this.player.width, 16);
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fillRect(-this.player.length / 4, -this.player.width / 2 + 10, this.player.length / 2, this.player.width - 20);
    ctx.restore();
  },
  drawClient() {
    ctx.save();
    ctx.translate(this.client.x, this.client.y);
    ctx.rotate(this.client.angle);
    ctx.shadowColor = Colors.clientGlow;
    ctx.shadowBlur = 20;
    ctx.fillStyle = Colors.client;
    roundedCar(ctx, -48, -22, 96, 44, 14);
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.fillRect(-30, -18, 60, 22);
    ctx.restore();
  },
  drawInvoices() {
    for (const invoice of this.invoices) {
      ctx.save();
      ctx.translate(invoice.x, invoice.y);
      const pulse = Math.sin(invoice.pulse) * 0.2 + 1;
      ctx.fillStyle = `rgba(123, 249, 208, ${0.2 + pulse * 0.25})`;
      ctx.beginPath();
      ctx.arc(0, 0, invoice.radius * (1.4 + pulse * 0.2), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = Colors.invoiceGlow;
      ctx.beginPath();
      ctx.arc(0, 0, invoice.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = Colors.invoice;
      ctx.font = "bold 14px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("INVOICE", 0, 0);
      ctx.restore();
    }
  },
  drawHazards() {
    for (const hazard of this.hazards) {
      ctx.save();
      ctx.translate(hazard.x, hazard.y);
      if (hazard.type === "block") {
        ctx.fillStyle = Colors.hazard;
        roundedCar(ctx, -44, -20, 88, 40, 12);
        ctx.fillStyle = Colors.hazardAlt;
        ctx.fillRect(-28, -10, 56, 20);
      } else {
        ctx.fillStyle = Colors.hazardAlt;
        ctx.beginPath();
        ctx.arc(0, 0, hazard.radius + 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = Colors.hazard;
        ctx.beginPath();
        ctx.arc(0, 0, hazard.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.fillRect(-10, -hazard.radius - 4, 20, 8);
      }
      ctx.restore();
    }
  },
  drawSparks() {
    ctx.save();
    for (const spark of this.sparks) {
      ctx.globalAlpha = clamp(spark.life * 3, 0, 1);
      ctx.fillStyle = spark.color;
      ctx.beginPath();
      ctx.arc(spark.x, spark.y, spark.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  },
  drawFloatingText() {
    ctx.save();
    ctx.font = "bold 18px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    for (const text of this.texts) {
      ctx.globalAlpha = clamp(text.life, 0, 1);
      ctx.fillStyle = text.color;
      ctx.fillText(text.text, text.x, text.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  },
  drawProgressBar() {
    const completion = clamp(this.progress / PROGRESS_TARGET, 0, 1);
    const barWidth = canvas.width - 160;
    const barX = 80;
    const barY = canvas.height - 36;

    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    roundedRect(ctx, barX, barY, barWidth, 12, 6);
    ctx.fill();

    ctx.fillStyle = "rgba(97,246,211,0.9)";
    roundedRect(ctx, barX, barY, barWidth * completion, 12, 6);
    ctx.fill();

    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.font = "14px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`Pressure Applied ${(completion * 100).toFixed(0)}%`, canvas.width / 2, barY - 10);
    ctx.restore();
  },
  drawMinimap() {
    const scale = Math.min(minimapCanvas.width / WORLD.width, minimapCanvas.height / WORLD.height);
    const offsetX = (minimapCanvas.width - WORLD.width * scale) / 2;
    const offsetY = (minimapCanvas.height - WORLD.height * scale) / 2;

    minimapCtx.fillStyle = "rgba(8, 12, 24, 0.92)";
    minimapCtx.fillRect(0, 0, minimapCanvas.width, minimapCanvas.height);

    minimapCtx.fillStyle = "rgba(24, 32, 56, 0.9)";
    minimapCtx.fillRect(offsetX, offsetY, WORLD.width * scale, WORLD.height * scale);

    minimapCtx.strokeStyle = "rgba(90, 100, 140, 0.6)";
    minimapCtx.lineWidth = 2;
    for (const x of verticalRoads) {
      minimapCtx.beginPath();
      minimapCtx.moveTo(offsetX + x * scale, offsetY);
      minimapCtx.lineTo(offsetX + x * scale, offsetY + WORLD.height * scale);
      minimapCtx.stroke();
    }
    for (const y of horizontalRoads) {
      minimapCtx.beginPath();
      minimapCtx.moveTo(offsetX, offsetY + y * scale);
      minimapCtx.lineTo(offsetX + WORLD.width * scale, offsetY + y * scale);
      minimapCtx.stroke();
    }

    const drawDot = (color, x, y, size) => {
      minimapCtx.fillStyle = color;
      minimapCtx.beginPath();
      minimapCtx.arc(offsetX + x * scale, offsetY + y * scale, size, 0, Math.PI * 2);
      minimapCtx.fill();
    };

    for (const invoice of this.invoices) {
      drawDot("rgba(123,249,208,0.6)", invoice.x, invoice.y, 3);
    }
    for (const hazard of this.hazards) {
      drawDot("rgba(255,95,127,0.6)", hazard.x, hazard.y, 2.5);
    }

    drawDot("#63f7d4", this.player.x, this.player.y, 4.5);
    drawDot("#ffb86c", this.client.x, this.client.y, 4.5);
  },
};

function isOnRoad(x, y) {
  let onVertical = false;
  for (const rx of verticalRoads) {
    if (Math.abs(x - rx) < ROAD.width / 2 + 12) {
      onVertical = true;
      break;
    }
  }
  let onHorizontal = false;
  for (const ry of horizontalRoads) {
    if (Math.abs(y - ry) < ROAD.width / 2 + 12) {
      onHorizontal = true;
      break;
    }
  }
  return onVertical || onHorizontal;
}

function pickNewTarget(x, y) {
  const options = intersections.filter((node) => {
    const sameAxis = Math.abs(node.x - x) < 4 || Math.abs(node.y - y) < 4;
    const distanceOK = distance(node.x, node.y, x, y) > ROAD.spacing * 0.6;
    return sameAxis && distanceOK;
  });
  return options[Math.floor(Math.random() * options.length)] || intersections[0];
}

function roundedRect(context, x, y, width, height, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.lineTo(x + width - radius, y);
  context.quadraticCurveTo(x + width, y, x + width, y + radius);
  context.lineTo(x + width, y + height - radius);
  context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  context.lineTo(x + radius, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - radius);
  context.lineTo(x, y + radius);
  context.quadraticCurveTo(x, y, x + radius, y);
  context.closePath();
}

function roundedCar(context, x, y, length, width, radius) {
  roundedRect(context, x, y, length, width, radius);
  context.fill();
}

Game.init();
