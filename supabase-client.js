// ============================================================
// RoadGuard AI - Unified Supabase & Local Demo Backend
// Automatically uses Supabase when SUPABASE_URL & SUPABASE_ANON_KEY
// are set in js/config.js. Otherwise persists seamlessly in localStorage.
// ============================================================

window.Backend = (function () {
  const cfg = window.APP_CONFIG || {};
  const isLive = Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);
  let sb = null;

  if (isLive) {
    sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  }

  const LS_SESSION = 'roadguard_demo_session';
  const LS_COMPLAINTS = 'roadguard_demo_complaints_v1';

  // Generate crisp SVG road-damage illustration data URLs for demo seed data
  function roadSvg(bgTop, bgRoad, label, color, style) {
    let damageGraphic = '';
    if (style === 'pothole') {
      damageGraphic = `
        <ellipse cx="220" cy="175" rx="78" ry="34" fill="#1e293b" stroke="#0f172a" stroke-width="5"/>
        <ellipse cx="222" cy="178" rx="54" ry="20" fill="#0b1120"/>
        <path d="M135 168 L110 152 M298 180 L332 192 M210 140 L205 118" stroke="#0f172a" stroke-width="3" fill="none"/>`;
    } else if (style === 'sinkhole') {
      damageGraphic = `
        <ellipse cx="220" cy="172" rx="95" ry="44" fill="#090d16" stroke="#dc2626" stroke-width="5"/>
        <ellipse cx="220" cy="176" rx="70" ry="30" fill="#020617"/>
        <path d="M120 150 L95 130 M315 155 L348 135 M180 214 L160 236 M270 212 L292 238" stroke="#f87171" stroke-width="3"/>`;
    } else if (style === 'water') {
      damageGraphic = `
        <ellipse cx="220" cy="178" rx="125" ry="36" fill="#38bdf8" opacity="0.65"/>
        <ellipse cx="205" cy="180" rx="85" ry="20" fill="#0284c7" opacity="0.5"/>
        <ellipse cx="230" cy="174" rx="44" ry="8" fill="#e0f2fe" opacity="0.55"/>`;
    } else if (style === 'crack') {
      damageGraphic = `
        <path d="M90 225 L165 182 L210 190 L255 148 L335 138 M210 190 L240 228 M165 182 L145 142" stroke="#0f172a" stroke-width="4.5" fill="none" stroke-linecap="round"/>`;
    } else if (style === 'divider') {
      damageGraphic = `
        <rect x="85" y="150" width="90" height="36" rx="4" fill="#facc15" stroke="#1e293b" stroke-width="3"/>
        <rect x="215" y="160" width="95" height="34" rx="4" fill="#e2e8f0" stroke="#1e293b" stroke-width="3" transform="rotate(14 260 175)"/>
        <polygon points="180,185 205,165 215,190" fill="#cbd5e1" stroke="#334155" stroke-width="2"/>`;
    } else {
      damageGraphic = `
        <rect x="115" y="110" width="210" height="115" rx="8" fill="#7c3aed" opacity="0.22" stroke="#7c3aed" stroke-width="4" stroke-dasharray="10 6"/>
        <text x="220" y="172" text-anchor="middle" font-family="Arial" font-size="18" font-weight="bold" fill="#5b21b6">SUSPICIOUS / EDITED</text>`;
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="260" viewBox="0 0 440 260">
      <rect width="440" height="110" fill="${bgTop}"/>
      <rect y="110" width="440" height="150" fill="${bgRoad}"/>
      <line x1="0" y1="110" x2="440" y2="110" stroke="#cbd5e1" stroke-width="4"/>
      <line x1="20" y1="185" x2="80" y2="185" stroke="#f8fafc" stroke-width="5" stroke-dasharray="28 24" opacity="0.5"/>
      <line x1="340" y1="185" x2="420" y2="185" stroke="#f8fafc" stroke-width="5" stroke-dasharray="28 24" opacity="0.5"/>
      ${damageGraphic}
      <rect x="14" y="14" width="175" height="28" rx="14" fill="${color}"/>
      <text x="101" y="33" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#fff">${label}</text>
      <text x="424" y="246" text-anchor="end" font-family="Arial, sans-serif" font-size="11" fill="#e2e8f0" opacity="0.85">RoadGuard AI • Geo-Tagged</text>
    </svg>`;
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
  }

  function seedDemoComplaints() {
    const now = Date.now();
    const daysAgo = d => new Date(now - d * 86400000).toISOString();
    return [
      {
        id: 'cmp-101',
        tracking_code: 'RG-2026-101',
        citizen_id: 'demo-citizen-1',
        citizen_name: 'Ramesh Kumar',
        citizen_email: 'ramesh@citizen.in',
        title: 'Severe Road Cave-in near Madhapur Junction',
        description: 'Large collapsed asphalt patch right in the middle of the main commuter lane causing severe traffic bottleneck and accident risk.',
        damage_type: 'Road Cave-in / Sinkhole',
        photo_url: roadSvg('#bae6fd', '#475569', 'CRITICAL • SINKHOLE', '#dc2626', 'sinkhole'),
        image_hash: 'aa55bb66cc77dd88',
        latitude: 17.4483,
        longitude: 78.3915,
        address: 'Madhapur Main Road, HITEC City, Hyderabad',
        priority: 'High',
        risk_score: 94,
        ai_confidence: 93,
        ai_summary: 'Detected critical road cave-in spanning major traffic lane. Immediate Emergency Response recommended.',
        authenticity_status: 'Verified Real',
        authenticity_score: 92,
        authenticity_checks: [
          { status: 'pass', label: 'Camera EXIF Verified', detail: 'Captured with Redmi Note 13 Pro.' },
          { status: 'pass', label: 'EXIF GPS Matches Map Pin', detail: 'Photo GPS is within 0.08 km of submitted pin.' },
          { status: 'pass', label: 'Duplicate Check Passed', detail: 'No matching photo found in database.' }
        ],
        exif_metadata: { hasExif: true, make: 'Xiaomi', model: 'Redmi Note 13 Pro', gpsLat: 17.4484, gpsLng: 78.3916 },
        status: 'In Progress',
        department_id: 'emergency',
        admin_remarks: 'Barricades placed. Emergency road crew dispatched for immediate stabilization.',
        created_at: daysAgo(1),
        updated_at: daysAgo(0.2)
      },
      {
        id: 'cmp-102',
        tracking_code: 'RG-2026-102',
        citizen_id: 'demo-citizen-1',
        citizen_name: 'Ramesh Kumar',
        citizen_email: 'ramesh@citizen.in',
        title: 'Deep Pothole Cluster outside Banjara Hills Hospital',
        description: 'Two-wheelers skidding daily due to a deep water-filled pothole right before the turning.',
        damage_type: 'Deep Pothole',
        photo_url: roadSvg('#cbd5e1', '#334155', 'HIGH RISK • POTHOLE', '#ef4444', 'pothole'),
        image_hash: '1122334455667788',
        latitude: 17.4156,
        longitude: 78.4347,
        address: 'Road No. 12, Banjara Hills, Hyderabad',
        priority: 'High',
        risk_score: 86,
        ai_confidence: 89,
        ai_summary: 'Deep pothole near high-traffic hospital zone. High accident risk for two-wheelers.',
        authenticity_status: 'Real',
        authenticity_score: 88,
        authenticity_checks: [
          { status: 'pass', label: 'Camera EXIF Verified', detail: 'Captured with Samsung Galaxy A54.' },
          { status: 'pass', label: 'Surface Texture Natural', detail: 'Pixel noise matches outdoor asphalt scene.' },
          { status: 'pass', label: 'Duplicate Check Passed', detail: 'Unique image hash.' }
        ],
        exif_metadata: { hasExif: true, make: 'Samsung', model: 'SM-A546E' },
        status: 'Assigned',
        department_id: 'roads',
        admin_remarks: 'Assigned to Roads & Pavements Zone-3 patching team.',
        created_at: daysAgo(2),
        updated_at: daysAgo(1.2)
      },
      {
        id: 'cmp-103',
        tracking_code: 'RG-2026-103',
        citizen_id: 'demo-citizen-2',
        citizen_name: 'Priya Reddy',
        citizen_email: 'priya@citizen.in',
        title: 'Waterlogging Damage near Begumpet Flyover',
        description: 'Stormwater drain blocked causing ankle-deep water and asphalt erosion along service road.',
        damage_type: 'Waterlogging Damage',
        photo_url: roadSvg('#94a3b8', '#475569', 'HIGH • WATERLOGGING', '#ef4444', 'water'),
        image_hash: '9988776655443322',
        latitude: 17.4440,
        longitude: 78.4628,
        address: 'Begumpet Service Road, Hyderabad',
        priority: 'High',
        risk_score: 76,
        ai_confidence: 84,
        ai_summary: 'Standing water covering eroded road section. Drainage clearance and patching advised.',
        authenticity_status: 'Real',
        authenticity_score: 83,
        authenticity_checks: [
          { status: 'pass', label: 'Filename Check', detail: 'Normal camera image filename.' },
          { status: 'pass', label: 'Resolution Check', detail: '1600×1200px clear capture.' },
          { status: 'pass', label: 'Duplicate Check Passed', detail: 'No duplicate match found.' }
        ],
        exif_metadata: { hasExif: true, make: 'OnePlus', model: 'CPH2447' },
        status: 'Submitted',
        department_id: null,
        admin_remarks: '',
        created_at: daysAgo(0.6),
        updated_at: daysAgo(0.6)
      },
      {
        id: 'cmp-104',
        tracking_code: 'RG-2026-104',
        citizen_id: 'demo-citizen-2',
        citizen_name: 'Priya Reddy',
        citizen_email: 'priya@citizen.in',
        title: 'Wide Surface Cracking near Kukatpally Metro',
        description: 'Long branching cracks forming across the right lane near pillar 14.',
        damage_type: 'Surface Cracking',
        photo_url: roadSvg('#e2e8f0', '#64748b', 'MEDIUM • CRACKS', '#f59e0b', 'crack'),
        image_hash: 'a1b2c3d4e5f60718',
        latitude: 17.4948,
        longitude: 78.3996,
        address: 'Kukatpally Housing Board Rd, Hyderabad',
        priority: 'Medium',
        risk_score: 58,
        ai_confidence: 82,
        ai_summary: 'Moderate longitudinal asphalt cracking detected. Preventive sealing recommended before monsoon.',
        authenticity_status: 'Real',
        authenticity_score: 85,
        authenticity_checks: [
          { status: 'pass', label: 'Camera EXIF Verified', detail: 'Captured with iPhone 14.' },
          { status: 'pass', label: 'Duplicate Check Passed', detail: 'No matching complaint found.' }
        ],
        exif_metadata: { hasExif: true, make: 'Apple', model: 'iPhone 14' },
        status: 'Assigned',
        department_id: 'roads',
        admin_remarks: 'Scheduled for weekend resurfacing.',
        created_at: daysAgo(4),
        updated_at: daysAgo(2.5)
      },
      {
        id: 'cmp-105',
        tracking_code: 'RG-2026-105',
        citizen_id: 'demo-citizen-3',
        citizen_name: 'Arjun Nair',
        citizen_email: 'arjun@citizen.in',
        title: 'Broken Road Divider near Jubilee Hills Checkpost',
        description: 'Concrete median block pushed slightly onto the lane after a minor scrape.',
        damage_type: 'Broken Divider / Curb',
        photo_url: roadSvg('#dbeafe', '#475569', 'MEDIUM • DIVIDER', '#f59e0b', 'divider'),
        image_hash: 'f0e1d2c3b4a59687',
        latitude: 17.4299,
        longitude: 78.4148,
        address: 'Jubilee Hills Checkpost, Hyderabad',
        priority: 'Medium',
        risk_score: 54,
        ai_confidence: 80,
        ai_summary: 'Damaged concrete divider detected. Route to Traffic & Road Signage Dept.',
        authenticity_status: 'Real',
        authenticity_score: 81,
        authenticity_checks: [
          { status: 'pass', label: 'Resolution Check', detail: 'Clear outdoor image.' },
          { status: 'pass', label: 'Duplicate Check Passed', detail: 'Unique image hash.' }
        ],
        exif_metadata: { hasExif: false },
        status: 'Resolved',
        department_id: 'traffic',
        admin_remarks: 'Broken median replaced and reflective paint applied.',
        created_at: daysAgo(6),
        updated_at: daysAgo(3)
      },
      {
        id: 'cmp-106',
        tracking_code: 'RG-2026-106',
        citizen_id: 'demo-citizen-3',
        citizen_name: 'Arjun Nair',
        citizen_email: 'arjun@citizen.in',
        title: 'Minor Hairline Crack near Secunderabad Station',
        description: 'Small surface crack along the sidewalk edge.',
        damage_type: 'Edge Erosion',
        photo_url: roadSvg('#e0f2fe', '#64748b', 'LOW RISK • MINOR', '#10b981', 'crack'),
        image_hash: '556677889900aabb',
        latitude: 17.4399,
        longitude: 78.4983,
        address: 'Station Road, Secunderabad',
        priority: 'Low',
        risk_score: 32,
        ai_confidence: 78,
        ai_summary: 'Minor edge erosion with low immediate safety impact. Queue for routine maintenance.',
        authenticity_status: 'Real',
        authenticity_score: 90,
        authenticity_checks: [
          { status: 'pass', label: 'Camera EXIF Verified', detail: 'Captured with Pixel 7.' },
          { status: 'pass', label: 'EXIF GPS Matches Map Pin', detail: 'Within 0.05 km.' }
        ],
        exif_metadata: { hasExif: true, make: 'Google', model: 'Pixel 7' },
        status: 'Resolved',
        department_id: 'roads',
        admin_remarks: 'Routine maintenance completed.',
        created_at: daysAgo(9),
        updated_at: daysAgo(5)
      },
      {
        id: 'cmp-107',
        tracking_code: 'RG-2026-107',
        citizen_id: 'demo-citizen-4',
        citizen_name: 'Unknown Tester',
        citizen_email: 'test@example.com',
        title: 'Huge Crater on Main Road (Needs Verification)',
        description: 'Downloaded image claiming massive crater in Old City.',
        damage_type: 'Deep Pothole',
        photo_url: roadSvg('#ede9fe', '#475569', 'FLAGGED • LIKELY FAKE', '#7c3aed', 'fake'),
        image_hash: 'deadbeef00112233',
        latitude: 17.3616,
        longitude: 78.4747,
        address: 'Charminar Approach Road, Hyderabad',
        priority: 'High',
        risk_score: 82,
        ai_confidence: 65,
        ai_summary: 'AI flagged this upload as Likely Fake (32% authenticity) due to editing metadata & GPS mismatch. Hold dispatch until Admin verifies.',
        authenticity_status: 'Likely Fake',
        authenticity_score: 32,
        authenticity_checks: [
          { status: 'fail', label: 'Editing Software Detected', detail: 'EXIF software tag indicates editing tool: "Adobe Photoshop 2025".' },
          { status: 'fail', label: 'GPS Location Mismatch', detail: 'Photo EXIF GPS is 42.8 km away from the selected road pin.' },
          { status: 'fail', label: 'Filename Anomaly', detail: 'Filename "edited_stock_pothole.jpg" matches stock/edited pattern.' }
        ],
        exif_metadata: { hasExif: true, software: 'Adobe Photoshop 2025', gpsLat: 17.712, gpsLng: 78.211 },
        status: 'AI Verified',
        department_id: null,
        admin_remarks: 'Pending admin fraud review before sending road crew.',
        created_at: daysAgo(0.4),
        updated_at: daysAgo(0.4)
      }
    ];
  }

  function loadDemoComplaints() {
    const raw = localStorage.getItem(LS_COMPLAINTS);
    if (!raw) {
      const seeded = seedDemoComplaints();
      localStorage.setItem(LS_COMPLAINTS, JSON.stringify(seeded));
      return seeded;
    }
    try {
      return JSON.parse(raw);
    } catch {
      const seeded = seedDemoComplaints();
      localStorage.setItem(LS_COMPLAINTS, JSON.stringify(seeded));
      return seeded;
    }
  }

  function saveDemoComplaints(list) {
    localStorage.setItem(LS_COMPLAINTS, JSON.stringify(list));
  }

  function getDemoSession() {
    try {
      return JSON.parse(localStorage.getItem(LS_SESSION));
    } catch {
      return null;
    }
  }

  // ---- Public API ----
  return {
    isLive,

    async getCurrentUser() {
      if (isLive) {
        const { data: { user } } = await sb.auth.getUser();
        if (!user) return null;
        const { data: profile } = await sb.from('profiles').select('*').eq('id', user.id).single();
        return {
          id: user.id,
          email: user.email,
          full_name: profile?.full_name || user.user_metadata?.full_name || user.email.split('@')[0],
          role: profile?.role || 'citizen'
        };
      }
      return getDemoSession();
    },

    async signIn(email, password) {
      if (isLive) {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        const { data: profile } = await sb.from('profiles').select('*').eq('id', data.user.id).single();
        return {
          id: data.user.id,
          email: data.user.email,
          full_name: profile?.full_name || email.split('@')[0],
          role: profile?.role || 'citizen'
        };
      }
      const role = /admin/i.test(email) ? 'admin' : 'citizen';
      const user = {
        id: role === 'admin' ? 'demo-admin-1' : 'demo-citizen-1',
        email,
        full_name: role === 'admin' ? 'Municipal Admin' : (email.split('@')[0] || 'Ramesh Kumar'),
        role
      };
      localStorage.setItem(LS_SESSION, JSON.stringify(user));
      return user;
    },

    async signUp(fullName, email, password) {
      if (isLive) {
        const { data, error } = await sb.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName, role: 'citizen' } }
        });
        if (error) throw error;
        return {
          id: data.user.id,
          email: data.user.email,
          full_name: fullName,
          role: 'citizen'
        };
      }
      const user = { id: 'demo-citizen-1', email, full_name: fullName, role: 'citizen' };
      localStorage.setItem(LS_SESSION, JSON.stringify(user));
      return user;
    },

    async demoLogin(role) {
      const user = role === 'admin'
        ? { id: 'demo-admin-1', email: 'admin@city.gov', full_name: 'Municipal Admin', role: 'admin' }
        : { id: 'demo-citizen-1', email: 'ramesh@citizen.in', full_name: 'Ramesh Kumar', role: 'citizen' };
      localStorage.setItem(LS_SESSION, JSON.stringify(user));
      return user;
    },

    async signOut() {
      if (isLive) {
        await sb.auth.signOut();
      }
      localStorage.removeItem(LS_SESSION);
    },

    async getExistingHashes() {
      if (isLive) {
        const { data } = await sb.from('complaints').select('tracking_code, image_hash');
        return data || [];
      }
      return loadDemoComplaints().map(c => ({ tracking_code: c.tracking_code, image_hash: c.image_hash }));
    },

    async uploadPhoto(file, dataUrl) {
      if (isLive && file) {
        const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
        const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error } = await sb.storage.from(cfg.STORAGE_BUCKET).upload(path, file, { upsert: false });
        if (error) throw error;
        const { data } = sb.storage.from(cfg.STORAGE_BUCKET).getPublicUrl(path);
        return data.publicUrl;
      }
      // Demo mode: store compressed thumbnail dataURL so localStorage never overflows
      return dataUrl;
    },

    async getComplaints({ citizenOnly = false, userId = null } = {}) {
      if (isLive) {
        let q = sb.from('complaints').select('*').order('risk_score', { ascending: false }).order('created_at', { ascending: false });
        if (citizenOnly && userId) q = q.eq('citizen_id', userId);
        const { data, error } = await q;
        if (error) throw error;
        return data || [];
      }
      let list = loadDemoComplaints();
      if (citizenOnly && userId) {
        list = list.filter(c => c.citizen_id === userId);
      }
      return list.sort((a, b) => (b.risk_score || 0) - (a.risk_score || 0));
    },

    async createComplaint(payload) {
      const trackingCode = `RG-${new Date().getFullYear()}-${Math.floor(200 + Math.random() * 799)}`;
      const record = {
        tracking_code: trackingCode,
        status: payload.authenticity_status === 'Likely Fake' ? 'AI Verified' : 'Submitted',
        department_id: null,
        admin_remarks: '',
        ...payload
      };

      if (isLive) {
        const { data, error } = await sb.from('complaints').insert(record).select().single();
        if (error) throw error;
        return data;
      }

      const list = loadDemoComplaints();
      const newItem = {
        id: 'cmp-' + Date.now(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        ...record
      };
      list.unshift(newItem);
      saveDemoComplaints(list);
      return newItem;
    },

    async updateComplaint(id, patch) {
      if (isLive) {
        const { data, error } = await sb.from('complaints').update(patch).eq('id', id).select().single();
        if (error) throw error;
        return data;
      }
      const list = loadDemoComplaints();
      const idx = list.findIndex(c => c.id === id);
      if (idx === -1) throw new Error('Complaint not found');
      list[idx] = { ...list[idx], ...patch, updated_at: new Date().toISOString() };
      if (patch.status === 'Resolved' && !list[idx].resolved_at) {
        list[idx].resolved_at = new Date().toISOString();
      }
      saveDemoComplaints(list);
      return list[idx];
    },

    resetDemoData() {
      const seeded = seedDemoComplaints();
      saveDemoComplaints(seeded);
      return seeded;
    }
  };
})();
