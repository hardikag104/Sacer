(function () {
  'use strict';

  window.Sacer = window.Sacer || {};
  Sacer.views = Sacer.views || {};

  function icon(name) {
    const ic = Sacer.icons && Sacer.icons[name];
    if (!ic) return '';
    return typeof ic === 'function' ? ic() : ic;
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
    const [people, reminders] = await Promise.all([
      Sacer.db.getAllPeople(),
      Sacer.db.getAllReminders()
    ]);

    container.innerHTML = `
      <div class="settings-view">
        ${renderInstallCard()}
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
