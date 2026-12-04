// 소화 미션: 소화효소 배선(긴), 영양소 검출, 융털 흡수, 소화관 조립, 큰창자 비우기
import { draggable, sortGame, wireGame, pick, shuffle, esc } from './kit.js';
import { hasArt, artUrl } from '../common/assets.js';

// 소화효소 배선: 단계(0 입, 1 위, 2 작은창자)마다 패널 하나
export const digestWire = step => (el, api, C) => {
  const p = C.panels[step];
  return wireGame(el, api, { cols: C.cols, chains: p.right, extra: p.extra });
};

// 시약병 그림: 스포이트 뚜껑 + 병 속 시약 본래 색 + 이름표
const bottleSVG = g => `<svg class="nt-svg" viewBox="0 0 60 92" aria-hidden="true">
  <rect x="24" y="2" width="12" height="16" rx="6" fill="#3a3a3a" stroke="#1a1018" stroke-width="3"/>
  <rect x="18" y="16" width="24" height="10" rx="3" fill="#2b2b2b" stroke="#1a1018" stroke-width="3"/>
  <path d="M14 28 h32 a8 8 0 0 1 8 8 v44 a8 8 0 0 1 -8 8 h-32 a8 8 0 0 1 -8 -8 v-44 a8 8 0 0 1 8 -8z" fill="#e8f2f7" stroke="#1a1018" stroke-width="3.5"/>
  <path d="M9 50 h42 v30 a6 6 0 0 1 -6 6 h-30 a6 6 0 0 1 -6 -6z" fill="${g.before || '#cfe6f3'}"/>
  <rect x="12" y="38" width="36" height="16" rx="3" fill="#ffffff" stroke="#1a1018" stroke-width="2"/>
  <text x="30" y="50" text-anchor="middle" font-size="9" font-weight="900" fill="#1a1018">${esc(g.short)}</text>
  <path d="M14 34 v40" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity=".7"/></svg>`;

// 영양소 검출: 시약을 시험관에 넣으면 색이 변함 → 들어 있는 영양소 고르기
export function nutrientTest(el, api, C) {
  const rounds = pick(C.reagents, C.rounds);
  let r = 0;
  const draw = () => {
    const R = rounds[r];
    el.innerHTML = `<div class="nt">
      <div class="nt-shelf">${shuffle(C.reagents).map(g => `<div class="nt-bottle ${g === R ? 'use' : 'off'}" data-n="${esc(g.short)}">${bottleSVG(g)}<span>${esc(g.name)}</span></div>`).join('')}</div>
      <div class="nt-bench">
        <div class="nt-tube"><div class="nt-liquid"></div><i class="nt-glass"></i></div><div class="nt-tag">음식물 시료</div>
        ${R.heat ? '<button class="nt-heat press" disabled>가열하기</button>' : ''}
        <div class="nt-msg">${r + 1}번째 시험관 · 반짝이는 시약 병을 시험관에 끌어 넣으세요</div>
      </div>
      <div class="nt-choices"></div></div>`;
    const liquid = el.querySelector('.nt-liquid'), msg = el.querySelector('.nt-msg');
    const ask = () => {
      liquid.style.background = R.color; liquid.classList.add('react');
      msg.textContent = `${R.colorName}으로 변했어요! 어떤 영양소가 들어 있나요?`;
      el.querySelector('.nt-choices').innerHTML = shuffle(C.reagents.map(g => g.nutrient)).map(n => `<button class="og-btn press" data-n="${esc(n)}">${esc(n)}</button>`).join('');
      el.querySelectorAll('.nt-choices button').forEach(b => b.onclick = () => {
        if (b.dataset.n !== R.nutrient) return api.wrong();
        api.good(); r++;
        if (r >= rounds.length) api.success(); else setTimeout(draw, 500);
      });
    };
    draggable(el.querySelector('.nt-bottle.use'), {
      onDrop: under => {
        if (!under?.closest?.('.nt-tube')) return false;
        el.querySelector('.nt-bottle.use').style.visibility = 'hidden';
        liquid.style.background = R.before || '#cfe6f3'; liquid.classList.add('drop');   // 먼저 시약 본래 색이 섞여 보여요
        if (R.heat) {
          msg.textContent = '이 시약은 가열해야 색이 변해요';
          const h = el.querySelector('.nt-heat'); h.disabled = false;
          h.onclick = () => { h.disabled = true; h.classList.add('on'); setTimeout(ask, 900); };
        } else setTimeout(ask, 500);
        return true;
      },
    });
  };
  draw();
  return () => { };
}

