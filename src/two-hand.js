import { TWO_HAND } from "./config.js";
export { TWO_HAND } from "./config.js";

// Los mandos solo determinan el agarre y la puntería. La recarga usa el gatillo.
export class TwoHandGesture {
  constructor() {
    this.reset();
  }
  reset() {
    this.open = false;
    this.opening = 0;
  }
  update({ stock, front, forward, held, tracked }) {
    const dx = front.x - stock.x;
    const dy = front.y - stock.y;
    const dz = front.z - stock.z;
    const distance = Math.hypot(dx, dy, dz);
    const alongStock = dx * forward.x + dy * forward.y + dz * forward.z;
    const valid = Boolean(held && tracked &&
      distance >= TWO_HAND.minDistance && distance <= TWO_HAND.maxDistance &&
      alongStock > distance * TWO_HAND.minForwardFraction);
    return { valid, canFire: valid, opening: 0, opened: false, closed: false };
  }
}
