/**
 * Random stimulus bank for Green Hat provocations.
 *
 * Based on Mehrotra & Parab 2024: random stimulus injection produces ~40%
 * originality lift, but with a usefulness cost. The one-hop variant (skip
 * first-level associations) recovers usefulness.
 *
 * ~200 concrete nouns across categories, no-repeat per session.
 */

export const STIMULUS_BANK: string[] = [
  // Nature & natural phenomena
  'lighthouse', 'coral reef', 'thunderstorm', 'glacier', 'volcano', 'tidal wave',
  'northern lights', 'canyon', 'waterfall', 'rainforest', 'desert', 'tundra',
  'migrating birds', 'beehive', 'spider web', 'fossil', 'geyser', 'avalanche',
  'monsoon', 'ecosystem', 'roots', 'blossom', 'tide pool', 'sand dune',

  // Objects & artifacts
  'compass', 'typewriter', 'megaphone', 'sundial', 'abacus', 'kaleidoscope',
  'stained glass', 'violin', 'anchor', 'trebuchet', 'windmill', 'locket',
  'tuning fork', 'hourglass', 'periscope', 'stethoscope', 'sextant', 'microscope',
  'cathedral', 'bridge', 'tunnel', 'tower', 'fountain', 'observatory',

  // Materials & textures
  'silk', 'concrete', 'velvet', 'rust', 'glass', 'obsidian',
  'copper', 'marble', 'balsa wood', 'spider silk', 'kevlar', 'cork',
  'mercury', 'quartz', 'bamboo', 'cast iron', 'porcelain', 'lead',

  // Living things
  'chameleon', 'owl', 'dolphin', 'ant colony', 'octopus', 'spider',
  'wolf pack', 'flock of starlings', 'salmon run', 'mycelium', 'lichen', 'banyan tree',
  'elephant', 'hummingbird', 'jellyfish', 'snail', 'beaver dam', 'termite mound',

  // Human systems & processes
  'traffic circle', 'stock exchange', 'auction', 'jury', 'theater', 'orchestra',
  'hospital', 'library', 'parliament', 'marketplace', 'archive', 'museum',
  'quarantine', 'vaccination', 'census', 'pilgrimage', 'apprenticeship', 'trial by jury',

  // Abstract concepts made concrete
  'recipe', 'map', 'contract', 'puzzle', 'mirror', 'shadow',
  'echo', 'pivot', 'fulcrum', 'catalyst', 'filter', 'amplifier',
  'insulator', 'conductor', 'resonance', 'feedback loop', 'safety valve', 'pressure cooker',

  // Places & spaces
  'labyrinth', 'crossroads', 'harbor', 'summit', 'basement', 'rooftop',
  'corridor', 'courtyard', 'greenhouse', 'wine cellar', 'attic', 'catacombs',
  'island', 'isthmus', 'delta', 'plateau', 'archipelago', 'oasis',

  // Actions & processes
  'weaving', 'fermentation', 'distillation', 'forging', 'quilting', 'pruning',
  'grafting', 'cross-pollination', 'migration', 'hibernation', 'metamorphosis', 'symbiosis',
  'parallax', 'refraction', 'osmosis', 'crystallization', 'sedimentation', 'erosion',

  // Everyday objects (unexpected juxtaposition)
  'rubber band', 'paper clip', 'zipper', 'hinge', 'spring', 'magnet',
  'switch', 'valve', 'sieve', 'funnel', 'lever', 'pulley',
  'gear', 'bearing', 'latch', 'crank', 'cam', 'ratchet',

  // Food & transformation
  'sourdough starter', 'cheese aging', 'tea brewing', 'wine fermenting', 'coffee roasting',
  'pickling', 'smoking', 'curing', 'caramelization', 'reduction', 'emulsion', 'suspension',

  // Music & rhythm
  'fugue', 'counterpoint', 'call and response', 'syncopation', 'improvisation', 'timbre',
  'crescendo', 'rest', 'overtone', 'harmonic', 'rhythm', 'cadence',

  // Light & vision
  'prism', 'lens', 'viewfinder', 'telescope', 'strobe', 'phosphorescence',
  'reflection', 'diffraction', 'interference', 'polarization', 'shadow puppet', 'camera obscura',

  // Time & patterns
  'metronome', 'calendar', 'clockwork', 'time capsule', 'water clock', 'pendulum',
  'tempo', 'cycle', 'spiral', 'helix', 'fractal', 'mosaic',
];

export const STIMULUS_COUNT = STIMULUS_BANK.length;

/**
 * Select a random stimulus that hasn't been used in this session.
 * Returns a fallback if all stimuli are exhausted.
 */
export function selectStimulus(usedStimuli: string[]): string {
  const usedSet = new Set(usedStimuli);
  const available = STIMULUS_BANK.filter(s => !usedSet.has(s));

  if (available.length === 0) {
    // Reset: allow reuse when exhausted
    return STIMULUS_BANK[Math.floor(Math.random() * STIMULUS_BANK.length)];
  }

  return available[Math.floor(Math.random() * available.length)];
}

/**
 * Get a one-hop association variant of the stimulus.
 * Instead of the raw object, prompt for an attribute or secondary association.
 * This recovers usefulness per Mehrotra & Parab 2024.
 */
export function oneHopPrompt(stimulus: string): string {
  const templates = [
    `strip the ${stimulus} down to its core mechanism and see whether that mechanism applies here`,
    `take the most important property of a ${stimulus} and use it to reframe the problem`,
    `ask what problem a ${stimulus} solves, and whether your problem could be solved the same way`,
  ];
  return templates[Math.floor(Math.random() * templates.length)];
}

/**
 * Build the Green Hat stimulus line. The stimulus is offered as optional
 * inspiration, not a forced connection: the random-stimulus literature shows
 * an originality lift but a usefulness cost, and our baseline eval reproduced
 * the usefulness cost when the connection was mandatory. Offering it lets the
 * model take the spark only when it actually helps.
 */
export function buildStimulusProvocation(usedStimuli: string[], useOneHop: boolean): { stimulus: string; provocation: string } {
  const stimulus = selectStimulus(usedStimuli);

  if (useOneHop) {
    return {
      stimulus,
      provocation: `Optional spark if you're stuck: ${oneHopPrompt(stimulus)}. Use it only if it leads somewhere genuinely useful — ignore it otherwise.`,
    };
  }

  return {
    stimulus,
    provocation: `Optional spark if you're stuck — random anchor: "${stimulus}". If it suggests an angle you wouldn't have found otherwise, use it; ignore it otherwise.`,
  };
}
