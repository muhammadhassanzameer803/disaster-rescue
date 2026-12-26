import { api, html, passwordToggles, render } from './ui.js';
import { showPublicInfo } from './public-info.js';

const form = document.getElementById('form');
const error = document.getElementById('error');
const button = document.getElementById('submit');

async function signIn(credentials) {
  error.hidden = true;
  button.disabled = true;
  try {
    await api('/login', 'POST', credentials);
    location.replace('/dashboard.html');
  } catch (problem) {
    error.textContent = problem.message;
    error.hidden = false;
    button.disabled = false;
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  signIn({ identifier: form.identifier.value.trim(), password: form.password.value, remember: form.remember.checked });
});
passwordToggles();

showPublicInfo().then(({ demoAccounts, signedIn }) => {
  if (signedIn) { location.replace('/dashboard.html'); return; }
  if (!demoAccounts.length) return;
  const grid = document.getElementById('demo-grid');
  render(grid, demoAccounts.map((account, i) => html`<button type="button" class="btn" data-demo="${i}">${account.role}</button>`));
  grid.addEventListener('click', (event) => {
    const account = demoAccounts[event.target.closest('[data-demo]')?.dataset.demo];
    if (account) signIn({ identifier: account.email, password: account.password });
  });
  document.getElementById('demo').hidden = false;
}).catch(() => { /* the form still works without the figures */ });
