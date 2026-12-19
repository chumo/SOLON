import { parse, step, fromStep, midi, pc, isAwkward, noteKey } from './music.js';
import { t } from './i18n.js';

export const WORLDS = [
  { id: 1, name: 'Valle de Sol', emoji: '🌱', color: '#22a06b', desc: 'Clave de sol · notas sueltas' },
  { id: 2, name: 'Bosque de Fa', emoji: '🌲', color: '#2f7d4f', desc: 'Clave de fa · mano izquierda' },
  { id: 3, name: 'Puente de las Claves', emoji: '🌉', color: '#2b7bd9', desc: 'Gran pentagrama · ambas manos' },
  { id: 4, name: 'Montañas Alteradas', emoji: '⛰️', color: '#7b5cd6', desc: 'Sostenidos y bemoles' },
  { id: 5, name: 'Río de las Dos Notas', emoji: '🌊', color: '#0f9fb0', desc: 'Intervalos y dos manos a la vez' },
  { id: 6, name: 'Castillo de Acordes', emoji: '🏰', color: '#d64b5c', desc: 'Tríadas, inversiones y bajos' },
];

const L = (o) => ({ count: 10, acc: null, accRate: 0.5, kind: 'single', ...o });

/*
 * rh = rango de la mano derecha (clave de sol), lh = mano izquierda (clave de fa).
 * kind: single | interval | split (una nota por mano) | triad | chordBass (tríada + bajo) | mix
 */
