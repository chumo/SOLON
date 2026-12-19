import { generate } from './levels.js';
import { renderStaff } from './staff.js';
import { createPad } from './pad.js';
import { noteName, step } from './music.js';
import * as audio from './audio.js';
import * as midi from './midi.js';
import { modal } from './ui.js';
import { t, tr, num } from './i18n.js';

const HEARTS = 3;
const multiplier = (streak) => (streak >= 20 ? 3 : streak >= 10 ? 2 : streak >= 5 ? 1.5 : 1);

export function startGame(root, level, user, { onExit, onFinish }) {
  const cfg = user.settings;
  const total = level.time * 1000;
  const st = {
    idx: 0, hearts: HEARTS, score: 0, streak: 0, bestStreak: 0, correct: 0, wrong: 0,
    q: null, prevKey: null, locked: true, qStart: 0, deadline: 0, pausedRem: null,
    fastest: Infinity, usedMidi: false, selected: new Set(), matched: new Set(), raf: 0, timers: [],
  };

  root.innerHTML = `
    <div class="game" style="--wc:var(--w${level.world})">
      <header class="game-top">
        <button class="icon-btn" data-act="exit" aria-label="${t('exitLevel')}">✕</button>
        <div class="progress" aria-hidden="true"><i></i></div>
        <div class="hearts" aria-label="${t('lives_')}"></div>
        <div class="score"><b>0</b><small class="mult"></small></div>
      </header>
      <div class="timer" aria-hidden="true"><i></i></div>
      <main class="stage">
        <div class="paper"><div class="staff-wrap"></div><div class="float-layer"></div></div>
        <p class="hint" aria-live="polite"></p>
      </main>
      <footer class="pad-wrap"><div class="pad-host"></div></footer>
    </div>`;

  const $ = (s) => root.querySelector(s);
  const els = {
    progress: $('.progress i'), hearts: $('.hearts'), score: $('.score b'), mult: $('.mult'),
    timer: $('.timer i'), staff: $('.staff-wrap'), hint: $('.hint'), paper: $('.paper'), float: $('.float-layer'),
  };

  const pad = createPad($('.pad-host'), { onPress: onPad, notation: cfg.notation, labels: cfg.labels });
  const offMidi = midi.onNote(onMidi);
  const later = (fn, ms) => st.timers.push(setTimeout(fn, ms));

  $('[data-act="exit"]').addEventListener('click', askExit);
  document.addEventListener('visibilitychange', onVisibility);
  const onKey = (e) => {
    // Diferido: si el diálogo se abre durante este keydown, el propio Esc lo cerraría al instante.
    if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setTimeout(askExit);
  };
  window.addEventListener('keydown', onKey);

  renderHearts();
  drawStaff([]);
  els.hint.textContent = t('getReady', { title: tr(level.title) });
  later(ask, 900);

  /* ---------- flujo ---------- */

  function ask() {
    st.q = generate(level, st.prevKey);
    st.prevKey = st.q.key;
    st.selected.clear();
    st.matched.clear();
    pad.clear();
    els.paper.classList.remove('ok', 'bad');
    drawStaff(st.q.notes, true);
    els.progress.style.width = `${(st.idx / level.count) * 100}%`;
    updateHint();
    st.locked = false;
    st.qStart = performance.now();
    st.deadline = st.qStart + total;
    tick();
  }

  function next() {
    st.idx++;
    if (st.idx >= level.count) finish(true);
    else ask();
  }

  function finish(completed) {
    stopTimer();
    st.locked = true;
    els.progress.style.width = `${(st.idx / level.count) * 100}%`;
    const answered = st.correct + st.wrong;
    const result = {
      completed,
      stars: completed ? st.hearts : 0,
      score: st.score,
      correct: st.correct,
      wrong: st.wrong,
      accuracy: answered ? st.correct / answered : 0,
      bestStreak: st.bestStreak,
      fastest: st.fastest,
      usedMidi: st.usedMidi,
    };
    later(() => onFinish(result), completed ? 350 : 900);
  }

  /* ---------- temporizador ---------- */

  function tick() {
    cancelAnimationFrame(st.raf);
    const loop = () => {
      const rem = st.deadline - performance.now();
      const frac = Math.max(0, rem / total);
      els.timer.style.transform = `scaleX(${frac})`;
      els.timer.parentElement.classList.toggle('low', frac < 0.3);
      if (rem <= 0) return wrong([], 'timeout');
      st.raf = requestAnimationFrame(loop);
    };
    st.raf = requestAnimationFrame(loop);
  }

  function stopTimer() {
    cancelAnimationFrame(st.raf);
  }

  function pause() {
    if (st.locked || st.pausedRem !== null) return;
    st.pausedRem = st.deadline - performance.now();
    stopTimer();
  }

  function resume() {
    if (st.pausedRem === null) return;
    st.deadline = performance.now() + st.pausedRem;
    st.qStart = st.deadline - total;
    st.pausedRem = null;
    if (!st.locked) tick();
  }

  function onVisibility() {
    if (document.hidden) pause();
    else if (!document.querySelector('dialog[open]')) resume();
  }

  async function askExit() {
    pause();
    const v = await modal({
      title: t('exitQ'),
      body: `<p>${t('exitBody')}</p>`,
      buttons: [
        { label: t('keepPlaying'), value: 'stay', cls: 'primary', autofocus: true },
        { label: t('exit'), value: 'exit', cls: 'ghost' },
      ],
    });
    if (v === 'exit') {
      destroy();
      onExit();
    } else resume();
  }

  /* ---------- entrada ---------- */

  function onPad(pc) {
    audio.unlock();
    if (cfg.sound) audio.playMidi([60 + pc], 0.6);
    if (st.locked || st.pausedRem !== null) return;
    const target = st.q.pcs;
    if (target.size === 1) return target.has(pc) ? correct() : wrong([pc]);
    if (st.selected.has(pc)) {
      st.selected.delete(pc);
      pad.mark(pc, null);
    } else {
      st.selected.add(pc);
      pad.mark(pc, 'selected');
    }
    updateHint();
    if (st.selected.size === target.size) {
      const sel = [...st.selected];
      if (sel.every((p) => target.has(p))) correct();
      else wrong(sel.filter((p) => !target.has(p)));
    }
  }

  function onMidi(note) {
    const pc = note % 12;
    pad.flash(pc);
    if (st.locked || st.pausedRem !== null) return;
    st.usedMidi = true;
    const q = st.q;
    if (cfg.strictOctave) {
      if (!q.midis.includes(note)) {
        return wrong([pc], q.pcs.has(pc) ? 'octave' : null);
      }
      st.matched.add(note);
    } else {
      if (!q.pcs.has(pc)) return wrong([pc]);
      st.matched.add(pc);
    }
    pad.mark(pc, 'selected');
    const need = cfg.strictOctave ? new Set(q.midis).size : q.pcs.size;
    if (st.matched.size >= need) correct(true);
    else updateHint();
  }

  /* ---------- evaluación ---------- */

  function correct(fromMidi = false) {
    st.locked = true;
    stopTimer();
    const elapsed = performance.now() - st.qStart;
    st.fastest = Math.min(st.fastest, elapsed);
    const frac = Math.max(0, 1 - elapsed / total);
    st.streak++;
    st.bestStreak = Math.max(st.bestStreak, st.streak);
    st.correct++;
    const mult = multiplier(st.streak);
    const n = st.q.notes.length;
    const pts = Math.round((100 * n + 100 * frac) * mult);
    st.score += pts;

    st.q.pcs.forEach((p) => pad.mark(p, 'ok'));
    els.paper.classList.add('ok');
    els.score.textContent = num(st.score);
    els.mult.textContent = mult > 1 ? `×${mult}` : '';
    els.hint.innerHTML = `<span class="good">✓ ${names()}</span>${st.streak >= 3 ? ` <span class="streak">🔥 ${st.streak}</span>` : ''}`;
    floatPoints(`+${pts}`);
    if (cfg.sound && !fromMidi) audio.playMidi(st.q.midis, 0.9);
    later(next, n > 1 ? 800 : 600);
  }

  function wrong(badPcs, reason = null) {
    st.locked = true;
    stopTimer();
    st.hearts--;
    st.streak = 0;
    st.wrong++;
    els.mult.textContent = '';
    renderHearts(true);
    badPcs.forEach((p) => pad.mark(p, 'bad'));
    st.q.pcs.forEach((p) => pad.mark(p, 'ok'));
    els.paper.classList.add('bad');
    const prefix = reason === 'timeout' ? t('timeout') : reason === 'octave' ? t('wrongOctave') : '✗';
    els.hint.innerHTML = `<span class="bad">${prefix} ${t('itWas')} <b>${names()}</b></span>`;
    audio.error();
    if (cfg.sound) audio.playMidi(st.q.midis, 1, 0.35);
    later(() => (st.hearts <= 0 ? finish(false) : next()), 1900);
  }

  /* ---------- pintado ---------- */

  function names() {
    const list = (staff) =>
      st.q.notes
        .filter((n) => !staff || n.staff === staff)
        .sort((a, b) => step(a) - step(b))
        .map((n) => noteName(n, cfg.notation))
        .join(' · ');
    const staves = new Set(st.q.notes.map((n) => n.staff));
    return staves.size > 1 ? `${list('treble')} <small>(${t('right')})</small> + ${list('bass')} <small>(${t('left')})</small>` : list();
  }

  function drawStaff(notes, animate = false) {
    els.staff.innerHTML = renderStaff(level.clef, notes, notes.length ? t('staffAria') : t('emptyStaff'));
    if (animate) els.staff.querySelector('.notes')?.classList.add('enter');
  }

  function updateHint() {
    const n = st.q.pcs.size;
    if (n === 1) {
      els.hint.textContent = st.q.notes.length > 1 ? t('playNote') : t('whichNote');
      return;
    }
    const done = st.usedMidi ? st.matched.size : st.selected.size;
    const need = st.usedMidi && cfg.strictOctave ? new Set(st.q.midis).size : n;
    els.hint.innerHTML = `${t('playNotes', { n: need })} <span class="dots">${'●'.repeat(Math.min(done, need))}${'○'.repeat(Math.max(0, need - done))}</span>`;
  }

  function renderHearts(lost = false) {
    els.hearts.innerHTML = Array.from({ length: HEARTS }, (_, i) => `<span class="${i < st.hearts ? 'on' : 'off'} ${lost && i === st.hearts ? 'lost' : ''}">♥</span>`).join('');
    els.hearts.setAttribute('aria-label', t('livesN', { n: st.hearts }));
  }

  function floatPoints(text) {
    const f = document.createElement('span');
    f.className = 'float';
    f.textContent = text;
    els.float.append(f);
    setTimeout(() => f.remove(), 1000);
  }

  function destroy() {
    stopTimer();
    st.timers.forEach(clearTimeout);
    offMidi();
    pad.destroy();
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('keydown', onKey);
  }

  return { destroy };
}
