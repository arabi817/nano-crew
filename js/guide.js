// 학생에게 설명하기 (teacher.html): 수업 전에 TV에 띄워 한 장씩 넘기는 안내 슬라이드
// 그림은 assets/guide/ 의 실제 게임 화면이에요. 내용을 바꿀 때는 아래 SLIDES만 고치면 돼요.
// marks: 그림 위 번호 동그라미 [번호, 가로 %, 세로 %]
// points: n 번호(없으면 점), k 핵심어(크고 노랗게), t 짧은 구절, s 덧붙임(작고 흐리게, 꼭 필요할 때만), tone 'good'/'bad'(핵심어 색)
//   TV 뒤에서도 핵심어만 훑으면 뜻이 잡히게 써요. 구절은 "~기", "~하면"처럼 짧게 끝내고 15자 안쪽으로 써요
const IMG = 'assets/guide/';
const TALK_MARKS = [[1, 61.4, 18.8], [2, 18.1, 28.5], [3, 62.9, 55.1]];
const VOTE_MARKS = [[1, 16.8, 36.4], [2, 54.7, 83.3]];

const SLIDES = [
  { kind: 'cover', kicker: '어몸어스', title: '몸속에 숨은 <em>바이러스</em>를 찾아라', img: 'map.webp',
    points: [{ k: '나노 탐사대', t: '몸속을 탐험하는 우리' }, { k: '숨은 바이러스', t: '탐사대 안에 몰래 섞여 있다!' }, { k: '목표', t: '미션 하며 바이러스 찾기' }] },

  { kind: 'duo', kicker: '역할', title: '게임이 시작되면 내 역할이 나와요',
    items: [{ img: 'role_crew.webp', name: '크루원', cls: 'blue', t: '미션 끝내고 바이러스 찾기', s: '회의에서 바이러스에게 투표' },
      { img: 'role_virus.webp', name: '바이러스', cls: 'red', t: '들키지 않게 크루원 쓰러뜨리기', s: '미션은 하는 척만' }],
    note: '역할은 <b>내 화면에만</b> 나와요. 친구에게 보여 주지 않아요' },

  { kind: 'split', kicker: '움직이기', title: '움직이고 미션하기', img: 'play_crew.webp', marks: [[1, 16.8, 70.1], [2, 94.4, 74.3], [3, 88.3, 7.6]],
    points: [{ n: 1, k: '조이스틱', t: '밀어서 움직이기' }, { n: 2, k: '[사용]', t: '미션 장소에서 누르기' }, { n: 3, k: '[지도]', t: '남은 미션 위치 보기' }] },

  { kind: 'grid', kicker: '미션', title: '몸속 미션은 <em>동물과 에너지</em> 공부예요',
    tiles: [['m_digest.webp', '소화'], ['m_circ.webp', '순환'], ['m_resp.webp', '호흡'], ['m_excr.webp', '배설']],
    points: [{ k: '교과서 내용', t: '미션으로 직접 해 보기' }, { k: '세포 호흡', t: '에너지를 얻는 미션' }, { k: '보이는 미션', t: '하는 모습이 보여서 크루원 증거' }, { k: '모두 끝내면', t: '크루원 승리' }] },

  { kind: 'split', kicker: '바이러스', title: '바이러스만 쓰는 버튼', img: 'play_virus.webp', marks: [[1, 57.9, 61.2], [2, 32.5, 84.9], [3, 32.2, 62]],
    points: [{ n: 1, k: '[킬]', t: '가까운 크루원 쓰러뜨리기' }, { n: 2, k: '[통로]', t: '혈관 통로로 먼 방 이동' }, { n: 3, k: '[고장내기]', t: '몸속 비상사태 일으키기' }] },

  { kind: 'split', kicker: '쓰러지면', title: '쓰러지면 유령이 돼요', img: 'ghost.webp',
    points: [{ k: '유령', t: '벽을 지나며 미션 계속' }, { k: '회의 때', t: '말하기, 투표 못 함' }, { k: '약속', t: '입으로도 힌트 주지 않기' }] },

  { kind: 'split', kicker: '신고와 긴급 회의', title: '쓰러진 친구를 봤다면', img: 'report.webp', marks: [[1, 76.5, 73.3], [2, 46.3, 55.6]],
    points: [{ n: 1, k: '[신고]', t: '쓰러진 친구 곁에서 누르기', s: '바로 회의 시작' }, { n: 2, k: '긴급 회의', t: '중앙 회의실 빨간 버튼', s: '한 사람에 한 번만' }] },

  { kind: 'split', kicker: '회의 1단계', title: '회의는 <em>OX 퀴즈</em>로 시작해요', img: 'ox.webp',
    points: [{ k: 'O, X 고르기', t: '기본 10초 안에' }, { k: '맞히면', tone: 'good', t: '이번 회의 투표 가능' }, { k: '틀리면', tone: 'bad', t: '이번 회의 투표 못 함' }] },

  { kind: 'split', kicker: '회의 2단계', title: '본 것을 근거로 토론해요', img: 'talk.webp', marks: TALK_MARKS,
    points: [{ n: 1, k: '초록 띠', t: 'OX 맞힌 사람은 투표 가능' }, { n: 2, k: '자유 토론', t: '회의 연 사람부터 말하기', s: '입으로 말해도, 채팅해도 돼요' }, { n: 3, k: '채팅 보내기', t: '문장 고르고 빈칸 채우기' }] },

  { kind: 'split', kicker: '회의 3단계', title: '의심되는 친구에게 투표해요', img: 'vote.webp', marks: VOTE_MARKS,
    points: [{ n: 1, k: '친구 칸', t: '눌러서 투표', s: '다른 칸 누르면 바뀜' }, { n: 2, k: '[건너뛰기]', t: '모르겠을 때 누르기' }],
    note: '표를 <b>가장 많이 받은 한 명</b>이 몸 밖으로 나가요. 표가 같으면 아무도 안 나가요' },

  { kind: 'split', kicker: '몸속 비상사태', title: '비상사태를 시간 안에 막아요', img: 'alarm.webp',
    points: [{ n: 1, k: '산소 부족 (40초)', t: '두 곳 버튼 동시에 누르기', s: '두 사람이 나눠서 누르고 있기' }, { n: 2, k: '콩팥 정지 (45초)', t: '콩팥실에서 여과 퍼즐 풀기' },
      { k: '못 막으면', tone: 'bad', t: '바이러스 승리' }, { k: '작은 고장 3가지', t: '못 막아도 지지 않음', s: '혈관 막힘, 시야 차단, 신경 신호 끊김' }] },

  { kind: 'duo', kicker: '승리 조건', title: '누가 이기나요?',
    items: [{ img: 'win_crew.webp', name: '크루원 승리', cls: 'blue', t: '바이러스를 모두 찾으면', s: '또는 미션을 모두 끝내면' },
      { img: 'win_virus.webp', name: '바이러스 승리', cls: 'red', t: '크루원이 바이러스 수만큼 줄면', s: '또는 산소 부족, 콩팥 정지를 못 막으면' }] },

  { kind: 'split', narrow: true, kicker: '선생님 화면', title: '선생님이 정해요', img: 'teacher.webp', marks: [[1, 11, 6.8], [2, 10, 32.1], [3, 31, 67], [4, 24, 86.6]],
    points: [{ n: 1, k: '바이러스 수', t: '인원에 맞게 자동 조절' }, { n: 2, k: '시간', t: '킬 대기, OX, 토론, 투표' },
      { n: 3, k: '맵 크기', t: '작은 맵, 넓은 맵 (32명용)' }, { n: 4, k: '시야와 채팅', t: '보이는 거리, 채팅 방식' }],
    note: '회의 때 지도 보기도 켜고 끌 수 있어요' },
];