// 융털 흡수: 수용성 → 모세혈관, 지용성 → 암죽관
export function villi(el, api, C) {
  const pool = [...C.water.map(l => ({ label: l, ok: [C.bins[0]] })), ...C.fat.map(l => ({ label: l, ok: [C.bins[1]] }))];
  const items = pick(pool, C.count);
  return sortGame(el, api, {
    items, tray: '작은창자 안의 영양소', cls: 'villi',
    bins: [
      { name: C.bins[0], html: `<b>${esc(C.bins[0])}</b><small>탱크</small>` },
      { name: C.bins[1], html: `<b>${esc(C.bins[1])}</b><small>탱크</small>` },
    ],
  });
}

// 소화관 조립: 몸 그림의 빈 자리에 부품 끼우기 (자리에는 이름이 없어요)
export function gutAssembly(el, api, C) {
  // 몸 안 자리 (그림 기준 %좌표)
  const slots = {
    '입': [50, 8], '식도': [50, 22], '위': [70, 36], '작은창자': [50, 66], '큰창자': [50, 80], '항문': [50, 94],
    '간': [27, 36], '쓸개': [30, 51], '이자': [70, 51],
  };
  const parts = [...C.tube, ...C.organs];
  // 사람 상반신 그림(GPT)이 있으면 그 위의 실제 장기 자리에 칸을 둬요 (그림 왼쪽 = 몸의 오른쪽: 간·쓸개)
  const torso = hasArt('ui/torso.png');
  if (torso) Object.assign(slots, {
    '입': [50, 28.5], '식도': [50, 40], '간': [34, 53], '위': [66, 53], '쓸개': [34, 62], '이자': [66, 62],
    '작은창자': [50, 74], '큰창자': [50, 85], '항문': [50, 95],
  });
  // 소화 기관이 그려진 그림이 있으면: 기관마다 지시선 → 몸 옆 빈칸에 이름 붙이기 (교과서 방식)
  if (hasArt('ui/torso_organs.png')) return gutLabel(el, api, parts);
  el.innerHTML = `<div class="ga">
    <div class="ga-body ${torso ? 'img' : ''}">${torso ? `<img class="ga-img" src="${artUrl('ui/torso.png')}" alt="" draggable="false">` : `<svg viewBox="0 0 100 100" preserveAspectRatio="none" class="ga-outline">
      <path d="M50 2 C70 2 74 14 66 20 C82 24 84 40 82 60 C82 82 72 98 50 98 C28 98 18 82 18 60 C16 40 18 24 34 20 C26 14 30 2 50 2Z" fill="#f3c9b8" stroke="#1a1018" stroke-width="1.2"/></svg>`}
      ${Object.entries(slots).map(([n, [x, y]]) => `<div class="ga-slot ${C.organs.includes(n) ? 'organ' : ''}" data-n="${esc(n)}" style="left:${x}%;top:${y}%"></div>`).join('')}
    </div>
    <div class="ga-parts"><div class="sg-h">부품</div><div class="ga-tray">${shuffle(parts).map(n => `<div class="sg-item ga-part" data-n="${esc(n)}">${esc(n)}</div>`).join('')}</div></div></div>`;
  let got = 0;
  el.querySelectorAll('.ga-part').forEach(p => draggable(p, {
    onDrop: under => {
      const s = under?.closest?.('.ga-slot'); if (!s || s.classList.contains('ok')) return false;
      if (s.dataset.n !== p.dataset.n) { api.wrong(); return false; }
      p.style.transform = ''; p.dataset.locked = 1; s.classList.add('ok'); s.append(p);
      api.good(); if (++got >= parts.length) api.success(); return true;
    },
  }));
  return () => { };
}

