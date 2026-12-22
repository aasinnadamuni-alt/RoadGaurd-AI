// ============================================================
// RoadGuard AI - Configuration
// Paste your Supabase Project URL and Anon Key below to enable
// live database, authentication, and cloud photo storage.
// Leave them blank to run immediately in interactive Demo Mode.
// ============================================================

window.APP_CONFIG = {
  APP_NAME: 'RoadGuard AI',
  APP_TAGLINE: 'Smart Urban Road Damage & Geospatial Monitoring',

  // Supabase credentials (Settings -> API in your Supabase dashboard)
  SUPABASE_URL: '',       // e.g. 'https://xxxxxxxxxxxx.supabase.co'
  SUPABASE_ANON_KEY: '',  // e.g. 'eyJhbGciOiJIUzI1NiIsInR5cCI6...'
  STORAGE_BUCKET: 'complaint-photos',

  // Optional external AI Vision API endpoint (e.g. Supabase Edge Function
  // calling Gemini Vision / YOLO model). If empty, built-in client-side
  // computer-vision & EXIF authenticity scanner runs automatically.
  AI_VISION_ENDPOINT: '',

  // Default OpenStreetMap center (Hyderabad, India - change to your city)
  DEFAULT_MAP_CENTER: [17.3850, 78.4867],
  DEFAULT_MAP_ZOOM: 12,

  // Municipal departments for issue routing
  DEPARTMENTS: [
    { id: 'roads', name: 'Roads & Pavements Dept', slaHours: 48, color: '#2563eb' },
    { id: 'drainage', name: 'Drainage & Stormwater Dept', slaHours: 24, color: '#0891b2' },
    { id: 'emergency', name: 'Emergency Road Response', slaHours: 6, color: '#dc2626' },
    { id: 'traffic', name: 'Traffic & Road Signage Dept', slaHours: 72, color: '#d97706' },
    { id: 'bridges', name: 'Bridges & Culverts Dept', slaHours: 24, color: '#7c3aed' }
  ],

  // Road damage categories
  DAMAGE_TYPES: [
    'Deep Pothole',
    'Surface Cracking',
    'Road Cave-in / Sinkhole',
    'Waterlogging Damage',
    'Broken Divider / Curb',
    'Edge Erosion'
  ],

  // Complaint lifecycle statuses
  STATUSES: ['Submitted', 'AI Verified', 'Assigned', 'In Progress', 'Resolved', 'Rejected'],

  // Priority color mapping (shared across map markers, badges, and charts)
  PRIORITY_COLORS: {
    High: '#ef4444',
    Medium: '#f59e0b',
    Low: '#10b981'
  },

  AUTHENTICITY_COLORS: {
    'Real': '#10b981',
    'Verified Real': '#059669',
    'Suspicious': '#f59e0b',
    'Likely Fake': '#8b5cf6',
    'Confirmed Fake': '#dc2626',
    'Pending': '#64748b'
  }
};
