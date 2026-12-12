// La bienvenida y la ayuda dejan la partida en pausa.
export class VRSessionGate {
  constructor() {
    this.active = false;
    this.helpVisible = false;
    this.handedness = null;
    this.choosingHand = false;
    this.pendingStart = false;
  }
  get handSelectionVisible() {
    return this.active && this.choosingHand;
  }
  get running() {
    return this.active && !this.helpVisible;
  }
  enter() {
    this.active = true;
    this.helpVisible = false;
  }
  exit() {
    this.active = false;
    this.helpVisible = false;
  }
  setHelp(show) {
    this.helpVisible = this.active && show;
  }
  requestStart(newPlayer = false) {
    if (!this.running) return false;
    if (newPlayer && !this.pendingStart && !this.choosingHand) this.handedness = null;
    this.pendingStart = true;
    this.choosingHand = !this.handedness;
    return !this.choosingHand;
  }
  chooseHand(hand) {
    if (!this.running || !this.choosingHand || !["left", "right"].includes(hand)) return false;
    this.handedness = hand;
    this.choosingHand = false;
    this.pendingStart = true;
    return true;
  }
  completeStart() {
    this.pendingStart = false;
  }
}
