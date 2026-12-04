// 위치 보내기(움직일 때만, 초당 6회)와 받기(보간해서 부드럽게).
// 위치는 rooms/{코드}/pos/{구역}/{uid} 에 저장해요. 구역이 바뀌면 옛 칸을 지우고 새 칸에 써요.
import { zoneAt, nearZones } from '../map/map.js';

export function encodePos(x, y, face) { return `${Math.round(x)},${Math.round(y)},${face < 0 ? 0 : 1}`; }
export function decodePos(s) {
  if (typeof s !== 'string') return null;
  const [x, y, f] = s.split(',').map(Number);
  if (!isFinite(x) || !isFinite(y)) return null;
  return { x, y, face: f ? 1 : -1 };
}

export class PosSender {
  // root: rooms/{코드}/pos,  opts.removeOnDisconnect: 창을 닫으면 위치 지우기(봇용)
  constructor(db, root, uid, hz, opts = {}) {
    Object.assign(this, { db, root, uid, iv: 1000 / hz, last: -1e9, lastSent: '', wasMoving: false, zone: null, opts });
  }
  tick(now, x, y, face, moving, force = false) {
    const due = force || (moving && now - this.last >= this.iv) || (!moving && this.wasMoving);
    this.wasMoving = moving;
    if (!due) return;
    const enc = encodePos(x, y, face), zone = zoneAt(x, y);
    if (enc === this.lastSent && zone === this.zone && !force) return;
    const path = `${this.root}/${zone}/${this.uid}`;
    if (zone !== this.zone && this.zone) {
      const upd = { [`${this.zone}/${this.uid}`]: null, [`${zone}/${this.uid}`]: enc };
      this.db.update(this.root, upd);
      if (this.opts.removeOnDisconnect) this.db.onDisconnectCancel(`${this.root}/${this.zone}/${this.uid}`);
    } else this.db.set(path, enc);
    if (zone !== this.zone && this.opts.removeOnDisconnect) this.db.onDisconnectRemove(path);
    this.opts.onSend?.(zone, enc);
    this.zone = zone; this.lastSent = enc; this.last = now;
  }
  // 처음 시작할 때 다른 구역에 남은 내 옛 위치를 정리
  async adoptOld() {
    const all = (await this.db.get(this.root)) || {};
    const upd = {};
    for (const z of Object.keys(all)) if (all[z]?.[this.uid] != null && z !== this.zone) upd[`${z}/${this.uid}`] = null;
    if (Object.keys(upd).length) await this.db.update(this.root, upd);
  }
}

// 내 위치(구역)가 바뀔 때마다 '가까운 구역'만 골라서 듣기
// 멀어진 구역은 LINGER_MS 동안 더 들어요: 문턱에서 왔다 갔다 하면 바로 끊었다 다시 듣느라
// (서버에서 다시 받아 올 때까지) 옆 친구가 깜빡 사라졌다 순간이동해서 나타났어요.
const LINGER_MS = 2000;
export class ZoneListener {
  constructor(db, root, { onPos, onGone }) {
    Object.assign(this, { db, root, onPos, onGone, subs: new Map(), drop: new Map(), where: new Map(), zone: null, extra: [] });
  }
  // CCTV를 보는 동안만: 카메라가 비추는 구역도 받아요
  setExtra(zones) { this.extra = zones || []; const z = this.zone; this.zone = null; this.setZone(z); }
  setZone(zone) {
    if (zone === this.zone) return;
    this.zone = zone;
    const want = new Set(nearZones(zone)); for (const z of this.extra) want.add(z);
    for (const z of this.subs.keys()) {
      const t = this.drop.get(z);
      if (want.has(z)) { if (t) { clearTimeout(t); this.drop.delete(z); } }   // 다시 가까워짐: 그대로 계속 들어요
      else if (!t) this.drop.set(z, setTimeout(() => this.unsub(z), LINGER_MS));
    }
    for (const z of want) if (!this.subs.has(z)) {
      this.subs.set(z, this.db.onChildren(`${this.root}/${z}`, {
        added: (uid, v) => { this.where.set(uid, z); this.onPos(uid, v); },
        changed: (uid, v) => { this.where.set(uid, z); this.onPos(uid, v); },
        removed: uid => { if (this.where.get(uid) === z) { this.where.delete(uid); this.onGone(uid); } },
      }));
    }
  }
  unsub(z) {
    this.drop.delete(z);
    const off = this.subs.get(z); if (!off) return;
    off(); this.subs.delete(z);
    for (const [uid, wz] of this.where) if (wz === z) { this.where.delete(uid); this.onGone(uid); }
  }
  stop() {
    for (const t of this.drop.values()) clearTimeout(t); this.drop.clear();
    for (const off of this.subs.values()) off(); this.subs.clear();
  }
}

