import { EmailMessage } from 'cloudflare:email';
/* خادم إشعارات ومض آرك — فلق وسهم وخطى. ملف واحد جاهز للصق في Cloudflare. */
/* فلق | FALAQ — محرك الحسابات الفلكية (بدون إنترنت)
   مواقيت الصلاة، الشمس، القمر، القبلة، المنازل، التقويم الهجري */
(function (root) {
  'use strict';
  const PI = Math.PI, rad = PI / 180, deg = 180 / PI;
  const dsin = d => Math.sin(d * rad), dcos = d => Math.cos(d * rad), dtan = d => Math.tan(d * rad);
  const dasin = x => Math.asin(x) * deg, dacos = x => Math.acos(x) * deg;
  const datan2 = (y, x) => Math.atan2(y, x) * deg, dacot = x => Math.atan(1 / x) * deg;
  const fix = (a, b) => { a = a - b * Math.floor(a / b); return a < 0 ? a + b : a; };
  const fixAngle = a => fix(a, 360), fixHour = h => fix(h, 24);
  const DAY = 864e5;

  const KAABA = { lat: 21.422487, lng: 39.826206 };

  /* ---------- طرق الحساب ---------- */
  const METHODS = {
    umm_alqura: { name: 'أم القرى — السعودية', fajr: 18.5, isha: { min: 90 }, ramadanIsha: 120 },
    mwl:        { name: 'رابطة العالم الإسلامي', fajr: 18, isha: 17 },
    egypt:      { name: 'الهيئة المصرية العامة للمساحة', fajr: 19.5, isha: 17.5 },
    gulf:       { name: 'منطقة الخليج', fajr: 19.5, isha: { min: 90 } },
    kuwait:     { name: 'الكويت', fajr: 18, isha: 17.5 },
    qatar:      { name: 'قطر', fajr: 18, isha: { min: 90 } },
    dubai:      { name: 'الإمارات', fajr: 18.2, isha: 18.2 },
    turkey:     { name: 'تركيا — رئاسة الشؤون الدينية', fajr: 18, isha: 17, adj: { sunrise: -7, dhuhr: 5, asr: 4, maghrib: 7 } },
    karachi:    { name: 'جامعة العلوم الإسلامية — كراتشي', fajr: 18, isha: 18 },
    isna:       { name: 'أمريكا الشمالية (ISNA)', fajr: 15, isha: 15 }
  };

  function julian(y, m, d) {
    if (m <= 2) { y -= 1; m += 12; }
    const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
  }

  function sunPosition(jd) {
    const D = jd - 2451545.0;
    const g = fixAngle(357.529 + 0.98560028 * D);
    const q = fixAngle(280.459 + 0.98564736 * D);
    const L = fixAngle(q + 1.915 * dsin(g) + 0.020 * dsin(2 * g));
    const e = 23.439 - 0.00000036 * D;
    const RA = datan2(dcos(e) * dsin(L), dcos(L)) / 15;
    const eqt = q / 15 - fixHour(RA);
    const decl = dasin(dsin(e) * dsin(L));
    return { declination: decl, equation: eqt };
  }

  /* مواقيت الصلاة ليوم (y,m,d) — تُرجع كائنات Date حقيقية (لحظات مطلقة) */
  function prayerTimes(y, m, d, lat, lng, opt) {
    opt = opt || {};
    const method = METHODS[opt.method] || METHODS.umm_alqura;
    const asrFactor = opt.asr === 2 ? 2 : 1;
    const jDate = julian(y, m, d) - lng / (15 * 24);

    const midDay = t => fixHour(12 - sunPosition(jDate + t).equation);
    const sunAngleTime = (angle, t, ccw) => {
      const decl = sunPosition(jDate + t).declination;
      const noon = midDay(t);
      const T = dacos((-dsin(angle) - dsin(decl) * dsin(lat)) / (dcos(decl) * dcos(lat))) / 15;
      return noon + (ccw ? -T : T);
    };
    const asrTime = (factor, t) => {
      const decl = sunPosition(jDate + t).declination;
      const angle = -dacot(factor + dtan(Math.abs(lat - decl)));
      return sunAngleTime(angle, t);
    };

    let T = { fajr: 5, sunrise: 6, dhuhr: 12, asr: 13, sunset: 18, isha: 18 };
    const ishaAngle = typeof method.isha === 'number';
    for (let i = 0; i < 2; i++) {
      T = {
        fajr: sunAngleTime(method.fajr, T.fajr / 24, true),
        sunrise: sunAngleTime(0.833, T.sunrise / 24, true),
        dhuhr: midDay(T.dhuhr / 24),
        asr: asrTime(asrFactor, T.asr / 24),
        sunset: sunAngleTime(0.833, T.sunset / 24),
        isha: ishaAngle ? sunAngleTime(method.isha, T.isha / 24) : T.sunset
      };
    }
    // إلى توقيت UTC
    for (const k in T) T[k] += -lng / 15;

    // العروض العالية: الطريقة الزاوية
    const night = fixHour(T.sunrise - T.sunset);
    const portion = a => a / 60 * night;
    if (isNaN(T.fajr) || fixHour(T.sunrise - T.fajr) > portion(method.fajr)) T.fajr = T.sunrise - portion(method.fajr);
    if (ishaAngle && (isNaN(T.isha) || fixHour(T.isha - T.sunset) > portion(method.isha))) T.isha = T.sunset + portion(method.isha);
    if (!ishaAngle) {
      const mins = (opt.ramadan && method.ramadanIsha) ? method.ramadanIsha : method.isha.min;
      T.isha = T.sunset + mins / 60;
    }
    T.maghrib = T.sunset;

    const adj = Object.assign({}, method.adj || {});
    const user = opt.adjust || {};
    const base = Date.UTC(y, m - 1, d);
    const out = {};
    ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].forEach(k => {
      const mins = T[k] * 60 + (adj[k] || 0) + (user[k] || 0);
      // تقريب لأقرب دقيقة
      out[k] = isNaN(mins) ? null : new Date(base + Math.round(mins) * 6e4);
    });
    out.solarNoon = new Date(base + T.dhuhr * 36e5);
    out.sunsetExact = new Date(base + T.sunset * 36e5);
    return out;
  }

  /* ---------- الشمس والقمر (موقع لحظي) ---------- */
  const J1970 = 2440588, J2000 = 2451545, OBL = rad * 23.4397;
  const toJulian = date => date.valueOf() / DAY - 0.5 + J1970;
  const fromJulian = j => new Date((j + 0.5 - J1970) * DAY);
  const toDays = date => toJulian(date) - J2000;
  const raOf = (l, b) => Math.atan2(Math.sin(l) * Math.cos(OBL) - Math.tan(b) * Math.sin(OBL), Math.cos(l));
  const decOf = (l, b) => Math.asin(Math.sin(b) * Math.cos(OBL) + Math.cos(b) * Math.sin(OBL) * Math.sin(l));
  const azimuthRaw = (H, phi, dec) => Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
  const altitudeRaw = (H, phi, dec) => Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  const sidereal = (d, lw) => rad * (280.16 + 360.9856235 * d) - lw;
  const refraction = h => { if (h < 0) h = 0; return 0.0002967 / Math.tan(h + 0.00312536 / (h + 0.08901179)); };

  function sunCoords(d) {
    const M = rad * (357.5291 + 0.98560028 * d);
    const C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
    const L = M + C + rad * 102.9372 + PI;
    return { dec: decOf(L, 0), ra: raOf(L, 0), lon: L };
  }

  function moonCoords(d) {
    const Lp = rad * (218.3165 + 13.17639648 * d);
    const D = rad * (297.8502 + 12.19074912 * d);
    const M = rad * (134.9634 + 13.06499295 * d);
    const F = rad * (93.2721 + 13.22935024 * d);
    const Ms = rad * (357.5291 + 0.98560028 * d);
    const s = Math.sin, c = Math.cos;
    const l = Lp + rad * (6.289 * s(M) + 1.274 * s(2 * D - M) + 0.658 * s(2 * D) + 0.214 * s(2 * M)
      - 0.186 * s(Ms) - 0.059 * s(2 * D - 2 * M) - 0.057 * s(2 * D - M - Ms) + 0.053 * s(2 * D + M)
      + 0.046 * s(2 * D - Ms) + 0.041 * s(M - Ms) - 0.035 * s(D) - 0.031 * s(M + Ms)
      - 0.015 * s(2 * F - 2 * D) + 0.011 * s(M - 4 * D));
    const b = rad * (5.128 * s(F) + 0.281 * s(M + F) + 0.278 * s(M - F) + 0.173 * s(2 * D - F)
      + 0.055 * s(2 * D - M + F) + 0.046 * s(2 * D - M - F) + 0.033 * s(2 * D + F) + 0.017 * s(2 * M + F));
    const dist = 385001 - 20905 * c(M) - 3699 * c(2 * D - M) - 2956 * c(2 * D) - 570 * c(2 * M)
      + 246 * c(2 * M - 2 * D) - 205 * c(Ms - 2 * D) - 171 * c(M + 2 * D) - 152 * c(M + Ms - 2 * D);
    return { ra: raOf(l, b), dec: decOf(l, b), dist, lon: l, lat: b };
  }

  // الزوايا بالدرجات، السمت من الشمال باتجاه عقارب الساعة
  function sunPos(date, lat, lng) {
    const lw = rad * -lng, phi = rad * lat, d = toDays(date), c = sunCoords(d);
    const H = sidereal(d, lw) - c.ra;
    return { azimuth: fixAngle(azimuthRaw(H, phi, c.dec) * deg + 180), altitude: altitudeRaw(H, phi, c.dec) * deg };
  }

  function moonPos(date, lat, lng) {
    const lw = rad * -lng, phi = rad * lat, d = toDays(date), c = moonCoords(d);
    const H = sidereal(d, lw) - c.ra;
    let h = altitudeRaw(H, phi, c.dec);
    const pa = Math.atan2(Math.sin(H), Math.tan(phi) * Math.cos(c.dec) - Math.sin(c.dec) * Math.cos(H));
    h += refraction(h);
    return { azimuth: fixAngle(azimuthRaw(H, phi, c.dec) * deg + 180), altitude: h * deg, distance: c.dist, parallacticAngle: pa };
  }

  function moonIllumination(date) {
    const d = toDays(date), s = sunCoords(d), m = moonCoords(d), sdist = 149598000;
    const phi = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra));
    const inc = Math.atan2(sdist * Math.sin(phi), m.dist - sdist * Math.cos(phi));
    const angle = Math.atan2(Math.cos(s.dec) * Math.sin(s.ra - m.ra),
      Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra));
    const elong = fixAngle((m.lon - s.lon) * deg); // 0 = محاق، 180 = بدر
    return { fraction: (1 + Math.cos(inc)) / 2, elongation: elong, waxing: elong < 180, brightLimbAngle: angle };
  }

  // أوقات شروق وغروب القمر في نافذة 24 ساعة تبدأ من start
  function moonTimes(start, lat, lng) {
    const hc = 0.133 * rad;
    const alt = t => moonPos(new Date(start.valueOf() + t * 36e5), lat, lng).altitude * rad - hc;
    let h0 = alt(0), rise = null, set = null, ye = 0;
    for (let i = 1; i <= 24; i += 2) {
      const h1 = alt(i), h2 = alt(i + 1);
      const a = (h0 + h2) / 2 - h1, b = (h2 - h0) / 2, xe = -b / (2 * a);
      ye = (a * xe + b) * xe + h1;
      const dd = b * b - 4 * a * h1;
      let roots = 0, x1 = 0, x2 = 0;
      if (dd >= 0) {
        const dx = Math.sqrt(dd) / (Math.abs(a) * 2);
        x1 = xe - dx; x2 = xe + dx;
        if (Math.abs(x1) <= 1) roots++;
        if (Math.abs(x2) <= 1) roots++;
        if (x1 < -1) x1 = x2;
      }
      if (roots === 1) { if (h0 < 0) rise = i + x1; else set = i + x1; }
      else if (roots === 2) { rise = i + (ye < 0 ? x2 : x1); set = i + (ye < 0 ? x1 : x2); }
      if (rise !== null && set !== null) break;
      h0 = h2;
    }
    const at = h => h === null ? null : new Date(start.valueOf() + h * 36e5);
    return { rise: at(rise), set: at(set), alwaysUp: rise === null && set === null && ye > 0, alwaysDown: rise === null && set === null && ye <= 0 };
  }

  /* ---------- أطوار القمر (ميوس، الفصل 49) ---------- */
  function phaseJDE(k, type) { // type: 0 محاق، 1 تربيع أول، 2 بدر، 3 تربيع ثاني
    k = k + type / 4;
    const T = k / 1236.85;
    let jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T * T - 0.00000015 * T * T * T;
    const E = 1 - 0.002516 * T - 0.0000074 * T * T;
    const M = rad * fixAngle(2.5534 + 29.1053567 * k - 0.0000014 * T * T);
    const Mp = rad * fixAngle(201.5643 + 385.81693528 * k + 0.0107582 * T * T);
    const F = rad * fixAngle(160.7108 + 390.67050284 * k - 0.0016118 * T * T);
    const Om = rad * fixAngle(124.7746 - 1.56375588 * k + 0.0020672 * T * T);
    const s = Math.sin, c = Math.cos;
    let corr;
    if (type === 0) {
      corr = -0.40720 * s(Mp) + 0.17241 * E * s(M) + 0.01608 * s(2 * Mp) + 0.01039 * s(2 * F) + 0.00739 * E * s(Mp - M)
        - 0.00514 * E * s(Mp + M) + 0.00208 * E * E * s(2 * M) - 0.00111 * s(Mp - 2 * F) - 0.00057 * s(Mp + 2 * F)
        + 0.00056 * E * s(2 * Mp + M) - 0.00042 * s(3 * Mp) + 0.00042 * E * s(M + 2 * F) + 0.00038 * E * s(M - 2 * F)
        - 0.00024 * E * s(2 * Mp - M) - 0.00017 * s(Om) - 0.00007 * s(Mp + 2 * M) + 0.00004 * s(2 * Mp - 2 * F) + 0.00004 * s(3 * M);
    } else if (type === 2) {
      corr = -0.40614 * s(Mp) + 0.17302 * E * s(M) + 0.01614 * s(2 * Mp) + 0.01043 * s(2 * F) + 0.00734 * E * s(Mp - M)
        - 0.00515 * E * s(Mp + M) + 0.00209 * E * E * s(2 * M) - 0.00111 * s(Mp - 2 * F) - 0.00057 * s(Mp + 2 * F)
        + 0.00056 * E * s(2 * Mp + M) - 0.00042 * s(3 * Mp) + 0.00042 * E * s(M + 2 * F) + 0.00038 * E * s(M - 2 * F)
        - 0.00024 * E * s(2 * Mp - M) - 0.00017 * s(Om) - 0.00007 * s(Mp + 2 * M) + 0.00004 * s(2 * Mp - 2 * F) + 0.00004 * s(3 * M);
    } else {
      corr = -0.62801 * s(Mp) + 0.17172 * E * s(M) - 0.01183 * E * s(Mp + M) + 0.00862 * s(2 * Mp) + 0.00804 * s(2 * F)
        + 0.00454 * E * s(Mp - M) + 0.00204 * E * E * s(2 * M) - 0.00180 * s(Mp - 2 * F) - 0.00070 * s(Mp + 2 * F)
        - 0.00040 * s(3 * Mp) - 0.00034 * E * s(2 * Mp - M) + 0.00032 * E * s(M + 2 * F) + 0.00032 * E * s(M - 2 * F)
        - 0.00028 * E * E * s(Mp + 2 * M) + 0.00027 * E * s(2 * Mp + M) - 0.00017 * s(Om);
      const W = 0.00306 - 0.00038 * E * c(M) + 0.00026 * c(Mp) - 0.00002 * c(Mp - M) + 0.00002 * c(Mp + M) + 0.00002 * c(2 * F);
      corr += type === 1 ? W : -W;
    }
    jde += corr;
    const dT = 70 / 86400; // فرق التوقيت الديناميكي التقريبي
    return fromJulian(jde - dT);
  }

  // أقرب الأطوار حول تاريخ معين
  function moonPhases(date) {
    const yearFrac = date.getUTCFullYear() + (date - Date.UTC(date.getUTCFullYear(), 0, 1)) / (365.25 * DAY);
    let k = Math.floor((yearFrac - 2000) * 12.3685) - 2;
    const list = [];
    for (let i = 0; i < 6; i++, k++) for (let t = 0; t < 4; t++) list.push({ type: t, date: phaseJDE(k, t) });
    list.sort((a, b) => a.date - b.date);
    const next = {};
    let lastNew = null;
    list.forEach(p => {
      if (p.date <= date) { if (p.type === 0) lastNew = p.date; }
      else if (!next[p.type]) next[p.type] = p.date;
    });
    return { lastNew, nextNew: next[0], nextFirst: next[1], nextFull: next[2], nextLast: next[3] };
  }

  /* ---------- القبلة ---------- */
  function qibla(lat, lng) {
    const p1 = lat * rad, p2 = KAABA.lat * rad, dl = (KAABA.lng - lng) * rad;
    const brg = fixAngle(Math.atan2(Math.sin(dl), Math.cos(p1) * Math.tan(p2) - Math.sin(p1) * Math.cos(dl)) * deg);
    return { bearing: brg, distance: distanceKm(lat, lng, KAABA.lat, KAABA.lng) };
  }
  function distanceKm(a1, o1, a2, o2) {
    const R = 6371.0088, p1 = a1 * rad, p2 = a2 * rad, dp = (a2 - a1) * rad, dl = (o2 - o1) * rad;
    const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  // أوقات اليوم التي تكون فيها الشمس باتجاه القبلة (أو ظلّ الشيء باتجاهها)
  function sunQiblaTimes(sunrise, sunset, lat, lng, bearing) {
    const res = { toward: null, shadow: null };
    if (!sunrise || !sunset) return res;
    const diff = (a, b) => ((a - b + 540) % 360) - 180;
    let prevT = sunrise.valueOf(), prevA = diff(sunPos(sunrise, lat, lng).azimuth, bearing), prevB = diff(sunPos(sunrise, lat, lng).azimuth, bearing + 180);
    for (let t = prevT + 6e4; t <= sunset.valueOf(); t += 6e4) {
      const az = sunPos(new Date(t), lat, lng).azimuth;
      const a = diff(az, bearing), b = diff(az, bearing + 180);
      if (!res.toward && prevA * a <= 0 && Math.abs(a - prevA) < 90) res.toward = new Date(t);
      if (!res.shadow && prevB * b <= 0 && Math.abs(b - prevB) < 90) res.shadow = new Date(t);
      prevA = a; prevB = b;
    }
    return res;
  }

  // تعامد الشمس على الكعبة (رصد القبلة) — التاريخان القادمان
  function kaabaTransits(fromDate) {
    const out = [];
    for (let yr = fromDate.getUTCFullYear(); yr <= fromDate.getUTCFullYear() + 1 && out.length < 2; yr++) {
      [[4, 1, 5, 20], [6, 1, 7, 15]].forEach(([m1, d1, m2, d2]) => {
        let best = null;
        for (let t = Date.UTC(yr, m1, d1); t <= Date.UTC(yr, m2, d2); t += DAY) {
          const dt = new Date(t);
          const pt = prayerTimes(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate(), KAABA.lat, KAABA.lng, {});
          const alt = sunPos(pt.solarNoon, KAABA.lat, KAABA.lng).altitude;
          if (!best || alt > best.alt) best = { alt, date: pt.solarNoon };
        }
        if (best && best.date > fromDate) out.push(best.date);
      });
    }
    return out.sort((a, b) => a - b).slice(0, 2);
  }

  /* ---------- المنازل والنجوم ---------- */
  const MANSIONS = ['الشرطين', 'البطين', 'الثريا', 'الدبران', 'الهقعة', 'الهنعة', 'الذراع', 'النثرة', 'الطرف', 'الجبهة',
    'الزبرة', 'الصرفة', 'العواء', 'السماك', 'الغفر', 'الزبانا', 'الإكليل', 'القلب', 'الشولة', 'النعائم', 'البلدة',
    'سعد الذابح', 'سعد بلع', 'سعد السعود', 'سعد الأخبية', 'المقدم', 'المؤخر', 'الرشا'];
  // بداية الشرطين مثبّتة على النجوم (متمركزة على نجومها) مع تصحيح المبادرة
  function mansionIndex(lonDeg, date) {
    const yrs = (date - Date.UTC(2000, 0, 1, 12)) / (365.25 * DAY);
    const start = 27.85 + yrs * 0.013969;
    return Math.floor(fixAngle(lonDeg - start) / (360 / 28));
  }
  function moonMansion(date) {
    const d = toDays(date);
    const m = moonCoords(d), s = sunCoords(d);
    return { moon: mansionIndex(m.lon * deg, date), sun: mansionIndex(s.lon * deg, date), moonLon: fixAngle(m.lon * deg), sunLon: fixAngle(s.lon * deg),
      startLon: fixAngle(27.85 + (date - Date.UTC(2000, 0, 1, 12)) / (365.25 * DAY) * 0.013969) };
  }

  // الحساب النجدي — بداية كل نجم (شهر، يوم)
  const STAR_STARTS = [[5, 12], [5, 25], [6, 7], [6, 20], [7, 3], [7, 16], [7, 29], [8, 11], [8, 24], [9, 6], [9, 20], [10, 3], [10, 16],
    [10, 29], [11, 11], [11, 24], [12, 7], [12, 20], [1, 2], [1, 15], [1, 28], [2, 10], [2, 23], [3, 8], [3, 21], [4, 3], [4, 16], [4, 29]];
  const SEASONS = [
    { name: 'الوسم', first: 12, n: 4, desc: 'بداية الأمطار الوسمية واعتدال الجو، وبعد مطره تظهر نباتات البر والفقع.' },
    { name: 'المربعانية', first: 16, n: 3, desc: 'أشد فترات البرد في نجد، يطول فيها الليل ويقصر النهار.' },
    { name: 'الشبط', first: 19, n: 2, desc: 'برد قارس جاف، وقد يتجمد الماء في الليالي الصافية.' },
    { name: 'العقارب', first: 21, n: 3, desc: 'يبدأ البرد بالانكسار مع تقلبات ورياح، ويسري الماء في عود الشجر.' },
    { name: 'الحميمين', first: 24, n: 2, desc: 'بداية الدفء، وتكثر فيه أمطار الربيع والرعد.' },
    { name: 'الذراعين', first: 26, n: 2, desc: 'يزداد الدفء ويقترب الصيف، وتنشط الرياح.' },
    { name: 'الكنة', first: 0, n: 2, desc: 'تستتر الثريا عن الأنظار، ويبدأ الحر بالظهور.' },
    { name: 'القيظ', first: 2, n: 2, desc: 'دخول الصيف الحار مع طلوع الثريا فجراً، ويبدأ نضج الرطب.' },
    { name: 'جمرة القيظ', first: 4, n: 2, desc: 'أشد أيام الصيف حرارة.' },
    { name: 'الكليبين', first: 6, n: 2, desc: 'حر شديد مع رطوبة، وتسكن فيه الرياح.' },
    { name: 'سهيل', first: 8, n: 4, desc: 'طلوع نجم سهيل، تبرد الليالي تدريجياً وينكسر الحر.' }
  ];
  function starStartDate(i, y) { return Date.UTC(y, STAR_STARTS[i][0] - 1, STAR_STARTS[i][1]); }
  // y,m,d = التاريخ المحلي
  function najdiStar(y, m, d) {
    const t = Date.UTC(y, m - 1, d);
    let found = null;
    for (const yy of [y - 1, y]) for (let i = 0; i < 28; i++) {
      const s = starStartDate(i, yy);
      let e = starStartDate((i + 1) % 28, i === 27 ? yy : yy);
      if (e <= s) e = starStartDate((i + 1) % 28, yy + 1);
      if (t >= s && t < e) found = { index: i, start: s, end: e };
    }
    if (!found) return null;
    const day = Math.round((t - found.start) / DAY) + 1, len = Math.round((found.end - found.start) / DAY);
    const si = SEASONS.findIndex(S => { for (let j = 0; j < S.n; j++) if ((S.first + j) % 28 === found.index) return true; return false; });
    const S = SEASONS[si];
    let sStart = null;
    for (const yy of [y - 1, y]) { const s = starStartDate(S.first, yy); if (s <= t && (!sStart || s > sStart)) sStart = s; }
    const sEnd = (() => { const n = SEASONS[(si + 1) % SEASONS.length]; let e = starStartDate(n.first, y - 1); while (e <= sStart) e = starStartDate(n.first, new Date(e).getUTCFullYear() + 1); return e; })();
    return {
      star: MANSIONS[found.index], index: found.index, day, len,
      next: MANSIONS[(found.index + 1) % 28], nextStart: new Date(found.end),
      season: S.name, seasonDesc: S.desc, seasonIndex: si, nextSeasonIndex: (si + 1) % SEASONS.length, seasonDay: Math.round((t - sStart) / DAY) + 1, seasonLen: Math.round((sEnd - sStart) / DAY),
      nextSeason: SEASONS[(si + 1) % SEASONS.length].name, nextSeasonStart: new Date(sEnd)
    };
  }

  /* ---------- الهجري (أم القرى عبر Intl) ---------- */
  let hijriFmt = null;
  function hijri(date, timeZone) {
    try {
      hijriFmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: timeZone || undefined });
      const p = {}; hijriFmt.formatToParts(date).forEach(x => { p[x.type] = x.value; });
      return { day: +p.day, month: +p.month, year: parseInt(p.year, 10) };
    } catch (e) { return null; }
  }
  const HIJRI_MONTHS = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];

  root.Astro = {
    KAABA, METHODS, MANSIONS, SEASONS, HIJRI_MONTHS,
    prayerTimes, sunPos, moonPos, moonIllumination, moonTimes, moonPhases, phaseJDE,
    qibla, distanceKm, sunQiblaTimes, kaabaTransits, moonMansion, najdiStar, hijri
  };
})(typeof window !== 'undefined' ? window : globalThis);

