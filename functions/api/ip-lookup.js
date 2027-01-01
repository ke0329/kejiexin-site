/**
 * Cloudflare Pages Function: /api/ip-lookup
 * Private IP geolocation & ISP analyzer for the admin dashboard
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

function isValidIp(ip) {
  if (!ip || ip.length > 64) return false;
  // IPv4 or IPv6 basic character check (rejects masked *.* or URL injection)
  return /^[0-9a-fA-F:.]+$/.test(ip) && (ip.includes('.') || ip.includes(':'));
}

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const key = url.searchParams.get('key') || request.headers.get('x-admin-key') || '';
    const expectedKey = env.ADMIN_KEY || 'kejiexin0329';
    if (key !== expectedKey) {
      return json({ ok: false, error: '口令错误，无权查询' }, 401);
    }

    const ip = (url.searchParams.get('ip') || '').trim();
    if (!isValidIp(ip)) {
      return json({ ok: false, error: '请输入有效的完整 IPv4 或 IPv6 地址（不含 * 号）' }, 400);
    }

    // Primary: ip-api.com (Chinese localization + ISP + proxy/hosting flags)
    try {
      const apiUrl = `http://ip-api.com/json/${encodeURIComponent(ip)}?lang=zh-CN&fields=status,message,country,regionName,city,district,isp,org,as,lat,lon,timezone,mobile,proxy,hosting,query`;
      const res = await fetch(apiUrl);
      const d = await res.json();
      if (d && d.status === 'success') {
        return json({
          ok: true,
          source: 'ip-api',
          info: {
            ip: d.query || ip,
            country: d.country || '',
            region: d.regionName || '',
            city: d.city || '',
            district: d.district || '',
            isp: d.isp || '',
            org: d.org || '',
            asn: d.as || '',
            lat: d.lat,
            lon: d.lon,
            timezone: d.timezone || '',
            mobile: Boolean(d.mobile),
            proxy: Boolean(d.proxy),
            hosting: Boolean(d.hosting)
          }
        });
      }
    } catch (_) {}

    // Fallback: ipwho.is
    const fbRes = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`);
    const fb = await fbRes.json();
    if (fb && fb.success) {
      return json({
        ok: true,
        source: 'ipwho.is',
        info: {
          ip: fb.ip || ip,
          country: fb.country || '',
          region: fb.region || '',
          city: fb.city || '',
          district: '',
          isp: fb.connection?.isp || '',
          org: fb.connection?.org || '',
          asn: fb.connection?.asn ? `AS${fb.connection.asn}` : '',
          lat: fb.latitude,
          lon: fb.longitude,
          timezone: fb.timezone?.id || '',
          mobile: false,
          proxy: false,
          hosting: false
        }
      });
    }

    return json({ ok: false, error: '未查询到该 IP 的归属地信息（可能是内网或保留地址）' }, 404);
  } catch (err) {
    return json({ ok: false, error: String(err.message || err) }, 500);
  }
}
