import { icon } from './icons.js';
import { checkedAt, records, posts } from './records.js';
import { addDays, dateLabel, grid, iso, monthOf, moveMonth, summarize } from './calendar.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => document.querySelectorAll(selector);
const source = 'https://aihot.news';
const desktop = window.matchMedia('(min-width: 700px)');
const dark = window.matchMedia('(prefers-color-scheme: dark)');
const today = iso(Date.now() + 8 * 3600000);
const asOf = checkedAt.slice(0, 10);
const first = monthOf(records.map(row => row.date).sort()[0]) + '-01';
const lastMonth = monthOf(asOf);
const last = addDays(moveMonth(lastMonth + '-01', 1), -1);
const latest = records.filter(row => row.kind === 'reset').sort((a, b) => b.date.localeCompare(a.date))[0];
const selectedFromUrl = () => {
  const date = new URL(location.href).searchParams.get('date');
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= first && date <= last
    && Number.isFinite(Date.parse(date)) && iso(date) === date) return date;
  return latest.date;
};
let selected = selectedFromUrl();

const links = [
  ['精选', 'flash', '/'], ['全部 AI 动态', 'list', '/all', '全部'], ['热点榜', 'fire', '/hot', '热点'],
  ['AI 日报', 'daily', '/daily', '日报'], ['主题', 'topics', '/topics'], ['收藏', 'bookmark', '/starred'],
  ['模型榜', 'ranking', '/leaderboard'], ['重置监控', 'reset', './'],
  ['Token 羊毛', 'gift', '/free-tokens'], ['Prompt 合集', 'prompt', '/prompts'],
  ['Agent 接入', 'plug', '/agent'], ['关于', 'heart', '/about'], ['更新日志', 'spark', '/changelog'],
  ['反馈', 'message', '/feedback'], ['我的', 'user', '#menu']
];

function navLink(index, size = 17) {
  const [label, image, path, short] = links[index];
  const url = path.startsWith('/') ? source + path : path;
  const state = path === './' ? 'aria-current="page"' : path === '#menu' ? 'aria-current="true" data-menu' : '';
  return `<a href="${url}" ${state}><span>${icon(image, size)}</span>${size > 17 ? short || label : label}</a>`;
}