/* خادم إشعارات ومض آرك — فلق وسهم وخطى
   Cloudflare Worker + قاعدة بيانات D1 + تشغيل مجدول كل دقيقة.
   ينشئ مفاتيح VAPID والجداول بنفسه. الإدارة من admin.wamdarc.com، وتحتاج المتغير السري ADMIN_KEY. */

const ENC = new TextEncoder();
const APPS = ['falaq', 'sahm', 'khuta'];
const KEYS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
const PUSH_HOSTS = [/\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];
const DAY = 864e5;

const MSG = {
  ar: {
    fajr: ['أذان الفجر', 'حان الآن وقت صلاة الفجر'],
    sunrise: ['الشروق', 'طلعت الشمس وانتهى وقت صلاة الفجر'],
    dhuhr: ['أذان الظهر', 'حان الآن وقت صلاة الظهر'],
    jumuah: ['أذان الجمعة', 'حان الآن وقت صلاة الجمعة'],
    asr: ['أذان العصر', 'حان الآن وقت صلاة العصر'],
    maghrib: ['أذان المغرب', 'حان الآن وقت صلاة المغرب'],
    isha: ['أذان العشاء', 'حان الآن وقت صلاة العشاء'],
    test_falaq: ['فلق', 'تم تفعيل الإشعارات، وسيصلك تنبيه عند دخول وقت كل صلاة.'],
    test_sahm: ['سهم', 'تم تفعيل الإشعارات. ينبهك سهم قبل الغروب إذا ثبّت المخيم أو السيارة، ويذكّرك بدخول المواسم وبحفظ نسخة من أماكنك.'],
    sunset_camp: ['🌇 باقي نص ساعة على الغروب', 'ارجع للمخيم قبل الظلام، وسهم يوجهك له حتى بدون إنترنت.'],
    sunset_car: ['🌇 باقي نص ساعة على الغروب', 'ارجع لسيارتك قبل الظلام، وسهم يوجهك لها حتى بدون إنترنت.'],
    test_khuta: ['خطى', 'تم تفعيل الإشعارات. سنذكّرك بذكرى رحلاتك وبحفظ نسخة احتياطية.'],
    backup_sahm: ['نسخة احتياطية لأماكنك', 'مرّ شهر على آخر نسخة احتياطية. احفظ نسخة من أماكنك المفضلة حتى لا تضيع.'],
    backup_khuta: ['نسخة احتياطية لرحلاتك', 'مرّ شهر على آخر نسخة احتياطية. صدّر نسخة من رحلاتك وصورك من الإعدادات.'],
    anniv: ['ذكرى رحلة', 'في مثل هذا اليوم بدأت إحدى رحلاتك. افتح خطى وتذكّرها.'],
    before: ['رحلتك بكرة ✈️', 'رحلة سعيدة! لا تنسَ جوازك وشاحن جوالك.'],
    after: ['أهلاً بعودتك 🏡', 'أضف صور رحلتك ويومياتها قبل ما تنساها.'],
    azkarM: ['أذكار الصباح ☀️', 'ابدأ يومك بأذكار الصباح.'],
    azkarE: ['أذكار المساء 🌙', 'حان وقت أذكار المساء.'],
    kahf: ['سورة الكهف', 'يوم الجمعة: لا تنسَ قراءة سورة الكهف.'],
    white: ['الأيام البيض', 'بكرة أول الأيام البيض (13 و14 و15)، ومن عادته الصيام فليستعد.']
  },
  en: {
    fajr: ['Fajr', 'It is time for Fajr prayer'],
    sunrise: ['Sunrise', 'The sun has risen and Fajr time has ended'],
    dhuhr: ['Dhuhr', 'It is time for Dhuhr prayer'],
    jumuah: ['Jumuah', 'It is time for Jumuah prayer'],
    asr: ['Asr', 'It is time for Asr prayer'],
    maghrib: ['Maghrib', 'It is time for Maghrib prayer'],
    isha: ['Isha', 'It is time for Isha prayer'],
    test_falaq: ['Falaq', 'Notifications are on. You will be notified at the start of each prayer time.'],
    test_sahm: ['Sahm', 'Notifications are on. Sahm reminds you before sunset when your camp or car is pinned, plus new seasons and backups.'],
    sunset_camp: ['🌇 30 minutes to sunset', 'Head back to camp before dark. Sahm guides you there, even offline.'],
    sunset_car: ['🌇 30 minutes to sunset', 'Head back to your car before dark. Sahm guides you there, even offline.'],
    test_khuta: ['Khuta', 'Notifications are on. We will remind you of trip anniversaries and backups.'],
    backup_sahm: ['Back up your places', 'It has been a month since your last backup. Save a copy of your places so they are never lost.'],
    backup_khuta: ['Back up your trips', 'It has been a month since your last backup. Export your trips and photos from Settings.'],
    anniv: ['Trip anniversary', 'One of your trips started on this day. Open Khuta to look back.'],
    before: ['Your trip is tomorrow ✈️', 'Have a great trip! Don’t forget your passport and charger.'],
    after: ['Welcome back 🏡', 'Add your trip photos and notes before you forget them.'],
    azkarM: ['Morning adhkar ☀️', 'Start your day with the morning adhkar.'],
    azkarE: ['Evening adhkar 🌙', 'It is time for the evening adhkar.'],
    kahf: ['Surat Al-Kahf', 'It is Friday: remember to read Surat Al-Kahf.'],
    white: ['The White Days', 'The White Days (13th–15th) begin tomorrow, for those who fast them.']
  }
};

