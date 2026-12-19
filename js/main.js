import * as db from './storage.js';
import { LEVELS, WORLDS, levelIndex, kindLabel, clefLabel } from './levels.js';
import { renderStaff } from './staff.js';
import { startGame } from './game.js';
import * as P from './progress.js';
import * as midi from './midi.js';
import * as audio from './audio.js';
import { modal, toast, esc, download } from './ui.js';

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

/* ================= Jugadores ================= */

function usersScreen() {
  const users = db.listUsers();
  app.innerHTML = `
    <div class="screen users-screen">
      <div class="brand">
        <div class="logo" aria-hidden="true">${renderStaff('treble', [{ letter: 4, octave: 4, acc: 0, staff: 'treble' }])}</div>
        <h1>Sol<span>on</span></h1>
        <p>Aprende a leer partituras jugando</p>
      </div>
      <h2>¿Quién juega?</h2>
      <div class="user-grid">
        ${users
          .map((u) => {
            const r = P.rankFor(u.xp);
            return `<button class="user-card" data-id="${u.id}">
              <span class="av">${esc(u.avatar)}</span>
              <span class="nm">${esc(u.name)}</span>
              <span class="meta">⭐ ${P.totalStars(u)} · ${r.icon} ${r.name}</span>
            </button>`;
          })
          .join('')}
        <button class="user-card add" data-act="new"><span class="av">＋</span><span class="nm">Nuevo jugador</span><span class="meta">Sin registro, todo en tu navegador</span></button>
      </div>
      <button class="btn ghost small" data-act="import">⇪ Importar progreso de otro dispositivo</button>
    </div>`;

  app.querySelectorAll('.user-card[data-id]').forEach((b) =>
    b.addEventListener('click', () => {
      audio.unlock();
      db.setCurrent(b.dataset.id);
      go(mapScreen);
    }),
  );
  app.querySelector('[data-act="new"]').addEventListener('click', newUserDialog);
  app.querySelector('[data-act="import"]').addEventListener('click', importDialog);
}

