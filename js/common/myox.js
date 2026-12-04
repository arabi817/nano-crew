// 선생님이 직접 만든 OX 문제 (2026-12-04 선생님 결정: 서버가 아니라 이 컴퓨터 브라우저에만 저장)
// - 채점은 교사 컴퓨터(Judge)에서만 해요. 학생 화면에는 문제 글만 가고, 정답은 OX 시간이 끝난 뒤에 가요.
// - 문제 번호(i): 기본 문제(data/ox.js)는 0, 1, 2… 숫자, 내 문제는 'u…'로 시작하는 글자.
// - 컴퓨터나 브라우저를 바꾸거나 사용 기록을 지우면 사라져요. (문제 넣는 창에 경고가 있어요)
import { OX } from '../../data/ox.js';

const KEY = 'nc_myox';
export const MYOX_MAX = 60;   // 문제 수
export const MYOX_LEN = 80;   // 문제 글자 수

const ok = q => q && typeof q.id === 'string' && q.id[0] === 'u' && typeof q.q === 'string' && (q.a === 'O' || q.a === 'X');

// { list: [{ id, q, a }], only: 내 문제만 낼지 }
export function loadMyOX() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { list: Array.isArray(d.list) ? d.list.filter(ok).slice(0, MYOX_MAX) : [], only: d.only === true };
  } catch { return { list: [], only: false }; }
}
export function saveMyOX(d) {
  try { localStorage.setItem(KEY, JSON.stringify({ list: d.list, only: !!d.only })); return true; } catch { return false; }
}
export function newMyOXId() {
  return 'u' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
}

// 회의 문제 번호로 정답 찾기 (교사 컴퓨터와, 같은 컴퓨터에서 도는 시험용 봇만 불러요)
export function oxAnswer(i) {
  return typeof i === 'number' ? OX[i]?.a : loadMyOX().list.find(q => q.id === i)?.a;
}
