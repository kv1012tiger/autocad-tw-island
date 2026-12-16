/* 拉霸島、猜拳島的背景音樂：全部用 Web Audio 即時合成（原創旋律，不用任何音檔）
   GBGM.start('slot'|'rps'|'res'|'trial'|'cw'|'lib'|'gacha'|'gem'|'awaken') 開始（res＝物資島工作歌，GBGM.res(物資種類) 換敲擊聲）、stop() 停；tempo(x) 改速度；heart(true) 加心跳；riser／roll／boom 是緊張感音效 */
(function () {
  'use strict';
  var A = null, M = null, N = null, on = false, kind = '', step = 0, next = 0, timer = 0, tempo = 1, heart = false, rk = 'wood';
  function ac() {
    if (!A) { try { A = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (A.state === 'suspended') { try { A.resume(); } catch (e) {} }
    return A;
  }
  function out() { if (!M) { M = A.createGain(); M.connect(A.destination); } M.gain.value = kind === 'res' ? 1.1 : kind === 'trial' || kind === 'cw' || kind === 'lib' ? 1.0 : kind === 'gacha' ? 0.8 : kind === 'gem' || kind === 'awaken' ? 0.9 : 0.55; return M; }   /* 物資島工作歌大聲一倍，跟大海音樂差不多 */
  function osc(f, f2, t, d, type, vol) {
    var o = A.createOscillator(), g = A.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(out()); o.start(t); o.stop(t + d + 0.03);
  }
  function noise(t, d, vol, hp) {
    if (!N) { N = A.createBuffer(1, A.sampleRate * 0.5, A.sampleRate); var c = N.getChannelData(0); for (var i = 0; i < c.length; i++) c[i] = Math.random() * 2 - 1; }
    var s = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain();
    s.buffer = N; f.type = 'highpass'; f.frequency.value = hp;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(f); f.connect(g); g.connect(out()); s.start(t); s.stop(t + d + 0.03);
  }
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  /* 拉霸：輕快賭場電子風（Am–F–C–G，每小節 16 拍） */
  var SR = [57, 53, 48, 55], ARP = [0, 7, 12, 7, 3, 7, 12, 15];
  function slotStep(s, t) {
    var bar = Math.floor(s / 16) % 4, i = s % 16, r = SR[bar];
    if (i % 4 === 0) { osc(130, 45, t, 0.14, 'sine', 0.16); osc(mtof(r - 12), 0, t, 0.22, 'triangle', 0.1); }
    if (i % 4 === 2) osc(mtof(r), 0, t, 0.1, 'triangle', 0.045);
    if (i % 2 === 0) noise(t, 0.03, 0.03, 7000);
    if (i % 8 === 4) noise(t, 0.12, 0.055, 1500);
    osc(mtof(r + 12 + ARP[i % 8]), 0, t, 0.09, 'square', 0.016);
  }
  /* 猜拳：海盜鼓聲＋小調旋律 */
  var MEL = [62, 0, 65, 0, 69, 67, 65, 0, 64, 0, 62, 0, 60, 62, 64, 0, 62, 0, 65, 0, 69, 72, 70, 0, 69, 67, 65, 64, 62, 0, 0, 0];
  function rpsStep(s, t) {
    var i = s % 16;
    if (i === 0 || i === 8 || i === 10) osc(110, 40, t, 0.2, 'sine', 0.2);
    if (i === 4 || i === 12) noise(t, 0.15, 0.065, 1200);
    if (i % 2 === 1) noise(t, 0.02, 0.018, 8000);
    if (i % 4 === 0) osc(mtof(38 + (Math.floor(s / 16) % 2 ? 3 : 0)), 0, t, 0.28, 'sawtooth', 0.028);
    var m = MEL[s % 32]; if (m) osc(mtof(m), 0, t, 0.16, 'triangle', 0.034);
  }
  /* 物資島：輕快的五聲音階工作歌，每座島的敲擊聲不同（鐵砧叮噹、木魚叩叩、石頭低咚、金礦鈴聲） */
  var WMEL = [72, 0, 76, 79, 0, 76, 74, 0, 72, 74, 76, 0, 79, 81, 79, 0, 76, 0, 74, 72, 0, 74, 76, 0, 72, 0, 69, 67, 0, 69, 72, 0], WB = [48, 48, 45, 43];
  function hit(t, acc) {
    var v = acc ? 1 : 0.6;
    if (rk === 'iron') { osc(1568, 0, t, 0.35, 'sine', 0.05 * v); osc(2350, 0, t, 0.2, 'square', 0.008 * v); noise(t, 0.03, 0.05 * v, 4000); }
    else if (rk === 'stone') { osc(140, 55, t, 0.22, 'sine', 0.26 * v); noise(t, 0.1, 0.06 * v, 300); }
    else if (rk === 'gold') { osc(2637, 0, t, 0.5, 'sine', 0.035 * v); osc(3136, 0, t + 0.07, 0.45, 'sine', 0.025 * v); }
    else { osc(900, 640, t, 0.07, 'sine', 0.12 * v); osc(1300, 0, t, 0.03, 'triangle', 0.03 * v); }
  }
  function resStep(s, t) {
    var i = s % 16, bar = Math.floor(s / 16) % 4;
    if (i === 0 || i === 8) osc(mtof(WB[bar] - 12), 0, t, 0.35, 'triangle', 0.13);
    if (i === 4 || i === 12) osc(mtof(WB[bar] - 5), 0, t, 0.2, 'triangle', 0.07);
    if (i === 0 || i === 6 || i === 8 || i === 12) hit(t, i === 0 || i === 8);
    if (i % 2 === 1) noise(t, 0.02, 0.012, 8000);
    var m = WMEL[s % 32]; if (m) { osc(mtof(m), 0, t, 0.22, 'triangle', 0.045); osc(mtof(m + 12), 0, t, 0.12, 'sine', 0.012); }
  }
  /* 神獸試煉島：莊嚴的神殿風（太鼓、寺鐘、低音持續、古箏般的五聲音階），72 BPM */
  var TMEL = [62, 0, 65, 0, 67, 0, 69, 0, 72, 0, 69, 0, 67, 0, 65, 0, 62, 0, 0, 0, 60, 0, 62, 0, 65, 0, 67, 0, 62, 0, 0, 0], TB = [38, 36, 41, 38];
  function trialStep(s, t) {
    var i = s % 16, bar = Math.floor(s / 16) % 4;
    if (i === 0) { osc(mtof(TB[bar]), 0, t, 3.2, 'sine', 0.14); osc(mtof(TB[bar] + 7), 0, t, 3.2, 'sine', 0.05); }
    if (i === 0 || i === 8) { osc(110, 46, t, 0.5, 'sine', 0.32); noise(t, 0.08, 0.05, 150); }
    if (i === 12 || i === 14) osc(130, 55, t, 0.3, 'sine', 0.14);
    if (i === 0 && bar % 2 === 0) { osc(mtof(86), 0, t, 2.6, 'sine', 0.045); osc(mtof(86) * 2.76, 0, t, 1.3, 'sine', 0.012); }
    var m = TMEL[s % 32]; if (m) { osc(mtof(m), 0, t, 0.65, 'triangle', 0.06); osc(mtof(m + 12), 0, t, 0.25, 'sine', 0.015); }
  }
  /* v127 指令百科島考場：益智節目風（木琴旋律、時鐘滴答、撥弦低音、小節頭鐘聲），C 大調 ii–V–I，110 BPM */
  var CMEL = [72, 0, 74, 76, 0, 79, 0, 76, 74, 0, 72, 0, 74, 0, 0, 0, 77, 0, 76, 74, 0, 72, 0, 71, 72, 0, 74, 0, 67, 0, 0, 0], CB = [50, 43, 48, 48];
  function mar(m, t, v) { osc(mtof(m), 0, t, 0.28, 'sine', v); osc(mtof(m) * 4, 0, t, 0.05, 'sine', v * 0.35); osc(mtof(m) * 2, 0, t, 0.12, 'triangle', v * 0.3); }
  function cwStep(s, t) {
    var i = s % 16, bar = Math.floor(s / 16) % 4;
    if (i % 4 === 0) noise(t, 0.025, i % 8 === 0 ? 0.05 : 0.035, i % 8 === 0 ? 5000 : 7500);   /* 滴、答 */
    if (i === 0 || i === 6 || i === 8 || i === 14) osc(mtof(CB[bar] - 12 + (i === 6 || i === 14 ? 7 : 0)), 0, t, 0.22, 'triangle', 0.12);
    if (i === 4 || i === 12) { noise(t, 0.06, 0.04, 2500); osc(220, 120, t, 0.06, 'sine', 0.05); }
    if (i === 0 && bar === 0) { osc(mtof(96), 0, t, 1.4, 'sine', 0.03); osc(mtof(96) * 2.76, 0, t, 0.6, 'sine', 0.01); }
    if (i === 2 || i === 10) { osc(mtof(CB[bar] + 4), 0, t, 0.12, 'triangle', 0.02); osc(mtof(CB[bar] + 7), 0, t, 0.12, 'triangle', 0.02); }
    var m = CMEL[s % 32]; if (m) mar(m, t, 0.07);
  }
  /* v142 指令百科島（島上）：安靜的圖書館風（音樂盒旋律、柔和鋼琴和弦、輕輕的低音），F 大調 I–vi–IV–V，76 BPM */
  var LMEL = [77, 0, 81, 0, 84, 0, 81, 79, 77, 0, 0, 0, 74, 0, 76, 0, 77, 0, 79, 0, 81, 0, 79, 77, 76, 0, 0, 0, 72, 0, 0, 0], LB = [41, 38, 46, 48], LCH = [[0, 4, 7], [0, 3, 7], [0, 4, 7], [0, 4, 7]];
  function mbox(m, t, v) { osc(mtof(m), 0, t, 1.1, 'sine', v); osc(mtof(m) * 3, 0, t, 0.25, 'sine', v * 0.18); osc(mtof(m) * 5.4, 0, t, 0.08, 'sine', v * 0.08); }
  function libStep(s, t) {
    var i = s % 16, bar = Math.floor(s / 16) % 4, r = LB[bar];
    if (i === 0) osc(mtof(r - 12), 0, t, 2.4, 'sine', 0.12);
    if (i === 8) osc(mtof(r - 5), 0, t, 1.4, 'sine', 0.06);
    if (i === 0 || i === 6 || i === 10) LCH[bar].forEach(function (d, k) { osc(mtof(r + 12 + d), 0, t + k * 0.03, 1.2, 'triangle', 0.022); });
    if (i % 8 === 4) noise(t, 0.02, 0.008, 9000);   /* 輕輕的翻書沙沙 */
    var m = LMEL[s % 32]; if (m) mbox(m, t, 0.06);
  }
  /* v193 扭蛋島：刺激好玩的嘉年華風（彈跳低音「碰恰」、拍手、方波主旋律、鐘琴亮點），C 大調 I–vi–IV–V，140 BPM */
  var GMEL = [72, 0, 76, 79, 0, 76, 79, 84, 0, 81, 79, 0, 76, 0, 74, 0, 72, 0, 76, 79, 0, 81, 84, 0, 83, 0, 81, 79, 0, 74, 76, 0], GB = [48, 45, 41, 43], GCH = [[4, 7], [3, 7], [4, 7], [4, 7]];
  function gachaStep(s, t) {
    var i = s % 16, bar = Math.floor(s / 16) % 4, r = GB[bar];
    if (i % 4 === 0) { osc(mtof(r - 12), 0, t, 0.16, 'triangle', 0.15); osc(120, 50, t, 0.1, 'sine', 0.14); }   /* 碰 */
    if (i % 4 === 2) GCH[bar].forEach(function (d) { osc(mtof(r + d), 0, t, 0.08, 'square', 0.014); });   /* 恰 */
    if (i === 4 || i === 12) { noise(t, 0.09, 0.06, 1800); noise(t + 0.012, 0.07, 0.04, 2600); }   /* 拍手 */
    if (i % 2 === 1) noise(t, 0.02, 0.016, 8500);
    if (i === 14 && bar === 3) { osc(mtof(r + 12), mtof(r + 24), t, 0.25, 'square', 0.02); }   /* 小節尾往上滑 */
    var m = GMEL[s % 32]; if (m) { osc(mtof(m), 0, t, 0.12, 'square', 0.022); osc(mtof(m + 12), 0, t, 0.08, 'triangle', 0.016); }
    if (i === 0) { osc(mtof(96 + (bar % 2 ? 4 : 0)), 0, t, 0.7, 'sine', 0.025); osc(mtof(96) * 2.76, 0, t, 0.3, 'sine', 0.008); }   /* 鐘琴 */
  }
  /* v218 五行寶石萃取：神秘的豎琴琶音＋長音鋪底＋音樂盒旋律，A 小調 Am–F–C–E，92 BPM */
  var JB = [57, 53, 48, 52], JCH = [[0, 3, 7, 12], [0, 4, 7, 12], [0, 4, 7, 12], [0, 4, 7, 10]],
    JMEL = [76, 0, 0, 79, 81, 0, 0, 0, 84, 0, 83, 0, 81, 0, 79, 0, 77, 0, 0, 81, 84, 0, 0, 0, 81, 0, 79, 0, 77, 0, 0, 0,
      76, 0, 0, 79, 84, 0, 0, 0, 88, 0, 86, 0, 84, 0, 79, 0, 80, 0, 0, 83, 86, 0, 0, 0, 83, 0, 80, 0, 76, 0, 0, 0];
  function gemStep(s, t) {
    var i = s % 16, bar = Math.floor(s / 16) % 4, r = JB[bar], ch = JCH[bar];
    if (i === 0) { osc(mtof(r - 12), 0, t, 2.4, 'sine', 0.12); ch.forEach(function (d) { osc(mtof(r + 12 + d), 0, t, 2.2, 'triangle', 0.012); }); }   /* 長音鋪底 */
    if (i % 2 === 0) { var d = ch[(i / 2) % 4]; osc(mtof(r + 12 + d + (i >= 8 ? 12 : 0)), 0, t, 0.5, 'triangle', 0.035); osc(mtof(r + 24 + d), 0, t, 0.25, 'sine', 0.012); }   /* 豎琴琶音 */
    if (i % 4 === 2) noise(t, 0.03, 0.01, 9000);
    var m = JMEL[s % 64]; if (m) mbox(m, t, 0.045);
    if (i === 8 && bar % 2 === 1) osc(mtof(r + 36), mtof(r + 31), t, 0.8, 'sine', 0.02);   /* 亮晶晶滑音 */
  }
  /* v232 神獸覺醒：太鼓行進＋低音弦樂＋號角旋律，D 小調 Dm–B♭–F–C，120 BPM */
  var WB2 = [38, 34, 41, 36], WCH = [[0, 3, 7], [0, 4, 7], [0, 4, 7], [0, 4, 7]],
    WML = [74, 0, 0, 0, 69, 0, 74, 0, 77, 0, 0, 76, 74, 0, 0, 0, 77, 0, 0, 0, 74, 0, 77, 0, 82, 0, 0, 81, 77, 0, 0, 0,
      81, 0, 0, 0, 77, 0, 81, 0, 84, 0, 0, 82, 81, 0, 0, 0, 79, 0, 0, 0, 76, 0, 79, 0, 84, 0, 86, 0, 88, 0, 0, 0];
  function awStep(s, t) {
    var i = s % 16, bar = Math.floor(s / 16) % 4, r = WB2[bar];
    if (i === 0 || i === 6 || i === 8 || i === 14) { osc(i % 8 ? 95 : 125, 40, t, 0.32, 'sine', i % 8 ? 0.17 : 0.3); noise(t, 0.05, 0.04, 200); }   /* 太鼓 */
    if (i === 4 || i === 12) noise(t, 0.14, 0.05, 1600);
    if (i % 2 === 0) osc(mtof(r + (i % 4 ? 12 : 0)), 0, t, 0.16, 'sawtooth', 0.026);   /* 弦樂頓弓 */
    if (i === 0) WCH[bar].forEach(function (d) { osc(mtof(r + 24 + d), 0, t, 1.8, 'triangle', 0.022); });
    var m = WML[s % 64]; if (m) { osc(mtof(m - 12), 0, t, 0.42, 'sawtooth', 0.022); osc(mtof(m), 0, t, 0.4, 'triangle', 0.05); }   /* 號角 */
  }
  function tick() {
    if (!on || !A) return;
    if (next < A.currentTime - 0.1) next = A.currentTime + 0.05;   /* v195 音訊剛被叫醒：不要把錯過的音符一次全部補播 */
    var spb = 60 / ((kind === 'slot' ? 128 : kind === 'res' ? 96 : kind === 'trial' ? 72 : kind === 'cw' ? 110 : kind === 'lib' ? 76 : kind === 'gacha' ? 140 : kind === 'gem' ? 92 : kind === 'awaken' ? 120 : 100) * tempo) / 4;
    while (next < A.currentTime + 0.2) {
      (kind === 'slot' ? slotStep : kind === 'res' ? resStep : kind === 'trial' ? trialStep : kind === 'cw' ? cwStep : kind === 'lib' ? libStep : kind === 'gacha' ? gachaStep : kind === 'gem' ? gemStep : kind === 'awaken' ? awStep : rpsStep)(step, next);
      if (heart && step % 8 === 0) { osc(70, 45, next, 0.12, 'sine', 0.26); osc(60, 40, next + 0.18, 0.12, 'sine', 0.18); }
      next += spb; step++;
    }
  }
  window.GBGM = {
    start: function (k) { kind = k; if (!ac() || on) return; on = true;   /* v195 先 ac()：手機第一次被擋（還沒點過畫面），之後點畫面要能把音訊叫醒 */
      step = 0; next = A.currentTime + 0.08; clearInterval(timer); timer = setInterval(tick, 50); },
    stop: function () { on = false; clearInterval(timer); },
    tempo: function (x) { tempo = x; },
    heart: function (b) { heart = !!b; },
    res: function (k) { rk = k || 'wood'; },
    riser: function (d) { if (!on || !ac()) return; var t = A.currentTime; osc(180, 1400, t, d, 'sawtooth', 0.03); noise(t, d, 0.018, 3000); },
    roll: function (d) { if (!on || !ac()) return; var t = A.currentTime; for (var x = 0; x < d; x += 0.06) noise(t + x, 0.05, 0.03 + x / d * 0.07, 900); },
    /* v127 考試結果：通過＝勝利號角，沒通過＝短短的低音 */
    jingle: function (ok) { if (!ac()) return; kind = 'cw'; var t = A.currentTime + 0.05;
      if (ok) { [60, 64, 67, 72].forEach(function (m, i) { osc(mtof(m), 0, t + i * 0.12, 0.3, 'triangle', 0.12); osc(mtof(m + 12), 0, t + i * 0.12, 0.2, 'square', 0.02); }); [72, 76, 79, 84].forEach(function (m) { osc(mtof(m), 0, t + 0.5, 1.2, 'triangle', 0.07); }); noise(t + 0.5, 0.6, 0.04, 6000); }
      else { osc(mtof(55), 0, t, 0.35, 'triangle', 0.14); osc(mtof(54), 0, t + 0.32, 0.35, 'triangle', 0.13); osc(mtof(53), mtof(46), t + 0.64, 0.9, 'triangle', 0.13); } },
    boom: function () { if (!on || !ac()) return; var t = A.currentTime; osc(90, 30, t, 0.6, 'sine', 0.35); noise(t, 0.5, 0.12, 200); }
  };
})();
