import { generate } from './levels.js';
import { renderStaff } from './staff.js';
import { createPad } from './pad.js';
import { noteName, step } from './music.js';
import * as audio from './audio.js';
import * as midi from './midi.js';
import * as microphone from './microphone.js';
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
    exitOpen: false,
  };
  let mic = null;
  let micPending = false;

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
      <footer class="pad-wrap">
        <div class="mic-controls">
          <button type="button" class="btn ghost small" data-act="mic" aria-pressed="false" aria-describedby="mic-status" ${microphone.supported ? '' : 'disabled'}>
            <span aria-hidden="true">🎙</span> ${t('microphone')}
          </button>
          <p id="mic-status" role="status">${t(microphone.supported ? 'micOff' : window.isSecureContext ? 'micUnsupported' : 'micInsecure')}</p>
        </div>
        <div class="pad-host"></div>
      </footer>
    </div>`;

  const $ = (s) => root.querySelector(s);
  const els = {
    progress: $('.progress i'), hearts: $('.hearts'), score: $('.score b'), mult: $('.mult'),
    timer: $('.timer i'), staff: $('.staff-wrap'), hint: $('.hint'), paper: $('.paper'), float: $('.float-layer'),
  };

  const pad = createPad($('.pad-host'), { onPress: onPad, notation: cfg.notation, labels: cfg.labels });
  const offMidi = midi.onNote((note) => onPlayedNote(note, true));
  const micButton = $('[data-act="mic"]');
  const micStatus = $('#mic-status');
  const later = (fn, ms) => st.timers.push(setTimeout(fn, ms));

  micButton.addEventListener('click', toggleMic);
  $('[data-act="exit"]').addEventListener('click', askExit);
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', onPageHide);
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
    syncTimer();
  }

  function next() {
    st.idx++;
    if (st.idx >= level.count) finish(true);
    else ask();
  }

  function finish(completed) {
    stopTimer();
    st.locked = true;
    micButton.disabled = true;
    stopMic();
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
    if (document.hidden && mic && !micPending) stopMic();
    else syncTimer();
  }

  function onPageHide() {
    stopMic();
  }

  function syncTimer() {
    if (st.locked) return;
    if (document.hidden || micPending || st.exitOpen) pause();
    else if (st.pausedRem !== null) resume();
    else tick();
  }

  async function askExit() {
    if (st.exitOpen || !root.contains(micButton)) return;
    st.exitOpen = true;
    syncTimer();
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
    } else {
      st.exitOpen = false;
      syncTimer();
    }
  }

  /* ---------- entrada ---------- */

  async function toggleMic() {
    if (mic) return stopMic();
    micPending = true;
    syncTimer();
    micButton.setAttribute('aria-pressed', 'true');
    micStatus.textContent = t('micRequest');
    const capture = microphone.listen(
      (note) => onPlayedNote(note, false),
      () => {
        if (mic === capture) stopMic('micStopped');
      },
    );
    mic = capture;
    try {
      await capture.ready;
      if (mic !== capture) return;
      if (document.hidden) return stopMic();
      micPending = false;
      micStatus.textContent = t('micListening');
      if (st.q && !st.locked) updateHint();
      syncTimer();
    } catch (err) {
      if (mic !== capture) return;
      const message = err.name === 'NotAllowedError' ? 'micDenied'
        : err.name === 'NotFoundError' ? 'micNotFound' : 'micStopped';
      stopMic(message);
    }
  }

  function stopMic(status = 'micOff') {
    if (!mic) return;
    mic.stop();
    mic = null;
    micPending = false;
    micButton.setAttribute('aria-pressed', 'false');
    micStatus.textContent = t(status);
    if (st.q && !st.locked) updateHint();
    syncTimer();
  }

  function onPad(pc) {
    if (!mic) {
      audio.unlock();
      if (cfg.sound) audio.playMidi([60 + pc], 0.6);
    }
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
    updateHint(false);
    if (st.selected.size === target.size) {
      const sel = [...st.selected];
      if (sel.every((p) => target.has(p))) correct();
      else wrong(sel.filter((p) => !target.has(p)));
    }
  }

  function onPlayedNote(note, fromMidi) {
    const pc = note % 12;
    const acceptingNotes = !st.locked && st.pausedRem === null;
    if (fromMidi || acceptingNotes) pad.flash(pc);
    if (!acceptingNotes) return;
    if (fromMidi) st.usedMidi = true;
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
    else updateHint(true);
  }

  /* ---------- evaluación ---------- */

  function correct(fromInstrument = false) {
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
    if (cfg.sound && !fromInstrument && !mic) audio.playMidi(st.q.midis, 0.9);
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
    if (!mic) {
      audio.error();
      if (cfg.sound) audio.playMidi(st.q.midis, 1, 0.35);
    }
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

  function updateHint(fromInstrument = (mic && !micPending) || st.usedMidi) {
    const done = fromInstrument ? st.matched.size : st.selected.size;
    const need = fromInstrument && cfg.strictOctave ? new Set(st.q.midis).size : st.q.pcs.size;
    if (need === 1) {
      els.hint.textContent = st.q.notes.length > 1 ? t('playNote') : t('whichNote');
      return;
    }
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
    st.locked = true;
    stopMic();
    stopTimer();
    st.timers.forEach(clearTimeout);
    offMidi();
    pad.destroy();
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', onPageHide);
    window.removeEventListener('keydown', onKey);
  }

  return { destroy };
}