const plain = h => h.replace(/<[^>]+>/g, '');
const ICON = {
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  full: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
};

// 그림은 data-src로 두었다가 그 장(과 다음 장)을 볼 때 불러와요
const shot = (img, marks = [], chip = '') => `<figure class="gs-shot"><img data-src="${IMG}${img}" alt="">${chip ? `<span class="gs-chip">${chip}</span>` : ''}${marks.map(([n, x, y]) => `<span class="gs-mark" style="left:${x}%;top:${y}%">${n}</span>`).join('')}</figure>`;
const lines = p => `${p.k ? `<span class="gs-k ${p.tone || ''}">${p.k}</span>` : ''}<span class="gs-t">${p.t}</span>${p.s ? `<span class="gs-s">${p.s}</span>` : ''}`;
const pointsHTML = list => `<ul class="gs-points">${list.map(p => `<li class="${p.n ? '' : 'dot'} ${p.tone || ''}"><span>${p.n || ''}</span><span class="gs-lines">${lines(p)}</span></li>`).join('')}</ul>`;
const head = s => `<div class="gs-head"><span class="gs-kicker">${s.kicker}</span><h3 class="gs-title">${s.title}</h3></div>`;
const note = s => s.note ? `<p class="gs-note">${s.note}</p>` : '<span></span>';

function slideHTML(s, i) {
  let body = '';
  if (s.kind === 'cover') body = `<div class="gs-body cover"><div><img class="gs-logo" src="assets/ui/logo.png" alt="어몸어스">${pointsHTML(s.points)}</div><div class="gs-media">${shot(s.img)}</div></div>`;
  if (s.kind === 'split') body = `<div class="gs-body split ${s.narrow ? 'narrow' : ''}"><div class="gs-media">${shot(s.img, s.marks)}</div>${pointsHTML(s.points)}</div>`;
  if (s.kind === 'grid') body = `<div class="gs-body split wide"><div class="gs-media gs-grid">${s.tiles.map(([img, chip]) => shot(img, [], chip)).join('')}</div>${pointsHTML(s.points)}</div>`;
  if (s.kind === 'duo') body = `<div class="gs-body gs-duo">${s.items.map(it => `<div class="gs-card">${shot(it.img)}<p class="gs-cap"><b class="${it.cls || ''}">${it.name}</b><span class="gs-t">${it.t}</span>${it.s ? `<span class="gs-s">${it.s}</span>` : ''}</p></div>`).join('')}</div>`;
  return `<section class="gs-slide" data-i="${i}" aria-label="${SLIDES.length}장 중 ${i + 1}장: ${plain(s.title)}">${head(s)}${body}${note(s)}</section>`;
}

