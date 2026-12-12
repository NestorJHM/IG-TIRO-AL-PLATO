import { ARCADE, LEVELS, SHOTGUN } from "./config.js";
export { SHOTGUN } from "./config.js";

export class ClayGame {
  constructor(options = ARCADE, weapon = SHOTGUN) {
    this.options = options;
    this.weapon = weapon;
    this.playerName = options.defaultPlayer;
    this.level = LEVELS[0];
    this.reset();
  }
  get roundCount() {
    return this.options.rounds.length;
  }
  selectLevel(id) {
    if (!this.newPlayer) return false;
    const level = LEVELS.find((entry) => entry.id === id);
    if (!level) return false;
    this.level = level;
    return true;
  }
  get totalTandas() {
    return this.options.rounds.reduce((sum, round) => sum + round.tandas, 0);
  }
  get totalPlates() {
    return this.totalTandas * this.options.targetsPerTanda;
  }
  get roundSize() {
    return this.options.targetsPerTanda;
  }
  get difficulty() {
    return this.options.rounds[this.roundIndex];
  }
  get maxPlateScore() {
    return this.totalTandas * this.options.perfectDoublePoints;
  }
  get awaitingStart() {
    return ["ready", "between", "finished"].includes(this.phase);
  }
  get newPlayer() {
    return ["ready", "finished"].includes(this.phase);
  }
  get waitingForReloadPrompt() {
    return this.phase === "between" && this.betweenNeedsReload &&
      this.betweenElapsed < this.options.reloadPromptSeconds;
  }
  get startBlockReason() {
    if (this.breakOpen) return "Cierra la escopeta antes de empezar.";
    if (this.reloadRemaining > 0) return "Espera a que termine la recarga.";
    if (this.phase !== "finished" && this.ammo < this.options.minAmmoToStart) {
      return `Carga los ${this.weapon.capacity} cartuchos antes de empezar.`;
    }
    return "";
  }
  reset(name = this.playerName) {
    this.playerName = name;
    this.phase = "ready";
    this.roundIndex = 0;
    this.launchedTandas = 0;
    this.completedTandas = 0;
    this.ammo = this.weapon.capacity;
    this.reloadRemaining = 0;
    this.reloadMode = null;
    this.reloadReady = false;
    this.breakOpen = false;
    this.cooldown = 0;
    this.countdown = 0;
    this.betweenElapsed = 0;
    this.betweenNeedsReload = false;
    this.remaining = 0;
    this.hits = 0;
    this.shots = 0;
    this.score = 0;
    this.perfectDoubles = 0;
    this.ufoHits = 0;
    this.tanda = null;
    this.lastPerfect = false;
  }
  roundForTanda(index) {
    let end = 0;
    for (let i = 0; i < this.options.rounds.length; i++) {
      end += this.options.rounds[i].tandas;
      if (index < end) return i;
    }
    return this.options.rounds.length - 1;
  }
  advance() {
    if (this.breakOpen) return false;
    if (this.phase === "finished") this.reset();
    if (!["ready", "between"].includes(this.phase)) return false;
    if (this.ammo < this.options.minAmmoToStart || this.reloadRemaining > 0) return false;
    this.roundIndex = this.roundForTanda(this.launchedTandas);
    this.launchedTandas++;
    this.tanda = { hits: 0, shotIds: [], hitShotIds: new Set(), reloads: 0 };
    this.lastPerfect = false;
    this.phase = "countdown";
    this.countdown = this.options.countdownSeconds;
    return true;
  }
  fire({ allowBonus = false } = {}) {
    if (this.breakOpen) return { fired: false, reason: "Cierra la escopeta antes de disparar." };
    const bonusWindow = allowBonus && ["countdown", "between"].includes(this.phase);
    if (this.phase !== "playing" && !bonusWindow)
      return { fired: false, reason: "Espera al lanzamiento." };
    if (this.reloadRemaining > 0) return { fired: false, reason: "Recargando…" };
    if (this.ammo === 0)
      return {
        fired: false,
        reason: "Sin cartuchos. Pulsa el gatillo del guardamanos o R para recargar.",
      };
    if (this.cooldown > 0) return { fired: false, reason: "" };
    this.ammo--;
    this.shots++;
    this.cooldown = this.weapon.cooldown;
    if (this.phase === "playing") this.tanda.shotIds.push(this.shots);
    return { fired: true, shotId: this.shots };
  }
  markReload() {
    if (this.phase === "playing" && this.tanda) this.tanda.reloads++;
  }
  reload() {
    if (
      this.breakOpen ||
      this.phase === "finished" ||
      this.ammo === this.weapon.capacity ||
      this.reloadRemaining > 0
    )
      return false;
    this.reloadMode = "timed";
    this.reloadRemaining = this.weapon.reloadSeconds;
    this.markReload();
    return true;
  }
  openAction() {
    if (this.breakOpen) return false;
    this.breakOpen = true;
    if (this.phase === "finished" || this.ammo === this.weapon.capacity) return false;
    this.reloadMode = "gesture";
    this.reloadReady = false;
    this.reloadRemaining = this.weapon.reloadSeconds;
    this.markReload();
    return true;
  }
  closeAction() {
    if (!this.breakOpen) return false;
    const loaded = this.reloadMode === "gesture" && this.reloadReady;
    if (loaded) this.ammo = this.weapon.capacity;
    this.cancelAction();
    return loaded;
  }
  cancelAction() {
    this.breakOpen = false;
    this.reloadRemaining = 0;
    this.reloadMode = null;
    this.reloadReady = false;
  }
  tick(delta) {
    if (this.phase === "between") this.betweenElapsed += delta;
    this.cooldown = Math.max(0, this.cooldown - delta);
    if (this.reloadRemaining > 0) {
      this.reloadRemaining = Math.max(0, this.reloadRemaining - delta);
      if (this.reloadRemaining === 0) {
        if (this.reloadMode === "gesture") this.reloadReady = true;
        else {
          this.ammo = this.weapon.capacity;
          this.reloadMode = null;
        }
      }
    }
    if (this.phase === "countdown") {
      this.countdown = Math.max(0, this.countdown - delta);
      if (this.countdown === 0) {
        this.phase = "playing";
        this.remaining = this.roundSize;
        return this.roundSize;
      }
    }
    return 0;
  }
  resolvePlate(hit, shotId = this.shots) {
    if (this.phase !== "playing" || this.remaining === 0) return;
    this.remaining--;
    if (hit) {
      this.hits++;
      this.tanda.hits++;
      this.score += this.options.platePoints;
      this.tanda.hitShotIds.add(shotId);
    }
    if (this.remaining === 0) {
      const clean =
        this.tanda.hits === this.roundSize &&
        this.tanda.reloads === 0 &&
        this.tanda.shotIds.length === this.options.perfectShotCount &&
        this.tanda.hitShotIds.size === this.options.perfectShotCount &&
        this.tanda.shotIds.every((id) => this.tanda.hitShotIds.has(id));
      this.lastPerfect = clean;
      if (clean) {
        this.score += this.options.perfectDoublePoints - this.roundSize * this.options.platePoints;
        this.perfectDoubles++;
      }
      this.completedTandas++;
      this.betweenElapsed = 0;
      this.betweenNeedsReload = this.ammo < this.options.minAmmoToStart;
      this.phase = this.completedTandas === this.totalTandas ? "finished" : "between";
    }
  }
  awardUfo() {
    this.ufoHits++;
    this.score += this.options.ufoPoints;
  }
}