/* ---------- أدوات ---------- */
const b64u = buf => { let s = ''; new Uint8Array(buf).forEach(c => { s += String.fromCharCode(c); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const ub64 = s => { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const b = atob(s); return Uint8Array.from(b, c => c.charCodeAt(0)); };
const concat = (...arr) => { const out = new Uint8Array(arr.reduce((n, a) => n + a.length, 0)); let i = 0; arr.forEach(a => { out.set(a, i); i += a.length; }); return out; };
async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}
async function sha256hex(s) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', ENC.encode(s)))].map(b => b.toString(16).padStart(2, '0')).join(''); }
function safeEqual(a, b) {
  a = String(a || ''); b = String(b || '');
  if (!a || !b || a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/* ---------- تشفير الرسالة (RFC 8291 — aes128gcm) ---------- */
async function encryptPayload(p256dh, authSecret, text) {
  const ua = ub64(p256dh), auth = ub64(authSecret);
  const eph = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, eph.privateKey, 256));
  const prkKey = await hmac(auth, shared);
  const ikm = (await hmac(prkKey, concat(ENC.encode('WebPush: info\0'), ua, asPub, new Uint8Array([1])))).slice(0, 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(ENC.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(ENC.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(ENC.encode(text), new Uint8Array([2]))));
  const head = new Uint8Array(21);
  head.set(salt, 0); new DataView(head.buffer).setUint32(16, 4096); head[20] = 65;
  return concat(head, asPub, ct);
}

/* ---------- مفاتيح VAPID ---------- */
let VAPID = null;
const JWT_CACHE = new Map();
async function vapid(env) {
  if (VAPID) return VAPID;
  const row = await env.DB.prepare("SELECT v FROM config WHERE k = 'vapid'").first();
  if (row) { VAPID = JSON.parse(row.v); return VAPID; }
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
  const pub = b64u(await crypto.subtle.exportKey('raw', kp.publicKey));
  const v = { jwk: { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }, pub };
  await env.DB.prepare("INSERT OR IGNORE INTO config (k, v) VALUES ('vapid', ?)").bind(JSON.stringify(v)).run();
  const again = await env.DB.prepare("SELECT v FROM config WHERE k = 'vapid'").first();
  VAPID = JSON.parse(again.v);
  return VAPID;
}
async function vapidHeader(endpoint, keys, subject) {
  const aud = new URL(endpoint).origin, now = Math.floor(Date.now() / 1000);
  const hit = JWT_CACHE.get(aud);
  if (hit && hit.exp - now > 3600) return hit.h;   // توفير: توقيع واحد لكل خدمة إشعارات
  const exp = now + 12 * 3600;
  const h = b64u(ENC.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const c = b64u(ENC.encode(JSON.stringify({ aud, exp, sub: subject })));
  const key = await crypto.subtle.importKey('jwk', keys.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, ENC.encode(h + '.' + c));
  const header = 'vapid t=' + h + '.' + c + '.' + b64u(sig) + ', k=' + keys.pub;
  JWT_CACHE.set(aud, { h: header, exp });
  return header;
}
async function sendPush(env, row, payload, urgency) {
  const keys = await vapid(env);
  const body = await encryptPayload(row.p256dh, row.auth, JSON.stringify(payload));
  const res = await fetch(row.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidHeader(row.endpoint, keys, env.VAPID_SUBJECT || 'https://wamdarc.com'),
      'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream',
      TTL: urgency === 'high' ? '900' : '86400', Urgency: urgency || 'normal'
    },
    body
  });
  return res.status;
}

/* ---------- الوقت المحلي ---------- */
function localYMD(t, tz) {
  const p = {};
  new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date(t)).forEach(x => { p[x.type] = x.value; });
  return { y: +p.year, m: +p.month, d: +p.day };
}
function tzOffsetMin(t, tz) {
  const p = {};
  new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
    .formatToParts(new Date(t)).forEach(x => { p[x.type] = x.value; });
  return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute) - Math.floor(t / 6e4) * 6e4) / 6e4;
}
// لحظة الساعة h:mi بالتوقيت المحلي لليوم y-m-d
function localAt(y, m, d, h, mi, tz) {
  const guess = Date.UTC(y, m - 1, d, h, mi);
  return guess - tzOffsetMin(guess - tzOffsetMin(guess, tz) * 6e4, tz) * 6e4;
}

/* ---------- جداول المواسم والطوالع (نفس جدول سهم: دليل الطوالع للمسند) ---------- */
// [عربي، إنجليزي، شهر البداية، يوم البداية، أدنى حرارة، أعلى حرارة]
const TAWALI = [['الإكليل','Al-Iklil',12,7,9,23],['القلب','Al-Qalb',12,20,7,21],['الشولة','Ash-Shawlah',1,2,7,20],['النعائم','An-Na‘aim',1,15,7,20],
['البلدة','Al-Baldah',1,28,7,21],['سعد الذابح','Sa‘d adh-Dhabih',2,10,8,20],['سعد بلع','Sa‘d Bula‘',2,23,10,23],['سعد السعود','Sa‘d as-Su‘ud',3,8,13,27],
['سعد الأخبية','Sa‘d al-Akhbiyah',3,21,13,26],['المقدم','Al-Muqaddam',4,3,16,30],['المؤخر','Al-Mu’akhkhar',4,16,18,32],['الرشا','Ar-Risha',4,29,20,36],
['الشرطين','Ash-Sharatain',5,12,23,38],['البطين','Al-Butain',5,25,23,40],['الثريا','Ath-Thurayya',6,7,23,41],['الدبران','Ad-Dabaran',6,20,22,36],
['الهقعة','Al-Haq‘ah',7,3,23,39],['الهنعة','Al-Han‘ah',7,16,25,43],['الذراع','Adh-Dhira‘',7,29,24,43],['النثرة','An-Nathrah',8,11,23,42],
['الطرف','At-Tarf',8,24,23,42],['الجبهة','Al-Jabhah',9,6,22,41],['الزبرة','Az-Zubrah',9,20,20,38],['الصرفة','As-Sarfah',10,3,19,36],
['العواء','Al-‘Awwa’',10,16,17,34],['السماك','As-Simak',10,29,15,30],['الغفر','Al-Ghafr',11,11,12,26],['الزبانا','Az-Zubana',11,24,11,25]];
const MAWASIM = [['المربعانية','Al-Murabba‘aniyah',12,7],['الشبط','Ash-Shabat',1,15],['العقارب','Al-‘Aqarib',2,10],['الحميمين','Al-Hamimain',3,21],['الذراعين','Adh-Dhira‘ain',4,16],
['الثريا','Ath-Thurayya',5,12],['التويبع','At-Tuwaiyi‘',6,20],['الجوزاء','Al-Jawza’',7,3],['المرزم','Al-Mirzam',7,29],['الكليبين','Al-Kulaibain',8,11],['سهيل','Suhail',8,24],['الوسم','Al-Wasm',10,16]];

/* ---------- أدوات الأيام ---------- */
const addDays = (ymd, n) => { const t = new Date(Date.UTC(ymd.y, ymd.m - 1, ymd.d + n)); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), wd: t.getUTCDay() }; };
const ymdOf = s => ({ y: +s.slice(0, 4), m: +s.slice(5, 7), d: +s.slice(8, 10) });
const best = list => list.filter(Boolean).sort((a, b) => a.at - b.at)[0] || null;

/* ---------- فلق ---------- */
function dayTimes(cfg, ymd) {
  const A = globalThis.Astro;
  const h = A.hijri(new Date(Date.UTC(ymd.y, ymd.m - 1, ymd.d, 12)), 'UTC');
  const T = A.prayerTimes(ymd.y, ymd.m, ymd.d, cfg.lat, cfg.lng, { method: cfg.method, asr: cfg.asr, adjust: cfg.adjust, ramadan: !!(h && h.month === 9) });
  return { T, h };
}
function nextFalaq(cfg, after) {
  const r = cfg.rem || {}, base = addDays(localYMD(after, cfg.tz), 0), c = [];   // اشتراكات الإصدار الأول ما فيها rem
  cfg.prayers = cfg.prayers || {};
  // الأذان، وقبل الأذان، وأذكار الصباح والمساء: نبحث في 3 أيام
  for (let off = 0; off < 3; off++) {
    const day = addDays(base, off), { T } = dayTimes(cfg, day), fri = day.wd === 5;
    const name = k => k === 'dhuhr' && fri ? 'jumuah' : k;
    for (const k of KEYS) {
      if (!T[k]) continue;
      if (cfg.prayers[k]) c.push({ at: T[k].valueOf(), key: name(k) });
      if (r.pre && k !== 'sunrise' && cfg.prayers[k]) c.push({ at: T[k].valueOf() - r.pre * 6e4, key: 'pre', data: { p: name(k), m: r.pre } });
    }
    if (r.azkarM && T.fajr) c.push({ at: T.fajr.valueOf() + 30 * 6e4, key: 'azkarM' });
    if (r.azkarE && T.asr) c.push({ at: T.asr.valueOf() + 30 * 6e4, key: 'azkarE' });
    const n = best(c.filter(e => e.at > after));
    if (n) { c.length = 0; c.push(n); break; }
  }
  // سورة الكهف: الجمعة 10 صباحاً
  if (r.kahf) for (let off = 0; off < 8; off++) {
    const day = addDays(base, off);
    if (day.wd !== 5) continue;
    const at = localAt(day.y, day.m, day.d, 10, 0, cfg.tz);
    if (at > after) { c.push({ at, key: 'kahf' }); break; }
  }
  // الأيام البيض: مساء يوم 12 الهجري، بعد المغرب بنصف ساعة
  if (r.white) for (let off = 0; off < 35; off++) {
    const day = addDays(base, off);
    const h = globalThis.Astro.hijri(new Date(Date.UTC(day.y, day.m - 1, day.d, 12)), 'UTC');
    if (!h || h.day !== 12) continue;
    const { T } = dayTimes(cfg, day);
    const at = T.maghrib.valueOf() + 30 * 6e4;
    if (at > after) { c.push({ at, key: 'white' }); break; }
  }
  return best(c.filter(e => e.at > after));
}

/* ---------- سهم وخطى: النسخة الاحتياطية ---------- */
function nextBackup(cfg, state, after) {
  if (!cfg.prefs.backup || !cfg.count) return null;
  const base = cfg.lastBackup || cfg.since || after;
  let due = Math.max(base + (cfg.lastBackup ? 30 : 7) * DAY, (state.bk || 0) + 30 * DAY, after);
  // في الساعة 8 مساءً بالتوقيت المحلي
  const L = localYMD(due, cfg.tz);
  let at = localAt(L.y, L.m, L.d, 20, 45, cfg.tz);   // 8:45 مساءً (بعيداً عن تذكيرات الرحلات)
  if (at <= after || at < due - DAY / 2) { const n = addDays(L, 1); at = localAt(n.y, n.m, n.d, 20, 45, cfg.tz); }
  return { at, key: 'backup' };
}

/* ---------- سهم: المواسم والطوالع، الساعة 8 صباحاً يوم الدخول ---------- */
function nextSeason(cfg, after) {
  if (!cfg.prefs.seasons) return null;
  const now = localYMD(after, cfg.tz);
  const c = [];
  for (const y of [now.y, now.y + 1]) TAWALI.forEach((t, i) => {
    const at = localAt(y, t[2], t[3], 8, 0, cfg.tz);
    if (at > after) c.push({ at, key: 'season', data: { t: i, s: MAWASIM.findIndex(m => m[2] === t[2] && m[3] === t[3]) } });
  });
  return best(c);
}

/* ---------- خطى: الرحلات ---------- */
function nextTrips(cfg, after) {
  const p = cfg.prefs, now = localYMD(after, cfg.tz), today = now.y * 1e4 + now.m * 100 + now.d, c = [];
  const rank = {};
  for (const t of cfg.trips) {
    const s = ymdOf(t.d), sNum = s.y * 1e4 + s.m * 100 + s.d;
    // ذكرى الرحلة: 10 صباحاً، ودقيقتان بين الرحلات التي تشترك في نفس اليوم
    if (p.anniv && sNum < today + 1) {
      const md = 'n' + t.d.slice(5), k = (rank[md] = (rank[md] || 0) + 1) - 1;
      for (let y = Math.max(now.y, s.y + 1); y <= now.y + 1; y++) {
        let d = s.d;
        if (s.m === 2 && d === 29 && !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0))) d = 28;
        const at = localAt(y, s.m, d, 10, k * 2, cfg.tz);
        if (at > after) { c.push({ at, key: 'anniv', data: { trip: t.i, years: y - s.y } }); break; }
      }
    }
    // قبل الرحلة: 8 مساءً في اليوم السابق
    if (p.before && sNum > today - 1) {
      const kb = (rank['b' + t.d] = (rank['b' + t.d] || 0) + 1) - 1;
      const b = addDays(s, -1), at = localAt(b.y, b.m, b.d, 19, 30 + kb * 2, cfg.tz);
      if (at > after) c.push({ at, key: 'before', data: { trip: t.i } });
    }
    // بعد العودة: 8 مساءً في اليوم التالي لنهاية الرحلة
    if (p.after && t.e) {
      const ka = (rank['a' + t.e] = (rank['a' + t.e] || 0) + 1) - 1;
      const e = addDays(ymdOf(t.e), 1), at = localAt(e.y, e.m, e.d, 20, 15 + ka * 2, cfg.tz);
      if (at > after && at - after < 400 * DAY) c.push({ at, key: 'after', data: { trip: t.i } });
    }
  }
  return best(c);
}

/* ---------- سهم: قبل الغروب بنص ساعة، ليوم ونص من تثبيت المخيم أو السيارة ---------- */
function nextSunset(cfg, after) {
  if (!cfg.prefs.sunset || !cfg.pts || !cfg.pts.length) return null;
  const p = cfg.pts.find(x => x.n === 'camp') || cfg.pts[0], until = p.t + 36 * 36e5;
  if (after > until) return null;
  const base = localYMD(after, cfg.tz);
  for (let off = 0; off < 3; off++) {
    const day = addDays(base, off);
    const T = globalThis.Astro.prayerTimes(day.y, day.m, day.d, p.lat, p.lng, { method: 'umm_alqura', asr: 1, adjust: {} });
    if (!T || !T.maghrib) continue;
    const at = T.maghrib.valueOf() - 30 * 6e4;
    if (at > after && at > p.t && at <= until) return { at, key: 'sunset', data: { n: p.n } };
  }
  return null;
}

function nextEvent(app, cfg, state, after) {
  if (app === 'falaq') return nextFalaq(cfg, after);
  if (app === 'sahm') return best([nextBackup(cfg, state, after), nextSeason(cfg, after), nextSunset(cfg, after)]);
  if (app === 'khuta') return best([nextBackup(cfg, state, after), nextTrips(cfg, after)]);
  return null;
}

/* ---------- نص الإشعار ---------- */
function buildPayload(app, key, data, lang) {
  const M = MSG[lang] || MSG.ar, ar = lang !== 'en';
  const base = { lang, kind: key, tag: app + '-' + key };
  if (key === 'pre') {
    const pn = M[data.p] ? M[data.p][0].replace(/^أذان /, '') : data.p;
    return Object.assign(base, ar ? { title: 'باقي ' + data.m + (data.m <= 10 ? ' دقائق' : ' دقيقة') + ' على أذان ' + pn, body: 'استعد للصلاة' } : { title: data.m + ' minutes to ' + M[data.p][0], body: 'Get ready for prayer' });
  }
  if (key === 'season') {
    const t = TAWALI[data.t], s = data.s >= 0 ? MAWASIM[data.s] : null, i = ar ? 0 : 1;
    const temp = (ar ? 'الحرارة المعتادة ' : 'Typical temperature ') + t[4] + '° – ' + t[5] + '°';
    return Object.assign(base, ar
      ? { title: s ? 'دخل موسم ' + s[0] : 'دخل طالع ' + t[0], body: (s ? 'ودخل معه طالع ' + t[0] + '. ' : '') + temp + '.' }
      : { title: s ? s[1] + ' season begins' : t[1] + ' rises today', body: (s ? 'Along with the star ' + t[1] + '. ' : '') + temp + '.' });
  }
  const k = key === 'backup' ? 'backup_' + app : key === 'sunset' ? 'sunset_' + (data && data.n === 'car' ? 'car' : 'camp') : key;
  const m = M[k];
  if (!m) return null;
  Object.assign(base, { title: m[0], body: m[1] }, key === 'sunset' ? {} : data || {});
  if (key === 'azkarM') base.url = './#azkar=morning';
  if (key === 'azkarE') base.url = './#azkar=evening';
  if (key === 'white') base.url = './#moon';
  return base;
}

