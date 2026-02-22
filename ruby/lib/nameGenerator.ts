const PREFIXES = [
  "Neuro", "Bio", "Cortex", "Med", "Gen", "Helix", "Apex", "Vita",
  "Omni", "Cryo", "Vex", "Syn", "Axi", "Plex", "Zen", "Novo",
  "Flux", "Proto", "Tera", "Lyra",
];

const ROOTS = [
  "Vax", "Sphere", "Pharma", "Axis", "Vault", "Core", "Dyne", "Lux",
  "Gen", "Tec", "Med", "Cyte", "Link", "Nova", "Pulse",
];

const SUFFIXES = [
  "Labs", "Medical", "Inc", "Corp", "Health", "Sciences",
  "Therapeutics", "Diagnostics", "Systems", "Global",
  "Solutions", "Research", "Group", "Bio", "Tech",
];

export function generateMedCoName(): string {
  const prefix = PREFIXES[Math.floor(Math.random() * PREFIXES.length)];
  const root = ROOTS[Math.floor(Math.random() * ROOTS.length)];
  const suffix = SUFFIXES[Math.floor(Math.random() * SUFFIXES.length)];
  return `${prefix}${root} ${suffix}`;
}
