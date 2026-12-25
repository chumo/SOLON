import * as db from './storage.js';
import { LEVELS, WORLDS, levelIndex, kindLabel, clefLabel } from './levels.js';
import { renderStaff } from './staff.js';
import { noteName, parse } from './music.js';
import { startGame } from './game.js';
import * as P from './progress.js';
import * as midi from './midi.js';
import * as audio from './audio.js';
import { modal, toast, esc, download } from './ui.js';
import { t, tr, num, getLang, setLang, langSwitchHtml } from './i18n.js';

const app = document.getElementById('app');
const AVATARS = ['🦊', '🐼', '🐸', '🦁', '🐯', '🐨', '🐙', '🦄', '🐲', '🐧', '🐵', '🐰', '🦉', '🐳', '🐝', '🦖'];
let active = null;

function go(fn, ...args) {
  active?.destroy?.();
  active = null;
  document.documentElement.classList.toggle('in-game', fn === playLevel);
  fn(...args);
  window.scrollTo({ top: 0 });
}

const user = () => db.currentUser();
const defaultNotation = () => getLang() === 'es' ? 'latin' : 'english';
const playerName = (u) => !u || db.isGuest(u) ? t('guest') : u.name;
const selectGuest = () => db.selectGuest(t('guest'), { notation: defaultNotation() });

function coffeeLinkHtml() {
  const label = t('buyMeCoffee');
  return `<a class="btn small coffee-link" href="https://buymeacoffee.com/goodmoodgroup" target="_blank" rel="noopener noreferrer"
    aria-label="${label} (${t('opensInNewTab')})">
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M2.5 5.5h8v4a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2zM10.5 6h1a1.5 1.5 0 0 1 0 3h-1M2 14h10M5.5 3V2m2.5 1V2"/>
    </svg>
    ${label}
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M3 9 9 3M5 3h4v4"/>
    </svg>
  </a>`;
}

/** Conecta los botones ES/EN de un contenedor; `rerender` vuelve a pintar la pantalla actual. */
function bindLangSwitch(root, rerender) {
  root.querySelectorAll('.lang-switch [data-lang]').forEach((b) =>
    b.addEventListener('click', () => {
      if (b.dataset.lang === getLang()) return;
      setLang(b.dataset.lang);
      document.title = `Solon · ${getLang() === 'es' ? 'Lectura musical' : 'Music reading'}`;
      rerender();
    }),
  );
}

/* ================= Inicio y jugadores ================= */

function homeScreen() {
  const u = user() ?? db.guestUser();
  const example = { ...parse('G4'), staff: 'treble' };
  const answer = noteName(example, u?.settings.notation ?? defaultNotation());
  app.innerHTML = `
    <div class="screen home-screen">
      <header class="home-header">
        <div class="home-brand"><img src="icon.svg" width="36" height="36" alt=""> Solon</div>
        <button type="button" class="btn ghost home-profile" data-act="users" aria-label="${t('switchPlayer')}: ${esc(playerName(u))}">
          <span aria-hidden="true">${esc(u?.avatar ?? '🎵')}</span><span class="nm">${esc(playerName(u))}</span>
        </button>
        ${langSwitchHtml()}
      </header>
      <main class="home-hero" aria-labelledby="home-title">
        <div class="home-copy">
          <h1 id="home-title">${t('homeTitle')} <em>${t('homeEmphasis')}</em></h1>
          <p>${t('homeIntro')}</p>
        </div>
        <figure class="home-example">
          <figcaption class="example-label">${t('exampleLabel')}</figcaption>
          <p>${t('whichNote')}</p>
          <div class="example-staff">${renderStaff('treble', [example], t('staffAria'))}</div>
          <p class="example-answer">${t('exampleAnswer', { note: answer })}</p>
        </figure>
        <div class="home-actions">
          <div class="home-play-actions">
            <button type="button" class="btn primary" data-act="start">
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M4 2v12l10-6z"/></svg>
              ${t(u?.stats.played ? 'continuePlaying' : 'startPlaying')}
            </button>
            <button type="button" class="btn ghost" data-act="map">${t('viewMap')}</button>
          </div>
          ${!u || db.isGuest(u) ? `<div class="home-guest">
            <p>${t('guestProgress')}</p>
            <button type="button" class="btn ghost small" data-act="new">${t('createProfile')}</button>
          </div>` : ''}
        </div>
      </main>
      <footer class="support-footer">${coffeeLinkHtml()}</footer>
    </div>`;

  app.querySelector('[data-act="start"]').addEventListener('click', () => {
    const player = user() ?? selectGuest();
    audio.unlock();
    midi.restoreAccess();
    go(playLevel, LEVELS[P.currentIndex(player)]);
  });
  app.querySelector('[data-act="map"]').addEventListener('click', () => {
    if (!user()) selectGuest();
    go(mapScreen);
  });
  app.querySelector('[data-act="users"]').addEventListener('click', () => go(usersScreen, homeScreen));
  app.querySelector('[data-act="new"]')?.addEventListener('click', () => newUserDialog(homeScreen));
  bindLangSwitch(app, () => {
    go(homeScreen);
    app.querySelector(`[data-lang="${getLang()}"]`).focus();
  });
}

