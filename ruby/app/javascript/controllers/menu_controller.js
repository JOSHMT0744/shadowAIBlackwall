import { Controller } from "@hotwired/stimulus";

export default class extends Controller {
  static targets = ["vaultName"];

  openDialog() {
    document.getElementById("naming-dialog").classList.remove("hidden");
    this.generateName();
  }

  closeDialog() {
    document.getElementById("naming-dialog").classList.add("hidden");
  }

  generateName() {
    const prefixes = [
      "Neuro", "Bio", "Cortex", "Med", "Gen", "Helix", "Apex", "Vita",
      "Omni", "Cryo", "Vex", "Syn", "Axi", "Plex", "Zen", "Novo",
      "Flux", "Proto", "Tera", "Lyra",
    ];
    const roots = [
      "Vax", "Sphere", "Pharma", "Axis", "Vault", "Core", "Dyne", "Lux",
      "Gen", "Tec", "Med", "Cyte", "Link", "Nova", "Pulse",
    ];
    const suffixes = [
      "Labs", "Medical", "Inc", "Corp", "Health", "Sciences",
      "Therapeutics", "Diagnostics", "Systems", "Global",
      "Solutions", "Research", "Group", "Bio", "Tech",
    ];
    
    const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
    const root = roots[Math.floor(Math.random() * roots.length)];
    const suffix = suffixes[Math.floor(Math.random() * suffixes.length)];
    this.vaultNameTarget.value = `${prefix}${root} ${suffix}`;
  }

  async createVault() {
    const name = this.vaultNameTarget.value;
    if (!name) return;

    // We can implement the actual API call here if needed,
    // for now we'll just redirect to a new vault or refresh
    window.location.reload();
  }
}
