/**
 * The no-build operator dashboard.
 *
 * Three strings and nothing else: `DASHBOARD_HTML`, `DASHBOARD_CSS`,
 * `DASHBOARD_JS`. The API serves them from memory, so a consumer needs no
 * bundler, package script, asset directory, web font or external request.
 *
 * Rules the shipped client keeps (asserted by `test-team-db-dashboard.mjs`):
 * same-origin relative URLs only, every dynamic value through `textContent`,
 * no HTML sink, and exactly one mutating call — the rescan behind a confirm.
 */

export const DASHBOARD_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Agent team projection</title>
<link rel="stylesheet" href="/assets/app.css">
<script src="/assets/app.js" defer></script>
</head>
<body>
<a class="skip-link" href="#main">Skip to content</a>
<header class="page-header">
  <h1>Agent team projection</h1>
  <p class="lede">Task files are authoritative. This page reads the local SQLite projection over the loopback API.</p>
  <div id="banner" class="banner" role="status" aria-live="polite" hidden></div>
</header>
<main id="main">
  <section id="view-list" aria-labelledby="list-heading">
    <h2 id="list-heading">Tasks</h2>
    <form id="filters" class="filters" role="search" aria-label="Task filters">
      <div class="field">
        <label for="filter-q">Search</label>
        <input id="filter-q" name="q" type="search" autocomplete="off" aria-describedby="filter-q-help">
        <p id="filter-q-help" class="help">Slug, title, artifact summary, document or prompt text.</p>
      </div>
      <div class="field">
        <label for="filter-status">Status</label>
        <select id="filter-status" name="status">
          <option value="">Any</option>
          <option value="in_progress">in_progress</option>
          <option value="completed">completed</option>
          <option value="changes_requested">changes_requested</option>
          <option value="validation_failed">validation_failed</option>
          <option value="blocked">blocked</option>
          <option value="awaiting_approval">awaiting_approval</option>
          <option value="awaiting_artifact_receipt">awaiting_artifact_receipt</option>
        </select>
      </div>
      <div class="field">
        <label for="filter-agent">Agent</label>
        <input id="filter-agent" name="agent" type="text" autocomplete="off">
      </div>
      <div class="field">
        <label for="filter-intent">Intent</label>
        <input id="filter-intent" name="intent" type="text" autocomplete="off">
      </div>
      <div class="field">
        <label for="filter-profile">Profile</label>
        <select id="filter-profile" name="profile">
          <option value="">Any</option>
          <option value="light">light</option>
          <option value="standard">standard</option>
          <option value="full">full</option>
        </select>
      </div>
      <div class="field">
        <label for="filter-from">Updated from</label>
        <input id="filter-from" name="from" type="date">
      </div>
      <div class="field">
        <label for="filter-to">Updated to</label>
        <input id="filter-to" name="to" type="date">
      </div>
      <div class="field">
        <label for="sort">Sort</label>
        <select id="sort" name="sort">
          <option value="-updatedAt">Newest update</option>
          <option value="updatedAt">Oldest update</option>
          <option value="-startAt">Newest start</option>
          <option value="startAt">Oldest start</option>
          <option value="slug">Slug A–Z</option>
          <option value="-slug">Slug Z–A</option>
        </select>
      </div>
      <div class="field checkbox">
        <input id="filter-absent" name="includeAbsent" type="checkbox">
        <label for="filter-absent">Include absent tasks</label>
      </div>
      <div class="actions">
        <button id="apply" type="submit">Apply</button>
        <button id="reset" type="button">Reset</button>
        <button id="rescan" type="button">Rescan</button>
        <a id="link-stats" href="/api/v1/stats">Stats JSON</a>
      </div>
    </form>
    <p id="state-loading" class="state" role="status" aria-live="polite" hidden>Loading…</p>
    <p id="state-empty" class="state" role="status" aria-live="polite" hidden>No tasks match these filters.</p>
    <p id="state-error" class="state error" role="alert" hidden></p>
    <table id="task-list" class="tasks">
      <caption>Tasks in the local projection</caption>
      <thead>
        <tr>
          <th scope="col">Task</th>
          <th scope="col">Status</th>
          <th scope="col">Intent</th>
          <th scope="col">Profile</th>
          <th scope="col">Stack / platform</th>
          <th scope="col">Current agent</th>
          <th scope="col">Gate</th>
          <th scope="col">Updated</th>
          <th scope="col">Start</th>
          <th scope="col">End</th>
          <th scope="col">Duration</th>
          <th scope="col">Attempts</th>
        </tr>
      </thead>
      <tbody id="task-rows"></tbody>
    </table>
    <button id="load-more" type="button" hidden>Load more</button>
  </section>
  <section id="view-detail" aria-labelledby="detail-heading" hidden>
    <h2 id="detail-heading">Task detail</h2>
    <p class="detail-nav"><a id="back-to-list" href="/">Back to all tasks</a></p>
    <section id="detail-status" class="panel" data-endpoint="/api/v1/tasks/{slug}" data-view="status" aria-labelledby="detail-status-title">
      <h3 id="detail-status-title">Status</h3>
      <div class="panel-body"></div>
    </section>
    <section id="detail-stats" class="panel" data-endpoint="/api/v1/tasks/{slug}" data-view="stats" aria-labelledby="detail-stats-title">
      <h3 id="detail-stats-title">Counts</h3>
      <div class="panel-body"></div>
    </section>
    <section id="detail-pipeline" class="panel" data-endpoint="/api/v1/tasks/{slug}/pipeline" data-view="pipeline" aria-labelledby="detail-pipeline-title">
      <h3 id="detail-pipeline-title">Pipeline</h3>
      <div class="panel-body"></div>
    </section>
    <section id="detail-durations" class="panel" data-endpoint="/api/v1/tasks/{slug}/metrics" data-view="durations" aria-labelledby="detail-durations-title">
      <h3 id="detail-durations-title">Durations</h3>
      <div class="panel-body"></div>
    </section>
    <section id="detail-attempts" class="panel" data-endpoint="/api/v1/tasks/{slug}/attempts?limit=200" data-view="attempts" aria-labelledby="detail-attempts-title">
      <h3 id="detail-attempts-title">Agent and attempt timeline</h3>
      <div class="panel-body"></div>
    </section>
    <section id="detail-gates" class="panel" data-endpoint="/api/v1/tasks/{slug}/gates" data-view="gates" aria-labelledby="detail-gates-title">
      <h3 id="detail-gates-title">Human gates</h3>
      <div class="panel-body"></div>
    </section>
    <section id="detail-artifacts" class="panel" data-endpoint="/api/v1/tasks/{slug}/artifacts" data-view="artifacts" aria-labelledby="detail-artifacts-title">
      <h3 id="detail-artifacts-title">Artifacts</h3>
      <div class="panel-body"></div>
    </section>
    <section id="detail-documents" class="panel" data-endpoint="/api/v1/tasks/{slug}/documents?limit=200" data-view="documents" aria-labelledby="detail-documents-title">
      <h3 id="detail-documents-title">Raw documents</h3>
      <div class="panel-body"></div>
    </section>
    <section id="detail-metrics" class="panel" data-endpoint="/api/v1/tasks/{slug}/metrics" data-view="metrics" aria-labelledby="detail-metrics-title">
      <h3 id="detail-metrics-title">Metrics</h3>
      <div class="panel-body"></div>
    </section>
    <details id="detail-prompts" class="panel" data-endpoint="/api/v1/tasks/{slug}/prompts" data-view="prompts">
      <summary>Prompts (verbatim, local only)</summary>
      <div class="panel-body"></div>
    </details>
    <p class="detail-actions"><a id="link-export" href="/api/v1/tasks">Download task JSON</a></p>
  </section>