function usersScreen(returnTo = homeScreen) {
  const guest = db.guestUser();
  const users = db.listUsers().filter((u) => !db.isGuest(u));
  app.innerHTML = `
    <main class="screen users-screen">
      <div class="profiles-header">
        <button type="button" class="btn ghost small" data-act="back">← ${t(returnTo === mapScreen ? 'map' : 'home')}</button>
        ${langSwitchHtml()}
      </div>
      <h1>${t('whoPlays')}</h1>
      <div class="user-grid">
        <button type="button" class="user-card" data-act="guest">
          <span class="av">🎵</span><span class="nm">${t('guest')}</span>
          ${guest ? `<span class="meta">⭐ ${P.totalStars(guest)}</span>` : ''}
        </button>
        ${users
          .map((u) => {
            const r = P.rankFor(u.xp);
            return `<button type="button" class="user-card" data-id="${esc(u.id)}">
              <span class="av">${esc(u.avatar)}</span>
              <span class="nm">${esc(u.name)}</span>
              <span class="meta">⭐ ${P.totalStars(u)} · ${r.icon} ${tr(r.name)}</span>
            </button>`;
          })
          .join('')}
        <button class="user-card add" data-act="new"><span class="av">＋</span><span class="nm">${t('newPlayer')}</span><span class="meta">${t('noSignup')}</span></button>
      </div>
      <button class="btn ghost small" data-act="import">${t('importOther')}</button>
    </main>`;

  app.querySelector('[data-act="back"]').addEventListener('click', () => go(returnTo));
  app.querySelector('[data-act="guest"]').addEventListener('click', () => {
    selectGuest();
    go(returnTo);
  });
  app.querySelectorAll('.user-card[data-id]').forEach((b) =>
    b.addEventListener('click', () => {
      audio.unlock();
      db.setCurrent(b.dataset.id);
      go(returnTo);
    }),
  );
  app.querySelector('[data-act="new"]').addEventListener('click', () => newUserDialog(returnTo));
  app.querySelector('[data-act="import"]').addEventListener('click', importDialog);
  bindLangSwitch(app, () => go(usersScreen, returnTo));
}

async function newUserDialog(returnTo) {
  let name = '';
  let avatar = AVATARS[Math.floor(Math.random() * AVATARS.length)];
  const v = await modal({
    title: t('newPlayer'),
    body: `
      <label class="field">${t('name')}
        <input name="name" maxlength="24" autocomplete="off" placeholder="${t('yourName')}" required autofocus>
      </label>
      <fieldset class="avatars"><legend>${t('pickAvatar')}</legend>
        ${AVATARS.map((a) => `<button type="button" class="av-opt ${a === avatar ? 'on' : ''}" data-av="${a}" aria-label="Avatar ${a}">${a}</button>`).join('')}
      </fieldset>`,
    buttons: [
      { label: t('cancel'), value: 'cancel', cls: 'ghost' },
      { label: t('create'), value: 'ok', cls: 'primary' },
    ],
    onMount(d) {
      d.querySelector('.avatars').addEventListener('click', (e) => {
        const b = e.target.closest('[data-av]');
        if (!b) return;
        avatar = b.dataset.av;
        d.querySelectorAll('.av-opt').forEach((x) => x.classList.toggle('on', x === b));
      });
    },
    beforeClose(value, d) {
      if (value !== 'ok') return true;
      const input = d.querySelector('[name="name"]');
      if (!input.value.trim()) {
        input.reportValidity();
        return false;
      }
      name = input.value.trim();
      return true;
    },
  });
  if (v !== 'ok') return;
  const u = db.createUser(name, avatar, { notation: defaultNotation() });
  db.setCurrent(u.id);
  audio.unlock();
  go(returnTo);
  toast(t('hello', { name: esc(u.name) }));
}