export const LEVELS = [
  // Mundo 1 · clave de sol
  L({ id: 1, world: 1, title: 'Primeros pasos', desc: 'Do, Re y Mi alrededor del Do central.', clef: 'treble', pool: ['C4', 'D4', 'E4'], time: 10, count: 8 }),
  L({ id: 2, world: 1, title: 'Cinco dedos', desc: 'De Do a Sol: la posición de cinco dedos.', clef: 'treble', rh: ['C4', 'G4'], time: 9 }),
  L({ id: 3, world: 1, title: 'La primera octava', desc: 'Todas las notas de Do4 a Do5.', clef: 'treble', rh: ['C4', 'C5'], time: 8 }),
  L({ id: 4, world: 1, title: 'Las líneas', desc: 'Mi, Sol, Si, Re, Fa: las cinco líneas.', clef: 'treble', pool: ['E4', 'G4', 'B4', 'D5', 'F5'], time: 8 }),
  L({ id: 5, world: 1, title: 'Los espacios', desc: 'Fa, La, Do, Mi: los cuatro espacios.', clef: 'treble', pool: ['F4', 'A4', 'C5', 'E5'], time: 8 }),
  L({ id: 6, world: 1, title: 'Pentagrama completo', desc: 'Cualquier nota entre Re4 y Sol5.', clef: 'treble', rh: ['D4', 'G5'], time: 7 }),
  L({ id: 7, world: 1, title: 'Líneas adicionales', desc: 'Notas por encima y por debajo del pentagrama.', clef: 'treble', rh: ['A3', 'C6'], time: 7, count: 12 }),
  L({ id: 8, world: 1, title: 'Guardián del Sol', desc: 'Jefe final: toda la clave de sol, más rápido.', clef: 'treble', rh: ['A3', 'C6'], time: 5, count: 15, boss: true }),

  // Mundo 2 · clave de fa
  L({ id: 9, world: 2, title: 'Primeros graves', desc: 'De Do3 a Sol3 en clave de fa.', clef: 'bass', lh: ['C3', 'G3'], time: 10 }),
  L({ id: 10, world: 2, title: 'Líneas en fa', desc: 'Sol, Si, Re, Fa, La: las líneas.', clef: 'bass', pool: ['G2', 'B2', 'D3', 'F3', 'A3'], time: 9 }),
  L({ id: 11, world: 2, title: 'Espacios en fa', desc: 'La, Do, Mi, Sol: los espacios.', clef: 'bass', pool: ['A2', 'C3', 'E3', 'G3'], time: 9 }),
  L({ id: 12, world: 2, title: 'Clave de fa completa', desc: 'Cualquier nota entre Fa2 y Si3.', clef: 'bass', lh: ['F2', 'B3'], time: 8 }),
  L({ id: 13, world: 2, title: 'Graves profundos', desc: 'Con líneas adicionales: de Do2 a Mi4.', clef: 'bass', lh: ['C2', 'E4'], time: 7, count: 12 }),
  L({ id: 14, world: 2, title: 'Guardián del Fa', desc: 'Jefe final: toda la clave de fa, más rápido.', clef: 'bass', lh: ['C2', 'E4'], time: 5, count: 15, boss: true }),

  // Mundo 3 · gran pentagrama
  L({ id: 15, world: 3, title: 'Dos pentagramas', desc: 'Notas sueltas en clave de sol o de fa.', clef: 'grand', rh: ['C4', 'C5'], lh: ['C3', 'C4'], time: 8 }),
  L({ id: 16, world: 3, title: 'El Do central', desc: 'Notas cerca del Do central en ambas claves.', clef: 'grand', rh: ['A3', 'G4'], lh: ['F3', 'E4'], time: 8 }),
  L({ id: 17, world: 3, title: 'Todo el teclado', desc: 'De Do2 a Do6 repartido en las dos claves.', clef: 'grand', rh: ['C4', 'C6'], lh: ['C2', 'C4'], time: 6, count: 12 }),
  L({ id: 18, world: 3, title: 'Guardián del Puente', desc: 'Jefe final: gran pentagrama a toda velocidad.', clef: 'grand', rh: ['A3', 'C6'], lh: ['C2', 'E4'], time: 5, count: 15, boss: true }),

  // Mundo 4 · alteraciones
  L({ id: 19, world: 4, title: 'Sostenidos', desc: 'Aparecen los sostenidos (♯) en clave de sol.', clef: 'treble', rh: ['C4', 'C5'], acc: 'sharp', time: 8 }),
  L({ id: 20, world: 4, title: 'Bemoles', desc: 'Aparecen los bemoles (♭) en clave de sol.', clef: 'treble', rh: ['C4', 'C5'], acc: 'flat', time: 8 }),
  L({ id: 21, world: 4, title: 'Alteraciones en fa', desc: 'Sostenidos y bemoles en clave de fa.', clef: 'bass', lh: ['C3', 'C4'], acc: 'both', time: 8 }),
  L({ id: 22, world: 4, title: 'Mezcla alterada', desc: 'Alteraciones en el gran pentagrama.', clef: 'grand', rh: ['C4', 'A5'], lh: ['E2', 'C4'], acc: 'both', time: 7, count: 12 }),
  L({ id: 23, world: 4, title: 'Guardián de la Cumbre', desc: 'Jefe final: alteraciones por todas partes.', clef: 'grand', rh: ['A3', 'C6'], lh: ['C2', 'E4'], acc: 'both', accRate: 0.6, time: 5, count: 15, boss: true }),

  // Mundo 5 · dos notas
  L({ id: 24, world: 5, title: 'Intervalos en sol', desc: 'Dos notas a la vez en clave de sol.', clef: 'treble', kind: 'interval', rh: ['C4', 'A5'], time: 10 }),
  L({ id: 25, world: 5, title: 'Intervalos en fa', desc: 'Dos notas a la vez en clave de fa.', clef: 'bass', kind: 'interval', lh: ['E2', 'C4'], time: 10 }),
  L({ id: 26, world: 5, title: 'Una nota por mano', desc: 'Mano derecha y mano izquierda juntas.', clef: 'grand', kind: 'split', rh: ['C4', 'G5'], lh: ['E2', 'C4'], time: 10 }),
  L({ id: 27, world: 5, title: 'Manos alteradas', desc: 'Dos manos con sostenidos y bemoles.', clef: 'grand', kind: 'split', rh: ['C4', 'A5'], lh: ['C2', 'C4'], acc: 'both', accRate: 0.4, time: 9, count: 12 }),
  L({ id: 28, world: 5, title: 'Guardián del Río', desc: 'Jefe final: intervalos y dos manos mezclados.', clef: 'grand', kind: 'mix', kinds: ['interval', 'split'], rh: ['C4', 'A5'], lh: ['C2', 'C4'], acc: 'both', accRate: 0.3, time: 7, count: 15, boss: true }),

  // Mundo 6 · acordes
  L({ id: 29, world: 6, title: 'Tríadas en sol', desc: 'Acordes de tres notas en estado fundamental.', clef: 'treble', kind: 'triad', quality: 'diatonic', rh: ['C4', 'A5'], time: 12 }),
  L({ id: 30, world: 6, title: 'Tríadas en fa', desc: 'Acordes de tres notas para la mano izquierda.', clef: 'bass', kind: 'triad', quality: 'diatonic', lh: ['E2', 'C4'], time: 12 }),
  L({ id: 31, world: 6, title: 'Inversiones', desc: 'Las tríadas cambian de posición.', clef: 'treble', kind: 'triad', quality: 'diatonic', inversions: true, rh: ['C4', 'C6'], time: 12 }),
  L({ id: 32, world: 6, title: 'Mayores y menores', desc: 'Tríadas mayores y menores con alteraciones.', clef: 'treble', kind: 'triad', quality: 'majmin', acc: 'both', rh: ['C4', 'C6'], time: 12 }),
  L({ id: 33, world: 6, title: 'Acorde con bajo', desc: 'Tríada en la derecha y su bajo en la izquierda.', clef: 'grand', kind: 'chordBass', quality: 'diatonic', rh: ['C4', 'C6'], lh: ['C2', 'C4'], time: 14 }),
  L({ id: 34, world: 6, title: 'El Gran Maestro', desc: 'Jefe final: acordes alterados e invertidos con bajo.', clef: 'grand', kind: 'chordBass', quality: 'majmin', acc: 'both', inversions: true, rh: ['C4', 'C6'], lh: ['C2', 'C4'], time: 12, count: 15, boss: true }),
];

