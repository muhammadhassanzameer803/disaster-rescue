// The signed-in app: loads the data a role may see, draws one page at a time, handles actions.
import { api, dialog, fullTime, html, icon, number, render, shrinkPhoto, timeAgo, toast } from './ui.js';

const $ = (id) => document.getElementById(id);
const LEVELS = ['Low', 'Medium', 'High', 'Critical'];
const REQUEST_TYPES = ['Rescue', 'Medical', 'Food', 'Shelter', 'Water'];
const DISASTER_TYPES = ['Flood', 'Earthquake', 'Fire', 'Cyclone', 'Landslide', 'Drought', 'Industrial Accident', 'Other'];
const TYPE_ICON = {
  Rescue: 'life-preserver', Medical: 'heart-pulse-fill', Food: 'basket-fill', Shelter: 'house-door-fill', Water: 'droplet-fill',
  Flood: 'water', Earthquake: 'activity', Fire: 'fire', Cyclone: 'tornado', Landslide: 'layers', Drought: 'sun'
};

const PAGES = {
  dashboard: ['Dashboard', 'grid-1x2-fill', ['Admin', 'Rescue Team', 'Volunteer', 'Citizen']],
  requests: ['Requests', 'life-preserver', ['Admin', 'Rescue Team', 'Volunteer', 'Citizen']],
  disasters: ['Disasters', 'exclamation-triangle-fill', ['Admin', 'Rescue Team', 'Volunteer', 'Citizen']],
  missions: ['Missions', 'crosshair2', ['Admin', 'Rescue Team']],
  teams: ['Rescue teams', 'people-fill', ['Admin', 'Rescue Team']],
  volunteers: ['Volunteers', 'heart-fill', ['Admin', 'Rescue Team', 'Volunteer']],
  camps: ['Relief camps', 'house-door-fill', ['Admin', 'Rescue Team', 'Volunteer', 'Citizen']],
  supplies: ['Supplies', 'box-seam-fill', ['Admin', 'Rescue Team', 'Volunteer']],
  reports: ['Reports', 'bar-chart-fill', ['Admin']],
  users: ['Users', 'person-badge-fill', ['Admin']]
};

let me;
let page = 'dashboard';
let search = '';
let lastDrawn = '';
const filters = {};
const data = { disasters: [], requests: [], missions: [], teams: [], volunteers: [], camps: [], supplies: [], users: [], notifications: [], reports: null };

const is = (...roles) => roles.includes(me.role);
const may = (name) => PAGES[name] && PAGES[name][2].includes(me.role);
const byId = (list, id) => data[list].find((item) => item.id === Number(id));
const isOpen = (request) => ['Pending', 'InProgress'].includes(request.status);
const urgency = (a, b) => LEVELS.indexOf(b.priority) - LEVELS.indexOf(a.priority) || new Date(a.createdAt) - new Date(b.createdAt);

// ─── Loading ─────────────────────────────────────────────────

async function load(force = false) {
  const lists = ['disasters', 'requests', 'missions', 'teams', 'volunteers', 'camps', 'supplies', 'users', 'reports'].filter(may);
  try {
    await Promise.all([...lists, 'notifications'].map(async (name) => { data[name] = await api(`/${name}`); }));
  } catch (error) {
    if (error.status === 401) return location.replace('/login.html');
    if (force || !lastDrawn) toast(error.message, true);
    if (!lastDrawn) render($('page'), empty('wifi-off', 'The data could not be loaded', 'Check your connection, then reload the page.'));
    return undefined;
  }
  // Background refreshes redraw only when something changed, so focus and scrolling stay put.
  const snapshot = JSON.stringify(data);
  if (force || snapshot !== lastDrawn) { lastDrawn = snapshot; draw(); }
  return undefined;
}

/** Runs a change on the server, then refreshes. */
async function save(path, method, body, message) {
  const result = await api(path, method, body);
  toast(message);
  await load(true);
  return result;
}

// ─── Small pieces ────────────────────────────────────────────

const TONES = {
  Pending: 'warn', InProgress: 'info', Resolved: 'good', Cancelled: '', Active: 'good', Contained: 'info', Completed: 'good',
  Available: 'good', Deployed: 'info', 'Off-Duty': '', Busy: 'warn', Suspended: 'bad', Closed: '',
  Critical: 'bad', High: 'warn', Medium: 'info', Low: ''
};
const LEVEL_ICON = { Critical: 'exclamation-octagon-fill', High: 'exclamation-triangle-fill' };
const badge = (value) => html`<span class="badge ${TONES[value]}">${LEVEL_ICON[value] && icon(LEVEL_ICON[value])}${value === 'InProgress' ? 'In progress' : value}</span>`;
// An active disaster is not good news, so it gets its own tone.
const incidentBadge = (value) => (value === 'Active' ? html`<span class="badge bad">Active</span>` : badge(value));
const kind = (type, level = '') => html`<span class="kind ${level.toLowerCase()}">${icon(TYPE_ICON[type] || 'exclamation-triangle-fill')}</span>`;
const when = (value) => html`<time datetime="${value}" title="${fullTime(value)}">${timeAgo(value)}</time>`;
const button = (label, action, id, { cls = '', symbol, title } = {}) =>
  html`<button class="btn ${cls}" data-action="${action}" data-id="${id}" ${title ? html`aria-label="${title}"` : ''}>${symbol && icon(symbol)}${label}</button>`;
const empty = (symbol, title, text, action) => html`<div class="empty">${icon(symbol)}<b>${title}</b><p>${text}</p>${action && html`<br>${action}`}</div>`;
const head = (title, text, actions) => html`<div class="head"><div><h1>${title}</h1><p>${text}</p></div><div class="actions">${actions}</div></div>`;
const phoneLink = (value) => (value ? html`<a class="nowrap" href="tel:${value.replace(/[^\d+]/g, '')}">${value}</a>` : html`<span class="muted">None</span>`);