</main>
<footer class="page-footer">
  <p>Read-only surface. The only mutation is the rescan, which re-reads task files. <a href="/api/v1/sync-runs">Rescan history</a>.</p>
</footer>
</body>
</html>
`;

export const DASHBOARD_CSS = `:root {
  color-scheme: light;
  --text: #111827;
  --muted: #4b5563;
  --error: #b00020;
  --focus: #0b57d0;
  --bg: #ffffff;
  --surface: #f8fafc;
  --border: #d1d5db;
  --badge-bg: #eef2ff;
  --badge-text: #1e3a8a;
  --radius: 8px;
  --space: 0.75rem;
  --font: system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
  --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  padding: 0 1.25rem 3rem;
  background: var(--bg);
  color: var(--text);
  font-family: var(--font);
  font-size: 16px;
  line-height: 1.5;
}

h1,
h2,
h3 {
  line-height: 1.25;
}

h2 {
  margin-top: 1.5rem;
}

a {
  color: var(--focus);
}

a:hover {
  text-decoration-thickness: 2px;
}

.skip-link {
  position: absolute;
  left: -9999px;
  top: 0;
  padding: 0.5rem 0.75rem;
  background: var(--bg);
  color: var(--text);
  border: 2px solid var(--focus);
}

.skip-link:focus {
  left: 0.5rem;
  z-index: 10;
}

:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}

.page-header .lede,
.help,
.page-footer,
.state {
  color: var(--muted);
}

.banner {
  margin: 0.75rem 0;
  padding: 0.6rem 0.8rem;
  border: 1px solid var(--border);
  border-left: 4px solid var(--error);
  border-radius: var(--radius);
  background: var(--surface);
}

.filters {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
  gap: var(--space);
  align-items: start;
  margin: 1rem 0;
  padding: var(--space);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  min-width: 0;
}

.field label {
  font-weight: 600;
  font-size: 0.9rem;
}

.field input,
.field select {
  font: inherit;
  color: var(--text);
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 0.35rem 0.45rem;
  min-width: 0;
}

.field.checkbox {
  flex-direction: row;
  align-items: center;
  gap: 0.5rem;
  padding-top: 1.6rem;
}

.help {
  margin: 0;
  font-size: 0.8rem;
}

.actions,
.detail-actions {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
  align-items: center;
}

button {
  font: inherit;
  padding: 0.4rem 0.8rem;
  border-radius: 6px;
  border: 1px solid var(--focus);
  background: var(--bg);
  color: var(--focus);
  cursor: pointer;
}

button:hover {
  background: var(--badge-bg);
}

.state {
  margin: 0.5rem 0;
}

.state.error {
  color: var(--error);
  font-weight: 600;
}

.tasks {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9rem;
}

.tasks caption {
  text-align: left;
  color: var(--muted);
  padding-bottom: 0.4rem;
}

.tasks th,
.tasks td {
  text-align: left;
  vertical-align: top;
  padding: 0.45rem 0.5rem;
  border-bottom: 1px solid var(--border);
}

.tasks thead th {
  position: sticky;
  top: 0;
  background: var(--bg);
  white-space: nowrap;
}

.tasks tbody tr:hover {
  background: var(--surface);
}

.badge {
  display: inline-block;
  padding: 0.1rem 0.45rem;
  border-radius: 999px;
  background: var(--badge-bg);
  color: var(--badge-text);
  font-size: 0.8rem;
  font-weight: 600;
  white-space: nowrap;
}

.badge[data-state="completed"] {
  background: #e7f6ec;
  color: #14532d;
}

.badge[data-state="blocked"],
.badge[data-state="validation_failed"],
.badge[data-state="changes_requested"] {
  background: #fdecec;
  color: var(--error);
}

.mono {
  font-family: var(--mono);
  font-size: 0.85rem;
  word-break: break-word;
}

.panel {
  margin: 1rem 0;
  padding: var(--space);
  border: 1px solid var(--border);
  border-radius: var(--radius);
}

.panel h3 {
  margin: 0 0 0.5rem;
  font-size: 1rem;
}

.panel table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.85rem;
}

.panel th,
.panel td {
  text-align: left;
  vertical-align: top;
  padding: 0.3rem 0.4rem;
  border-bottom: 1px solid var(--border);
}

.panel pre {
  margin: 0.3rem 0 0;
  padding: 0.6rem;
  max-height: 22rem;
  overflow: auto;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 6px;
  font-family: var(--mono);
  font-size: 0.8rem;
  white-space: pre-wrap;
  word-break: break-word;
}

.section-error {
  color: var(--error);
  font-weight: 600;
}

.kv {
  display: grid;
  grid-template-columns: minmax(9rem, 14rem) 1fr;
  gap: 0.2rem 0.8rem;
  margin: 0;
}

