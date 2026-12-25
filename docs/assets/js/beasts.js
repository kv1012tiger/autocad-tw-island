/* 五行神獸共用圖像。等級決定配件，異色與覺醒分開套用。 */
(function(){
'use strict';
let uid=0;
const colors={
 dragon:['#95efff','#32baff','#145aba','#d3f5ff','#29baff'],
 phoenix:['#ffa348','#ff6339','#c22223','#ffcf8d','#ff6719'],
 qilin:['#c2fa64','#50cf4c','#128039','#d9f994','#9ae546'],
 tiger:['#fff','#fffaf7','#cfbac0','#fff','#ffc136'],
 tortoise:['#ffc06c','#ad562d','#602917','#ffba68','#ff9d2f']
};
const E=(x,y,r,h,c)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+r+'" ry="'+h+'" fill="'+c+'"/>',
 P=(d,c,w)=>'<path d="'+d+'" '+(w?'fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"':'fill="'+c+'"')+'/>',
 G=(cl,s)=>'<g class="'+cl+'">'+s+'</g>',
 at=(x,y,s)=>'<g transform="translate('+x+' '+y+')">'+s+'</g>';
const star=(x,y)=>at(x,y,P('M0 -4 Q.5 -.5 3 0 Q.5 .5 0 4 Q-.5 .5 -3 0 Q-.5 -.5 0 -4','#fff9ae'));
function render(k,st,opt={},size=0,mini=false){
 if(!Object.prototype.hasOwnProperty.call(colors,k))return '';
 const id='beast'+(++uid)+'-',sh=!!opt.sh,aw=!!opt.aw,c=sh?['#ebcfff','#a591ff','#5938b9','#e2d5ff','#fb86ff']:colors[k];
 const [light,mid,dark,cream,halo]=c;
 let defs='';
 function grad(key,a,b,d){
   defs+='<radialGradient id="'+id+key+'" cx="35%" cy="18%" r="85%"><stop stop-color="'+a+'"/><stop offset=".55" stop-color="'+b+'"/><stop offset="1" stop-color="'+d+'"/></radialGradient>';
   return 'url(#'+id+key+')';
 }
 const main=grad('m',light,mid,dark),gold=grad('g','#fffcb6','#ffce31','#ed8508'),
 pale=grad('p','#fffdea',cream,sh?'#b093ef':mid),accent=grad('a',light,sh?'#a666ff':mid,dark),
 pink='#ff8ca6',ink='#281c2a',coal=sh?'#43216a':'#35303e',green='#73d455';
 const crown=st===3?G('bcrown',P('M-7 0 L-9 -9 -4 -5 0 -11 4 -5 9 -9 7 0 Q0 1 -7 0',gold)+[-9,0,9].map(x=>E(x,x?-9:-11,1.55,1.55,gold)).join('')):'';
 function eye(x,y){return at(x,y,G('beye',E(0,0,3.9,4.3,ink)+E(1.2,-1.6,1.42,1.42,'white')))}
 // 頭部位置為相對座標，正面與側面共用頭形、頭飾。
 function head(x,y,skin,back,top,beak,nose){
   const bird=k==='phoenix',tiger=k==='tiger',dragon=k==='dragon',turtle=k==='tortoise';
   function face(front){
     let o=eye(front?8:5,-2)+E(front?11:-4,4,3.35,3,pink);
     if(front)o+=eye(-8,-2)+E(-11,4,3.35,3,pink);
     const mx=front?0:13;
     if(bird)return o+at(mx,3,P('M-5 0 Q0 8 5 0','#a53712')+P(front?'M-6 0 Q0 -7 6 0 L0 3Z':'M-3 -1 Q2 -7 10 2 Q6 0 -3 2Z',gold));
     if(turtle)return o+at(front?0:9,5,P('M-3 0Q0 4 3 0','#673621',1.15));
     o+=at(mx,6,E(0,0,9.2,6.6,beak)+E(front?0:6,-2,2.35,1.95,nose)+P('M-2 1 Q0 4.5 2.5 1',ink,1));
     if(dragon)o+=at(mx,7,P(front?'M-3 0Q-20 0 -13 8 M3 0Q20 0 13 8':'M1 0Q14 2 9 8 M-1 0Q5 9 -2 10','#d4f6ff',1.2));
     if(tiger)o+=P('M-14 -3l4 1M-13 1l4 1',coal,1.6);
     return o;
   }
   const side=face(false),front=mini?'':G('bfront',face(true));
   return at(x,y,G('hd',G('bhead',back+E(0,0,17,15.7,skin)+top+G('bside',side)+front+at(0,-13,crown))));
 }
 function leg(x,y,cl,col,foot,len,w){
   return at(x,y,G('lg '+cl,P('M0 0 Q-1 '+(len*.5)+' 0 '+len,col,w)+E(.6,len,w*.61,w*.35,foot)));
 }
 function legs(back,front,y,len,w,hoof){
   return leg(back+7,y,'b',dark,hoof||dark,len-1,w)+leg(front+7,y,'a',dark,hoof||dark,len-1,w);
 }
 let body='',hd='',fx='';
 if(k==='qilin'||k==='tiger'){
   const tiger=k==='tiger',foot=tiger?main:'#60352a';
   let tail=tiger?P('M23 41 C-1 40 5 15 14 21',main,6)+P('M14 21l-1 -1M6 26l2 1M8 33l2 -1M15 39l1 -3',coal,3.3):
     P('M22 40 Q6 40 7 23',mid,4)+P('M7 27 Q-1 22 6 14 Q10 18 14 18 Q14 24 7 27',main)+E(7,22,3,3,pink)+E(7,22,1,1,'white');
   body=G('tl btail',tail)+legs(24,48,43,13,7,foot)+P('M15 43 C13 30 24 26 37 31 Q48 34 55 25 Q69 51 43 52 Q19 54 15 43',main)+P('M24 45 Q44 50 58 35 Q57 53 35 51 Q28 50 24 45',pale)+leg(24,42,'a',mid,foot,16,8)+leg(49,42,'b',mid,foot,16,8);
   if(tiger){
     body+=P('M24 31q3 3 3 8M32 31q3 4 3 9M40 33q3 4 3 7M17 39l5 3',coal,2.6);
     hd=head(59,22,main,[-12,11].map(x=>E(x,-11,6.4,6.4,main)+E(x,-11,3.8,3.8,pink)).join(''),P('M-6 -14l2 4 M0 -15v5 M6 -14l-2 4',coal,2.3),'#fff',pink);
   }else{
     body+=[[24,36],[31,34],[38,37],[28,41],[35,41]].map(([x,y])=>E(x,y,1.96,2,cream)).join('');
     hd=head(58,22,main,P('M-7 -10L-10 -22 M-9 -17L-14 -19 M6 -10L10 -22 M9 -17L14 -19','#935943',3)+E(-10,-22,4,2.6,main)+E(10,-22,4,2.6,main)+P('M-9 -6Q-21 -3 -22 -15 Q-12 -16 -9 -6',main)+P('M-13 -8Q-18 -8 -19 -13Z',cream),P('M0 -14Q-6 -14 -6 -20 Q0 -20 0 -14 Q0 -20 7 -20 Q6 -14 0 -14',green),pale,'#105521');
   }
   if(st>=2)body+=P('M46 34Q53 41 63 35',tiger?'#ffb515':pink,4)+E(55,38,3.7,3.7,gold);
 }else if(k==='phoenix'){
   const wing=P('M2 1 Q-2 14 -13 15 L-33 9 Q-21 8 -14 0 Q-3 -9 2 1',accent)+P('M-2 1 Q-8 3 -20 5 Q-16 9 -10 7 Q-12 10 -15 11 Q-5 12 -2 1',gold);
   body=G('bplumes',P('M45 41 C18 39 24 0 1 22 C20 14 10 46 45 45',sh?accent:'#ed3436')+P('M42 43 C22 54 15 19 1 41 Q9 37 20 47 T42 43',sh?main:'#ff9027')+P('M47 45 C29 63 16 40 6 57 Q13 52 31 56 Q42 57 47 45',sh?pale:gold))+
     G('bfeet',P('M44 46v12m-4 2q4 -4 8 0M53 46v12m-3 2q3 -4 7 0','#964216',2.5))+
     at(50,33,G('bwfar',wing))+E(46,38,17,16,main)+E(53,42,9,11,pale);
   hd=head(59,21,main,P('M-4 -9 C-9 -18 -21 -10 -21 -22 Q-19 -18 -10 -19 Q-18 -21 -14 -27 Q-13 -22 -4 -20 Q2 -19 2 -11',gold),'')+at(46,34,G('bwing',wing));
 }else if(k==='dragon'){
   body=G('btail',P('M19 45 C7 42 8 25 0 27 Q11 25 14 34 L12 23 Q23 30 19 45',main))+legs(23,44,44,11,4)+
     G('bwave',P('M16 42L17 30L24 36L29 31L34 40L40 35L43 40L45 27L51 31L53 20L60 30',cream)+P('M15 41 C30 29 33 61 49 40 Q55 31 51 21',main,15)+P('M14 44 C30 34 34 67 52 42 Q58 32 55 24',cream,4))+
     leg(23,42,'a',mid,mid,13,5)+leg(44,45,'b',mid,mid,12,5);
   hd=head(58,21,main,P('M-9 -9 Q-21 -7 -25 -16 Q-24 -9 -15 -5 L-26 -4 Q-22 4 -15 1 Q-25 6 -23 10 L-7 6',pale)+P('M-5 -9Q-5 -15 -14 -19 M6 -10Q7 -16 2 -20','#ffd44a',3.4),'',pale,'#275b9b');
 }else{
   const skin=sh?pale:grad('s','#fff0b7','#ffbd69','#c57232');
   body=P('M14 47Q5 47 3 40Q2 49 15 51',skin)+legs(16,44,46,11,9);
   hd=head(64,34,skin,'','');
   body+=leg(16,47,'a',skin,skin,12,10)+leg(44,47,'b',skin,skin,12,10);
   const ridge=P('M9 36L18 29L26 37L35 29L44 36L53 30',st===3?'#ffe56a':cream,3.7);
   body+=G('bshell',P('M5 45 Q8 14 31 14 Q54 14 58 45 Q31 57 5 45',main)+ridge+P('M5 45 Q30 56 58 45',dark,4)+P('M14 19L23 4L30 12L38 0L50 19Z','#607b9f')+P('M19 11L23 4L27 9L23 8Z M32 8L38 0L45 10L38 6L36 9Z','#ecfaff')+(st>=2?E(14,19,5,3,green)+E(47,18,6,4,green):''));
 }
 if(!mini&&st>=2){
   const marks={dragon:P('M0 -4 Q6 3 0 4 Q-6 3 0 -4','#5be3ff'),phoenix:P('M0 -5 Q7 4 0 4 Q-5 4 -2 -2 L0 0Z','#ff9832')+E(0,2,1.5,2,'#fff299'),qilin:E(0,0,3,3,pink)+E(0,0,1,1,'white'),tiger:P('M0 -4L3 0L0 4L-3 0Z',gold),tortoise:P('M-3 0L0 -3L4 0L1 3L-3 2Z','#c79974')};
   fx=[[7,12],[30,7],[78,48],[12,55]].map(([x,y],i)=>at(x,y,G('bfx',k==='qilin'&&i%2?E(0,0,3,3,i===1?'#ffff84':'#a1f99f'):marks[k]))).join('');
   if(st===3)fx+='<g class="awsp">'+star(79,9)+star(3,33)+'</g>';
   if(aw)fx+='<g class="awsp">'+star(19,4)+star(69,54)+star(81,37)+star(23,60)+'</g>';
 }
 const glow=aw?'#ffb20a':halo;
 const style=mini?'':(aw||sh||st===3?' style="filter:drop-shadow(0 0 '+(aw?5:3)+'px '+glow+')"':'');
 const box=mini?'-2 -7 90 73':'-2 -7 89 73';
 return '<svg xmlns="http://www.w3.org/2000/svg" class="guardian guard-'+k+'" viewBox="'+box+'" '+(size?'width="'+size+'" height="'+Math.round(size*64/84)+'" ':'')+'aria-hidden="true"'+style+'><defs>'+defs+'</defs>'+G('bob',body+hd)+fx+'</svg>';
}
const cache=new Map();
function icon(k,opt={}){
 if(!Object.prototype.hasOwnProperty.call(colors,k))return '🐲';
 const st=opt.aw||opt.lv>=5?3:opt.lv>=3?2:1;
 const key=[k,st,!!opt.sh,!!opt.aw].join('-');
 if(!cache.has(key)){
   const src=encodeURIComponent(render(k,st,opt,0,true)).replace(/'/g,'%27');
   cache.set(key,'<img draggable="false" alt="'+({dragon:'水靈龍',qilin:'木麒麟',tiger:'金白虎',phoenix:'火鳳凰',tortoise:'土靈龜'})[k]+'" style="display:inline-block;width:1.55em;height:1.25em;vertical-align:middle;pointer-events:none;'+(opt.aw?'filter:drop-shadow(0 0 2px #ffa300)':'')+'" src="data:image/svg+xml,'+src+'">');
 }
 return cache.get(key);
}
window.IslandBeasts={render,icon};
const style=document.createElement('style');
style.textContent=`
.guardian .bfront{opacity:0}
.guardian{overflow:visible}
.guardian .bside,.guardian .bfront{transform-box:fill-box;transform-origin:center}
.guardian .bwfar{opacity:.85}
.guardian :is(.beye,.bhead,.bwing,.bplumes,.btail,.bfeet,.bwfar,.bwave){transform-box:fill-box;transform-origin:center}
.guardian .bhead{transform-origin:50% 90%}
.guardian :is(.bwing,.bplumes,.btail,.bwfar){transform-origin:right center}
.guardian .bwfar{transform:scaleX(.38)}
.mi-pet .guardian .beye{animation:beastBlink 7s var(--peek,0s) infinite}
.mi-pet .guard-tiger .bhead{transform-origin:50% 82%}
.mi-pet.walk .guard-tiger .bhead{animation-duration:4.5s}
.mi-pet:nth-child(odd) .guardian{--peek:-3.4s}
.mi-pet:nth-child(3n) .guardian{--peek:-5.3s}
.mi-pet .guardian .bhead{animation:beastNod 7s var(--peek,0s) ease-in-out infinite}
.mi-pet .guardian .bfront{animation:beastLook 7s var(--peek,0s) infinite}
.mi-pet .guardian .bside{animation:beastProfile 7s var(--peek,0s) infinite}
.mi-pet:is(.turning,.psel) .guardian .bside{animation:none;opacity:0}
.mi-pet:is(.turning,.psel) .guardian .bfront{animation:none;opacity:1}
.mi-pet .guardian .btail{animation:beastTail 1.3s ease-in-out infinite alternate}
.mi-pet .guard-tiger .btail{animation-duration:.7s}
.mi-pet .guard-tortoise .bhead{animation:beastTuck 8s ease-in-out infinite}
.mi-pet[data-k=tortoise].walk .lg,.mi-pet[data-k=tortoise].walk .bob{animation-duration:.68s}
.mi-pet .guard-dragon .bwave{animation:beastWave .75s ease-in-out infinite alternate}
.mi-pet .guard-phoenix .bplumes{animation:beastTail .55s ease-in-out infinite alternate}
.mi-pet.fly .guard-phoenix .bwing{animation:beastWing .43s ease-in-out infinite}
.mi-pet.fly .guard-phoenix .bwfar{animation:beastFarWing .43s ease-in-out infinite}
.mi-pet.fly .guard-phoenix .bfeet{transform:translateY(-8px)}
.mi-pet .guardian .bfx{animation-delay:var(--peek,0s)}
.guardian .bfx{transform-box:fill-box;transform-origin:center}
.guardian .hd{transform-origin:50% 95%}
.mi-pet.aw .sv,.mi-pet.shn .sv,.twx-art.shn .twx-fl,.twx-art.aw .twx-fl{filter:none}
.perf-lite .mi-pet .guardian{filter:none!important}
.perf-lite .mi-pet .guardian :is(.beye,.bhead,.btail,.bplumes){animation:none}
@keyframes beastBlink{0%,43%,48%,85%,89%,100%{transform:scaleY(1)}45%,87%{transform:scaleY(.09)}}
@keyframes beastLook{0%,35%,59%,100%{opacity:0;transform:translateX(5px)}38%,56%{opacity:1;transform:translateX(0)}}
@keyframes beastProfile{0%,35%,59%,100%{opacity:1;transform:translateX(0)}38%,56%{opacity:0;transform:translateX(-6px)}}
@keyframes beastNod{0%,23%,62%,100%{transform:rotate(0)}30%{transform:rotate(-10deg)}42%{transform:rotate(7deg)}54%{transform:rotate(-5deg)}77%{transform:rotate(5deg)}}
@keyframes beastTuck{0%,62%,85%,100%{transform:none}72%,77%{transform:translate(-9px,4px) scale(.8)}}
@keyframes beastWing{0%,100%{transform:rotate(58deg) scaleX(1.35)}50%{transform:rotate(-41deg) scaleX(1.23)}}
@keyframes beastFarWing{0%,100%{transform:translate(6px,-12px) rotate(92deg) scaleX(1.18)}50%{transform:rotate(-54deg) scaleX(.8)}}
@keyframes beastWave{from{transform:rotate(-6deg) translateY(-1px)}to{transform:rotate(6deg) translateY(1px)}}
@keyframes beastTail{from{transform:rotate(-11deg)}to{transform:rotate(11deg)}}
@media(prefers-reduced-motion:reduce){.guardian *{animation:none!important}}
`;
document.head.appendChild(style);
})();
