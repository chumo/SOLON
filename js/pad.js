import { letterName } from './music.js';

const WHITE = [0, 2, 4, 5, 7, 9, 11];
const BLACK = [
  { pc: 1, after: 0 },
  { pc: 3, after: 1 },
  { pc: 6, after: 3 },
  { pc: 8, after: 4 },
  { pc: 10, after: 5 },
];
const KEYMAP = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11 };
const BLACK_NAMES = { 1: [0, 1], 3: [1, 2], 6: [3, 4], 8: [4, 5], 10: [5, 6] };

/** Teclado táctil de una octava: responde por clase de nota (sin importar la octava). */
export function createPad(el, { onPress, notation = 'latin', labels = true }) {
  const blackLabel = (pc) => {
    const [a, b] = BLACK_NAMES[pc];
    return `${letterName(a, notation)}♯<br>${letterName(b, notation)}♭`;
  };
  el.classList.add('pad');
  el.innerHTML = `
    <div class="keys">
      ${WHITE.map((pc, i) => `<button type="button" class="key white" data-pc="${pc}" aria-label="${letterName(i, notation)}"><span>${labels ? letterName(i, notation) : ''}</span></button>`).join('')}
      ${BLACK.map(({ pc, after }) => `<button type="button" class="key black" data-pc="${pc}" style="--at:${after + 1}" aria-label="${blackLabel(pc).replace('<br>', ' / ')}"><span>${labels ? blackLabel(pc) : ''}</span></button>`).join('')}
    </div>`;

  const keys = new Map([...el.querySelectorAll('.key')].map((k) => [Number(k.dataset.pc), k]));

  const down = (e) => {
    const k = e.target.closest('.key');
    if (!k) return;
    e.preventDefault();
    press(Number(k.dataset.pc));
  };
  const press = (pc) => {
    flash(pc);
    onPress(pc);
  };
  const keydown = (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const pc = KEYMAP[e.key.toLowerCase()];
    if (pc !== undefined && !document.querySelector('dialog[open]')) press(pc);
  };
  el.addEventListener('pointerdown', down);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('keydown', keydown);

  function flash(pc) {
    const k = keys.get(pc);
    if (!k) return;
    k.classList.remove('pressed');
    void k.offsetWidth;
    k.classList.add('pressed');
  }

  return {
    flash,
    mark(pc, state) {
      const k = keys.get(pc);
      if (!k) return;
      k.classList.remove('selected', 'ok', 'bad');
      if (state) k.classList.add(state);
    },
    clear() {
      keys.forEach((k) => k.classList.remove('selected', 'ok', 'bad'));
    },
    destroy() {
      window.removeEventListener('keydown', keydown);
    },
  };
}