/* ---------- التحقق من المدخلات ---------- */
function cleanCfg(app, c) {
  c = c || {};
  const num = (v, lo, hi) => { v = Number(v); if (!isFinite(v)) throw new Error('bad number'); return Math.min(hi, Math.max(lo, v)); };
  let tz = String(c.tz || 'UTC').slice(0, 64);
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch (e) { tz = 'UTC'; }
  const p = c.prefs || {};
  const out = { tz, lang: c.lang === 'en' ? 'en' : 'ar', prefs: {} };
  if (app === 'falaq') {
    out.lat = Math.round(num(c.lat, -90, 90) * 100) / 100;
    out.lng = Math.round(num(c.lng, -180, 180) * 100) / 100;
    out.method = globalThis.Astro.METHODS[c.method] ? c.method : 'umm_alqura';
    out.asr = c.asr === 2 ? 2 : 1;
    out.adjust = {}; out.prayers = {};
    KEYS.forEach(k => { out.adjust[k] = Math.round(num((c.adjust || {})[k] || 0, -30, 30)); out.prayers[k] = !!(c.prayers || {})[k]; });
    const r = c.rem || {};
    out.rem = { pre: [0, 5, 10, 15].includes(+r.pre) ? +r.pre : 0, azkarM: !!r.azkarM, azkarE: !!r.azkarE, kahf: !!r.kahf, white: !!r.white };
  } else {
    out.prefs.backup = p.backup !== false;
    out.count = Math.max(0, Math.min(1e6, Math.floor(Number(c.count) || 0)));
    out.lastBackup = Number(c.lastBackup) > 0 ? Math.min(Number(c.lastBackup), Date.now()) : null;
    out.since = Number(c.since) > 0 ? Math.min(Number(c.since), Date.now()) : Date.now();
  }
  if (app === 'sahm') {
    out.prefs.seasons = !!p.seasons;
    out.prefs.sunset = p.sunset !== false;
    // المخيم والسيارة: إحداثيات مقرّبة (≈100 م) ووقت التثبيت فقط
    out.pts = (Array.isArray(c.pts) ? c.pts : []).slice(0, 2).filter(x => x && (x.n === 'camp' || x.n === 'car'))
      .map(x => ({ n: x.n, lat: Math.round(num(x.lat, -90, 90) * 1000) / 1000, lng: Math.round(num(x.lng, -180, 180) * 1000) / 1000, t: Math.min(Number(x.t) || Date.now(), Date.now()) }));
  }
  if (app === 'khuta') {
    out.prefs.anniv = p.anniv !== false; out.prefs.before = p.before !== false; out.prefs.after = p.after !== false;
    const okD = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
    out.trips = (Array.isArray(c.trips) ? c.trips : []).slice(0, 1000)
      .filter(t => t && /^[\w-]{1,64}$/.test(String(t.i)) && okD(t.d))
      .map(t => ({ i: String(t.i), d: String(t.d), e: okD(t.e) && t.e >= t.d ? String(t.e) : null }))
      .sort((a, b) => a.i < b.i ? -1 : 1);
  }
  return out;
}
function okEndpoint(env, u) {
  try {
    const url = new URL(u);
    if (env.DEV_ALLOW_ANY_ENDPOINT === '1') return true;
    return url.protocol === 'https:' && PUSH_HOSTS.some(r => r.test(url.hostname));
  } catch (e) { return false; }
}

/* ---------- قاعدة البيانات ---------- */
/* الجداول: تُنشأ وتُرقّى مرة واحدة لكل رقم مخطط. أول طلب بعد تشغيل الخادم يقرأ رقم المخطط بسطر واحد
   بدل ~٢٠ أمر، ولا يعيد الإنشاء إلا إذا ارتفع SCHEMA. ارفع الرقم مع أي جدول أو عمود جديد هنا. */
const SCHEMA = 5;
let ready = false;
async function init(env) {
  if (ready) return;
  try { const r = await env.DB.prepare("SELECT v FROM config WHERE k = 'schema'").first(); if (r && +r.v >= SCHEMA) { ready = true; return; } } catch (e) { /* أول تشغيل: جدول config غير موجود */ }
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS subs (id TEXT PRIMARY KEY, endpoint TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, cfg TEXT NOT NULL, next_at INTEGER, next_key TEXT, updated INTEGER)').run();
  // ترقية من الإصدار الأول (فلق فقط)
  const cols = (await env.DB.prepare('PRAGMA table_info(subs)').all()).results.map(r => r.name);
  if (!cols.includes('app')) await env.DB.prepare("ALTER TABLE subs ADD COLUMN app TEXT NOT NULL DEFAULT 'falaq'").run();
  if (!cols.includes('state')) await env.DB.prepare("ALTER TABLE subs ADD COLUMN state TEXT NOT NULL DEFAULT '{}'").run();
  if (!cols.includes('next_data')) await env.DB.prepare('ALTER TABLE subs ADD COLUMN next_data TEXT').run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS subs_next ON subs (next_at)').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS config (k TEXT PRIMARY KEY, v TEXT)').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS outbox (n INTEGER PRIMARY KEY AUTOINCREMENT, sub_id TEXT NOT NULL, msg INTEGER NOT NULL)').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS messages (n INTEGER PRIMARY KEY AUTOINCREMENT, created INTEGER, apps TEXT, body TEXT, total INTEGER)').run();
  // الإحصائيات: أجهزة مجهولة (معرّف عشوائي يولّده الجهاز نفسه، بدون أي بيانات شخصية)
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS devices (app TEXT NOT NULL, dev TEXT NOT NULL, first INTEGER, last INTEGER, inst INTEGER DEFAULT 0, plat TEXT, ver TEXT, lang TEXT, opens INTEGER DEFAULT 0, PRIMARY KEY (app, dev))').run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS devices_last ON devices (last)').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS days (day TEXT NOT NULL, app TEXT NOT NULL, dev TEXT NOT NULL, opens INTEGER DEFAULT 0, PRIMARY KEY (day, app, dev))').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS pages (day TEXT NOT NULL, path TEXT NOT NULL, n INTEGER DEFAULT 0, PRIMARY KEY (day, path))').run();
  // نسخة التطبيق (ch): web متصفح · pwa الشاشة الرئيسية · apk أندرويد مباشر · play Google Play · ios App Store
  // hb = كل كم ثانية يرسل الجهاز نبضة (عشان «متصل الآن» يكون دقيق)، away = قفل التطبيق أو طلع منه
  const dcols = (await env.DB.prepare('PRAGMA table_info(devices)').all()).results.map(r => r.name);
  if (!dcols.includes('ch')) await env.DB.prepare('ALTER TABLE devices ADD COLUMN ch TEXT').run();
  if (!dcols.includes('build')) await env.DB.prepare('ALTER TABLE devices ADD COLUMN build TEXT').run();
  if (!dcols.includes('hb')) await env.DB.prepare('ALTER TABLE devices ADD COLUMN hb INTEGER DEFAULT 0').run();
  if (!dcols.includes('away')) await env.DB.prepare('ALTER TABLE devices ADD COLUMN away INTEGER DEFAULT 0').run();
  if (!dcols.includes('osv')) await env.DB.prepare('ALTER TABLE devices ADD COLUMN osv TEXT').run();
  // النشاط بالساعة (لرسم آخر ٤٨ ساعة): جهاز واحد مرة وحدة لكل ساعة
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS hours (h TEXT NOT NULL, app TEXT NOT NULL, dev TEXT NOT NULL, ch TEXT, PRIMARY KEY (h, app, dev))').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS sched (n INTEGER PRIMARY KEY AUTOINCREMENT, created INTEGER, at INTEGER NOT NULL, apps TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL DEFAULT \'wait\', result TEXT, done INTEGER)').run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS sched_at ON sched (status, at)').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS appcfg (app TEXT PRIMARY KEY, v TEXT NOT NULL, updated INTEGER)').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS stories (id TEXT PRIMARY KEY, app TEXT NOT NULL, data TEXT NOT NULL, active INTEGER DEFAULT 1, created INTEGER, updated INTEGER)').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS reports (week TEXT PRIMARY KEY, created INTEGER, subject TEXT, html TEXT, sent INTEGER DEFAULT 0, err TEXT)').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS afail (ip TEXT PRIMARY KEY, n INTEGER, last INTEGER, lock INTEGER)').run();
  // صندوق الرسائل (نموذج التواصل في الموقع والتطبيقات) والأخطاء (تصل من عدّاد الاستخدام)
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS inbox (n INTEGER PRIMARY KEY AUTOINCREMENT, created INTEGER, app TEXT, topic TEXT, name TEXT, email TEXT, body TEXT, lang TEXT, src TEXT, ip TEXT, seen INTEGER DEFAULT 0, done INTEGER DEFAULT 0)').run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS inbox_ip ON inbox (ip, created)').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS errs (id TEXT PRIMARY KEY, app TEXT, ver TEXT, ch TEXT, plat TEXT, msg TEXT, src TEXT, line INTEGER, stack TEXT, n INTEGER DEFAULT 1, devs INTEGER DEFAULT 1, first INTEGER, last INTEGER, done INTEGER DEFAULT 0)').run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS errs_last ON errs (last)').run();
  // الأجهزة المستبعدة من الإحصائيات (أجهزتك وأجهزة اختبار Google)، وسجل دخول اللوحة
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS excl (app TEXT NOT NULL, dev TEXT NOT NULL, at INTEGER, why TEXT, PRIMARY KEY (app, dev))').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS aseen (ip TEXT PRIMARY KEY, ua TEXT, country TEXT, first INTEGER, last INTEGER, n INTEGER DEFAULT 0)').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS alog (n INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER, ip TEXT, ok INTEGER, ua TEXT, country TEXT)').run();
  await env.DB.prepare("INSERT INTO config (k, v) VALUES ('schema', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(String(SCHEMA)).run();
  ready = true;
}
const nextCols = n => [n ? n.at : Date.now() + 6 * 36e5, n ? n.key : null, n && n.data ? JSON.stringify(n.data) : null];

/* ---------- الواجهة ---------- */
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Epoch', 'Access-Control-Max-Age': '86400' };
const json = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: Object.assign({ 'Content-Type': 'application/json' }, CORS) });
// توحيد المفتاح: أرقام عربية/فارسية ← إنجليزية، وحذف المسافات
const normKey = k => String(k || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/\s+/g, '');
const isAdmin = (req, env) => !!env.ADMIN_KEY && safeEqual(normKey(decodeURIComponent((req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, ''))), normKey(env.ADMIN_KEY));

