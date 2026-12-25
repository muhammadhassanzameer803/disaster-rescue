// Shared helpers: safe HTML, API calls, toasts, dialogs and forms.

class SafeHtml { constructor(value) { this.value = value; } }

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const toHtml = (value) => {
  if (value instanceof SafeHtml) return value.value;
  if (Array.isArray(value)) return value.map(toHtml).join('');
  if (value === null || value === undefined || value === false) return '';
  return String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]);
};

/** Tagged template that escapes every value, so user text can never become markup. */
export const html = (strings, ...values) =>
  new SafeHtml(strings.reduce((out, part, i) => out + toHtml(values[i - 1]) + part));

export function render(element, content) {
  element.innerHTML = toHtml(content);
  // The page's security policy forbids style="" attributes, so widths are set here.
  element.querySelectorAll('[data-width]').forEach((el) => { el.style.width = `${el.dataset.width}%`; });
}

export const icon = (name) => html`<i class="bi bi-${name}" aria-hidden="true"></i>`;

export async function api(path, method = 'GET', body) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new Error('Cannot reach the server. Check your connection and try again.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || 'Something went wrong. Please try again.');
    error.status = response.status;
    throw error;
  }
  return data;
}

let toasts;
export function toast(message, bad = false) {
  if (!toasts) {
    toasts = document.createElement('div');
    toasts.className = 'toasts';
    toasts.setAttribute('role', 'status');
    // A popover sits in the top layer, so toasts also show above an open dialog.
    toasts.popover = 'manual';
    document.body.append(toasts);
  }
  const element = document.createElement('div');
  element.className = `toast${bad ? ' bad' : ''}`;
  render(element, html`${icon(bad ? 'x-circle-fill' : 'check-circle-fill')}<span>${message}</span>`);
  toasts.append(element);
  if (toasts.matches(':popover-open')) toasts.hidePopover?.();
  toasts.showPopover?.();
  setTimeout(() => element.remove(), 5000);
}

const field = (f) => {
  const id = `f-${f.name}`;
  const common = html`id="${id}" name="${f.name}" class="input" ${f.optional ? '' : 'required'}`;
  let control;
  if (f.options) {
    control = html`<select ${common}>${f.options.map((option) => {
      const [value, label] = Array.isArray(option) ? option : [option, option];
      return html`<option value="${value}" ${String(value) === String(f.value ?? '') ? 'selected' : ''}>${label}</option>`;
    })}</select>`;
  } else if (f.type === 'textarea') {
    control = html`<textarea ${common} maxlength="${f.max || 2000}" placeholder="${f.placeholder}">${f.value}</textarea>`;
  } else {
    control = html`<input ${common} type="${f.type || 'text'}" value="${f.value}" placeholder="${f.placeholder}"
      ${f.max && f.type !== 'number' ? html`maxlength="${f.max}"` : ''} ${f.min !== undefined ? html`min="${f.min}"` : ''}
      ${f.minlength ? html`minlength="${f.minlength}"` : ''} ${f.accept ? html`accept="${f.accept}"` : ''}
      autocomplete="${f.autocomplete || 'off'}">`;
  }
  return html`<div class="field ${f.half ? 'half' : ''}">
    <label for="${id}">${f.label}${f.optional ? html` <span class="muted">(optional)</span>` : ''}</label>
    ${control}${f.hint && html`<p class="hint">${f.hint}</p>`}${f.after}</div>`;
};

/**
 * Opens a modal. With `fields` or `onSubmit` it is a form: the dialog closes when
 * onSubmit resolves and shows the error when it rejects.
 */
export function dialog({ title, body, fields, submit, onSubmit, footer, danger }) {
  const element = document.createElement('dialog');
  element.setAttribute('aria-labelledby', 'dlg-title');
  const inside = html`
    <div class="dlg-head"><h2 id="dlg-title">${title}</h2>
      <button type="button" class="icon-btn" data-close aria-label="Close">${icon('x-lg')}</button></div>
    <div class="dlg-body">
      <div class="notice bad" role="alert" hidden></div>
      ${body}${fields && html`<div class="fields">${fields.map(field)}</div>`}
    </div>
    ${(onSubmit || footer) && html`<div class="dlg-foot">${footer}${onSubmit && html`
      <button type="button" class="btn" data-close>Cancel</button>
      <button class="btn ${danger ? 'danger' : 'primary'}">${submit}</button>`}</div>`}`;
  render(element, onSubmit ? html`<form>${inside}</form>` : inside);
  document.body.append(element);
  element.addEventListener('close', () => element.remove());
  element.addEventListener('click', (event) => {
    if (event.target.closest('[data-close]')) element.close();
  });
  if (onSubmit) {
    element.querySelector('form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = element.querySelector('.dlg-foot .btn:last-child');
      const notice = element.querySelector('.notice.bad');
      notice.hidden = true;
      button.disabled = true;
      try {
        await onSubmit(Object.fromEntries(new FormData(event.target)));
        element.close();
      } catch (error) {
        notice.textContent = error.message;
        notice.hidden = false;
        notice.scrollIntoView({ block: 'nearest' });
      } finally {
        button.disabled = false;
      }
    });
  }
  element.showModal();
  return element;
}

export function timeAgo(value) {
  if (!value) return '';
  const minutes = Math.max(0, Math.round((Date.now() - new Date(value)) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h ago`;
  if (minutes < 10080) return `${Math.floor(minutes / 1440)} d ago`;
  return new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
export const fullTime = (value) => (value ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');
export const number = (value) => Number(value || 0).toLocaleString('en');

/** Shrinks a photo in the browser. Re-encoding also strips GPS and other metadata. */
export async function shrinkPhoto(file) {
  let bitmap;
  try { bitmap = await createImageBitmap(file); } catch { throw new Error('That file is not a photo this browser can read.'); }
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

/** Show/hide buttons next to password inputs. */
export function passwordToggles(root = document) {
  root.querySelectorAll('[data-toggle-password]').forEach((button) => button.addEventListener('click', () => {
    const input = document.getElementById(button.dataset.togglePassword);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    render(button, icon(show ? 'eye-slash' : 'eye'));
  }));
}
