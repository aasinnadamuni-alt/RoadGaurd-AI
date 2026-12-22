// ============================================================
// RoadGuard AI - Shared UI Helpers
// ============================================================

window.UI = {
  toast(message, type = 'info') {
    let wrap = document.getElementById('toast-container');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'toast-container';
      wrap.className = 'toast-container';
      document.body.appendChild(wrap);
    }
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    wrap.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 3400);
  },

  escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  },

  formatDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  },

  priorityBadge(priority, score) {
    const cls = priority === 'High' ? 'badge-high' : priority === 'Medium' ? 'badge-medium' : 'badge-low';
    const label = score != null ? `${priority} (${score})` : priority;
    return `<span class="badge ${cls}">● ${label}</span>`;
  },

  authBadge(status, score) {
    const isFake = status === 'Likely Fake' || status === 'Confirmed Fake';
    const isReal = status === 'Real' || status === 'Verified Real';
    const cls = isFake ? 'badge-fake' : isReal ? 'badge-real' : 'badge-suspicious';
    const icon = isFake ? '⚠' : isReal ? '✓' : '?';
    const label = score != null ? `${icon} ${status} (${score}%)` : `${icon} ${status}`;
    return `<span class="badge ${cls}">${label}</span>`;
  },

  statusBadge(status) {
    const safe = this.escapeHtml(status || 'Submitted');
    return `<span class="badge badge-status ${safe}">${safe}</span>`;
  },

  deptName(id) {
    const found = (window.APP_CONFIG.DEPARTMENTS || []).find(d => d.id === id);
    return found ? found.name : 'Unassigned';
  },

  renderModeBanner() {
    const el = document.getElementById('mode-banner');
    if (!el) return;
    if (window.Backend.isLive) {
      el.className = 'mode-banner live';
      el.innerHTML = `<span class="mode-dot"></span><span><strong>Supabase Live Mode Connected</strong> — Real-time Auth, PostgreSQL DB &amp; Storage active.</span>`;
    } else {
      el.className = 'mode-banner';
      el.innerHTML = `<span class="mode-dot"></span><span><strong>Interactive Demo Mode</strong> — Running locally with sample geospatial data. Add Supabase keys in <code>js/config.js</code> for live cloud DB &amp; Auth.</span>`;
    }
  }
};
