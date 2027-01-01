/**
 * Cloudflare Pages Function: /api/visit
 * - POST /api/visit: visitor logging (full IP, precise phone model / iPhone series inference, CF geo)
 * - GET /api/visit?key=...: private owner dashboard stats & recent visitor list
 */

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

// Common Android / HarmonyOS model code mapping
const ANDROID_MODEL_MAP = {
  // Huawei
  'ALN-AL00': '华为 Mate 60 Pro',
  'ALN-AL80': '华为 Mate 60 Pro+',
  'BRA-AL00': '华为 Mate 60',
  'HBN-AL00': '华为 Pura 70 Pro',
  'HBN-AL80': '华为 Pura 70 Ultra',
  'ADY-AL00': '华为 Pura 70',
  'PLA-AL00': '华为 Mate 70',
  'PLR-AL00': '华为 Mate 70 Pro',
  'ALT-AL10': '华为 Mate X5',
  // Xiaomi / Redmi
  '23127PN0CC': '小米 14',
  '23116PN5BC': '小米 14 Pro',
  '24031PN0DC': '小米 14 Ultra',
  '24129PN74C': '小米 15',
  '24101PNB7C': '小米 15 Pro',
  '2211133C': '小米 13',
  '2210132C': '小米 13 Pro',
  '23113RKC6C': 'Redmi K70',
  '23117RK66C': 'Redmi K70 Pro',
  '24117RK2CC': 'Redmi K80',
  // OPPO / OnePlus
  'PHZ110': 'OPPO Find X7',
  'PHY110': 'OPPO Find X7 Ultra',
  'PKB110': 'OPPO Find X8',
  'PKC110': 'OPPO Find X8 Pro',
  'PJD110': '一加 12',
  'PJZ110': '一加 13',
  // vivo / iQOO
  'V2309A': 'vivo X100',
  'V2324A': 'vivo X100 Pro',
  'V2405A': 'vivo X200',
  'V2413A': 'vivo X200 Pro',
  'V2307A': 'iQOO 12',
  'V2408A': 'iQOO 13',
  // Honor
  'BVL-AN00': '荣耀 Magic 6',
  'BVL-AN16': '荣耀 Magic 6 Pro',
  'PTP-AN00': '荣耀 Magic 7',
  'PTP-AN10': '荣耀 Magic 7 Pro',
  // Samsung
  'SM-S9180': '三星 S23 Ultra',
  'SM-S9210': '三星 S24',
  'SM-S9280': '三星 S24 Ultra',
  'SM-S9310': '三星 S25',
  'SM-S9380': '三星 S25 Ultra'
};

function inferIphoneModel(screen, dpr) {
  const m = String(screen || '').match(/^(\d+)x(\d+)$/);
  if (!m) return 'iPhone';
  const a = Math.min(Number(m[1]), Number(m[2]));
  const b = Math.max(Number(m[1]), Number(m[2]));
  const r = Math.round(Number(dpr || 0));
  const key = `${a}x${b}`;
  const table = {
    '440x956': 'iPhone 16 Pro Max',
    '402x874': 'iPhone 16 Pro',
    '430x932': 'iPhone 14 Plus / 15 Plus / 15 PM / 16 Plus',
    '393x852': 'iPhone 14 Pro / 15 / 15 Pro / 16',
    '428x926': 'iPhone 12 PM / 13 PM / 14 Plus',
    '390x844': 'iPhone 12 / 13 / 14',
    '375x812': 'iPhone X / XS / 11 Pro / mini',
    '414x896': r >= 3 ? 'iPhone XS Max / 11 Pro Max' : 'iPhone XR / 11',
    '414x736': 'iPhone 6/7/8 Plus',
    '375x667': 'iPhone SE / 8',
    '320x568': 'iPhone SE (1代)'
  };
  return table[key] || `iPhone (${a}×${b})`;
}