async function newUserDialog() {
  let name = '';
  let avatar = AVATARS[Math.floor(Math.random() * AVATARS.length)];
  const v = await modal({
    title: 'Nuevo jugador',
    body: `
      <label class="field">Nombre
        <input name="name" maxlength="24" autocomplete="off" placeholder="Tu nombre" required autofocus>
      </label>
      <fieldset class="avatars"><legend>Elige un avatar</legend>
        ${AVATARS.map((a) => `<button type="button" class="av-opt ${a === avatar ? 'on' : ''}" data-av="${a}" aria-label="Avatar ${a}">${a}</button>`).join('')}
      </fieldset>`,
    buttons: [
      { label: 'Cancelar', value: 'cancel', cls: 'ghost' },
      { label: 'Crear', value: 'ok', cls: 'primary' },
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
  const u = db.createUser(name, avatar);
  db.setCurrent(u.id);
  audio.unlock();
  go(mapScreen);
  toast(`¡Hola, ${esc(u.name)}! Empieza por el primer nivel 🎵`);
}

/* ================= Mapa ================= */

function mapScreen() {
  const u = user();
  if (!u) return go(usersScreen);
  audio.setEnabled(u.settings.sound);
  midi.init();
  const rank = P.rankFor(u.xp);
  const pct = rank.next ? ((u.xp - rank.min) / (rank.next.min - rank.min)) * 100 : 100;
  const cur = P.currentIndex(u);
  const streak = P.dailyStreak(u);

  app.innerHTML = `
    <div class="screen map-screen">
      <header class="topbar">
        <button class="who" data-act="users" aria-label="Cambiar de jugador"><span class="av">${esc(u.avatar)}</span><span class="nm">${esc(u.name)}</span></button>
        <span class="chip" title="Estrellas">⭐ ${P.totalStars(u)}</span>
        <span class="chip ${streak ? 'hot' : ''}" title="Días seguidos">🔥 ${streak}</span>
        <span class="midi-chip chip" hidden title="Teclado MIDI conectado">🎹</span>
        <button class="icon-btn" data-act="ach" aria-label="Logros">🏆</button>
        <button class="icon-btn" data-act="settings" aria-label="Ajustes">⚙️</button>
      </header>
      <div class="rank-card">
        <span class="rank-icon" aria-hidden="true">${rank.icon}</span>
        <div class="rank-info">
          <div class="rank-row"><b>${rank.name}</b><small>${u.xp.toLocaleString('es')} XP${rank.next ? ` · ${rank.next.name} a ${rank.next.min.toLocaleString('es')}` : ''}</small></div>
          <div class="xpbar"><i style="width:${pct}%"></i></div>
        </div>
      </div>
      <div class="worlds">${WORLDS.map((w) => worldHtml(u, w, cur)).join('')}</div>
      <p class="map-end">🎼 ¡Más mundos próximamente!</p>
    </div>`;

  app.querySelector('[data-act="users"]').addEventListener('click', () => go(usersScreen));
  app.querySelector('[data-act="settings"]').addEventListener('click', settingsDialog);
  app.querySelector('[data-act="ach"]').addEventListener('click', achievementsDialog);
  app.querySelectorAll('.node').forEach((n) => n.addEventListener('click', () => levelDialog(Number(n.dataset.level))));

  const offStatus = midi.onStatus((s) => {
    const chip = app.querySelector('.midi-chip');
    if (chip) chip.hidden = !s.inputs.length;
  });
  active = { destroy: offStatus };

  requestAnimationFrame(() => {
    const node = app.querySelector('.node.current');
    node?.scrollIntoView({ block: 'center', behavior: 'instant' });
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
      return `<button class="${cls}" style="left:${pos[i].x}%;top:${pos[i].y}px" data-level="${l.id}" aria-label="Nivel ${l.id}: ${esc(l.title)}${unlocked ? `, ${stars} estrellas` : ', bloqueado'}">
        ${isCur ? `<span class="me" aria-hidden="true">${esc(u.avatar)}</span>` : ''}
        <span class="num">${!unlocked ? '🔒' : l.boss ? '👑' : l.id}</span>
        ${unlocked ? `<span class="nstars" aria-hidden="true">${[1, 2, 3].map((s) => `<i class="${s <= stars ? 'on' : ''}">★</i>`).join('')}</span>` : ''}
      </button>`;
    })
    .join('');
  return `
    <section class="world ${locked ? 'locked' : ''}" style="--wc:${w.color}" aria-label="Mundo ${w.id}: ${esc(w.name)}">
      <div class="world-head">
        <span class="wemoji" aria-hidden="true">${w.emoji}</span>
        <div><h2>Mundo ${w.id} · ${esc(w.name)}</h2><p>${esc(w.desc)}</p></div>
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
    toast('🔒 Supera el nivel anterior para desbloquear este');
    app.querySelector(`.node[data-level="${id}"]`)?.animate(
      [{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }],
      { duration: 300 },
    );
    return;
  }
  const rec = u.levels[id];
  const w = WORLDS.find((x) => x.id === l.world);
  const v = await modal({
    title: `${l.boss ? '👑 ' : ''}${esc(l.title)}`,
    cls: 'level-dlg',
    body: `
      <p class="lvl-world" style="color:${w.color}">Mundo ${w.id} · Nivel ${l.id}</p>
      <p>${esc(l.desc)}</p>
      <ul class="facts">
        <li>🎼 ${clefLabel(l)}</li>
        <li>🎯 ${kindLabel(l)}</li>
        <li>🖼️ ${l.count} imágenes</li>
        <li>⏱ ${l.time} s por imagen</li>
        <li>♥ 3 vidas</li>
        ${l.acc ? '<li>♯♭ Alteraciones</li>' : ''}
      </ul>
      ${rec?.plays ? `<p class="best">Mejor: <b>${rec.best.toLocaleString('es')}</b> pts · ${'★'.repeat(rec.stars)}${'☆'.repeat(3 - rec.stars)}</p>` : ''}
      <p class="tip">${tipFor(l)}</p>`,
    buttons: [
      { label: 'Cerrar', value: 'close', cls: 'ghost' },
      { label: '¡Jugar!', value: 'play', cls: 'primary big', autofocus: true },
    ],
  });
  if (v === 'play') {
    audio.unlock();
    go(playLevel, l);
  }
}

function tipFor(l) {
  if (l.kind === 'single') return 'Toca la tecla correcta en el teclado de abajo, en tu teclado MIDI o con las teclas A S D F G H J del ordenador.';
  return 'Pulsa todas las notas del acorde (en cualquier orden). Con MIDI puedes tocarlas a la vez.';
}

/* ================= Partida y resultados ================= */

function playLevel(level) {
  const u = user();
  active = startGame(app, level, u, {
    onExit: () => go(mapScreen),
    onFinish: (r) => go(resultsScreen, level, r),
  });
}

function resultsScreen(level, r) {
  const u = user();
  const info = P.applyResult(u, level, r);
  const idx = levelIndex(level.id);
  const nextLevel = LEVELS[idx + 1];
  const canNext = nextLevel && P.isUnlocked(u, idx + 1);
  audio.fanfare(r.completed);

  app.innerHTML = `
    <div class="screen results-screen" style="--wc:${WORLDS[level.world - 1].color}">
      <div class="res-card">
        <p class="res-level">Nivel ${level.id} · ${esc(level.title)}</p>
        <h1>${r.completed ? (r.stars === 3 ? '¡Perfecto!' : '¡Nivel superado!') : '¡Sin vidas!'}</h1>
        <div class="big-stars" aria-label="${r.stars} estrellas">${[1, 2, 3].map((s) => `<span class="${s <= r.stars ? 'on' : ''}" style="--d:${s * 0.18}s">★</span>`).join('')}</div>
        <div class="res-score"><b>${r.score.toLocaleString('es')}</b><span>puntos</span>${info.newRecord ? '<em>¡Nuevo récord!</em>' : ''}</div>
        <ul class="res-stats">
          <li><b>${r.correct}/${r.correct + r.wrong}</b><span>aciertos</span></li>
          <li><b>${r.bestStreak}</b><span>mejor racha</span></li>
          <li><b>+${info.xp}</b><span>XP</span></li>
        </ul>
        ${!r.completed ? '<p class="res-tip">Consejo: repite el nivel con calma, la velocidad llega sola. 💪</p>' : ''}
        ${info.rankUp ? `<div class="unlock rank-up">${info.rankUp.icon} ¡Has subido de rango: <b>${info.rankUp.name}</b>!</div>` : ''}
        ${info.achievements.map((a) => `<div class="unlock">${a.icon} Logro: <b>${esc(a.name)}</b></div>`).join('')}
        ${info.firstClear && canNext && nextLevel.world !== level.world ? `<div class="unlock">🗺️ ¡Nuevo mundo desbloqueado: <b>${esc(WORLDS[nextLevel.world - 1].name)}</b>!</div>` : ''}
        <div class="res-actions">
          <button class="btn ghost" data-act="map">Mapa</button>
          <button class="btn ${canNext && r.completed ? 'ghost' : 'primary'}" data-act="retry">Repetir</button>
          ${canNext && r.completed ? '<button class="btn primary" data-act="next" autofocus>Siguiente ▶</button>' : ''}
        </div>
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
    title: `🏆 Logros · ${got}/${P.ACHIEVEMENTS.length}`,
    cls: 'ach-dlg',
    body: `<ul class="ach-list">${P.ACHIEVEMENTS.map(
      (a) => `<li class="${u.achievements[a.id] ? 'on' : ''}"><span class="ai">${a.icon}</span><div><b>${esc(a.name)}</b><small>${esc(a.desc)}</small></div></li>`,
    ).join('')}</ul>
    <p class="stats-line">Aciertos totales: <b>${u.stats.correct}</b> · Partidas: <b>${u.stats.played}</b> · Mejor racha: <b>${u.stats.bestStreak}</b></p>`,
    buttons: [{ label: 'Cerrar', value: 'ok', cls: 'primary' }],
  });
}

function settingsDialog() {
  const u = user();
  const s = u.settings;
  let offStatus = null;
  modal({
    title: '⚙️ Ajustes',
    cls: 'settings-dlg',
    body: `
      <section>
        <h2>Juego</h2>
        <label class="row">Nombres de las notas
          <select name="notation">
            <option value="latin" ${s.notation === 'latin' ? 'selected' : ''}>Do Re Mi</option>
            <option value="english" ${s.notation === 'english' ? 'selected' : ''}>C D E</option>
          </select>
        </label>
        <label class="row">Sonido <input type="checkbox" class="toggle" name="sound" ${s.sound ? 'checked' : ''}></label>
        <label class="row">Nombres en el teclado táctil <input type="checkbox" class="toggle" name="labels" ${s.labels ? 'checked' : ''}></label>
      </section>
      <section>
        <h2>Teclado MIDI</h2>
        <p class="midi-status">Comprobando…</p>
        <label class="row">Exigir la octava exacta <input type="checkbox" class="toggle" name="strictOctave" ${s.strictOctave ? 'checked' : ''}></label>
        <button type="button" class="btn ghost small" data-act="midi">Conectar MIDI</button>
      </section>
      <section>
        <h2>Progreso de ${esc(u.name)}</h2>
        <p class="muted">Tu progreso se guarda en este navegador. Expórtalo para llevarlo a otro dispositivo.</p>
        <div class="btn-row">
          <button type="button" class="btn ghost small" data-act="export">⬇ Descargar archivo</button>
          <button type="button" class="btn ghost small" data-act="code">📋 Copiar código</button>
          <button type="button" class="btn ghost small" data-act="import">⇪ Importar</button>
        </div>
        <div class="btn-row danger-zone">
          <button type="button" class="btn danger small" data-act="reset">Reiniciar progreso</button>
          <button type="button" class="btn danger small" data-act="delete">Eliminar jugador</button>
        </div>
      </section>`,
    buttons: [{ label: 'Listo', value: 'ok', cls: 'primary' }],
    onMount(d) {
      d.addEventListener('change', (e) => {
        const t = e.target;
        if (!(t.name in s)) return;
        s[t.name] = t.type === 'checkbox' ? t.checked : t.value;
        db.save();
        audio.setEnabled(s.sound);
      });
      const statusEl = d.querySelector('.midi-status');
      const midiBtn = d.querySelector('[data-act="midi"]');
      offStatus = midi.onStatus((st) => {
        midiBtn.hidden = !st.supported || st.enabled;
        if (!st.supported) statusEl.innerHTML = 'Este navegador no admite Web MIDI (por ejemplo, Safari en iPhone/iPad). Usa Chrome, Edge u Opera en ordenador o Android.';
        else if (st.error) statusEl.textContent = `No se pudo acceder: ${st.error}`;
        else if (!st.enabled) statusEl.textContent = 'MIDI no activado.';
        else if (!st.inputs.length) statusEl.textContent = 'Conecta un teclado MIDI: se detectará automáticamente.';
        else statusEl.innerHTML = `✅ Conectado: <b>${st.inputs.map(esc).join(', ')}</b>`;
      });
      midiBtn.addEventListener('click', () => midi.init());
      d.querySelector('[data-act="export"]').addEventListener('click', () => {
        const date = new Date().toISOString().slice(0, 10);
        download(`solon-${u.name.replace(/[^\p{L}\p{N}]+/gu, '_')}-${date}.json`, db.exportPayload(u));
        toast('⬇ Archivo de progreso descargado');
      });
      d.querySelector('[data-act="code"]').addEventListener('click', async () => {
        const code = db.exportCode(u);
        try {
          await navigator.clipboard.writeText(code);
          toast('📋 Código copiado. Pégalo en «Importar» en el otro dispositivo.');
        } catch {
          d.close();
          modal({ title: 'Tu código de progreso', body: `<textarea class="code" readonly rows="6">${esc(code)}</textarea>`, onMount: (m) => m.querySelector('textarea').select() });
        }
      });
      d.querySelector('[data-act="import"]').addEventListener('click', () => {
        d.close();
        importDialog();
      });
      d.querySelector('[data-act="reset"]').addEventListener('click', async () => {
        d.close();
        const v = await modal({
          title: '¿Reiniciar el progreso?',
          body: `<p>Se borrarán las estrellas, la XP y los logros de <b>${esc(u.name)}</b>. No se puede deshacer.</p>`,
          buttons: [{ label: 'Cancelar', value: 'no', cls: 'primary', autofocus: true }, { label: 'Reiniciar', value: 'yes', cls: 'danger' }],
        });
        if (v === 'yes') {
          db.resetProgress(u.id);
          go(mapScreen);
          toast('Progreso reiniciado');
        }
      });
      d.querySelector('[data-act="delete"]').addEventListener('click', async () => {
        d.close();
        const v = await modal({
          title: '¿Eliminar jugador?',
          body: `<p>Se eliminará <b>${esc(u.name)}</b> y todo su progreso de este dispositivo. Exporta antes si quieres conservarlo.</p>`,
          buttons: [{ label: 'Cancelar', value: 'no', cls: 'primary', autofocus: true }, { label: 'Eliminar', value: 'yes', cls: 'danger' }],
        });
        if (v === 'yes') {
          db.deleteUser(u.id);
          go(usersScreen);
        }
      });
    },
  }).then(() => {
    offStatus?.();
    if (document.querySelector('.map-screen')) go(mapScreen);
  });
}

async function importDialog() {
  let parsed = null;
  const v = await modal({
    title: '⇪ Importar progreso',
    body: `
      <p class="muted">Elige el archivo <code>.json</code> exportado o pega el código copiado en el otro dispositivo.</p>
      <label class="file-btn btn ghost">📁 Elegir archivo<input type="file" accept=".json,application/json" hidden></label>
      <label class="field">o pega el código
        <textarea name="code" rows="4" placeholder="SL1:…"></textarea>
      </label>
      <p class="error" role="alert"></p>`,
    buttons: [
      { label: 'Cancelar', value: 'cancel', cls: 'ghost' },
      { label: 'Importar', value: 'ok', cls: 'primary' },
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
        d.querySelector('.error').textContent = err.message;
        return false;
      }
    },
  });
  if (v !== 'ok' || !parsed) return;

  let mode = 'replace';
  const existing = db.getUser(parsed.id);
  if (existing) {
    mode = await modal({
      title: 'Este jugador ya existe',
      body: `<p><b>${esc(existing.avatar)} ${esc(existing.name)}</b> ya está en este dispositivo. ¿Qué quieres hacer?</p>
        <ul class="muted"><li><b>Combinar</b>: conserva lo mejor de ambos.</li><li><b>Reemplazar</b>: usa solo los datos importados.</li><li><b>Copia</b>: crea un jugador nuevo.</li></ul>`,
      buttons: [
        { label: 'Copia', value: 'copy', cls: 'ghost' },
        { label: 'Reemplazar', value: 'replace', cls: 'ghost' },
        { label: 'Combinar', value: 'merge', cls: 'primary', autofocus: true },
      ],
    });
    if (!mode) return;
  }
  const u = db.importUser(parsed, mode);
  db.setCurrent(u.id);
  go(mapScreen);
  toast(`✅ Progreso de ${esc(u.name)} importado`);
}

/* ================= Arranque ================= */

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

go(user() ? mapScreen : usersScreen);