// 구역 어디에 있든 이 사람의 위치를 찾기 (다시 들어오기·내보내기용)
export async function findPos(db, root, uid) {
  const all = (await db.get(root)) || {};
  for (const [z, kids] of Object.entries(all)) if (kids?.[uid] != null) return { zone: z, enc: kids[uid] };
  return null;
}

// 학교 와이파이처럼 도착 간격이 들쭉날쭉하면 기다리는 시간(delay)을 늘려요 (MAX_DELAY까지).
// 한꺼번에 몰려 온 위치는 간격을 벌려서, 멈췄다가 휙 따라잡는 '끊김'을 줄여요.
// 숫자는 흉내 시험으로 골랐어요 (보통 학교 와이파이: 멈칫 5.7→3.6%, 튐 7.4→0.2%, 대신 0.09초쯤 더 늦게 보임)
const MAX_DELAY = 340, JIT_K = 2, SPREAD = 0.7;
export class RemoteMotion {
  constructor(delay, iv) {
    Object.assign(this, { base: delay, delay, iv, buf: [], x: 0, y: 0, face: 1, has: false, moving: false, lastArr: 0, jit: 0 });
  }
  push(p, t) {
    if (!p) return;
    const last = this.buf[this.buf.length - 1];
    if (!this.has || !last || Math.hypot(p.x - last.x, p.y - last.y) > 500) {
      this.buf = [{ t, ...p }]; this.x = p.x; this.y = p.y; this.face = p.face; this.has = true; this.lastArr = t; return;
    }
    if (p.x === last.x && p.y === last.y && p.face === last.face) return; // 구역 옮김으로 생긴 같은 값
    // 도착 간격이 원래 간격(iv)에서 얼마나 벗어나는지(지터)를 천천히 재요
    const gap = t - this.lastArr; this.lastArr = t;
    if (gap < this.iv * 3) this.jit += (Math.abs(gap - this.iv) - this.jit) * 0.1;
    // 오래 서 있다가 움직이기 시작하면, 출발 시각을 지금 바로 전으로 당겨 둠
    if (t - last.t > this.iv * 2.5) this.buf.push({ ...last, t: t - this.iv });
    // 몰려 온 위치는 최소 0.7칸 간격으로 (안 그러면 한 장면에 여러 칸을 건너뛰어 튀어 보여요)
    // (위치는 평균 1칸마다 오니까, 밀린 만큼은 다음 위치들이 올 때 0.3칸씩 저절로 줄어요. 상한을 두면 시각이 겹쳐 오히려 튀어요)
    const tt = Math.max(t, this.buf[this.buf.length - 1].t + this.iv * SPREAD);
    this.buf.push({ t: tt, ...p });
    if (this.buf.length > 24) this.buf.shift();
  }
  sample(now) {
    const b = this.buf; if (!b.length) return;
    const want = Math.min(MAX_DELAY, Math.max(this.base, this.iv + 40 + this.jit * JIT_K));
    this.delay += (want - this.delay) * 0.02;   // 갑자기 바꾸면 빨라졌다 느려졌다 해서 조금씩
    const rt = now - this.delay;
    const px = this.x, py = this.y;
    if (rt <= b[0].t) { this.x = b[0].x; this.y = b[0].y; }
    else if (rt >= b[b.length - 1].t) { const l = b[b.length - 1]; this.x = l.x; this.y = l.y; this.face = l.face; }
    else {
      let i = 0; while (i < b.length - 2 && b[i + 1].t <= rt) i++;
      const a = b[i], c = b[i + 1], k = (rt - a.t) / Math.max(1, c.t - a.t);
      this.x = a.x + (c.x - a.x) * k; this.y = a.y + (c.y - a.y) * k; this.face = c.face;
      if (i > 0) b.splice(0, i);
    }
    this.moving = Math.hypot(this.x - px, this.y - py) > 0.3;
  }
}
