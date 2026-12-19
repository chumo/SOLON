import { step } from './music.js';

// Unidades: 1 espacio del pentagrama = 10
const SP = 10;
const HALF = SP / 2;
const W = 210;
const X1 = W - 10;
const NOTE_X = 130;
const TOP_STEP = { treble: 38, bass: 26 }; // Fa5 y La3: línea superior de cada clave

// Claves (dominio público, Wikimedia Commons: GClef.svg / FClef.svg)
const G_PATH = 'm12.049 3.5296c0.305 3.1263-2.019 5.6563-4.0772 7.7014-0.9349 0.897-0.155 0.148-0.6437 0.594-0.1022-0.479-0.2986-1.731-0.2802-2.11 0.1304-2.6939 2.3198-6.5875 4.2381-8.0236 0.309 0.5767 0.563 0.6231 0.763 1.8382zm0.651 16.142c-1.232-0.906-2.85-1.144-4.3336-0.885-0.1913-1.255-0.3827-2.51-0.574-3.764 2.3506-2.329 4.9066-5.0322 5.0406-8.5394 0.059-2.232-0.276-4.6714-1.678-6.4836-1.7004 0.12823-2.8995 2.156-3.8019 3.4165-1.4889 2.6705-1.1414 5.9169-0.57 8.7965-0.8094 0.952-1.9296 1.743-2.7274 2.734-2.3561 2.308-4.4085 5.43-4.0046 8.878 0.18332 3.334 2.5894 6.434 5.8702 7.227 1.2457 0.315 2.5639 0.346 3.8241 0.099 0.2199 2.25 1.0266 4.629 0.0925 6.813-0.7007 1.598-2.7875 3.004-4.3325 2.192-0.5994-0.316-0.1137-0.051-0.478-0.252 1.0698-0.257 1.9996-1.036 2.26-1.565 0.8378-1.464-0.3998-3.639-2.1554-3.358-2.262 0.046-3.1904 3.14-1.7356 4.685 1.3468 1.52 3.833 1.312 5.4301 0.318 1.8125-1.18 2.0395-3.544 1.8325-5.562-0.07-0.678-0.403-2.67-0.444-3.387 0.697-0.249 0.209-0.059 1.193-0.449 2.66-1.053 4.357-4.259 3.594-7.122-0.318-1.469-1.044-2.914-2.302-3.792zm0.561 5.757c0.214 1.991-1.053 4.321-3.079 4.96-0.136-0.795-0.172-1.011-0.2626-1.475-0.4822-2.46-0.744-4.987-1.116-7.481 1.6246-0.168 3.4576 0.543 4.0226 2.184 0.244 0.577 0.343 1.197 0.435 1.812zm-5.1486 5.196c-2.5441 0.141-4.9995-1.595-5.6343-4.081-0.749-2.153-0.5283-4.63 0.8207-6.504 1.1151-1.702 2.6065-3.105 4.0286-4.543 0.183 1.127 0.366 2.254 0.549 3.382-2.9906 0.782-5.0046 4.725-3.215 7.451 0.5324 0.764 1.9765 2.223 2.7655 1.634-1.102-0.683-2.0033-1.859-1.8095-3.227-0.0821-1.282 1.3699-2.911 2.6513-3.198 0.4384 2.869 0.9413 6.073 1.3797 8.943-0.5054 0.1-1.0211 0.143-1.536 0.143z';
const F_PATHS = [
  'M 248.25999,536.80200 C 248.26766,537.17138 248.11044,537.54065 247.82878,537.78185 C 247.46853,538.11076 246.91933,538.17813 246.47048,538.01071 C 246.02563,537.83894 245.69678,537.39883 245.67145,536.92060 C 245.63767,536.54689 245.75685,536.15479 246.02747,535.88867 C 246.28257,535.61680 246.66244,535.48397 247.03147,535.50645 C 247.41131,535.51452 247.77805,535.70601 248.00489,536.01019 C 248.17962,536.23452 248.26238,536.51954 248.25999,536.80200 z',
  'M 248.25999,542.64502 C 248.26772,543.01469 248.11076,543.38446 247.82878,543.62585 C 247.46853,543.95476 246.91933,544.02213 246.47048,543.85472 C 246.02537,543.68288 245.69655,543.24237 245.67145,542.76389 C 245.63651,542.38990 245.76354,542.00308 246.02700,541.73300 C 246.27663,541.45454 246.66060,541.32790 247.02845,541.34950 C 247.51230,541.36282 247.95159,541.69251 248.15162,542.12465 C 248.22565,542.28740 248.26043,542.46657 248.25999,542.64502 z',
  'M 243.97900,540.86798 C 244.02398,543.69258 242.76360,546.43815 240.76469,548.40449 C 238.27527,550.89277 235.01791,552.47534 231.69762,553.53261 C 231.25590,553.77182 230.58970,553.45643 231.28550,553.13144 C 232.62346,552.52289 234.01319,552.00050 235.24564,551.18080 C 237.96799,549.49750 240.26523,546.84674 240.82279,543.61854 C 241.14771,541.65352 241.05724,539.60795 240.56484,537.67852 C 240.20352,536.25993 239.22033,534.79550 237.66352,534.58587 C 236.25068,534.36961 234.74885,534.85905 233.74057,535.88093 C 233.47541,536.14967 232.95916,536.89403 233.04435,537.74747 C 233.64637,537.27468 233.60528,537.32732 234.09900,537.10717 C 235.23573,536.60031 236.74349,537.32105 237.02700,538.57272 C 237.32909,539.72295 237.09551,541.18638 235.96036,541.79960 C 234.77512,542.44413 233.02612,542.17738 232.36450,540.90866 C 231.26916,538.95418 231.87147,536.28193 233.64202,534.92571 C 235.44514,533.42924 238.07609,533.37089 240.19963,534.13862 C 242.38419,534.95111 243.68629,537.21483 243.89691,539.45694 C 243.95419,539.92492 243.97896,540.39668 243.97900,540.86798 z',
];