const root = document.getElementById('guide-show');
if (root) {
  root.innerHTML = `<div class="gs">
    <div class="gs-stage" tabindex="0" role="region" aria-roledescription="슬라이드" aria-label="학생 안내 슬라이드. 화살표 키로 넘겨요">${SLIDES.map(slideHTML).join('')}</div>
    <div class="gs-bar">
      <button class="t-btn-gray gs-prev" type="button">${ICON.prev}이전</button>
      <span class="gs-count" aria-live="polite"></span>
      <button class="t-btn-gray gs-next" type="button">다음${ICON.next}</button>
      <div class="gs-dots">${SLIDES.map((s, i) => `<button type="button" aria-label="${i + 1}장: ${plain(s.title)}"></button>`).join('')}</div>
      <button class="t-btn-weak gs-full" type="button">${ICON.full}<span>TV에 크게 보기</span></button>
    </div></div>`;
  const gs = root.querySelector('.gs'), stage = gs.querySelector('.gs-stage');
  const slides = [...gs.querySelectorAll('.gs-slide')], dots = [...gs.querySelectorAll('.gs-dots button')];
  const prevB = gs.querySelector('.gs-prev'), nextB = gs.querySelector('.gs-next'), fullB = gs.querySelector('.gs-full');
  let cur = 0;
  const load = k => slides[k]?.querySelectorAll('img[data-src]').forEach(im => { im.src = im.dataset.src; im.removeAttribute('data-src'); });
  function go(n) {
    cur = Math.max(0, Math.min(SLIDES.length - 1, n));
    load(cur); load(cur + 1);
    slides.forEach((s, k) => { s.classList.toggle('on', k === cur); s.setAttribute('aria-hidden', k === cur ? 'false' : 'true'); });
    dots.forEach((d, k) => d.setAttribute('aria-current', k === cur ? 'true' : 'false'));
    gs.querySelector('.gs-count').textContent = `${cur + 1} / ${SLIDES.length}`;
    prevB.disabled = cur === 0; nextB.disabled = cur === SLIDES.length - 1;
  }
  prevB.onclick = () => go(cur - 1);
  nextB.onclick = () => go(cur + 1);
  dots.forEach((d, k) => d.onclick = () => go(k));

  // 슬라이드를 누르면 넘어가요 (왼쪽 3분의 1은 이전 장). 손가락으로 밀어도 넘어가요
  let sx = null, swiped = false;
  stage.addEventListener('pointerdown', e => { sx = e.clientX; swiped = false; });
  stage.addEventListener('pointerup', e => {
    if (sx === null) return;
    const dx = e.clientX - sx; sx = null;
    if (Math.abs(dx) > 50) { swiped = true; go(cur + (dx < 0 ? 1 : -1)); }
  });
  stage.addEventListener('click', e => {
    if (swiped) { swiped = false; return; }
    const r = stage.getBoundingClientRect();
    go(cur + (e.clientX - r.left < r.width / 3 ? -1 : 1));
  });

  // 키보드와 발표용 리모컨: 슬라이드에 초점이 있거나 크게 보기 중일 때만
  document.addEventListener('keydown', e => {
    const active = document.fullscreenElement === gs || document.webkitFullscreenElement === gs || gs.contains(document.activeElement);
    if (!active || e.altKey || e.ctrlKey || e.metaKey) return;
    if ((e.key === ' ' || e.key === 'Enter') && e.target.closest?.('button')) return;
    const k = { ArrowRight: 1, PageDown: 1, ' ': 1, ArrowLeft: -1, PageUp: -1 }[e.key];
    if (k) { e.preventDefault(); go(cur + k); }
    if (e.key === 'Home') { e.preventDefault(); go(0); }
    if (e.key === 'End') { e.preventDefault(); go(SLIDES.length - 1); }
  });

  // TV에 크게 보기 (전체 화면). 지원하지 않는 브라우저에서는 버튼을 숨겨요
  const req = gs.requestFullscreen || gs.webkitRequestFullscreen;
  if (!req) fullB.hidden = true;
  fullB.onclick = () => {
    if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else req.call(gs);
  };
  const onFull = () => {
    const on = (document.fullscreenElement || document.webkitFullscreenElement) === gs;
    fullB.querySelector('span').textContent = on ? '크게 보기 끝내기' : 'TV에 크게 보기';
    if (on) stage.focus();
  };
  document.addEventListener('fullscreenchange', onFull);
  document.addEventListener('webkitfullscreenchange', onFull);

  go(0);
  // 넘길 때 그림이 늦게 뜨지 않게, 페이지가 다 열린 뒤 나머지 그림을 미리 불러와요
  addEventListener('load', () => setTimeout(() => slides.forEach((_, k) => load(k)), 1500), { once: true });
}
