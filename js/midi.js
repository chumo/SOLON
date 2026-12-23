const noteListeners = new Set();
const statusListeners = new Set();
let access = null;
let pending = null;

export const status = {
  supported: typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator,
  enabled: false,
  inputs: [],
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
  const [st, note, vel] = e.data;
  if ((st & 0xf0) === 0x90 && vel > 0) noteListeners.forEach((fn) => fn(note, vel));
}

function refresh() {
  status.inputs = [];
  access.inputs.forEach((input) => {
    input.onmidimessage = handle;
    if (input.state === 'connected') status.inputs.push(input.name || 'Teclado MIDI');
  });
  emit();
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
  if (pending) return pending;
  pending = navigator
    .requestMIDIAccess({ sysex: false })
    .then((a) => {
      access = a;
      status.enabled = true;
      status.error = null;
      access.onstatechange = refresh;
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
