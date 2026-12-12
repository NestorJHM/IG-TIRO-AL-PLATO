import { TWO_HAND } from "./config.js";
export { TWO_HAND } from "./config.js";

// Compara la mano delantera con los ejes de la culata, no con el suelo.
// Así, mover o inclinar las dos manos juntas sirve para apuntar, no para recargar.
export class TwoHandGesture {
  constructor() {
    this.reset();
  }
  reset() {
    this.baseline = null;
    this.holding = false;
    this.open = false;
    this.opening = 0;
    this.openTime = 0;
    this.closeTime = 0;
  }

  update({ stock, front, forward, up, held, tracked }, delta) {
    const dx = front.x - stock.x,
      dy = front.y - stock.y,
      dz = front.z - stock.z;
    const distance = Math.hypot(dx, dy, dz);
    const alongStock = dx * forward.x + dy * forward.y + dz * forward.z;
    const valid =
      held &&
      tracked &&
      distance >= TWO_HAND.minDistance &&
      distance <= TWO_HAND.maxDistance &&
      alongStock > distance * TWO_HAND.minForwardFraction;
    if (!valid) {
      // Una pérdida de seguimiento no cambia la postura de referencia.
      if (!held) this.holding = false;
      this.openTime = this.closeTime = 0;
      return {
        valid: false,
        canFire: false,
        opening: this.opening,
        opened: false,
        closed: false,
      };
    }
    const pitch = Math.atan2(dx * up.x + dy * up.y + dz * up.z, alongStock);
    if (this.baseline === null || (!this.holding && !this.open)) this.baseline = pitch;
    this.holding = true;
    this.opening = Math.max(0, Math.min(TWO_HAND.maxOpening, this.baseline - pitch));
    let opened = false,
      closed = false;
    if (!this.open) {
      this.openTime = this.opening >= TWO_HAND.openAngle ? this.openTime + delta : 0;
      if (this.openTime >= TWO_HAND.debounce) {
        this.open = true;
        this.openTime = 0;
        opened = true;
      }
    } else {
      this.closeTime = this.opening <= TWO_HAND.closeAngle ? this.closeTime + delta : 0;
      if (this.closeTime >= TWO_HAND.debounce) {
        this.open = false;
        this.closeTime = 0;
        closed = true;
      }
    }
    return {
      valid: true,
      canFire: !this.open && this.opening <= TWO_HAND.closeAngle,
      opening: this.opening,
      opened,
      closed,
    };
  }
}
