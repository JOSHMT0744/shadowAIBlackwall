import { Controller } from "@hotwired/stimulus";

export default class extends Controller {
  static values = {
    target: String,
    active: { type: Boolean, default: true },
  };

  connect() {
    this.characters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+";
    if (this.activeValue) {
      this.startScrambling();
    } else {
      this.element.innerText = this.targetValue;
    }
  }

  startScrambling() {
    this.interval = setInterval(() => {
      let scrambled = "";
      for (let i = 0; i < this.targetValue.length; i++) {
        scrambled += this.characters.charAt(
          Math.floor(Math.random() * this.characters.length),
        );
      }
      this.element.innerText = scrambled;
    }, 70);
  }

  stopScrambling() {
    if (this.interval) {
      clearInterval(this.interval);
      this.element.innerText = this.targetValue;
      this.element.classList.add("transition-all", "duration-500", "glow-blue");
    }
  }
}