// Textos en inglés: [nombre/título, descripción]
const EN_WORLDS = {
  1: ['Treble Valley', 'Treble clef · single notes'],
  2: ['Bass Forest', 'Bass clef · left hand'],
  3: ['Bridge of Clefs', 'Grand staff · both hands'],
  4: ['Accidental Mountains', 'Sharps and flats'],
  5: ['River of Two Notes', 'Intervals and both hands at once'],
  6: ['Chord Castle', 'Triads, inversions and bass notes'],
};

const EN_LEVELS = {
  1: ['First steps', 'C, D and E around middle C.'],
  2: ['Five fingers', 'From C to G: the five-finger position.'],
  3: ['The first octave', 'Every note from C4 to C5.'],
  4: ['The lines', 'E, G, B, D, F: the five lines.'],
  5: ['The spaces', 'F, A, C, E: the four spaces.'],
  6: ['Full staff', 'Any note between D4 and G5.'],
  7: ['Ledger lines', 'Notes above and below the staff.'],
  8: ['Treble Guardian', 'Final boss: the whole treble clef, faster.'],
  9: ['First low notes', 'From C3 to G3 in bass clef.'],
  10: ['Bass lines', 'G, B, D, F, A: the lines.'],
  11: ['Bass spaces', 'A, C, E, G: the spaces.'],
  12: ['Full bass clef', 'Any note between F2 and B3.'],
  13: ['Deep lows', 'With ledger lines: from C2 to E4.'],
  14: ['Bass Guardian', 'Final boss: the whole bass clef, faster.'],
  15: ['Two staves', 'Single notes in treble or bass clef.'],
  16: ['Middle C', 'Notes around middle C in both clefs.'],
  17: ['The whole keyboard', 'From C2 to C6 across both clefs.'],
  18: ['Bridge Guardian', 'Final boss: grand staff at full speed.'],
  19: ['Sharps', 'Sharps (♯) appear in treble clef.'],
  20: ['Flats', 'Flats (♭) appear in treble clef.'],
  21: ['Bass accidentals', 'Sharps and flats in bass clef.'],
  22: ['Accidental mix', 'Accidentals on the grand staff.'],
  23: ['Summit Guardian', 'Final boss: accidentals everywhere.'],
  24: ['Treble intervals', 'Two notes at once in treble clef.'],
  25: ['Bass intervals', 'Two notes at once in bass clef.'],
  26: ['One note per hand', 'Right and left hand together.'],
  27: ['Altered hands', 'Both hands with sharps and flats.'],
  28: ['River Guardian', 'Final boss: intervals and both hands mixed.'],
  29: ['Treble triads', 'Three-note chords in root position.'],
  30: ['Bass triads', 'Three-note chords for the left hand.'],
  31: ['Inversions', 'Triads change position.'],
  32: ['Major and minor', 'Major and minor triads with accidentals.'],
  33: ['Chord with bass', 'Triad in the right hand, its bass in the left.'],
  34: ['The Grand Master', 'Final boss: altered, inverted chords with bass.'],
};

for (const w of WORLDS) {
  w.name = { es: w.name, en: EN_WORLDS[w.id][0] };
  w.desc = { es: w.desc, en: EN_WORLDS[w.id][1] };
}
for (const l of LEVELS) {
  l.title = { es: l.title, en: EN_LEVELS[l.id][0] };
  l.desc = { es: l.desc, en: EN_LEVELS[l.id][1] };
}

export const levelIndex = (id) => LEVELS.findIndex((l) => l.id === id);

const rnd = (n) => Math.floor(Math.random() * n);
const pick = (a) => a[rnd(a.length)];
const staffOf = (hand) => (hand === 'rh' ? 'treble' : 'bass');

