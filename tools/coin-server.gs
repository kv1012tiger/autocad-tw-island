/** @OnlyCurrentDoc */
/**
 * 論壇資源島：金幣、暱稱、登島碼、下載紀錄、留言碼頭、物資島、好友的後台（Google 試算表 + Apps Script）。
 * 金幣與物資以試算表為準，同一個人用登島碼在手機、電腦都能接回同一個帳號。
 *
 * 部署：試算表 → 擴充功能 → Apps Script → 貼上本檔 → 存檔
 *       → 部署 → 管理部署作業 → 編輯（鉛筆）→ 版本選「新版本」→ 部署（網址不變）
 * 第一次換上本版：在上方函式選單選 setupOwner → 執行，建立站長的兩個帳號。
 *
 * 工作表「玩家」：每位玩家一列（登島碼、暱稱、金幣、物資、頭像、海島編號、好友…），就是統計表。
 * 工作表「下載紀錄」：逐筆記錄誰在什麼時間下載了哪篇文章的哪個檔案。
 * 工作表「造訪紀錄」：每位玩家每天第一次登上某座島時記一筆（誰、哪座島、什麼時間）。
 * 工作表「留言板」：留言碼頭的留言與站長回覆；狀態欄填「隱藏」就不會出現在網站上。
 * 工作表「物資島」：四座物資島今天的總量、已採集數量、鑽石藏在第幾份（每天第一次有人來時自動重抽）。
 * 工作表「悄悄話」：好友之間的悄悄話與送禮紀錄。
 * 工作表「公告」：站長發的公告（狀態欄填「刪除」就不會顯示）；兩個站長帳號都能在網站上發布、編輯。
 * 工作表「小島紀錄」：每位玩家在自己小島上蓋房子、種菜收成、領養寵物的紀錄。
 * 玩家表最後一欄「小島資料」是 JSON：房子等級、菜田、裝飾、寵物、蔬菜庫存（請不要手動改壞格式）。
 */
var SITE = 'https://kv1012tiger.github.io/autocad-tw-island/';
var TZ = 'Asia/Taipei';
var OWNER = [{ nick: 'Tiger&蘋果爸', admin: true }, { nick: '蘋果爸', admin: false }];
var RESERVED = /蘋果爸|管理員|站長|autocad\s*顧問|admin/i;
/* 封測：建立新帳號（登島）要有邀請碼，每組預設限 2 位。邀請碼放在「邀請碼」分頁（第 1 欄碼、第 2 欄名額、第 3 欄已用），
   可以自己在表裡新增一列：碼填英數字，名額填 2。要結束封測就把 INVITE_ON 改成 false。已經有登島碼的人不受影響。 */
var INVITE_ON = false;
var INV_HEAD = ['邀請碼', '名額', '已用', '使用者', '建立時間'];
var INV_CAP = 2;
function invKey_(v) { return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }

var P_HEAD = ['登島碼', '暱稱', '目前金幣', '累計金幣', '連續登島天數', '最後登島日', '第一次登島', '最後上線',
  '下載次數', '最近下載', '管理員', '今日', '今日在線金幣', '今日爬文金幣', '今日問答金幣', '已拿金幣的問答島',
  '頭像', '海島編號', '好友', '水果', '鐵礦', '木材', '石頭', '鑽石', '累計物資', '累計鑽石',
  '今日採集', '最後採集', '今日兌換', '今日送禮', '今日留言', '最後留言', '今日悄悄話', '未讀悄悄話', '小島資料', '開放參觀', '已讀公告', '公告權限'];
var C = { code: 0, nick: 1, bal: 2, earned: 3, streak: 4, last: 5, first: 6, seen: 7, dls: 8, recent: 9, admin: 10,
  day: 11, onl: 12, rd: 13, qa: 14, qaDone: 15,
  av: 16, fid: 17, friends: 18, fruit: 19, iron: 20, wood: 21, stone: 22, dia: 23, tres: 24, tdia: 25,
  gToday: 26, gLast: 27, trades: 28, gifts: 29, msgN: 30, msgLast: 31, noteN: 32, unread: 33, isle: 34, open: 35, annSeen: 36, ann: 37 };
var DL_COST = 2;   // v155 一般小島下載一次扣 2 枚（專屬 B、贊助 A 走 memberdl 免扣）
var DL_FREE = /^courses\/t(22953|24403|24634|25002|25681|26413|27277|28255)\/index\.html$/;   // v156 付費課程範例頁，下載不扣金幣（coins.js 也有同一份）
var D_HEAD = ['時間', '暱稱', '登島碼', '文章', '文章網址', '檔案', '下載後剩餘金幣', '備註'];
/* v71：解壓縮密碼放在私人試算表的「解壓密碼」工作表（文章編號｜密碼｜備註），不寫進公開的程式碼；會員下載成功後才回傳 */
var PW_HEAD = ['文章編號', '密碼', '備註'];
function dlPw_(page) {
  var m = /(?:^|\/)t(\d+)\//.exec(String(page || '')); if (!m) return '';
  var map = cget_('dlpw');
  if (!map) {
    map = {}; var sh = sheet_('解壓密碼', PW_HEAD), n = sh.getLastRow() - 1;
    if (n > 0) sh.getRange(2, 1, n, 2).getValues().forEach(function (v) { var id = String(v[0]).replace(/\D/g, ''); if (id && String(v[1]).trim()) map[id] = String(v[1]).trim(); });
    cput_('dlpw', map, 600);
  }
  return map[m[1]] || '';
}
var V_HEAD = ['時間', '暱稱', '登島碼', '小島代號', '小島', '日期', '管理員'];
var M_HEAD = ['編號', '時間', '暱稱', '登島碼', '頭像', '內容', '回覆', '回覆時間', '回覆修改時間', '狀態', '圖片', '修改時間'];   // v81 加「圖片」（多張，逗號分隔）、「修改時間」
var MR_HEAD = ['留言編號', '時間', '暱稱', '登島碼', '頭像', '內容', '圖片', '修改時間', '狀態'];   // v81 圖片可多張（逗號分隔）；加「修改時間」「狀態」（刪除）   // v74：回覆也能附圖（圖片編號，圖存在「留言圖片」）
var MI_HEAD = ['留言編號', '片', '內容'];
var LK_HEAD = ['目標編號', '登島碼', '暱稱', '時間'];   // v76 按讚：一列一個讚（收回就清空那一列）；目標＝留言編號，或回覆的「留言編號_回覆時間毫秒」   // v59 留言圖片：JPEG base64 切成多片存在這個工作表（不用雲端硬碟授權）
var R_HEAD = ['代號', '物資島', '日期', '今日總量', '已採集', '鑽石藏在第幾份', '已撿到鑽石'];
var N_HEAD = ['時間', '寄件海島編號', '寄件暱稱', '收件海島編號', '收件暱稱', '內容', '圖片', '修改時間', '狀態', '收件人刪除'];   // v81 圖片可多張；狀態「收回」＝雙方都看不到；收件人刪除＝只從收件人那邊拿掉   // v80 加「圖片」：悄悄話圖片編號（W 開頭，只有寄件人、收件人讀得到）
var DAILY = 3;      // 第 1 天 3 枚、第 2 天 4 枚
var DAILY_MAX = 5;  // 第 3 天起每天固定 5 枚
var CAP = { online: 3, read: 6, qa: 9 };
/* 打遊戲送金幣：遊戲（autocad-game 兩款）結束時由網頁回報分數。分數 ≥ 門檻各 1／2／3 枚；每款每天最多 GAME_DAY 枚；同一款至少隔 GAME_GAP 才再算 */
var GAME_KEYS = { quick: 1, runner: 1 }, GAME_T = [150, 500, 1000], GAME_DAY = 8, GAME_GAP = 20 * 1000;
var KIND_COL = { online: C.onl, read: C.rd, qa: C.qa };
var ALPHA = '23456789ABCDFGHJKMNPQRSTUVWXYZ';

/* 動物頭像（網站上的選單要和這裡一致） */
var AVATARS = ['🐱', '🐶', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🐧', '🦉', '🐢'];
/* 物資島 */
var RES = {
  fruit: { name: '果園島', item: '水果', col: C.fruit },
  iron: { name: '礦山島', item: '鐵礦', col: C.iron },
  wood: { name: '森林島', item: '木材', col: C.wood },
  stone: { name: '採石島', item: '石頭', col: C.stone }
};
var RES_KEYS = ['fruit', 'iron', 'wood', 'stone'];
/* 20 座物資島：[代號, 種類, 名稱, 再採間隔秒, 每次最少, 每次最多]（v171 鐵礦回到原始數量；每天的倍數見 dayK_）（網頁 templates/island-home.html 有同一份，要一起改） */
var ISL = [['r0','stone','花崗岩島',100,3,5],['r1','iron','礦山島',90,3,6],['r2','wood','森林島',80,3,7],['r3','stone','採石島',70,2,4],['r4','iron','銅礦灣',80,3,6],['r5','iron','鐵砧島',60,2,6],['r6','wood','松林島',30,1,3],['r7','stone','石灰岩',30,1,4],['r8','wood','楓樹林',40,1,5],['r9','iron','紅岩礦坑',70,2,4],['r10','gold','金礦島',110,1,2],['r11','gold','金沙灣',110,1,2],['r12','gold','黃金谷',120,1,2],['r13','iron','黑曜礦脈',50,2,5],['r14','wood','竹林灣',50,2,6],['r15','stone','大理石岸',100,3,5],['r16','wood','橡木谷',40,1,4],['r17','gold','淘金河',120,1,2],['r18','wood','神木島',60,2,4],['r19','stone','礫石灘',90,3,6]].map(function (a) { return { id: a[0], t: a[1], name: a[2], gap: a[3], lo: a[4], hi: a[5] }; });
var ISL_MAP = {};
ISL.forEach(function (x) { ISL_MAP[x.id] = x; });
/* 金礦島（t:'gold'）：採集拿的是金幣，不是物資。全島每天只有 GOLD_STOCK 枚（大家搶），每人每座每天最多採 GOLD_MAX 次，不會藏鑽石 */
var GOLD_STOCK_MIN = 23, GOLD_STOCK_MAX = 23, GOLD_MAX = 3;   // 每座金礦每天全島固定 23 枚（2026-11-21 由 15 提高 50%）
var RPS_WIN = 3, RPS_MAX = 24;   // v58 猜拳：贏 3 枚、連勝加倍、單局最多 24 枚
/* v172 暗棋島（AutoCAD 暗棋 v2.3.1 的網頁版）。v173：只留高手（3）、大師（4）、宗師（5）；開局先押金幣 BQ_STAKE，
   贏了退回押注再抽扭蛋獎品 BQ_DRAW 次（和扭蛋島同一份獎品與機率，不算扭蛋島的次數），和局退回押注；每天 BQ_DAY 局。
   v179：押注改成 3／5／10 枚，贏了也不退；贏了改成增加扭蛋島抽獎次數 BQ_DRAW（存在小島 gb，可累積、不過期，用完每天的次數才用；每次照樣付 GACHA_COST），和局也不退；每天 5 局。v183：和局退回押注；加上禁止長捉（BQ_CHASE）。
   規則：無翻無吃 BQ_QUIET 步和局；同一方同一顆棋在兩格之間來回 4 步後，第 5 步不能再走同一來回（違規判不合格）；提和（why=draw）記和局 */
var BQ_QUIET = 50;   // v185 30→50 步
var BQ_STAKE = [0, 0, 0, 3, 5, 10], BQ_DRAW = [0, 0, 0, 1, 2, 3], BQ_DAY = 3;   // v192 每天 3 局：高手→大師→宗師 依序各 1 局（每天最多扭蛋 +6）；改用 bq.d3／bq.u 計數，上線當天大家都重新有 3 局
/* 抽一次扭蛋獎品並發給玩家（v173 從扭蛋島拆出來，暗棋島贏了也用）；cost 用來算累計金幣 */
function gachaGive_(r, gIsle, src, cost) {
  var tot=0,pick=null,rv;GACHA.forEach(function(g){tot+=g[2]});rv=Math.random()*tot;
  for (var gi=0;gi<GACHA.length;gi++){rv-=GACHA[gi][2];if(rv<0){pick=GACHA[gi];break}} if(!pick)pick=GACHA[0];
  var gr={k:pick[0],n:pick[1],tier:pick[3]};
  if (pick[0]==='coin'){r[C.bal]=num_(r[C.bal])+pick[1];r[C.earned]=num_(r[C.earned])+Math.max(0,pick[1]-(cost||0));}
  else if (pick[0]==='beast'){
    var bk=BEASTS[Math.floor(Math.random()*BEASTS.length)];gr.b=bk;gr.name=ANIMALS[bk].name;gr.el=ANIMALS[bk].beast;
    var giv=ivRoll_(),gw=beastGive_(gIsle,bk,giv,0);gr.iv=giv;gr.where=gw;
    if (gw!=='pet') gr.dup=1;
    bnewsAdd_(r[C.nick],bk,gr.dup,src,giv);
  }
  else if (pick[0]==='shard'){var gsb=btOf_(gIsle),gsk=BEASTS[Math.floor(Math.random()*BEASTS.length)],gsp=partRoll_();gsb.sh[gsk+'.'+gsp]=num_(gsb.sh[gsk+'.'+gsp])+1;gr.b=gsk;gr.part=gsp;gr.name=ANIMALS[gsk].name;gr.el=ANIMALS[gsk].beast;}
  else if (pick[0]==='bfruit'){var gfb=btOf_(gIsle);gfb.fr+=pick[1];}
  else r[BAG_COL[pick[0]]]=num_(r[BAG_COL[pick[0]]])+pick[1];
  if (Math.random() < SAND_GACHA_P) { guOf_(gIsle).sand++; gr.sand = 1; }   // v84 扭蛋額外掉五行結界砂
  if (src === 'gacha') { var gxs = xShard_(gIsle, XSH_GACHA); if (gxs) gr.xshard = gxs; }   // v212 扭蛋島碎片機會加倍（暗棋贏的不算）
  return gr;
}
/* v343 暗棋、剪刀石頭結束掉的資源（站長 12/27 OK）：不給金幣；原本的碎片機會照舊另外算 */
var GAME_DROP = [['fruit', 25], ['wood', 20], ['stone', 20], ['iron', 20], ['bfruit', 8], ['sand', 4], ['dia', 3]];
var GAME_GIVE = { bq: { fruit: [8, 12], mat: [10, 15], bfruit: [2, 3] }, rps: { fruit: [4, 6], mat: [5, 8], bfruit: [1, 1] } };
var BQ_DROP_LOSE = 0.5, RPS_DROP = { '獲勝': 0.4, '平手': 0.2, '落敗': 0.1 };
function gameDrop_(o, r, src) {
  var x = Math.random() * 100, k = 'fruit';
  for (var i = 0; i < GAME_DROP.length; i++) { if (x < GAME_DROP[i][1]) { k = GAME_DROP[i][0]; break; } x -= GAME_DROP[i][1]; }
  var g = GAME_GIVE[src], w = g[k] || (k === 'wood' || k === 'stone' || k === 'iron' ? g.mat : [1, 1]), n = rint_(w[0], w[1]);
  if (k === 'bfruit') { var bt = btOf_(o); bt.fr = num_(bt.fr) + n; }
  else if (k === 'sand') { var gu = guOf_(o); gu.sand = num_(gu.sand) + n; }
  else r[BAG_COL[k]] = num_(r[BAG_COL[k]]) + n;
  return { k: k, n: n };
}
function bqDeck_() {
  var d = [], cnt = [0, 5, 2, 2, 2, 2, 2, 1];
  for (var s = 0; s < 2; s++) for (var rk = 1; rk <= 7; rk++) for (var k = 0; k < cnt[rk]; k++) d.push(s * 8 + rk);
  for (var i = d.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = d[i]; d[i] = d[j]; d[j] = t; }
  return d;
}
/* 暗棋規則（和網頁版同一套）：盤面 0 空格、1～7 紅、9～15 黑、16 暗棋；一步棋 = from*32+to，from 等於 to 是翻棋 */
function bqFrom_(b, at) {
  var out = [], p = b[at], side = p >> 3 & 1, rank = p & 7, c = at % 8, r = Math.floor(at / 8), nb = [];
  if (r > 0) nb.push(at - 8); if (r < 3) nb.push(at + 8); if (c > 0) nb.push(at - 1); if (c < 7) nb.push(at + 1);
  var beats = function (a, d) { return a === 1 ? (d === 1 || d === 7) : a === 7 ? d >= 2 : (a !== 2 && a >= d); };
  nb.forEach(function (t) { var q = b[t]; if (q === 0 || (q !== 16 && (q >> 3 & 1) !== side && beats(rank, q & 7))) out.push(at * 32 + t); });
  if (rank === 2) for (var d = 0; d < 4; d++) {
    var dc = d === 0 ? 1 : d === 1 ? -1 : 0, dr = d === 2 ? 1 : d === 3 ? -1 : 0, seen = 0;
    for (var cc = c + dc, rr = r + dr; cc >= 0 && cc < 8 && rr >= 0 && rr < 4; cc += dc, rr += dr) {
      var q = b[rr * 8 + cc]; if (q === 0 || ++seen < 2) continue;
      if (q !== 16 && (q >> 3 & 1) !== side) out.push(at * 32 + rr * 8 + cc);
      break;
    }
  }
  return out;
}
/* 用後台發的牌把整局重下一遍：每一步都要合規則、輪流下，最後的輸贏由這裡判斷（網頁送來的結果不算數）。回傳 win：1 玩家贏、2 和局、0 輸 */
/* v183 禁止長捉（和網頁 core.js 同一套）：同一顆棋連續追同一顆對手棋 BQ_CHASE 步，下一步不能再走到「還能吃到那顆棋」的空格（全部走法都被禁又沒暗棋時例外） */
var BQ_CHASE = 5;
function bqThreats_(v, at) { return bqFrom_(v, at).filter(function (m) { return v[m & 31] !== 0; }).map(function (m) { return m & 31; }); }
function bqChaseStep_(ch, v, m, who, took) {
  var f = m >> 5, t = m & 31, o = ch[1 - who], c = ch[who];
  if (o.n) { if (t === o.p) o.n = 0; else if (f === o.x && f !== t) o.x = t; }
  if (f === t || took) { c.n = 0; return; }
  var T = bqThreats_(v, t);
  if (c.n && f === c.p && T.indexOf(c.x) >= 0) { c.n++; c.p = t; }
  else if (T.length) { c.p = t; c.x = T[0]; c.n = 1; }
  else c.n = 0;
}
function bqChaseBan_(ch, v, who) {
  var c = ch[who], r = [];
  if (c.n < BQ_CHASE || c.p < 0 || v[c.p] === 0 || v[c.p] === 16) return r;
  bqFrom_(v, c.p).forEach(function (m) {
    var t = m & 31; if (v[t] !== 0) return;
    var pc = v[c.p]; v[t] = pc; v[c.p] = 0; var T = bqThreats_(v, t); v[c.p] = pc; v[t] = 0;
    if (T.indexOf(c.x) >= 0) r.push(m);
  });
  return r;
}
function bqReplay_(deck, mv, why, ms, st) {   // v343 st：誰先翻（0 玩家、1 電腦，開局猜拳決定）
  var list = mv ? String(mv).split('.') : [], b = deck.slice(), up = [], first = -1, turn = st === 1 ? 1 : 0, quiet = 0, winner = -1, ai = 0, i, rh = [[], []], ch = [{ p: -1, x: -1, n: 0 }, { p: -1, x: -1, n: 0 }];
  for (i = 0; i < 32; i++) up.push(false);
  if (list.length > 3000) return { win: 0, bad: 1 };
  var view = function () { var v = []; for (var k = 0; k < 32; k++) v.push(b[k] === 0 ? 0 : up[k] ? b[k] : 16); return v; };
  for (i = 0; i < list.length; i++) {
    var m = Number(list[i]); if (!(m >= 0 && m < 1024) || Math.floor(m) !== m || winner >= 0) return { win: 0, bad: 1 };
    var f = m >> 5, t = m & 31, hh = rh[turn];
    var sh = hh.length === 4 && (hh[0] >> 5) !== (hh[0] & 31) && hh[2] === hh[0] && hh[3] === hh[1] && hh[1] === (hh[0] & 31) * 32 + (hh[0] >> 5) ? hh[0] : -1;   // 來回走子限制：這步不能走
    hh.push(m); if (hh.length > 4) hh.shift();
    if (f !== t && first >= 0) {   // v183 禁止長捉＋來回走子；全部走法都被禁又沒有暗棋時例外（和網頁一樣）
      var v0 = view(), cb = bqChaseBan_(ch, v0, turn); if (sh >= 0 && cb.indexOf(sh) < 0) cb.push(sh);
      if (cb.indexOf(m) >= 0) {
        var sd0 = turn === 0 ? first : 1 - first, alt = v0.indexOf(16) >= 0;
        for (var k0 = 0; k0 < 32 && !alt; k0++) if (v0[k0] !== 0 && v0[k0] !== 16 && (v0[k0] >> 3 & 1) === sd0 && bqFrom_(v0, k0).some(function (x) { return cb.indexOf(x) < 0; })) alt = true;
        if (alt) return { win: 0, bad: 1 };
      }
    }
    var took = 0;
    if (f === t) { if (b[f] === 0 || up[f]) return { win: 0, bad: 1 }; up[f] = true; quiet = 0; if (first < 0) first = turn === 0 ? b[f] >> 3 & 1 : 1 - (b[f] >> 3 & 1); }
    else {
      var sd = first < 0 ? -1 : turn === 0 ? first : 1 - first, v = view();
      if (sd < 0 || v[f] === 0 || v[f] === 16 || (v[f] >> 3 & 1) !== sd || bqFrom_(v, f).indexOf(m) < 0) return { win: 0, bad: 1 };
      var q = b[t]; b[t] = b[f]; up[t] = true; b[f] = 0; up[f] = false; quiet = q ? 0 : quiet + 1; took = q ? 1 : 0;
    }
    bqChaseStep_(ch, view(), m, turn, took);
    if (turn === 1) ai++;
    turn = 1 - turn;
    var s2 = turn === 0 ? first : 1 - first, any = false, vv = view(), canMove = false;
    for (var k = 0; k < 32; k++) { if (b[k] !== 0 && (b[k] >> 3 & 1) === s2) any = true; if (vv[k] !== 0 && vv[k] !== 16 && (vv[k] >> 3 & 1) === s2 && bqFrom_(vv, k).length) canMove = true; }
    winner = !any ? 1 - turn : (vv.indexOf(16) < 0 && !canMove) ? 1 - turn : quiet >= BQ_QUIET ? 2 : -1;
  }
  if (ms < ai * 400) return { win: 0, bad: 1 };   // 電腦每一步至少要半秒，太快代表不是真的下出來的
  if (why === 'ai') {   // 電腦投降：輪到電腦、電腦剩不到 7 顆（含暗棋），而且玩家棋力至少是電腦的 2 倍（v179 放寬）（和網頁同一套條件）
    var rw = [0, 2, 4, 3, 4, 5, 6, 7], pv = 0, av = 0, an = 0;
    if (winner >= 0 || first < 0 || turn !== 1) return { win: 0, bad: 1 };
    for (i = 0; i < 32; i++) { if (!b[i]) continue; if ((b[i] >> 3 & 1) === first) pv += rw[b[i] & 7]; else { av += rw[b[i] & 7]; an++; } }
    return an > 0 && an <= 6 && pv >= av * 2 ? { win: 1 } : { win: 0, bad: 1 };
  }
  if (why === 'draw') return winner < 0 ? { win: 2 } : { win: 0, bad: 1 };   // 提和：電腦同意就記和局（v183 退回押注）
  if (why !== 'end') return { win: 0 };   // 投降、超時
  if (winner < 0) return { win: 0, bad: 1 };
  return { win: winner === 0 ? 1 : winner === 2 ? 2 : 0 };
}
/* 物資島「隨機換一批」：每座島每一輪的資源多寡不同（0 稀少／1 普通／2 豐富），島永遠都能採，只是這一輪拿得多或少。
   每一輪長度也隨機：1、2 或 3 分鐘（每座島、每天各自抽一串，全站所有人看到的一樣；網頁用同一套算法自己算，不用再問後台）。
   稀少 ≈ 一半數量、豐富 ≈ 1.6 倍（金礦：稀少 1、普通 1～2、豐富 2～3） */
var ISL_SCHED = true; // false = 全部「普通」（測試用）
function islLvFromR_(il, r) {
  if (il.t === 'gold') return r < 0.5 ? 0 : r < 0.85 ? 1 : 2;
  return r < 0.3 ? 0 : r < 0.75 ? 1 : 2;
}
/* 回傳 { lv: 這一輪的豐富度, w: 還要幾毫秒換下一批 }；從當天（UTC）0 點開始依序抽「長度 1～3 分鐘、豐富度」 */
function islLv_(il, now) {
  now = now || Date.now();
  if (!ISL_SCHED) return { lv: 1, w: 60000 };
  var DAYMS = 86400000, day = Math.floor(now / DAYMS), off = now - day * DAYMS;
  var r = rng_(hash_('isl-seg-v1|' + il.id + '|' + day)), t = 0;
  for (var k = 0; k < 2000; k++) {
    var len = (1 + Math.floor(r() * 3)) * 60000, lvr = r();
    if (off < t + len) return { lv: islLvFromR_(il, lvr), w: t + len - off };
    t += len;
  }
  return { lv: 1, w: 60000 };
}
/* v171 木材、石頭、鐵礦每天輪流加倍（台北時間 0 點換）：當天那種 ×2，另外兩種 ×1.5。網頁 dayK 同一套算法 */
var DAY_HOT = ['wood', 'stone', 'iron'];
function dayHot_(now) { return DAY_HOT[((Math.floor(((now || Date.now()) + 8 * 3600000) / 86400000) % 3) + 3) % 3]; }
function dayK_(t, now) { return DAY_HOT.indexOf(t) < 0 ? 1 : t === dayHot_(now) ? 2 : 1.5; }
/* 依豐富度把「底數」（原本 lo～hi 抽出來的數字）換成這一輪實際數量，再乘上今天的倍數 */
function islScale_(il, base, lv) {
  var n = lv === 0 ? Math.max(1, Math.round(base * 0.5)) : lv === 2 ? Math.round(base * 1.6) : base;
  if (il.t === 'gold') n = lv === 0 ? 1 : lv === 2 ? base + 1 : base;   // 金礦：稀少 1、普通 1～2、豐富 2～3
  else n = Math.round(n * dayK_(il.t));
  return Math.max(1, n);
}
var ISL_LEGACY = { fruit: 'r0', iron: 'r1', wood: 'r2', stone: 'r3' }; // 舊版網頁送的是種類名稱
var HOUSE_MS = [0, 1, 5, 15, 30, 45, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330, 360].map(function(m){return m*60000}); // Lv1～10 施工分鐘
var FIELD_MS = [1, 2, 4, 8, 15, 30].map(function (m) { return m * 60000; });      // 菜田第 1～6 塊施工分鐘（v323 加第 4～6 塊）
var DECO_MS = { tree: 2 * 60 * 1000, fountain: 5 * 60 * 1000, tower: 10 * 60 * 1000 }; // 果樹 2 分、噴水池 5 分、瞭望塔 10 分
/* 商店島：船（0 號免費）、金幣換物資 */
var SHIPS = [{ name: '小木帆船', cost: 0 }, { name: '彩旗帆船', cost: 8 }, { name: '海盜大帆船', cost: 25 },
  { name: '商賈雙桅船', cost: 60 }, { name: '皇家旗艦', cost: 120 }, { name: '鑽石龍船', cost: 250 }];
var BUY_COST = 1, BUY_N = 6;        // 1 枚金幣買 6 個物資（賣出是 10 個換 1 枚，所以不能無限賺）
var SWAP_FROM = 3, SWAP_TO = 2;     // 3 個甲物資換 2 個乙物資（剛開始互相交換很容易）
var DIA_BUY = 20;                   // 20 枚金幣買 1 顆鑽石（賣出是 1 顆換 10 枚，所以買賣不能賺差價）
var PG_COST = 5;                    // 領「提示詞禮物包」要花 5 枚金幣（領一次，之後免費重複查看；累積拿滿 5 枚才開放）
var XCHG_MAX = 20;                  // 一次最多換 20 份
var READ_DIA_P = 0.06;             // 隱藏優惠：每看一篇不同文章有 6% 機率撿到 1 顆鑽石（不限篇數）
var READ_DIA_DAY = 5;               // 為了防止程式亂刷，每人每天最多從爬文撿 5 顆（網頁上不公開）
var ONLINE_WIN = 6 * 60 * 1000;     // 6 分鐘內有動作就算在線（網頁開著會每 5 分鐘自動回報一次）
var STOCK_MIN = 90, STOCK_MAX = 240; // 每座物資島每天的總量（隨機；2026-11-21 由 60～160 提高 50%）
var GATHER_N = [2, 6];               // 每次採集拿到幾個（2～6，原本是 1～3，加倍）
var DIA_MAX = 2;                     // 每座物資島每天藏 0～2 顆鑽石（隨機，平均 1 顆；機會比之前高）
var GATHER_MAX = 8;                  // v108 每人每座島「一回合」採 8 次（金礦 GOLD_MAX 3 次），採完休息再來，一天不限回合
/* v110 互動採集的「完美」：網頁送 pf:1 和每一下的時間 tt（毫秒，從第一下算）；後台檢查下數、間隔、總時間合理才算。
   完美時物資 ×1.5（至少多 2 個）、金礦多 1 枚；物資島完美另有 5% 機率撿到 💎1（每天最多 3 顆） */
var PF_N = { wood: 8, iron: 4, stone: 6, gold: 8 }, PF_DIA_P = 0.05, PF_DIA_DAY = 3;
function pfOk_(il, q) {
  var n = PF_N[il.t], tt = q.tt; if (!n || !num_(q.pf) || !Array.isArray(tt) || tt.length !== n) return false;
  var gap = il.t === 'iron' ? 400 : 80, last = -1;
  for (var i = 0; i < n; i++) { var x = Number(tt[i]); if (!isFinite(x) || x < 0 || (i ? x - last < gap : x !== 0)) return false; last = x; }
  return il.t === 'iron' ? last <= 6000 : last <= 3000;
}
var REST_MS = 30 * 60000, GOLD_REST_MS = 60 * 60000;          // v108 一回合採完要休息：物資島 30 分、金礦 60 分
var FILL_MS = 3 * 3600000, GOLD_FILL_MS = 6 * 3600000;        // v108 島上總量多久補滿一次：物資島每 3 小時、金礦每 6 小時（台北時間 0 點起算）
function fillP_(il) { return il.t === 'gold' ? GOLD_FILL_MS : FILL_MS; }
function fillKey_(il, now) { return Math.floor(((now || Date.now()) + 8 * 3600000) / fillP_(il)); }
function fillLeft_(il, now) { now = now || Date.now(); return fillP_(il) - ((now + 8 * 3600000) % fillP_(il)); }
/* v108 玩家在某座島的回合 [這回合採了幾次, 休息到幾點]；休息時間到了就歸零 */
function grd_(io, rk, now) { var x = io.grs && io.grs[rk]; if (!Array.isArray(x)) return [0, 0]; if (num_(x[1]) && num_(x[1]) <= now) return [0, 0]; return [num_(x[0]), num_(x[1])]; }
function grdAll_(io) { var o = {}, now = Date.now(); Object.keys(io.grs || {}).forEach(function (k) { var g = grd_(io, k, now); if (g[1]) o[k] = g[1]; }); return o; }
var GATHER_GAP = 1000;               // 任兩次採集至少隔 1 秒（防連點）；每座島另有自己的冷卻（30～120 秒）
var TRADE_RATE = 10;                 // 10 個同種物資換 1 枚金幣
var DIA_RATE = 10;                    // 1 顆鑽石換 5 枚金幣
var TRADE_MAX = 3;                   // 物資賣金幣（含南瓜）每天最多 3 次
var SWAP_DAY = 5;                    // 物資互換每天最多 5 次（2026-11-18 站長要求）
var BUY_DAY = 5;                     // 金幣買物資：水果／鐵礦／木材／石頭每種每天最多 5 次（2026-11-18 站長要求）
var BFX = { bfc: { coin: 10, n: 5 }, bfd: { dia: 1, n: 6 } }, BFX_DAY = 3;   // v297 商店島換神獸果：🪙10→5 顆、💎1→6 顆，各自每天最多 3 次（不能換回來）
var DIA_BUY_DAY = 3;                 // 金幣買鑽石每天最多 3 次
var DIA_SELL_DAY = 3;                // 鑽石換金幣每天最多 3 次（獨立計算，不再和物資賣金幣共用）
var FRIEND_MAX = 50;
var A_HEAD = ['編號', '時間', '標題', '內容', '發布者', '修改時間', '狀態'];
var ANN_TITLE = 40, ANN_LEN = 500, ANN_KEEP = 20, VISIT_KEEP = 10, VISIT_GAP = 10 * 60 * 1000, VOY_KEEP = 60;
/* ---------- 我的小島：蓋房子、種菜、養寵物 ---------- */
var L_HEAD = ['時間', '暱稱', '登島碼', '動作', '內容'];
var HOUR = 3600 * 1000, DAY_MS = 24 * HOUR;
var HOUSE = [null, { wood: 5, stone: 3 }, { wood: 10, stone: 8, iron: 3 }, { wood: 20, stone: 15, iron: 8 },
  { wood: 30, stone: 20, iron: 10 }, { wood: 45, stone: 30, iron: 15 },
  { wood: 65, stone: 45, iron: 22 }, { wood: 90, stone: 60, iron: 30 },
  { wood: 120, stone: 80, iron: 40 }, { wood: 160, stone: 105, iron: 50 },
  { wood: 210, stone: 135, iron: 65 },
  { wood: 270, stone: 170, iron: 80, dia: 1 }, { wood: 340, stone: 210, iron: 100, dia: 2 }, { wood: 420, stone: 260, iron: 125, dia: 3 },   // v85 Lv11～16（擴地後開放，要鑽石）
  { wood: 510, stone: 320, iron: 150, dia: 4 }, { wood: 610, stone: 380, iron: 180, dia: 5 }, { wood: 720, stone: 450, iron: 210, dia: 6 }];
var FIELD = [{ wood: 3, stone: 2 }, { wood: 6, stone: 5 }, { wood: 12, stone: 8, iron: 3 }, { wood: 20, stone: 15, iron: 8 }, { wood: 30, stone: 22, iron: 12 }, { wood: 45, stone: 35, iron: 18 }];
var FIELD_CAP = [0, 3, 4, 5, 6], FIELD_BM = 3;   // v323 小島 Lv1～4 最多幾塊菜田；建造大師、成就維持 3 塊就算滿
var DECO = {
  tree: { name: '果樹', cost: { fruit: 6, wood: 3 }, pts: 5 },
  fountain: { name: '噴水池', cost: { stone: 10, iron: 5 }, pts: 10 },
  tower: { name: '瞭望塔', cost: { iron: 15, wood: 10 }, pts: 20 }
};
/* 果樹可以種很多棵：會自己長大（幼苗 → 小樹 → 結果樹），結果樹每隔一段時間長出水果，累積最多 TREE_CAP 顆，要自己去摘 */
var TREE_MAX = 6, TREE_GROW = [5 * 60 * 1000, 20 * 60 * 1000], TREE_EVERY = 20 * 60 * 1000, TREE_CAP = 3;
function treeCost_(n) { return { fruit: 6 + 2 * n, wood: 3 + n }; }   // 第 1 棵 🍎6 🪵3，之後每多一棵貴一點
/* 噴水池、瞭望塔可以升級到 Lv8：[null, Lv1, …, Lv8]（Lv1 = 原本的蓋法）；施工時間 = DECO_MS × LV_MULT；Lv7、Lv8 要鑽石 */
var DECO_LV_MAX = 14;
var HOUSE_CAP = [0, 10, 12, 14, 16], DECO_CAP = [0, 8, 10, 12, 14];   // v85 擴地 Lv1～4 時，小屋／噴水池、瞭望塔的最高等級
var UPC = {
  fountain: [null, { stone: 10, iron: 5 }, { stone: 20, iron: 10, wood: 8 }, { stone: 35, iron: 18 },
    { stone: 50, iron: 25, wood: 15 }, { stone: 70, iron: 35, wood: 25 }, { stone: 95, iron: 50, wood: 35 },
    { stone: 125, iron: 65, wood: 50, dia: 1 }, { stone: 160, iron: 85, wood: 70, dia: 2 },
    { stone: 200, iron: 105, wood: 90, dia: 3 }, { stone: 250, iron: 130, wood: 110, dia: 4 }, { stone: 310, iron: 160, wood: 135, dia: 5 },   // v85 Lv9～14
    { stone: 380, iron: 195, wood: 165, dia: 6 }, { stone: 460, iron: 235, wood: 200, dia: 7 }, { stone: 550, iron: 280, wood: 240, dia: 8 }],
  tower: [null, { iron: 15, wood: 10 }, { iron: 30, wood: 18, stone: 12 }, { iron: 50, wood: 30, stone: 25 },
    { iron: 70, wood: 40, stone: 35 }, { iron: 95, wood: 55, stone: 50 }, { iron: 125, wood: 70, stone: 65 },
    { iron: 160, wood: 90, stone: 85, dia: 1 }, { iron: 200, wood: 115, stone: 110, dia: 2 },
    { iron: 250, wood: 140, stone: 135, dia: 3 }, { iron: 310, wood: 175, stone: 165, dia: 4 }, { iron: 380, wood: 215, stone: 200, dia: 5 },
    { iron: 460, wood: 260, stone: 245, dia: 6 }, { iron: 550, wood: 310, stone: 295, dia: 7 }, { iron: 650, wood: 370, stone: 350, dia: 8 }]
};
var FT_PTS = { fountain: [0, 10, 20, 35, 50, 70, 95, 125, 160, 200, 245, 295, 350, 410, 475], tower: [0, 20, 40, 70, 100, 140, 190, 250, 320, 400, 490, 590, 700, 820, 950] };
var LV_MULT = [1, 1.6, 3, 4.5, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24];
/* v82 擴地 Lv1～4：陸地變大、開放新設施（Lv1 就是原本的島） */
var LAND = [null, {}, { wood: 40, stone: 30, iron: 15 }, { wood: 90, stone: 70, iron: 40, dia: 1 }, { wood: 180, stone: 140, iron: 80, dia: 3 }];
var LAND_SHIP = [0, 0, 1, 2, 3], TEMPLE_SHIP = [0, 0, 0, 4];   // v149 神殿改 3 級：Lv3（覺醒）要先擁有 4 號船   // v85 擴地 Lv2～4、神殿 Lv4 要先擁有的船（商店島買）
var LAND_MS = [0, 0, 12, 24, 36].map(function (h) { return h * 3600000; }), LAND_MAX = 4;   // v87 第一次 12 小時，之後每次多 12 小時
/* v82 生產設施：自動產出物資、存在設施裡，要自己來收（存滿就停）。r = 每小時產量、cap = 最多存幾個；倉庫每一級讓存放上限 +DEPOT_PCT% */
var FAC_R = [0, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5], FAC_CAP = [0, 8, 12, 16, 20, 24, 28, 32, 40];
var FAC = {
  lumber: { name: '伐木場', res: 'wood', xl: 2, max: 8, base: { stone: 20, iron: 5 }, r: FAC_R, cap: FAC_CAP },
  quarry: { name: '採石場', res: 'stone', xl: 2, max: 8, base: { wood: 20, iron: 5 }, r: FAC_R, cap: FAC_CAP },
  forge: { name: '鍛鐵爐', res: 'iron', xl: 3, max: 8, base: { wood: 15, stone: 15, iron: 8 }, r: [0, 0.6, 0.9, 1.2, 1.5, 1.8, 2.1, 2.4, 3], cap: [0, 5, 8, 10, 12, 15, 18, 20, 25] },
  depot: { name: '倉庫', xl: 2, max: 10, base: { wood: 25, stone: 20 } },
  fish: { name: '釣魚碼頭', xl: 3, max: 5, base: { wood: 30, iron: 10 } },
  kitchen: { name: '料理小屋', xl: 3, max: 5, base: { wood: 30, stone: 20, fruit: 10 } },
  studio: { name: 'CAD 繪圖工作室', xl: 4, max: 8, base: { wood: 40, stone: 30, iron: 20 } }
};
var FAC_MULT = [0, 1, 1.8, 3, 4.5, 6.5, 9, 12, 16, 20, 25], FAC_DIA = { 7: 1, 8: 2, 9: 2, 10: 3 }, DEPOT_PCT = 20;
var FAC_MS = [0, 5, 10, 20, 30, 45, 60, 90, 120, 150, 180].map(function (m) { return m * 60000; });
function facCost_(k, lv) { var b = FAC[k].base, c = {}; Object.keys(b).forEach(function (x) { c[x] = Math.round(b[x] * FAC_MULT[lv]); }); if (FAC_DIA[lv]) c.dia = FAC_DIA[lv]; return c; }
function facCap_(o, k, lv) { return Math.floor(FAC[k].cap[lv] * (1 + num_((o.fac.depot || {}).lv) * DEPOT_PCT / 100 + skillPct_(o, 'earth'))); }
function facPer_(k, lv, o) { return 3600000 / (FAC[k].r[lv] * (1 + facBoost_(o, k))); }
function facBoost_(o, k) { return !o ? 0 : k === 'lumber' ? skillPct_(o, 'wood') : k === 'quarry' ? skillPct_(o, 'earth') : k === 'forge' ? Math.max(skillPct_(o, 'metal'), skillPct_(o, 'fire')) : 0; }
function facStore_(o, k, now) { var f = o.fac[k]; if (!f || !FAC[k].res || !num_(f.lv)) return 0; return Math.min(facCap_(o, k, f.lv), Math.max(0, Math.floor((now - num_(f.c)) / facPer_(k, f.lv, o)))); }
function facNext_(o, k, now) { var f = o.fac[k]; if (!f || !FAC[k].res || !num_(f.lv)) return 0; if (facStore_(o, k, now) >= facCap_(o, k, f.lv)) return 0; var per = facPer_(k, f.lv, o); return Math.max(0, Math.ceil(per - ((now - num_(f.c)) % per))); }
/* v82 花園裝飾：每樣買一次、馬上擺好、不能升級，島主分 +pts */
/* v103 lv＝小屋要幾級才能擺（已經擺好或收在倉庫的不受影響） */
var GARDEN = { flower: { name: '花圃', cost: { fruit: 5, wood: 3 }, pts: 3, lv: 1 }, sunflower: { name: '向日葵', cost: { fruit: 8, wood: 2 }, pts: 3, lv: 2 },
  /* v99 站長要求：拿掉燈籠、長椅（已經擺的人由 mig99_ 全額退材料） */
  flag: { name: '旗子', cost: { wood: 6, iron: 3 }, pts: 3, lv: 3 }, mailbox: { name: '信箱', cost: { wood: 8, iron: 5 }, pts: 4, lv: 4 },
  parasol: { name: '海灘傘', cost: { wood: 10, fruit: 6 }, pts: 5, lv: 6 }, statue: { name: '石像', cost: { stone: 30, iron: 10, dia: 1 }, pts: 10, lv: 8 } };
/* v82 五行神殿 Lv1～4：升級要先收集到幾種神獸，開放新的神獸玩法 */
/* v149 改成 Lv1～3：Lv2 開放神獸技能＋五行塔、Lv3 開放覺醒（沿用舊 Lv4 的條件與費用）；舊 Lv4 讀取時自動變 Lv3 */
var TEMPLE = [null, {}, { stone: 50, iron: 30 }, { stone: 180, iron: 120, dia: 5 }];
var TEMPLE_NEED = [0, 0, 1, 5], TEMPLE_MAX = 3;
var TEMPLE_MS = [0, 0, 12, 36].map(function (h) { return h * 3600000; });   // v87
var TEMPLE_OPEN = [null, '📖 神獸圖鑑', '🧬 神獸技能', '🔥 神獸覺醒'];   // v192 五行塔改成集滿 5 種神獸就能挑戰，不看神殿等級
/* v83 神獸技能（五行神殿 Lv2 起）：島上有那種神獸就發揮；效果看 IV 與等級（8%～20%），覺醒後加倍 */
var SKILL = { water: { name: '水靈潤田', d: '種菜時間縮短' }, fire: { name: '火鳳旺灶', d: '料理時間縮短、鍛鐵爐產量增加' },
  wood: { name: '麒麟生林', d: '伐木場產量增加' }, metal: { name: '白虎聚財', d: '鍛鐵爐產量增加、釣到稀有物的機率提高' }, earth: { name: '靈龜厚土', d: '採石場產量增加、生產設施存放上限提高' } };
function skillPct_(o, el) {
  if (num_(o.tl) < 2) return 0;
  var best = 0;
  (o.pets || []).forEach(function (p) { if (!isBeast_(p.k) || ANIMALS[p.k].beast !== el) return; var v = (8 + ivOf_(p) / 31 * 8 + Math.min(BEAST_LV_MAX, petLv_(p)) * 0.4) * ((p.aw ? 2 : 1) + (p.sh ? SH_SKILL : 0)); if (v > best) best = v; });   // v211 異色技能再 +0.5 倍
  return Math.round(best) / 100;
}
/* v83 釣魚碼頭：每天釣的次數看等級；拉竿時機對了才有收穫 */
var FISH_DAY = [0, 3, 4, 5, 6, 7], FISH_FOOD = 45;
/* v83 料理小屋：用水果、蔬菜、魚、神獸果做料理，給寵物吃（飽足度比生的高，部分加親密度） */
var DISH = { pie: { name: '蘋果派', lv: 1, need: { fruit: 5 }, min: 20, food: 50 }, salad: { name: '田園沙拉', lv: 2, need: { carrot: 2, cabbage: 1 }, min: 30, food: 70 },
  soup: { name: '南瓜濃湯', lv: 3, need: { pumpkin: 1, carrot: 1 }, min: 45, food: 90 }, grill: { name: '烤魚', lv: 4, need: { fish: 2 }, min: 40, food: 100, xl: 4 },
  feast: { name: '神獸大餐', lv: 5, need: { bfruit: 1, fish: 1, pumpkin: 1 }, min: 60, food: 100, beast: 1, xl: 4 },
  csoup: { name: '玉米濃湯', lv: 3, need: { corn: 2, carrot: 1 }, min: 45, food: 80, xl: 4 }, tfish: { name: '番茄魚湯', lv: 4, need: { tomato: 2, fish: 1 }, min: 40, food: 90, xl: 4 },
  curry: { name: '蔬菜咖哩', lv: 5, need: { carrot: 1, cabbage: 1, tomato: 1, corn: 1 }, min: 60, food: 100, xl: 4 } };   // v303 xl＝小島幾級起才會被寵物指定（沒寫＝3）
var COOK_N = 3;   // v303 一鍋煮 3 份，材料也是 3 倍
function needHave_(r, o, k) { return k === 'fruit' ? num_(r[C.fruit]) : k === 'fish' ? num_(o.fish) : k === 'bfruit' ? num_(btOf_(o).fr) : num_(o.veg[k]); }
function needPay_(r, o, k, n) { if (k === 'fruit') r[C.fruit] = num_(r[C.fruit]) - n; else if (k === 'fish') o.fish = num_(o.fish) - n; else if (k === 'bfruit') btOf_(o).fr -= n; else o.veg[k] = num_(o.veg[k]) - n; }
/* v83 CAD 繪圖工作室：接設計案，時間到交稿拿金幣（高級案子有鑽石）；每天最多 JOB_DAY 件 */
var JOBS = [null, { name: '平面圖', min: 30, coin: 3 }, { name: '配置圖', min: 45, coin: 4 }, { name: '立面圖', min: 60, coin: 6 }, { name: '剖面圖', min: 90, coin: 8 },
  { name: '施工大樣圖', min: 120, coin: 10 }, { name: '水電配置圖', min: 180, coin: 14 }, { name: '3D 建模', min: 240, coin: 18, dia: 1 }, { name: 'BIM 整合專案', min: 360, coin: 25, dia: 2 }];
var JOB_DAY = 3;
/* v83 神獸圖鑑：5 種 × 普通／高 IV（25 以上）／覺醒，另有隱藏的異色；拿到過就點亮 */
var CX_V = ['n', 'iv', 'aw'], CX_ROW = { dia: 3 }, CX_COL = { bfruit: 5 }, CX_ALL = { dia: 10 }, SHINY_P = 0.01;
/* v267 頂級神獸：同一隻 IV 31＋滿級＋覺醒＋異色，而且最後一步（覺醒或萃煉）是在自己島上完成才點亮（cx 的 種類.top）；o.cxt＝上線當下手上已經有的補點一次 */
var CX_TOP = { dia: 10 }, CX_TOPALL = { dia: 50 };
function cxIsTop_(k, x) { return !!x && ivOf_(x) >= 31 && petLv_({ k: k, aff: x.aff }) >= BEAST_LV_MAX && !!x.aw && !!x.sh; }
function cxTop_(o, k, x) { if (!cxIsTop_(k, x) || o.cx[k + '.top']) return 0; o.cx[k + '.top'] = 1; return 1; }
function cxCur_(o) {
  var m = {};
  function add(k, x) { m[k + '.n'] = 1; if (ivOf_(x) >= 25) m[k + '.iv'] = 1; if (x.aw) m[k + '.aw'] = 1; if (x.sh) m[k + '.sh'] = 1; }
  (o.pets || []).forEach(function (p) { if (isBeast_(p.k)) add(p.k, p); });
  var col = o.bcol && typeof o.bcol === 'object' ? o.bcol : {};
  Object.keys(col).forEach(function (k) { if (ANIMALS[k] && Array.isArray(col[k])) col[k].forEach(function (x) { if (x && typeof x === 'object') add(k, x); }); });
  return m;
}
function cxDone_(o, c) {
  if (c === 'all') return BEASTS.every(function (k) { return CX_V.every(function (v) { return o.cx[k + '.' + v]; }); });
  if (c === 't.all') return BEASTS.every(function (k) { return o.cx[k + '.top']; });
  if (/^t\./.test(c)) return BEASTS.indexOf(c.slice(2)) >= 0 && !!o.cx[c.slice(2) + '.top'];
  if (/^r\./.test(c)) { var v = c.slice(2); return CX_V.indexOf(v) >= 0 && BEASTS.every(function (k) { return o.cx[k + '.' + v]; }); }
  if (/^c\./.test(c)) { var k = c.slice(2); return BEASTS.indexOf(k) >= 0 && CX_V.every(function (v) { return o.cx[k + '.' + v]; }); }
  return false;
}
/* v149 五行塔（神殿 Lv2 起）：答題攻擊。每週一重置 30 層，每 5 層一隻大魔王；每天 3 次挑戰（輸一次用掉一次），💎2 可多一次。
   v153 每層守衛與魔王都是 10 滴血；每回合自己選題目難度 1／2／3：答對打對手 1／2／3 滴，答錯自己也扣 1／2／3 顆心（沒有其他加減）。
   神獸的心看等級（練越高越耐打），覺醒 +2；開場時剋對手 +1、被剋 -1，最多 10 顆。 */
var TW_FLOORS = 100, EL_BEAT = { water: 'fire', fire: 'metal', metal: 'wood', wood: 'earth', earth: 'water' }, EL_KEYS = ['water', 'fire', 'wood', 'metal', 'earth'];
var TW_REGEN = 0, TW_WAIT = 0, TW_HEAL_DIA = 0;   // v200 不再自動回心、不能修復；每天台灣時間 0 點全隊回滿（5 隻都倒下就等明天）
function twToMid_() { var n = Date.now() + 8 * 3600000; return 86400000 - n % 86400000; }   // 距離台灣時間下一個 0 點的毫秒數
var TW_TRIES = 3, TW_HEART = [0, 3, 3, 4, 4, 5, 5, 6, 6, 7, 8], TW_AW_HEART = 2, TW_HP = 10, TW_ATK = [0, 1, 2, 3], TW_HURT = [0, 1, 2, 3], TW_SEC = 20, TW_GRACE = 5000, TW_PRE = 800, TW_PF_GRACE = 5000, TW_PRE_DOWN = 1400;   // v223 作答時先出好的下一題：計時從前台動畫播完才開始
var TW_BOSS = { 5: { n: '青藤樹精', el: 'wood' }, 10: { n: '赤焰獅王', el: 'fire' }, 15: { n: '岩甲巨像', el: 'earth', noEasy: 1 },
  20: { n: '深海蛟王', el: 'water', sec: 12 }, 25: { n: '白金戰神', el: 'metal', heal: 2 }, 30: { n: '五行魔王', el: '*', noEasy: 1, sec: 12, heal: 2 },
  /* v191 加高到 100 層：31 層起依階段變難（twTier_），魔王再多一點補血、少一點秒數 */
  35: { n: '碧波水母后', el: 'water', e: '🪼' }, 40: { n: '熔岩炎魔', el: 'fire', e: '🌋' }, 45: { n: '千年古木王', el: 'wood', e: '🌲' }, 50: { n: '玄鐵機關獸', el: 'metal', e: '🤖' },
  55: { n: '黃沙巨蠍', el: 'earth', e: '🦂' }, 60: { n: '冰魄雪蛟', el: 'water', e: '🧊' }, 65: { n: '九天雷鳥', el: 'fire', e: '⚡' }, 70: { n: '翡翠藤蛇', el: 'wood', e: '🐍' },
  75: { n: '天罡劍聖', el: 'metal', e: '⚔️', mv: 'shield' }, 80: { n: '崑崙山神', el: 'earth', e: '⛰️', mv: 'stone' }, 85: { n: '滄海龍王', el: 'water', e: '🌊', mv: 'tide' }, 90: { n: '南明火神', el: 'fire', e: '☀️', mv: 'burn' },
  95: { n: '混沌巨獸', el: '*', e: '🌀', mv: 'chaos' }, 100: { n: '五行天尊', el: '*', e: '🏯', mv: 'five' } };
/* v191 31 層起的階段：守衛血量、每題秒數、不能選簡單題、91 層起只有困難題；魔王另外補血、少 2 秒 */
var TW_TIER = [{ to: 30, hp: 10, sec: 20 }, { to: 40, hp: 12, sec: 12, noEasy: 1 }, { to: 50, hp: 12, sec: 11, noEasy: 1 }, { to: 60, hp: 14, sec: 10, noEasy: 1, heal: 2 }, { to: 70, hp: 14, sec: 9, noEasy: 1, heal: 2 }, { to: 80, hp: 14, sec: 8, noEasy: 1, heal: 2 }, { to: 90, hp: 16, sec: 7, noEasy: 1, heal: 3 }, { to: 100, hp: 18, sec: 6, noEasy: 1, onlyHard: 1, heal: 3 }];   // v228 站長指定秒數：31～40 12、41～50 11、51～60 10、61～70 9、71～80 8、81～90 7、91～100 6
/* v231 71 層起的戰鬥變化。連擊大招：連續答對 TW_CB 題（跨層累計）多打 TW_BIG 點，答錯歸零。
   錦囊：每 10 層各 1 個（cut 刪掉兩個錯的、sec 多 5 秒、sh 擋一次傷害），用了在作答時一起送來（q.ch）；sh 開了就留著，答錯擋掉一次才消失。
   魔王招式 mv：shield 護盾（連對 TW_SD 題或大招才破，答錯又長回來）、stone 石甲（不剋牠的神獸每次只打 1 點）、tide 漲潮（整場共用 TW_TIDE 毫秒，用完上陣的神獸被捲走、時間重新算）、burn 灼燒（答錯多扣 TW_BURN 顆心）
   v232 chaos 混沌：每題隨機換一種招式（護盾看上一題有沒有答對、漲潮共用 TW_TIDE_CH 毫秒）、five 五行歸一：血量每少四分之一就依 TW_MVS 順序換下一招（只前進不後退）；現在的招式記在 b.mv */
var TW_BT = 71, TW_CB = 3, TW_BIG = 2, TW_SD = 2, TW_TIDE = 45000, TW_TIDE_CH = 20000, TW_MVS = ['shield', 'stone', 'tide', 'burn'], TW_BURN = 2, TW_CH = ['cut', 'sec', 'sh'], TW_CH_SEC = 5000;
/* v233 一次預備 TW_NX 題（b.nq 第 1 題、b.nx 後面幾題），過關時先出好下一層的題目（tw.nf）；前台把答案排隊，twa 帶 as 一趟送好幾題。
   as＝[{i 題目 id, k 選項, nl 下一題難度, pf 前台已顯示下一題, ch 錦囊, u 這題用掉的毫秒}]，或 {g 樓層, lv} 開始下一層；id 不是現在這題（重送）就跳過，不會重複計算 */
var TW_NX = 5, TW_AS = 12;
function twCh_(t, fl) { var s = Math.ceil(fl / 10), c = t.ch && typeof t.ch === 'object' ? t.ch : {}; if (c.s !== s) c = { s: s, on: c.on ? 1 : 0 }; t.ch = c; return c; }
function twMv_(tw, zq) {   // v232 這題上場時決定 chaos／five 現在用哪一招
  var b = tw.b, m = (TW_BOSS[b.fl] || {}).mv;
  if (m === 'chaos') { b.mv = zq.mv || TW_MVS[0]; b.sd = b.mv === 'shield' ? 1 : 0; b.sc = b.sd && num_(b.lr) ? 1 : 0; if (!b.tp) b.tp = TW_TIDE_CH; }
  else if (m === 'five') { var ph = Math.max(num_(b.ph), Math.min(3, Math.floor((1 - b.ghp / b.gmx) * 4))); if (!b.mv || ph !== num_(b.ph)) { b.ph = ph; b.mv = TW_MVS[ph]; b.sd = b.mv === 'shield' ? 1 : 0; b.sc = 0; b.tp = TW_TIDE; } }
  return b.mv || m || '';
}
function twTier_(fl) { for (var i = 0; i < TW_TIER.length; i++) if (fl <= TW_TIER[i].to) return TW_TIER[i]; return TW_TIER[TW_TIER.length - 1]; }
/* v191 這些島的題目不出在五行塔（只在原本的島用） */
var TW_NOQ = { quiz: 1, f44: 1, realtime: 1, memberb: 1, plugins: 1, career: 1 };
/* v191 技能認證：歷史最高層到這些層就永久擁有，編號由登島碼與層數算出（推不回登島碼），可查驗 */
var TW_CERT = [30, 50, 80, 90, 100], TW_CERT_NAME = { 30: '銅級認證・初階', 50: '銀級認證・中階', 80: '金級認證・高階', 90: '白金級認證・專家', 100: '鑽石級認證・五行宗師' };
/* v201 五行寶石：✨×3＋💎×3 萃取（每天 3 次）→ 隨機屬性、隨機等級；3 顆同屬性同等級合成高一級（最高 Lv5）；覺醒神獸＋同屬性寶石萃煉成覺醒＋異色 */
var GEM_SAND = 3, GEM_DIA = 3, GEM_DAY = 3, GEM_MAX = 5, GEM_ROLL = [60, 30, 10], GEM_REF_P = [0, 20, 40, 60, 80, 100];
function gemOf_(o) { var g = o.gem && typeof o.gem === 'object' ? o.gem : {}, td = day_(); g.g = g.g && typeof g.g === 'object' ? g.g : {}; if (g.d !== td) { g.d = td; g.n = 0; } g.n = num_(g.n); o.gem = g; return g; }
function gemAdd_(o, el, lv, n) { var g = gemOf_(o), k = el + '.' + lv; g.g[k] = num_(g.g[k]) + (n || 1); }
function gemRand_(lv) { return { el: EL_KEYS[Math.floor(Math.random() * 5)], lv: lv }; }
/* v201 技能認證送資源（每張一輩子一次，o.twp 記錄已發）。v230 改成玩家自己領：只有 a:'twpay' 帶 fl（哪一張）才發，過關、開始挑戰都不再自動入帳 */
function rint_(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
function twcPay_(o, r, out, only) {
  var m = o.twc || {}, pd = o.twp && typeof o.twp === 'object' ? o.twp : {}, all = [];
  TW_CERT.forEach(function (fl) {
    if (fl !== only || !m[fl] || pd[fl]) return;
    var gl = [], coin = 0, bt = btOf_(o), su = guOf_(o);
    var dia = function (n) { r[C.dia] = num_(r[C.dia]) + n; r[C.tdia] = num_(r[C.tdia]) + n; gl.push({ k: 'dia', n: n }); };
    var sand = function (n) { su.sand += n; gl.push({ k: 'sand', n: n }); };
    var gem = function (lv, n) { for (var i = 0; i < n; i++) { var gg = gemRand_(lv); gemAdd_(o, gg.el, lv, 1); gl.push({ k: 'gem', n: 1, el: gg.el, lv: lv }); } };
    if (fl === 30) { coin = rint_(30, 50); ['wood', 'stone', 'iron'].forEach(function (kk) { var rn = rint_(20, 40); r[BAG_COL[kk]] = num_(r[BAG_COL[kk]]) + rn; gl.push({ k: kk, n: rn }); }); sand(2); }   // v202 木材、石頭、鐵礦各自抽 20～40
    else if (fl === 50) { coin = rint_(60, 90); var fn = rint_(2, 3); bt.fr += fn; gl.push({ k: 'bfruit', n: fn }); sand(3); }
    else if (fl === 80) { coin = rint_(100, 150); for (var i = 0; i < 2; i++) { var sb = BEASTS[Math.floor(Math.random() * BEASTS.length)], sp = BT_PARTS[Math.floor(Math.random() * 3)]; bt.sh[sb + '.' + sp] = num_(bt.sh[sb + '.' + sp]) + 1; gl.push({ k: 'shard', n: 1, b: sb, part: sp }); } sand(4); dia(2); }
    else if (fl === 90) { coin = rint_(150, 200); dia(rint_(3, 5)); sand(5); gem(2, 1); }
    else if (fl === 100) { coin = rint_(250, 300); dia(rint_(8, 10)); r[C.dia] = num_(r[C.dia]) + 1; gl.push({ k: 'chest', n: 1 }); gem(3, 2); }
    gl.unshift({ k: 'coin', n: coin }); out.add = num_(out.add) + coin; pd[fl] = Date.now();
    all.push({ k: 'certpay', n: fl, got: gl });
  });
  o.twp = pd; return all;
}
function twcId_(code, fl) { var h = hash_('twc|' + String(code).toUpperCase() + '|' + fl).toString(36).toUpperCase(); while (h.length < 5) h = '0' + h; return 'TW' + fl + '-' + h.slice(-5); }
function twcGrant_(o, now) { var t = o.tw || {}, top = num_(t.top), m = o.twc && typeof o.twc === 'object' ? o.twc : {}, nw = []; TW_CERT.forEach(function (fl) { if (top >= fl && !m[fl]) { m[fl] = num_(t.t) || now; nw.push(fl); } }); o.twc = m; return nw; }
function twcTop_(o) { var m = o.twc || {}, b = 0; TW_CERT.forEach(function (fl) { if (m[fl] || num_((o.tw || {}).top) >= fl) b = fl; }); return b; }
function twcList_(o, code) { var m = o.twc || {}, top = num_((o.tw || {}).top); return TW_CERT.filter(function (fl) { return m[fl] || top >= fl; }).map(function (fl) { return { fl: fl, t: num_(m[fl]) || num_((o.tw || {}).t) || 0, id: twcId_(code, fl) }; }); }
var TW_GNAME = { water: '水靈守衛', fire: '火焰守衛', wood: '森林守衛', metal: '鋼鐵守衛', earth: '岩土守衛' };
var TW_PRIZE = [5, 3, 2];   // 每週前 3 名 💎
function twWeek_() { return Math.floor((Date.now() + 8 * 3600000 - 4 * 86400000) / (7 * 86400000)); }
// v151 五行塔出一題（twq 與 twgo 帶 lv 共用）；成功回 null，失敗回 {err}
function twMk_(o, tw, lvIn) {   // v227 只做出一題（不放上場）：b.q 現在這題、b.nq 預先出好的下一題共用
  var b = tw.b, lv = Math.floor(num_(lvIn));
  if (!(lv >= 1 && lv <= 3)) return { err: 'bad' };
  var g = twGuard_(tw.wk, b.fl);
  if (g.noEasy && lv === 1) return { err: 'twnoeasy' };
  if (g.onlyHard && lv !== 3) return { err: 'twonlyhard' };
  var QB = qbank_(), pool = [];   // v152 只抽 AutoCAD 原生題（n:1）＋蘋果爸實務觀念題（practice）
  Object.keys(QB).forEach(function (bk) { (QB[bk] || []).forEach(function (qq, ix) { if (qq && qq.o && (qq.n || bk === 'practice') && !TW_NOQ[bk] && Math.max(1, Math.min(3, num_(qq.d) || 2)) === lv) pool.push({ b: bk, i: ix, q: qq }); }); });
  if (!pool.length) return { err: 'noq' };
  qsTier_(o, pool, 1); var lo = 9; pool.forEach(function (pq) { if (pq.r < lo) lo = pq.r; });
  var cs = pool.filter(function (pq) { return pq.r === lo && ![b.q, b.nq].concat(b.nx || []).some(function (z0) { return z0 && z0.b === pq.b && z0.i === pq.i; }); }); if (!cs.length) cs = pool.filter(function (pq) { return pq.r === lo; });   // v227 預先出的下一題不和現在這題重複
  var pk = cs[Math.floor(Math.random() * cs.length)]; pk = genMix_([pk], GEN_TW)[0]; qsMark_(o, [pk]);   // v196 隨機題（v266 站長：40% 降到 10%）
  var pm = pk.q.o.map(function (x, j) { return j; }); for (var z = pm.length - 1; z > 0; z--) { var w = Math.floor(Math.random() * (z + 1)), tt = pm[z]; pm[z] = pm[w]; pm[w] = tt; }
  var zq = { b: pk.b, i: pk.i, pm: pm, lv: lv, sec: g.sec, id: 'T' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36) + pk.i };
  if (g.el === '*') zq.gel = EL_KEYS[Math.floor(Math.random() * 5)];   // 五行魔王每題換屬性（預先決定，前台才能先顯示）
  if (g.mv === 'chaos') zq.mv = TW_MVS[Math.floor(Math.random() * 4)];
  return { q: zq };
}
/* v239 訪客試打第 1 層：一次給三種難度各 TW_GN 題，對戰在前台算；沒有獎勵、不上榜、不留任何紀錄。出題範圍跟 twMk_ 相同 */
var TW_GN = 12, TW_GLV = 3;
function twGuest_(fl) {   // v341 訪客可打第 1～10 層
  var QB = qbank_(), g = twGuard_(twWeek_(), Math.max(1, Math.min(10, Math.floor(num_(fl)) || 1))), P = { 1: [], 2: [], 3: [] }, out = {}, t = Date.now();
  Object.keys(QB).forEach(function (bk) { if (TW_NOQ[bk]) return; (QB[bk] || []).forEach(function (qq, ix) { if (qq && qq.o && (qq.n || bk === 'practice')) P[Math.max(1, Math.min(3, num_(qq.d) || 2))].push({ b: bk, i: ix, q: qq }); }); });
  for (var lv = 1; lv <= 3; lv++) {
    var L = P[lv], cs = []; if (!L.length) return { ok: false, err: 'noqbank' };
    for (var n = 0; n < TW_GN && L.length; n++) cs.push(L.splice(Math.floor(Math.random() * L.length), 1)[0]);
    out[lv] = genMix_(cs, GEN_TW).map(function (pk, x) {
      var pm = pk.q.o.map(function (v, j) { return j; }); for (var z = pm.length - 1; z > 0; z--) { var w = Math.floor(Math.random() * (z + 1)), tt = pm[z]; pm[z] = pm[w]; pm[w] = tt; }
      return twQPub_({ b: pk.b, i: pk.i, pm: pm, lv: lv, sec: g.sec, id: 'G' + t.toString(36) + lv + x + Math.floor(Math.random() * 1296).toString(36) });
    }).filter(function (z) { return z; });
  }
  return { ok: true, g: g, lv: TW_GLV, h: TW_HEART[TW_GLV], atk: TW_ATK, hurt: TW_HURT, q: out };
}
function twSet_(tw, zq, now) { var b = tw.b; if (zq.gel) b.gel = zq.gel; delete zq.gel; if (twMv_(tw, zq) === 'tide') zq.sec = Math.max(1, Math.ceil(num_(b.tp) / 1000)); zq.t = now; b.q = zq; b.qn = num_(b.qn) + 1; }   // v227 這題上場
function twQ_(o, tw, lvIn, now) {
  var b = tw.b, lv = Math.floor(num_(lvIn));
  if (b.nq && b.nq.lv === lv) { var zn = b.nq; b.nx = b.nx || []; b.nq = b.nx.shift() || null; twSet_(tw, zn, now); return null; }   // v227 有預先出好的同難度題目：直接上場
  var m = twMk_(o, tw, lv); if (m.err) return m;
  twSet_(tw, m.q, now); return null;
}
function twNq_(o, tw, lvIn) {   // v227 預先出好下一題（前台答完不用等後台就能出題）
  var b = tw.b, lv = Math.floor(num_(lvIn)); if (!b || !b.q || !(lv >= 1 && lv <= 3)) return;
  var L = [b.nq].concat(b.nx || []).filter(function (z) { return z && z.lv === lv; }); b.nq = null; b.nx = L;
  while (L.length < TW_NX) { var m = twMk_(o, tw, lv); if (m.err) break; L.push(m.q); }
  b.nq = L.shift() || null;
}
function twNf_(o, tw, lvIn) {   // v233 過關後先出好下一層的題目（下一層不能選的難度往上調）
  var fl = num_(tw.fl) + 1; tw.nf = null; if (fl > TW_FLOORS) return;
  var g = twGuard_(tw.wk, fl), lv = Math.max(1, Math.min(3, Math.floor(num_(lvIn)) || 3)), L = [], t = { wk: tw.wk, b: { fl: fl, nx: L } };
  if (g.onlyHard) lv = 3; else if (g.noEasy && lv === 1) lv = 2;
  while (L.length < TW_NX) { var m = twMk_(o, t, lv); if (m.err) break; L.push(m.q); }
  if (L.length) tw.nf = { fl: fl, lv: lv, nx: L };
}
function twGo_(o, tw, lv, now) {   // 開始挑戰下一層；成功回 null
  if (num_(tw.fl) >= TW_FLOORS) return { err: 'twtop' };
  if (Object.keys(twSync_(o, tw, now)).length < TW_TEAM) return { err: 'tw3' };   // v207 有 3 種神獸就能挑戰
  if (!twAct_(tw)) return { err: 'twwait', left: twToMid_() };   // v200 全隊倒下：等明天 0 點
  tw.wp = 0; tw.lk = day_();   // v207 今天出戰後這 3 隻鎖定到明天 0 點
  var g = twGuard_(tw.wk, num_(tw.fl) + 1), nf = tw.nf;
  tw.b = { fl: g.fl, ghp: g.hp, gmx: g.hp, gel: g.el === '*' ? EL_KEYS[Math.floor(Math.random() * 5)] : g.el, hard: 0, allH: 1, qn: 0, q: null };
  if (g.mv === 'shield') { tw.b.sd = 1; tw.b.sc = 0; } else if (g.mv === 'tide') tw.b.tp = TW_TIDE;   // v231 魔王招式
  if (lv != null) {   // v151 出戰時一起選難度：一次呼叫就出題（少等一趟）
    if (nf && nf.fl === g.fl && nf.lv === Math.floor(num_(lv))) { tw.b.nx = nf.nx.slice(); tw.b.nq = tw.b.nx.shift() || null; }
    var ge = twQ_(o, tw, lv, now); if (ge) { tw.b = null; return ge; } twNq_(o, tw, lv);
  }
  tw.nf = null; return null;
}
function twGuard_(wk, fl) {
  var B = TW_BOSS[fl];
  var tr = twTier_(fl);
  if (B && fl <= 30) return { fl: fl, boss: 1, n: B.n, el: B.el, hp: TW_HP, noEasy: B.noEasy || 0, sec: B.sec || TW_SEC, heal: B.heal || 0 };
  if (B) return { fl: fl, boss: 1, n: B.n, el: B.el, e: B.e || '', hp: tr.hp, noEasy: tr.noEasy || 0, onlyHard: tr.onlyHard || 0, sec: tr.sec, heal: (tr.heal || 1), mv: B.mv || '', bt: fl >= TW_BT ? 1 : 0, tide: B.mv === 'tide' || B.mv === 'five' ? TW_TIDE : B.mv === 'chaos' ? TW_TIDE_CH : 0 };   // v228 魔王和同一段一般守衛同秒數
  var rr = rng_(hash_('tw|' + wk + '|' + fl)), el = EL_KEYS[Math.floor(rr() * 5)];
  return { fl: fl, boss: 0, n: TW_GNAME[el], el: el, hp: tr.hp, noEasy: tr.noEasy || 0, onlyHard: tr.onlyHard || 0, sec: tr.sec, heal: 0, mv: '', bt: fl >= TW_BT ? 1 : 0 };
}
function twOf_(o) {
  var wk = twWeek_(), t = o.tw && typeof o.tw === 'object' ? o.tw : {};
  /* v210 層數不再每週歸零，接著往上爬；每週排行比「本週往上爬了幾層」（up = fl - w0） */
  if (t.wk !== wk) { var up0 = t.v ? num_(t.fl) - num_(t.w0) : num_(t.fl), last = up0 > 0 || num_(t.hq) > 0 ? { wk: t.wk, fl: num_(t.fl), up: up0, hq: num_(t.hq), t: num_(t.t), bk: t.bk || '' } : (t.last || null);
    if (!t.v) t = { fl: 0, top: num_(t.top), paid: num_(t.paid) };   // 舊版每週歸零的資料：下面 v2 換算時補回最高紀錄
    t.wk = wk; t.w0 = num_(t.fl); t.hq = 0; t.t = 0; t.last = last; }
  if (!t.v) { t.fl = Math.min(TW_FLOORS, Math.max(num_(t.fl), num_(t.top))); t.w0 = t.fl; t.v = 2; if (t.b && num_(t.b.fl) <= t.fl) t.b = null; }   // v210 補回 12/14 被歸零的層數
  var d = day_(); if (t.d !== d) { t.d = d; t.n = 0; t.x = 0; }
  if (t.b && num_(t.b.fl) <= 30 && num_(t.b.gmx) !== TW_HP) { t.b.ghp = Math.max(1, Math.ceil(num_(t.b.ghp) / Math.max(1, num_(t.b.gmx)) * TW_HP)); t.b.gmx = TW_HP; }   // v153 改版前打到一半的戰鬥：血量照比例換成 10 滴
  o.tw = t; twcGrant_(o, Date.now()); twSync_(o, t, Date.now()); return t;
}
/* v211 異色加能力（覺醒與否都算）：五行塔心 +1、答對攻擊 +1、島上技能倍率 +0.5、戰力倍率 +0.2 */
var SH_HEART = 1, SH_ATK = 1, SH_SKILL = 0.5, SH_POW = 0.2, TW_AW_ATK = 1;   // v213 覺醒答對攻擊 +1
function twHearts_(p) { return TW_HEART[Math.max(1, Math.min(BEAST_LV_MAX, petLv_(p)))] + (p.aw ? TW_AW_HEART : 0) + (p.sh ? SH_HEART : 0); }
/* v192 隊伍：小島上每種神獸一隻（同種取戰力最高），心存在 tw.h[種類]，跨層保留；v200 當天不回心，每天 0 點全隊回滿 */
function twTeam_(o) { var m = {}; o.pets.forEach(function (p) { if (!isBeast_(p.k)) return; if (!m[p.k] || beastPow_(p) > beastPow_(m[p.k])) m[p.k] = p; }); return m; }
function twMax_(p) { return Math.min(p.sh ? 11 : 10, twHearts_(p)); }   // v211 覺醒＋異色 Lv10 可到 11 顆
/* v207 只帶 3 隻：t.sel 是玩家選的 3 種（不足就補最強的），當天出戰後 t.lk = 當天，鎖定到隔天 0 點 */
var TW_TEAM = 3;
function twPool_(o) { var tm = twTeam_(o); return Object.keys(tm).sort(function (a, b) { return beastPow_(tm[b]) - beastPow_(tm[a]) || EL_KEYS.indexOf(ANIMALS[a].beast) - EL_KEYS.indexOf(ANIMALS[b].beast); }); }
function twSync_(o, t, now) {
  var all = twTeam_(o), pool = twPool_(o); t.h = t.h && typeof t.h === 'object' ? t.h : {};
  var dd = day_(); if (t.hd !== dd) { t.h = {}; t.hd = dd; t.wp = 0; t.lk = 0; }   // v200 每天 0 點全隊回滿；當天不回心（v207 同時解除選隊鎖定）
  var sel = (Array.isArray(t.sel) ? t.sel : []).filter(function (k, i, A) { return all[k] && A.indexOf(k) === i; }).slice(0, TW_TEAM);
  pool.forEach(function (k) { if (sel.length < TW_TEAM && sel.indexOf(k) < 0) sel.push(k); });
  t.sel = sel; var tm = {}; sel.forEach(function (k) { tm[k] = all[k]; });
  sel.forEach(function (k) { var mx = twMax_(tm[k]); if (t.h[k] == null) t.h[k] = mx; t.h[k] = Math.min(mx, Math.max(0, num_(t.h[k]))); });
  var ord = (t.ord || []).filter(function (k) { return tm[k]; });
  sel.slice().sort(function (a, b) { return twMax_(tm[b]) - twMax_(tm[a]) || EL_KEYS.indexOf(ANIMALS[a].beast) - EL_KEYS.indexOf(ANIMALS[b].beast); }).forEach(function (k) { if (ord.indexOf(k) < 0) ord.push(k); });
  t.ord = ord; t.tmk = pool.length; return tm;
}
function twAct_(t) { for (var i = 0; i < (t.ord || []).length; i++) if (num_((t.h || {})[t.ord[i]]) > 0) return t.ord[i]; return null; }
function twTeamPub_(o, t, now) {
  var tm = twSync_(o, t, now), wait = twAct_(t) ? 0 : twToMid_(), all = twTeam_(o);
  return { pool: twPool_(o).map(function (k) { var p = all[k]; return { k: k, id: p.id, n: p.n, lv: petLv_(p), aw: p.aw ? 1 : 0, sh: p.sh ? 1 : 0, mx: twMax_(p) }; }), sel: t.sel.slice(), lk: num_(t.lk) === day_() ? 1 : 0, cap: TW_TEAM, ord: t.ord.map(function (k) { var p = tm[k]; return { k: k, id: p.id, n: p.n, lv: petLv_(p), aw: p.aw ? 1 : 0, sh: p.sh ? 1 : 0, h: num_(t.h[k]), mx: twMax_(p) }; }), act: twAct_(t), n: num_(t.tmk), wait: wait, regen: 0 };
}
function twStart_(p, g) { var el = ANIMALS[p.k].beast, d = !g || g.el === '*' ? 0 : EL_BEAT[el] === g.el ? 1 : EL_BEAT[g.el] === el ? -1 : 0; return Math.max(1, Math.min(10, Math.min(10, twHearts_(p)) + d)); }   // v153 開場的心：剋對手 +1、被剋 -1，最多 10
function beastPow_(p) { return Math.round(beastHp_(p.k, ivOf_(p), Math.min(BEAST_LV_MAX, petLv_(p))) * ((p.aw ? 1.3 : 1) + (p.sh ? SH_POW : 0))); }
function twPub_(t, o) {
  var b = t.b, out = { fl: num_(t.fl), up: num_(t.fl) - num_(t.w0), top: num_(t.top), hq: num_(t.hq), next: num_(t.fl) < TW_FLOORS ? twGuard_(t.wk, num_(t.fl) + 1) : null };
  if (o) out.team = twTeamPub_(o, t, Date.now());   // v192 5 隻神獸隊伍：每隻的心、目前上陣、修復等待
  var cfl = b ? b.fl : num_(t.fl) + 1;
  if (cfl >= TW_BT && cfl <= TW_FLOORS) { var pc = twCh_(t, cfl); out.cb = num_(t.cb); out.ch = { s: pc.s, cut: pc.cut ? 1 : 0, sec: pc.sec ? 1 : 0, sh: pc.sh ? 1 : 0, on: pc.on ? 1 : 0 }; }   // v231 連擊數、錦囊
  if (b) out.b = { mv: b.mv || '', ph: num_(b.ph), lr: num_(b.lr), sd: num_(b.sd), sc: num_(b.sc), tp: num_(b.tp), g: twGuard_(t.wk, b.fl), fl: b.fl, ghp: b.ghp, gmx: b.gmx, gel: b.gel, hard: b.hard, allH: b.allH, qn: b.qn, q: b.q ? twQPub_(b.q) : null, nq: b.q && b.nq ? twQPub_(b.nq) : null, nx: b.q && b.nq ? (b.nx || []).map(twQPub_).filter(function (z) { return z; }) : [] };   // v227 nq：預先出好的下一題；v233 nx：再後面幾題
  else if (t.nf && t.nf.fl === num_(t.fl) + 1) out.nf = { fl: t.nf.fl, lv: t.nf.lv, nx: t.nf.nx.map(twQPub_).filter(function (z) { return z; }) };   // v233 下一層先出好的題目
  return out;
}
function twQPub_(z) { var qq = qAt_(z.b, z.i); if (!qq) return null; var id = z.id || 'T' + num_(z.t).toString(36) + z.i; return { id: id, q: qq.q, o: z.pm.map(function (j) { return qq.o[j]; }), lv: z.lv, sec: z.sec, left: z.t == null ? z.sec * 1000 : Math.min(z.sec * 1000, Math.max(0, z.sec * 1000 - (Date.now() - num_(z.t)))), gel: z.gel || '', mv: z.mv || '', pre: z.pre ? 1 : 0, h: gqzH_(id, z.pm.indexOf(num_(qq.a))), w: qq.w || '' }; }   // v151 帶答案記號 h（同加碼小考）：手機立即顯示對錯，傷害與獎勵仍由後台驗證
function twRec_(o, w) { var t = o.tw || {}; return num_(t.wk) === w ? { wk: t.wk, fl: num_(t.fl), up: t.v ? num_(t.fl) - num_(t.w0) : num_(t.wk) === twWeek_() ? 0 : num_(t.fl), hq: num_(t.hq), t: num_(t.t), bk: t.bk || '' } : t.last && num_(t.last.wk) === w ? t.last : null; }
function twUp_(x) { return x ? (x.up != null ? num_(x.up) : num_(x.fl)) : 0; }   // v210 本週往上爬幾層（舊紀錄沒有 up 就用層數）
function twBetter_(a, b) { return twUp_(a) - twUp_(b) || num_(a.hq) - num_(b.hq) || num_(b.t) - num_(a.t); }   // >0 表示 a 比 b 前面
/* 每週結算：船長下次登島（daily）時，看上週名次，前 3 名發 💎 並寄信 */
function twSettle_(r, rows, res) {
  if (r[C.admin] === '是') return;
  var pw = twWeek_() - 1, o = isleOf_(r), t = twOf_(o), me = twRec_(o, pw);
  if (num_(t.paid) >= pw) return;
  t.paid = pw;
  if (me && twUp_(me) > 0) {
    var code = String(r[C.code]), better = 0;
    rows.forEach(function (rr) { if (String(rr[C.code]) === code || !rr[C.nick] || rr[C.admin] === '是') return; var w = twRec_(isleOf_(rr), pw); if (w && twUp_(w) > 0 && twBetter_(w, me) > 0) better++; });
    var rk = better + 1;
    if (rk <= TW_PRIZE.length) {
      var n = TW_PRIZE[rk - 1]; r[C.dia] = num_(r[C.dia]) + n; r[C.tdia] = num_(r[C.tdia]) + n;
      res.twprize = { rk: rk, fl: num_(me.fl), up: twUp_(me), dia: n };
      try { sheet_('悄悄話', N_HEAD).appendRow([new Date(), 'TOWER', '🏯 五行塔', r[C.fid], r[C.nick], '🏆 恭喜！你上週在五行塔往上爬了 ' + twUp_(me) + ' 層（到第 ' + num_(me.fl) + ' 層），拿下第 ' + rk + ' 名' + (rk === 1 ? '（👑 本週冠軍）' : '') + '，獎勵 💎' + n + ' 已經放進背包。']); r[C.unread] = num_(r[C.unread]) + 1; } catch (e) {}
    }
  }
  r[C.isle] = JSON.stringify(o);
}
/* v150 CAD 總積分：守護試煉（一般島每答對 1 題 +1、通過 +5）、能力試煉（指令百科島每答對 1 題 +1、通過 +10）、五行塔（每過 1 層 +3、魔王 +10、困難題答對 +1）。
   o.cad = { wk 這週, p 本週積分, t 累計積分, at 最後得分時間（同分比誰先到）, last 上週, paid 已結算到哪週 }；每週一重置本週，前 3 名發 💎5／3／2 */
var CAD_G_PASS = 5, CAD_CW_PASS = 10, CAD_TW_FL = 3, CAD_TW_BOSS = 10, CAD_TW_HARD = 1, CAD_PRIZE = [5, 3, 2];
function cadOf_(o) {
  var wk = twWeek_(), c = o.cad && typeof o.cad === 'object' ? o.cad : { t: 0 };
  if (c.wk !== wk) { if (num_(c.p) > 0) c.last = { wk: c.wk, p: num_(c.p), at: num_(c.at) }; c.wk = wk; c.p = 0; c.at = 0; }
  o.cad = c; return c;
}
function cadAdd_(o, n, now) { var c = cadOf_(o); n = Math.max(0, Math.floor(num_(n))); if (n) { c.p = num_(c.p) + n; c.t = num_(c.t) + n; c.at = now || Date.now(); } return { n: n, p: c.p, t: c.t }; }
function cadRec_(o, w) { var c = o.cad || {}; return num_(c.wk) === w ? { p: num_(c.p), at: num_(c.at) } : c.last && num_(c.last.wk) === w ? c.last : null; }
function cadBetter_(a, b) { return num_(a.p) - num_(b.p) || num_(b.at) - num_(a.at); }
function cadSettle_(r, rows, res) {
  if (r[C.admin] === '是') return;
  var pw = twWeek_() - 1, o = isleOf_(r), c = cadOf_(o), me = cadRec_(o, pw);
  if (num_(c.paid) >= pw) return;
  c.paid = pw;
  if (me && num_(me.p) > 0) {
    var code = String(r[C.code]), better = 0;
    rows.forEach(function (rr) { if (String(rr[C.code]) === code || !rr[C.nick] || rr[C.admin] === '是') return; var w = cadRec_(isleOf_(rr), pw); if (w && num_(w.p) > 0 && cadBetter_(w, me) > 0) better++; });
    var rk = better + 1;
    if (rk <= CAD_PRIZE.length) {
      var n = CAD_PRIZE[rk - 1]; r[C.dia] = num_(r[C.dia]) + n; r[C.tdia] = num_(r[C.tdia]) + n;
      res.cadprize = { rk: rk, p: num_(me.p), dia: n };
      try { sheet_('悄悄話', N_HEAD).appendRow([new Date(), 'CAD', '🎓 CAD 總積分', r[C.fid], r[C.nick], '🏆 恭喜！你上週 CAD 總積分 ' + num_(me.p) + ' 分，拿下第 ' + rk + ' 名' + (rk === 1 ? '（👑 本週冠軍）' : '') + '，獎勵 💎' + n + ' 已經放進背包。']); r[C.unread] = num_(r[C.unread]) + 1; } catch (e) {}
    }
  }
  r[C.isle] = JSON.stringify(o);
}
/* v83 覺醒（神殿 Lv4）：神獸 Lv10 才能覺醒，花神獸果、同種碎片頭身腳各 2、鑽石 */
var AW_COST = { bfruit: 10, shard: 3, dia: 5, any: 1 };   // v211 碎片改成同種不分部位共 3 片（any:1 讓前台知道不分部位）
function awShardN_(sh, k) { var n = 0; BT_PARTS.forEach(function (pp) { n += Math.max(0, num_(sh[k + '.' + pp])); }); return n; }
/* 每次從最多的部位扣 1 片（同數依頭、身、腳），前台 awShardUse 用同一套規則 */
function awShardUse_(sh, k, n) { for (var i = 0; i < n; i++) { var best = null; BT_PARTS.forEach(function (pp) { var c = num_(sh[k + '.' + pp]); if (c > 0 && (!best || c > num_(sh[k + '.' + best]))) best = pp; }); if (!best) return; sh[k + '.' + best] = num_(sh[k + '.' + best]) - 1; if (!sh[k + '.' + best]) delete sh[k + '.' + best]; } }
/* v83 榮譽紀念碑：完成成就就自動變高，不能花錢買 */
function monList_(o) {
  var three = ['lumber', 'quarry', 'forge'].every(function (k) { return num_((o.fac[k] || {}).lv) >= 8; });
  return [['🏠', '小屋蓋到 Lv10', o.h >= 10], ['🏝️', '擴地到 Lv4', o.xl >= 4], ['🌸', '花園裝飾擺滿 8 樣', o.gd.length >= Object.keys(GARDEN).length],
    ['⛩️', '五行神殿升到 Lv3', o.tl >= 3], ['🐲', '在試煉島召喚出 5 種神獸', earnN_(btOf_(o)) >= 5], ['📖', '神獸圖鑑點亮 10 格', Object.keys(o.cx || {}).length >= 10],
    ['🏭', '伐木場、採石場、鍛鐵爐都到 Lv8', three], ['🏯', '五行塔爬到第 30 層', num_((o.tw || {}).top) >= 30]];
}
/* v238 建造滿級獎勵：14 項各自蓋到最高級可以領一次，全部滿級再領一次 all（得到建造大師稱號）。o.bm = { p:{項目:領取時間}, n:補送通知已處理 }；玩家自己按領獎才發 */
var BM_PAY = { field: { coin: 5 }, tree: { coin: 5 },
  lumber: { coin: 10, dia: 1 }, quarry: { coin: 10, dia: 1 }, forge: { coin: 10, dia: 1 }, depot: { coin: 10, dia: 1 }, fish: { coin: 10, dia: 1 }, kitchen: { coin: 10, dia: 1 }, studio: { coin: 10, dia: 1 },
  house: { coin: 15, dia: 2 }, fountain: { coin: 15, dia: 2 }, tower: { coin: 15, dia: 2 }, land: { coin: 15, dia: 2 }, temple: { coin: 15, dia: 2 },
  all: { coin: 50, dia: 5, bfruit: 3 } };
var BM_NAME = { house: '小屋', field: '菜田', tree: '果樹', fountain: '噴水池', tower: '瞭望塔', land: '擴地', temple: '五行神殿', all: '建造大師' };
function bmOf_(o) { var b = o.bm && typeof o.bm === 'object' && !Array.isArray(o.bm) ? o.bm : {}; b.p = b.p && typeof b.p === 'object' ? b.p : {}; o.bm = b; return b; }
function bmName_(k) { return BM_NAME[k] || (FAC[k] || {}).name || k; }
function bmDone_(o) {   // 已經滿級的項目（全部滿級時最後多一個 all）
  var dk = function (k) { return num_(o.dl[k]) || (o.deco.indexOf(k) >= 0 ? 1 : 0); };
  var L = Object.keys(BM_PAY).filter(function (k) {
    if (k === 'all') return false;
    if (k === 'house') return o.h >= HOUSE_CAP[LAND_MAX];
    if (k === 'field') return o.fields >= FIELD_BM;
    if (k === 'tree') return o.trees.length >= TREE_MAX;
    if (k === 'land') return o.xl >= LAND_MAX;
    if (k === 'temple') return o.tl >= TEMPLE_MAX;
    if (FAC[k]) return num_((o.fac[k] || {}).lv) >= FAC[k].max;
    return dk(k) >= DECO_CAP[LAND_MAX];
  });
  if (L.length === Object.keys(BM_PAY).length - 1) L.push('all');
  return L;
}
function bmPay_(o, r, out, key) {   // key＝某一項，或 '*' 把可以領的一次領完；已領過的不會再發
  var b = bmOf_(o), L = bmDone_(o).filter(function (k) { return !b.p[k] && (key === '*' || key === k); }), sum = { coin: 0, dia: 0, bfruit: 0 };
  L.forEach(function (k) { Object.keys(BM_PAY[k]).forEach(function (g) { sum[g] += BM_PAY[k][g]; }); b.p[k] = Date.now(); });
  if (!L.length) return null;
  out.add = num_(out.add) + sum.coin;
  if (sum.dia) { r[C.dia] = num_(r[C.dia]) + sum.dia; r[C.tdia] = num_(r[C.tdia]) + sum.dia; }
  if (sum.bfruit) { var bt = btOf_(o); bt.fr = num_(bt.fr) + sum.bfruit; }
  return { ks: L, got: ['coin', 'dia', 'bfruit'].filter(function (g) { return sum[g]; }).map(function (g) { return { k: g, n: sum[g] }; }) };
}
function bmNotice_(r) {   // 每位船長只處理一次：上線前就已經滿級的，寄一封通知告訴他可以領；之後新滿級的由網頁直接提示
  var o = isleOf_(r), b = bmOf_(o); if (b.n) return;
  var L = bmDone_(o).filter(function (k) { return !b.p[k]; }), it = L.filter(function (k) { return k !== 'all'; });
  b.n = Date.now();
  if (it.length) {
    var s = { coin: 0, dia: 0, bfruit: 0 }; L.forEach(function (k) { Object.keys(BM_PAY[k]).forEach(function (g) { s[g] += BM_PAY[k][g]; }); });
    sheet_('悄悄話', N_HEAD).appendRow([new Date(), 'BUILD', '🏗️ 建造滿級', r[C.fid], r[C.nick], '🏗️ 恭喜船長！你的小島有 ' + it.length + ' 項建造已經滿級：' + it.map(bmName_).join('、') + '。' + (L.length > it.length ? '14 項全部滿級，還能得到「👑 建造大師」稱號！' : '') + '蘋果爸補送你滿級獎勵 🪙' + s.coin + (s.dia ? ' 💎' + s.dia : '') + (s.bfruit ? ' 🍑' + s.bfruit : '') + '，請到 🏝️ 我的小島按「🎁 領獎」。']);
    r[C.unread] = num_(r[C.unread]) + 1;
  }
  r[C.isle] = JSON.stringify(o);
}
/* v84 神獸分靈守護島：論壇教學島各有 1 個守護位子。答對該島題庫的試煉（8 題、6 題以上）就能放上神獸分靈，守護 3 小時。
   題庫 QBANK 放在 Apps Script 另一個私人檔案（qbank.gs，不進公開 repo），網頁拿不到答案；守護狀態存在 ScriptProperties「guards」。 */
var RUSH_DIA = 1, RETRY_DIA = 2, SAND_DIA = 3;   // v85 鑽石用途
var RUSH_MAX = 50, RUSH_BIG_MIN = 3;   // v109 立即完成：剩下的前 4 小時每 15 分 💎1、超過 4 小時的部分每 1 小時 💎1（不足算 1），最多 50；擴地、神殿最少 3
function rushCost_(k, left) { var h4 = 4 * 3600000, c = left <= h4 ? Math.ceil(left / 900000) : 16 + Math.ceil((left - h4) / 3600000); c = Math.min(RUSH_MAX, Math.max(1, c)); return (k === 'land' || k === 'temple') ? Math.max(RUSH_BIG_MIN, c) : c; }
/* v87 擴地、神殿升級前，小屋要到這塊地的上限、噴水池和瞭望塔也要到上限 */
function bigReady_(o) { return o.h >= HOUSE_CAP[o.xl] && num_(o.dl.fountain) >= DECO_CAP[o.xl] && num_(o.dl.tower) >= DECO_CAP[o.xl]; }
var CW_COIN = 5, CW_DIA = 2;   // v187 加碼：沒帶神獸 🪙2→5、帶神獸 💎1→2
//   // v113 指令百科島沒帶神獸通過送的金幣；v122 改 2 枚，帶神獸通過送 💎1（放不放得上守護都送）
var CW_N = 20, CW_PASS = 15, CW_TTL = 10 * 60000, CW_GRACE = 30000;   // v122 指令百科島：20 題（簡單 7、中等 7、困難 6）、10 分鐘、答對 15 題通過；交卷寬限 30 秒（網路延遲）
/* v122 本週榜名次獎勵（每週一結算上一週；最佳成績要通過才發） */
var CW_PRIZE = [{ dia: 5, coin: 30, bfruit: 3 }, { dia: 3, coin: 20, bfruit: 2 }, { dia: 2, coin: 15, bfruit: 1 }], CW_PRIZE_REST = { coin: 10, wood: 20, stone: 20, iron: 20 };
var GUARD_MS = 3 * 3600000, GUARD_DROP_MS = 30 * 60000, GUARD_DROPS = 6, GUARD_CD = 3600000, GUARD_PASS = 8, GT_DAY = 1, GUARD_READ_MAX = 20, GQ_N = 10, GQ_TTL = 3 * 60000;   // v149 守護試煉 10 題、3 分鐘、答對 8 題通過
/* v137 取消分靈：每隻神獸每天只能守護 1 次；每天最多守護 4 座一般守護島＋1 座指令百科島。一般守護島獎勵減半（每 1 小時掉一次、共 3 次，寶箱加送減半） */
var GUARD_DAY_MAX = 4, GUARD_CW_DAY = 1;
function gdr_(is) { return is === 'cmdwiki' ? { ms: GUARD_DROP_MS, n: GUARD_DROPS, half: 0 } : { ms: 2 * GUARD_DROP_MS, n: Math.floor(GUARD_DROPS / 2), half: 1 }; }
function gDayErr_(u, G, code, bk, is, now) {
  if (Object.keys(G).some(function (k) { return G[k] && G[k].code === code && G[k].bk === bk && num_(G[k].e) > now; })) return 'gbusy';
  if (u.bd[bk]) return 'gbeastday';
  if (is === 'cmdwiki' ? num_(u.gc) >= GUARD_CW_DAY : num_(u.gn) >= GUARD_DAY_MAX) return 'gdaymax';
  return '';
}
var SAND_DAY = 3, SAND_ISLES = 2, SAND_LV = 5, SAND_GACHA_P = 0.03, SAND_TOWER_P = 0.15, SAND_CX = 3;
var SPLIT = [null, null, { lv: 5, pass: 7, cost: { bfruit: 5 } }, { lv: 10, aw: 1, pass: 8, cost: { bfruit: 10, dia: 3 } }];
var GUARD_DROP = [['coin', 30], ['res', 30], ['bfruit', 14], ['shard', 10], ['dia', 8], ['sand', 8]];
var NO_GUARD = { career: 1, announce: 1, courses: 1, memberb: 1, plugins: 1, sponsora: 1, videos: 2, realtime: 2, f44: 2, quiz: 2 };   // v152 1＝沒有守護（題目不是 AutoCAD 原生，或原生題太少）；v160 2＝站長取消守護，題目仍留在靈脈試煉
var BOARD_NAME = { beginner: '初階入門島', cad2d: '2D 討論島', quiz: '測驗練習島', cad3d: '3D 討論島', f44: '專案報告島', videos: '影片教學島', advanced: '進階討論島',
  courses: '光碟課程島', realtime: '即時動態島', announce: '最新公告島', career: '職場交流島', plugins: '外掛工具島', memberb: '專屬 B 資源島', sponsora: '贊助 A 資源島', cmdwiki: '指令百科島' };   // v88 第 15 座：指令百科島（沒有文章，只考 AutoCAD 原廠指令）
function qbank_() { return typeof QBANK !== 'undefined' && QBANK ? QBANK : {}; }
/* v196 隨機出題：依規則即時產生 AutoCAD 題目（指令縮寫、用途、座標、比例、陣列…），數字每次不同。
   題目用「種子」表示（b:'gen', i:種子），同一個種子永遠產生同一題，所以後台只記種子就能批改；種子 % 3 ＝ 難度 - 1。
   隨機題不記入「做過的題目」紀錄（題庫題目省下來，不會被隨機題用掉） */
var GEN_TW = 0.1, GEN_GT = 0.3, GEN_GQZ = 0.4;
var GEN_CMD = [['LINE','L','畫直線'],['CIRCLE','C','畫圓'],['ARC','A','畫圓弧'],['PLINE','PL','畫聚合線'],['RECTANG','REC','畫矩形'],['POLYGON','POL','畫正多邊形'],['ELLIPSE','EL','畫橢圓'],['HATCH','H','填充線（剖面線）'],
  ['MOVE','M','移動物件'],['COPY','CO','複製物件'],['ROTATE','RO','旋轉物件'],['SCALE','SC','依比例縮放物件'],['MIRROR','MI','鏡射物件'],['OFFSET','O','偏移複製（畫平行線）'],['TRIM','TR','修剪物件'],['EXTEND','EX','把物件延伸到邊界'],
  ['FILLET','F','倒圓角'],['CHAMFER','CHA','倒角'],['ARRAY','AR','陣列複製'],['ERASE','E','刪除物件'],['EXPLODE','X','分解物件'],['STRETCH','S','拉伸物件'],['LENGTHEN','LEN','改變物件長度'],['BREAK','BR','打斷物件'],
  ['JOIN','J','接合物件'],['DIST','DI','量測兩點距離'],['AREA','AA','量測面積與周長'],['LAYER','LA','圖層管理'],['MATCHPROP','MA','複製物件特性'],['BLOCK','B','建立圖塊'],['INSERT','I','插入圖塊'],['WBLOCK','W','把圖塊寫成檔案'],
  ['MTEXT','T','多行文字'],['TEXT','DT','單行文字'],['DIMSTYLE','D','標註型式管理'],['DIMLINEAR','DLI','線性標註'],['DIMALIGNED','DAL','對齊標註'],['DIMRADIUS','DRA','半徑標註'],['DIMDIAMETER','DDI','直徑標註'],['DIMANGULAR','DAN','角度標註'],
  ['DIMCONTINUE','DCO','連續標註'],['DIMBASELINE','DBA','基線標註'],['DIVIDE','DIV','把物件等分（放點或圖塊）'],['XLINE','XL','畫建構線（兩端無限長）'],['SPLINE','SPL','畫雲形線'],['ZOOM','Z','縮放視圖'],['PAN','P','平移視圖'],['REGEN','RE','重生圖面'],
  ['LTSCALE','LTS','設定整體線型比例'],['UNITS','UN','設定圖面單位'],['EXTRUDE','EXT','把 2D 輪廓擠出成 3D 實體'],['REVOLVE','REV','把 2D 輪廓旋轉成 3D 實體'],['UNION','UNI','實體聯集'],['SUBTRACT','SU','實體差集'],['INTERSECT','IN','實體交集'],
  ['ALIGN','AL','用點對點方式對齊物件'],['LIST','LI','列出物件資料'],['GROUP','G','建立群組'],['BOUNDARY','BO','由封閉區域建立邊界'],['REGION','REG','建立面域'],['PEDIT','PE','編輯聚合線'],['BEDIT','BE','開啟圖塊編輯器'],
  ['ATTDEF','ATT','定義圖塊屬性'],['MLEADER','MLD','多重引線'],['DONUT','DO','畫圓環'],['POINT','PO','畫點'],['PROPERTIES','PR','開啟性質選項板']];
function genRng_(seed) { var s = (seed ^ 0x9e3779b9) >>> 0; return function () { s = (s + 0x6d2b79f5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function genSeed_(d) { return (1 + Math.floor(Math.random() * 3e8)) * 3 + (Math.max(1, Math.min(3, d)) - 1); }
function genN_(x) { x = Math.round(x * 1000) / 1000; return String(x); }
function genQ_(seed) {
  seed = Math.floor(Number(seed)); if (!(seed > 2)) return null;
  var R = genRng_(seed), d = seed % 3 + 1, ri = function (a, b) { return a + Math.floor(R() * (b - a + 1)); }, pick = function (a) { return a[Math.floor(R() * a.length)]; };
  var pt = function (x, y) { return '(' + genN_(x) + ', ' + genN_(y) + ')'; };
  function mk(q, ok, wrong, w, more) {   // 正確答案放第 1 個（a:0），錯的去掉重複、不夠就用 more() 補
    var o = [String(ok)], seen = {}; seen[o[0]] = 1;
    var num = parseFloat(o[0]), suf = o[0].replace(/^-?[\d.]+/, ''), alt = [];   // 錯的答案不能有很長的小數（一看就知道不是答案）
    if (isFinite(num) && /^-?[\d.]+/.test(o[0])) for (var z = 0; z < 8; z++) alt.push(genN_(num * pick([2, 0.5, 1.5, 3, 4, 0.25, 10, 0.1]) + (R() < 0.3 ? ri(1, 5) : 0)) + suf);
    wrong.concat(more ? [more(), more(), more(), more(), more(), more()] : [], alt).forEach(function (x) { x = String(x); if (o.length < 4 && !seen[x] && !/\.\d{3}/.test(x)) { seen[x] = 1; o.push(x); } });
    return o.length === 4 ? { q: q, o: o, a: 0, d: d, w: w, n: 1, g: 1 } : null;
  }
  function cmds(k) { var a = GEN_CMD.slice(), out = []; while (out.length < k) out.push(a.splice(Math.floor(R() * a.length), 1)[0]); return out; }
  var T = [], c, x, y, a, b, n, L, s;
  if (d === 1) T = [
    function () { c = cmds(4); return mk('AutoCAD 指令縮寫「' + c[0][1] + '」代表哪個指令？', c[0][0], [c[1][0], c[2][0], c[3][0]], '在指令列輸入 ' + c[0][1] + ' 就是 ' + c[0][0] + '（' + c[0][2] + '）。'); },
    function () { c = cmds(4); return mk(c[0][0] + '（' + c[0][1] + '）指令的用途是？', c[0][2], [c[1][2], c[2][2], c[3][2]], c[0][0] + '：' + c[0][2] + '。'); },
    function () { a = ri(3, 120); if (R() < 0.5) return mk('用 CIRCLE 畫半徑 ' + a + ' 的圓，這個圓的直徑是多少？', a * 2, [a, genN_(a / 2), a * 3], '直徑 = 半徑 × 2 = ' + (a * 2) + '。'); return mk('CIRCLE 選「直徑(D)」輸入 ' + (a * 2) + '，這個圓的半徑是多少？', a, [a * 2, a * 4, genN_(a / 2)], '半徑 = 直徑 ÷ 2 = ' + a + '。'); },
    function () { a = ri(2, 9); b = ri(2, 9); return mk('ARRAY 矩形陣列設定 ' + a + ' 列 × ' + b + ' 行，總共會有幾個物件（含原物件）？', a * b, [a + b, a * b - 1, (a + 1) * (b + 1)], '矩形陣列物件數 = 列數 × 行數 = ' + (a * b) + '。', function () { return a * b + ri(1, 9); }); },
    function () { L = ri(2, 40) * 5; s = pick([2, 3, 4, 5, 0.5, 1.5, 2.5, 0.25]); return mk('長度 ' + L + ' 的直線用 SCALE 縮放，比例係數輸入 ' + s + '，縮放後長度是？', genN_(L * s), [genN_(L + s), genN_(L / s), genN_(L * s * s)], '比例係數直接乘上長度：' + L + ' × ' + s + ' = ' + genN_(L * s) + '。'); }
  ];
  else if (d === 2) T = [
    function () { c = cmds(4); return mk('想要「' + c[0][2] + '」，要用哪個指令？', c[0][0] + '（' + c[0][1] + '）', [c[1][0] + '（' + c[1][1] + '）', c[2][0] + '（' + c[2][1] + '）', c[3][0] + '（' + c[3][1] + '）'], c[0][2] + '用 ' + c[0][0] + '，縮寫 ' + c[0][1] + '。'); },
    function () { x = ri(-5, 20) * 10; y = ri(-5, 20) * 10; a = ri(-9, 9) * 10 || 30; b = ri(-9, 9) * 10 || -20; return mk('上一點在 ' + pt(x, y) + '，下一點輸入 @' + a + ',' + b + '，新的點座標是？', pt(x + a, y + b), [pt(a, b), pt(x - a, y - b), pt(x + b, y + a)], '@ 是相對座標：X ' + x + ' + ' + a + '、Y ' + y + ' + ' + b + '。', function () { return pt(x + a + ri(-3, 3) * 10, y + b + ri(1, 3) * 10); }); },
    function () { x = ri(0, 20) * 10; y = ri(0, 20) * 10; L = pick([10, 20, 25, 30, 40, 50, 60, 100]); var an = pick([0, 90, 180, 270]), dx = { 0: 1, 90: 0, 180: -1, 270: 0 }, dy = { 0: 0, 90: 1, 180: 0, 270: -1 };
      var w = [0, 90, 180, 270].filter(function (z) { return z !== an; }).map(function (z) { return pt(x + L * dx[z], y + L * dy[z]); });
      return mk('上一點在 ' + pt(x, y) + '，輸入 @' + L + '<' + an + '（AutoCAD 預設 0° 朝右、逆時針為正），新的點座標是？', pt(x + L * dx[an], y + L * dy[an]), w, an + '° 方向：' + (an === 0 ? '往右' : an === 90 ? '往上' : an === 180 ? '往左' : '往下') + ' ' + L + '。'); },
    function () { a = ri(2, 12) * 10; b = ri(2, 12) * 10; return mk('RECTANG 從 (0,0) 畫到 @' + a + ',' + b + '，用 AREA 量到的面積是？', a * b, [2 * (a + b), a * b / 2, a + b], '矩形面積 = ' + a + ' × ' + b + ' = ' + (a * b) + '；周長才是 ' + 2 * (a + b) + '。'); },
    function () { if (R() < 0.5) { var F = pick([90, 120, 180, 270]), m = pick([2, 3, 5, 6, 9, 10, 15].filter(function (z) { return F % z === 0; })); n = m + 1; return mk('環形陣列放 ' + n + ' 個物件、填滿角度 ' + F + '°（頭尾都有物件），相鄰兩個物件夾幾度？', genN_(F / m), [genN_(F / n), genN_(360 / n), genN_(F / m * 2)], '填滿角度不是 360° 時，頭尾都有物件：' + n + ' 個物件中間有 ' + m + ' 個間隔，' + F + ' ÷ ' + m + ' = ' + genN_(F / m) + '°。', function () { return genN_(F / m + ri(1, 9)); }); }
      n = pick([3, 4, 5, 6, 8, 9, 10, 12, 15, 18, 20, 24, 30, 36, 40, 45, 60, 72]); return mk('環形陣列放 ' + n + ' 個物件、填滿 360°，相鄰兩個物件夾幾度？', genN_(360 / n), [genN_(720 / n), genN_(180 / n), genN_(360 / n + 10)], '360 ÷ ' + n + ' = ' + genN_(360 / n) + '°。'); },
    function () { n = ri(3, 30); L = n * pick([5, 10, 20, 25, 50]); return mk('長度 ' + L + ' 的直線用 DIVIDE 分成 ' + n + ' 等分，會放幾個點？', n - 1, [n, n + 1, 2 * n], '等分 ' + n + ' 段，中間的分段點有 ' + n + ' - 1 = ' + (n - 1) + ' 個（兩端不放）。', function () { return n + ri(2, 6); }); },
    function () { var N = pick([10, 20, 25, 30, 50, 100, 150, 200, 250, 300, 500, 1000]); a = ri(1, 40) * 5; return mk('圖面比例 1:' + N + '（圖面單位 mm），圖上量到 ' + a + ' mm，實際長度是幾公尺？', genN_(a * N / 1000) + ' m', [genN_(a * N / 100) + ' m', genN_(a * N / 10000) + ' m', genN_(a / N) + ' m'], a + ' × ' + N + ' = ' + (a * N) + ' mm = ' + genN_(a * N / 1000) + ' m。'); }
  ];
  else T = [
    function () { x = ri(0, 10) * 10; y = ri(0, 10) * 10; a = ri(1, 8) * 10; b = ri(1, 8) * 10; L = ri(1, 6) * 10; return mk('從 ' + pt(x, y) + ' 開始，先輸入 @' + a + ',' + b + '，再輸入 @' + L + '<180，最後一點的座標是？', pt(x + a - L, y + b), [pt(x + a + L, y + b), pt(x + a, y + b - L), pt(a - L, b)], '先到 ' + pt(x + a, y + b) + '，180° 是往左 ' + L + '。', function () { return pt(x + a - L, y + b + ri(1, 4) * 10); }); },
    function () { a = ri(2, 8) * 10; b = ri(2, 8) * 10; s = ri(1, 4) * 5; return mk(a + ' × ' + b + ' 的矩形聚合線，用 OFFSET 往外偏移 ' + s + '（OFFSETGAPTYPE 預設 0，角落保持直角），新矩形的面積是？', (a + 2 * s) * (b + 2 * s), [(a + s) * (b + s), a * b + 4 * s, (a + 2 * s) * b], '往外偏移每邊各多 ' + s + '：(' + a + '+' + 2 * s + ') × (' + b + '+' + 2 * s + ')。'); },
    function () { a = ri(4, 60) * 5; s = pick([2, 3, 4, 0.5, 1.5, 2.5]); return mk('面積 ' + a + ' 的封閉物件用 SCALE 縮放，比例係數 ' + s + '，縮放後面積是？', genN_(a * s * s), [genN_(a * s), genN_(a * s * 2), genN_(a + s * s)], '長度乘 ' + s + '，面積要乘 ' + s + '² = ' + genN_(s * s) + '。'); },
    function () { a = ri(2, 30) * 10; b = genN_(a * pick([0.25, 0.5, 1.5, 2, 2.5, 3, 4, 5, 0.75, 1.25])) * 1; return mk('SCALE 用「參考(R)」：參考長度輸入 ' + a + '，新長度輸入 ' + b + '，實際的比例係數是？', genN_(b / a), [genN_(a / b), genN_(b - a), genN_(b / a * 2)], '比例係數 = 新長度 ÷ 參考長度 = ' + b + ' ÷ ' + a + '。'); },
    function () { var N = pick([10, 20, 25, 30, 50, 75, 100, 150, 200, 250, 300, 500, 1000]); if (R() < 0.5) return mk('圖面單位是 mm（圖紙也是 mm），配置視埠要以 1:' + N + ' 顯示，ZOOM 比例要輸入？', '1/' + N + 'XP', [N + 'XP', '1/' + (N * 10) + 'XP', '1/' + N], 'XP 是相對圖紙空間的比例；mm 圖、1:' + N + ' 就輸入 1/' + N + 'XP。');
      N = pick([10, 20, 25, 50, 100, 200, 250, 500, 1000]);   // 1000 ÷ N 要整除，答案才好看
      return mk('模型用公尺（m）畫、圖紙用 mm，配置視埠要以 1:' + N + ' 顯示，ZOOM 比例要輸入？', genN_(1000 / N) + 'XP', ['1/' + N + 'XP', genN_(100 / N) + 'XP', genN_(N / 1000) + 'XP'], '模型 1 m = 1000 mm，1:' + N + ' 時在圖紙上是 1000 ÷ ' + N + ' = ' + genN_(1000 / N) + ' mm，所以輸入 ' + genN_(1000 / N) + 'XP。', function () { return genN_(10000 / N) + 'XP'; }); },
    function () { var k = ri(1, 12), P = pick([[3, 4, 5], [6, 8, 10], [5, 12, 13], [8, 15, 17]]); a = P[0] * k; b = P[1] * k; x = ri(0, 10) * 10; y = ri(0, 10) * 10; return mk('從 ' + pt(x, y) + ' 輸入 @' + a + ',' + b + ' 畫一條線，用 DIST 量這條線長是多少？', P[2] * k, [a + b, Math.abs(b - a) || b * 2, P[2] * k + k], '長度 = √(' + a + '² + ' + b + '²) = ' + P[2] * k + '。'); }
  ];
  for (var t = 0; t < 5; t++) { var ti = Math.floor(R() * T.length), r = T[ti](); if (r) { r.c = d < 3 && (d === 1 ? ti <= 1 : ti === 0) ? 1 : 0; return r; } }   // v198 c:1＝指令題（縮寫／用途），其他是計算題
  return null;
}
function qAt_(b, i) { return b === 'gen' ? genQ_(i) : (qbank_()[b] || [])[i]; }
/* 把挑好的題目，依比例換成隨機題（同樣難度） */
/* v198 站長：座標、數學計算、XP 比例題拿掉，新出的隨機題只用指令題（困難沒有指令題，就不換） */
function genCmdSeed_(d) { if (d >= 3) return 0; for (var t = 0; t < 80; t++) { var sd = genSeed_(d), g = genQ_(sd); if (g && g.c) return sd; } return 0; }
function genMix_(list, p) { return list.map(function (x) { if (Math.random() >= p) return x; var d = Math.max(1, Math.min(3, num_(x.q.d) || 2)), sd = genCmdSeed_(d), g = sd ? genQ_(sd) : null; return g ? { b: 'gen', i: sd, q: g } : x; }); }
function gnm_(list) { var m = {}; (list || []).forEach(function (g) { if (g && g.is && BOARD_NAME[g.is]) m[g.is] = BOARD_NAME[g.is]; }); return m; }   // v148 禮物包／紀錄要顯示的島名
/* v157 守護獎勵紀錄：從「小島紀錄」最後面往前找這位船長最近 30 次，找到就停；結果記 5 小時，領獎時更新（版本用時間，避免讀到舊的） */
function glogKey_(code) { return 'glog:' + code + ':' + (cget_('glogv:' + code) || 0); }
function glog_(q) {
  var code = String(q.code || '').toUpperCase(), out = [];
  if (!code) return { ok: false, err: 'nocode' };
  var key = glogKey_(code), hit = cget_(key);
  if (!hit) {
    var sh = sheet_('小島紀錄', L_HEAD), end = sh.getLastRow();
    while (end > 1 && out.length < 30) {
      var st = Math.max(2, end - 2999), v = sh.getRange(st, 1, end - st + 1, 5).getValues();
      for (var i = v.length - 1; i >= 0 && out.length < 30; i--) {
        var x = v[i], tx = String(x[4] || ''); if (String(x[3]) !== '守護獎勵' || String(x[2]).toUpperCase() !== code) continue;
        var g = []; try { g = JSON.parse(tx); } catch (e) { (tx.match(/\{[^{}]*\}/g) || []).forEach(function (sx) { try { g.push(JSON.parse(sx)); } catch (e2) {} }); }
        out.push({ t: x[0] instanceof Date ? x[0].getTime() : (new Date(x[0]).getTime() || 0), got: Array.isArray(g) ? g : [], cut: tx.length >= 300 && tx.charAt(tx.length - 1) !== ']' ? 1 : 0 });
      }
      end = st - 1;
    }
    hit = out; cput_(key, hit, 18000);
  }
  return { ok: true, glog: hit, gnm: gnm_([].concat.apply([], hit.map(function (x) { return x.got; }))) };
}
function glogAdd_(code, got) {
  var old = cget_(glogKey_(code)); cput_('glogv:' + code, Date.now(), 21600);
  if (old) cput_(glogKey_(code), [{ t: Date.now(), got: got, cut: 0 }].concat(old).slice(0, 30), 18000);
}
function guardsGet_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('guards') || '{}') || {}; } catch (e) { return {}; } }
function guardsPut_(g) { PropertiesService.getScriptProperties().setProperty('guards', JSON.stringify(g)); CacheService.getScriptCache().remove('guardsPub'); }
function guOf_(o) {
  var u = o.gu && typeof o.gu === 'object' ? o.gu : {}, td = day_();
  u.sp = u.sp && typeof u.sp === 'object' ? u.sp : {}; u.gh = Array.isArray(u.gh) ? u.gh : []; u.cd = u.cd && typeof u.cd === 'object' ? u.cd : {}; u.sand = num_(u.sand);
  if (u.d !== td) { u.d = td; u.t = {}; u.sd = 0; u.bd = {}; u.gn = 0; u.gc = 0; }
  u.bd = u.bd && typeof u.bd === 'object' ? u.bd : {};   // v137 今天守護過的神獸、一般守護島／指令百科島各守了幾座
  u.t = u.t && typeof u.t === 'object' ? u.t : {}; o.gu = u; return u;
}
function guardPub_(G, now) { var m = {}; Object.keys(G).forEach(function (is) { var g = G[is]; if (!g || num_(g.e) <= now) return; m[is] = { nick: g.nick, fid: g.fid, bk: g.bk, iv: g.iv, aw: g.aw ? 1 : 0, sh: g.sh ? 1 : 0, lv: g.lv, sc: g.sc, ms: g.ms, s: g.s, e: g.e, shd: num_(g.shd) > now ? g.shd : 0 }; }); return m; }
/* 守護結束（時間到或被換下）：紀錄搬到守護者自己的 gu.gh，等他回來領獎勵 */
function guardEnd_(G, is, rows, touched, endT) {
  var g = G[is]; delete G[is]; if (!g) return;
  var j = find_(rows, g.code); if (j < 0) return;
  var o = isleOf_(rows[j]), u = guOf_(o);
  u.gh.push({ is: is, code: g.code, s: g.s, e: endT, full: endT >= g.e ? 1 : 0, c: num_(g.c), rd: num_(g.rd), rp: num_(g.rp) });
  if (u.gh.length > 30) u.gh = u.gh.slice(-30);
  u.cd[is] = endT + GUARD_CD;
  rows[j][C.isle] = JSON.stringify(o); touched[j] = 1;
  if (endT >= g.e) { try { guardMail_(rows[j], '🛡️ 你在「' + (BOARD_NAME[is] || is) + '」的守護神獸守滿 3 小時回來了！帶回 ' + guardRecN_(u.gh[u.gh.length - 1]) + ' 份守護獎勵（含守護寶箱），點 🏝️ 我的小島天空中飄著的 🎁 守護禮物包領取。'); rows[j][C.unread] = num_(rows[j][C.unread]) + 1; } catch (e) {} }   // v134 守滿寄信通知
}
/* v134 一筆守護紀錄還沒領的份數（隨機獎勵＋讀文章金幣＋寶箱） */
function guardRecN_(rec) { if (!rec) return 0; var DR = gdr_(rec.is); return Math.max(0, Math.min(DR.n, Math.floor((num_(rec.e) - num_(rec.s)) / DR.ms)) - num_(rec.c)) + Math.max(0, Math.min(GUARD_READ_MAX, num_(rec.rd)) - num_(rec.rp)) + (rec.full && !rec.chest ? 1 : 0); }
/* v134 守護神獸寄的通知（系統信，不能編輯、收回） */
function guardMail_(toRow, text) { sheet_('悄悄話', N_HEAD).appendRow([new Date(), 'GUARD', '🛡️ 守護神獸', toRow[C.fid], toRow[C.nick], text]); }
function guardSweep_(G, rows, touched, now) { Object.keys(G).forEach(function (is) { if (G[is] && num_(G[is].e) <= now) guardEnd_(G, is, rows, touched, num_(G[is].e)); }); }
function guardDrop_(r, o, rr, is) {
  var m = is === 'cmdwiki' ? 2 : 1;   // v187 指令百科島（20 題）每次掉落加倍
  var tot = 0, x, k = GUARD_DROP[0][0]; GUARD_DROP.forEach(function (d) { tot += d[1]; }); x = rr() * tot;
  for (var i = 0; i < GUARD_DROP.length; i++) { if (x < GUARD_DROP[i][1]) { k = GUARD_DROP[i][0]; break; } x -= GUARD_DROP[i][1]; }
  if (k === 'coin') { var n = (3 + Math.floor(rr() * 6)) * m; r[C.bal] = num_(r[C.bal]) + n; r[C.earned] = num_(r[C.earned]) + n; return { k: 'coin', n: n }; }
  if (k === 'res') { var rk = ['wood', 'stone', 'iron'][Math.floor(rr() * 3)], rn = (10 + Math.floor(rr() * 11)) * m; r[BAG_COL[rk]] = num_(r[BAG_COL[rk]]) + rn; return { k: rk, n: rn }; }
  if (k === 'bfruit') { var fn = (1 + Math.floor(rr() * 2)) * m; btOf_(o).fr += fn; return { k: 'bfruit', n: fn }; }
  if (k === 'shard') { var sb = BEASTS[Math.floor(rr() * BEASTS.length)], spp = BT_PARTS[Math.floor(rr() * 3)], bt = btOf_(o); bt.sh[sb + '.' + spp] = num_(bt.sh[sb + '.' + spp]) + m; return { k: 'shard', n: m, b: sb, part: spp }; }
  if (k === 'dia') { var dn = m + Math.floor(rr() * 2); r[C.dia] = num_(r[C.dia]) + dn; return { k: 'dia', n: dn }; }
  guOf_(o).sand += m; return { k: 'sand', n: m };
}
/* 領一筆守護的獎勵（到 upto 為止該掉的隨機獎勵＋讀文章金幣＋守滿 3 小時的寶箱）；同一筆紀錄的每一次掉落是固定的（用種子算），不會重複拿 */
function guardPay_(r, o, rec, upto, got) {
  var DR = gdr_(rec.is), due = Math.min(DR.n, Math.floor((Math.min(upto, rec.e || upto) - rec.s) / DR.ms));
  for (var i = num_(rec.c); i < due; i++) got.push(guardDrop_(r, o, rng_(hash_('gd|' + rec.code + '|' + rec.is + '|' + rec.s + '|' + i)), rec.is));
  rec.c = Math.max(num_(rec.c), due);
  var rc = Math.min(GUARD_READ_MAX, num_(rec.rd)) - num_(rec.rp);
  if (rc > 0) { r[C.bal] = num_(r[C.bal]) + rc; r[C.earned] = num_(r[C.earned]) + rc; rec.rp = num_(rec.rp) + rc; got.push({ k: 'read', n: rc }); }
  if (rec.full && !rec.chest) {
    var cw = rec.is === 'cmdwiki', cd = cw ? 2 : 1;   // v187 指令百科島寶箱 💎2、加送再加大
    rec.chest = 1; r[C.dia] = num_(r[C.dia]) + cd; got.push({ k: 'chest', n: cd });
    var cr = rng_(hash_('gc|' + rec.code + '|' + rec.is + '|' + rec.s)), big = Math.floor(cr() * 4);
    var cc = DR.half ? 10 : 40, cr3 = DR.half ? 15 : 60, cf = DR.half ? 3 : 10, cs = cw ? 2 : 1;   // v137 一般守護島寶箱加送減半（💎1 不變）
    if (big === 0) { r[C.bal] = num_(r[C.bal]) + cc; r[C.earned] = num_(r[C.earned]) + cc; got.push({ k: 'coin', n: cc }); }
    else if (big === 1) { ['wood', 'stone', 'iron'].forEach(function (k) { r[BAG_COL[k]] = num_(r[BAG_COL[k]]) + cr3; }); got.push({ k: 'res3', n: cr3 }); }
    else if (big === 2) { btOf_(o).fr += cf; got.push({ k: 'bfruit', n: cf }); }
    else { guOf_(o).sand += cs; got.push({ k: 'sand', n: cs }); }
  }
}
/* v229 獎勵改成守護結束（守滿 3 小時或被換下）才一次領：守護中的不算份數、不能先領；總獎勵不變 */
function guardPend_(o, G, code, now) {
  var u = guOf_(o), n = 0;
  function cnt(rec, upto) { var DR = gdr_(rec.is); n += Math.max(0, Math.min(DR.n, Math.floor((Math.min(upto, rec.e) - rec.s) / DR.ms)) - num_(rec.c)) + Math.max(0, Math.min(GUARD_READ_MAX, num_(rec.rd)) - num_(rec.rp)) + (rec.full && !rec.chest ? 1 : 0); }
  u.gh.forEach(function (h) { cnt(h, h.e); });
  Object.keys(G).forEach(function (is) { var g = G[is]; if (g && g.code === code && num_(g.e) <= now) cnt({ is: is, s: g.s, e: g.e, c: g.c, rd: g.rd, rp: g.rp, full: 1 }, g.e); });
  return n;
}
/* v162 現在領的話會拿到什麼（獎勵用種子算，早就固定）：在複本上算一遍，不改資料、不發獎。前台點禮物包可以馬上打開 */
function guardPrev_(r, o, G, code, now) {
  var r2 = r.slice(), o2 = JSON.parse(JSON.stringify(o)), got = [], list = guOf_(o2).gh.slice();
  Object.keys(G).forEach(function (is) { var g = G[is]; if (!g || g.code !== code || num_(g.e) > now) return; list.push({ is: is, s: g.s, e: g.e, c: g.c, rd: g.rd, rp: g.rp, full: 1 }); });
  list.forEach(function (h) { var st = got.length; h.code = h.code || code; guardPay_(r2, o2, h, h.e, got); for (; st < got.length; st++) got[st].is = h.is; });
  return got;
}
/* v132 同一位船長題目不重複：每個題庫記「這一輪做過哪些題」（o.qs[題庫].s）和「答錯過哪些題」（.w），用 16 進位位元字串存在小島資料裡。
   指令百科島考試、守護／靈脈試煉、採集加碼小考共用同一份紀錄；一輪做完才重新開始，新一輪答錯過的題目先出 */
function qsB_(o, b) { if (!o.qs || typeof o.qs !== 'object') o.qs = {}; var e = o.qs[b]; if (!e || typeof e !== 'object') e = o.qs[b] = { s: '', w: '', c: 0 }; return e; }
function bGet_(h, i) { var c = parseInt(String(h || '').charAt(i >> 2) || '0', 16) || 0; return (c >> (i & 3)) & 1; }
function bSet_(h, i, v) { h = String(h || ''); var k = i >> 2; while (h.length <= k) h += '0'; var c = parseInt(h.charAt(k), 16) || 0; c = v ? (c | (1 << (i & 3))) : (c & ~(1 << (i & 3))); return h.substr(0, k) + c.toString(16) + h.substr(k + 1); }
function qsTier_(o, pool, need) {
  var un = 0; pool.forEach(function (p) { var e = qsB_(o, p.b); p.r = bGet_(e.s, p.i) ? 2 : bGet_(e.w, p.i) ? -1 : 0; if (p.r <= 0) un++; });
  if (un >= need) return 0;
  var bs = {}; pool.forEach(function (p) { var e = qsB_(o, p.b); if (p.r > 0) { e.s = bSet_(e.s, p.i, 0); p.r = bGet_(e.w, p.i) ? 1 : 2; } bs[p.b] = e; });
  Object.keys(bs).forEach(function (b) { bs[b].c = num_(bs[b].c) + 1; });   // 第幾輪
  return 1;
}
function qsMark_(o, picked) { picked.forEach(function (p) { if (p.b === 'gen') return; var e = qsB_(o, p.b); e.s = bSet_(e.s, p.i, 1); }); }
function qsWrong_(o, b, i, bad) { if (b === 'gen') return; var e = qsB_(o, b); e.w = bSet_(e.w, i, bad ? 1 : 0); }
function gqPick_(pool, nE, nM, nH) {
  var by = { 1: [], 2: [], 3: [] }, out = [];
  pool.forEach(function (p) { var d = Math.max(1, Math.min(3, num_(p.q.d) || 2)); by[d].push(p); });
  function take(arr, n, t) { for (var i = 0; i < n; i++) { var lo = 9, c = []; arr.forEach(function (p) { var r = p.r || 0; if (r <= t && r < lo) lo = r; }); if (lo > t) break; arr.forEach(function (p, j) { if ((p.r || 0) === lo) c.push(j); }); out.push(arr.splice(c[Math.floor(Math.random() * c.length)], 1)[0]); } }   // 層級小的先挑（-1＝還沒做過的答錯題）
  take(by[1], nE, 0); take(by[2], nM, 0); take(by[3], nH, 0);
  var rest = by[1].concat(by[2], by[3]), m = Math.max(GQ_N, nE + nM + nH);   // v122 指令百科島 20 題
  for (var t = 0; t <= 2; t++) take(rest, m - out.length, t);   // v132 先出這一輪還沒做過的，不夠才用新一輪（答錯過的優先）
  for (var i = out.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = out[i]; out[i] = out[j]; out[j] = t; }
  return out;
}
function beastKinds_(o) { var m = {}; (o.pets || []).forEach(function (p) { if (isBeast_(p.k)) m[p.k] = 1; }); var col = o.bcol && typeof o.bcol === 'object' ? o.bcol : {}; Object.keys(col).forEach(function (k) { if (ANIMALS[k] && Array.isArray(col[k]) && col[k].length) m[k] = 1; }); return Object.keys(m).length; }
/* v237 v114 的親密度傳承（INHERIT_RATE）已取消 */
/* v114 摸寵物送的禮物：一般寵物 3～6 個物資（10% 改送 2 枚金幣）、神獸 6～12 個（15% 改送 3 枚）；親密度每 10 點多 1 個（最多 +5）；10% 大豐收 ×3；另外一般 3% 送 🍑、神獸 5% 送 💎 */
var PAT_GIFT = { pet: { lo: 3, hi: 6, cp: 0.10, cn: 2, xp: 0.03 }, beast: { lo: 6, hi: 12, cp: 0.15, cn: 3, xp: 0.05 } }, PAT_BIG_P = 0.10, PAT_BIG_X = 3;
/* v303 每隻寵物、神獸每天指定一種食物：餵對了吃飽、加親密度；餵別的只加飽足度。全部餵對當天再送金幣 */
var WISH_AFF = { raw: 2, dish: 3 }, WISH_COIN = 5, WISH_DISH_MAX = 5;   // WISH_DISH_MAX＝一天最多幾隻指定料理，免得煮不完
/* 替 map 裡還沒有指定的寵物挑食物：只挑船長現在做得出來的，先挑今天還沒有人要的，也不和 avoid（前一天）一樣 */
function wishFill_(o, day, map, avoid) {
  var need = o.pets.filter(function (p) { return p && p.id && !map[p.id]; });
  if (!need.length) return map;
  var farm = o.fields >= 1, kl = num_((o.fac.kitchen || {}).lv), fl = num_((o.fac.fish || {}).lv), fcap = Math.floor(FISH_DAY[Math.min(fl, 5)] * 0.7);
  var can = { fruit: 1 }, cnt = {}, nd = 0, fish = 0;
  if (farm) Object.keys(VEG).forEach(function (k) { if (o.xl >= num_(VEG[k].xl)) can[k] = 1; });
  if (fl) can.fish = 1;
  var raw = Object.keys(can), dish = Object.keys(DISH).filter(function (k) { return kl >= DISH[k].lv && o.xl >= (DISH[k].xl || 3) && Object.keys(DISH[k].need).every(function (n) { return n === 'bfruit' || can[n]; }); });
  function fishOf(f) { return f === 'fish' ? 1 : /^d_/.test(f) ? num_(DISH[f.slice(2)].need.fish) : 0; }
  function add(f) { cnt[f] = num_(cnt[f]) + 1; fish += fishOf(f); if (/^d_/.test(f)) nd++; }
  Object.keys(map).forEach(function (id) { add(map[id]); });
  need.sort(function (a, b) { return hash_('wo|' + day + '|' + a.id) - hash_('wo|' + day + '|' + b.id); });
  need.forEach(function (p) {
    var rnd = rng_(hash_('wish|' + day + '|' + p.id)), lv = petLv_(p), bst = isBeast_(p.k), roll = rnd(), last = avoid && avoid[p.id], ds = [];
    if (nd < WISH_DISH_MAX && (lv >= 5 ? roll < 0.7 : lv >= 3 && roll < 0.4)) ds = dish.filter(function (k) {
      if (DISH[k].beast && (!bst || cnt['d_' + k]) || num_(cnt['d_' + k]) >= 2) return false;   // 同一道料理一天最多兩隻要
      return (lv >= 5 || !DISH[k].xl) && 'd_' + k !== last && fish + num_(DISH[k].need.fish) <= fcap;
    }).map(function (k) { return 'd_' + k; });
    var c = ds.length ? ds : raw.filter(function (k) { return k !== last && (k !== 'fish' || fish + 1 <= fcap); });
    if (!c.length) c = ['fruit'];
    var lo = Math.min.apply(null, c.map(function (k) { return num_(cnt[k]); }));
    c = c.filter(function (k) { return num_(cnt[k]) === lo; });
    var f = c[Math.floor(rnd() * c.length)]; map[p.id] = f; add(f);
  });
  return map;
}
/* o.wish＝{ d 今天, m 今天指定的, nx 明天要的, ok 今天餵對的, all 全餵對的金幣領過了 }；明天的先排好，船長才來得及種 */
function wishOf_(o) {
  var td = day_(), w = o.wish && typeof o.wish === 'object' ? o.wish : {}, ids = {};
  if (w.d !== td) w = { d: td, m: w.d === day_(-1) && w.nx ? w.nx : {}, nx: {}, ok: {}, all: 0 };
  o.pets.forEach(function (p) { ids[p.id] = 1; });
  ['m', 'nx', 'ok'].forEach(function (k) { w[k] = w[k] && typeof w[k] === 'object' ? w[k] : {}; Object.keys(w[k]).forEach(function (id) { if (!ids[id]) delete w[k][id]; }); });
  wishFill_(o, td, w.m, null); wishFill_(o, day_(1), w.nx, w.m);
  o.wish = w;
  return w;
}
function decoMs_(kind, tgt) { return kind === 'tree' ? DECO_MS.tree : Math.round(DECO_MS[kind] * LV_MULT[tgt - 1]); }
function treeStage_(t, now) { var age = now - num_(t.p); return age < TREE_GROW[0] ? 0 : age < TREE_GROW[1] ? 1 : 2; }
function treeFrom_(t) { return Math.max(num_(t.lp), num_(t.p) + TREE_GROW[1]); }
function treeRipe_(t, now) { return treeStage_(t, now) < 2 ? 0 : Math.min(TREE_CAP, Math.max(0, Math.floor((now - treeFrom_(t)) / TREE_EVERY))); }
/* 距離下一個變化（長大一階或下一顆水果）還要多久；已經滿了就回 0 */
function treeNext_(t, now) {
  var st = treeStage_(t, now);
  if (st < 2) return num_(t.p) + TREE_GROW[st] - now;
  var ripe = treeRipe_(t, now);
  return ripe >= TREE_CAP ? 0 : treeFrom_(t) + (ripe + 1) * TREE_EVERY - now;
}
var VEG = {
  carrot: { name: '胡蘿蔔', seed: 1, hours: 0.5, n: 4, food: 20 },
  cabbage: { name: '高麗菜', seed: 2, hours: 1, n: 6, food: 35 },
  pumpkin: { name: '南瓜', seed: 3, hours: 3, n: 4, food: 60 },
  tomato: { name: '番茄', seed: 2, hours: 0.75, n: 5, food: 25, xl: 2 },   // v303 xl＝小島幾級才能種
  corn: { name: '玉米', seed: 2, hours: 1.5, n: 6, food: 40, xl: 2 }
};
var FRUIT_FOOD = 10, HUNGER_PER_DAY = 25, PUMPKIN_RATE = 5, WATER_PCT = 0.25;   // v323 澆水少等該作物 25% 的時間（原本固定 1 小時）
var ANIMALS = {
  hamster: { name: '倉鼠', cost: 10 }, rabbit: { name: '兔兔', cost: 15 }, turtle: { name: '烏龜', cost: 15 },
  dog: { name: '狗狗', cost: 20 }, cat: { name: '貓貓', cost: 20 }, parrot: { name: '鸚鵡', cost: 25 },
  fox: { name: '狐狸', cost: 40 }, panda: { name: '熊貓', cost: 60 },
  // 神獸：只能從扭蛋島抽到；不佔小屋的寵物名額
  dragon: { name: '水靈龍', cost: 0, beast: 'water' }, phoenix: { name: '火鳳凰', cost: 0, beast: 'fire' }, qilin: { name: '木麒麟', cost: 0, beast: 'wood' },
  tiger: { name: '金白虎', cost: 0, beast: 'metal' }, tortoise: { name: '土靈龜', cost: 0, beast: 'earth' }
};
function isBeast_(k) { return !!(ANIMALS[k] && ANIMALS[k].beast); }
function petCount_(o) { return o.pets.filter(function (p) { return !isBeast_(p.k); }).length; } // 佔名額的寵物（不含神獸）
/* 扭蛋島：每抽 5 枚金幣、每天 3 次；[種類, 數量, 機率權重, 扭蛋顏色] */
var GACHA_COST = 5, GACHA_DAY = 3;
var PLAY_RESET = '20261123a';   // v63：改這個字串，所有人的「今天扭蛋次數、拉霸局數」各重置一次（因應神獸試煉島上線）
var GACHA = [['fruit', 10, 11, 'w'], ['wood', 20, 15, 'g'], ['stone', 20, 15, 'g'], ['iron', 20, 15, 'g'], ['coin', 15, 10, 'b'], ['dia', 1, 10, 'p'], ['dia', 3, 3, 'y'], ['beast', 1, 6, 'r'], ['shard', 1, 10, 'p'], ['bfruit', 2, 5, 'g']];   // v62：水果 26→11，新增神獸碎片 10%、神獸果 ×2 5%   // 第三欄是機率（%），合計 100
var BEASTS = ['dragon', 'phoenix', 'qilin', 'tiger', 'tortoise'];
var BEAST_SELL = { wood: 66, stone: 66, iron: 66, dia: 6 };   // 重複的神獸到商店島換資源
var BEAST_SELL_IV = 2;   // v62：換資源依個體值加成，IV 每 1 點木、石、鐵各多 2
/* v62 神獸試煉島：碎片（5 隻神獸 × 頭身腳）、合成、個體值 IV（0～31）、神獸果（只有神獸能吃，親密度 +5） */
var BT_PARTS = ['head', 'body', 'foot'], BT_SHARD_DAY = 5, BT_FRUIT_DAY = 5, BT_FORGE = 40, BT_PITY = 20;
var BT_FRUIT_NEED = [0, 1, 1, 2, 3, 4, 5, 6, 8, 10];   // v296 餵一次要幾顆神獸果（第幾格＝目前等級 Lv1～9），等級越高越多；練到滿級共 80 顆
var BT_FRUIT_AFF = 5, BT_FEED_DAY = 2, BEAST_LV_MAX = 10, SLOT_FRUIT_P = 0.08, SLOT_FRUIT_DAY = 3, SLOT_SHARD_P = 0.10, SLOT_SHARD_DAY = 2, BT_GAP = 6 * 1000;   // v69：試煉兩場結算間隔 15→6 秒（8 題不可能 6 秒內答完）
/* v107 拉霸七種圖案的機率（%）：🥥🦜🏴‍☠️💰💎 各 12、🍑 神獸果 15、🧩 碎片 25；舊網頁（沒送 sv:2）照舊五種等機率 */
var SLOT_W = [12, 12, 12, 12, 12, 15, 25], SLOT_LUCK = 0.25, SLOT_RES_P = 0.5;   // v194 幸運補上機率；沒中獎時拿隨機資源的機率（中獎一定拿）
/* v237 拉霸先抽好：o.bets.nx＝接下來幾局的結果 {q 編號, r 三個圖案, x 資源, s 三個🧩的碎片}，固定順序、跨日保留，一定要從第一個開始用。
   網頁先拿到就能按了馬上停；帳一律在 slotPlay_ 裡算 */
function slotDraw_() {
  var roll = [slotSym_(), slotSym_(), slotSym_()];
  if (roll[0] !== roll[1] && roll[0] !== roll[2] && roll[1] !== roll[2] && Math.random() < SLOT_LUCK) roll[2] = roll[Math.floor(Math.random() * 2)];   // v194 沒中時 25% 第三格幸運補上（中獎率約 42%→56%）
  var u = roll.filter(function (x, i) { return roll.indexOf(x) === i; }).length, n = { q: Math.floor(Math.random() * 2176782336).toString(36), r: roll };
  if (u < 3 || Math.random() < SLOT_RES_P) n.x = [['wood', 'stone', 'iron'][Math.floor(Math.random() * 3)], u < 3 ? 3 + Math.floor(Math.random() * 6) : 2 + Math.floor(Math.random() * 4)];   // v194 隨機資源：中獎 3～8、沒中 50% 拿 2～5
  if (u === 1 && roll[0] === 6) n.s = [BEASTS[Math.floor(Math.random() * BEASTS.length)], partRoll_()];
  return n;
}
function slotFill_(bets) { bets.nx = Array.isArray(bets.nx) ? bets.nx : []; var left = Math.max(0, 10 - num_(bets.slot)); while (bets.nx.length < left) bets.nx.push(slotDraw_()); return left; }
/* 預抽的一局 → 給網頁看的結果（v58 兩個一樣 3 枚、三個一樣 10 枚；💎 兩個 3 顆、三個 10 顆；v107 三個 🍑 送神獸果 ×2、三個 🧩 送碎片 ×1） */
function slotBet_(n) {
  var roll = n.r, u = roll.filter(function (x, i) { return roll.indexOf(x) === i; }).length, same = u === 3 ? -1 : roll[0] === roll[1] || roll[0] === roll[2] ? roll[0] : roll[1], b = { kind: 'slot', roll: roll.slice(), paid: 0, result: u === 1 ? '三個相同' : u === 2 ? '兩個相同' : '沒有相同' };
  if (u === 1 && same === 5) b.bf3 = 2;
  else if (u === 1 && same === 6) { var sp = n.s || [BEASTS[0], 'body']; b.sh3 = { b: sp[0], part: sp[1], name: ANIMALS[sp[0]].name, el: ANIMALS[sp[0]].beast }; }
  else if (u < 3) { if (same === 4) b.dia = u === 1 ? 10 : 3; else b.paid = u === 1 ? 10 : 3; }
  if (n.x) b.res = { k: n.x[0], n: n.x[1] };
  return b;
}
/* 玩一局（同一個 id 重送只回原結果）。key＝網頁用的是哪一個預抽結果，要和第一個相同；沒帶（舊網頁）就直接用第一個 */
function slotPlay_(r, o, bets, id, key) {
  if (!/^[A-Za-z0-9_-]{12,80}$/.test(id)) return { err: 'bad' };
  var old = bets.receipts.filter(function (x) { return x.id === id; })[0];
  if (old) return old.kind === 'slot' ? { bet: old.result } : { err: 'bad' };
  var tm = parseInt(id.split('-').pop(), 36); if (!isFinite(tm) || Math.abs(Date.now() - tm) > 86400000) return { err: 'expired' };
  if (num_(bets.slot) >= 10) return { err: 'betmax' };
  if (num_(r[C.bal]) < 1) return { err: 'nocoin' };
  slotFill_(bets);
  if (key != null && key !== bets.nx[0].q) return { err: 'slotsync' };
  var b = slotBet_(bets.nx.shift()), f = btOf_(o), win = b.paid || b.dia || b.bf3 || b.sh3;
  r[C.bal] = num_(r[C.bal]) - 1 + b.paid; r[C.earned] = num_(r[C.earned]) + Math.max(0, b.paid - 1); bets.slot = num_(bets.slot) + 1;
  if (b.dia) r[C.dia] = num_(r[C.dia]) + b.dia;
  if (b.res) r[BAG_COL[b.res.k]] = num_(r[BAG_COL[b.res.k]]) + b.res.n;
  if (b.bf3) f.fr += b.bf3;
  if (b.sh3) f.sh[b.sh3.b + '.' + b.sh3.part] = num_(f.sh[b.sh3.b + '.' + b.sh3.part]) + 1;
  if (f.sf < SLOT_FRUIT_DAY && Math.random() < SLOT_FRUIT_P) { f.sf++; f.fr++; b.bfruit = 1; }
  if (f.ss < SLOT_SHARD_DAY && Math.random() < SLOT_SHARD_P) { var sk = BEASTS[Math.floor(Math.random() * BEASTS.length)], pt = partRoll_(); f.ss++; f.sh[sk + '.' + pt] = num_(f.sh[sk + '.' + pt]) + 1; b.bshard = { b: sk, part: pt, name: ANIMALS[sk].name, el: ANIMALS[sk].beast }; }
  var xs = xShard_(o, win ? XSH_SLOT_WIN : XSH_SLOT_LOSE); if (xs) b.xshard = xs;
  bets.receipts.push({ id: id, kind: 'slot', result: b }); if (bets.receipts.length > 100) bets.receipts = bets.receipts.slice(-100);
  return { bet: b };
}
function slotSym_() { var x = Math.random() * 100; for (var i = 0; i < SLOT_W.length; i++) { if (x < SLOT_W[i]) return i; x -= SLOT_W[i]; } return SLOT_W.length - 1; }
/* v212 碎片額外掉落：拉霸中獎 20%／沒中 5%、物資島每次採集 3%、扭蛋每次 10%（原本的碎片獎品照舊），三處合計每天最多 3 片；記在小島資料 xsh {d,n} */
/* v219 加：剪刀石頭贏 15%／平手輸 5%、暗棋贏 20%／和輸 5%（作弊不算）、指令小遊戲有拿到金幣 10%、釣魚釣到東西 5%；全部合計每天最多 5 片 */
var XSH_DAY = 5, XSH_SLOT_WIN = 0.2, XSH_SLOT_LOSE = 0.05, XSH_GATHER = 0.03, XSH_GACHA = 0.1, XSH_RPS_WIN = 0.15, XSH_RPS_LOSE = 0.05, XSH_BQ_WIN = 0.2, XSH_BQ_LOSE = 0.05, XSH_GAME = 0.1, XSH_FISH = 0.05;
function xShard_(o, p) {
  var d = day_(); if (!o.xsh || o.xsh.d !== d) o.xsh = { d: d, n: 0 };
  if (o.xsh.n >= XSH_DAY || Math.random() >= p) return null;
  var bt = btOf_(o), k = BEASTS[Math.floor(Math.random() * BEASTS.length)], pp = partRoll_();
  o.xsh.n++; bt.sh[k + '.' + pp] = num_(bt.sh[k + '.' + pp]) + 1;
  return { b: k, part: pp, name: ANIMALS[k].name, el: ANIMALS[k].beast };
}
/* 採木材撿寶（站長 12/23 OK）：木材 ×3 照給，另外抽一次；前台在樹旁掉 🎁，點了才揭曉。遊戲裡不公布清單和機率。
   v295 改成少掉（30%）、一次給多：WOOD_DROP 是機率，WOOD_GIVE 是一次給的最少、最多 */
var WOOD_DROP = [['', 70], ['fruit', 8], ['wood', 6], ['ore', 5], ['coin', 4], ['bfruit', 3], ['sand', 2], ['shard', 1.2], ['dia', 0.8]];
var WOOD_GIVE = { fruit: [5, 8], wood: [8, 12], ore: [5, 8], coin: [3, 6], bfruit: [2, 3], sand: [2, 2], shard: [2, 2], dia: [1, 3] };
function woodDrop_(o, r, out) {
  var x = Math.random() * 100, k = '', n = 1;
  for (var i = 0; i < WOOD_DROP.length; i++) { if (x < WOOD_DROP[i][1]) { k = WOOD_DROP[i][0]; break; } x -= WOOD_DROP[i][1]; }
  if (!k) return null;
  n = rint_(WOOD_GIVE[k][0], WOOD_GIVE[k][1]);
  if (k === 'ore') k = Math.random() < 0.5 ? 'stone' : 'iron';
  var g = { k: k, n: n };
  if (k === 'coin') out.add = num_(out.add) + n;
  else if (k === 'bfruit') { var bf = btOf_(o); bf.fr = num_(bf.fr) + n; }
  else if (k === 'sand') { var gs = guOf_(o); gs.sand = num_(gs.sand) + n; }
  else if (k === 'shard') { var bt = btOf_(o), b = BEASTS[Math.floor(Math.random() * BEASTS.length)], pt = partRoll_(); bt.sh[b + '.' + pt] = num_(bt.sh[b + '.' + pt]) + n; g.name = ANIMALS[b].name; g.part = pt; }
  else r[BAG_COL[k]] = num_(r[BAG_COL[k]]) + n;
  return g;
}
function partRoll_() { var x = Math.random() * 100; return x < 20 ? 'head' : x < 60 ? 'body' : 'foot'; }   // 頭 20%、身 40%、腳 40%
function ivRoll_() { return Math.floor(Math.random() * 32); }
/* v78 試煉島召喚靠自己答題，IV 保底：難度 1 起 15、每升一級 +3（難度 5 起 27）；扭蛋維持 0～31 隨機 */
function ivFloor_(d) { return 12 + 3 * Math.max(1, Math.min(5, d)); }
function ivTrial_(d) { var lo = ivFloor_(d); return lo + Math.floor(Math.random() * (32 - lo)); }
/* v78 試煉難度只算「自己在試煉島召喚成功過」的種類（bt.earn）；扭蛋抽到、好友送的都不算 */
function earnN_(b) { return BEASTS.filter(function (k) { return b.earn && b.earn[k]; }).length; }
/* 神獸的個體值：新拿到的存在 p.iv；舊的（v62 以前抽到的）用寵物編號算一個固定值，不會每次不一樣 */
function ivOf_(p) { return p && p.iv != null && isFinite(p.iv) ? Math.max(0, Math.min(31, Math.floor(Number(p.iv)))) : hash_('iv|' + String(p && p.id || '')) % 32; }
function btOf_(o) {
  var b = o.bt && typeof o.bt === 'object' ? o.bt : {}, td = day_();
  b.sh = b.sh && typeof b.sh === 'object' ? b.sh : {}; b.pity = b.pity && typeof b.pity === 'object' ? b.pity : {}; b.fr = num_(b.fr);
  if (b.d !== td) { b.d = td; b.st = 0; b.ft = 0; b.sf = 0; b.ss = 0; }
  b.ss = num_(b.ss);   // v73：今天從拉霸掉到的碎片數
  b.earn = b.earn && typeof b.earn === 'object' ? b.earn : {};   // v78
  b.receipts = Array.isArray(b.receipts) ? b.receipts.slice(-60) : [];
  o.bt = b; return b;
}
function btPub_(o) {
  var b = btOf_(o), kinds = earnN_(b);
  return { sh: b.sh, fr: b.fr, pity: b.pity, st: num_(b.st), ft: num_(b.ft), sf: num_(b.sf), ss: num_(b.ss), kinds: kinds, earn: BEASTS.filter(function (k) { return b.earn[k]; }), ivFloor: ivFloor_(kinds + 1),
    max: { shard: BT_SHARD_DAY, fruit: BT_FRUIT_DAY, slot: SLOT_FRUIT_DAY, slotShard: SLOT_SHARD_DAY, feed: BT_FEED_DAY, need: BT_FRUIT_NEED, lv: BEAST_LV_MAX }, forge: BT_FORGE, pityStep: BT_PITY };
}
/* 神獸收藏改成一隻一隻記（isle.bcol = {種類: [{iv, aff}]}），isle.bbag 的數量跟著同步；舊的只有數量，就補上固定的 IV */
function bcolOf_(o) {
  var bag = bbagOf_(o), src = o.bcol && typeof o.bcol === 'object' ? o.bcol : null, out = {};
  BEASTS.forEach(function (k) {
    var arr = src && Array.isArray(src[k]) ? src[k].filter(function (x) { return x && typeof x === 'object'; }).map(function (x) { var y = { iv: ivOf_(x), aff: num_(x.aff) }; if (x.sh) y.sh = 1; if (x.aw) y.aw = 1; return y; }) : [];
    if (!src) for (var i = 0; i < num_(bag[k]); i++) arr.push({ iv: hash_('bcol|' + k + '|' + i) % 32, aff: 0 });
    if (arr.length) out[k] = arr;
  });
  return out;
}
function bcolSet_(o, col) { o.bcol = {}; o.bbag = {}; BEASTS.forEach(function (k) { if (col[k] && col[k].length) { o.bcol[k] = col[k]; o.bbag[k] = col[k].length; } }); }
var BEAST_BASE = { dragon: 105, phoenix: 85, qilin: 100, tiger: 90, tortoise: 120 };   // 與前端 BEAST_BASE 一致
function beastHp_(k, iv, lv) { return Math.round((BEAST_BASE[k] || 100) * (1 + iv / 31 * 0.5) * (1 + (lv - 1) * 0.15)); }
function lowIdx_(arr) { var v = function (x) { return (x.aw ? 2000 : 0) + (x.sh ? 1000 : 0) + num_(x.iv); }, b = 0; arr.forEach(function (x, i) { if (v(x) < v(arr[b])) b = i; }); return b; }   // v237 先挑沒覺醒、不是異色的
/* v237 換神獸時五行塔的心：照「今天少了幾顆」帶過去，換回來不會變少，也不能靠換神獸補心。t.hc[k]＝目前這隻的心裝不下、先記著的扣心數（換日歸零） */
function twLost_(o, k) {
  var t = twOf_(o), c = t.hc && t.hc.d === day_() ? num_(t.hc[k]) : 0, p = twTeam_(o)[k];
  if (!p) return c;
  return (t.h[k] == null ? 0 : Math.max(0, twMax_(p) - num_(t.h[k]))) + c;
}
function twKeep_(o, k, lost) {
  var t = twOf_(o), p = twTeam_(o)[k], d = day_();
  if (!t.hc || t.hc.d !== d) t.hc = { d: d };
  if (!p) { t.hc[k] = lost; delete t.h[k]; return; }
  var mx = twMax_(p), h = Math.max(0, mx - lost);
  if (lost || t.h[k] != null) t.h[k] = h;
  t.hc[k] = lost - (mx - h);
}
/* 喜報跑馬燈：船長得到神獸就記一筆（工作表「喜報」），地圖與扭蛋島顯示最近 24 小時、最多 10 則；v70 多記「來源」：gacha＝扭蛋島、trial＝試煉島召喚 */
var BN_HEAD = ['時間', '暱稱', '神獸', '收藏', '來源', 'IV'],   // v176 多記 IV：滿分 31 的在喜報特別標示（舊資料空白）
     BN_KEEP = 10, BN_HOURS = 24;
function bnews_() {
  var hit = cget_('bnews'); if (hit) return hit;
  var sh = sheet_('喜報', BN_HEAD), n = sh.getLastRow() - 1, out = [], since = Date.now() - BN_HOURS * 3600000;
  if (n > 0) {
    var v = sh.getRange(Math.max(2, n + 2 - 30), 1, Math.min(n, 30), BN_HEAD.length).getValues();
    for (var x = v.length - 1; x >= 0 && out.length < BN_KEEP; x--) {
      var t = +new Date(v[x][0]), b = String(v[x][2]);
      var bc = bnCert_(b, v[x][4]); if (!t || t < since || (!ANIMALS[b] && b !== 'cw' && !bc)) continue;   // v116 cw＝能力試煉擠進前 10 名／拿下第 1 名
      var bo = { t: t, nick: plain_(v[x][1]), b: b, name: bc || (b === 'cw' ? '能力試煉' : ANIMALS[b].name), dup: v[x][3] === '是' ? 1 : 0, src: String(v[x][4] || '') };
      if (num_(v[x][5]) >= 31) bo.iv = 31;
      out.push(bo);
    }
  }
  cput_('bnews', out, 300);
  return out;
}
/* v353 練成頂級神獸（IV 31＋滿級＋覺醒＋異色）：每次都上喜報（來源 top），留言碼頭也貼一篇 */
function topNews_(nick, k) {
  try {
    bnewsAdd_(nick, k, 1, 'top', 31);
    sheet_('留言板', M_HEAD).appendRow(['M' + Date.now().toString(36).toUpperCase() + 'TP', new Date(), '論壇資源島', 'SYSTEM', '👑', '👑 喜報：恭喜船長「' + plain_(nick || '船長') + '」練成頂級異色「' + ANIMALS[k].name + '」！IV 31、滿級、覺醒、異色全部達成，大家一起來祝賀～', '', '', '', '']);
    bump_('msgs');
  } catch (e) {}
}
/* v353 喜報上線前站長已經練成的火鳳凰，補發一次 */
function topFix_(rows) {
  var P = PropertiesService.getScriptProperties(); if (P.getProperty('bn353')) return;
  for (var i = OWNER.length - 1; i >= 0; i--) for (var j = 0; j < rows.length; j++)
    if (plain_(rows[j][C.nick]) === OWNER[i].nick && /"phoenix\.top":1/.test(String(rows[j][C.isle] || ''))) { P.setProperty('bn353', '1'); topNews_(rows[j][C.nick], 'phoenix'); return; }
}
/* v331 拿到認證上喜報：b＝tw 五行塔認證（來源記層數）、cmc 闖關證明（來源記關卡） */
function bnCert_(b, src) { var n = num_(src); return b === 'tw' && TW_CERT_NAME[n] ? '五行塔' + TW_CERT_NAME[n].split('・')[0] : b === 'cmc' && CM_DF[n / CM_PQ - 1] ? 'CAD 闖關證明・' + CM_DF[n / CM_PQ - 1] : ''; }
function bnewsAdd_(nick, b, dup, src, iv) {
  sheet_('喜報', BN_HEAD).appendRow([new Date(), String(nick || '船長'), b, dup ? '是' : '', src || '', iv == null ? '' : iv]);
  /* v67：新神獸住進小島時，官方自動在留言碼頭發一篇喜報（重複的不發） */
  if (!dup && ANIMALS[b]) { try {
    sheet_('留言板', M_HEAD).appendRow(['M' + Date.now().toString(36).toUpperCase() + 'BN', new Date(), '論壇資源島', 'SYSTEM', '🎉', '🎉 喜報：恭喜船長「' + plain_(nick || '船長') + '」得到五行神獸「' + ANIMALS[b].name + '」，已經住進小島、點亮五行神殿！大家也到 🐲 神獸試煉島、🎁 扭蛋島試試手氣吧～', '', '', '', '']);
    bump_('msgs');
  } catch (e) {} }
  CacheService.getScriptCache().remove('bnews');
}
/* 重複抽到的神獸先收在「神獸收藏」（isle.bbag）；可以送給好友，或到商店換資源 */
function bbagOf_(o) { var b = o.bbag && typeof o.bbag === 'object' ? o.bbag : {}, out = {}; BEASTS.forEach(function (k) { if (num_(b[k]) > 0) out[k] = num_(b[k]); }); return out; }
/* 收到一隻神獸：沒有就住進小島，有了就放進收藏 */
function beastGive_(o, k, iv, aff) {
  o.pets = Array.isArray(o.pets) ? o.pets : [];
  iv = iv == null ? ivRoll_() : iv; aff = num_(aff);
  var shn = Math.random() < SHINY_P ? 1 : 0;   // v83 異色神獸 1%
  o.lastShiny = shn;
  var cur = null; o.pets.forEach(function (x) { if (x.k === k) cur = x; });
  if (cur) {   /* v62：已經有同一種 → 比較強的住小島，另一隻（連同親密度）放進收藏；v83 覺醒過的不換下來；v114 比 HP（IV＋等級一起算），不只比 IV */
    var col = bcolOf_(o), civ = ivOf_(cur);
    col[k] = col[k] || [];
    var hpNew = beastPow_({ k: k, iv: iv, aff: aff, sh: shn }), hpCur = beastPow_(cur);   // v237 HP 含覺醒、異色
    if (hpNew > hpCur && !cur.aw) { var old = { iv: civ, aff: num_(cur.aff) }; if (cur.sh) old.sh = 1; col[k].push(old); cur.iv = iv; cur.aff = aff; if (shn) cur.sh = 1; else delete cur.sh; bcolSet_(o, col); return 'swap'; }
    var nw = { iv: iv, aff: aff }; if (shn) nw.sh = 1; col[k].push(nw); bcolSet_(o, col); return 'bag';
  }
  var t = Date.now(), np = { id: 'P' + t.toString(36).toUpperCase() + 'B' + Math.floor(Math.random() * 1296).toString(36).toUpperCase(), k: k, n: ANIMALS[k].name, full: 80, ft: t, aff: aff, pd: 0, iv: iv };
  if (shn) np.sh = 1; o.pets.push(np);
  return 'pet';
}
/* v78 送神獸要對方接受：神獸先從送的人收藏扣下來，放在收禮人的 isle.bin（待接收）；送的人記在 isle.bout。
   收禮人選「住進小島」或「收藏起來」，或婉拒（退回）；7 天沒回應自動退回送的人 */
var BGIFT_DAYS = 7, BIN_MAX = 10;
function binOf_(o) { o.bin = Array.isArray(o.bin) ? o.bin.filter(function (x) { return x && x.id && isBeast_(x.k); }) : []; return o.bin; }
function boutOf_(o) { o.bout = Array.isArray(o.bout) ? o.bout.filter(function (x) { return x && x.id; }) : []; return o.bout; }
/* v115 ex＝帶著走的標記（sh 異色、aw 覺醒）：換位、收進收藏時跟著那一隻神獸走 */
function bflags_(dst, src) { if (src && src.sh) dst.sh = 1; else delete dst.sh; if (src && src.aw) dst.aw = 1; else delete dst.aw; return dst; }
function colPut_(o, k, iv, aff, ex) { var col = bcolOf_(o); col[k] = col[k] || []; col[k].push(bflags_({ iv: iv, aff: num_(aff) }, ex)); bcolSet_(o, col); }
/* 收禮人選「住進小島」：島上沒有就住進去；已經有同一種 → 新的上島，原本那隻（連同親密度）放進收藏 */
function beastPlace_(o, k, iv, aff, ex) {
  o.pets = Array.isArray(o.pets) ? o.pets : [];
  var cur = null; o.pets.forEach(function (x) { if (x.k === k) cur = x; });
  if (cur) { colPut_(o, k, ivOf_(cur), cur.aff, cur); cur.iv = iv; cur.aff = num_(aff); bflags_(cur, ex); return 'swap'; }
  var t = Date.now(); o.pets.push(bflags_({ id: 'P' + t.toString(36).toUpperCase() + 'B' + Math.floor(Math.random() * 1296).toString(36).toUpperCase(), k: k, n: ANIMALS[k].name, full: 80, ft: t, aff: num_(aff), pd: 0, iv: iv }, ex));
  return 'pet';
}
function binPub_(o) { var now = Date.now(); return binOf_(o).map(function (g) { return { id: g.id, k: g.k, iv: num_(g.iv), aff: num_(g.aff), aw: g.aw ? 1 : 0, sh: g.sh ? 1 : 0, nick: plain_(g.nick), left: Math.max(0, BGIFT_DAYS * 86400000 - (now - num_(g.t))) }; }); }
function giftNote_(fromRow, toRow, text) { sheet_('悄悄話', N_HEAD).appendRow([new Date(), fromRow[C.fid], fromRow[C.nick], toRow[C.fid], toRow[C.nick], text]); }
/* 過期的贈禮退回送的人（收禮人或送的人有寫入動作時順便檢查） */
function giftSweep_(rows, i, touched) {
  var r = rows[i], raw = String(r[C.isle] || '');
  if (raw.indexOf('"bin"') < 0 && raw.indexOf('"bout"') < 0) return;
  var o = isleOf_(r), now = Date.now(), lim = BGIFT_DAYS * 86400000, ch = false, bin = binOf_(o), bout = boutOf_(o);
  for (var x = bin.length - 1; x >= 0; x--) {
    var g = bin[x]; if (now - num_(g.t) < lim) continue;
    bin.splice(x, 1); ch = true;
    var js = findFid_(rows, g.from); if (js < 0 || js === i) continue;
    var so = isleOf_(rows[js]); colPut_(so, g.k, num_(g.iv), g.aff, g); so.bout = boutOf_(so).filter(function (b) { return b.id !== g.id; });
    rows[js][C.isle] = JSON.stringify(so); rows[js][C.unread] = num_(rows[js][C.unread]) + 1; touched[js] = 1;
    giftNote_(r, rows[js], '↩️ 你送的神獸「' + ANIMALS[g.k].name + '」' + BGIFT_DAYS + ' 天沒被領取，已退回你的神獸收藏。');
  }
  for (var y = bout.length - 1; y >= 0; y--) {
    var b = bout[y]; if (now - num_(b.t) < lim) continue;
    bout.splice(y, 1); ch = true;
    var jr = findFid_(rows, b.to); if (jr < 0 || jr === i) continue;
    var ro = isleOf_(rows[jr]), rb = binOf_(ro), hit = -1; rb.forEach(function (gg, z) { if (gg.id === b.id) hit = z; });
    if (hit < 0) continue;
    var back = rb.splice(hit, 1)[0]; colPut_(o, back.k, num_(back.iv), back.aff, back); rows[jr][C.isle] = JSON.stringify(ro); touched[jr] = 1;
    r[C.unread] = num_(r[C.unread]) + 1;
    giftNote_(rows[jr], r, '↩️ 你送的神獸「' + ANIMALS[back.k].name + '」' + BGIFT_DAYS + ' 天沒被領取，已退回你的神獸收藏。');
  }
  if (ch) r[C.isle] = JSON.stringify(o);
}
/* v78 一次性搬移：難度改看 bt.earn。現有的神獸照舊算（看當下小島上的種類），但確定是好友送的（悄悄話有送神獸紀錄）不算 */
/* v83 新玩法公告：部署後第一個寫入動作時，官方在留言碼頭貼一篇（ScriptProperties 記住，只貼一次） */
function ann83_() {
  var props; try { props = PropertiesService.getScriptProperties(); } catch (e) { return; }
  if (props.getProperty('ann83')) return;
  props.setProperty('ann83', '1');
  try { sheet_('留言板', M_HEAD).appendRow(['M' + Date.now().toString(36).toUpperCase() + 'AN', new Date(), '論壇資源島', 'SYSTEM', '📢', '🆕 新玩法上線：我的小島大升級＋神獸新玩法！\n\n🏝️ 擴地 Lv1～4：島變大，開放新設施\n・擴地 Lv2：🪚 伐木場、⛏️ 採石場、📦 倉庫\n・擴地 Lv3：⚒️ 鍛鐵爐、🍳 料理小屋、🎣 釣魚碼頭\n・擴地 Lv4：📐 CAD 繪圖工作室\n🪚⛏️⚒️ 生產設施會自動產出木材、石頭、鐵礦，存滿就停，記得回來收；📦 倉庫讓存放上限變大\n🎣 釣魚碼頭：魚標游到綠色區按「拉竿」，可以釣到魚、物資、金幣，運氣好還有神獸果或鑽石\n🍳 料理小屋：用水果、蔬菜、魚做料理餵寵物，飽足度更高\n📐 CAD 繪圖工作室：接設計案，畫好交稿拿金幣（大案子有鑽石）\n🌸 花園裝飾 8 樣：買一次就擺好，島主分加分\n🏆 榮譽紀念碑：完成成就，紀念碑自動長高\n\n⛩️ 五行神殿可以升級 Lv1～4（要先收集到足夠種類的神獸）：\n・Lv1 📖 神獸圖鑑：集滿送鑽石、神獸果，還有隱藏的 ✨ 異色神獸（召喚時 1%）\n・Lv2 🧬 神獸技能：島上的神獸幫你種菜、生產更快\n・Lv3 🏯 五行塔：在 🐲 神獸試煉島挑戰，每週 30 層、每 5 層一個魔王\n・Lv4 🔥 神獸覺醒：Lv10 的神獸可以覺醒，技能加倍\n\n到 🏝️ 我的小島「🏗️ 建造」開始吧！', '', '', '', '', '', '']); bump_('msgs'); } catch (e) {}
}
/* v96 站長要求：公告的「第 15 座守護島」改成「能力試煉」說法（只做一次） */
function ann96_() {
  var props; try { props = PropertiesService.getScriptProperties(); } catch (e) { return; }
  if (props.getProperty('ann96')) return;
  props.setProperty('ann96', '1');
  try {
    var sh = sheet_('留言板', M_HEAD), n = sh.getLastRow() - 1; if (n < 1) return;
    var v = sh.getRange(2, 1, n, M_HEAD.length).getValues();
    for (var x = v.length - 1; x >= 0; x--) {
      if (/AN$/.test(String(v[x][0])) && String(v[x][5]).indexOf('新玩法上線') >= 0) {
        var t = String(v[x][5]).split('・📚 第 15 座守護島「指令百科島」開放：考 AutoCAD 2000～2027 原廠 2D／3D 指令（200 題），不用讀文章，大家同一起跑點').join('・📚「指令百科島」能力試煉開放：AutoCAD 2000～2027 原廠 2D／3D 指令挑戰（200 題），不用讀文章，大家同一起跑點');
        if (t !== String(v[x][5])) { v[x][5] = t; sh.getRange(x + 2, 1, 1, M_HEAD.length).setValues([v[x]]); bump_('msgs'); }
        return;
      }
    }
  } catch (e) {}
}
/* v89 站長要求：公告裡的「施工 💎1 立即完成」改成依剩餘時間計價（只做一次） */
function ann89_() {
  var props; try { props = PropertiesService.getScriptProperties(); } catch (e) { return; }
  if (props.getProperty('ann89')) return;
  props.setProperty('ann89', '1');
  try {
    var sh = sheet_('留言板', M_HEAD), n = sh.getLastRow() - 1; if (n < 1) return;
    var v = sh.getRange(2, 1, n, M_HEAD.length).getValues();
    for (var x = v.length - 1; x >= 0; x--) {
      if (/AN$/.test(String(v[x][0])) && String(v[x][5]).indexOf('新玩法上線') >= 0) {
        var t = String(v[x][5]).split('施工 💎1 立即完成、').join('施工立即完成（剩下每 1 小時 💎1，最多 💎15，擴地和神殿最少 💎3）、');
        if (t !== String(v[x][5])) { v[x][5] = t; sh.getRange(x + 2, 1, 1, M_HEAD.length).setValues([v[x]]); bump_('msgs'); }
        return;
      }
    }
  } catch (e) {}
}
/* v88 站長要求：公告加上第 15 座守護島「指令百科島」（只做一次） */
function ann88_() {
  var props; try { props = PropertiesService.getScriptProperties(); } catch (e) { return; }
  if (props.getProperty('ann88')) return;
  props.setProperty('ann88', '1');
  try {
    var sh = sheet_('留言板', M_HEAD), n = sh.getLastRow() - 1; if (n < 1) return;
    var v = sh.getRange(2, 1, n, M_HEAD.length).getValues();
    for (var x = v.length - 1; x >= 0; x--) {
      if (/AN$/.test(String(v[x][0])) && String(v[x][5]).indexOf('新玩法上線') >= 0) {
        var L = String(v[x][5]).split('\n'); if (L.join('\n').indexOf('指令百科島') >= 0) return;
        var at = -1; L.forEach(function (l, k) { if (l.indexOf('讀越多文章') >= 0) at = k; });
        if (at < 0) L.forEach(function (l, k) { if (l.indexOf('靈脈試煉') >= 0) at = k; });
        if (at < 0) L.push('・📚「指令百科島」能力試煉開放：AutoCAD 2000～2027 原廠 2D／3D 指令挑戰（200 題），不用讀文章，大家同一起跑點'); else L.splice(at + 1, 0, '・📚「指令百科島」能力試煉開放：AutoCAD 2000～2027 原廠 2D／3D 指令挑戰（200 題），不用讀文章，大家同一起跑點');
        v[x][5] = L.join('\n'); sh.getRange(x + 2, 1, 1, M_HEAD.length).setValues([v[x]]); bump_('msgs');
        return;
      }
    }
  } catch (e) {}
}
/* v86 站長要求：公告拿掉「分類選單」那一行（只做一次） */
function ann86_() {
  var props; try { props = PropertiesService.getScriptProperties(); } catch (e) { return; }
  if (props.getProperty('ann86')) return;
  props.setProperty('ann86', '1');
  try {
    var sh = sheet_('留言板', M_HEAD), n = sh.getLastRow() - 1; if (n < 1) return;
    var v = sh.getRange(2, 1, n, M_HEAD.length).getValues();
    for (var x = v.length - 1; x >= 0; x--) {
      if (/AN$/.test(String(v[x][0])) && String(v[x][5]).indexOf('新玩法上線') >= 0) {
        var t = String(v[x][5]).split('\n').filter(function (l) { return l.indexOf('我的小島改成分類選單') < 0; }).join('\n');
        if (t !== String(v[x][5])) { v[x][5] = t; sh.getRange(x + 2, 1, 1, M_HEAD.length).setValues([v[x]]); bump_('msgs'); }
        return;
      }
    }
  } catch (e) {}
}
/* v85 站長要求：上線時直接編輯更新 11/28 那篇新玩法公告（不另貼新的），留下修改時間；只做一次 */
function ann85_() {
  var props; try { props = PropertiesService.getScriptProperties(); } catch (e) { return; }
  if (props.getProperty('ann85')) return;
  props.setProperty('ann85', '1');
  try {
    var sh = sheet_('留言板', M_HEAD), n = sh.getLastRow() - 1; if (n < 1) return;
    var v = sh.getRange(2, 1, n, M_HEAD.length).getValues();
    for (var x = v.length - 1; x >= 0; x--) {
      if (/AN$/.test(String(v[x][0])) && String(v[x][5]).indexOf('新玩法上線') >= 0) {
        v[x][5] = "🆕 新玩法上線：我的小島大升級＋神獸新玩法＋神獸分靈守護島！（11/29 更新）\n\n🏝️ 擴地 Lv1～4：島變大，開放新設施，小屋／噴水池／瞭望塔的最高等級也跟著提高（小屋最高 Lv16、噴水池瞭望塔最高 Lv14）\n・擴地 Lv2：🪚 伐木場、⛏️ 採石場、📦 倉庫（要先有 ⛵ 彩旗帆船）\n・擴地 Lv3：⚒️ 鍛鐵爐、🍳 料理小屋、🎣 釣魚碼頭（要先有 ⛵ 海盜大帆船）\n・擴地 Lv4：📐 CAD 繪圖工作室（要先有 ⛵ 商賈雙桅船）\n🪚⛏️⚒️ 生產設施自動產出木材、石頭、鐵礦，存滿就停；📦 倉庫讓存放上限變大\n🎣 釣魚碼頭、🍳 料理小屋、📐 CAD 繪圖工作室、🌸 花園裝飾、🏆 榮譽紀念碑\n\n⛩️ 五行神殿 Lv1～4（要先收集神獸種類；Lv4 還要 ⛵ 皇家旗艦）：\n・Lv1 📖 神獸圖鑑（含隱藏的 ✨ 異色神獸）・Lv2 🧬 神獸技能＋🛡️ 守護試煉・Lv3 🏯 五行塔＋✨ 結界砂・Lv4 🔥 神獸覺醒\n\n🛡️ 神獸分靈守護島（新！）：\n・每座論壇教學島都有一個守護位子，回答這座島的文章題目（每份 8 題，答對 6 題通過），就能放上你的神獸分靈守護 3 小時\n・分數比現任守護者高（同分比速度）就能換下他；每座島每天可以挑戰 3 次\n・守護期間每 30 分鐘掉一次隨機獎勵（金幣、物資、神獸果、碎片、鑽石、結界砂），有人來讀文章再加金幣，守滿 3 小時還有守護寶箱\n・✨ 五行結界砂：撒在你守護的島上，結界期間別人不能挑戰\n・🌌 靈脈試煉：讓一隻神獸最多分靈 3 隻，守護更多島\n・讀越多文章，越容易佔領！挑你擅長的島去攻略吧\n・📚「指令百科島」能力試煉開放：AutoCAD 2000～2027 原廠 2D／3D 指令挑戰（200 題），不用讀文章，大家同一起跑點\n\n💎 鑽石新用途：施工立即完成（剩下每 1 小時 💎1，最多 💎15，擴地和神殿最少 💎3）、💎2 再挑戰一次（五行塔、守護試煉）、💎3 換 1 把結界砂，高等級建築也要用鑽石\n\n到 🏝️ 我的小島「🏗️ 建造」開始吧！"; v[x][11] = new Date();
        sh.getRange(x + 2, 1, 1, M_HEAD.length).setValues([v[x]]); bump_('msgs'); return;
      }
    }
  } catch (e) {}
}
/* v99 拿掉的花園裝飾：已經擺好或收在倉庫的人，全額退材料並寄悄悄話說明（只做一次） */
var GARDEN_GONE99 = { lantern: { name: '燈籠', cost: { wood: 6, iron: 4 } }, bench: { name: '長椅', cost: { wood: 12, stone: 4 } } };
function mig99_(sh, rows) {
  var props; try { props = PropertiesService.getScriptProperties(); } catch (e) { return; }
  if (props.getProperty('mig99')) return;
  props.setProperty('mig99', '1');
  var sys = []; sys[C.fid] = 'SYSTEM'; sys[C.nick] = '論壇資源島';
  rows.forEach(function (r, x) {
    var raw = String(r[C.isle] || ''); if (raw.indexOf('lantern') < 0 && raw.indexOf('bench') < 0) return;
    var o; try { o = JSON.parse(raw) || {}; } catch (e) { return; }
    var got = {}, names = [];
    ['gd', 'gds'].forEach(function (f) {
      if (!Array.isArray(o[f])) return;
      o[f] = o[f].filter(function (g) {
        var x2 = GARDEN_GONE99[g]; if (!x2) return true;
        if (names.indexOf(x2.name) < 0) { names.push(x2.name); Object.keys(x2.cost).forEach(function (k) { got[k] = (got[k] || 0) + x2.cost[k]; }); }
        return false;
      });
    });
    if (!names.length) return;
    Object.keys(got).forEach(function (k) { r[BAG_COL[k]] = num_(r[BAG_COL[k]]) + got[k]; });
    r[C.isle] = JSON.stringify(o); r[C.unread] = num_(r[C.unread]) + 1;
    sh.getRange(x + 2, 1, 1, P_HEAD.length).setValues([r]);
    try { giftNote_(sys, r, '🌸 花園裝飾調整：「' + names.join('、') + '」已經從遊戲拿掉了，當初花的材料全額退還給你：' + costText_(got) + '。謝謝你的支持！'); } catch (e) {}
  });
}
function migrate78_(sh, rows) {
  var props; try { props = PropertiesService.getScriptProperties(); } catch (e) { return; }   // 測試環境沒有 PropertiesService
  if (props.getProperty('mig78')) return;
  var gifted = {}, nameK = {}; BEASTS.forEach(function (k) { nameK[ANIMALS[k].name] = k; });
  var ns = sheet_('悄悄話', N_HEAD), nn = ns.getLastRow() - 1;
  if (nn > 0) ns.getRange(2, 1, nn, N_HEAD.length).getValues().forEach(function (v) {
    var m = /^🐲 送你一隻神獸「([^」]+)」/.exec(String(v[5])); if (m && nameK[m[1]]) { var to = String(v[3]); (gifted[to] = gifted[to] || {})[nameK[m[1]]] = 1; }
  });
  rows.forEach(function (r, x) {
    var raw = String(r[C.isle] || ''); if (raw.indexOf('"pets"') < 0) return;
    var o = isleOf_(r), b = btOf_(o), g = gifted[String(r[C.fid])] || {}, e = {}, any = false;
    (o.pets || []).forEach(function (p) { if (isBeast_(p.k) && !g[p.k]) { e[p.k] = 1; any = true; } });
    if (!any && !Object.keys(g).length) return;
    b.earn = e; r[C.isle] = JSON.stringify(o); sh.getRange(x + 2, 1, 1, P_HEAD.length).setValues([r]);
  });
  props.setProperty('mig78', String(Date.now()));
}
var BAG_COL = { fruit: C.fruit, iron: C.iron, wood: C.wood, stone: C.stone, dia: C.dia };
/* 留言碼頭與悄悄話 */
var LOCK_WAIT = 15000;
var LIKE_DAY = 100, LIKE_GAP = 2000;   // v76：按讚每天最多 100 次、兩次至少隔 2 秒（不算在留言額度）   // v75：等寫入鎖最多 15 秒
var MSG_LEN = 300, MSG_DAY = 10, MSG_PAGE = 20;
/* v167 留言、回覆不用再隔 1 分鐘；同一則（前端給的 cid 一樣）斷線後重送，不會貼出兩次 */
function msgKey_(q) { var c = String(q.cid || ''); return /^[a-z0-9]{6,24}$/.test(c) ? 'mg:' + String(q.code || '').toUpperCase() + ':' + c : ''; }
var MSG_IMG_MAX = 400000, MSG_IMG_CHUNK = 45000;   // v59 圖片 base64 上限（前台先縮到 1024px JPEG）；每格最多 45000 字（試算表一格上限 50000）
var NOTE_LEN = 300, NOTE_DAY = 20;   // v80 100 → 300 字，網址比較放得下

/* ---------- 漂流寶物（隨機出現在各座島的金幣、鑽石）與每日任務 ---------- */
var DROP_SLOT = 15 * 60 * 1000;   // 每 15 分鐘換一批
var DROP_GRACE = 90 * 1000;       // 換批後 90 秒內，上一批還可以撿（網路慢的緩衝）
var DROP_COINS = 3;               // 每批有幾座島出現金幣
var DROP_DIA_CHANCE = 0.7;        // 每批另外有一座島出現鑽石的機率（v109 0.5→0.7）
var DROP_COIN_DAY = 4, DROP_DIA_DAY = 4;   // v109 鑽石每天 2→4 顆   // 每人每天最多撿幾枚金幣、幾顆鑽石
var DROP_SALT = 'isle-drop-v1';
/* v72 寶箱：常來、而且真的有在操作的人才撿得到。網頁只在「開著＋3 分鐘內有點擊／捲動」時累計在線時間，
   每 15 分鐘（新來訪只要 5 分鐘）跳出一個寶箱；伺服器再檢查：兩個寶箱至少隔 CHEST_GAP、每天最多 CHEST_DAY 個、最近 ONLINE_WIN 內有實際操作 */
var CHEST_DAY = 6, CHEST_GAP = 5 * 60 * 1000;
var CHEST = [['coin', 3, 5, 25], ['wood', 5, 15, 20], ['iron', 5, 15, 20], ['stone', 5, 15, 20], ['dia', 1, 3, 12], ['shard', 1, 1, 3]];   // v109 每天 4→6 個、鑽石 7→12%   // [種類, 最少, 最多, 機率%]
function chestRoll_() {
  var tot = 0, x; CHEST.forEach(function (c) { tot += c[3]; }); x = Math.random() * tot;
  for (var i = 0; i < CHEST.length; i++) { x -= CHEST[i][3]; if (x < 0) return CHEST[i]; }
  return CHEST[0];
}
var QUEST_N = 3, QUEST_DIA = 1, STREAK_DIA = 3;  // 每天 3 個任務；v293 每個送 💎1，三個都領完再送 🧩 隨機神獸碎片 1 片、連續登島每滿 7 天送 💎3
/* 網站地圖上每座島的代號（和網頁的 ISLAND_KEYS 一致；新增島嶼時要一起加） */
var DROP_SPOTS = [
  'home', 'mine', 'search', 'msg', 'qa-0', 'isle-beginner',
  'qa-1', 'res-0', 'isle-cad2d', 'qa-2', 'game', 'isle-quiz',
  'qa-3', 'pets', 'res-1', 'isle-cad3d', 'qa-4', 'isle-f44',
  'qa-5', 'isle-videos', 'res-2', 'qa-6', 'isle-advanced', 'qa-7',
  'isle-courses', 'res-3', 'qa-8', 'isle-realtime', 'isle-announce', 'isle-career',
  'isle-plugins', 'castle', 'dock', 'shop',
  'res-4', 'res-5', 'res-6', 'res-7', 'res-8', 'res-9', 'res-10', 'res-11', 'res-12', 'res-13', 'res-14', 'res-15', 'res-16', 'res-17', 'res-18', 'res-19'
];
function hash_(str) {
  var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (var i = 0; i < str.length; i++) { var ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h1 ^ h2) >>> 0;
}
function rng_(seed) {
  var a = seed >>> 0;
  return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function dropSlot_() { return Math.floor(Date.now() / DROP_SLOT); }
/* 這一批有哪些寶物：由批次編號算出來，不用存；每位玩家各撿各的，不用搶 */
function dropAt_(slot) {
  var rnd = rng_(hash_(DROP_SALT + '|' + slot)), keys = DROP_SPOTS.slice(), out = [];
  for (var i = 0; i < DROP_COINS && keys.length; i++) out.push({ k: keys.splice(Math.floor(rnd() * keys.length), 1)[0], t: 'c' });
  if (rnd() < DROP_DIA_CHANCE && keys.length) out.push({ k: keys.splice(Math.floor(rnd() * keys.length), 1)[0], t: 'd' });
  return out;
}
function dropsPub_() {
  var slot = dropSlot_();
  return { ok: true, slot: slot, left: (slot + 1) * DROP_SLOT - Date.now(), list: dropAt_(slot), max: { c: DROP_COIN_DAY, g: DROP_DIA_DAY } };
}
var QUESTS = {
  gather3: { e: '⛏️', t: '在物資島採集 3 次', chk: function (r) { var c = counts_(r[C.gToday]), n = 0; Object.keys(c).forEach(function (k) { n += c[k]; }); return n >= 3; } },
  trade1: { e: '🏪', t: '到兌換所換 1 次',
    ok: function (r) { var b = bag_(r), m = 0; Object.keys(b).forEach(function (k) { m = Math.max(m, b[k]); }); return m >= TRADE_RATE || num_(r[C.dia]) >= 1; },
    chk: function (r, o) { return num_(r[C.trades]) >= 1 || (!!o && !!o.xd && o.xd.d === day_() && num_(o.xd.ds) >= 1); } },
  msg1: { e: '📮', t: '在留言碼頭留言 1 次', chk: function (r) { return num_(r[C.msgN]) >= 1; } },
  water1: { e: '💧', t: '幫好友的菜園澆水 1 次', ok: function (r) { return list_(r[C.friends]).length >= 1; },
    chk: function (r, o) { return !!o.wd && o.wd.d === day_() && o.wd.f.length >= 1; } },
  addf1: { e: '👥', t: '加 1 位新好友', ok: function (r) { return list_(r[C.friends]).length < FRIEND_MAX; },
    chk: function (r, o) { return !!o.fa && o.fa.d === day_() && num_(o.fa.n) >= 1; } },
  gift1: { e: '🎁', t: '送好友一份禮物', ok: function (r) { return list_(r[C.friends]).length >= 1; }, chk: function (r) { return list_(r[C.gifts]).length >= 1; } },
  pat1: { e: '🐾', t: '摸摸小島上的寵物', ok: function (r, o) { return o.pets.length >= 1; },
    chk: function (r, o) { return o.pets.some(function (p) { return num_(p.pd) === day_(); }); } },
  visit2: { e: '🧭', t: '拜訪 2 座不同的島', chk: function (r, o) { return !!o.q && o.q.d === day_() && o.q.v.length >= 2; } },
  drop1: { e: '✨', t: '撿到 1 個漂流寶物', chk: function (r, o) { return !!o.dr && o.dr.d === day_() && (num_(o.dr.c) + num_(o.dr.g)) >= 1; } }
};
/* v294 好友里程碑：[好友人數, 💎]，每位船長各領一次 */
var FR_MILE = [[1, 1], [5, 3], [10, 5]];
/* v294 當天新加的好友（o.fa）；曾經移除過的（o.fx）再加回來不算，避免重複刷 */
function frNew_(row, fid) {
  var o = isleOf_(row);
  if (Array.isArray(o.fx) && o.fx.indexOf(fid) >= 0) return;
  o.fa = { d: day_(), n: (o.fa && o.fa.d === day_() ? num_(o.fa.n) : 0) + 1 };
  row[C.isle] = JSON.stringify(o);
}
function frGone_(row, fid) {
  var o = isleOf_(row); o.fx = Array.isArray(o.fx) ? o.fx : [];
  if (o.fx.indexOf(fid) < 0) { o.fx.push(fid); o.fx = o.fx.slice(-200); row[C.isle] = JSON.stringify(o); }
}
/* 每人每天從「做得到的任務」裡抽 3 個，抽好就存起來（當天不會變）；v294 第 1 個固定跟好友有關，還沒有好友就是「加 1 位新好友」 */
function pickQuests_(r, o) {
  var pool = Object.keys(QUESTS).filter(function (k) { return !QUESTS[k].ok || QUESTS[k].ok(r, o); });
  var rnd = rng_(hash_(String(r[C.code]) + '|' + day_() + '|q')), out = [];
  var fq = pool.filter(function (k) { return k === 'addf1' || k === 'gift1' || k === 'water1'; });
  if (fq.length) { out.push(fq[Math.floor(rnd() * fq.length)]); pool.splice(pool.indexOf(out[0]), 1); }
  while (out.length < QUEST_N && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  return out;
}
function qState_(o, r) {
  if (o.q && o.q.d === day_() && Array.isArray(o.q.ids)) return false;
  o.q = { d: day_(), ids: pickQuests_(r, o), done: [], v: [] };
  return true;
}
function questSync_(r) {
  var o = isleOf_(r);
  if (qState_(o, r)) r[C.isle] = JSON.stringify(o);
}

/* ---------- 工作表 ---------- */
var SHEETS_ = {};
var SS_ = null;
function ss_() { return SS_ || (SS_ = SpreadsheetApp.getActive()); }
function sheet_(name, head) {
  if (SHEETS_[name]) return SHEETS_[name]; // 同一次執行只檢查一次標題列，省下重複讀取
  var sh = ss_().getSheetByName(name);
  var hk = 'hdr:' + name + ':' + hash_(head.join('|')); // 標題列檢查過就記 6 小時（標題改版時 hash 會變，會重新檢查）
  if (!sh) {
    sh = ss_().insertSheet(name);
    if (name === '玩家' || name === '邀請碼') sh.getRange('A:A').setNumberFormat('@'); // 登島碼、邀請碼一律當文字
    cdel_(hk);
  }
  if (!cget_(hk)) {
    var cur = sh.getRange(1, 1, 1, head.length).getValues()[0];
    if (cur.join('|') !== head.join('|')) {
      sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#ffe8a3');
      sh.setFrozenRows(1);
    }
    cput_(hk, 1, 21600);
  }
  SHEETS_[name] = sh;
  return sh;
}
function players_() { return sheet_('玩家', P_HEAD); }
function rows_(sh) {
  var n = sh.getLastRow() - 1;
  return n > 0 ? sh.getRange(2, 1, n, P_HEAD.length).getValues() : [];
}
function find_(rows, code) {
  code = String(code || '').toUpperCase();
  if (!code) return -1;
  for (var i = 0; i < rows.length; i++) if (String(rows[i][C.code]).toUpperCase() === code) return i;
  return -1;
}
/* v221 認證按讚：讚記在島主小島資料 twl {n, by:[按讚人的海島編號]} */
function twlMe_(row, me) { var t = isleOf_(row).twl; return !!(t && Array.isArray(t.by) && me[C.fid] && t.by.indexOf(String(me[C.fid])) >= 0); }
function findFid_(rows, fid) {
  fid = String(fid || '').replace(/[^0-9A-Z]/gi, '').toUpperCase();
  if (!fid) return -1;
  for (var i = 0; i < rows.length; i++) if (String(rows[i][C.fid]).toUpperCase() === fid) return i;
  return -1;
}

/* ---------- 快取（Google CacheService）：留言、造訪紀錄、站長名單 ---------- */
function cget_(k) { try { var v = CacheService.getScriptCache().get(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
function cput_(k, v, sec) { try { CacheService.getScriptCache().put(k, JSON.stringify(v), sec); } catch (e) {} }
function cdel_(k) { try { CacheService.getScriptCache().remove(k); } catch (e) {} }
function ver_(name) { return cget_('ver:' + name) || 0; }
function bump_(name) { cput_('ver:' + name, ver_(name) + 1, 21600); } // 在鎖裡面呼叫，不會同時加

/* ---------- 工具 ---------- */
function day_(offset) {
  return Number(Utilities.formatDate(new Date(Date.now() + (offset || 0) * 86400000), TZ, 'yyyyMMdd'));
}
function num_(v) { v = Math.floor(Number(v)); return isFinite(v) && v >= 0 && v < 1e15 ? v : 0; }
function text_(s, n) {
  s = String(s == null ? '' : s).replace(/[<>\r\n\t]/g, ' ').trim().slice(0, n || 80);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}
/* 留言內容：保留換行（最多連續 2 個），網站顯示時會再跳脫 */
function body_(s, n) {
  s = String(s == null ? '' : s).replace(/\r\n?/g, '\n').replace(/[\t\u0000-\u0008\u000b-\u001f]/g, ' ')
    .replace(/\n{3,}/g, '\n\n').trim().slice(0, n);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}
function plain_(v) { return String(v == null ? '' : v).replace(/^'/, ''); }
function cleanNick_(s) { return String(s || '').replace(/[<>\r\n\t=+@]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12); }
function nickKey_(s) { return String(s).replace(/^'/, '').replace(/\s+/g, '').toLowerCase(); }
function nickTaken_(rows, nick, exceptIdx) {
  var k = nickKey_(nick);
  for (var i = 0; i < rows.length; i++) if (i !== exceptIdx && nickKey_(rows[i][C.nick]) === k) return true;
  return false;
}
function rand_(n) { var s = ''; for (var i = 0; i < n; i++) s += ALPHA.charAt(Math.floor(Math.random() * ALPHA.length)); return s; }
function newCode_(rows) { for (;;) { var c = rand_(6); if (find_(rows, c) < 0) return c; } }
function newFid_(rows) { for (;;) { var c = rand_(5); if (findFid_(rows, c) < 0) return c; } }
function newRow_(code, nick, admin, init, fid) {
  var now = new Date(), r = [];
  for (var i = 0; i < P_HEAD.length; i++) r.push('');
  r[C.code] = code; r[C.nick] = text_(nick, 12); r[C.bal] = init; r[C.earned] = init; r[C.streak] = 0; r[C.last] = 0;
  r[C.first] = now; r[C.seen] = now; r[C.dls] = 0; r[C.admin] = admin ? '是' : ''; r[C.day] = day_();
  r[C.onl] = 0; r[C.rd] = 0; r[C.qa] = 0; r[C.fid] = fid;
  r[C.isle] = JSON.stringify({h:1, fields:1, starterTree:true, starterGuide:0, starterWood:true});
  return r;
}
function list_(v) { return plain_(v).split(',').filter(String); }
/* 今日計數「fruit:2,iron:1」 */
function counts_(v) {
  var o = {};
  plain_(v).split(',').forEach(function (p) { var kv = p.split(':'); if (kv[0]) o[kv[0]] = num_(kv[1]); });
  return o;
}
function countsStr_(o) { return Object.keys(o).map(function (k) { return k + ':' + o[k]; }).join(','); }
function xd_(io) { var t = day_(); if (!io.xd || io.xd.d !== t) io.xd = { d: t, sw: 0, ds: 0, b: {} }; if (!io.xd.b || typeof io.xd.b !== 'object') io.xd.b = {}; return io.xd; }   // 小島資料裡的「今天交易次數」
function bag_(r) { return { fruit: num_(r[C.fruit]), iron: num_(r[C.iron]), wood: num_(r[C.wood]), stone: num_(r[C.stone]) }; }
/* v267 小島上每種神獸的 IV（抽到、換資源時比較用） */
function beastHome_(o) { var m = {}; (o.pets || []).forEach(function (p) { if (isBeast_(p.k)) m[p.k] = ivOf_(p); }); return m; }
function profile_(r) {
  var io = isleOf_(r), pd = day_(), cur = String(dropSlot_());
  return { code: String(r[C.code]), nick: plain_(r[C.nick]), bal: num_(r[C.bal]), earned: num_(r[C.earned]),
    streak: num_(r[C.streak]), admin: r[C.admin] === '是', qa: list_(r[C.qaDone]),
    av: plain_(r[C.av]), fid: String(r[C.fid] || ''), bag: bag_(r), dia: num_(r[C.dia]),
    tres: num_(r[C.tres]), tdia: num_(r[C.tdia]), today: counts_(r[C.gToday]), grd: grdAll_(io), gLast: num_(r[C.gLast]),
    trades: num_(r[C.trades]), tradeMax: TRADE_MAX,
    swaps: io.xd && io.xd.d === pd ? num_(io.xd.sw) : 0, swapMax: SWAP_DAY, diaSells: io.xd && io.xd.d === pd ? num_(io.xd.ds) : 0, diaSellMax: DIA_SELL_DAY,
    buys: io.xd && io.xd.d === pd && io.xd.b ? io.xd.b : {}, buyMax: BUY_DAY, diaBuyMax: DIA_BUY_DAY, bbag: bbagOf_(io), bsell: BEAST_SELL, bsellIv: BEAST_SELL_IV, bcol: bcolOf_(io), bhm: beastHome_(io), bt: btPub_(io), bin: binPub_(io), unread: num_(r[C.unread]), friends: list_(r[C.friends]).length, fl: list_(r[C.friends]).map(String), // fl：好友的好友碼（排行榜標「好友」用）
    veg: io.veg, score: isleScore_(io), ship: io.ship, pg: !!io.pg, starterGuide:io.starterGuide===0?0:1,
    cd: (function () { var m = {}, nw = Date.now(); Object.keys(io.cd).forEach(function (k) { m[k] = Math.ceil((io.cd[k] - nw) / 1000); }); return m; })(),
    open: r[C.open] !== '否', annSeen: num_(r[C.annSeen]), ann: r[C.admin] === '是' || r[C.ann] === '是',
    dr: io.dr && io.dr.d === pd && Array.isArray(io.dr.k)
      ? { c: num_(io.dr.c), g: num_(io.dr.g), k: io.dr.k.filter(function (x) { return x.split(':')[0] === cur; }).map(function (x) { return x.split(':')[1]; }) }
      : { c: 0, g: 0, k: [] },
    drMax: { c: DROP_COIN_DAY, g: DROP_DIA_DAY },
    qs: io.q && io.q.d === pd && Array.isArray(io.q.ids)
      ? io.q.ids.filter(function (id) { return QUESTS[id]; }).map(function (id) { return { id: id, e: QUESTS[id].e, t: QUESTS[id].t, ok: !!QUESTS[id].chk(r, io), got: io.q.done.indexOf(id) >= 0 }; })
      : [],
    qDia: QUEST_DIA, fm: { l: FR_MILE, got: Array.isArray(io.fm) ? io.fm : [] } };
}
function pub_(r) { return { nick: plain_(r[C.nick]), av: plain_(r[C.av]), fid: String(r[C.fid] || '') }; }
function resetDay_(r) {
  var t = day_();
  if (Number(r[C.day]) !== t) {
    r[C.day] = t; r[C.onl] = 0; r[C.rd] = 0; r[C.qa] = 0;
    r[C.gToday] = ''; r[C.trades] = 0; r[C.gifts] = ''; r[C.msgN] = 0; r[C.noteN] = 0;
  }
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function fmt_(d) { return d ? Utilities.formatDate(new Date(d), TZ, 'yyyy/M/d HH:mm') : ''; }

/* ---------- 主程式 ---------- */
function doGet(e) {
  var p = (e && e.parameter) || {};
  var q = {};
  try { q = JSON.parse(p.q || '{}'); } catch (err) { return out_({ ok: false, err: 'bad' }); }
  if (!q.a && p.a) q = p;
  return out_(timed_(q));
}
function doPost(e) {
  var q = {};
  try { q = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return out_({ ok: false, err: 'bad' }); }
  return out_(timed_(q));
}
/* v104 慢動作紀錄：一次請求超過 8 秒，就在「慢動作紀錄」表記下動作名稱與各段花的時間（不記登島碼），用來找出卡住後台的動作 */
var SLOW_MS = 8000, SLOW_HEAD = ['時間', '動作', '總共(ms)', '等寫入鎖(ms)', '讀玩家表(ms)', '佔住鎖(ms)', '結果', '佔住後台的動作'];
var PERF_ = null;
function timed_(q) {
  var t0 = Date.now(); PERF_ = null; PROBE_ = 0; PROBE_MS_ = 0;
  var res = q.a === 'multi' ? multi_(q) : handle_(q), ms = Date.now() - t0;
  if (ms >= SLOW_MS) {
    try {
      var pf = PERF_ || {};
      sheet_('慢動作紀錄', SLOW_HEAD).appendRow([new Date(), String(q.a || ''), ms, pf.wait == null ? '' : pf.wait, pf.read == null ? '' : pf.read, pf.run == null ? '' : pf.run,
        pf.st ? (pf.st === 'busy' ? '忙線（沒排到）' : res && res.ok === false ? '失敗：' + String(res.err || '') : '完成') : '只讀（沒有排隊）', (pf.who || '') + (PROBE_MS_ >= 1000 ? '｜排隊前試讀 ' + PROBE_MS_ + 'ms' : '')]);
    } catch (e) {}
  }
  return res;
}

/* v158 我的小島連續動作一次送：照順序一個一個做（每個各自排鎖、各自檢查，規則跟單獨送完全一樣），遇到失敗就停。
   rs 只放做過的；沒做到的（失敗之後的、忙線的、超過時間的）前台會留在隊伍裡再送。 */
var MULTI_ACT = ['cancel', 'plant', 'pick', 'collect', 'chopwood', 'harvest', 'feed', 'pethome', 'petname', 'pat', 'build', 'gdel', 'rush', 'fish', 'cook', 'job', 'jobdone', 'cxclaim', 'awaken', 'buysand', 'setopen', 'gshield', 'gclaim', 'adopt', 'xbuy', 'xswap', 'trade'];
var MULTI_MAX = 8, MULTI_MS = 6000, MULTI_ON = false;
/* 斷線時瀏覽器會自己把同一個請求再送一次：同一批（同登島碼、同編號 id）只做一次，重送的等第一次做完、拿同一份結果 */
function multi_(q) {
  var id = String(q.id || ''), key = 'mu:' + String(q.code || '').toUpperCase() + ':' + id;
  if (!/^[a-z0-9]{6,24}$/.test(id)) return { ok: false, err: 'bad' };
  var old = cget_(key);
  for (var w = 0; old && old.run && w < 20; w++) { Utilities.sleep(500); old = cget_(key); }
  if (old) return old.run ? { ok: false, err: 'busy' } : old;
  cput_(key, { run: 1 }, 60);
  var res = null;
  try { res = multiRun_(q); } finally { if (res && res.ok) cput_(key, res, 600); else cdel_(key); }
  return res;
}
function multiRun_(q) {
  var l = q.l, t0 = Date.now(), rs = [], p = null, add = 0, isle = null;
  if (!Array.isArray(l) || !l.length || l.length > MULTI_MAX) return { ok: false, err: 'bad' };
  if (l.some(function (x) { return !x || typeof x !== 'object' || MULTI_ACT.indexOf(String(x.a)) < 0; })) return { ok: false, err: 'bad' };
  MULTI_ON = true;
  try {
    for (var i = 0; i < l.length; i++) {
      if (i && Date.now() - t0 > MULTI_MS) break;
      var it = l[i], j; it.code = q.code;
      try { j = handle_(it); } catch (e) { if (!i) throw e; j = { ok: false, err: 'bad' }; }
      if (!j.ok && (j.err === 'busy' || j.err === 'nocode')) { if (!i) return j; break; }
      if (j.p) { if (p && p.gpend != null && j.p.gpend == null) j.p.gpend = p.gpend; p = j.p; delete j.p; }
      if (j.island) { isle = j.island; delete j.island; }
      add += num_(j.add); rs.push(j);
      if (!j.ok) break;
    }
  } finally { MULTI_ON = false; }
  var out = { ok: true, add: add, rs: rs };
  if (p) out.p = p;
  if (isle) out.island = isle;
  return out;
}

function handle_(q) {
  SHEETS_ = {};
  var a = String(q.a || '');
  if (a === 'top') return top_(q);
  if (a === 'twtop') return twTop_(q);
  if (a === 'twgt') return twGuest_(q.fl);   // v239 訪客試打五行塔（v341 第 1～10 層）：只出題（不用登島、不寫試算表）
  if (a === 'twcv') return twcVerify_(q);   // v191 查驗技能認證編號：只讀   // v149 五行塔週榜：只讀
  if (a === 'cmst') return q.open ? cmOpen_() : cmState_(q);   // v307 CAD 闖關島
  if (a === 'cmach') return cmFriend_(q);
  if (a === 'cmtop') return cmTop_(q);   // v314 闖關排行榜：只讀
  if (a === 'cmcv') return cmVerify_(q);
  if (a === 'cwtop') return cwTop_(q);   // v97 能力試煉排行榜：只讀
  if (a === 'cwgt') return cwGuestPaper_(q);   // v116 旅人試考：出題（不用登島、不寫試算表）
  if (a === 'cwgs') return cwGuestSubmit_(q);   // v116 旅人試考：交卷（成績不上榜）
  if (a === 'visitors') return { ok: true, v: visitors_(String(q.isle || '')) };
  if (a === 'visall') return { ok: true, vs: visStats_() };
  if (a === 'msgs') return msgs_(q);
  if (a === 'mimg') return msgImg_(q);   // v59 讀留言圖片：只讀、不排隊等鎖
  if (a === 'nimg') return noteImg_(q);  // v80 讀悄悄話圖片：要登島，而且只有寄件人、收件人讀得到
  if (a === 'anns') return anns_();
  if (a === 'glog') return glog_(q);   // v157 守護獎勵紀錄：只讀、不排隊等鎖
  if (a === 'voyage') return voyage_();
  if (a === 'drops') return dropsPub_();
  if (a === 'isl') return islLite_();
  if (a === 'guards') { var gpc = cget_('guardsPub'); if (gpc) return { ok: true, guards: gpc, now: Date.now() }; var gpv = guardPub_(guardsGet_(), Date.now()); cput_('guardsPub', gpv, 60); return { ok: true, guards: gpv, now: Date.now() }; }   // v84
  if (a === 'island' && !q.fid) return islandOwn_(q); // 看自己的小島：只讀、不排隊等鎖，快很多
  if (a === 'friends') { // 好友清單：只讀、不排隊等鎖
    var fRows = rows_(players_()), fi = find_(fRows, q.code);
    if (fi < 0) return { ok: false, err: 'nocode' };
    var fr0 = fRows[fi]; resetDay_(fr0);
    return { ok: true, add: 0, friends: friendsOf_(fRows, fr0), p: profile_(fr0) };
  }
  if (a === 'unread') { // v77 網頁每 60 秒問一次有沒有新悄悄話：只讀、不排隊等鎖
    var uRows = rows_(players_()), ui = find_(uRows, q.code);
    if (ui < 0) return { ok: false, err: 'nocode' };
    return { ok: true, unread: num_(uRows[ui][C.unread]) };
  }
  if (a === 'island' && q.fid) { var fv = islandVisit_(q); if (fv) return fv; } // 參觀別人的島：同樣只讀（訪客紀錄由前台另外送 a:'isvisit'）
  probe_();
  var lock = LockService.getScriptLock(), lk0 = Date.now();
  /* v75：排不到寫入鎖就回 busy（什麼都還沒寫，前台可以放心自動重試），不再丟例外變成「網路不穩」 */
  if (!lock.tryLock(LOCK_WAIT)) { logAct_(a, 'busy', Date.now() - lk0, 0); lockWho_(); return { ok: false, err: 'busy' }; }
  var lk1 = Date.now(); logAct_(a, 'start', lk1 - lk0, 0);
  cput_('lockwho', [String(a), lk1], 21600);   // v105 記下現在是誰佔住寫入鎖（最後一個拿到鎖的就是目前佔住的）   // 先記一筆：萬一這次卡到 6 分鐘被強制停掉，也看得出是哪個動作
  try {
    var sh = players_();
    var rows = rows_(sh);
    PERF_ = { read: Date.now() - lk1 };   // v104 讀整張玩家表花多久

    if (a === 'reg') {
      var nick = cleanNick_(q.nick);
      if (nick.length < 2) return { ok: false, err: 'short' };
      if (RESERVED.test(nick)) return { ok: false, err: 'reserved' };
      var invRow = -1, invSh = null, invUsed = 0, invWho = '';
      if (INVITE_ON) {
        var ik = invKey_(q.inv);
        if (!ik) return { ok: false, err: 'noinv' };
        invSh = sheet_('邀請碼', INV_HEAD);
        var iv = invSh.getLastRow() > 1 ? invSh.getRange(2, 1, invSh.getLastRow() - 1, INV_HEAD.length).getValues() : [];
        for (var iq = 0; iq < iv.length; iq++) if (invKey_(iv[iq][0]) === ik) { invRow = iq + 2; break; }
        if (invRow < 0) return { ok: false, err: 'badinv' };
        var ir = iv[invRow - 2], icap = num_(ir[1]) || INV_CAP;
        invUsed = num_(ir[2]); invWho = String(ir[3] || '');
        if (invUsed >= icap) return { ok: false, err: 'invfull' };
      }
      if (nickTaken_(rows, nick, -1)) return { ok: false, err: 'taken' };
      var row = newRow_(newCode_(rows), nick, false, Math.min(CAP.qa, num_(q.init)), newFid_(rows));
      sh.appendRow(row);
      if (invRow > 0) {
        invSh.getRange(invRow, 3, 1, 2).setValues([[invUsed + 1, (invWho ? invWho + '、' : '') + nick + '（' + row[C.fid] + '）']]);
      }
      return { ok: true, p: profile_(row) };
    }
    if (a === 'isles' && !q.code) return { ok: true, isles: islesPub_(isles_(), null) };

    var i = find_(rows, q.code);
    if (i < 0) return { ok: false, err: 'nocode' };
    migrate78_(sh, rows);   // v78：只跑一次
    mig99_(sh, rows);   // v99：拿掉燈籠、長椅，全額退材料（只跑一次）
    ann83_();   // v83：新玩法公告貼到留言碼頭（只貼一次）
    ann85_();   // v85：編輯更新新玩法公告（只做一次）
    ann86_();   // v86：公告拿掉分類選單那行（只做一次）
    ann88_();   // v88：公告加上指令百科島（只做一次）
    ann89_();   // v89：公告的立即完成改成依剩餘時間計價（只做一次）
    ann96_();   // v96：公告的指令百科島改成能力試煉說法（只做一次）
    var r = rows[i];
    if (!r[C.fid]) r[C.fid] = newFid_(rows);
    resetDay_(r);
    questSync_(r);
    var cmDrew = 0;   // v307 這次真的抽了一顆扭蛋（重送不算）
    var touched = {}; // 一起被改到的其他玩家（加好友、送禮、悄悄話）
    giftSweep_(rows, i, touched);   // v78：過期的神獸贈禮退回
    var me = profile_(r);
    var res = { ok: true, add: 0 };
    /* 商店請求識別碼與交易結果一起存入玩家資料，同一請求重送不重複扣款。 */
    var shopId = String(q.tx || ''), shopOp = a === 'xbuy' || a === 'xswap' || a === 'trade', shopSig = '', shopRecords = null;
    if (shopOp && shopId) {
      if (!/^[A-Za-z0-9_-]{12,80}$/.test(shopId)) return {ok:false,err:'bad',p:me};
      shopSig = JSON.stringify([a,String(q.k||''),String(q.f||''),String(q.t||''),num_(q.n)]);
      var shopData = isleOf_(r), allShopRecords = Array.isArray(shopData.shopReceipts) ? shopData.shopReceipts : [];
      var priorShop = allShopRecords.find(function(x){return x.id === shopId});
      if (priorShop) { if (priorShop.sig !== shopSig) return {ok:false,err:'bad',p:me}; return {ok:true,add:0,replayed:true,p:me}; }
      var shopTime = parseInt(shopId.split('-').pop(),36);
      if (!isFinite(shopTime) || Math.abs(Date.now()-shopTime) > 86400000) return {ok:false,err:'expired',p:me};
      shopRecords = allShopRecords.filter(function(x){return num_(x.time) >= Date.now()-86400000});
    }

    if (a === 'starterguide') {
      var guideIsland=isleOf_(r); if (guideIsland.starterGuide===0) guideIsland.starterGuide=1;
      r[C.isle]=JSON.stringify(guideIsland);
    } else if (a === 'betstatus' || a === 'betplay') {
      var betIsland=isleOf_(r), betDay=day_(), bets=betIsland.bets||{};
      if (bets.d!==betDay) bets={d:betDay,slot:0,rps:0,rs:0,rt:PLAY_RESET,nx:Array.isArray(bets.nx)?bets.nx:[],receipts:Array.isArray(bets.receipts)?bets.receipts.slice(-100):[]};
      if (bets.rt!==PLAY_RESET) { bets.slot=0; bets.rt=PLAY_RESET; }   // 只重置拉霸，猜拳次數與連勝不動
      if (!Array.isArray(bets.receipts)) bets.receipts=[];
      if (a==='betplay'&&q.kind==='slot') {   // v237 拉霸：sv 3 以上用 pl=[[id, 預抽編號]…] 一次送好幾局；舊網頁一次一局
        if (Array.isArray(q.pl)) {
          if (!q.pl.length||q.pl.length>10) return {ok:false,err:'bad',p:me};
          res.rs=q.pl.map(function(x){x=Array.isArray(x)?x:[];var one=slotPlay_(r,betIsland,bets,String(x[0]||''),String(x[1]||''));one.id=x[0];return one;});
        } else { var s1=slotPlay_(r,betIsland,bets,String(q.id||'')); if(s1.err) return {ok:false,err:s1.err,p:me}; res.bet=s1.bet; }
      } else if (a==='betplay') {
        var bt=String(q.kind||''),bid=String(q.id||''),choice=String(q.choice||'');
        if (bt!=='rps'||! /^[A-Za-z0-9_-]{12,80}$/.test(bid)||['rock','paper','scissors'].indexOf(choice)<0) return {ok:false,err:'bad',p:me};
        var existing=bets.receipts.find(function(x){return x.id===bid});
        if (existing) { if(existing.kind!==bt) return {ok:false,err:'bad',p:me}; res.bet=existing.result; }
        else {
          var betTime=parseInt(bid.split('-').pop(),36);if(!isFinite(betTime)||Math.abs(Date.now()-betTime)>86400000) return {ok:false,err:'expired',p:me};
          if (num_(bets[bt])>=10) return {ok:false,err:'betmax',p:me};
          if (num_(r[C.bal])<1) return {ok:false,err:'nocoin',p:me};
          var roll=[],paid=0,result='',streak=null;
          {
            /* v58：贏 3 枚，連勝加倍（3、6、12，最多 24）；平手回 1 枚、連勝保留；輸了連勝歸 0 */
            var hands=['rock','paper','scissors'],cpu=hands[Math.floor(Math.random()*3)],player=hands.indexOf(choice),op=hands.indexOf(cpu),rs=num_(bets.rs);
            if(player===op){paid=1;result='平手';}
            else if((player-op+3)%3===1){paid=Math.min(RPS_MAX,RPS_WIN*Math.pow(2,rs));rs++;result='獲勝';}
            else {rs=0;result='落敗';}
            bets.rs=rs;streak=rs;roll=[choice,cpu];
          }
          r[C.bal]=num_(r[C.bal])-1+paid;r[C.earned]=num_(r[C.earned])+Math.max(0,paid-1);bets[bt]=num_(bets[bt])+1;
          res.bet={kind:bt,roll:roll,paid:paid,result:result,streak:streak};
          var xrp=xShard_(betIsland,result==='獲勝'?XSH_RPS_WIN:XSH_RPS_LOSE);if(xrp)res.bet.xshard=xrp;
          if(bt==='rps'&&Math.random()<(RPS_DROP[result]||0))res.bet.drop=gameDrop_(betIsland,r,'rps');   // v343
          bets.receipts.push({id:bid,kind:bt,result:res.bet});if(bets.receipts.length>100)bets.receipts=bets.receipts.slice(-100);
        }
      }
      if(num_(q.sv)>=3){var nxn=slotFill_(bets);res.nx=bets.nx.slice(0,nxn).map(function(n){return {q:n.q,bet:slotBet_(n)}});}   // v237 今天剩下幾局的預抽結果
      betIsland.bets=bets;r[C.isle]=JSON.stringify(betIsland);res.betstats={slot:10-num_(bets.slot),rps:10-num_(bets.rps),rs:num_(bets.rs)};
    } else if (a === 'gacha') {
      /* 扭蛋島：q.id 有值就抽一次（同一個 id 重送只回原結果），沒有 id 只回今天剩幾次 */
      var gIsle=isleOf_(r), gDay=day_(), ga=gIsle.gacha||{};
      if (ga.d!==gDay) ga={d:gDay,n:0,rt:PLAY_RESET,receipts:Array.isArray(ga.receipts)?ga.receipts.slice(-50):[]};
      if (ga.rt!==PLAY_RESET) { ga.n=0; ga.rt=PLAY_RESET; }
      if (!Array.isArray(ga.receipts)) ga.receipts=[];
      gIsle.pets=Array.isArray(gIsle.pets)?gIsle.pets:[];
      var gid=String(q.id||'');
      if (gid) {
        if (!/^[A-Za-z0-9_-]{12,80}$/.test(gid)) return {ok:false,err:'bad',p:me};
        var gOld=ga.receipts.find(function(x){return x.id===gid});
        if (gOld) res.gacha=gOld.result;
        else {
          var gTime=parseInt(gid.split('-').pop(),36);if(!isFinite(gTime)||Math.abs(Date.now()-gTime)>86400000) return {ok:false,err:'expired',p:me};
          var gUseB=num_(ga.n)>=GACHA_DAY;   // v179 每天的次數用完，改用暗棋島贏來的次數
          if (gUseB&&num_(gIsle.gb)<1) return {ok:false,err:'gachamax',p:me};
          if (num_(r[C.bal])<GACHA_COST) return {ok:false,err:'nocoin',p:me};
          r[C.bal]=num_(r[C.bal])-GACHA_COST;
          var gr=gachaGive_(r,gIsle,'gacha',GACHA_COST);
          if (gUseB) gIsle.gb=num_(gIsle.gb)-1; else ga.n=num_(ga.n)+1;
          res.gacha=gr; cmDrew=1;
          ga.receipts.push({id:gid,result:gr,t:Date.now()});if(ga.receipts.length>50)ga.receipts=ga.receipts.slice(-50);
        }
      }
      gIsle.gacha=ga;r[C.isle]=JSON.stringify(gIsle);res.gachaLeft=Math.max(0,GACHA_DAY-num_(ga.n))+num_(gIsle.gb);res.gachaBonus=num_(gIsle.gb);res.gachaCost=GACHA_COST;
      res.gachaLog=ga.receipts.slice(-6).reverse().map(function(x){return x.result});res.bn=bnews_();
    } else if (a === 'bsell') {
      /* 商店島：收藏裡的一隻神獸換資源 */
      /* v168 前端帶 iv、aff：位置上不是玩家選的那一隻就不換；帶 cid：同一筆重送只換一次 */
      var skey=msgKey_(q), sdone=skey?cget_(skey):null;
      if (sdone) res.sold=sdone; else {
      var sIsle=isleOf_(r), sk=String(q.k||''), scol=bcolOf_(sIsle), sarr=scol[sk]||[];
      if (!sarr.length) return {ok:false,err:'nobeast',p:me};
      var sidx=q.i!=null&&q.i!==''?Math.floor(num_(q.i)):lowIdx_(sarr);
      if (sidx<0||sidx>=sarr.length) return {ok:false,err:'bad',p:me};
      if (q.iv==null) return {ok:false,err:'shoponly',p:me};   // v237 只有商店島能換資源（舊的試煉島網頁不帶 iv）
      if (num_(q.iv)!==sarr[sidx].iv||num_(q.aff)!==sarr[sidx].aff) return {ok:false,err:'nobeast',p:me};
      var sold=sarr.splice(sidx,1)[0], sgot={}; bcolSet_(sIsle,scol);
      for (var bs in BEAST_SELL) { sgot[bs]=BEAST_SELL[bs]+(bs==='dia'?0:sold.iv*BEAST_SELL_IV); r[BAG_COL[bs]]=num_(r[BAG_COL[bs]])+sgot[bs]; }
      r[C.isle]=JSON.stringify(sIsle); res.sold={k:sk,iv:sold.iv,got:sgot};
      if (skey) cput_(skey,res.sold,600);
      }
    } else if (a === 'bgift') {
      /* 送一隻收藏的神獸給好友（不算每天送禮的次數）。v78：先放進對方的「待接收」，對方選住進小島／收藏起來，或婉拒退回 */
      var bk2=String(q.k||''), jb=findFid_(rows, q.fid);
      if (!ANIMALS[bk2]||!ANIMALS[bk2].beast||jb<0||jb===i) return {ok:false,err:'bad',p:me};
      var bfid=String(rows[jb][C.fid]);
      if (list_(r[C.friends]).indexOf(bfid)<0) return {ok:false,err:'notfriend',p:me};
      var myIsle=isleOf_(r), mcol=bcolOf_(myIsle), marr=mcol[bk2]||[];
      if (!marr.length) return {ok:false,err:'nobeast',p:me};
      var fIsle=isleOf_(rows[jb]), fbin=binOf_(fIsle);
      if (fbin.length>=BIN_MAX) return {ok:false,err:'binfull',p:me};
      var midx=q.i!=null&&q.i!==''?Math.floor(num_(q.i)):lowIdx_(marr);
      if (midx<0||midx>=marr.length) return {ok:false,err:'bad',p:me};
      if (q.iv!=null&&(num_(q.iv)!==marr[midx].iv||num_(q.aff)!==marr[midx].aff)) return {ok:false,err:'nobeast',p:me};
      var mgive=marr.splice(midx,1)[0], gid='G'+Date.now().toString(36).toUpperCase()+Math.floor(Math.random()*46656).toString(36).toUpperCase(), gnow=Date.now();
      bcolSet_(myIsle,mcol); boutOf_(myIsle).push({id:gid,to:bfid,k:bk2,t:gnow}); r[C.isle]=JSON.stringify(myIsle);
      fbin.push({id:gid,k:bk2,iv:mgive.iv,aff:num_(mgive.aff),aw:mgive.aw?1:0,sh:mgive.sh?1:0,from:String(r[C.fid]),nick:plain_(r[C.nick]),t:gnow}); rows[jb][C.isle]=JSON.stringify(fIsle);
      rows[jb][C.unread]=num_(rows[jb][C.unread])+1; touched[jb]=1;
      giftNote_(r, rows[jb], '🐲 想送你一隻神獸「'+ANIMALS[bk2].name+'」（IV '+mgive.iv+'）！打開背包的「🐲 待接收的神獸」，選擇住進小島或收藏起來（'+BGIFT_DAYS+' 天內沒回應會退回）。');
      res.friends=friendsOf_(rows, r); res.bgift={k:bk2,to:'wait'};
    } else if (a === 'bin') {
      /* v78 收禮人處理待接收的神獸：pet＝住進小島、bag＝收藏起來、no＝婉拒（退回送的人的收藏）。都不影響試煉難度 */
      var nI=isleOf_(r), nb=binOf_(nI), nid=String(q.id||''), ndo=String(q.do||''), nx=-1;
      if (['pet','bag','no'].indexOf(ndo)<0) return {ok:false,err:'bad',p:me};
      nb.forEach(function(g,z){if(g.id===nid)nx=z});
      if (nx<0) return {ok:false,err:'nogift',p:me};
      var ng=nb.splice(nx,1)[0], njs=findFid_(rows,ng.from), nwhere=ndo, nname=ANIMALS[ng.k].name;
      if (ndo==='pet') { var nl0=twLost_(nI,ng.k); nwhere=beastPlace_(nI,ng.k,num_(ng.iv),ng.aff,ng); twKeep_(nI,ng.k,nl0); } else if (ndo==='bag') colPut_(nI,ng.k,num_(ng.iv),ng.aff,ng);
      if (njs>=0 && njs!==i) {
        var nso=isleOf_(rows[njs]); nso.bout=boutOf_(nso).filter(function(b){return b.id!==ng.id});
        if (ndo==='no') colPut_(nso,ng.k,num_(ng.iv),ng.aff,ng);
        rows[njs][C.isle]=JSON.stringify(nso); rows[njs][C.unread]=num_(rows[njs][C.unread])+1; touched[njs]=1;
        giftNote_(r, rows[njs], ndo==='no'?'↩️ 婉拒了你送的神獸「'+nname+'」，已退回你的神獸收藏。':'🙏 收下了你送的神獸「'+nname+'」'+(ndo==='pet'?'，讓牠住進小島了！':'，放進神獸收藏了。'));
      }
      r[C.isle]=JSON.stringify(nI); res.bin={k:ng.k,name:nname,iv:num_(ng.iv),to:nwhere}; res.island=islePub_(r,true);
    } else if (a === 'trial') {
      /* v62 神獸試煉島關卡結算：網頁回報答對幾題（0～8），伺服器決定掉不掉碎片／神獸果；同一個 id 重送只回原結果 */
      var tIsle=isleOf_(r), tb=btOf_(tIsle), tid=String(q.id||'');
      if (!/^[A-Za-z0-9_-]{12,80}$/.test(tid)) return {ok:false,err:'bad',p:me};
      var tOld=tb.receipts.find(function(x){return x.id===tid});
      if (tOld) res.trial=tOld.result;
      else {
        var tTime=parseInt(tid.split('-').pop(),36);if(!isFinite(tTime)||Math.abs(Date.now()-tTime)>86400000) return {ok:false,err:'expired',p:me};
        var tright=Math.floor(num_(q.right));if(tright<0||tright>8) return {ok:false,err:'bad',p:me};
        if (Date.now()-num_(tb.lt)<BT_GAP) return {ok:false,err:'gamecool',wait:BT_GAP-(Date.now()-num_(tb.lt)),p:me};   // v69：告訴網頁還要等幾毫秒
        var tch=tright>=8?100:tright>=7?60:tright>=5?30:0, tres={right:tright,shard:null,fruit:0,chance:tch};
        if (tch && num_(tb.st)<BT_SHARD_DAY && Math.random()*100<tch) {
          var tk=BEASTS[Math.floor(Math.random()*BEASTS.length)], tp=partRoll_();
          tb.sh[tk+'.'+tp]=num_(tb.sh[tk+'.'+tp])+1; tb.st=num_(tb.st)+1; tres.shard={k:tk,p:tp,name:ANIMALS[tk].name};
        } else if (tch && num_(tb.st)>=BT_SHARD_DAY) tres.full=1;
        var tfr=tright>=8?2:tright>=5?1:0; tfr=Math.max(0,Math.min(tfr,BT_FRUIT_DAY-num_(tb.ft)));
        if (tfr) { tb.fr+=tfr; tb.ft=num_(tb.ft)+tfr; tres.fruit=tfr; }
        tb.lt=Date.now(); tb.receipts.push({id:tid,result:tres}); res.trial=tres;
      }
      r[C.isle]=JSON.stringify(tIsle);
    } else if (a === 'forge') {
      /* v62 合成：同一隻神獸的頭身腳各一片；成功率 40%，失敗一次 +20%（最多 3 次失敗必成功） */
      var fI=isleOf_(r), fb=btOf_(fI), fk=String(q.k||''), fxid=String(q.id||'');
      if (BEASTS.indexOf(fk)<0||!/^[A-Za-z0-9_-]{12,80}$/.test(fxid)) return {ok:false,err:'bad',p:me};
      var fOld=fb.receipts.find(function(x){return x.id===fxid});
      if (fOld) res.forge=fOld.result;
      else {
        var fTime=parseInt(fxid.split('-').pop(),36);if(!isFinite(fTime)||Math.abs(Date.now()-fTime)>86400000) return {ok:false,err:'expired',p:me};
        if (!BT_PARTS.every(function(pp){return num_(fb.sh[fk+'.'+pp])>0})) return {ok:false,err:'noshard',p:me};
        BT_PARTS.forEach(function(pp){fb.sh[fk+'.'+pp]=num_(fb.sh[fk+'.'+pp])-1;if(!fb.sh[fk+'.'+pp])delete fb.sh[fk+'.'+pp]});
        var frate=Math.min(100,BT_FORGE+BT_PITY*num_(fb.pity[fk])), fwin=Math.random()*100<frate, fres={k:fk,name:ANIMALS[fk].name,rate:frate,win:fwin};
        if (fwin) { fb.pity[fk]=0; var fd=Math.min(5,earnN_(fb)+1), fiv=ivTrial_(fd), fw=beastGive_(fI,fk,fiv,0); fb.earn[fk]=1; fres.iv=fiv; fres.d=fd; fres.floor=ivFloor_(fd); fres.where=fw; bnewsAdd_(r[C.nick],fk,fw!=='pet','trial',fiv); }   // v78：IV 依難度保底、記成自己召喚的
        else { fb.pity[fk]=num_(fb.pity[fk])+1; fres.next=Math.min(100,BT_FORGE+BT_PITY*fb.pity[fk]); }
        fb.receipts.push({id:fxid,result:fres}); res.forge=fres;
      }
      r[C.isle]=JSON.stringify(fI); res.island=islePub_(r,true);
    } else if (a === 'bfeed') {
      /* v62 餵神獸果：親密度 +5，每隻神獸每天最多 2 次，Lv10 封頂；v296 一次要的顆數看等級（BT_FRUIT_NEED） */
      var bI=isleOf_(r), bfb=btOf_(bI), bp=null;
      (bI.pets||[]).forEach(function(pp){if(pp.id===String(q.id||''))bp=pp});
      if (!bp||!isBeast_(bp.k)) return {ok:false,err:'bad',p:me};
      if (petLv_(bp)>=BEAST_LV_MAX) return {ok:false,err:'maxed',p:me};
      var bfc=BT_FRUIT_NEED[petLv_(bp)]||1;
      if (bfb.fr<bfc) return {ok:false,err:'nobfruit',need:bfc,p:me};
      if (num_(bp.bfd)!==day_()) { bp.bfd=day_(); bp.bfn=0; }
      if (num_(bp.bfn)>=BT_FEED_DAY) return {ok:false,err:'bfedmax',p:me};
      bfb.fr-=bfc; bp.bfn=num_(bp.bfn)+1; bp.aff=num_(bp.aff)+BT_FRUIT_AFF;
      r[C.isle]=JSON.stringify(bI); res.island=islePub_(r,true); res.bfed={id:bp.id,lv:petLv_(bp),aff:num_(bp.aff),cost:bfc};
    } else if (a === 'bswap') {
      /* v62 收藏裡的某一隻換上小島，原本在小島的那隻進收藏（IV、親密度各自跟著走） */
      var wI=isleOf_(r), wk=String(q.k||''), wcol=bcolOf_(wI), warr=wcol[wk]||[], wi=Math.floor(num_(q.i)), wp=null;
      (wI.pets||[]).forEach(function(pp){if(pp.k===wk)wp=pp});
      if (wi<0||wi>=warr.length) return {ok:false,err:'bad',p:me};
      if (q.iv!=null&&(num_(q.iv)!==warr[wi].iv||num_(q.aff)!==warr[wi].aff)) return {ok:false,err:'nobeast',p:me};   // v237 位置上不是玩家選的那一隻就不換
      var wl=twLost_(wI,wk);
      if (!wp) { var wput=warr.splice(wi,1)[0]; bcolSet_(wI,wcol); beastPlace_(wI,wk,ivOf_(wput),wput.aff,wput); twKeep_(wI,wk,wl); r[C.isle]=JSON.stringify(wI); res.island=islePub_(r,true); }   // v79：小島上沒有這種 → 直接住上去
      else {
      var wit=warr[wi]; warr[wi]=bflags_({iv:ivOf_(wp),aff:num_(wp.aff)},wp); wp.iv=wit.iv; wp.aff=num_(wit.aff); bflags_(wp,wit); bcolSet_(wI,wcol); twKeep_(wI,wk,wl);   // v115 覺醒、異色跟著各自的神獸走
      r[C.isle]=JSON.stringify(wI); res.island=islePub_(r,true); }
    } else if (a === 'binherit') {
      return {ok:false,err:'noinherit',p:me};   // v237 取消親密度傳承（v114）：神獸只有在商店島交易才會消失
    } else if (a === 'bstash') {
      /* v79 小島上的神獸收進收藏（IV、親密度跟著走），之後可以送好友、換資源，或再換上小島 */
      var kI=isleOf_(r), kp=null, kx=-1;
      (kI.pets||[]).forEach(function(pp,z){if(pp.id===String(q.id||'')){kp=pp;kx=z}});
      if (!kp||!isBeast_(kp.k)) return {ok:false,err:'bad',p:me};
      var kl=twLost_(kI,kp.k); kI.pets.splice(kx,1); colPut_(kI,kp.k,ivOf_(kp),kp.aff,kp); twKeep_(kI,kp.k,kl);
      r[C.isle]=JSON.stringify(kI); res.bstash={k:kp.k,name:ANIMALS[kp.k].name}; res.island=islePub_(r,true);
    } else if (/^cm(go|end|gem|send|fr|join)$/.test(a)) {   // v307 CAD 闖關島
      var cmE = cmAct_(a, q, rows, r, res, touched); if (cmE) return { ok: false, err: cmE, p: me, cm: cmPub_(r, isleOf_(r)) };
    } else if (a === 'login' || a === 'me') {
      // 只回傳資料
    } else if (a === 'daily') {
      try { cwSettle_(r, rows, res); } catch (e) {}   // v122 上週能力試煉名次獎勵
      try { twSettle_(r, rows, res); } catch (e) {}   // v149 上週五行塔名次獎勵
      try { cadSettle_(r, rows, res); } catch (e) {}   // v150 上週 CAD 總積分名次獎勵
      try { cmSettle_(r, rows, res); } catch (e) {}   // v352 上週闖關島前 3 名送隨機物資
      try { topFix_(rows); } catch (e) {}   // v353
      try { bmNotice_(r); } catch (e) {}   // v238 已經滿級的補送通知（每人一次）
      var t = day_();
      if (Number(r[C.last]) !== t) {
        r[C.streak] = Number(r[C.last]) === day_(-1) ? num_(r[C.streak]) + 1 : 1;
        r[C.last] = t;
        res.add = Math.min(DAILY + (r[C.streak] - 1), DAILY_MAX);
        if (num_(r[C.streak]) % 7 === 0) { r[C.dia] = num_(r[C.dia]) + STREAK_DIA; r[C.tdia] = num_(r[C.tdia]) + STREAK_DIA; res.sdia = STREAK_DIA; }   // v109
      }
    } else if (a === 'earn') {
      var k = String(q.k || '');
      var col = KIND_COL[k];
      if (col == null) return { ok: false, err: 'bad' };
      if (k === 'qa') {
        // 每座問答島每個帳號只能拿一次（不論用哪台裝置）
        var key = String(q.key || '').replace(/[^0-9a-z_-]/gi, '').slice(0, 12);
        var doneList = list_(r[C.qaDone]);
        if (!key || doneList.indexOf(key) >= 0) return { ok: true, add: 0, p: me };
        doneList.push(key);
        r[C.qaDone] = doneList.join(',');
      }
      if (num_(r[col]) < CAP[k]) { r[col] = num_(r[col]) + 1; res.add = 1; }
    } else if (a === 'gameplay') {
      var gk = String(q.game || ''), gsc = Math.floor(num_(q.score));
      if (!GAME_KEYS[gk] || gsc < 0 || gsc > 1000000) return { ok: false, err: 'bad', p: me };
      var gx = isleOf_(r), gnow = Date.now(), gtd = day_();
      if (!gx.gm || gx.gm.d !== gtd) gx.gm = { d: gtd, quick: 0, runner: 0, t: {}, receipts:gx.gm && Array.isArray(gx.gm.receipts)?gx.gm.receipts.slice(-100):[] };
      if (!gx.gm.t) gx.gm.t = {};
      var grid=String(q.id||'');
      if(grid && !/^[A-Za-z0-9_-]{12,80}$/.test(grid)) return {ok:false,err:'bad',p:me};
      gx.gm.receipts=Array.isArray(gx.gm.receipts)?gx.gm.receipts:[];
      var grOld=grid&&gx.gm.receipts.find(function(x){return x.id===grid});
      if(grOld){if(grOld.kind!==gk) return {ok:false,err:'bad',p:me};return {ok:true,p:me,game:grOld.result};}
      if(grid){var grTime=parseInt(grid.split('-').pop(),36);if(!isFinite(grTime)||Math.abs(Date.now()-grTime)>86400000) return {ok:false,err:'expired',p:me};}
      var gcoin = gsc >= GAME_T[2] ? 3 : gsc >= GAME_T[1] ? 2 : gsc >= GAME_T[0] ? 1 : 0;
      if (gnow - num_(gx.gm.t[gk]) < GAME_GAP) { if(grid) return {ok:false,err:'gamecool',p:me}; gcoin = 0; }      // 連著亂送太快不算
      gcoin = Math.max(0, Math.min(gcoin, GAME_DAY - num_(gx.gm[gk])));
      gx.gm.t[gk] = gnow; gx.gm[gk] = num_(gx.gm[gk]) + gcoin;
      res.game = { got: gcoin, left: GAME_DAY - gx.gm[gk], day: GAME_DAY, t: GAME_T };
      if (gcoin) { var gxs = xShard_(gx, XSH_GAME); if (gxs) res.game.xshard = gxs; }   // v219 指令小遊戲
      if(grid){gx.gm.receipts.push({id:grid,kind:gk,result:res.game});if(gx.gm.receipts.length>100)gx.gm.receipts=gx.gm.receipts.slice(-100)}
      r[C.isle] = JSON.stringify(gx);
      if (gcoin) res.add = gcoin;
    } else if (a === 'bq') {   // v172 暗棋島：st 查今天剩幾局、start 發牌並先扣押注、end 重下一遍再結算
      var bqx = isleOf_(r), bqd = day_(), bq = bqx.bq && typeof bqx.bq === 'object' ? bqx.bq : {}, bop = String(q.op || '');
      if (bq.d !== bqd) { bq.d = bqd; bq.n = 0; }
      if (!bq.rec || typeof bq.rec !== 'object') { bq.rec = { 3: [0, 0, 0], 4: [0, 0, 0], 5: [0, 0, 0] }; bq.ow = num_(bq.w); }   // v356 對戰戰績：每個等級 [勝, 敗, 和]，只算押金幣的局；ow＝以前贏的局數（沒有分等級）
      var bqRec = function (lv, i) { if (!Array.isArray(bq.rec[lv])) bq.rec[lv] = [0, 0, 0]; bq.rec[lv][i] = num_(bq.rec[lv][i]) + 1; };
      if (bq.d3 !== bqd) { bq.d3 = bqd; bq.u = 0; bq.dl = {}; }
      if (!bq.dl || typeof bq.dl !== 'object') { bq.dl = {}; for (var bdi = 0; bdi < num_(bq.u); bdi++) bq.dl[3 + bdi] = 1; }   // v220 今天下過哪些等級（舊資料依序換算）
      if (bop === 'start') {
        var blv = Math.floor(num_(q.lv)), bid = String(q.id || '');
        if (!(blv >= 3 && blv <= 5) || !/^[A-Za-z0-9_-]{12,80}$/.test(bid)) return { ok: false, err: 'bad', p: me };
        if (bq.g && bq.g.id === bid) res.bq = { gid: bid, deck: bq.g.deck, lv: bq.g.lv, f: num_(bq.g.f), cpu: bq.g.cpu, h: bq.g.h };   // 同一個請求重送：不重複扣
        else {
          var bqt = parseInt(bid.split('-').pop(), 36);
          if (!isFinite(bqt) || Math.abs(Date.now() - bqt) > 86400000) return { ok: false, err: 'expired', p: me };
          if (num_(bq.u) >= BQ_DAY) return { ok: false, err: 'bqmax', p: me };
          if (bq.dl[blv]) return { ok: false, err: 'bqdone', lv: blv, p: me };   // v220 順序自由，每個等級每天押 1 局
          if (num_(r[C.bal]) < BQ_STAKE[blv]) return { ok: false, err: 'nocoin', p: me };
          var bhd = ['rock', 'paper', 'scissors'].indexOf(String(q.h || '')), bcp = bhd < 0 ? -1 : Math.floor(Math.random() * 3);   // v343 先猜拳：贏的先翻；沒送猜拳的舊頁面照舊玩家先
          if (bhd >= 0 && bcp === bhd) res.bq = { tie: 1, cpu: bcp };   // 平手：不扣押注、不算次數，再猜一次
          else {
          r[C.bal] = num_(r[C.bal]) - BQ_STAKE[blv];
          if (bq.g) bqRec(bq.g.lv, 1);   // v356 上一局沒下完就開新局：記 1 敗
          bq.g = { id: bid, lv: blv, deck: bqDeck_(), t: Date.now() }; if (bhd >= 0) { bq.g.h = bhd; bq.g.cpu = bcp; bq.g.f = (bhd - bcp + 3) % 3 === 1 ? 0 : 1; } bq.n = num_(bq.n) + 1; bq.u = num_(bq.u) + 1; bq.dl[blv] = 1;   // 上一局沒結算就開新局：上一局算輸
          res.bq = { gid: bid, deck: bq.g.deck, lv: blv, f: num_(bq.g.f), cpu: bq.g.cpu, h: bq.g.h };
          }
        }
      } else if (bop === 'end') {
        var bgid = String(q.gid || '');
        if (bq.last && bq.last.id === bgid) res.bq = bq.last.res;   // 已經結算過：回傳同樣的結果
        else if (!bq.g || bq.g.id !== bgid) return { ok: false, err: 'bqgone', p: me };
        else {
          var bg = bq.g, brp = bqReplay_(bg.deck, String(q.mv || ''), String(q.why || ''), Date.now() - num_(bg.t), num_(bg.f));
          var bback = brp.win === 2 && !brp.bad ? BQ_STAKE[bg.lv] : 0;   // v179 輸贏不退；v183 和局退回押注
          if (bback) r[C.bal] = num_(r[C.bal]) + bback;
          res.bq = { win: brp.win, back: bback, lv: bg.lv };
          if (brp.win === 1) { bqx.gb = num_(bqx.gb) + BQ_DRAW[bg.lv]; res.bq.draws = BQ_DRAW[bg.lv]; res.bq.gb = bqx.gb; }   // v179 贏了：扭蛋島抽獎次數 +1／+2／+3
          if (brp.bad) res.bq.bad = 1;
          else if (brp.win === 2) { bq.u = Math.max(0, num_(bq.u) - 1); delete bq.dl[bg.lv]; res.bq.redo = 1; }   // v220 和局不算次數、可以再下同一等級，也不掉碎片
          else { var bxs = xShard_(bqx, brp.win === 1 ? XSH_BQ_WIN : XSH_BQ_LOSE); if (bxs) res.bq.xshard = bxs;   // v219
            if (brp.win === 1 || (String(q.why || '') === 'end' && Math.random() < BQ_DROP_LOSE)) res.bq.drop = gameDrop_(bqx, r, 'bq'); }   // v343 贏必掉；下完但輸了一半機會；投降、超時、和局、違規不掉
          bq.w = num_(bq.w) + (brp.win === 1 ? 1 : 0);
          if (!brp.bad) bqRec(bg.lv, brp.win === 1 ? 0 : brp.win === 2 ? 2 : 1);   // v356
          bq.last = { id: bgid, res: res.bq }; bq.g = null;
        }
      } else if (bop !== 'st') return { ok: false, err: 'bad', p: me };
      res.bq = res.bq || {}; res.bq.left = Math.max(0, BQ_DAY - num_(bq.u)); res.bq.day = BQ_DAY; res.bq.done = [3, 4, 5].filter(function (x) { return bq.dl[x]; }); res.bq.next = num_(bq.u) < BQ_DAY ? ([3, 4, 5].filter(function (x) { return !bq.dl[x]; })[0] || 0) : 0;
      if (bq.g) res.bq.open = bq.g.id;
      bqx.bq = bq; r[C.isle] = JSON.stringify(bqx);
      res.bq.rec = bq.rec; res.bq.ow = num_(bq.ow);   // v356
    } else if (a === 'dl' || a === 'memberdl') {
      var note = '';
      if (a === 'memberdl' && !/^(memberb|sponsora)\/t[0-9]+\/index\.html$/.test(String(q.page || ''))) return { ok: false, err: 'badpage' };
      if (a === 'memberdl') note = '會員島免扣（記錄點擊）';
      else if (me.admin) note = '管理員免扣';
      else if (DL_FREE.test(String(q.page || ''))) note = '課程資源免扣';
      else if (me.bal < DL_COST) return { ok: false, err: 'nocoin', p: me };
      else r[C.bal] = me.bal - DL_COST;
      r[C.dls] = num_(r[C.dls]) + 1;
      var item = text_(q.title, 60) + '／' + text_(q.file, 60);
      r[C.recent] = [item].concat(String(r[C.recent] || '').split('\n').filter(String)).slice(0, 10).join('\n');
      sheet_('下載紀錄', D_HEAD).appendRow([new Date(), r[C.nick], r[C.code], text_(q.title, 100), SITE + text_(q.page, 80),
        text_(q.file, 100), num_(r[C.bal]), note]);
      var pw = dlPw_(q.page); if (pw) res.pw = pw;   // v71：有解壓縮密碼就一起回傳
    } else if (a === 'visit') {
      var isle = text_(q.isle, 40), vs = sheet_('造訪紀錄', V_HEAD), t2 = day_(), dup = false;
      var vn = vs.getLastRow() - 1;
      if (vn > 0) {
        var recent = vs.getRange(Math.max(2, vn - 498), 3, Math.min(vn, 500), 4).getValues();
        for (var x = recent.length - 1; x >= 0; x--) {
          if (Number(recent[x][3]) !== t2) break;
          if (String(recent[x][0]) === me.code && String(recent[x][1]) === isle) { dup = true; break; }
        }
      }
      if (!dup) { vs.appendRow([new Date(), r[C.nick], me.code, isle, text_(q.name, 30), t2, me.admin ? '是' : '']); cdel_('vis'); }
      var vo = isleOf_(r);
      qState_(vo, r);
      if (vo.q.v.indexOf(isle) < 0 && vo.q.v.length < 30) vo.q.v.push(isle);
      r[C.isle] = JSON.stringify(vo);
      res.v = visitors_(isle);
    } else if (a === 'nick') {
      var nn = cleanNick_(q.nick);
      if (nn.length < 2) return { ok: false, err: 'short' };
      if (nickKey_(nn) !== nickKey_(r[C.nick])) {
        if (RESERVED.test(nn) && !me.admin) return { ok: false, err: 'reserved' };
        if (nickTaken_(rows, nn, i)) return { ok: false, err: 'taken' };
        r[C.nick] = text_(nn, 12);
      }
    } else if (a === 'avatar') {
      if (AVATARS.indexOf(String(q.av)) < 0) return { ok: false, err: 'bad' };
      r[C.av] = String(q.av);

    /* ----- 物資島 ----- */
    } else if (a === 'isles') {
      res.isles = islesPub_(isles_(), r);
      var nxi = ISL_MAP[String(q.isle || '')];
      if (nxi) {
        var nio = isleOf_(r);
        if (!nio.nx) nio.nx = {};
        if (!nio.nx[nxi.id]) { nio.nx[nxi.id] = rollN_(nxi); r[C.isle] = JSON.stringify(nio); }
        res.nx = nio.nx[nxi.id]; res.nxi = nxi.id;   // 回傳「底數」，網頁再依這一輪的豐富度換算（換批時不用重抓）
      } else if (String(q.isle) === '*') {
        // 登入後一次把 20 座島下一次的底數全抽好，進哪座島都能馬上結算（不用等後台）
        var aio = isleOf_(r), dirtyN = false; if (!aio.nx) aio.nx = {};
        res.nxall = {};
        ISL.forEach(function (x) { if (!aio.nx[x.id]) { aio.nx[x.id] = rollN_(x); dirtyN = true; } res.nxall[x.id] = aio.nx[x.id]; });
        if (dirtyN) r[C.isle] = JSON.stringify(aio);
      }
    } else if (a === 'gqzpre') {   // v131 進物資島先拿下一題
      try { res.gqz = gqzNext_(String(r[C.code]), r); } catch (e) {}
    } else if (a === 'gqzgo') {   // v133 按「接受挑戰」才開始算 20 秒（採集完 2 分鐘內要接受）
      var gc = String(r[C.code]), gz = cget_('gqz:' + gc);
      if (!gz || gz.id !== String(q.id || '')) return { ok: false, err: 'gqzx', p: me };
      if (!gz.g) { if (Date.now() - num_(gz.t) > GQZ_ACC) return { ok: false, err: 'gqzx', p: me }; gz.g = Date.now(); cput_('gqz:' + gc, gz, 300); }
      res.go = 1;
    } else if (a === 'gquiz') {   // v130 採集小考作答
      var zc = String(r[C.code]), zp = cget_('gqz:' + zc);
      if (!zp || zp.id !== String(q.id || '')) return { ok: false, err: 'gqzx', p: me };
      cdel_('gqz:' + zc);
      var zq = qAt_(zp.b || 'cmdwiki', zp.i); if (!zq) return { ok: false, err: 'gqzx', p: me };
      var za = zp.pm.indexOf(num_(zq.a)), zlate = Date.now() - num_(zp.g || zp.t) > GQZ_TTL + GQZ_GRACE,   // v133 從接受挑戰算起
        zd = num_(zq.d) || 2;
      var zok = !zlate && q.ans !== '' && q.ans != null && num_(q.ans) === za, zb = 0;
      if (zok) {
        zb = zp.k === 'gold' ? (zd >= 3 ? 2 : 1) : (zd >= 3 ? num_(zp.n) : Math.max(1, Math.round(num_(zp.n) * GQZ_RATE)));
        if (zp.k === 'gold') res.add = num_(res.add) + zb;
        else if (RES[zp.k]) { r[RES[zp.k].col] = num_(r[RES[zp.k].col]) + zb; r[C.tres] = num_(r[C.tres]) + zb; }
      }
      try { var zo = isleOf_(r); qsWrong_(zo, zp.b || 'cmdwiki', zp.i, !(q.ans !== '' && q.ans != null && num_(q.ans) === za)); r[C.isle] = JSON.stringify(zo); } catch (e) {}   // v132
      res.gq = { ok: zok ? 1 : 0, late: zlate ? 1 : 0, a: za, why: zq.w || '', b: zb, k: zp.k, d: zd };
    } else if (a === 'gather') {
      var rk = String(q.isle || '');
      if (ISL_LEGACY[rk]) rk = ISL_LEGACY[rk];
      var il = ISL_MAP[rk];
      if (!il) return { ok: false, err: 'bad' };
      var now = Date.now(), wait = num_(r[C.gLast]) + GATHER_GAP - now;
      if (wait > 0) return { ok: false, err: 'cool', wait: Math.ceil(wait / 1000), p: me };
      /* v106 用玩家敲完那一刻的豐富度算數量（前台送 at；只認 30 秒內、不認未來），後台晚幾秒處理或剛好換批也不會和畫面對不上 */
      var at = num_(q.at), lvNow = islLv_(il, at > now - 30000 && at <= now + 5000 ? Math.min(at, now) : now).lv;
      var gio = isleOf_(r), ready = num_(gio.cd[rk]);
      if (ready > now) return { ok: false, err: 'cool', wait: Math.ceil((ready - now) / 1000), p: me };
      var tc = counts_(r[C.gToday]), rmax = il.t === 'gold' ? GOLD_MAX : GATHER_MAX;
      if (!gio.grs || typeof gio.grs !== 'object') gio.grs = {};
      var grd = grd_(gio, rk, now);   // v108 這一回合採完了就要休息
      if (grd[1] > now) return { ok: false, err: 'rest', wait: Math.ceil((grd[1] - now) / 1000), p: me };
      var st = isles_(), isl = st.map[rk], left = isl.total - isl.taken;
      if (left <= 0) return { ok: false, err: 'empty', p: me, isles: islesPub_(st, r) };
      if (!gio.nx) gio.nx = {};
      var want = islScale_(il, num_(gio.nx[rk]) >= il.lo && num_(gio.nx[rk]) <= il.hi ? num_(gio.nx[rk]) : rollN_(il), lvNow);
      var pf = pfOk_(il, q);   // v110 完美加碼
      if (pf) want = il.t === 'gold' ? want + 1 : Math.max(Math.round(want * 1.5), want + 2);
      var got = Math.min(left, want), from = isl.taken;
      isl.taken += got;
      var dia = 0;
      isl.dias.forEach(function (pos) { if (pos > from && pos <= isl.taken) dia++; });
      if (dia) isl.found += dia;
      st.sh.getRange(isl.row, 5).setValue(isl.taken);
      if (dia) st.sh.getRange(isl.row, 7).setValue(isl.found);
      if (pf && il.t !== 'gold') { var pfd = gio.pfd && gio.pfd.d === day_() ? gio.pfd : { d: day_(), n: 0 }; if (pfd.n < PF_DIA_DAY && Math.random() < PF_DIA_P) { pfd.n++; dia++; } gio.pfd = pfd; }   // v110 完美撿鑽石
      cdel_('isl2');
      tc[rk] = (tc[rk] || 0) + 1;
      r[C.gToday] = countsStr_(tc);
      grd[0]++; if (grd[0] >= rmax) grd = [0, now + (il.t === 'gold' ? GOLD_REST_MS : REST_MS)]; gio.grs[rk] = grd;   // v108
      r[C.gLast] = now;
      gio.cd[rk] = now + il.gap * 1000;
      gio.nx[rk] = rollN_(il); // 下一次的數量先抽好
      var gxsh = xShard_(gio, XSH_GATHER); if (gxsh) res.xshard = gxsh;   // v212 採集隨機撿到碎片
      r[C.isle] = JSON.stringify(gio);
      if (il.t === 'gold') res.add = got; // 金礦：直接拿金幣（尾端會一起加進累計金幣）
      else {
        r[RES[il.t].col] = num_(r[RES[il.t].col]) + got;
        r[C.tres] = num_(r[C.tres]) + got;
        if (dia) { r[C.dia] = num_(r[C.dia]) + dia; r[C.tdia] = num_(r[C.tdia]) + dia; }
      }
      res.got = { k: il.t, n: got, dia: dia, isle: rk, pf: pf ? 1 : 0 };
      try { gqzArm_(String(r[C.code]), il.t, got, res, gio); r[C.isle] = JSON.stringify(gio); } catch (e) {}   // v130 採集小考（v131 預先出題、v132 不重複）
      res.nx = gio.nx[rk]; res.nxi = rk;
      res.isles = islesPub_(st, r);
    /* ----- 商店島：買船、換船、金幣換物資 ----- */
    } else if (a === 'buyship' || a === 'useship') {
      var sid = Math.floor(num_(q.k)), sp = SHIPS[sid];
      if (!sp) return { ok: false, err: 'bad', p: me };
      var so = isleOf_(r);
      if (a === 'buyship') {
        if (so.ship.own.indexOf(sid) >= 0) return { ok: false, err: 'owned', p: me };
        if (!me.admin) {
          if (num_(r[C.bal]) < sp.cost) return { ok: false, err: 'nocoin', p: me };
          r[C.bal] = num_(r[C.bal]) - sp.cost;
        }
        so.ship.own.push(sid); so.ship.own.sort(function (x, y) { return x - y; });
        so.ship.cur = sid;
        var snm = cleanNick_(q.name).slice(0, 8);
        if (snm.length >= 1) so.ship.names[sid] = text_(snm, 8);
        sheet_('小島紀錄', L_HEAD).appendRow([new Date(), r[C.nick], r[C.code], '買船', sp.name + '（' + sp.cost + ' 金幣）']);
      } else {
        if (so.ship.own.indexOf(sid) < 0) return { ok: false, err: 'notown', p: me };
        so.ship.cur = sid;
      }
      r[C.isle] = JSON.stringify(so);
    } else if (a === 'pgclaim') {
      var po = isleOf_(r);
      if (!po.pg) {
        if (num_(r[C.earned]) < 5) return { ok: false, err: 'pgnot', p: me };
        if (!me.admin) {
          if (num_(r[C.bal]) < PG_COST) return { ok: false, err: 'nocoin', p: me };
          r[C.bal] = num_(r[C.bal]) - PG_COST;
        }
        po.pg = 1; r[C.isle] = JSON.stringify(po);
        sheet_('小島紀錄', L_HEAD).appendRow([new Date(), r[C.nick], r[C.code], '領禮物包', '提示詞禮物包' + (me.admin ? '（管理員免費）' : '（' + PG_COST + ' 金幣）')]);
      }
      res.pg = 1;
    } else if (a === 'readres') {
      // 隱藏優惠：看文章有機率掉鑽石。結果由「帳號＋日期＋文章」算出來（同一篇看再多次結果都一樣），只記中獎的文章，不用存整份已讀清單
      var rkey = String(q.key || '').replace(/[^0-9a-z_\/-]/gi, '').slice(0, 40);
      if (!/^[a-z0-9]+\/t\d{1,6}$/.test(rkey)) return { ok: false, err: 'bad', p: me };
      var ro = isleOf_(r), rtd = day_();
      try { var rbd = rkey.split('/')[0], RG = guardsGet_(), rg = RG[rbd]; if (rg && rg.code !== String(r[C.code]).toUpperCase() && num_(rg.e) > Date.now() && num_(rg.rd) < GUARD_READ_MAX) { rg.rd = num_(rg.rd) + 1; guardsPut_(RG); } } catch (e) {}   // v84 守護者：有人來讀文章 +1 金幣
      if (!ro.rr || ro.rr.d !== rtd || !Array.isArray(ro.rr.won)) ro.rr = { d: rtd, won: [] };
      var roll = hash_(String(r[C.code]) + '|' + rtd + '|' + rkey + '|rd') / 4294967296;
      if (roll < READ_DIA_P && ro.rr.won.indexOf(rkey) < 0 && ro.rr.won.length < READ_DIA_DAY) {
        ro.rr.won.push(rkey);
        r[C.dia] = num_(r[C.dia]) + 1;
        res.got = { dia: 1, k: 'dia', n: 0 };
      }
      r[C.isle] = JSON.stringify(ro);
    } else if (a === 'shipname') {
      var nid = Math.floor(num_(q.k)), no = isleOf_(r);
      if (!SHIPS[nid] || no.ship.own.indexOf(nid) < 0) return { ok: false, err: 'notown', p: me };
      var nn = cleanNick_(q.name).slice(0, 8);
      if (nn.length >= 1) no.ship.names[nid] = text_(nn, 8); else delete no.ship.names[nid];
      r[C.isle] = JSON.stringify(no);
    } else if (a === 'xbuy') {
      var xk = String(q.k || ''), xn = Math.max(1, Math.min(XCHG_MAX, Math.floor(num_(q.n) || 1)));
      var xcost = (xk === 'dia' ? DIA_BUY : BUY_COST) * xn;
      var bfx = BFX.hasOwnProperty(xk) ? BFX[xk] : null;   // v297 換神獸果
      if (bfx) xcost = num_(bfx.coin) * xn;
      if (xk !== 'dia' && !RES[xk] && !bfx) return { ok: false, err: 'bad', p: me };
      var bxo = isleOf_(r), bxd = xd_(bxo), bxm = bfx ? BFX_DAY : xk === 'dia' ? DIA_BUY_DAY : BUY_DAY;
      if (num_(bxd.b[xk]) + xn > bxm) return { ok: false, err: 'buymax', p: me };
      if (num_(r[C.bal]) < xcost) return { ok: false, err: 'nocoin', p: me };
      if (bfx && num_(r[C.dia]) < num_(bfx.dia) * xn) return { ok: false, err: 'few', p: me };
      bxd.b[xk] = num_(bxd.b[xk]) + xn;
      if (bfx) { var bxt = btOf_(bxo); bxt.fr = num_(bxt.fr) + bfx.n * xn; r[C.dia] = num_(r[C.dia]) - num_(bfx.dia) * xn; }
      r[C.isle] = JSON.stringify(bxo);
      r[C.bal] = num_(r[C.bal]) - xcost;
      if (xk === 'dia') r[C.dia] = num_(r[C.dia]) + xn;
      else if (!bfx) r[RES[xk].col] = num_(r[RES[xk].col]) + BUY_N * xn;
    } else if (a === 'xswap') {
      var sf = String(q.f || ''), st2 = String(q.t || ''), sn = Math.max(1, Math.min(XCHG_MAX, Math.floor(num_(q.n) || 1)));
      if (!RES[sf] || !RES[st2] || sf === st2) return { ok: false, err: 'bad', p: me };
      var swo = isleOf_(r), swd = xd_(swo);
      if (num_(swd.sw) + sn > SWAP_DAY) return { ok: false, err: 'swapmax', p: me };
      if (num_(r[RES[sf].col]) < SWAP_FROM * sn) return { ok: false, err: 'few', p: me };
      r[RES[sf].col] = num_(r[RES[sf].col]) - SWAP_FROM * sn;
      r[RES[st2].col] = num_(r[RES[st2].col]) + SWAP_TO * sn;
      swd.sw = num_(swd.sw) + sn; r[C.isle] = JSON.stringify(swo);
    } else if (a === 'trade') {
      var tk = String(q.k || '');
      if (tk === 'dia') {   // 鑽石換金幣：自己的每日次數，不佔物資賣金幣的 3 次
        var dso = isleOf_(r), dsd = xd_(dso);
        if (num_(dsd.ds) >= DIA_SELL_DAY) return { ok: false, err: 'diamax', p: me };
        if (num_(r[C.dia]) < 1) return { ok: false, err: 'few', p: me };
        r[C.dia] = num_(r[C.dia]) - 1; res.add = DIA_RATE;
        dsd.ds = num_(dsd.ds) + 1; r[C.isle] = JSON.stringify(dso);
      }
      if (tk !== 'dia' && num_(r[C.trades]) >= TRADE_MAX) return { ok: false, err: 'trademax', p: me };
      if (tk === 'dia') {
      } else if (tk === 'pumpkin') {
        var tis = isleOf_(r);
        if (tis.veg.pumpkin < PUMPKIN_RATE) return { ok: false, err: 'few', p: me };
        tis.veg.pumpkin -= PUMPKIN_RATE; r[C.isle] = JSON.stringify(tis); res.add = 1;
      } else if (RES[tk]) {
        if (num_(r[RES[tk].col]) < TRADE_RATE) return { ok: false, err: 'few', p: me };
        r[RES[tk].col] = num_(r[RES[tk].col]) - TRADE_RATE; res.add = 1;
      } else return { ok: false, err: 'bad' };
      if (tk !== 'dia') r[C.trades] = num_(r[C.trades]) + 1;

    /* ----- 我的小島 ----- */
    } else if (a === 'island') {
      if (q.fid && String(q.fid).toUpperCase() !== String(r[C.fid])) {
        var jv = findFid_(rows, q.fid);
        if (jv < 0) return { ok: false, err: 'nofid', p: me };
        var vFriend = list_(r[C.friends]).indexOf(String(rows[jv][C.fid])) >= 0;
        if (rows[jv][C.open] === '否' && !vFriend && !me.admin) return { ok: false, err: 'closed', p: me };
        if (!me.admin) { // 留下訪客紀錄（同一人 10 分鐘內只記一次）
          var ti = isleOf_(rows[jv]), nowV = Date.now(), prevV = null;
          ti.vis.forEach(function (x) { if (x.f === me.fid) prevV = x; });
          if (!prevV || nowV - prevV.t > VISIT_GAP) {
            ti.vis = [{ f: me.fid, n: me.nick, a: me.av, t: nowV }].concat(ti.vis.filter(function (x) { return x.f !== me.fid; })).slice(0, VISIT_KEEP);
            rows[jv][C.isle] = JSON.stringify(ti); touched[jv] = 1;
          }
        }
        res.island = islePub_(rows[jv], false, isleOf_(r));
        res.island.friend = vFriend; res.island.twlMe = twlMe_(rows[jv], r);
      } else res.island = islePub_(r, true);
    } else if (a === 'isvisit') { // 參觀後補記訪客紀錄（前台先顯示小島，再送這個，不擋畫面）
      var jw = findFid_(rows, q.fid);
      if (jw >= 0 && jw !== i && !me.admin && (rows[jw][C.open] !== '否' || list_(r[C.friends]).indexOf(String(rows[jw][C.fid])) >= 0)) {
        var tw = isleOf_(rows[jw]), nowW = Date.now(), prevW = null;
        tw.vis.forEach(function (x) { if (x.f === me.fid) prevW = x; });
        if (!prevW || nowW - prevW.t > VISIT_GAP) {
          tw.vis = [{ f: me.fid, n: me.nick, a: me.av, t: nowW }].concat(tw.vis.filter(function (x) { return x.f !== me.fid; })).slice(0, VISIT_KEEP);
          rows[jw][C.isle] = JSON.stringify(tw); touched[jw] = 1;
        }
      }
    } else if (a === 'setopen') {
      r[C.open] = q.o ? '' : '否';
      res.island = islePub_(r, true);
    } else if (a === 'cancel' || a === 'build' || a === 'plant' || a === 'harvest' || a === 'pick' || a === 'moveitem' || a === 'chopwood' || a === 'adopt' || a === 'feed' || a === 'pat' || a === 'pethome' || a === 'petname' || a === 'collect' || a === 'fish' || a === 'cook' || a === 'job' || a === 'jobdone' || a === 'cxclaim' || a === 'twgo' || a === 'twq' || a === 'twa' || a === 'twquit' || a === 'tword' || a === 'twsel' || a === 'awaken' || a === 'gemx' || a === 'gemup' || a === 'gemref' || a === 'twpay' || a === 'bmpay' || a === 'rush' || a === 'diaretry' || a === 'buysand' || a === 'gdel') {
      var out = isleAct_(a, q, r, me);
      if (out.err) return { ok: false, err: out.err, miss: out.miss, need: out.need, p: me };
      if (out.add) res.add = out.add;
      if (out.gift) res.gift = out.gift;
      if (out.got) res.got = out.got;
      if (out.xshard) res.xshard = out.xshard;   // v219 釣魚撿到碎片
      if (out.drop) res.drop = out.drop;   // v292 採木材撿寶
      if (out.tw) res.tw = out.tw;
      if (out.bm) res.bm = out.bm;   // v238
      if (out.top) res.top = out.top;   // v267 剛練成頂級神獸
      if (out.wish) res.wish = out.wish;   // v303 餵對今天指定的食物
      if (out.log) sheet_('小島紀錄', L_HEAD).appendRow([new Date(), r[C.nick], r[C.code], out.log[0], out.log[1]]);
      res.island = islePub_(r, true);
    } else if (a === 'tarotsync') {
      // 在同一把寫入鎖內合併已抽牌；先存入的結果優先，不因其他裝置的空資料覆蓋。
      var tday=String(day_()), tdate=tday.slice(0,4)+'-'+tday.slice(4,6)+'-'+tday.slice(6,8);
      if (String(q.d || '') !== tdate) return { ok:false, err:'bad', p:me };
      var ot=isleOf_(r), ts=ot.tarot && ot.tarot.d===tdate ? ot.tarot : {d:tdate,love:null,career:null};
      for (var ti=0,tk=['love','career','wealth','social','health','study'];ti<tk.length;ti++) {
        var key= tk[ti], incoming=q[key];
        if (incoming != null) {
          if (typeof incoming!=='object' || !Number.isInteger(incoming.id) || incoming.id<0 || incoming.id>=78 || typeof incoming.rev!=='boolean') return {ok:false,err:'bad',p:me};
          if (!ts[key] || String(q.redraw || '')===key) ts[key]={id:incoming.id,rev:incoming.rev};   // v80 再抽一次：指定的那張用新抽的蓋掉
        }
      }
      ot.tarot=ts; r[C.isle]=JSON.stringify(ot); res.tarot=ts;
    } else if (a === 'gtest') {   // v84 守護試煉／靈脈試煉：出 8 題（不給答案）
      var go = isleOf_(r), gu2 = guOf_(go), gis = String(q.isle || ''), QB = qbank_(), gnow = Date.now(), gbk = String(q.bk || ''), gsplit = gis === '*', gcode = String(r[C.code]).toUpperCase();
      var gcw = gis === 'cmdwiki';   // v113 指令百科島：所有船長都能考（不用神殿、不用神獸）；有神獸才能放上去守護
      if (go.tl < 2 && !gcw) return { ok: false, err: 'needtemple', need: 2, p: me };
      var gpet = null; go.pets.forEach(function (p) { if (p.k === gbk && isBeast_(p.k)) gpet = p; });
      if (!gpet && !gcw) return { ok: false, err: 'nobeast2', p: me };
      if (num_(gu2.t[gis]) >= GT_DAY) return { ok: false, err: 'gtmax', p: me };
      if (gsplit) return { ok: false, err: 'nosplit2', p: me };   // v137 取消靈脈試煉（分靈）
      if (gpet) { var gde = gDayErr_(gu2, guardsGet_(), gcode, gbk, gis, gnow); if (gde) return { ok: false, err: gde, p: me }; }   // v137 先擋，免得浪費今天唯一一次
      var pool = [];
      if (gsplit) {
        var tg2 = num_(gu2.sp[gbk]) + 1; if (tg2 < 2) tg2 = 2;
        if (tg2 > 3) return { ok: false, err: 'maxed', p: me };
        var SP2 = SPLIT[tg2];
        if (petLv_(gpet) < SP2.lv) return { ok: false, err: 'splitlv', need: SP2.lv, p: me };
        if (SP2.aw && !gpet.aw) return { ok: false, err: 'splitaw', p: me };
        Object.keys(QB).forEach(function (b) { if (!BOARD_NAME[b] || NO_GUARD[b] === 1) return; (QB[b] || []).forEach(function (qq, ix) { if (qq.n && num_(qq.d) >= 2) pool.push({ b: b, i: ix, q: qq }); }); });
      } else {
        if (!BOARD_NAME[gis]) return { ok: false, err: 'bad', p: me };
        if (NO_GUARD[gis]) return { ok: false, err: 'noguard', p: me };
        (QB[gis] || []).forEach(function (qq, ix) { if (qq.n) pool.push({ b: gis, i: ix, q: qq }); });   // v152 守護試煉只考 AutoCAD 原生題
        if (gpet) {   // v113 只考排行榜（沒帶神獸）不受守護冷卻、結界限制
          if (num_(gu2.cd[gis]) > gnow) return { ok: false, err: 'gcool', left: num_(gu2.cd[gis]) - gnow, p: me };
          var GG = guardsGet_(), gc = GG[gis];
          if (gc && num_(gc.e) > gnow && gc.code === gcode) return { ok: false, err: 'gmine', p: me };
          if (gc && num_(gc.e) > gnow && num_(gc.shd) > gnow) return { ok: false, err: 'shielded', left: num_(gc.shd) - gnow, p: me };
        }
      }
      if (pool.length < GQ_N) return { ok: false, err: 'noqbank', p: me };
      var gmix = gsplit ? [0, 5, 3] : gis === 'cmdwiki' ? [7, 7, 6] : [4, 3, 3];   // v149 一般島 10 題   // v122
      res.qcyc = qsTier_(go, pool, Math.max(GQ_N, gmix[0] + gmix[1] + gmix[2]));   // v132 題目不重複
      var paper = genMix_(gqPick_(pool, gmix[0], gmix[1], gmix[2]), GEN_GT); qsMark_(go, paper);   // v196 30% 隨機題
      gu2.t[gis] = num_(gu2.t[gis]) + 1;
      go.gp = { is: gis, bk: gbk, t: gnow, ids: paper.map(function (p) { return [p.b, p.i]; }), pm: paper.map(function (p) { var o4 = p.q.o.map(function (x, k) { return k; }); for (var z = o4.length - 1; z > 0; z--) { var w = Math.floor(Math.random() * (z + 1)), tt = o4[z]; o4[z] = o4[w]; o4[w] = tt; } return o4; }) };
      res.paper = { is: gis, bk: gbk, ttl: gis === 'cmdwiki' ? CW_TTL : GQ_TTL, qs: paper.map(function (p, k) { return { q: p.q.q, o: go.gp.pm[k].map(function (ix) { return p.q.o[ix]; }), d: num_(p.q.d) || 2 }; }), left: GT_DAY - gu2.t[gis] };
      r[C.isle] = JSON.stringify(go);
    } else if (a === 'gsubmit') {   // v84 交卷：批改；通過就放上分靈（或換下分數較低的守護者）
      var so = isleOf_(r), su = guOf_(so), sp = so.gp, snow = Date.now(), QB2 = qbank_(), scode = String(r[C.code]).toUpperCase();
      if (!sp) return { ok: false, err: 'nopaper', p: me };
      so.gp = null; r[C.isle] = JSON.stringify(so);   // 同一份考卷只能交一次
      if (snow - sp.t > (sp.is === 'cmdwiki' ? CW_TTL : GQ_TTL) + CW_GRACE) return { ok: false, err: 'gexpired', p: me };
      var ans = Array.isArray(q.ans) ? q.ans : [], score = 0, right = [];
      sp.ids.forEach(function (id, k) { var qq = qAt_(id[0], id[1]); var okk = !!qq && sp.pm[k][num_(ans[k])] === num_(qq.a) && ans[k] != null && ans[k] !== ''; if (okk) score++; right.push({ ok: okk ? 1 : 0, a: qq ? sp.pm[k].indexOf(num_(qq.a)) : -1, why: qq && qq.w ? qq.w : '' }); });
      try { sp.ids.forEach(function (id, k) { qsWrong_(so, id[0], id[1], !right[k].ok); }); r[C.isle] = JSON.stringify(so); } catch (e) {}   // v132 答錯的題目，新一輪先出
      var sms = snow - sp.t, sres = { score: score, n: sp.ids.length, ms: sms, right: right, is: sp.is };
      var spet = null; so.pets.forEach(function (p) { if (p.k === sp.bk && isBeast_(p.k)) spet = p; });
      if (sp.is === '*') {
        var tg3 = Math.max(2, num_(su.sp[sp.bk]) + 1), SP3 = SPLIT[tg3];
        sres.pass = SP3 && score >= SP3.pass ? 1 : 0; sres.need = SP3 ? SP3.pass : GQ_N;
        if (sres.pass) {
          var lack3 = {}; Object.keys(SP3.cost).forEach(function (k) { var h = needHave_(r, so, k === 'dia' ? 'dia' : k); if (k === 'dia') h = num_(r[C.dia]); if (h < SP3.cost[k]) lack3[k] = SP3.cost[k] - h; });
          if (Object.keys(lack3).length) { sres.pass = 0; sres.miss = lack3; }
          else { Object.keys(SP3.cost).forEach(function (k) { if (k === 'dia') r[C.dia] = num_(r[C.dia]) - SP3.cost[k]; else needPay_(r, so, k, SP3.cost[k]); }); su.sp[sp.bk] = tg3; sres.split = tg3; }
        }
        r[C.isle] = JSON.stringify(so); res.gres = sres;
      } else {
        var spass = sp.is === 'cmdwiki' ? CW_PASS : GUARD_PASS; sres.pass = score >= spass ? 1 : 0; sres.need = spass;   // v122
        if (sp.is === 'cmdwiki') {   // v97 能力試煉排行榜：記錄最佳成績（分數高優先，同分比用時）
          var cwr = so.cwr && typeof so.cwr === 'object' ? so.cwr : { b: -1, ms: 0, n: 0, p: 0 };
          sres.prevb = num_(cwr.b); sres.prevms = num_(cwr.ms); cwr.n = num_(cwr.n) + 1; if (sres.pass) cwr.p = num_(cwr.p) + 1;
          if (cwr.b == null || score > num_(cwr.b) || (score === num_(cwr.b) && sms < num_(cwr.ms))) { sres.newrec = cwr.b >= 0 || cwr.n === 1 ? 1 : 0; cwr.b = score; cwr.ms = sms; cwr.t = snow; }
          so.cwr = cwr; sres.rec = { b: cwr.b, ms: cwr.ms, n: cwr.n, p: cwr.p };
          /* v116 本週最佳、超過幾 % 的船長、擠進前 10 名／拿下第 1 名上喜報 */
          var cwk = cwWeek_(); if (so.cww && num_(so.cww.w) !== cwk) so.cwwPrev = so.cww;   // v122 換週時把上週成績留著結算
          var cww = so.cww && num_(so.cww.w) === cwk ? so.cww : { w: cwk, b: -1, ms: 0, n: 0 };
          cww.n = num_(cww.n) + 1; if (score > num_(cww.b) || (score === num_(cww.b) && sms < num_(cww.ms))) { cww.b = score; cww.ms = sms; sres.wkrec = 1; } so.cww = cww;
          var cwL = rows.map(function (rr, x) { var w0 = String(rr[C.code]).toUpperCase() === scode ? cwr : isleOf_(rr).cwr; return { c: String(rr[C.code]).toUpperCase(), ok: rr[C.nick] && rr[C.admin] !== '是' && w0 && num_(w0.n) > 0, b: w0 ? num_(w0.b) : -1, ms: w0 ? num_(w0.ms) : 0 }; }).filter(function (o) { return o.ok; });
          var plNow = cwPlace_(cwL, score, sms, scode); sres.pct = plNow.pct; sres.rk = plNow.rk; sres.total = plNow.total;
          if (sres.newrec && r[C.admin] !== '是') { var plBest = cwPlace_(cwL, cwr.b, cwr.ms, scode), prevRk = sres.prevb >= 0 ? cwPlace_(cwL, sres.prevb, num_(sres.prevms), scode).rkT : 999;
            if (plBest.rkT === 1 && prevRk !== 1) { try { bnewsAdd_(r[C.nick], 'cw', 0, 'cw1'); } catch (e) {} }
            else if (plBest.rkT <= 10 && prevRk > 10) { try { bnewsAdd_(r[C.nick], 'cw', 0, 'cw10'); } catch (e) {} } }
          r[C.isle] = JSON.stringify(so);   // 先寫回，後面重讀小島時才不會掉
          try { CacheService.getScriptCache().remove('top8'); } catch (e) {}
        }
        if (sres.pass && !spet && sp.is === 'cmdwiki') { sres.place = 'nobeast'; sres.coin = CW_COIN; res.add = num_(res.add) + CW_COIN; }   // v113 沒帶神獸：成績上榜，通過送金幣（v122 2 枚）
        if (sres.pass && spet && sp.is === 'cmdwiki') { sres.dia = CW_DIA; r[C.dia] = num_(r[C.dia]) + CW_DIA; r[C.tdia] = num_(r[C.tdia]) + CW_DIA; }   // v122 帶神獸通過送 💎1
        if (sres.pass && spet) {
          var SG = guardsGet_(); guardSweep_(SG, rows, touched, snow);
          so = isleOf_(r); su = guOf_(so);   // 掃過期守護時可能改到自己這一列，重新讀一次
          var cur = SG[sp.is], gde2 = gDayErr_(su, SG, scode, sp.bk, sp.is, snow);   // v137 每隻神獸每天 1 次、每天 4＋1 座
          if (cur && cur.code === scode) sres.place = 'mine';
          else if (num_(su.cd[sp.is]) > snow) sres.place = 'cool';
          else if (gde2) sres.place = gde2.slice(1);
          else if (cur && num_(cur.shd) > snow) sres.place = 'shield';
          else if (cur && !(score > num_(cur.sc) || (score === num_(cur.sc) && sms < num_(cur.ms)))) { sres.place = 'lose'; sres.cur = { nick: cur.nick, sc: cur.sc, ms: cur.ms }; }
          else {
            if (cur) {
              var oldNick = cur.nick, jo = find_(rows, cur.code);
              guardEnd_(SG, sp.is, rows, touched, snow);
              if (jo >= 0) { rows[jo][C.unread] = num_(rows[jo][C.unread]) + 1; touched[jo] = 1; try { giftNote_(r, rows[jo], '🛡️ 你在「' + BOARD_NAME[sp.is] + '」的守護神獸，被船長「' + plain_(r[C.nick]) + '」用 ' + score + '/' + GQ_N + ' 題的成績換下了。已經累積的守護獎勵還在（' + guardRecN_((guOf_(isleOf_(rows[jo])).gh || []).slice(-1)[0]) + ' 份），點 🏝️ 我的小島天空中飄著的 🎁 守護禮物包領取。'); } catch (e) {} }
              sres.beat = oldNick;
              so = isleOf_(r); su = guOf_(so);
            }
            SG[sp.is] = { code: scode, nick: plain_(r[C.nick]), fid: String(r[C.fid] || ''), bk: sp.bk, iv: ivOf_(spet), aw: spet.aw ? 1 : 0, sh: spet.sh ? 1 : 0, lv: Math.min(BEAST_LV_MAX, petLv_(spet)), sc: score, ms: sms, s: snow, e: snow + GUARD_MS, c: 0, rd: 0, rp: 0, shd: 0 };
            sres.place = 'ok'; su.bd[sp.bk] = 1; if (sp.is === 'cmdwiki') su.gc = num_(su.gc) + 1; else su.gn = num_(su.gn) + 1;
          }
          guardsPut_(SG); res.guards = guardPub_(SG, snow);
        }
        sres.cad = cadAdd_(so, score + (sres.pass ? (sp.is === 'cmdwiki' ? CAD_CW_PASS : CAD_G_PASS) : 0), snow);   // v150 CAD 總積分
        try { CacheService.getScriptCache().remove('top8'); } catch (e) {}
        r[C.isle] = JSON.stringify(so); res.gres = sres;
      }
      sheet_('小島紀錄', L_HEAD).appendRow([new Date(), r[C.nick], r[C.code], sp.is === '*' ? '靈脈試煉' : '守護試煉', (BOARD_NAME[sp.is] || '綜合') + ' ' + score + '/' + GQ_N + (sres.place ? ' ' + sres.place : '') + (sres.split ? ' 分靈' + sres.split : '')]);
      res.island = islePub_(r, true);
    } else if (a === 'gclaim') {   // v84 領守護獎勵
      var co = isleOf_(r), cu = guOf_(co), cnow = Date.now(), ccode = String(r[C.code]).toUpperCase(), CG = guardsGet_(), cgot = [];
      if (!guardPend_(co, CG, ccode, cnow)) return { ok: false, err: 'nogpend', p: me };   // v229 守護中的不能先領；先擋掉，免得別人剛結束的守護紀錄沒存到
      guardSweep_(CG, rows, touched, cnow); co = isleOf_(r); cu = guOf_(co);
      function ctag(st, is) { for (var ct = st; ct < cgot.length; ct++) cgot[ct].is = is; }   // v148 每樣獎勵記上是哪座島給的（禮物包一島一箱）
      cu.gh.forEach(function (h) { h.code = h.code || ccode; var cst = cgot.length; guardPay_(r, co, h, h.e, cgot); ctag(cst, h.is); });
      cu.gh = [];
      guardsPut_(CG);
      if (!cgot.length) return { ok: false, err: 'nogpend', p: me };
      r[C.isle] = JSON.stringify(co); res.ggot = cgot; res.gnm = gnm_(cgot); res.island = islePub_(r, true);
      sheet_('小島紀錄', L_HEAD).appendRow([new Date(), r[C.nick], r[C.code], '守護獎勵', JSON.stringify(cgot).slice(0, 6000)]);   // v147 記完整一點（守護獎勵紀錄會讀這裡）；v148 多記島名，放寬到 6000 字
      glogAdd_(ccode, cgot);   // v157 快取跟著補上這一筆
    } else if (a === 'gshield') {   // v84 撒五行結界砂（v201 拿掉：結界砂改成萃取五行寶石）
      return { ok: false, err: 'noshield', p: me };
      var ho = isleOf_(r), hu = guOf_(ho), hnow = Date.now(), hcode = String(r[C.code]).toUpperCase(), HG = guardsGet_(), his = String(q.isle || ''), hg = HG[his];
      if (!hg || hg.code !== hcode || num_(hg.e) <= hnow) return { ok: false, err: 'notguard', p: me };
      if (ho.tl < 2) return { ok: false, err: 'needtemple', need: 2, p: me };   // v149 結界砂改神殿 Lv2
      var hpet = null; ho.pets.forEach(function (p) { if (p.k === hg.bk) hpet = p; });
      if (!hpet || petLv_(hpet) < SAND_LV) return { ok: false, err: 'sandlv', p: me };
      if (num_(hg.shd) > hnow) return { ok: false, err: 'shielded2', p: me };
      if (hu.sand < 1) return { ok: false, err: 'nosand', p: me };
      if (num_(hu.sd) >= SAND_DAY) return { ok: false, err: 'sandmax', p: me };
      if (Object.keys(HG).filter(function (k) { return HG[k].code === hcode && num_(HG[k].shd) > hnow; }).length >= SAND_ISLES) return { ok: false, err: 'sandisles', p: me };
      hu.sand--; hu.sd = num_(hu.sd) + 1; hg.shd = hg.e;
      guardsPut_(HG); r[C.isle] = JSON.stringify(ho); res.guards = guardPub_(HG, hnow); res.island = islePub_(r, true);
      sheet_('小島紀錄', L_HEAD).appendRow([new Date(), r[C.nick], r[C.code], '結界砂', BOARD_NAME[his]]);
    } else if (a === 'water') {
      var jw = findFid_(rows, q.fid);
      if (jw < 0 || jw === i) return { ok: false, err: 'bad', p: me };
      if (list_(r[C.friends]).indexOf(String(rows[jw][C.fid])) < 0) return { ok: false, err: 'notfriend', p: me };
      var mi = isleOf_(r), fi = isleOf_(rows[jw]), today = day_();
      if (mi.wd.d !== today) mi.wd = { d: today, f: [] };
      if (mi.wd.f.indexOf(String(rows[jw][C.fid])) >= 0) return { ok: false, err: 'watered', p: me };
      var nowW = Date.now(), target = -1;
      fi.f.forEach(function (c, k) { if (target < 0 && c && cropLeft_(c, nowW) > 0) target = k; });
      if (target < 0) return { ok: false, err: 'nocrop', p: me };
      fi.f[target].b = num_(fi.f[target].b) + Math.round(VEG[fi.f[target].v].hours * HOUR * WATER_PCT);
      mi.wd.f.push(String(rows[jw][C.fid]));
      var wk = RES_KEYS[Math.floor(Math.random() * RES_KEYS.length)];
      r[RES[wk].col] = num_(r[RES[wk].col]) + 1;
      r[C.isle] = JSON.stringify(mi);
      rows[jw][C.isle] = JSON.stringify(fi); touched[jw] = 1;
      res.got = { k: wk, n: 1 };
      res.island = islePub_(rows[jw], false, mi);
      res.island.friend = true;

    /* ----- 漂流寶物、每日任務 ----- */
    } else if (a === 'drop') {
      var dk = String(q.k || ''), ds = num_(q.s), dcur = dropSlot_();
      var dok = ds === dcur || (ds === dcur - 1 && Date.now() % DROP_SLOT < DROP_GRACE);
      if (!dok || DROP_SPOTS.indexOf(dk) < 0) return { ok: false, err: 'nodrop', p: me };
      var spawn = null;
      dropAt_(ds).forEach(function (x) { if (x.k === dk) spawn = x; });
      if (!spawn) return { ok: false, err: 'nodrop', p: me };
      var od = isleOf_(r), dday = day_();
      if (!od.dr || od.dr.d !== dday || !Array.isArray(od.dr.k)) od.dr = { d: dday, c: 0, g: 0, k: [] };
      var dkey = ds + ':' + dk;
      if (od.dr.k.indexOf(dkey) >= 0) return { ok: false, err: 'got', p: me };
      if (spawn.t === 'c') {
        if (num_(od.dr.c) >= DROP_COIN_DAY) return { ok: false, err: 'dropmax', p: me };
        od.dr.c = num_(od.dr.c) + 1; res.add = 1;
      } else {
        if (num_(od.dr.g) >= DROP_DIA_DAY) return { ok: false, err: 'dropmax', p: me };
        od.dr.g = num_(od.dr.g) + 1;
        r[C.dia] = num_(r[C.dia]) + 1; r[C.tdia] = num_(r[C.tdia]) + 1;
      }
      od.dr.k.push(dkey);
      if (od.dr.k.length > 12) od.dr.k = od.dr.k.slice(-12);
      r[C.isle] = JSON.stringify(od);
      res.got = { t: spawn.t, k: dk };
    } else if (a === 'chest') {   // v72 寶箱（v111 每日紀錄改存 co.chk：原本的 co.ck 和廚房料理撞名，isleOf_ 會清掉、開寶箱也會蓋掉正在煮的料理）
      var cid = String(q.id || '');
      if (!/^[A-Za-z0-9_-]{8,80}$/.test(cid)) return { ok: false, err: 'bad', p: me };
      var co = isleOf_(r), cday = day_(), cnow = Date.now();
      if (!co.chk || co.chk.d !== cday) co.chk = { d: cday, n: 0, t: num_(co.chk && co.chk.t), rc: [] };
      co.chk.rc = Array.isArray(co.chk.rc) ? co.chk.rc.slice(-CHEST_DAY) : [];
      var cold = null; co.chk.rc.forEach(function (x) { if (x.id === cid) cold = x; });
      if (cold) { res.chest = cold.r; res.ck = { n: num_(co.chk.n), max: CHEST_DAY }; }
      else {
        if (num_(co.chk.n) >= CHEST_DAY) return { ok: false, err: 'chestmax', p: me, ck: { n: num_(co.chk.n), max: CHEST_DAY } };
        if (cnow - num_(co.chk.t) < CHEST_GAP) return { ok: false, err: 'chestwait', p: me, wait: Math.ceil((CHEST_GAP - (cnow - num_(co.chk.t))) / 1000) };
        if (!r[C.seen] || cnow - new Date(r[C.seen]).getTime() >= ONLINE_WIN) return { ok: false, err: 'chestidle', p: me };
        var cp = chestRoll_(), cn = cp[1] + Math.floor(Math.random() * (cp[2] - cp[1] + 1)), cr = { k: cp[0], n: cn };
        if (cp[0] === 'coin') res.add = cn;
        else if (cp[0] === 'dia') { r[C.dia] = num_(r[C.dia]) + cn; r[C.tdia] = num_(r[C.tdia]) + cn; }
        else if (cp[0] === 'shard') {
          var cb = btOf_(co), csk = BEASTS[Math.floor(Math.random() * BEASTS.length)], csp = partRoll_();
          cb.sh[csk + '.' + csp] = num_(cb.sh[csk + '.' + csp]) + 1; cr.b = csk; cr.part = csp; cr.name = ANIMALS[csk].name; cr.el = ANIMALS[csk].beast;
        } else r[BAG_COL[cp[0]]] = num_(r[BAG_COL[cp[0]]]) + cn;
        co.chk.n = num_(co.chk.n) + 1; co.chk.t = cnow; co.chk.rc.push({ id: cid, r: cr });
        r[C.isle] = JSON.stringify(co);
        res.chest = cr; res.ck = { n: co.chk.n, max: CHEST_DAY };
      }
    } else if (a === 'qclaim') {
      var oq = isleOf_(r);
      qState_(oq, r);
      var qid = String(q.id || '');
      if (oq.q.ids.indexOf(qid) < 0 || !QUESTS[qid]) return { ok: false, err: 'bad', p: me };
      if (oq.q.done.indexOf(qid) >= 0) return { ok: false, err: 'got', p: me };
      if (!QUESTS[qid].chk(r, oq)) return { ok: false, err: 'notyet', p: me };
      oq.q.done.push(qid);
      r[C.dia] = num_(r[C.dia]) + QUEST_DIA; r[C.tdia] = num_(r[C.tdia]) + QUEST_DIA; res.qdia = QUEST_DIA;   // v293 每個任務送鑽石
      if (oq.q.ids.length >= QUEST_N && oq.q.ids.every(function (x) { return oq.q.done.indexOf(x) >= 0; })) { var qbt = btOf_(oq), qsk = BEASTS[Math.floor(Math.random() * BEASTS.length)], qsp = partRoll_(); qbt.sh[qsk + '.' + qsp] = num_(qbt.sh[qsk + '.' + qsp]) + 1; res.qshard = { b: qsk, part: qsp, name: ANIMALS[qsk].name }; }   // v293 三個都完成送碎片
      r[C.isle] = JSON.stringify(oq);
      res.got = { t: 'q', k: qid };
    } else if (a === 'fmclaim') {   // v294 領好友里程碑
      var fmo = isleOf_(r), fmn = num_(q.n), fmr = FR_MILE.filter(function (x) { return x[0] === fmn; })[0];
      fmo.fm = Array.isArray(fmo.fm) ? fmo.fm : [];
      if (!fmr) return { ok: false, err: 'bad', p: me };
      if (fmo.fm.indexOf(fmn) >= 0) return { ok: false, err: 'got', p: me };
      if (list_(r[C.friends]).length < fmn) return { ok: false, err: 'notyet', p: me };
      fmo.fm.push(fmn); r[C.isle] = JSON.stringify(fmo);
      r[C.dia] = num_(r[C.dia]) + fmr[1]; r[C.tdia] = num_(r[C.tdia]) + fmr[1];

    /* ----- 公告 ----- */
    } else if (a === 'annread') {
      var seq = Math.min(num_(q.seq), anns_().max);
      if (seq > num_(r[C.annSeen])) r[C.annSeen] = seq;
    } else if (a === 'annpost' || a === 'annedit' || a === 'anndel') {
      if (!me.ann) return { ok: false, err: 'admin', p: me };
      var ash = sheet_('公告', A_HEAD), atitle = text_(q.title, ANN_TITLE) || '公告', atext = body_(q.text, ANN_LEN);
      if (a !== 'anndel' && plain_(atext).length < 2) return { ok: false, err: 'annshort', p: me };
      if (a === 'annpost') {
        var an = ash.getLastRow() - 1, aid = (an > 0 ? num_(ash.getRange(an + 1, 1).getValue()) : 0) + 1;
        ash.appendRow([aid, new Date(), atitle, atext, r[C.nick], '', '']);
        r[C.annSeen] = aid; // 自己發的就當作看過
      } else {
        var arow = msgRow_(ash, q.id);
        if (!arow) return { ok: false, err: 'bad', p: me };
        if (a === 'annedit') { ash.getRange(arow, 3, 1, 1).setValue(atitle); ash.getRange(arow, 4, 1, 1).setValue(atext); ash.getRange(arow, 6, 1, 1).setValue(new Date()); }
        else ash.getRange(arow, 7, 1, 1).setValue('刪除');
      }
      CacheService.getScriptCache().remove('anns');

    /* ----- 好友 ----- */
    } else if (a === 'friends') {
      res.friends = friendsOf_(rows, r);
    } else if (a === 'fadd') {
      var j = findFid_(rows, q.fid);
      if (j < 0) return { ok: false, err: 'nofid', p: me };
      if (j === i) return { ok: false, err: 'self', p: me };
      var mine = list_(r[C.friends]), theirs = list_(rows[j][C.friends]), ofid = String(rows[j][C.fid]);
      if (mine.indexOf(ofid) < 0) {
        if (mine.length >= FRIEND_MAX) return { ok: false, err: 'fmax', p: me };
        mine.push(ofid); r[C.friends] = mine.join(','); frNew_(r, ofid);
      }
      if (theirs.indexOf(String(r[C.fid])) < 0 && theirs.length < FRIEND_MAX) {
        theirs.push(String(r[C.fid])); rows[j][C.friends] = theirs.join(','); frNew_(rows[j], String(r[C.fid])); touched[j] = 1;
      }
      res.added = pub_(rows[j]);
      res.friends = friendsOf_(rows, r);
    } else if (a === 'fdel') {
      var fid = String(q.fid || '').toUpperCase();
      if (list_(r[C.friends]).indexOf(fid) >= 0) frGone_(r, fid);
      r[C.friends] = list_(r[C.friends]).filter(function (f) { return f !== fid; }).join(',');
      var jd = findFid_(rows, fid);
      if (jd >= 0) {
        if (list_(rows[jd][C.friends]).indexOf(String(r[C.fid])) >= 0) frGone_(rows[jd], String(r[C.fid]));
        rows[jd][C.friends] = list_(rows[jd][C.friends]).filter(function (f) { return f !== String(r[C.fid]); }).join(',');
        touched[jd] = 1;
      }
      res.friends = friendsOf_(rows, r);
    } else if (a === 'gift') {
      var gk = String(q.k || ''), jg = findFid_(rows, q.fid);
      if (!RES[gk] || jg < 0) return { ok: false, err: 'bad', p: me };
      var gfid = String(rows[jg][C.fid]);
      if (list_(r[C.friends]).indexOf(gfid) < 0) return { ok: false, err: 'notfriend', p: me };
      var gl = list_(r[C.gifts]);
      if (gl.indexOf(gfid) >= 0) return { ok: false, err: 'gifted', p: me };
      if (num_(r[RES[gk].col]) < 5) return { ok: false, err: 'few', p: me };
      r[RES[gk].col] = num_(r[RES[gk].col]) - 5;
      rows[jg][RES[gk].col] = num_(rows[jg][RES[gk].col]) + 5;
      rows[jg][C.unread] = num_(rows[jg][C.unread]) + 1;
      touched[jg] = 1;
      gl.push(gfid); r[C.gifts] = gl.join(',');
      sheet_('悄悄話', N_HEAD).appendRow([new Date(), r[C.fid], r[C.nick], gfid, rows[jg][C.nick], '🎁 送你 5 個' + RES[gk].item]);
      res.friends = friendsOf_(rows, r);
    } else if (a === 'note') {
      var jn = findFid_(rows, q.fid), txt = body_(q.text, NOTE_LEN), nimgs = imgsIn_(q, IMG_MAX_N), nimgId = '';
      if (!nimgs) return { ok: false, err: 'imgbad', p: me };
      if (jn < 0 || (!plain_(txt) && !nimgs.length)) return { ok: false, err: 'bad', p: me };
      if (list_(r[C.friends]).indexOf(String(rows[jn][C.fid])) < 0) return { ok: false, err: 'notfriend', p: me };
      if (num_(r[C.noteN]) >= NOTE_DAY) return { ok: false, err: 'notemax', p: me };
      r[C.noteN] = num_(r[C.noteN]) + 1;
      rows[jn][C.unread] = num_(rows[jn][C.unread]) + 1;
      touched[jn] = 1;
      if (nimgs.length) { try { nimgId = imgsSave_('W', nimgs).join(','); } catch (nie) { return { ok: false, err: 'imgfail', p: me }; } }
      sheet_('悄悄話', N_HEAD).appendRow([new Date(), r[C.fid], r[C.nick], rows[jn][C.fid], rows[jn][C.nick], txt, nimgId, '', '', '']);
    } else if (a === 'nedit' || a === 'ndel') {
      /* v81 悄悄話：寄件人可以編輯、收回（雙方都看不到）；收件人可以從自己的收件匣刪掉（對方那邊還在） */
      var nf = noteRow_(q.id), myf = String(r[C.fid] || '');
      if (!nf || !myf || nf.v[8] === '收回') return { ok: false, err: 'bad', p: me };
      var nS = String(nf.v[1]) === myf, nR = String(nf.v[3]) === myf, nold = idList_(nf.v[6]);
      if (a === 'nedit') {
        if (!nS || sysNote_(nf.v[5])) return { ok: false, err: 'bad', p: me };
        var ntx = body_(q.text, NOTE_LEN), nadd = imgsIn_(q, IMG_MAX_N), nkeep = keepList_(q.keep, nold), nnew;
        if (!nadd || nkeep.length + nadd.length > IMG_MAX_N) return { ok: false, err: 'imgbad', p: me };
        if (!plain_(ntx) && !nkeep.length && !nadd.length) return { ok: false, err: 'bad', p: me };
        try { nnew = nkeep.concat(imgsSave_('W', nadd)); } catch (neie) { return { ok: false, err: 'imgfail', p: me }; }
        nold.forEach(function (k) { if (nnew.indexOf(k) < 0) msgImgTrash_(k); });
        editLog_('編輯悄悄話', q.id, r, plain_(nf.v[5]), nold, plain_(ntx), nnew);
        nf.v[5] = ntx; nf.v[6] = nnew.join(','); nf.v[7] = new Date();
      } else if (nS && !sysNote_(nf.v[5])) {
        nf.v[8] = '收回'; nold.forEach(msgImgTrash_);
        editLog_('收回悄悄話', q.id, r, plain_(nf.v[5]), nold, '', []);
      } else if (nR) nf.v[9] = 1;
      else return { ok: false, err: 'bad', p: me };
      nf.sh.getRange(nf.row, 1, 1, N_HEAD.length).setValues([nf.v]);
      res.inbox = inbox_(rows, myf);
    } else if (a === 'inbox') {
      res.inbox = inbox_(rows, String(r[C.fid]));
      r[C.unread] = 0;

    /* ----- 留言碼頭 ----- */
    } else if (a === 'msg') {
      var body = body_(q.text, MSG_LEN), mimgs = imgsIn_(q, IMG_MAX_N), mids = [];
      if (!mimgs) return { ok: false, err: 'imgbad', p: me };
      if (plain_(body).length < 2 && !mimgs.length) return { ok: false, err: 'msgshort', p: me };
      var mkey = msgKey_(q);
      if (!mkey || !cget_(mkey)) {
        if (num_(r[C.msgN]) >= MSG_DAY && !me.admin) return { ok: false, err: 'msgmax', p: me };
        var newMid = 'M' + Date.now().toString(36).toUpperCase();
        if (mimgs.length) { try { mids = imgsSave_('M', mimgs); } catch (ie) { return { ok: false, err: 'imgfail', p: me }; } }
        r[C.msgN] = num_(r[C.msgN]) + 1;
        r[C.msgLast] = Date.now();
        sheet_('留言板', M_HEAD).appendRow([newMid, new Date(), r[C.nick], r[C.code], r[C.av], body, '', '', '', '', mids.join(','), '']);
        if (mkey) cput_(mkey, 1, 600);
        bump_('msgs');
      }
    } else if (a === 'twlike') {   // v221 參觀小島：幫五行塔認證按讚（只是榮譽；再按收回；次數限制跟留言按讚共用）
      var jt = findFid_(rows, q.fid);
      if (jt < 0 || !r[C.fid]) return { ok: false, err: 'bad', p: me };
      if (String(rows[jt][C.fid]) === String(r[C.fid])) return { ok: false, err: 'likeself', p: me };
      var tto = isleOf_(rows[jt]);
      if (!twcTop_(tto)) return { ok: false, err: 'bad', p: me };
      var tlo = isleOf_(r), tld = day_(), tlq = tlo.lk && tlo.lk.d === tld ? tlo.lk : { d: tld, n: 0, t: 0 };
      if (Date.now() - num_(tlq.t) < LIKE_GAP) return { ok: false, err: 'likefast', p: me };
      if (num_(tlq.n) >= LIKE_DAY) return { ok: false, err: 'likemax', p: me };
      var twl = tto.twl && typeof tto.twl === 'object' ? tto.twl : { n: 0, by: [] }; if (!Array.isArray(twl.by)) twl.by = [];
      var tmf = String(r[C.fid]), tix = twl.by.indexOf(tmf);
      if (tix >= 0) { twl.by.splice(tix, 1); res.twLiked = false; } else { twl.by.push(tmf); res.twLiked = true; }
      twl.n = twl.by.length; tto.twl = twl; rows[jt][C.isle] = JSON.stringify(tto); touched[jt] = 1;
      res.twl = twl.n; tlq.n = num_(tlq.n) + 1; tlq.t = Date.now(); tlo.lk = tlq; r[C.isle] = JSON.stringify(tlo);
    } else if (a === 'like') {
      var lt = likeTarget_(String(q.id || ''));
      if (!lt) return { ok: false, err: 'bad', p: me };
      if (lt.w === String(r[C.code]).toUpperCase()) return { ok: false, err: 'likeself', p: me };
      var lio = isleOf_(r), lkd = day_(), lkq = lio.lk && lio.lk.d === lkd ? lio.lk : { d: lkd, n: 0, t: 0 };
      if (Date.now() - num_(lkq.t) < LIKE_GAP) return { ok: false, err: 'likefast', p: me };
      if (num_(lkq.n) >= LIKE_DAY) return { ok: false, err: 'likemax', p: me };
      var lsh = sheet_('按讚', LK_HEAD), ln = lsh.getLastRow() - 1, lvals = ln > 0 ? lsh.getRange(2, 1, ln, 2).getValues() : [], lmine = 0, lcnt = 0, lcode = String(r[C.code]).toUpperCase();
      lvals.forEach(function (v, x) { if (String(v[0]) !== lt.id) return; lcnt++; if (String(v[1]).toUpperCase() === lcode) lmine = x + 2; });
      if (lmine) { lsh.getRange(lmine, 1, 1, LK_HEAD.length).setValues([['', '', '', '']]); lcnt--; res.liked = false; }
      else { lsh.appendRow([lt.id, r[C.code], r[C.nick], new Date()]); lcnt++; res.liked = true; }
      res.likes = lcnt; lkq.n = num_(lkq.n) + 1; lkq.t = Date.now(); lio.lk = lkq; r[C.isle] = JSON.stringify(lio);
      bump_('msgs');
    } else if (a === 'msgreply') {
      var parentSheet = sheet_('留言板', M_HEAD), parentRow = msgRow_(parentSheet, q.id);
      if (!parentRow) return { ok: false, err: 'bad', p: me };
      var parent = parentSheet.getRange(parentRow, 1, 1, M_HEAD.length).getValues()[0];
      if (parent[9] === '隱藏' || parent[9] === '刪除') return { ok: false, err: 'bad', p: me };
      var replyBody = body_(q.text, MSG_LEN), rimgs = imgsIn_(q, IMG_MAX_N), replyImgId = '';
      if (!rimgs) return { ok: false, err: 'imgbad', p: me };
      if (plain_(replyBody).length < 2 && !rimgs.length) return { ok: false, err: 'msgshort', p: me };
      var rkey = msgKey_(q);
      if (!rkey || !cget_(rkey)) {
        if (num_(r[C.msgN]) >= MSG_DAY && !me.admin) return { ok: false, err: 'msgmax', p: me };
        if (rimgs.length) { try { replyImgId = imgsSave_('M', rimgs).join(','); } catch (rie) { return { ok: false, err: 'imgfail', p: me }; } }
        sheet_('留言回覆', MR_HEAD).appendRow([String(parent[0]), new Date(), r[C.nick], r[C.code], r[C.av], replyBody, replyImgId, '', '']);
        if (rkey) cput_(rkey, 1, 600);
        r[C.msgN] = num_(r[C.msgN]) + 1; r[C.msgLast] = Date.now(); notifyMsgReply_(rows, r, parent, plain_(replyBody) ? replyBody : '🖼️（圖片）', touched); bump_('msgs');
      }
    } else if (a === 'medit') {
      /* v81 編輯自己的留言或回覆：改文字、留下哪些舊圖、加新圖（合計最多 4 張）；改前內容記到「編輯紀錄」 */
      var fe = msgFind_(q.id);
      if (!fe || fe.parent[9] === '隱藏') return { ok: false, err: 'bad', p: me };
      if (fe.w !== String(r[C.code]).toUpperCase()) return { ok: false, err: 'admin', p: me };
      var etxt = body_(q.text, MSG_LEN), eadd = imgsIn_(q, IMG_MAX_N), ekeep = keepList_(q.keep, fe.imgs), enew;
      if (!eadd || ekeep.length + eadd.length > IMG_MAX_N) return { ok: false, err: 'imgbad', p: me };
      if (plain_(etxt).length < 2 && !ekeep.length && !eadd.length) return { ok: false, err: 'msgshort', p: me };
      try { enew = ekeep.concat(imgsSave_('M', eadd)); } catch (eie) { return { ok: false, err: 'imgfail', p: me }; }
      fe.imgs.forEach(function (k) { if (enew.indexOf(k) < 0) msgImgTrash_(k); });
      editLog_(fe.kind === 'm' ? '編輯留言' : '編輯回覆', q.id, r, fe.text, fe.imgs, plain_(etxt), enew);
      fe.v[5] = etxt;
      if (fe.kind === 'm') { fe.v[10] = enew.join(','); fe.v[11] = new Date(); fe.sh.getRange(fe.row, 1, 1, M_HEAD.length).setValues([fe.v]); }
      else { fe.v[6] = enew.join(','); fe.v[7] = new Date(); fe.sh.getRange(fe.row, 1, 1, MR_HEAD.length).setValues([fe.v]); }
      bump_('msgs');
    } else if (a === 'mdel' && String(q.id || '').indexOf('_') > 0) {
      /* v81 刪除回覆：本人或站長 */
      var fdl = msgFind_(q.id);
      if (!fdl || fdl.kind !== 'r') return { ok: false, err: 'bad', p: me };
      if (fdl.w !== String(r[C.code]).toUpperCase() && !me.admin) return { ok: false, err: 'admin', p: me };
      fdl.v[8] = '刪除'; fdl.sh.getRange(fdl.row, 1, 1, MR_HEAD.length).setValues([fdl.v]);
      fdl.imgs.forEach(msgImgTrash_);
      editLog_('刪除回覆', q.id, r, fdl.text, fdl.imgs, '', []);
      bump_('msgs');
    } else if (a === 'reply' || a === 'hide' || a === 'mdel') {
      var ms = sheet_('留言板', M_HEAD), mrow = msgRow_(ms, q.id);
      if (!mrow) return { ok: false, err: 'bad', p: me };
      var mv = ms.getRange(mrow, 1, 1, M_HEAD.length).getValues()[0];
      if (a === 'reply') {
        if (!me.admin) return { ok: false, err: 'admin', p: me };
        var rep = body_(q.text, MSG_LEN);
        if (!plain_(rep)) { mv[6] = ''; mv[7] = ''; mv[8] = ''; }
        else { var isNewReply = !mv[6]; if (mv[6] && mv[7]) mv[8] = new Date(); else mv[7] = new Date(); mv[6] = rep; if (isNewReply && mv[9] !== '隱藏' && mv[9] !== '刪除') notifyMsgReply_(rows, r, mv, rep, touched); }
      } else if (a === 'hide') {
        if (!me.admin) return { ok: false, err: 'admin', p: me };
        mv[9] = q.h ? '隱藏' : '';
      } else {
        if (String(mv[3]).toUpperCase() !== me.code.toUpperCase() && !me.admin) return { ok: false, err: 'admin', p: me };
        var dimgs = mainImgs_(mv);
        mv[9] = '刪除';
        msgImgTrash_(String(mv[0])); dimgs.forEach(msgImgTrash_);
        editLog_('刪除留言', String(mv[0]), r, plain_(mv[5]), dimgs, '', []);
      }
      ms.getRange(mrow, 1, 1, M_HEAD.length).setValues([mv]);
      bump_('msgs');
    } else {
      return { ok: false, err: 'bad' };
    }

    if (shopOp && shopId) {
      var shopSaved = isleOf_(r);
      shopRecords.push({id:shopId,sig:shopSig,time:Date.now()}); shopSaved.shopReceipts = shopRecords;
      r[C.isle] = JSON.stringify(shopSaved);
    }
    var gpendV = -1;   // v134 可領的守護獎勵份數（我的小島紅點、泡泡、守護面板用）；順便把時間到的守護結束掉、寄信
    if (a === 'me' || a === 'login' || a === 'daily' || a === 'gclaim' || a === 'gsubmit' || a === 'island') {
      try { var PG = guardsGet_(), pgn = Date.now(); if (Object.keys(PG).some(function (k) { return PG[k] && num_(PG[k].e) <= pgn; })) { guardSweep_(PG, rows, touched, pgn); guardsPut_(PG); }
        gpendV = guardPend_(isleOf_(r), PG, String(r[C.code]).toUpperCase(), pgn); } catch (e) {}
    }
    try { cmTail_(r, a, q, res, cmDrew); if (/^cm/.test(a)) res.cm = cmPub_(r, isleOf_(r)); } catch (e) { console.error('cmTail', e && e.message); }   // v307 藍心
    if (res.add) { r[C.bal] = num_(r[C.bal]) + res.add; r[C.earned] = num_(r[C.earned]) + res.add; }
    if (!num_(q.idle)) r[C.seen] = new Date();   // v66：網頁閒置時的自動同步（idle=1）不算在線，有實際操作才算
    sh.getRange(i + 2, 1, 1, P_HEAD.length).setValues([r]);
    Object.keys(touched).forEach(function (jx) { jx = Number(jx); sh.getRange(jx + 2, 1, 1, P_HEAD.length).setValues([rows[jx]]); });
    res.p = profile_(r); if (gpendV >= 0) res.p.gpend = gpendV;
    return res;
  } finally {
    if (MULTI_ON) { try { SpreadsheetApp.flush(); } catch (e) {} }   // v158 後面還有動作：先真的寫進試算表再放掉鎖
    lock.releaseLock();
    logAct_(a, 'ok', lk1 - lk0, Date.now() - lk1);   // v75：執行紀錄裡看得到每次寫入是哪個動作、等鎖與執行各花多久
  }
}
/* v328 拿寫入鎖之前先試讀一格：Google 試算表沒回應時，卡住的只有這個請求，不會佔著鎖擋住別人。
   故意讀「邀請碼」表而不是玩家表：玩家表一定要拿到鎖以後才讀，免得用到舊資料。同一次執行只試一次 */
var PROBE_ = 0, PROBE_MS_ = 0;
function probe_() {
  if (PROBE_) return; PROBE_ = 1; var t = Date.now();
  try { var sh = ss_().getSheetByName('邀請碼'); if (sh) sh.getRange(1, 1).getValue(); } catch (e) {}
  PROBE_MS_ = Date.now() - t;
}
/* v105 排不到鎖時，查出目前佔住寫入鎖的動作和已經佔了幾秒，寫進慢動作紀錄 */
function lockWho_() { var w = cget_('lockwho'); if (w && PERF_) PERF_.who = String(w[0]) + '（已佔 ' + Math.round((Date.now() - num_(w[1])) / 1000) + ' 秒）'; }
function logAct_(a, st, wait, run) { if (st !== 'start') { PERF_ = PERF_ || {}; PERF_.st = st; PERF_.wait = wait; PERF_.run = run; } try { console.log('act=' + a + ' ' + st + ' wait=' + wait + 'ms run=' + run + 'ms' + (run > 8000 ? ' SLOW' : '')); } catch (e) {} }

/* 造訪紀錄：一次掃過整張表，算好每座島的人數與最近 12 位，快取 2 分鐘（有人新留下足跡就清掉） */
var VIS_TTL = 120;
function visStats_() {
  var hit = cget_('vis');
  if (hit) return hit;
  var vs = sheet_('造訪紀錄', V_HEAD), n = vs.getLastRow() - 1, out = {};
  if (n > 0) {
    var rows = vs.getRange(2, 1, n, V_HEAD.length).getValues(), seen = {};
    for (var i = rows.length - 1; i >= 0; i--) {
      var r = rows[i], k = String(r[3]);
      if (!k || r[6] === '是' || seen[k + '|' + r[2]]) continue;
      seen[k + '|' + r[2]] = 1;
      var o = out[k] || (out[k] = { total: 0, list: [] });
      o.total++;
      if (o.list.length < 12) o.list.push({ nick: plain_(r[1]), d: Utilities.formatDate(new Date(r[0]), TZ, 'M/d') });
    }
  }
  cput_('vis', out, VIS_TTL);
  return out;
}
function visitors_(isle) { return (isle && visStats_()[isle]) || { list: [], total: 0 }; }

/* 排行榜：coin（目前金幣）、res（累計採集的物資）、dia（v61 起：手上現有的鑽石）。
   三份名單一起算好，在 Google 快取放 60 秒，期間不用重讀整張玩家表。 */
var TOP_TTL = 60;
function topLists_() {
  var cache = CacheService.getScriptCache(), hit = cache.get('top8');   // v97 多了能力試煉榜
  if (hit) return JSON.parse(hit);
  var rows = rows_(players_()), out = {}, isl = rows.map(isleOf_), scoreOf = {}; var nowT = Date.now();
  rows.forEach(function (r, x) { scoreOf[x] = isleScore_(isl[x]); });
  /* v65 神獸榜：小島上每隻神獸的 HP 加總（神獸戰力）；bs 是擁有的神獸與 IV、等級 */
  var powOf = {}, bsOf = {};
  rows.forEach(function (r, x) { var p = 0, bs = []; (isl[x].pets || []).forEach(function (pt) { if (!isBeast_(pt.k)) return; var iv = ivOf_(pt), lv = petLv_(pt); var hp = beastPow_(pt); p += hp; bs.push({ k: pt.k, iv: iv, lv: lv, hp: hp, aw: pt.aw ? 1 : 0, sh: pt.sh ? 1 : 0 }); }); powOf[x] = p; bsOf[x] = bs; });   // v77 排行榜每隻多帶 HP
  [['coin', C.bal], ['res', C.tres], ['dia', C.dia], ['isle', -1], ['beast', -2]].forEach(function (kc) {   // v61：鑽石榜改看手上現有的鑽石
    var k = kc[0], col = kc[1];
    var val = function (r) { return col === -2 ? powOf[rows.indexOf(r)] : col < 0 ? scoreOf[rows.indexOf(r)] : num_(r[col]); };
    out[k] = rows
      .filter(function (r) { return r[C.nick] && r[C.admin] !== '是' && (k === 'coin' || val(r) > 0); })
      .sort(function (x, y) { return val(y) - val(x); })
      .slice(0, 20)
      .map(function (r) {
        var o = { c: String(r[C.code]).toUpperCase(), nick: plain_(r[C.nick]), av: plain_(r[C.av]), v: val(r), bal: num_(r[C.bal]), fid: String(r[C.fid] || '') };
        if (r[C.seen] && nowT - new Date(r[C.seen]).getTime() < ONLINE_WIN) o.on = 1;   // 在線（跟上面「現在 X 位在線」同一個判斷）
        if (k === 'res') o.bag = bag_(r);
        if (k === 'beast') o.bs = bsOf[rows.indexOf(r)];
        return o;
      });
  });
  // 可以航向的小島：開放參觀、有蓋東西的玩家
  var voy = [];
  rows.forEach(function (r, x) {
    if (!r[C.nick] || r[C.admin] === '是' || r[C.open] === '否' || !scoreOf[x]) return;
    voy.push({ fid: String(r[C.fid] || ''), nick: plain_(r[C.nick]), av: plain_(r[C.av]), score: scoreOf[x], h: isl[x].h, pets: isl[x].pets.length, seen: r[C.seen] ? new Date(r[C.seen]).getTime() : 0 });
  });
  out.voy = voy.sort(function (p, q) { return q.score - p.score; }).slice(0, VOY_KEEP);
  // 登島船長總人數：所有有暱稱的一般玩家（不含站長帳號），不是只算排行榜前 20 名
  out.n = rows.filter(function (r) { return r[C.nick] && r[C.admin] !== '是'; }).length;
  var onR = rows.filter(function (r) { return r[C.nick] && r[C.admin] !== '是' && r[C.seen] && nowT - new Date(r[C.seen]).getTime() < ONLINE_WIN; });
  out.on = onR.length;
  /* v304 排行榜「在線」分頁：全部在線的船長（不只上榜的），剛操作過的在前 */
  out.onl = onR.sort(function (x, y) { return new Date(y[C.seen]).getTime() - new Date(x[C.seen]).getTime(); }).slice(0, 100)
    .map(function (r) { return { c: String(r[C.code]).toUpperCase(), nick: plain_(r[C.nick]), av: plain_(r[C.av]), fid: String(r[C.fid] || '') }; });
    /* v97 能力試煉榜（指令百科島）：最高分在前，同分比用時 */
  out.cw = rows.map(function (r, x) { return { r: r, w: isl[x].cwr }; })
    .filter(function (o) { return o.r[C.nick] && o.r[C.admin] !== '是' && o.w && num_(o.w.n) > 0 && num_(o.w.b) >= 0; })
    .sort(function (p, q) { return (num_(q.w.b) - num_(p.w.b)) || (num_(p.w.ms) - num_(q.w.ms)); })
    .slice(0, 500)
    .map(function (o) { return { c: String(o.r[C.code]).toUpperCase(), nick: plain_(o.r[C.nick]), av: plain_(o.r[C.av]), fid: String(o.r[C.fid] || ''), b: num_(o.w.b), ms: num_(o.w.ms), n: num_(o.w.n), p: num_(o.w.p) }; });
  /* v116 本週榜：每人這週的最佳成績 */
  out.cww = rows.map(function (r, x) { return { r: r, w: isl[x].cww }; })
    .filter(function (o) { return o.r[C.nick] && o.r[C.admin] !== '是' && o.w && num_(o.w.n) > 0; })
    .sort(function (p, q) { return (num_(q.w.b) - num_(p.w.b)) || (num_(p.w.ms) - num_(q.w.ms)); })
    .slice(0, 500)
    .map(function (o) { return { c: String(o.r[C.code]).toUpperCase(), nick: plain_(o.r[C.nick]), av: plain_(o.r[C.av]), fid: String(o.r[C.fid] || ''), b: num_(o.w.b), ms: num_(o.w.ms), n: num_(o.w.n), p: 0, w: num_(o.w.w) }; });
  /* v149 五行塔週榜：層數→本週困難題答對數→先到的在前；twp 是上週前 3 名（名人堂） */
  var twk = twWeek_(), twRow = function (w) { return function (rx) { var x = rx[0], tr = twRec_(isl[x], w); return tr && twUp_(tr) > 0 ? { r: rows[x], t: tr } : null; }; };
  var twList = function (w, n) { return rows.map(function (r0, x) { return [x]; }).map(twRow(w)).filter(function (o) { return o && o.r[C.nick] && o.r[C.admin] !== '是'; })
    .sort(function (p, q) { return twBetter_(q.t, p.t); }).slice(0, n)
    .map(function (o) { return { c: String(o.r[C.code]).toUpperCase(), nick: plain_(o.r[C.nick]), av: plain_(o.r[C.av]), fid: String(o.r[C.fid] || ''), fl: num_(o.t.fl), up: twUp_(o.t), hq: num_(o.t.hq), t: num_(o.t.t), bk: String(o.t.bk || '') }; }); };
  out.tw = twList(twk, 500); out.twp = twList(twk - 1, 3);
  /* v223 五行塔總榜：歷來最高層→先到的在前（只是榮譽） */
  out.twa = rows.map(function (r0, x) { var t = isl[x].tw || {}; return num_(t.top) > 0 && r0[C.nick] && r0[C.admin] !== '是' ? { c: String(r0[C.code]).toUpperCase(), nick: plain_(r0[C.nick]), av: plain_(r0[C.av]), fid: String(r0[C.fid] || ''), top: num_(t.top), t: num_(t.t), bk: String(t.bk || '') } : null; })
    .filter(function (o) { return o; }).sort(function (p, q) { return q.top - p.top || p.t - q.t; }).slice(0, 500);
  /* v150 CAD 總積分：本週榜（同分比誰先到）、累計榜、上週前 3 名 */
  var cadRow = function (r0, x, c) { return { c: String(r0[C.code]).toUpperCase(), nick: plain_(r0[C.nick]), av: plain_(r0[C.av]), fid: String(r0[C.fid] || ''), v: num_(c.p), at: num_(c.at) }; };
  var cadOk = function (r0) { return r0[C.nick] && r0[C.admin] !== '是'; };
  var cadW = function (w, n) { var L = []; rows.forEach(function (r0, x) { var c = cadRec_(isl[x], w); if (cadOk(r0) && c && num_(c.p) > 0) L.push(cadRow(r0, x, c)); }); return L.sort(function (p, q) { return cadBetter_({ p: q.v, at: q.at }, { p: p.v, at: p.at }); }).slice(0, n); };
  out.cad = cadW(twk, 500); out.cadp = cadW(twk - 1, 3);
  out.cadt = rows.map(function (r0, x) { return { r: r0, c: isl[x].cad }; }).filter(function (o) { return cadOk(o.r) && o.c && num_(o.c.t) > 0; })
    .sort(function (p, q) { return num_(q.c.t) - num_(p.c.t); }).slice(0, 20).map(function (o) { return { c: String(o.r[C.code]).toUpperCase(), nick: plain_(o.r[C.nick]), av: plain_(o.r[C.av]), fid: String(o.r[C.fid] || ''), v: num_(o.c.t) }; });
  try { cache.put('top8', JSON.stringify(out), TOP_TTL); } catch (e) {}
  return out;
}
/* ---------- v307 CAD 闖關島：進度、藍心、獎勵、證明都由後台記；答題在網頁上進行，所以每關給得少 ---------- */
var CM_LV = 300, CM_PQ = 50, CM_MAX = 10, CM_FREE = 3, CM_GUEST = 10;
var CM_SRC = { ga: 3, tw: 2, tr: 2, cw: 3, gc: 1, fr: 1 };   // 藍心來源一天最多幾顆：採集、五行塔、試煉、指令百科、扭蛋、好友
var CM_GA = [5, 10, 15], CM_GACHA_P = 0.3, CM_GAP = 150000, CM_GATHER = { gather: 1, chopwood: 1, harvest: 1, pick: 1, fish: 1 };
var CM_FOOD = ['fruit', 'carrot', 'tomato', 'cabbage', 'corn', 'pumpkin'], CM_MAT = ['wood', 'stone', 'iron'];
var CM_RWD = { food: [2, 2, 3, 3, 4, 4], mat: [3, 3, 4, 4, 5, 5], coin: [3, 3, 4, 4, 5, 5], dia: [1, 1, 2, 2, 3, 3], bdia: [3, 4, 5, 6, 8, 10], gem: [[2, 1], [2, 2], [3, 1], [3, 2], [4, 1], [5, 1]] };
var CM_W0 = 2972;   // 闖關島上線那一週（twWeek_）：沒有週紀錄的船長，過的關都算在這一週
var CM_DF = ['入門', '基礎', '進階', '熟練', '專業', '大師'];
/* o.cm：s＝每關的星星（"3213…"，長度就是過了幾關）、h＝今天的藍心（n 現在幾顆、st 今天一開始幾顆、got 今天又拿幾顆、s 各來源）、tk＝正在挑戰的那一關、rc＝最近的結算（重送用）、ct＝證明日期、gp＝還沒選屬性的寶石、cmsd＝哪天送過好友、fd＝收過哪天的好友藍心 */
function cmOf_(o) {
  var c = o.cm && typeof o.cm === 'object' && !Array.isArray(o.cm) ? o.cm : { s: '' }, d = day_(), h = c.h && typeof c.h === 'object' ? c.h : null;
  c.s = /^[1-3]+$/.test(String(c.s || '')) ? String(c.s) : '';
  if (!c.fz) {   // v317 前 10 關改成不扣藍心：把之前在前 10 關用掉的補回來一次，手上最多 10 顆
    var us = h ? Math.max(0, num_(h.st) + num_(h.got) - num_(h.n)) : 0, up = c.s.length - CM_GUEST;
    if (us) h.n = Math.min(CM_MAX, num_(h.n) + (up < 0 ? us : c.gs ? 0 : Math.max(0, us - up)));
    c.fz = 1;
  }
  if (!h || h.d !== d) { var lf = h ? Math.min(CM_MAX, num_(h.n)) : 0, st = Math.min(CM_MAX, lf + CM_FREE); c.h = { d: d, n: st, st: st, lf: lf, got: 0, on: 0, ga: 0, gw: 0, gn: 0, f0: num_((o.tw || {}).fl), s: {} }; }
  c.rc = Array.isArray(c.rc) ? c.rc.slice(-6) : []; c.ct = c.ct && typeof c.ct === 'object' ? c.ct : {}; c.gp = c.gp && typeof c.gp === 'object' ? c.gp : {};
  o.cm = c; return c;
}
function cmRoom_(h) { return Math.max(0, CM_MAX - num_(h.st) - num_(h.got)); }   // 今天還能拿幾顆：用掉不會補額度
function cmTo_(c, k, t) {   // 把某個來源補到今天第 t 顆，回傳實際拿到幾顆
  var h = c.h, w = Math.min(CM_SRC[k], t) - num_(h.s[k]); if (w <= 0) return 0;
  h.s[k] = num_(h.s[k]) + w; var g = Math.min(w, cmRoom_(h)); h.got = num_(h.got) + g; h.n = num_(h.n) + g; return g;
}
function cmQAll_(r, o) { return !!o.q && o.q.d === day_() && Array.isArray(o.q.ids) && o.q.ids.length > 0 && o.q.ids.every(function (id) { return o.q.done.indexOf(id) >= 0 || (QUESTS[id] && QUESTS[id].chk(r, o)); }); }
/* 每個寫入動作的最後跑一次：累計在線時間（兩次操作間隔 2 分半內才算），看這個動作有沒有賺到藍心 */
function cmTail_(r, a, q, res, drew) {
  if (num_(q.idle)) return;
  var o = isleOf_(r), c = cmOf_(o), h = c.h, now = Date.now(), g = 0, k = '', add = function (x, t) { var v = cmTo_(c, x, t); if (v) { g += v; k = x; } };
  var gap = now - num_(h.la); if (num_(h.la) && gap > 0 && gap <= CM_GAP) h.on = num_(h.on) + gap; h.la = now;
  if (CM_GATHER[a]) {
    h.ga = num_(h.ga) + 1; var had = num_(h.s.ga);
    if (had < 3 && h.on >= CM_GA[had] * 60000 && h.ga >= CM_GA[had]) { h.gw = num_(h.gw) + 1; if (h.gw >= 5 || Math.random() < 0.34) { h.gw = 0; add('ga', had + 1); } }
  }
  if (a === 'twgo' || a === 'twq' || a === 'twa') { var up = num_((o.tw || {}).fl) - num_(h.f0); if (num_(h.f0) < TW_FLOORS) add('tw', up >= 5 ? 2 : 1); }
  if (a === 'trial' && res.trial) add('tr', num_(btOf_(o).st) >= BT_SHARD_DAY ? 2 : 1);
  if (a === 'gsubmit' && res.gres && res.gres.is === 'cmdwiki') { var cs = num_(res.gres.score); if (cs >= CW_PASS) add('cw', cs >= 20 ? 3 : 2); }
  if (drew) { h.gn = num_(h.gn) + 1; if (!num_(h.s.gc) && Math.random() < CM_GACHA_P) add('gc', 1); }
  if (num_(h.f0) >= TW_FLOORS && num_(h.s.tw) < 2 && cmQAll_(r, o)) add('tw', 2);   // 五行塔全破的船長：三個今日任務都完成就補 2 顆
  if (g) res.cmh = { n: g, k: k, h: h.n };
  r[C.isle] = JSON.stringify(o);
}
/* v336 以前送的藍心（cmsd）：還沒領的可以領到隔天，之後就不會再有 */
function cmFrDay_(rows, r, c) {
  var y = day_(-1), best = 0; if (num_(c.h.s.fr) || !cmRoom_(c.h)) return 0;
  list_(r[C.friends]).forEach(function (f) { var j = findFid_(rows, f); if (j < 0) return; var m = String(rows[j][C.isle] || '').match(/"cmsd":(\d{8})/), d = m ? Number(m[1]) : 0; if (d >= y && d > num_(c.fd) && d > best) best = d; });
  return best;
}
/* v314 闖關排行榜：c.wk＝{w 哪一週, f 這週開始時過了幾關, t 最後過關時間}，c.wl＝上一次有過關的那週 {w,n,st,t} */
function cmSt_(s) { var v = 0; for (var i = 0; i < s.length; i++) v += num_(s.charAt(i)); return v; }
function cmWk_(c, w) {
  var k = c.wk, f = k ? num_(k.f) : 0; if (w > CM_W0) f = Math.max(f, CM_GUEST);   // v317 上線第二週起，本週榜從第 11 關開始算（第一週已經上榜的不動）
  if ((k ? num_(k.w) : CM_W0) === w) return c.s.length > f ? { n: c.s.length - f, st: cmSt_(c.s.slice(f)), t: k ? num_(k.t) : 0 } : null;
  return c.wl && num_(c.wl.w) === w ? c.wl : null;
}
function cmWkUp_(c) {   // 過新的一關之前先跑：換週時把上週收好
  var w = twWeek_(), k = c.wk, now = Date.now(); if (k && num_(k.w) === w) { k.t = now; return; }
  var pw = k ? num_(k.w) : CM_W0, old = pw !== w && cmWk_(c, pw); if (old) c.wl = { w: pw, n: old.n, st: old.st, t: old.t };
  c.wk = { w: w, f: !k && w === CM_W0 ? 0 : c.s.length, t: now };
}
function cmTopL_() {   // [登島碼, 暱稱, 頭像, 海島編號, 關數, 星星, 時間]，站長不列入；快取 60 秒
  var hit = cget_('cmtop'); if (hit) return hit;
  var wk = twWeek_(), out = { wk: wk, w: [], p: [], a: [] };
  rows_(players_()).forEach(function (r) {
    if (!r[C.code] || !r[C.nick] || r[C.admin] === '是' || !/"cm":\{"s":"[1-3]/.test(String(r[C.isle] || ''))) return;
    var c; try { c = JSON.parse(r[C.isle]).cm; } catch (e) { return; }
    if (!/^[1-3]+$/.test(String(c.s || ''))) return;
    var id = [String(r[C.code]).toUpperCase(), plain_(r[C.nick]), plain_(r[C.av]), String(r[C.fid] || '')], a = cmWk_(c, wk), b = cmWk_(c, wk - 1);
    out.a.push(id.concat([c.s.length, cmSt_(c.s), c.wk ? num_(c.wk.t) : 0]));
    if (a) out.w.push(id.concat([a.n, a.st, a.t, c.s.length])); if (b) out.p.push(id.concat([b.n, b.st, b.t]));
  });
  ['w', 'p', 'a'].forEach(function (k) { out[k].sort(function (x, y) { return y[4] - x[4] || y[5] - x[5] || x[6] - y[6]; }); });
  out.p = out.p.slice(0, 3); ['w', 'a'].forEach(function (k) { out[k + 'n'] = out[k].length; out[k] = out[k].slice(0, 300); });
  cput_('cmtop', out, TOP_TTL); return out;
}
/* v352 闖關島本週榜前 3 名：每週一起第一次登島時送隨機物資（第 1 名 3 份、第 2 名 2 份、第 3 名 1 份，每份不同種）。管理員帳號不列入，其他人（含蘋果爸）規則都一樣。c.pd＝已結算到哪一週 */
var CM_WP0 = 2972, CM_WPZ = [3, 2, 1], CM_WIT = [['wood', 30], ['stone', 30], ['iron', 30], ['fruit', 25], ['bfruit', 3], ['sand', 2]], CM_WNM = { wood: '🪵 木材', stone: '🪨 石頭', iron: '🔩 鐵礦', fruit: '🍎 水果', bfruit: '🍑 神獸果', sand: '✨ 五行結界砂' };

function cmSettle_(r, rows, res) {
  if (r[C.admin] === '是') return;
  var pw = twWeek_() - 1, o = isleOf_(r), c = o.cm; if (pw < CM_WP0 || !c || typeof c !== 'object' || num_(c.pd) >= pw || !/^[1-3]+$/.test(String(c.s || ''))) return;
  var me = cmWk_(c, pw), code = String(r[C.code]), better = 0; c.pd = pw;
  if (me) {
    rows.forEach(function (rr) {
      if (String(rr[C.code]) === code || !rr[C.code] || !rr[C.nick] || rr[C.admin] === '是' || !/"cm":\{"s":"[1-3]/.test(String(rr[C.isle] || ''))) return;
      var x; try { x = JSON.parse(rr[C.isle]).cm; } catch (e) { return; }
      if (!/^[1-3]+$/.test(String(x.s || ''))) return;
      var w = cmWk_(x, pw); if (w && (num_(w.n) - num_(me.n) || num_(w.st) - num_(me.st) || num_(me.t) - num_(w.t)) > 0) better++;
    });
    var rk = better + 1, L = CM_WIT.slice(), got = {};
    if (rk <= CM_WPZ.length) {
      for (var i = 0; i < CM_WPZ[rk - 1]; i++) {
        var it = L.splice(Math.floor(Math.random() * L.length), 1)[0], k = it[0]; got[k] = it[1];
        if (k === 'bfruit') btOf_(o).fr = num_(btOf_(o).fr) + it[1]; else if (k === 'sand') guOf_(o).sand = num_(guOf_(o).sand) + it[1]; else r[BAG_COL[k]] = num_(r[BAG_COL[k]]) + it[1];
      }
      res.cmprize = { rk: rk, n: num_(me.n), got: got };
      try { sheet_('悄悄話', N_HEAD).appendRow([new Date(), 'CADISLE', '🗺️ CAD 闖關島', r[C.fid], r[C.nick], '🏆 恭喜！你上週在 CAD 闖關島過了 ' + num_(me.n) + ' 關，拿到第 ' + rk + ' 名的獎勵：' + Object.keys(got).map(function (k) { return CM_WNM[k] + ' ×' + got[k]; }).join('、') + '，已經放進背包。']); r[C.unread] = num_(r[C.unread]) + 1; } catch (e) {}
    }
  }
  r[C.isle] = JSON.stringify(o);
}
function cmTop_(q) {   // 本週榜、總榜各前 20 名＋自己的名次＋上週前 3 名（不回傳登島碼）
  var T = cmTopL_(), code = String(q.code || '').toUpperCase(), pub = function (o, i) { return { rk: i + 1, nick: o[1], av: o[2], fid: o[3], n: o[4], st: o[5], g: o[7], me: !!code && o[0] === code ? 1 : 0 }; };   // v355 g＝本週榜的人闖到第幾關
  var pack = function (L, n) { var A = L.map(pub); return { total: n, top: A.slice(0, 20), me: A.filter(function (x) { return x.me; })[0] || null }; };
  return { ok: true, wk: T.wk, w: pack(T.w, T.wn), a: pack(T.a, T.an), prev: T.p.map(pub) };   // 欄位不能叫 p：網頁會當成玩家資料
}
/* 每關固定的獎勵種類：用海島編號算出來，網頁也算得到，過關當下就能顯示 */
function cmRw_(fid, n) { var h = hash_('cmr|' + fid + '|' + n); return { f: CM_FOOD[h % 6], m: CM_MAT[(h >>> 8) % 3] }; }
function cmPay_(r, o, c, n, first, three, res) {
  var d = Math.floor((n - 1) / CM_PQ), w = cmRw_(String(r[C.fid] || ''), n), gl = [];
  var dia = function (v) { r[C.dia] = num_(r[C.dia]) + v; r[C.tdia] = num_(r[C.tdia]) + v; gl.push({ k: 'dia', n: v }); };
  if (first) {
    if (n % CM_PQ === 0) { dia(CM_RWD.bdia[d]); c.gp[n] = 1; }
    else if (n % 10 === 0) { res.add = num_(res.add) + CM_RWD.coin[d]; gl.push({ k: 'coin', n: CM_RWD.coin[d] }); dia(CM_RWD.dia[d]); }
    else { var fn = CM_RWD.food[d]; if (w.f === 'fruit') r[C.fruit] = num_(r[C.fruit]) + fn; else o.veg[w.f] = num_(o.veg[w.f]) + fn; gl.push({ k: w.f, n: fn }); }
  }
  if (three && n % 10) { r[BAG_COL[w.m]] = num_(r[BAG_COL[w.m]]) + CM_RWD.mat[d]; gl.push({ k: w.m, n: CM_RWD.mat[d], s3: 1 }); }
  return gl;
}
function cmcId_(code, lv) { var h = hash_('cmc|' + String(code).toUpperCase() + '|' + lv).toString(36).toUpperCase(); while (h.length < 5) h = '0' + h; return 'CM' + lv + '-' + h.slice(-5); }
function cmCt_(c, code) { var m = {}; Object.keys(c.ct).forEach(function (k) { m[k] = { t: num_(c.ct[k]), no: cmcId_(code, (Number(k) + 1) * CM_PQ) }; }); return m; }
function cmAch_(r, o) {   // 我的成就：都從現有紀錄算出來，不另外存
  var f = function (k) { return num_((o.fac[k] || {}).lv); }, dl = function (k) { return num_(o.dl[k]) || (o.deco.indexOf(k) >= 0 ? 1 : 0); };
  return { tw: Math.max(num_((o.tw || {}).top), num_((o.tw || {}).fl)), pet: ['tiger', 'qilin', 'dragon', 'phoenix', 'tortoise'].map(function (k) { return ['n', 'aw', 'sh', 'top'].map(function (v) { return o.cx[k + '.' + v] ? 1 : 0; }); }),
    bd: [num_(o.h), o.fields, o.trees.length, dl('fountain'), dl('tower'), o.xl, o.tl, f('lumber'), f('quarry'), f('forge'), f('depot'), f('kitchen'), f('fish'), f('studio')], fr: list_(r[C.friends]).length };
}
/* v322 第 51 關起要帶神獸：每 50 關多 1 隻、屬性不同，有召喚到就算，不看等級和覺醒（v312 原本要 Lv10 覺醒）；上陣中的和收藏裡的都算。回傳 5 種各有沒有（順序同成就） */
function cmAw_(o) {
  var col = bcolOf_(o);
  return ['tiger', 'qilin', 'dragon', 'phoenix', 'tortoise'].map(function (k) { return o.pets.some(function (p) { return p.k === k; }) || (col[k] || []).length ? 1 : 0; });
}
function cmPub_(r, o) {
  var c = cmOf_(o), h = c.h;
  return { s: c.s, lv: CM_LV, aw: cmAw_(o), gp: c.gp, ct: cmCt_(c, r[C.code]), gs: c.gs ? 1 : 0, full: num_(h.f0) >= TW_FLOORS ? 1 : 0, sent: num_(c.sd) === day_() ? 1 : 0,
    h: { n: h.n, st: h.st, lf: h.lf, got: h.got, on: Math.floor(num_(h.on) / 60000), ga: num_(h.ga), gn: num_(h.gn), s: h.s } };
}
function cmState_(q) {   // 打開地圖：只讀、不排隊等鎖
  var rows = rows_(players_()), i = find_(rows, q.code); if (i < 0) return { ok: false, err: 'nocode' };
  var r = rows[i], o = isleOf_(r), c = cmOf_(o), pub = cmPub_(r, o);
  var fl = list_(r[C.friends]).map(function (f) { var j = findFid_(rows, f); if (j < 0) return null; var m = String(rows[j][C.isle] || '').match(/"cm":\{"s":"([1-3]+)"/); return m ? { f: f, n: plain_(rows[j][C.nick]), a: plain_(rows[j][C.av]), l: m[1].length } : null; }).filter(Boolean);
  /* v317 每一關目前有幾位船長（正要挑戰的那一關）：好友另外顯示名字，所以不算好友、自己和站長 */
  var pn = {}, sk = {}; list_(r[C.friends]).forEach(function (f) { sk[f] = 1; });
  rows.forEach(function (x, j) { if (j === i || !x[C.code] || !x[C.nick] || x[C.admin] === '是' || sk[String(x[C.fid])]) return; var m = String(x[C.isle] || '').match(/"cm":\{"s":"([1-3]+)"/); if (m) { var at = Math.min(CM_LV, m[1].length + 1); pn[at] = (pn[at] || 0) + 1; } });
  return { ok: true, cm: pub, pn: pn, fr: fl, fn: list_(r[C.friends]).length, frp: cmFrDay_(rows, r, c) ? 1 : 0, ach: cmAch_(r, o) };
}
function cmFriend_(q) {   // 看別人的成就：跟參觀小島同一套規則（好友，或開放參觀的船長）
  var rows = rows_(players_()), i = find_(rows, q.code); if (i < 0) return { ok: false, err: 'nocode' };
  var j = findFid_(rows, q.fid); if (j < 0) return { ok: false, err: 'nofid' };
  var x = rows[j]; if (x[C.open] === '否' && j !== i && list_(rows[i][C.friends]).indexOf(String(x[C.fid])) < 0) return { ok: false, err: 'closed' };
  var o = isleOf_(x), c = cmOf_(o); return { ok: true, nick: plain_(x[C.nick]), av: plain_(x[C.av]), s: c.s, ct: cmCt_(c, x[C.code]), ach: cmAch_(x, o) };
}
function cmVerify_(q) {   // 查驗闖關證明：只回暱稱、頭像、星星、日期
  var id = String(q.id || '').toUpperCase().replace(/\s+/g, ''), m = id.match(/^CM(50|100|150|200|250|300)-([0-9A-Z]{5})$/); if (!m) return { ok: true, found: false, bad: 1 };
  var ck = 'cmcv:' + id, hit = cget_(ck); if (hit) return hit;
  var lv = num_(m[1]), k = lv / CM_PQ - 1, res = { ok: true, found: false, id: id };
  rows_(players_()).some(function (r) {
    if (!r[C.code] || cmcId_(r[C.code], lv) !== id) return false;
    var c = cmOf_(isleOf_(r)), st = 0; if (c.ct[k]) { c.s.substr(k * CM_PQ, CM_PQ).split('').forEach(function (z) { st += num_(z); }); res = { ok: true, found: true, id: id, lv: lv, name: CM_DF[k], nick: plain_(r[C.nick]), av: plain_(r[C.av]), t: num_(c.ct[k]), st: st }; }
    return true;
  });
  cput_(ck, res, res.found ? 21600 : 600); return res;
}
/* 新小島公告：網頁上線後由站方打開一次，只會貼一則 */
function cmOpen_() {
  var props = PropertiesService.getScriptProperties(); if (props.getProperty('annCm1')) return { ok: true, done: 1 };
  var lock = LockService.getScriptLock(); if (!lock.tryLock(LOCK_WAIT)) return { ok: false, err: 'busy' };
  try {
    if (props.getProperty('annCm1')) return { ok: true, done: 1 };
    var sh = sheet_('公告', A_HEAD), n = sh.getLastRow() - 1, id = (n > 0 ? num_(sh.getRange(n + 1, 1).getValue()) : 0) + 1;
    sh.appendRow([id, new Date(), '新小島誕生：CAD 闖關島', '🆕 新小島誕生：CAD 闖關島！座標尋寶、畫圖、找碴，50 關等你挑戰。每 10 關打小魔王拿寶箱，打贏第 50 關大魔王，還有闖關證明。訪客也能免費玩前 10 關！', '蘋果爸', '', '']);
    props.setProperty('annCm1', String(Date.now())); CacheService.getScriptCache().remove('anns'); return { ok: true, id: id };
  } finally { lock.releaseLock(); }
}
/* 闖關島的寫入動作：開始、結算、選寶石、送藍心、收藍心、訪客加入帶進度 */
/* v336 送好友：一次送給所有好友，好友和自己各加 1 顆；「好友」這一項每人一天只加 1 顆（送出、收到先到先算），額度滿的不加也不通知 */
function cmSend_(rows, r, c, touched, res) {
  var d = day_(), L = [], t = Date.now(); if (num_(c.sd) === d) return;
  list_(r[C.friends]).forEach(function (f) {
    var j = findFid_(rows, f); if (j < 0) return; var fo = isleOf_(rows[j]), fc = cmOf_(fo);
    if (num_(fc.h.s.fr) || !cmTo_(fc, 'fr', 1)) return;
    fc.fd = d; rows[j][C.isle] = JSON.stringify(fo); rows[j][C.unread] = num_(rows[j][C.unread]) + 1; touched[j] = 1;
    L.push([new Date(t + L.length), 'HEART', '💙 藍心', rows[j][C.fid], rows[j][C.nick], '💙 ' + plain_(r[C.nick]) + ' 送你 1 顆藍心，已經幫你存好了，可以去 CAD 闖關島挑戰！', '', '', '', '']);
  });
  if (L.length) try {
    var sh = sheet_('悄悄話', N_HEAD), n = sh.getLastRow(), mx = sh.getMaxRows ? sh.getMaxRows() : n + L.length;
    if (mx < n + L.length) sh.insertRowsAfter(mx, n + L.length - mx);
    sh.getRange(n + 1, 1, L.length, N_HEAD.length).setValues(L);
  } catch (e) { console.error('cmSend', e && e.message); }
  var g = cmTo_(c, 'fr', 1); c.sd = c.fd = d; res.cs = { n: L.length, g: g }; if (g) res.cmh = { n: g, k: 'fr', h: c.h.n };
}
function cmAct_(a, q, rows, r, res, touched) {
  var o = isleOf_(r), c = cmOf_(o), h = c.h, now = Date.now(), id = String(q.id || ''), n = Math.floor(num_(q.n)), okId = /^[A-Za-z0-9_-]{12,80}$/.test(id);
  if (a === 'cmgo') {
    if (!okId || n < 1 || n > CM_LV) return 'bad';
    if (!(c.tk && c.tk.id === id) && !c.rc.some(function (x) { return x.id === id; })) {
      if (n > c.s.length + 1) return 'cmorder';
      if (n === c.s.length + 1 && cmAw_(o).filter(Boolean).length < Math.floor((n - 1) / CM_PQ)) return 'cmpet';
      if (n === c.s.length + 1 && n > CM_GUEST) { if (num_(h.n) < 1) return 'cmheart'; h.n--; }   // 第 11 關起的新關卡：過不過都扣 1 顆；前 10 關和重玩過關的不扣
      var at = num_(q.at); c.tk = { id: id, n: n, t: at > now - 3600000 && at <= now ? at : now };
    }
  } else if (a === 'cmend') {
    var old = c.rc.filter(function (x) { return x.id === id; })[0];
    if (old) res.cmr = old.r;
    else {
      if (!okId || !c.tk || c.tk.id !== id || c.tk.n !== n) return 'cmtk';
      var rr = { n: n, ok: 0, got: [] };
      if (num_(q.ok)) {
        if (now - c.tk.t < (n % CM_PQ === 0 ? 20000 : n % 10 === 0 ? 8000 : 3000)) return 'cmfast';
        var st = Math.max(1, Math.min(3, Math.floor(num_(q.s)))), was = num_(c.s.charAt(n - 1)), first = n === c.s.length + 1;
        if (!was && !first) return 'cmorder';
        rr.ok = 1; rr.s = st; rr.first = first ? 1 : 0; rr.got = cmPay_(r, o, c, n, first, st === 3 && was < 3, res);
        if (first) cmWkUp_(c);
        c.s = c.s.slice(0, n - 1) + Math.max(st, was) + c.s.slice(n);
        try { CacheService.getScriptCache().remove('cmtop'); } catch (e) {}
        if (first && n % CM_PQ === 0) { c.ct[n / CM_PQ - 1] = now; try { bnewsAdd_(r[C.nick], 'cmc', 0, n); } catch (e) {} }
        if (first && n % 10 === 0) sheet_('小島紀錄', L_HEAD).appendRow([new Date(), r[C.nick], r[C.code], 'CAD 闖關', '打贏第 ' + n + ' 關魔王']);
      }
      c.tk = null; c.rc.push({ id: id, r: rr }); res.cmr = rr;
    }
  } else if (a === 'cmgem') {
    var el = String(q.el || ''); if (EL_KEYS.indexOf(el) < 0) return 'bad'; if (!c.gp[n]) return 'got';
    var gm = CM_RWD.gem[Math.floor((n - 1) / CM_PQ)]; gemAdd_(o, el, gm[0], gm[1]); delete c.gp[n]; res.got = { k: 'gem', el: el, lv: gm[0], n: gm[1] };
  } else if (a === 'cmsend') {
    if (!list_(r[C.friends]).length) return 'nofid'; cmSend_(rows, r, c, touched, res);
  } else if (a === 'cmfr') {
    var fd = cmFrDay_(rows, r, c); if (fd) { c.fd = fd; res.cmh = { n: cmTo_(c, 'fr', 1), k: 'fr', h: h.n }; }
  } else if (a === 'cmjoin') {   // 訪客玩過的前 10 關帶進帳號，獎勵補發一次（只有還沒過任何一關的船長可以帶）
    var gs = String(q.s || ''); if (!/^[1-3]{1,10}$/.test(gs)) return 'bad';
    if (!c.gs && !c.s) { var all = []; for (var i = 1; i <= gs.length; i++) all = all.concat(cmPay_(r, o, c, i, true, gs.charAt(i - 1) === '3', res)); cmWkUp_(c); c.s = gs; c.gs = 1; res.cmr = { join: gs.length, got: all }; }
  } else return 'bad';
  r[C.isle] = JSON.stringify(o); return '';
}
/* v191 查驗技能認證：輸入編號，找出是哪位船長（只回暱稱、頭像、層數、取得日期，不回傳登島碼）；結果快取 6 小時 */
function twcVerify_(q) {
  var id = String(q.id || '').toUpperCase().replace(/\s+/g, ''), m = id.match(/^TW(30|50|80|90|100)-([0-9A-Z]{5})$/);
  if (!m) return { ok: true, found: false, bad: 1 };
  var ck = 'twcv:' + id, hit = cget_(ck); if (hit) return hit;
  var fl = num_(m[1]), res = { ok: true, found: false, id: id };
  rows_(players_()).some(function (r) {
    if (!r[C.code] || twcId_(r[C.code], fl) !== id) return false;
    var o = isleOf_(r), lst = twcList_(o, r[C.code]).filter(function (x) { return x.fl === fl; })[0];
    if (lst) res = { ok: true, found: true, id: id, fl: fl, name: TW_CERT_NAME[fl], nick: plain_(r[C.nick]), av: plain_(r[C.av]), fid: String(r[C.fid] || ''), t: lst.t };
    return true;
  });
  cput_(ck, res, res.found ? 21600 : 600);
  return res;
}
function twTop_(q) {   // v149 五行塔週榜：前 20 名＋自己的名次＋上週前 3 名（不回傳登島碼）
  var T = topLists_(), code = String(q.code || '').toUpperCase(), L = T.tw || [], me = null;
  var pub = function (o, i) { return { rk: i + 1, nick: o.nick, av: o.av, fid: o.fid, fl: o.fl, up: o.up, hq: o.hq, bk: o.bk, me: !!code && o.c === code }; };
  if (code) L.forEach(function (o, i) { if (o.c === code) me = pub(o, i); });
  var A = T.twa || [], am = null, pa = function (o, i) { return { rk: i + 1, nick: o.nick, av: o.av, fid: o.fid, top: o.top, bk: o.bk, me: !!code && o.c === code }; };   // v223 總榜
  if (code) A.forEach(function (o, i) { if (o.c === code) am = pa(o, i); });
  return { ok: true, total: L.length, top: L.slice(0, 20).map(pub), me: me, prev: (T.twp || []).map(pub).map(function (x) { x.me = false; return x; }), wk: twWeek_(), all: { total: A.length, top: A.slice(0, 20).map(pa), me: am } };
}
function cwTop_(q) {   // v97：前 20 名＋自己的名次（不回傳任何人的登島碼）；v116 多本週榜、前一名的成績（算「再快幾秒就超過」）
  var T = topLists_(), code = String(q.code || '').toUpperCase();
  var pub = function (o, i) { return { rk: i + 1, nick: o.nick, av: o.av, fid: o.fid, b: o.b, ms: o.ms, n: o.n, p: o.p, me: !!code && o.c === code }; };
  var pack = function (L) { var me = null; if (code) L.forEach(function (o, i) { if (o.c === code) { me = pub(o, i); if (i > 0) me.ahead = { rk: i, b: L[i - 1].b, ms: L[i - 1].ms, nick: L[i - 1].nick }; } }); return { total: L.length, top: L.slice(0, 20).map(pub), me: me }; };
  var A = pack(T.cw || []), W = pack((T.cww || []).filter(function (o) { return o.w === cwWeek_(); }));
  return { ok: true, total: A.total, top: A.top, me: A.me, wk: { total: W.total, top: W.top, me: W.me, from: cwWeek_() } };
}
/* v122 結算上週能力試煉名次：上週最佳成績有通過、名次在前 10 才發；每人每週只發一次（o.cwPaid） */
function cwPrevWeek_() { var d = new Date(Date.now() + 8 * 3600000), dow = (d.getUTCDay() + 6) % 7; return day_(-dow - 7); }
function cwWeekRec_(o, w) { return o.cww && num_(o.cww.w) === w ? o.cww : o.cwwPrev && num_(o.cwwPrev.w) === w ? o.cwwPrev : null; }
function cwSettle_(r, rows, res) {
  if (r[C.admin] === '是') return;
  var pw = cwPrevWeek_(), o = isleOf_(r), me = cwWeekRec_(o, pw);
  if (!me || num_(o.cwPaid) === pw || num_(me.n) < 1) return;
  o.cwPaid = pw;
  if (num_(me.b) >= CW_PASS) {
    var code = String(r[C.code]), better = 0;
    rows.forEach(function (rr) { if (String(rr[C.code]) === code || !rr[C.nick] || rr[C.admin] === '是') return; var w = cwWeekRec_(isleOf_(rr), pw); if (!w || num_(w.n) < 1) return; if (num_(w.b) > num_(me.b) || (num_(w.b) === num_(me.b) && num_(w.ms) < num_(me.ms))) better++; });
    var rk = better + 1;
    if (rk <= 10) {
      var pz = CW_PRIZE[rk - 1] || CW_PRIZE_REST, got = {};
      Object.keys(pz).forEach(function (k) { var n = pz[k]; got[k] = n;
        if (k === 'coin') res.add = num_(res.add) + n;
        else if (k === 'dia') { r[C.dia] = num_(r[C.dia]) + n; r[C.tdia] = num_(r[C.tdia]) + n; }
        else if (k === 'bfruit') btOf_(o).fr = num_(btOf_(o).fr) + n;
        else r[BAG_COL[k]] = num_(r[BAG_COL[k]]) + n; });
      res.cwprize = { rk: rk, w: pw, b: num_(me.b), got: got };
    }
  }
  r[C.isle] = JSON.stringify(o);
}
/* v116 本週（台北時間週一 0 點起算）的代號，例如 20261130 */
function cwWeek_() { var d = new Date(Date.now() + 8 * 3600000), dow = (d.getUTCDay() + 6) % 7; return day_(-dow); }
/* v116 這個成績在排行榜上的位置：比他好的人數、總人數（不含 skip 這位） */
function cwPlace_(L, b, ms, skip) { var better = 0, tie = 0, tot = 0; (L || []).forEach(function (o) { if (skip && o.c === skip) return; tot++; if (o.b > b || (o.b === b && o.ms < ms)) better++; else if (o.b === b && o.ms === ms) tie++; }); return { rk: better + 1, rkT: better + tie + 1, pct: tot ? Math.round((tot - better - tie) / tot * 100) : 100, total: tot }; }   // rkT：同分同秒也算在前面（上喜報要真的超過）
/* v116 旅人試考：8 題（簡單 3、中等 3、困難 2），考卷暫存 30 分鐘；成績不上榜 */
/* v130 採集小考：每次採集完成出一題指令百科島題目（後台記答案，玩家一次只有一題，20 秒＋10 秒寬限）；答對加碼這次採集量的 50%（困難題 100%），金礦答對 +1 枚（困難 +2） */
var GQZ_TTL = 20000, GQZ_GRACE = 10000, GQZ_RATE = 0.5, GQZ_ACC = 120000;
/* v131 改成「預先出題」：進物資島（gqzpre）或每次採集完，先把下一題（gqzn:登島碼，30 分鐘）給前台；採集完成時把它啟用成可作答（gqz:登島碼，從這一刻算 20 秒）。
   題目帶答案記號 h（站長同意：讓手機立即顯示對錯；加碼仍由後台驗證後發） */
function gqzH_(id, a) { var s = String(id) + ':' + a, h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
function gqzNew_(o) {
  var QB = qbank_().cmdwiki || [], pool = []; QB.forEach(function (qq, ix) { if (qq && qq.o) pool.push({ b: 'cmdwiki', i: ix, q: qq }); }); if (!pool.length) return null;
  qsTier_(o, pool, 1); var lo = 9; pool.forEach(function (p) { if (p.r < lo) lo = p.r; });   // v132 題目不重複（和指令百科島考試共用紀錄）
  var cs = pool.filter(function (p) { return p.r === lo; }), pk = genMix_([cs[Math.floor(Math.random() * cs.length)]], GEN_GQZ)[0], ix = pk.i, qq = pk.q; qsMark_(o, [pk]);   // v196 40% 隨機題
  var pm = qq.o.map(function (x, j) { return j; }); for (var z = pm.length - 1; z > 0; z--) { var w = Math.floor(Math.random() * (z + 1)), tt = pm[z]; pm[z] = pm[w]; pm[w] = tt; }
  return { id: 'Z' + Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36), b: pk.b, i: ix, pm: pm };
}
function gqzPub_(z) { var qq = qAt_(z.b || 'cmdwiki', z.i); if (!qq) return undefined; return { id: z.id, q: qq.q, o: z.pm.map(function (j) { return qq.o[j]; }), d: num_(qq.d) || 2, ttl: GQZ_TTL, h: gqzH_(z.id, z.pm.indexOf(num_(qq.a))), w: qq.w || '' }; }
function gqzNext_(code, r) { var zn = cget_('gqzn:' + code); if (!zn) { var o = isleOf_(r); zn = gqzNew_(o); if (zn) { cput_('gqzn:' + code, zn, 1800); r[C.isle] = JSON.stringify(o); } } return zn ? gqzPub_(zn) : undefined; }
/* 採集完成：啟用預先給的那一題（沒有就現出一題，回 res.gqz），再準備下一題 res.gqzN */
function gqzArm_(code, k, n, res, o) {
  if (!(n > 0)) return; var zn = cget_('gqzn:' + code), pre = !!zn; if (!zn) zn = gqzNew_(o); if (!zn) return;
  zn.t = Date.now(); zn.k = k; zn.n = n; cput_('gqz:' + code, zn, 300); cdel_('gqzn:' + code); res.gqzA = zn.id;
  res.gqz = gqzPub_(zn);   // v141 一律帶回這一題：前台還沒拿到預先題目就開挖時，也能出加碼小考（前台已有預先題目就不會重複出）
  var nn = gqzNew_(o); if (nn) { cput_('gqzn:' + code, nn, 1800); res.gqzN = gqzPub_(nn); }
}
function cwGuestPaper_(q) {
  var pool = []; (qbank_().cmdwiki || []).forEach(function (qq, ix) { pool.push({ b: 'cmdwiki', i: ix, q: qq }); });
  if (pool.length < GQ_N) return { ok: false, err: 'noqbank' };
  var ex = {}, un = 0; String((q && q.ex) || '').split('.').forEach(function (x) { if (/^\d{1,4}$/.test(x)) ex[+x] = 1; });   // v132 旅人：這台瀏覽器做過的題號
  pool.forEach(function (p) { p.r = ex[p.i] ? 2 : 0; if (!p.r) un++; }); var cyc = un < 20 ? 1 : 0; if (cyc) pool.forEach(function (p) { p.r = ex[p.i] ? 1 : 0; });
  var paper = gqPick_(pool, 7, 7, 6), id = 'G' + Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36), t = Date.now();
  var pm = paper.map(function (pp) { var o4 = pp.q.o.map(function (x, k) { return k; }); for (var z = o4.length - 1; z > 0; z--) { var w = Math.floor(Math.random() * (z + 1)), tt = o4[z]; o4[z] = o4[w]; o4[w] = tt; } return o4; });
  cput_('cwg:' + id, { ids: paper.map(function (pp) { return pp.i; }), pm: pm, t: t }, 1800);
  return { ok: true, paper: { id: id, is: 'cmdwiki', guest: 1, ttl: CW_TTL, ix: paper.map(function (pp) { return pp.i; }), cyc: cyc, qs: paper.map(function (pp, k) { return { q: pp.q.q, o: pm[k].map(function (ix) { return pp.q.o[ix]; }), d: num_(pp.q.d) || 2 }; }) } };
}
function cwGuestSubmit_(q) {
  var id = String(q.id || ''); if (!/^G[a-z0-9]{6,30}$/.test(id)) return { ok: false, err: 'bad' };
  var sp = cget_('cwg:' + id); if (!sp) return { ok: false, err: 'gexpired' }; cdel_('cwg:' + id);   // 同一份只能交一次
  var now = Date.now(); if (now - sp.t > CW_TTL + CW_GRACE) return { ok: false, err: 'gexpired' };
  var QB = qbank_().cmdwiki || [], ans = Array.isArray(q.ans) ? q.ans : [], score = 0, right = [];
  sp.ids.forEach(function (ix, k) { var qq = QB[ix]; var okk = !!qq && ans[k] != null && ans[k] !== '' && sp.pm[k][num_(ans[k])] === num_(qq.a); if (okk) score++; right.push({ ok: okk ? 1 : 0, a: qq ? sp.pm[k].indexOf(num_(qq.a)) : -1, why: qq && qq.w ? qq.w : '' }); });
  var ms = now - sp.t, pl = cwPlace_(topLists_().cw, score, ms, '');
  return { ok: true, gres: { score: score, n: sp.ids.length, ms: ms, right: right, is: 'cmdwiki', pass: score >= CW_PASS ? 1 : 0, need: CW_PASS, guest: 1, place: 'guest', rk: pl.rk, pct: pl.pct, total: pl.total } };
}
function voyage_() { return { ok: true, list: topLists_().voy || [] }; }
function anns_() {
  var cache = CacheService.getScriptCache(), hit = cache.get('anns');
  if (hit) return JSON.parse(hit);
  var sh = sheet_('公告', A_HEAD), n = sh.getLastRow() - 1, list = [], max = 0;
  if (n > 0) {
    var v = sh.getRange(2, 1, n, A_HEAD.length).getValues();
    for (var x = v.length - 1; x >= 0; x--) {
      var r = v[x], id = num_(r[0]);
      if (!id) continue;
      if (id > max) max = id;
      if (String(r[6]) === '刪除' || list.length >= ANN_KEEP) continue;
      list.push({ id: id, t: fmt_(r[1]), title: plain_(r[2]), text: plain_(r[3]), by: plain_(r[4]), re: fmt_(r[5]) });
    }
  }
  var out = { ok: true, list: list, max: max };
  try { cache.put('anns', JSON.stringify(out), TOP_TTL); } catch (e) {}
  return out;
}
function top_(q) {
  var lists = topLists_(), code = String(q.code || '').toUpperCase();
  function pub(list) { return list.map(function (o) { var x = {}; for (var k in o) if (k !== 'c') x[k] = o[k]; x.me = !!code && o.c === code; return x; }); }
  function twv(list) { return list.map(function (o) { var x = {}; for (var k in o) if (k !== 't') x[k] = o[k]; x.v = o.up != null ? o.up : o.fl; return x; }); }
  if (q.k === 'all') return { ok: true, n: lists.n, on: lists.on || 0, all: { onl: lists.onl ? pub(lists.onl) : undefined, coin: pub(lists.coin), res: pub(lists.res), dia: pub(lists.dia), isle: pub(lists.isle || []), beast: pub(lists.beast || []), tw: pub(twv((lists.tw || []).slice(0, 20))), twp: pub(twv(lists.twp || [])), cad: pub((lists.cad || []).slice(0, 20)), cadt: pub(lists.cadt || []), cadp: pub(lists.cadp || []) }, cadme: (function () { var L = lists.cad || []; for (var i = 0; i < L.length; i++) if (code && L[i].c === code) return { rk: i + 1, p: L[i].v }; return null; })() };   // v149 五行塔週榜（v＝層數）
  var k = q.k === 'res' || q.k === 'dia' ? q.k : 'coin';
  return { ok: true, k: k, n: lists.n, on: lists.on || 0, top: pub(lists[k]) };
}

/* ---------- 物資島：每天第一次有人來時重抽總量與鑽石位置 ---------- */
/* 下一次採集會拿到幾個：先抽好、存在玩家的小島資料裡，網頁一進物資島就拿到，連點完成時馬上顯示，不用等後台回覆（後台再照這個數字結算） */
function rollN_(il) { return il.lo + Math.floor(Math.random() * (il.hi - il.lo + 1)); }
function isles_() {
  var sh = sheet_('物資島', R_HEAD), t = day_(), n = sh.getLastRow() - 1;
  var vals = n > 0 ? sh.getRange(2, 1, n, R_HEAD.length).getValues() : [];
  var byId = {};
  vals.forEach(function (v) { byId[String(v[0])] = v; });
  var map = {}, rows = [], dirty = false;
  ISL.forEach(function (il, i) {
    var v = byId[il.id];
    var gold = il.t === 'gold', t = fillKey_(il);   // v108 t＝這一批的編號（每 3／6 小時換一批）
    if (v && Number(v[2]) === t && gold && (num_(v[3]) !== GOLD_STOCK_MAX || num_(v[4]) > GOLD_STOCK_MAX)) { v = v.slice(); v[3] = GOLD_STOCK_MAX; v[4] = Math.min(num_(v[4]), GOLD_STOCK_MAX); dirty = true; } // 調整過總量：今天的金礦也改成現在的數字（已被採走的照算）
    if (!v || Number(v[2]) !== t) {
      var total = gold ? GOLD_STOCK_MIN + Math.floor(Math.random() * (GOLD_STOCK_MAX - GOLD_STOCK_MIN + 1)) : Math.round((STOCK_MIN + Math.floor(Math.random() * (STOCK_MAX - STOCK_MIN + 1))) * dayK_(il.t));   // v171 每批總量跟著今天的倍數（×2 或 ×1.5）
      var nd = 0, pos = [];   // v108 每批補貨時，每顆鑽石的機會照補貨次數縮小，一天平均還是約 1 顆
      if (!gold) for (var dk = 0; dk < DIA_MAX; dk++) if (Math.random() < 0.5 * FILL_MS / 86400000) nd++;
      while (pos.length < nd) { var p = 1 + Math.floor(Math.random() * total); if (pos.indexOf(p) < 0) pos.push(p); }
      v = [il.id, il.name, t, total, 0, "'" + pos.sort(function (x, y) { return x - y; }).join(','), 0];
      dirty = true;
    } else v = [v[0], v[1], v[2], v[3], v[4], "'" + String(v[5]).replace(/^'/, ''), v[6]];
    rows.push(v);
    map[il.id] = { row: i + 2, total: num_(v[3]), taken: num_(v[4]),
      dias: plain_(v[5]).split(',').filter(String).map(Number), found: num_(v[6]) };
  });
  var ordered = vals.length >= ISL.length && ISL.every(function (il, i) { return String(vals[i][0]) === il.id; });
  if (dirty || !ordered) sh.getRange(2, 1, rows.length, R_HEAD.length).setValues(rows); // 一次寫完 20 列（比一列一列寫快很多）
  return { sh: sh, map: map };
}
/* 地圖上顯示「資源島現在有沒有東西可採」用的輕量版：只讀、不重抽、快取 20 秒（有人採集就清掉） */
/* 留言碼頭的「動態數」：公開的留言數＋站長回覆數（隱藏／刪除的不算），網頁用它判斷有沒有新留言可以通知。依留言版本快取 6 小時 */
function msgAct_() {
  var k = 'mact:' + ver_('msgs'), hit = cget_(k);
  if (hit !== null && hit !== undefined) return hit;
  var sh = sheet_('留言板', M_HEAD), n = sh.getLastRow() - 1, act = 0;
  if (n > 0) sh.getRange(2, 1, n, M_HEAD.length).getValues().forEach(function (v) {
    var st = String(v[9]);
    if (!v[0] || st === '刪除' || st === '隱藏') return;
    act++; if (v[6]) act++;
  });
  cput_(k, act, 21600);
  return act;
}
function islLite_() {
  var hit = cget_('isl2');
  if (hit) return withOpen_(hit);
  var sh = sheet_('物資島', R_HEAD), n = sh.getLastRow() - 1, t = day_(), left = {};
  ISL.forEach(function (il) { left[il.id] = 1; }); // 今天還沒人來過 → 當作還有
  (n > 0 ? sh.getRange(2, 1, n, R_HEAD.length).getValues() : []).forEach(function (v) {
    var k = String(v[0]);
    if (ISL_MAP[k] && Number(v[2]) === fillKey_(ISL_MAP[k])) left[k] = Math.max(0, num_(v[3]) - num_(v[4]));
  });
  var out = { ok: true, left: left, ma: msgAct_() };
  cput_('isl2', out, 20);
  return withOpen_(out);
}
/* 地圖用：每座島這一輪的豐富度 op[id] = [0稀少/1普通/2豐富, 還剩幾毫秒換批]（每次現算，不進快取） */
function withOpen_(o) {
  var op = {};
  ISL.forEach(function (il) { var x = islLv_(il); op[il.id] = [x.lv, x.w]; });
  var bn = []; try { bn = bnews_(); } catch (e) {}
  return { ok: o.ok, left: o.left, ma: o.ma, op: op, bn: bn };
}
function islesPub_(st, r) {
  var o = {}, io = r ? isleOf_(r) : null, now = Date.now();
  ISL.forEach(function (il) {
    var m = st.map[il.id];
    var lv = islLv_(il);
    var g = io ? grd_(io, il.id, now) : [0, 0], mx = il.t === 'gold' ? GOLD_MAX : GATHER_MAX;   // v108 mine＝這一回合採了幾次、rest＝還要休息幾毫秒、fill＝幾毫秒後補滿
    o[il.id] = { total: m.total, left: Math.max(0, m.total - m.taken), found: m.found, mine: g[1] ? mx : g[0], max: mx, rest: g[1] ? g[1] - now : 0, rm: il.t === 'gold' ? GOLD_REST_MS : REST_MS, fill: fillLeft_(il, now), lv: lv.lv, w: lv.w };
  });
  return o;
}

/* ---------- 我的小島 ---------- */
var WOOD_N = [0, 5, 6, 7, 8];   // v272 擴地 Lv1～4 的木材樹棵數
function woodGrow_(seed, i, t) { return (240 + Math.floor(rng_(hash_('wood-grow|' + seed + '|' + i + '|' + t))() * 121)) * 60000; }
function isleOf_(r) {
  var o = {};
  try { o = JSON.parse(plain_(r[C.isle]) || '{}') || {}; } catch (e) { o = {}; }
  o.h = num_(o.h); o.fields = num_(o.fields);
  o.f = Array.isArray(o.f) ? o.f : [];
  o.dl = o.dl && typeof o.dl === 'object' ? o.dl : {};
  o.trees = Array.isArray(o.trees) ? o.trees : [];
  o.xl = Math.max(1, Math.min(LAND_MAX, num_(o.xl) || 1)); o.tl = Math.max(1, Math.min(TEMPLE_MAX, num_(o.tl) || 1));   // v82 擴地、神殿等級
  o.fac = o.fac && typeof o.fac === 'object' && !Array.isArray(o.fac) ? o.fac : {};
  Object.keys(o.fac).forEach(function (k) { if (!FAC[k] || !o.fac[k] || typeof o.fac[k] !== 'object') delete o.fac[k]; });
  o.gd = Array.isArray(o.gd) ? o.gd.filter(function (g, i, a) { return GARDEN[g] && a.indexOf(g) === i; }) : [];
  o.gds = Array.isArray(o.gds) ? o.gds.filter(function (g, i, a) { return GARDEN[g] && a.indexOf(g) === i && o.gd.indexOf(g) < 0; }) : [];   // v98 撤除後收進倉庫的花園裝飾（可以免費擺回去）
  var nowB = Date.now(), bb = {};
  if (o.bb) Object.keys(o.bb).forEach(function (k) {
    var e = num_(o.bb[k] && o.bb[k].e);
    if (e > nowB) { bb[k] = { e: e, t: num_(o.bb[k].t) }; if (o.bb[k].p) bb[k].p = o.bb[k].p; if (o.bb[k].st) bb[k].st = 1; return; } // 還在施工（v305 p＝當時扣的材料、st＝免費的第一棵果樹）
    if (k === 'land') { o.xl = Math.max(o.xl, Math.min(LAND_MAX, num_(o.bb[k].t))); return; }   // v82 擴地完工
    if (k === 'temple') { o.tl = Math.max(o.tl, Math.min(TEMPLE_MAX, num_(o.bb[k].t))); return; }
    if (FAC[k]) {   // v82 生產設施完工：原本存的數量保留，之後照新等級的速度生產
      if (k === 'depot') Object.keys(o.fac).forEach(function (q) { var fq = o.fac[q]; if (!FAC[q].res || !num_(fq.lv)) return; var per = facPer_(q, fq.lv, o), cap = facCap_(o, q, fq.lv); if ((e - num_(fq.c)) / per >= cap) fq.c = e - cap * per; });   // 倉庫變大前已經存滿的，從完工那一刻才繼續生產，不會一下子補滿
      var f0 = o.fac[k] || { lv: 0, c: e }, t0 = Math.min(FAC[k].max, num_(o.bb[k].t)), keep = 0;
      if (FAC[k].res && num_(f0.lv)) keep = Math.min(facCap_(o, k, f0.lv), Math.max(0, Math.floor((e - num_(f0.c)) / facPer_(k, f0.lv, o))));
      if (t0 > num_(f0.lv)) { f0.lv = t0; if (FAC[k].res) f0.c = e - keep * facPer_(k, t0, o); }
      o.fac[k] = f0; return;
    }
    if (k === 'field') { o.fields++; }                          // 菜田完工
    else if (k === 'tree') { if (o.trees.length < TREE_MAX) o.trees.push({ p: e, lp: e }); }   // 果樹蓋好：從完工那一刻開始長
    else if (DECO[k]) { o.deco = Array.isArray(o.deco) ? o.deco : []; if (o.deco.indexOf(k) < 0) o.deco.push(k); o.dl[k] = Math.max(num_(o.dl[k]), num_(o.bb[k].t) || 1); }
  });
  o.bb = bb;
  while (o.f.length < o.fields) o.f.push(null);
  o.deco = Array.isArray(o.deco) ? o.deco.filter(function (d) { return DECO[d]; }) : [];
  if (o.deco.indexOf('tree') >= 0) { // 舊版的單棵果樹 → 變成已經長大的結果樹
    if (!o.trees.length) o.trees.push({ p: 1, lp: 1 });
    o.deco = o.deco.filter(function (d) { return d !== 'tree'; });
  }
  o.deco.forEach(function (d) { if (!num_(o.dl[d])) o.dl[d] = 1; });
  o.pets = Array.isArray(o.pets) ? o.pets : [];
  o.veg = o.veg || {};
  Object.keys(VEG).forEach(function (k) { o.veg[k] = num_(o.veg[k]); });
  o.wd = o.wd && o.wd.f ? o.wd : { d: 0, f: [] };
  o.vis = Array.isArray(o.vis) ? o.vis : [];
  var nowI = Date.now();
  if (o.hb && num_(o.hb.e) <= nowI) { o.h = Math.max(o.h, num_(o.hb.t)); o.hb = null; } // 施工時間到了，小屋完工
  if (!o.hb) o.hb = null;
  if (o.h < 1) { o.h = 1; if (o.hb && num_(o.hb.t) <= 1) o.hb = null; }
  o.ship = o.ship && Array.isArray(o.ship.own) ? o.ship : { cur: 0, own: [0] };
  if (o.ship.own.indexOf(0) < 0) o.ship.own.unshift(0);
  if (!o.ship.names || typeof o.ship.names !== 'object') o.ship.names = {}; // 每艘船可以自己取名字
  if (o.ship.own.indexOf(o.ship.cur) < 0) o.ship.cur = 0;
  var cd = {};
  if (o.cd) Object.keys(o.cd).forEach(function (k) { if (ISL_MAP[k] && num_(o.cd[k]) > nowI) cd[k] = num_(o.cd[k]); });
  o.cd = cd;
  // 固定樹位令每棵樹可獨立計算每日採收次數；沿用 v31 已生長樹木的位置。
  var seed = String(r[C.fid] || r[C.code] || ''), first = new Date(r[C.first]).getTime();
  var base = Math.max(1794499200000, isFinite(first) ? first : 0);
  if (!Array.isArray(o.woodSlots)) {
    var oldTrees = o.wild && Array.isArray(o.wild.items) ? o.wild.items.slice(0, 5) : [];
    o.woodSlots = [];
    for (var si=0;si<5;si++) {
      var prior=oldTrees[si], rnd=rng_(hash_('wood-slot|' + seed + '|' + si));
      var angle=rnd()*Math.PI*2, radius=Math.sqrt(rnd());
      var born=base + si*1200000;
      if (o.starterWood && si===0 && !prior) born=0;
      o.woodSlots.push({id:prior?String(prior.id):'slot'+si, x:prior?prior.x:Math.round(50+Math.cos(angle)*radius*27), y:prior?prior.y:Math.round(50+Math.sin(angle)*radius*21), start:prior?0:born, ready:(prior||(o.starterWood&&si===0))?0:born+woodGrow_(seed,si,born), day:0, count:0});
    }
  }
  /* v272 擴地每一級多 1 棵木材樹：Lv1～4＝5、6、7、8 棵；補上的新樹直接是成熟的，原本的樹不動 */
  for (var wn = o.woodSlots.length; wn < WOOD_N[o.xl]; wn++) o.woodSlots.push({ id: 'xl' + wn, x: 50, y: 50, start: 0, ready: 0, day: 0, count: 0 });
  o.layout = o.layout && typeof o.layout === 'object' && !Array.isArray(o.layout) ? o.layout : {};
  o.fish = num_(o.fish); o.dish = o.dish && typeof o.dish === 'object' ? o.dish : {};   // v83
  Object.keys(o.dish).forEach(function (k) { if (!DISH[k]) delete o.dish[k]; else o.dish[k] = num_(o.dish[k]); });
  if (o.ck && DISH[o.ck.d] && num_(o.ck.e) <= nowI) { o.dish[o.ck.d] = num_(o.dish[o.ck.d]) + (num_(o.ck.n) || 1); o.ck = null; }   // 料理煮好了，自動放進料理庫存
  if (!o.ck || !DISH[o.ck.d]) o.ck = null;
  if (o.job && !JOBS[num_(o.job.j)]) o.job = null;
  o.cx = o.cx && typeof o.cx === 'object' ? o.cx : {}; o.cxc = o.cxc && typeof o.cxc === 'object' ? o.cxc : {};
  var cxn = cxCur_(o); Object.keys(cxn).forEach(function (k) { o.cx[k] = 1; });   // 拿到過就點亮（之後送人也不熄滅）
  if (!o.cxt) {   // v267 頂級：上線當下手上已經練成的補點一次，之後只看自己完成的
    o.pets.forEach(function (p) { if (isBeast_(p.k)) cxTop_(o, p.k, p); });
    var cxb = o.bcol && typeof o.bcol === 'object' ? o.bcol : {}; BEASTS.forEach(function (k) { if (Array.isArray(cxb[k])) cxb[k].forEach(function (x) { cxTop_(o, k, x); }); });
    o.cxt = 1;
  }
  return o;
}
function isleScore_(o) {
  var s = o.h * 10;
  var nowS = Date.now();
  o.deco.forEach(function (d) { s += (FT_PTS[d] || [0, DECO[d].pts])[Math.min(DECO_LV_MAX, num_(o.dl[d]) || 1)]; });
  o.trees.forEach(function (t) { s += [3, 5, 8][treeStage_(t, nowS)]; });
  o.pets.forEach(function (p) { s += num_(p.aff); });
  s += (o.xl - 1) * 20 + (o.tl - 1) * 15;   // v82
  Object.keys(o.fac).forEach(function (k) { s += num_(o.fac[k].lv) * 5; });
  o.gd.forEach(function (g) { s += GARDEN[g].pts; });
  return s;
}
function cropLeft_(c, now) { return Math.max(0, num_(c.t) + VEG[c.v].hours * HOUR - num_(c.b) - now); }
function fullNow_(p, now) { return Math.max(0, Math.min(100, Number(p.full) - HUNGER_PER_DAY * (now - num_(p.ft)) / DAY_MS)); }
function petLv_(p) { var l = 1 + Math.floor(num_(p.aff) / 10); return isBeast_(p.k) ? Math.min(BEAST_LV_MAX, l) : l; }
/* v305 取消時要退的材料：施工記在 p；更新前就開工的沒有記，照目標等級的價目表算 */
function buildPaid_(o, k) {
  var b = k === 'house' ? o.hb : o.bb[k]; if (!b) return {};
  if (b.p) return b.p;
  var t = num_(b.t);
  return (k === 'house' ? HOUSE[t] : k === 'field' ? FIELD[o.fields] : k === 'tree' ? (o.trees.length ? treeCost_(o.trees.length) : {}) : k === 'land' ? LAND[t] : k === 'temple' ? TEMPLE[t] : FAC[k] ? facCost_(k, t) : (UPC[k] || [])[t]) || {};
}
function ckBack_(o) { var m = {}, nd = DISH[o.ck.d].need; Object.keys(nd).forEach(function (k) { m[k] = nd[k] * (num_(o.ck.n) || 1); }); return m; }
function hasCost_(r, cost) { for (var k in cost) if (num_(r[BAG_COL[k]]) < cost[k]) return false; return true; }
/* 看自己的小島（只讀，不寫回試算表、不佔用鎖）：登入小島時最常被呼叫，所以走最短的路 */
function islandOwn_(q) {
  var rows = rows_(players_()), i = find_(rows, q.code);
  if (i < 0) return { ok: false, err: 'nocode' };
  var r = rows[i];
  resetDay_(r); // 只改記憶體裡的這一列（跨日的今日計數歸零），不存回去
  return { ok: true, add: 0, island: islePub_(r, true), p: profile_(r) };
}
/* 參觀別人的小島：只讀、不排隊等鎖。回 null 表示要走原本（有鎖）的路線 */
function islandVisit_(q) {
  var rows = rows_(players_()), i = find_(rows, q.code);
  if (i < 0) return { ok: false, err: 'nocode' };
  var r = rows[i];
  if (!r[C.fid]) return null; // 還沒有好友碼的舊帳號：走有鎖的路線補上
  resetDay_(r);
  var me = profile_(r);
  if (String(q.fid).toUpperCase() === String(r[C.fid])) return { ok: true, add: 0, island: islePub_(r, true), p: me };
  var jv = findFid_(rows, q.fid);
  if (jv < 0) return { ok: false, err: 'nofid', p: me };
  var vFriend = list_(r[C.friends]).indexOf(String(rows[jv][C.fid])) >= 0;
  if (rows[jv][C.open] === '否' && !vFriend && !me.admin) return { ok: false, err: 'closed', p: me };
  var isl = islePub_(rows[jv], false, isleOf_(r));
  isl.friend = vFriend; isl.twlMe = twlMe_(rows[jv], r);
  return { ok: true, add: 0, island: isl, p: me };
}
/* 還缺多少：{ wood: 3, stone: 2 }（只列不夠的） */
function missCost_(r, cost) {
  var m = {};
  for (var k in cost) { var have = num_(r[BAG_COL[k]]); if (have < cost[k]) m[k] = cost[k] - have; }
  return m;
}
function payCost_(r, cost) { for (var k in cost) r[BAG_COL[k]] = num_(r[BAG_COL[k]]) - cost[k]; }
var COST_NAME = { fruit: '水果', iron: '鐵礦', wood: '木材', stone: '石頭', dia: '鑽石' };
function costText_(cost) { return Object.keys(cost).map(function (k) { return COST_NAME[k] + '×' + cost[k]; }).join(' '); }
function islePub_(r, mine, viewer) {
  var o = isleOf_(r), now = Date.now(), wd = viewer && viewer.wd && viewer.wd.d === day_() ? viewer.wd.f : [];
  var ws = mine ? wishOf_(o) : null;   // v303 指定的食物只給島主自己看
  var out = {
    nick: plain_(r[C.nick]), av: plain_(r[C.av]), fid: String(r[C.fid] || ''), mine: !!mine,
    starterGuide:o.starterGuide, starterTree:!!o.starterTree, h: o.h, fields: o.fields, deco: o.deco, dl: o.dl, score: isleScore_(o), layout: o.layout, wild: o.woodSlots.map(function(t){var span=Math.max(1,num_(t.ready)-num_(t.start)), phase=now>=num_(t.ready)?2:now>=num_(t.start)+span/2?1:0;return {id:String(t.id),x:t.x,y:t.y,stage:phase,left:Math.max(0,num_(t.ready)-now),count:num_(t.day)===day_()?num_(t.count):0};}), wildNext: (function(){var next=null;o.woodSlots.forEach(function(t){var st=num_(t.start),en=num_(t.ready),half=st+(en-st)/2,n=now<half?half-now:now<en?en-now:null;if(n!=null&&(next==null||n<next))next=n;if(num_(t.day)===day_()&&num_(t.count)>=2){var reset=86400000-((now+8*3600000)%86400000);if(next==null||reset<next)next=reset;}});return next;})(),
    trees: o.trees.map(function (t) { return { st: treeStage_(t, now), ripe: treeRipe_(t, now), nx: Math.max(0, treeNext_(t, now)) }; }),
    bt: (function () { var m = {}; Object.keys(o.bb).forEach(function (k) { m[k] = num_(o.bb[k].t); }); return m; })(),
    xl: o.xl, tl: o.tl, gd: o.gd, gds: o.gds, bk: beastKinds_(o),   // v82
    mon: monList_(o).map(function (m) { return [m[0], m[1], m[2] ? 1 : 0]; }),   // v83
    fac: (function () { var m = {}; Object.keys(o.fac).forEach(function (k) { var f = o.fac[k], lv = num_(f.lv); if (!lv) return; m[k] = { lv: lv }; if (mine && FAC[k].res) { m[k].n = facStore_(o, k, now); m[k].cap = facCap_(o, k, lv); m[k].nx = facNext_(o, k, now); m[k].per = Math.round(facPer_(k, lv, o)); } }); return m; })(),
    ships: o.ship.own.map(function (id) { return { k: id, n: plain_(o.ship.names[id]) || SHIPS[id].name, d: SHIPS[id].name }; }), shipCur: o.ship.cur,
    bb: (function () { var m = {}; Object.keys(o.bb).forEach(function (k) { m[k] = Math.max(0, o.bb[k].e - now); }); return m; })(),
    bp: mine ? (function () { var m = {}; Object.keys(o.bb).forEach(function (k) { m[k] = buildPaid_(o, k); }); if (o.hb) m.house = buildPaid_(o, 'house'); return m; })() : undefined,   // v305 取消會退回的材料
    hb: o.hb ? { t: num_(o.hb.t), left: Math.max(0, num_(o.hb.e) - now), total: HOUSE_MS[num_(o.hb.t)] || 0 } : null,
    f: o.f.map(function (c) { return c && VEG[c.v] ? { v: c.v, left: cropLeft_(c, now), total: VEG[c.v].hours * HOUR } : null; }),
    pets: o.pets.map(function (p) {
      return { aw: p.aw ? 1 : 0, sh: p.sh ? 1 : 0, id: p.id, k: p.k, n: p.n, full: Math.round(fullNow_(p, now)), aff: num_(p.aff), lv: petLv_(p), patted: num_(p.pd) === day_(), wk: ws ? ws.m[p.id] : undefined, wn: ws ? ws.nx[p.id] : undefined, wo: ws && ws.ok[p.id] ? 1 : 0, home: num_(p.home) ? 1 : 0, iv: isBeast_(p.k) ? ivOf_(p) : undefined, bfn: isBeast_(p.k) && num_(p.bfd) === day_() ? num_(p.bfn) : 0, beast: isBeast_(p.k) ? ANIMALS[p.k].beast : '' };
    })
  };
  out.twc = twcTop_(o);   // v191 技能認證最高等級（參觀的人也看得到）
  out.bmm = bmOf_(o).p.all ? 1 : 0;   // v238 建造大師稱號（參觀的人也看得到）
  out.btm = o.cxc && o.cxc['t.all'] ? 1 : 0;   // v267 頂級神獸師稱號
  if (mine) out.bm = { d: bmDone_(o), p: bmOf_(o).p };
  out.twTop = num_((o.tw || {}).top);   // v223 五行塔歷來最高層（參觀的人也看得到）
  out.twl = num_((o.twl || {}).n);   // v221 認證被按讚的次數（累計，升級不歸零）
  if (mine) out.twcs = twcList_(o, r[C.code]);   // v191 自己的認證清單（含編號，可查看、下載）
  if (mine) { var pg = gemOf_(o); out.gem = { g: pg.g, n: pg.n }; out.twp = o.twp || {}; }   // v201 五行寶石、已發的認證資源
  if (mine) {   // v83
    var twp = twOf_(o), tdy = day_();   // v149
    out.fish = o.fish; out.dish = o.dish; out.ck = o.ck ? { d: o.ck.d, n: num_(o.ck.n) || 1, left: Math.max(0, num_(o.ck.e) - now), total: Math.max(1, num_(o.ck.e) - num_(o.ck.s || o.ck.e - 60000)) } : null;
    out.job = o.job ? { j: num_(o.job.j), left: Math.max(0, num_(o.job.e) - now), total: Math.max(1, num_(o.job.e) - num_(o.job.s || o.job.e - 60000)) } : null;
    out.jd = o.jd && o.jd.d === tdy ? num_(o.jd.n) : 0; out.fs = o.fs && o.fs.d === tdy ? num_(o.fs.n) : 0;
    out.cx = o.cx; out.cxc = o.cxc; out.bfr = num_(btOf_(o).fr); out.bsh = btOf_(o).sh;
    out.tw = twPub_(twp, o);   // v149 五行塔：目前層數、今天剩幾次、下一層守衛、進行中的戰鬥
    var gG = guardsGet_(), gu = guOf_(o), myCode = String(r[C.code]).toUpperCase();   // v84 守護
    out.gu = { sand: gu.sand, sd: gu.sd, sp: gu.sp, t: gu.t, cd: gu.cd, bd: gu.bd, gn: num_(gu.gn), gc: num_(gu.gc), gmax: GUARD_DAY_MAX, pend: guardPend_(o, gG, myCode, now), mine: Object.keys(gG).filter(function (is) { return gG[is].code === myCode && num_(gG[is].e) > now; }).map(function (is) { return { is: is, bk: gG[is].bk, e: gG[is].e, shd: num_(gG[is].shd) > now ? gG[is].shd : 0 }; }) };
    if (out.gu.pend) { try { out.gu.prev = guardPrev_(r, o, gG, myCode, now); } catch (e) {} }   // v162
    out.skills = EL_KEYS.map(function (el) { return { el: el, pct: Math.round(skillPct_(o, el) * 100) }; }).filter(function (x) { return x.pct > 0; });
    var cdm = cadOf_(o); out.cad = { p: num_(cdm.p), t: num_(cdm.t) };   // v150
    // v192 五行塔改組隊：每隻的心改在 out.tw.team
  }
  if (mine) { out.open = r[C.open] !== '否'; out.vis = o.vis.map(function (x) { return { n: x.n, a: x.a, t: x.t, f: x.f }; }); out.veg = o.veg; out.rules = { house: HOUSE, houseMs: HOUSE_MS, fieldMs: FIELD_MS, fieldCap: FIELD_CAP, decoMs: DECO_MS, field: FIELD, deco: DECO,
    up: UPC, upPts: FT_PTS, upMult: LV_MULT, treeMax: TREE_MAX, treeCost: Array.apply(null, Array(TREE_MAX)).map(function (x, n) { return o.starterTree && n===0 ? {} : treeCost_(n); }), treeGrow: TREE_GROW, treeEvery: TREE_EVERY, treeCap: TREE_CAP, veg: VEG, animals: ANIMALS, fruitFood: FRUIT_FOOD,
    guard: { ms: GUARD_MS, drop: GUARD_DROP_MS, drops: GUARD_DROPS, pass: GUARD_PASS, n: GQ_N, day: GT_DAY, cd: GUARD_CD, readMax: GUARD_READ_MAX, sandDay: SAND_DAY, sandIsles: SAND_ISLES, sandLv: SAND_LV, split: SPLIT, boards: Object.keys(qbank_()).filter(function (k) { return BOARD_NAME[k] && !NO_GUARD[k] && (qbank_()[k] || []).filter(function (qq) { return qq.n; }).length >= GQ_N; }) },
    fishDay: FISH_DAY, fishFood: FISH_FOOD, dish: DISH, cookN: COOK_N, wish: { aff: WISH_AFF, coin: WISH_COIN }, jobs: JOBS, jobDay: JOB_DAY, skill: SKILL, cxRow: CX_ROW, cxCol: CX_COL, cxAll: CX_ALL, cxTop: CX_TOP, cxTopAll: CX_TOPALL, awCost: AW_COST, twFloors: TW_FLOORS, tw: { cb: TW_CB, big: TW_BIG, sd: TW_SD, burn: TW_BURN, regen: TW_REGEN, wait: TW_WAIT, healDia: TW_HEAL_DIA, heart: TW_HEART, awHeart: TW_AW_HEART, atk: TW_ATK, hurt: TW_HURT, sec: TW_SEC, boss: TW_BOSS, prize: TW_PRIZE, retry: RETRY_DIA }, beastLvMax: BEAST_LV_MAX,
    land: LAND, landMs: LAND_MS, landShip: LAND_SHIP, templeShip: TEMPLE_SHIP, shipNames: SHIPS.map(function (x) { return x.name; }), houseCap: HOUSE_CAP, decoCap: DECO_CAP, rushDia: RUSH_DIA, rushMax: RUSH_MAX, rushBigMin: RUSH_BIG_MIN, retryDia: RETRY_DIA, sandDia: SAND_DIA, bm: BM_PAY, gem: { sand: GEM_SAND, dia: GEM_DIA, day: GEM_DAY, max: GEM_MAX, roll: GEM_ROLL, ref: GEM_REF_P }, temple: TEMPLE, templeNeed: TEMPLE_NEED, templeMs: TEMPLE_MS, templeOpen: TEMPLE_OPEN, garden: GARDEN, facMs: FAC_MS, depotPct: DEPOT_PCT,
    fac: (function () { var m = {}; Object.keys(FAC).forEach(function (k) { var x = FAC[k], c = [null]; for (var l = 1; l <= x.max; l++) c.push(facCost_(k, l)); m[k] = { name: x.name, res: x.res || '', xl: x.xl, max: x.max, cost: c, r: x.r || null, cap: x.cap || null }; }); return m; })() }; }
  else out.watered = wd.indexOf(out.fid) >= 0;
  return out;
}
/* 小島上的動作：回傳 { err } 或 { add, gift, got, log } */
/* v233 五行塔批改一題（原本寫在 twa 裡面）；q＝{k, nl, pf, ch, ms, u}，獎勵寫進 r 和 out，回傳這題的結果 */
function twAns_(o, tw, r, q, out, now) {
  var b = tw.b, tm = twSync_(o, tw, now);
  if (!b || !b.q) return { err: 'twnob' };
  var z = b.q, qq = qAt_(z.b, z.i), g = twGuard_(tw.wk, b.fl), k = Math.floor(num_(q.k)), act = twAct_(tw), tout = Number(q.k) < 0, mv = b.mv || g.mv;   // v231 tout：前台回報時間到（num_ 會把 -1 變成 0＝選 A，v232 起每一層都另外判斷）
  if (!qq) { b.q = null; return { err: 'noq' }; }
  if (!act) { b.q = null; tw.b = null; return { err: 'twwait', left: twToMid_() }; }
  var ch = g.bt ? twCh_(tw, b.fl) : null, use = ch ? String(q.ch || '').split(',').filter(function (x, i, A) { return TW_CH.indexOf(x) >= 0 && A.indexOf(x) === i && !ch[x]; }) : [], xs = use.indexOf('sec') >= 0 ? TW_CH_SEC : 0;   // v231 這題用了哪些錦囊
  use.forEach(function (x) { ch[x] = 1; if (x === 'sh') ch.on = 1; });
  var late = (q.u == null ? now - num_(z.t) - num_(z.g) : num_(q.u)) > z.sec * 1000 + TW_GRACE + xs, right = !late && !tout && q.k != null && z.pm[k] === num_(qq.a);
  var r1 = { ok: right, late: late ? 1 : 0, ans: z.pm.indexOf(num_(qq.a)), w: qq.w || '', lv: z.lv, who: act };
  if (right) {
    r1.dmg = TW_ATK[z.lv] + (tm[act] && tm[act].aw ? TW_AW_ATK : 0) + (tm[act] && tm[act].sh ? SH_ATK : 0);
    if (mv === 'stone' && EL_BEAT[ANIMALS[act].beast] !== (b.gel || g.el)) { r1.dmg = 1; r1.st = 1; }   // v231 石甲
    if (g.bt) { tw.cb = num_(tw.cb) + 1; if (tw.cb >= TW_CB) { tw.cb = 0; r1.big = 1; r1.dmg += TW_BIG; } }   // v231 連擊大招
    if (b.sd) { b.sc = num_(b.sc) + 1; if (r1.big || b.sc >= TW_SD) { b.sd = 0; b.sc = 0; r1.sdb = 1; } else { r1.dmg = 0; r1.sdh = 1; } }   // v231 護盾
    b.ghp = Math.max(0, b.ghp - r1.dmg);   // v211 異色攻擊 +1；v213 覺醒攻擊 +1（說明一直寫有，後台補上）
    if (z.lv === 3) { b.hard = num_(b.hard) + 1; tw.hq = num_(tw.hq) + 1; r1.cad = cadAdd_(o, CAD_TW_HARD, now); } else b.allH = 0;
    qsWrong_(o, z.b, z.i, false);
  } else {
    var mel = ANIMALS[act].beast, gel2 = b.gel || g.el, adj = gel2 === '*' ? 0 : EL_BEAT[mel] === gel2 ? -1 : EL_BEAT[gel2] === mel ? 1 : 0;
    r1.hurt = Math.max(1, TW_HURT[z.lv] + adj) + (mv === 'burn' ? TW_BURN : 0); r1.adj = adj;
    if (g.bt) tw.cb = 0;
    if (mv === 'shield') { if (!b.sd) r1.sdr = 1; b.sd = 1; b.sc = 0; }
    if (mv === 'tide' && (late || tout)) { r1.swp = 1; r1.hurt = num_(tw.h[act]); }   // v231 漲潮：時間用完被捲走
    if (ch && ch.on) { ch.on = 0; r1.blk = 1; r1.hurt = 0; }   // v231 錦囊：擋一次傷害
    tw.h[act] = Math.max(0, num_(tw.h[act]) - r1.hurt); b.allH = 0;
    if (!tw.h[act]) { r1.down = act; r1.next = twAct_(tw); }
    if (g.heal && b.ghp > 0) { r1.heal = Math.min(g.heal, b.gmx - b.ghp); b.ghp += r1.heal; }
    qsWrong_(o, z.b, z.i, true);
  }
  if (g.mv === 'chaos') b.lr = right ? 1 : 0;
  if (mv === 'tide') {   // v231 漲潮：扣掉這題用掉的時間（前台回報，最多比後台量到的少寬限時間）
    var real = Math.max(0, now - num_(z.t)), spent = q.u != null ? Math.max(0, num_(q.u)) : q.ms == null ? real : Math.max(Math.max(0, num_(q.ms)), real - TW_GRACE - num_(z.g));
    b.tp = r1.swp ? g.tide : Math.min(g.tide + TW_CH_SEC, Math.max(1000, num_(b.tp) + xs - spent));
  }
  b.q = null;
  if (b.ghp <= 0) {   // 過關
    tw.fl = b.fl; tw.top = Math.max(num_(tw.top), tw.fl); tw.t = now; tw.bk = act; tw.b = null;
    var tc = 2 + Math.floor(Math.min(tw.fl, 30) / 5), gl = [];   // v191 31 層起每層金幣維持第 30 層的量（避免金幣暴增）
    if (b.allH) tc *= 2;
    out.add = num_(out.add) + tc; gl.push({ k: 'coin', n: tc, x2: b.allH ? 1 : 0 });
    if (g.boss) { btOf_(o).fr += 2; gl.push({ k: 'bfruit', n: 2 }); if (Math.random() < SAND_TOWER_P) { guOf_(o).sand++; gl.push({ k: 'sand', n: 1 }); } }
    if (tw.fl === 10) { var sp = BT_PARTS[Math.floor(Math.random() * 3)], sk = act + '.' + sp; btOf_(o).sh[sk] = num_(btOf_(o).sh[sk]) + 1; gl.push({ k: 'shard', n: 1, b: act, part: sp }); }
    if (tw.fl === 20) { r[C.dia] = num_(r[C.dia]) + 2; r[C.tdia] = num_(r[C.tdia]) + 2; gl.push({ k: 'dia', n: 2 }); }
    twcGrant_(o, now).forEach(function (cf) { gl.push({ k: 'cert', n: cf }); try { bnewsAdd_(r[C.nick], 'tw', 0, cf); } catch (e) {} });   // v191 技能認證
    if (tw.fl === TW_FLOORS) {   // 登頂（v191 改成第 100 層）：守護寶箱＋🍑3
      r[C.dia] = num_(r[C.dia]) + 1; gl.push({ k: 'chest', n: 1 });
      var big = Math.floor(Math.random() * 4);
      if (big === 0) { out.add += 20; gl.push({ k: 'coin', n: 20 }); }
      else if (big === 1) { ['wood', 'stone', 'iron'].forEach(function (kk) { r[BAG_COL[kk]] = num_(r[BAG_COL[kk]]) + 30; }); gl.push({ k: 'res3', n: 30 }); }
      else if (big === 2) { btOf_(o).fr += 5; gl.push({ k: 'bfruit', n: 5 }); }
      else { guOf_(o).sand++; gl.push({ k: 'sand', n: 1 }); }
      btOf_(o).fr += 3; gl.push({ k: 'bfruit', n: 3, top: 1 });
    }
    r1.cad = cadAdd_(o, CAD_TW_FL + (g.boss ? CAD_TW_BOSS : 0), now);   // v150 CAD 總積分
    r1.win = 1; r1.got = gl; tw.lw = { i: z.id || '', fl: tw.fl, got: gl, cad: r1.cad }; twNf_(o, tw, q.nl || z.lv);   // v233 重送時還查得到這次的獎勵；先出好下一層的題目
    out.log = ['五行塔', '第 ' + tw.fl + ' 層過關' + (b.allH ? '（全困難）' : '')];
    try { CacheService.getScriptCache().remove('top8'); } catch (e) {}
  } else if (!twAct_(tw)) {   // v207 3 隻都倒下：等明天 0 點全隊回滿
    tw.b = null; r1.lose = 1; out.log = ['五行塔', '第 ' + b.fl + ' 層全隊倒下'];
  }
  if (!r1.win && !r1.lose && tw.b && !tw.b.q && q.nl) {   // v223 順便出下一題（少等一趟後台）
    if (!twQ_(o, tw, q.nl, now)) {
      if (q.pf && (!r1.down || q.u != null)) tw.b.q.g = TW_PF_GRACE;   // v227 前台已經先顯示這題：從現在開始計時，另給 5 秒寬限（作答排隊送出）
      else { tw.b.q.t = now + (r1.down ? TW_PRE_DOWN : TW_PRE); tw.b.q.pre = 1; }
      r1.nq = 1; twNq_(o, tw, q.nl);
    }
  }
  return r1;
}
function isleAct_(a, q, r, me) {
  var o = isleOf_(r), now = Date.now(), out = {};
  if (a === 'build') {
    var kind = String(q.k || ''), cost, label, tgt = 0, bms = 0, gk = '';
    if (kind === 'house') {
      if (o.hb) return { err: 'building' };
      if (o.h >= HOUSE_CAP[o.xl]) return o.xl >= LAND_MAX ? { err: 'maxed' } : { err: 'needland', need: o.xl + 1 };   // v85
      cost = HOUSE[o.h + 1]; label = '小屋 Lv' + (o.h + 1) + '（施工 ' + Math.round(HOUSE_MS[o.h + 1] / 60000) + ' 分鐘）';
    } else if (kind === 'field') {
      if (o.bb.field) return { err: 'building' };
      if (o.fields >= FIELD.length) return { err: 'maxed' };
      if (o.fields >= FIELD_CAP[o.xl]) return { err: 'needland', need: o.xl + 1 };   // v323
      cost = FIELD[o.fields]; label = '菜田 第 ' + (o.fields + 1) + ' 塊（施工 ' + Math.round(FIELD_MS[o.fields] / 60000) + ' 分鐘）';
    } else if (DECO[kind]) {
      if (o.bb[kind]) return { err: 'building' };
      if (kind === 'tree') {
        if (o.trees.length >= TREE_MAX) return { err: 'maxed' };
        tgt = 0; cost = o.starterTree && !o.trees.length ? {} : treeCost_(o.trees.length); label = '果樹 第 ' + (o.trees.length + 1) + ' 棵（施工 ' + Math.round(DECO_MS.tree / 60000) + ' 分鐘）';
      } else {
        var curLv = num_(o.dl[kind]) || (o.deco.indexOf(kind) >= 0 ? 1 : 0);
        if (curLv >= DECO_CAP[o.xl]) return o.xl >= LAND_MAX ? { err: 'maxed' } : { err: 'needland', need: o.xl + 1 };   // v85
        tgt = curLv + 1; cost = UPC[kind][tgt];
        label = DECO[kind].name + ' Lv' + tgt + '（施工 ' + Math.round(decoMs_(kind, tgt) / 60000) + ' 分鐘）';
      }
    } else if (kind === 'land') {   // v82 擴地
      if (o.bb.land) return { err: 'building' };
      if (o.bb.temple) return { err: 'bigbusy' };   // v87 擴地、神殿一次只能做一項
      if (o.xl < LAND_MAX && !bigReady_(o)) return { err: 'needmax' };
      if (o.xl >= LAND_MAX) return { err: 'maxed' };
      tgt = o.xl + 1; cost = LAND[tgt]; bms = LAND_MS[tgt];
      if (LAND_SHIP[tgt] && o.ship.own.indexOf(LAND_SHIP[tgt]) < 0) return { err: 'needship', need: LAND_SHIP[tgt] }; label = '擴地 Lv' + tgt + '（施工 ' + Math.round(bms / 60000) + ' 分鐘）';
    } else if (kind === 'temple') {   // v82 五行神殿升級
      if (o.bb.temple) return { err: 'building' };
      if (o.bb.land) return { err: 'bigbusy' };
      if (o.tl < TEMPLE_MAX && !bigReady_(o)) return { err: 'needmax' };
      if (o.tl >= TEMPLE_MAX) return { err: 'maxed' };
      tgt = o.tl + 1;
      if (beastKinds_(o) < TEMPLE_NEED[tgt]) return { err: 'needbeast', need: TEMPLE_NEED[tgt] };
      if (TEMPLE_SHIP[tgt] && o.ship.own.indexOf(TEMPLE_SHIP[tgt]) < 0) return { err: 'needship', need: TEMPLE_SHIP[tgt] };
      cost = TEMPLE[tgt]; bms = TEMPLE_MS[tgt]; label = '五行神殿 Lv' + tgt + '（施工 ' + Math.round(bms / 60000) + ' 分鐘）';
    } else if (FAC[kind]) {   // v82 生產設施、倉庫
      if (o.bb[kind]) return { err: 'building' };
      var fl = num_((o.fac[kind] || {}).lv);
      if (fl >= FAC[kind].max) return { err: 'maxed' };
      if (o.xl < FAC[kind].xl) return { err: 'needland', need: FAC[kind].xl };
      tgt = fl + 1; cost = facCost_(kind, tgt); bms = FAC_MS[tgt]; label = FAC[kind].name + ' Lv' + tgt + '（施工 ' + Math.round(bms / 60000) + ' 分鐘）';
    } else if (/^g_/.test(kind) && GARDEN[kind.slice(2)]) {   // v82 花園裝飾：買了馬上擺好
      gk = kind.slice(2);
      if (o.gd.indexOf(gk) >= 0) return { err: 'maxed' };
      if (o.gds.indexOf(gk) < 0 && o.h < num_(GARDEN[gk].lv)) return { err: 'needhouse', need: num_(GARDEN[gk].lv) };   // v103 小屋等級不夠
      cost = o.gds.indexOf(gk) >= 0 ? {} : GARDEN[gk].cost; label = '花園裝飾 ' + GARDEN[gk].name + (o.gds.indexOf(gk) >= 0 ? '（從倉庫擺回去）' : '');   // v98 倉庫裡的免費
    } else return { err: 'bad' };
    if (!hasCost_(r, cost)) return { err: 'few', miss: missCost_(r, cost) }; // 一併告訴網頁還缺什麼
    payCost_(r, cost);
    var stTree = kind === 'tree' && o.starterTree && !o.trees.length; if (stTree) o.starterTree=false;
    if (kind === 'house') o.hb = { t: o.h + 1, e: now + HOUSE_MS[o.h + 1], p: cost };
    else if (kind === 'field') o.bb.field = { e: now + FIELD_MS[o.fields], p: cost };
    else if (gk) { o.gd.push(gk); o.gds = o.gds.filter(function (g) { return g !== gk; }); }
    else if (bms) o.bb[kind] = { e: now + bms, t: tgt, p: cost };
    else o.bb[kind] = { e: now + decoMs_(kind, tgt), t: tgt, p: cost };
    if (stTree) o.bb.tree.st = 1;
    out.log = ['蓋', label + '（' + costText_(cost) + '）'];
  } else if (a === 'plant') {
    var fi = num_(q.i), v = String(q.v || '');
    if (!VEG[v] || fi >= o.fields) return { err: 'bad' };
    if (o.xl < num_(VEG[v].xl)) return { err: 'needland' };
    if (o.f[fi]) return { err: 'planted' };   // v105 原本是 busy，會被前台當成伺服器忙線
    if (num_(r[C.fruit]) < VEG[v].seed) return { err: 'few' };
    r[C.fruit] = num_(r[C.fruit]) - VEG[v].seed;
    o.f[fi] = { v: v, t: now, b: Math.round(VEG[v].hours * HOUR * skillPct_(o, 'water')) };   // v83 水靈龍技能：種菜時間縮短
  } else if (a === 'harvest') {
    var hi = num_(q.i), c = o.f[hi];
    if (!c || !VEG[c.v]) return { err: 'bad' };
    if (cropLeft_(c, now) > 0) return { err: 'notyet' };
    o.veg[c.v] += VEG[c.v].n; out.got = { k: c.v, n: VEG[c.v].n };
    o.f[hi] = null;
    out.log = ['收成', VEG[c.v].name + '×' + VEG[c.v].n];
  } else if (a === 'pick') {
    var tot = 0, pi = q.i == null ? -1 : Number(q.i);
    if (pi !== -1 && (!isFinite(pi) || pi < 0 || pi !== Math.floor(pi) || pi >= o.trees.length)) return { err: 'bad' };
    o.trees.forEach(function (t, i) {
      if (pi !== -1 && i !== pi) return;
      var n = treeRipe_(t, now);
      if (n > 0) { tot += n; t.lp = n >= TREE_CAP ? now : treeFrom_(t) + n * TREE_EVERY; }
    });
    if (tot < 1) return { err: 'notyet' };
    r[C.fruit] = num_(r[C.fruit]) + tot; out.got = { k: 'fruit', n: tot };
    out.log = ['摘果', '果樹 🍎×' + tot];
  } else if (a === 'collect') {   // v82 收生產設施的物資
    var ck = String(q.k || ''), cf = o.fac[ck];
    if (!FAC[ck] || !FAC[ck].res || !cf || !num_(cf.lv)) return { err: 'bad' };
    var cn = facStore_(o, ck, now);
    if (cn < 1) return { err: 'notyet' };
    cf.c = cn >= facCap_(o, ck, cf.lv) ? now : num_(cf.c) + cn * facPer_(ck, cf.lv, o);
    r[BAG_COL[FAC[ck].res]] = num_(r[BAG_COL[FAC[ck].res]]) + cn;
    out.got = { k: FAC[ck].res, n: cn }; out.log = ['收成', FAC[ck].name + ' ' + COST_NAME[FAC[ck].res] + '×' + cn];
  } else if (a === 'fish') {   // v83 釣魚
    var fsl = num_((o.fac.fish || {}).lv); if (!fsl) return { err: 'bad' };
    var tdf = day_(); o.fs = o.fs && o.fs.d === tdf ? o.fs : { d: tdf, n: 0 };
    if (num_(o.fs.n) >= FISH_DAY[fsl]) return { err: 'fishmax' };
    o.fs.n = num_(o.fs.n) + 1;
    if (!num_(q.hit)) { out.got = { k: 'miss', n: 0 }; out.log = ['釣魚', '魚跑掉了']; }
    else {
      var mp = skillPct_(o, 'metal'), T = [['fish', 58], ['res', 22], ['coin', 10], ['bfruit', 4 + fsl + mp * 20], ['dia', 1 + fsl * 0.5 + mp * 10], ['sand', 1]], tot0 = 0, x0;
      T.forEach(function (t) { tot0 += t[1]; }); x0 = Math.random() * tot0;
      var pick = T[T.length - 1][0]; for (var ti = 0; ti < T.length; ti++) { if (x0 < T[ti][1]) { pick = T[ti][0]; break; } x0 -= T[ti][1]; }
      if (pick === 'fish') { var fn = Math.random() < 0.4 ? 2 : 1; o.fish += fn; out.got = { k: 'fish', n: fn }; }
      else if (pick === 'res') { var rk = ['wood', 'stone', 'iron'][Math.floor(Math.random() * 3)], rn = 3 + Math.floor(Math.random() * 3); r[BAG_COL[rk]] = num_(r[BAG_COL[rk]]) + rn; out.got = { k: rk, n: rn }; }
      else if (pick === 'coin') { var cn2 = 2 + Math.floor(Math.random() * 3); out.add = cn2; out.got = { k: 'coin', n: cn2 }; }
      else if (pick === 'bfruit') { btOf_(o).fr++; out.got = { k: 'bfruit', n: 1 }; }
      else if (pick === 'sand') { guOf_(o).sand++; out.got = { k: 'sand', n: 1 }; }
      else { r[C.dia] = num_(r[C.dia]) + 1; out.got = { k: 'dia', n: 1 }; }
      out.log = ['釣魚', out.got.k + '×' + out.got.n];
      var fxs = xShard_(o, XSH_FISH); if (fxs) out.xshard = fxs;   // v219 釣魚
    }
  } else if (a === 'cook') {   // v83 料理
    var kl = num_((o.fac.kitchen || {}).lv), dd = DISH[String(q.d || '')];
    if (!kl || !dd) return { err: 'bad' };
    if (kl < dd.lv) return { err: 'needlv' };
    if (o.ck) return { err: 'cooking' };
    var nk = Object.keys(dd.need), lack = {};
    nk.forEach(function (k) { var h = needHave_(r, o, k); var nn = dd.need[k] * COOK_N; if (h < nn) lack[k] = nn - h; });
    if (Object.keys(lack).length) return { err: 'few', miss: lack };
    nk.forEach(function (k) { needPay_(r, o, k, dd.need[k] * COOK_N); });
    o.ck = { d: String(q.d), n: COOK_N, e: now + Math.round(dd.min * 60000 * (1 - skillPct_(o, 'fire'))), s: now };
    out.log = ['料理', dd.name + '×' + COOK_N];
  } else if (a === 'job') {   // v83 接設計案
    var sl = num_((o.fac.studio || {}).lv), jj = num_(q.j), jb = JOBS[jj];
    if (!sl || !jb) return { err: 'bad' };
    if (jj > sl) return { err: 'needlv' };
    if (o.job) return { err: 'jobbusy' };
    var tdj = day_(); o.jd = o.jd && o.jd.d === tdj ? o.jd : { d: tdj, n: 0 };
    if (num_(o.jd.n) >= JOB_DAY) return { err: 'jobmax' };
    o.jd.n = num_(o.jd.n) + 1; o.job = { j: jj, e: now + jb.min * 60000, s: now };
    out.log = ['接案', jb.name];
  } else if (a === 'gdel') {   // v98 撤除花園裝飾：收進倉庫，之後可以免費擺回去（不退材料）
    var dk = String(q.k || '').replace(/^g_/, '');
    if (!GARDEN[dk] || o.gd.indexOf(dk) < 0) return { err: 'bad' };
    o.gd = o.gd.filter(function (g) { return g !== dk; }); if (o.gds.indexOf(dk) < 0) o.gds.push(dk);
    out.log = ['撤除', '花園裝飾 ' + GARDEN[dk].name + '（收進倉庫）'];
  } else if (a === 'jobdone') {   // v83 交稿
    if (!o.job) return { err: 'bad' };
    if (num_(o.job.e) > now) return { err: 'notyet' };
    var jd2 = JOBS[num_(o.job.j)]; out.add = jd2.coin; out.got = { k: 'coin', n: jd2.coin };
    if (jd2.dia) { r[C.dia] = num_(r[C.dia]) + jd2.dia; out.got.dia = jd2.dia; }
    o.job = null; out.log = ['交稿', jd2.name + ' 🪙' + jd2.coin + (jd2.dia ? ' 💎' + jd2.dia : '')];
  } else if (a === 'cxclaim') {   // v83 圖鑑獎勵
    var cc = String(q.c || '');
    if (o.cxc[cc]) return { err: 'claimed' };
    if (!cxDone_(o, cc)) return { err: 'cxno' };
    var rw = cc === 'all' ? CX_ALL : cc === 't.all' ? CX_TOPALL : /^t\./.test(cc) ? CX_TOP : /^r\./.test(cc) ? CX_ROW : CX_COL;
    if (rw.dia) r[C.dia] = num_(r[C.dia]) + rw.dia;
    if (rw.bfruit) btOf_(o).fr += rw.bfruit;
    o.cxc[cc] = 1; out.got = { k: rw.dia ? 'dia' : 'bfruit', n: rw.dia || rw.bfruit }; out.log = ['圖鑑', cc];
    if (cc === 'all') { guOf_(o).sand += SAND_CX; out.got.sand = SAND_CX; }
  } else if (a === 'twgo') {   // v149 五行塔：開始挑戰下一層（v192 改成 5 隻神獸組隊輪流上陣，心跨層保留）
    var tw = twOf_(o);
    if (tw.b) { out.tw = { b: 1 }; return out; }   // 有打到一半的戰鬥：直接接著打
    var ge = twGo_(o, tw, q.lv == null ? null : q.lv, now); if (ge) return ge;
    out.tw = { b: 1 };
  } else if (a === 'twq') {   // v149 選難度出一題（1 簡單／2 普通／3 困難；答案不給前台）
    var tw = twOf_(o);
    if (!tw.b) return { err: 'twnob' };
    if (tw.b.q) { if (tw.b.q.pre) { tw.b.q.t = now; delete tw.b.q.pre; r[C.isle] = JSON.stringify(o); } out.tw = { b: 1 }; return out; }   // 這題還沒答：不能換難度重抽（v223 先出好的題目：休息後回來重新計時一次）
    var qe = twQ_(o, tw, q.lv, now); if (qe) return qe;
    twNq_(o, tw, q.lv);
    out.tw = { b: 1 };
  } else if (a === 'twa') {   // v149 作答：答對打守衛；答錯扣目前上陣那隻的心（v192 剋對手少扣 1、被剋多扣 1；心用完換下一隻，5 隻都倒下才算輸）
    var tw = twOf_(o), L = null;
    if (q.as == null) { var r0 = twAns_(o, tw, r, q, out, now); if (r0.err) return r0; r0.team = twTeamPub_(o, tw, now); out.tw = r0; }
    else {   // v233 一趟送好幾題
      L = Array.isArray(q.as) ? q.as : []; if (!L.length || L.length > TW_AS) return { err: 'bad' };
      var rs = [];
      for (var ai = 0; ai < L.length; ai++) {
        var x = L[ai] || {}, rx;
        if (x.g) { if (!tw.b && num_(tw.fl) + 1 === num_(x.g)) { rx = twGo_(o, tw, x.lv, now); if (rx) { rs.push({ g: x.g, err: rx.err }); break; } tw.b.q.g = TW_PF_GRACE; } continue; }
        if (!tw.b || !tw.b.q || tw.b.q.id !== x.i) { if (tw.lw && tw.lw.i && tw.lw.i === x.i) rs.push({ i: x.i, ok: true, win: 1, got: tw.lw.got, cad: tw.lw.cad }); continue; }   // 重送的（已經批改過）：跳過
        rx = twAns_(o, tw, r, x, out, now); rx.i = x.i; rs.push(rx); if (rx.err || rx.win || rx.lose) break;
      }
      out.tw = { rs: rs, team: twTeamPub_(o, tw, now) };
    }
  } else if (a === 'twquit') {   // v192 休息一下：戰鬥與剩下的心都保留（舊版「放棄這層」不再扣次數）
    out.tw = { pause: 1 };
  } else if (a === 'twsel') {   // v207 選 3 隻上陣（今天出戰前才能換）
    var tw = twOf_(o), all = twTeam_(o), ks = String(q.ks || '').split(',').filter(function (k, i, A) { return all[k] && A.indexOf(k) === i; });
    twSync_(o, tw, now);
    if (num_(tw.lk) === day_() || tw.b) return { err: 'twlock' };
    if (ks.length !== Math.min(TW_TEAM, Object.keys(all).length)) return { err: 'bad' };
    tw.sel = ks; tw.ord = ks.slice(); twSync_(o, tw, now);
    out.tw = { team: twTeamPub_(o, tw, now) };
  } else if (a === 'tword') {   // v192 指定哪一隻先上陣
    var tw = twOf_(o), tm = twSync_(o, tw, now), fk = String(q.k || '');
    if (!tm[fk]) return { err: 'bad' };
    tw.ord = [fk].concat(tw.ord.filter(function (x) { return x !== fk; }));
    out.tw = { team: twTeamPub_(o, tw, now) };
  } else if (a === 'awaken') {   // v83 覺醒
    if (o.tl < 3) return { err: 'needtemple', need: 3 };   // v149 覺醒改神殿 Lv3
    var ap = null; o.pets.forEach(function (p) { if (p.id === String(q.id || '') && isBeast_(p.k)) ap = p; });
    if (!ap) return { err: 'bad' };
    if (ap.aw) return { err: 'maxed' };
    if (petLv_(ap) < BEAST_LV_MAX) return { err: 'awlv' };
    var ab = btOf_(o);
    if (ab.fr < AW_COST.bfruit) return { err: 'nobfruit' };
    if (awShardN_(ab.sh, ap.k) < AW_COST.shard) return { err: 'noshard' };   // v211 同種碎片不分部位，共 AW_COST.shard 片
    if (num_(r[C.dia]) < AW_COST.dia) return { err: 'few', miss: { dia: AW_COST.dia - num_(r[C.dia]) } };
    ab.fr -= AW_COST.bfruit; awShardUse_(ab.sh, ap.k, AW_COST.shard);
    r[C.dia] = num_(r[C.dia]) - AW_COST.dia; ap.aw = 1; o.cx[ap.k + '.aw'] = 1; if (cxTop_(o, ap.k, ap)) out.top = ap.k; if (cxIsTop_(ap.k, ap)) topNews_(r[C.nick], ap.k);
    out.log = ['覺醒', ANIMALS[ap.k].name];
  } else if (a === 'twpay') {   // v230 領一張技能認證的資源（fl＝30／50／80／90／100）；沒帶 fl（舊網頁）、還沒爬到、已經領過都不發
    twOf_(o); out.tw = { bf: twcPay_(o, r, out, num_(q.fl)) };
  } else if (a === 'bmpay') {   // v238 領建造滿級獎勵（k＝某一項或 '*' 全部）
    var bmg = bmPay_(o, r, out, String(q.k || ''));
    if (!bmg) return { err: 'nobm' };
    out.bm = bmg; out.log = ['滿級獎勵', bmg.ks.map(bmName_).join('、')];
  } else if (a === 'gemx') {   // v201 萃取五行寶石：✨×3＋💎×3，每天 3 次
    if (o.tl < 2) return { err: 'needtemple', need: 2 };
    var xg = gemOf_(o), xu = guOf_(o);
    if (xg.n >= GEM_DAY) return { err: 'gemday' };
    if (xu.sand < GEM_SAND) return { err: 'nosand' };
    if (num_(r[C.dia]) < GEM_DIA) return { err: 'few', miss: { dia: GEM_DIA - num_(r[C.dia]) } };
    xu.sand -= GEM_SAND; r[C.dia] = num_(r[C.dia]) - GEM_DIA; xg.n++;
    var xr = Math.random() * 100, xlv = xr < GEM_ROLL[0] ? 1 : xr < GEM_ROLL[0] + GEM_ROLL[1] ? 2 : 3, xgem = gemRand_(xlv);
    gemAdd_(o, xgem.el, xlv, 1); out.got = { k: 'gem', n: 1, el: xgem.el, lv: xlv }; out.log = ['萃取寶石', xgem.el + ' Lv' + xlv];
  } else if (a === 'gemup') {   // v201 3 顆同屬性同等級 → 1 顆高一級
    if (o.tl < 2) return { err: 'needtemple', need: 2 };
    var ug = gemOf_(o), uel = String(q.el || ''), ulv = Math.floor(num_(q.lv)), uk = uel + '.' + ulv;
    if (EL_KEYS.indexOf(uel) < 0 || !(ulv >= 1 && ulv < GEM_MAX)) return { err: 'bad' };
    if (num_(ug.g[uk]) < 3) return { err: 'nogem' };
    ug.g[uk] -= 3; if (!ug.g[uk]) delete ug.g[uk]; gemAdd_(o, uel, ulv + 1, 1);
    out.got = { k: 'gem', n: 1, el: uel, lv: ulv + 1 }; out.log = ['合成寶石', uel + ' Lv' + (ulv + 1)];
  } else if (a === 'gemref') {   // v201 萃煉：覺醒神獸＋同屬性寶石 → 覺醒＋異色
    if (o.tl < 3) return { err: 'needtemple', need: 3 };
    var rp = null; o.pets.forEach(function (p) { if (p.id === String(q.id || '') && isBeast_(p.k)) rp = p; });
    if (!rp) return { err: 'bad' };
    if (!rp.aw) return { err: 'needaw' };
    if (rp.sh) return { err: 'maxed' };
    var rg = gemOf_(o), rel = ANIMALS[rp.k].beast, rlv = Math.floor(num_(q.lv)), rk3 = rel + '.' + rlv;
    if (!(rlv >= 1 && rlv <= GEM_MAX)) return { err: 'bad' };
    if (num_(rg.g[rk3]) < 1) return { err: 'nogem' };
    rg.g[rk3] -= 1; if (!rg.g[rk3]) delete rg.g[rk3];
    var rok = Math.random() * 100 < GEM_REF_P[rlv];
    if (rok) { rp.sh = 1; o.cx[rp.k + '.sh'] = 1; if (cxTop_(o, rp.k, rp)) out.top = rp.k; if (cxIsTop_(rp.k, rp)) topNews_(r[C.nick], rp.k); }
    out.got = { k: 'gemref', ok: rok ? 1 : 0, el: rel, lv: rlv, id: rp.id }; out.log = ['萃煉', ANIMALS[rp.k].name + ' Lv' + rlv + (rok ? ' 成功' : ' 失敗')];
  } else if (a === 'cancel') {   // v305 取消施工、取消正在煮的料理：扣多少退多少，時間不保留
    var ckd = String(q.k || '');
    if (ckd === 'cook') {
      if (!o.ck || (q.d && String(q.d) !== o.ck.d)) return { err: 'nocancel' };
      var bk5 = ckBack_(o);
      Object.keys(bk5).forEach(function (k) { needPay_(r, o, k, -bk5[k]); });
      out.log = ['取消料理', DISH[o.ck.d].name + ' 退回 ' + Object.keys(bk5).map(function (k) { return k + '×' + bk5[k]; }).join(' ')];
      o.ck = null;
    } else {
      if (ckd === 'house' ? !o.hb : !Object.prototype.hasOwnProperty.call(o.bb, ckd)) return { err: 'nocancel' };
      var bk6 = buildPaid_(o, ckd), neg = {};
      Object.keys(bk6).forEach(function (k) { neg[k] = -bk6[k]; });
      payCost_(r, neg);
      if (ckd === 'house') o.hb = null;
      else { if (o.bb[ckd].st) o.starterTree = true; delete o.bb[ckd]; }
      out.log = ['取消施工', ckd + ' 退回 ' + costText_(bk6)];
    }
  } else if (a === 'rush') {   // v85 用 💎 1 立刻完成施工
    var rk2 = String(q.k || '');
    if (rk2 === 'house') { if (!o.hb || num_(o.hb.e) <= now) return { err: 'bad' }; }
    else if (!o.bb[rk2] || num_(o.bb[rk2].e) <= now) return { err: 'bad' };
    var rc = rushCost_(rk2, (rk2 === 'house' ? num_(o.hb.e) : num_(o.bb[rk2].e)) - now);
    if (num_(r[C.dia]) < rc) return { err: 'few', miss: { dia: rc - num_(r[C.dia]) } };
    r[C.dia] = num_(r[C.dia]) - rc;
    if (rk2 === 'house') o.hb.e = now; else o.bb[rk2].e = now;
    out.log = ['加速', rk2 + ' 💎' + rc];
  } else if (a === 'diaretry') {   // v85 用 💎 2 再挑戰一次（五行塔輸了、守護試煉次數用完）
    var dk2 = String(q.k || '');
    if (dk2 === 'guard') return { err: 'noretry' };   // v137 守護試煉每天 1 次，不能花鑽石重考
    if (num_(r[C.dia]) < RETRY_DIA) return { err: 'few', miss: { dia: RETRY_DIA - num_(r[C.dia]) } };
    if (dk2 === 'tower') return { err: 'noretry' };   // v200 五行塔不能花鑽石修復，等明天 0 點回滿
    else return { err: 'bad' };
    r[C.dia] = num_(r[C.dia]) - RETRY_DIA; out.log = ['再挑戰', dk2 + ' 💎' + RETRY_DIA];
  } else if (a === 'buysand') {   // v85 用 💎 3 換 1 把五行結界砂
    if (num_(r[C.dia]) < SAND_DIA) return { err: 'few', miss: { dia: SAND_DIA - num_(r[C.dia]) } };
    r[C.dia] = num_(r[C.dia]) - SAND_DIA; guOf_(o).sand++; out.got = { k: 'sand', n: 1 }; out.log = ['換結界砂', '💎' + SAND_DIA];
  } else if (a === 'moveitem') {
    var mk = String(q.k || ''), x = Number(q.x), y = Number(q.y), valid = mk === 'house' && (o.h > 0 || o.hb);
    var fm = /^field(\d+)$/.exec(mk), tm = /^tree(\d+)$/.exec(mk);
    if (fm) valid = Number(fm[1]) < o.fields;
    if (tm) valid = Number(tm[1]) < o.trees.length;
    if (mk === 'fountain' || mk === 'tower') valid = o.deco.indexOf(mk) >= 0;
    if (!valid || !isFinite(x) || !isFinite(y) || x < 0 || x > 100 || y < 0 || y > 100) return { err: 'bad' };
    o.layout[mk] = [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
  } else if (a === 'chopwood') {
    var wid = String(q.id || ''), wi = o.woodSlots.findIndex(function (t) { return String(t.id) === wid; });
    if (wi < 0) return { err: 'bad' };
    var tree = o.woodSlots[wi], todayW=day_();
    if (num_(tree.day)!==todayW) { tree.day=todayW; tree.count=0; }
    if (num_(tree.count)>=2) return { err: 'tired' };
    if (now<num_(tree.ready)) return { err: 'notyet' };
    tree.count=num_(tree.count)+1; tree.start=now;
    tree.ready=now+woodGrow_(String(r[C.fid] || r[C.code] || ''),wi,now);
    r[C.wood] = num_(r[C.wood]) + 3; r[C.tres] = num_(r[C.tres]) + 3;
    out.got = { k: 'wood', n: 3 }; out.log = ['砍樹', '木材×3'];
    var wdp = woodDrop_(o, r, out); if (wdp) { out.drop = wdp; out.log[1] += '・撿寶 ' + wdp.k + '×' + wdp.n; }
  } else if (a === 'adopt') {
    var an = ANIMALS[String(q.k || '')], name = cleanNick_(q.name).slice(0, 8);
    if (!an || an.beast) return { err: 'bad' };
    if (o.pets.some(function(p) { return p.k === String(q.k); })) return { err: 'petowned' };
    if (o.h < 1) return { err: 'nohouse' };
    if (petCount_(o) >= Math.min(o.h, 8)) return { err: 'petmax' };
    if (name.length < 1) name = an.name;
    if (!me.admin) {
      if (num_(r[C.bal]) < an.cost) return { err: 'nocoin' };
      r[C.bal] = num_(r[C.bal]) - an.cost;
    }
    o.pets.push({ id: 'P' + now.toString(36).toUpperCase() + Math.floor(Math.random() * 1296).toString(36).toUpperCase(), k: String(q.k), n: text_(name, 8), full: 80, ft: now, aff: 0, pd: 0 });
    out.log = ['領養', an.name + '「' + name + '」' + (me.admin ? '（管理員免費）' : '（' + an.cost + ' 金幣）')];
  } else if (a === 'petname') {   // 寵物改名（在我的小島點寵物）；空白就改回動物原名
    var rp = null, rn = cleanNick_(q.name).slice(0, 8);
    o.pets.forEach(function (p) { if (p.id === String(q.id || '')) rp = p; });
    if (!rp || !ANIMALS[rp.k]) return { err: 'bad' };
    var old = rp.n; rp.n = text_(rn.length >= 1 ? rn : ANIMALS[rp.k].name, 8);
    out.log = ['寵物改名', old + ' → ' + rp.n];
  } else if (a === 'pethome') {   // 寵物帶回家（小島上不出現）或放出來
    var hp = null;
    o.pets.forEach(function (p) { if (p.id === String(q.id || '')) hp = p; });
    if (!hp) return { err: 'bad' };
    hp.home = num_(q.home) ? 1 : 0;
  } else if (a === 'feed' || a === 'pat') {
    var pet = null;
    o.pets.forEach(function (p) { if (p.id === String(q.id || '')) pet = p; });
    if (!pet) return { err: 'bad' };
    var full = fullNow_(pet, now);
    if (a === 'feed') {
      var food = String(q.food || ''), plus, ws = wishOf_(o), hit = ws.m[pet.id] === food && !ws.ok[pet.id];   // v303 餵的是不是今天指定的
      if (full >= 100 && !hit) return { err: 'petfull' };
      if (food === 'fruit') { if (num_(r[C.fruit]) < 1) return { err: 'few' }; r[C.fruit] = num_(r[C.fruit]) - 1; plus = FRUIT_FOOD; }
      else if (VEG[food]) { if (o.veg[food] < 1) return { err: 'few' }; o.veg[food]--; plus = VEG[food].food; }
      else if (food === 'fish') { if (num_(o.fish) < 1) return { err: 'few' }; o.fish--; plus = FISH_FOOD; }   // v83
      else if (/^d_/.test(food) && DISH[food.slice(2)]) {
        var dk = food.slice(2); if (DISH[dk].beast && !isBeast_(pet.k)) return { err: 'beastonly' };
        if (num_(o.dish[dk]) < 1) return { err: 'few' }; o.dish[dk]--; plus = DISH[dk].food;
      }
      else return { err: 'bad' };
      pet.full = hit ? 100 : Math.min(100, full + plus); pet.ft = now;
      if (hit) {
        ws.ok[pet.id] = 1; out.aff = /^d_/.test(food) ? WISH_AFF.dish : WISH_AFF.raw; pet.aff = num_(pet.aff) + out.aff; out.wish = { f: food, aff: out.aff };
        if (!ws.all && o.pets.every(function (p) { return ws.ok[p.id]; })) { ws.all = 1; out.add = WISH_COIN; out.wish.all = WISH_COIN; out.log = ['今日菜單', '全部餵對 🪙' + WISH_COIN]; }
      }
    } else {
      if (num_(pet.pd) === day_()) return { err: 'patted' };
      pet.pd = day_(); pet.aff = num_(pet.aff) + 1;
      if (full >= 50) {   // v114 禮物加碼
        var pbst = isBeast_(pet.k), PG = pbst ? PAT_GIFT.beast : PAT_GIFT.pet, pbig = Math.random() < PAT_BIG_P ? PAT_BIG_X : 1;
        if (Math.random() < PG.cp) { out.add = PG.cn * pbig; out.gift = { k: 'coin', n: out.add }; }
        else { var gk = RES_KEYS[Math.floor(Math.random() * RES_KEYS.length)], gn = (PG.lo + Math.floor(Math.random() * (PG.hi - PG.lo + 1)) + Math.min(5, Math.floor(num_(pet.aff) / 10))) * pbig; r[RES[gk].col] = num_(r[RES[gk].col]) + gn; out.gift = { k: gk, n: gn }; }
        if (pbig > 1) out.gift.big = 1;
        if (Math.random() < PG.xp) { if (pbst) { r[C.dia] = num_(r[C.dia]) + 1; r[C.tdia] = num_(r[C.tdia]) + 1; out.gift.dia = 1; } else { btOf_(o).fr = num_(btOf_(o).fr) + 1; out.gift.bf = 1; } }
      }
    }
  }
  r[C.isle] = JSON.stringify(o);
  return out;
}

/* ---------- 好友 ---------- */
function friendsOf_(rows, r) {
  var gifted = list_(r[C.gifts]);
  return list_(r[C.friends]).map(function (f) {
    var j = findFid_(rows, f);
    if (j < 0) return null;
    var x = rows[j];
    return { fid: f, nick: plain_(x[C.nick]), av: plain_(x[C.av]), bal: num_(x[C.bal]), bag: bag_(x), dia: num_(x[C.dia]),
      tres: num_(x[C.tres]), seen: x[C.seen] ? Utilities.formatDate(new Date(x[C.seen]), TZ, 'M/d') : '',
      seenT: x[C.seen] ? new Date(x[C.seen]).getTime() || 0 : 0,   // v92 給前台排序用（最近上島的排上面）
      gifted: gifted.indexOf(f) >= 0 };
  }).filter(Boolean);
}
function inbox_(rows, fid) {
  var sh = sheet_('悄悄話', N_HEAD), n = sh.getLastRow() - 1, out = [];
  if (n < 1) return out;
  var from = Math.max(0, n - 1500), vals = sh.getRange(2 + from, 1, n - from, N_HEAD.length).getValues();
  for (var x = vals.length - 1; x >= 0 && out.length < 30; x--) {
    var v = vals[x], mine = String(v[1]) === fid;   // v80 自己傳出的也列出來（mine:1），看得到自己回了什麼
    if (String(v[3]) !== fid && !mine) continue;
    if (v[8] === '收回' || (!mine && v[9])) continue;   // v81 收回的雙方都不列；收件人刪掉的只在收件人這邊不列
    var ofid = String(mine ? v[3] : v[1]), j = findFid_(rows, ofid), o = { t: fmt_(v[0]), fid: ofid, nick: j >= 0 ? plain_(rows[j][C.nick]) : plain_(mine ? v[4] : v[2]), av: j >= 0 ? plain_(rows[j][C.av]) : '', text: plain_(v[5]) };
    if (mine) o.mine = 1;
    o.id = String(v[1]) + '_' + new Date(v[0]).getTime();
    var il = idList_(v[6]); if (il.length) o.imgs = il;
    if (v[7]) o.ed = fmt_(v[7]);
    if (sysNote_(v[5])) o.sys = 1;
    out.push(o);
  }
  return out;
}

/* ---------- 留言碼頭 ---------- */
/* 用既有帳號收件匣保存通知，與悄悄話共用未讀數；自己回覆不通知。 */
function notifyMsgReply_(rows, actor, parent, content, touched) {
  var recipient = find_(rows, parent[3]);
  if (recipient < 0 || String(rows[recipient][C.code]).toUpperCase() === String(actor[C.code]).toUpperCase()) return;
  var fid = String(rows[recipient][C.fid] || '');
  if (!fid) { fid = newFid_(rows); rows[recipient][C.fid] = fid; }
  rows[recipient][C.unread] = num_(rows[recipient][C.unread]) + 1; touched[recipient] = 1;
  sheet_('悄悄話', N_HEAD).appendRow([new Date(), actor[C.fid], actor[C.nick], fid, rows[recipient][C.nick], '📮 回覆了你的留言：' + plain_(content)]);
}
function msgRow_(sh, id) {
  id = String(id || '');
  var n = sh.getLastRow() - 1;
  if (n < 1 || !id) return 0;
  var ids = sh.getRange(2, 1, n, 1).getValues();
  for (var x = ids.length - 1; x >= 0; x--) if (String(ids[x][0]) === id) return x + 2;
  return 0;
}
/* 留言：每一頁（站長版／一般版）快取 60 秒；有人留言、回覆、隱藏、刪除時換版本號，快取就自動作廢 */
var MSG_TTL = 60, MSG_CACHE_PAGES = 10;
function adminCodes_() {
  var hit = cget_('adm');
  if (hit) return hit;
  var out = [];
  rows_(players_()).forEach(function (r) { if (r[C.admin] === '是') out.push(String(r[C.code]).toUpperCase()); });
  cput_('adm', out, 600);
  return out;
}
/* v59 留言圖片：base64 切片存在「留言圖片」工作表（每片前面加 i，避免被當成公式）；讀圖走只讀的 a:'mimg' */
function msgImgSave_(mid, b64) {
  var sh = sheet_('留言圖片', MI_HEAD), out = [];
  for (var k = 0, n = 0; k < b64.length; k += MSG_IMG_CHUNK, n++) out.push([mid, n, 'i' + b64.slice(k, k + MSG_IMG_CHUNK)]);
  sh.getRange(sh.getLastRow() + 1, 1, out.length, 3).setValues(out);
}
/* v81 多張圖片、編輯、刪除 */
var IMG_MAX_N = 4;
var EL_HEAD = ['時間', '種類', '編號', '暱稱', '登島碼', '改前內容', '改前圖片', '改後內容', '改後圖片'];   // 「編輯紀錄」只有站長看得到
function imgsIn_(q, max) {   // q.imgs（陣列）或舊的 q.img；格式不對或超過張數回 null
  var a = Array.isArray(q.imgs) ? q.imgs : (q.img ? [q.img] : []);
  a = a.map(function (x) { return String(x || ''); }).filter(Boolean);
  if (a.length > max) return null;
  for (var i = 0; i < a.length; i++) if (a[i].length > MSG_IMG_MAX || !/^[A-Za-z0-9+\/]+=*$/.test(a[i])) return null;
  return a;
}
function imgsSave_(pre, arr) {
  var t = Date.now().toString(36).toUpperCase();
  return arr.map(function (b, i) { var id = pre + t + String.fromCharCode(65 + i) + Math.floor(Math.random() * 46656).toString(36).toUpperCase(); msgImgSave_(id, b); return id; });
}
function idList_(s) { return String(s || '').split(',').filter(function (x) { return /^[MW][0-9A-Z]{4,20}$/.test(x); }); }
function keepList_(keep, cur) { var k = idList_(Array.isArray(keep) ? keep.join(',') : keep); return k.filter(function (x, i) { return cur.indexOf(x) >= 0 && k.indexOf(x) === i; }); }
function editLog_(kind, id, r, oldText, oldImgs, newText, newImgs) {
  sheet_('編輯紀錄', EL_HEAD).appendRow([new Date(), kind, String(id), r[C.nick], r[C.code], oldText, (oldImgs || []).join(','), newText, (newImgs || []).join(',')]);
}
function mainImgs_(mv, sh) {   // 主留言的圖片：v81 起記在「圖片」欄；舊留言的圖用留言編號存
  var l = idList_(mv[10]);
  if (!l.length && msgImgRows_(sh || sheet_('留言圖片', MI_HEAD), String(mv[0])).length) l = [String(mv[0])];
  return l;
}
/* 找留言或回覆：id 是 M…（主留言）或 M…_毫秒（回覆）；已刪除的找不到 */
function msgFind_(id) {
  id = String(id || '');
  if (!/^M[0-9A-Z]{4,20}(_\d{9,15})?$/.test(id)) return null;
  var parts = id.split('_'), ms = sheet_('留言板', M_HEAD), mr = msgRow_(ms, parts[0]);
  if (!mr) return null;
  var mv = ms.getRange(mr, 1, 1, M_HEAD.length).getValues()[0];
  if (mv[9] === '刪除') return null;
  if (parts.length === 1) return { kind: 'm', sh: ms, row: mr, v: mv, w: String(mv[3]).toUpperCase(), text: plain_(mv[5]), imgs: mainImgs_(mv), parent: mv };
  var rs = sheet_('留言回覆', MR_HEAD), rn = rs.getLastRow() - 1;
  if (rn < 1) return null;
  var vals = rs.getRange(2, 1, rn, MR_HEAD.length).getValues();
  for (var x = 0; x < vals.length; x++) {
    var v = vals[x];
    if (String(v[0]) === parts[0] && String(new Date(v[1]).getTime()) === parts[1] && v[8] !== '刪除') return { kind: 'r', sh: rs, row: x + 2, v: v, w: String(v[3]).toUpperCase(), text: plain_(v[5]), imgs: idList_(v[6]), parent: mv };
  }
  return null;
}
/* 悄悄話編號：寄件海島編號_毫秒 */
function noteRow_(id) {
  var m = String(id || '').match(/^([0-9A-Z]{4,8})_(\d{9,15})$/);
  if (!m) return null;
  var sh = sheet_('悄悄話', N_HEAD), n = sh.getLastRow() - 1;
  if (n < 1) return null;
  var from = Math.max(0, n - 3000), vals = sh.getRange(2 + from, 1, n - from, N_HEAD.length).getValues();
  for (var x = vals.length - 1; x >= 0; x--) { var v = vals[x]; if (String(v[1]) === m[1] && String(new Date(v[0]).getTime()) === m[2]) return { sh: sh, row: 2 + from + x, v: v }; }
  return null;
}
function sysNote_(t) { return /^(🏗️ 恭喜船長！你的小島有 |🛡️ 你在「|🎁 送你|📮 回覆了你的留言：|🐲 想送你一隻神獸|🙏 收下了你送的神獸|↩️ 你送的神獸|↩️ 婉拒了你送的神獸)/.test(String(t || '')); }   // 系統代發的通知：不能編輯、不能收回
function msgImgRows_(sh, mid) {
  var n = sh.getLastRow() - 1, rows = [];
  if (n > 0) sh.getRange(2, 1, n, 2).getValues().forEach(function (v, x) { if (String(v[0]) === mid) rows.push({ row: x + 2, part: num_(v[1]) }); });
  return rows;
}
function msgImgMap_() {
  var sh = sheet_('留言圖片', MI_HEAD), n = sh.getLastRow() - 1, m = {};
  if (n > 0) sh.getRange(2, 1, n, 1).getValues().forEach(function (v) { if (v[0]) m[String(v[0])] = 1; });
  return m;
}
function msgImg_(q) {
  var mid = String(q.id || '');
  if (!/^M[0-9A-Z]{4,20}$/.test(mid)) return { ok: false, err: 'bad' };
  return imgB64_(mid);
}
function noteImg_(q) {
  var mid = String(q.id || '');
  if (!/^W[0-9A-Z]{4,20}$/.test(mid)) return { ok: false, err: 'bad' };
  var pr = rows_(players_()), pi = find_(pr, q.code);
  if (pi < 0) return { ok: false, err: 'nocode' };
  var fid = String(pr[pi][C.fid] || ''), sh = sheet_('悄悄話', N_HEAD), n = sh.getLastRow() - 1, ok = false;
  if (n > 0 && fid) {
    var from = Math.max(0, n - 3000), vals = sh.getRange(2 + from, 1, n - from, N_HEAD.length).getValues();
    for (var x = vals.length - 1; x >= 0; x--) if (idList_(vals[x][6]).indexOf(mid) >= 0) { ok = vals[x][8] !== '收回' && (String(vals[x][1]) === fid || String(vals[x][3]) === fid); break; }
  }
  if (!ok) return { ok: false, err: 'noimg' };
  return imgB64_(mid);
}
function imgB64_(mid) {
  var sh = sheet_('留言圖片', MI_HEAD), rows = msgImgRows_(sh, mid);
  if (!rows.length) return { ok: false, err: 'noimg' };
  rows.sort(function (a, b) { return a.part - b.part; });
  var first = rows[0].row, last = rows[rows.length - 1].row, vals = sh.getRange(first, 1, last - first + 1, 3).getValues(), b64 = '';
  rows.forEach(function (r) { b64 += String(vals[r.row - first][2]).slice(1); });
  return { ok: true, id: mid, b64: b64 };
}
function msgImgTrash_(mid) {
  var sh = sheet_('留言圖片', MI_HEAD);
  msgImgRows_(sh, mid).forEach(function (r) { sh.getRange(r.row, 1, 1, 3).setValues([['', '', '']]); });
}
function msgsBuild_(admin, prefix) {
  var rows = rows_(players_()), avOf = {};
  rows.forEach(function (r) { avOf[String(r[C.code]).toUpperCase()] = plain_(r[C.av]); });
  var sh = sheet_('留言板', M_HEAD), n = sh.getLastRow() - 1, list = [], pending = 0;
  if (n > 0) {
    var vals = sh.getRange(2, 1, n, M_HEAD.length).getValues();
    for (var x = vals.length - 1; x >= 0; x--) {
      var v = vals[x], st = String(v[9]);
      if (!v[0] || st === '刪除' || (st === '隱藏' && !admin)) continue;
      if (!v[6] && st !== '隱藏' && String(v[3]) !== 'SYSTEM') pending++;   // 官方自動喜報不算待回覆
      var who = String(v[3]).toUpperCase();
      list.push({ id: String(v[0]), t: fmt_(v[1]), nick: plain_(v[2]), av: avOf[who] || plain_(v[4]), text: plain_(v[5]),
        reply: plain_(v[6]), rt: fmt_(v[7]), re: fmt_(v[8]), hidden: st === '隱藏', w: who, imgs: idList_(v[10]), ed: String(v[3]) === 'SYSTEM' ? '' : fmt_(v[11]) });   // v86 官方公告（SYSTEM）不顯示「已編輯」
    }
  }
  var replySheet = sheet_('留言回覆', MR_HEAD), replyCount = replySheet.getLastRow() - 1, byParent = {};
  if (replyCount > 0) replySheet.getRange(2, 1, replyCount, MR_HEAD.length).getValues().forEach(function (v) {
    var id = String(v[0] || ''), who = String(v[3] || '').toUpperCase(); if (!id || v[8] === '刪除') return;
    (byParent[id] || (byParent[id] = [])).push({ id: id + '_' + new Date(v[1]).getTime(), t: fmt_(v[1]), nick: plain_(v[2]), av: avOf[who] || plain_(v[4]), text: plain_(v[5]), imgs: idList_(v[6]), ed: fmt_(v[7]), w: who });
  });
  var likes = likesMap_();
  var imgs = msgImgMap_();
  list.forEach(function (m) { m.replies = byParent[m.id] || []; if (!m.imgs.length && imgs[m.id]) m.imgs = [m.id]; m.lk = likes[m.id] || []; m.replies.forEach(function (rp) { rp.lk = likes[rp.id] || []; }); });
  var total = list.length, pages = Math.max(1, Math.ceil(total / MSG_PAGE)), all = {}, first = {};
  for (var p = 1; p <= Math.min(pages, MSG_CACHE_PAGES); p++) {
    first = { total: total, pending: admin ? pending : 0, pages: pages, list: list.slice((p - 1) * MSG_PAGE, p * MSG_PAGE) };
    all[prefix + p] = JSON.stringify(first);
  }
  try { CacheService.getScriptCache().putAll(all, MSG_TTL); } catch (e) {}
  return { total: total, pending: admin ? pending : 0, pages: pages, list: list };
}
function msgs_(q) {
  var code = String(q.code || '').toUpperCase();
  var admin = !!code && adminCodes_().indexOf(code) >= 0;
  var page = Math.max(1, num_(q.page) || 1);
  var prefix = 'msgs:' + ver_('msgs') + ':' + (admin ? 'a' : 'p') + ':';
  var pg = page <= MSG_CACHE_PAGES ? cget_(prefix + page) : null;
  if (!pg) {
    var all = msgsBuild_(admin, prefix);
    pg = { total: all.total, pending: all.pending, pages: all.pages, list: all.list.slice((page - 1) * MSG_PAGE, page * MSG_PAGE) };
  }
  return { ok: true, total: pg.total, pending: pg.pending, admin: admin, page: page, pages: pg.pages,
    list: pg.list.map(function (m) {
      return { id: m.id, t: m.t, nick: m.nick, av: m.av, text: m.text, reply: m.reply, rt: m.rt, re: m.re, hidden: m.hidden, mine: !!code && m.w === code, imgs: m.imgs && m.imgs.length ? m.imgs : undefined, ed: m.ed || undefined, lk: likePub_(m.lk, code),
        replies: (m.replies || []).map(function (rp) { return { id: rp.id, t: rp.t, nick: rp.nick, av: rp.av, text: rp.text, imgs: rp.imgs && rp.imgs.length ? rp.imgs : undefined, ed: rp.ed || undefined, mine: !!code && rp.w === code, lk: likePub_(rp.lk, code) }; }) };
    }) };
}

/* v76 按讚：整張「按讚」讀成 {目標: [{c 登島碼, n 暱稱}]}（只在後台與快取裡，不對外）；對外只給讚數、暱稱、自己有沒有按 */
function likesMap_() {
  var sh = sheet_('按讚', LK_HEAD), n = sh.getLastRow() - 1, m = {};
  if (n > 0) sh.getRange(2, 1, n, 3).getValues().forEach(function (v) { if (!v[0]) return; (m[String(v[0])] || (m[String(v[0])] = [])).push({ c: String(v[1]).toUpperCase(), n: plain_(v[2]) }); });
  return m;
}
function likePub_(lk, code) {
  lk = lk || []; if (!lk.length) return undefined;
  return { n: lk.length, who: lk.map(function (x) { return x.n; }), me: !!code && lk.some(function (x) { return x.c === code; }) };
}
/* 找按讚的目標：留言（沒被刪、沒被隱藏）或某則回覆；回傳 {id, w 作者登島碼} */
function likeTarget_(id) {
  if (!/^M[0-9A-Z]{4,20}(_\d{9,15})?$/.test(id)) return null;
  var parts = id.split('_'), ms = sheet_('留言板', M_HEAD), mr = msgRow_(ms, parts[0]);
  if (!mr) return null;
  var mv = ms.getRange(mr, 1, 1, M_HEAD.length).getValues()[0];
  if (mv[9] === '隱藏' || mv[9] === '刪除') return null;
  if (parts.length === 1) return { id: id, w: String(mv[3]).toUpperCase() };
  var rs = sheet_('留言回覆', MR_HEAD), rn = rs.getLastRow() - 1, found = null;
  if (rn > 0) rs.getRange(2, 1, rn, 4).getValues().forEach(function (v) { if (!found && String(v[0]) === parts[0] && String(new Date(v[1]).getTime()) === parts[1]) found = { id: id, w: String(v[3]).toUpperCase() }; });
  return found;
}

/* ---------- 站長帳號：在 Apps Script 編輯器執行一次 ---------- */
function setupOwner() {
  var sh = players_();
  var rows = rows_(sh);
  OWNER.forEach(function (o) {
    var i = -1;
    for (var k = 0; k < rows.length; k++) if (nickKey_(rows[k][C.nick]) === nickKey_(o.nick)) i = k;
    if (i < 0) {
      var row = newRow_(newCode_(rows), o.nick, o.admin, 0, newFid_(rows));
      row[C.ann] = '是';
      sh.appendRow(row);
      rows.push(row);
      Logger.log(o.nick + ' 的登島碼：' + row[C.code] + (o.admin ? '（管理員：不上排行榜、下載不扣金幣）' : ''));
    } else {
      if (rows[i][C.ann] !== '是') sh.getRange(i + 2, C.ann + 1).setValue('是'); // 兩個站長帳號都能發公告
      Logger.log(o.nick + ' 已經存在，登島碼：' + rows[i][C.code] + '（已有發公告權限）');
    }
  });
}
