import { AIM } from "./config.js";

export class AdaptiveAim {
  constructor(options = AIM) {
    this.options = options;
    this.beginTanda();
  }
  beginTanda() {
    this.scale = this.options.baseScale;
    this.frozen = false;
    this.resetMotion();
  }
  resetMotion() {
    this.previous = null;
    this.smoothedSpeed = 0;
  }
  update(direction, delta) {
    if (!direction || delta <= 0) return;
    const length = Math.hypot(direction.x, direction.y, direction.z);
    if (!length) return;
    const current = {
      x: direction.x / length,
      y: direction.y / length,
      z: direction.z / length,
    };
    if (this.previous) {
      const dot = Math.max(
        -1,
        Math.min(
          1,
          current.x * this.previous.x + current.y * this.previous.y + current.z * this.previous.z,
        ),
      );
      const speed = (Math.acos(dot) * 180) / Math.PI / delta;
      const blend = 1 - Math.exp(-delta / this.options.smoothingSeconds);
      this.smoothedSpeed += (speed - this.smoothedSpeed) * blend;
      if (!this.frozen && this.smoothedSpeed > this.options.motionThresholdDegrees) {
        const amount = Math.min(
          1,
          (this.smoothedSpeed - this.options.motionThresholdDegrees) /
            (this.options.motionCeilingDegrees - this.options.motionThresholdDegrees),
        );
        this.scale = Math.max(
          this.options.minScale,
          this.scale - amount * this.options.shrinkPerSecond * delta,
        );
      }
    }
    this.previous = current;
  }
  recordShot(hits) {
    if (hits > 0) {
      this.scale = Math.min(this.options.maxScale, this.scale + this.options.growthPerHit * hits);
      this.frozen = false;
    } else if (this.options.freezeOnMiss) this.frozen = true;
  }
}
