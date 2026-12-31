/* 「新增至主畫面」：能直接安裝就跳出系統視窗，不能就顯示步驟。暗棋島、魔術方塊島共用 */
(function () {
  var ask = null, ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var inApp = matchMedia('(display-mode: standalone),(display-mode: fullscreen) and (max-width:0)').matches || navigator.standalone === true;
  var A = window.A2H = { show: !inApp && matchMedia('(pointer: coarse)').matches, change: null, go: go };
  addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); ask = e; });
  addEventListener('appinstalled', function () { ask = null; A.show = false; if (A.change) A.change(); });
  function go() {
    if (ask) { var p = ask; ask = null; try { var q = p.prompt(); if (q && q.catch) q.catch(steps); } catch (e) { steps(); } return; }
    /* LINE 裡面不能新增，先換到手機的瀏覽器開 */
    if (/ Line\//.test(ua) && !/openExternalBrowser/.test(location.search)) { location.href = location.pathname + '?openExternalBrowser=1'; return; }
    steps();
  }
  function steps() {
    var L = / Line\/|FBAN|FBAV|Instagram/.test(ua) ? ['點右上角的選單', '選「用瀏覽器開啟」', '打開後再按一次「新增至主畫面」']
      : ios ? ['點瀏覽器的分享按鈕（方框加向上箭頭）', '往下找「加入主畫面」', '按右上角「加入」']
      : ['點瀏覽器的選單 ⋮（在右上角或右下角）', '選「新增至主畫面」或「安裝應用程式」', '按「新增」'];
    var d = document.createElement('div');
    d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', '新增至主畫面');
    d.style.cssText = 'position:fixed;inset:0;z-index:99;display:grid;place-items:center;padding:18px;background:rgba(2,16,25,.78)';
    d.innerHTML = '<div style="width:100%;max-width:400px;max-height:92vh;overflow:auto;box-sizing:border-box;padding:22px 20px;border-radius:22px;background:#fff;color:#0b2b3d;font-family:inherit;text-align:left">' +
      '<div style="display:flex;align-items:center;gap:14px;margin-bottom:14px"><img src="icon-192.png" width="60" height="60" alt="" style="border-radius:14px"><b style="font-size:24px;line-height:1.3">新增至主畫面</b></div>' +
      '<ol style="margin:0 0 18px;padding-left:1.4em;font-size:19px;line-height:1.6;font-weight:700">' + L.map(function (t) { return '<li style="margin-bottom:8px">' + t + '</li>'; }).join('') + '</ol>' +
      '<button type="button" style="display:block;width:100%;min-height:54px;border:0;border-radius:16px;background:#ff6b3d;color:#2b0a00;font-size:20px;font-weight:900">知道了</button></div>';
    d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('button')) d.remove(); });
    document.body.appendChild(d); d.querySelector('button').focus({ preventScroll: true });
  }
})();