function parseDevice(ua, screen, dpr, modelHint) {
  if (!ua) return '未知设备';
  if (/bot|crawler|spider|headless|curl|powershell|python/i.test(ua)) return 'Bot / 脚本';

  // iPhone
  if (/iPhone/i.test(ua)) {
    const iosM = ua.match(/iPhone OS (\d+)[._](\d+)/i);
    const iosVer = iosM ? ` (iOS ${iosM[1]}.${iosM[2]})` : '';
    return inferIphoneModel(screen, dpr) + iosVer;
  }
  if (/iPad/i.test(ua)) {
    const iosM = ua.match(/CPU OS (\d+)[._](\d+)/i);
    return 'iPad' + (iosM ? ` (iPadOS ${iosM[1]})` : '');
  }

  // Android / HarmonyOS
  if (/Android|HarmonyOS/i.test(ua)) {
    const osM = ua.match(/Android\s+([\d.]+)/i);
    const osVer = /HarmonyOS/i.test(ua) ? 'HarmonyOS' : (osM ? `Android ${osM[1]}` : 'Android');

    let code = String(modelHint || '').trim();
    if (!code) {
      // Extract model before "Build/" or ";" inside UA parentheses
      const bMatch = ua.match(/;\s*([^;()]+?)\s+Build\//i);
      if (bMatch && bMatch[1]) {
        code = bMatch[1].trim();
      } else {
        const aMatch = ua.match(/Android\s+[\d.]+;\s*([^;()]+)/i);
        if (aMatch && aMatch[1] && !/^(zh|en|K|Mobile)/i.test(aMatch[1].trim())) {
          code = aMatch[1].trim();
        }
      }
    }

    if (code && code !== 'K') {
      const upper = code.toUpperCase();
      const friendly = ANDROID_MODEL_MAP[upper];
      if (friendly) return `${friendly} [${upper}] (${osVer})`;
      return `${code} (${osVer})`;
    }

    if (/HarmonyOS/i.test(ua)) return `鸿蒙手机 (${osVer})`;
    if (/Huawei|HONOR/i.test(ua)) return `华为/荣耀 (${osVer})`;
    if (/Mi |Redmi|Xiaomi/i.test(ua)) return `小米/红米 (${osVer})`;
    if (/OPPO/i.test(ua)) return `OPPO (${osVer})`;
    if (/vivo/i.test(ua)) return `vivo (${osVer})`;
    if (/Samsung|SM-/i.test(ua)) return `三星 (${osVer})`;
    return `Android 手机 (${osVer})`;
  }

  if (/Windows NT 10/i.test(ua)) return 'Windows 10/11 电脑';
  if (/Windows/i.test(ua)) return 'Windows 电脑';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'Mac 电脑';
  if (/Linux/i.test(ua)) return 'Linux';
  return '其他设备';
}

function parseBrowser(ua) {
  if (!ua) return '未知';
  if (/MicroMessenger/i.test(ua)) return '微信内置';
  if (/QQ\/|MQQBrowser/i.test(ua)) return 'QQ 浏览器';
  if (/aweme|BytedanceWebview|TikTok/i.test(ua)) return '抖音内置';
  if (/discover|Xhs|XiaoHongShu/i.test(ua)) return '小红书内置';
  if (/Edg\//i.test(ua)) return 'Edge';
  if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) return 'Chrome';
  if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) return 'Safari';
  if (/Firefox\//i.test(ua)) return 'Firefox';
  return '其他浏览器';
}

async function hashVisitor(str) {
  const data = new TextEncoder().encode(str);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest).slice(0, 6), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function onRequestPost({ request, env }) {
  try {
    if (!env.DB) return json({ ok: false, error: 'DB not bound' }, 500);

    let body = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }

    const ua = request.headers.get('user-agent') || '';
    const ip = (request.headers.get('cf-connecting-ip') || '').trim() || 'unknown';
    const cf = request.cf || {};

    const page = String(body.page || '/').trim().slice(0, 80) || '/';
    const referrer = String(body.referrer || request.headers.get('referer') || '').trim().slice(0, 200);
    const screen = String(body.screen || '').trim().slice(0, 32);
    const dpr = body.dpr || '';
    const modelHint = String(body.modelHint || '').trim().slice(0, 48);
    const deviceId = String(body.deviceId || '').trim().slice(0, 48);

    const country = String(cf.country || '').slice(0, 16);
    const region = String(cf.region || '').slice(0, 48);
    const city = String(cf.city || '').slice(0, 48);
    const isp = String(cf.asOrganization || '').slice(0, 64);
    const device = parseDevice(ua, screen, dpr, modelHint);
    const browser = parseBrowser(ua);
    const screenText = screen ? (dpr ? `${screen} @${dpr}x` : screen) : '';
    const visitorHash = deviceId
      ? await hashVisitor(`dev|${deviceId}`)
      : await hashVisitor(`${ip}|${ua.slice(0, 80)}`);
    const now = Date.now();

    // Deduplicate rapid refresh within 15 seconds on the same page
    const recent = await env.DB.prepare(
      `SELECT id FROM visits WHERE visitor_hash = ? AND page = ? AND visited_at > ? LIMIT 1`
    ).bind(visitorHash, page, now - 15000).first();

    if (!recent) {
      await env.DB.prepare(
        `INSERT INTO visits (visited_at, page, ip_mask, visitor_hash, country, region, city, isp, device, browser, referrer, screen)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(now, page, ip, visitorHash, country, region, city, isp, device, browser, referrer, screenText).run();
    }

    return json({ ok: true });
  } catch (err) {
    return json({ ok: false, error: String(err.message || err) }, 500);
  }
}

export async function onRequestGet({ request, env }) {
  try {
    if (!env.DB) return json({ ok: false, error: 'DB not bound' }, 500);

    const url = new URL(request.url);
    const key = url.searchParams.get('key') || request.headers.get('x-admin-key') || '';
    const expectedKey = env.ADMIN_KEY || 'kejiexin0329';
    if (key !== expectedKey) {
      return json({ ok: false, error: '口令错误，无权查看' }, 401);
    }

    const limit = Math.min(300, Math.max(10, parseInt(url.searchParams.get('limit') || '100', 10) || 100));

    const now = Date.now();
    const bjOffset = 8 * 3600 * 1000;
    const bjNow = new Date(now + bjOffset);
    const bjMidnightUtc = Date.UTC(bjNow.getUTCFullYear(), bjNow.getUTCMonth(), bjNow.getUTCDate()) - bjOffset;

    const [totals, today, topCities, topDevices, visitorCounts, list] = await Promise.all([
      env.DB.prepare(`SELECT COUNT(*) AS pv, COUNT(DISTINCT visitor_hash) AS uv FROM visits`).first(),
      env.DB.prepare(`SELECT COUNT(*) AS pv, COUNT(DISTINCT visitor_hash) AS uv FROM visits WHERE visited_at >= ?`).bind(bjMidnightUtc).first(),
      env.DB.prepare(
        `SELECT CASE WHEN city != '' THEN city WHEN region != '' THEN region ELSE country END AS label, COUNT(*) AS cnt, COUNT(DISTINCT visitor_hash) AS devices
         FROM visits GROUP BY label ORDER BY cnt DESC LIMIT 6`
      ).all(),
      env.DB.prepare(
        `SELECT device AS label, COUNT(*) AS cnt, COUNT(DISTINCT visitor_hash) AS devices
         FROM visits GROUP BY device ORDER BY devices DESC, cnt DESC LIMIT 6`
      ).all(),
      env.DB.prepare(
        `SELECT visitor_hash, COUNT(*) AS total_visits, MIN(visited_at) AS first_seen
         FROM visits GROUP BY visitor_hash ORDER BY first_seen ASC`
      ).all(),
      env.DB.prepare(
        `SELECT id, visited_at, page, ip_mask, visitor_hash, country, region, city, isp, device, browser, referrer, screen
         FROM visits ORDER BY visited_at DESC LIMIT ?`
      ).bind(limit).all()
    ]);

    // Stable human-readable device number (#1, #2, #3...) and total visit count per device
    const deviceMeta = new Map();
    (visitorCounts.results || []).forEach((row, idx) => {
      deviceMeta.set(row.visitor_hash, {
        deviceNo: idx + 1,
        visitCount: Number(row.total_visits || 1)
      });
    });

    const visits = (list.results || []).map((v) => {
      const dm = deviceMeta.get(v.visitor_hash) || { deviceNo: 0, visitCount: 1 };
      return {
        ...v,
        device_no: dm.deviceNo,
        device_visits: dm.visitCount
      };
    });

    return json({
      ok: true,
      stats: {
        totalPV: Number(totals?.pv || 0),
        totalUV: Number(totals?.uv || 0),
        todayPV: Number(today?.pv || 0),
        todayUV: Number(today?.uv || 0)
      },
      topCities: (topCities.results || []).filter((r) => r.label),
      topDevices: (topDevices.results || []).filter((r) => r.label),
      visits
    });
  } catch (err) {
    return json({ ok: false, error: String(err.message || err) }, 500);
  }
}
