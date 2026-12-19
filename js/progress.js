import { LEVELS, WORLDS } from './levels.js';
import { save } from './storage.js';

const T = (es, en) => ({ es, en });

export const RANKS = [
  { min: 0, name: T('Novato', 'Rookie'), icon: '🥚' },
  { min: 200, name: T('Aprendiz', 'Apprentice'), icon: '🐣' },
  { min: 600, name: T('Lector', 'Reader'), icon: '📖' },
  { min: 1500, name: T('Músico', 'Musician'), icon: '🎵' },
  { min: 3000, name: T('Intérprete', 'Performer'), icon: '🎹' },
  { min: 6000, name: T('Virtuoso', 'Virtuoso'), icon: '🎼' },
  { min: 10000, name: T('Maestro', 'Maestro'), icon: '🎩' },
  { min: 20000, name: T('Leyenda', 'Legend'), icon: '🌟' },
];

export function rankFor(xp) {
  let i = RANKS.length - 1;
  while (i > 0 && xp < RANKS[i].min) i--;
  return { ...RANKS[i], index: i, next: RANKS[i + 1] || null };
}

const worldDone = (u, w) => LEVELS.filter((l) => l.world === w).every((l) => (u.levels[l.id]?.stars || 0) > 0);

export const ACHIEVEMENTS = [
  { id: 'first', icon: '🎉', name: T('Primera victoria', 'First win'), desc: T('Supera tu primer nivel.', 'Clear your first level.'), test: (u) => Object.values(u.levels).some((l) => l.stars > 0) },
  { id: 'perfect', icon: '💎', name: T('Perfección', 'Perfection'), desc: T('Consigue 3 estrellas en un nivel.', 'Get 3 stars on a level.'), test: (u) => Object.values(u.levels).some((l) => l.stars === 3) },
  { id: 'streak10', icon: '🔥', name: T('En racha', 'On fire'), desc: T('Acierta 10 seguidas.', 'Get 10 right in a row.'), test: (u) => u.stats.bestStreak >= 10 },
  { id: 'streak25', icon: '☄️', name: T('Imparable', 'Unstoppable'), desc: T('Acierta 25 seguidas.', 'Get 25 right in a row.'), test: (u) => u.stats.bestStreak >= 25 },
  { id: 'fast', icon: '⚡', name: T('Relámpago', 'Lightning'), desc: T('Responde en menos de 1 segundo.', 'Answer in under 1 second.'), test: (u, r) => r?.fastest < 1000 },
  { id: 'midi', icon: '🎹', name: T('Conectado', 'Plugged in'), desc: T('Responde con un teclado MIDI.', 'Answer with a MIDI keyboard.'), test: (u) => u.stats.midiUsed },
  { id: 'daily3', icon: '📅', name: T('Constancia', 'Consistency'), desc: T('Juega 3 días seguidos.', 'Play 3 days in a row.'), test: (u) => u.daily.streak >= 3 },
  { id: 'daily7', icon: '🗓️', name: T('Disciplina', 'Discipline'), desc: T('Juega 7 días seguidos.', 'Play 7 days in a row.'), test: (u) => u.daily.streak >= 7 },
  { id: 'notes500', icon: '🎯', name: T('Lector incansable', 'Tireless reader'), desc: T('Acierta 500 imágenes en total.', 'Get 500 images right in total.'), test: (u) => u.stats.correct >= 500 },
  ...WORLDS.map((w) => ({ id: `world${w.id}`, icon: w.emoji, name: w.name, desc: T(`Completa el mundo ${w.id}.`, `Complete world ${w.id}.`), test: (u) => worldDone(u, w.id) })),
  { id: 'allstars', icon: '👑', name: T('Coronado', 'Crowned'), desc: T('Consigue 3 estrellas en todos los niveles.', 'Get 3 stars on every level.'), test: (u) => LEVELS.every((l) => u.levels[l.id]?.stars === 3) },
];

export const starsOf = (u, id) => u.levels[id]?.stars || 0;
export const totalStars = (u) => LEVELS.reduce((s, l) => s + starsOf(u, l.id), 0);

export function isUnlocked(u, index) {
  return index === 0 || starsOf(u, LEVELS[index - 1].id) > 0;
}

/** Índice del primer nivel desbloqueado y no superado (o el último). */
export function currentIndex(u) {
  for (let i = 0; i < LEVELS.length; i++) {
    if (!isUnlocked(u, i)) return i - 1;
    if (starsOf(u, LEVELS[i].id) === 0) return i;
  }
  return LEVELS.length - 1;
}

const dayStr = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function touchDaily(u) {
  const today = dayStr(new Date());
  if (u.daily.last === today) return;
  const y = new Date();
  y.setDate(y.getDate() - 1);
  u.daily.streak = u.daily.last === dayStr(y) ? u.daily.streak + 1 : 1;
  u.daily.last = today;
}

/** Live streak: 0 si el último día jugado no es hoy ni ayer. */
export function dailyStreak(u) {
  if (!u.daily.last) return 0;
  const y = new Date();
  y.setDate(y.getDate() - 1);
  return u.daily.last === dayStr(new Date()) || u.daily.last === dayStr(y) ? u.daily.streak : 0;
}

export function applyResult(u, level, r) {
  const prev = u.levels[level.id] || { stars: 0, best: 0, plays: 0 };
  const firstClear = r.stars > 0 && prev.stars === 0;
  const rankBefore = rankFor(u.xp).index;
  let xp = Math.round(r.score / (r.completed ? 10 : 20));
  if (firstClear) xp += level.boss ? 150 : 50;
  if (r.stars === 3 && prev.stars < 3) xp += 30;

  u.levels[level.id] = {
    stars: Math.max(prev.stars, r.stars),
    best: Math.max(prev.best, r.score),
    plays: (prev.plays || 0) + 1,
  };
  u.xp += xp;
  u.stats.correct += r.correct;
  u.stats.wrong += r.wrong;
  u.stats.played += 1;
  u.stats.bestStreak = Math.max(u.stats.bestStreak, r.bestStreak);
  if (r.usedMidi) u.stats.midiUsed = true;
  touchDaily(u);

  const unlocked = [];
  for (const a of ACHIEVEMENTS) {
    if (!u.achievements[a.id] && a.test(u, r)) {
      u.achievements[a.id] = Date.now();
      unlocked.push(a);
    }
  }
  save();
  const rank = rankFor(u.xp);
  return { xp, firstClear, newRecord: r.score > prev.best && prev.plays > 0, achievements: unlocked, rankUp: rank.index > rankBefore ? rank : null };
}
