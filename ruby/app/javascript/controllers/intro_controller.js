import { Controller } from "@hotwired/stimulus";

export default class extends Controller {
  static targets = ["text", "tileGrid"];

  connect() {
    this.characters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+";
    this.targetWord = "BLACKWALL";
    this.isLocked = false;
    this.scrambleInterval = setInterval(() => this.scramble(), 50);
    this.createTiles();
  }

  createTiles() {
    this.tileGridTarget.innerHTML = "";
    // Create a 10x10 grid of tiles
    for (let i = 0; i < 100; i++) {
      const tile = document.createElement("div");
      // Start as invisible, we'll flash them to black before the wipe
      tile.classList.add(
        "bg-black",
        "opacity-0",
        "transition-opacity",
        "duration-200",
      );
      tile.dataset.index = i;
      this.tileGridTarget.appendChild(tile);
    }
  }

  scramble() {
    if (this.isLocked) return;

    let scrambled = "";
    for (let i = 0; i < this.targetWord.length; i++) {
      scrambled += this.characters.charAt(
        Math.floor(Math.random() * this.characters.length),
      );
    }
    this.textTarget.innerText = scrambled;
  }

  lock(event) {
    if (this.isLocked) return;
    this.isLocked = true;
    clearInterval(this.scrambleInterval);

    this.textTarget.innerText = this.targetWord;
    this.textTarget.classList.add("text-cyber-blue", "glow-blue");

    setTimeout(() => {
      this.triggerTileWipe();
    }, 1000);
  }

  triggerTileWipe() {
    const tiles = Array.from(this.tileGridTarget.children);

    // Phase 1: Sudden black-out (tiles flash to black)
    tiles.forEach((tile) => {
      tile.classList.replace("opacity-0", "opacity-100");
    });

    // Phase 2: Diagonal wave vanish
    setTimeout(() => {
      tiles.forEach((tile) => {
        const index = parseInt(tile.dataset.index);
        const row = Math.floor(index / 10);
        const col = index % 10;
        const delay = (row + col) * 60; // Diagonal delay pattern

        setTimeout(() => {
          tile.classList.add("animate-tile-vanish");
        }, delay);
      });

      // Redirect after the longest delay + animation duration
      setTimeout(
        () => {
          window.location.href = "/arena";
        },
        (9 + 9) * 60 + 500,
      );
    }, 400);
  }
}
