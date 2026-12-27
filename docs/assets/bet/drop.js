/* v350 暗棋島、剪刀石頭島：結束後掉隨機資源，噴法和文字跟拉霸角子島一樣（獎品由後台決定，這裡只負責畫面）。
   DROP(drop, { box: 從哪個元素中間噴出來, tone: 音效函式(頻率, 秒, 延後秒), wait: 幾毫秒後噴 })；回傳 { e: 圖示, t: 文字 } */
(function () {
  var N = { fruit: ['🍎', '水果'], wood: ['🪵', '木材'], stone: ['🪨', '石頭'], iron: ['🔩', '鐵礦'], bfruit: ['🍑', '神獸果'], sand: ['✨', '五行結界砂'], dia: ['💎', '鑽石'] };
  function burst(n, sym, box, tone) {
    var b = box && box.getBoundingClientRect(), cx = b ? b.left + b.width / 2 : innerWidth / 2, cy = b ? b.top + b.height * 0.55 : innerHeight / 2, w = b ? Math.min(b.width, 200) : 200, ps = [], k = Math.min(1, Math.sqrt(2600 * Math.max(40, cy)) / 800);   // k：上面空間不夠就噴低一點，不會被切掉
    for (var i = 0; i < n; i++) {
      var e = document.createElement('span'); e.textContent = sym;
      e.style.cssText = 'position:fixed;left:0;top:0;font-size:28px;line-height:1;pointer-events:none;z-index:50;will-change:transform;opacity:0';
      document.body.appendChild(e);
      ps.push({ e: e, x: cx - 14 + (Math.random() - 0.5) * w * 0.6, y: cy, vx: (Math.random() - 0.5) * 420, vy: -(380 + Math.random() * 420) * k, r: Math.random() * 360, vr: (Math.random() - 0.5) * 720, d: i * 35 });
    }
    var t0 = performance.now(), lt = t0;
    (function step(t) {
      var dt = Math.max(0, Math.min(0.04, (t - lt) / 1000)), alive = false; lt = t;
      ps.forEach(function (p) {
        if (t - t0 < p.d) { alive = true; return; }
        p.e.style.opacity = 1; p.vy += 1300 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
        if (p.y < innerHeight + 60) { alive = true; p.e.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px) rotate(' + p.r + 'deg)'; } else p.e.remove();
      });
      if (alive && t - t0 < 4000) requestAnimationFrame(step); else ps.forEach(function (p) { p.e.remove(); });
    })(t0);
    [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.18, i * 0.08); });
  }
  window.DROP = function (g, o) {
    var n = g && N[g.k]; if (!n) return null; o = o || {};
    setTimeout(function () { burst(Math.min(8, g.n), n[0], o.box, o.tone || function () {}); }, o.wait || 250);
    return { e: '＋' + n[0], t: n[1] + ' ×' + g.n + '（放進背包）' };
  };
})();
