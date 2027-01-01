/**
 * Cloudflare Pages Function: /api/guestbook
 * Shared cloud guestbook backed by Cloudflare D1 (binding: DB)
 */

const ALLOWED_TAGS = new Set(['CSGO', '摄影', 'AI', '打卡']);

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function randomId(prefix) {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}-${Date.now()}-${hex}`;
}

export async function onRequestGet({ env }) {
  try {
    if (!env.DB) {
      return json({ ok: false, error: 'Database not bound' }, 500);
    }

    const msgRes = await env.DB.prepare(
      `SELECT id, name, tag, avatar, meta, content, created_at, likes, pinned
       FROM messages
       ORDER BY pinned DESC, created_at DESC
       LIMIT 200`
    ).all();

    const repRes = await env.DB.prepare(
      `SELECT id, message_id, name, text, created_at
       FROM replies
       ORDER BY created_at ASC
       LIMIT 1000`
    ).all();

    const repliesByMsg = new Map();
    for (const r of repRes.results || []) {
      const list = repliesByMsg.get(r.message_id) || [];
      list.push({
        id: r.id,
        name: r.name,
        text: r.text,
        createdAt: Number(r.created_at)
      });
      repliesByMsg.set(r.message_id, list);
    }

    const messages = (msgRes.results || []).map((m) => ({
      id: m.id,
      name: m.name,
      tag: m.tag,
      avatar: m.avatar,
      meta: m.meta || '',
      content: m.content,
      createdAt: Number(m.created_at),
      likes: Number(m.likes || 0),
      pinned: Boolean(m.pinned),
      replies: repliesByMsg.get(m.id) || []
    }));

    return json({ ok: true, messages });
  } catch (err) {
    return json({ ok: false, error: String(err.message || err) }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    if (!env.DB) {
      return json({ ok: false, error: 'Database not bound' }, 500);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ ok: false, error: 'Invalid JSON body' }, 400);
    }

    const action = String(body.action || 'create');

    if (action === 'create') {
      const name = String(body.name || '').trim().slice(0, 24);
      const content = String(body.content || '').trim().slice(0, 300);
      const meta = String(body.meta || '').trim().slice(0, 40);
      const tag = ALLOWED_TAGS.has(body.tag) ? body.tag : '打卡';
      const rawAva = String(body.avatar || '✨').trim();
      const avatar = (rawAva && rawAva !== 'HOST') ? rawAva.slice(0, 8) : '✨';

      if (!name || !content) {
        return json({ ok: false, error: '昵称和留言内容不能为空' }, 400);
      }

      const id = randomId('msg');
      const deleteToken = randomId('tok');
      const createdAt = Date.now();

      await env.DB.prepare(
        `INSERT INTO messages (id, name, tag, avatar, meta, content, created_at, likes, pinned, delete_token)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?)`
      ).bind(id, name, tag, avatar, meta, content, createdAt, deleteToken).run();

      return json({
        ok: true,
        deleteToken,
        message: {
          id,
          name,
          tag,
          avatar,
          meta,
          content,
          createdAt,
          likes: 0,
          pinned: false,
          replies: []
        }
      }, 201);
    }

    if (action === 'reply') {
      const messageId = String(body.messageId || '').trim();
      const name = String(body.name || '').trim().slice(0, 20);
      const text = String(body.text || '').trim().slice(0, 160);
      if (!messageId || !name || !text) {
        return json({ ok: false, error: '请填写昵称和回复内容' }, 400);
      }

      const exists = await env.DB.prepare('SELECT id FROM messages WHERE id = ?').bind(messageId).first();
      if (!exists) {
        return json({ ok: false, error: '原留言不存在' }, 404);
      }

      const id = randomId('rep');
      const createdAt = Date.now();
      await env.DB.prepare(
        `INSERT INTO replies (id, message_id, name, text, created_at)
         VALUES (?, ?, ?, ?, ?)`
      ).bind(id, messageId, name, text, createdAt).run();

      return json({
        ok: true,
        reply: { id, name, text, createdAt }
      }, 201);
    }

    if (action === 'like') {
      const messageId = String(body.messageId || '').trim();
      const delta = Number(body.delta) < 0 ? -1 : 1;
      if (!messageId) {
        return json({ ok: false, error: 'Missing messageId' }, 400);
      }

      await env.DB.prepare(
        `UPDATE messages SET likes = MAX(0, likes + ?) WHERE id = ?`
      ).bind(delta, messageId).run();

      const row = await env.DB.prepare('SELECT likes FROM messages WHERE id = ?').bind(messageId).first();
      return json({ ok: true, likes: row ? Number(row.likes) : 0 });
    }

    if (action === 'delete') {
      const messageId = String(body.messageId || '').trim();
      const deleteToken = String(body.deleteToken || '').trim();
      if (!messageId || !deleteToken) {
        return json({ ok: false, error: '无权删除此留言' }, 403);
      }

      const res = await env.DB.prepare(
        `DELETE FROM messages WHERE id = ? AND delete_token = ? AND pinned = 0`
      ).bind(messageId, deleteToken).run();

      if (!res.meta || res.meta.changes === 0) {
        return json({ ok: false, error: '无权删除或留言已不存在' }, 403);
      }

      await env.DB.prepare('DELETE FROM replies WHERE message_id = ?').bind(messageId).run();
      return json({ ok: true });
    }

    return json({ ok: false, error: 'Unsupported action' }, 400);
  } catch (err) {
    return json({ ok: false, error: String(err.message || err) }, 500);
  }
}