// 소화 기관 이름 붙이기: 그림(가운데 60%) 속 기관 위치 [x, y](그림 기준 %)와 빈칸 자리(왼쪽 L / 오른쪽 R, 높이 %)
const ORGANS = {
  '입': { at: [50, 28.3], side: 'L', y: 26 }, '간': { at: [36, 56], side: 'L', y: 50 },
  '쓸개': { at: [36, 64.5], side: 'L', y: 63 }, '큰창자': { at: [31, 82], side: 'L', y: 80 },
  '식도': { at: [50.5, 46], side: 'R', y: 38 }, '위': { at: [66, 57], side: 'R', y: 51 },
  '이자': { at: [57, 67.5], side: 'R', y: 64 }, '작은창자': { at: [52, 79], side: 'R', y: 77 }, '항문': { at: [48.5, 97], side: 'R', y: 92 },
};
function gutLabel(el, api, parts) {
  const fx = x => 20 + x * 0.6;                       // 그림 % → 전체 칸 % (그림은 가운데 60%)
  const sx = side => side === 'L' ? 10 : 90, edge = side => side === 'L' ? 19.5 : 80.5;
  const lines = Object.entries(ORGANS).map(([, o]) => {
    const x2 = fx(o.at[0]), y2 = o.at[1];
    return `<line x1="${edge(o.side)}" y1="${o.y}" x2="${x2}" y2="${y2}"/><circle cx="${x2}" cy="${y2}" r="1.1"/>`;
  }).join('');
  el.innerHTML = `<div class="ga gl">
    <div class="gl-fig"><img class="gl-img" src="${artUrl('ui/torso_organs.png')}" alt="" draggable="false">
      <svg class="gl-lines" viewBox="0 0 100 100" preserveAspectRatio="none">${lines}</svg>
      ${Object.entries(ORGANS).map(([n, o]) => `<div class="ga-slot gl-slot" data-n="${esc(n)}" style="left:${sx(o.side)}%;top:${o.y}%"></div>`).join('')}</div>
    <div class="ga-parts"><div class="sg-h">이름표</div><div class="ga-tray">${shuffle(parts).map(n => `<div class="sg-item ga-part" data-n="${esc(n)}">${esc(n)}</div>`).join('')}</div></div></div>`;
  let got = 0;
  el.querySelectorAll('.ga-part').forEach(p => draggable(p, {
    onDrop: under => {
      const s = under?.closest?.('.ga-slot'); if (!s || s.classList.contains('ok')) return false;
      if (s.dataset.n !== p.dataset.n) { api.wrong(); return false; }
      p.style.transform = ''; p.dataset.locked = 1; s.classList.add('ok'); s.append(p);
      api.good(); if (++got >= parts.length) api.success(); return true;
    },
  }));
  return () => { };
}

