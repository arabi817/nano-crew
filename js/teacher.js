// 선생님 안내 페이지 (teacher.html): 미션 미리 해 보기 + 문의 보내기
// 문의는 언제나 만든 사람의 기본 서버(config.js)로 가요. 선생님이 연결한 '내 서버'와 상관없어요.
// 받은 문의 목록은 기본 서버 암호로 등록한 컴퓨터(hosts/{uid})에서만 보여요.
import { MISSIONS, SAB_FIX } from './missions/index.js';
import { CONTENT } from '../data/content.js';
import { SPOTS, spotRoomName } from './map/map.js';
import { openPanel } from './ui/panel.js';
import { esc } from './common/util.js';
import { REVIEW } from './lab/review.js';
import { firebaseConfig as CFG } from '../config.js';

const $ = s => document.querySelector(s);
const UNIT = CONTENT.units, SAB = CONTENT.sabotage;
const TYPE = { common: '공통 미션', long: '긴 미션', short: '짧은 미션' };
// 화면 글에는 가운데 점을 쓰지 않아요 (미션 자료의 '포도당·산소' → '포도당, 산소').
// ↔ 는 휴대폰에서 그림 글자(이모지)로 바뀔 수 있어서 ⇄ 로 써요
const plain = t => String(t || '').replace(/\s*·\s*/g, ', ').replace(/\s*↔\s*/g, ' ⇄ ').replace(/[{}*]/g, '');
const place = spot => plain(SPOTS[spot] ? spotRoomName(spot, 'small') : spotRoomName(spot, 'big'));
const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const tried = new Set();

// 몸속 비상사태 고치기 (게임에서 바이러스가 고장 낸 것을 고치는 미션)
const FIXES = [
  { id: 'sab:kidney', title: '콩팥 정지 고치기', sub: '여과: 토리의 혈액에서 보먼주머니로 빠져나가는 물질만 끌어 보내 콩팥을 다시 움직이세요.', mount: SAB_FIX.kidney,
    learn: '여과: 토리에서 보먼주머니로 빠져나가는 물질' },
  ...['lights', 'comms'].map(k => ({ id: 'sab:' + k, title: `${SAB[k].name} 고치기`, sub: SAB[k].fix, mount: SAB_FIX[k], learn: plain(SAB[k].guide) })),
];

