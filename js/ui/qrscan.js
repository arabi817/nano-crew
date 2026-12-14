// 학생 첫 화면 'QR 찍어서 들어가기': 웹페이지 안에서 카메라를 켜고 선생님 TV의 QR을 읽어요.
// 같은 브라우저에서 찍으니, 창이 꺼졌던 학생도 같은 사람(같은 익명 계정)으로 원래 자리에 돌아와요.
// (휴대폰 카메라 앱으로 찍으면 다른 브라우저가 열려서 새 사람이 될 수 있어요)
// 읽는 방법: 브라우저에 BarcodeDetector가 있으면 그걸 쓰고(안드로이드 크롬, 삼성 인터넷),
// 없으면(아이폰, 아이패드 등) jsQR을 그때만 불러와요.
const JSQR = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js';
// 어몸어스 QR로 받아 주는 곳: 지금 이 사이트, 공식 배포 두 곳
const HOSTS = ['nano-crew.vercel.app', 'arabi817.github.io'];

// QR 글 → { room, srv } (어몸어스 방 QR이 아니면 null)
export function parseRoomQR(text, here = location) {
  const t = String(text || '').trim();
  if (/^\d{4}$/.test(t)) return { room: t, srv: '' };   // 방 코드만 든 QR
  let u; try { u = new URL(t, here.href); } catch { return null; }
  if (u.host !== here.host && !HOSTS.includes(u.host)) return null;
  const room = u.searchParams.get('room') || '';
  if (!/^\d{4}$/.test(room)) return null;
  return { room, srv: u.searchParams.get('srv') || '' };
}

let jsqrLoading = null;
function loadJsQR() {
  if (window.jsQR) return Promise.resolve(window.jsQR);
  return jsqrLoading ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = JSQR; s.async = true; s.crossOrigin = 'anonymous';
    s.onload = () => window.jsQR ? res(window.jsQR) : rej(new Error('jsQR'));
    s.onerror = () => { jsqrLoading = null; rej(new Error('jsQR')); };
    document.head.appendChild(s);
  });
}

async function makeReader(video) {
  if ('BarcodeDetector' in window) {
    try {
      const formats = await window.BarcodeDetector.getSupportedFormats();
      if (formats.includes('qr_code')) {
        const det = new window.BarcodeDetector({ formats: ['qr_code'] });
        return async () => (await det.detect(video))[0]?.rawValue || '';
      }
    } catch { }
  }
  const jsQR = await loadJsQR();
  const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
  return async () => {
    const w = video.videoWidth, h = video.videoHeight; if (!w || !h) return '';
    const k = Math.min(1, 640 / Math.max(w, h));   // 큰 화면은 줄여서 읽어요 (느린 기기 배려)
    cv.width = Math.round(w * k); cv.height = Math.round(h * k);
    ctx.drawImage(video, 0, 0, cv.width, cv.height);
    const img = ctx.getImageData(0, 0, cv.width, cv.height);
    return jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })?.data || '';
  };
}

// onRoom({ room, srv }): 어몸어스 QR을 읽으면 한 번 불러요 (창은 그 전에 닫혀요)
export function openQRScan({ onRoom }) {
  const ov = document.createElement('div');
  ov.className = 'qs-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'QR 찍어서 들어가기');
  ov.innerHTML = `<video class="qs-video" playsinline muted autoplay></video>
    <div class="qs-top">선생님 TV의 QR을 네모 안에 맞춰요</div>
    <div class="qs-frame" aria-hidden="true"></div>
    <p class="qs-msg" aria-live="polite">카메라를 켜는 중이에요</p>
    <div class="qs-bottom"><button class="btn btn-gray press qs-close" type="button">닫기</button></div>`;
  document.body.appendChild(ov);
  const video = ov.querySelector('video'), msg = ov.querySelector('.qs-msg');
  let stream = null, timer = 0, done = false, warnAt = 0;
  const close = () => {
    if (done) return; done = true;
    clearTimeout(timer); stream?.getTracks().forEach(t => t.stop());
    removeEventListener('keydown', onKey); ov.remove();
  };
  const onKey = e => { if (e.key === 'Escape') close(); };
  addEventListener('keydown', onKey);
  ov.querySelector('.qs-close').onclick = close;

  (async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera');
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    } catch {
      if (!done) msg.textContent = '카메라를 켜지 못했어요. 카메라 허락을 확인하거나 방 코드를 넣어 주세요';
      return;
    }
    if (done) { stream.getTracks().forEach(t => t.stop()); return; }
    video.srcObject = stream;
    try { await video.play(); } catch { }
    let read;
    try { read = await makeReader(video); }
    catch { msg.textContent = 'QR을 읽는 기능을 불러오지 못했어요. 방 코드를 넣어 주세요'; return; }
    if (done) return;
    msg.textContent = '';
    const tick = async () => {
      if (done) return;
      let text = '';
      try { if (video.readyState >= 2) text = await read(); } catch { }
      if (done) return;
      if (text) {
        const r = parseRoomQR(text);
        if (r) { close(); onRoom(r); return; }
        if (Date.now() - warnAt > 2500) { warnAt = Date.now(); msg.textContent = '어몸어스 QR이 아니에요. 선생님 TV의 QR을 비춰 주세요'; }
      }
      timer = setTimeout(tick, 150);
    };
    tick();
  })();
  return { close };
}