const G_SCALE = 1.78;
const G_LINE = 25.6; // altura de la línea de Sol dentro del glifo
const F_SCALE = SP / 5.843;
const F_LINE = 539.72; // altura de la línea de Fa (entre los dos puntos)

function layout(clef) {
  if (clef === 'grand') return { height: 250, x0: 22, staves: { treble: 55, bass: 155 } };
  return { height: 150, x0: 10, staves: { [clef]: 55 } };
}

const yOf = (lay, staff, s) => lay.staves[staff] + (TOP_STEP[staff] - s) * HALF;

function gClef(x, yG) {
  return `<path class="clef" d="${G_PATH}" transform="translate(${x} ${yG - G_LINE * G_SCALE}) scale(${G_SCALE})"/>`;
}

function fClef(x, yF) {
  return `<g class="clef" transform="translate(${x} ${yF}) scale(${F_SCALE}) translate(-230.95 ${-F_LINE})">${F_PATHS.map((d) => `<path d="${d}"/>`).join('')}</g>`;
}

function brace(x, y1, y2) {
  const m = (y1 + y2) / 2;
  const h = y2 - y1;
  return `<path class="brace" d="M${x} ${y1} C${x - 9} ${y1 + h * 0.12} ${x + 1} ${m - h * 0.18} ${x - 7} ${m} C${x + 1} ${m + h * 0.18} ${x - 9} ${y2 - h * 0.12} ${x} ${y2} C${x - 6} ${y2 - h * 0.14} ${x + 4} ${m + h * 0.16} ${x - 6} ${m} C${x + 4} ${m - h * 0.16} ${x - 6} ${y1 + h * 0.14} ${x} ${y1} Z"/>`;
}

function wholeNote(cx, cy) {
  const rx = 7.4;
  const ry = 5.1;
  const outer = `M${cx - rx} ${cy} a${rx} ${ry} 0 1 0 ${2 * rx} 0 a${rx} ${ry} 0 1 0 ${-2 * rx} 0 Z`;
  const irx = 3.9;
  const iry = 2.5;
  const deg = -58;
  const th = (deg * Math.PI) / 180;
  const dx = irx * Math.cos(th);
  const dy = irx * Math.sin(th);
  const inner = `M${cx + dx} ${cy + dy} a${irx} ${iry} ${deg} 1 0 ${-2 * dx} ${-2 * dy} a${irx} ${iry} ${deg} 1 0 ${2 * dx} ${2 * dy} Z`;
  return `<path class="head" fill-rule="evenodd" d="${outer} ${inner}"/>`;
}

