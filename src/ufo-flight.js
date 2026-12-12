import { UFO } from "./config.js";
export class UfoFlight {
  constructor(options = UFO, random = Math.random) {
    this.options = options;
    this.random = random;
    this.reset();
  }
  range(min, max) {
    return min + (max - min) * this.random();
  }
  reset() {
    this.active = false;
    this.elapsed = 0;
    this.wait = this.range(this.options.intervalMin, this.options.intervalMax);
  }
  update(delta, canSpawn) {
    if (this.active) {
      this.elapsed += delta;
      this.x += this.direction * this.speed * delta;
      if (this.x < this.options.minX || this.x > this.options.maxX) this.reset();
    } else if (canSpawn) {
      this.wait -= delta;
      if (this.wait <= 0) {
        this.active = true;
        this.elapsed = 0;
        this.direction = this.random() < 0.5 ? 1 : -1;
        this.x = this.direction > 0 ? this.options.minX : this.options.maxX;
        this.y = this.range(this.options.minHeight, this.options.maxHeight);
        this.z = this.range(this.options.minDepth, this.options.maxDepth);
        this.speed = this.range(this.options.minSpeed, this.options.maxSpeed);
      }
    }
  }
  hit() {
    if (!this.active) return false;
    this.reset();
    return true;
  }
}
