// Los dos modos comparten partida; la bienvenida y la ayuda la dejan en pausa.
export class VRSessionGate {
  constructor() {
    this.mode = null;
    this.helpVisible = false;
    this.handedness = null;
    this.choosingHand = false;
    this.pendingStart = false;
  }
  get active() {
    return this.mode !== null;
  }
  get handSelectionVisible() {
    return this.active && this.choosingHand;
  }
  get running() {
    return this.active && !this.helpVisible;
  }
  enter(mode = "vr") {
    if (!["vr", "desktop"].includes(mode)) return;
    this.mode = mode;
    this.helpVisible = false;
  }
  exit() {
    this.mode = null;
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
