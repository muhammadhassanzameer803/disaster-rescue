import { api, html, icon, passwordToggles, render } from './ui.js';
import { showPublicInfo } from './public-info.js';

const form = document.getElementById('form');
const error = document.getElementById('error');
const button = document.getElementById('submit');

function showRoleFields() {
  const role = form.elements.role.value;
  form.querySelectorAll('[data-for]').forEach((field) => {
    const active = field.dataset.for === role;
    field.hidden = !active;
    // Disabled inputs are neither validated nor submitted.
    field.querySelector('input').disabled = !active;
  });
  document.getElementById('approval').hidden = role === 'Citizen';
}

form.addEventListener('change', (event) => { if (event.target.name === 'role') showRoleFields(); });
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  error.hidden = true;
  button.disabled = true;
  try {
    const result = await api('/register', 'POST', Object.fromEntries(new FormData(form)));
    render(document.getElementById('main'), html`<div class="auth-form">
      <h2>${result.status === 'Pending' ? 'Waiting for approval' : 'Your account is ready'}</h2>
      <div><p>Your Member ID. Write it down, you can sign in with it instead of your email.</p>
        <strong class="member-id">${result.loginId}</strong></div>
      ${result.status === 'Pending' && html`<p class="notice">${icon('hourglass-split')}<span>An administrator will check your details. You can sign in once they approve the account.</span></p>`}
      <a class="btn primary block" href="/login.html">Go to sign in</a></div>`);
  } catch (problem) {
    error.textContent = problem.message;
    error.hidden = false;
    error.scrollIntoView({ block: 'center' });
    button.disabled = false;
  }
});

showRoleFields();
passwordToggles();
showPublicInfo().catch(() => {});