function handFor(level) {
  if (level.clef === 'grand') return Math.random() < 0.5 ? 'rh' : 'lh';
  return level.clef === 'treble' ? 'rh' : 'lh';
}

function stepRange(level, hand) {
  const [lo, hi] = level[hand];
  return [step(parse(lo)), step(parse(hi))];
}

function naturalPool(level, hand) {
  if (level.pool) return level.pool.map(parse);
  const [lo, hi] = stepRange(level, hand);
  const out = [];
  for (let s = lo; s <= hi; s++) out.push(fromStep(s));
  return out;
}

function maybeAcc(n, level) {
  if (!level.acc || Math.random() > level.accRate) return n;
  const opts = level.acc === 'sharp' ? [1] : level.acc === 'flat' ? [-1] : [1, -1];
  const cand = opts.map((a) => ({ ...n, acc: a })).filter((x) => !isAwkward(x));
  return cand.length ? pick(cand) : n;
}

function genSingle(level) {
  const hand = handFor(level);
  const n = maybeAcc({ ...pick(naturalPool(level, hand)) }, level);
  return [{ ...n, staff: staffOf(hand) }];
}

function genInterval(level) {
  const hand = handFor(level);
  const [lo, hi] = stepRange(level, hand);
  const d = pick([2, 3, 4, 5]); // tercera a sexta
  const s1 = lo + rnd(hi - lo - d + 1);
  return [fromStep(s1), fromStep(s1 + d)].map((n) => ({ ...maybeAcc(n, level), staff: staffOf(hand) }));
}

function genSplit(level) {
  for (let i = 0; i < 40; i++) {
    const r = maybeAcc({ ...pick(naturalPool(level, 'rh')) }, level);
    const l = maybeAcc({ ...pick(naturalPool(level, 'lh')) }, level);
    if (pc(r) !== pc(l)) return [{ ...r, staff: 'treble' }, { ...l, staff: 'bass' }];
  }
  return null;
}

function buildTriad(rootStep, level) {
  const notes = [0, 2, 4].map((d) => fromStep(rootStep + d));
  if (level.quality === 'diatonic') return notes;
  const root = notes[0];
  root.acc = level.acc ? pick([0, 0, 1, -1]) : 0;
  if (isAwkward(root)) return null;
  const ints = Math.random() < 0.5 ? [0, 4, 7] : [0, 3, 7];
  const rm = midi(root);
  for (let i = 1; i < 3; i++) notes[i].acc = rm + ints[i] - midi(notes[i]);
  if (notes.some((n) => Math.abs(n.acc) > 1 || isAwkward(n))) return null;
  return notes;
}

function genTriadIn(level, hand) {
  const [lo, hi] = stepRange(level, hand);
  for (let i = 0; i < 80; i++) {
    const rootStep = lo + rnd(hi - lo + 1);
    const notes = buildTriad(rootStep, level);
    if (!notes) continue;
    const root = { ...notes[0] };
    const inv = level.inversions ? rnd(3) : 0;
    for (let k = 0; k < inv; k++) notes[k] = { ...notes[k], octave: notes[k].octave + 1 };
    if (notes.every((n) => step(n) >= lo && step(n) <= hi)) {
      return { notes: notes.map((n) => ({ ...n, staff: staffOf(hand) })), root };
    }
  }
  return null;
}

function genTriad(level) {
  return genTriadIn(level, handFor(level))?.notes ?? null;
}

function genChordBass(level) {
  for (let i = 0; i < 40; i++) {
    const t = genTriadIn(level, 'rh');
    if (!t) continue;
    const [lo, hi] = stepRange(level, 'lh');
    const options = [];
    for (let oct = 1; oct <= 4; oct++) {
      const b = { ...t.root, octave: oct };
      if (step(b) >= lo && step(b) <= hi) options.push(b);
    }
    if (options.length) return [...t.notes, { ...pick(options), staff: 'bass' }];
  }
  return null;
}

const GEN = { single: genSingle, interval: genInterval, split: genSplit, triad: genTriad, chordBass: genChordBass };

export function generate(level, prevKey = null) {
  let q = null;
  for (let i = 0; i < 25; i++) {
    const kind = level.kind === 'mix' ? pick(level.kinds) : level.kind;
    const notes = GEN[kind](level);
    if (!notes) continue;
    const key = notes.map(noteKey).sort().join(' ');
    q = { notes, key, midis: notes.map(midi), pcs: new Set(notes.map(pc)) };
    if (key !== prevKey) break;
  }
  return q;
}

export const kindLabel = (level) => t(`kind_${level.kind}`);
export const clefLabel = (level) => t(`clef_${level.clef}`);