/* ================= Mapa ================= */

function mapScreen({ keepScroll = false } = {}) {
  const u = user();
  if (!u) return go(homeScreen);
  const scrollY = window.scrollY;
  audio.setEnabled(u.settings.sound);
  midi.init();
  const rank = P.rankFor(u.xp);
  const pct = rank.next ? ((u.xp - rank.min) / (rank.next.min - rank.min)) * 100 : 100;
  const cur = P.currentIndex(u);
  const streak = P.dailyStreak(u);

  app.innerHTML = `
    <div class="screen map-screen">
      <header class="topbar">
        <button class="who" data-act="users" aria-label="${t('switchPlayer')}: ${esc(playerName(u))}"><span class="av">${esc(u.avatar)}</span><span class="nm">${esc(playerName(u))}</span></button>
        <span class="chip" title="${t('stars')}">⭐ ${P.totalStars(u)}</span>
        <span class="chip ${streak ? 'hot' : ''}" title="${t('dayStreak')}">🔥 ${streak}</span>
        <span class="midi-chip chip" hidden title="${t('midiConnected')}">🎹</span>
        ${langSwitchHtml()}
        <button class="icon-btn" data-act="ach" aria-label="${t('achievements')}">🏆</button>
        <button class="icon-btn" data-act="settings" aria-label="${t('settings')}">⚙️</button>
      </header>
      <div class="rank-card">
        <span class="rank-icon" aria-hidden="true">${rank.icon}</span>
        <div class="rank-info">
          <div class="rank-row"><b>${tr(rank.name)}</b><small>${num(u.xp)} XP${rank.next ? ` · ${t('xpTo', { next: tr(rank.next.name), min: num(rank.next.min) })}` : ''}</small></div>
          <div class="xpbar"><i style="width:${pct}%"></i></div>
        </div>
      </div>
      <div class="worlds">${WORLDS.map((w) => worldHtml(u, w, cur)).join('')}</div>
      <footer class="map-end support-footer">
        <p>${t('moreWorlds')}</p>
        ${coffeeLinkHtml()}
      </footer>
    </div>`;

  app.querySelector('[data-act="users"]').addEventListener('click', () => go(usersScreen, mapScreen));
  app.querySelector('[data-act="settings"]').addEventListener('click', settingsDialog);
  app.querySelector('[data-act="ach"]').addEventListener('click', achievementsDialog);
  app.querySelectorAll('.node').forEach((n) => n.addEventListener('click', () => levelDialog(Number(n.dataset.level))));
  bindLangSwitch(app, () => go(mapScreen, { keepScroll: true }));

  const offStatus = midi.onStatus((s) => {
    const chip = app.querySelector('.midi-chip');
    if (chip) chip.hidden = !s.inputs.length;
  });
  active = { destroy: offStatus };

  requestAnimationFrame(() => {
    if (keepScroll) return window.scrollTo({ top: scrollY, behavior: 'instant' });
    app.querySelector('.node.current')?.scrollIntoView({ block: 'center', behavior: 'instant' });
  });
}