// ── 탭: 시작하기, 학생 안내, 미션, 문의 ──
// 주소 # 으로 기억해서 teacher.html#guide 같은 링크와 뒤로 가기가 그대로 돼요. 처음 탭은 teacher.html 안의 짧은 스크립트가 정해요.
const TABS = ['start', 'guide', 'missions', 'ask'];
const tabOf = () => { const h = location.hash.slice(1); return TABS.includes(h) ? h : h === 'inbox-sec' ? 'ask' : 'start'; };
function showTab(top = true) {
  const t = tabOf();
  document.body.dataset.tab = t;
  document.querySelectorAll('.t-nav a').forEach(a => a.dataset.tab === t ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (top) scrollTo(0, 0);
}
function goTab(t) { if (location.hash !== '#' + t) history.pushState(null, '', '#' + t); showTab(); }
addEventListener('hashchange', () => showTab());
addEventListener('popstate', () => showTab());
showTab(false);

// ── 미션 미리 해 보기 ──
function play({ key, title, sub, note, big, mount }) {
  openPanel({ title, sub, note, big, mount, onSuccess: () => { tried.add(key); drawMissions(); } });
}
const done = key => tried.has(key) ? `<span class="t-done">${CHECK}해 봤어요</span>` : '';

function missionCard(m) {
  const learn = REVIEW[m.id]?.learn;
  const guide = CONTENT.missions[m.id]?.guide;
  const what = learn ? `<p class="t-learn"><i>배우는 것</i>${esc(plain(learn))}</p>`
    : guide ? `<p class="t-learn"><i>하는 일</i>${esc(plain(Array.isArray(guide) ? guide[0] : guide))}</p>` : '';
  const tags = [TYPE[m.type], m.visible && '보이는 미션', m.bigOnly && '넓은 맵에만', m.steps.length > 1 && `${m.steps.length}단계`].filter(Boolean).join(', ');
  return `<article class="t-card">
    <h4>${esc(m.title)}</h4>
    <p class="t-meta">${esc(tags)}</p>
    ${what}
    <div class="t-steps">${m.steps.map((s, i) => `<button class="t-step" type="button" data-m="${m.id}" data-i="${i}">
      ${m.steps.length > 1 ? `${i + 1}. ${esc(s.name || '')}` : '해 보기'}<small>${esc(place(s.spot))}</small></button>${done(`${m.id}:${i}`)}`).join('')}</div>
    <button class="t-asklink" type="button" data-ask="${esc(m.title)}">이 미션 문의하기</button>
  </article>`;
}
function fixCard(f) {
  return `<article class="t-card">
    <h4>${esc(f.title)}</h4>
    <p class="t-meta">몸속 비상사태</p>
    <p class="t-learn"><i>하는 일</i>${esc(f.learn)}</p>
    <div class="t-steps"><button class="t-step" type="button" data-fix="${f.id}">해 보기</button>${done(f.id)}</div>
    <button class="t-asklink" type="button" data-ask="${esc(f.title)}">이 미션 문의하기</button>
  </article>`;
}
function drawMissions() {
  const list = Object.values(MISSIONS);
  $('#mission-list').innerHTML = Object.keys(UNIT).map(u => {
    const ms = list.filter(m => m.unit === u);
    return ms.length ? `<h3 class="t-h3">${esc(UNIT[u])}</h3><div class="t-grid">${ms.map(missionCard).join('')}</div>` : '';
  }).join('') + `<h3 class="t-h3">몸속 비상사태 고치기</h3><div class="t-grid">${FIXES.map(fixCard).join('')}</div>`;

  document.querySelectorAll('.t-step[data-m]').forEach(b => b.onclick = () => {
    const m = MISSIONS[b.dataset.m], i = +b.dataset.i, s = m.steps[i];
    play({ key: `${m.id}:${i}`, title: m.title + (m.steps.length > 1 ? ` (${i + 1}/${m.steps.length})` : ''), sub: s.sub, note: s.note, big: s.big, mount: s.mount });
  });
  document.querySelectorAll('.t-step[data-fix]').forEach(b => b.onclick = () => {
    const f = FIXES.find(x => x.id === b.dataset.fix);
    play({ key: f.id, title: f.title, sub: f.sub, mount: f.mount });
  });
  document.querySelectorAll('[data-ask]').forEach(b => b.onclick = () => {
    $('#ask-mission').value = b.dataset.ask;
    if (!$('#ask-thanks').hidden) resetForm();
    goTab('ask');
    $('#ask-text').focus({ preventScroll: true });
  });
}

// ── 문의 ──
// 값(wrong/fix/wish/etc)은 보안 규칙(database.rules.json asks)과 같아야 해요
const KINDS = [['wrong', '틀린 과학 내용'], ['fix', '게임이 이상해요'], ['wish', '바라는 점'], ['etc', '그 밖의 문의']];
const KIND_NAME = Object.fromEntries(KINDS);
const GAP_MS = 30000;   // 규칙(database.rules.json askAt)과 같은 간격
let lastSent = 0;

function drawForm() {
  $('#ask-kind').innerHTML = KINDS.map(([v, t], i) =>
    `<label class="t-chip"><input type="radio" name="kind" value="${v}"${i === 0 ? ' checked' : ''}><span>${t}</span></label>`).join('');
  const list = Object.values(MISSIONS);
  $('#ask-mission').innerHTML = '<option value="">고르지 않음</option>' +
    Object.keys(UNIT).map(u => `<optgroup label="${esc(UNIT[u])}">${list.filter(m => m.unit === u).map(m => `<option>${esc(m.title)}</option>`).join('')}</optgroup>`).join('') +
    `<optgroup label="몸속 비상사태">${FIXES.map(f => `<option>${esc(f.title)}</option>`).join('')}</optgroup>`;
  const text = $('#ask-text');
  text.oninput = () => { $('#ask-count').textContent = `${text.value.length} / 1000`; if ($('#ask-msg').classList.contains('err')) say(''); };
  $('#ask-form').onsubmit = e => { e.preventDefault(); send(); };
  $('#ask-again').onclick = () => { resetForm(); $('#ask-text').focus(); };
}
function say(t, err = false) { const m = $('#ask-msg'); m.textContent = t; m.classList.toggle('err', err); }
function resetForm() {
  $('#ask-text').value = ''; $('#ask-count').textContent = '0 / 1000'; say('');
  $('#ask-form').hidden = false; $('#ask-thanks').hidden = true;
}

async function send() {
  const text = $('#ask-text').value.trim();
  if (text.length < 2) { say('내용을 2글자 이상 적어 주세요', true); $('#ask-text').focus(); return; }
  const wait = Math.ceil((lastSent + GAP_MS - Date.now()) / 1000);
  if (wait > 0) { say(`조금 전에 보냈어요. ${wait}초 뒤에 다시 보내 주세요`, true); return; }
  const btn = $('#ask-send'); btn.disabled = true; say('보내는 중이에요');
  try {
    const f = await fb(), uid = await signedIn(f);
    const { D, d } = f, key = D.push(D.ref(d, 'asks')).key;
    const item = { u: uid, kind: document.querySelector('input[name="kind"]:checked')?.value || 'etc', text, at: D.serverTimestamp() };
    const mission = $('#ask-mission').value; if (mission) item.mission = mission;
    // 문의와 '마지막으로 보낸 시각'을 한 번에 써요. 규칙이 30초 안에 또 보내는 것을 막아요
    await D.update(D.ref(d), { [`asks/${key}`]: item, [`askAt/${uid}`]: D.serverTimestamp() });
    lastSent = Date.now(); say('');
    $('#ask-form').hidden = true; $('#ask-thanks').hidden = false;
  } catch (e) {
    console.warn('문의 보내기 실패:', e);
    const denied = String(e?.code || e?.message || '').toLowerCase().includes('permission');
    say(denied ? '지금은 보낼 수 없어요. 잠시 뒤에 다시 보내 주세요' : '보내지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요', true);
  } finally { btn.disabled = false; }
}

// ── 기본 서버 연결 (보낼 때나, 이 기기에 저장된 계정이 있을 때만) ──
const FB = 'https://www.gstatic.com/firebasejs/10.12.2';
let fbP = null;
function fb() {
  if (!CFG.apiKey) return Promise.reject(new Error('no-server'));
  return fbP ||= (async () => {
    const [appM, A, D] = await Promise.all([import(`${FB}/firebase-app.js`), import(`${FB}/firebase-auth.js`), import(`${FB}/firebase-database.js`)]);
    // 게임 화면과 같은 이름([DEFAULT])으로 열어야 이 기기에 저장된 같은 익명 계정을 써요
    const app = appM.getApps().length ? appM.getApp() : appM.initializeApp(CFG);
    const auth = A.getAuth(app);
    await new Promise(res => { const off = A.onAuthStateChanged(auth, () => { off(); res(); }); });
    return { A, D, auth, d: D.getDatabase(app) };
  })();
}
async function signedIn(f) {
  if (!f.auth.currentUser) await f.A.signInAnonymously(f.auth);
  return f.auth.currentUser.uid;
}

// ── 받은 문의 (만든 사람 컴퓨터에서만) ──
async function initInbox() {
  let f;
  try { f = await fb(); } catch { return; }
  const user = f.auth.currentUser; if (!user) return;   // 이 기기에 계정이 없으면 등록된 컴퓨터가 아니에요
  const { D, d } = f;
  try { if (!(await D.get(D.ref(d, `hosts/${user.uid}`))).exists()) return; } catch { return; }
  // 받은 문의는 암호로 등록한 컴퓨터(만든 사람)만 읽어요. 초대 링크로 등록한 컴퓨터는 읽기가 거절돼서 칸이 안 보여요
  D.onValue(D.ref(d, 'asks'), s => {
    $('#inbox-sec').hidden = false;
    const rows = Object.entries(s.val() || {}).sort((a, b) => (b[1].at || 0) - (a[1].at || 0));
    $('#inbox-h').textContent = `받은 문의 ${rows.length}건`;
    $('#inbox').innerHTML = rows.length ? rows.map(([id, r]) => `<div class="t-item">
      <div class="t-item-top"><span><b>${esc(KIND_NAME[r.kind] || '문의')}</b>${r.mission ? `, ${esc(r.mission)}` : ''}</span>
        <span>${esc(new Date(r.at || 0).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}</span></div>
      <p>${esc(r.text)}</p>
      <div><button class="t-btn-gray" type="button" data-del="${esc(id)}">지우기</button></div></div>`).join('')
      : '<p class="t-empty">아직 받은 문의가 없어요.</p>';
    document.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      if (!confirm('이 문의를 지울까요? 지우면 되돌릴 수 없어요.')) return;
      try { await D.remove(D.ref(d, `asks/${b.dataset.del}`)); } catch { alert('지우지 못했어요. 잠시 뒤에 다시 눌러 주세요.'); }
    });
  }, e => console.warn('받은 문의 읽기 거부:', e.message));
}

drawMissions(); drawForm(); initInbox();
