import { Controller } from "@hotwired/stimulus";

export default class extends Controller {
  static targets = ["transitionOverlay", "progressText", "progressBar", "topNum", "botNum", "card"];

  connect() {
    this.transProgress = 0;
    this.transTotal = 3200;
  }

  startTransition(event) {
    event.preventDefault();
    const docFile = event.currentTarget.dataset.docFile;
    this.transitionOverlayTarget.classList.remove("hidden");
    
    let prog = 0;
    const interval = setInterval(() => {
      prog = Math.min(prog + Math.floor(Math.random() * 80) + 20, this.transTotal);
      this.updateProgress(prog);

      if (prog >= this.transTotal) {
        clearInterval(interval);
        setTimeout(() => {
          window.location.href = `/arena?docId=${docFile}`;
        }, 400);
      }
    }, 50);
  }

  updateProgress(prog) {
    const percent = Math.floor((prog / this.transTotal) * 100);
    this.progressTextTarget.innerText = `${percent}%`;
    this.progressBarTarget.style.width = `${percent}%`;
    this.topNumTarget.innerText = Math.floor((prog / this.transTotal) * 47);
    this.botNumTarget.innerText = Math.floor((prog / this.transTotal) * 12);
  }

  cardHover() {
    this.cardTarget.classList.add("hovered");
  }

  cardUnhover() {
    this.cardTarget.classList.remove("hovered");
  }
}
