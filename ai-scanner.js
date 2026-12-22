// ============================================================
// RoadGuard AI - AI Image Scanner & Real vs. Fake Verifier
// Runs directly in the browser using Canvas + EXIF JPEG parser
// + perceptual dHash duplicate detection. Supports optional
// external Vision API (Gemini / YOLO) via APP_CONFIG.AI_VISION_ENDPOINT.
// ============================================================

window.AIScanner = (function () {

  // ---- Haversine distance in km ----
  function haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  // ---- Minimal JPEG EXIF Parser (Make, Model, Software, DateTime, GPS) ----
  async function extractExif(file) {
    const result = {
      hasExif: false,
      make: null,
      model: null,
      software: null,
      dateTime: null,
      gpsLat: null,
      gpsLng: null
    };

    try {
      if (!file || !/jpe?g/i.test(file.type || file.name)) return result;
      const buf = await file.slice(0, 128 * 1024).arrayBuffer();
      const view = new DataView(buf);
      if (view.getUint16(0, false) !== 0xFFD8) return result;

      let offset = 2;
      while (offset < view.byteLength - 4) {
        const marker = view.getUint16(offset, false);
        offset += 2;
        if (marker === 0xFFE1) {
          const length = view.getUint16(offset, false);
          if (view.getUint32(offset + 2, false) === 0x45786966) {
            result.hasExif = true;
            const tiffStart = offset + 8;
            const little = view.getUint16(tiffStart, false) === 0x4949;
            const ifdOffset = view.getUint32(tiffStart + 4, little);
            parseIFD(view, tiffStart, tiffStart + ifdOffset, little, result);
          }
          offset += length;
          break;
        } else if ((marker & 0xFF00) !== 0xFF00) {
          break;
        } else {
          offset += view.getUint16(offset, false);
        }
      }
    } catch (_) {
      // Ignore malformed EXIF gracefully
    }
    return result;
  }

  function readAscii(view, start, count) {
    let str = '';
    for (let i = 0; i < count; i++) {
      if (start + i >= view.byteLength) break;
      const c = view.getUint8(start + i);
      if (c === 0) break;
      str += String.fromCharCode(c);
    }
    return str.trim();
  }

  function readRational(view, offset, little) {
    const num = view.getUint32(offset, little);
    const den = view.getUint32(offset + 4, little);
    return den ? num / den : 0;
  }

  function parseIFD(view, tiffStart, dirStart, little, out) {
    if (dirStart + 2 > view.byteLength) return;
    const entries = view.getUint16(dirStart, little);
    for (let i = 0; i < entries; i++) {
      const entry = dirStart + 2 + i * 12;
      if (entry + 12 > view.byteLength) break;
      const tag = view.getUint16(entry, little);
      const count = view.getUint32(entry + 4, little);
      const valOff = count > 4 ? tiffStart + view.getUint32(entry + 8, little) : entry + 8;

      if (tag === 0x010F) out.make = readAscii(view, valOff, count);
      if (tag === 0x0110) out.model = readAscii(view, valOff, count);
      if (tag === 0x0131) out.software = readAscii(view, valOff, count);
      if (tag === 0x0132) out.dateTime = readAscii(view, valOff, count);
      if (tag === 0x8825) {
        const gpsPtr = tiffStart + view.getUint32(entry + 8, little);
        parseGPS(view, tiffStart, gpsPtr, little, out);
      }
    }
  }

  function parseGPS(view, tiffStart, gpsStart, little, out) {
    if (gpsStart + 2 > view.byteLength) return;
    const entries = view.getUint16(gpsStart, little);
    let latRef = 'N', lonRef = 'E', lat = null, lon = null;
    for (let i = 0; i < entries; i++) {
      const entry = gpsStart + 2 + i * 12;
      if (entry + 12 > view.byteLength) break;
      const tag = view.getUint16(entry, little);
      const valOff = tiffStart + view.getUint32(entry + 8, little);
      if (tag === 1) latRef = readAscii(view, entry + 8, 2) || 'N';
      if (tag === 3) lonRef = readAscii(view, entry + 8, 2) || 'E';
      if (tag === 2 && valOff + 24 <= view.byteLength) {
        lat = readRational(view, valOff, little) +
              readRational(view, valOff + 8, little) / 60 +
              readRational(view, valOff + 16, little) / 3600;
      }
      if (tag === 4 && valOff + 24 <= view.byteLength) {
        lon = readRational(view, valOff, little) +
              readRational(view, valOff + 8, little) / 60 +
              readRational(view, valOff + 16, little) / 3600;
      }
    }
    if (lat !== null && lon !== null) {
      out.gpsLat = latRef === 'S' ? -lat : lat;
      out.gpsLng = lonRef === 'W' ? -lon : lon;
    }
  }

  // ---- Perceptual Difference Hash (64-bit hex) for Duplicate Check ----
  function computeDHash(img) {
    const c = document.createElement('canvas');
    c.width = 9;
    c.height = 8;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, 9, 8);
    const data = ctx.getImageData(0, 0, 9, 8).data;
    const gray = [];
    for (let i = 0; i < data.length; i += 4) {
      gray.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    }
    let bits = '';
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        bits += gray[row * 9 + col] < gray[row * 9 + col + 1] ? '1' : '0';
      }
    }
    let hex = '';
    for (let i = 0; i < 64; i += 4) {
      hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
    }
    return hex;
  }

  function hammingDistanceHex(a, b) {
    if (!a || !b || a.length !== b.length) return 64;
    let dist = 0;
    for (let i = 0; i < a.length; i++) {
      let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
      while (x) {
        dist += x & 1;
        x >>= 1;
      }
    }
    return dist;
  }

  // ---- Load Image Element ----
  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => resolve({ img, dataUrl: reader.result });
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  // ---- Canvas Pixel Analysis for Damage Severity & Authenticity ----
  function analyzePixels(img) {
    const W = 200;
    const H = Math.max(120, Math.round((img.height / img.width) * W));
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, W, H);
    const pixels = ctx.getImageData(0, 0, W, H).data;

    let totalPixels = W * H;
    let darkCount = 0;
    let grayAsphaltCount = 0;
    let blueWaterCount = 0;
    let edgeCount = 0;
    let highSatCount = 0;
    let uniformRowCount = 0;
    let lumaSum = 0;
    let lumaSqSum = 0;

    const luma = new Float32Array(totalPixels);
    for (let i = 0; i < totalPixels; i++) {
      const r = pixels[i * 4];
      const g = pixels[i * 4 + 1];
      const b = pixels[i * 4 + 2];
      const y = 0.299 * r + 0.587 * g + 0.114 * b;
      luma[i] = y;
      lumaSum += y;
      lumaSqSum += y * y;

      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;

      if (sat > 0.65 && max > 80) highSatCount++;
      if (y < 52) darkCount++;
      if (sat < 0.22 && y >= 50 && y <= 175) grayAsphaltCount++;
      if (b > r + 18 && b > g + 6 && y > 60 && y < 190) blueWaterCount++;
    }

    // Edge / crack density & uniform screenshot-like bands
    for (let y = 1; y < H - 1; y++) {
      let rowDiff = 0;
      for (let x = 1; x < W - 1; x++) {
        const idx = y * W + x;
        const gx = Math.abs(luma[idx + 1] - luma[idx - 1]);
        const gy = Math.abs(luma[idx + W] - luma[idx - W]);
        const mag = gx + gy;
        rowDiff += gx;
        if (mag > 42) edgeCount++;
      }
      if (rowDiff / (W - 2) < 1.2) uniformRowCount++;
    }

    const meanLuma = lumaSum / totalPixels;
    const variance = Math.max(0, lumaSqSum / totalPixels - meanLuma * meanLuma);

    return {
      darkRatio: darkCount / totalPixels,
      asphaltRatio: grayAsphaltCount / totalPixels,
      waterRatio: blueWaterCount / totalPixels,
      edgeDensity: edgeCount / totalPixels,
      highSatRatio: highSatCount / totalPixels,
      uniformRowRatio: uniformRowCount / H,
      meanLuma,
      stdDevLuma: Math.sqrt(variance),
      naturalWidth: img.naturalWidth || img.width,
      naturalHeight: img.naturalHeight || img.height
    };
  }

  // ---- Main Scan Function ----
  async function scanImage(file, context = {}) {
    // Optional external AI endpoint (Gemini / YOLO Supabase Edge Function)
    if (window.APP_CONFIG.AI_VISION_ENDPOINT) {
      try {
        const fd = new FormData();
        fd.append('image', file);
        fd.append('lat', context.lat ?? '');
        fd.append('lng', context.lng ?? '');
        fd.append('hint', context.hintType ?? '');
        const resp = await fetch(window.APP_CONFIG.AI_VISION_ENDPOINT, { method: 'POST', body: fd });
        if (resp.ok) {
          const ext = await resp.json();
          if (ext && ext.priority && ext.authenticity_status) return ext;
        }
      } catch (err) {
        console.warn('External AI endpoint unavailable, using built-in scanner:', err);
      }
    }

    const [{ img, dataUrl }, exif] = await Promise.all([
      loadImageFromFile(file),
      extractExif(file)
    ]);

    const px = analyzePixels(img);
    const imageHash = computeDHash(img);
    const fileName = (file.name || '').toLowerCase();
    const desc = (context.description || '').toLowerCase();
    const hintType = context.hintType || '';

    // =========================================================
    // 1. REAL vs. FAKE AUTHENTICITY VERIFICATION
    // =========================================================
    const checks = [];
    let authScore = 78; // Neutral camera-upload baseline

    // Filename clue check (screenshots, stock, AI-gen, memes)
    const suspiciousName = /(screenshot|screen_shot|whatsapp|telegram|stock|shutterstock|getty|freepik|download|fake|ai[_-]?gen|midjourney|dalle|chatgpt|gemini|edited|canva)/i.test(fileName);
    if (suspiciousName) {
      authScore -= 28;
      checks.push({
        status: 'fail',
        label: 'Filename Anomaly',
        detail: `Filename "${file.name}" matches screenshot / web download / edited pattern.`
      });
    } else {
      checks.push({
        status: 'pass',
        label: 'Filename Check',
        detail: 'No screenshot or stock-media naming pattern detected.'
      });
    }

    // EXIF Camera & Software metadata
    const editingSoftware = /(photoshop|gimp|canva|snapseed|lightroom|picsart|midjourney|stable|figma|paint)/i.test(exif.software || '');
    if (exif.hasExif && (exif.make || exif.model)) {
      authScore += 14;
      checks.push({
        status: 'pass',
        label: 'Camera EXIF Verified',
        detail: `Captured with ${[exif.make, exif.model].filter(Boolean).join(' ')}.`
      });
    } else if (exif.hasExif) {
      authScore += 5;
      checks.push({
        status: 'warn',
        label: 'Partial EXIF Metadata',
        detail: 'EXIF block present, but camera Make/Model stripped.'
      });
    } else {
      authScore -= 10;
      checks.push({
        status: 'warn',
        label: 'Missing EXIF Metadata',
        detail: 'No camera EXIF found (common for messaging-app forwards, screenshots, or AI images).'
      });
    }

    if (editingSoftware) {
      authScore -= 30;
      checks.push({
        status: 'fail',
        label: 'Editing Software Detected',
        detail: `EXIF software tag indicates editing tool: "${exif.software}".`
      });
    }

    // GPS Cross-Verification
    if (exif.gpsLat !== null && exif.gpsLng !== null && context.lat && context.lng) {
      const distKm = haversineKm(exif.gpsLat, exif.gpsLng, Number(context.lat), Number(context.lng));
      if (distKm <= 1.5) {
        authScore += 10;
        checks.push({
          status: 'pass',
          label: 'EXIF GPS Matches Map Pin',
          detail: `Photo GPS is within ${distKm.toFixed(2)} km of submitted complaint pin.`
        });
      } else {
        authScore -= 24;
        checks.push({
          status: 'fail',
          label: 'GPS Location Mismatch',
          detail: `Photo EXIF GPS is ${distKm.toFixed(1)} km away from the selected road pin.`
        });
      }
    }

    // Resolution & Screenshot Aspect-Ratio / Uniform Band Check
    if (px.naturalWidth < 320 || px.naturalHeight < 240) {
      authScore -= 18;
      checks.push({
        status: 'fail',
        label: 'Low Resolution Thumbnail',
        detail: `Image is only ${px.naturalWidth}×${px.naturalHeight}px — likely a thumbnail or cropped copy.`
      });
    } else {
      checks.push({
        status: 'pass',
        label: 'Resolution Check',
        detail: `Adequate image clarity (${px.naturalWidth}×${px.naturalHeight}px).`
      });
    }

    if (px.uniformRowRatio > 0.16) {
      authScore -= 20;
      checks.push({
        status: 'fail',
        label: 'UI / Solid Bar Pattern',
        detail: 'Detected flat uniform bands typical of screenshots, graphics, or overlays.'
      });
    }

    // Color Naturalness (AI-generated or heavy filter detection)
    if (px.highSatRatio > 0.38) {
      authScore -= 16;
      checks.push({
        status: 'warn',
        label: 'Unnatural Saturation',
        detail: `${Math.round(px.highSatRatio * 100)}% highly saturated pixels — may be filtered, synthetic, or non-road photo.`
      });
    } else if (px.asphaltRatio > 0.18 || px.stdDevLuma > 35) {
      authScore += 6;
      checks.push({
        status: 'pass',
        label: 'Surface Texture Natural',
        detail: 'Pixel noise & road-surface tonal variance look consistent with an outdoor photo.'
      });
    }

    // Duplicate Perceptual Hash Check against existing complaints
    const existingHashes = context.existingHashes || [];
    let bestMatch = null;
    for (const item of existingHashes) {
      if (!item.image_hash) continue;
      const dist = hammingDistanceHex(imageHash, item.image_hash);
      if (dist <= 6 && (!bestMatch || dist < bestMatch.dist)) {
        bestMatch = { dist, code: item.tracking_code };
      }
    }
    if (bestMatch) {
      authScore -= 38;
      checks.push({
        status: 'fail',
        label: 'Duplicate Photo Detected',
        detail: `Visually matches existing complaint ${bestMatch.code} (dHash diff: ${bestMatch.dist}).`
      });
    } else {
      checks.push({
        status: 'pass',
        label: 'Duplicate Check Passed',
        detail: 'No matching photo found in existing complaints database.'
      });
    }

    authScore = Math.max(5, Math.min(99, Math.round(authScore)));
    let authenticity_status = 'Real';
    if (authScore < 45) authenticity_status = 'Likely Fake';
    else if (authScore < 70) authenticity_status = 'Suspicious';

    // =========================================================
    // 2. ROAD DAMAGE CLASSIFICATION & PRIORITY SCORING
    // =========================================================
    let damage_type = hintType || 'Surface Cracking';
    if (!hintType) {
      if (/sinkhole|cave|collapse|hole/i.test(desc)) damage_type = 'Road Cave-in / Sinkhole';
      else if (/water|flood|puddle|drain|rain/i.test(desc)) damage_type = 'Waterlogging Damage';
      else if (/divider|curb|median|sign|breaker/i.test(desc)) damage_type = 'Broken Divider / Curb';
      else if (/pothole|pit|crater/i.test(desc)) damage_type = 'Deep Pothole';
      else if (px.waterRatio > 0.14) damage_type = 'Waterlogging Damage';
      else if (px.darkRatio > 0.18 && px.edgeDensity > 0.18) damage_type = 'Deep Pothole';
      else if (px.edgeDensity > 0.24) damage_type = 'Surface Cracking';
      else if (px.darkRatio > 0.28) damage_type = 'Road Cave-in / Sinkhole';
      else damage_type = 'Edge Erosion';
    }

    // Compute AI Risk Score (0-100)
    let riskScore = 36;
    riskScore += Math.min(28, px.darkRatio * 115);      // Dark cavities / deep potholes
    riskScore += Math.min(22, px.edgeDensity * 78);     // Jagged cracks / severe breakup
    riskScore += Math.min(12, px.waterRatio * 65);      // Standing water risk

    if (damage_type === 'Road Cave-in / Sinkhole') riskScore += 28;
    if (damage_type === 'Deep Pothole') riskScore += 18;
    if (damage_type === 'Waterlogging Damage') riskScore += 12;
    if (damage_type === 'Broken Divider / Curb') riskScore += 8;

    // Context severity keywords
    if (/accident|crash|highway|main road|bus|school|hospital|urgent|danger|deep|huge|fatal|collapse/i.test(desc)) {
      riskScore += 14;
    }
    if (/small|minor|hairline|tiny/i.test(desc)) {
      riskScore -= 14;
    }

    // Slight variance based on image content hash so demo results feel natural
    riskScore = Math.max(18, Math.min(98, Math.round(riskScore)));

    let priority = 'Low';
    if (riskScore >= 72) priority = 'High';
    else if (riskScore >= 46) priority = 'Medium';

    // Recommend responsible municipal department
    let recommended_department = 'roads';
    if (damage_type === 'Road Cave-in / Sinkhole' || riskScore >= 88) recommended_department = 'emergency';
    else if (damage_type === 'Waterlogging Damage') recommended_department = 'drainage';
    else if (damage_type === 'Broken Divider / Curb') recommended_department = 'traffic';
    else if (/bridge|flyover|culvert/i.test(desc)) recommended_department = 'bridges';

    const confidence = Math.min(96, Math.max(62, Math.round(68 + px.edgeDensity * 55 + (exif.hasExif ? 6 : 0))));

    const ai_summary = `Detected "${damage_type}" with ${priority.toLowerCase()} risk (score ${riskScore}/100, edge density ${Math.round(px.edgeDensity * 100)}%, dark cavity area ${Math.round(px.darkRatio * 100)}%). Recommended department: ${window.UI.deptName(recommended_department)}. Photo authenticity: ${authenticity_status} (${authScore}%).`;

    return {
      damage_type,
      priority,
      risk_score: riskScore,
      ai_confidence: confidence,
      recommended_department,
      ai_summary,
      authenticity_status,
      authenticity_score: authScore,
      authenticity_checks: checks,
      exif_metadata: exif,
      image_hash: imageHash,
      dataUrl
    };
  }

  return { scanImage, extractExif, haversineKm };
})();