function worldHtml(u, w, cur) {
  const levels = LEVELS.filter((l) => l.world === w.id);
  const first = levelIndex(levels[0].id);
  const locked = !P.isUnlocked(u, first);
  const got = levels.reduce((s, l) => s + P.starsOf(u, l.id), 0);
  const GAP = 112;
  const PAD = 56;
  const pos = levels.map((_, i) => ({ x: 50 + 30 * Math.sin(i * 1.15 + w.id), y: PAD + i * GAP }));
  const height = PAD * 2 + (levels.length - 1) * GAP;
  let path = '';
  for (let i = 1; i < pos.length; i++) {
    const a = pos[i - 1];
    const b = pos[i];
    const done = P.starsOf(u, levels[i - 1].id) > 0;
    path += `<path class="${done ? 'done' : ''}" d="M${a.x} ${a.y} C${a.x} ${a.y + GAP / 2} ${b.x} ${b.y - GAP / 2} ${b.x} ${b.y}" vector-effect="non-scaling-stroke"/>`;
  }
  const nodes = levels
    .map((l, i) => {
      const idx = levelIndex(l.id);
      const unlocked = P.isUnlocked(u, idx);
      const stars = P.starsOf(u, l.id);
      const isCur = idx === cur;
      const cls = ['node', l.boss ? 'boss' : '', !unlocked ? 'locked' : stars ? 'done' : '', isCur ? 'current' : ''].join(' ');
      const label = `${t('levelAria', { n: l.id, title: esc(tr(l.title)) })}, ${unlocked ? t('starsAria', { n: stars }) : t('locked')}`;
      return `<button class="${cls}" style="left:${pos[i].x}%;top:${pos[i].y}px" data-level="${l.id}" aria-label="${label}">
        ${isCur ? `<span class="me" aria-hidden="true">${esc(u.avatar)}</span>` : ''}
        <span class="num">${!unlocked ? '🔒' : l.boss ? '👑' : l.id}</span>
        ${unlocked ? `<span class="nstars" aria-hidden="true">${[1, 2, 3].map((s) => `<i class="${s <= stars ? 'on' : ''}">★</i>`).join('')}</span>` : ''}
      </button>`;
    })
    .join('');
  return `
    <section class="world ${locked ? 'locked' : ''}" style="--wc:${w.color}" aria-label="${t('world')} ${w.id}: ${esc(tr(w.name))}">
      <div class="world-head">
        <span class="wemoji" aria-hidden="true">${w.emoji}</span>
        <div><h2>${t('world')} ${w.id} · ${esc(tr(w.name))}</h2><p>${esc(tr(w.desc))}</p></div>
        <span class="wstars">★ ${got}/${levels.length * 3}</span>
      </div>
      <div class="trail" style="height:${height}px">
        <svg viewBox="0 0 100 ${height}" preserveAspectRatio="none" aria-hidden="true">${path}</svg>
        ${nodes}
      </div>
    </section>`;
}

async function levelDialog(id) {
  const u = user();
  const idx = levelIndex(id);
  const l = LEVELS[idx];
  if (!P.isUnlocked(u, idx)) {
    toast(t('lockedToast'));
    app.querySelector(`.node[data-level="${id}"]`)?.animate(
      [{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }],
      { duration: 300 },
    );
    return;
  }
  const rec = u.levels[id];
  const w = WORLDS.find((x) => x.id === l.world);
  const v = await modal({
    title: `${l.boss ? '👑 ' : ''}${esc(tr(l.title))}`,
    cls: 'level-dlg',
    body: `
      <p class="lvl-world" style="color:${w.color}">${t('world')} ${w.id} · ${t('level')} ${l.id}</p>
      <p>${esc(tr(l.desc))}</p>
      <ul class="facts">
        <li>🎼 ${clefLabel(l)}</li>
        <li>🎯 ${kindLabel(l)}</li>
        <li>🖼️ ${t('images', { n: l.count })}</li>
        <li>⏱ ${t('perImage', { n: l.time })}</li>
        <li>♥ ${t('lives')}</li>
        ${l.acc ? `<li>♯♭ ${t('accidentals')}</li>` : ''}
      </ul>
      ${rec?.plays ? `<p class="best">${t('best')}: <b>${num(rec.best)}</b> ${t('pts')} · ${'★'.repeat(rec.stars)}${'☆'.repeat(3 - rec.stars)}</p>` : ''}
      <p class="tip">${l.kind === 'single' ? t('tipSingle') : t('tipChord')}</p>`,
    buttons: [
      { label: t('close'), value: 'close', cls: 'ghost' },
      { label: t('play'), value: 'play', cls: 'primary big', autofocus: true },
    ],
  });
  if (v === 'play') {
    audio.unlock();
    go(playLevel, l);
  }
}

