// 게임 화면 위에 겹치는 버튼과 글자 (HTML)
import { ICON } from './icons.js';
import { openMinimap } from './minimap.js';
import { openSheet } from './panel.js';
import { HATS, COLORS, nickKey, nickKeyOf, checkName } from '../common/colors.js';
import { avatarSVG, hatAvailable } from '../player/avatarSvg.js';
import { P } from '../net/room.js';
import { sfx } from '../common/sfx.js';
import { $, esc } from '../common/util.js';

export class Hud {
  constructor(app) {
    this.app = app;
    $('#btn-use').innerHTML = ICON.use + '<span>사용</span>';
    $('#btn-report').innerHTML = ICON.report + '<span>신고</span>';
    $('#btn-map').innerHTML = ICON.map + '<span>지도</span>';
    $('#btn-hat').innerHTML = ICON.hat + '<span>꾸미기</span>';
    $('#btn-kill').innerHTML = ICON.kill + '<span>킬</span><b class="cd"></b>';
    $('#btn-use').onclick = () => app.useAction();
    $('#btn-report').onclick = () => app.reportAction();
    $('#btn-kill').onclick = () => app.killAction();
    $('#btn-vent').innerHTML = ICON.vent + '<span>통로</span>';
    $('#btn-sab').innerHTML = ICON.sab + '<span>고장내기</span><b class="cd"></b>'   // '인체 고장 내기'는 84px 버튼에 안 들어가서 줄임;
    $('#btn-vent').onclick = () => app.ventAction();
    $('#btn-sab').onclick = () => app.sabAction();
    $('#btn-map').onclick = () => { sfx('click'); app.minimap ? app.minimap.close() : openMinimap(app); };   // 한 번 더 누르면 닫기
    $('#btn-hat').onclick = () => { sfx('click'); this.openHats(); };
    this.setPhase(app.phase);
  }
  setPhase(ph) { document.body.dataset.phase = ph; }
  setTasks(tasks, { fake = false, dead = false, imps = null } = {}) {
    $('.tasks-head').innerHTML = fake
      ? `<span class="imp-head">바이러스</span><div class="imp-goal">들키지 말고 크루원을 쓰러뜨리세요.<br>인체를 고장 내서 몸속 비상사태를 일으키세요.</div><div class="imp-fake">가짜 미션 (하는 척만)</div>`
      : dead ? '미션 <small>유령도 할 수 있어요</small>' + (imps?.length ? `<div class="ghost-imps">바이러스: ${imps.map(n => `<b>${esc(n)}</b>`).join(', ')}<br><small>살아 있는 친구에게는 비밀이에요</small></div>` : '')
      : '미션 <small>나는 크루원</small>';
    $('#task-list').innerHTML = tasks.map(t =>
      `<li class="${t.done ? 'done' : ''}"><b>${esc(t.room)}</b> ${esc(t.title)}${t.n > 1 && !fake ? ` <small>${t.step}/${t.n}</small>` : ''}</li>`).join('');
  }
  setRole(role, dead) {
    document.body.dataset.role = role || '';
    document.body.classList.toggle('ghost', !!dead);
  }
  showProgress(on) { document.querySelector('.pbar').style.visibility = on ? '' : 'hidden'; }
  setProgress(r) { $('#pbar-fill').style.width = Math.round(Math.max(0, Math.min(1, r)) * 100) + '%'; }
  setUse(on) { const b = $('#btn-use'); if (b.disabled === !on) return; b.disabled = !on; b.classList.toggle('ready', on); }
  setReport(on) { const b = $('#btn-report'); if (b.disabled === !on) return; b.disabled = !on; b.classList.toggle('ready', on); }
  setVent(on) { const b = $('#btn-vent'); if (b.disabled === !on) return; b.disabled = !on; b.classList.toggle('ready', on); }
  setSab(cdMs) { // cdMs < 0 이면 진행 중
    const b = $('#btn-sab'), cd = Math.ceil(cdMs / 1000), t = cdMs < 0 ? '' : cd > 0 ? cd : '';
    if (b.querySelector('.cd').textContent !== String(t)) b.querySelector('.cd').textContent = t;
    b.classList.toggle('dim', cdMs < 0 || cd > 0);
  }
  setKill(target, cdMs) {
    const b = $('#btn-kill'), cd = Math.ceil(cdMs / 1000), t = cd > 0 ? String(cd) : '';
    const el = b.querySelector('.cd'); if (el.textContent !== t) el.textContent = t;   // 바뀔 때만 (매 장면마다 고치면 화면 전체 다시 계산)
    const on = !!target && cd <= 0;
    if (b.disabled !== !on) { b.disabled = !on; b.classList.toggle('ready', on); }
  }
  setLobby(n) { $('#lobby-banner').textContent = `${this.app?.meta?.free ? '방장이' : '선생님이'} 시작하기를 기다리는 중 · ${n}명 접속`; }
  setConn(ok) { $('#conn-banner').hidden = ok; }
  toast(text) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = text;
    $('#toasts').appendChild(t); setTimeout(() => t.remove(), 2600);
  }
  // 꾸미기 (대기실에서만): 이름, 색깔, 모자를 바꿔요. 색과 모자는 누르면 바로, 이름은 '바꾸기'를 눌러야 바뀌어요
  openHats() {
    const a = this.app, look = { c: a.myPlayer.c, hat: a.myPlayer.hat || 0 };
    a.sheet = openSheet({
      title: '꾸미기',
      html: `<div class="look-top"><div class="look-prev"></div><div class="look-name">
          <h3 class="look-h">이름 <small>실명은 쓰지 마세요 · 8글자까지</small></h3>
          <div class="look-row"><input class="name-input look-in" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="새 이름"><button class="btn btn-yellow press look-save" type="button">이름 바꾸기</button></div>
          <p class="msg name-msg look-msg" role="status"></p></div></div>
        <h3 class="look-h">색깔 <small>친구와 같은 색이어도 괜찮아요</small></h3>
        <div class="color-grid look-colors">${COLORS.map((col, i) => `<button class="swatch press" data-c="${i}" style="--sw:${col.hex}"><span>${col.name}</span></button>`).join('')}</div>
        <h3 class="look-h">모자</h3><div class="hat-grid look-hats"></div>`,
      onMount: (ov, close) => {
        const inp = ov.querySelector('.look-in'), btn = ov.querySelector('.look-save'), msg = ov.querySelector('.look-msg');
        const say = (t, ok = false) => { msg.textContent = t; msg.classList.toggle('ok', ok); };
        inp.value = a.myPlayer.name || '';
        const draw = () => {
          ov.querySelector('.look-prev').innerHTML = avatarSVG(COLORS[look.c].hex, look.hat, 110);
          ov.querySelectorAll('.look-colors .swatch').forEach(b => b.classList.toggle('sel', +b.dataset.c === look.c));
          ov.querySelector('.look-hats').innerHTML = HATS.filter(h => hatAvailable(h.id)).map(h => `<button class="hat-btn press ${look.hat === h.id ? 'sel' : ''}" data-h="${h.id}">
            ${avatarSVG(COLORS[look.c].hex, h.id, 64)}<span>${h.name}</span></button>`).join('');
        };
        const put = o => { if (a.phase !== 'lobby') return close(); sfx('click'); Object.assign(look, o); a.db.update(P.player(a.code, a.uid), o); draw(); };
        ov.querySelector('.look-colors').onclick = e => { const b = e.target.closest('.swatch'); if (b && +b.dataset.c !== look.c) put({ c: +b.dataset.c }); };
        ov.querySelector('.look-hats').onclick = e => { const b = e.target.closest('.hat-btn'); if (b && +b.dataset.h !== look.hat) put({ hat: +b.dataset.h }); };
        const save = async () => {
          const name = inp.value.trim(), me = a.myPlayer, bad = checkName(name);
          if (bad) return say(bad);
          if (name === me.name) return say('지금 쓰는 이름이에요');
          if (a.phase !== 'lobby') return say('게임이 시작되면 이름을 바꿀 수 없어요');
          btn.disabled = true; say('');
          const k = nickKey(name), old = nickKeyOf(me);
          try {
            const [owner, mine] = await Promise.all([a.db.get(P.nick(a.code, k)), a.db.get(P.nick(a.code, old))]);
            if (owner && owner !== a.uid) throw new Error('taken');
            const upd = { [`players/${a.uid}/name`]: name };
            if (k !== old) { upd[`nicks/${k}`] = a.uid; if (mine === a.uid) upd[`nicks/${old}`] = null; }   // 예전 이름은 다른 친구가 쓸 수 있게 놓아줘요
            await a.db.update(P.room(a.code), upd);
            try { localStorage.setItem('nc_last_name', name); } catch { }
            sfx('click'); say(`이름을 '${name}'(으)로 바꿨어요`, true);
          } catch (e) {
            say(e.message === 'taken' ? '이미 다른 친구가 쓰는 이름이에요' : '이름을 바꾸지 못했어요. 다시 눌러 주세요');
          }
          btn.disabled = false;
        };
        btn.onclick = save;
        inp.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing && !btn.disabled) save(); };
        inp.oninput = () => say('');
        draw();
      },
      onClose: () => { a.sheet = null; },   // 창이 열려 있는 동안만 캐릭터가 멈춰요 (app.isFrozen)
    });
  }
}
