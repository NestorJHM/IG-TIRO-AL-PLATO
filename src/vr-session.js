// La bienvenida y la ayuda dejan la partida en pausa.
export class VRSessionGate {
  constructor() {
    this.active = false;
    this.helpVisible = false;
    this.handedness = null;
    this.choosingHand = false;
    this.pendingStart = false;
    this.introVisible = false;
    this.introSeen = false;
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
    this.introVisible = false;
  }
  exit() {
    this.active = false;
    this.helpVisible = false;
    this.introVisible = false;
  }
  showIntro() {
    if (!this.active || this.introSeen) return;
    this.introVisible = true;
    this.helpVisible = true;
    this.choosingHand = false;
  }
  setHelp(show) {
    if (this.introVisible && !show) {
      this.introVisible = this.helpVisible = false;
      this.introSeen = true;
      this.requestStart();
      return;
    }
    this.helpVisible = this.active && show;
  }
  requestStart() {
    if (!this.running) return false;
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
