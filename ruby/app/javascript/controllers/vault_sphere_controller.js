import { Controller } from "@hotwired/stimulus";

export default class extends Controller {
  static targets = ["item", "card", "cardLabel", "cardTitle", "cardImage"];

  connect() {
    this.radius = 210;
    this.hoverPush = 20;
    this.cardOffset = 80;
    this.staggerMs = 50;
    this.items = Array.from(this.itemTargets);
    this.totalItems = this.items.length;

    this.renderPositions();
    this.animateReveal();
  }

  renderPositions() {
    this.items.forEach((item, i) => {
      const angle = (i / this.totalItems) * Math.PI * 2 - Math.PI / 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const angleDeg = (angle * 180) / Math.PI;
      const isLeft = cos < -0.01;

      item.dataset.cos = cos;
      item.dataset.sin = sin;
      item.dataset.angleDeg = angleDeg;
      item.dataset.isLeft = isLeft;

      this.updateItemPosition(item, this.radius);
    });
  }

  updateItemPosition(item, r) {
    const angleDeg = parseFloat(item.dataset.angleDeg);
    const isLeft = item.dataset.isLeft === "true";

    if (isLeft) {
      item.style.transform = `rotate(${angleDeg}deg) translateX(${r}px) rotate(180deg) translateX(-100%) translateY(-50%)`;
    } else {
      item.style.transform = `rotate(${angleDeg}deg) translateX(${r}px) translateY(-50%)`;
    }
  }

  animateReveal() {
    this.items.forEach((item, i) => {
      setTimeout(() => {
        item.classList.remove("opacity-0");
        item.classList.add("opacity-100");
      }, i * this.staggerMs);
    });
  }

  hover(event) {
    const item = event.currentTarget;
    const index = this.items.indexOf(item);
    
    // Push item out
    this.updateItemPosition(item, this.radius + this.hoverPush);

    // Show card
    const cos = parseFloat(item.dataset.cos);
    const sin = parseFloat(item.dataset.sin);
    
    this.cardTarget.style.opacity = "1";
    this.cardTarget.style.transform = `translate(calc(-50% + ${cos * this.cardOffset}px), calc(-50% + ${sin * this.cardOffset}px))`;

    // Update card content
    this.cardLabelTarget.innerText = item.dataset.statusLabel;
    this.cardTitleTarget.innerText = "View";
  }

  unhover(event) {
    const item = event.currentTarget;
    this.updateItemPosition(item, this.radius);
    this.cardTarget.style.opacity = "0";
    this.cardTarget.style.transform = "translate(-50%, -50%)";
  }

  openDoc(event) {
    const docId = event.currentTarget.dataset.docId;
    const vaultId = event.currentTarget.dataset.vaultId;
    window.location.href = `/vaults/${vaultId}/docs/${docId}`;
  }
}
