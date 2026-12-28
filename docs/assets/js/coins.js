/* 金幣與登島碼：暱稱註冊、登島碼跨裝置、每日登島、在線、爬文送金幣；下載扣金幣；排行榜。
   金幣以蘋果爸的 Google 試算表（Apps Script）為準，瀏覽器只暫存一份顯示用。首頁與文章頁共用。 */
(function () {
  var API = 'https://script.google.com/macros/s/AKfycbyvv3G6pw8MywtKOpG4pSCu79lsYvDbxDlsMSrUOYsPVCOirw5v1m1rLeyfm_4Dbm84/exec';
  var LINE = 'https://lin.ee/4xw8yKI';
  // 文章頁也能獨立打開背包、排行；首頁已同步載入共用圖像。
  if (!window.IslandBeasts && document.currentScript) {
    var artScript = document.createElement('script');
    artScript.src = new URL('beasts.js?v=2026121304', document.currentScript.src).href;
    document.head.appendChild(artScript);
  }
  function beastIcon(k, pet) {
    return window.IslandBeasts ? window.IslandBeasts.icon(k, pet) : '🐲';
  }
  var KEY = 'aikb-player';
  var TOP = window.top === window;
  var guestMode = false; try { guestMode = sessionStorage.getItem('cw-guest-mode') === '1'; } catch (e) {}
  function setGuest(on) { guestMode = !!on; try { sessionStorage.setItem('cw-guest-mode', on ? '1' : '0'); } catch (e) {} load(); emit({ t: 'identity' }); }
  var ONLINE_MS = 5 * 60 * 1000, ONLINE_MAX = 3, READ_EVERY = 2, READ_MAX = 6;

  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ---------- 本機暫存 ---------- */
  var P = null, started = false, listeners = [];
  function blank() { return { code: '', nick: '', bal: 0, earned: 0, streak: 0, admin: false, onl: { d: '', ms: 0, n: 0 }, rd: { d: '', seen: [], n: 0 } }; }
  function load() {
    if (guestMode) { P = blank(); return P; }
    try { P = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { P = null; }
    if (!P || typeof P.bal !== 'number') P = blank();
    if (!P.onl) P.onl = { d: '', ms: 0, n: 0 };
    if (!P.rd) P.rd = { d: '', seen: [], n: 0 };
    return P;
  }
  function save() { if (guestMode) return; try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) {} }
  function emit(ev) { listeners.forEach(function (f) { try { f(ev, P); } catch (e) {} }); }
  /* v270 今日任務：按下領取後，較早送出的回應晚到時還寫著「未領」，這裡補回「已領」和鑽石，畫面才不會跳回去。
     QP[任務]＝{c:鑽石（v293 起）, t:後台確認的時間（0＝還在確認）}；確認後再留 60 秒 */
  var QP = {};
  function qpKeep() {
    (P.qs || []).forEach(function (x) {
      var e = QP[x.id]; if (!e) return;
      if (e.t && Date.now() - e.t > 60000) { delete QP[x.id]; return; }
      if (!x.got) { x.got = true; P.dia = (P.dia || 0) + e.c; P.tdia = (P.tdia || 0) + e.c; }
    });
  }
  function qpUndo(id) {   // 後台沒領成功：還原按鈕和鑽石
    var e = QP[id], x = (P.qs || []).filter(function (y) { return y.id === id; })[0]; delete QP[id];
    if (!e || !x || !x.got) return;
    x.got = false; P.dia -= e.c; P.tdia -= e.c; save(); emit({ t: 'p' });
  }
  /* v294 好友里程碑：做法同今日任務，FP[人數]＝{c:鑽石, t:後台確認的時間} */
  var FP = {};
  function fpKeep() {
    Object.keys(FP).forEach(function (n) {
      var e = FP[n]; if (e.t && Date.now() - e.t > 60000) { delete FP[n]; return; }
      if (P.fm && P.fm.got.indexOf(+n) < 0) { P.fm.got.push(+n); P.dia = (P.dia || 0) + e.c; P.tdia = (P.tdia || 0) + e.c; }
    });
  }
  function fpUndo(n) {
    var e = FP[n]; delete FP[n]; if (!e || !P.fm || P.fm.got.indexOf(n) < 0) return;
    P.fm.got = P.fm.got.filter(function (x) { return x !== n; }); P.dia -= e.c; P.tdia -= e.c; save(); emit({ t: 'p' });
  }
  function fmReady() { return P.fm && P.fm.l ? P.fm.l.filter(function (x) { return (P.friends || 0) >= x[0] && P.fm.got.indexOf(x[0]) < 0; }).length : 0; }
  /* v319 漂流寶物：點下去先加到畫面，後台回覆時拿掉暫加的，改用後台的數字 */
  var DP = {};
  function dpBump(t, n) { if (t === 'd') { P.dia = (P.dia || 0) + n; P.tdia = (P.tdia || 0) + n; } else { P.bal = (P.bal || 0) + n; P.earned = (P.earned || 0) + n; } }
  function dropAdd(id, t) { DP[id] = { t: t, code: P.code }; dpBump(t, 1); save(); emit(t === 'd' ? { t: 'p' } : { t: 'add', n: 1 }); }
  function dropDone(id) { var e = DP[id]; delete DP[id]; if (e && e.code === P.code) { dpBump(e.t, -1); return true; } return false; }
  function dropUndo(id) { if (dropDone(id)) { save(); emit({ t: 'p' }); } }
  function dropN(t) { return Object.keys(DP).filter(function (k) { return DP[k].t === t && DP[k].code === P.code; }).length; }
  function dpKeep() { Object.keys(DP).forEach(function (k) { if (DP[k].code === P.code) dpBump(DP[k].t, 1); }); }
  function apply(p) {
    if (!p) return;
    P.code = p.code; P.nick = p.nick; P.bal = p.bal; P.earned = p.earned; P.streak = p.streak; P.admin = !!p.admin; P.qa = p.qa || [];
    ['av', 'fid', 'bag', 'dia', 'tres', 'tdia', 'today', 'grd', 'gLast', 'trades', 'tradeMax', 'swaps', 'swapMax', 'diaSells', 'diaSellMax', 'buys', 'buyMax', 'diaBuyMax', 'bbag', 'bsell', 'bsellIv', 'bcol', 'bhm', 'bt', 'bin', 'unread', 'friends', 'fl', 'veg', 'score', 'open', 'annSeen', 'ann', 'dr', 'drMax', 'qs', 'qDia', 'fm', 'ship', 'cd', 'pg', 'starterGuide', 'gpend'].forEach(function (k) { if (p[k] !== undefined) P[k] = p[k]; });
    if (p.cd !== undefined) P.cdT = Date.now();
    if (p.qs !== undefined) qpKeep();
    if (p.fm !== undefined) fpKeep();
    dpKeep();
    save(); emit({ t: 'sync' });
  }

  /* ---------- 呼叫試算表（長文字用 POST） ---------- */
  var READ_ONLY = { guards: 1, glog: 1, me: 1, login: 1, island: 1, isles: 1, top: 1, msgs: 1, mimg: 1, visitors: 1, visall: 1, friends: 1, anns: 1, voyage: 1, drops: 1, isl: 1, unread: 1 };
  /* v328：伺服器排不到寫入鎖（busy）時什麼都還沒寫入，在背後最多再送 4 次；閒置時的自動同步只再送 1 次、也不提示 */
  var BUSY_WAIT = [1500, 3000, 6000, 10000], busyTip = 0;
  function call(o, post, n) {
    n = n || 0;
    return send(o, post).then(function (j) {
      if (!j || j.ok || j.err !== 'busy' || n >= (o.idle ? 1 : BUSY_WAIT.length)) return j;
      if (!o.idle && Date.now() - busyTip > 30000) { busyTip = Date.now(); toast('⏳ 後台有點塞車，正在幫你重送…'); }
      return new Promise(function (ok) { setTimeout(ok, BUSY_WAIT[n] + Math.random() * 800); }).then(function () { return call(o, post, n + 1); });
    });
  }
  function send(o, post, retried) {
    var req = post ? fetch(API, { method: 'POST', body: JSON.stringify(o), cache: 'no-store' })
      : fetch(API + '?q=' + encodeURIComponent(JSON.stringify(o)), { cache: 'no-store' });
    return req.then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
      .catch(function (e) {
        // 只讀的查詢偶爾遇到 Google 忙線，等一下自動再試一次
        if (retried || !READ_ONLY[o.a]) throw e;
        return new Promise(function (ok) { setTimeout(ok, 900); }).then(function () { return send(o, post, true); });
      });
  }
  /* 帶登島碼呼叫，自動更新錢包；登島碼失效就登出 */
  function api(o, post) {
    var requestedCode = P.code; o.code = requestedCode;
    return call(o, post).then(function (j) {
      if (P.code !== requestedCode) return j;
      if (o.a === 'drop') { if (j && j.p) delete DP[o.s + ':' + o.k]; else dropUndo(o.s + ':' + o.k); }
      if (j && j.p) apply(j.p);
      if (j && !j.ok && j.err === 'nocode') { logout(); toast('請重新登島'); }
      if (j && j.add && o.a !== 'drop') emit({ t: 'add', n: j.add });
      return j;
    });
  }
  var ERR = {
    short: '暱稱至少要 2 個字', taken: '這個暱稱已經有人用了，換一個吧', reserved: '這個暱稱保留給站長，換一個吧',
    nocode: '找不到這組登島碼，請再確認一次',
    pgnot: '累積拿滿 5 枚金幣才能領提示詞禮物包',
    building: '這項還在施工中，等蓋好才能再蓋', owned: '這艘船你已經有了', notown: '你還沒有這艘船', nocoin: '金幣不夠喔',
    noinv: '封測期間要有邀請碼才能登島，請向蘋果爸索取一組', badinv: '邀請碼不正確，請再確認一次（英文字母和數字）', invfull: '這組邀請碼名額已滿（每組限 2 位），請向蘋果爸索取新的一組', bad: '資料有誤，請重新整理後再試',
    nofid: '找不到這個海島編號，請再確認一次', self: '這是你自己的海島編號喔', fmax: '好友最多 50 位',
    notfriend: '要先互加好友才行', gifted: '今天已經送過這位好友了，明天再送', few: '數量不夠喔',
    trademax: '今天的兌換次數用完了，明天再來', nobeast: '神獸收藏裡沒有這隻了', noinherit: '親密度傳承已經取消了，隨時都能換神獸來練，請重新整理網頁', shoponly: '換資源改到 🏪 商店島了，請重新整理網頁', nogift: '這份神獸禮物已經處理過或退回了', binfull: '對方還有 10 份神獸禮物沒處理，等他處理完再送', noshard: '碎片不夠，要同一隻神獸的頭、身、腳各一片', nobfruit: '沒有神獸果了：神獸試煉島、扭蛋島、拉霸都拿得到', bfedmax: '這隻神獸今天已經吃了 2 顆神獸果，明天再餵', gamecool: '太快了，休息幾秒再試', gachamax: '今天 3 次扭蛋抽完了，明天再來', swapmax: '今天的物資互換次數用完了（每天 5 次），明天再來', diamax: '今天的鑽石換金幣次數用完了（每天 3 次），明天再來', buymax: '今天買這樣東西的次數用完了，明天再來', notemax: '今天的悄悄話已經用完了，明天再聊',
    busy: '伺服器忙線中，請稍等一下再試', likeself: '不能幫自己按讚喔', likefast: '按太快了，等一下再按', likemax: '今天按讚次數用完了，明天再來', msgshort: '留言至少要 2 個字', imgbad: '圖片格式不對或太大，換一張試試', imgfail: '圖片存檔失敗，請稍後再試', msgmax: '今天的留言次數用完了，明天再來', admin: '只有站長可以這樣做',
    tired: '這一回合採完了，休息一下再來', closed: '這座島的資源剛消失了，每 20 分鐘會隨機換一批，到地圖上找有徽章的島吧', empty: '這座島今天的物資被採光了，明天會再長出來',
    gemday: '今天的萃取次數用完了，明天再來', nogem: '寶石不夠', needaw: '要先讓神獸覺醒，才能萃煉', noshield: '結界砂已經改成萃取五行寶石，不能撒在守護島上了',
    maxed: '已經蓋到最高級了', nobm: '這份滿級獎勵已經領過了', needland: '要先擴地才能升級（擴地後上限會提高）', needship: '要先在 🏪 商店島買到指定的船', needmax: '要先把小屋、噴水池、瞭望塔升到這塊地的最高等級', bigbusy: '擴地和五行神殿一次只能施工一項', nobeast2: '小島上沒有這隻神獸', gtmax: '這座島今天的挑戰次數用完了，明天再來', gbusy: '這隻神獸正在守護別的島，等守護結束才能再派', gbeastday: '這隻神獸今天已經守護過了，明天再派牠出門', gdaymax: '今天的守護名額用完了（每天最多 4 座守護島＋1 座指令百科島），明天再來', nosplit2: '靈脈試煉（分靈）已經取消了，現在每隻神獸每天守護 1 次', noretry: '守護試煉每天只能考 1 次，明天再來', splitlv: '神獸等級不夠，還不能做靈脈試煉', splitaw: '要先讓神獸覺醒，才能分靈第 3 隻', gcool: '你剛卸任這座島，過一會兒才能再挑戰', gmine: '你已經在守護這座島了', shielded: '這座島正在五行結界中，暫時不能挑戰', noqbank: '這座島的題庫還在準備中', noguard: '這座島沒有守護', nopaper: '找不到考卷，請重新開始試煉', gexpired: '考試時間已經超過了，請重新挑戰', nogpend: '目前沒有可以領的守護獎勵', notguard: '你沒有在守護這座島', sandlv: '守護的神獸要 Lv5 以上才能撒結界砂', shielded2: '這座島已經有結界了', nosand: '✨ 結界砂不夠', sandmax: '今天撒結界砂的次數用完了', sandisles: '同時最多只能保護 2 座島', fishmax: '今天的釣魚次數用完了，升級釣魚碼頭可以多釣幾次', cooking: '料理小屋正在煮，等煮好再煮下一道', needlv: '設施等級不夠，先升級', jobbusy: '手上的案子還沒交稿', jobmax: '今天已經接滿案子了，明天再來', claimed: '這個獎勵已經領過了', cxno: '還沒集滿，繼續收集吧', needtemple: '五行神殿等級不夠，先到我的小島升級神殿', twnob: '這場戰鬥已經結束了', tw5: '要集滿 5 種神獸才能挑戰五行塔', tw3: '要有 3 種神獸才能挑戰五行塔', twlock: '今天已經出戰過，這 3 隻神獸要到明天 0 點才能換', twonlyhard: '這層只能選困難題', twnoeasy: '這隻魔王不能選簡單題', twtop: '你已經登頂第 100 層了！', awlv: '神獸要到 Lv10 才能覺醒', beastonly: '這道料理只有神獸能吃', needbeast: '要先收集更多種神獸，才能升級五行神殿', planted: '這塊田已經種了東西', notyet: '還沒長好喔，再等等', nohouse: '要先蓋小屋才能領養寵物',
    petowned: '這種動物已經領養過了', petmax: '小屋住滿了，升級小屋就能多養一隻', nocoin: '金幣不夠喔', petfull: '牠已經吃得飽飽的了', patted: '今天已經摸過牠了',
    watered: '今天已經幫他澆過水了', nocrop: '他的田裡現在沒有在長的菜', closed: '這座島的主人沒有開放參觀', nodrop: '這個寶物已經被海浪沖走了', chestmax: '今天的寶箱都撿完了，明天再來', chestidle: '要在島上有動作才撿得到寶箱', got: '你已經領過了', dropmax: '今天撿到的寶物夠多了，明天再來', notyet: '這個任務還沒完成喔', annshort: '公告內容至少要 2 個字'
  };
  function errText(j) {
    if (!j) return ERR.bad;
    if (j.err === 'cool') return '休息一下，' + j.wait + ' 秒後再採集';
    if (j.err === 'rest') return '這一回合採完了，休息 ' + Math.ceil(j.wait / 60) + ' 分鐘後可以再採';   // v108
    if (j.err === 'needhouse') return '要先把小屋升到 Lv' + j.need + ' 才能擺';   // v103
    if (j.err === 'twwait') return '3 隻神獸都倒下了，明天 0 點全隊的心（血量）回滿再挑戰';   // v200
    if (j.err === 'msgcool') return '留言太快了，' + j.wait + ' 秒後再試';
    if (j.err === 'few' && j.miss && Object.keys(j.miss).length) {
      var N = { fruit: '🍎 水果', iron: '🔩 鐵礦', wood: '🪵 木材', stone: '🪨 石頭', dia: '💎 鑽石' };
      return '材料不夠，還缺 ' + Object.keys(j.miss).map(function (k) { return (N[k] || k) + ' ×' + j.miss[k]; }).join('、');
    }
    return ERR[j.err] || ERR.bad;
  }
  var AVATARS = ['🐱', '🐶', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🐧', '🦉', '🐢'];
  var RES = { fruit: ['🍎', '水果', '果園島'], iron: ['🔩', '鐵礦', '礦山島'], wood: ['🪵', '木材', '森林島'], stone: ['🪨', '石頭', '採石島'] };
  var RES_KEYS = ['fruit', 'iron', 'wood', 'stone'];
  function av(x) { return esc(x && x.av ? x.av : '🙂'); }
  function netFail() { toast('⚠️ 暫時連不上金幣小島，請稍後再試'); }

  /* ---------- 送金幣 ---------- */
  function earn(kind, msg, key) {
    if (!P.code) return Promise.resolve(0);
    return call({ a: 'earn', k: kind, code: P.code, key: key }).then(function (j) {
      if (!j.ok) { if (j.err === 'nocode') logout(); return 0; }
      apply(j.p);
      if (j.add) { emit({ t: 'add', n: j.add }); toast('🪙 +' + j.add + '　' + msg); }
      return j.add;
    }).catch(function () { return 0; });
  }
  function daily() {
    if (!P.code) return Promise.resolve();
    return call({ a: 'daily', code: P.code }).then(function (j) {
      if (!j.ok) { if (j.err === 'nocode') logout(); return; }
      apply(j.p);
      if (j.add) { emit({ t: 'add', n: j.add }); toast('🪙 +' + j.add + '　' + (j.p.streak > 1 ? '每日登島（連續 ' + j.p.streak + ' 天）' : '每日登島') + (j.sdia ? '・連續滿 ' + j.p.streak + ' 天，送 💎' + j.sdia + '！' : '')); }
      if (j.cmprize) { var cmz = j.cmprize, cg = cmz.got || {}, CN = { wood: '🪵 木材', stone: '🪨 石頭', iron: '🔩 鐵礦', fruit: '🍎 水果', bfruit: '🍑 神獸果', sand: '✨ 五行結界砂' };   // v352 上週闖關島前 3 名
        setTimeout(function () { toast('🗺️ 上週闖關島第 ' + cmz.rk + ' 名的獎勵：' + Object.keys(cg).map(function (k) { return (CN[k] || k) + ' ×' + cg[k]; }).join('、') + '，已放進背包'); }, 7400); }
      if (j.cadprize) { var cz2 = j.cadprize; setTimeout(function () { toast('🎓 上週 CAD 總積分第 ' + cz2.rk + ' 名（' + cz2.p + ' 分）' + (cz2.rk === 1 ? '👑 冠軍' : '') + '！獎勵 💎' + cz2.dia + ' 已發放'); }, 5800); }   // v150
      if (j.twprize) { var tz = j.twprize; setTimeout(function () { toast('🏯 上週五行塔第 ' + tz.rk + ' 名（' + (tz.up != null ? '往上爬 ' + tz.up + ' 層，到' : '') + '第 ' + tz.fl + ' 層）' + (tz.rk === 1 ? '👑 冠軍' : '') + '！獎勵 💎' + tz.dia + ' 已發放'); }, 4200); }   // v149
      if (j.cwprize) { var cz = j.cwprize, g = cz.got || {}, NM = { dia: '💎', coin: '🪙', bfruit: '🍑', wood: '🪵', stone: '🪨', iron: '🔩' };   // v122 上週能力試煉名次獎勵
        setTimeout(function () { toast('🏆 上週能力試煉第 ' + cz.rk + ' 名（' + cz.b + ' / 20）！獎勵已發放：' + Object.keys(g).map(function (k) { return (NM[k] || k) + ' ' + g[k]; }).join('、')); }, 2600); }
    }).catch(function () {});
  }
  /* v77 新悄悄話：網頁開著、人在畫面上時每 60 秒問一次（只讀、很輕），有新的就跳通知、更新紅點；背包開著就順便刷新收件匣 */
  var INBOX_LIVE = null;
  function unreadPoll() {
    setInterval(function () {
      if (!P.code || (document.visibilityState && document.visibilityState !== 'visible')) return;
      var c0 = P.code;
      call({ a: 'unread', code: c0 }).then(function (j) {
        if (!j || !j.ok || P.code !== c0) return;
        var n = num(j.unread), was = num(P.unread);
        if (n === was) return;
        P.unread = n; save(); emit({ t: 'sync' });
        if (n > was) { toast('✉️ 你有 ' + n + ' 則新悄悄話，打開背包看看'); if (INBOX_LIVE) INBOX_LIVE(); }
      }).catch(function () {});
    }, 60000);
  }
  function online() {
    var tick = 15000;
    setInterval(function () {
      if (!P.code || (document.visibilityState && document.visibilityState !== 'visible')) return;
      var t = today();
      if (P.onl.d !== t) P.onl = { d: t, ms: 0, n: 0 };
      if (P.onl.n >= ONLINE_MAX) return;
      P.onl.ms += tick;
      if (P.onl.ms >= ONLINE_MS * (P.onl.n + 1)) { P.onl.n++; save(); earn('online', '在島上待滿 ' + (5 * P.onl.n) + ' 分鐘'); }
      else save();
    }, tick);
  }
  /* ---------- v72 寶箱：網頁開著＋3 分鐘內有點擊／觸控／捲動／按鍵才算在線；累計 15 分鐘就有一個寶箱漂到地圖上隨機一座島（首頁畫，位置存在 k）。
     離開 30 分鐘以上再回來算新來訪，只要 5 分鐘（常來的人機會多）；每天最多 4 個，伺服器再檢查一次 ---------- */
  var CK_KEY = 'cw-chest', CK_TICK = 15000, CK_IDLE = 180000, CK_VISIT = 1800000, CK_FIRST = 5 * 60000, CK_EVERY = 15 * 60000, CK_MAX = 6;
  var ckAct = Date.now(), ckBusy = false;
  ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(function (ev) { addEventListener(ev, function () { ckAct = Date.now(); }, { passive: true, capture: true }); });
  function num(x) { return Number(x) || 0; }
  function ckGet() {
    var s = null, t = today(); try { s = JSON.parse(localStorage.getItem(CK_KEY) || 'null'); } catch (e) {}
    if (!s || s.d !== t) s = { d: t, n: 0, ms: 0, need: CK_FIRST, last: s ? num(s.last) : 0, up: false, id: '', k: '' };
    return s;
  }
  function ckSave(s) { try { localStorage.setItem(CK_KEY, JSON.stringify(s)); } catch (e) {} }
  function ckTick() {
    if (!P.code || (document.visibilityState && document.visibilityState !== 'visible')) return;
    var now = Date.now(); if (now - ckAct > CK_IDLE) return;   // 閒置（掛網）不累計
    var s = ckGet();
    if (now - num(s.last) > CK_VISIT && s.need - s.ms > CK_FIRST) s.ms = s.need - CK_FIRST;   // 新來訪：只要再 5 分鐘
    s.last = now;
    if (s.n < CK_MAX && !s.up) {
      s.ms += CK_TICK;
      if (s.ms >= s.need) {
        s.up = true; s.k = ''; ckSave(s); emit({ t: 'chest' });
        toast(window.CHEST_MAP ? '🎁 有寶箱漂到地圖上的某座島了，快去找找！' : '🎁 有寶箱漂到島嶼地圖上了，回地圖找找看！');
        return;
      }
    }
    ckSave(s);
  }
  var CK_NAME = { coin: ['🪙', '金幣'], wood: ['🪵', '木材'], iron: ['🔩', '鐵礦'], stone: ['🪨', '石頭'], dia: ['💎', '鑽石'] }, CK_PART = { head: '頭', body: '身', foot: '腳' };
  function ckText(c) { return c.k === 'shard' ? '🧩 ' + (c.name || '神獸') + '的' + (CK_PART[c.part] || '') + '碎片 ×1' : (CK_NAME[c.k] || ['🎁', ''])[0] + ' ' + (CK_NAME[c.k] || ['', '資源'])[1] + ' ×' + c.n; }
  /* 打開寶箱：回傳 {ok, chest, text, n, max} 或 {ok:false, msg}；畫面由地圖頁決定怎麼顯示 */
  function ckOpen() {
    if (ckBusy) return Promise.resolve({ ok: false, busy: 1 });
    if (!P.code) return Promise.resolve({ ok: false, msg: '請先登島' });
    ckBusy = true;
    var s = ckGet(); if (!s.id) { s.id = 'ck-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); ckSave(s); }
    var id = s.id;
    function go(retry) {
      return api({ a: 'chest', id: id }).then(function (j) {
        if (j && !j.ok && j.err === 'chestidle' && !retry) return api({ a: 'me' }).then(function () { return go(true); });   // 剛剛有點擊：先回報在線再開一次
        return j;
      });
    }
    return go(false).then(function (j) {
      ckBusy = false; var s = ckGet();
      if (j && j.ok && j.chest) {
        s.n = num(j.ck && j.ck.n); s.up = false; s.ms = 0; s.need = CK_EVERY; s.id = ''; s.k = ''; ckSave(s); emit({ t: 'chest' });
        return { ok: true, chest: j.chest, text: ckText(j.chest), n: s.n, max: CK_MAX };
      }
      if (j && j.err === 'chestmax') { s.n = CK_MAX; s.up = false; s.id = ''; s.k = ''; ckSave(s); emit({ t: 'chest' }); return { ok: false, msg: ERR.chestmax }; }
      if (j && j.err === 'chestwait') return { ok: false, msg: '寶箱還在漂過來，' + Math.max(1, Math.ceil(num(j.wait) / 60)) + ' 分鐘後再打開' };
      return { ok: false, msg: errText(j) };
    }, function () { ckBusy = false; return { ok: false, msg: '網路不穩，等一下再打開寶箱' }; });
  }
  function chest() { setInterval(ckTick, CK_TICK); if (ckGet().up) emit({ t: 'chest' }); }
  function read(href) {
    if (!href || !P.code) return;
    var m = String(href).match(/([^\/]+\/t\d+)\//);
    href = m ? m[1] : String(href);
    var t = today();
    if (P.rd.d !== t) P.rd = { d: t, seen: [], n: 0 };
    if (P.rd.seen.indexOf(href) >= 0) return;
    P.rd.seen.push(href); save();
    // 隱藏優惠：看文章有機率撿到鑽石（說明裡不寫；中獎才會跳提示）
    call({ a: 'readres', code: P.code, key: href }).then(function (j) {
      if (!j || !j.ok) { if (j && j.err === 'nocode') logout(); return; }
      apply(j.p);
      if (j.got && j.got.dia) toast('🎁 隱藏優惠！看文章時撿到 💎 鑽石 +' + j.got.dia);
    }).catch(function () {});
    if (P.rd.seen.length % READ_EVERY === 0 && P.rd.n < READ_MAX) {
      if (Math.random() < 0.7) { P.rd.n++; save(); earn('read', '爬文好運（今天第 ' + P.rd.seen.length + ' 篇）'); }
      else toast('🍀 看了 ' + P.rd.seen.length + ' 篇，這次沒抽中金幣，再看 2 篇再抽一次');
    }
  }
  function logout() { P = blank(); save(); emit({ t: 'logout' }); }

  /* ---------- 介面 ---------- */
  var CSS =
    '.cw-toast{position:fixed;left:50%;top:calc(70px + env(safe-area-inset-top));transform:translate(-50%,-20px);z-index:9999;padding:10px 18px;border-radius:999px;background:rgba(3,42,60,.95);border:2px solid #ffd166;color:#fff8e7;font:700 16px/1.4 "Noto Sans TC",sans-serif;opacity:0;transition:.3s;pointer-events:none;max-width:92vw;text-align:center}' +
    '.cw-toast.on{opacity:1;transform:translate(-50%,0)}' +
    '.cw-ov{position:fixed;inset:0;z-index:9998;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(2,20,32,.72)}' +
    '.cw-box{width:100%;max-width:420px;max-height:86vh;overflow:auto;padding:22px 20px 18px;border-radius:22px;background:#0b4660;border:2px solid #ffd166;color:#fff8e7;font:16px/1.6 "Noto Sans TC",sans-serif;text-align:center;box-shadow:0 18px 40px rgba(0,0,0,.5)}' +
    '.cw-box h3{margin:4px 0 8px;font-size:22px;font-weight:900}.cw-box p{margin:6px 0}.cw-ic{font-size:46px;line-height:1.1}' +
    '.cw-box small{display:block;color:#b9d8e4;font-size:15px;line-height:1.5;margin-top:10px}.cw-box small a,.cw-box p a{color:#7fd8ff}' +
    '.cw-in{width:100%;box-sizing:border-box;margin:10px 0 4px;padding:12px 14px;border-radius:14px;border:2px solid #ffd166;background:#06344a;color:#fff;font:700 18px "Noto Sans TC",sans-serif;text-align:center}' +
    '.cw-in.code{letter-spacing:.3em;text-transform:uppercase;font-size:22px}' +
    '.cw-err{color:#ffb4b4;font-size:15px;min-height:20px}' +
    '.cw-row{display:flex;gap:10px;justify-content:center;margin-top:12px;flex-wrap:wrap}' +
    '.cw-row.cw-fl{position:sticky;bottom:-8px;z-index:6;justify-content:flex-start;margin:12px -6px -8px;padding:0 0 8px;pointer-events:none}.cw-row.cw-fl .cw-b{pointer-events:auto;min-width:0;padding:8px 18px;font-size:15px;box-shadow:0 6px 18px rgba(0,0,0,.55)}' +   // 背包、排行榜的關閉：一直浮在左下角
    '.cw-b{min-width:110px;padding:11px 18px;border-radius:999px;border:2px solid #ffd166;background:transparent;color:#fff8e7;font:900 16px "Noto Sans TC",sans-serif;cursor:pointer}' +
    '.cw-b.p{border-color:transparent;background:linear-gradient(135deg,#ffb347,#ff5e62);color:#fff}.cw-b[disabled]{opacity:.6}' +
    '.cw-code{display:inline-block;margin:8px 0;padding:8px 18px;border-radius:14px;background:#06344a;border:2px dashed #ffd166;font:900 30px/1.3 Consolas,monospace;letter-spacing:.25em;color:#ffd166}' +
    '.cw-lb{list-style:none;margin:12px 0 0;padding:0;text-align:left}' +
    '.cw-lb li{display:flex;align-items:center;gap:10px;padding:8px 12px;margin-bottom:6px;border-radius:12px;background:rgba(255,255,255,.06)}' +
    '.cw-lb li.me{background:rgba(255,209,102,.2);outline:1.5px solid #ffd166}' +
    '.cw-lb li[data-sail]{cursor:pointer;transition:background .15s}.cw-lb li[data-sail]:hover{background:rgba(255,255,255,.13)}.cw-lb .go{flex:none;font-size:15px;opacity:.75}' +
    '.cw-lb .r{flex:none;width:30px;font-weight:900;text-align:center}.cw-lb .n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cw-lb .c{flex:none;font-weight:900;color:#ffd166}' +
    '.cw-me{margin-top:12px;padding-top:10px;border-top:1px solid rgba(255,255,255,.15);font-size:15px;color:#ffe2a8}' +
    '.cw-vis{margin:8px 0 12px;padding:9px 12px;border-radius:14px;background:rgba(3,42,60,.55);border:1px solid rgba(255,209,102,.35);color:#fff8e7;font:15px/1.6 "Noto Sans TC",sans-serif}' +
    '.cw-vis summary{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:44px;margin:-9px -12px;padding:4px 14px;cursor:pointer;list-style:none;border-radius:14px}.cw-vis summary::-webkit-details-marker{display:none}.cw-vis summary::after{content:"▾";color:#ffd166;font-size:20px;line-height:1}.cw-vis details[open] summary::after{transform:rotate(180deg)}.cw-vis details>div{margin-top:12px}' +
    '.cw-vis b{color:#ffd166}.cw-vis i{display:inline-block;font-style:normal;margin:3px 4px 0 0;padding:1px 9px;border-radius:999px;background:rgba(255,255,255,.1);font-size:14px}.cw-vis i small{opacity:.7;margin-left:4px;font-size:13px}' +
    '.cw-link{background:none;border:0;color:#7fd8ff;text-decoration:underline;cursor:pointer;font:inherit;padding:0 4px}' +
    '.cw-box.wide{max-width:480px}' +
    '.cw-avs{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px 0 4px}' +
    '.cw-avs button{font-size:34px;line-height:1;padding:10px 0;border-radius:16px;border:2px solid rgba(255,255,255,.15);background:rgba(255,255,255,.06);cursor:pointer}' +
    '.cw-avs button.on{border-color:#ffd166;background:rgba(255,209,102,.22)}' +
    '.cw-an{margin:0 0 8px!important;font-size:16px}.cw-an b{font-size:26px;color:#ffd166}.cw-at{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-bottom:10px}.cw-at button,.cw-ag button{padding:8px 2px;border:1.5px solid rgba(255,209,102,.3);border-radius:12px;background:rgba(255,255,255,.06);color:#fff8e7;font:700 16px "Noto Sans TC",sans-serif;line-height:1.35;text-align:center;cursor:pointer}.cw-at i,.cw-ag i{display:block;font-style:normal;font-size:24px}.cw-at small,.cw-ag small{display:block;margin:0;font-size:15px;opacity:1}.cw-at .on{background:#ffd166;color:#3b2500}.cw-at .on small{color:#3b2500}.cw-ag{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.cw-ag b{display:block;font-size:15px}.cw-ag button:not(.ok){border-style:dashed}.cw-ag button:not(.ok) i{filter:grayscale(1);opacity:.55}.cw-ag .ok{background:rgba(255,209,102,.2);border-color:#ffd166}.cw-ag .sel{outline:3px solid #7fe0ff}.cw-ad{margin-top:10px;padding:12px;border-radius:12px;background:rgba(0,0,0,.25);text-align:left;font-size:16px}.cw-ad p{margin:4px 0!important;text-align:left}.cw-ad>button{display:block;margin:8px 0 0 auto;font-size:16px}.cw-as{display:block;margin-top:8px}.cw-aem{padding:14px;font-size:16px}' +
    '.cw-tabs{display:flex;gap:6px;justify-content:center;margin:6px 0 2px;flex-wrap:wrap}' +
    '.cw-tabs button{padding:7px 14px;border-radius:999px;border:1.5px solid rgba(255,209,102,.5);background:transparent;color:#fff8e7;font:800 16px "Noto Sans TC",sans-serif;cursor:pointer}' +
    '.cw-tabs button.on{background:#ffd166;color:#3a1a08;border-color:#ffd166}' +
    '.cw-lb .lbtg{display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;gap:3px 4px;margin-top:3px;white-space:nowrap}.cw-lb .on,.cw-lb .fr{display:inline-block;padding:0 6px;border-radius:999px;font-size:15px;font-weight:700;line-height:1.5}.cw-lb .on{background:rgba(74,222,128,.18);color:#86efac}.cw-lb .fr{background:rgba(196,181,253,.2);color:#ddd6fe}.cw-lb li.frd{box-shadow:inset 3px 0 0 #a78bfa}' +
    '.cw-lb .a{flex:none;font-size:22px;width:28px;text-align:center}.cw-lb .s{display:block;font-size:15px;color:#b9d8e4;font-weight:400}' +
    '.cw-lb .bsl{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;white-space:normal}.cw-lb .bsl i{font-style:normal;padding:1px 8px;border-radius:8px;background:rgba(255,255,255,.09);font-size:15px;line-height:1.6;color:#cfe6ef}.cw-lb .bsl b{color:#ffd166;font-weight:700;white-space:nowrap}.cw-lb .bsl u{text-decoration:none;white-space:nowrap}' +
    '.cw-sec{margin-top:14px;padding:12px;border-radius:16px;background:rgba(255,255,255,.05);border:1px solid rgba(255,209,102,.25);text-align:left}' +
    '.cw-sec h4{margin:0 0 8px;font-size:16px;color:#ffd166}' +
    '.cw-bag{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;text-align:center}' +
    '.cw-bag div{padding:8px 2px;border-radius:12px;background:rgba(0,0,0,.2)}.cw-bag i{display:block;font-style:normal;font-size:24px}.cw-bag b{display:block;font-size:17px;color:#ffd166}.cw-bag small{margin:0;font-size:15px;color:#b9d8e4}' +
    '.cw-trade{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px}' +
    /* v218 背包分頁 */
    '.cw-tabs{display:flex;gap:6px;overflow-x:auto;position:sticky;top:-22px;z-index:7;margin:6px -20px 0;padding:8px 14px;background:#0b4660;border-bottom:1px solid rgba(255,209,102,.25);scrollbar-width:none}.cw-tabs::-webkit-scrollbar{display:none}' +
    '.cw-tabs.cw-tin{position:static;margin:0 0 10px;padding:0;background:none;border:0}' +
    '.cw-tabs button{flex:0 0 auto;padding:7px 12px;border-radius:999px;border:1.5px solid rgba(255,209,102,.4);background:rgba(255,255,255,.06);color:#fff8e7;font:700 16px "Noto Sans TC",sans-serif;cursor:pointer;white-space:nowrap}.cw-tabs button.on{background:#ffd166;color:#3b2500;border-color:#ffd166}.cw-tabs.cw-t3{display:grid;grid-template-columns:repeat(3,max-content);justify-content:center}.cw-t3 button{padding:7px 10px}' +
    '.cw-pl{display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid rgba(255,255,255,.1)}.cw-pl:first-of-type{border-top:0}.cw-pl>i{flex:0 0 46px;width:46px;height:46px;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:30px}.cw-pl>i svg{width:46px;height:46px}.cw-pl b{color:#ffd166}.cw-pl small{display:block;margin:0;font-size:15px;color:#b9d8e4}' +
    /* v235 背包的神獸數值卡 */
    '.cw-bst{padding:12px 0;border-top:1px solid rgba(255,255,255,.1)}.cw-bst:first-of-type{border-top:0}.cw-bst .cw-pl{padding:0;border:0}.cw-bst .cw-pl>i{flex-basis:72px;width:72px;height:60px;font-size:46px}.cw-star{display:block;color:#ffd166;font-size:15px;letter-spacing:2px;line-height:1.5}.cw-star em{font-style:normal;opacity:.3}' +
    '.cw-bar{height:9px;margin:3px 0 7px;border-radius:99px;background:rgba(0,0,0,.35);overflow:hidden}.cw-bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#4ade80,#b6ff8a)}.cw-bar.af i{background:linear-gradient(90deg,#ff8fb1,#ffc1d6)}' +
    '.cw-ln{display:flex;justify-content:space-between;gap:8px;margin-top:6px;font-size:15px;color:#b9d8e4}.cw-ln b{color:#fff8e7;font-size:15px}.cw-kv{display:grid;grid-template-columns:1fr 1fr;gap:4px 14px;font-size:15px;color:#b9d8e4}.cw-kv span{display:flex;justify-content:space-between}.cw-kv b{color:#fff8e7}' +
    '.cw-shd{display:grid;grid-template-columns:minmax(104px,1.9fr) repeat(4,1fr);gap:4px;text-align:center;font-size:15px}.cw-shd>*{display:flex;align-items:center;justify-content:center;min-height:42px;padding:3px 2px;border-radius:9px;background:rgba(0,0,0,.2)}.cw-shd .h{min-height:0;background:none;color:#b9d8e4;font-size:15px}.cw-shd .z{opacity:.35}.cw-shd b{color:#ffd166}.cw-shd .n{flex-wrap:wrap;gap:0 4px}.cw-shd .n em{font:20px/1.2 sans-serif}.cw-shd .n .cw-tag{margin:0}.cw-shd .s{background:rgba(255,209,102,.14)}' +
    '.cw-tag{display:inline-block;margin-left:4px;padding:0 7px;border-radius:999px;font:700 12.5px/19px sans-serif;background:rgba(255,209,102,.18);color:#ffd166}.cw-tag.sh{background:rgba(240,171,252,.2);color:#f5d0fe}' +
    '.cw-gem{display:grid;grid-template-columns:64px repeat(5,1fr);gap:4px;text-align:center;font-size:15px}.cw-gem>*{padding:6px 2px;border-radius:9px;background:rgba(0,0,0,.2)}.cw-gem .h{background:none;color:#b9d8e4;font-size:13px}.cw-gem .z{opacity:.35}.cw-gem b{color:#ffd166}' +
    '.cw-trade button{padding:8px 6px;border-radius:12px;border:1.5px solid rgba(255,209,102,.45);background:rgba(255,209,102,.08);color:#fff8e7;font:700 16px "Noto Sans TC",sans-serif;cursor:pointer}' +
    '.cw-trade button[disabled]{opacity:.45;cursor:default}' +
    '.cw-fid{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.cw-fid b{font:900 20px Consolas,monospace;letter-spacing:.12em;color:#ffd166}' +
    '.cw-mini{padding:5px 12px;border-radius:999px;border:1.5px solid rgba(255,209,102,.6);background:transparent;color:#fff8e7;font:700 16px "Noto Sans TC",sans-serif;cursor:pointer}' +
    '.cw-mini.p{background:#ffd166;color:#3a1a08;border-color:#ffd166}.cw-mini[disabled]{opacity:.4;cursor:default}' +
    '.cw-add{display:flex;gap:6px;margin-top:8px}.cw-add input{flex:1;min-width:0;margin:0;padding:8px 10px;font-size:16px;letter-spacing:.12em;text-transform:uppercase}' +
    '.cw-fr{display:flex;flex-direction:column;gap:6px;margin-top:8px}' +
    '.cw-fr>div{padding:9px 10px;border-radius:12px;background:rgba(0,0,0,.2)}' +
    '.cw-fr .h{display:flex;align-items:center;gap:8px}.cw-fr .h i{font-style:normal;font-size:24px}.cw-fr .h b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.cw-fr .d{font-size:15px;color:#b9d8e4;margin:3px 0 6px}.cw-fr .k{display:flex;gap:6px;flex-wrap:wrap}' +
    '.cw-pager{display:flex;align-items:center;justify-content:center;gap:12px;margin-top:10px}.cw-pager small{margin:0;font-size:15px}' +
    '.cw-pwrow{background:rgba(255,209,102,.14);border:1.5px dashed #ffd166;border-radius:12px;padding:8px 12px;word-break:break-all}.cw-pw{font:700 1.05em ui-monospace,Consolas,monospace;background:rgba(0,0,0,.25);padding:2px 8px;border-radius:6px;user-select:all;-webkit-user-select:all}.cw-pwc{margin-left:6px;padding:4px 12px;border-radius:999px;border:0;background:#ffd166;color:#3a1a08;font:700 15px "Noto Sans TC",sans-serif;cursor:pointer}' +
    '.cw-note{margin-top:6px;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.07);font-size:15px;line-height:1.5}.cw-note small{display:inline;margin:0;font-size:15px}.cw-note.me{background:rgba(94,234,212,.13);border-left:3px solid #5eead4}.cw-note img{display:block;max-width:100%;max-height:320px;margin-top:6px;border-radius:8px}.cw-pimg{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:6px 0}.cw-pimg img{max-height:60px;border-radius:6px}.cw-pi{position:relative;display:inline-block}.cw-pi em{display:grid;place-items:center;width:60px;height:60px;border-radius:6px;background:rgba(255,255,255,.08);font-style:normal}.cw-pi button{position:absolute;top:-6px;right:-6px;width:22px;height:22px;border-radius:50%;border:0;background:#ef4444;color:#fff;font-weight:900;cursor:pointer;padding:0}.cw-ed{opacity:.75;font-size:13px}' +
    '.cw-dot{display:inline-block;min-width:18px;padding:0 5px;margin-left:4px;border-radius:999px;background:#ff5e62;color:#fff;font:800 13px/18px sans-serif;text-align:center}' +
    '.cw-ta{width:100%;box-sizing:border-box;min-height:70px;margin:6px 0 2px;padding:8px 10px;border-radius:12px;border:1.5px solid #ffd166;background:#06344a;color:#fff;font:15px/1.5 "Noto Sans TC",sans-serif;resize:vertical}' +
    '.cw-q{display:flex;align-items:center;gap:10px;padding:9px 0;border-top:1px solid rgba(255,255,255,.1);text-align:left}.cw-q:first-of-type{border-top:0}' +
    '.cw-q i{font-style:normal;font-size:22px}.cw-q span{flex:1;font-size:15px;line-height:1.5}.cw-q em{font-style:normal;font-size:15px;color:#b9d8e4;white-space:nowrap}.cw-q.got span{opacity:.55;text-decoration:line-through}' +
    '.ann{margin-top:10px;padding:10px 12px;border-radius:14px;background:rgba(255,255,255,.06);border:1px solid rgba(255,209,102,.3);text-align:left}' +
    '.ann.new{border-color:#ffd166;background:rgba(255,209,102,.12)}' +
    '.ann h4{margin:0 0 2px;font-size:17px}.ann h4 em{margin-left:6px;padding:0 7px;border-radius:999px;font-style:normal;font-size:12.5px;background:#ff5e62;color:#fff}' +
    '.ann small{display:block;margin:0 0 6px;font-size:15px;color:#b9d8e4}' +
    '.ann-t{font-size:15px;line-height:1.7;word-break:break-word;overflow-wrap:anywhere}.ann-t a{color:#7fd8ff}' +
    '.ann-k{display:flex;gap:8px;margin-top:8px}.ann-list{max-height:48vh;overflow-y:auto;-webkit-overflow-scrolling:touch;text-align:left;margin-top:8px}';
  function injectCSS() { var st = document.createElement('style'); st.textContent = CSS; (document.head || document.documentElement).appendChild(st); }
  /* v217 遊戲內確認視窗：取代瀏覽器 confirm()（站長：不要跳「kv1012tiger.github.io 顯示」）。
     gameConfirm(訊息, 確定後做什麼, {icon, sub, yes, no, onNo})；gAsk(按鈕, 訊息, 選項)：第一次跳視窗回 false，按確定後重按一次同一顆按鈕，這次回 true */
  var gcCur = null;
  function gcStyle() {
    if (document.getElementById('gc-css')) return;
    var s = document.createElement('style'); s.id = 'gc-css';
    s.textContent = '.gc-ov{position:fixed;inset:0;z-index:20000;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(2,6,23,.62)}' +
      '.gc-box{width:min(92vw,380px);border-radius:22px;padding:20px 18px 16px;background:linear-gradient(160deg,#0f3b5a,#0b2740);border:2px solid #f59e0b;box-shadow:0 18px 50px rgba(0,0,0,.55);color:#f8fafc;text-align:center;animation:gcIn .18s ease-out}' +
      '.gc-ic{font-size:42px;line-height:1;margin-bottom:8px}.gc-msg{font-size:17px;line-height:1.65;font-weight:800;white-space:pre-line;margin:0 0 4px}.gc-sub{font-size:15px;line-height:1.6;color:#fde68a;margin:4px 0 0;white-space:pre-line}' +
      '.gc-bs{display:flex;gap:10px;margin-top:16px}.gc-bs button{flex:1;min-height:50px;border-radius:999px;font-size:17px;font-weight:800;cursor:pointer;border:0;font-family:inherit;touch-action:manipulation}' +
      '.gc-no{background:rgba(148,163,184,.22);color:#e2e8f0;box-shadow:inset 0 0 0 1px rgba(148,163,184,.5)}.gc-yes{background:linear-gradient(90deg,#f59e0b,#ef4444);color:#fff;box-shadow:0 6px 18px rgba(239,68,68,.35)}' +
      '@keyframes gcIn{from{transform:scale(.92);opacity:0}to{transform:none;opacity:1}}@media (prefers-reduced-motion:reduce){.gc-box{animation:none}}';
    document.head.appendChild(s);
  }
  function gameConfirm(msg, onYes, o) {
    o = o || {}; gcStyle(); if (gcCur) gcCur.drop();
    var ov = document.createElement('div'); ov.className = 'gc-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    ov.innerHTML = '<div class="gc-box"><div class="gc-ic">' + (o.icon || '❓') + '</div><p class="gc-msg"></p>' + (o.sub ? '<p class="gc-sub"></p>' : '') +
      '<div class="gc-bs"><button type="button" class="gc-no">' + esc(o.no || '取消') + '</button><button type="button" class="gc-yes">' + esc(o.yes || '確定') + '</button></div></div>';
    ov.querySelector('.gc-msg').textContent = msg; if (o.sub) ov.querySelector('.gc-sub').textContent = o.sub;
    var me = { drop: function () { end(); } };
    function end() { if (gcCur !== me) return false; gcCur = null; ov.remove(); document.removeEventListener('keydown', kd, true); return true; }
    function done(ok) { if (!end()) return; var f = ok ? onYes : o.onNo; if (typeof f === 'function') f(); }
    function kd(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); } }
    ov.addEventListener('click', function (e) {
      e.stopPropagation();
      if (e.target === ov || e.target.closest('.gc-no')) done(false); else if (e.target.closest('.gc-yes')) done(true);
    });
    gcCur = me; document.addEventListener('keydown', kd, true); document.body.appendChild(ov);
    setTimeout(function () { var y = ov.querySelector('.gc-yes'); if (y && gcCur === me) y.focus(); }, 30);
  }
  function gAsk(el, msg, o) {
    if (el && el.__gcOk) { el.__gcOk = 0; return true; }
    gameConfirm(msg, function () { if (el && el.isConnected && !el.disabled) { el.__gcOk = 1; try { el.click(); } finally { el.__gcOk = 0; } } }, o);
    return false;
  }
  window.gameConfirm = gameConfirm; window.gAsk = gAsk;
  window.gameConfirmClose = function () { return !!(gcCur && gcCur.drop() !== false && true); };
  var toastEl, toastT;
  function toast(msg) {
    if (!TOP) { try { window.top.postMessage({ cw: 'toast', msg: msg }, location.origin); return; } catch (e) {} }
    if (window.__quizHold && window.__quizHold(msg)) return;   // v129 作答中先排隊，測完再顯示
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'cw-toast'; document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('on'); }, 3400);
  }
  function modal(html, onReady, lock, cls) {
    var ov = document.createElement('div'); ov.className = 'cw-ov';
    ov.innerHTML = '<div class="cw-box' + (cls ? ' ' + cls : '') + '" role="dialog" aria-modal="true">' + html + '</div>';
    document.body.appendChild(ov);
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    ov.addEventListener('click', function (e) { if (e.target === ov && !lock) close(); });
    if (onReady) onReady(ov, close);
    return close;
  }
  var HELP = '<small>忘記登島碼？把你的暱稱傳到 <a href="' + LINE + '" target="_blank" rel="noopener">蘋果爸 LINE 官方帳號</a>，幫你查。</small>';

  /* ---------- 封測邀請碼：網址帶 ?inv=XXXX-XXXX 會自動記起來、自動填入 ---------- */
  try { var uq = new URLSearchParams(location.search).get('inv'); if (uq) localStorage.setItem('aikb-inv', uq.slice(0, 20)); } catch (e) {}
  function savedInv() { try { return localStorage.getItem('aikb-inv') || ''; } catch (e) { return ''; } }
  /* ---------- 登島：取暱稱 / 輸入登島碼 ---------- */
  function welcome(done, mode) {
    var initQa = 0;
    try { var old = JSON.parse(localStorage.getItem('aikb-progress-v1') || 'null'); initQa = old && old.c ? Object.keys(old.c).length : 0; } catch (e) {}
    function regHTML() {
      return '<div class="cw-ic">🏝️</div><h3>歡迎登島！取個暱稱</h3>' +
        '<p>有暱稱才能收集金幣、上排行榜、下載資源。</p>' +
        '<input class="cw-in" maxlength="12" placeholder="例如：圖塊小達人">' +
        '<div class="cw-err"></div>' +
        '<div class="cw-row"><button class="cw-b p" type="button" data-ok>確定</button></div>' +
        '<p style="margin-top:10px">已經有登島碼？<button class="cw-link" type="button" data-sw>輸入登島碼</button></p>' +
        '<p><button class="cw-link" type="button" data-x>👀 我是訪客，先逛逛（可看地圖、讀全部文章）</button></p>' +
        '<small>請不要填真實姓名、電話或 Email。暱稱、金幣與下載紀錄會存到蘋果爸的統計表。</small>';
    }
    function loginHTML() {
      return '<div class="cw-ic">🔑</div><h3>輸入登島碼</h3>' +
        '<p>換手機或電腦時，輸入登島碼就能接回你的暱稱和金幣。</p>' +
        '<input class="cw-in code" maxlength="6" placeholder="6 碼" autocapitalize="characters"><div class="cw-err"></div>' +
        '<div class="cw-row"><button class="cw-b p" type="button" data-ok>登島</button></div>' +
        '<p style="margin-top:10px">還沒有暱稱？<button class="cw-link" type="button" data-sw>取個新暱稱</button></p>' +
        '<p><button class="cw-link" type="button" data-x>先逛逛</button></p>' + HELP;
    }
    modal(mode === 'login' ? loginHTML() : regHTML(), function (ov, close) {
      var inp = ov.querySelector('.cw-in'), err = ov.querySelector('.cw-err'), ok = ov.querySelector('[data-ok]');
      inp.addEventListener('input', function () { err.textContent = ''; });
      var invIn = ov.querySelector('.cw-in.inv');
      if (invIn) {
        invIn.addEventListener('input', function () { err.textContent = ''; });
        invIn.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
      }
      ov.querySelector('[data-sw]').addEventListener('click', function () { close(); welcome(done, mode === 'login' ? 'reg' : 'login'); });
      ov.querySelector('[data-x]').addEventListener('click', function () { close(); if (done) done(false); });
      function submit() {
        var v = inp.value.replace(/\s+/g, mode === 'login' ? '' : ' ').trim();
        if (mode === 'login') { v = v.toUpperCase(); if (v.length !== 6) { err.textContent = '登島碼是 6 個字'; return; } }
        else if (v.length < 2) { err.textContent = ERR.short; return; }
        var inv = invIn ? invIn.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase() : '';
        ok.disabled = true; ok.textContent = '連線中…';
        call(mode === 'login' ? { a: 'login', code: v } : { a: 'reg', nick: v, init: initQa, inv: inv }).then(function (j) {
          ok.disabled = false; ok.textContent = mode === 'login' ? '登島' : '確定';
          if (!j.ok) { err.textContent = ERR[j.err] || ERR.bad; return; }
          try { localStorage.removeItem('aikb-inv'); } catch (e) {}
          guestMode = false; try { sessionStorage.setItem('cw-guest-mode', '0'); } catch (e) {}
          P = blank(); apply(j.p); close();
          if (mode === 'login') { toast('👋 歡迎回來，' + P.nick + '！'); if (done) done(true); }
          else showCode(true, function () { pickAvatar(function () { if (done) done(true); }, true); });
        }).catch(function () { ok.disabled = false; ok.textContent = '再試一次'; err.textContent = '連不上金幣小島，請稍後再試'; });
      }
      ok.addEventListener('click', submit);
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
      setTimeout(function () { inp.focus(); }, 60);
    }, true);
  }
  /* v329 訪客切換成船長：這台裝置登入過就直接換回來，沒有才輸入登島碼或取暱稱 */
  function savedCap() { if (P && P.code) return ''; try { var o = JSON.parse(localStorage.getItem(KEY) || 'null'); return o && o.code ? o.nick || '船長' : ''; } catch (e) { return ''; } }
  function toCap(f, mode) {
    f = f || function () {}; if (P.code) { f(); return; }
    if (savedCap()) { setGuest(false); if (P.code) { toast('👋 歡迎回來，' + P.nick + '！'); daily(); f(); return; } }
    var fin = function (ok) { if (ok) { daily(); f(); } };
    if (mode === 'login') { welcome(fin, 'login'); return; }
    modal('<div class="cw-ic">⚓</div><h3>切換成船長</h3><p>用船長身份玩，進度和金幣都會保存。</p>' +
      '<div class="cw-row" style="flex-direction:column;align-items:stretch"><button class="cw-b p" type="button" data-lg>🔑 我有登島碼</button><button class="cw-b" type="button" data-nw>✨ 新船長，取個暱稱</button></div>' +
      '<p style="margin-top:12px"><button class="cw-link" type="button" data-x>先不要</button></p>', function (ov, close) {
        ov.querySelector('[data-x]').addEventListener('click', close);
        ov.querySelector('[data-lg]').addEventListener('click', function () { close(); welcome(fin, 'login'); });
        ov.querySelector('[data-nw]').addEventListener('click', function () { close(); welcome(fin); });
      });
  }
  /* v244 訪客點到船長功能：先說明這是什麼、加入有什麼好處，不直接跳取名視窗 */
  var JOIN = {
    bag: ['🎒', '背包', '放你的金幣、物資，還有每天的今日任務。'],
    board: ['🏆', '排行榜', '看大家的金幣、島主和 CAD 積分排名。'],
    dl: ['📦', '下載附件', '每天登島就送金幣，一般附件一次 ' + DL_COST + ' 枚。'],
    dlm: ['📦', '會員附件', '下載不扣金幣，但要有會員資格。'],
    res: ['⛏️', '採集', '採到的木材、石頭、鐵礦可以蓋自己的小島。'],
    msg: ['📮', '留言和按讚', '可以和蘋果爸、其他船長聊天。'],
    visit: ['⛵', '參觀小島', '出海看看其他船長蓋了什麼。'],
    pets: ['🐾', '領養寵物', '寵物住在你的小島，餵飽會送禮。'],
    drop: ['🪙', '撿金幣和鑽石', '撿到的會存進你的背包。']
  };
  function joinAsk(key, done) {
    var j = JOIN[key]; if (!j) { welcome(done); return; }
    modal('<div class="cw-ic">' + j[0] + '</div><h3>' + j[1] + '是船長功能</h3><p>' + j[2] + '</p><p>免費加入，取個暱稱就好，進度會幫你保存。</p>' +
      '<div class="cw-row"><button class="cw-b p" type="button" data-ok>⚓ 加入當船長</button><button class="cw-b" type="button" data-x>先逛逛</button></div>' +
      '<p style="margin-top:10px">已經有登島碼？<button class="cw-link" type="button" data-lg>輸入登島碼</button></p>',
      function (ov, close) {
        ov.querySelector('[data-x]').addEventListener('click', close);
        ov.querySelector('[data-ok]').addEventListener('click', function () { close(); welcome(done); });
        ov.querySelector('[data-lg]').addEventListener('click', function () { close(); welcome(done, 'login'); });
      });
  }
  function showCode(isNew, done) {
    modal('<div class="cw-ic">🗝️</div><h3>' + (isNew ? '登島成功，' + esc(P.nick) + '！' : '我的登島碼') + '</h3>' +
      '<p>這是你的登島碼，請<b>截圖或抄下來</b>：</p><div class="cw-code">' + esc(P.code) + '</div>' +
      '<p>換手機或電腦時輸入它，就能接回暱稱和金幣。登島碼不要給別人。</p>' +
      '<div class="cw-row"><button class="cw-b p" type="button" data-x>我記下來了</button></div>' + HELP,
      function (ov, close) { ov.querySelector('[data-x]').addEventListener('click', function () { close(); if (done) done(); }); }, isNew);
  }
  function rename() {
    modal('<div class="cw-ic">✏️</div><h3>修改暱稱</h3><input class="cw-in" maxlength="12" value="' + esc(P.nick) + '"><div class="cw-err"></div>' +
      '<div class="cw-row"><button class="cw-b p" type="button" data-ok>確定</button><button class="cw-b" type="button" data-x>取消</button></div>',
      function (ov, close) {
        var inp = ov.querySelector('.cw-in'), err = ov.querySelector('.cw-err'), ok = ov.querySelector('[data-ok]');
        ov.querySelector('[data-x]').addEventListener('click', close);
        ok.addEventListener('click', function () {
          var v = inp.value.replace(/\s+/g, ' ').trim();
          if (v.length < 2) { err.textContent = ERR.short; return; }
          ok.disabled = true;
          call({ a: 'nick', code: P.code, nick: v }).then(function (j) {
            ok.disabled = false;
            if (!j.ok) { err.textContent = ERR[j.err] || ERR.bad; return; }
            apply(j.p); close(); toast('✏️ 暱稱改成「' + P.nick + '」');
          }).catch(function () { ok.disabled = false; err.textContent = '連不上金幣小島，請稍後再試'; });
        });
      });
  }

  /* ---------- 下載扣金幣（v155：一般小島 2 枚；專屬 B、贊助 A 免扣） ---------- */
  var DL_COST = 2;
  var DL_FREE = /\/courses\/t(22953|24403|24634|25002|25681|26413|27277|28255)\/(index\.html)?$/;   /* v156 付費課程範例頁免扣，後台 DL_FREE 要同步 */
  var HOST = /(drive\.google\.com\/(file|uc|open)|docs\.google\.com\/uc|(^|\.)box\.com\/s\/|dropbox\.com|db\.tt|mediafire\.com|mega\.nz|1drv\.ms|onedrive\.live\.com|wetransfer\.com|we\.tl)/i;
  var EXT = /\.(zip|rar|7z|dwg|dxf|dwt|pdf|lsp|vlx|fas|arx|dvb|exe|msi|ctb|stb|pat|shx|ttf)(\?|#|$)/i;
  function isDownload(a) {
    if (!a || !a.getAttribute('href')) return false;
    if (a.hasAttribute('data-cw-free')) return false;   // v226 網站自己產生的檔案（證書、提示詞）免費、不攔
    if (a.classList.contains('dl-item') || a.classList.contains('dl-btn') || a.hasAttribute('download') || a.hasAttribute('data-download')) return true;
    if (!a.closest('.content')) return false;
    return HOST.test(a.href) || EXT.test(a.href.split('?')[0]);
  }
  function fileName(a) {
    var n = a.getAttribute('download') || (a.querySelector('.dl-n') && a.querySelector('.dl-n').textContent) ||
      [].map.call(a.children.length ? a.children : [a], function (c) { return c.textContent.trim(); }).filter(Boolean).join(' · ') || a.href;
    return String(n).replace(/^⬇️?\s*下載\s*/, '').replace(/\s+/g, ' ').trim().slice(0, 80);
  }
  var EARN_HTML = '<p style="text-align:left;margin-top:12px">賺金幣的方法：<br>📅 每天登島送 3 枚（連續第 2 天 4 枚，第 3 天起每天 5 枚）<br>🎮 打遊戲：每場 150 分送 1 枚、500 分 2 枚、1000 分 3 枚（每款每天最多 8 枚）<br>📖 爬文：每看 2 篇有 7 成機率送 1 枚（每天最多 6 枚）<br>⏱️ 在島上每待 5 分鐘送 1 枚（每天最多 3 枚）<br>💬 翻開一座問答島的 3 張問答卡送 1 枚</p>';
  function noCoin() {
    modal('<div class="cw-ic">🪙</div><h3>金幣不足</h3><p>下載一個資源需要 <b>' + DL_COST + ' 枚金幣</b>，你目前有 <b>' + P.bal + '</b> 枚。</p>' + EARN_HTML +
      '<div class="cw-row"><button class="cw-b p" type="button" data-x>知道了</button></div>',
      function (ov, close) { ov.querySelector('[data-x]').addEventListener('click', close); });
  }
  /* v71：解壓縮密碼（後端在下載成功後才給；記在這台裝置，之後打開文章就直接顯示，可一鍵複製） */
  var PW_TIP = '檔案有解壓縮密碼，下載後會顯示在這裡';
  function pwPage() { var pg = location.pathname.replace(/^.*?\/([^\/]+\/t\d+\/)/, '$1'); if (/\/$/.test(pg)) pg += 'index.html'; return pg; }
  function pwGet() { try { return localStorage.getItem('cw-pw:' + pwPage()) || ''; } catch (e) { return ''; } }
  function pwCopy(pw, btn) {
    function done() { if (btn) { btn.textContent = '✅ 已複製'; setTimeout(function () { btn.textContent = '📋 複製'; }, 1800); } toast('🔑 密碼已複製，解壓縮時貼上就好'); }
    function old() { var t = document.createElement('textarea'); t.value = pw; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;left:-9999px'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('請長按密碼自行複製'); } t.remove(); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(pw).then(done, old); else old();
  }
  function pwBox(pw) { return '🔑 解壓縮密碼：<code class="cw-pw">' + esc(pw) + '</code> <button class="cw-pwc" type="button">📋 複製</button>'; }
  function pwPaint() {
    var pw = pwGet(); if (!pw) return;
    [].forEach.call(document.querySelectorAll('p,li,span'), function (el) {
      if (el.dataset.cwPw || el.children.length > 2 || (el.textContent || '').indexOf(PW_TIP) < 0) return;
      el.dataset.cwPw = '1'; el.classList.add('cw-pwrow'); el.innerHTML = pwBox(pw);
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.cw-pwc'); if (!b) return;
    var c = b.parentNode.querySelector('.cw-pw'); if (c) pwCopy(c.textContent, b);
  });
  function pwShow(pw) {
    try { localStorage.setItem('cw-pw:' + pwPage(), pw); } catch (e) {}
    pwPaint();
    modal('<div class="cw-ic">🔑</div><h3>解壓縮密碼</h3><p class="cw-pwrow" style="font-size:17px">' + pwBox(pw) + '</p><p>解壓縮時貼上這組密碼。之後打開這篇文章也會顯示在文章裡。</p>' +
      '<div class="cw-row"><button class="cw-b" type="button" data-x>關閉</button></div>',
      function (ov, close) { ov.querySelector('[data-x]').addEventListener('click', close); });
  }
  function confirmDownload(a) {
    if (!P.code) { joinAsk(/\/(memberb|sponsora)\//.test(location.pathname) ? 'dlm' : 'dl', function (ok) { if (ok) confirmDownload(a); }); return; }
    /* 網址可能是 …/memberb/t30372/ 或 …/memberb/t30372/index.html，兩種都算會員島（免扣金幣） */
    var memberIsland = /\/(memberb|sponsora)\/t[0-9]+\/(index\.html)?$/.test(location.pathname);
    var course = DL_FREE.test(location.pathname), free = memberIsland || course || P.admin;
    if (!free && P.bal < DL_COST) { noCoin(); return; }
    var name = fileName(a);
    modal('<div class="cw-ic">📦</div><h3>下載資源</h3><p style="word-break:break-all">' + esc(name) + '</p>' +
      (memberIsland ? '<p>會員島免扣金幣，將記錄下載連結點擊。</p>' : course ? '<p>課程資源下載不扣金幣，檔案限付費學員開啟。</p>' : P.admin ? '<p>管理員帳號下載不扣金幣</p>' : '<p>下載會扣 <b>' + DL_COST + ' 枚金幣</b>（目前 <b>' + P.bal + '</b> 枚）</p>') +
      '<div class="cw-row"><button class="cw-b p" type="button" data-ok>' + (free ? '⬇️ 下載' : '🪙 扣 ' + DL_COST + ' 枚並下載') + '</button><button class="cw-b" type="button" data-x>取消</button></div>',
      function (ov, close) {
        ov.querySelector('[data-x]').addEventListener('click', close);
        ov.querySelector('[data-ok]').addEventListener('click', function () {
          var external = !a.hasAttribute('download');
          var win = external ? window.open('about:blank', '_blank') : null; // 先在點擊當下開分頁，避免被擋
          close();
          var page = location.pathname.replace(/^.*?\/([^\/]+\/t\d+\/)/, '$1');
          if (/\/$/.test(page)) page += 'index.html';   /* 後端認的是 …/index.html 格式 */
          call({ a: memberIsland ? 'memberdl' : 'dl', code: P.code, page: page, title: (document.title || '').split(' | ')[0], file: name }).then(function (j) {
            if (!j.ok) {
              if (win) win.close();
              if (j.p) apply(j.p);
              if (j.err === 'nocoin') noCoin(); else if (j.err === 'nocode') { logout(); toast('請重新登島'); } else toast(ERR.bad);
              return;
            }
            apply(j.p);
            toast(memberIsland ? '📦 已記錄點擊，請以會員 Google 帳號開啟' : course ? '📦 課程資源不扣金幣，請以學員 Google 帳號開啟' : P.admin ? '📦 開始下載' : '📦 已扣 ' + DL_COST + ' 枚金幣，開始下載（剩 ' + P.bal + ' 枚）');
            if (win) { try { win.opener = null; } catch (e) {} win.location.href = a.href; }
            else { a.dataset.cwPaid = '1'; a.click(); setTimeout(function () { delete a.dataset.cwPaid; }, 500); }
            if (j.pw) pwShow(j.pw);
          }).catch(function () { if (win) win.close(); netFail(); });
        });
      });
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a');
    if (!a || a.dataset.cwPaid === '1' || !isDownload(a)) return;
    e.preventDefault(); e.stopPropagation();
    load(); confirmDownload(a);
  }, true);
  /* v246 附件框先寫清楚下載條件：一般扣金幣、會員島看會員資格、付費課程看學員資格 */
  function dlNote() {
    var mem = /\/(memberb|sponsora)\/t[0-9]+\//.test(location.pathname), course = DL_FREE.test(location.pathname);
    [].forEach.call(document.querySelectorAll('.dl-box'), function (b) {
      if (b.querySelector('.dl-note') || ![].some.call(b.querySelectorAll('a'), isDownload)) return;
      var n = document.createElement('p'), t = b.querySelector('.section-title'); n.className = 'dl-note'; n.style.cssText = 'margin:6px 0 10px;font-weight:700;font-size:16px;line-height:1.6';
      n.textContent = mem ? '👑 會員專屬，不扣金幣' + (b.querySelector('a[href*="drive.google.com"],a[href*="docs.google.com"]') ? '，請用會員 Gmail 登入' : '') :
        course ? '🎓 付費學員專用，不扣金幣' : '🪙 每次下載 ' + DL_COST + ' 枚金幣，船長才能下載';
      if (t) t.insertAdjacentElement('afterend', n); else b.insertBefore(n, b.firstChild);
    });
  }
  function dlReady() { pwPaint(); dlNote(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', dlReady); else dlReady();

  /* ---------- 排行榜 ---------- */
  var TABS = [['on', '🟢 在線'], ['coin', '🪙 金幣'], ['res', '🧺 物資'], ['dia', '💎 鑽石'], ['isle', '🏝️ 島主'], ['beast', '🐲 神獸'], ['tw', '🏯 五行塔'], ['cad', '🎓 總積分'], ['cm', '🗺️ 闖關島']];
  var TAB_NOTE = { cm: '比過了幾關；一樣多就比星星，再比誰先到。每週一送隨機物資給本週榜前 3 名（3 份／2 份／1 份）', on: '6 分鐘內有操作的船長・點一下去參觀', cad: 'CAD 總積分：守護試煉答對 1 題 +1、通過 +5；能力試煉答對 1 題 +1、通過 +10；五行塔每過 1 層 +3、魔王 +10、困難題答對 +1。本週榜每週一重置，前 3 名發 💎5／💎3／💎2', tw: '五行塔本週往上爬了幾層（層數不歸零、接著爬；同樣比本週困難題答對數，再比誰先到）；每週一結算，前 3 名發 💎5／💎3／💎2', beast: '神獸戰力＝小島上每隻神獸的 HP 加總（個體值 IV、等級愈高，覺醒、異色、種類愈多，戰力愈高）', coin: '依目前金幣排名', res: '依累計採集的物資排名（兌換、送禮不會掉名次）', dia: '依你現在手上有幾顆鑽石排名（拉霸、扭蛋、撿到的都算；換成金幣或送人就會少）', isle: '島主分＝小屋等級×10＋裝飾＋寵物親密度' };
  /* 排行榜快取：三頁一次拿回來，存在這台裝置；打開時先顯示，再背景更新 */
  var TKEY = 'cw-top', TOPC = null, topReq = null, CADM = 'w', CMM = 'w', CMC = null, cmReq = null;
  try { TOPC = JSON.parse(localStorage.getItem(TKEY) || 'null'); } catch (e) { TOPC = null; }
  /* v325 闖關島榜：和闖關島裡的排行榜同一支後台（cmtop），點到這個分頁才讀；上次的先顯示 */
  try { CMC = JSON.parse(localStorage.getItem('cw-cmtop') || 'null'); } catch (e) { CMC = null; }
  /* v352 大海排行榜和闖關島共用這一份：進站後先在背景讀，打開排行榜時一起更新；正在讀就等同一次 */
  function getCm() {
    if (cmReq && cmReq.code === P.code) return cmReq.p;
    var code = P.code, q = { code: code };
    q.p = (code ? api({ a: 'cmtop' }) : call({ a: 'cmtop' })).then(function (j) {
      if (cmReq === q) cmReq = null; if (!j || !j.ok || !j.w) throw new Error('cmtop');
      if (code && code === P.code) { CMC = { t: Date.now(), code: code, ok: true, wk: j.wk, w: j.w, a: j.a, prev: j.prev || [] }; try { localStorage.setItem('cw-cmtop', JSON.stringify(CMC)); } catch (e) {} }
      return j;
    }, function (e) { if (cmReq === q) cmReq = null; throw e; });
    cmReq = q; return q.p;
  }
  function fetchCm(done, old) {
    if (CMC && CMC.code === P.code && Math.abs(Date.now() - CMC.t) < (old || 60000)) return;
    getCm().then(function () { done(false); }, function () { done(true); });
  }
  function cmRows() {
    var c = CMC && CMC.code === P.code && CMC[CMM]; if (!c) return null;
    var onl = !topOld() && TOPC.all && TOPC.all.onl || [];
    return c.top.map(function (x) { return { nick: x.nick, av: x.av, fid: x.fid, v: x.n, st: x.st, g: x.g, on: onl.some(function (o) { return String(o.fid) === String(x.fid); }) }; });
  }
  function fetchTop() {
    if (topReq) return topReq;
    topReq = call({ a: 'top', k: 'all', code: P.code }).then(function (j) {
      topReq = null;
      if (!j || !j.all) throw new Error('top');
      TOPC = { t: Date.now(), all: j.all, cadme: j.cadme || null, n: j.n != null ? j.n : (TOPC && TOPC.n), on: j.on != null ? j.on : (TOPC && TOPC.on) };
      try { localStorage.setItem(TKEY, JSON.stringify(TOPC)); } catch (e) {}
      return TOPC;
    }, function (e) { topReq = null; throw e; });
    return topReq;
  }
  /* v170 在線：後台名單每 60 秒才重算，手機裡存的可能更舊。正在看的人自己一定在線；存超過 5 分鐘的在線資料不拿來顯示（回傳 null） */
  var ON_OLD = 300000;
  function topOld() { return !TOPC || !(Math.abs(Date.now() - TOPC.t) < ON_OLD); }
  function topMe(r) { return !P.admin && !!P.code && (r.fid && P.fid ? String(r.fid) === String(P.fid) : r.nick === P.nick); }
  function topOn() {
    if (topOld() || TOPC.on == null) return null;
    if (P.admin || !P.code) return TOPC.on;
    var ol = TOPC.all && TOPC.all.onl; if (ol) return ol.some(topMe) ? TOPC.on : TOPC.on + 1;   // v304 有在線名單就直接看自己在不在裡面
    var me = ((TOPC.all && TOPC.all.coin) || []).filter(topMe)[0];
    return me && !me.on ? TOPC.on + 1 : Math.max(1, TOPC.on);
  }
  /* v304 在線名單：自己、好友排前面，其他照後台的順序（剛操作過的在前）；名單太舊就回傳 null（顯示更新中） */
  function topOnl() {
    var L = !topOld() && TOPC.all && TOPC.all.onl; if (!L) return null;
    var fr = P.fl || [], rk = function (r) { return topMe(r) ? 0 : r.fid && fr.indexOf(String(r.fid)) >= 0 ? 1 : 2; };
    L = L.slice(); if (!P.admin && !L.some(topMe)) L.unshift({ nick: P.nick, av: P.av, fid: P.fid });
    return L.map(function (r, i) { return [rk(r), i, r]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).map(function (x) { return x[2]; });
  }
  function openLabel() { return P.open === false ? '🔒 小島只給好友看' : '🔓 小島開放參觀'; }
  function bagTotal() { var b = P.bag || {}; return RES_KEYS.reduce(function (a, k) { return a + (b[k] || 0); }, 0); }
  function bagLine(b) { return RES_KEYS.map(function (k) { return RES[k][0] + ' ' + ((b && b[k]) || 0); }).join('　'); }
  function board(tab) {
    if (!P.code) { joinAsk('board', function (ok) { if (ok) board(tab); }); return; }
    tab = tab || 'coin';
    modal('<div class="cw-ic">🏆</div><h3>排行榜</h3>' +
      '<small class="cw-nn" role="button" tabindex="0" style="cursor:pointer;display:block;margin:-6px 0 8px;color:#ffd166;font-weight:700"></small>' +
      '<div class="cw-tabs cw-t3">' + TABS.map(function (t) { return '<button type="button" data-tab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      '<small class="cw-tn" style="margin-top:4px"></small><div class="cw-body"><p>載入中…</p></div>' +
      '<div class="cw-me">' + av(P) + ' 你是 <b>' + esc(P.nick) + '</b>' + (P.admin ? '（管理員，不列入排行）' : '') + '<br>現有：🪙 <b>' + P.bal + '</b>・🧺 ' + bagTotal() + '・💎 ' + (P.dia || 0) + '・連續登島 ' + (P.streak || 0) + ' 天<br>排行榜累計：🧺 ' + (P.tres || 0) + ' 個物資・💎 ' + (P.tdia || 0) + ' 顆鑽石<br>' +
      '<button class="cw-link" type="button" data-bag>🎒 背包與好友</button>・<button class="cw-link" type="button" data-av>換頭像</button>・<button class="cw-link" type="button" data-open>' + openLabel() + '</button>・<button class="cw-link" type="button" data-code>看登島碼</button>・<button class="cw-link" type="button" data-nick>改暱稱</button>・<button class="cw-link" type="button" data-sw>換帳號</button></div>' +
      '<div class="cw-row cw-fl"><button class="cw-b p" type="button" data-x>✕ 關閉</button></div>',
      function (ov, close) {
        ov.querySelector('[data-x]').addEventListener('click', close);
        ov.querySelector('[data-bag]').addEventListener('click', function () { close(); bag(); });
        ov.querySelector('[data-av]').addEventListener('click', function () { close(); pickAvatar(); });
        var ob = ov.querySelector('[data-open]');
        ob.addEventListener('click', function () {
          ob.disabled = true;
          api({ a: 'setopen', o: P.open === false ? 1 : 0 }).then(function (j) {
            ob.disabled = false; ob.textContent = openLabel();
            if (j.ok) toast(P.open === false ? '🔒 現在只有好友能參觀你的小島' : '🔓 已開放別人參觀你的小島'); else toast('⚠️ ' + errText(j));
          }).catch(function () { ob.disabled = false; netFail(); });
        });
        ov.querySelector('[data-code]').addEventListener('click', function () { close(); showCode(false); });
        ov.querySelector('[data-nick]').addEventListener('click', function () { close(); rename(); });
        ov.querySelector('[data-sw]').addEventListener('click', function () { close(); welcome(function (ok) { if (ok) daily(); }, 'login'); });
        var body = ov.querySelector('.cw-body'), cur = tab, bad = false, cmBad = false;
        function paint(k) {
          var nn = ov.querySelector('.cw-nn'); // 登島船長總人數（沒有數字就不顯示）
          var onN = topOn(), old = topOld();
          if (nn) nn.textContent = TOPC && TOPC.n != null ? (onN != null ? '🟢 現在 ' + onN + ' 位在線・' : old && !bad ? '🟢 在線人數更新中…・' : '') + '⚓ 共 ' + TOPC.n + ' 位船長' : '';
          var rows = k === 'cm' ? cmRows() : k === 'on' ? topOnl() : TOPC && TOPC.all && TOPC.all[k === 'cad' && CADM === 't' ? 'cadt' : k];
          var cadSw = k === 'cad' ? '<div class="cw-tabs cw-tin"><button type="button" data-cadm="w" class="' + (CADM === 'w' ? 'on' : '') + '">本週</button><button type="button" data-cadm="t" class="' + (CADM === 't' ? 'on' : '') + '">累計</button></div>' + (CADM === 'w' && TOPC && TOPC.cadme ? '<p style="margin:0 0 6px;font-size:15px">📍 我的本週名次：第 ' + TOPC.cadme.rk + ' 名（' + TOPC.cadme.p + ' 分）</p>' : '') : '';   // v150
          if (k === 'cm') {
            var cmq = rows && CMC[CMM], cmP = rows && CMM === 'w' ? CMC.prev : [];
            cadSw = '<div class="cw-tabs cw-tin">' + [['w', '本週'], ['a', '總榜']].map(function (x) { return '<button type="button" data-cmm="' + x[0] + '" class="' + (CMM === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>' +
              (cmq ? '<p style="margin:0 0 6px;font-size:15px">' + (cmq.me ? '📍 我的名次：第 <b>' + cmq.me.rk + '</b> 名（' + (cmq.me.g ? '闖到第 ' + cmq.me.g + ' 關・這週過 ' : '') + cmq.me.n + ' 關・⭐ ' + cmq.me.st + '）' : P.admin ? '管理員不列入排行' : CMM === 'w' ? '📍 我這週還沒有過新的關卡' : '📍 我還沒有過關紀錄') + '・共 ' + cmq.total + ' 人</p>' : '') +
              (cmP.length ? '<p style="margin:0 0 6px;font-size:15px">🏛️ 上週前三名：' + cmP.map(function (x, i) { return ['👑', '🥈', '🥉'][i] + ' ' + esc(x.nick) + '（' + x.n + ' 關）'; }).join('、') + '</p>' : '');
            if (!rows) { body.innerHTML = cadSw + '<p>' + (cmBad ? '闖關島排行榜暫時連不上，稍後再試。' : '載入中…') + '</p>'; return; }
            if (!rows.length) { body.innerHTML = cadSw + '<p>' + (CMM === 'w' ? '這週還沒有人上榜，去 CAD 闖關島挑戰吧！' : '還沒有人上榜，去 CAD 闖關島挑戰吧！') + '</p>'; return; }
          }
          if (!rows) { body.innerHTML = k === 'on' && bad ? '<p>在線名單暫時連不上，稍後再試。</p>' : '<p>載入中…</p>'; return; }
          var hp = k === 'cad' && CADM === 'w' ? TOPC.all.cadp : k === 'tw' ? TOPC.all.twp : null;
          var hall = cadSw + (hp && hp.length ? '<p style="margin:0 0 6px;font-size:15px">🏛️ 上週名人堂：' + hp.map(function (x, i) { return ['👑', '🥈', '🥉'][i] + ' ' + esc(x.nick) + '（' + (k === 'cad' ? x.v + ' 分' : x.fl + ' 層') + '）'; }).join('、') + '</p>' : '');   // v149 五行塔／v150 總積分名人堂
          if (!rows.length) { body.innerHTML = hall + '<p>' + (k === 'on' ? '現在沒有其他船長在線' : k === 'coin' ? '還沒有人上榜，你來當第一名！' : k === 'isle' ? '還沒有人蓋小島，去我的小島蓋一間小屋吧！' : k === 'beast' ? '還沒有人擁有神獸，去神獸試煉島合成第一隻吧！' : k === 'tw' ? '這週還沒有人爬五行塔，去 ⛩️ 五行神殿島挑戰吧！' : k === 'cad' ? '還沒有人拿到積分，去守護試煉、能力試煉或五行塔挑戰吧！' : '還沒有人上榜，去物資島採集吧！') + '</p>'; return; }
          body.innerHTML = hall + '<ol class="cw-lb">' + rows.map(function (r, i) {
            var v = k === 'on' ? (topMe(r) ? '你自己' : '') : k === 'res' ? '🧺 ' + r.v : k === 'dia' ? '💎 ' + r.v : k === 'isle' ? '🏝️ ' + r.v : k === 'beast' ? '⚔️ ' + r.v : k === 'tw' ? '🏯 +' + r.v + ' 層' : k === 'cad' ? '🎓 ' + r.v + ' 分' : k === 'cm' ? (CMM === 'w' ? '+' : '') + r.v + ' 關' : '🪙 ' + r.v;
            var go = r.fid && window.ISLE_VISIT, sail = go ? '<span class="go" aria-hidden="true">⛵</span>' : '';   // 整列可點：航向他的小島參觀
            var isFr = r.fid && (P.fl || []).indexOf(String(r.fid)) >= 0, tg = (isFr ? '<span class="fr">👥 好友</span>' : '') + (k !== 'on' && (topMe(r) || (r.on && !old)) ? '<span class="on">🟢 在線</span>' : '');   // 標記放在名字下方一行，名字不會被擠掉
            return '<li class="' + (r.nick === P.nick ? 'me' : '') + (isFr ? ' frd' : '') + '"' + (go ? ' data-sail="' + esc(r.fid) + '" data-n="' + esc(r.nick) + '" role="button" tabindex="0"' : '') + '><span class="r">' + (k === 'on' ? '🟢' : ['🥇', '🥈', '🥉'][i] || (i + 1)) + '</span><span class="a">' + av(r) + '</span><span class="n">' + esc(r.nick) + (tg ? '<span class="lbtg">' + tg + '</span>' : '') +
              (k === 'res' ? '<span class="s">' + bagLine(r.bag) + '</span>' : '') + (k === 'beast' && r.bs ? '<span class="bsl">' + r.bs.map(function (b) { return '<i><u>' + beastIcon(b.k, b) + ' ' + ({ dragon: '水靈龍', phoenix: '火鳳凰', qilin: '木麒麟', tiger: '金白虎', tortoise: '土靈龜' }[b.k] || '神獸') + '</u> <u>' + (b.aw ? '👑' : '') + (b.sh ? '✨' : '') + 'IV' + b.iv + '・Lv' + b.lv + '</u>' + (b.hp != null ? ' <b>HP ' + b.hp + '</b>' : '') + '</i>'; }).join('') + '</span>' : '') + (k === 'cm' ? (r.g ? '<span class="s">闖到第 <b>' + r.g + '</b> 關</span>' : '') + '<span class="s">⭐ ' + r.st + ' 顆星</span>' : '') + (k === 'tw' ? '<span class="s">' + beastIcon(r.bk) + ' 帶這隻爬・困難答對 ' + (r.hq || 0) + ' 題</span>' : '') + '</span><span class="c">' + v + '</span>' + sail + '</li>';
          }).join('') + '</ol>';
        }
        function show(k) {
          cur = k;
          [].forEach.call(ov.querySelectorAll('[data-tab]'), function (b) { b.classList.toggle('on', b.dataset.tab === k); });
          ov.querySelector('.cw-tn').textContent = TAB_NOTE[k];
          paint(k);
        }
        ov.addEventListener('click', function (e) {
          var cm = e.target.closest('[data-cadm]'); if (cm) { CADM = cm.dataset.cadm; paint('cad'); return; }   // v150 本週／累計
          var qm = e.target.closest('[data-cmm]'); if (qm) { CMM = qm.dataset.cmm; paint('cm'); return; }
          if (e.target.closest('.cw-nn')) { show('on'); return; }
          var b = e.target.closest('[data-tab]'); if (b) { show(b.dataset.tab); return; }
          var sl = e.target.closest('[data-sail]'); if (sl) { close(); if (sl.dataset.sail === P.fid) location.hash = '#mine'; else window.ISLE_VISIT(sl.dataset.sail, sl.dataset.n, cur); }
        });
        show(tab);
        fetchCm(function (b) { cmBad = b; if (ov.parentNode && cur === 'cm') paint('cm'); });   // v352 不管先看哪一頁都先讀好
        // 先顯示上次存的名單，背景再更新成最新的
        fetchTop().then(function () { if (ov.parentNode) paint(cur); })
          .catch(function () { bad = true; if (ov.parentNode && TOPC && TOPC.all) paint(cur); else if (ov.parentNode) body.innerHTML = '<p>排行榜暫時連不上，稍後再試。</p>'; });
      });
  }

  /* ---------- 動物頭像 ---------- */
  function pickAvatar(done, isNew) {
    if (!P.code) { welcome(function (ok) { if (ok) pickAvatar(done); }); return; }
    modal('<div class="cw-ic">' + av(P) + '</div><h3>' + (isNew ? '選一個動物頭像' : '換頭像') + '</h3><p>頭像會出現在排行榜、留言碼頭和好友名單。</p>' +
      '<div class="cw-avs">' + AVATARS.map(function (a) { return '<button type="button" data-a="' + a + '" class="' + (a === P.av ? 'on' : '') + '" aria-label="頭像 ' + a + '">' + a + '</button>'; }).join('') + '</div><div class="cw-err"></div>' +
      '<div class="cw-row"><button class="cw-b" type="button" data-x>' + (isNew ? '之後再選' : '取消') + '</button></div>',
      function (ov, close) {
        var err = ov.querySelector('.cw-err'), busy = false;
        ov.querySelector('[data-x]').addEventListener('click', function () { close(); if (done) done(); });
        ov.querySelector('.cw-avs').addEventListener('click', function (e) {
          var b = e.target.closest('[data-a]'); if (!b || busy) return;
          busy = true; err.textContent = '儲存中…';
          api({ a: 'avatar', av: b.dataset.a }).then(function (j) {
            busy = false;
            if (!j.ok) { err.textContent = errText(j); return; }
            close(); toast(P.av + ' 頭像換好了！'); if (done) done();
          }).catch(function () { busy = false; err.textContent = '連不上金幣小島，請稍後再試'; });
        });
      }, !!isNew);
  }

  /* ---------- 背包：物資、兌換所、海島編號、好友、悄悄話 ---------- */
  function copy(s, msg) {
    function fb() { var ta = document.createElement('textarea'); ta.value = s; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} ta.remove(); toast(msg); }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(s).then(function () { toast(msg); }, fb); else fb();
  }
  var INBOX_MEM = null;   /* 上次抓到的悄悄話：再開背包時先秀這份，背景再更新 */
  var NIMG = {};   /* v80 看過的悄悄話圖片（只留在這次開著的網頁） */
  /* v80 悄悄話附圖：縮到最長邊 1024px 的 JPEG，太大就降畫質 */
  function noteShrink(file) {
    return new Promise(function (ok, no) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var w = im.naturalWidth, h = im.naturalHeight, k = Math.min(1, 1024 / Math.max(w, h)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
        var q = .78, d = c.toDataURL('image/jpeg', q);
        while (d.length > 380000 && q > .3) { q -= .1; d = c.toDataURL('image/jpeg', q); }
        if (d.length > 380000) { no(); return; }
        ok(d);
      };
      im.onerror = function () { URL.revokeObjectURL(u); no(); };
      im.src = u;
    });
  }
  /* 好友清單：記在這台裝置（依登島碼），打開背包先秀出來，背景再更新；登島後也會先在背景抓一次 */
  var FR_MEM = null;
  function frLoad() { if (FR_MEM && FR_MEM.c === P.code) return FR_MEM.l; try { var o = JSON.parse(localStorage.getItem('cw-fr') || 'null'); return o && P.code && o.c === P.code && Array.isArray(o.l) ? (FR_MEM = o).l : null; } catch (e) { return null; } }
  function frSave(l) { if (!Array.isArray(l) || !P.code) return; FR_MEM = { c: P.code, l: l }; try { localStorage.setItem('cw-fr', JSON.stringify(FR_MEM)); } catch (e) {} }
  function frFetch() { var c0 = P.code; return api({ a: 'friends' }).then(function (j) { if (j && j.ok && j.friends && P.code === c0) frSave(j.friends); return j; }); }
  /* ---------- v308 成就：背包、好友名單、參觀小島都看得到；項目和 cadmap.html 的 achL、BMX、TWN、DF 相同，要一起改 ---------- */
  /* v309 看過的成就存在手機（和闖關島共用 aikb-ach，最多 12 位），打開先顯示上次的，後台在背後更新 */
  function achGet(fid) { if (!ACH_MEM[fid]) try { var m = JSON.parse(localStorage.getItem('aikb-ach') || '{}')[fid]; if (m && m.j && m.j.ach) ACH_MEM[fid] = m.j; else if (fid === String(P.fid)) {   // 自己第一次看：先用闖關島已經讀好的那份
      var c = JSON.parse(localStorage.getItem('cadisle1c-' + fid) || '{}'), w = c.raw, ct = {}, k;
      if (w && w.ach) ACH_MEM[fid] = { nick: P.nick, av: P.av, s: w.cm.s, ct: w.cm.ct, ach: w.ach };
      else if (c.c && c.ach) { for (k in c.ct || {}) ct[k] = { t: +new Date(c.ct[k].d), no: c.ct[k].no }; ACH_MEM[fid] = { nick: P.nick, av: P.av, s: c.c.s, ct: ct, ach: c.ach }; }
    } } catch (e) {} return ACH_MEM[fid]; }
  function achPut(fid, j) {
    if (j) j = { nick: j.nick, av: j.av, s: j.s, ct: j.ct, ach: j.ach };
    var old = JSON.stringify(ACH_MEM[fid]); if (j) ACH_MEM[fid] = j; else delete ACH_MEM[fid];
    try { var m = JSON.parse(localStorage.getItem('aikb-ach') || '{}'); if (j) m[fid] = { t: Date.now(), j: j }; else delete m[fid]; Object.keys(m).sort(function (a, b) { return m[b].t - m[a].t; }).slice(12).forEach(function (k) { delete m[k]; }); localStorage.setItem('aikb-ach', JSON.stringify(m)); } catch (e) {}
    return old !== JSON.stringify(ACH_MEM[fid]);
  }
  var ACH_MEM = {}, ACH_DF = ['入門', '基礎', '進階', '熟練', '專業', '大師'],
    ACH_PET = [['🐯', '金白虎'], ['🦌', '木麒麟'], ['🐲', '水靈龍'], ['🦅', '火鳳凰'], ['🐢', '土靈龜']],
    ACH_TW = [[30, '銅級・初階'], [50, '銀級・中階'], [80, '金級・高階'], [90, '白金級・專家'], [100, '鑽石級・五行宗師']],
    ACH_BD = [['🏠', '小屋', 16], ['🥕', '菜田', 3], ['🌳', '果樹', 6], ['⛲', '噴水池', 14], ['🗼', '瞭望塔', 14], ['🏝️', '擴地', 4], ['⛩️', '五行神殿', 3], ['🪚', '伐木場', 8], ['⛏️', '採石場', 8], ['⚒️', '鍛鐵爐', 8], ['📦', '倉庫', 10], ['🍳', '料理小屋', 5], ['🎣', '釣魚碼頭', 5], ['📐', '繪圖室', 8]];
  function achList(j) {
    var s = j.ach, ct = j.ct || {}, k = 0, n = String(j.s || '').length, c = [];
    function I(ic, nm, q, v, mx, go, x) { return { ic: ic, nm: nm, q: q, v: Math.min(v, mx), mx: mx, ok: v >= mx, go: go, ct: x }; }
    while (k < ACH_DF.length && ct[k]) { c.push(I('📜', ACH_DF[k], '打贏第 ' + (k + 1) * 50 + ' 關大魔王', 1, 1, 'cad', { t: ct[k].t, no: ct[k].no, st: String(j.s || '').substr(k * 50, 50).split('').reduce(function (a, b) { return a + Number(b); }, 0) })); k++; }
    if (k < ACH_DF.length) c.push(I(k ? '❔' : '📜', k ? '？？？' : ACH_DF[0], '打贏第 ' + (k + 1) * 50 + ' 關大魔王', Math.max(0, n - k * 50), 50, 'cad'));
    return [['📜', '證明', c],
      ['🏯', '五行塔', ACH_TW.map(function (x) { return I('🏅', x[1], '五行塔打贏第 ' + x[0] + ' 層', s.tw, x[0], 'temple'); })],
      ['✨', '神獸', [].concat.apply([], ACH_PET.map(function (x, i) { var p = s.pet[i]; return [I(x[0], x[1], '召喚到' + x[1], p[0], 1, 'trial'), I(x[0], x[1] + '覺醒', '把' + x[1] + '練到 Lv10，再覺醒', p[1], 1, 'mine'), I(x[0], '異色' + x[1], '用五行寶石幫' + x[1] + '萃煉', p[2], 1, 'mine'), I('👑', '頂級' + x[1], 'IV 31、Lv10、覺醒、異色都有', p[3] && p[2] ? 1 : 0, 1, 'mine')]; }))],
      ['🏗️', '建造', ACH_BD.map(function (x, i) { return I(x[0], x[1], i === 1 ? '菜田開到 3 塊' : i === 2 ? '果樹種滿 6 棵' : x[1] + '蓋到 Lv' + x[2], s.bd[i], x[2], 'mine'); })],
      ['👥', '好友', [1, 5, 10].map(function (x) { return I('🤝', x + ' 位好友', '加 ' + x + ' 位好友', s.fr, x, 'fr'); })]];
  }
  var ACH_GO = { cad: '去 CAD 闖關島', temple: '去五行神殿', trial: '去神獸試煉島', mine: '去我的小島', fr: '去加好友' };
  /* host 放在哪裡都能用；st 記住選了哪一類、哪一項（背包會一直重畫），close 關掉外面的視窗，toFr 切到好友分頁 */
  function achBox(host, fid, st, close, toFr) {
    st.host = host;
    var mine = String(fid) === String(P.fid);
    function load() {
      if (st.net) return; st.net = 1; st.err = ''; var had = !!achGet(fid), chg = 0;
      api({ a: 'cmach', fid: fid }).then(function (j) { if (j && j.ok) { chg = achPut(fid, j); return; } if (j && j.err === 'closed') { achPut(fid, null); had = false; } st.err = j && j.err === 'closed' ? '這位船長沒有開放參觀，加好友才看得到。' : '暫時讀不到。'; }).catch(function () { st.err = '網路不穩，暫時讀不到。'; }).then(function () { if (st.host.isConnected && (!had || chg)) draw(); });
    }
    function draw() {
      var h = st.host, j = achGet(fid);
      if (!j) { h.innerHTML = st.err ? '<p class="cw-aem">' + st.err + '</p><button class="cw-mini p" type="button" data-ar>再試一次</button>' : '<p class="cw-aem">載入中…</p>'; return; }
      var L = achList(j), n = 0, k = st.k || 0; L.forEach(function (x) { x[2].forEach(function (y) { if (y.ok) n++; }); });
      var l = L[k][2], x = st.i >= 0 ? l[st.i] : null, v = l.map(function (y, i) { return { y: y, i: i }; }).filter(function (o) { return mine || o.y.ok; });
      h.innerHTML = (mine ? '' : '<div class="cw-ic">' + av(j) + '</div><h3>' + esc(j.nick) + ' 的成就</h3>') + '<p class="cw-an"><b>' + n + '</b> 項已達成</p><div class="cw-at">' + L.map(function (a, i) {
        return '<button type="button" data-ak="' + i + '" class="' + (i === k ? 'on' : '') + '" aria-pressed="' + (i === k) + '"><i>' + a[0] + '</i>' + a[1] + '<small>' + a[2].filter(function (y) { return y.ok; }).length + (mine && i ? ' / ' + a[2].length : '') + '</small></button>';
      }).join('') + '</div>' + (v.length ? '<div class="cw-ag">' + v.map(function (o) {
        return '<button type="button" data-ai="' + o.i + '" class="' + (o.y.ok ? 'ok' : '') + (o.i === st.i ? ' sel' : '') + '"><i>' + o.y.ic + '</i><b>' + o.y.nm + '</b><small>' + (o.y.ok ? '✓ 達成' : o.y.mx > 1 ? o.y.v + ' / ' + o.y.mx : '還沒') + '</small></button>';
      }).join('') + '</div>' : '<p class="cw-aem">這一類還沒有達成的項目</p>') + (x ? '<div class="cw-ad" role="status"><b>' + x.ic + ' ' + x.nm + '</b><p>' + x.q + '</p>' +
        (x.ct ? '<p>通過日期 ' + new Date(x.ct.t).toLocaleDateString('zh-TW') + '<br>證明編號 <b>' + esc(x.ct.no) + '</b><br>★ ' + x.ct.st + ' / 150</p>' : x.ok ? '<p>✓ 已達成</p>' : '<div class="cw-bar"><i style="width:' + x.v / x.mx * 100 + '%"></i></div><p>' + x.v + ' / ' + x.mx + '</p>') +
        (mine && (!x.ok || x.ct) && (x.go === 'fr' ? toFr : window.AIKB_CAD) ? '<button class="cw-mini p" type="button" data-ag="' + x.go + '">' + (x.ct ? '去闖關島看證明' : ACH_GO[x.go]) + '</button>' : '') + '</div>' : '') +
        (mine ? '<small class="cw-as">點一格看條件和進度。' + (k === 3 ? '每一項都要到最高級才算達成。' : '') + '</small>' : '');
    }
    host.onclick = function (e) {
      e.stopPropagation(); var t = e.target.closest('button'); if (!t) return; var d = t.dataset;
      if (d.ak != null) { st.k = +d.ak; st.i = -1; draw(); }
      else if (d.ai != null) { st.i = st.i === +d.ai ? -1 : +d.ai; draw(); var a = st.host.querySelector('.cw-ad'); if (a) a.scrollIntoView({ block: 'center' }); }
      else if (d.ar != null) { st.net = 0; load(); draw(); }
      else if (d.ag === 'fr') toFr();
      else if (d.ag) { close(); window.AIKB_CAD.go(d.ag); }
    };
    load(); draw();
  }
  function achOpen(fid) {   // 看別人的成就
    if (!P.code) { joinAsk('visit', function (ok) { if (ok) achOpen(fid); }); return; }
    modal('<div data-ah></div><div class="cw-row cw-fl"><button class="cw-b p" type="button" data-x>✕ 關閉</button></div>', function (ov, close) {
      ov.querySelector('[data-x]').addEventListener('click', close); achBox(ov.querySelector('[data-ah]'), String(fid), { k: 0, i: -1 }, close);
    });
  }
  function bag(focus) {
    if (!P.code) { joinAsk('bag', function (ok) { if (ok) bag(focus); }); return; }
    modal('<div class="cw-ic">🎒</div><h3>' + av(P) + ' ' + esc(P.nick) + ' 的背包</h3><div data-box></div>' +
      '<div class="cw-row cw-fl"><button class="cw-b p" type="button" data-x>✕ 關閉</button></div>',
      function (ov, close) {
        var ACS = { k: 0, i: -1 }, TAB = focus === 'friends' ? 'fr' : focus === 'ach' ? 'ach' : focus === 'inbox' ? 'msg' : 'res', ISLE = null, ISLE_NET = 0;   /* v218 背包分頁；ISLE＝我的小島資料（神獸、寶石、結界砂） */
        var box = ov.querySelector('[data-box]'), FR = frLoad(), INBOX = INBOX_MEM, inboxFail = false, open = {}, inPg = 0, rOpen = -1, PIMG = {}, NED = null;   /* v81 PIMG={key,arr} 多張圖；NED＝正在編輯的悄悄話 */
        ov.querySelector('[data-x]').addEventListener('click', close);
        function questHTML() {
          var qs = P.qs || [];
          if (!qs.length) return '';
          var left = qs.filter(function (x) { return !x.got; }).length;
          return '<div class="cw-sec"><h4>📋 今日任務<small style="display:inline;margin-left:6px">完成一個領 ' + (P.qDia || 1) + ' 💎・三個都完成加送 🧩 神獸碎片・還有 ' + left + ' 個</small></h4>' +
            qs.map(function (q) {
              return '<div class="cw-q' + (q.got ? ' got' : '') + '"><i>' + q.e + '</i><span>' + esc(q.t) + '</span>' +
                (q.got ? '<em>✅ 已領</em>' : q.ok ? '<button class="cw-mini p" type="button" data-qclaim="' + esc(q.id) + '">領 ' + (P.qDia || 1) + ' 💎</button>' : '<em>進行中</em>') + '</div>';
            }).join('') + '<small>每天 0 點換新的任務。去地圖上走走、採集、留言、拜訪、加好友，就會慢慢完成。</small></div>';
        }
        /* v294 好友里程碑 */
        function mileHTML() {
          if (!P.fm || !P.fm.l) return '';
          var n = P.friends || 0;
          return '<div class="cw-sec"><h4>🏅 好友里程碑<small style="display:inline;margin-left:6px">每個領一次</small></h4>' + P.fm.l.map(function (x) {
            var got = P.fm.got.indexOf(x[0]) >= 0;
            return '<div class="cw-q' + (got ? ' got' : '') + '"><i>👥</i><span>' + (x[0] === 1 ? '第 1 位好友' : '好友滿 ' + x[0] + ' 位') + '</span>' +
              (got ? '<em>✅ 已領</em>' : n >= x[0] ? '<button class="cw-mini p" type="button" data-fmile="' + x[0] + '">領 ' + x[1] + ' 💎</button>' : '<em>' + n + '/' + x[0] + '・💎' + x[1] + '</em>') + '</div>';
          }).join('') + '</div>';
        }
        function paint() {
          var b = P.bag || {}, left = Math.max(0, (P.tradeMax || 3) - (P.trades || 0)), dleft = Math.max(0, (P.diaSellMax || 3) - (P.diaSells || 0));
          var h = '';
          if (TAB === 'res') {
          h = questHTML() + '' + '<div class="cw-sec"><h4>🧺 我的物資</h4><div class="cw-bag">' +
            RES_KEYS.map(function (k) { return '<div><i>' + RES[k][0] + '</i><b>' + (b[k] || 0) + '</b><small>' + RES[k][1] + '</small></div>'; }).join('') +
            '<div><i>💎</i><b>' + (P.dia || 0) + '</b><small>鑽石</small></div></div>' +
            '<small style="margin-top:6px">🥕 ' + ((P.veg || {}).carrot || 0) + '　🥬 ' + ((P.veg || {}).cabbage || 0) + '　🎃 ' + ((P.veg || {}).pumpkin || 0) + '　🍅 ' + ((P.veg || {}).tomato || 0) + '　🌽 ' + ((P.veg || {}).corn || 0) + '（菜園收成，用來餵寵物、做料理）</small>' +
            '<small>累計採集 ' + (P.tres || 0) + ' 個物資、撿到 ' + (P.tdia || 0) + ' 顆鑽石。去地圖上的礦山島、森林島、採石島採集；水果可以在扭蛋島抽、商店島買。</small></div>';
          h += '<div class="cw-sec"><h4>🏪 兌換所<small style="display:inline;margin-left:6px">物資今天還能換 ' + left + ' 次・💎 還能換 ' + dleft + ' 次</small></h4><div class="cw-trade">' +
            RES_KEYS.map(function (k) { return '<button type="button" data-trade="' + k + '"' + (left && (b[k] || 0) >= 10 ? '' : ' disabled') + '>10 ' + RES[k][0] + ' → 1 🪙</button>'; }).join('') +
            '<button type="button" data-trade="dia"' + (dleft && (P.dia || 0) >= 1 ? '' : ' disabled') + '>1 💎 → 10 🪙</button>' +
            '<button type="button" data-trade="pumpkin"' + (left && ((P.veg || {}).pumpkin || 0) >= 5 ? '' : ' disabled') + '>5 🎃 → 1 🪙</button></div></div>';
          }
          if (TAB === 'pet') { if (P.bin && P.bin.length) h += '<div class="cw-sec"><h4>🐲 待接收的神獸<span class="cw-dot">' + P.bin.length + '</span></h4>' + binHTML() + '</div>'; h += petsHTML(); }
          if (TAB === 'gem') h += gemsHTML();
          if (TAB === 'fr') {
          h += '<div class="cw-sec"><h4>🪪 我的海島編號</h4><div class="cw-fid"><b>#' + esc(P.fid || '……') + '</b>' + (P.fid ? '<button class="cw-mini" type="button" data-copyfid>複製</button>' : '') + '</div>' +
            '<small>把海島編號給朋友，對方在這裡輸入就能互加好友。登島碼是你的鑰匙，不要給別人。</small>' +
            '<div class="cw-add"><input class="cw-in" maxlength="6" placeholder="輸入好友的海島編號" autocapitalize="characters" data-fidin><button class="cw-mini p" type="button" data-fadd>加好友</button></div><div class="cw-err" data-ferr></div></div>';
          h += mileHTML();
          h += '<div class="cw-sec"><h4>👥 好友' + (FR ? '（' + FR.length + '）' : '') + '</h4>' + friendsHTML() + '</div>';
          }
          if (TAB === 'msg') h += '<div class="cw-sec"><h4>✉️ 悄悄話' + (P.unread ? '<span class="cw-dot">' + P.unread + '</span>' : '') + '</h4>' + inboxHTML() + '</div>';
          if (TAB === 'ach') h = '<div class="cw-sec"><h4>🏅 我的成就</h4><div data-ah></div></div>';
          h = tabsHTML() + h;
          nedKeep(); var keep = ov.querySelector('[data-fidin]'), kv = keep ? keep.value : '', rk = ov.querySelector('[data-rt]'), rv = rk ? rk.value : '', nk = ov.querySelector('[data-nt]'), nkf = nk ? nk.dataset.nt : '', nv = nk ? nk.value : '';
          box.innerHTML = h;
          if (TAB === 'ach') achBox(box.querySelector('[data-ah]'), String(P.fid || ''), ACS, close, function () { TAB = 'fr'; paint(); });
          if (kv) ov.querySelector('[data-fidin]').value = kv;
          var rk2 = ov.querySelector('[data-rt]'); if (rk2 && rv) rk2.value = rv;   // 重畫時保留正在打的回覆
          var nk2 = nkf && ov.querySelector('[data-nt="' + nkf + '"]'); if (nk2 && nv) nk2.value = nv;   // v80 也保留正在打的悄悄話（加圖片時會重畫）
        }
        /* v218 背包分頁、神獸寵物、寶石材料 */
        function tabsHTML() {
          var bn = (P.bin || []).length;
          return '<div class="cw-tabs">' + [['res', '🧺 物資'], ['ach', '🏅 成就'], ['pet', '🐲 神獸寵物' + (bn ? '<span class="cw-dot">' + bn + '</span>' : '')], ['gem', '🔮 寶石材料'], ['fr', '👥 好友' + (fmReady() ? '<span class="cw-dot">' + fmReady() + '</span>' : '')], ['msg', '✉️ 悄悄話' + (P.unread ? '<span class="cw-dot">' + P.unread + '</span>' : '')]].map(function (x) {
            return '<button type="button" data-tab="' + x[0] + '"' + (TAB === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>';
          }).join('') + '</div>';
        }
        function isleGet() {
          if (window.ISLE_DATA) { try { var d = window.ISLE_DATA(); if (d) return d; } catch (e) {} }
          if (ISLE) return ISLE;
          try { var o = JSON.parse(localStorage.getItem('aikb-isle') || 'null'); if (o && o.c === P.code && o.d && o.d.mine) return o.d; } catch (e) {}
          return null;
        }
        function isleLoad() {   /* 首頁有現成的小島資料就直接用；文章頁或還沒資料才問後台（每次打開背包最多一次） */
          if ((window.ISLE_DATA && window.ISLE_DATA()) || ISLE_NET) return;
          ISLE_NET = 1;
          api({ a: 'island' }).then(function (j) { if (j && j.ok && j.island && j.island.mine) { ISLE = j.island; if (ov.parentNode && (TAB === 'pet' || TAB === 'gem')) paint(); } }).catch(function () {});
        }
        var PNAME = { hamster: ['🐹', '倉鼠'], rabbit: ['🐰', '兔兔'], turtle: ['🐢', '烏龜'], dog: ['🐶', '狗狗'], cat: ['🐱', '貓貓'], parrot: ['🦜', '鸚鵡'], fox: ['🦊', '狐狸'], panda: ['🐼', '熊貓'] };
        function pIco(k, p) { return BNAME[k] ? (window.IslandBeasts ? beastIcon(k, p) : BNAME[k][0]) : (PNAME[k] || ['🐾'])[0]; }
        /* v235 神獸數值：星等、HP 算法和神獸試煉島（trial.html 的 stars、hp）相同，要一起改 */
        var BSTAT = { dragon: ['水', 105], phoenix: ['火', 85], qilin: ['木', 100], tiger: ['金', 90], tortoise: ['土', 120] };
        function bHp(k, iv, lv, p) { return Math.round(Math.round((BSTAT[k] || ['', 100])[1] * (1 + iv / 31 * 0.5) * (1 + (lv - 1) * 0.15)) * ((p && p.aw ? 1.3 : 1) + (p && p.sh ? 0.2 : 0))); }   // v237 覺醒 ×1.3、異色再 +0.2
        /* v237 五行塔攻擊（簡單・普通・困難）與心，和後台 TW_ATK、TW_HEART 相同 */
        function bAtk(p) { var x = (p.aw ? 1 : 0) + (p.sh ? 1 : 0); return (1 + x) + '・' + (2 + x) + '・' + (3 + x); }
        function bHeart(p, lv) { return [0, 3, 3, 4, 4, 5, 5, 6, 6, 7, 8][Math.max(1, Math.min(10, lv))] + (p.aw ? 2 : 0) + (p.sh ? 1 : 0); }
        function bStar(iv) { var n = iv >= 28 ? 5 : iv >= 22 ? 4 : iv >= 15 ? 3 : iv >= 8 ? 2 : 1; return '<span class="cw-star">' + '★★★★★'.slice(0, n) + '<em>' + '★★★★★'.slice(n) + '</em></span>'; }
        /* v236 碎片小表格：神獸寵物頁、寶石材料頁（放最上面）共用 */
        function shardOf(sh, k) { var a = ['head', 'body', 'foot'].map(function (p) { return sh[k + '.' + p] || 0; }); return { a: a, n: a[0] + a[1] + a[2], ok: a[0] > 0 && a[1] > 0 && a[2] > 0 }; }
        function shardHTML(sh) {
          var tot = 0, g = '<span class="h"></span>' + ['頭', '身', '腳', '合計'].map(function (x) { return '<span class="h">' + x + '</span>'; }).join('');
          Object.keys(BNAME).forEach(function (k) {
            var s = shardOf(sh, k); tot += s.n;
            g += '<span class="n"><em>' + pIco(k) + '</em>' + BNAME[k][1] + (s.ok ? '<span class="cw-tag">⛩️ 可以召喚</span>' : '') + '</span>' + s.a.map(function (c) { return c ? '<b>' + c + '</b>' : '<span class="z">0</span>'; }).join('') + (s.n ? '<b class="s">' + s.n + '</b>' : '<span class="z">0</span>');
          });
          return '<div class="cw-sec"><h4>🧩 神獸碎片（共 ' + tot + ' 片）</h4><div class="cw-shd">' + g + '</div><small style="margin-top:6px">同一種的頭、身、腳各 1 片可以召喚；覺醒要同種 3 片，不分部位。</small></div>';
        }
        function petsHTML() {
          var d = isleGet(), o = '';
          if (!d) return '<div class="cw-sec"><h4>🐲 我的神獸與寵物</h4><small>載入中…</small></div>';
          var sh = (P.bt || {}).sh || d.bsh || {}, ps = (d.pets || []).slice(), bs = ps.filter(function (p) { return BNAME[p.k]; }), ns = ps.filter(function (p) { return !BNAME[p.k]; });
          o += '<div class="cw-sec"><h4>🐲 島上的神獸（' + bs.length + '）</h4>' + (bs.length ? bs.map(function (p) {
            var bn = BNAME[p.k], tags = (p.aw ? '<span class="cw-tag">👑 覺醒</span>' : '') + (p.sh ? '<span class="cw-tag sh">✨ 異色</span>' : '');
            var lv = p.lv || 1, iv = p.iv || 0, aff = p.aff || 0, bs0 = BSTAT[p.k], sd = shardOf(sh, p.k), h = bHp(p.k, iv, lv, p), mx = bHp(p.k, 31, 10, { aw: 1, sh: 1 });
            return '<div class="cw-bst"><div class="cw-pl"><i>' + pIco(p.k, p) + '</i><div><b>' + bn[1] + ' Lv' + lv + '</b>' + tags + bStar(iv) + (p.n && p.n !== bn[1] ? '<small>名字「' + esc(p.n) + '」</small>' : '') + '</div></div>' +
              '<div class="cw-ln"><span>❤️ HP <b>' + h + '</b></span><span>最高 ' + mx + '</span></div><div class="cw-bar"><i style="width:' + Math.round(h / mx * 100) + '%"></i></div>' +
              '<div class="cw-ln"><span>⚔️ 塔攻擊 <b>' + bAtk(p) + '</b></span><span>❤️ 塔的心 <b>' + bHeart(p, lv) + '</b></span></div>' +
              '<div class="cw-kv"><span>屬性 <b>' + bs0[0] + '</b></span><span>等級 <b>' + lv + ' / 10</b></span><span>個體值 IV <b>' + iv + ' / 31</b></span><span>基礎 HP <b>' + bs0[1] + '</b></span></div>' +
              '<div class="cw-ln"><span>💗 親密度 <b>' + aff + '</b></span><span>' + (lv < 10 ? '下一級還差 ' + (10 - aff % 10) : '已滿級') + '</span></div><div class="cw-bar af"><i style="width:' + (lv >= 10 ? 100 : aff % 10 * 10) + '%"></i></div>' +
              '<div class="cw-ln"><span>🧩 碎片 頭 <b>' + sd.a[0] + '</b>・身 <b>' + sd.a[1] + '</b>・腳 <b>' + sd.a[2] + '</b></span><span>共 ' + sd.n + '</span></div></div>';
          }).join('') + '<small style="margin-top:6px">❤️ HP＝排行榜戰力；⚔️ 塔攻擊＝五行塔答對一題扣對手幾滴血（簡單・普通・困難）；塔的心＝能答錯的量。要換神獸：🏝️ 我的小島點 ⛩️ 五行神殿。</small>' : '<small>還沒有神獸。到 🐲 神獸試煉島召喚，或在扭蛋島抽。</small>') + '</div>';
          o += shardHTML(sh);
          var col = P.bcol || {}, cl = [];
          Object.keys(col).forEach(function (k) { (col[k] || []).forEach(function (x) { cl.push({ k: k, x: x }); }); });
          if (cl.length) o += '<div class="cw-sec"><h4>📦 神獸收藏（' + cl.length + '）</h4>' + cl.map(function (c) {
            var bn = BNAME[c.k] || ['🐲', c.k], x = c.x, lv = 1 + Math.min(9, Math.floor((x.aff || 0) / 10));
            return '<div class="cw-pl"><i>' + pIco(c.k, x) + '</i><div><b>' + bn[1] + ' Lv' + lv + '</b>' + (x.aw ? '<span class="cw-tag">👑 覺醒</span>' : '') + (x.sh ? '<span class="cw-tag sh">✨ 異色</span>' : '') + bStar(x.iv || 0) + '<small>❤️ HP ' + bHp(c.k, x.iv || 0, lv, x) + '・⚔️ ' + bAtk(x) + '・塔的心 ' + bHeart(x, lv) + '・IV ' + (x.iv || 0) + ' / 31・親密度 ' + (x.aff || 0) + '</small></div></div>';
          }).join('') + '<small style="margin-top:6px">收藏是重複抽到的神獸，隨時可以到 🏝️ 我的小島的 ⛩️ 五行神殿換上小島，也可以送好友或到商店島換資源。</small></div>';
          o += '<div class="cw-sec"><h4>🐾 寵物（' + ns.length + '）</h4>' + (ns.length ? ns.map(function (p) {
            var a = PNAME[p.k] || ['🐾', p.k];
            return '<div class="cw-pl"><i>' + a[0] + '</i><div><b>' + esc(p.n || a[1]) + ' Lv' + (p.lv || 1) + '</b><small>' + a[1] + (p.full != null ? '・飽足 ' + p.full + '%' : '') + '</small></div></div>';
          }).join('') : '<small>還沒有寵物。到 🏝️ 我的小島領養。</small>') + '</div>';
          return o;
        }
        function gemsHTML() {
          var d = isleGet(), bt = P.bt || {}, sh = bt.sh || (d && d.bsh) || {}, o = shardHTML(sh);
          var EL = [['metal', '⚙️', '金'], ['wood', '🌿', '木'], ['water', '💧', '水'], ['fire', '🔥', '火'], ['earth', '⛰️', '土']];
          if (!d) o += '<div class="cw-sec"><h4>🔮 五行寶石</h4><small>載入中…</small></div>';
          else {
            var G = (d.gem || {}).g || {}, tot = 0, g = '<div class="cw-gem"><span class="h"></span>' + [1, 2, 3, 4, 5].map(function (l) { return '<span class="h">Lv' + l + '</span>'; }).join('');
            EL.forEach(function (e) { g += '<span>' + e[1] + ' ' + e[2] + '</span>'; for (var l = 1; l <= 5; l++) { var c = G[e[0] + '.' + l] || 0; tot += c; g += c ? '<b>' + c + '</b>' : '<span class="z">0</span>'; } });
            o += '<div class="cw-sec"><h4>🔮 五行寶石（共 ' + tot + ' 顆）</h4>' + g + '</div><small style="margin-top:6px">到 🏝️ 我的小島 →「🔮 五行寶石萃煉」萃取、合成，或幫覺醒神獸萃煉異色。</small></div>';
          }
          o += '<div class="cw-sec"><h4>🧪 材料</h4><div class="cw-bag">' +
            '<div><i>✨</i><b>' + (d ? ((d.gu || {}).sand || 0) : '…') + '</b><small>結界砂</small></div>' +
            '<div><i>🍑</i><b>' + (bt.fr || 0) + '</b><small>神獸果</small></div>' +
            '<div><i>💎</i><b>' + (P.dia || 0) + '</b><small>鑽石</small></div></div></div>';
          return o;
        }
        /* v92 好友依最近上島排序（新的在上面）；舊後台只有 M/d 時用日期推算 */
        function frSeenT(f) {
          if (f.seenT) return +f.seenT;
          var m = /^(\d+)\/(\d+)$/.exec(f.seen || ''); if (!m) return 0;
          var n = new Date(), d = new Date(n.getFullYear(), +m[1] - 1, +m[2], 12);
          if (d - n > 2 * 864e5) d.setFullYear(d.getFullYear() - 1);
          return +d;
        }
        function frSort(a) { return a.map(function (f, i) { return { f: f, i: i, t: frSeenT(f) }; }).sort(function (x, y) { return (y.t - x.t) || (x.i - y.i); }).map(function (x) { return x.f; }); }
        function friendsHTML() {
          if (!FR) return '<small>載入中…</small>';
          if (!FR.length) return '<small>還沒有好友。把你的海島編號分享給朋友，或輸入朋友的海島編號。</small>';
          return '<div class="cw-fr">' + frSort(FR).map(function (f) {
            var o = open[f.fid] || '';
            return '<div><div class="h"><i>' + av(f) + '</i><b>' + esc(f.nick) + '</b><small style="margin:0">#' + esc(f.fid) + '</small></div>' +
              '<div class="d">🪙 ' + f.bal + '　' + bagLine(f.bag) + '　💎 ' + f.dia + (f.seen ? '・最近上島 ' + esc(f.seen) : '') + '</div>' +
              '<div class="k">' + (f.gifted ? '<span class="cw-mini" style="opacity:.6;cursor:default">🎁 今天送過了</span>' : '<button class="cw-mini" type="button" data-op="gift" data-f="' + esc(f.fid) + '">🎁 送禮</button>') +
              (window.ISLE_VISIT ? '<button class="cw-mini" type="button" data-visit="' + esc(f.fid) + '">🏝️ 參觀</button>' : '') +
              '<button class="cw-mini" type="button" data-fach="' + esc(f.fid) + '">🏅 成就</button>' +
              '<button class="cw-mini" type="button" data-op="note" data-f="' + esc(f.fid) + '">✉️ 悄悄話</button><button class="cw-mini" type="button" data-fdel="' + esc(f.fid) + '" data-n="' + esc(f.nick) + '">移除</button></div>' +
              (o === 'gift' ? '<div class="k" style="margin-top:6px">' + RES_KEYS.map(function (k) { return '<button class="cw-mini p" type="button" data-gift="' + k + '" data-f="' + esc(f.fid) + '"' + '>' + RES[k][0] + ' 送 5 個</button>'; }).join('') + '</div><small>每天可以送每位好友 5 個物資（從你的背包扣）。</small>' + beastGiftHTML(f.fid) : '') +
              (o === 'note' ? '<textarea class="cw-ta" maxlength="300" placeholder="寫給 ' + esc(f.nick) + ' 的悄悄話（300 字內，可以貼網址）" data-nt="' + esc(f.fid) + '"></textarea>' + pimgHTML('f:' + f.fid) + '<button class="cw-mini p" type="button" data-send="' + esc(f.fid) + '">送出</button>' : '') +
              '</div>';
          }).join('') + '</div>';
        }
        /* 神獸收藏（重複抽到的）可以送給好友；不算每天送禮次數，互送就是交換 */
        var BNAME = { dragon: ['🐉', '水靈龍'], phoenix: ['🔥', '火鳳凰'], qilin: ['🦌', '木麒麟'], tiger: ['🐯', '金白虎'], tortoise: ['🐢', '土靈龜'] };
        /* v78 好友送的神獸要自己接受：住進小島或收藏起來，也可以婉拒（退回）；都不會讓試煉島變難 */
        function binHTML() {
          return (P.bin || []).map(function (g) {
            var bn = BNAME[g.k] || ['🐲', g.k], days = Math.max(1, Math.ceil((g.left || 0) / 86400000));
            return '<div style="padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.07);margin-bottom:8px"><div><b>' + beastIcon(g.k, g) + ' ' + bn[1] + '</b> <small style="display:inline">' + (g.aw ? '👑 覺醒・' : '') + (g.sh ? '✨ 異色・' : '') + 'Lv' + (1 + Math.min(9, Math.floor((g.aff || 0) / 10))) + '・IV ' + g.iv + '・來自 ' + esc(g.nick || '好友') + '・' + days + ' 天內要決定</small></div>' +
              '<div class="k" style="margin-top:6px"><button class="cw-mini p" type="button" data-bin="' + esc(g.id) + '" data-do="pet">🏝️ 住進小島</button>' +
              '<button class="cw-mini p" type="button" data-bin="' + esc(g.id) + '" data-do="bag">📦 收藏起來</button>' +
              '<button class="cw-mini" type="button" data-bin="' + esc(g.id) + '" data-do="no">↩️ 婉拒</button></div></div>';
          }).join('') + '<small>住進小島時，如果島上已經有同一種，原本那隻會放進收藏。收下好友送的神獸不會讓試煉島變難。</small>';
        }
        function beastGiftHTML(fid) {
          var bb = P.bbag || {}, ks = Object.keys(bb).filter(function (k) { return bb[k] > 0 && BNAME[k]; });
          if (!ks.length) return '';
          return '<div class="k" style="margin-top:6px">' + ks.map(function (k) { return '<button class="cw-mini p" type="button" data-bgift="' + k + '" data-f="' + esc(fid) + '">' + beastIcon(k) + ' 送' + BNAME[k][1] + '（收藏 ' + bb[k] + '）</button>'; }).join('') + '</div><small>🐲 神獸收藏可以送給好友（先送沒覺醒、不是異色、IV 最低的那隻，等級會跟著過去）：對方會收到通知，自己選住進小島或收藏起來（7 天內沒回應會退回）。互送就是交換。</small>';
        }
        /* v80 悄悄話附圖：選好的圖先縮到 1024px JPEG，送出時一起帶上 */
        function pimgHTML(key) {   /* v81 最多 4 張 */
          var arr = PIMG.key === key ? PIMG.arr : [];
          return '<div class="cw-pimg">' + arr.map(function (d, i) { return '<span class="cw-pi"><img src="' + d + '" alt=""><button type="button" data-pimgx="' + i + '" aria-label="拿掉這張圖片">✕</button></span>'; }).join('') +
            (arr.length < 4 ? '<button class="cw-mini" type="button" data-pimg="' + esc(key) + '">🖼️ 加圖片' + (arr.length ? '（' + arr.length + '/4）' : '') + '</button>' : '') + '</div>';
        }
        function nedHTML() {   /* v81 編輯自己傳出的悄悄話 */
          var n = NED.keep.length + NED.add.length;
          return '<textarea class="cw-ta" maxlength="300" data-net>' + esc(NED.text) + '</textarea><div class="cw-pimg">' +
            NED.keep.map(function (id, i) { return '<span class="cw-pi">' + (NIMG[id] ? '<img src="data:image/jpeg;base64,' + NIMG[id] + '" alt="">' : '<em>🖼️</em>') + '<button type="button" data-nekx="' + i + '" aria-label="拿掉這張圖片">✕</button></span>'; }).join('') +
            NED.add.map(function (d, i) { return '<span class="cw-pi"><img src="' + d + '" alt=""><button type="button" data-neax="' + i + '" aria-label="拿掉這張圖片">✕</button></span>'; }).join('') +
            (n < 4 ? '<button class="cw-mini" type="button" data-nepic>🖼️ 加圖片（' + n + '/4）</button>' : '') + '</div>' +
            '<div class="k"><button class="cw-mini p" type="button" data-nesave>💾 儲存修改</button><button class="cw-mini" type="button" data-necancel>取消</button></div><small>儲存後對方會看到「已編輯」和時間。</small>';
        }
        function nedKeep() { var ta = ov.querySelector('[data-net]'); if (ta && NED) NED.text = ta.value; }
        function pickImgs(arr, used, done) {   /* 選多張圖，縮好放進 arr（合計最多 4 張） */
          var fin = document.createElement('input'); fin.type = 'file'; fin.accept = 'image/*'; fin.multiple = true;
          fin.onchange = function () {
            var fs = [].slice.call(fin.files || []).filter(function (f) { return /^image\//.test(f.type); }), room = 4 - used - arr.length;
            if (!fs.length) return; if (fs.length > room) { toast('最多 4 張圖片，只加前 ' + room + ' 張'); fs = fs.slice(0, room); }
            fs.reduce(function (pr, f) { return pr.then(function () { return noteShrink(f).then(function (du) { if (arr.length + used < 4) arr.push(du); }, function () { toast('⚠️ 有一張圖片太大或讀不出來，已略過'); }); }); }, Promise.resolve()).then(done);
          };
          fin.click();
        }
        function b64s(arr) { return (arr || []).map(function (d) { return d.slice(d.indexOf(',') + 1); }); }
        function inboxHTML() {
          if (!INBOX) return inboxFail ? '<button class="cw-mini" type="button" data-inbox>打開收件匣</button>' : '<small>載入中…</small>';
          if (!INBOX.length) return '<small>還沒有悄悄話。</small>';
          var IN_PER = 5, pages = Math.ceil(INBOX.length / IN_PER); if (inPg >= pages) inPg = pages - 1; if (inPg < 0) inPg = 0;   /* 悄悄話 5 則一頁 */
          return INBOX.slice(inPg * IN_PER, inPg * IN_PER + IN_PER).map(function (n, i) {
            var ix = inPg * IN_PER + i, isFr = !n.mine && n.fid && (P.fl || []).indexOf(String(n.fid)) >= 0, dock = !n.mine && String(n.text || '').indexOf('📮 回覆了你的留言：') === 0, gdn = !n.mine && String(n.text || '').indexOf('🛡️ 你在「') === 0, bmn = !n.mine && String(n.text || '').indexOf('🏗️ 恭喜船長！你的小島有 ') === 0;   /* v134 守護通知：直接去領 */
            /* v77 每則悄悄話可以直接回覆（對方要是好友；就是寄一則悄悄話給他） */
            var btns = (dock ? '<button class="cw-mini" type="button" data-msgdock>📮 前往留言碼頭</button>' : '') + (bmn ? '<button class="cw-mini p" type="button" data-bgo>🎁 去領滿級獎勵</button>' : '') + (gdn ? (+P.gpend > 0 ? '<button class="cw-mini p" type="button" data-ggo>🎁 去領守護獎勵</button>' : '<button class="cw-mini" type="button" data-gdlog>📜 看領了什麼</button>') : '') + (isFr ? '<button class="cw-mini" type="button" data-rp="' + ix + '">↩️ 回覆</button>' : '') +
              /* v81 自己傳的可以編輯、收回；收到的可以從自己的收件匣刪掉 */
              (n.id && n.mine && !n.sys ? '<button class="cw-mini" type="button" data-ned="' + ix + '">✏️ 編輯</button><button class="cw-mini" type="button" data-ndel="' + ix + '">🗑️ 收回</button>' : '') +
              (n.id && !n.mine ? '<button class="cw-mini" type="button" data-ndel="' + ix + '">🗑️ 刪除</button>' : '');
            /* v80 自己傳出的悄悄話也列出來（↗️ 我 → 對方），換個底色；圖片按了才載入，只有寄件人、收件人看得到 */
            var head = n.mine ? '↗️ <b>我</b> → ' + av(n) + ' <b>' + esc(n.nick) + '</b>' : av(n) + ' <b>' + esc(n.nick) + '</b>';
            var ims = n.imgs || [], got = ims.filter(function (k) { return NIMG[k]; }).length;
            var pic = ims.length ? (got === ims.length ? ims.map(function (k) { return '<img src="data:image/jpeg;base64,' + NIMG[k] + '" alt="悄悄話圖片">'; }).join('') : '<div class="k" style="margin-top:6px"><button class="cw-mini" type="button" data-nimg="' + esc(ims.join(',')) + '">🖼️ 看圖片' + (ims.length > 1 ? '（' + ims.length + ' 張）' : '') + '</button></div>') : '';
            if (NED && NED.id === n.id) return '<div class="cw-note me">' + head + ' <small>' + esc(n.t) + '</small>' + nedHTML() + '</div>';
            return '<div class="cw-note' + (n.mine ? ' me' : '') + '">' + head + ' <small>' + esc(n.t) + (n.ed ? '・<span class="cw-ed">✏️ 已編輯 ' + esc(n.ed) + '</span>' : '') + '</small><br>' + linkify(n.text) + pic + (btns ? '<div class="k" style="margin-top:6px">' + btns + '</div>' : '') +
              (rOpen === ix && isFr ? '<textarea class="cw-ta" maxlength="298" placeholder="回覆 ' + esc(n.nick) + '（300 字內，可以貼網址）" data-rt="' + ix + '"></textarea>' + pimgHTML('r:' + ix) + '<button class="cw-mini p" type="button" data-rsend="' + ix + '">送出回覆</button>' : '') + '</div>';
          }).join('') + (pages > 1 ? '<div class="cw-pager"><button class="cw-mini" type="button" data-inpg="-1"' + (inPg ? '' : ' disabled') + '>‹ 上一頁</button><small>' + (inPg + 1) + ' / ' + pages + '</small><button class="cw-mini" type="button" data-inpg="1"' + (inPg < pages - 1 ? '' : ' disabled') + '>下一頁 ›</button></div>' : '');
        }
        function busy(btn) { if (btn) { btn.disabled = true; btn.textContent = '…'; } }
        function fail(j) { toast('⚠️ ' + errText(j)); paint(); }
        function loadInbox() { api({ a: 'inbox' }).then(function (j) { INBOX = INBOX_MEM = (j && j.inbox) || []; inboxFail = false; paint(); }).catch(function () { inboxFail = true; if (!INBOX) paint(); }); }
        ov.addEventListener('click', function (e) {
          var t = e.target.closest('button'); if (!t || !box.contains(t)) return;
          var d = t.dataset;
          if (d.tab) { TAB = d.tab; if (TAB === 'pet' || TAB === 'gem') isleLoad(); paint(); var tb = ov.querySelector('.cw-box'); if (tb) tb.scrollTop = 0; return; }
          if (d.inpg != null) { inPg += +d.inpg; paint(); var pg = ov.querySelector('.cw-pager'), nt = pg && pg.parentNode.querySelector('.cw-note'); if (nt) nt.scrollIntoView({ block: 'nearest' }); return; }
          if (d.bgo != null) { close(); if (window.COINS && COINS.goBuild) COINS.goBuild(); else location.href = '../../index.html#mine'; return; }   // v238 滿級通知
          if (d.ggo != null) { close(); if (window.COINS && COINS.goGuard) COINS.goGuard(); return; }   // v134；v177 到我的小島直接打開禮物包、顯示領到什麼
          if (d.gdlog != null) { close(); return; }   // v177 已經領過：關掉信箱，守護獎勵紀錄由首頁接手打開
          if (d.msgdock != null) { close(); if (location.hash !== '#msg') location.hash = '#msg'; else window.dispatchEvent(new Event('hashchange')); }
          else if (d.qclaim) {   // v113 按下馬上算好（已領＋鑽石），後台在背景確認；沒成功再收回
            var qid = d.qclaim, qc = P.qDia || 1, qq = (P.qs || []).filter(function (x) { return x.id === qid; })[0];
            if (!qq || qq.got) return;
            qq.got = true; QP[qid] = { c: qc, t: 0 }; P.dia = (P.dia || 0) + qc; P.tdia = (P.tdia || 0) + qc; emit({ t: 'p' });
            toast('📋 任務完成！領到 💎' + qc); paint();
            api({ a: 'qclaim', id: qid }).then(function (j) {
              if (!j.ok) { if (j.err === 'got') delete QP[qid]; else qpUndo(qid); return fail(j); }
              if (QP[qid]) QP[qid].t = Date.now();
              if (j.qshard) toast('🧩 三個任務都完成，送你' + j.qshard.name + '碎片（' + ({ head: '頭', body: '身', foot: '腳' }[j.qshard.part] || '') + '）！'); paint();
            }).catch(function () { qpUndo(qid); netFail(); paint(); });
          } else if (d.fmile) {   // v294 按下馬上算好，後台在背景確認
            var fn = +d.fmile, fx = P.fm.l.filter(function (x) { return x[0] === fn; })[0];
            if (!fx || P.fm.got.indexOf(fn) >= 0) return;
            FP[fn] = { c: fx[1], t: 0 }; P.fm.got.push(fn); P.dia = (P.dia || 0) + fx[1]; P.tdia = (P.tdia || 0) + fx[1]; emit({ t: 'p' });
            toast('🏅 好友里程碑達成！領到 💎' + fx[1]); paint();
            api({ a: 'fmclaim', n: fn }).then(function (j) {
              if (!j.ok) { if (j.err === 'got') delete FP[fn]; else fpUndo(fn); return fail(j); }
              if (FP[fn]) FP[fn].t = Date.now();
            }).catch(function () { fpUndo(fn); netFail(); paint(); });
          } else if (d.trade) {
            busy(t);
            api({ a: 'trade', k: d.trade }).then(function (j) {
              if (!j.ok) return fail(j);
              toast('🏪 換到 ' + j.add + ' 枚金幣！'); paint();
              if (window.TRADE_FX) { var tg = d.trade === 'dia' ? ['💎', 1] : d.trade === 'pumpkin' ? ['🎃', 5] : [RES[d.trade][0], 10]; window.TRADE_FX([tg], [['🪙', j.add]], d.trade === 'dia'); }
            }).catch(function () { netFail(); paint(); });
          } else if (d.fach) achOpen(d.fach);
          else if (d.visit) { close(); window.ISLE_VISIT(d.visit, '', 'bag'); }   // 參觀頁會出現「🎒 返回我的背包」
          else if (d.giftpack != null) { close(); if (window.COINS && window.COINS.giftOpen) window.COINS.giftOpen(function () { bag(); }); }
          else if (d.copyfid != null) copy('#' + P.fid, '🪪 已複製海島編號 #' + P.fid);
          else if (d.fadd != null) {
            var inp = ov.querySelector('[data-fidin]'), v = inp.value.replace(/[^0-9a-z]/gi, '').toUpperCase(), fe = ov.querySelector('[data-ferr]');
            if (v.length !== 5) { fe.textContent = '海島編號是 5 個字'; return; }
            busy(t);
            api({ a: 'fadd', fid: v }).then(function (j) {
              if (!j.ok) { paint(); ov.querySelector('[data-ferr]').textContent = errText(j); return; }
              FR = j.friends || FR; frSave(FR); ov.querySelector('[data-fidin]').value = ''; paint();
              toast('👥 和 ' + j.added.nick + ' 成為好友了！');
            }).catch(function () { netFail(); paint(); });
          } else if (d.fdel) {
            if (!gAsk(t, '要把「' + d.n + '」從好友移除嗎？', { icon: '👥' })) return;
            busy(t);
            api({ a: 'fdel', fid: d.fdel }).then(function (j) { if (j.ok) { FR = j.friends; frSave(FR); } paint(); }).catch(function () { netFail(); paint(); });
          } else if (d.op) { open[d.f] = open[d.f] === d.op ? '' : d.op; paint(); var ta = ov.querySelector('[data-nt="' + d.f + '"]'); if (ta) ta.focus(); }
          else if (d.bin) {
            var bdo = d.do;
            if (bdo === 'no' && !gAsk(t, '要婉拒這隻神獸嗎？牠會退回給送的人。', { icon: '🐲' })) return;
            busy(t);
            api({ a: 'bin', id: d.bin, do: bdo }).then(function (j) {
              if (!j.ok) return fail(j);
              var bi = j.bin || {}, bn2 = BNAME[bi.k] || ['🐲', bi.name || ''];
              paint();
              toast(bdo === 'no' ? '↩️ 已婉拒，' + bn2[1] + '退回給好友了' : bdo === 'bag' ? '📦 ' + bn2[1] + '放進神獸收藏了' : bi.to === 'swap' ? '🏝️ ' + bn2[1] + '住進小島了，原本那隻放進收藏' : '🏝️ ' + bn2[1] + '住進你的小島了！');
            }).catch(function () { netFail(); paint(); });
          }
          else if (d.bgift) {
            var bk = d.bgift, bf = d.f, bn = BNAME[bk] || ['🐲', ''];
            busy(t);
            api({ a: 'bgift', fid: bf, k: bk }).then(function (j) {
              if (!j.ok) return fail(j);
              FR = j.friends || FR; frSave(FR); open[bf] = ''; paint();
              toast('🐲 已把' + bn[1] + '送出，等好友接受（7 天內沒回應會退回你的收藏）');
            }).catch(function () { netFail(); paint(); });
          }
          else if (d.gift) {
            if (((P.bag || {})[d.gift] || 0) < 5) { toast('⚠️ ' + RES[d.gift][1] + '不足 5 個，無法送禮'); return; }
            /* 先在畫面上扣掉、標成「今天送過了」並提示成功；伺服器說不行再復原 */
            var gk = d.gift, gf = d.f, bagBak = P.bag ? JSON.parse(JSON.stringify(P.bag)) : null, fo = (FR || []).filter(function (x) { return x.fid === gf; })[0], gBak = fo ? fo.gifted : false;
            if (P.bag) P.bag[gk] = Math.max(0, (P.bag[gk] || 0) - 5);
            if (fo) fo.gifted = true;
            open[gf] = ''; paint(); toast('🎁 送出 5 個' + RES[gk][1] + '！');
            function undo(msg) { if (bagBak) P.bag = bagBak; if (fo) fo.gifted = gBak; paint(); toast(msg); }
            api({ a: 'gift', fid: gf, k: gk }).then(function (j) {
              if (!j.ok) return undo('⚠️ 送禮沒成功：' + errText(j));
              FR = j.friends || FR; frSave(FR); paint();
            }).catch(function () { undo('⚠️ 暫時連不上金幣小島，這次送禮沒有送出，請再試一次'); });
          } else if (d.pimg) {
            if (PIMG.key !== d.pimg) PIMG = { key: d.pimg, arr: [] };
            pickImgs(PIMG.arr, 0, paint);
          } else if (d.pimgx != null) { if (PIMG.arr) PIMG.arr.splice(+d.pimgx, 1); paint(); }
          else if (d.nimg) {
            busy(t);
            var nids = d.nimg.split(',');
            Promise.all(nids.map(function (k) { return NIMG[k] ? { ok: true, b64: NIMG[k] } : api({ a: 'nimg', id: k }); })).then(function (js) {
              var miss = 0; js.forEach(function (j, i) { if (j && j.ok && j.b64) NIMG[nids[i]] = j.b64; else miss++; });
              if (miss) toast('⚠️ 有 ' + miss + ' 張圖片讀不到了'); paint();
            }).catch(function () { netFail(); paint(); });
          } else if (d.ned != null) {
            var en = INBOX && INBOX[+d.ned]; if (!en) return;
            NED = { id: en.id, text: en.text || '', keep: (en.imgs || []).slice(), add: [] }; rOpen = -1; paint();
            var nt0 = ov.querySelector('[data-net]'); if (nt0) nt0.focus();
          } else if (d.necancel != null) { NED = null; paint(); }
          else if (d.nekx != null && NED) { nedKeep(); NED.keep.splice(+d.nekx, 1); paint(); }
          else if (d.neax != null && NED) { nedKeep(); NED.add.splice(+d.neax, 1); paint(); }
          else if (d.nepic != null && NED) { nedKeep(); pickImgs(NED.add, NED.keep.length, paint); }
          else if (d.nesave != null && NED) {
            nedKeep(); var ne = NED, ntx = ne.text.trim();
            if (!ntx && !ne.keep.length && !ne.add.length) { toast('內容是空的，要收回請按「🗑️ 收回」'); return; }
            busy(t);
            api({ a: 'nedit', id: ne.id, text: ntx, keep: ne.keep, imgs: b64s(ne.add) }, true).then(function (j) {
              if (!j.ok) return fail(j);
              NED = null; if (j.inbox) INBOX = INBOX_MEM = j.inbox; paint(); toast('✏️ 已儲存修改');
            }).catch(function () { netFail(); paint(); });
          } else if (d.ndel != null) {
            var dn = INBOX && INBOX[+d.ndel]; if (!dn) return;
            if (!gAsk(t, dn.mine ? '要收回這則悄悄話嗎？收回後你和對方都看不到。' : '要刪除這則悄悄話嗎？只會從你的收件匣拿掉，對方那邊還在。', { icon: '🗑️' })) return;
            busy(t);
            api({ a: 'ndel', id: dn.id }, true).then(function (j) {
              if (!j.ok) return fail(j);
              if (j.inbox) INBOX = INBOX_MEM = j.inbox; paint(); toast(dn.mine ? '🗑️ 已收回' : '🗑️ 已刪除');
            }).catch(function () { netFail(); paint(); });
          } else if (d.send) {
            var tx = ov.querySelector('[data-nt="' + d.send + '"]'), msg = tx ? tx.value.trim() : '', simgs = PIMG.key === 'f:' + d.send ? PIMG.arr : [];
            if (!msg && !simgs.length) { if (tx) tx.focus(); return; }
            busy(t);
            api({ a: 'note', fid: d.send, text: msg, imgs: b64s(simgs) }, true).then(function (j) {
              if (!j.ok) return fail(j);
              open[d.send] = ''; PIMG = {}; paint(); toast('✉️ 悄悄話送出了'); loadInbox();
            }).catch(function () { netFail(); paint(); });
          } else if (d.inbox != null) { busy(t); inboxFail = false; loadInbox(); }
          else if (d.rp != null) { var ri = +d.rp; rOpen = rOpen === ri ? -1 : ri; paint(); var rta = ov.querySelector('[data-rt]'); if (rta) rta.focus(); }
          else if (d.rsend != null) {
            var rn = INBOX && INBOX[+d.rsend], rta2 = ov.querySelector('[data-rt]'), rmsg = rta2 ? rta2.value.trim() : '', rimgs = PIMG.key === 'r:' + d.rsend ? PIMG.arr : [];
            if (!rn) return;
            if (!rmsg && !rimgs.length) { if (rta2) rta2.focus(); return; }
            busy(t);
            api({ a: 'note', fid: rn.fid, text: '↩️ ' + rmsg, imgs: b64s(rimgs) }, true).then(function (j) {
              if (!j.ok) return fail(j);
              rOpen = -1; PIMG = {}; paint(); toast('↩️ 已回覆 ' + rn.nick); loadInbox();
            }).catch(function () { netFail(); paint(); });
          }
        });
        INBOX_LIVE = function () { if (!ov.parentNode) { INBOX_LIVE = null; return; } if (rOpen < 0 && !NED) loadInbox(); };   // 背包開著收到新悄悄話就刷新（正在打回覆時不打斷）
        paint();
        var frScrolled = false;
        function frScroll() { if (focus !== 'friends' || frScrolled || !FR) return; var s = [].filter.call(ov.querySelectorAll('.cw-sec'), function (x) { var h = x.querySelector('h4'); return h && h.textContent.indexOf('好友') >= 0; })[0]; if (s) { s.scrollIntoView(); frScrolled = true; } }
        frScroll();
        frFetch().then(function (j) { if (j && j.friends) FR = j.friends; else if (!FR) FR = []; if (!ov.parentNode) return; var bx = ov.querySelector('.cw-box'), y = bx ? bx.scrollTop : 0; paint(); if (bx && frScrolled) bx.scrollTop = y; frScroll(); }).catch(function () { FR = FR || []; if (ov.parentNode) paint(); });
        loadInbox();   /* 一打開背包就在背景抓悄悄話，不用再按「打開收件匣」等它 */
      }, false, 'wide');
  }

  /* 文字裡的網址變成可點的連結（先跳脫，再找網址） */
  function linkify(s) {
    return esc(s).replace(/(https?:\/\/|www\.)[^\s<>"'，。、！？；：）」』】]+/gi, function (u) {
      var tail = '';
      while (/[.,;:!?)\]]$/.test(u)) { tail = u.slice(-1) + tail; u = u.slice(0, -1); }
      var href = /^www\./i.test(u) ? 'https://' + u : u;
      return '<a href="' + href + '" target="_blank" rel="noopener nofollow ugc">' + u + '</a>' + tail;
    }).replace(/\n/g, '<br>');
  }

  /* ---------- 小島造訪紀錄：先秀上次看到的、背景更新；「我來過」改成背景記錄，不讓畫面等 ---------- */
  var VKEY = 'cw-vis', VIS = { t: 0, vs: null }, visReq = null;
  try { var vc = JSON.parse(localStorage.getItem(VKEY) || 'null'); if (vc && vc.vs) VIS = { t: 0, vs: vc.vs }; } catch (e) {}
  function loadVisAll() {
    if (visReq) return visReq;
    visReq = call({ a: 'visall' }).then(function (j) {
      visReq = null;
      if (!j || !j.ok || !j.vs) throw new Error('visall');
      VIS = { t: Date.now(), vs: j.vs };
      try { localStorage.setItem(VKEY, JSON.stringify({ vs: j.vs })); } catch (e) {}
      return VIS.vs;
    }, function (e) { visReq = null; throw e; });
    return visReq;
  }
  function paintVis(el, v) {
    if (!el || !el.isConnected) return;
    if (!v || !v.total) { el.innerHTML = '👣 還沒有人留下足跡，' + (P.code ? '你是第一位登島的船長！' : '取個暱稱，當第一位登島的船長！'); return; }
    var od = el.querySelector('details'), op = !!(od && od.open);   // v252 名單先收折，點一下展開；背景更新時保持原本開或關
    el.innerHTML = '<details' + (op ? ' open' : '') + '><summary><span>👣 <b>' + v.total + '</b> 位船長造訪過</span></summary><div>最近登島：<br>' +
      v.list.map(function (x) { return '<i>' + esc(x.nick) + '<small>' + esc(x.d) + '</small></i>'; }).join('') + '</div></details>';
  }
  function visitedToday(isle) {
    try { var o = JSON.parse(localStorage.getItem('cw-visd') || 'null'); return !!(o && o.d === today() && o.c === P.code && o.i.indexOf(isle) >= 0); } catch (e) { return false; }
  }
  function markVisited(isle) {
    try {
      var o = JSON.parse(localStorage.getItem('cw-visd') || 'null');
      if (!o || o.d !== today() || o.c !== P.code) o = { d: today(), c: P.code, i: [] };
      if (o.i.indexOf(isle) < 0) o.i.push(isle);
      localStorage.setItem('cw-visd', JSON.stringify(o));
    } catch (e) {}
  }
  function visit(isle, name, el) {
    if (!el) return;
    el.className = 'cw-vis';
    if (VIS.vs) paintVis(el, VIS.vs[isle]); else el.innerHTML = '👣 載入造訪紀錄…';
    if (!(VIS.vs && VIS.t && Date.now() - VIS.t < 90000)) {
      loadVisAll().then(function (vs) { paintVis(el, vs[isle]); }).catch(function () {
        // 舊版後台沒有 visall：退回單座島查詢
        call({ a: 'visitors', isle: isle }).then(function (j) { paintVis(el, j && j.v); })
          .catch(function () { if (!VIS.vs && el.isConnected) el.innerHTML = '👣 造訪紀錄暫時連不上'; });
      });
    }
    if (P.code && !visitedToday(isle)) {
      call({ a: 'visit', code: P.code, isle: isle, name: name }).then(function (j) {
        if (j && j.p) apply(j.p);
        if (j && j.ok !== false) { markVisited(isle); if (j.v) { if (VIS.vs) VIS.vs[isle] = j.v; paintVis(el, j.v); } }
      }).catch(function () {});
    }
  }

  /* ---------- 公告：站長發布，大家登島時收到通知 ---------- */
  var ANN = { list: [], max: 0 }, ANN_KEY = 'cw-ann-seen', ANN_CACHE = 'cw-ann-cache';
  try { var ac = JSON.parse(localStorage.getItem(ANN_CACHE) || 'null'); if (ac && Array.isArray(ac.list)) { ANN.list = ac.list; ANN.max = ac.max || 0; } } catch (e) {} // 上次的公告先放著，點開馬上看得到
  function annSeen() {
    var s = P.code ? (+P.annSeen || 0) : 0;
    try { s = Math.max(s, +localStorage.getItem(ANN_KEY) || 0); } catch (e) {}
    return s;
  }
  function annUnread() { var s = annSeen(); return ANN.list.filter(function (a) { return a.id > s; }); }
  function annDot() {
    var d = document.getElementById('annDot'); if (!d) return;
    var n = annUnread().length; d.hidden = !n; d.textContent = n;
  }
  function annLoad() {
    return call({ a: 'anns' }).then(function (j) {
      if (j && j.ok) { ANN.list = j.list || []; ANN.max = j.max || 0; annDot(); try { localStorage.setItem(ANN_CACHE, JSON.stringify({ list: ANN.list, max: ANN.max })); } catch (e) {} }
      return ANN;
    });
  }
  function annMark() {
    try { localStorage.setItem(ANN_KEY, String(ANN.max)); } catch (e) {}
    if (P.code && (+P.annSeen || 0) < ANN.max) api({ a: 'annread', seq: ANN.max }).catch(function () {});
    annDot();
  }
  function annItem(a, isNew, edit) {
    return '<article class="ann' + (isNew ? ' new' : '') + '"><h4>' + esc(a.title) + (isNew ? '<em>新</em>' : '') + '</h4><small>' + esc(a.t) + '・' + esc(a.by) + (a.re ? '・已編輯 ' + esc(a.re) : '') + '</small><div class="ann-t">' + linkify(a.text) + '</div>' +
      (edit ? '<div class="ann-k"><button class="cw-mini" type="button" data-aedit="' + a.id + '">✏️ 編輯</button><button class="cw-mini" type="button" data-adel="' + a.id + '">🗑️ 刪除</button></div>' : '') + '</article>';
  }
  function annShow(popup) {
    var seen = annSeen(), list = popup ? annUnread().slice(0, 5) : ANN.list, canPost = !!(P.code && P.ann);
    if (!popup && list.length) annMark(); // 打開公告清單就算看過
    return modal('<div class="cw-ic">📢</div><h3>' + (popup ? '站長公告' : '公告') + '</h3><div class="ann-list">' +
      (list.length ? list.map(function (a) { return annItem(a, a.id > seen, canPost && !popup); }).join('') : '<p>目前沒有公告。</p>') + '</div>' +
      (canPost && !popup ? '<div class="cw-row"><button class="cw-b" type="button" data-anew>＋ 新增公告</button></div>' : '') +
      '<div class="cw-row"><button class="cw-b p" type="button" data-x>' + (popup ? '知道了' : '關閉') + '</button>' + (popup && ANN.list.length > list.length ? '<button class="cw-b" type="button" data-aall>看全部公告</button>' : '') + '</div>',
      function (ov, close) {
        ov.querySelector('[data-x]').addEventListener('click', function () { close(); if (popup) annMark(); });
        var all = ov.querySelector('[data-aall]'); if (all) all.addEventListener('click', function () { close(); annShow(false); });
        ov.addEventListener('click', function (e) {
          var t = e.target.closest('button'); if (!t) return;
          if (t.dataset.anew != null) { close(); annEdit(null); }
          else if (t.dataset.aedit) { close(); annEdit(+t.dataset.aedit); }
          else if (t.dataset.adel) {
            if (!gAsk(t, '要刪除這則公告嗎？', { icon: '🗑️' })) return;
            t.disabled = true;
            api({ a: 'anndel', id: +t.dataset.adel }).then(function (j) {
              if (!j.ok) { toast('⚠️ ' + errText(j)); t.disabled = false; return; }
              toast('🗑️ 公告已刪除'); close(); annLoad().then(function () { annShow(false); });
            }).catch(function () { t.disabled = false; netFail(); });
          }
        });
      }, popup, 'wide');
  }
  function annEdit(id) {
    var cur = id ? ANN.list.filter(function (a) { return a.id === id; })[0] : null;
    modal('<div class="cw-ic">✍️</div><h3>' + (cur ? '編輯公告' : '新增公告') + '</h3>' +
      '<input class="cw-in" maxlength="40" placeholder="標題（40 字內）" value="' + esc(cur ? cur.title : '') + '">' +
      '<textarea class="cw-ta" maxlength="500" placeholder="公告內容（500 字內，可以貼網址）" style="min-height:130px">' + esc(cur ? cur.text : '') + '</textarea><div class="cw-err"></div>' +
      '<div class="cw-row"><button class="cw-b p" type="button" data-ok>' + (cur ? '儲存' : '發布') + '</button><button class="cw-b" type="button" data-x>取消</button></div>' +
      '<small>發布後，所有人下次登島都會收到通知。</small>',
      function (ov, close) {
        var ti = ov.querySelector('.cw-in'), tx = ov.querySelector('.cw-ta'), err = ov.querySelector('.cw-err'), ok = ov.querySelector('[data-ok]');
        ov.querySelector('[data-x]').addEventListener('click', function () { close(); annShow(false); });
        ok.addEventListener('click', function () {
          if (tx.value.trim().length < 2) { err.textContent = ERR.annshort; return; }
          ok.disabled = true; ok.textContent = '送出中…';
          api({ a: cur ? 'annedit' : 'annpost', id: id || 0, title: ti.value.trim(), text: tx.value }, true).then(function (j) {
            ok.disabled = false; ok.textContent = cur ? '儲存' : '發布';
            if (!j.ok) { err.textContent = errText(j); return; }
            toast(cur ? '✏️ 公告已更新' : '📢 公告發布了！'); close(); annLoad().then(function () { annShow(false); });
          }).catch(function () { ok.disabled = false; ok.textContent = cur ? '儲存' : '發布'; err.textContent = '連不上金幣小島，請稍後再試'; });
        });
        setTimeout(function () { ti.focus(); }, 60);
      }, true, 'wide');
  }
  /* 點公告：先用上次存的內容馬上打開，背景再更新；有新內容就重畫（不用空等網路） */
  function annOpen() {
    var had = ANN.list.length > 0 || ANN.max > 0, before = JSON.stringify(ANN.list), close = null;
    if (had) close = annShow(false);
    annLoad().then(function () {
      if (!had) { annShow(false); return; }
      if (JSON.stringify(ANN.list) !== before && close && document.querySelector('.cw-ov .ann-list')) { close(); annShow(false); }
    }).catch(function () { if (!had) toast('⚠️ 暫時連不上公告，請稍後再試'); });
  }
  function whenIdle(fn, tries) {
    tries = tries || 0;
    if (document.querySelector('#mission:not([hidden]),#intro:not([hidden]),.cw-ov') && tries < 120) { setTimeout(function () { whenIdle(fn, tries + 1); }, 1000); return; }
    fn();
  }
  function annCheck() {
    return annLoad().then(function () {
      if (!annUnread().length) return;
      whenIdle(function () { if (annUnread().length) annShow(true); });
    });
  }

  /* ---------- 啟動 ---------- */
  load();
  injectCSS();
  if (TOP) {
    window.addEventListener('message', function (e) { if (e.origin === location.origin && e.data && e.data.cw === 'toast') toast(e.data.msg); });
    window.addEventListener('storage', function (e) { if (e.key === KEY) { load(); emit({ t: 'ext' }); } });
  }

  window.COINS = {
    get: function () { return P; },
    fmReady: fmReady, dropAdd: dropAdd, dropUndo: dropUndo, dropN: dropN,
    setGuest: setGuest, savedCap: savedCap, toCap: toCap,
    on: function (f) { listeners.push(f); },
    earn: earn,
    stats: function (cb) { function go() { cb({ n: TOPC.n, on: topOn() }); } if (TOPC) go(); fetchTop().then(go).catch(function () {}); },
    cmTop: getCm, cmTopC: function () { return CMC && CMC.code === P.code && CMC.wk ? CMC : null; },   // v352
    cmWarm: function () { if (P.code) fetchCm(function () {}, 600000); },
    topWarm: function () { if (P.code && !topReq && (!TOPC || !(Math.abs(Date.now() - TOPC.t) < 240000))) fetchTop().catch(function () {}); },   // v170 玩的時候先在背景更新，打開排行榜就是新的
    read: read,
    board: board,
    bag: bag,
    ach: achOpen,
    ann: { open: annOpen, check: annCheck },
    avatar: pickAvatar,
    visit: visit,
    toast: toast,
    api: api,
    call: call,
    esc: esc,
    av: av,
    linkify: linkify,
    errText: errText,
    welcome: welcome,
    chest: { get: ckGet, save: ckSave, open: ckOpen, max: CK_MAX },
    RES: RES,
    RES_KEYS: RES_KEYS,
    // 已登島就直接做，還沒有暱稱就先請他取暱稱
    need: function (f, why) { if (P.code) f(); else joinAsk(why, function (ok) { if (ok) { daily(); f(); } }); },   // v244 why：先說明是什麼功能；沒給就直接取暱稱
    // 首頁或直接開啟的文章頁才發登島、在線獎勵；閱讀器 iframe 內不重複計算
    start: function (opt) {
      opt = opt || {};
      if (!TOP || started) { if (opt.done) opt.done(); return; }
      started = true;
      var begin = function () {
        var d = daily(); online(); chest(); unreadPoll();
        // 首頁：先在背景把排行榜抓好，按 🏆 時就不用等
        if (opt.ask !== false) setTimeout(function () { fetchTop().catch(function () {}); }, 2500);
        if (opt.ask !== false) setTimeout(function () { loadVisAll().catch(function () {}); }, 1800);
        if (opt.ask !== false) setTimeout(function () { if (P.code) frFetch().catch(function () {}); }, 3200);   // 好友清單先在背景抓好，打開背包不用等
        if (opt.ask !== false && d) d.then(annCheck).catch(function () {});
        // 老玩家還沒選頭像：這次瀏覽提醒一次
        if (opt.ask !== false && d) d.then(function () {
          var asked = false; try { asked = sessionStorage.getItem('cw-av') === '1'; sessionStorage.setItem('cw-av', '1'); } catch (e) {}
          if (!P.code || P.av || asked) return;
          var tries = 0;
          (function wait() { // 等探險任務、開場畫面關掉再問
            if (document.querySelector('#mission:not([hidden]),#intro:not([hidden]),.cw-ov') && tries++ < 120) { setTimeout(wait, 1000); return; }
            if (!P.av) pickAvatar(null, true);
          })();
        });
        if (opt.done) opt.done();
      };
      var asked = false; try { asked = sessionStorage.getItem('cw-asked') === '1'; sessionStorage.setItem('cw-asked', '1'); } catch (e) {}
      if (!P.code && opt.ask !== false && (!asked || opt.forceAsk)) welcome(begin); else begin();
    }
  };
})();
