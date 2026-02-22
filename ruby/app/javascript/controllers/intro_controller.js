import { Controller } from "@hotwired/stimulus";

export default class extends Controller {
  static targets = ["text", "tileGrid"];

  connect() {
    this.characters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
    this.targetWord = "Blackwall";
    this.isLocked = false;
    this.wiping = false;
    this.totalTiles = 100;
    this.scrambleInterval = setInterval(() => this.scramble(), 50);
    this.createTiles();
  }

  createTiles() {
    this.tileGridTarget.innerHTML = "";
    for (let i = 0; i < this.totalTiles; i++) {
      const tile = document.createElement("div");
      tile.classList.add(
        "bg-white",
        "opacity-0",
        "transition-opacity",
        "duration-100",
        "ease-in",
      );
      tile.dataset.index = i;
      this.tileGridTarget.appendChild(tile);
    }
  }

  scramble() {
    if (this.isLocked || this.wiping) return;

    let scrambled = "";
    for (let i = 0; i < this.targetWord.length; i++) {
      scrambled += this.characters.charAt(
        Math.floor(Math.random() * this.characters.length),
      );
    }
    this.textTarget.innerText = scrambled;
  }

  lock() {
    if (this.wiping) return;
    this.wiping = true;
    this.isLocked = true;
    clearInterval(this.scrambleInterval);

    this.textTarget.innerText = this.targetWord;
    this.tileGridTarget.classList.remove("hidden");

    const tiles = Array.from(this.tileGridTarget.children);
    // Shuffle tiles
    for (let i = tiles.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
    }

    const batchSize = Math.ceil(this.totalTiles / 15);
    let currentIdx = 0;

    const interval = setInterval(() => {
      for (
        let i = 0;
        i < batchSize && currentIdx < this.totalTiles;
        i++, currentIdx++
      ) {
        tiles[currentIdx].classList.replace("opacity-0", "opacity-100");
      }

      if (currentIdx >= this.totalTiles) {
        clearInterval(interval);
        setTimeout(() => {
          window.location.href = "/menu";
        }, 300);
      }
    }, 30);
  }
}