.kv dt {
  color: var(--muted);
}

.kv dd {
  margin: 0;
  overflow-wrap: anywhere;
}

@media (prefers-reduced-motion: reduce) {
  * {
    transition: none !important;
    animation: none !important;
  }
}

@media (max-width: 720px) {
  body {
    padding: 0 0.6rem 2rem;
  }

  .tasks {
    display: block;
    overflow-x: auto;
  }

  .kv {
    grid-template-columns: 1fr;
  }
}
`;

export const DASHBOARD_JS = `(function () {
  'use strict';

  var STATUS = ['in_progress', 'completed', 'changes_requested', 'validation_failed', 'blocked', 'awaiting_approval', 'awaiting_artifact_receipt'];
  var PAGE_SIZE = 50;
  var state = { offset: 0, total: 0, slug: '' };
  var cache = {};

  var byId = function (id) {
    return document.getElementById(id);
  };

  var text = function (tag, value, className) {
    var node = document.createElement(tag);
    node.textContent = value === null || value === undefined || value === '' ? '—' : String(value);
    if (className) node.className = className;
    return node;
  };

  var clear = function (node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  };

  var describeError = function (error) {
    var code = error && error.code ? error.code : 'E_INTERNAL';
    var message = error && error.message ? error.message : 'request failed';
    var action = '';
    if (code === 'E_DB_MISSING') action = ' Run: node .ai.local/scripts/team-db.mjs sync';
    else if (code === 'E_SCHEMA_MISMATCH' || code === 'E_SCHEMA_OUTDATED' || code === 'E_DB_CORRUPT') action = ' Run: node .ai.local/scripts/team-db.mjs sync --rebuild';
    else if (code === 'E_DISABLED') action = ' Unset AI_RULES_TEAM_DB_DISABLE to enable the projection.';
    else if (code === 'E_BUSY') action = ' The database is busy; retry in a moment.';
    return { code: code, message: message + action };
  };

  var showError = function (error) {
    var target = byId('state-error');
    var described = describeError(error);
    target.textContent = described.code + ': ' + described.message;
    target.hidden = false;
  };

  var hideError = function () {
    var target = byId('state-error');
    target.hidden = true;
    target.textContent = '';
  };

  var setLoading = function (loading) {
    byId('state-loading').hidden = !loading;
    byId('task-list').setAttribute('aria-busy', loading ? 'true' : 'false');
  };

  var request = function (url, options) {
    return fetch(url, options).then(function (response) {
      return response.text().then(function (body) {
        var parsed = null;
        try {
          parsed = body ? JSON.parse(body) : null;
        } catch (parseError) {
          parsed = null;
        }
        if (!response.ok) {
          var envelope = parsed && parsed.error ? parsed.error : { code: 'E_INTERNAL', message: response.status + ' ' + response.statusText };
          var failure = new Error(envelope.message || 'request failed');
          failure.code = envelope.code || 'E_INTERNAL';
          failure.status = response.status;
          throw failure;
        }
        return parsed;
      });
    });
  };

  var cached = function (url) {
    if (!cache[url]) cache[url] = request(url);
    return cache[url];
  };

  var formatDuration = function (ms) {
    if (ms === null || ms === undefined) return '—';
    var seconds = Math.round(Number(ms) / 1000);
    if (seconds < 60) return seconds + 's';
    var minutes = Math.floor(seconds / 60);
    if (minutes < 60) return minutes + 'm ' + (seconds % 60) + 's';
    var hours = Math.floor(minutes / 60);
    return hours + 'h ' + (minutes % 60) + 'm';
  };

  var formatDate = function (value) {
    if (!value) return '—';
    var parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return value;
    return parsed.toISOString().replace('T', ' ').replace('.000Z', 'Z');
  };

  var isoTimestamp = function (value, endOfDay) {
    if (!value) return '';
    return value + (endOfDay ? 'T23:59:59.999Z' : 'T00:00:00.000Z');
  };

  var readFilters = function () {
    var params = new URLSearchParams();
    var q = byId('filter-q').value.trim();
    var status = byId('filter-status').value;
    var agent = byId('filter-agent').value.trim();
    var intent = byId('filter-intent').value.trim();
    var profile = byId('filter-profile').value;
    var from = byId('filter-from').value;
    var to = byId('filter-to').value;
    var sort = byId('sort').value;
    var includeAbsent = byId('filter-absent').checked;
    if (q) params.set('q', q);
    if (status) params.set('status', status);
    if (agent) params.set('agent', agent);
    if (intent) params.set('intent', intent);
    if (profile) params.set('profile', profile);
    if (from) params.set('from', isoTimestamp(from, false));
    if (to) params.set('to', isoTimestamp(to, true));
    if (sort) params.set('sort', sort);
    if (includeAbsent) params.set('includeAbsent', 'true');
    params.set('limit', String(PAGE_SIZE));
    params.set('offset', String(state.offset));
    return params;
  };

  var writeUrl = function () {
    var params = readFilters();
    params.delete('limit');
    params.delete('offset');
    if (state.slug) params.set('slug', state.slug);
    var next = params.toString();
    history.replaceState(null, '', next ? '/?' + next : '/');
  };

  var applyUrlState = function () {
    var params = new URLSearchParams(window.location.search);
    var map = {
      q: 'filter-q',
      agent: 'filter-agent',
      intent: 'filter-intent',
      from: 'filter-from',
      to: 'filter-to'
    };
    Object.keys(map).forEach(function (key) {
      var value = params.get(key);
      if (!value) return;
      byId(map[key]).value = key === 'from' || key === 'to' ? value.slice(0, 10) : value;
    });
    var status = params.get('status');
    if (status && STATUS.indexOf(status) !== -1) byId('filter-status').value = status;
    var profile = params.get('profile');
    if (profile) byId('filter-profile').value = profile;
    var sort = params.get('sort');
    if (sort) byId('sort').value = sort;
    if (params.get('includeAbsent') === 'true') byId('filter-absent').checked = true;
    return params.get('slug') || '';
  };

  var badge = function (value) {
    var node = text('span', value, 'badge');
    if (value) node.setAttribute('data-state', String(value));
    return node;
  };

  var row = function (task) {
    var tr = document.createElement('tr');
    var head = document.createElement('th');
    head.setAttribute('scope', 'row');
    var link = document.createElement('a');
    link.href = '/?slug=' + encodeURIComponent(task.slug);
    link.textContent = task.slug;
    link.addEventListener('click', function (event) {
      event.preventDefault();
      openDetail(task.slug);
    });
    head.appendChild(link);
    tr.appendChild(head);
    tr.appendChild((function () { var td = document.createElement('td'); td.appendChild(badge(task.state)); return td; })());
    tr.appendChild(text('td', task.intent));
    tr.appendChild(text('td', task.profile));
    tr.appendChild(text('td', [task.stack, task.platform].filter(Boolean).join(' / ')));
    tr.appendChild(text('td', task.currentAgent));
    tr.appendChild(text('td', task.gateState));
    tr.appendChild(text('td', formatDate(task.updatedAt)));
    tr.appendChild(text('td', formatDate(task.startAt)));
    tr.appendChild(text('td', formatDate(task.endAt)));
    tr.appendChild(text('td', formatDuration(task.durationMs)));
    tr.appendChild(text('td', task.attempts));
    return tr;
  };

  var renderList = function (payload) {
    var body = byId('task-rows');
    if (state.offset === 0) clear(body);
    payload.items.forEach(function (task) {
      body.appendChild(row(task));
    });
    state.total = payload.total;
    var shown = body.children.length;
    byId('state-empty').hidden = payload.total !== 0;
    byId('task-list').hidden = payload.total === 0;
    byId('load-more').hidden = !payload.nextOffset;
    byId('load-more').textContent = 'Load more (' + shown + ' of ' + payload.total + ')';
  };

  var loadList = function () {
    setLoading(true);
    hideError();
    var params = readFilters();
    return request('/api/v1/tasks?' + params.toString())
      .then(function (payload) {
        renderList(payload);
        writeUrl();
      })
      .catch(function (error) {
        showError(error);
      })
      .then(function () {
        setLoading(false);
      });
  };

  var definition = function (label, value) {
    var dt = text('dt', label);
    var dd = document.createElement('dd');
    if (value && typeof value === 'object' && value.nodeType) dd.appendChild(value);
    else dd.textContent = value === null || value === undefined || value === '' ? '—' : String(value);
    return [dt, dd];
  };

  var kv = function (pairs) {
    var list = document.createElement('dl');
    list.className = 'kv';
    pairs.forEach(function (pair) {
      var entry = definition(pair[0], pair[1]);
      list.appendChild(entry[0]);
      list.appendChild(entry[1]);
    });
    return list;
  };

  var miniTable = function (headers, rows) {
    var table = document.createElement('table');
    var thead = document.createElement('thead');
    var headRow = document.createElement('tr');
    headers.forEach(function (header) {
      var th = text('th', header);
      th.setAttribute('scope', 'col');
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);
    var tbody = document.createElement('tbody');
    rows.forEach(function (values) {
      var tr = document.createElement('tr');
      values.forEach(function (value) {
        var td = document.createElement('td');
        if (value && typeof value === 'object' && value.nodeType) td.appendChild(value);
        else td.textContent = value === null || value === undefined || value === '' ? '—' : String(value);
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    return table;
  };

  var views = {
    status: function (payload) {
      var task = payload.task;
      return kv([
        ['Slug', task.slug],
        ['State', badge(task.state)],
        ['Phase', task.phase],
        ['Intent', task.intent],
        ['Profile', task.profile],
        ['Spec mode', task.specMode],
        ['Pipeline index', task.pipelineIndex],
        ['Current agent', task.currentAgent],
        ['Awaiting human gate', task.awaitingHumanGate ? 'yes' : 'no'],
        ['Gate', task.gateState],
        ['Stack / platform', [task.stack, task.platform].filter(Boolean).join(' / ')],
        ['Start', formatDate(task.startAt)],
        ['End', formatDate(task.endAt)],
        ['Duration', formatDuration(task.durationMs)],
        ['Updated', formatDate(task.updatedAt)],
        ['Projected', formatDate(task.projectedAt)],
        ['Last seen', formatDate(task.lastSeenAt)],
        ['Absent', task.absentAt ? formatDate(task.absentAt) : 'no'],
        ['Routing', payload.routing && payload.routing.summary ? payload.routing.summary : '—']
      ]);
    },
    stats: function (payload) {
      var counts = payload.counts || {};
      return kv([
        ['Events', counts.events],
        ['Attempts', counts.attempts],
        ['Gates', counts.gates],
        ['Prompts', counts.prompts],
        ['Documents', counts.documents],
        ['Has prompt', payload.hasPrompt ? 'yes' : 'no']
      ]);
    },
    pipeline: function (payload) {
      var rows = payload.steps.map(function (step) {
        return [
          step.index,
          step.label,
          step.agents.join(', '),
          step.state,
          step.dependsOn.join(', '),
          step.taskIds.join(', '),
          step.writeScopes.join(', ')
        ];
      });
      return miniTable(['#', 'Step', 'Agents', 'State', 'Depends on', 'Tasks', 'Write scopes'], rows);
    },
    durations: function (payload) {
      var byAgent = payload.byAgent.map(function (entry) {
        return [entry.agent, entry.attempts, formatDuration(entry.durationMs)];
      });
      var byStep = payload.byStep.map(function (entry) {
        return [entry.stepIndex, entry.attempts, formatDuration(entry.durationMs)];
      });
      var wrapper = document.createElement('div');
      wrapper.appendChild(kv([['Total attempt time', formatDuration(payload.totalAttemptDurationMs)]]));
      wrapper.appendChild(miniTable(['Agent', 'Attempts', 'Duration'], byAgent));
      wrapper.appendChild(miniTable(['Step', 'Attempts', 'Duration'], byStep));
      return wrapper;
    },
    attempts: function (payload) {
      var rows = payload.items.map(function (attempt) {
        return [
          attempt.agent,
          attempt.role,
          attempt.stepIndex,
          attempt.attempt,
          formatDate(attempt.startedAt),
          formatDate(attempt.finishedAt),
          formatDuration(attempt.durationMs),
          attempt.outcome
        ];
      });
      return miniTable(['Agent', 'Role', 'Step', 'Attempt', 'Started', 'Finished', 'Duration', 'Outcome'], rows);
    },
    gates: function (payload) {
      var rows = payload.items.map(function (gate) {
        return [formatDate(gate.startedAt), formatDate(gate.endedAt), formatDuration(gate.durationMs), gate.startEventId];
      });
      return miniTable(['Started', 'Ended', 'Duration', 'Start event'], rows);
    },
    artifacts: function (payload) {
      var rows = payload.items.map(function (artifact) {
        return [
          artifact.id,
          artifact.producer,
          artifact.status,
          artifact.outcome,
          artifact.acceptanceCriteriaIds.join(', '),
          artifact.paths.authoritative.join(', '),
          artifact.paths.evidence.join(', '),
          artifact.summary
        ];
      });
      return miniTable(['Id', 'Producer', 'Status', 'Outcome', 'AC ids', 'Authoritative', 'Evidence', 'Summary'], rows);
    },
    documents: function (payload) {
      var wrapper = document.createElement('div');
      wrapper.appendChild(miniTable(['Path', 'Bytes', 'Media type', 'SHA-256', 'Omitted', 'Parse error'], payload.items.map(function (document) {
        return [document.path, document.bytes, document.mediaType, document.sha256 ? document.sha256.slice(0, 12) : '—', document.contentOmitted, document.parseError];
      })));
      var preview = document.createElement('pre');
      preview.className = 'document-preview';
      preview.hidden = true;
      var buttons = document.createElement('div');
      buttons.className = 'actions';
      payload.items.slice(0, 40).forEach(function (document) {
        if (!document.isText || document.contentOmitted) return;
        var open = text('button', 'Open ' + document.path);
        open.type = 'button';
        open.addEventListener('click', function () {
          openDocument(state.slug, document.path, preview);
        });
        buttons.appendChild(open);
      });
      wrapper.appendChild(buttons);
      wrapper.appendChild(preview);
      return wrapper;
    },
    metrics: function (payload) {
      var wrapper = document.createElement('div');
      var counts = Object.keys(payload.eventCounts).sort().map(function (type) {
        return [type, payload.eventCounts[type]];
      });
      wrapper.appendChild(kv([
        ['Run id', payload.runId],
        ['Total attempt time', formatDuration(payload.totalAttemptDurationMs)]
      ]));
      wrapper.appendChild(miniTable(['Event type', 'Count'], counts));
      return wrapper;
    },
    prompts: function (payload) {
      var wrapper = document.createElement('div');
      if (!payload.prompt) {
        wrapper.appendChild(text('p', 'No prompt recorded for this task.'));
        return wrapper;
      }
      var entries = [payload.prompt].concat(payload.log || []);
      entries.forEach(function (entry) {
        var title = text('h4', (entry.kind === 'prompt' ? 'Prompt' : 'Prompt log #' + entry.seq) + ' — ' + (entry.command || entry.source || 'user'));
        var meta = text('p', (entry.capturedAt || '') + ' · ' + entry.bytes + ' bytes · ' + (entry.language || 'unknown'));
        var pre = text('pre', entry.content);
        wrapper.appendChild(title);
        wrapper.appendChild(meta);
        wrapper.appendChild(pre);
      });
      return wrapper;
    }
  };

  var openDocument = function (slug, path, preview) {
    var url = '/api/v1/tasks/' + encodeURIComponent(slug) + '/document?path=' + encodeURIComponent(path);
    preview.hidden = false;
    preview.textContent = 'Loading…';
    request(url).then(function (document) {
      preview.textContent = document.content + (document.truncated ? '\\n… truncated at ' + document.limit + ' bytes of ' + document.totalBytes : '');
    }).catch(function (error) {
      var described = describeError(error);
      preview.textContent = described.code + ': ' + described.message;
    });
  };

  var renderSection = function (section, payload) {
    var body = section.querySelector('.panel-body');
    clear(body);
    var view = section.getAttribute('data-view');
    var render = views[view];
    if (!render) {
      body.appendChild(text('p', 'No renderer for ' + view));
      return;
    }
    body.appendChild(render(payload));
  };

  var loadSection = function (section, slug) {
    var endpoint = section.getAttribute('data-endpoint').replace('{slug}', encodeURIComponent(slug));
    var body = section.querySelector('.panel-body');
    clear(body);
    body.appendChild(text('p', 'Loading…', 'section-state'));
    return cached(endpoint)
      .then(function (payload) {
        renderSection(section, payload);
      })
      .catch(function (error) {
        var described = describeError(error);
        clear(body);
        body.appendChild(text('p', described.code + ': ' + described.message, 'section-error'));
      });
  };

  var openDetail = function (slug) {
    state.slug = slug;
    cache = {};
    byId('view-list').hidden = true;
    byId('view-detail').hidden = false;
    byId('link-export').href = '/api/v1/tasks/' + encodeURIComponent(slug) + '/export';
    writeUrl();
    var sections = document.querySelectorAll('#view-detail [data-endpoint]');
    Array.prototype.forEach.call(sections, function (section) {
      // Prompt text is the most sensitive content: it is fetched only when the
      // disclosure is opened, not on every detail view.
      var disclosure = section.closest ? section.closest('details') : null;
      if (disclosure && !disclosure.open) {
        var onOpen = function () {
          if (!disclosure.open) return;
          disclosure.removeEventListener('toggle', onOpen);
          loadSection(section, slug);
        };
        disclosure.addEventListener('toggle', onOpen);
        return;
      }
      loadSection(section, slug);
    });
    request('/api/v1/tasks/' + encodeURIComponent(slug))
      .then(function (payload) {
        document.title = payload.task.slug + ' — agent team projection';
      })
      .catch(function (error) {
        var described = describeError(error);
        var heading = byId('detail-heading');
        heading.textContent = 'Task not found';
        showError(error);
        var panel = byId('detail-status');
        clear(panel.querySelector('.panel-body'));
        panel.querySelector('.panel-body').appendChild(text('p', described.code + ': ' + described.message, 'section-error'));
      });
  };

  var showList = function () {
    state.slug = '';
    byId('view-detail').hidden = true;
    byId('view-list').hidden = false;
    document.title = 'Agent team projection';
    writeUrl();
  };

  var applyFilters = function (event) {
    if (event) event.preventDefault();
    state.offset = 0;
    showList();
    loadList();
  };

  var loadMore = function () {
    if (state.offset + PAGE_SIZE >= state.total) return;
    state.offset += PAGE_SIZE;
    loadList();
  };

  var rescan = function () {
    if (!confirm('Re-read task files into the local database? Task files are not changed.')) return;
    var button = byId('rescan');
    button.disabled = true;
    button.textContent = 'Rescanning…';
    request('/api/v1/sync', { method: 'POST' })
      .then(function (result) {
        byId('banner').hidden = false;
        byId('banner').textContent = 'Rescan ' + (result.mode || 'full') + ': inserted ' + result.inserted + ', updated ' + result.updated + ', unchanged ' + result.unchanged + ', failed ' + result.failed;
        return state.slug ? openDetail(state.slug) : loadList();
      })
      .catch(function (error) {
        showError(error);
      })
      .then(function () {
        button.disabled = false;
        button.textContent = 'Rescan';
      });
  };

  var health = function () {
    request('/health')
      .then(function (payload) {
        if (payload.status !== 'ok') {
          byId('banner').hidden = false;
          byId('banner').textContent = 'Projection degraded: schema ' + payload.db.schemaVersion + ', search ' + payload.db.search;
        }
      })
      .catch(function (error) {
        var described = describeError(error);
        byId('banner').hidden = false;
        byId('banner').textContent = 'Projection degraded — ' + described.code + ': ' + described.message;
      });
  };

  var bind = function () {
    var filters = byId('filters');
    if (filters) filters.addEventListener('submit', applyFilters);
    var apply = byId('apply');
    if (apply) apply.addEventListener('click', applyFilters);
    var reset = byId('reset');
    if (reset) reset.addEventListener('click', function () {
      filters.reset();
      state.offset = 0;
      showList();
      loadList();
    });
    var more = byId('load-more');
    if (more) more.addEventListener('click', loadMore);
    var re = byId('rescan');
    if (re) re.addEventListener('click', rescan);
  };

  var start = function () {
    bind();
    health();
    var slug = applyUrlState();
    if (slug) openDetail(slug);
    else loadList();
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
`;