function sharp(x, y) {
  return `<g class="acc"><path d="M${x - 1.7} ${y - 11} V${y + 13} M${x + 1.7} ${y - 13} V${y + 11}" stroke-width="1.1"/><path d="M${x - 4.2} ${y - 2} L${x + 4.2} ${y - 5.2} M${x - 4.2} ${y + 5.2} L${x + 4.2} ${y + 2}" stroke-width="2.6"/></g>`;
}

function flat(x, y) {
  return `<g class="acc"><path d="M${x - 2.6} ${y - 16} V${y + 5.5}" stroke-width="1.2"/><path d="M${x - 2.6} ${y + 5.5} C${x + 2} ${y + 3} ${x + 5.5} ${y - 0.5} ${x + 4.2} ${y - 3} C${x + 3} ${y - 5.2} ${x - 0.5} ${y - 4} ${x - 2.6} ${y - 1.2}" stroke-width="1.9" stroke-linejoin="round"/></g>`;
}

function staffNotes(lay, staffName, notes) {
  if (!notes.length) return '';
  const top = TOP_STEP[staffName];
  const bottom = top - 8;
  const steps = notes.map(step);
  const hi = Math.max(...steps);
  const lo = Math.min(...steps);
  let out = '';
  for (let s = top + 2; s <= hi; s += 2) out += ledger(yOf(lay, staffName, s));
  for (let s = bottom - 2; s >= lo; s -= 2) out += ledger(yOf(lay, staffName, s));

  const sorted = [...notes].sort((a, b) => step(b) - step(a));
  const columns = [];
  for (const n of sorted) {
    const y = yOf(lay, staffName, step(n));
    out += wholeNote(NOTE_X, y);
    if (!n.acc) continue;
    let c = 0;
    while (columns[c]?.some((s) => Math.abs(s - step(n)) < 6)) c++;
    (columns[c] ??= []).push(step(n));
    const ax = NOTE_X - 17 - c * 11;
    out += n.acc > 0 ? sharp(ax, y) : flat(ax, y);
  }
  return out;
}

const ledger = (y) => `<line class="ledger" x1="${NOTE_X - 12}" x2="${NOTE_X + 12}" y1="${y}" y2="${y}"/>`;

/** Devuelve el SVG del pentagrama con las notas de la pregunta. */
export function renderStaff(clef, notes = [], label = 'Pentagrama') {
  const lay = layout(clef);
  let out = `<svg class="staff" viewBox="0 0 ${W} ${lay.height}" role="img" aria-label="${label}">`;
  for (const [name, y0] of Object.entries(lay.staves)) {
    for (let i = 0; i < 5; i++) {
      out += `<line class="line" x1="${lay.x0}" x2="${X1}" y1="${y0 + i * SP}" y2="${y0 + i * SP}"/>`;
    }
    out += `<line class="line" x1="${X1}" x2="${X1}" y1="${y0}" y2="${y0 + 4 * SP}"/>`;
    out += name === 'treble' ? gClef(lay.x0 + 6, y0 + 3 * SP) : fClef(lay.x0 + 5, y0 + SP);
  }
  if (clef === 'grand') {
    const { treble, bass } = lay.staves;
    out += `<line class="line" x1="${lay.x0}" x2="${lay.x0}" y1="${treble}" y2="${bass + 4 * SP}"/>`;
    out += brace(lay.x0 - 4, treble, bass + 4 * SP);
  } else {
    const y0 = Object.values(lay.staves)[0];
    out += `<line class="line" x1="${lay.x0}" x2="${lay.x0}" y1="${y0}" y2="${y0 + 4 * SP}"/>`;
  }
  out += '<g class="notes">';
  for (const name of Object.keys(lay.staves)) {
    out += staffNotes(lay, name, notes.filter((n) => n.staff === name));
  }
  out += '</g></svg>';
  return out;
}
