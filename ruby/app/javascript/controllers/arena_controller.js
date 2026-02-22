import { Controller } from "@hotwired/stimulus";

export default class extends Controller {
  static targets = [
    "redactedText", "agentSummary", "terminateButton", "trapOverlay", "connLinks",
    "loadStatus", "loadProgress", "scrambleDoc", "carousel", "devilHead", "slayed", "datawipe", "secure",
    "saveOverlay", "saveProgress", "saveParticle", "saveDot", "saveFadeIn"
  ];
  static values = { docId: String };

  connect() {
    this.phase = "loading";
    this.jobStatus = "idle";
    this.loadSlide = 0;
    this.loadFilled = 0;
    this.transTotal = 3200;
    this.transProgress = 0;
    this.carouselIdx = 0;
    this.breathing = new Set();
    this.devilDissolving = false;
    this.devilDead = false;
    this.terminateKilled = false;
    this.postSecureTerminate = false;
    this.saving = false;
    this.savePhase = 0;
    
    this.init();
    if (this.docIdValue) {
      this.startPolling();
    }
  }

  init() {
    this.updateUI();
    this.startBreathing();
  }

  startPolling() {
    this.jobStatus = "processing";
    this.pollInterval = setInterval(() => this.checkStatus(), 2000);
    this.checkStatus();
  }

  async checkStatus() {
    try {
      const res = await fetch(`http://127.0.0.1:8000/api/redact/status/${this.docIdValue}`);
      if (!res.ok) return;
      const data = await res.json();

      if (data.status === "failed") {
        this.jobStatus = "failed";
        this.agentSummaryTarget.innerText = "Redaction job failed. Please retry.";
        clearInterval(this.pollInterval);
      } else if (data.status === "completed") {
        this.jobStatus = "completed";
        this.processCompletedData(data);
        this.phase = "scrambling";
        clearInterval(this.pollInterval);
        this.startSystemLifecycle();
      }
    } catch (err) {
      console.error(err);
    }
  }

  processCompletedData(data) {
    this.originalText = data.original_text || "";
    this.abstractions = {};
    data.redaction_manifest?.forEach(m => {
      this.abstractions[m.original] = m.redacted;
    });

    const findings = data.descrambler_findings?.map(f => `${f.value} (${Math.round(f.confidence * 100)}%)`).join(", ");
    this.agentSummaryTarget.innerText = findings ? `Scraper Findings: ${findings}` : "No critical findings detected by Scraper.";
    this.renderScrambleDoc();
  }

  renderScrambleDoc() {
    const textWithBrackets = this.originalText.replace(/({{.*?}})/g, "$1"); // This would need more sophisticated parsing like in Next.js
    const blocks = this.originalText.split("\n\n").filter(t => t.trim());
    
    this.scrambleDocTarget.innerHTML = "";
    blocks.forEach((text, i) => {
      const p = document.createElement("p");
      p.className = "text-[0.95rem] leading-relaxed text-neutral-400 mb-4";
      
      // We'll use a simplified version of the scramble parsing here
      // Realistically we should use the scramble-text controller on individual spans
      p.innerText = text;
      this.scrambleDocTarget.appendChild(p);
    });
  }

  startSystemLifecycle() {
    setTimeout(() => { this.phase = "exposed"; this.updateUI(); }, 7000);
    setTimeout(() => { this.phase = "settled"; this.updateUI(); }, 12000);
    setTimeout(() => { this.devilDissolving = true; this.updateUI(); }, 17000);
    setTimeout(() => { this.devilDissolving = false; this.devilDead = true; this.updateUI(); }, 19200);

    this.carouselInterval = setInterval(() => {
      this.carouselIdx = (this.carouselIdx === 0 ? 1 : 0);
      this.updateUI();
    }, 3000);
  }

  startBreathing() {
    this.breathingInterval = setInterval(() => {
      const idx = Math.floor(Math.random() * 10);
      this.breathing.add(idx);
      this.updateUI();
      setTimeout(() => {
        this.breathing.delete(idx);
        this.updateUI();
      }, 2000);
    }, 1500);
  }

  terminate() {
    const wasSecure = this.devilDead;
    if (wasSecure) this.postSecureTerminate = true;
    
    this.devilDissolving = true;
    this.updateUI();
    
    setTimeout(() => {
      this.devilDissolving = false;
      if (!wasSecure) {
        this.devilDead = true;
        this.terminateKilled = true;
      }
      this.updateUI();
    }, 2200);
  }

  save() {
    this.saving = true;
    this.savePhase = 0;
    this.updateUI();
    
    setTimeout(() => { this.savePhase = 1; this.updateUI(); }, 2200);
    setTimeout(() => { this.savePhase = 2; this.updateUI(); }, 3600);
    setTimeout(() => { this.saving = false; this.savePhase = 0; this.updateUI(); }, 5500);
  }

  updateUI() {
    // Phase Visibility
    if (this.hasSlayedTarget) this.slayedTarget.classList.toggle("hidden", !(this.devilDead && this.terminateKilled));
    if (this.hasDatawipeTarget) this.datawipeTarget.classList.toggle("hidden", !(this.devilDead && this.postSecureTerminate));
    if (this.hasSecureTarget) this.secureTarget.classList.toggle("hidden", !(this.devilDead && !this.terminateKilled && !this.postSecureTerminate));
    
    // Save Overlay
    if (this.hasSaveOverlayTarget) this.saveOverlayTarget.classList.toggle("hidden", !this.saving);
    
    // Connection breathing
    if (this.hasConnLinksTarget) {
      const paths = this.connLinksTarget.querySelectorAll("path");
      paths.forEach((p, i) => {
        p.style.opacity = this.breathing.has(i) ? "0.55" : "0.3";
      });
    }
  }

  disconnect() {
    clearInterval(this.pollInterval);
    clearInterval(this.carouselInterval);
    clearInterval(this.breathingInterval);
  }
}