async function handle(req, env) {
  const url = new URL(req.url);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (!env.DB) return json({ error: 'D1 database binding "DB" is missing' }, 500);
  await init(env);
  if (req.method === 'GET' && url.pathname === '/vapid') return json({ key: (await vapid(env)).pub });
  if (req.method === 'GET' && url.pathname === '/') return json({ ok: true, service: 'wamdarc-push', apps: APPS });
  if (req.method === 'GET' && url.pathname === '/stats') {
    if (!env.ADMIN_KEY) return json({ error: 'no-key' }, 503);
    { const g = await adminGate(req, env.DB, () => isAdmin(req, env)); if (g !== 'ok') return json({ error: g === 'locked' ? 'locked' : 'unauthorized' }, g === 'locked' ? 429 : 401); }
    const { results } = await env.DB.prepare("SELECT app, COUNT(*) AS n FROM subs GROUP BY app").all();
    const q = await env.DB.prepare('SELECT COUNT(*) AS n FROM outbox').first();
    const hist = (await env.DB.prepare('SELECT created, apps, body, total FROM messages ORDER BY n DESC LIMIT 8').all()).results;
    return json({ apps: results, queued: q ? q.n : 0, perTick: perTick(env), history: hist });
  }
  if (req.method === 'GET' && (url.pathname === '/cfg' || url.pathname === '/stories')) return publicRoute(url, env);
  if (req.method === 'GET' && url.pathname === '/pub') return pub(env);
  if (req.method === 'GET' && url.pathname === '/site-cfg') { const st = await settings(env); return new Response(JSON.stringify(st.site), { headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60' }, CORS) }); }
  if (url.pathname.startsWith('/admin/')) {
    if (!env.ADMIN_KEY) return json({ error: 'no-key' }, 503);
    { const g = await adminGate(req, env.DB, () => isAdmin(req, env)); if (g !== 'ok') return json({ error: g === 'locked' ? 'locked' : 'unauthorized' }, g === 'locked' ? 429 : 401); }
    if (url.pathname !== '/admin/epoch') {
      // «قفل كل الجلسات»: أي جهاز معه رقم جلسة قديم يطلع ويحتاج يدخل المفتاح من جديد
      const st = await settings(env), e = parseInt(req.headers.get('X-Admin-Epoch'), 10) || 0;
      if (st.sec.epoch && e !== st.sec.epoch) return json({ error: 'expired' }, 401);
    }
    return adminRoute(req, url, env);
  }
  if (req.method === 'GET' && url.pathname === '/live') {
    if (!env.ADMIN_KEY) return json({ error: 'no-key' }, 503);
    { const g = await adminGate(req, env.DB, () => isAdmin(req, env)); if (g !== 'ok') return json({ error: g === 'locked' ? 'locked' : 'unauthorized' }, g === 'locked' ? 429 : 401); }
    return json(await live(env));
  }
  if (req.method === 'GET' && url.pathname === '/analytics') {
    if (!env.ADMIN_KEY) return json({ error: 'no-key' }, 503);
    { const g = await adminGate(req, env.DB, () => isAdmin(req, env)); if (g !== 'ok') return json({ error: g === 'locked' ? 'locked' : 'unauthorized' }, g === 'locked' ? 429 : 401); }
    return json(await analytics(env));
  }
  if (req.method !== 'POST') return json({ error: 'not found' }, 404);
  const text = await req.text();
  if (text.length > 64000) return json({ error: 'too large' }, 413);
  let body; try { body = JSON.parse(text); } catch (e) { return json({ error: 'bad json' }, 400); }

  if (url.pathname === '/hit') return json(await hit(env, body));
  if (url.pathname === '/err') return json(await errIn(env, body));
  if (url.pathname === '/contact') { const r = await contactIn(req, env, body); return json(r, r.error ? 400 : 200); }
  if (url.pathname === '/subscribe') {
    const app = APPS.includes(body.app) ? body.app : 'falaq';
    const s = body.sub || {};
    if (!s.endpoint || !s.keys || !s.keys.p256dh || !s.keys.auth || !okEndpoint(env, s.endpoint)) return json({ error: 'bad subscription' }, 400);
    let cfg; try { cfg = cleanCfg(app, body.cfg); } catch (e) { return json({ error: 'bad settings' }, 400); }
    const id = await sha256hex(s.endpoint), now = Date.now();
    const old = await env.DB.prepare('SELECT state FROM subs WHERE id = ?').bind(id).first();
    const state = old ? JSON.parse(old.state || '{}') : {};
    const n = nextEvent(app, cfg, state, now + 30e3);
    const [nAt, nKey, nData] = nextCols(n);
    await env.DB.prepare('INSERT INTO subs (id, app, endpoint, p256dh, auth, cfg, state, next_at, next_key, next_data, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11) ON CONFLICT(id) DO UPDATE SET app = ?2, endpoint = ?3, p256dh = ?4, auth = ?5, cfg = ?6, next_at = ?8, next_key = ?9, next_data = ?10, updated = ?11')
      .bind(id, app, s.endpoint, s.keys.p256dh, s.keys.auth, JSON.stringify(cfg), JSON.stringify(state), nAt, nKey, nData, now).run();
    let test = null;
    if (body.test) {
      const m = MSG[cfg.lang]['test_' + app];
      test = await sendPush(env, { endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth }, { title: m[0], body: m[1], tag: app + '-test', lang: cfg.lang, kind: 'test' }, 'high');
    }
    return json({ ok: true, next: n ? { at: n.at, key: n.key } : null, test });
  }
  if (url.pathname === '/unsubscribe') {
    if (body.endpoint) await env.DB.prepare('DELETE FROM subs WHERE id = ?').bind(await sha256hex(body.endpoint)).run();
    return json({ ok: true });
  }
  if (url.pathname === '/broadcast') {
    if (!env.ADMIN_KEY) return json({ error: 'no-key' }, 503);
    { const g = await adminGate(req, env.DB, () => isAdmin(req, env)); if (g !== 'ok') return json({ error: g === 'locked' ? 'locked' : 'unauthorized' }, g === 'locked' ? 429 : 401); }
    const r = await queueBroadcast(env, body);
    if (r.error) return json(r, 400);
    return json({ ok: true, queued: r.queued, perTick: perTick(env) });
  }
  return json({ error: 'not found' }, 404);
}

async function queueBroadcast(env, body) {
  const apps = (Array.isArray(body.apps) ? body.apps : []).filter(a => APPS.includes(a));
  const clip = (s, n) => String(s || '').trim().slice(0, n);
  const msg = { ar: { title: clip(body.ar && body.ar.title, 80), body: clip(body.ar && body.ar.body, 300) }, en: { title: clip(body.en && body.en.title, 80), body: clip(body.en && body.en.body, 300) }, kind: body.kind === 'update' ? 'update' : 'news' };
  if (!msg.en.title) msg.en = msg.ar;
  if (!apps.length || !msg.ar.title) return { error: 'missing' };
  const ph = apps.map(() => '?').join(',');
  const ins = await env.DB.prepare('INSERT INTO messages (created, apps, body, total) VALUES (?, ?, ?, 0)').bind(Date.now(), apps.join(','), JSON.stringify(msg)).run();
  const mid = ins.meta.last_row_id;
  const r = await env.DB.prepare('INSERT INTO outbox (sub_id, msg) SELECT id, ? FROM subs WHERE app IN (' + ph + ')').bind(mid, ...apps).run();
  const total = r.meta.changes || 0;
  await env.DB.prepare('UPDATE messages SET total = ? WHERE n = ?').bind(total, mid).run();
  return { queued: total };
}

/* ---------- الإحصائيات (لكل التطبيقات والموقع) ---------- */
const STAT_APPS = ['site', 'sahm', 'falaq', 'khuta', 'siraj', 'nabd', 'harf'];
const ONLINE_MS = 150e3;                                     // متصل الآن = آخر نبضة خلال دقيقتين ونص
const ryDay = t => new Date(t + 3 * 36e5).toISOString().slice(0, 10);   // اليوم بتوقيت الرياض
const CHANNELS = ['web', 'pwa', 'apk', 'play', 'ios'];
const ryHour = t => new Date(t + 3 * 36e5).toISOString().slice(0, 13);   // الساعة بتوقيت الرياض
// متصل الآن: آخر نبضة خلال ضعفين ونص من فترة النبض (٣٠ ث ← ٧٥ ث). الأجهزة القديمة (بدون hb) دقيقتين ونص.
const onlineSql = (now) => `(away = 0 AND last >= ${now} - (CASE WHEN hb > 0 THEN hb * 2500 ELSE ${ONLINE_MS} END))`;
async function hit(env, b) {
  const app = String(b.app || ''), dev = String(b.dev || '');
  if (!/^[a-z]{2,16}$/.test(app) || !/^[a-z0-9]{8,32}$/.test(dev)) return { ok: false };   // أي تطبيق جديد ينقبل بدون تعديل الخادم
  if ((await exclSet(env)).has(app + '|' + dev)) return { ok: true, hb: 30 };   // جهاز مستبعد من الإحصائيات
  const now = Date.now(), day = ryDay(now), ev = ['open', 'beat', 'bye'].includes(b.ev) ? b.ev : 'beat', open = ev === 'open' ? 1 : 0;
  const plat = ['ios', 'android', 'desktop'].includes(b.plat) ? b.plat : 'other';
  // التطبيقات القديمة ما ترسل ch: نستنتجها من «مثبّت على الشاشة»
  const ch = CHANNELS.includes(b.ch) ? b.ch : (b.inst ? 'pwa' : 'web');
  const inst = ch === 'web' ? (b.inst ? 1 : 0) : 1;
  const ver = String(b.ver || '').slice(0, 16), build = String(b.build || '').replace(/[^0-9a-z.+-]/gi, '').slice(0, 12), lang = b.lang === 'en' ? 'en' : 'ar';
  const osv = String(b.osv || '').replace(/[^0-9a-z. _-]/gi, '').slice(0, 16);
  const hb = Math.max(0, Math.min(300, parseInt(b.hb, 10) || 0)), away = ev === 'bye' ? 1 : 0;
  const st = [env.DB.prepare("INSERT INTO devices (app, dev, first, last, inst, plat, ver, lang, opens, ch, build, hb, away, osv) VALUES (?1, ?2, ?3, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13) ON CONFLICT(app, dev) DO UPDATE SET last = ?3, inst = MAX(inst, ?4), plat = ?5, ver = CASE WHEN ?6 <> '' THEN ?6 ELSE ver END, lang = ?7, opens = opens + ?8, ch = ?9, build = CASE WHEN ?10 <> '' THEN ?10 ELSE build END, hb = ?11, away = ?12, osv = CASE WHEN ?13 <> '' THEN ?13 ELSE osv END")
    .bind(app, dev, now, inst, plat, ver, lang, open, ch, build, hb, away, osv)];
  if (!away) st.push(env.DB.prepare('INSERT OR IGNORE INTO hours (h, app, dev, ch) VALUES (?, ?, ?, ?)').bind(ryHour(now), app, dev, ch));
  if (open) {
    st.push(env.DB.prepare('INSERT INTO days (day, app, dev, opens) VALUES (?, ?, ?, 1) ON CONFLICT(day, app, dev) DO UPDATE SET opens = opens + 1').bind(day, app, dev));
    const path = app === 'site' ? String(b.path || '/').replace(/[?#].*$/, '').slice(0, 60) : '';
    if (path) st.push(env.DB.prepare('INSERT INTO pages (day, path, n) VALUES (?, ?, 1) ON CONFLICT(day, path) DO UPDATE SET n = n + 1').bind(day, path));
  }
  await env.DB.batch(st);
  return { ok: true, hb: 30 };
}

/* ---------- مباشر: كل شي عن التطبيقات في طلب واحد سريع (لوحة الإدارة تحدّثه كل ١٠ ثواني) ---------- */
async function live(env) {
  const now = Date.now(), today = ryDay(now), startToday = Date.parse(today + 'T00:00:00+03:00');
  const q = (sql, ...a) => env.DB.prepare(sql).bind(...a).all().then(r => r.results || []);
  const ON = onlineSql(now);
  const CH = "COALESCE(ch, CASE WHEN inst = 1 THEN 'pwa' ELSE 'web' END)";
  const [byCh, byPlat, vers, recent, hours, subs, todayCh] = await Promise.all([
    q(`SELECT app, ${CH} ch, COUNT(*) total, SUM(${ON}) online, SUM(last >= ?) d1, SUM(last >= ?) d7, SUM(last >= ?) d30, SUM(first >= ?) new_today, SUM(opens) opens, MAX(last) last FROM devices GROUP BY app, ${CH}`, now - 864e5, now - 7 * 864e5, now - 30 * 864e5, startToday),
    q(`SELECT app, plat, COUNT(*) total, SUM(${ON}) online FROM devices GROUP BY app, plat`),
    q(`SELECT app, ${CH} ch, ver, MAX(build) build, COUNT(*) n, SUM(${ON}) online FROM devices WHERE ver <> '' AND last >= ? GROUP BY app, ${CH}, ver ORDER BY n DESC`, now - 30 * 864e5),
    q(`SELECT app, ${CH} ch, plat, osv, ver, build, lang, first, last, opens, ${ON} online FROM devices ORDER BY last DESC LIMIT 40`),
    q('SELECT h, app, COUNT(*) n FROM hours WHERE h >= ? GROUP BY h, app ORDER BY h', ryHour(now - 47 * 36e5)),
    q('SELECT app, COUNT(*) n FROM subs GROUP BY app'),
    q(`SELECT d.app, ${CH.replace(/(ch|inst)/g, 'v.$1')} ch, COUNT(*) n FROM days d JOIN devices v ON v.app = d.app AND v.dev = d.dev WHERE d.day = ? GROUP BY d.app, 2`, today)
  ]);
  return { now, today, hour: ryHour(now), online_ms: ONLINE_MS, apps: STAT_APPS, channels: CHANNELS, byCh, byPlat, vers, recent, hours, subs, todayCh };
}
async function analytics(env) {
  const now = Date.now(), today = ryDay(now), d = n => ryDay(now - n * DAY);
  const q = (sql, ...a) => env.DB.prepare(sql).bind(...a).all().then(r => r.results || []);
  const [totals, active, plat, ver, series, pages, recent, subs, fresh] = await Promise.all([
    q(`SELECT app, COUNT(*) total, SUM(inst) inst, SUM(${onlineSql(now)}) online, SUM(first >= ?) new_today, SUM(opens) opens FROM devices GROUP BY app`, Date.parse(today + 'T00:00:00+03:00')),
    q('SELECT app, COUNT(DISTINCT CASE WHEN day = ? THEN dev END) today, COUNT(DISTINCT CASE WHEN day >= ? THEN dev END) d7, COUNT(DISTINCT dev) d30 FROM days WHERE day >= ? GROUP BY app', today, d(6), d(29)),
    q('SELECT app, plat, COUNT(*) n, SUM(inst) inst FROM devices GROUP BY app, plat'),
    q("SELECT app, ver, COUNT(*) n FROM devices WHERE ver <> '' AND last >= ? GROUP BY app, ver ORDER BY n DESC", now - 30 * DAY),
    q('SELECT day, app, COUNT(*) n, SUM(opens) opens FROM days WHERE day >= ? GROUP BY day, app ORDER BY day', d(29)),
    q('SELECT path, SUM(n) n FROM pages WHERE day >= ? GROUP BY path ORDER BY n DESC LIMIT 12', d(29)),
    q('SELECT app, plat, inst, ver, first, last, opens FROM devices ORDER BY last DESC LIMIT 30'),
    q('SELECT app, COUNT(*) n FROM subs GROUP BY app'),
    q('SELECT app, first FROM devices WHERE first >= ?', now - 30 * DAY)
  ]);
  const newByDay = {};
  fresh.forEach(r => { const k = ryDay(r.first) + '|' + r.app; newByDay[k] = (newByDay[k] || 0) + 1; });
  return { now, today, online_ms: ONLINE_MS, apps: STAT_APPS, totals, active, plat, ver, series, newByDay, pages, recent, subs };
}

/* ---------- كل دقيقة: إرسال ما حان وقته ثم الرسائل العامة ---------- */
// الخطة المجانية في Cloudflare تعطي ~10 ملي ثانية معالجة لكل تشغيل، وكل إشعار يكلّف ~1.3 ملي ثانية.
// مع الخطة المدفوعة ($5) ضع المتغير MAX_PER_TICK = 500
const perTick = env => Math.max(1, Math.min(2000, parseInt(env.MAX_PER_TICK, 10) || 6));
async function tick(env) {
  await init(env);
  try { await runSched(env); } catch (e) { console.error('sched', e); }
  try { await maybeWeekly(env); } catch (e) { console.error('report', e); }
  const now = Date.now();
  let budget = perTick(env);
  const { results } = await env.DB.prepare('SELECT * FROM subs WHERE next_at <= ? ORDER BY next_at LIMIT ?').bind(now + 30e3, budget).all();
  for (const r of results || []) {
    // كل اشتراك لحاله: لو واحد فيه خطأ ما يوقف الباقين (كان اشتراك قديم يوقف كل إشعارات فلق)
    try {
      let cfg, state; try { cfg = JSON.parse(r.cfg); state = JSON.parse(r.state || '{}'); } catch (e) { throw e; }
      const app = r.app || 'falaq', lang = MSG[cfg.lang] ? cfg.lang : 'ar';
      // الأذان وما قبله: صالح 15 دقيقة فقط؛ التذكيرات الأخرى: 12 ساعة (لو تأخر الخادم)
      const urgent = KEYS.includes(r.next_key) || r.next_key === 'jumuah' || r.next_key === 'pre' || r.next_key === 'sunset';
      const fresh = r.next_key && now - r.next_at < (urgent ? 15 * 6e4 : 12 * 36e5);
      let payload = null;
      if (fresh) { try { payload = buildPayload(app, r.next_key, r.next_data ? JSON.parse(r.next_data) : null, lang); } catch (e) {} }
      if (r.next_key === 'backup') state.bk = now;
      // نحدّث الموعد القادم قبل الإرسال حتى لا يتكرر الإشعار
      const [nAt, nKey, nData] = nextCols(nextEvent(app, cfg, state, Math.max(now + 30e3, (r.next_at || 0) + 6e4)));
      await env.DB.prepare('UPDATE subs SET next_at = ?, next_key = ?, next_data = ?, state = ? WHERE id = ?').bind(nAt, nKey, nData, JSON.stringify(state), r.id).run();
      if (payload) {
        budget--;
        try {
          const st = await sendPush(env, r, payload, urgent ? 'high' : 'normal');
          if (st === 404 || st === 410) await env.DB.prepare('DELETE FROM subs WHERE id = ?').bind(r.id).run();
        } catch (e) {}
      }
    } catch (e) {
      try { await env.DB.prepare('UPDATE subs SET next_at = ? WHERE id = ?').bind(now + 6 * 36e5, r.id).run(); } catch (e2) {}
    }
  }
  if (budget <= 0) return;
  const { results: out } = await env.DB.prepare('SELECT o.n, o.msg, s.id, s.endpoint, s.p256dh, s.auth, s.cfg, s.app, m.body AS mbody FROM outbox o JOIN subs s ON s.id = o.sub_id JOIN messages m ON m.n = o.msg ORDER BY o.n LIMIT ?').bind(budget).all();
  for (const o of out || []) {
    await env.DB.prepare('DELETE FROM outbox WHERE n = ?').bind(o.n).run();
    try {
      const cfg = JSON.parse(o.cfg), msg = JSON.parse(o.mbody), lang = cfg.lang === 'en' ? 'en' : 'ar', t = msg[lang] || msg.ar;
      const st = await sendPush(env, o, { title: t.title, body: t.body, tag: o.app + '-msg-' + o.msg, lang, kind: msg.kind }, 'normal');
      if (st === 404 || st === 410) await env.DB.prepare('DELETE FROM subs WHERE id = ?').bind(o.id).run();
    } catch (e) {}
  }
  // تنظيف رسائل لاشتراكات محذوفة
  await env.DB.prepare('DELETE FROM outbox WHERE sub_id NOT IN (SELECT id FROM subs)').run();
  // الإحصائيات والسجلات تنحفظ دائماً (بدون حذف تلقائي) — النسخ الاحتياطي من admin.wamdarc.com
}

/* =====================================================================
   إدارة التطبيقات من admin.wamdarc.com
   - الإشعارات المجدولة (لكل التطبيقات الخمسة؛ سراج ونبض عبر Service Bindings)
   - رسالة داخل التطبيق (إعلان/تنبيه) لكل تطبيق — تقرأها التطبيقات من /cfg
   - قصص سراج المضافة من اللوحة — يقرأها سراج من /stories
   - التقرير الأسبوعي كل أحد ٩ صباحاً بتوقيت الرياض (إيميل عبر Cloudflare Email Routing)
   ===================================================================== */
const ALL_APPS = ['sahm', 'falaq', 'khuta', 'siraj', 'nabd', 'harf'];   // حرف: رسائل داخل التطبيق والتقرير فقط (ما عنده إشعارات)
const APP_AR = { site: 'الموقع', sahm: 'سهم', falaq: 'فلق', khuta: 'خطى', siraj: 'سراج', nabd: 'نبض', harf: 'حرف' };   // بدون تشكيل (قاعدة الأسماء)
const clipS = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const svcPath = { siraj: 'SIRAJ', nabd: 'NABD' };

async function callSvc(env, app, path, method, body) {
  const b = env[svcPath[app]];
  if (!b) return { error: 'no-binding' };
  try {
    const r = await b.fetch('https://' + app + '-api' + path, { method: method || 'GET', headers: { Authorization: 'Bearer ' + encodeURIComponent(env.ADMIN_KEY || ''), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch (e) { j = { error: 'http-' + r.status }; }
    if (!r.ok && !j.error) j.error = 'http-' + r.status;
    return j;
  } catch (e) { return { error: 'fetch' }; }
}

/* ---------- الإشعارات المجدولة ---------- */
function cleanMsg(b) {
  const apps = (Array.isArray(b.apps) ? b.apps : []).filter(a => ALL_APPS.includes(a));
  const ar = { title: clipS(b.ar && b.ar.title, 80), body: clipS(b.ar && b.ar.body, 300) };
  const en = { title: clipS(b.en && b.en.title, 80), body: clipS(b.en && b.en.body, 300) };
  return { apps, ar, en, kind: b.kind === 'update' ? 'update' : 'news' };
}
async function sendNow(env, m) {
  const out = {};
  const pushApps = m.apps.filter(a => APPS.includes(a));
  if (pushApps.length) { const r = await queueBroadcast(env, Object.assign({}, m, { apps: pushApps })); out.push = r.error ? { error: r.error } : { queued: r.queued }; }
  for (const a of ['siraj', 'nabd']) if (m.apps.includes(a)) { const r = await callSvc(env, a, '/broadcast', 'POST', { ar: m.ar }); out[a] = r.error ? { error: r.error } : { sent: r.sent || 0 }; }
  return out;
}
async function runSched(env) {
  const now = Date.now();
  const due = (await env.DB.prepare("SELECT * FROM sched WHERE status = 'wait' AND at <= ? ORDER BY at LIMIT 3").bind(now).all()).results || [];
  for (const j of due) {
    const lock = await env.DB.prepare("UPDATE sched SET status = 'sending' WHERE n = ? AND status = 'wait'").bind(j.n).run();
    if (!lock.meta.changes) continue;
    let res, ok = true;
    try { res = await sendNow(env, JSON.parse(j.body)); ok = !Object.values(res).some(x => x.error); } catch (e) { res = { error: String(e && e.message || e) }; ok = false; }
    await env.DB.prepare('UPDATE sched SET status = ?, result = ?, done = ? WHERE n = ?').bind(ok ? 'sent' : 'error', JSON.stringify(res), Date.now(), j.n).run();
  }
  // لو علِق شي على «sending» أكثر من ١٠ دقائق نرجّعه خطأ (ما نعيد الإرسال تلقائياً تجنباً للتكرار)
  await env.DB.prepare("UPDATE sched SET status = 'error', result = '{\"error\":\"timeout\"}', done = ? WHERE status = 'sending' AND at < ?").bind(now, now - 10 * 6e4).run();
}

/* ---------- رسالة داخل التطبيق ---------- */
function cleanCfgMsg(m) {
  if (!m || !m.on) return null;
  const t = Date.now(), tone = ['info', 'promo', 'warn'].includes(m.tone) ? m.tone : 'info';
  return {
    on: true, id: clipS(m.id, 24) || ('m' + t.toString(36)), tone, once: !!m.once,
    ar: { title: clipS(m.ar && m.ar.title, 80), body: clipS(m.ar && m.ar.body, 400), btn: clipS(m.ar && m.ar.btn, 30) },
    en: { title: clipS(m.en && m.en.title, 80), body: clipS(m.en && m.en.body, 400), btn: clipS(m.en && m.en.btn, 30) },
    link: /^https:\/\/[^\s"<>]{3,300}$/.test(String(m.link || '')) ? String(m.link) : '',
    from: +m.from || 0, until: +m.until || 0
  };
}
async function getCfg(env) {
  const rows = (await env.DB.prepare('SELECT app, v, updated FROM appcfg').all()).results || [];
  const o = {}; rows.forEach(r => { try { o[r.app] = Object.assign(JSON.parse(r.v), { updated: r.updated }); } catch (e) {} });
  return o;
}

/* ---------- قصص سراج ---------- */
const SCENES = ['home', 'night', 'space', 'school', 'park', 'garden', 'sea', 'desert', 'road', 'kitchen', 'market', 'souq', 'mosque', 'mountain', 'hills', 'fields', 'farm', 'rain', 'oldhome'];   // نفس مشاهد art.js في سراج
function cleanStory(d) {
  d = d || {};
  const pages = (Array.isArray(d.pages) ? d.pages : []).slice(0, 14).map(p => ({ t: clipS(p && p.t, 700), p: clipS(p && p.p, 8) || '✨', s: SCENES.includes(p && p.s) ? p.s : (SCENES.includes(d.scene) ? d.scene : 'home') })).filter(p => p.t);
  const out = { title: clipS(d.title, 80), value: clipS(d.value, 40) || 'قيمة جميلة', scene: SCENES.includes(d.scene) ? d.scene : 'home', pages };
  if (/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(String(d.date || ''))) out.date = String(d.date);
  if (!out.title || pages.length < 2) return null;
  return out;
}

async function publicRoute(url, env) {
  const app = String(url.searchParams.get('app') || '');
  const h = { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=120' };
  Object.assign(h, CORS);
  if (url.pathname === '/cfg') {
    if (!ALL_APPS.includes(app)) return new Response('{}', { headers: h });
    const c = await getCfg(env), now = Date.now();
    const pick = m => m && m.on && (!m.from || m.from <= now) && (!m.until || m.until > now) ? { id: m.id, tone: m.tone, once: m.once, ar: m.ar, en: m.en, link: m.link } : null;
    const msg = pick((c[app] || {}).msg) || pick((c.all || {}).msg);
    return new Response(JSON.stringify({ app, msg }), { headers: h });
  }
  if (app !== 'siraj') return new Response('{"stories":[]}', { headers: h });
  const rows = (await env.DB.prepare("SELECT id, data FROM stories WHERE app = 'siraj' AND active = 1 ORDER BY created").all()).results || [];
  const stories = []; rows.forEach(r => { try { stories.push(Object.assign({ id: r.id }, JSON.parse(r.data))); } catch (e) {} });
  return new Response(JSON.stringify({ stories }), { headers: h });
}

async function adminRoute(req, url, env) {
  const p = url.pathname, now = Date.now();
  let b = {};
  if (req.method === 'POST') { const t = await req.text(); if (t.length > 64000) return json({ error: 'too large' }, 413); try { b = JSON.parse(t || '{}'); } catch (e) { return json({ error: 'bad json' }, 400); } }
  // صندوق الرسائل
  if (p === '/admin/inbox' && req.method === 'GET') {
    const rows = (await env.DB.prepare('SELECT n, created, app, topic, name, email, body, lang, src, seen, done FROM inbox ORDER BY done, created DESC LIMIT 200').all()).results || [];
    return json({ items: rows, unseen: rows.filter(r => !r.seen).length });
  }
  if (p === '/admin/inbox/mark') {
    const n = +b.n, f = b.f === 'done' ? 'done' : 'seen', v = b.v === false ? 0 : 1;
    if (b.all) await env.DB.prepare('UPDATE inbox SET seen = 1').run();
    else await env.DB.prepare(`UPDATE inbox SET ${f} = ?, seen = 1 WHERE n = ?`).bind(v, n).run();
    return json({ ok: true });
  }
  if (p === '/admin/inbox/delete') { await env.DB.prepare('DELETE FROM inbox WHERE n = ?').bind(+b.n).run(); return json({ ok: true }); }
  // الأخطاء
  if (p === '/admin/errors' && req.method === 'GET') {
    const rows = (await env.DB.prepare('SELECT * FROM errs WHERE last >= ? ORDER BY done, last DESC LIMIT 200').bind(now - 30 * DAY).all()).results || [];
    return json({ items: rows });
  }
  if (p === '/admin/errors/mark') {
    if (b.all) await env.DB.prepare('UPDATE errs SET done = 1').run();
    else await env.DB.prepare('UPDATE errs SET done = ? WHERE id = ?').bind(b.v === false ? 0 : 1, String(b.id || '')).run();
    return json({ ok: true });
  }
  // الإعدادات
  if (p === '/admin/epoch') { const st = await settings(env, true); return json({ epoch: st.sec.epoch, idle: st.sec.idle }); }
  if (p === '/admin/settings' && req.method === 'GET') return json(await settings(env, true));
  if (p === '/admin/settings' && req.method === 'POST') return json(await saveSettings(env, b));
  if (p === '/admin/security') {
    const [seen, log, fail] = await Promise.all([
      env.DB.prepare('SELECT ip, ua, country, first, last, n FROM aseen ORDER BY last DESC LIMIT 30').all().then(r => r.results || []),
      env.DB.prepare('SELECT t, ip, ok, ua, country FROM alog ORDER BY t DESC LIMIT 60').all().then(r => r.results || []),
      env.DB.prepare("SELECT ip, n, last, lock FROM afail WHERE n > 0 OR lock > ? ORDER BY last DESC LIMIT 30").bind(now).all().then(r => r.results || [])
    ]);
    const me = (await sha256hex('af:' + (req.headers.get('CF-Connecting-IP') || 'local'))).slice(0, 24);
    return json({ seen: seen.map(r => Object.assign(r, { me: r.ip === me, ip: r.ip.slice(0, 6) })), log: log.map(r => Object.assign(r, { ip: r.ip.slice(0, 6) })), fail: fail.map(r => Object.assign(r, { ip: r.ip === '*' ? 'الكل' : r.ip.slice(0, 6) })) });
  }
  if (p === '/admin/security/clear') { await env.DB.batch([env.DB.prepare('DELETE FROM alog'), env.DB.prepare('DELETE FROM aseen'), env.DB.prepare('DELETE FROM afail WHERE lock < ?').bind(now)]); return json({ ok: true }); }
  // البيانات والتنظيف
  if (p === '/admin/devices') {
    const [recent, robots, ex] = await Promise.all([
      env.DB.prepare(`SELECT app, dev, COALESCE(ch, CASE WHEN inst = 1 THEN 'pwa' ELSE 'web' END) ch, plat, osv, ver, build, first, last, opens, ${onlineSql(now)} online FROM devices WHERE app <> 'site' ORDER BY last DESC LIMIT 40`).all().then(r => r.results || []),
      env.DB.prepare("SELECT app, dev, plat, osv, ver, build, first, last, opens FROM devices WHERE ch = 'play' AND opens <= 3 AND last - first < 1800000 AND last < ? ORDER BY first DESC LIMIT 500").bind(now - 36e5).all().then(r => r.results || []),
      env.DB.prepare('SELECT app, why, COUNT(*) n FROM excl GROUP BY app, why').all().then(r => r.results || [])
    ]);
    return json({ recent, robots, excluded: ex });
  }
  if (p === '/admin/devices/exclude') {
    const list = (Array.isArray(b.devs) ? b.devs : []).slice(0, 500).filter(d => d && /^[a-z]{2,16}$/.test(d.app) && /^[a-z0-9]{8,32}$/.test(d.dev));
    const why = b.why === 'robot' ? 'robot' : 'mine';
    for (let i = 0; i < list.length; i += 30) {
      const st = [];
      list.slice(i, i + 30).forEach(d => {
        st.push(env.DB.prepare('INSERT OR IGNORE INTO excl (app, dev, at, why) VALUES (?, ?, ?, ?)').bind(d.app, d.dev, now, why));
        st.push(env.DB.prepare('DELETE FROM devices WHERE app = ? AND dev = ?').bind(d.app, d.dev));
        st.push(env.DB.prepare('DELETE FROM days WHERE app = ? AND dev = ?').bind(d.app, d.dev));
        st.push(env.DB.prepare('DELETE FROM hours WHERE app = ? AND dev = ?').bind(d.app, d.dev));
      });
      await env.DB.batch(st);
    }
    EXCL = null;
    try { await caches.default.delete(new Request('https://push.wamdarc.local/pub')); } catch (e) {}
    return json({ ok: true, n: list.length });
  }
  if (p === '/admin/clean') {
    const what = String(b.what || '');
    let r = null;
    if (what === 'errs-done') r = await env.DB.prepare('DELETE FROM errs WHERE done = 1').run();
    else if (what === 'errs-all') r = await env.DB.prepare('DELETE FROM errs').run();
    else if (what === 'inbox-done') r = await env.DB.prepare('DELETE FROM inbox WHERE done = 1').run();
    else if (what === 'inbox-old') r = await env.DB.prepare('DELETE FROM inbox WHERE created < ? AND done = 1').bind(now - 90 * DAY).run();
    else return json({ error: 'bad' }, 400);
    return json({ ok: true, n: (r.meta && r.meta.changes) || 0 });
  }
  if (p === '/admin/retention') return json(await retention(env));
  if (p === '/admin/restore' && req.method === 'POST') { const r = await restore(env, b); return json(r, r.error ? 400 : 200); }
  if (p === '/admin/releases') return json(await releases(env, url.searchParams.get('fresh') === '1'));
  if (p === '/admin/info') return json({ mail: !!env.MAIL, reportTo: !!env.REPORT_TO, siraj: !!env.SIRAJ, nabd: !!env.NABD, now });
  // الإشعارات المجدولة
  if (p === '/admin/sched' && req.method === 'GET') {
    const list = (await env.DB.prepare("SELECT n, created, at, apps, body, status, result, done FROM sched ORDER BY CASE status WHEN 'wait' THEN 0 ELSE 1 END, CASE status WHEN 'wait' THEN at ELSE -at END LIMIT 60").all()).results || [];
    return json({ items: list.map(r => Object.assign(r, { body: JSON.parse(r.body), result: r.result ? JSON.parse(r.result) : null })) });
  }
  if (p === '/admin/sched' && req.method === 'POST') {
    const m = cleanMsg(b), at = +b.at;
    if (!m.apps.length || !m.ar.title) return json({ error: 'missing' }, 400);
    if (!(at > now - 6e4 && at < now + 400 * DAY)) return json({ error: 'bad-time' }, 400);
    const r = await env.DB.prepare('INSERT INTO sched (created, at, apps, body) VALUES (?, ?, ?, ?)').bind(now, at, m.apps.join(','), JSON.stringify(m)).run();
    return json({ ok: true, n: r.meta.last_row_id });
  }
  if (p === '/admin/sched/cancel') { await env.DB.prepare("UPDATE sched SET status = 'cancel', done = ? WHERE n = ? AND status = 'wait'").bind(now, +b.n).run(); return json({ ok: true }); }
  // رسالة داخل التطبيق
  if (p === '/admin/cfg' && req.method === 'GET') return json({ cfg: await getCfg(env) });
  if (p === '/admin/cfg' && req.method === 'POST') {
    const app = String(b.app || '');
    if (app !== 'all' && !ALL_APPS.includes(app)) return json({ error: 'bad app' }, 400);
    const v = { msg: cleanCfgMsg(b.msg) };
    if (v.msg && !v.msg.ar.title && !v.msg.ar.body) return json({ error: 'missing' }, 400);
    await env.DB.prepare('INSERT INTO appcfg (app, v, updated) VALUES (?, ?, ?) ON CONFLICT(app) DO UPDATE SET v = excluded.v, updated = excluded.updated').bind(app, JSON.stringify(v), now).run();
    return json({ ok: true, msg: v.msg });
  }
  // قصص سراج
  if (p === '/admin/stories' && req.method === 'GET') {
    const rows = (await env.DB.prepare("SELECT id, data, active, created, updated FROM stories WHERE app = 'siraj' ORDER BY created DESC").all()).results || [];
    return json({ stories: rows.map(r => ({ id: r.id, active: !!r.active, created: r.created, updated: r.updated, data: JSON.parse(r.data) })) });
  }
  if (p === '/admin/stories' && req.method === 'POST') {
    const d = cleanStory(b.data);
    if (!d) return json({ error: 'story-invalid' }, 400);
    const id = /^x[a-z0-9]{4,12}$/.test(String(b.id || '')) ? String(b.id) : 'x' + now.toString(36);
    await env.DB.prepare("INSERT INTO stories (id, app, data, active, created, updated) VALUES (?, 'siraj', ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, active = excluded.active, updated = excluded.updated")
      .bind(id, JSON.stringify(d), b.active === false ? 0 : 1, now, now).run();
    return json({ ok: true, id });
  }
  if (p === '/admin/stories/delete') { await env.DB.prepare("DELETE FROM stories WHERE id = ? AND app = 'siraj'").bind(String(b.id || '')).run(); return json({ ok: true }); }
  // التقرير الأسبوعي
  if (p === '/admin/report' && req.method === 'GET') { const r = await buildReport(env); return json({ subject: r.subject, html: r.html }); }
  if (p === '/admin/report/send') {
    const r = await buildReport(env), err = await sendMail(env, r.subject, r.html);
    await env.DB.prepare('INSERT INTO reports (week, created, subject, html, sent, err) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(week) DO UPDATE SET created = excluded.created, subject = excluded.subject, html = excluded.html, sent = MAX(sent, excluded.sent), err = excluded.err')
      .bind('manual-' + ryDay(now), now, r.subject, r.html, err ? 0 : 1, err || null).run();
    return json(err ? { error: err } : { ok: true });
  }
  if (p === '/admin/reports') {
    const w = url.searchParams.get('week');
    if (w) { const r = await env.DB.prepare('SELECT * FROM reports WHERE week = ?').bind(w).first(); return json(r || { error: 'not found' }, r ? 200 : 404); }
    return json({ items: (await env.DB.prepare('SELECT week, created, subject, sent, err FROM reports ORDER BY created DESC LIMIT 30').all()).results || [] });
  }
  return json({ error: 'not found' }, 404);
}

let EXCL = null;
async function exclSet(env) {   // قائمة المستبعدين في الذاكرة، تتحدّث كل دقيقة
  if (EXCL && Date.now() - EXCL.t < 60e3) return EXCL.s;
  const rows = await env.DB.prepare('SELECT app, dev FROM excl').all().then(r => r.results || []).catch(() => []);
  EXCL = { t: Date.now(), s: new Set(rows.map(r => r.app + '|' + r.dev)) };
  return EXCL.s;
}

/* ---------- إعدادات اللوحة (تنحفظ في الخادم وتسري على كل الأجهزة) ---------- */
const SITE_APPS = ['sahm', 'falaq', 'khuta', 'harf', 'siraj', 'nabd'];
const SETTINGS_DEF = () => ({
  mail: { inbox: true, weekly: true, wday: 0, hour: 9, errors: false },
  site: { count: true, banner: { on: false, ar: '', en: '', link: '' }, stores: Object.fromEntries(SITE_APPS.map(a => [a, { play: '', ios: '' }])) },
  sec: { idle: 30, epoch: 0 }
});
let SET_CACHE = null;
async function settings(env, fresh) {
  if (!fresh && SET_CACHE && Date.now() - SET_CACHE.t < 20e3) return SET_CACHE.v;
  const d = SETTINGS_DEF(), r = await env.DB.prepare("SELECT v FROM config WHERE k = 'settings'").first().catch(() => null);
  let o = {}; try { o = r ? JSON.parse(r.v) : {}; } catch (e) {}
  const v = { mail: Object.assign(d.mail, o.mail), site: Object.assign(d.site, o.site), sec: Object.assign(d.sec, o.sec) };
  v.site.banner = Object.assign(SETTINGS_DEF().site.banner, (o.site || {}).banner);
  v.site.stores = Object.assign(SETTINGS_DEF().site.stores, (o.site || {}).stores);
  SET_CACHE = { t: Date.now(), v };
  return v;
}
const url_ = u => { u = String(u || '').trim().slice(0, 300); return /^https:\/\/[^\s"<>]+$/.test(u) ? u : ''; };
async function saveSettings(env, b) {
  const cur = await settings(env, true), m = b.mail || {}, si = b.site || {}, se = b.sec || {};
  const num = (x, lo, hi, df) => { x = parseInt(x, 10); return isNaN(x) ? df : Math.max(lo, Math.min(hi, x)); };
  const v = {
    mail: { inbox: m.inbox !== undefined ? !!m.inbox : cur.mail.inbox, weekly: m.weekly !== undefined ? !!m.weekly : cur.mail.weekly,
      wday: num(m.wday, 0, 6, cur.mail.wday), hour: num(m.hour, 0, 23, cur.mail.hour), errors: m.errors !== undefined ? !!m.errors : cur.mail.errors },
    site: { count: si.count !== undefined ? !!si.count : cur.site.count,
      banner: si.banner ? { on: !!si.banner.on, ar: clipS(si.banner.ar, 160), en: clipS(si.banner.en, 160), link: url_(si.banner.link) } : cur.site.banner,
      stores: Object.fromEntries(SITE_APPS.map(a => { const x = (si.stores || {})[a]; return [a, x ? { play: url_(x.play), ios: url_(x.ios) } : cur.site.stores[a]]; })) },
    sec: { idle: num(se.idle, 5, 720, cur.sec.idle), epoch: se.logoutAll ? Date.now() : cur.sec.epoch }
  };
  await env.DB.prepare("INSERT INTO config (k, v) VALUES ('settings', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(v)).run();
  SET_CACHE = { t: Date.now(), v };
  try { await caches.default.delete(new Request('https://push.wamdarc.local/pub')); } catch (e) {}
  return v;
}
function uaShort(u) {
  const os = /iPhone|iPad/.test(u) ? 'iPhone' : /Android/.test(u) ? 'أندرويد' : /Mac OS/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : /Linux/.test(u) ? 'Linux' : 'جهاز';
  const br = /Edg\//.test(u) ? 'Edge' : /CriOS|Chrome\//.test(u) ? 'Chrome' : /FxiOS|Firefox\//.test(u) ? 'Firefox' : /Safari\//.test(u) ? 'Safari' : '';
  return (br ? br + ' · ' : '') + os;
}

/* ---------- الاسترجاع اليدوي من ملف النسخة الاحتياطية ----------
   اللوحة ترسل الملف على دفعات صغيرة: { table, rows }. الدمج ما يمسح شي:
   الموجود يبقى، والناقص يرجع، والأرقام تاخذ الأكبر (مرات الفتح، آخر ظهور…). */
const RESTORE = {
  devices: { cols: ['app', 'dev', 'first', 'last', 'inst', 'plat', 'ver', 'lang', 'opens', 'ch', 'build', 'hb', 'away', 'osv'], key: ['app', 'dev'],
    up: 'first = MIN(COALESCE(devices.first, excluded.first), COALESCE(excluded.first, devices.first)), last = MAX(COALESCE(devices.last, 0), COALESCE(excluded.last, 0)), opens = MAX(COALESCE(devices.opens, 0), COALESCE(excluded.opens, 0)), inst = MAX(COALESCE(devices.inst, 0), COALESCE(excluded.inst, 0)), plat = COALESCE(devices.plat, excluded.plat), ver = COALESCE(NULLIF(devices.ver, \'\'), excluded.ver), lang = COALESCE(devices.lang, excluded.lang), ch = COALESCE(devices.ch, excluded.ch), build = COALESCE(NULLIF(devices.build, \'\'), excluded.build), osv = COALESCE(devices.osv, excluded.osv)' },
  days: { cols: ['day', 'app', 'dev', 'opens'], key: ['day', 'app', 'dev'], up: 'opens = MAX(COALESCE(days.opens, 0), COALESCE(excluded.opens, 0))' },
  pages: { cols: ['day', 'path', 'n'], key: ['day', 'path'], up: 'n = MAX(COALESCE(pages.n, 0), COALESCE(excluded.n, 0))' },
  hours: { cols: ['h', 'app', 'dev', 'ch'], key: ['h', 'app', 'dev'] },
  errs: { cols: ['id', 'app', 'ver', 'ch', 'plat', 'msg', 'src', 'line', 'stack', 'n', 'devs', 'first', 'last', 'done'], key: ['id'], up: 'n = MAX(errs.n, excluded.n), devs = MAX(errs.devs, excluded.devs), first = MIN(errs.first, excluded.first), last = MAX(errs.last, excluded.last)' },
  inbox: { cols: ['created', 'app', 'topic', 'name', 'email', 'body', 'lang', 'src', 'ip', 'seen', 'done'], dedupe: ['created', 'body'] },
  messages: { cols: ['created', 'apps', 'body', 'total'], dedupe: ['created', 'body'] }
};
async function restore(env, b) {
  const T = RESTORE[b.table], rows = Array.isArray(b.rows) ? b.rows : null;
  if (!T || !rows) return { error: 'bad' };
  if (rows.length > 200) return { error: 'too-many' };
  const cols = T.cols, ph = cols.map(() => '?').join(', ');
  let sql;
  if (T.dedupe) sql = `INSERT INTO ${b.table} (${cols.join(', ')}) SELECT ${ph} WHERE NOT EXISTS (SELECT 1 FROM ${b.table} WHERE ${T.dedupe.map(c => c + ' IS ?').join(' AND ')})`;
  else sql = `INSERT INTO ${b.table} (${cols.join(', ')}) VALUES (${ph}) ON CONFLICT(${T.key.join(', ')}) DO ${T.up ? 'UPDATE SET ' + T.up : 'NOTHING'}`;
  const val = v => v === undefined ? null : (typeof v === 'object' && v !== null ? JSON.stringify(v) : v);
  const stmts = [];
  for (const r of rows) {
    if (!r || typeof r !== 'object') continue;
    if (T.key && T.key.some(k => r[k] == null || r[k] === '')) continue;
    const a = cols.map(c => val(r[c]));
    if (T.dedupe) T.dedupe.forEach(c => a.push(val(r[c])));
    stmts.push(env.DB.prepare(sql).bind(...a));
  }
  if (!stmts.length) return { ok: true, n: 0 };
  const res = await env.DB.batch(stmts);
  return { ok: true, n: stmts.length, changed: res.reduce((x, r) => x + ((r.meta && r.meta.changes) || 0), 0) };
}

/* ---------- أرقام عامة للموقع (بدون أي تفاصيل أجهزة) ---------- */
async function pub(env) {
  const cache = caches.default, key = new Request('https://push.wamdarc.local/pub');
  const hit_ = await cache.match(key); if (hit_) return hit_;
  const now = Date.now();
  const rows = (await env.DB.prepare(`SELECT app, COUNT(*) total, SUM(${onlineSql(now)}) online, SUM(last >= ?) d30, SUM(opens) opens FROM devices WHERE app <> 'site' GROUP BY app`).bind(now - 30 * DAY).all()).results || [];
  const apps = {}; let total = 0, online = 0, d30 = 0, opens = 0;
  rows.forEach(r => { apps[r.app] = { devices: r.total, online: r.online || 0, opens: r.opens || 0 }; total += r.total; online += r.online || 0; d30 += r.d30 || 0; opens += r.opens || 0; });
  const res = new Response(JSON.stringify({ at: now, devices: total, active30: d30, online, opens, apps }), { headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60' }, CORS) });
  await cache.put(key, res.clone());
  return res;
}

/* ---------- نموذج التواصل ← صندوق الرسائل في لوحة الإدارة ---------- */
const TOPICS = ['general', 'idea', 'bug', 'help', 'press', 'sahm', 'falaq', 'khuta', 'siraj', 'nabd', 'harf'];
async function contactIn(req, env, b) {
  if (b.hp) return { ok: true };                                            // فخ الروبوتات
  const body = clipS(b.message, 3000), email = clipS(b.email, 120), name = clipS(b.name, 80);
  if (body.length < 5) return { error: 'short' };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { error: 'email' };
  const topic = TOPICS.includes(b.topic) ? b.topic : 'general', app = ALL_APPS.concat('site').includes(b.app) ? b.app : 'site';
  const now = Date.now(), ip = (await sha256hex('ct:' + (req.headers.get('CF-Connecting-IP') || 'local'))).slice(0, 24);
  const c = await env.DB.prepare('SELECT COUNT(*) n FROM inbox WHERE ip = ? AND created >= ?').bind(ip, now - 36e5).first();
  if (c && c.n >= 5) return { error: 'rate' };
  const r = await env.DB.prepare('INSERT INTO inbox (created, app, topic, name, email, body, lang, src, ip) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(now, app, topic, name, email, body, b.lang === 'en' ? 'en' : 'ar', clipS(b.src, 80), ip).run();
  if (env.MAIL && env.REPORT_TO && env.INBOX_MAIL !== '0' && (await settings(env)).mail.inbox) {
    const html = '<div dir="rtl" style="font-family:Tahoma,Arial;font-size:15px;line-height:1.8"><p><b>رسالة جديدة</b> · ' + esc(APP_AR[app] || app) + ' · ' + esc(topic) + '</p><p>' + esc(name || '—') + (email ? ' &lt;' + esc(email) + '&gt;' : '') + '</p><blockquote style="border-right:3px solid #6A3DE8;margin:0;padding:6px 14px;background:#f6f3ec">' + esc(body).replace(/\n/g, '<br>') + '</blockquote><p><a href="https://admin.wamdarc.com/#inbox">افتح صندوق الرسائل</a></p></div>';
    try { await sendMail(env, 'رسالة جديدة — ' + (APP_AR[app] || app), html); } catch (e) {}
  }
  return { ok: true, n: r.meta.last_row_id };
}

/* ---------- الأخطاء: نفس الخطأ يتجمّع في سطر واحد مع العدد ---------- */
async function errIn(env, b) {
  const app = String(b.app || ''), dev = String(b.dev || '');
  if (!/^[a-z]{2,16}$/.test(app) || !/^[a-z0-9]{8,32}$/.test(dev)) return { ok: false };
  const msg = clipS(b.msg, 300); if (!msg) return { ok: false };
  const src = clipS(String(b.src || '').replace(/^https?:\/\/[^/]+/, '').replace(/[?#].*$/, ''), 120), line = Math.max(0, parseInt(b.line, 10) || 0);
  const ver = clipS(b.ver, 16), ch = CHANNELS.includes(b.ch) ? b.ch : 'web', plat = ['ios', 'android', 'desktop'].includes(b.plat) ? b.plat : 'other';
  const id = (await sha256hex(app + '|' + ver + '|' + msg + '|' + src + '|' + line)).slice(0, 24), now = Date.now();
  const old = await env.DB.prepare('SELECT n FROM errs WHERE id = ?').bind(id).first();
  if (!old) {
    const c = await env.DB.prepare('SELECT COUNT(*) n FROM errs WHERE last >= ?').bind(now - DAY).first();
    if (c && c.n > 500) return { ok: false };                                // حد أعلى عشان ما تمتلي القاعدة
    // تنبيه بالبريد لخطأ جديد (مرة بالساعة كحد أعلى)
    try {
      if (env.MAIL && env.REPORT_TO && (await settings(env)).mail.errors) {
        const lm = await env.DB.prepare("SELECT v FROM config WHERE k = 'err_mail_at'").first();
        if (!lm || now - (+lm.v || 0) > 36e5) {
          await env.DB.prepare("INSERT INTO config (k, v) VALUES ('err_mail_at', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(String(now)).run();
          await sendMail(env, 'خطأ جديد — ' + (APP_AR[app] || app) + ' ' + ver, '<div dir="rtl" style="font-family:Tahoma,Arial;font-size:15px;line-height:1.8"><p><b>خطأ برمجي جديد</b> في ' + esc(APP_AR[app] || app) + ' ' + esc(ver) + '</p><pre dir="ltr" style="background:#f6f3ec;padding:10px;border-radius:8px;white-space:pre-wrap">' + esc(msg) + '\n' + esc(src) + ':' + line + '</pre><p><a href="https://admin.wamdarc.com/#errors">افتح تبويب الأخطاء</a></p></div>');
        }
      }
    } catch (e) {}
  }
  await env.DB.prepare('INSERT INTO errs (id, app, ver, ch, plat, msg, src, line, stack, n, devs, first, last) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 1, 1, ?10, ?10) ON CONFLICT(id) DO UPDATE SET n = MIN(n + 1, 1000000), last = ?10, ch = ?4, plat = ?5, done = 0, devs = devs + (CASE WHEN ?11 = 1 THEN 1 ELSE 0 END)')
    .bind(id, app, ver, ch, plat, msg, src, line, clipS(b.stack, 1200), now, b.first ? 1 : 0).run();
  return { ok: true };
}

/* ---------- الاحتفاظ: من جرّب التطبيق، كم رجع بعد يوم وأسبوع وشهر ---------- */
async function retention(env) {
  const now = Date.now(), from = now - 75 * DAY, dayMs = s => Date.parse(s + 'T00:00:00+03:00');
  const [devs, days] = await Promise.all([
    env.DB.prepare("SELECT app, dev, first FROM devices WHERE first >= ? AND app <> 'site'").bind(from).all().then(r => r.results || []),
    env.DB.prepare("SELECT app, dev, day FROM days WHERE day >= ? AND app <> 'site'").bind(ryDay(from)).all().then(r => r.results || [])
  ]);
  const act = new Map();
  days.forEach(r => { const k = r.app + '|' + r.dev; if (!act.has(k)) act.set(k, []); act.get(k).push(Math.round((dayMs(r.day) - dayMs(ryDay(0))) / DAY)); });
  const W = { d1: [1, 1], d7: [7, 13], d30: [28, 34] }, out = {};
  devs.forEach(d => {
    const a = out[d.app] || (out[d.app] = { cohort: 0, d1: [0, 0], d7: [0, 0], d30: [0, 0] });
    a.cohort++;
    const f = Math.round((dayMs(ryDay(d.first)) - dayMs(ryDay(0))) / DAY), today = Math.round((dayMs(ryDay(now)) - dayMs(ryDay(0))) / DAY);
    const list = act.get(d.app + '|' + d.dev) || [];
    for (const k in W) {
      const [lo, hi] = W[k];
      if (today - f < hi) continue;                                      // لسا ما مر وقت كافي
      a[k][1]++;
      if (list.some(x => x - f >= lo && x - f <= hi)) a[k][0]++;
    }
  });
  return { now, apps: out, windows: W };
}

/* ---------- الإصدارات: الويب من العدّاد، وأندرويد من إصدارات GitHub ---------- */
const GH_APPS = { siraj: 'bsshfi/siraj', nabd: 'bsshfi/nabd', falaq: 'bsshfi/falaq', sahm: 'bsshfi/sahm' };
async function releases(env, fresh) {
  const now = Date.now();
  if (!fresh) { const c = await env.DB.prepare("SELECT v FROM config WHERE k = 'rel_cache'").first(); if (c) { const o = JSON.parse(c.v); if (now - o.at < 10 * 60e3) return o; } }
  const web = (await env.DB.prepare("SELECT app, ver, COUNT(*) n, MAX(last) last FROM devices WHERE ver <> '' AND last >= ? AND COALESCE(ch, 'web') IN ('web', 'pwa') GROUP BY app, ver").bind(now - 14 * DAY).all()).results || [];
  const nat = (await env.DB.prepare("SELECT app, ch, ver, MAX(build) build, COUNT(*) n FROM devices WHERE ch IN ('apk', 'play', 'ios') GROUP BY app, ch, ver").all()).results || [];
  const cmp = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 4; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };
  const apps = {};
  ALL_APPS.forEach(a => { apps[a] = { web: null, webUsers: 0, apk: null, play: null, ios: null, seen: {} }; });
  web.forEach(r => { const a = apps[r.app]; if (!a) return; if (!a.web || cmp(r.ver, a.web) > 0) a.web = r.ver; a.webUsers += r.n; });
  nat.forEach(r => { const a = apps[r.app]; if (!a) return; const k = r.ch; a.seen[k] = (a.seen[k] || []).concat({ ver: r.ver, build: r.build, n: r.n }); });
  const gh = async u => { const r = await fetch('https://api.github.com/repos/' + u, { headers: { 'User-Agent': 'wamdarc-admin', Accept: 'application/vnd.github+json' } }); return r.ok ? r.json() : null; };
  await Promise.all(Object.entries(GH_APPS).map(async ([app, repo]) => {
    try {
      const [rels, runs] = await Promise.all([gh(repo + '/releases?per_page=40'), gh(repo + '/actions/runs?branch=flutter&per_page=1')]);
      (rels || []).forEach(r => {
        const asset = (r.assets || []).find(x => /\.(apk|aab)$/.test(x.name));
        if (!asset) return;
        const m = asset.name.match(/(\d+)\.(apk|aab)$/), info = { tag: r.tag_name, file: asset.name, url: asset.browser_download_url, build: m ? m[1] : null, at: Date.parse(asset.updated_at || r.published_at) };
        if (r.tag_name === 'play-store' && !apps[app].play) apps[app].play = info; else if (r.tag_name === 'android-test' && !apps[app].apk) apps[app].apk = info;
      });
      const run = runs && runs.workflow_runs && runs.workflow_runs[0];
      if (run) apps[app].build = { status: run.status, result: run.conclusion, at: Date.parse(run.updated_at), url: run.html_url, title: run.display_title };
    } catch (e) {}
  }));
  const o = { at: now, apps };
  await env.DB.prepare("INSERT INTO config (k, v) VALUES ('rel_cache', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(o)).run();
  return o;
}

/* ---------- التقرير الأسبوعي ---------- */
async function maybeWeekly(env) {
  if (env.REPORT_OFF === '1') return;
  const M = (await settings(env)).mail;
  if (!M.weekly) return;
  const now = Date.now(), ry = new Date(now + 3 * 36e5);
  if (ry.getUTCDay() !== M.wday || ry.getUTCHours() < M.hour) return;          // اليوم والساعة من الإعدادات (الافتراضي: الأحد ٩ صباحاً بتوقيت الرياض)
  const week = ryDay(now);
  if (await env.DB.prepare('SELECT week FROM reports WHERE week = ?').bind(week).first()) return;
  // نحجز الأسبوع أولاً حتى لا يتكرر الإرسال
  await env.DB.prepare('INSERT INTO reports (week, created) VALUES (?, ?)').bind(week, now).run();
  const r = await buildReport(env), err = await sendMail(env, r.subject, r.html);
  await env.DB.prepare('UPDATE reports SET subject = ?, html = ?, sent = ?, err = ? WHERE week = ?').bind(r.subject, r.html, err ? 0 : 1, err || null, week).run();
}
async function buildReport(env) {
  const now = Date.now(), d = n => ryDay(now - n * DAY), q = (sql, ...a) => env.DB.prepare(sql).bind(...a).all().then(r => r.results || []);
  const by = (rows, k) => { const o = {}; rows.forEach(r => { o[r.app] = r[k] || 0; }); return o; };
  const [cur, prev, fresh, tot, opens, pages, subs, msgs, sch, ver] = await Promise.all([
    q('SELECT app, COUNT(DISTINCT dev) n FROM days WHERE day >= ? GROUP BY app', d(6)),
    q('SELECT app, COUNT(DISTINCT dev) n FROM days WHERE day >= ? AND day <= ? GROUP BY app', d(13), d(7)),
    q('SELECT app, COUNT(*) n FROM devices WHERE first >= ? GROUP BY app', now - 7 * DAY),
    q('SELECT app, COUNT(*) n, SUM(inst) inst FROM devices GROUP BY app'),
    q('SELECT app, SUM(opens) n FROM days WHERE day >= ? GROUP BY app', d(6)),
    q('SELECT path, SUM(n) n FROM pages WHERE day >= ? GROUP BY path ORDER BY n DESC LIMIT 5', d(6)),
    q('SELECT app, COUNT(*) n FROM subs GROUP BY app'),
    q('SELECT created, apps, body, total FROM messages WHERE created >= ? ORDER BY created DESC', now - 7 * DAY),
    q("SELECT at, apps, body FROM sched WHERE status = 'wait' ORDER BY at LIMIT 5"),
    q("SELECT app, ver, COUNT(*) n FROM devices WHERE ver <> '' AND last >= ? GROUP BY app, ver ORDER BY n DESC", now - 30 * DAY)
  ]);
  const [sj, nb] = await Promise.all([callSvc(env, 'siraj', '/stats'), callSvc(env, 'nabd', '/stats')]);
  const C = by(cur, 'n'), P = by(prev, 'n'), F = by(fresh, 'n'), T = by(tot, 'n'), I = by(tot, 'inst'), O = by(opens, 'n'), SB = by(subs, 'n');
  if (!sj.error) SB.siraj = sj.subs || 0;
  if (!nb.error) SB.nabd = nb.subs || 0;
  const fmtN = n => Number(n || 0).toLocaleString('en-US');
  const dl = (c, p) => !p ? (c ? '<span style="color:#1F9D6B">جديد</span>' : '—') : (() => { const x = Math.round((c - p) / p * 100); return '<span style="color:' + (x >= 0 ? '#1F9D6B' : '#D64545') + '">' + (x >= 0 ? '▲' : '▼') + ' ' + Math.abs(x) + '%</span>'; })();
  const sumAll = o => ['site'].concat(ALL_APPS).reduce((n, a) => n + (o[a] || 0), 0);
  const fromD = new Date(now - 6 * DAY + 3 * 36e5), toD = new Date(now + 3 * 36e5);
  const dfmt = x => x.getUTCDate() + ' ' + ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'][x.getUTCMonth()];
  const subject = 'تقرير ومض آرك الأسبوعي — ' + dfmt(fromD) + ' إلى ' + dfmt(toD);
  const td = 'padding:10px 8px;border-bottom:1px solid #ECE9F6;text-align:center;font-size:14px';
  const rows = ['site'].concat(ALL_APPS).map(a => '<tr><td style="' + td + ';text-align:right;font-weight:600">' + APP_AR[a] + '</td><td style="' + td + '">' + fmtN(C[a]) + '<br><small>' + dl(C[a] || 0, P[a] || 0) + '</small></td><td style="' + td + '">' + fmtN(F[a]) + '</td><td style="' + td + '">' + fmtN(O[a]) + '</td><td style="' + td + '">' + (a === 'site' ? '—' : fmtN(I[a])) + '</td><td style="' + td + '">' + (a === 'site' ? '—' : fmtN(SB[a])) + '</td></tr>').join('');
  const card = (v, l, sub) => '<td style="width:25%;padding:6px"><div style="background:#F4F2FB;border-radius:14px;padding:14px 10px;text-align:center"><div style="font-size:26px;font-weight:700;color:#1A1247">' + v + '</div><div style="font-size:12px;color:#6B6590">' + l + '</div>' + (sub ? '<div style="font-size:12px;margin-top:2px">' + sub + '</div>' : '') + '</div></td>';
  const fam = (!nb.error ? (nb.families || 0) : 0) + (!sj.error ? (sj.families || 0) : 0);
  const verLine = ALL_APPS.map(a => { const v = ver.filter(r => r.app === a); return v.length ? APP_AR[a] + ' v' + v[0].ver : ''; }).filter(Boolean).join(' · ');
  const msgList = msgs.map(m => { let t = ''; try { t = JSON.parse(m.body).ar.title; } catch (e) {} return '<li>' + esc(t) + ' — ' + m.apps.split(',').map(x => APP_AR[x] || x).join('، ') + ' (' + fmtN(m.total) + ')</li>'; }).join('');
  const schList = sch.map(m => { let t = ''; try { t = JSON.parse(m.body).ar.title; } catch (e) {} return '<li>' + new Date(m.at + 3 * 36e5).toISOString().slice(0, 16).replace('T', ' ') + ' — ' + esc(t) + '</li>'; }).join('');
  const pageList = pages.map(r => '<li>' + esc(r.path === '/' ? 'الرئيسية' : r.path) + ' — ' + fmtN(r.n) + '</li>').join('');
  const html = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;background:#EEEAF8;font-family:Tahoma,Arial,sans-serif;color:#1A1247">' +
    '<div style="max-width:640px;margin:0 auto;padding:20px 12px">' +
    '<div style="background:linear-gradient(120deg,#5A2CD8,#9B52D8 55%,#FF8A2A);border-radius:22px;padding:26px 22px;color:#fff"><div style="font-size:13px;opacity:.85;letter-spacing:2px">WAMD ARC · ومض آرك</div><div style="font-size:24px;font-weight:700;margin-top:6px">التقرير الأسبوعي</div><div style="font-size:14px;opacity:.9;margin-top:4px">' + dfmt(fromD) + ' — ' + dfmt(toD) + '</div></div>' +
    '<table role="presentation" style="width:100%;margin-top:12px;border-collapse:collapse"><tr>' +
    card(fmtN(sumAll(C)), 'نشط هالأسبوع', dl(sumAll(C), sumAll(P))) + card(fmtN(sumAll(F)), 'جهاز جديد') + card(fmtN(ALL_APPS.reduce((n, a) => n + (I[a] || 0), 0)), 'مثبّت على الشاشة') + card(fmtN(ALL_APPS.reduce((n, a) => n + (SB[a] || 0), 0)), 'مشترك بالإشعارات') +
    '</tr></table>' +
    '<div style="background:#fff;border-radius:18px;padding:16px;margin-top:12px"><div style="font-weight:700;margin-bottom:8px">كل تطبيق</div><table style="width:100%;border-collapse:collapse"><tr style="color:#6B6590;font-size:12px"><th style="text-align:right;padding:6px">التطبيق</th><th>نشط</th><th>جديد</th><th>مرات الفتح</th><th>مثبّت</th><th>🔔</th></tr>' + rows + '</table></div>' +
    '<div style="background:#fff;border-radius:18px;padding:16px;margin-top:12px;font-size:14px;line-height:1.9">' +
    (fam ? '<div>👨‍👩‍👧 العائلات: <b>' + fmtN(fam) + '</b>' + (!nb.error ? ' — نبض ' + fmtN(nb.families) + (nb.activeFamiliesWeek != null ? ' (' + fmtN(nb.activeFamiliesWeek) + ' نشطة)' : '') : '') + (!sj.error ? ' — سراج ' + fmtN(sj.families) : '') + '</div>' : '') +
    (verLine ? '<div>🔄 أكثر إصدار مستخدم: ' + esc(verLine) + '</div>' : '') +
    '<div style="margin-top:8px;font-weight:700">🔔 الإشعارات المرسلة هالأسبوع</div>' + (msgList ? '<ul style="margin:4px 0;padding-right:18px">' + msgList + '</ul>' : '<div style="color:#6B6590">ما فيه رسائل عامة (فلق وسهم وخطى).</div>') +
    (schList ? '<div style="margin-top:8px;font-weight:700">⏰ مجدولة قادمة</div><ul style="margin:4px 0;padding-right:18px">' + schList + '</ul>' : '') +
    (pageList ? '<div style="margin-top:8px;font-weight:700">🌐 أكثر صفحات الموقع زيارة</div><ul style="margin:4px 0;padding-right:18px">' + pageList + '</ul>' : '') +
    ((sj.error || nb.error) ? '<div style="margin-top:8px;color:#D64545">⚠️ تعذّر جلب بيانات ' + [sj.error ? 'سراج' : '', nb.error ? 'نبض' : ''].filter(Boolean).join(' و') + '.</div>' : '') +
    '</div>' +
    '<div style="text-align:center;margin:18px 0 6px"><a href="https://admin.wamdarc.com" style="display:inline-block;background:#1A1247;color:#fff;text-decoration:none;border-radius:999px;padding:12px 26px;font-weight:700">افتح لوحة الإدارة</a></div>' +
    '<div style="text-align:center;font-size:11px;color:#8C87A6;margin-top:10px">يوصلك هذا التقرير كل أحد الساعة ٩ صباحاً من push-wamdarc. لإيقافه أضف المتغير REPORT_OFF = 1.</div>' +
    '</div></body></html>';
  return { subject, html };
}
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function b64utf8(str) { const b = new TextEncoder().encode(str); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); }
async function sendMail(env, subject, html) {
  if (!env.MAIL) return 'no-mail-binding';
  if (!env.REPORT_TO) return 'no-report-to';
  const from = env.REPORT_FROM || 'report@wamdarc.com', to = env.REPORT_TO;
  const body = b64utf8(html).replace(/.{76}/g, '$&\r\n');
  const raw = ['From: "WAMD ARC" <' + from + '>', 'To: <' + to + '>', 'Subject: =?UTF-8?B?' + b64utf8(subject) + '?=', 'Date: ' + new Date().toUTCString(),
    'Message-ID: <' + crypto.randomUUID() + '@wamdarc.com>', 'MIME-Version: 1.0', 'Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', body].join('\r\n');
  try {
    await env.MAIL.send(new EmailMessage(from, to, raw));
    return null;
  } catch (e) { return String(e && e.message || e).slice(0, 200); }
}

/* ---------- حماية مفتاح الإدارة من التخمين ----------
   ٢٠ محاولة خاطئة من نفس الشبكة خلال ساعة ← قفل ٣٠ دقيقة لهذه الشبكة
   ١٠٠ محاولة خاطئة من أي مكان خلال ساعة ← قفل الإدارة كاملة ١٥ دقيقة (يحمي من التخمين الموزّع)
   الدخول الصحيح يصفّر عدّاد الشبكة. */
const AF = { ipMax: 20, ipLock: 30 * 60e3, allMax: 100, allLock: 15 * 60e3, win: 36e5 };
async function adminGate(req, db, check) {
  const now = Date.now();
  const raw = (req.headers.get('X-Admin-Key') || req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!raw) return 'bad';
  const ipb = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('af:' + (req.headers.get('CF-Connecting-IP') || 'local'))));
  const ip = [...ipb.slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const rows = (await db.prepare("SELECT ip, n, last, lock FROM afail WHERE ip IN (?, '*')").bind(ip).all()).results || [];
  if (rows.some((r) => r.lock > now)) return 'locked';
  const ua = uaShort(req.headers.get('User-Agent') || ''), cc = (req.cf && req.cf.country) || '';
  if (await check()) {
    if (rows.some((r) => r.ip === ip)) await db.prepare('DELETE FROM afail WHERE ip=?').bind(ip).run();
    // سجل الأجهزة اللي دخلت اللوحة (تحديث كل ٥ دقائق بس عشان ما نكثر الكتابة)
    try {
      const sn = await db.prepare('SELECT last FROM aseen WHERE ip = ?').bind(ip).first();
      if (!sn) { await db.prepare('INSERT INTO aseen (ip, ua, country, first, last, n) VALUES (?, ?, ?, ?, ?, 1)').bind(ip, ua, cc, now, now).run(); await db.prepare('INSERT INTO alog (t, ip, ok, ua, country) VALUES (?, ?, 1, ?, ?)').bind(now, ip, ua, cc).run(); }
      else if (now - sn.last > 5 * 60e3) {
        await db.prepare('UPDATE aseen SET last = ?, ua = ?, country = ?, n = n + 1 WHERE ip = ?').bind(now, ua, cc, ip).run();
        if (now - sn.last > 6 * 36e5) await db.prepare('INSERT INTO alog (t, ip, ok, ua, country) VALUES (?, ?, 1, ?, ?)').bind(now, ip, ua, cc).run();
      }
    } catch (e) {}
    return 'ok';
  }
  try { await db.prepare('INSERT INTO alog (t, ip, ok, ua, country) VALUES (?, ?, 0, ?, ?)').bind(now, ip, ua, cc).run(); } catch (e) {}
  const st = [];
  for (const [k, max, lock] of [[ip, AF.ipMax, AF.ipLock], ['*', AF.allMax, AF.allLock]]) {
    const r = rows.find((x) => x.ip === k);
    const n = (r && r.last > now - AF.win ? r.n : 0) + 1;
    st.push(db.prepare('INSERT INTO afail (ip, n, last, lock) VALUES (?,?,?,?) ON CONFLICT(ip) DO UPDATE SET n=excluded.n, last=excluded.last, lock=excluded.lock')
      .bind(k, n >= max ? 0 : n, now, n >= max ? now + lock : 0));
  }
  await db.batch(st);
  return 'bad';
}

export default {
  fetch: (req, env) => handle(req, env).catch(e => { console.error(e); return json({ error: 'server' }, 500); }),
  scheduled: (event, env, ctx) => ctx.waitUntil(tick(env))
};

/* للاختبار */
export { encryptPayload, vapidHeader, nextEvent, cleanCfg, buildPayload, b64u, ub64, localAt };