/* ================= Partida y resultados ================= */

function playLevel(level) {
  const u = user();
  audio.setEnabled(u.settings.sound);
  active = startGame(app, level, u, {
    onExit: () => go(mapScreen),
    onFinish: (r) => {
      const info = P.applyResult(u, level, r);
      audio.fanfare(r.completed);
      go(resultsScreen, level, r, info);
    },
  });
}

function resultsScreen(level, r, info) {
  const u = user();
  const idx = levelIndex(level.id);
  const nextLevel = LEVELS[idx + 1];
  const canNext = nextLevel && P.isUnlocked(u, idx + 1);

  app.innerHTML = `
    <div class="screen results-screen" style="--wc:${WORLDS[level.world - 1].color}">
      <div class="res-card">
        <p class="res-level">${t('level')} ${level.id} · ${esc(tr(level.title))}</p>
        <h1>${r.completed ? (r.stars === 3 ? t('perfect') : t('cleared')) : t('noLives')}</h1>
        <div class="big-stars" aria-label="${t('starsAria', { n: r.stars })}">${[1, 2, 3].map((s) => `<span class="${s <= r.stars ? 'on' : ''}" style="--d:${s * 0.18}s">★</span>`).join('')}</div>
        <div class="res-score"><b>${num(r.score)}</b><span>${t('points')}</span>${info.newRecord ? `<em>${t('newRecord')}</em>` : ''}</div>
        <ul class="res-stats">
          <li><b>${r.correct}/${r.correct + r.wrong}</b><span>${t('correctAnswers')}</span></li>
          <li><b>${r.bestStreak}</b><span>${t('bestStreak')}</span></li>
          <li><b>+${info.xp}</b><span>XP</span></li>
        </ul>
        ${!r.completed ? `<p class="res-tip">${t('failTip')}</p>` : ''}
        ${info.rankUp ? `<div class="unlock rank-up">${info.rankUp.icon} ${t('rankUp', { rank: tr(info.rankUp.name) })}</div>` : ''}
        ${info.achievements.map((a) => `<div class="unlock">${a.icon} ${t('achievement')}: <b>${esc(tr(a.name))}</b></div>`).join('')}
        ${info.firstClear && canNext && nextLevel.world !== level.world ? `<div class="unlock">${t('newWorld', { world: esc(tr(WORLDS[nextLevel.world - 1].name)) })}</div>` : ''}
        <div class="res-actions">
          <button class="btn ghost" data-act="map">${t('map')}</button>
          <button class="btn ${canNext && r.completed ? 'ghost' : 'primary'}" data-act="retry">${t('retry')}</button>
          ${canNext && r.completed ? `<button class="btn primary" data-act="next" autofocus>${t('next')}</button>` : ''}
        </div>
        <footer class="support-footer">${coffeeLinkHtml()}</footer>
      </div>
    </div>`;

  app.querySelector('[data-act="map"]').addEventListener('click', () => go(mapScreen));
  app.querySelector('[data-act="retry"]').addEventListener('click', () => go(playLevel, level));
  app.querySelector('[data-act="next"]')?.addEventListener('click', () => go(playLevel, nextLevel));
}

/* ================= Ajustes, logros y datos ================= */

function achievementsDialog() {
  const u = user();
  const got = P.ACHIEVEMENTS.filter((a) => u.achievements[a.id]).length;
  modal({
    title: `🏆 ${t('achievements')} · ${got}/${P.ACHIEVEMENTS.length}`,
    cls: 'ach-dlg',
    body: `<ul class="ach-list">${P.ACHIEVEMENTS.map(
      (a) => `<li class="${u.achievements[a.id] ? 'on' : ''}"><span class="ai">${a.icon}</span><div><b>${esc(tr(a.name))}</b><small>${esc(tr(a.desc))}</small></div></li>`,
    ).join('')}</ul>
    <p class="stats-line">${t('statsLine', { c: u.stats.correct, p: u.stats.played, s: u.stats.bestStreak })}</p>`,
    buttons: [{ label: t('close'), value: 'ok', cls: 'primary' }],
  });
}

