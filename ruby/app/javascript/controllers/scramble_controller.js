import { Controller } from "@hotwired/stimulus";

export default class extends Controller {
  static values = {
    original: String,
    abstraction: String,
    active: Boolean,
    exposed: Boolean,
    settled: Boolean
  };

  connect() {
    this.chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    this.tickMs = 40;
    this.scrambleLeadTicks = 15;
    this.blackoutEvery = 2;
    this.blackedWaitTicks = Math.ceil(2000 / this.tickMs);
    this.revealEvery = 2;
    this.adjustEvery = 3;
    
    this.renderInitial();
    if (this.activeValue) {
      this.startScramble();
    }
  }

  activeValueChanged(active) {
    if (active) {
      this.startScramble();
    } else {
      this.renderInitial();
    }
  }

  exposedValueChanged(exposed) {
    if (exposed) {
      this.startGlitch();
    }
  }

  renderInitial() {
    this.element.innerHTML = "";
    this.slots = this.originalValue.split("").map(ch => {
      const span = document.createElement("span");
      span.innerText = ch === " " ? "\u00A0" : ch;
      span.style.display = "inline-block";
      span.style.maxWidth = "1ch";
      span.style.overflow = "hidden";
      span.style.whiteSpace = "nowrap";
      span.style.transition = "max-width 250ms ease, background-color 80ms ease, color 80ms ease";
      this.element.appendChild(span);
      return { el: span, char: ch, blacked: false, revealed: false };
    });
  }

  randomChar() {
    return this.chars[Math.floor(Math.random() * this.chars.length)];
  }

  startScramble() {
    if (this.interval) clearInterval(this.interval);

    const oLen = this.originalValue.length;
    const aLen = this.abstractionValue.length;
    const minLen = Math.min(oLen, aLen);

    let phase = "scramble";
    let tick = 0;
    let blackedCount = 0;
    let revealedCount = 0;
    let adjustedCount = 0;

    this.interval = setInterval(() => {
      tick++;

      if (phase === "scramble") {
        this.slots.forEach((s, i) => {
          if (!s.blacked) {
            s.el.innerText = this.originalValue[i] === " " ? "\u00A0" : this.randomChar();
          }
        });

        if (tick > this.scrambleLeadTicks && tick % this.blackoutEvery === 0 && blackedCount < oLen) {
          const idx = blackedCount++;
          this.slots[idx].blacked = true;
          this.slots[idx].el.style.backgroundColor = "rgb(229,229,229)";
          this.slots[idx].el.style.color = "rgb(229,229,229)";
        }

        if (blackedCount >= oLen) {
          phase = "blacked";
          tick = 0;
          this.slots.forEach((s, i) => {
            s.el.innerText = i < aLen ? this.abstractionValue[i] : s.char;
          });
        }
        return;
      }

      if (phase === "blacked") {
        if (tick >= this.blackedWaitTicks) {
          phase = "reveal";
          tick = 0;
          revealedCount = 0;
        }
        return;
      }

      if (phase === "reveal") {
        if (tick % this.revealEvery === 0 && revealedCount < minLen) {
          const idx = revealedCount++;
          this.slots[idx].blacked = false;
          this.slots[idx].revealed = true;
          this.slots[idx].el.style.backgroundColor = "transparent";
          this.slots[idx].el.style.color = "rgb(163, 230, 53)";
        }

        if (revealedCount >= minLen) {
          if (oLen === aLen) {
            phase = "done";
            this.finish();
          } else {
            phase = "adjust";
            tick = 0;
            adjustedCount = 0;
          }
        }
        return;
      }

      if (phase === "adjust") {
        if (aLen < oLen) {
          if (tick % this.adjustEvery === 0 && adjustedCount < (oLen - aLen)) {
            const idx = aLen + adjustedCount++;
            this.slots[idx].el.style.maxWidth = "0";
          }
          if (adjustedCount >= (oLen - aLen)) {
            phase = "done";
            this.finish();
          }
        } else {
          if (tick % this.adjustEvery === 0 && adjustedCount < (aLen - oLen)) {
            const charIdx = oLen + adjustedCount++;
            const span = document.createElement("span");
            span.innerText = this.abstractionValue[charIdx];
            span.style.display = "inline-block";
            span.style.maxWidth = "1ch";
            span.style.overflow = "hidden";
            span.style.whiteSpace = "nowrap";
            span.style.color = "rgb(163, 230, 53)";
            span.style.transition = "max-width 250ms ease, background-color 80ms ease, color 80ms ease";
            this.element.appendChild(span);
            this.slots.push({ el: span, char: this.abstractionValue[charIdx], blacked: false, revealed: true });
          }
          if (adjustedCount >= (aLen - oLen)) {
            phase = "done";
            this.finish();
          }
        }
      }
    }, this.tickMs);
  }

  finish() {
    clearInterval(this.interval);
    if (this.settledValue) {
      this.slots.forEach(s => {
        s.el.style.color = "rgb(255, 255, 255)";
      });
    }
  }

  startGlitch() {
    if (this.glitchInterval) return;
    const schedule = () => {
      const delay = 200 + Math.random() * 600;
      this.glitchInterval = setTimeout(() => {
        this.slots.forEach(s => {
          if (s.char !== " " && !s.blacked) {
            const old = s.el.innerText;
            s.el.innerText = this.randomChar();
            setTimeout(() => { s.el.innerText = old; }, 100);
          }
        });
        schedule();
      }, delay);
    };
    schedule();
  }

  disconnect() {
    if (this.interval) clearInterval(this.interval);
    if (this.glitchInterval) clearTimeout(this.glitchInterval);
  }
}
