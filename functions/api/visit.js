/**
 * Cloudflare Pages Function: /api/visit
 * - POST /api/visit: lightweight visitor logging into Cloudflare D1 (binding: DB)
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

function maskIp(ip) {
  if (!ip) return 'unknown';
  if (ip.includes('.')) {
    const p = ip.split('.');
    if (p.length === 4) return `${p[0]}.${p[1]}.*.*`;
  }
  if (ip.includes(':')) {
    const p = ip.split(':').filter(Boolean);
    if (p.length >= 2) return `${p[0]}:${p[1]}:*:*`;
  }
  return ip.slice(0, 12);
}

function parseDevice(ua) {
  if (!ua) return '未知设备';
  if (/bot|crawler|spider|headless|curl|powershell|python/i.test(ua)) return 'Bot / 脚本';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/HarmonyOS/i.test(ua)) return '鸿蒙手机';
  if (/Android/i.test(ua)) {
    if (/Huawei|HONOR/i.test(ua)) return '华为/荣耀';
    if (/Mi |Redmi|Xiaomi/i.test(ua)) return '小米/红米';
    if (/OPPO|P[A-Z]{3}\d/i.test(ua)) return 'OPPO';
    if (/vivo|V\d{4}/i.test(ua)) return 'vivo';
    if (/Samsung|SM-/i.test(ua)) return '三星';
    return 'Android 手机';
  }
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
    const ip = request.headers.get('cf-connecting-ip') || '';
    const cf = request.cf || {};

    const page = String(body.page || '/').trim().slice(0, 80) || '/';
    const referrer = String(body.referrer || request.headers.get('referer') || '').trim().slice(0, 200);
    const screen = String(body.screen || '').trim().slice(0, 32);

    const country = String(cf.country || '').slice(0, 16);
    const region = String(cf.region || '').slice(0, 48);
    const city = String(cf.city || '').slice(0, 48);
    const isp = String(cf.asOrganization || '').slice(0, 64);
    const device = parseDevice(ua);
    const browser = parseBrowser(ua);
    const ipMask = maskIp(ip);
    const visitorHash = await hashVisitor(`${ip}|${ua.slice(0, 80)}`);
    const now = Date.now();

    // Deduplicate rapid refresh within 15 seconds on the same page
    const recent = await env.DB.prepare(
      `SELECT id FROM visits WHERE visitor_hash = ? AND page = ? AND visited_at > ? LIMIT 1`
    ).bind(visitorHash, page, now - 15000).first();

    if (!recent) {
      await env.DB.prepare(
        `INSERT INTO visits (visited_at, page, ip_mask, visitor_hash, country, region, city, isp, device, browser, referrer, screen)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(now, page, ipMask, visitorHash, country, region, city, isp, device, browser, referrer, screen).run();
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

    // Start of today in Beijing time (UTC+8)
    const now = Date.now();
    const bjOffset = 8 * 3600 * 1000;
    const bjNow = new Date(now + bjOffset);
    const bjMidnightUtc = Date.UTC(bjNow.getUTCFullYear(), bjNow.getUTCMonth(), bjNow.getUTCDate()) - bjOffset;

    const [totals, today, topCities, topDevices, list] = await Promise.all([
      env.DB.prepare(`SELECT COUNT(*) AS pv, COUNT(DISTINCT visitor_hash) AS uv FROM visits`).first(),
      env.DB.prepare(`SELECT COUNT(*) AS pv, COUNT(DISTINCT visitor_hash) AS uv FROM visits WHERE visited_at >= ?`).bind(bjMidnightUtc).first(),
      env.DB.prepare(
        `SELECT CASE WHEN city != '' THEN city WHEN region != '' THEN region ELSE country END AS label, COUNT(*) AS cnt
         FROM visits GROUP BY label ORDER BY cnt DESC LIMIT 6`
      ).all(),
      env.DB.prepare(
        `SELECT device AS label, COUNT(*) AS cnt FROM visits GROUP BY device ORDER BY cnt DESC LIMIT 6`
      ).all(),
      env.DB.prepare(
        `SELECT id, visited_at, page, ip_mask, visitor_hash, country, region, city, isp, device, browser, referrer, screen
         FROM visits ORDER BY visited_at DESC LIMIT ?`
      ).bind(limit).all()
    ]);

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
      visits: list.results || []
    });
  } catch (err) {
    return json({ ok: false, error: String(err.message || err) }, 500);
  }
}
