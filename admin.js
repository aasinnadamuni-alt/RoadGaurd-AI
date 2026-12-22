// ============================================================
// RoadGuard AI - Admin Geospatial Dashboard Controller
// Color-coded OpenStreetMap markers, Chart.js analytics,
// AI-prioritized queue, Real/Fake verification & dept routing.
// ============================================================

document.addEventListener('DOMContentLoaded', async () => {
  UI.renderModeBanner();

  let user = await Backend.getCurrentUser();
  if (!user && !Backend.isLive) {
    user = await Backend.demoLogin('admin');
  }
  if (!user) {
    window.location.href = 'index.html';
    return;
  }
  if (Backend.isLive && user.role !== 'admin') {
    UI.toast('Admin role required. Redirecting to Citizen Portal.', 'error');
    setTimeout(() => { window.location.href = 'citizen.html'; }, 1200);
    return;
  }
  document.getElementById('user-name').textContent = user.full_name || user.email;

  if (!Backend.isLive) {
    document.getElementById('reset-demo-btn').style.display = 'inline-flex';
  }

  document.getElementById('logout-btn').addEventListener('click', async () => {
    await Backend.signOut();
    window.location.href = 'index.html';
  });

  // Populate department dropdowns
  const fDept = document.getElementById('f-dept');
  const mDept = document.getElementById('m-dept');
  mDept.innerHTML = `<option value="">Unassigned</option>`;
  (window.APP_CONFIG.DEPARTMENTS || []).forEach(d => {
    const o1 = document.createElement('option');
    o1.value = d.id;
    o1.textContent = d.name;
    fDept.appendChild(o1);

    const o2 = document.createElement('option');
    o2.value = d.id;
    o2.textContent = d.name;
    mDept.appendChild(o2);
  });

  // ---- Initialize OpenStreetMap (Leaflet) ----
  const [defLat, defLng] = window.APP_CONFIG.DEFAULT_MAP_CENTER || [17.385, 78.4867];
  const map = L.map('admin-map').setView([defLat, defLng], window.APP_CONFIG.DEFAULT_MAP_ZOOM || 12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19
  }).addTo(map);
  const markerLayer = L.layerGroup().addTo(map);

  function markerColor(c) {
    if (c.authenticity_status === 'Likely Fake' || c.authenticity_status === 'Confirmed Fake') return '#7c3aed';
    if (c.priority === 'High') return '#ef4444';
    if (c.priority === 'Medium') return '#f59e0b';
    return '#10b981';
  }

  function createColoredPin(color, isFlagged) {
    return L.divIcon({
      className: 'custom-osm-pin',
      html: `<div style="
        width:26px;height:26px;border-radius:50% 50% 50% 0;
        background:${color};border:3px solid #fff;
        transform:rotate(-45deg);
        box-shadow:0 3px 10px rgba(0,0,0,0.32);
        display:flex;align-items:center;justify-content:center;
      "><span style="transform:rotate(45deg);color:#fff;font-size:11px;font-weight:800;">${isFlagged ? '!' : ''}</span></div>`,
      iconSize: [26, 26],
      iconAnchor: [13, 26],
      popupAnchor: [0, -24]
    });
  }

  // ---- State & Charts ----
  let allComplaints = [];
  let activeComplaintId = null;
  const charts = {};

  function upsertChart(key, canvasId, config) {
    if (charts[key]) charts[key].destroy();
    const ctx = document.getElementById(canvasId).getContext('2d');
    charts[key] = new Chart(ctx, config);
  }

  async function refresh() {
    try {
      allComplaints = await Backend.getComplaints();
      renderKPIs(allComplaints);
      renderCharts(allComplaints);
      applyFiltersAndRender();
    } catch (err) {
      UI.toast('Failed to load complaints: ' + err.message, 'error');
    }
  }

  function renderKPIs(list) {
    const total = list.length;
    const high = list.filter(c => c.priority === 'High').length;
    const medium = list.filter(c => c.priority === 'Medium').length;
    const low = list.filter(c => c.priority === 'Low').length;
    const fake = list.filter(c => ['Likely Fake', 'Confirmed Fake', 'Suspicious'].includes(c.authenticity_status)).length;
    const resolved = list.filter(c => c.status === 'Resolved').length;
    const pct = total ? Math.round((resolved / total) * 100) : 0;

    document.getElementById('kpi-total').textContent = total;
    document.getElementById('kpi-high').textContent = high;
    document.getElementById('kpi-medium').textContent = medium;
    document.getElementById('kpi-low').textContent = low;
    document.getElementById('kpi-fake').textContent = fake;
    document.getElementById('kpi-resolved').textContent = `${pct}%`;
    document.getElementById('kpi-resolved-sub').textContent = `${resolved} of ${total} completed`;
  }

  function renderMap(list) {
    markerLayer.clearLayers();
    const bounds = [];

    list.forEach(c => {
      if (c.latitude == null || c.longitude == null) return;
      const isFlagged = c.authenticity_status === 'Likely Fake' || c.authenticity_status === 'Confirmed Fake';
      const color = markerColor(c);
      const m = L.marker([c.latitude, c.longitude], { icon: createColoredPin(color, isFlagged) });
      m.bindPopup(`
        <div style="min-width:210px;font-family:Inter,sans-serif;">
          <img src="${c.photo_url}" style="width:100%;height:105px;object-fit:cover;border-radius:8px;margin-bottom:6px;" />
          <div style="font-weight:700;font-size:0.88rem;margin-bottom:3px;">${UI.escapeHtml(c.title)}</div>
          <div style="font-size:0.76rem;color:#475569;margin-bottom:5px;">
            ${UI.escapeHtml(c.tracking_code)} • ${UI.escapeHtml(c.damage_type)}
          </div>
          <div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:8px;">
            ${UI.priorityBadge(c.priority, c.risk_score)}
            ${UI.authBadge(c.authenticity_status)}
          </div>
          <button onclick="window.openManageModal('${c.id}')" style="width:100%;background:#1d4ed8;color:#fff;border:none;padding:6px;border-radius:6px;font-weight:600;cursor:pointer;">
            Inspect &amp; Assign Dept
          </button>
        </div>
      `);
      m.addTo(markerLayer);
      bounds.push([c.latitude, c.longitude]);
    });

    if (bounds.length) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    }
  }

  document.getElementById('fit-map-btn').addEventListener('click', () => {
    renderMap(getFilteredList());
  });

  function renderPriorityQueue(list) {
    const queue = document.getElementById('priority-queue');
    const pending = list.filter(c => c.status !== 'Resolved' && c.status !== 'Rejected').slice(0, 8);
    if (!pending.length) {
      queue.innerHTML = `<div class="empty-state"><strong>All clear!</strong>No unresolved issues matching current filters.</div>`;
      return;
    }
    queue.innerHTML = pending.map(c => {
      const isFake = ['Likely Fake', 'Confirmed Fake'].includes(c.authenticity_status);
      const cls = isFake ? 'fake' : c.priority === 'High' ? '' : c.priority === 'Medium' ? 'medium' : 'low';
      return `
        <div class="queue-item ${cls}" onclick="window.openManageModal('${c.id}')">
          <div style="display:flex;justify-content:space-between;gap:6px;align-items:center;">
            <div class="queue-item-title">${UI.escapeHtml(c.title)}</div>
            <span class="risk-score-pill" style="color:${markerColor(c)};">${c.risk_score}</span>
          </div>
          <div class="queue-item-sub">
            ${UI.escapeHtml(c.tracking_code)} • ${UI.escapeHtml(UI.deptName(c.department_id))} • ${UI.escapeHtml(c.authenticity_status)}
          </div>
        </div>
      `;
    }).join('');
  }

  function renderTable(list) {
    const tbody = document.getElementById('complaints-tbody');
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="empty-state">No complaints match your filters.</td></tr>`;
      return;
    }
    tbody.innerHTML = list.map(c => `
      <tr>
        <td>
          <img class="tbl-thumb" src="${c.photo_url}" alt="Photo" onclick="window.openManageModal('${c.id}')" />
        </td>
        <td>
          <div style="font-weight:700;">${UI.escapeHtml(c.title)}</div>
          <div style="font-size:0.76rem;color:var(--text-light);">
            ${UI.escapeHtml(c.tracking_code)} • ${UI.escapeHtml(c.damage_type)} • by ${UI.escapeHtml(c.citizen_name)}
          </div>
        </td>
        <td>${UI.priorityBadge(c.priority, c.risk_score)}</td>
        <td>${UI.authBadge(c.authenticity_status, c.authenticity_score)}</td>
        <td style="font-size:0.82rem;">${UI.escapeHtml(UI.deptName(c.department_id))}</td>
        <td>${UI.statusBadge(c.status)}</td>
        <td>
          <button type="button" class="btn btn-primary btn-sm" onclick="window.openManageModal('${c.id}')">Manage</button>
        </td>
      </tr>
    `).join('');
  }

  function renderCharts(list) {
    const commonOpts = { responsive: true, maintainAspectRatio: false };

    // 1. Risk Priority Distribution
    upsertChart('priority', 'chart-priority', {
      type: 'doughnut',
      data: {
        labels: ['High Risk', 'Medium Risk', 'Low Risk'],
        datasets: [{
          data: [
            list.filter(c => c.priority === 'High').length,
            list.filter(c => c.priority === 'Medium').length,
            list.filter(c => c.priority === 'Low').length
          ],
          backgroundColor: ['#ef4444', '#f59e0b', '#10b981'],
          borderWidth: 2,
          borderColor: '#fff'
        }]
      },
      options: { ...commonOpts, plugins: { legend: { position: 'bottom' } } }
    });

    // 2. Complaints by Damage Type
    const typeCounts = {};
    list.forEach(c => { typeCounts[c.damage_type] = (typeCounts[c.damage_type] || 0) + 1; });
    upsertChart('type', 'chart-type', {
      type: 'bar',
      data: {
        labels: Object.keys(typeCounts),
        datasets: [{
          label: 'Reports',
          data: Object.values(typeCounts),
          backgroundColor: '#2563eb',
          borderRadius: 6
        }]
      },
      options: {
        ...commonOpts,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } }
      }
    });

    // 3. Real vs. Fake Photo Audit
    const realCount = list.filter(c => ['Real', 'Verified Real'].includes(c.authenticity_status)).length;
    const suspCount = list.filter(c => c.authenticity_status === 'Suspicious').length;
    const fakeCount = list.filter(c => ['Likely Fake', 'Confirmed Fake'].includes(c.authenticity_status)).length;
    upsertChart('auth', 'chart-auth', {
      type: 'doughnut',
      data: {
        labels: ['Real / Verified', 'Suspicious', 'Likely / Confirmed Fake'],
        datasets: [{
          data: [realCount, suspCount, fakeCount],
          backgroundColor: ['#10b981', '#f59e0b', '#7c3aed'],
          borderWidth: 2,
          borderColor: '#fff'
        }]
      },
      options: { ...commonOpts, plugins: { legend: { position: 'bottom' } } }
    });

    // 4. Department Workload
    const depts = window.APP_CONFIG.DEPARTMENTS || [];
    const deptLabels = depts.map(d => d.name.replace(' Dept', ''));
    const deptData = depts.map(d => list.filter(c => c.department_id === d.id).length);
    deptLabels.push('Unassigned');
    deptData.push(list.filter(c => !c.department_id).length);

    upsertChart('dept', 'chart-dept', {
      type: 'bar',
      data: {
        labels: deptLabels,
        datasets: [{
          label: 'Assigned Issues',
          data: deptData,
          backgroundColor: [...depts.map(d => d.color), '#94a3b8'],
          borderRadius: 6
        }]
      },
      options: {
        ...commonOpts,
        indexAxis: 'y',
        plugins: { legend: { display: false } },
        scales: { x: { beginAtZero: true, ticks: { stepSize: 1 } } }
      }
    });

    // 5. Status Breakdown
    const statuses = window.APP_CONFIG.STATUSES || [];
    upsertChart('status', 'chart-status', {
      type: 'bar',
      data: {
        labels: statuses,
        datasets: [{
          label: 'Complaints',
          data: statuses.map(s => list.filter(c => c.status === s).length),
          backgroundColor: ['#64748b', '#8b5cf6', '#6366f1', '#2563eb', '#10b981', '#ef4444'],
          borderRadius: 6
        }]
      },
      options: {
        ...commonOpts,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } }
      }
    });
  }

  // ---- Filtering ----
  function getFilteredList() {
    const q = document.getElementById('f-search').value.trim().toLowerCase();
    const pr = document.getElementById('f-priority').value;
    const au = document.getElementById('f-auth').value;
    const st = document.getElementById('f-status').value;
    const dp = document.getElementById('f-dept').value;

    return allComplaints.filter(c => {
      if (q && !`${c.tracking_code} ${c.title} ${c.address} ${c.citizen_name} ${c.damage_type}`.toLowerCase().includes(q)) return false;
      if (pr && c.priority !== pr) return false;
      if (au === 'real' && !['Real', 'Verified Real'].includes(c.authenticity_status)) return false;
      if (au === 'flagged' && !['Suspicious', 'Likely Fake', 'Confirmed Fake'].includes(c.authenticity_status)) return false;
      if (st && c.status !== st) return false;
      if (dp === 'unassigned' && c.department_id) return false;
      if (dp && dp !== 'unassigned' && c.department_id !== dp) return false;
      return true;
    }).sort((a, b) => (b.risk_score || 0) - (a.risk_score || 0));
  }

  function applyFiltersAndRender() {
    const filtered = getFilteredList();
    renderMap(filtered);
    renderPriorityQueue(filtered);
    renderTable(filtered);
  }

  ['f-search', 'f-priority', 'f-auth', 'f-status', 'f-dept'].forEach(id => {
    document.getElementById(id).addEventListener('input', applyFiltersAndRender);
    document.getElementById(id).addEventListener('change', applyFiltersAndRender);
  });

  // ---- Manage Modal ----
  const modal = document.getElementById('manage-modal');
  function closeModal() { modal.classList.remove('open'); activeComplaintId = null; }
  document.getElementById('m-close').addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

  window.openManageModal = function (id) {
    const c = allComplaints.find(x => x.id === id);
    if (!c) return;
    activeComplaintId = c.id;

    document.getElementById('m-title').textContent = c.title;
    document.getElementById('m-photo').src = c.photo_url;
    document.getElementById('m-badges').innerHTML =
      `${UI.priorityBadge(c.priority, c.risk_score)} ${UI.authBadge(c.authenticity_status, c.authenticity_score)} ${UI.statusBadge(c.status)}`;
    document.getElementById('m-summary').textContent = c.ai_summary || c.description || '';

    const checksEl = document.getElementById('m-checks');
    const checks = c.authenticity_checks || [];
    checksEl.innerHTML = checks.length
      ? checks.map(ch => `<li><span class="check-icon ${ch.status}">${ch.status === 'pass' ? '✓' : ch.status === 'warn' ? '!' : '✕'}</span><div><strong>${UI.escapeHtml(ch.label)}:</strong> ${UI.escapeHtml(ch.detail)}</div></li>`).join('')
      : `<li><span class="check-icon warn">!</span><div>No automated forensic details recorded.</div></li>`;

    document.getElementById('m-code').textContent = c.tracking_code;
    document.getElementById('m-citizen').textContent = `${c.citizen_name} (${c.citizen_email})`;
    document.getElementById('m-type').textContent = c.damage_type;
    document.getElementById('m-address').textContent = c.address || '—';
    document.getElementById('m-coords').textContent = `${Number(c.latitude).toFixed(5)}, ${Number(c.longitude).toFixed(5)}`;
    document.getElementById('m-date').textContent = UI.formatDate(c.created_at);

    document.getElementById('m-priority').value = c.priority;
    document.getElementById('m-auth').value = c.authenticity_status;
    document.getElementById('m-dept').value = c.department_id || '';
    document.getElementById('m-status').value = c.status;
    document.getElementById('m-remarks').value = c.admin_remarks || '';

    modal.classList.add('open');
  };

  document.getElementById('m-verify-real').addEventListener('click', () => {
    document.getElementById('m-auth').value = 'Verified Real';
    if (document.getElementById('m-status').value === 'Submitted' || document.getElementById('m-status').value === 'Rejected') {
      document.getElementById('m-status').value = 'AI Verified';
    }
    UI.toast('Marked as Verified Real. Click "Save Updates" to apply.', 'info');
  });

  document.getElementById('m-mark-fake').addEventListener('click', () => {
    document.getElementById('m-auth').value = 'Confirmed Fake';
    document.getElementById('m-status').value = 'Rejected';
    document.getElementById('m-dept').value = '';
    if (!document.getElementById('m-remarks').value.trim()) {
      document.getElementById('m-remarks').value = 'Rejected after admin photo verification: image appears edited, recycled, or location mismatch.';
    }
    UI.toast('Marked as Fake & Rejected. Click "Save Updates" to confirm.', 'warning');
  });

  document.getElementById('m-save').addEventListener('click', async () => {
    if (!activeComplaintId) return;
    const dept = document.getElementById('m-dept').value || null;
    let status = document.getElementById('m-status').value;
    if (dept && (status === 'Submitted' || status === 'AI Verified')) {
      status = 'Assigned';
    }

    const patch = {
      priority: document.getElementById('m-priority').value,
      authenticity_status: document.getElementById('m-auth').value,
      department_id: dept,
      status,
      admin_remarks: document.getElementById('m-remarks').value.trim()
    };

    try {
      await Backend.updateComplaint(activeComplaintId, patch);
      UI.toast('Complaint updated successfully!', 'success');
      closeModal();
      await refresh();
    } catch (err) {
      UI.toast('Failed to save update: ' + err.message, 'error');
    }
  });

  // ---- Export CSV ----
  document.getElementById('export-csv-btn').addEventListener('click', () => {
    const rows = getFilteredList();
    if (!rows.length) return UI.toast('No rows to export.', 'warning');
    const headers = ['TrackingCode', 'Title', 'DamageType', 'Priority', 'RiskScore', 'Authenticity', 'AuthScore', 'Status', 'Department', 'Latitude', 'Longitude', 'Address', 'Citizen', 'CreatedAt'];
    const csv = [
      headers.join(','),
      ...rows.map(c => [
        c.tracking_code, c.title, c.damage_type, c.priority, c.risk_score,
        c.authenticity_status, c.authenticity_score, c.status, UI.deptName(c.department_id),
        c.latitude, c.longitude, c.address, c.citizen_name, c.created_at
      ].map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `roadguard-complaints-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    UI.toast('CSV report downloaded!', 'success');
  });

  // ---- Reset Demo Data ----
  document.getElementById('reset-demo-btn').addEventListener('click', async () => {
    Backend.resetDemoData();
    UI.toast('Demo sample data restored!', 'success');
    await refresh();
  });

  await refresh();
});