function settingsDialog() {
  const u = user();
  const name = playerName(u);
  const s = u.settings;
  let offStatus = null;
  let offNote = null;
  let reopen = false;
  modal({
    title: `⚙️ ${t('settings')}`,
    cls: 'settings-dlg',
    body: `
      <section>
        <h2>${t('game')}</h2>
        <div class="row">${t('language')} ${langSwitchHtml()}</div>
        <label class="row">${t('noteNames')}
          <select name="notation">
            <option value="latin" ${s.notation === 'latin' ? 'selected' : ''}>Do Re Mi</option>
            <option value="english" ${s.notation === 'english' ? 'selected' : ''}>C D E</option>
          </select>
        </label>
        <label class="row">${t('sound')} <input type="checkbox" class="toggle" name="sound" ${s.sound ? 'checked' : ''}></label>
        <label class="row">${t('keyLabels')} <input type="checkbox" class="toggle" name="labels" ${s.labels ? 'checked' : ''}></label>
        <label class="row">${t('strictOctave')} <input type="checkbox" class="toggle" name="strictOctave" ${s.strictOctave ? 'checked' : ''}></label>
      </section>
      <section>
        <h2>${t('midiKeyboard')}</h2>
        <p class="midi-status">${t('checking')}</p>
        <p class="midi-test muted" role="status" hidden></p>
        <button type="button" class="btn ghost small" data-act="midi">${t('connectMidi')}</button>
      </section>
      <section>
        <h2>${t('progressOf', { name: esc(name) })}</h2>
        <p class="muted">${t('progressInfo')}</p>
        <div class="btn-row">
          <button type="button" class="btn ghost small" data-act="export">${t('downloadFile')}</button>
          <button type="button" class="btn ghost small" data-act="code">${t('copyCode')}</button>
          <button type="button" class="btn ghost small" data-act="import">${t('import')}</button>
        </div>
        <div class="btn-row danger-zone">
          <button type="button" class="btn danger small" data-act="reset">${t('resetProgress')}</button>
          <button type="button" class="btn danger small" data-act="delete">${t('deletePlayer')}</button>
        </div>
      </section>
      <section>
        <h2>${t('supportSolon')}</h2>
        ${coffeeLinkHtml()}
      </section>`,
    buttons: [{ label: t('done'), value: 'ok', cls: 'primary' }],
    onMount(d) {
      bindLangSwitch(d, () => {
        reopen = true;
        d.close();
      });
      d.addEventListener('change', (e) => {
        const el = e.target;
        if (!(el.name in s)) return;
        s[el.name] = el.type === 'checkbox' ? el.checked : el.value;
        db.save();
        audio.setEnabled(s.sound);
      });
      const statusEl = d.querySelector('.midi-status');
      const midiBtn = d.querySelector('[data-act="midi"]');
      const test = d.querySelector('.midi-test');
      test.textContent = t('midiTest');
      offNote = midi.onNote((note) => {
        test.textContent = t('midiReceived', { note });
      });
      offStatus = midi.onStatus((st) => {
        test.hidden = !st.inputs.length;
        if (test.hidden) test.textContent = t('midiTest');
        midiBtn.hidden = !st.supported || (st.enabled && !st.openFailed);
        if (!st.supported) statusEl.textContent = t('midiUnsupported');
        else if (st.error) statusEl.textContent = t('midiError', { err: st.error });
        else if (!st.enabled) statusEl.textContent = t('midiOff');
        else {
          statusEl.innerHTML = st.inputs.length ? t('midiOn', { list: st.inputs.map(esc).join(', ') }) : '';
          if (st.openFailed) statusEl.append(` ${t('midiOpenFailed')}`);
          else if (!st.inputs.length) statusEl.textContent = t('midiNone');
        }
      });
      midiBtn.addEventListener('click', () => midi.init());
      d.querySelector('[data-act="export"]').addEventListener('click', () => {
        const date = new Date().toISOString().slice(0, 10);
        download(`solon-${u.name.replace(/[^\p{L}\p{N}]+/gu, '_')}-${date}.json`, db.exportPayload(u));
        toast(t('downloaded'));
      });
      d.querySelector('[data-act="code"]').addEventListener('click', async () => {
        const code = db.exportCode(u);
        try {
          await navigator.clipboard.writeText(code);
          toast(t('copied'));
        } catch {
          d.close();
          modal({ title: t('yourCode'), body: `<textarea class="code" readonly rows="6">${esc(code)}</textarea>`, onMount: (m) => m.querySelector('textarea').select() });
        }
      });
      d.querySelector('[data-act="import"]').addEventListener('click', () => {
        d.close();
        importDialog();
      });
      d.querySelector('[data-act="reset"]').addEventListener('click', async () => {
        d.close();
        const v = await modal({
          title: t('resetQ'),
          body: `<p>${t('resetBody', { name: esc(name) })}</p>`,
          buttons: [{ label: t('cancel'), value: 'no', cls: 'primary', autofocus: true }, { label: t('reset'), value: 'yes', cls: 'danger' }],
        });
        if (v === 'yes') {
          db.resetProgress(u.id);
          go(mapScreen);
          toast(t('resetDone'));
        }
      });
      d.querySelector('[data-act="delete"]').addEventListener('click', async () => {
        d.close();
        const v = await modal({
          title: t('deleteQ'),
          body: `<p>${t('deleteBody', { name: esc(name) })}</p>`,
          buttons: [{ label: t('cancel'), value: 'no', cls: 'primary', autofocus: true }, { label: t('delete'), value: 'yes', cls: 'danger' }],
        });
        if (v === 'yes') {
          db.deleteUser(u.id);
          go(homeScreen);
        }
      });
    },
  }).then(() => {
    offStatus?.();
    offNote?.();
    if (document.querySelector('.map-screen')) go(mapScreen, { keepScroll: true });
    if (reopen) settingsDialog();
  });
}

