(function () {
  'use strict';

  window.Sacer = window.Sacer || {};
  Sacer.views = Sacer.views || {};

  function icon(name) {
    const ic = Sacer.icons && Sacer.icons[name];
    if (!ic) return '';
    return typeof ic === 'function' ? ic() : ic;
  }

  const THEME_SWATCHES = [
    { name: 'Purple', hue: 262 },
    { name: 'Rose', hue: 330 },
    { name: 'Emerald', hue: 158 },
    { name: 'Amber', hue: 38 },
    { name: 'Cobalt', hue: 215 },
    { name: 'Coral', hue: 8 }
  ];

  function ensureStyles() {
    if (typeof document === 'undefined' || !document.head) return;
    if (document.getElementById('sacer-settings-styles')) return;

    const style = document.createElement('style');
    style.id = 'sacer-settings-styles';
    style.textContent = `
      .settings-mode-toggle {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
        margin-bottom: 14px;
      }
      .settings-mode-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        padding: 10px 12px;
        border-radius: var(--radius-sm, 12px);
        border: 1px solid var(--border);
        background: var(--glass-soft);
        color: var(--text-sec);
        font: inherit;
        font-size: 0.86rem;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.16s ease, border-color 0.16s ease, color 0.16s ease;
      }
      .settings-mode-btn.active {
        background: var(--accent-soft);
        border-color: var(--accent);
        color: var(--text);
      }
      .settings-hue-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 8px;
        font-size: 0.84rem;
        color: var(--text-sec);
      }
      .settings-hue-val {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 0.8rem;
        color: var(--accent-bright);
        font-weight: 600;
      }
      .settings-hue-slider {
        -webkit-appearance: none;
        appearance: none;
        width: 100%;
        height: 12px;
        border-radius: 999px;
        background: linear-gradient(to right,
          hsl(0, 90%, 60%),
          hsl(60, 90%, 60%),
          hsl(120, 90%, 60%),
          hsl(180, 90%, 60%),
          hsl(240, 90%, 60%),
          hsl(300, 90%, 60%),
          hsl(360, 90%, 60%)
        );
        outline: none;
        cursor: pointer;
        margin-bottom: 14px;
      }
      .settings-hue-slider::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 22px;
        height: 22px;
        border-radius: 50%;
        background: #ffffff;
        border: 3px solid var(--accent);
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
        cursor: pointer;
      }
      .settings-hue-slider::-moz-range-thumb {
        width: 22px;
        height: 22px;
        border-radius: 50%;
        background: #ffffff;
        border: 3px solid var(--accent);
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
        cursor: pointer;
      }
      .settings-swatches {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
      }
      .settings-swatch-btn {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 8px 10px;
        border-radius: var(--radius-sm, 12px);
        border: 1px solid var(--border);
        background: var(--glass-soft);
        color: var(--text-sec);
        font: inherit;
        font-size: 0.8rem;
        font-weight: 500;
        cursor: pointer;
        transition: border-color 0.16s ease, background 0.16s ease, color 0.16s ease;
      }
      .settings-swatch-btn.active {
        border-color: var(--accent);
        background: var(--accent-soft);
        color: var(--text);
      }
      .settings-swatch-dot {
        width: 14px;
        height: 14px;
        border-radius: 50%;
        flex-shrink: 0;
        box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.25);
      }
      .settings-groups-list {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-bottom: 12px;
      }
      .settings-group-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 8px 6px 12px;
        border-radius: 999px;
        border: 1px solid var(--border);
        background: var(--glass-soft);
        color: var(--text);
        font-size: 0.82rem;
        font-weight: 500;
      }
      .settings-group-del {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 20px;
        height: 20px;
        border-radius: 50%;
        border: none;
        background: transparent;
        color: var(--muted);
        cursor: pointer;
        padding: 0;
        transition: background 0.15s ease, color 0.15s ease;
      }
      .settings-group-del:hover {
        background: rgba(251, 113, 133, 0.16);
        color: var(--danger);
      }
      .settings-group-del svg {
        width: 13px;
        height: 13px;
      }
      .settings-group-add {
        display: flex;
        gap: 8px;
        align-items: center;
      }
      .settings-group-add .form-control {
        flex: 1;
        min-width: 0;
      }
    `;
    document.head.appendChild(style);
  }

  function getSavedTheme() {
    let mode = 'dark';
    let hue = 262;
    try {
      mode = localStorage.getItem('sacer_theme_mode') === 'light' ? 'light' : 'dark';
      const rawHue = Number(localStorage.getItem('sacer_theme_hue'));
      if (Number.isFinite(rawHue)) {
        hue = Math.max(0, Math.min(360, Math.round(rawHue)));
      }
    } catch (_) {}
    return { mode, hue };
  }

  function renderAppearanceSection() {
    const { mode, hue } = getSavedTheme();
    return `
      <section class="glass-card" style="padding:16px;margin-bottom:16px;">
        <div style="display:flex;align-items:center;gap:8px;font-size:0.78rem;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:var(--muted);margin-bottom:12px;">
          ${icon('palette')} <span>Appearance & Themes</span>
        </div>

        <div class="settings-mode-toggle" role="group" aria-label="Theme mode">
          <button type="button" class="settings-mode-btn${mode === 'dark' ? ' active' : ''}" data-theme-mode="dark">
            ${icon('moon')} <span>Dark</span>
          </button>
          <button type="button" class="settings-mode-btn${mode === 'light' ? ' active' : ''}" data-theme-mode="light">
            ${icon('sun')} <span>Light</span>
          </button>
        </div>

        <div class="settings-hue-head">
          <span>Accent Hue</span>
          <span class="settings-hue-val" id="settingsHueVal">${hue}°</span>
        </div>
        <input
          type="range"
          id="settingsHueSlider"
          class="settings-hue-slider"
          min="0"
          max="360"
          value="${hue}"
          aria-label="Accent hue spectrum"
        />

        <div class="settings-swatches" id="settingsThemeSwatches">
          ${THEME_SWATCHES.map((s) => `
            <button type="button" class="settings-swatch-btn${s.hue === hue ? ' active' : ''}" data-swatch-hue="${s.hue}">
              <span class="settings-swatch-dot" style="background:hsl(${s.hue}, 85%, 60%);"></span>
              <span>${esc(s.name)}</span>
            </button>
          `).join('')}
        </div>
      </section>
    `;
  }

  function renderGroupsSection(groups) {
    return `
      <section class="glass-card" style="padding:16px;margin-bottom:16px;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
          <span style="font-size:0.78rem;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:var(--muted);">
            Circle Groups
          </span>
          <span style="font-size:0.78rem;color:var(--text-sec);">
            ${groups.length} ${groups.length === 1 ? 'group' : 'groups'}
          </span>
        </div>

        <div class="settings-groups-list" id="settingsGroupsList">
          ${groups.map((g) => `
            <span class="settings-group-chip">
              <span>${esc(g)}</span>
              <button type="button" class="settings-group-del" data-remove-group="${esc(g)}" aria-label="Remove ${esc(g)}" title="Remove group">
                ${icon('close')}
              </button>
            </span>
          `).join('')}
        </div>

        <form class="settings-group-add" id="settingsAddGroupForm">
          <input
            type="text"
            id="settingsNewGroupInput"
            class="form-control"
            maxlength="32"
            placeholder="New group name (e.g. Gym, College)"
            aria-label="New group name"
          />
          <button type="submit" class="btn btn-primary btn-sm">
            ${icon('plus')} Add
          </button>
        </form>
      </section>
    `;
  }

  function esc(str) {
    return Sacer.utils && Sacer.utils.esc ? Sacer.utils.esc(str) : String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function buildOfflineSummaryMarkdown(people, reminders) {
    const today = Sacer.utils.todayISO();
    const lines = [
      '# Sacer — My Circle Summary',
      `Exported: ${today}`,
      `People: ${people.length} · Custom Reminders: ${reminders.length}`,
      ''
    ];

    const personNameMap = new Map();
    for (const p of people) {
      if (p && p.id) personNameMap.set(p.id, p.name);
    }

    if (people.length === 0) {
      lines.push('_No people saved in your Circle yet._', '');
    }

    for (const p of people) {
      lines.push(`---`);
      lines.push(`## ${p.name}`);
      const meta = [p.relation, p.category].filter(Boolean).join(' · ');
      if (meta) lines.push(`*${meta}*`);
      if (p.birthday) lines.push(`- **Birthday:** ${p.birthday}`);
      if (p.anniversary) lines.push(`- **Anniversary:** ${p.anniversary}`);
      if (p.bio) lines.push(`- **About:** ${p.bio}`);

      const likes = (p.likes || []).map((l) => (typeof l === 'string' ? l : l.text)).filter(Boolean);
      const dislikes = (p.dislikes || []).map((d) => (typeof d === 'string' ? d : d.text)).filter(Boolean);
      if (likes.length) lines.push(`- **Likes:** ${likes.join(', ')}`);
      if (dislikes.length) lines.push(`- **Dislikes:** ${dislikes.join(', ')}`);

      if (p.memories && p.memories.length) {
        lines.push('', '### Memories');
        for (const m of p.memories) {
          const head = [m.date, m.mood].filter(Boolean).join(' · ');
          lines.push(`- ${head ? `[${head}] ` : ''}${m.text || ''}`);
        }
      }

      if (p.reactions && p.reactions.length) {
        lines.push('', '### Reactions');
        for (const r of p.reactions) {
          const head = [r.date, r.mood].filter(Boolean).join(' · ');
          lines.push(`- ${head ? `[${head}] ` : ''}**Situation:** ${r.situation || ''} → **Reaction:** ${r.reaction || ''}`);
        }
      }

      if (p.messages && p.messages.length) {
        lines.push('', '### Saved Messages & Quotes');
        for (const msg of p.messages) {
          const ctx = msg.context ? ` (${msg.context})` : '';
          lines.push(`- "${msg.text || ''}"${ctx}${msg.date ? ` — ${msg.date}` : ''}`);
        }
      }

      if (p.numbers && p.numbers.length) {
        lines.push('', '### Numbers & Scores');
        for (const n of p.numbers) {
          lines.push(`- **${n.label || 'Value'}:** ${n.value ?? ''}${n.note ? ` (${n.note})` : ''}`);
        }
      }

      if (p.notes && p.notes.trim()) {
        lines.push('', '### Notes', p.notes.trim());
      }

      lines.push('');
    }

    if (reminders.length) {
      lines.push('---', '## Custom Reminders');
      for (const r of reminders) {
        const who = r.personId ? personNameMap.get(r.personId) : '';
        const meta = [r.date, r.time, r.repeat && r.repeat !== 'none' ? r.repeat : '', who].filter(Boolean).join(' · ');
        lines.push(`- [${r.done ? 'x' : ' '}] **${r.title}** (${meta})${r.note ? ` — ${r.note}` : ''}`);
      }
      lines.push('');
    }

    return lines.join('\n');
  }

  function renderInstallCard() {
    const pwa = Sacer.pwa || {};
    const standalone = pwa.isStandalone && pwa.isStandalone();
    const canInstall = pwa.canInstall && pwa.canInstall();
    const isIOS = pwa.isIOS && pwa.isIOS();
    const isFileProto = typeof location !== 'undefined' && location.protocol === 'file:';

    if (standalone) {
      return `
        <section class="install-card glass-card" style="padding:16px;margin-bottom:16px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
            <div>
              <div style="font-weight:600;font-size:0.98rem;color:var(--text);">Sacer App</div>
              <div style="font-size:0.82rem;color:var(--muted);margin-top:3px;">Running offline in standalone mode.</div>
            </div>
            <span class="pill active" style="background:rgba(52,211,153,0.16);border-color:rgba(52,211,153,0.4);color:var(--success);">
              ${icon('check')} Installed on Home Screen
            </span>
          </div>
        </section>
      `;
    }

    if (canInstall) {
      return `
        <section class="install-card glass-card" style="padding:16px;margin-bottom:16px;">
          <div style="font-weight:600;font-size:0.98rem;color:var(--text);">Install Sacer</div>
          <p style="margin:6px 0 14px;font-size:0.83rem;color:var(--muted);line-height:1.45;">
            Add Sacer to your home screen for instant launch, full-screen focus, and 100% offline access.
          </p>
          <button type="button" class="btn btn-primary" id="settingsInstallBtn">
            ${icon('download')} Install Sacer App
          </button>
        </section>
      `;
    }

    if (isIOS) {
      return `
        <section class="install-card glass-card" style="padding:16px;margin-bottom:16px;">
          <div style="font-weight:600;font-size:0.98rem;color:var(--text);">Install on iPhone / iPad</div>
          <p style="margin:6px 0 10px;font-size:0.83rem;color:var(--muted);line-height:1.45;">
            Install Sacer to your Home Screen in two quick steps:
          </p>
          <ol style="margin:0;padding-left:18px;font-size:0.84rem;color:var(--text-sec);line-height:1.6;">
            <li>Tap the <strong>Share</strong> icon in Safari's toolbar.</li>
            <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
          </ol>
        </section>
      `;
    }

    return `
      <section class="install-card glass-card" style="padding:16px;margin-bottom:16px;">
        <div style="font-weight:600;font-size:0.98rem;color:var(--text);">Install Sacer (Add to Home Screen)</div>
        <p style="margin:6px 0 0;font-size:0.83rem;color:var(--muted);line-height:1.45;">
          ${isFileProto
            ? 'Opened directly as a file. Launch via Start-Sacer.bat (localhost) or HTTPS to enable one-tap Install App and offline Service Worker caching.'
            : 'Open over localhost or HTTPS to install, or use Browser Menu → Install App / Add to Home Screen.'}
        </p>
      </section>
    `;
  }

  function renderNotificationsSection() {
    const supported = 'Notification' in window;
    const perm = supported ? Notification.permission : 'unsupported';

    let badgeText = 'Not Enabled';
    let badgeColor = 'var(--text-sec)';
    let actionHtml = `<button type="button" class="btn btn-primary btn-sm" id="settingsEnableNotifBtn">${icon('bell')} Enable</button>`;

    if (!supported) {
      badgeText = 'Unavailable';
      badgeColor = 'var(--muted)';
      actionHtml = '';
    } else if (perm === 'granted') {
      badgeText = 'Granted';
      badgeColor = 'var(--success)';
      actionHtml = `<button type="button" class="btn btn-ghost btn-sm" id="settingsTestNotifBtn">${icon('bell')} Test</button>`;
    } else if (perm === 'denied') {
      badgeText = 'Blocked';
      badgeColor = 'var(--danger)';
      actionHtml = '';
    }

    return `
      <section class="glass-card" style="padding:16px;margin-bottom:16px;">
        <div style="font-size:0.78rem;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:var(--muted);margin-bottom:10px;">
          Notifications
        </div>
        <div class="setting-row" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <div>
            <div style="font-weight:600;font-size:0.92rem;color:var(--text);">Birthday & Reminder Alerts</div>
            <div style="font-size:0.8rem;color:${badgeColor};margin-top:2px;">Status: ${esc(badgeText)}</div>
          </div>
          ${actionHtml}
        </div>
        <p style="margin:10px 0 0;font-size:0.78rem;color:var(--muted);line-height:1.45;">
          ${perm === 'denied'
            ? 'Unblock notifications in your browser site settings for Sacer to receive alerts.'
            : 'Reminders notify while the app/browser is open and whenever you open Sacer on a due day.'}
        </p>
      </section>
    `;
  }

  function openRestoreSheet(parsed, fileName, container) {
    const peopleCount = parsed.people.length;
    const remCount = Array.isArray(parsed.reminders) ? parsed.reminders.length : 0;
    const exportedLabel = parsed.exportedAt ? parsed.exportedAt.slice(0, 10) : 'Unknown date';

    const html = `
      <div>
        <p style="margin:0 0 14px;font-size:0.88rem;color:var(--text-sec);line-height:1.5;">
          Ready to restore <strong>${esc(fileName)}</strong><br />
          <span style="color:var(--muted);font-size:0.82rem;">
            ${peopleCount} ${peopleCount === 1 ? 'person' : 'people'} · ${remCount} ${remCount === 1 ? 'reminder' : 'reminders'} · Exported ${esc(exportedLabel)}
          </span>
        </p>

        <div style="display:flex;flex-direction:column;gap:10px;">
          <button type="button" class="btn btn-primary" id="restoreMergeBtn">
            Merge with Existing Circle
          </button>
          <button type="button" class="btn btn-danger" id="restoreReplaceBtn">
            Replace All Current Data
          </button>
          <button type="button" class="btn btn-ghost" id="restoreCancelBtn">
            Cancel
          </button>
        </div>
      </div>
    `;

    Sacer.ui.openSheet(html, {
      title: 'Restore Backup',
      onReady: (bodyEl) => {
        bodyEl.querySelector('#restoreCancelBtn').addEventListener('click', () => Sacer.ui.closeSheet());

        bodyEl.querySelector('#restoreMergeBtn').addEventListener('click', async () => {
          try {
            await Sacer.db.importAll(parsed, 'merge');
            Sacer.ui.closeSheet();
            await Sacer.ui.updateReminderBadge();
            Sacer.utils.toast('Backup merged ✓');
            await render(container);
          } catch (_) {
            Sacer.utils.toast('Could not restore backup');
          }
        });

        bodyEl.querySelector('#restoreReplaceBtn').addEventListener('click', async () => {
          Sacer.ui.closeSheet();
          const confirmed = await Sacer.ui.confirmDialog({
            title: 'Replace all data?',
            message: 'Your current Circle and reminders will be replaced with this backup file.',
            confirmText: 'Replace',
            danger: true
          });
          if (!confirmed) return;

          try {
            await Sacer.db.importAll(parsed, 'replace');
            await Sacer.db.setMeta('notifiedToday', { date: '', ids: [] });
            await Sacer.ui.updateReminderBadge();
            Sacer.utils.toast('Backup restored ✓');
            await render(container);
          } catch (_) {
            Sacer.utils.toast('Could not restore backup');
          }
        });
      }
    });
  }

  async function render(container) {
    if (!container) return;
    ensureStyles();
    const [people, reminders, groups] = await Promise.all([
      Sacer.db.getAllPeople(),
      Sacer.db.getAllReminders(),
      typeof Sacer.db.getGroups === 'function' ? Sacer.db.getGroups() : Promise.resolve([])
    ]);

    container.innerHTML = `
      <div class="settings-view">
        ${renderInstallCard()}
        ${renderAppearanceSection()}
        ${renderGroupsSection(groups)}
        ${renderNotificationsSection()}

        <section class="glass-card" style="padding:16px;margin-bottom:16px;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
            <span style="font-size:0.78rem;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:var(--muted);">
              Backup & Portable Data
            </span>
            <span style="font-size:0.78rem;color:var(--text-sec);">
              ${people.length} ${people.length === 1 ? 'person' : 'people'} · ${reminders.length} reminders
            </span>
          </div>

          <div style="display:flex;flex-direction:column;gap:10px;">
            <button type="button" class="btn btn-primary" id="settingsExportJsonBtn">
              ${icon('download')} Download Backup (.json)
            </button>
            <button type="button" class="btn btn-ghost" id="settingsImportJsonBtn">
              ${icon('upload')} Restore from Backup (.json)
            </button>
            <input type="file" id="settingsImportInput" accept=".json,application/json" style="display:none;" />
            <button type="button" class="btn btn-ghost" id="settingsExportMdBtn">
              ${icon('note')} Download Offline Summary (.md)
            </button>
          </div>
          <p style="margin:10px 0 0;font-size:0.78rem;color:var(--muted);line-height:1.45;">
            Backups include all people, photos, memories, notes, and reminders so you can move devices anytime.
          </p>
        </section>

        <section class="glass-card" style="padding:16px;margin-bottom:16px;">
          <div style="font-size:0.78rem;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:var(--muted);margin-bottom:12px;">
            Circle Tools
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;">
            <button type="button" class="btn btn-ghost" id="settingsSeedBtn">
              ${icon('sparkles')} Load Sample Circle
            </button>
            <button type="button" class="btn btn-danger" id="settingsClearBtn">
              ${icon('trash')} Clear All Data
            </button>
          </div>
        </section>

        <section class="glass-card" style="padding:16px;text-align:center;">
          <div style="display:inline-flex;align-items:center;gap:6px;font-weight:600;font-size:0.9rem;color:var(--text);">
            ${icon('lock')} About Sacer
          </div>
          <p style="margin:6px 0 0;font-size:0.82rem;color:var(--text-sec);">
            Version 1.0 · 100% Offline · Stored locally on your device.
          </p>
          <p style="margin:4px 0 0;font-size:0.76rem;color:var(--muted);">
            Private by design — no accounts, no servers, no network calls.
          </p>
        </section>

        <section class="glass-card" style="padding:16px;margin-bottom:16px;">
          <div style="font-size:0.78rem;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:var(--muted);margin-bottom:12px;">
            Security
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;">
            <button type="button" class="btn btn-ghost" id="settingsChangePinBtn">
              ${icon('lock')} Change PIN
            </button>
            <button type="button" class="btn btn-ghost" id="settingsRemovePinBtn">
              ${icon('trash')} Remove PIN Protection
            </button>
          </div>
          <p style="margin:10px 0 0;font-size:0.78rem;color:var(--muted);line-height:1.45;">
            Your PIN is hashed and stored only on this device. Auto-locks after 5 minutes.
          </p>
        </section>
      </div>
    `;

    // Appearance & Themes
    const hueSlider = container.querySelector('#settingsHueSlider');
    const hueValEl = container.querySelector('#settingsHueVal');
    const modeButtons = container.querySelectorAll('[data-theme-mode]');
    const swatchButtons = container.querySelectorAll('[data-swatch-hue]');

    const applyAndPersistTheme = (nextMode, nextHue) => {
      const applied = Sacer.ui && typeof Sacer.ui.applyTheme === 'function'
        ? Sacer.ui.applyTheme(nextMode, nextHue)
        : { mode: nextMode === 'light' ? 'light' : 'dark', hue: Number(nextHue) || 262 };

      try {
        localStorage.setItem('sacer_theme_mode', applied.mode);
        localStorage.setItem('sacer_theme_hue', String(applied.hue));
      } catch (_) {}

      modeButtons.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.themeMode === applied.mode);
      });
      if (hueSlider) hueSlider.value = String(applied.hue);
      if (hueValEl) hueValEl.textContent = `${applied.hue}°`;
      swatchButtons.forEach((btn) => {
        btn.classList.toggle('active', Number(btn.dataset.swatchHue) === applied.hue);
      });
    };

    modeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const current = getSavedTheme();
        applyAndPersistTheme(btn.dataset.themeMode, current.hue);
      });
    });

    if (hueSlider) {
      hueSlider.addEventListener('input', () => {
        const current = getSavedTheme();
        applyAndPersistTheme(current.mode, hueSlider.value);
      });
    }

    swatchButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const current = getSavedTheme();
        applyAndPersistTheme(current.mode, btn.dataset.swatchHue);
      });
    });

    // Circle Groups
    const addGroupForm = container.querySelector('#settingsAddGroupForm');
    const newGroupInput = container.querySelector('#settingsNewGroupInput');
    if (addGroupForm && newGroupInput && typeof Sacer.db.saveGroups === 'function') {
      addGroupForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = newGroupInput.value.trim();
        if (!name) {
          Sacer.utils.toast('Enter a group name');
          newGroupInput.focus();
          return;
        }
        const exists = groups.some((g) => g.toLowerCase() === name.toLowerCase());
        if (exists) {
          Sacer.utils.toast('Group already exists');
          newGroupInput.focus();
          return;
        }
        await Sacer.db.saveGroups([...groups, name]);
        Sacer.utils.toast('Group added ✓');
        await render(container);
      });
    }

    const groupsListEl = container.querySelector('#settingsGroupsList');
    if (groupsListEl && typeof Sacer.db.saveGroups === 'function') {
      groupsListEl.addEventListener('click', async (e) => {
        const delBtn = e.target.closest('[data-remove-group]');
        if (!delBtn) return;
        const targetGroup = delBtn.dataset.removeGroup;
        if (groups.length <= 1) {
          Sacer.utils.toast('Keep at least one group');
          return;
        }
        const nextGroups = groups.filter((g) => g !== targetGroup);
        await Sacer.db.saveGroups(nextGroups);
        Sacer.utils.toast('Group removed');
        await render(container);
      });
    }

    // Install button
    const installBtn = container.querySelector('#settingsInstallBtn');
    if (installBtn && Sacer.pwa && Sacer.pwa.promptInstall) {
      installBtn.addEventListener('click', async () => {
        const res = await Sacer.pwa.promptInstall();
        if (res === 'accepted' || (res && res.outcome === 'accepted')) {
          Sacer.utils.toast('Installing Sacer ✓');
        }
        await render(container);
      });
    }

    // Notifications buttons
    const enableNotifBtn = container.querySelector('#settingsEnableNotifBtn');
    if (enableNotifBtn) {
      enableNotifBtn.addEventListener('click', async () => {
        try {
          const perm = await Notification.requestPermission();
          if (perm === 'granted') {
            Sacer.utils.toast('Notifications enabled ✓');
            if (Sacer.views.reminders && Sacer.views.reminders.checkAndNotify) {
              await Sacer.views.reminders.checkAndNotify();
            }
          } else if (perm === 'denied') {
            Sacer.utils.toast('Notifications blocked by browser');
          }
          await render(container);
        } catch (_) {
          Sacer.utils.toast('Unable to request permission');
        }
      });
    }

    const testNotifBtn = container.querySelector('#settingsTestNotifBtn');
    if (testNotifBtn) {
      testNotifBtn.addEventListener('click', async () => {
        const options = {
          body: 'Notifications are ready for your Circle reminders.',
          icon: './icons/icon-192.png',
          badge: './icons/icon-192.png',
          tag: 'sacer-settings-test'
        };
        let sent = false;
        try {
          if ('serviceWorker' in navigator) {
            const reg = await navigator.serviceWorker.getRegistration().catch(() => null);
            if (reg && reg.active && typeof reg.showNotification === 'function') {
              await reg.showNotification('Sacer — Test Notification', options);
              sent = true;
            }
          }
        } catch (_) {}
        if (!sent) {
          try {
            new Notification('Sacer — Test Notification', options);
            sent = true;
          } catch (_) {}
        }
        Sacer.utils.toast(sent ? 'Test notification sent ✓' : 'Notification blocked');
      });
    }

    // Export JSON
    container.querySelector('#settingsExportJsonBtn').addEventListener('click', async () => {
      const payload = await Sacer.db.exportAll();
      const filename = `sacer-backup-${Sacer.utils.todayISO()}.json`;
      downloadFile(filename, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
      Sacer.utils.toast('Backup downloaded ✓');
    });

    // Import JSON
    const importBtn = container.querySelector('#settingsImportJsonBtn');
    const importInput = container.querySelector('#settingsImportInput');
    importBtn.addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', async () => {
      const file = importInput.files && importInput.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (!parsed || !Array.isArray(parsed.people)) {
          Sacer.utils.toast('Invalid Sacer backup file');
          importInput.value = '';
          return;
        }
        openRestoreSheet(parsed, file.name, container);
      } catch (_) {
        Sacer.utils.toast('Could not read JSON backup');
      } finally {
        importInput.value = '';
      }
    });

    // Export readable summary (.md)
    container.querySelector('#settingsExportMdBtn').addEventListener('click', async () => {
      const [latestPeople, latestReminders] = await Promise.all([
        Sacer.db.getAllPeople(),
        Sacer.db.getAllReminders()
      ]);
      const md = buildOfflineSummaryMarkdown(latestPeople, latestReminders);
      const filename = `sacer-circle-${Sacer.utils.todayISO()}.md`;
      downloadFile(filename, md, 'text/markdown;charset=utf-8');
      Sacer.utils.toast('Offline summary downloaded ✓');
    });

    // Load Sample Circle
    container.querySelector('#settingsSeedBtn').addEventListener('click', async () => {
      if (people.length > 0) {
        const ok = await Sacer.ui.confirmDialog({
          title: 'Load sample circle?',
          message: 'Adds 3 sample people and 2 sample reminders alongside your current circle.',
          confirmText: 'Load Samples'
        });
        if (!ok) return;
      }
      await Sacer.db.seedDemoData();
      await Sacer.ui.updateReminderBadge();
      Sacer.utils.toast('Sample circle loaded ✓');
      await render(container);
    });

    // Change PIN
    const changePinBtn = container.querySelector('#settingsChangePinBtn');
    if (changePinBtn) {
      changePinBtn.addEventListener('click', () => {
        if (typeof window._sacerShowPinSetup === 'function') {
          window._sacerShowPinSetup();
        } else {
          Sacer.utils.toast('Reload the app to change PIN');
        }
      });
    }

    // Remove PIN
    const removePinBtn = container.querySelector('#settingsRemovePinBtn');
    if (removePinBtn) {
      removePinBtn.addEventListener('click', async () => {
        const ok = await Sacer.ui.confirmDialog({
          title: 'Remove PIN?',
          message: 'Anyone with access to this device will be able to open Sacer without a PIN.',
          confirmText: 'Remove PIN',
          cancelText: 'Keep PIN',
          danger: true
        });
        if (!ok) return;
        localStorage.removeItem('sacer_pin_hash');
        localStorage.removeItem('sacer_pin_set');
        Sacer.utils.toast('PIN removed — Sacer is now unlocked');
      });
    }

    // Clear All Data (double confirmDialog danger: true)
    container.querySelector('#settingsClearBtn').addEventListener('click', async () => {
      const first = await Sacer.ui.confirmDialog({
        title: 'Clear all data?',
        message: 'This removes every person, memory, photo, note, and reminder stored in Sacer.',
        confirmText: 'Continue',
        danger: true
      });
      if (!first) return;

      const second = await Sacer.ui.confirmDialog({
        title: 'Delete everything permanently?',
        message: 'This cannot be undone unless you saved a JSON backup first.',
        confirmText: 'Delete All',
        danger: true
      });
      if (!second) return;

      await Sacer.db.clearAll();
      await Sacer.db.setMeta('notifiedToday', { date: '', ids: [] });
      await Sacer.ui.updateReminderBadge();
      Sacer.utils.toast('All data cleared');
      await render(container);
    });
  }

  Sacer.views.settings = {
    render
  };
})();
