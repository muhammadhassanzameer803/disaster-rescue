// Live figures beside the sign-in and sign-up forms.
import { api, html, number, render } from './ui.js';

export async function showPublicInfo() {
  const info = await api('/public');
  const stats = document.getElementById('stats');
  render(stats, html`
    <div><dt>Active disasters</dt><dd>${number(info.stats.activeDisasters)}</dd></div>
    <div><dt>Open relief camps</dt><dd>${number(info.stats.openCamps)}</dd></div>
    <div><dt>People sheltered</dt><dd>${number(info.stats.peopleSheltered)}</dd></div>`);
  stats.hidden = false;
  return info;
}
