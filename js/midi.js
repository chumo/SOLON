const noteListeners = new Set();
const statusListeners = new Set();
let access = null;
let pending = null;
const ports = new Map();

export const status = {
  supported: typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator,
  enabled: false,
  inputs: [],
  openFailed: false,
  error: null,
};

const emit = () => statusListeners.forEach((fn) => fn(status));

export function onNote(fn) {
  noteListeners.add(fn);
  return () => noteListeners.delete(fn);
}

export function onStatus(fn) {
  statusListeners.add(fn);
  fn(status);
  return () => statusListeners.delete(fn);
}

function handle(e) {
  const data = e.data;
  if (!data || (data[0] & 0xf0) !== 0x90) return;
  const note = Number(data[1]);
  const vel = Number(data[2]);
  if (Number.isInteger(note) && note >= 0 && note <= 127 && vel > 0) {
    noteListeners.forEach((fn) => fn(note, vel));
  }
}

function reportPorts() {
  const entries = [...ports.values()];
  status.inputs = entries.filter((entry) => entry.ready).map((entry) => entry.input.name || 'MIDI');
  status.openFailed = entries.some((entry) => entry.failed);
  emit();
}

function refresh(retry = false) {
  const connected = new Set();
  access.inputs.forEach((input) => {
    if (input.state !== 'disconnected') connected.add(input);
  });
  for (const [input, entry] of ports) {
    if (!connected.has(input) || (retry && entry.failed)) {
      entry.detach();
      ports.delete(input);
    }
  }
  for (const input of connected) {
    if (ports.has(input)) continue;
    const entry = { input, ready: false, failed: false };
    ports.set(input, entry);
    if (typeof input.addEventListener === 'function') {
      entry.detach = () => input.removeEventListener('midimessage', handle);
      input.addEventListener('midimessage', handle);
    } else {
      entry.detach = () => { input.onmidimessage = null; };
      input.onmidimessage = handle;
    }
    Promise.resolve().then(() => input.open?.()).then(() => {
      entry.ready = true;
    }, () => {
      entry.failed = true;
    }).then(() => {
      if (ports.get(input) === entry) reportPorts();
    });
  }
  reportPorts();
}

// La entrada directa a una partida no interrumpe al jugador para pedir permiso.
export async function restoreAccess() {
  if (!status.supported || pending) return;
  try {
    const permission = await navigator.permissions.query({ name: 'midi', sysex: false });
    if (permission.state === 'granted') return init();
  } catch {
    // Los navegadores sin consulta de permisos MIDI permiten activarlo desde Ajustes.
  }
}

export function init() {
  if (!status.supported) return Promise.resolve(status);
  if (access) {
    refresh(true);
    return Promise.resolve(status);
  }
  if (pending) return pending;
  pending = navigator
    .requestMIDIAccess({ sysex: false })
    .then((a) => {
      access = a;
      status.enabled = true;
      status.error = null;
      access.onstatechange = () => refresh();
      refresh();
      return status;
    })
    .catch((err) => {
      status.error = err?.message || 'Permiso denegado';
      pending = null;
      emit();
      return status;
    });
  return pending;
}
