export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
export const SEMIS = [0, 2, 4, 5, 7, 9, 11];
const LATIN = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'];

export function parse(str) {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(str);
  if (!m) throw new Error(`Nota inválida: ${str}`);
  return { letter: LETTERS.indexOf(m[1]), acc: m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0, octave: Number(m[3]) };
}

export const step = (n) => n.octave * 7 + n.letter;
export const midi = (n) => 12 * (n.octave + 1) + SEMIS[n.letter] + n.acc;
export const pc = (n) => ((midi(n) % 12) + 12) % 12;

export function fromStep(s, acc = 0) {
  return { letter: ((s % 7) + 7) % 7, octave: Math.floor(s / 7), acc };
}

export function letterName(letter, notation = 'latin') {
  return notation === 'english' ? LETTERS[letter] : LATIN[letter];
}

export function noteName(n, notation = 'latin') {
  const acc = n.acc === 1 ? '♯' : n.acc === -1 ? '♭' : '';
  return letterName(n.letter, notation) + acc;
}

/** E♯, B♯, C♭ and F♭ are valid but confusing for beginners: we never generate them. */
export function isAwkward(n) {
  return (n.acc === 1 && (n.letter === 2 || n.letter === 6)) || (n.acc === -1 && (n.letter === 0 || n.letter === 3));
}

export const noteKey = (n) => `${LETTERS[n.letter]}${n.acc === 1 ? '#' : n.acc === -1 ? 'b' : ''}${n.octave}`;
