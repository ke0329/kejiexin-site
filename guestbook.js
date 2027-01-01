/**
 * KEJIEXIN Guestbook Frontend
 * - Cloud shared guestbook via Cloudflare Pages Functions + D1 (/api/guestbook)
 * - Automatic localStorage fallback when opened locally via file://
 * - Tag filtering, keyword search, sorting, likes, nested replies, URL ?tag=CSGO prefill
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'kejiexin_guestbook_v3';
  const LIKED_KEY = 'kejiexin_guestbook_liked_v3';
  const TOKENS_KEY = 'kejiexin_guestbook_tokens_v1';
  const API_URL = '/api/guestbook';
  const CAN_USE_CLOUD = window.location.protocol === 'http:' || window.location.protocol === 'https:';

  const TAG_LABELS = {
    CSGO: '🎯 CS2 开黑',
    '摄影': '📷 摄影同好',
    AI: '🤖 AI 爱好者',
    '打卡': '☀️ 路过打卡'
  };

  const DEFAULT_MESSAGES = [
    {
      id: 'seed-host-1',
      name: 'KEJIEXIN（站长）',
      tag: '打卡',
      avatar: 'HOST',
      meta: '深圳 20岁 CS2 AI 摄影',
      content: '欢迎来到我的个人小站，首页的大头照可以随便捏脸拉扯，松手会Q弹还会脸红。想一起打CS2或者聊摄影和AI的朋友可以直接在下面留言，看到必回。',
      createdAt: Date.now() - 1000 * 60 * 60 * 18,
      likes: 0,
      pinned: true,
      replies: []
    }
  ];

  // DOM Elements
  const form = document.getElementById('gbForm');
  const nameInput = document.getElementById('gbName');
  const metaInput = document.getElementById('gbMeta');
  const contentInput = document.getElementById('gbContent');
  const charUsed = document.getElementById('charUsed');
  const tagPicker = document.getElementById('tagPicker');
  const avatarPicker = document.getElementById('avatarPicker');
  const filterPills = document.getElementById('filterPills');
  const searchInput = document.getElementById('gbSearch');
  const sortSelect = document.getElementById('gbSort');
  const listEl = document.getElementById('gbList');
  const statTotal = document.getElementById('statTotal');
  const statCsgo = document.getElementById('statCsgo');
  const statLikes = document.getElementById('statLikes');
  const hostAvatar = document.getElementById('hostAvatar');
  const hostSpeech = document.getElementById('hostSpeech');
  const storageBadge = document.getElementById('storageBadge');
  const submitBtn = form ? form.querySelector('.gb-submit-btn') : null;
  const toastEl = document.getElementById('toast');

  let cloudMode = CAN_USE_CLOUD;
  let selectedTag = 'CSGO';
  let selectedAvatar = '🎮';
  let activeFilter = 'ALL';
  let searchQuery = '';
  let sortBy = 'newest';
  let openReplyId = null;
  let lastAddedId = null;
  let isSubmitting = false;

  function loadLocalMessages() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {}
    return DEFAULT_MESSAGES.map((m) => ({ ...m, replies: [...m.replies] }));
  }

  function saveLocalMessages() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    } catch (_) {}
  }

  function loadLikedSet() {
    try {
      const raw = localStorage.getItem(LIKED_KEY);
      if (raw) return new Set(JSON.parse(raw));
    } catch (_) {}
    return new Set();
  }

  function saveLikedSet() {
    try {
      localStorage.setItem(LIKED_KEY, JSON.stringify([...likedIds]));
    } catch (_) {}
  }

  function loadTokens() {
    try {
      const raw = localStorage.getItem(TOKENS_KEY);
      if (raw) return JSON.parse(raw) || {};
    } catch (_) {}
    return {};
  }

  function saveTokens() {
    try {
      localStorage.setItem(TOKENS_KEY, JSON.stringify(deleteTokens));
    } catch (_) {}
  }

  let messages = loadLocalMessages();
  const likedIds = loadLikedSet();
  const deleteTokens = loadTokens();

  function setBadge(text) {
    if (storageBadge) storageBadge.textContent = text;
  }

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  function formatTime(ts) {
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 60) return '刚刚';
    if (diffSec < 3600) return Math.floor(diffSec / 60) + ' 分钟前';
    if (diffSec < 86400) return Math.floor(diffSec / 3600) + ' 小时前';
    const d = new Date(ts);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function reactHost(expr, speech) {
    if (!hostAvatar || !hostSpeech) return;
    hostAvatar.src = `./assets/expressions/${expr}.webp`;
    hostSpeech.textContent = speech;
    clearTimeout(reactHost._t);
    reactHost._t = setTimeout(() => {
      hostAvatar.src = './assets/expressions/smile.webp';
      hostSpeech.textContent = '来了就留句话再走吧。';
    }, 3200);
  }

  function updateStats() {
    statTotal.textContent = String(messages.length);
    statCsgo.textContent = String(messages.filter((m) => m.tag === 'CSGO').length);
    statLikes.textContent = String(messages.reduce((sum, m) => sum + (m.likes || 0), 0));
  }

  async function apiPost(payload) {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || '请求失败');
    }
    return data;
  }

  async function syncFromCloud() {
    if (!CAN_USE_CLOUD) {
      cloudMode = false;
      setBadge('本地离线模式');
      renderList();
      return;
    }
    try {
      setBadge('同步云端留言中…');
      const res = await fetch(API_URL, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.ok || !Array.isArray(data.messages)) {
        throw new Error(data.error || 'Cloud unavailable');
      }
      cloudMode = true;
      messages = data.messages.map((m) => ({
        ...m,
        owned: Boolean(deleteTokens[m.id])
      }));
      saveLocalMessages();
      setBadge('云端实时同步');
      renderList();
    } catch (_) {
      cloudMode = false;
      setBadge('本地即时保存');
      renderList();
    }
  }

  function renderList() {
    updateStats();
    const q = searchQuery.trim().toLowerCase();
    let visible = messages.filter((m) => {
      if (activeFilter !== 'ALL' && m.tag !== activeFilter) return false;
      if (q) {
        const hay = `${m.name} ${m.meta || ''} ${m.content} ${m.tag}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    visible.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (sortBy === 'hottest') return (b.likes - a.likes) || (b.createdAt - a.createdAt);
      return b.createdAt - a.createdAt;
    });

    if (visible.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <p>暂时还没有匹配这条筛选条件的留言，快来抢占沙发吧。</p>
        </div>
      `;
      return;
    }

    listEl.innerHTML = '';
    visible.forEach((m) => {
      const card = document.createElement('article');
      card.className = 'msg-card' + (m.pinned ? ' pinned' : '') + (m.id === lastAddedId ? ' just-added' : '');
      const isLiked = likedIds.has(m.id);
      const canDelete = Boolean(m.owned || deleteTokens[m.id]) && !m.pinned;
      const avaHtml = m.avatar === 'HOST'
        ? `<img src="./assets/expressions/wink.webp" alt="KEJIEXIN" />`
        : escapeHtml(m.avatar || '✨');

      const repliesHtml = (m.replies || []).map((r) => `
        <div class="reply-item">
          <strong>${escapeHtml(r.name)}</strong>${escapeHtml(r.text)}<time>${formatTime(r.createdAt)}</time>
        </div>
      `).join('');

      const replyFormHtml = openReplyId === m.id ? `
        <form class="reply-form" data-reply-form="${m.id}">
          <input class="reply-name" type="text" maxlength="20" placeholder="你的昵称" value="${escapeHtml(nameInput.value.trim())}" required />
          <input class="reply-text" type="text" maxlength="160" placeholder="写一句回复…" required />
          <button type="submit">发送</button>
        </form>
      ` : '';

      card.innerHTML = `
        <div class="msg-top">
          <div class="msg-author">
            <div class="msg-ava">${avaHtml}</div>
            <div>
              <div class="msg-name-row">
                <span class="msg-name">${escapeHtml(m.name)}</span>
                ${m.pinned ? '<span class="msg-tag pin">置顶</span>' : ''}
                <span class="msg-tag">${escapeHtml(TAG_LABELS[m.tag] || m.tag)}</span>
              </div>
              <div class="msg-meta-line">
                ${m.meta ? escapeHtml(m.meta) + ' · ' : ''}${formatTime(m.createdAt)}
              </div>
            </div>
          </div>
        </div>
        <div class="msg-body">${escapeHtml(m.content)}</div>
        <div class="msg-actions">
          <button type="button" class="act-btn ${isLiked ? 'liked' : ''}" data-like="${m.id}">
            ${isLiked ? '❤️' : '🤍'} <span>${m.likes || 0}</span>
          </button>
          <button type="button" class="act-btn" data-toggle-reply="${m.id}">
            💬 回复${m.replies && m.replies.length ? ` (${m.replies.length})` : ''}
          </button>
          ${canDelete ? `<button type="button" class="act-btn danger" data-delete="${m.id}">🗑 删除</button>` : ''}
        </div>
        ${(repliesHtml || replyFormHtml) ? `<div class="replies-box">${repliesHtml}${replyFormHtml}</div>` : ''}
      `;

      // Like action
      card.querySelector('[data-like]').addEventListener('click', async () => {
        const delta = likedIds.has(m.id) ? -1 : 1;
        if (delta < 0) {
          likedIds.delete(m.id);
          m.likes = Math.max(0, (m.likes || 0) - 1);
        } else {
          likedIds.add(m.id);
          m.likes = (m.likes || 0) + 1;
          reactHost('wink', '谢谢你的点赞！');
        }
        saveLikedSet();
        saveLocalMessages();
        renderList();

        if (cloudMode) {
          try {
            const res = await apiPost({ action: 'like', messageId: m.id, delta });
            m.likes = res.likes;
            renderList();
          } catch (_) {}
        }
      });

      card.querySelector('[data-toggle-reply]').addEventListener('click', () => {
        openReplyId = openReplyId === m.id ? null : m.id;
        renderList();
      });

      const delBtn = card.querySelector('[data-delete]');
      if (delBtn) {
        delBtn.addEventListener('click', async () => {
          if (cloudMode) {
            try {
              await apiPost({ action: 'delete', messageId: m.id, deleteToken: deleteTokens[m.id] || '' });
            } catch (err) {
              showToast(err.message || '删除失败');
              return;
            }
          }
          delete deleteTokens[m.id];
          saveTokens();
          messages = messages.filter((item) => item.id !== m.id);
          saveLocalMessages();
          renderList();
          showToast('已删除这条留言');
        });
      }

      const rForm = card.querySelector('[data-reply-form]');
      if (rForm) {
        rForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          const rName = rForm.querySelector('.reply-name').value.trim();
          const rText = rForm.querySelector('.reply-text').value.trim();
          if (!rName || !rText) {
            showToast('请填写昵称和回复内容');
            return;
          }

          let newReply = {
            id: 'rep-' + Date.now(),
            name: rName,
            text: rText,
            createdAt: Date.now()
          };

          if (cloudMode) {
            try {
              const res = await apiPost({ action: 'reply', messageId: m.id, name: rName, text: rText });
              newReply = res.reply;
            } catch (err) {
              showToast('回复失败：' + (err.message || '网络异常'));
              return;
            }
          }

          m.replies = m.replies || [];
          m.replies.push(newReply);
          openReplyId = null;
          saveLocalMessages();
          renderList();
          reactHost('laugh', '收到新回复啦！');
          showToast(cloudMode ? '回复已同步到云端 ✨' : '回复发布成功');
        });
      }

      listEl.appendChild(card);
    });
    lastAddedId = null;
  }

  // Composer Pickers
  tagPicker.addEventListener('click', (e) => {
    const btn = e.target.closest('.tag-opt');
    if (!btn) return;
    selectedTag = btn.dataset.tag;
    tagPicker.querySelectorAll('.tag-opt').forEach((b) => b.classList.toggle('active', b === btn));
  });

  avatarPicker.addEventListener('click', (e) => {
    const btn = e.target.closest('.ava-opt');
    if (!btn) return;
    selectedAvatar = btn.dataset.ava;
    avatarPicker.querySelectorAll('.ava-opt').forEach((b) => b.classList.toggle('active', b === btn));
  });

  contentInput.addEventListener('input', () => {
    charUsed.textContent = String(contentInput.value.length);
  });

  contentInput.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      form.requestSubmit();
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const name = nameInput.value.trim();
    const meta = metaInput.value.trim();
    const content = contentInput.value.trim();
    if (!name) {
      showToast('先填一个你的昵称吧～');
      nameInput.focus();
      return;
    }
    if (!content) {
      showToast('留言内容不能为空哦～');
      contentInput.focus();
      return;
    }

    isSubmitting = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = '发布中…';
    }

    try {
      let newMsg;
      if (cloudMode) {
        const res = await apiPost({
          action: 'create',
          name,
          tag: selectedTag,
          avatar: selectedAvatar,
          meta,
          content
        });
        newMsg = { ...res.message, owned: true };
        if (res.deleteToken) {
          deleteTokens[newMsg.id] = res.deleteToken;
          saveTokens();
        }
      } else {
        newMsg = {
          id: 'msg-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          name,
          tag: selectedTag,
          avatar: selectedAvatar,
          meta,
          content,
          createdAt: Date.now(),
          likes: 0,
          pinned: false,
          owned: true,
          replies: []
        };
      }

      messages.unshift(newMsg);
      lastAddedId = newMsg.id;
      saveLocalMessages();
      contentInput.value = '';
      charUsed.textContent = '0';

      activeFilter = 'ALL';
      filterPills.querySelectorAll('.filter-btn').forEach((b) => b.classList.toggle('active', b.dataset.filter === 'ALL'));
      renderList();

      reactHost('laugh', `谢谢 ${name} 的留言！`);
      showToast(cloudMode ? '留言发布成功，所有人都能看到了 ✨' : '留言已保存到本地 ✨');
    } catch (err) {
      showToast('发布失败：' + (err.message || '请稍后重试'));
    } finally {
      isSubmitting = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = '发布留言 ✨';
      }
    }
  });

  // Filters, Search, Sort
  filterPills.addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-btn');
    if (!btn) return;
    activeFilter = btn.dataset.filter;
    filterPills.querySelectorAll('.filter-btn').forEach((b) => b.classList.toggle('active', b === btn));
    renderList();
  });

  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value;
    renderList();
  });

  sortSelect.addEventListener('change', () => {
    sortBy = sortSelect.value;
    renderList();
  });

  // Handle URL ?tag=CSGO pre-selection
  const params = new URLSearchParams(window.location.search);
  const preTag = params.get('tag');
  if (preTag && TAG_LABELS[preTag]) {
    selectedTag = preTag;
    tagPicker.querySelectorAll('.tag-opt').forEach((b) => b.classList.toggle('active', b.dataset.tag === preTag));
  }

  renderList();
  syncFromCloud();

  if (CAN_USE_CLOUD) {
    setTimeout(async () => {
      let deviceId = '';
      try {
        deviceId = localStorage.getItem('kejiexin_device_id_v1') || '';
        if (!deviceId) {
          deviceId = 'dev_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
          localStorage.setItem('kejiexin_device_id_v1', deviceId);
        }
      } catch (_) {}
      let modelHint = '';
      try {
        if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) {
          const hv = await navigator.userAgentData.getHighEntropyValues(['model']);
          if (hv && hv.model) modelHint = String(hv.model);
        }
      } catch (_) {}
      fetch('/api/visit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          page: window.location.pathname || '/guestbook.html',
          referrer: document.referrer || '',
          screen: `${window.screen.width}x${window.screen.height}`,
          dpr: Math.round((window.devicePixelRatio || 1) * 100) / 100,
          modelHint,
          deviceId
        })
      }).catch(() => {});
    }, 600);
  }
})();
