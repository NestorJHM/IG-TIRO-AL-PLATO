import { TWO_HAND } from "./config.js";
export { TWO_HAND } from "./config.js";

// La recarga sigue el desplazamiento vertical del guardamanos en el mundo.
// Los giros de los mandos y los movimientos en X/Z no son gestos de recarga.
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
    this.previousY = null;
  }

  update({ stock, front, forward, held, tracked }, delta) {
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
    if (this.baseline && this.previousY) {
      const stockMove = stock.y - this.previousY.stock;
      const frontMove = front.y - this.previousY.front;
      // Trasladar las dos manos juntas no equivale a bajar el guardamanos.
      if (stockMove * frontMove > 0) {
        this.baseline.frontY += Math.sign(stockMove) * Math.min(Math.abs(stockMove), Math.abs(frontMove));
      }
    }
    this.previousY = { stock: stock.y, front: front.y };
    const horizontalDrift = this.baseline
      ? Math.hypot(dx - this.baseline.x, dz - this.baseline.z) : 0;
    const alignment = alongStock / distance;
    const rotationChange = this.baseline ? Math.hypot(
      forward.x - this.baseline.forward.x,
      forward.y - this.baseline.forward.y,
      forward.z - this.baseline.forward.z,
    ) : 0;
    // Inclinar los dos mandos juntos para apuntar no inicia una recarga.
    const followsAim = rotationChange > 0.1 && Math.abs(alignment - this.baseline.alignment) < 0.02;
    if (this.baseline === null || (!this.open && (!this.holding || followsAim || horizontalDrift > TWO_HAND.horizontalTolerance))) {
      this.baseline = { x: dx, y: dy, z: dz, frontY: front.y, forward: { ...forward }, alignment };
      this.openTime = 0;
    }
    this.holding = true;
    const relativeDrop = this.baseline.y - dy;
    const frontDrop = this.baseline.frontY - front.y;
    const drop = Math.max(0, Math.min(relativeDrop, frontDrop));
    const verticalGesture = Math.hypot(dx - this.baseline.x, dz - this.baseline.z) <= TWO_HAND.horizontalTolerance;
    this.opening = Math.min(TWO_HAND.maxOpening,
      Math.atan2(drop, Math.max(TWO_HAND.minDistance, Math.hypot(this.baseline.x, this.baseline.z))));
    let opened = false,
      closed = false;
    if (!this.open) {
      this.openTime = verticalGesture && drop >= TWO_HAND.openDistance ? this.openTime + delta : 0;
      if (this.openTime >= TWO_HAND.debounce) {
        this.open = true;
        this.openTime = 0;
        opened = true;
      }
    } else {
      const raised = Math.max(relativeDrop, frontDrop) <= TWO_HAND.closeDistance;
      this.closeTime = verticalGesture && raised ? this.closeTime + delta : 0;
      if (this.closeTime >= TWO_HAND.debounce) {
        this.open = false;
        this.closeTime = 0;
        closed = true;
      }
    }
    return {
      valid: true,
      canFire: !this.open && drop <= TWO_HAND.closeDistance,
      opening: this.opening,
      opened,
      closed,
    };
  }
}
