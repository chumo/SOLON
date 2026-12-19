let uid = 0;

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const lightDismissSupported = typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype;

/**
 * Diálogo modal nativo. Devuelve una promesa con el `value` del botón pulsado ('' si se descarta).
 * `beforeClose(value, dialog)` puede devolver false para mantenerlo abierto.
 */
export function modal({ title, body = '', buttons = [{ label: 'Aceptar', value: 'ok', cls: 'primary' }], onMount, beforeClose, dismissible = true, cls = '' }) {
  return new Promise((resolve) => {
    const id = `dlg-${++uid}`;
    const d = document.createElement('dialog');
    d.className = `sheet ${cls}`;
    d.setAttribute('aria-labelledby', id);
    if (dismissible) d.setAttribute('closedby', 'any');
    d.innerHTML = `
      <h1 id="${id}">${title}</h1>
      <div class="dlg-body">${body}</div>
      <form method="dialog" class="dlg-actions">
        ${buttons.map((b) => `<button class="btn ${b.cls || ''}" value="${b.value}" ${b.autofocus ? 'autofocus' : ''}>${b.label}</button>`).join('')}
      </form>`;
    document.body.append(d);

    d.querySelector('form').addEventListener('submit', (e) => {
      if (beforeClose && beforeClose(e.submitter?.value ?? '', d) === false) e.preventDefault();
    });
    if (!dismissible) d.addEventListener('cancel', (e) => e.preventDefault());
    d.addEventListener('close', () => {
      const v = d.returnValue;
      d.returnValue = '';
      d.remove();
      resolve(v);
    });

    if (dismissible && !lightDismissSupported) {
      const outside = (e) => {
        const r = d.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      d.addEventListener('pointerdown', (e) => (pressedOutside = outside(e)));
      d.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e)) d.close('');
      });
    }

    onMount?.(d);
    d.showModal();
  });
}

export function toast(html, ms = 2600) {
  let host = document.querySelector('.toasts');
  if (!host) {
    host = document.createElement('div');
    host.className = 'toasts';
    host.setAttribute('role', 'status');
    host.setAttribute('aria-live', 'polite');
    document.body.append(host);
  }
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = html;
  host.append(t);
  setTimeout(() => {
    t.classList.add('out');
    setTimeout(() => t.remove(), 300);
  }, ms);
}

export function download(filename, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
