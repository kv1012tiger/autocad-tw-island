/* v343 暗棋島、剪刀石頭島：結束後掉一顆扭蛋，點開看拿到什麼（獎品由後台決定，這裡只負責畫面）。
   EGG(drop, { box: 放在哪個元素裡, tone: 音效函式, done: 關掉後 }) */
(function () {
  var N = { fruit: ['🍎', '水果', '#ff8a80'], wood: ['🪵', '木材', '#a5d66a'], stone: ['🪨', '石頭', '#9fb7c9'], iron: ['🔩', '鐵礦', '#7fb2e5'], bfruit: ['🍑', '神獸果', '#ffb38a'], sand: ['✨', '五行結界砂', '#c9a2ff'], dia: ['💎', '鑽石', '#6ee0ff'] };
  var css = document.createElement('style');
  css.textContent = '.egg{position:absolute;inset:0;z-index:70;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:rgba(4,16,34,.62);cursor:pointer;touch-action:manipulation;text-align:center;font-family:inherit}.egg.fx{position:fixed}' +
    '.egg-c{position:relative;width:104px;height:104px;animation:eggIn .85s cubic-bezier(.3,.7,.4,1) both}.egg-c.w{animation:eggW .5s ease-in-out .9s infinite}' +
    '.egg-c i{position:absolute;left:0;right:0;height:50%;transition:transform .45s cubic-bezier(.3,1.5,.5,1),opacity .45s}.egg-c i.t{top:0;border-radius:52px 52px 0 0;background:var(--c);box-shadow:inset -9px 7px 0 rgba(255,255,255,.35)}.egg-c i.b{bottom:0;border-radius:0 0 52px 52px;background:#fff;box-shadow:inset -7px -7px 0 rgba(0,0,0,.1)}.egg-c u{position:absolute;left:-2px;right:-2px;top:47px;height:10px;border-radius:5px;background:rgba(0,0,0,.2)}' +
    '.egg.o .egg-c{animation:none;height:0;margin:0}.egg.o .egg-c i.t{transform:translate(-44px,-70px) rotate(-50deg);opacity:0}.egg.o .egg-c i.b{transform:translate(44px,60px) rotate(40deg);opacity:0}.egg.o .egg-c u{opacity:0}' +
    '.egg-p{display:none}.egg.o .egg-p{display:block;animation:eggP .45s cubic-bezier(.3,1.6,.5,1) both}.egg-p b{display:block;font-size:72px;line-height:1.1}.egg-p span{display:inline-block;margin-top:6px;padding:6px 20px;border-radius:999px;background:rgba(0,0,0,.55);border:2px solid var(--c);color:#fff;font-size:24px;font-weight:900}' +
    '.egg-t{color:#fff;font-size:18px;font-weight:800;text-shadow:0 2px 6px rgba(0,0,0,.6)}' +
    '@keyframes eggIn{0%{transform:translateY(-240px) rotate(-200deg)}60%{transform:translateY(0) rotate(0)}78%{transform:translateY(-26px)}100%{transform:none}}@keyframes eggW{0%,100%{transform:rotate(0)}30%{transform:rotate(-9deg)}70%{transform:rotate(9deg)}}@keyframes eggP{from{opacity:0;transform:scale(.4)}to{opacity:1;transform:none}}' +
    '@media (prefers-reduced-motion:reduce){.egg *{animation:none!important}}';
  document.head.appendChild(css);
  window.EGG = function (g, o) {
    o = o || {}; var n = g && N[g.k]; if (!n) return null;
    var box = o.box || document.body, e = document.createElement('div'), t = o.tone || function () {}, st = 0, at = Date.now();
    e.className = 'egg' + (o.box ? '' : ' fx'); e.style.setProperty('--c', n[2]); e.setAttribute('role', 'button');
    e.innerHTML = '<div class="egg-c"><i class="t"></i><i class="b"></i><u></u></div><div class="egg-p"><b>' + n[0] + '</b><span>' + n[1] + ' ×' + g.n + '</span></div><div class="egg-t">掉下一顆扭蛋！點一下打開</div>';
    box.appendChild(e); t(300, 0.1, 0.5); setTimeout(function () { if (!st) e.firstChild.classList.add('w'); }, 900);
    e.addEventListener('click', function (ev) {
      ev.stopPropagation();
      if (!st) { if (Date.now() - at < 350) return; st = 1; at = Date.now(); e.classList.add('o'); e.lastChild.textContent = '已放進背包・點一下關閉'; [523, 659, 784, 1047].forEach(function (f, i) { t(f, 0.18, i * 0.08); }); return; }
      if (Date.now() - at < 500) return;
      e.remove(); if (o.done) o.done(n[0], n[1] + ' ×' + g.n);
    });
    return e;
  };
})();