async function importDialog() {
  let parsed = null;
  const v = await modal({
    title: t('importTitle'),
    body: `
      <p class="muted">${t('importInfo')}</p>
      <label class="file-btn btn ghost">${t('chooseFile')}<input type="file" accept=".json,application/json" hidden></label>
      <label class="field">${t('orPaste')}
        <textarea name="code" rows="4" placeholder="SL1:…"></textarea>
      </label>
      <p class="error" role="alert"></p>`,
    buttons: [
      { label: t('cancel'), value: 'cancel', cls: 'ghost' },
      { label: t('importBtn'), value: 'ok', cls: 'primary' },
    ],
    onMount(d) {
      d.querySelector('input[type="file"]').addEventListener('change', async (e) => {
        const f = e.target.files[0];
        if (f) d.querySelector('textarea').value = await f.text();
      });
    },
    beforeClose(value, d) {
      if (value !== 'ok') return true;
      try {
        parsed = db.parseImport(d.querySelector('textarea').value);
        return true;
      } catch (err) {
        d.querySelector('.error').textContent = t(err.message);
        return false;
      }
    },
  });
  if (v !== 'ok' || !parsed) return;

  let mode = 'replace';
  const existing = db.getUser(parsed.id);
  if (existing) {
    mode = await modal({
      title: t('exists'),
      body: `<p>${t('existsBody', { name: `${esc(existing.avatar)} ${esc(existing.name)}` })}</p><ul class="muted">${t('existsHelp')}</ul>`,
      buttons: [
        { label: t('copy'), value: 'copy', cls: 'ghost' },
        { label: t('replace'), value: 'replace', cls: 'ghost' },
        { label: t('merge'), value: 'merge', cls: 'primary', autofocus: true },
      ],
    });
    if (!mode) return;
  }
  const u = db.importUser(parsed, mode, t('copySuffix'));
  db.setCurrent(u.id);
  go(mapScreen);
  toast(t('imported', { name: esc(u.name) }));
}

/* ================= Arranque ================= */

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

document.title = `Solon · ${getLang() === 'es' ? 'Lectura musical' : 'Music reading'}`;
go(homeScreen);