function occupancy(camp) {
  const tone = camp.occupancyPercent >= 90 ? 'bad' : camp.occupancyPercent >= 75 ? 'warn' : '';
  const label = camp.availableSpace === 0 ? 'Full' : `${number(camp.availableSpace)} places free`;
  return { tone, label, bar: html`<div class="meter ${tone}"><span data-width="${Math.min(100, camp.occupancyPercent)}"></span></div>` };
}

function bars(rows, none) {
  if (!rows.length) return html`<p class="muted">${none}</p>`;
  const max = Math.max(...rows.map((row) => row.value));
  return html`<ul class="bars">${rows.map((row) => html`<li><span>${row.label}</span>
    <span class="track"><span data-width="${(row.value / max) * 100}"></span></span><b>${number(row.value)}</b></li>`)}</ul>`;
}
const countBy = (list, key) => Object.entries(list.reduce((sum, item) => ({ ...sum, [item[key]]: (sum[item[key]] || 0) + 1 }), {}))
  .map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);

/** Applies the search box and the page's drop-down filters. */
function filtered(name, list = data[name]) {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const active = Object.entries(filters[name] || {}).filter(([, value]) => value);
  return list.filter((item) => {
    if (!active.every(([key, value]) => item[key] === value)) return false;
    const text = Object.values(item).join(' ').toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
const filter = (name, key, all, options) => html`<select class="input" data-filter="${name}" data-key="${key}" aria-label="${all}">
  <option value="">${all}</option>${options.map((option) => html`<option value="${option}" ${filters[name]?.[key] === option ? 'selected' : ''}>${option === 'InProgress' ? 'In progress' : option}</option>`)}</select>`;

/** columns: [label, cell(item)]. On phones each row becomes a card using the labels. */
function table(name, title, columns, { list = filtered(name), controls, none = ['inbox', 'Nothing here yet', ''] } = {}) {
  const total = data[name].length;
  return html`<section class="panel">
    <div class="panel-head"><h2>${title} <span class="muted num">${list.length === total ? total : `${list.length} of ${total}`}</span></h2>${controls && html`<div class="filters">${controls}</div>`}</div>
    ${list.length ? html`<div class="table-wrap"><table><thead><tr>${columns.map(([label]) => html`<th scope="col">${label || html`<span class="sr-only">Actions</span>`}</th>`)}</tr></thead>
      <tbody>${list.map((item) => html`<tr>${columns.map(([label, cell]) => html`<td data-label="${label}"><div>${cell(item)}</div></td>`)}</tr>`)}</tbody></table></div>`
    : total ? empty('search', 'No matches', 'Try another word or clear the filters.') : empty(...none)}</section>`;
}

// ─── What a role can do with a request ───────────────────────

const canAssign = (r) => is('Admin') && r.status === 'Pending';
const canResolve = (r) => isOpen(r) && (is('Admin') || (!is('Citizen') && (!r.teamId || r.teamId === me.teamId)));
const canCancel = (r) => is('Admin', 'Citizen') && r.status === 'Pending';
const requestActions = (r, cls = 'sm') => html`
  ${canCancel(r) && button('Cancel request', 'cancel-request', r.id, { cls: `${cls} danger` })}
  ${canResolve(r) && button('Close case', 'resolve', r.id, { cls: `${cls} ${canAssign(r) ? '' : 'primary'}` })}
  ${canAssign(r) && button('Assign team', 'assign', r.id, { cls: `${cls} primary` })}`;

const requestItem = (r) => html`<div class="item">${kind(r.requestType, r.priority)}
  <div class="grow"><b>${r.requestType} at ${r.location}</b>
    <p>${is('Citizen') ? '' : `${r.citizenName}, `}${when(r.createdAt)}${r.teamName && html`, ${r.teamName} assigned`}</p></div>
  ${badge(r.priority)}${badge(r.status)}
  ${button('View', 'view-request', r.id, { cls: 'sm', title: `View request ${r.id}` })}</div>`;

// ─── Pages ───────────────────────────────────────────────────

const views = {
  dashboard() {
    const active = data.disasters.filter((d) => d.status === 'Active');
    const worst = [...active].sort((a, b) => LEVELS.indexOf(b.severity) - LEVELS.indexOf(a.severity) || b.affectedPeople - a.affectedPeople)[0];
    const alert = worst && html`<div class="alert">${icon('broadcast')}<div><b>${worst.title}</b>
      <p>${worst.severity} ${worst.type.toLowerCase()} in ${worst.location}, about ${number(worst.affectedPeople)} people affected</p></div>
      ${button('Details', 'view-disaster', worst.id)}</div>`;
    const camps = data.camps.filter((c) => c.status === 'Active');
    const free = camps.reduce((sum, c) => sum + c.availableSpace, 0);
    const campPanel = (list) => html`<section class="panel"><div class="panel-head"><h2>Relief camps</h2><a class="btn sm" href="#camps">All camps</a></div>
      <div class="panel-body meters">${list.length ? list.slice(0, 5).map((c) => {
        const o = occupancy(c);
        return html`<div><div class="meter-row"><b>${c.name}</b><span class="muted nowrap">${o.label}</span></div>${o.bar}${is('Citizen') && html`<p class="small muted">${c.location}</p>`}</div>`;
      }) : html`<p class="muted">No camps are open.</p>`}</div></section>`;

    if (is('Citizen')) {
      const mine = [...data.requests].sort((a, b) => isOpen(b) - isOpen(a));
      return html`<div class="help"><div><h1>Do you need help, ${me.fullname.split(' ')[0]}?</h1>
          <p>Send a request and the rescue administrators see it straight away. If a life is in danger right now, call <a href="tel:1122">Rescue 1122</a> first.</p></div>
          ${button('Request help', 'new-request', '', { cls: 'primary', symbol: 'life-preserver' })}</div>
        ${alert}
        <div class="grid two"><section class="panel"><div class="panel-head"><h2>My requests</h2></div>
          ${mine.length ? mine.slice(0, 6).map(requestItem) : empty('chat-square-heart', 'No requests yet', 'When you ask for help, you can follow it here.')}</section>
          ${campPanel([...camps].sort((a, b) => b.availableSpace - a.availableSpace))}</div>`;
    }

    const open = data.requests.filter(isOpen).sort((a, b) => (a.status === 'InProgress') - (b.status === 'InProgress') || urgency(a, b));
    const waiting = open.filter((r) => r.status === 'Pending');
    const availableTeams = data.teams.filter((t) => t.status === 'Available').length;
    const availableVolunteers = data.volunteers.filter((x) => x.availability === 'Available').length;
    const kpi = (label, value, note) => html`<div class="kpi"><dt>${label}</dt><dd>${number(value)}</dd><p>${note}</p></div>`;
    const myMission = is('Rescue Team') && data.missions.find((m) => m.status === 'Active' && m.teamId === me.teamId);
    return html`${head(`Hello, ${me.fullname.split(' ')[0]}`, me.teamName || 'Here is what needs attention.', html`
        ${is('Admin', 'Rescue Team') && button('Report disaster', 'new-disaster', '', { symbol: 'exclamation-triangle' })}
        ${button('Log request', 'new-request', '', { cls: 'primary', symbol: 'plus-lg' })}`)}
      ${myMission ? html`<div class="alert">${icon('crosshair2')}<div><b>Your team's mission: ${myMission.name}</b><p>${myMission.location}, for ${myMission.citizenName}</p></div>${button('Open request', 'view-request', myMission.requestId)}</div>` : alert}
      <dl class="panel kpis">
        ${kpi('Requests waiting', waiting.length, `${open.length - waiting.length} in progress`)}
        ${kpi('Active disasters', active.length, `${active.filter((d) => d.severity === 'Critical').length} critical`)}
        ${is('Volunteer') ? kpi('Volunteers available', availableVolunteers, `of ${data.volunteers.length} registered`) : kpi('Teams available', availableTeams, `of ${data.teams.length} teams`)}
        ${kpi('Shelter places free', free, `in ${camps.length} open camps`)}
      </dl>
      <div class="grid two">
        <section class="panel"><div class="panel-head"><h2>Most urgent requests</h2><a class="btn sm" href="#requests">All requests</a></div>
          ${open.length ? open.slice(0, 6).map(requestItem) : empty('check2-circle', 'Nobody is waiting', 'New requests appear here, most urgent first.')}</section>
        ${campPanel(camps)}
        ${!is('Volunteer') && html`<section class="panel"><div class="panel-head"><h2>Rescue teams</h2><a class="btn sm" href="#teams">All teams</a></div>
          ${data.teams.length ? data.teams.slice(0, 6).map((t) => html`<div class="item"><div class="grow"><b>${t.name}</b><p>${t.missionName || t.specialization}</p></div>${badge(t.status)}</div>`) : empty('people', 'No teams yet', 'Add a team to start assigning missions.')}</section>`}
        <section class="panel"><div class="panel-head"><h2>Open incidents by type</h2></div>
          <div class="panel-body">${bars(countBy(data.disasters.filter((d) => d.status !== 'Resolved'), 'type'), 'No open incidents.')}</div></section>
      </div>`;
  },

  requests() {
    const own = is('Citizen');
    return html`${head(own ? 'My requests' : 'Emergency requests', own ? 'Everything you have asked for, and where it stands.' : 'Send a team, or close a case once help has arrived.',
      button(own ? 'Request help' : 'Log request', 'new-request', '', { cls: 'primary', symbol: 'plus-lg' }))}
      ${table('requests', 'Requests', [
        ['Request', (r) => html`<b>${r.requestType}</b><br><span class="muted small">${r.disasterTitle || 'No linked incident'}</span>`],
        ...(own ? [] : [['Person', (r) => html`${r.citizenName}<br>${phoneLink(r.contactPhone)}`]]),
        ['Location', (r) => r.location], ['Priority', (r) => badge(r.priority)],
        ['Status', (r) => html`${badge(r.status)}${r.teamName && html`<br><span class="small muted">${r.teamName}</span>`}`],
        ['Sent', (r) => html`<span class="nowrap">${when(r.createdAt)}</span>`],
        ['', (r) => html`<div class="btns">${button('View', 'view-request', r.id, { cls: 'sm', title: `View request ${r.id}` })}
          ${canAssign(r) ? button('Assign team', 'assign', r.id, { cls: 'sm primary' }) : canResolve(r) && button('Close case', 'resolve', r.id, { cls: 'sm primary' })}</div>`]
      ], {
        controls: html`${filter('requests', 'status', 'Any status', ['Pending', 'InProgress', 'Resolved', 'Cancelled'])}${filter('requests', 'priority', 'Any priority', [...LEVELS].reverse())}${filter('requests', 'requestType', 'Any type', REQUEST_TYPES)}`,
        none: ['life-preserver', 'No requests yet', own ? 'When you ask for help, it is listed here.' : 'Requests from citizens appear here.']
      })}`;
  },

  disasters() {
    return html`${head('Disasters', 'Reported incidents and their current state.',
      is('Admin', 'Rescue Team') && button('Report disaster', 'new-disaster', '', { cls: 'primary', symbol: 'plus-lg' }))}
      ${table('disasters', 'Incidents', [
        ['Incident', (d) => html`<b>${d.title}</b><br><span class="muted small">${d.type}</span>`], ['Location', (d) => d.location],
        ['Affected', (d) => html`<span class="num">${number(d.affectedPeople)}</span>`], ['Severity', (d) => badge(d.severity)],
        ['Status', (d) => incidentBadge(d.status)], ['Reported', (d) => html`<span class="nowrap">${when(d.createdAt)}</span>`],
        ['', (d) => html`<div class="btns">${button('View', 'view-disaster', d.id, { cls: 'sm', title: `View ${d.title}` })}${is('Admin') && button('Update', 'edit-disaster', d.id, { cls: 'sm', title: `Update ${d.title}` })}</div>`]
      ], {
        controls: html`${filter('disasters', 'status', 'Any status', ['Active', 'Contained', 'Resolved'])}${filter('disasters', 'type', 'Any type', DISASTER_TYPES)}`,
        none: ['shield-check', 'No incidents reported', 'Reported disasters appear here.']
      })}`;
  },

  missions() {
    return html`${head('Missions', is('Admin') ? 'Assign a team from a pending request to start a mission.' : 'Where every team has been sent.')}
      ${table('missions', 'Missions', [
        ['Mission', (m) => html`<b>${m.name}</b><br><span class="muted small">Assigned by ${m.assignedByName || 'a former user'}</span>`],
        ['Team', (m) => m.teamName], ['For', (m) => html`${m.citizenName}<br>${phoneLink(m.contactPhone)}`], ['Location', (m) => m.location],
        ['Status', (m) => (m.status === 'Active' ? html`<span class="badge info">Active</span>` : badge(m.status))],
        ['Started', (m) => html`<span class="nowrap">${when(m.startedAt)}</span>`],
        ['', (m) => m.status === 'Active' && html`<div class="btns">${is('Admin') && button('Call off', 'cancel-mission', m.id, { cls: 'sm danger' })}
          ${(is('Admin') || m.teamId === me.teamId) && button('Complete', 'resolve', m.requestId, { cls: 'sm primary' })}</div>`]
      ], { controls: filter('missions', 'status', 'Any status', ['Active', 'Completed', 'Cancelled']), none: ['crosshair2', 'No missions yet', 'A mission starts when a team is assigned to a request.'] })}`;
  },

  teams() {
    const list = filtered('teams');
    return html`${head('Rescue teams', 'Who is ready, who is in the field.', is('Admin') && button('Add team', 'new-team', '', { cls: 'primary', symbol: 'plus-lg' }))}
      ${list.length ? html`<div class="grid cards">${list.map((t) => html`<article class="panel card"><header><div><h3>${t.name}</h3><p class="small muted">${t.specialization}</p></div>${badge(t.status)}</header>
        <dl class="facts">${t.missionName && html`<dt>Mission</dt><dd>${t.missionName}</dd>`}<dt>Members</dt><dd>${number(t.members)}</dd><dt>Base</dt><dd>${t.location || 'Not set'}</dd>
          <dt>Contact</dt><dd>${phoneLink(t.contact)}</dd><dt>Accounts</dt><dd>${t.accounts || 'None yet'}</dd></dl>
        ${is('Admin') && html`<footer>${button('Edit', 'edit-team', t.id, { cls: 'sm', title: `Edit ${t.name}` })}</footer>`}</article>`)}</div>`
      : html`<div class="panel">${empty('people', data.teams.length ? 'No matches' : 'No teams yet', data.teams.length ? 'Try another word.' : 'Add a team to start assigning missions.')}</div>`}`;
  },

  volunteers() {
    const contact = data.volunteers.some((x) => 'phone' in x);
    return html`${head('Volunteers', 'Approved volunteers and whether they can help right now.', is('Volunteer') && button(`I am: ${me.availability}`, 'availability', '', { cls: 'primary', symbol: 'person-check' }))}
      ${table('volunteers', 'Volunteers', [
        ['Name', (x) => html`<b>${x.fullname}</b>${x.id === me.id ? ' (you)' : ''}`], ['Skills', (x) => x.skills], ['Organization', (x) => x.organization],
        ...(contact ? [['Phone', (x) => phoneLink(x.phone)], ['Email', (x) => x.email]] : []), ['Availability', (x) => badge(x.availability)]
      ], { controls: filter('volunteers', 'availability', 'Any availability', ['Available', 'Busy', 'Off-Duty']), none: ['heart', 'No volunteers yet', 'Volunteers appear here once an administrator approves them.'] })}`;
  },

  camps() {
    const list = filtered('camps');
    return html`${head('Relief camps', 'Shelter, and how much room is left.', is('Admin') && button('Add camp', 'new-camp', '', { cls: 'primary', symbol: 'plus-lg' }))}
      ${list.length ? html`<div class="grid cards">${list.map((c) => {
        const o = occupancy(c);
        return html`<article class="panel card"><header><div><h3>${c.name}</h3><p class="small muted">${c.location}</p></div>${c.status === 'Closed' ? badge('Closed') : html`<span class="badge ${o.tone || 'good'}">${o.label}</span>`}</header>
          <div><div class="meter-row"><span class="num">${number(c.occupancy)} of ${number(c.capacity)}</span><b class="num">${c.occupancyPercent}%</b></div>${o.bar}</div>
          ${c.disasterTitle && html`<p class="small muted">For ${c.disasterTitle}</p>`}
          ${is('Admin') && html`<footer>${button('Update', 'edit-camp', c.id, { cls: 'sm', title: `Update ${c.name}` })}</footer>`}</article>`;
      })}</div>` : html`<div class="panel">${empty('house', data.camps.length ? 'No matches' : 'No camps yet', data.camps.length ? 'Try another word.' : 'Open camps appear here.')}</div>`}`;
  },

  supplies() {
    return html`${head('Supplies', 'Stock in every camp. Items running low come first.', is('Admin') && data.camps.length > 0 && button('Add item', 'new-supply', '', { cls: 'primary', symbol: 'plus-lg' }))}
      ${table('supplies', 'Items', [
        ['Item', (s) => html`<b>${s.item}</b><br><span class="muted small">${s.category}</span>`], ['Camp', (s) => s.campName],
        ['Quantity', (s) => html`<span class="num">${number(s.quantity)} ${s.unit}</span>`],
        ['Stock', (s) => (s.isLow ? html`<span class="badge bad">${icon('exclamation-triangle-fill')}Low</span>` : html`<span class="badge good">OK</span>`)],
        ['Updated', (s) => html`<span class="nowrap">${when(s.updatedAt)}</span>`],
        ...(is('Admin') ? [['', (s) => html`<div class="btns">${button('Update', 'edit-supply', s.id, { cls: 'sm', title: `Update ${s.item}` })}${button('Remove', 'delete-supply', s.id, { cls: 'sm danger', title: `Remove ${s.item}` })}</div>`]] : [])
      ], { controls: filter('supplies', 'category', 'Any category', ['Food', 'Water', 'Medicine', 'Clothing', 'Other']), none: ['box-seam', 'No supplies yet', 'Add a camp first, then its stock.'] })}`;
  },

  reports() {
    const { totals, incidents, byType, auditLog } = data.reports;
    const kpi = (label, value, note) => html`<div class="kpi"><dt>${label}</dt><dd>${value}</dd><p>${note}</p></div>`;
    const m = totals.averageMinutes;
    const average = m === null ? 'None yet' : m < 1 ? 'Under 1 min' : m < 60 ? `${m} min` : m < 2880 ? `${(m / 60).toFixed(1)} h` : `${(m / 1440).toFixed(1)} d`;
    return html`${head('Reports', 'Totals since the system started.', html`${button('Print', 'print', '', { symbol: 'printer' })}${button('Download CSV', 'export', '', { cls: 'primary', symbol: 'download' })}`)}
      <dl class="panel kpis">${kpi('People affected', number(totals.affected), `in ${totals.disasters} incidents`)}
        ${kpi('Requests resolved', number(totals.resolved), `of ${totals.requests} received`)}
        ${kpi('Average time to resolve', average, 'from request to closed case')}
        ${kpi('Missions completed', number(totals.missionsCompleted), 'by rescue teams')}</dl>
      <div class="stack"><section class="panel"><div class="panel-head"><h2>Incident summary</h2></div>
        ${incidents.length ? html`<div class="table-wrap"><table><thead><tr>${['Incident', 'Type', 'Affected', 'Requests', 'Resolved', 'Missions', 'Status'].map((x) => html`<th scope="col">${x}</th>`)}</tr></thead>
          <tbody>${incidents.map((d) => html`<tr><td data-label="Incident"><b>${d.title}</b></td><td data-label="Type">${d.type}</td><td data-label="Affected" class="num">${number(d.affectedPeople)}</td>
            <td data-label="Requests" class="num">${d.totalRequests}</td><td data-label="Resolved" class="num">${d.resolvedRequests}</td><td data-label="Missions" class="num">${d.totalMissions}</td><td data-label="Status"><div>${incidentBadge(d.status)}</div></td></tr>`)}</tbody></table></div>`
        : empty('bar-chart', 'No incidents yet', 'The summary fills in as disasters are reported.')}</section>
      <div class="grid even"><section class="panel"><div class="panel-head"><h2>Requests by type of help</h2></div><div class="panel-body">${bars(byType, 'No requests yet.')}</div></section>
        <section class="panel"><div class="panel-head"><h2>Recent status changes</h2></div>
          ${auditLog.length ? auditLog.map((a) => html`<div class="item"><div class="grow"><b>${a.title}</b><p>${a.oldStatus} to ${a.newStatus}, ${when(a.changedAt)}</p></div></div>`) : html`<div class="panel-body muted">No incident has changed status yet.</div>`}</section></div></div>`;
  },

  users() {
    const pending = data.users.filter((u) => u.status === 'Pending').length;
    return html`${head('Users', pending ? `${pending} ${pending === 1 ? 'account needs' : 'accounts need'} your approval.` : 'Everyone with an account.')}
      ${table('users', 'Accounts', [
        ['Name', (u) => html`<b>${u.fullname}</b><br><span class="muted small nowrap">${u.loginId}</span>`], ['Role', (u) => u.role],
        ['Contact', (u) => html`${u.email}<br>${phoneLink(u.phone)}`],
        ['Details', (u) => html`<span class="small">${[u.teamName, u.specialization, u.organization, u.skills, u.city].filter(Boolean).join(', ')}</span>`],
        ['Status', (u) => badge(u.status)],
        ['', (u) => u.id !== me.id && html`<div class="btns">
          ${u.status === 'Pending' && html`${button('Decline', 'suspend-user', u.id, { cls: 'sm danger', title: `Decline ${u.fullname}` })}${button('Approve', 'activate-user', u.id, { cls: 'sm primary', title: `Approve ${u.fullname}` })}`}
          ${u.status === 'Active' && html`${button('Reset password', 'reset-password', u.id, { cls: 'sm', title: `Reset password for ${u.fullname}` })}${button('Suspend', 'suspend-user', u.id, { cls: 'sm danger', title: `Suspend ${u.fullname}` })}`}
          ${u.status === 'Suspended' && button('Reactivate', 'activate-user', u.id, { cls: 'sm', title: `Reactivate ${u.fullname}` })}</div>`]
      ], { controls: html`${filter('users', 'role', 'Any role', ['Admin', 'Citizen', 'Rescue Team', 'Volunteer'])}${filter('users', 'status', 'Any status', ['Pending', 'Active', 'Suspended'])}` })}`;
  }
};

function draw() {
  const tag = {
    requests: data.requests.filter((r) => (is('Citizen') ? isOpen(r) : r.status === 'Pending')).length,
    users: data.users.filter((u) => u.status === 'Pending').length
  };
  render($('nav'), Object.entries(PAGES).filter(([name]) => may(name)).map(([name, [label, symbol]]) =>
    html`<a class="nav" href="#${name}" ${name === page ? html`aria-current="page"` : ''}>${icon(symbol)}${name === 'requests' && is('Citizen') ? 'My requests' : label}${tag[name] > 0 && html`<span class="tag">${tag[name]}</span>`}</a>`));
  const unread = data.notifications.filter((n) => !n.isRead).length;
  render($('bell'), html`${icon('bell')}${unread > 0 && html`<span class="count">${unread}</span>`}`);
  $('bell').setAttribute('aria-label', unread ? `Notifications, ${unread} unread` : 'Notifications');
  document.title = `${PAGES[page][0]} | Smart Disaster Rescue`;
  // The dashboard and reports are summaries; there is no list on them to search.
  document.querySelector('.search').style.visibility = ['dashboard', 'reports'].includes(page) ? 'hidden' : 'visible';
  render($('page'), views[page]());
}

// ─── Forms ───────────────────────────────────────────────────

const incidentOptions = () => [['', 'Not linked'], ...data.disasters.filter((d) => d.status !== 'Resolved').map((d) => [d.id, d.title])];

/** Keeps a link to an incident that is already resolved from being dropped on edit. */
function incidentOptionsFor(record) {
  const options = incidentOptions();
  if (record.disasterId && !options.some(([id]) => id === record.disasterId)) options.push([record.disasterId, record.disasterTitle]);
  return options;
}

const teamFields = (t = {}) => [
  { name: 'name', label: 'Team name', value: t.name, max: 100 },
  { name: 'specialization', label: 'Specialization', value: t.specialization, placeholder: 'Flood rescue', max: 100 },
  { name: 'members', label: 'Members', type: 'number', min: 1, value: t.members ?? 1, half: true },
  { name: 'contact', label: 'Contact number', type: 'tel', value: t.contact, placeholder: '03001234567', half: true, optional: true },
  { name: 'location', label: 'Base location', value: t.location, max: 200, optional: true }
];
const campFields = (c = {}) => [
  { name: 'name', label: 'Camp name', value: c.name, max: 150 }, { name: 'location', label: 'Location', value: c.location, max: 200 },
  { name: 'occupancy', label: 'People staying', type: 'number', min: 0, value: c.occupancy ?? 0, half: true },
  { name: 'capacity', label: 'Capacity', type: 'number', min: 1, value: c.capacity, half: true },
  { name: 'disasterId', label: 'Incident', options: incidentOptionsFor(c), value: c.disasterId, optional: true }
];
const supplyFields = (s = {}) => [
  { name: 'item', label: 'Item', value: s.item, max: 100 },
  { name: 'campId', label: 'Camp', options: data.camps.map((c) => [c.id, c.name]), value: s.campId, half: true },
  { name: 'category', label: 'Category', options: ['Food', 'Water', 'Medicine', 'Clothing', 'Other'], value: s.category, half: true },
  { name: 'quantity', label: 'Quantity', type: 'number', min: 0, value: s.quantity, half: true },
  { name: 'unit', label: 'Unit', value: s.unit, placeholder: 'kg, boxes, units', max: 30, half: true },
  { name: 'lowStock', label: 'Warn when at or below', type: 'number', min: 0, value: s.lowStock ?? 50 }
];
const confirm = (title, text, submit, onSubmit, danger = true) => dialog({ title, body: html`<p>${text}</p>`, submit, danger, onSubmit });

const actions = {
  'new-request'() {
    const own = is('Citizen');
    const element = dialog({
      title: own ? 'Request help' : 'Log a request',
      body: own && html`<p class="notice bad">${icon('telephone-fill')}<span>Life in danger right now? Call <a href="tel:1122"><b>Rescue 1122</b></a> first.</span></p>`,
      submit: 'Send request',
      fields: [
        ...(own ? [] : [{ name: 'citizenName', label: 'Name of the person who needs help', max: 100 }]),
        { name: 'requestType', label: 'What is needed?', options: REQUEST_TYPES, half: true },
        { name: 'priority', label: 'How urgent is it?', options: [['Critical', 'Critical: life at risk'], ['High', 'High: within hours'], ['Medium', 'Medium: today'], ['Low', 'Low: can wait']], value: 'High', half: true },
        { name: 'location', label: 'Where?', placeholder: 'Street, area, city', max: 200, after: html`<br><button type="button" class="btn sm" id="locate">${icon('geo-alt')}Add my position</button>` },
        { name: 'contactPhone', label: 'Phone number to reach', type: 'tel', value: own ? me.phone : '', optional: true },
        { name: 'description', label: 'What is happening?', type: 'textarea', placeholder: 'How many people, injuries, how to get there' },
        { name: 'disasterId', label: 'Related incident', options: incidentOptions(), optional: true }
      ],
      onSubmit: (form) => save('/requests', 'POST', form, own ? 'Request sent. You can follow it under My requests.' : 'Request logged.')
    });
    element.querySelector('#locate').addEventListener('click', ({ currentTarget }) => {
      if (!navigator.geolocation) return toast('This browser cannot share a position.', true);
      const target = currentTarget;
      target.disabled = true;
      return navigator.geolocation.getCurrentPosition(({ coords }) => {
        const input = element.querySelector('[name=location]');
        input.value = `${input.value.replace(/\s*\(-?[\d.]+, -?[\d.]+\)$/, '').trim()} (${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)})`.trim();
        target.disabled = false;
      }, () => { toast('Your position is not available. Type the address instead.', true); target.disabled = false; }, { enableHighAccuracy: true, timeout: 10000 });
    });
  },

  'view-request'(id) {
    const r = byId('requests', id);
    if (!r) return toast('That request is not in the list any more.', true);
    const position = /\((-?\d+\.\d+), (-?\d+\.\d+)\)$/.exec(r.location);
    return dialog({
      title: `${r.requestType} request #${r.id}`,
      body: html`<div class="actions">${badge(r.priority)}${badge(r.status)}</div>
        <dl class="facts left"><dt>Person</dt><dd>${r.citizenName}</dd><dt>Phone</dt><dd>${phoneLink(r.contactPhone)}</dd>
          <dt>Location</dt><dd>${r.location}${position && html` <a href="https://www.openstreetmap.org/?mlat=${position[1]}&mlon=${position[2]}#map=16/${position[1]}/${position[2]}" target="_blank" rel="noopener noreferrer">Open map</a>`}</dd>
          <dt>Situation</dt><dd>${r.description}</dd><dt>Sent</dt><dd>${fullTime(r.createdAt)}</dd>
          ${r.disasterTitle && html`<dt>Incident</dt><dd>${r.disasterTitle}</dd>`}${r.teamName && html`<dt>Team</dt><dd>${r.teamName}</dd>`}
          ${r.resolvedAt && html`<dt>Closed by</dt><dd>${r.resolvedBy}, ${fullTime(r.resolvedAt)}</dd><dt>Closing note</dt><dd>${r.resolutionNote || 'None'}</dd>`}</dl>
        ${r.hasPhoto && html`<img src="/api/requests/${r.id}/photo" alt="Photo added when the case was closed">`}`,
      footer: isOpen(r) && (canCancel(r) || canResolve(r) || canAssign(r)) && requestActions(r, '')
    });
  },

  assign(id) {
    const r = byId('requests', id);
    const teams = data.teams.filter((t) => t.status === 'Available');
    if (!teams.length) return dialog({ title: 'No team is available', body: html`<p>Every team is deployed or off duty. Complete a mission or change a team's status first.</p>`, footer: html`<a class="btn primary" href="#teams" data-close>See teams</a>` });
    return dialog({
      title: 'Assign a team', submit: 'Send team',
      body: html`<p>${r.requestType} for <b>${r.citizenName}</b> at ${r.location}</p>`,
      fields: [{ name: 'teamId', label: 'Team', options: teams.map((t) => [t.id, `${t.name}: ${t.specialization}, ${t.members} members`]) },
        { name: 'name', label: 'Mission name', value: `${r.requestType} at ${r.location}`.slice(0, 150), max: 150 }],
      onSubmit: (form) => save('/missions', 'POST', { ...form, requestId: r.id }, 'Team assigned. They have been notified.')
    });
  },

  resolve(id) {
    const r = byId('requests', id);
    return dialog({
      title: 'Close this case', submit: 'Close case',
      body: html`<p>${r.requestType} for <b>${r.citizenName}</b> at ${r.location}</p>`,
      fields: [{ name: 'note', label: 'What was done?', type: 'textarea', placeholder: 'Family moved to Sukkur Relief Camp A' },
        { name: 'photo', label: 'Photo', type: 'file', accept: 'image/*', optional: true, hint: 'Made smaller before upload. Location data is removed.' }],
      onSubmit: async ({ note, photo }) => save(`/requests/${r.id}/resolve`, 'PATCH', { note, photo: photo?.size ? await shrinkPhoto(photo) : null }, 'Case closed.')
    });
  },

  'cancel-request': (id) => confirm('Cancel this request?', 'Nobody will be sent. Only do this if help is no longer needed.', 'Yes, cancel request', () => save(`/requests/${id}/cancel`, 'PATCH', {}, 'Request cancelled.')),
  'cancel-mission': (id) => confirm('Call off this mission?', 'The team becomes available and the request goes back to the waiting list.', 'Call off mission', () => save(`/missions/${id}/cancel`, 'PATCH', {}, 'Mission called off. The request is waiting again.')),

  'new-disaster': () => dialog({
    title: 'Report a disaster', submit: 'Publish incident',
    fields: [{ name: 'title', label: 'Title', placeholder: 'Sindh River flooding', max: 200 },
      { name: 'type', label: 'Type', options: DISASTER_TYPES, half: true }, { name: 'severity', label: 'Severity', options: LEVELS, value: 'High', half: true },
      { name: 'location', label: 'Location', placeholder: 'District, province', max: 200 },
      { name: 'affectedPeople', label: 'People affected (estimate)', type: 'number', min: 0, optional: true },
      { name: 'description', label: 'Description', type: 'textarea', optional: true }],
    onSubmit: (form) => save('/disasters', 'POST', form, 'Incident published.')
  }),
  'view-disaster'(id) {
    const d = byId('disasters', id);
    return dialog({
      title: d.title,
      body: html`<div class="actions">${badge(d.severity)}${incidentBadge(d.status)}</div><dl class="facts left"><dt>Type</dt><dd>${d.type}</dd><dt>Location</dt><dd>${d.location}</dd>
        <dt>Affected</dt><dd>${number(d.affectedPeople)} people</dd><dt>Reported</dt><dd>${fullTime(d.createdAt)}</dd><dt>Description</dt><dd>${d.description || 'None'}</dd></dl>`,
      footer: is('Admin') && button('Update', 'edit-disaster', d.id)
    });
  },
  'edit-disaster'(id) {
    const d = byId('disasters', id);
    return dialog({
      title: `Update ${d.title}`, submit: 'Save',
      fields: [{ name: 'status', label: 'Status', options: ['Active', 'Contained', 'Resolved'], value: d.status, half: true },
        { name: 'severity', label: 'Severity', options: LEVELS, value: d.severity, half: true },
        { name: 'affectedPeople', label: 'People affected', type: 'number', min: 0, value: d.affectedPeople ?? 0 }],
      onSubmit: (form) => save(`/disasters/${id}`, 'PATCH', form, 'Incident updated.')
    });
  },

  'new-team': () => dialog({ title: 'Add a team', submit: 'Add team', fields: teamFields(), onSubmit: (form) => save('/teams', 'POST', form, 'Team added.') }),
  'edit-team'(id) {
    const t = byId('teams', id);
    const deployed = t.status === 'Deployed';
    return dialog({
      title: `Edit ${t.name}`, submit: 'Save', body: deployed && html`<p class="notice">This team is on a mission. Its status changes when the mission ends.</p>`,
      fields: [...teamFields(t), ...(deployed ? [] : [{ name: 'status', label: 'Status', options: ['Available', 'Off-Duty'], value: t.status }])],
      onSubmit: (form) => save(`/teams/${id}`, 'PATCH', { status: 'Deployed', ...form }, 'Team updated.')
    });
  },
  'new-camp': () => dialog({ title: 'Add a camp', submit: 'Add camp', fields: campFields(), onSubmit: (form) => save('/camps', 'POST', form, 'Camp added.') }),
  'edit-camp'(id) {
    const c = byId('camps', id);
    return dialog({ title: `Update ${c.name}`, submit: 'Save', fields: [...campFields(c), { name: 'status', label: 'Status', options: ['Active', 'Closed'], value: c.status }], onSubmit: (form) => save(`/camps/${id}`, 'PATCH', form, 'Camp updated.') });
  },
  'new-supply': () => dialog({ title: 'Add an item', submit: 'Add item', fields: supplyFields(), onSubmit: (form) => save('/supplies', 'POST', form, 'Item added.') }),
  'edit-supply': (id) => dialog({ title: `Update ${byId('supplies', id).item}`, submit: 'Save', fields: supplyFields(byId('supplies', id)), onSubmit: (form) => save(`/supplies/${id}`, 'PATCH', form, 'Stock updated.') }),
  'delete-supply'(id) {
    const s = byId('supplies', id);
    confirm(`Remove ${s.item}?`, `It is taken off the list for ${s.campName}. This cannot be undone.`, 'Remove item', () => save(`/supplies/${id}`, 'DELETE', undefined, 'Item removed.'));
  },

  availability: () => dialog({
    title: 'Can you help right now?', submit: 'Save', fields: [{ name: 'availability', label: 'Availability', options: ['Available', 'Busy', 'Off-Duty'], value: me.availability }],
    onSubmit: async (form) => { await api('/me/availability', 'PATCH', form); me.availability = form.availability; toast('Availability updated.'); await load(true); }
  }),
  'activate-user': (id) => save(`/users/${id}/status`, 'PATCH', { status: 'Active' }, `${byId('users', id).fullname} can now sign in.`),
  'suspend-user'(id) {
    const u = byId('users', id);
    const declining = u.status === 'Pending';
    confirm(`${declining ? 'Decline' : 'Suspend'} ${u.fullname}?`, declining ? 'They will not be able to sign in. You can reactivate the account later.' : 'They are signed out at once and cannot sign in until you reactivate the account.',
      declining ? 'Decline account' : 'Suspend account', () => save(`/users/${id}/status`, 'PATCH', { status: 'Suspended' }, declining ? 'Account declined.' : 'Account suspended.'));
  },
  'reset-password'(id) {
    const u = byId('users', id);
    confirm(`Reset password for ${u.fullname}?`, 'Their current password stops working and they are signed out everywhere. You get a temporary password to pass on.', 'Reset password', async () => {
      const { temporaryPassword } = await api(`/users/${id}/reset-password`, 'POST');
      dialog({ title: 'Temporary password', body: html`<p>Give this to ${u.fullname} in person or by phone. It is shown only once. Ask them to change it in Settings.</p><strong class="member-id">${temporaryPassword}</strong>` });
    });
  },

  print: () => window.print(),
  export() {
    // A leading = + - @ would run as a formula when the file is opened in Excel.
    const cell = (value) => `"${String(value ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
    const rows = [['Incident', 'Type', 'Location', 'Severity', 'Status', 'People affected', 'Requests', 'Resolved', 'Missions', 'Reported'],
      ...data.reports.incidents.map((d) => [d.title, d.type, d.location, d.severity, d.status, d.affectedPeople, d.totalRequests, d.resolvedRequests, d.totalMissions, d.createdAt])];
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\ufeff', rows.map((row) => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
    link.download = `incident-summary-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
};

function showNotifications() {
  dialog({
    title: 'Notifications',
    body: data.notifications.length ? html`<div>${data.notifications.map((n) => html`<div class="item">
      <div class="grow"><b>${n.title}</b><p>${n.message}</p><p>${when(n.createdAt)}</p></div>${!n.isRead && html`<span class="badge bad">New</span>`}</div>`)}</div>`
      : empty('bell', 'Nothing new', 'Updates about requests and missions appear here.')
  });
  if (data.notifications.some((n) => !n.isRead)) api('/notifications/read', 'POST').then(() => load()).catch(() => {});
}

function showSettings() {
  dialog({
    title: 'Your account', submit: 'Change password',
    body: html`<dl class="facts left"><dt>Name</dt><dd>${me.fullname}</dd><dt>Member ID</dt><dd>${me.loginId}</dd><dt>Email</dt><dd>${me.email}</dd><dt>Role</dt><dd>${me.role}</dd></dl>`,
    fields: [{ name: 'currentPassword', label: 'Current password', type: 'password', autocomplete: 'current-password' },
      { name: 'newPassword', label: 'New password', type: 'password', autocomplete: 'new-password', minlength: 8, hint: 'At least 8 characters. Other devices are signed out.' }],
    onSubmit: async (form) => { await api('/me/password', 'POST', form); toast('Password changed.'); }
  });
}

// ─── Events ──────────────────────────────────────────────────

document.addEventListener('click', async (event) => {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  target.closest('dialog')?.close();
  try { await actions[target.dataset.action](target.dataset.id); } catch (error) { toast(error.message, true); }
});
document.addEventListener('change', (event) => {
  const { filter: name, key } = event.target.dataset;
  if (!name) return;
  filters[name] = { ...filters[name], [key]: event.target.value };
  draw();
  document.querySelector(`[data-filter="${name}"][data-key="${key}"]`)?.focus();
});
$('search').addEventListener('input', (event) => { search = event.target.value; draw(); });

function setMenu(open) {
  document.body.classList.toggle('nav-open', open);
  $('menu').setAttribute('aria-expanded', open);
}
$('menu').addEventListener('click', () => setMenu(true));
$('scrim').addEventListener('click', () => setMenu(false));
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') setMenu(false); });

$('theme').addEventListener('click', () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem('theme', theme); } catch { /* storage blocked */ }
});
$('bell').addEventListener('click', showNotifications);
$('settings').addEventListener('click', showSettings);
$('logout').addEventListener('click', async () => {
  try { await api('/logout', 'POST'); location.replace('/login.html'); } catch (error) { toast(error.message, true); }
});

function route() {
  const name = location.hash.slice(1);
  if (name === 'page') return; // the "skip to content" link
  page = may(name) ? name : 'dashboard';
  search = '';
  $('search').value = '';
  setMenu(false);
  if (lastDrawn) { draw(); scrollTo(0, 0); $('page').focus({ preventScroll: true }); }
}
window.addEventListener('hashchange', route);

// ─── Start ───────────────────────────────────────────────────

try {
  me = await api('/me');
  const initials = me.fullname.split(/\s+/).map((word) => word[0]).slice(0, 2).join('').toUpperCase();
  render($('me'), html`<span class="avatar" aria-hidden="true">${initials}</span><div><b>${me.fullname}</b><span>${me.role}</span></div>`);
  $('demo-pill').hidden = me.mode !== 'demo';
  route();
  await load();
  setInterval(() => { if (!document.hidden) load(); }, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
} catch (error) {
  if (error.status === 401) location.replace('/login.html');
  else render($('page'), empty('wifi-off', 'The dashboard could not start', error.message));
}