// 큰창자 비우기 (보이는 미션): 레버를 3번 당기면 찌꺼기가 큰창자를 따라 항문 쪽으로 가요.
// 갈 때마다 찌꺼기 속 물방울 2개가 관 벽을 지나 바깥 모세혈관으로 흡수되고, 찌꺼기는 작고 진해져요(단단해짐).
// 그림은 viewBox 730×340 하나로 그려서 미션 창이 작아도 잘리지 않고 줄어들어요.
// 휴대폰 가로 화면은 창이 넓고 낮아서 그림도 옆으로 길게 (글자가 12px 아래로 작아지지 않게).
const COLON = {
  tube: 'M110 305 L110 115 Q110 75 150 75 L610 75 Q650 75 650 115 L650 195 Q650 235 610 235 L495 235 Q465 235 465 265 L465 285',   // 끝(465,285) = 항문
  vessel: 'M64 312 L64 115 Q64 29 150 29 L610 29 Q696 29 696 115 L696 285',   // 큰창자 중심선에서 바깥으로 46만큼
  gap: 46,
  stops: [0.06, 0.36, 0.72],               // 찌꺼기가 서는 곳 (관 길이 비율): 왼쪽 아래, 위, 오른쪽. 3번째 당기면 항문 밖으로
  color: ['#a8743f', '#8f5f33', '#734a26', '#5a3a1e'],
  scale: [1, 0.9, 0.8, 0.72],
  drops: [[-31, -7], [-25, 9], [27, -9], [32, 7], [-6, -14], [8, 13]],   // 찌꺼기 둘레 물방울 (찌꺼기 기준)
};
export function colon(el, api, C) {
  const L = C.labels, t = (x, y, s, a = 'middle') => `<text class="cl-t" x="${x}" y="${y}" font-size="${s}" data-fs="${s}" text-anchor="${a}">`;
  el.innerHTML = `<div class="cl">
    <svg class="cl-svg" viewBox="0 0 730 340" aria-hidden="true">
      <defs><radialGradient id="cl-drop-g" cx=".36" cy=".32" r=".7"><stop offset="0" stop-color="#f2fbff"/><stop offset=".3" stop-color="#9fe0fa"/><stop offset="1" stop-color="#46ade0"/></radialGradient></defs>
      <path d="${COLON.vessel}" fill="none" stroke="#1a1018" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${COLON.vessel}" fill="none" stroke="#c63a46" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>
      <path class="cl-path" d="${COLON.tube}" fill="none" stroke="#1a1018" stroke-width="66" stroke-linejoin="round"/>
      <path d="${COLON.tube}" fill="none" stroke="#d9837b" stroke-width="58" stroke-linejoin="round"/>
      <path d="${COLON.tube}" fill="none" stroke="#c4675f" stroke-width="58" stroke-dasharray="5 30" stroke-linejoin="round"/>
      <g class="cl-branch" stroke="#a3202e" stroke-width="4.5" stroke-linecap="round"></g>
      <path d="${COLON.tube}" fill="none" stroke="#f6cabf" stroke-width="36" stroke-linejoin="round"/>
      <ellipse cx="465" cy="286" rx="27" ry="8" fill="#6b2f33" stroke="#1a1018" stroke-width="4"/>
      <g class="cl-shine" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round"></g>
      <g class="cl-arrows"></g>
      <g class="cl-drops"></g>
      <g class="cl-waste"><ellipse rx="22" ry="17" stroke="#1a1018" stroke-width="4"/>
        <g class="cl-wshine"><ellipse cx="-8" cy="-7" rx="7" ry="4" transform="rotate(-25 -8 -7)" fill="#fff" opacity=".5"/></g>
        ${COLON.drops.map(([x, y]) => `<circle class="cl-drop" cx="${x}" cy="${y}" r="7.5"/>`).join('')}</g>
      ${t(560, 40, 30)}${esc(L.vessel)}</text>
      ${t(156, 282, 32, 'start')}${esc(L.tube)}</text>
      ${t(60, 335, 25, 'start')}${esc(L.from)}</text>
      ${t(502, 298, 30, 'start')}${esc(L.out)}</text>
      <text class="cl-t cl-msg" x="380" y="146" font-size="34" data-fs="34" text-anchor="middle"><tspan x="380"></tspan><tspan x="380" dy="42"></tspan></text>
    </svg>
    <div class="cl-lever">
      <div class="cl-rail"><svg class="cl-arrow" viewBox="0 0 24 60" aria-hidden="true"><path d="M5 8l7 7 7-7M5 26l7 7 7-7M5 44l7 7 7-7" fill="none" stroke="#9fb0b8" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <div class="cl-handle">당기기</div></div>
      <div class="cl-dots">${'<i></i>'.repeat(3)}<b class="cl-count">0/3</b></div>
    </div></div>`;

  const svg = el.querySelector('.cl-svg'), path = svg.querySelector('.cl-path'), len = path.getTotalLength();
  const waste = svg.querySelector('.cl-waste'), blob = waste.querySelector('ellipse'), layer = svg.querySelector('.cl-drops');
  const msg = svg.querySelectorAll('.cl-msg tspan'), dots = el.querySelectorAll('.cl-dots i');
  const rail = el.querySelector('.cl-rail'), handle = el.querySelector('.cl-handle');

  // 그림이 작게 줄면(세운 휴대폰) 글자만 키워서 화면에서 13px 아래로 내려가지 않게
  const fit = () => {
    const s = Math.min(svg.clientWidth / 730, svg.clientHeight / 340); if (!s) return;
    svg.querySelectorAll('[data-fs]').forEach(n => n.setAttribute('font-size', Math.max(+n.dataset.fs, 13 / s).toFixed(1)));
    const fs = Math.max(34, 13 / s), lh = fs * 1.24, m = svg.querySelector('.cl-msg');
    m.setAttribute('y', (155 - lh / 2 + fs * 0.35).toFixed(1)); msg[1].setAttribute('dy', lh.toFixed(1));
  };
  fit(); addEventListener('resize', fit);

  // 관 위의 점과 방향 (끝을 지나면 같은 방향으로 계속: 항문 밖)
  const at = l => {
    if (l > len) { const [x, y] = at(len), [dx, dy] = dir(len - 1); return [x + dx * (l - len), y + dy * (l - len)]; }
    const p = path.getPointAtLength(Math.max(0, l)); return [p.x, p.y];
  };
  const dir = l => { const a = at(l - 2), b = at(Math.min(len, l + 2)), d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
  const out = (l, g) => { const [x, y] = at(l), [dx, dy] = dir(l); return [x + dy * g, y - dx * g]; };   // 중심선에서 바깥쪽(진행 방향의 왼쪽)으로 g만큼
  const vesselAt = l => out(l, COLON.gap);
  const f1 = n => n.toFixed(1);
  // 모세혈관 가지: 혈관에서 큰창자 벽 속으로 들어가는 가는 선 (혈관이 벽에 붙어 있다는 걸 보여 줘요)
  let br = '';
  for (let l = 40; l < 850; l += 66) { const [a, b] = out(l, 44), [c, d] = out(l, 21); br += `<path d="M${f1(a)} ${f1(b)} L${f1(c)} ${f1(d)}"/>`; }
  svg.querySelector('.cl-branch').innerHTML = br;
  // 광택: 빛이 왼쪽 위에서 온다고 보고 굽은 곳 몇 군데에 하얀 반사광 (관 길이 [시작, 끝, 중심선에서 거리, 굵기, 진하기])
  // 관 앞쪽(왼쪽, 위)은 바깥(+)이 왼쪽 위, 오른쪽으로 내려간 뒤부터는 안쪽(-)이 왼쪽 위
  const line = (a, b, g) => { let d = ''; for (let l = a; l <= b; l += 4) { const [x, y] = out(l, g); d += (d ? ' L' : 'M') + f1(x) + ' ' + f1(y); } return d; };
  // 굽은 곳 꼭짓점에만 짧고 선명하게 (GPT 교차 점검)
  svg.querySelector('.cl-shine').innerHTML = [
    [186, 252, 9, 6, .9], [1030, 1077, -9, 6, .9],                             // 큰창자 왼쪽 위 굽이, 항문 앞 굽이
    [203, 239, 49, 3, .75, '#ffd9df'], [725, 761, 49, 3, .75, '#ffd9df'],      // 모세혈관 두 모서리 (연분홍)
  ].map(([a, b, g, w, o, c]) => `<path d="${line(a, b, g)}" stroke-width="${w}" opacity="${o}"${c ? ` stroke="${c}"` : ''}/>`).join('');
  const wshine = svg.querySelector('.cl-wshine');

  let pos = COLON.stops[0] * len, stage = 0, angle = 0, k = 1;
  const say = i => { msg[0].textContent = C.msgs[i][0]; msg[1].textContent = C.msgs[i][1]; };
  const place = (l, s) => {
    const [x, y] = at(l), [dx, dy] = dir(Math.min(l, len - 1)); angle = Math.atan2(dy, dx); k = s;
    waste.setAttribute('transform', `translate(${x} ${y}) rotate(${angle * 180 / Math.PI}) scale(${s})`);
    wshine.setAttribute('transform', `rotate(${-angle * 180 / Math.PI})`);   // 찌꺼기가 돌아도 반사광은 늘 왼쪽 위
  };
  blob.setAttribute('fill', COLON.color[0]); place(pos, 1); say(0);

  // 간단한 움직임 도우미
  const tweens = new Set();
  const ease = x => x < .5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2;
  const tween = (dur, fn, done) => tweens.add({ t0: performance.now(), dur, fn, done });

  // 물방울 2개: 찌꺼기에서 떨어져 관 벽을 지나 모세혈관으로 → 혈관을 따라 흘러가며 사라짐
  const arrows = svg.querySelector('.cl-arrows');
  const release = n => {
    const ds = [...waste.querySelectorAll('.cl-drop')].slice(0, n), here = pos;
    // 물방울이 지나갈 길(관 안 → 벽 → 혈관)에 잠깐 화살표
    const [ax, ay] = out(here + 25, 6), [bx, by] = out(here + 25, COLON.gap + 1), ux = (bx - ax) / (COLON.gap - 5), uy = (by - ay) / (COLON.gap - 5);   // 끝이 빨간 혈관 한가운데
    const line = `M${f1(ax)} ${f1(ay)} L${f1(bx)} ${f1(by)} M${f1(bx - ux * 13 - uy * 9)} ${f1(by - uy * 13 + ux * 9)} L${f1(bx)} ${f1(by)} L${f1(bx - ux * 13 + uy * 9)} ${f1(by - uy * 13 - ux * 9)}`;
    const ar = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    ar.innerHTML = `<path d="${line}" fill="none" stroke="#1a1018" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${line}" fill="none" stroke="#9fe3ff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
    arrows.append(ar);
    tween(1700, e => ar.setAttribute('opacity', e < .15 ? e / .15 : e > .75 ? (1 - e) / .25 : 1), () => ar.remove());
    ds.forEach((d, i) => {
      const ox = +d.getAttribute('cx') * k, oy = +d.getAttribute('cy') * k, c = Math.cos(angle), s = Math.sin(angle);
      const [wx, wy] = at(here), x0 = wx + ox * c - oy * s, y0 = wy + ox * s + oy * c;
      d.remove(); d.setAttribute('cx', x0); d.setAttribute('cy', y0); layer.append(d);
      const [x1, y1] = vesselAt(here + 14 + i * 22), [dx, dy] = dir(here), x2 = x1 + dx * 70, y2 = y1 + dy * 70;   // 혈관을 따라 곧게
      setTimeout(() => tween(650, e => { d.setAttribute('cx', x0 + (x1 - x0) * e); d.setAttribute('cy', y0 + (y1 - y0) * e); }, () =>
        tween(700, e => { d.setAttribute('cx', x1 + (x2 - x1) * e); d.setAttribute('cy', y1 + (y2 - y1) * e); d.setAttribute('opacity', 1 - e); }, () => d.remove())), i * 160);
    });
  };

  // 당긴 횟수만큼 차례로 움직여요 (빨리 여러 번 당겨도 순서대로)
  let pulls = 0, busy = false, finished = false;
  const next = () => {
    if (busy || stage >= pulls || finished) return;
    busy = true; stage++;
    const from = pos, to = stage < 3 ? COLON.stops[stage] * len : len + 75, s0 = k, s1 = COLON.scale[stage];
    say(stage); release(2);
    blob.setAttribute('fill', COLON.color[stage]);
    tween(stage < 3 ? 1100 : 1500, e => { pos = from + (to - from) * e; place(pos, s0 + (s1 - s0) * e); if (stage === 3) waste.setAttribute('opacity', e < .8 ? 1 : 1 - (e - .8) / .2); }, () => {
      busy = false;
      if (stage === 3) { finished = true; setTimeout(() => api.success(), 300); } else next();
    });
  };

  // 레버: 아래 끝까지 당기면 1번. 놓으면 제자리로 돌아가고, 다시 당길 수 있어요.
  // 톡 누르기만 해도 1번 (끌어야 하는 줄 모르는 학생도 할 수 있게)
  let id = null, sy = 0, y0 = 0, moved = false, armed = true;
  const count = el.querySelector('.cl-count');
  const pull = () => { armed = false; pulls++; dots[pulls - 1].classList.add('on'); count.textContent = pulls + '/3'; api.good(); next(); };
  const max = () => rail.clientHeight - handle.offsetHeight;
  const top = () => parseFloat(handle.style.top) || 0;
  handle.addEventListener('pointerdown', e => {
    if (finished || pulls >= 3) return; e.preventDefault();
    id = e.pointerId; handle.setPointerCapture(id); handle.classList.remove('back'); sy = e.clientY - top(); y0 = e.clientY; moved = false;
  });
  handle.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    if (Math.abs(e.clientY - y0) > 6) moved = true;
    const y = Math.max(0, Math.min(max(), e.clientY - sy)); handle.style.top = y + 'px';
    if (armed && y >= max() - 6 && pulls < 3) pull();
  });
  const up = e => {
    if (e.pointerId !== id) return; id = null; handle.classList.add('back');
    if (!moved && armed && pulls < 3 && e.type === 'pointerup') {   // 톡 눌렀으면 레버가 스스로 끝까지 내려갔다 올라와요
      handle.style.top = max() + 'px'; pull(); setTimeout(() => { handle.style.top = '0px'; armed = true; }, 280); return;
    }
    armed = true; handle.style.top = '0px';
  };
  handle.addEventListener('pointerup', up); handle.addEventListener('pointercancel', up);

  let raf = 0;
  const loop = now => {
    for (const w of [...tweens]) { const x = Math.min(1, (now - w.t0) / w.dur); w.fn(ease(x)); if (x >= 1) { tweens.delete(w); w.done?.(); } }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return () => { cancelAnimationFrame(raf); removeEventListener('resize', fit); };
}
