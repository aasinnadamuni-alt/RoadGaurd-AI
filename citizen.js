// ============================================================
// RoadGuard AI - Citizen Portal Logic
// Handles OpenStreetMap GPS pin picker, photo upload,
// AI damage severity & Real vs Fake scan, submission & tracking.
// ============================================================

document.addEventListener('DOMContentLoaded', async () => {
  UI.renderModeBanner();

  // Populate damage type dropdown
  const typeSelect = document.getElementById('cmp-type');
  (window.APP_CONFIG.DAMAGE_TYPES || []).forEach(t => {
    const opt = document.createElement('option');
    opt.value = t;
    opt.textContent = t;
    typeSelect.appendChild(opt);
  });

  // Resolve current user (if none in Demo Mode, auto-start demo citizen session)
  let user = await Backend.getCurrentUser();
  if (!user && !Backend.isLive) {
    user = await Backend.demoLogin('citizen');
  }
  if (!user) {
    window.location.href = 'index.html';
    return;
  }
  document.getElementById('user-name').textContent = user.full_name || user.email;

  document.getElementById('logout-btn').addEventListener('click', async () => {
    await Backend.signOut();
    window.location.href = 'index.html';
  });

  // ---- Initialize OpenStreetMap Pin Picker (Leaflet) ----
  const [defLat, defLng] = window.APP_CONFIG.DEFAULT_MAP_CENTER || [17.385, 78.4867];
  const map = L.map('picker-map').setView([defLat, defLng], 13);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19
  }).addTo(map);

  const marker = L.marker([defLat, defLng], { draggable: true }).addTo(map);
  const latInput = document.getElementById('cmp-lat');
  const lngInput = document.getElementById('cmp-lng');
  const addrInput = document.getElementById('cmp-address');

  function setCoordinates(lat, lng, shouldReverse = true) {
    const fixedLat = Number(lat).toFixed(6);
    const fixedLng = Number(lng).toFixed(6);
    latInput.value = fixedLat;
    lngInput.value = fixedLng;
    marker.setLatLng([lat, lng]);
    if (shouldReverse) reverseGeocode(lat, lng);
  }

  async function reverseGeocode(lat, lng) {
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=17`,
        { headers: { 'Accept-Language': 'en' } }
      );
      if (resp.ok) {
        const data = await resp.json();
        if (data.display_name) {
          addrInput.value = data.display_name.split(',').slice(0, 4).join(',').trim();
        }
      }
    } catch {
      // Offline / rate-limited fallback keeps manual address intact
    }
  }

  setCoordinates(defLat, defLng, false);

  map.on('click', (e) => setCoordinates(e.latlng.lat, e.latlng.lng, true));
  marker.on('dragend', () => {
    const p = marker.getLatLng();
    setCoordinates(p.lat, p.lng, true);
  });

  document.getElementById('locate-btn').addEventListener('click', () => {
    if (!navigator.geolocation) {
      UI.toast('Geolocation is not supported by your browser.', 'warning');
      return;
    }
    UI.toast('Detecting your GPS location...', 'info');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        map.setView([latitude, longitude], 16);
        setCoordinates(latitude, longitude, true);
        UI.toast('GPS location pinned accurately!', 'success');
      },
      () => UI.toast('Could not access GPS. Please click the map to pin location.', 'warning'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });

  // ---- Photo Upload & AI Scan ----
  const dropzone = document.getElementById('dropzone');
  const photoInput = document.getElementById('photo-input');
  const preview = document.getElementById('photo-preview');
  const placeholder = document.getElementById('dropzone-placeholder');
  const photoMeta = document.getElementById('photo-meta');
  const scanningBox = document.getElementById('ai-scanning');
  const aiResultBox = document.getElementById('ai-result');

  let selectedFile = null;
  let lastScan = null;

  dropzone.addEventListener('click', () => photoInput.click());
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  });
  photoInput.addEventListener('change', () => {
    if (photoInput.files && photoInput.files[0]) {
      handleFile(photoInput.files[0]);
    }
  });

  async function handleFile(file) {
    if (!file.type.startsWith('image/')) {
      UI.toast('Please upload a valid image file (JPG, PNG, WebP).', 'error');
      return;
    }
    selectedFile = file;
    lastScan = null;
    placeholder.style.display = 'none';
    preview.src = URL.createObjectURL(file);
    preview.style.display = 'block';
    photoMeta.textContent = `${file.name} • ${(file.size / 1024).toFixed(0)} KB`;

    await runAIScan();
  }

  async function runAIScan() {
    if (!selectedFile) return;
    scanningBox.style.display = 'flex';
    aiResultBox.style.display = 'none';

    try {
      const existingHashes = await Backend.getExistingHashes();
      // Small visual pause so users see the AI scanner working clearly
      await new Promise(r => setTimeout(r, 650));

      const result = await AIScanner.scanImage(selectedFile, {
        lat: latInput.value,
        lng: lngInput.value,
        hintType: typeSelect.value,
        description: document.getElementById('cmp-desc').value,
        existingHashes
      });

      lastScan = result;

      // Auto-fill GPS pin if photo EXIF has GPS coordinates
      if (result.exif_metadata?.gpsLat && result.exif_metadata?.gpsLng) {
        map.setView([result.exif_metadata.gpsLat, result.exif_metadata.gpsLng], 15);
        setCoordinates(result.exif_metadata.gpsLat, result.exif_metadata.gpsLng, true);
        UI.toast('GPS coordinates auto-extracted from photo EXIF!', 'success');
      }

      renderAIResult(result);
    } catch (err) {
      console.error(err);
      UI.toast('AI scan failed. You can still retry uploading the photo.', 'error');
    } finally {
      scanningBox.style.display = 'none';
    }
  }

  // Re-run scan when category hint changes after upload
  typeSelect.addEventListener('change', () => {
    if (selectedFile) runAIScan();
  });

  function renderAIResult(res) {
    const isFake = res.authenticity_status === 'Likely Fake';
    const panelCls = isFake ? 'ai-panel fake' : res.priority === 'High' ? 'ai-panel high' : 'ai-panel';
    const barColor = window.APP_CONFIG.PRIORITY_COLORS[res.priority] || '#2563eb';
    const authBarColor = isFake ? '#7c3aed' : res.authenticity_status === 'Suspicious' ? '#f59e0b' : '#10b981';

    const checksHtml = (res.authenticity_checks || []).map(c => {
      const icon = c.status === 'pass' ? '✓' : c.status === 'warn' ? '!' : '✕';
      return `<li><span class="check-icon ${c.status}">${icon}</span><div><strong>${UI.escapeHtml(c.label)}:</strong> ${UI.escapeHtml(c.detail)}</div></li>`;
    }).join('');

    aiResultBox.className = panelCls;
    aiResultBox.innerHTML = `
      <div class="ai-scan-header">
        <strong>🤖 AI Priority &amp; Authenticity Report</strong>
        <div class="badge-row" style="margin:0;">
          ${UI.priorityBadge(res.priority, res.risk_score)}
          ${UI.authBadge(res.authenticity_status, res.authenticity_score)}
        </div>
      </div>

      <div style="font-size:0.82rem; color:var(--text-muted); margin-bottom:8px;">
        <strong>Detected Damage:</strong> ${UI.escapeHtml(res.damage_type)} •
        <strong>AI Confidence:</strong> ${res.ai_confidence}% •
        <strong>Recommended Dept:</strong> ${UI.escapeHtml(UI.deptName(res.recommended_department))}
      </div>

      <div style="font-size:0.78rem; font-weight:600;">Risk Score: ${res.risk_score}/100</div>
      <div class="score-bar"><div class="score-bar-fill" style="width:${res.risk_score}%; background:${barColor};"></div></div>

      <div style="font-size:0.78rem; font-weight:600;">Authenticity Score (Real vs. Fake): ${res.authenticity_score}%</div>
      <div class="score-bar"><div class="score-bar-fill" style="width:${res.authenticity_score}%; background:${authBarColor};"></div></div>

      ${isFake ? `<div class="alert alert-warning" style="margin:8px 0;"><strong>⚠ Heads up:</strong> This photo looks suspicious or edited. You may submit it, but Admins will manually verify before dispatching a repair crew.</div>` : ''}

      <ul class="check-list">${checksHtml}</ul>
    `;
    aiResultBox.style.display = 'block';
  }

  // ---- Submit Complaint ----
  document.getElementById('complaint-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!selectedFile || !lastScan) {
      UI.toast('Please upload a road damage photo so the AI bot can scan it first.', 'warning');
      return;
    }

    const submitBtn = document.getElementById('submit-btn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting complaint...';

    try {
      const photoUrl = await Backend.uploadPhoto(selectedFile, lastScan.dataUrl);
      const created = await Backend.createComplaint({
        citizen_id: user.id,
        citizen_name: user.full_name || user.email,
        citizen_email: user.email,
        title: document.getElementById('cmp-title').value.trim(),
        description: document.getElementById('cmp-desc').value.trim(),
        damage_type: lastScan.damage_type,
        photo_url: photoUrl,
        image_hash: lastScan.image_hash,
        latitude: parseFloat(latInput.value),
        longitude: parseFloat(lngInput.value),
        address: addrInput.value.trim() || `${latInput.value}, ${lngInput.value}`,
        priority: lastScan.priority,
        risk_score: lastScan.risk_score,
        ai_confidence: lastScan.ai_confidence,
        ai_summary: lastScan.ai_summary,
        authenticity_status: lastScan.authenticity_status,
        authenticity_score: lastScan.authenticity_score,
        authenticity_checks: lastScan.authenticity_checks,
        exif_metadata: lastScan.exif_metadata
      });

      UI.toast(`Complaint ${created.tracking_code} submitted with ${created.priority} priority!`, 'success');

      // Reset form
      e.target.reset();
      selectedFile = null;
      lastScan = null;
      preview.style.display = 'none';
      placeholder.style.display = 'block';
      photoMeta.textContent = '';
      aiResultBox.style.display = 'none';
      setCoordinates(defLat, defLng, false);

      await loadMyComplaints();
    } catch (err) {
      console.error(err);
      UI.toast(err.message || 'Could not submit complaint.', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = '🚀 Submit Complaint to Municipal Admin';
    }
  });

  // ---- Load & Render My Complaints ----
  const myList = document.getElementById('my-complaints-list');
  const myCount = document.getElementById('my-count');
  const myFilter = document.getElementById('my-filter');
  let cachedMine = [];

  async function loadMyComplaints() {
    try {
      cachedMine = await Backend.getComplaints({ citizenOnly: true, userId: user.id });
      renderMyComplaints();
    } catch (err) {
      myList.innerHTML = `<div class="alert alert-error">Failed to load complaints: ${UI.escapeHtml(err.message)}</div>`;
    }
  }

  function renderStepper(status) {
    if (status === 'Rejected') {
      return `
        <div class="stepper">
          <div class="stepper-step done"><div class="stepper-dot"></div>Submitted</div>
          <div class="stepper-step rejected"><div class="stepper-dot"></div>Rejected / Fake</div>
        </div>`;
    }
    const flow = ['Submitted', 'AI Verified', 'Assigned', 'In Progress', 'Resolved'];
    const curIdx = flow.indexOf(status);
    return `
      <div class="stepper">
        ${flow.map((s, i) => {
          const cls = i < curIdx ? 'done' : i === curIdx ? 'active' : '';
          return `<div class="stepper-step ${cls}"><div class="stepper-dot"></div>${s}</div>`;
        }).join('')}
      </div>`;
  }

  function renderMyComplaints() {
    const filter = myFilter.value;
    const rows = filter ? cachedMine.filter(c => c.status === filter) : cachedMine;
    myCount.textContent = rows.length;

    if (!rows.length) {
      myList.innerHTML = `<div class="empty-state"><strong>No complaints found</strong>Submit a road damage photo on the left to start tracking.</div>`;
      return;
    }

    myList.innerHTML = rows.map(c => `
      <div class="complaint-item">
        <div class="complaint-item-top">
          <img class="complaint-thumb" src="${c.photo_url}" alt="Road damage" />
          <div class="complaint-meta">
            <div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;">
              <h4>${UI.escapeHtml(c.title)}</h4>
              <span style="font-size:0.75rem; font-weight:700; color:var(--text-light);">${UI.escapeHtml(c.tracking_code)}</span>
            </div>
            <p>📍 ${UI.escapeHtml(c.address || `${c.latitude}, ${c.longitude}`)}</p>
            <p>🏢 <strong>Department:</strong> ${UI.escapeHtml(UI.deptName(c.department_id))} • 🕒 ${UI.formatDate(c.created_at)}</p>
            <div class="badge-row">
              ${UI.priorityBadge(c.priority, c.risk_score)}
              ${UI.authBadge(c.authenticity_status, c.authenticity_score)}
              ${UI.statusBadge(c.status)}
            </div>
            ${c.admin_remarks ? `<p style="margin-top:6px; background:#f8fafc; padding:6px 8px; border-radius:6px; border:1px solid var(--border);"><strong>Admin note:</strong> ${UI.escapeHtml(c.admin_remarks)}</p>` : ''}
          </div>
        </div>
        ${renderStepper(c.status)}
      </div>
    `).join('');
  }

  myFilter.addEventListener('change', renderMyComplaints);
  await loadMyComplaints();
});