function navigation() {
  const list = (start, end) => links.slice(start, end).map((_, i) => navLink(i + start)).join('');
  $('.wide-links').innerHTML = '<h2>内容</h2>' + list(0, 6) + '<h2>模型</h2>' + list(6, 10) + '<hr>' + list(10, 14);
  $('.rail-links').innerHTML = [0, 1, 2, 3, 6, 14].map(i => navLink(i, 20)).join('');
  $('.dock div').innerHTML = [0, 2, 3, 6, 14].map(i => navLink(i, 23)).join('');
  $('#menu nav').innerHTML = list(0, 14);
  $$('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon, Number(el.dataset.size)); });
  $$('.sidebar, .wide-links').forEach(nav => {
    let timer;
    nav.addEventListener('scroll', () => {
      nav.classList.add('scrolling');
      clearTimeout(timer);
      timer = setTimeout(() => nav.classList.remove('scrolling'), 650);
    }, { passive: true });
  });
  const toTop = $('#to-top');
  const updateTop = () => { toTop.hidden = scrollY < 480; };
  window.addEventListener('scroll', updateTop, { passive: true });
  updateTop();
  toTop.onclick = () => {
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };
  new IntersectionObserver(([entry]) => {
    $('.topbar').classList.toggle('scrolled', !entry.isIntersecting);
  }, { rootMargin: '-48px 0px 0px' }).observe($('h1'));
}

let mode = 'auto';
try { mode = localStorage.getItem('ainews-theme') || mode; } catch {}
function setTheme() {
  document.documentElement.dataset.theme = mode === 'auto' ? (dark.matches ? 'dark' : 'light') : mode;
  $$('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
}
dark.addEventListener('change', setTheme);
setTheme();
navigation();

function linkToX(id, label = '在 X 查看') {
  return `<a class="post-link" href="https://x.com/thsottiaux/status/${id}" target="_blank" rel="noopener noreferrer">${label}${icon('external', 12)}</a>`;
}

// Only trusted editorial entries from records.js are interpolated in post markup.
function post(id) {
  const item = posts[id];
  if (!item) return id ? `<p class="source">${linkToX(id, '在 X 查看原帖')}</p>` : '';
  const quote = item.quote;
  return `<article class="post">
    <header>
      <img width="36" height="36" alt="" referrerpolicy="no-referrer" src="https://pbs.twimg.com/profile_images/2093807917833281537/2yBgpwVV_bigger.jpg">
      <div><strong>Tibo</strong><small>@thsottiaux</small></div>
    </header>
    <blockquote>${item.translation}</blockquote>
    ${quote ? `<div class="context">引用 <a href="https://x.com/i/status/${quote.id}" target="_blank" rel="noopener noreferrer">@thsottiaux</a><p>${quote.translation}</p></div>` : ''}
    <footer class="between"><time>${item.at}</time>${linkToX(id)}</footer>
    <details class="english"><summary>${icon('right', 12)}英文原文</summary>
      <p lang="en">${item.original}</p>${quote ? `<p lang="en" class="context">${quote.original}</p>` : ''}
    </details>
  </article>`;
}
document.addEventListener('error', event => {
  if (event.target.matches?.('.post img')) event.target.outerHTML = '<span class="avatar" aria-hidden="true">T</span>';
}, true);

const observation = record => posts[record.id]?.observed
  ? `<a href="${source}/codex-reset/history/${record.date}">AIHOT 实测到账 ${posts[record.id].observed}（北京时间）</a>`
  : '';

function renderOverview() {
  const since = addDays(asOf, -89);
  const stats = summarize(records.filter(r => r.date >= since && r.date <= asOf));
  $('.checked').textContent = '上次完整核对 ' + checkedAt.slice(5, 16).replace('-', '/').replace('T', ' ');
  $('#latest').innerHTML = `<h2>已确认重置</h2><p>${dateLabel(latest.date)}</p>
    <p class="comment">${observation(latest) || latest.scope || ''}</p>`;
  const next = records.find(r => r.kind === 'forecast' && r.date >= asOf);
  $('#upcoming').innerHTML = '<h2>下一轮</h2><p>' + (next ? dateLabel(next.date) : '暂无预告') + '</p>';
  $('#original').innerHTML = post(latest.id);
  $('.original').hidden = !latest.id;
  $('#stats').innerHTML = [
    ['自动重置', stats.resets + ' 次'], ['发放重置卡', stats.credits + ' 次'],
    ['自动重置间隔中位数', stats.median ? stats.median + ' 天' : '—'],
    ['上次自动重置', stats.latest ? dateLabel(stats.latest) : '—']
  ].map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
}

const labels = { reset: '已确认重置', credit: '重置卡', forecast: '重置预告', unknown: '已确认重置' };
const titles = { reset: 'Codex 自动重置', credit: 'Codex 重置卡发放', forecast: 'Codex 重置预告', unknown: 'Codex 额度重置' };
function detailRow(record) {
  const { id, date, time, kind, scope } = record;
  const item = posts[id];
  const extra = item?.related;
  const receipt = item?.observed
    ? `${observation(record)} · 到账日期 ${dateLabel(date)} · 核实于 ${date.slice(5).replace('-', '/')} ${time}`
    : scope || '适用范围请以原帖和账户实际显示为准。';
  return `<article class="event ${kind}">
    <span class="event-label">${labels[kind]}</span>
    <h4>${titles[kind]}</h4>
    <p class="byline">${item ? 'Tibo · ' + item.at + ' 发帖' : dateLabel(date) + ' · ' + time + ' 记录'}</p>
    <p class="receipt">${receipt}</p>
    ${post(id)}
    ${extra ? `<details class="related"><summary>${icon('right', 12)}另有 1 条相关原帖，最早 ${posts[extra].at}</summary>${post(extra)}</details>` : ''}
  </article>`;
}

function renderDetail() {
  const [year, month, day] = selected.split('-');
  const events = records.filter(r => r.date === selected);
  const empty = selected > asOf ? '这一天暂无重置预告。' : '这一天没有重置记录。';
  $('#detail').innerHTML = `
    <header class="between">
      <h3 id="day-title" aria-live="polite">${Number(month)} 月 ${Number(day)} 日${selected === today ? '<span>今天</span>' : ''}</h3>
      <div class="year">${year}<button class="share" data-share="${selected}" aria-label="分享 ${selected} 的记录">${icon('share', 20)}</button></div>
    </header>
    <div class="events">${events.length ? events.map(detailRow).join('') : `<p class="empty">${empty}</p>`}</div>`;
}

function renderCalendar() {
  const month = monthOf(selected);
  const stats = summarize(records.filter(r => monthOf(r.date) === month));
  $('#month').textContent = month.slice(0, 4) + ' 年 ' + Number(month.slice(5)) + ' 月';
  $('#prev').disabled = month === monthOf(first);
  $('#next').disabled = month === lastMonth;
  $$('.return').forEach(button => {
    button.hidden = selected === latest.date;
    button.textContent = today === latest.date ? '回到今天' : '回到最新';
  });
  $('#totals').innerHTML = `<span>自动重置 ${stats.resets} 次</span><span>发放重置卡 ${stats.credits} 次</span>`;
  $('#days').innerHTML = grid(month).map(date => {
    const current = date === selected;
    const outside = monthOf(date) !== month;
    const kind = records.find(r => r.date === date)?.kind;
    const label = date + (date === today ? '，今天' : '') + (kind ? '，' + labels[kind] : '');
    return `<button class="day ${kind || ''} ${outside ? 'outside' : ''}" role="gridcell"
      aria-label="${label}" aria-selected="${current}" ${date === today ? 'aria-current="date"' : ''}
      data-day="${date}" tabindex="${current ? 0 : -1}" ${date < first || date > last ? 'disabled' : ''}>
      <span>${Number(date.slice(8))}</span>${kind ? `<b class="badge">${labels[kind]}</b>` : ''}
    </button>`;
  }).join('');
  renderDetail();
}

function selectDay(date, focus = false) {
  if (date < first || date > last) return;
  selected = date;
  const url = new URL(location.href);
  url.searchParams.set('date', date);
  history.replaceState(null, '', url);
  renderCalendar();
  if (focus) $('#days [aria-selected=true]').focus({ preventScroll: true });
}

$('#prev').onclick = () => selectDay(moveMonth(selected, -1));
$('#next').onclick = () => selectDay(moveMonth(selected, 1));
$$('.return').forEach(b => { b.onclick = () => selectDay(latest.date); });
$('#days').addEventListener('click', e => {
  const button = e.target.closest('[data-day]');
  if (!button) return;
  selectDay(button.dataset.day, e.detail === 0);
  if (!desktop.matches) $('#detail').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
});
$('#days').addEventListener('keydown', e => {
  const days = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 };
  if (e.key in days) {
    e.preventDefault();
    selectDay(addDays(selected, days[e.key]), true);
  }
  if (e.key === 'PageUp' || e.key === 'PageDown') {
    e.preventDefault();
    selectDay(moveMonth(selected, e.key === 'PageUp' ? -1 : 1), true);
  }
});

function share(date) {
  const url = new URL(location.pathname, location.origin);
  if (date) url.searchParams.set('date', date);
  $('#share-title').textContent = 'Codex 额度重置监控' + (date ? ' · ' + date : '');
  $('#sharing input').value = url.href;
  $('#copy').textContent = '复制链接';
  $('#sharing').showModal();
}
$('#copy').onclick = async () => {
  const input = $('#sharing input');
  try {
    await navigator.clipboard.writeText(input.value);
    $('#copy').textContent = '已复制';
  } catch {
    input.select();
    $('#copy').textContent = '已选中链接，请手动复制';
  }
};
document.addEventListener('click', e => {
  const trigger = e.target.closest('[data-share],[data-close],[data-mode],[data-menu]');
  if (trigger) {
    const action = trigger.dataset;
    if ('share' in action) share(action.share);
    if ('close' in action) trigger.closest('dialog').close();
    if ('menu' in action) {
      e.preventDefault();
      $('#menu').showModal();
    }
    if (action.mode) {
      mode = action.mode;
      try { localStorage.setItem('ainews-theme', mode); } catch {}
      setTheme();
    }
  }
  if (e.target.matches('dialog')) {
    const rect = e.target.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientY < rect.top || e.clientX > rect.right || e.clientY > rect.bottom) e.target.close();
  }
});

renderOverview();
renderCalendar();
