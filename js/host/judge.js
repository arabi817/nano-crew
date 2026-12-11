// 교사 노트북의 '심판'. 게임 규칙 판정은 모두 여기서 해요.
// 역할·미션 배정, 킬 거리 확인, 신고·긴급 회의, OX 채점, 투표 집계, 승리 판정.
// 상태는 모두 Firebase에 있어서, 교사 화면을 새로고침해도 이어서 판정해요.
import { P, isBot } from '../net/room.js';
import { decodePos } from '../net/posSync.js';
import { TABLE, SAB_SPOTS, useMap } from '../map/map.js';
import { OX } from '../../data/ox.js';
import { loadMyOX, oxAnswer } from '../common/myox.js';
import { assignTasks, stepCount } from '../missions/index.js';
import { CONTENT } from '../../data/content.js';
import { settingsOf, KILL_RANGE, REPORT_RANGE, EMERGENCY_RANGE, REVEAL_MS, ALARM_MS, RESULT_MS, FIRST_SPEAK_MS, PICK_SPEAK_MS } from '../common/rules.js';
import { shuffle } from '../common/util.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class Judge {
  constructor(db, code, onChange) {
    Object.assign(this, { db, code, onChange });
    this.meta = null; this.players = {}; this.priv = {}; this.game = {}; this.done = {};
    this.zones = {}; this.cur = { id: null, ans: {}, right: {}, vote: {}, chat: {} };
    this.unsubs = []; this.meetUnsubs = []; this.stepKey = ''; this.pausedAt = 0;
  }
  get R() { return P.room(this.code); }
  get s() { return settingsOf(this.meta); }

  start() {
    const { db, code } = this, ch = () => this.onChange?.();
    this.unsubs.push(
      db.onValue(P.meta(code), m => { this.meta = m; useMap(settingsOf(m).map); ch(); }),
      db.onValue(P.players(code), v => { this.players = v || {}; ch(); }),
      db.onValue(P.priv(code), v => { this.priv = v || {}; ch(); }),
      db.onValue(P.game(code), v => { this.game = v || {}; this.watchMeeting(); this.publishProgress(); ch(); }),
      db.onValue(P.done(code), v => { this.done = v || {}; this.publishProgress(); this.checkWin(); ch(); }),
      db.onChildren(P.pos(code), {
        added: (z, v) => { this.zones[z] = v || {}; }, changed: (z, v) => { this.zones[z] = v || {}; },
        removed: z => { delete this.zones[z]; },
      }),
      db.onChildren(P.req(code), { added: (u, r) => this.onReq(u, r), changed: (u, r) => this.onReq(u, r) }),
      db.onValue(`${P.room(code)}/sabHold`, v => { this.sabHold = v || {}; this.checkO2(); }),
    );
    this.timer = setInterval(() => this.tick(), 250);
  }
  stop() { this.unsubs.forEach(u => u()); this.meetUnsubs.forEach(u => u()); clearInterval(this.timer); }

  // ── 상태 도우미 ──
  posOf(id) { for (const z in this.zones) { const v = this.zones[z]?.[id]; if (v) return decodePos(v); } return null; }
  alive(id) { return !this.game.dead?.[id]; }
  roleOf(id) { return this.priv[id]?.role; }
  ids() { return Object.keys(this.priv); }
  aliveVoters() { return this.ids().filter(id => this.alive(id) && this.players[id]); }
  progress() {
    let d = 0, t = 0;
    for (const id of this.ids()) {
      const p = this.priv[id]; if (p.role !== 'crew') continue;
      for (const task of p.tasks || []) { t++; if ((this.done[id]?.[task] || 0) >= stepCount(task)) d++; }
    }
    return { d, t };
  }
  impLeft() { return this.ids().filter(id => this.roleOf(id) === 'imp' && this.alive(id)).length; }

  // ── 게임 시작 ──
  async startGame() {
    const ids = Object.keys(this.players);
    if (ids.length < 3) throw new Error('3명 이상이 있어야 시작할 수 있어요');
    const s = this.s;
    const nImp = Math.max(1, Math.min(s.imps, Math.floor((ids.length - 1) / 2)));
    const imps = shuffle(ids).slice(0, nImp);
    const now = this.db.now();
    const priv = {};
    for (const id of ids) {
      const isImp = imps.includes(id);
      priv[id] = { role: isImp ? 'imp' : 'crew', tasks: assignTasks({ unit: s.unit, exclude: s.exclude || [], map: s.map }) };
      if (isImp) { priv[id].mates = imps.filter(x => x !== id); priv[id].killReadyAt = now + REVEAL_MS + s.killCd * 1000; }
    }
    const crewTasks = ids.filter(id => !imps.includes(id)).reduce((n, id) => n + priv[id].tasks.length, 0);
    // 회의 진행 기록을 비워요 (지난 판을 회의 도중에 끝냈으면 '1:ox'가 남아 새 판 첫 회의가 멈출 수 있어요)
    this.stepKey = ''; this.allVotedAt = 0;
    await this.db.update(this.R, {
      private: priv, done: null, meet: null, req: null, vis: null, sabHold: null,
      game: { round: 0, impCount: nImp, revealUntil: now + REVEAL_MS, progress: { d: 0, t: crewTasks }, members: Object.fromEntries(ids.map(id => [id, true])) },
      'meta/state': 'playing', 'meta/startedAt': now, 'meta/paused': false, 'meta/settings': s,
    });
  }

  async resetToLobby() {
    await this.db.update(this.R, { private: null, game: null, done: null, meet: null, req: null, vis: null, sabHold: null, 'meta/state': 'lobby', 'meta/paused': false });
  }

  // ── 학생 요청 처리 ──
  onReq(uid, r) {
    this.db.remove(P.reqOf(this.code, uid));
    if (r?.t === 'hand') return this.toggleHand(uid);   // 회의 중 손들기 (손들기 방식일 때만)
    if (!r || this.meta?.state !== 'playing' || this.meta.paused || this.game.meeting) return;
    if (!this.priv[uid]) return;
    if (this.db.now() < (this.game.revealUntil || 0)) return;
    if (r.t === 'sab') return this.trySabotage(uid, r.target); // 유령 바이러스도 사보타주 가능
    if (!this.alive(uid)) return;
    if (r.t === 'fix') this.tryFix(uid, r.target);
    else if (r.t === 'kill') this.tryKill(uid, r.target);
    else if (r.t === 'report') this.tryReport(uid, r.target);
    else if (r.t === 'emergency') this.tryEmergency(uid);
  }
  tryKill(uid, target) {
    const me = this.priv[uid], tg = this.priv[target];
    if (me?.role !== 'imp' || !tg || tg.role === 'imp' || !this.alive(target)) return;
    const now = this.db.now();
    if (now < (me.killReadyAt || 0) - 600) return;
    const a = this.posOf(uid), b = this.posOf(target);
    if (!a || !b || dist(a, b) > KILL_RANGE * 1.6) return;
    // 바로 반영해서 같은 순간 겹친 요청을 막음
    (this.game.dead ||= {})[target] = true;
    me.killReadyAt = now + this.s.killCd * 1000;
    this.db.update(this.R, {
      [`game/dead/${target}`]: true,
      [`game/bodies/${target}`]: `${Math.round(b.x)},${Math.round(b.y)}`,
      [`private/${uid}/killReadyAt`]: me.killReadyAt,
      ...this.ghostImps(target),
    });
    this.checkWin();
  }
  tryReport(uid, body) {
    const bp = decodePos(this.game.bodies?.[body]), a = this.posOf(uid);
    if (!bp || !a || dist(a, bp) > REPORT_RANGE * 1.6) return;
    this.startMeeting(uid, body);
  }
  tryEmergency(uid) {
    if (this.game.emerg?.[uid] || this.bigSab()) return; // 큰 사보타주 중에는 긴급 버튼 못 씀
    const a = this.posOf(uid);
    if (!a || dist(a, TABLE) > EMERGENCY_RANGE * 1.4) return;
    (this.game.emerg ||= {})[uid] = true;
    this.db.set(`${this.R}/game/emerg/${uid}`, true);
    this.startMeeting(uid, '');
  }

  // ── 사보타주 ──
  bigSab() { const k = this.game.sab?.kind; return k === 'o2' || k === 'kidney'; }
  trySabotage(uid, what) {
    if (this.roleOf(uid) !== 'imp' || this.game.sab) return;
    const now = this.db.now();
    if (now < (this.game.sabReadyAt || 0)) return;
    const [kind, room] = String(what || '').split(':');
    const S = CONTENT.sabotage[kind]; if (!S || kind === 'cooldown') return;
    if (kind === 'clot' && !room) return;
    const sab = { kind, endsAt: S.sec ? now + S.sec * 1000 : 0, at: now };   // 시야 차단·신경 신호 끊김은 시간 제한 없음(0)
    if (room) sab.room = room;
    this.game.sab = sab;
    this.db.update(this.R, { 'game/sab': sab, sabHold: null });
  }
  endSab() {
    this.game.sab = null;
    this.db.update(this.R, { 'game/sab': null, 'game/sabReadyAt': this.db.now() + CONTENT.sabotage.cooldown * 1000, sabHold: null });
  }
  near(uid, spotId, k = 1.7) { const a = this.posOf(uid), s = SAB_SPOTS[spotId]; return a && s && dist(a, s) < 140 * k; }
  tryFix(uid, kind) {
    if (this.game.sab?.kind !== kind || !['kidney', 'lights', 'comms'].includes(kind)) return;
    if (!Object.entries(SAB_SPOTS).some(([id, s]) => s.kind === kind && this.near(uid, id))) return;
    this.endSab();
  }
  // 산소 부족: 허파실·심장실 버튼을 서로 다른 두 사람이 동시에 누르고 있으면 해결
  checkO2() {
    if (this.game.sab?.kind !== 'o2' || this.game.meeting) return;
    const h = this.sabHold || {}, by = { lung: null, heart: null };
    for (const [uid, side] of Object.entries(h)) {
      if (!this.priv[uid] || !this.alive(uid)) continue;
      const spot = side === 'lung' ? 'o2Lung' : 'o2Heart';
      if (this.near(uid, spot)) by[side] = uid;
    }
    if (by.lung && by.heart && by.lung !== by.heart) this.endSab();
  }

  // ── 회의 ──
  pickQuestion() {
    const s = this.s, used = this.game.oxUsed || {};
    const rand = l => l[Math.floor(Math.random() * l.length)];
    // 선생님이 이 컴퓨터에 만든 문제를 먼저 내요. '내 문제만'이면 다 낸 뒤에도 내 문제에서 다시 골라요.
    const mine = loadMyOX(), my = mine.list.map(q => ({ ...q, i: q.id }));
    const myFresh = my.filter(q => !used[q.i]);
    if (myFresh.length) return rand(myFresh);
    if (mine.only && my.length) return rand(my);
    let pool = OX.map((q, i) => ({ ...q, i })).filter(q => s.unit === 'all' || q.unit === s.unit);
    if (!pool.length) pool = OX.map((q, i) => ({ ...q, i }));
    const fresh = pool.filter(q => !used[q.i]);
    const list = fresh.length ? fresh : pool;
    return list[Math.floor(Math.random() * list.length)];
  }
  startMeeting(caller, body) {
    if (this.game.meeting || this.meta?.state !== 'playing') return;
    const now = this.db.now(), s = this.s, id = (this.game.round || 0) + 1, q = this.pickQuestion();
    const meeting = { id, phase: 'ox', caller, body: body || '', startAt: now + ALARM_MS, endsAt: now + ALARM_MS + s.oxSec * 1000, q: { i: q.i, text: q.q } };
    this.game.meeting = meeting;
    const upd = { 'game/meeting': meeting, 'game/round': id, 'game/bodies': null, [`game/oxUsed/${q.i}`]: true,
      'game/sab': null, 'game/sabReadyAt': now + ALARM_MS + CONTENT.sabotage.cooldown * 1000, sabHold: null };
    this.game.sab = null;
    if (s.progress === 'meeting') upd['game/progress'] = this.progress();
    this.db.update(this.R, upd);
  }
  watchMeeting() {
    const id = this.game.meeting?.id || null;
    if (id === this.cur.id) return;
    this.meetUnsubs.forEach(u => u()); this.meetUnsubs = [];
    this.cur = { id, ans: {}, right: {}, vote: {}, chat: {} };
    if (!id) return;
    const base = P.meet(this.code, id), ch = () => this.onChange?.();
    for (const k of ['ans', 'right', 'vote', 'chat']) {
      this.meetUnsubs.push(this.db.onValue(`${base}/${k}`, v => { this.cur[k] = v || {}; ch(); }));
    }
  }
  tick() {
    const sab = this.game.sab;
    if (sab && !this.game.meeting && !this.meta?.paused && this.meta?.state === 'playing' && !this.game.winner && sab.endsAt && this.db.now() >= sab.endsAt) {
      if (sab.kind === 'clot') this.endSab();
      else this.endGame({ team: 'imp', reason: CONTENT.sabotage[sab.kind].fail });
    }
    const m = this.game.meeting;
    if (!m || this.meta?.paused || this.meta?.state !== 'playing') return;
    const now = this.db.now();
    if (m.phase === 'vote' && now < m.endsAt) {
      const voters = this.aliveVoters().filter(id => this.cur.right[id]);
      // 모두 투표해도 3초는 기다려요 (그 사이 투표를 바꿀 수 있게)
      if (voters.every(id => this.cur.vote[id])) { this.allVotedAt ||= now; if (now - this.allVotedAt >= 3000) return this.step(m, 'vote'); }
      else this.allVotedAt = 0;
      return;
    }
    if (now >= m.endsAt) this.step(m, m.phase);
  }
  step(m, phase) {
    const key = `${m.id}:${phase}`;
    if (this.stepKey === key) return; this.stepKey = key;
    const now = this.db.now(), s = this.s, base = `meet/${m.id}`;
    this.allVotedAt = 0;
    if (phase === 'ox') {
      const ans = oxAnswer(m.q.i), right = {};
      for (const id of this.aliveVoters()) right[id] = this.cur.ans[id] === ans;
      this.db.update(this.R, {
        [`${base}/right`]: right,
        'game/meeting/phase': 'discuss', 'game/meeting/qa': ans || '', 'game/meeting/endsAt': now + s.discussSec * 1000,
        // 신고한 사람·긴급 회의를 연 사람이 먼저 말해요 (선생님이 연 회의는 바로 자유 토론)
        'game/meeting/speaker': m.caller && m.caller !== 'teacher' && this.alive(m.caller) ? { u: m.caller, until: now + FIRST_SPEAK_MS, first: true } : null,
      });
    } else if (phase === 'discuss') {
      this.db.update(this.R, { 'game/meeting/phase': 'vote', 'game/meeting/endsAt': now + s.voteSec * 1000 });
    } else if (phase === 'vote') {
      const counts = {};
      for (const [id, v] of Object.entries(this.cur.vote)) {
        if (!this.alive(id) || !this.cur.right[id]) continue;
        if (v !== 'skip' && (!this.priv[v] || !this.alive(v))) continue;
        counts[v] = (counts[v] || 0) + 1;
      }
      let max = 0, top = [];
      for (const [k, c] of Object.entries(counts)) { if (c > max) { max = c; top = [k]; } else if (c === max) top.push(k); }
      const ejected = top.length === 1 && top[0] !== 'skip' && max > 0 ? top[0] : '';
      const result = { counts, ejected, tie: top.length > 1 };
      const upd = { 'game/meeting/phase': 'result', 'game/meeting/endsAt': now + RESULT_MS };
      if (ejected) {
        (this.game.dead ||= {})[ejected] = true;
        upd[`game/dead/${ejected}`] = true; upd[`game/ejected/${ejected}`] = true;
        Object.assign(upd, this.ghostImps(ejected));
        if (s.revealOnEject) { result.wasImp = this.roleOf(ejected) === 'imp'; result.impLeft = this.impLeft(); }
      }
      upd['game/meeting/result'] = result;
      this.db.update(this.R, upd);
    } else if (phase === 'result') {
      if (this.checkWin()) return;
      const upd = { 'game/meeting': null };
      for (const id of this.ids()) if (this.roleOf(id) === 'imp') upd[`private/${id}/killReadyAt`] = now + s.killCd * 1000;
      this.game.meeting = null;
      this.db.update(this.R, upd);
    }
  }

  // ── 진행 바 ──
  publishProgress() {
    if (this.meta?.state !== 'playing' || this.s.progress !== 'always') return;
    const p = this.progress(), g = this.game.progress;
    if (!g || g.d !== p.d || g.t !== p.t) { this.game.progress = p; this.db.update(this.R, { 'game/progress': p }); }
  }

  // ── 승리 판정 ──
  checkWin() {
    if (this.meta?.state !== 'playing' || this.game.winner) return false;
    const ids = this.ids(); if (!ids.length) return false;
    const imp = ids.filter(id => this.roleOf(id) === 'imp' && this.alive(id)).length;
    const crew = ids.filter(id => this.roleOf(id) === 'crew' && this.alive(id)).length;
    const p = this.progress();
    let w = null;
    if (imp === 0) w = { team: 'crew', reason: '바이러스를 모두 찾아냈어요' };
    else if (crew <= imp) w = { team: 'imp', reason: '남은 크루원 수가 바이러스 수와 같아졌어요' };
    else if (p.t > 0 && p.d >= p.t) w = { team: 'crew', reason: '미션을 모두 끝냈어요' };
    if (!w) return false;
    this.endGame(w);
    return true;
  }
  endGame(w) {
    const reveal = {};
    for (const id of this.ids()) reveal[id] = this.roleOf(id);
    this.game.winner = w; this.game.sab = null;
    this.db.update(this.R, {
      'game/winner': { ...w, at: this.db.now() }, 'game/reveal': reveal, 'game/meeting': null,
      'game/sab': null, sabHold: null,   // 몸속 비상사태 도중에 끝나도 학생 화면에 경보가 남지 않게
      'game/progress': this.progress(), 'meta/state': 'ended',
    });
  }

  // ── 교사 버튼 ──
  forceMeeting() { this.startMeeting('teacher', ''); }
  // 수업 종이 쳤을 때: 승부 없이 여기서 끝내고 모두에게 정체 공개 (회의 중이어도 됨)
  stopAndReveal() {
    if (this.meta?.state !== 'playing' || this.game.winner) return;
    this.game.meeting = null; this.meta.state = 'ended';   // 서버 응답 전에 회의 진행(tick)이 다시 쓰지 않게
    this.endGame({ team: 'none', reason: '선생님이 여기서 판을 끝냈어요' });
  }

  // ── 발언 순서 ──
  // 기본: 토론이 시작되면 처음 FIRST_SPEAK_MS 동안 신고한 사람(긴급 회의를 연 사람)이 먼저 말해요.
  // 손들기 방식(선생님이 켬): 학생이 손을 들고, 선생님이 TV에서 이름을 누르면 PICK_SPEAK_MS 동안 그 학생 차례.
  toggleHand(uid) {
    const m = this.game.meeting;
    if (!m || m.phase !== 'discuss' || !this.game.handMode || !this.priv[uid] || !this.alive(uid)) return;
    const on = !m.hands?.[uid];
    (m.hands ||= {})[uid] = on ? this.db.now() : null;
    this.db.set(`${this.R}/game/meeting/hands/${uid}`, on ? this.db.now() : null);
  }
  setHandMode(on) { this.db.set(`${this.R}/game/handMode`, !!on); }
  // 대기실 숫자 설정: 바이러스 수 1~10(시작할 때 참가자 절반 미만으로 자동 조절), 킬 쿨타임 10~60초, OX 5~30초, 토론·투표 15~180초
  setSetting(k, v) {
    const R = { imps: [1, 10], killCd: [10, 60], oxSec: [5, 30], discussSec: [15, 180], voteSec: [15, 180] }[k]; if (!R) return;
    this.db.set(`${this.R}/meta/settings/${k}`, Math.max(R[0], Math.min(R[1], Math.round(v))));
  }
  setVision(v) { if (['wide', 'normal', 'narrow'].includes(v)) this.db.set(`${this.R}/meta/settings/vision`, v); }
  // 회의 채팅 방식 (대기실에서 고름. 게임 중에 바꿔도 다음 화면부터 적용)
  // 맵은 대기실에서만 바꿀 수 있어요 (게임 중에 바꾸면 모두의 위치가 어긋나요)
  setMap(id) { if (this.meta?.state === 'lobby' && ['small', 'big'].includes(id)) this.db.set(`${this.R}/meta/settings/map`, id); }
  // 유령이 바이러스 보기: 게임 중에 켜면 이미 쓰러진 크루원에게도 바로 보내고, 끄면 거둬들여요
  setGhostSee(on) {
    on = !!on; const upd = { 'meta/settings/ghostSee': on };
    if (this.meta?.state === 'playing') for (const id of this.ids()) if (!this.alive(id) && this.roleOf(id) === 'crew') upd[`private/${id}/imps`] = on ? this.impIds() : null;
    this.db.update(this.R, upd);
  }
  // 쓰러진 크루원에게 줄 바이러스 명단 (private/{uid}는 본인과 선생님만 읽을 수 있어요)
  ghostImps(id) { return this.s.ghostSee && this.roleOf(id) === 'crew' ? { [`private/${id}/imps`]: this.impIds() } : {}; }
  impIds() { return this.ids().filter(id => this.roleOf(id) === 'imp'); }
  setMeetMap(on) { this.db.set(`${this.R}/meta/settings/meetMap`, !!on); }   // 회의 때 지도 (언제든 바꿀 수 있어요)
  setChatMode(mode) { this.db.set(`${this.R}/meta/settings/chat`, mode === 'free' ? 'free' : 'template'); }
  giveFloor(uid) {
    const m = this.game.meeting; if (!m || (m.phase !== 'discuss' && m.phase !== 'vote')) return;
    this.db.update(this.R, {
      'game/meeting/speaker': { u: uid, until: this.db.now() + PICK_SPEAK_MS },
      [`game/meeting/hands/${uid}`]: null,
    });
  }
  endFloor() { if (this.game.meeting) this.db.set(`${this.R}/game/meeting/speaker`, null); }
  // 토론 끝내기: 토론 시간이 남아도 바로 투표로 넘어가요
  endTalk() {
    const m = this.game.meeting;
    if (m?.phase === 'discuss' && !this.meta?.paused && this.meta?.state === 'playing') this.step(m, 'discuss');
  }
  extendTalk(sec = 30) {
    const m = this.game.meeting; if (!m || (m.phase !== 'discuss' && m.phase !== 'vote')) return;
    this.db.set(`${this.R}/game/meeting/endsAt`, m.endsAt + sec * 1000);
  }
  togglePause() {
    const now = this.db.now();
    if (!this.meta?.paused) { this.pausedAt = now; this.db.update(this.R, { 'meta/paused': true, 'meta/pausedAt': now }); return; }
    const gap = now - (this.meta.pausedAt || now), upd = { 'meta/paused': false };
    if (this.game.sab?.endsAt) upd['game/sab/endsAt'] = this.game.sab.endsAt + gap;
    if (this.game.meeting?.speaker) upd['game/meeting/speaker/until'] = this.game.meeting.speaker.until + gap;
    if (this.game.meeting) { upd['game/meeting/endsAt'] = this.game.meeting.endsAt + gap; if (this.game.meeting.startAt) upd['game/meeting/startAt'] = this.game.meeting.startAt + gap; }
    for (const id of this.ids()) if (this.roleOf(id) === 'imp' && this.priv[id].killReadyAt) upd[`private/${id}/killReadyAt`] = this.priv[id].killReadyAt + gap;
    this.db.update(this.R, upd);
  }
  // 게임 중 내보낸 학생은 '나간 사람'으로 처리 (승리 계산에서 빠짐)
  onKicked(id) {
    if (this.meta?.state !== 'playing' || !this.priv[id]) return;
    (this.game.dead ||= {})[id] = true;
    this.db.update(this.R, { [`game/dead/${id}`]: true });
    this.checkWin();
  }
  realCount() { return Object.keys(this.players).filter(id => !isBot(id)).length; }
}
