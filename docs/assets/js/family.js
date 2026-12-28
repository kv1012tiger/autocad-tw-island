/* v344 蘋果爸小島：六隻貓狗在自己的 2.5D 小島上散步。
   每個走路姿勢都先畫成完整的圖（family.webp，18 格 × 6 隻），這裡只負責一格一格換圖、畫在同一張 canvas 上，
   沒有「各自在動的小零件」，所以手機瀏覽器不會漏畫頭或尾巴。看不到時會停下來，不耗電。 */
(function () {
  'use strict';
  var BASE = window.FAM_BASE || '', FW = 156, FH = 144, W = 850, H = 822, SZ = 138;
  var ROW = { '莉莉': 0, '卡比': 1, '橘子': 2, '小黑': 3, '小白': 4, '黑寶': 5 };
  var css = document.createElement('style');
  css.textContent = '.fam{position:relative;width:100%;aspect-ratio:850/822;border-radius:18px;overflow:hidden;background:#17b9dc;margin:4px 0 12px;-webkit-tap-highlight-color:transparent}.fam img,.fam canvas{position:absolute;inset:0;width:100%;height:100%;display:block}.fam canvas{cursor:pointer;touch-action:manipulation}' +
    '.fam::after{content:"";position:absolute;inset:0;pointer-events:none;opacity:0;background:radial-gradient(circle at 60% 13%,rgba(255,214,120,.5),rgba(255,190,80,.16) 9%,transparent 17%)}.fam.nt img{filter:brightness(.46) saturate(.8) hue-rotate(14deg)}.fam.nt::after{opacity:1}' +
    '.fam-say{position:absolute;z-index:2;width:max-content;max-width:74%;box-sizing:border-box;padding:8px 14px;border-radius:14px;background:#fffdf4;color:#3a2410;font-size:16px;font-weight:800;line-height:1.45;box-shadow:0 4px 14px rgba(0,0,0,.35);transform:translate(-50%,-100%);pointer-events:none}.fam-say[hidden]{display:none}' +
    '.fam-ld{position:absolute;inset:0;z-index:3;width:100%;border:0;padding:0 16px;background:#17b9dc;color:#05303f;font:800 18px/1.6 "Noto Sans TC","Microsoft JhengHei",sans-serif;text-align:center;cursor:pointer}.fam-ld[hidden]{display:none}.fam-ld b{display:inline-block;margin-top:6px;padding:9px 20px;border-radius:999px;background:#fff;color:#0b2c3f}.fam.nt .fam-ld{background:#0b4a63;color:#e8f6fb}' +
    '.fam-n{margin:0 0 12px;font-size:16px;opacity:.9;text-align:center}';
  (document.head || document.documentElement).appendChild(css);

  /* 單張的寵物圖（介紹卡、頭像旁邊）：從同一張圖切出一格 */
  function one(p) {
    return '<svg class="pq" viewBox="0 0 130 120" style="overflow:hidden" aria-hidden="true"><image href="' + BASE + 'family-one.webp?v=2" x="' + (-35 - 200 * (ROW[p.n] || 0)) + '" y="0" width="1200" height="120"/></svg>';
  }

  /* 可以走的草地（腳的位置，850×822 座標）；房子、狗屋、貓跳台和樹旁邊不走 */
  function ok(x, y) {
    if (y < 290 || y > 628) return false;
    var m = y > 560 ? 190 + (y - 560) * .7 : y < 350 ? 215 : 130;
    if (x < m || x > W - m + (y < 350 ? 20 : 25)) return false;
    if (x > 560 && y < 425) return false;
    if (x < 312 && y > 372 && y < 592) return false;
    return true;
  }
  var NIGHT = [[480, 315], [250, 325], [395, 425], [640, 470], [350, 605], [540, 590]];

  function mount(box, pets, o) {
    o = o || {};
    var night = !!o.night, img = new Image(), sh = new Image(), cv = document.createElement('canvas'), cx = cv.getContext('2d'), say = document.createElement('div'), P = [], raf = 0, last = 0, vis = true, sayT = 0, sayP = null, ld = document.createElement('button'), bgOk = false, dead = false, K = 1, sheet = null;
    box.className = 'fam' + (night ? ' nt' : ''); box.innerHTML = '';
    img.alt = '蘋果爸小島'; img.style.visibility = 'hidden'; ld.type = 'button'; ld.className = 'fam-ld'; say.className = 'fam-say'; say.hidden = true; say.setAttribute('role', 'status');
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', '三隻貓和三隻狗在草地上散步，點一下牠們會打招呼');
    box.appendChild(img); box.appendChild(cv); box.appendChild(say); box.appendChild(ld);
    pets.forEach(function (p, i) { var s = NIGHT[i]; P.push({ p: p, r: ROW[p.n] || 0, x: s[0], y: s[1], tx: s[0], ty: s[1], f: i % 2 ? -1 : 1, st: night ? 'sleep' : 'idle', t: i * .55, d: 0, hop: 0, stuck: 0, ph: i * 1.7, v: p.old ? 40 : 54 + i * 3 }); });
    function far(a, x, y) { for (var i = 0; i < P.length; i++) { var b = P[i]; if (b === a) continue; if (Math.abs(b.x - x) < 128 && Math.abs(b.y - y) < 98) return false; if (b.st === 'walk' && Math.abs(b.tx - x) < 128 && Math.abs(b.ty - y) < 98) return false; } return true; }
    function go(a) { for (var k = 0; k < 30; k++) { var x = 120 + Math.random() * 610, y = 290 + Math.random() * 338, d = Math.hypot(x - a.x, y - a.y); if (d > 110 && d < 420 && ok(x, y) && far(a, x, y)) { a.tx = x; a.ty = y; a.st = 'walk'; a.stuck = 0; return; } } rest(a); }
    function rest(a) { var q = Math.random(); a.st = q < .5 ? 'idle' : q < .88 ? 'sit' : 'nap'; a.t = a.st === 'idle' ? 1.4 + Math.random() * 2 : a.st === 'sit' ? 3 + Math.random() * 4 : 6 + Math.random() * 4; }
    function step(a, dt) {
      a.ph += dt; if (a.hop > 0) { a.hop -= dt; return; }
      if (a.st === 'sleep') return;
      if (a.st !== 'walk') { a.t -= dt; if (a.t <= 0) go(a); return; }
      var dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy); if (d < 5) { rest(a); return; }
      var vx = dx / d, vy = dy / d;
      P.forEach(function (b) { if (b === a) return; var ex = (a.x - b.x) / 118, ey = (a.y - b.y) / 82, q = Math.hypot(ex, ey); if (q < 1.15) { var w = (1.15 - q) * 2.4; vx += ex / (q || 1) * w; vy += (ey || .01) / (q || 1) * w; } });
      var n = Math.hypot(vx, vy) || 1, s = a.v * dt, nx = a.x + vx / n * s, ny = a.y + vy / n * s * .8;
      if (!ok(nx, ny)) { if (ok(nx, a.y)) ny = a.y; else if (ok(a.x, ny)) nx = a.x; else { a.stuck += 1; nx = a.x; ny = a.y; } }
      var near = P.some(function (b) { return b !== a && Math.abs(b.x - nx) < 96 && Math.abs(b.y - ny) < 40 && Math.hypot((b.x - nx) / 2, b.y - ny) < Math.hypot((b.x - a.x) / 2, b.y - a.y); });
      if (near) { a.stuck += dt; if (a.stuck > .9) { rest(a); a.t = .6 + Math.random(); } return; }
      a.d += Math.hypot(nx - a.x, ny - a.y); if (Math.abs(nx - a.x) > s * .25) a.f = nx > a.x ? 1 : -1; a.x = nx; a.y = ny; if (a.stuck > 20) rest(a);
    }
    function frame(a) {
      if (a.hop > 0) return 17; if (a.st === 'walk') return Math.floor(a.d / 7) % 8;
      if (a.st === 'sleep' || a.st === 'nap') return 15 + (Math.floor(a.ph / 1.1) % 2);
      if (a.st === 'sit') return 13 + (Math.floor(a.ph / .55) % 2);
      return a.ph % 3.4 < .16 ? 12 : 8 + Math.floor(a.ph * (a.p.kind === 'cat' ? 3 : 8)) % 4;
    }
    function size(a) { return SZ * (.88 + (a.y - 290) / 338 * .2); }
    function paint() {
      var w = box.clientWidth, h = box.clientHeight; if (!w) return;
      var q = Math.min(2, window.devicePixelRatio || 1), bw = Math.round(w * q), bh = Math.round(h * q);
      if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; } K = w / W;
      cx.setTransform(bw / W, 0, 0, bh / H, 0, 0); cx.clearRect(0, 0, W, H);
      var L = P.slice().sort(function (a, b) { return a.y - b.y; }), tags = [], fs = 14.5 / K;
      if (sheet) L.forEach(function (a) {
        var s = size(a), hh = s * FH / FW, up = a.hop > 0 ? Math.sin(Math.min(1, a.hop / .55) * Math.PI) * 34 : 0, c = frame(a);
        cx.save(); cx.translate(a.x, a.y - up); cx.scale(a.f, 1);
        cx.drawImage(sheet, c * FW, a.r * FH, FW, FH, -s * .47, -hh * .93, s, hh); cx.restore();
        if (a.st === 'sleep' || a.st === 'nap') { cx.fillStyle = night ? '#e8f1ff' : '#fff'; cx.textAlign = 'left'; for (var z = 0; z < 2; z++) { var u = (a.ph * .45 + z * .5) % 1; cx.globalAlpha = Math.sin(u * Math.PI) * .95; cx.font = '900 ' + (22 + u * 14) + 'px sans-serif'; cx.fillText('Z', a.x + a.f * 34 + u * 22, a.y - hh * .56 - u * 38); } cx.globalAlpha = 1; }
        tags.push({ a: a, y: a.y - up - hh * (a.st === 'sleep' || a.st === 'nap' ? .7 : .98) });
      });
      /* 名字：疊到別的名字就往上讓 */
      cx.font = '800 ' + fs + 'px "Noto Sans TC","Microsoft JhengHei",sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
      var D = [], lh = fs * 1.45; tags.forEach(function (t) { t.w = cx.measureText(t.a.p.n).width + fs * .9; });
      tags.sort(function (a, b) { return b.y - a.y; }).forEach(function (t) {
        for (var k = 0; k < 6; k++) { var hit = D.find(function (d) { return Math.abs(d.a.x - t.a.x) < (d.w + t.w) / 2 && Math.abs(d.y - t.y) < lh; }); if (!hit) break; t.y = hit.y - lh; } D.push(t);
        cx.fillStyle = night ? 'rgba(16,34,60,.82)' : 'rgba(255,255,255,.9)'; var x = t.a.x - t.w / 2, y = t.y - lh / 2, r = lh / 2;
        cx.beginPath(); cx.moveTo(x + r, y); cx.arcTo(x + t.w, y, x + t.w, y + lh, r); cx.arcTo(x + t.w, y + lh, x, y + lh, r); cx.arcTo(x, y + lh, x, y, r); cx.arcTo(x, y, x + t.w, y, r); cx.fill();
        cx.fillStyle = night ? '#fff' : '#23400f'; cx.fillText(t.a.p.n, t.a.x, t.y + fs * .06);
      });
      if (sayP) { var a = sayP, top = Math.max(say.offsetHeight + 4, (a.y - size(a) * 1.08) * K), hw = say.offsetWidth / 2 + 4; say.style.left = Math.max(hw, Math.min(w - hw, a.x * K)) + 'px'; say.style.top = top + 'px'; }
    }
    function loop(t) {
      raf = 0; if (!box.isConnected) { stop(); return; } if (!vis || document.hidden) return;
      raf = requestAnimationFrame(loop); if (t - last < 30) return;
      var dt = Math.min(.06, (t - last) / 1000 || .03); last = t; P.forEach(function (a) { step(a, dt); }); paint();
    }
    function run() { if (!raf && vis && !document.hidden && box.isConnected) raf = requestAnimationFrame(loop); }
    function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; dead = true; clearTimeout(sayT); document.removeEventListener('visibilitychange', wake); window.removeEventListener('online', wake); if (io) io.disconnect(); }
    function hello(k) {
      var a = P[k]; if (!a || !sheet) return; var woke = a.st === 'sleep'; a.st = 'idle'; a.t = 3.2; a.hop = .55; a.f = -a.f;
      sayP = a; clearTimeout(sayT); sayT = setTimeout(function () { sayP = null; say.hidden = true; }, 2500); say.textContent = (woke ? '😴→😊 ' : '') + a.p.say; say.hidden = false; run();
      if (o.onTap) o.onTap(k);
    }
    cv.addEventListener('click', function (e) {
      var b = cv.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * W, y = (e.clientY - b.top) / b.height * H, hit = -1, best = 1e9;
      P.forEach(function (a, i) { var s = size(a), dx = Math.abs(a.x - x), dy = a.y - s * .42 - y, d = Math.hypot(dx, dy); if (dx < s * .5 && Math.abs(dy) < s * .6 && d < best) { best = d; hit = i; } }); if (hit >= 0) hello(hit);
    });
    var io = window.IntersectionObserver ? new IntersectionObserver(function (e) { vis = e[e.length - 1].isIntersecting; if (vis) run(); }) : null; if (io) io.observe(box);
    /* v357 圖沒載到會自己再試（1、3、8 秒後各一次）；都不行就請船長點一下，網路恢復或回到畫面也會再試 */
    function loader(im, url, done) {
      var n = 0, tm = 0, L = { ok: false, bad: false, go: function () { clearTimeout(tm); L.bad = false; n = 0; hit(); } };
      function hit() { im.src = url + (n || L.again ? (url.indexOf('?') < 0 ? '?' : '&') + 'r=' + Date.now() : ''); L.again = true; }
      im.onload = function () { clearTimeout(tm); L.ok = true; L.bad = false; done(); note(); };
      im.onerror = function () { if (L.ok || dead) return; if (n < 3) tm = setTimeout(function () { n++; if (box.isConnected) hit(); }, [1000, 3000, 8000][n]); else { L.bad = true; note(); } };
      return L;
    }
    var LB, LS;
    function note() { var bad = LB.bad || LS.bad; ld.hidden = LB.ok && LS.ok; ld.innerHTML = bad ? '圖片沒有載到<br><b>🔄 點一下重新載入</b>' : '🏝️ 小島載入中…'; }
    function retry() { [LB, LS].forEach(function (l) { if (!l.ok && l.bad) l.go(); }); note(); }
    function wake() { if (document.hidden) return; retry(); run(); }
    ld.addEventListener('click', retry);
    document.addEventListener('visibilitychange', wake); window.addEventListener('online', wake);
    /* 晚上：整張圖先染一次夜色，不在每一格加濾鏡（手機比較順） */
    LB = loader(img, BASE + 'island-home-land.webp', function () { img.style.visibility = ''; });
    LS = loader(sh, BASE + 'family.webp?v=2', function () { sheet = sh; if (night) { var c = document.createElement('canvas'); c.width = sh.naturalWidth; c.height = sh.naturalHeight; var q = c.getContext('2d'); q.drawImage(sh, 0, 0); q.globalCompositeOperation = 'source-atop'; q.fillStyle = 'rgba(12,26,74,.34)'; q.fillRect(0, 0, c.width, c.height); sheet = c; } paint(); run(); });
    note(); LB.go(); LS.go(); run();
    return { hello: hello, pets: P, stop: stop, paint: paint };
  }
  if (window.PPL) window.PPL.pet = one;
  window.FAMILY = { mount: mount, one: one, ok: ok };
})();
