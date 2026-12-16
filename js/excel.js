/* 엑셀 실습 — 계산기(XLCALC) + 실습 화면(PM_XL) 한 파일 (HAE · GitHub 파일 수 줄이려고 합침) */
/* 엑셀 실습용 작은 계산기 — HAE
   엑셀 수식을 읽고(토큰 → 구문 트리) 시트 위에서 계산해요. 실습(js/xlprac.js)이 이걸로 내가 쓴 수식과 정답 수식을 똑같이 계산해 비교해요.
   지원: 사칙·^·&·비교·% 연산, 셀/범위 참조($ 절대 참조), 이름 정의, 컴활 2급·1급 필기에 나오는 함수 100여 개.
   window.XLCALC = { sheet(cells,names), shift(formula,dr,dc), addr(), parseAddr(), show(v,fmt), same(a,b) } */
(function(){
'use strict';
const ERR=['#DIV/0!','#N/A','#VALUE!','#REF!','#NAME?','#NUM!','#NULL!'];
class XErr{constructor(e){this.err=e;} toString(){return this.err;}}
const isErr=v=>v instanceof XErr;
const E=e=>{throw new XErr(e);};

/* ---------- 주소 ---------- */
function colNum(s){let n=0;for(const ch of s.toUpperCase())n=n*26+ch.charCodeAt(0)-64;return n;}
function colName(n){let s='';while(n>0){const m=(n-1)%26;s=String.fromCharCode(65+m)+s;n=Math.floor((n-1)/26);}return s;}
function parseAddr(a){const m=/^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(String(a).trim());if(!m)return null;return {c:colNum(m[1]),r:+m[2]};}
function addr(r,c){return colName(c)+r;}
function parseRange(s){const p=String(s).split(':');const a=parseAddr(p[0]);const b=p[1]?parseAddr(p[1]):a;if(!a||!b)return null;
  return {r1:Math.min(a.r,b.r),c1:Math.min(a.c,b.c),r2:Math.max(a.r,b.r),c2:Math.max(a.c,b.c)};}

/* ---------- 날짜 일련번호 (1900 날짜 체계) ---------- */
const BASE=Date.UTC(1899,11,30);
const serial=(y,m,d)=>Math.round((Date.UTC(y,m-1,d)-BASE)/864e5);
const ymd=s=>{const t=new Date(BASE+Math.floor(s)*864e5);return {y:t.getUTCFullYear(),m:t.getUTCMonth()+1,d:t.getUTCDate(),w:t.getUTCDay()};};
function todaySerial(){const t=new Date();return serial(t.getFullYear(),t.getMonth()+1,t.getDate());}

/* ---------- 토큰 ---------- */
function norm(f){return String(f).replace(/[“”″]/g,'"').replace(/[‘’]/g,"'").replace(/＝/g,'=').replace(/[（]/g,'(').replace(/[）]/g,')').replace(/[，]/g,',').replace(/＊/g,'*').replace(/／/g,'/').replace(/＋/g,'+').replace(/－/g,'-').replace(/＞/g,'>').replace(/＜/g,'<').replace(/：/g,':').replace(/＄/g,'$').replace(/\u00a0/g,' ');}
function tokenize(src){
  const s=norm(src); const T=[]; let i=0;
  while(i<s.length){
    const ch=s[i];
    if(/\s/.test(ch)){i++;continue;}
    if(ch==='"'){let j=i+1,v='';for(;;){if(j>=s.length)throw new XErr('#VALUE!');if(s[j]==='"'){if(s[j+1]==='"'){v+='"';j+=2;continue;}break;}v+=s[j++];}T.push({t:'str',v});i=j+1;continue;}
    let m;
    const rest=s.slice(i);
    if((m=/^#(DIV\/0!|N\/A|VALUE!|REF!|NAME\?|NUM!|NULL!)/i.exec(rest))){T.push({t:'err',v:m[0].toUpperCase()});i+=m[0].length;continue;}
    if((m=/^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(rest))){T.push({t:'num',v:parseFloat(m[0])});i+=m[0].length;continue;}
    if((m=/^(_xlfn\.)?([A-Za-z][A-Za-z0-9_.]*)\s*\(/.exec(rest))){T.push({t:'fn',v:m[2].toUpperCase()});i+=m[0].length;continue;}
    if((m=/^(\$?)([A-Za-z]{1,3})(\$?)(\d+)(?![A-Za-z0-9_\u3131-\uD79D(])/.exec(rest))){T.push({t:'ref',ac:!!m[1],c:colNum(m[2]),ar:!!m[3],r:+m[4]});i+=m[0].length;continue;}
    if((m=/^(TRUE|FALSE)(?![A-Za-z0-9_\u3131-\uD79D])/i.exec(rest))){T.push({t:'bool',v:m[1].toUpperCase()==='TRUE'});i+=m[0].length;continue;}
    if((m=/^[A-Za-z_\u3131-\uD79D][A-Za-z0-9_.\u3131-\uD79D]*/.exec(rest))){T.push({t:'name',v:m[0]});i+=m[0].length;continue;}
    if((m=/^(<=|>=|<>)/.exec(rest))){T.push({t:'op',v:m[0]});i+=2;continue;}
    if('+-*/^&=<>(),:%'.includes(ch)){T.push({t:'op',v:ch});i++;continue;}
    throw new XErr('#NAME?');
  }
  return T;
}

/* ---------- 구문 트리 ---------- */
function parse(src){
  const T=tokenize(src); let p=0;
  const peek=()=>T[p], nx=()=>T[p++];
  const isOp=(v)=>T[p]&&T[p].t==='op'&&T[p].v===v;
  function expr(){return cmp();}
  function cmp(){let a=cat();while(T[p]&&T[p].t==='op'&&['=','<>','<','>','<=','>='].includes(T[p].v)){const o=nx().v;a={k:'bin',o,a,b:cat()};}return a;}
  function cat(){let a=add();while(isOp('&')){nx();a={k:'bin',o:'&',a,b:add()};}return a;}
  function add(){let a=mul();while(isOp('+')||isOp('-')){const o=nx().v;a={k:'bin',o,a,b:mul()};}return a;}
  function mul(){let a=pow();while(isOp('*')||isOp('/')){const o=nx().v;a={k:'bin',o,a,b:pow()};}return a;}
  function pow(){let a=un();while(isOp('^')){nx();a={k:'bin',o:'^',a,b:un()};}return a;}
  function un(){if(isOp('-')){nx();return {k:'neg',a:un()};}if(isOp('+')){nx();return un();}return post();}
  function post(){let a=prim();while(isOp('%')){nx();a={k:'pct',a};}return a;}
  function prim(){
    const t=nx(); if(!t) throw new XErr('#VALUE!');
    if(t.t==='num') return {k:'num',v:t.v};
    if(t.t==='str') return {k:'str',v:t.v};
    if(t.t==='bool') return {k:'bool',v:t.v};
    if(t.t==='err') return {k:'err',v:t.v};
    if(t.t==='ref'){ if(isOp(':')&&T[p+1]&&T[p+1].t==='ref'){nx();const b=nx();return {k:'rng',a:t,b};} return {k:'ref',r:t.r,c:t.c}; }
    if(t.t==='name') return {k:'name',v:t.v};
    if(t.t==='fn'){const args=[];if(isOp(')')){nx();return {k:'fn',n:t.v,args};}
      for(;;){ if(isOp(',')||isOp(')')) args.push({k:'miss'}); else args.push(expr()); if(isOp(',')){nx();continue;} if(isOp(')')){nx();break;} throw new XErr('#VALUE!'); }
      return {k:'fn',n:t.v,args};}
    if(t.t==='op'&&t.v==='('){const e=expr();if(!isOp(')'))throw new XErr('#VALUE!');nx();return e;}
    throw new XErr('#VALUE!');
  }
  const e=expr(); if(p<T.length) throw new XErr('#VALUE!'); return e;
}

/* ---------- 수식 옮기기 (채우기 핸들처럼 상대 참조만 바뀜) ---------- */
function shift(formula,dr,dc){
  const s=norm(formula); let out='', i=0;
  while(i<s.length){
    const ch=s[i];
    if(ch==='"'){let j=i+1;while(j<s.length){if(s[j]==='"'){if(s[j+1]==='"'){j+=2;continue;}break;}j++;}out+=s.slice(i,j+1);i=j+1;continue;}
    const rest=s.slice(i); const prev=out.slice(-1);
    let m=/^(_xlfn\.)?[A-Za-z][A-Za-z0-9_.]*\s*\(/.exec(rest);
    if(m&&!/[A-Za-z0-9_\u3131-\uD79D]/.test(prev)){out+=m[0];i+=m[0].length;continue;}
    m=/^(\$?)([A-Za-z]{1,3})(\$?)(\d+)(?![A-Za-z0-9_\u3131-\uD79D(])/.exec(rest);
    if(m&&!/[A-Za-z0-9_.\u3131-\uD79D]/.test(prev)){
      let c=colNum(m[2]), r=+m[4]; if(!m[1]) c+=dc; if(!m[3]) r+=dr;
      out+=(c<1||r<1)?'#REF!':(m[1]+colName(c)+m[3]+r); i+=m[0].length; continue;}
    m=/^[A-Za-z_\u3131-\uD79D][A-Za-z0-9_.\u3131-\uD79D]*/.exec(rest);
    if(m){out+=m[0];i+=m[0].length;continue;}
    out+=ch;i++;
  }
  return out;
}

/* ---------- 값 바꾸기 ---------- */
function gen(n){ if(!isFinite(n)) return '#NUM!'; if(Number.isInteger(n)) return String(n); return String(parseFloat(n.toPrecision(15))); }
function toNum(v){
  if(isErr(v)) throw v; if(v==null) return 0; if(typeof v==='number') return v; if(typeof v==='boolean') return v?1:0;
  const s=String(v).trim(); if(s==='') return 0;
  if(/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?%?$/.test(s.replace(/,/g,''))){const x=parseFloat(s.replace(/,/g,''));return /%$/.test(s)?x/100:x;}
  let m=/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/.exec(s); if(m) return serial(+m[1],+m[2],+m[3]);
  m=/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s); if(m) return ((+m[1])*3600+(+m[2])*60+(+(m[3]||0)))/86400;
  throw new XErr('#VALUE!');
}
function toStr(v){ if(isErr(v)) throw v; if(v==null) return ''; if(typeof v==='boolean') return v?'TRUE':'FALSE'; if(typeof v==='number') return gen(v); return String(v); }
function toBool(v){ if(isErr(v)) throw v; if(typeof v==='boolean') return v; if(v==null) return false; if(typeof v==='number') return v!==0;
  const s=String(v).toUpperCase(); if(s==='TRUE') return true; if(s==='FALSE') return false; throw new XErr('#VALUE!'); }

/* ---------- 조건 (COUNTIF·SUMIF·D함수·고급 필터 공용) ---------- */
function wild(p){return new RegExp('^'+String(p).replace(/[.+^${}()|[\]\\]/g,'\\$&').replace(/~\*/g,'\u0001').replace(/~\?/g,'\u0002').replace(/\*/g,'.*').replace(/\?/g,'.').replace(/\u0001/g,'\\*').replace(/\u0002/g,'\\?')+'$','i');}
function crit(c){
  if(typeof c==='number') return v=>typeof v==='number'&&v===c;
  if(typeof c==='boolean') return v=>v===c;
  if(c==null) return v=>v==null||v==='';
  const s=String(c); const m=/^(<=|>=|<>|=|<|>)?([\s\S]*)$/.exec(s); const op=m[1]||'', t=m[2];
  let num=null; if(t!==''){try{num=toNum(t);}catch(e){num=null;}}
  if(op===''||op==='='){
    if(t==='') return op==='='?(v=>v==null||v===''):(v=>v==null||v==='');
    if(num!=null&&/^[+-]?[\d.]/.test(t)) return v=>typeof v==='number'&&Math.abs(v-num)<1e-9;
    const rx=wild(t); return v=>v!=null&&typeof v!=='number'&&!isErr(v)&&rx.test(toStr(v));
  }
  if(op==='<>'){
    if(t==='') return v=>!(v==null||v==='');
    if(num!=null&&/^[+-]?[\d.]/.test(t)) return v=>!(typeof v==='number'&&Math.abs(v-num)<1e-9);
    const rx=wild(t); return v=>!(v!=null&&typeof v!=='number'&&rx.test(toStr(v)));
  }
  if(num!=null&&/^[+-]?[\d.]/.test(t)){
    return v=>{ if(typeof v!=='number') return false; return op==='<'?v<num:op==='>'?v>num:op==='<='?v<=num:v>=num; };
  }
  const T=t.toLowerCase();
  return v=>{ if(v==null||typeof v==='number'||isErr(v)) return false; const x=toStr(v).toLowerCase(); return op==='<'?x<T:op==='>'?x>T:op==='<='?x<=T:x>=T; };
}

/* ---------- 반올림 (엑셀처럼 0에서 먼 쪽으로) ---------- */
const P15=x=>Number(x.toPrecision(15));
function rnd(x,d,mode){ const p=Math.pow(10,d); const a=P15(Math.abs(x)*p); const r=mode==='up'?Math.ceil(a):mode==='down'?Math.floor(a):Math.round(a); return Math.sign(x)*P15(r/p); }

/* ---------- 시트 ---------- */
function sheet(cells,names){
  const raw={}; Object.keys(cells||{}).forEach(k=>{const a=parseAddr(k); if(a) raw[addr(a.r,a.c)]=cells[k];});
  const NM={}; Object.keys(names||{}).forEach(k=>NM[k.toUpperCase()]=parseRange(names[k]));
  const memo={}, busy={};
  const S={raw,names:NM};
  S.set=(a,v)=>{raw[a]=v; for(const k in memo) delete memo[k];};
  S.get=(r,c)=>{ const a=addr(r,c); if(a in memo) return memo[a]; const v=raw[a];
    if(typeof v==='string'&&v[0]==='='){ if(busy[a]) return new XErr('#NUM!'); busy[a]=1; let out; try{ out=S.calc(v,r,c); }finally{ busy[a]=0; } memo[a]=out; return out; }
    memo[a]=(v===undefined||v==='')?null:v; return memo[a]; };
  S.calc=(f)=>{ try{ const t=parse(String(f).trim().replace(/^\{/,'').replace(/\}$/,'').replace(/^=/,'')); let v=ev(t); if(v&&v.rng) v=single(v); if(isA(v)) v=v.v.length?v.v[0]:null; return v===undefined?null:v; }catch(e){ if(isErr(e)) return e; return new XErr('#VALUE!'); } }; // 배열 결과는 첫 값 (배열 수식 {=…}도 받아요)
  S.calcRaw=(f)=>{ const t=parse(String(f).replace(/^=/,'')); return ev(t); }; // 범위 그대로 (고급 필터 조건 등)
  function single(R){ if(R.r1===R.r2&&R.c1===R.c2){ const v=S.get(R.r1,R.c1); return v==null?0:v; } return new XErr('#VALUE!'); }
  function cellsOf(R){const out=[];for(let r=R.r1;r<=R.r2;r++)for(let c=R.c1;c<=R.c2;c++)out.push(S.get(r,c));return out;}
  S.cellsOf=cellsOf;
  function rows(R){const out=[];for(let r=R.r1;r<=R.r2;r++){const row=[];for(let c=R.c1;c<=R.c2;c++)row.push(S.get(r,c));out.push(row);}return out;}
  const isR=v=>v&&v.rng;
  /* 배열(1급 배열 수식): 범위끼리 계산하면 칸마다 계산한 배열이 돼요 */
  const isA=v=>v&&v.arr;
  const multi=v=>(isR(v)&&!(v.r1===v.r2&&v.c1===v.c2))||isA(v);
  function toA(v){ if(isA(v)) return v; if(isR(v)){ const out=[]; for(let r=v.r1;r<=v.r2;r++)for(let c=v.c1;c<=v.c2;c++){ const x=S.get(r,c); out.push(x); } return {arr:1,rows:v.r2-v.r1+1,cols:v.c2-v.c1+1,v:out}; } return {arr:1,rows:1,cols:1,v:[v]}; }
  function amap(a,b,fn){ const A1=toA(a),B1=toA(b); const R=Math.max(A1.rows,B1.rows), Cc=Math.max(A1.cols,B1.cols);
    const at=(X,r,c)=>X.v[(X.rows===1?0:r)*X.cols+(X.cols===1?0:c)];
    const out=[]; for(let r=0;r<R;r++)for(let c=0;c<Cc;c++){ const x=at(A1,r,c), y=at(B1,r,c); let o; try{ if(isErr(x)) throw x; if(isErr(y)) throw y; o=fn(x,y); }catch(e){ if(isErr(e)) o=e; else throw e; } out.push(o); }
    return {arr:1,rows:R,cols:Cc,v:out}; }
  const mkR=(a,b)=>({rng:1,r1:Math.min(a.r,b.r),c1:Math.min(a.c,b.c),r2:Math.max(a.r,b.r),c2:Math.max(a.c,b.c)});
  function scal(v){ if(isR(v)) v=single(v); if(isA(v)) v=v.v[0]; if(isErr(v)) throw v; return v; }
  function ev(n){
    switch(n.k){
      case 'num': return n.v; case 'str': return n.v; case 'bool': return n.v; case 'err': return new XErr(n.v); case 'miss': return undefined;
      case 'ref': return S.get(n.r,n.c);
      case 'rng': return mkR(n.a,n.b);
      case 'name': { const R=NM[n.v.toUpperCase()]; if(!R) throw new XErr('#NAME?'); return Object.assign({rng:1},R); }
      case 'neg': { const a=ev(n.a); if(multi(a)) return amap(a,0,x=>-toNum(x)); return -toNum(scal(a)); }
      case 'pct': { const a=ev(n.a); if(multi(a)) return amap(a,0,x=>toNum(x)/100); return toNum(scal(a))/100; }
      case 'bin': { const a=ev(n.a), b=ev(n.b); if(multi(a)||multi(b)) return amap(a,b,(x,y)=>bin(n.o,x==null&&n.o!=='&'?(typeof y==='string'?'':0):x,y==null&&n.o!=='&'?(typeof x==='string'?'':0):y)); return bin(n.o,scal(a),scal(b)); }
      case 'fn': return call(n.n,n.args);
    }
    throw new XErr('#VALUE!');
  }
  function cmpv(a,b){
    const ty=v=>v==null?0:typeof v==='number'?1:typeof v==='string'?2:3;
    if(a==null) a=typeof b==='string'?'':typeof b==='boolean'?false:0;
    if(b==null) b=typeof a==='string'?'':typeof a==='boolean'?false:0;
    const ta=ty(a), tb=ty(b); if(ta!==tb) return ta-tb;
    if(ta===2){const x=a.toLowerCase(),y=b.toLowerCase();return x<y?-1:x>y?1:0;}
    if(ta===3) return (a?1:0)-(b?1:0);
    return Math.abs(a-b)<1e-12?0:a-b;
  }
  function bin(o,a,b){
    if(o==='&') return toStr(a)+toStr(b);
    if(['=','<>','<','>','<=','>='].includes(o)){const c=cmpv(a,b);return o==='='?c===0:o==='<>'?c!==0:o==='<'?c<0:o==='>'?c>0:o==='<='?c<=0:c>=0;}
    const x=toNum(a), y=toNum(b);
    if(o==='+') return P15(x+y); if(o==='-') return P15(x-y); if(o==='*') return P15(x*y);
    if(o==='/'){ if(y===0) throw new XErr('#DIV/0!'); return x/y; }
    if(o==='^'){ const r=Math.pow(x,y); if(!isFinite(r)||isNaN(r)) throw new XErr('#NUM!'); return r; }
    throw new XErr('#VALUE!');
  }
  /* 인수 펼치기: 범위 안의 글자·논리값은 숫자 함수에서 빼고, 직접 쓴 값은 숫자로 바꿔요 (엑셀과 같음) */
  function nums(vals,opt){ const out=[]; vals.forEach(v=>{ if(isA(v)){ v.v.forEach(x=>{ if(isErr(x)) throw x; if(typeof x==='number') out.push(x); }); return; } if(isR(v)){ cellsOf(v).forEach(x=>{ if(isErr(x)) throw x; if(typeof x==='number') out.push(x); else if(opt&&opt.a&&x!=null) out.push(typeof x==='boolean'?(x?1:0):0); }); } else if(v!==undefined){ out.push(toNum(v)); } }); return out; }
  function flat(vals){ const out=[]; vals.forEach(v=>{ if(isA(v)) v.v.forEach(x=>out.push(x)); else if(isR(v)) cellsOf(v).forEach(x=>out.push(x)); else out.push(v); }); return out; }
  const A=(args)=>args.map(ev);
  const need=(args,a,b)=>{ if(args.length<a||(b!=null&&args.length>b)) throw new XErr('#VALUE!'); };
  const rangeArg=v=>{ if(!isR(v)) throw new XErr('#VALUE!'); return v; };
  function lookupList(R){ if(isA(R)) return (R.rows===1||R.cols===1)?R.v:null; return R.r1===R.r2?cellsOf(R):R.c1===R.c2?cellsOf(R):null; }
  function approxIdx(list,v,desc){ let best=-1; for(let i=0;i<list.length;i++){ const x=list[i]; if(x==null||isErr(x)) continue; if(typeof x!==typeof v&&!(typeof v==='number'&&typeof x==='number')) continue; const c=cmpv(x,v); if(desc){ if(c>=0) best=i; else break; } else { if(c<=0) best=i; else break; } } return best; }
  function exactIdx(list,v){ const rx=typeof v==='string'&&/[*?]/.test(v)?wild(v):null; for(let i=0;i<list.length;i++){ const x=list[i]; if(rx){ if(typeof x==='string'&&rx.test(x)) return i; } else if(x!=null&&!isErr(x)&&cmpv(x,v)===0&&typeof x===typeof v) return i; } return -1; }
  function dbRows(dbR,critR){
    const head=rows({r1:dbR.r1,c1:dbR.c1,r2:dbR.r1,c2:dbR.c2})[0].map(h=>toStr(h).trim());
    const crows=critR?rows(critR):null; const chead=crows?crows[0].map(h=>h==null?'':toStr(h).trim()):[];
    const out=[];
    for(let r=dbR.r1+1;r<=dbR.r2;r++){
      let ok=!crows;
      if(crows) for(let k=1;k<crows.length&&!ok;k++){
        let all=true, any=false;
        for(let j=0;j<chead.length;j++){
          const cv=S.raw[addr(critR.r1+k,critR.c1+j)]; if(cv===undefined||cv==='') continue; any=true;
          const hi=head.findIndex(h=>h===chead[j]);
          if(typeof cv==='string'&&cv[0]==='='&&hi<0){ // 수식 조건: 조건 칸의 수식을 행마다 옮겨서 계산
            const f=shift(cv,r-(dbR.r1+1),0); const v=S.calc(f); if(!(v===true)) {all=false;break;} continue; }
          if(hi<0){all=false;break;}
          const val=S.get(r,dbR.c1+hi); const want=(typeof cv==='string'&&cv[0]==='=')?S.get(critR.r1+k,critR.c1+j):cv;
          if(!crit(want)(val)){all=false;break;}
        }
        if(any&&all) ok=true;
      }
      if(ok) out.push(r);
    }
    return {head,rows:out};
  }
  S.filterRows=(dbRange,critRange)=>dbRows(parseRange(dbRange),parseRange(critRange)).rows;
  function dField(dbR,f){ const head=rows({r1:dbR.r1,c1:dbR.c1,r2:dbR.r1,c2:dbR.c2})[0].map(h=>toStr(h).trim());
    if(typeof f==='number'){ if(f<1||f>head.length) throw new XErr('#VALUE!'); return f-1; }
    const i=head.findIndex(h=>h===toStr(f).trim()); if(i<0) throw new XErr('#VALUE!'); return i; }
  function dvals(args){ need(args,3,3); const v=A(args); const dbR=rangeArg(v[0]); const fi=dField(dbR,scal(v[1])); const critR=rangeArg(v[2]); const rs=dbRows(dbR,critR).rows; return rs.map(r=>S.get(r,dbR.c1+fi)); }
  function ifsPairs(v){ const out=[]; for(let i=0;i<v.length;i+=2){ out.push([v[i],v[i+1]]); } return out; }
  function wd(s,t){ const w=ymd(s).w; t=t||1; if(t===1) return w+1; if(t===2) return w===0?7:w; if(t===3) return w===0?6:w-1; throw new XErr('#NUM!'); }
  function addMonths(s,n,eom){ const d=ymd(s); let m=d.m-1+n; const y=d.y+Math.floor(m/12); m=((m%12)+12)%12; const last=new Date(Date.UTC(y,m+1,0)).getUTCDate(); return serial(y,m+1,eom?last:Math.min(d.d,last)); }
  function stats(x){ if(!x.length) throw new XErr('#DIV/0!'); return x.reduce((a,b)=>a+b,0)/x.length; }
  function vars(x){ if(x.length<2) throw new XErr('#DIV/0!'); const m=stats(x); return x.reduce((a,b)=>a+(b-m)*(b-m),0)/(x.length-1); }
  function varp(x){ if(!x.length) throw new XErr('#DIV/0!'); const m=stats(x); return x.reduce((a,b)=>a+(b-m)*(b-m),0)/x.length; }
  const F={
    SUM:a=>nums(A(a)).reduce((x,y)=>P15(x+y),0),
    AVERAGE:a=>stats(nums(A(a))), AVERAGEA:a=>stats(nums(A(a),{a:1})),
    MAX:a=>{const x=nums(A(a));return x.length?Math.max(...x):0;}, MIN:a=>{const x=nums(A(a));return x.length?Math.min(...x):0;},
    MAXA:a=>{const x=nums(A(a),{a:1});return x.length?Math.max(...x):0;}, MINA:a=>{const x=nums(A(a),{a:1});return x.length?Math.min(...x):0;},
    COUNT:a=>flat(A(a)).filter(x=>typeof x==='number').length,
    COUNTA:a=>flat(A(a)).filter(x=>x!=null&&x!=='').length,
    COUNTBLANK:a=>flat(A(a)).filter(x=>x==null||x==='').length,
    COUNTIF:a=>{need(a,2,2);const v=A(a);const f=crit(scal(v[1]));return cellsOf(rangeArg(v[0])).filter(f).length;},
    COUNTIFS:a=>{const v=A(a);if(v.length%2)throw new XErr('#VALUE!');const ps=ifsPairs(v);const L=cellsOf(rangeArg(ps[0][0])).length;let n=0;for(let i=0;i<L;i++){if(ps.every(([r,c])=>crit(scal(c))(cellsOf(rangeArg(r))[i])))n++;}return n;},
    SUMIF:a=>{need(a,2,3);const v=A(a);const R=rangeArg(v[0]);const f=crit(scal(v[1]));const SR=v[2]&&isR(v[2])?Object.assign({},v[2],{r2:v[2].r1+(R.r2-R.r1),c2:v[2].c1+(R.c2-R.c1)}):R;const cs=cellsOf(R),ss=cellsOf(SR);let t=0;cs.forEach((x,i)=>{if(f(x)&&typeof ss[i]==='number')t=P15(t+ss[i]);});return t;},
    SUMIFS:a=>{const v=A(a);if(v.length<3||v.length%2===0)throw new XErr('#VALUE!');const ss=cellsOf(rangeArg(v[0]));const ps=ifsPairs(v.slice(1));let t=0;ss.forEach((x,i)=>{if(ps.every(([r,c])=>crit(scal(c))(cellsOf(rangeArg(r))[i]))&&typeof x==='number')t=P15(t+x);});return t;},
    AVERAGEIF:a=>{need(a,2,3);const v=A(a);const R=rangeArg(v[0]);const f=crit(scal(v[1]));const SR=v[2]&&isR(v[2])?Object.assign({},v[2],{r2:v[2].r1+(R.r2-R.r1),c2:v[2].c1+(R.c2-R.c1)}):R;const cs=cellsOf(R),ss=cellsOf(SR);const x=[];cs.forEach((c,i)=>{if(f(c)&&typeof ss[i]==='number')x.push(ss[i]);});return stats(x);},
    AVERAGEIFS:a=>{const v=A(a);const ss=cellsOf(rangeArg(v[0]));const ps=ifsPairs(v.slice(1));const x=[];ss.forEach((c,i)=>{if(ps.every(([r,cc])=>crit(scal(cc))(cellsOf(rangeArg(r))[i]))&&typeof c==='number')x.push(c);});return stats(x);},
    RANK:a=>F['RANK.EQ'](a),
    'RANK.EQ':a=>{need(a,2,3);const v=A(a);const n=toNum(scal(v[0]));const x=nums([rangeArg(v[1])]);const asc=v[2]!==undefined&&toNum(scal(v[2]))!==0;if(!x.some(y=>Math.abs(y-n)<1e-12))throw new XErr('#N/A');return 1+x.filter(y=>asc?y<n:y>n).length;},
    LARGE:a=>{const v=A(a);const x=nums([v[0]]).sort((p,q)=>q-p);const k=toNum(scal(v[1]));if(k<1||k>x.length)throw new XErr('#NUM!');return x[Math.ceil(k)-1];},
    SMALL:a=>{const v=A(a);const x=nums([v[0]]).sort((p,q)=>p-q);const k=toNum(scal(v[1]));if(k<1||k>x.length)throw new XErr('#NUM!');return x[Math.ceil(k)-1];},
    MEDIAN:a=>{const x=nums(A(a)).sort((p,q)=>p-q);if(!x.length)throw new XErr('#NUM!');const m=x.length>>1;return x.length%2?x[m]:(x[m-1]+x[m])/2;},
    MODE:a=>F['MODE.SNGL'](a),
    'MODE.SNGL':a=>{const x=nums(A(a));const cnt=new Map();let best=null,bn=1;x.forEach(y=>{const n=(cnt.get(y)||0)+1;cnt.set(y,n);});x.forEach(y=>{const n=cnt.get(y);if(n>bn){bn=n;best=y;}});if(best==null)throw new XErr('#N/A');return best;},
    'VAR.S':a=>vars(nums(A(a))), VAR:a=>vars(nums(A(a))), 'VAR.P':a=>varp(nums(A(a))), VARP:a=>varp(nums(A(a))),
    'STDEV.S':a=>Math.sqrt(vars(nums(A(a)))), STDEV:a=>Math.sqrt(vars(nums(A(a)))), 'STDEV.P':a=>Math.sqrt(varp(nums(A(a)))), STDEVP:a=>Math.sqrt(varp(nums(A(a)))),
    ROUND:a=>{need(a,2,2);const v=A(a).map(scal);return rnd(toNum(v[0]),toNum(v[1]));},
    ROUNDUP:a=>{need(a,2,2);const v=A(a).map(scal);return rnd(toNum(v[0]),toNum(v[1]),'up');},
    ROUNDDOWN:a=>{need(a,2,2);const v=A(a).map(scal);return rnd(toNum(v[0]),toNum(v[1]),'down');},
    TRUNC:a=>{const v=A(a).map(scal);return rnd(toNum(v[0]),v[1]===undefined?0:toNum(v[1]),'down');},
    INT:a=>Math.floor(toNum(scal(ev(a[0])))), ABS:a=>Math.abs(toNum(scal(ev(a[0])))),
    MOD:a=>{const v=A(a).map(scal);const n=toNum(v[0]),d=toNum(v[1]);if(d===0)throw new XErr('#DIV/0!');return P15(n-d*Math.floor(n/d));},
    POWER:a=>{const v=A(a).map(scal);return Math.pow(toNum(v[0]),toNum(v[1]));}, SQRT:a=>{const x=toNum(scal(ev(a[0])));if(x<0)throw new XErr('#NUM!');return Math.sqrt(x);},
    PI:()=>Math.PI, PRODUCT:a=>nums(A(a)).reduce((x,y)=>x*y,1),
    SUMPRODUCT:a=>{const v=A(a);const cols=v.map(x=>isA(x)?x.v:cellsOf(rangeArg(x)));const L=cols[0].length;if(cols.some(c=>c.length!==L))throw new XErr('#VALUE!');let t=0;for(let i=0;i<L;i++){t+=cols.reduce((p,c)=>p*(typeof c[i]==='number'?c[i]:0),1);}return P15(t);},
    SUBTOTAL:a=>{const k=toNum(scal(ev(a[0])))%100;const rest=a.slice(1);const m={1:'AVERAGE',2:'COUNT',3:'COUNTA',4:'MAX',5:'MIN',6:'PRODUCT',7:'STDEV.S',8:'STDEV.P',9:'SUM',10:'VAR.S',11:'VAR.P'}[k];if(!m)throw new XErr('#VALUE!');
      // 범위 안의 다른 SUBTOTAL 결과는 빼요
      const v=A(rest); const vals=[]; v.forEach(R=>{ if(!isR(R)){vals.push(R);return;} for(let r=R.r1;r<=R.r2;r++)for(let c=R.c1;c<=R.c2;c++){ const raw=S.raw[addr(r,c)]; if(typeof raw==='string'&&/^=\s*SUBTOTAL\s*\(/i.test(raw)) continue; vals.push({v:S.get(r,c)}); } });
      const xs=vals.map(o=>o&&o.v!==undefined?o.v:o);
      if(m==='COUNT') return xs.filter(x=>typeof x==='number').length; if(m==='COUNTA') return xs.filter(x=>x!=null&&x!=='').length;
      const n=xs.filter(x=>typeof x==='number'); if(m==='SUM') return n.reduce((p,q)=>P15(p+q),0); if(m==='AVERAGE') return stats(n); if(m==='MAX') return n.length?Math.max(...n):0; if(m==='MIN') return n.length?Math.min(...n):0; if(m==='PRODUCT') return n.reduce((p,q)=>p*q,1);
      if(m==='STDEV.S') return Math.sqrt(vars(n)); if(m==='STDEV.P') return Math.sqrt(varp(n)); if(m==='VAR.S') return vars(n); return varp(n);},
    DATE:a=>{const v=A(a).map(x=>toNum(scal(x)));return serial(Math.trunc(v[0]),Math.trunc(v[1]),Math.trunc(v[2]));},
    YEAR:a=>ymd(toNum(scal(ev(a[0])))).y, MONTH:a=>ymd(toNum(scal(ev(a[0])))).m, DAY:a=>ymd(toNum(scal(ev(a[0])))).d,
    TIME:a=>{const v=A(a).map(x=>toNum(scal(x)));const s=v[0]*3600+v[1]*60+v[2];return ((s%86400)+86400)%86400/86400;},
    HOUR:a=>Math.floor(Math.round((toNum(scal(ev(a[0])))%1)*86400)/3600)%24,
    MINUTE:a=>Math.floor(Math.round((toNum(scal(ev(a[0])))%1)*86400)/60)%60,
    SECOND:a=>Math.round((toNum(scal(ev(a[0])))%1)*86400)%60,
    TODAY:()=>todaySerial(), NOW:()=>{const t=new Date();return todaySerial()+(t.getHours()*3600+t.getMinutes()*60+t.getSeconds())/86400;},
    WEEKDAY:a=>{const v=A(a).map(scal);return wd(toNum(v[0]),v[1]===undefined?1:toNum(v[1]));},
    EDATE:a=>{const v=A(a).map(scal);return addMonths(toNum(v[0]),Math.trunc(toNum(v[1])));},
    EOMONTH:a=>{const v=A(a).map(scal);return addMonths(toNum(v[0]),Math.trunc(toNum(v[1])),true);},
    DAYS:a=>{const v=A(a).map(scal);return Math.floor(toNum(v[0]))-Math.floor(toNum(v[1]));},
    IF:a=>{need(a,1,3);const c0=ev(a[0]); if(multi(c0)){ const tv=a[1]&&a[1].k!=='miss'?ev(a[1]):true, fv=a[2]&&a[2].k!=='miss'?ev(a[2]):false; const C0=toA(c0), T0=toA(tv), F0=toA(fv); const pick=(X,i)=>X.v.length===1?X.v[0]:X.v[i]; return {arr:1,rows:C0.rows,cols:C0.cols,v:C0.v.map((x,i)=>{ try{ return toBool(x)?pick(T0,i):pick(F0,i);}catch(e){ return isErr(e)?e:new XErr('#VALUE!'); } })}; } const c=toBool(scal(c0));const b=c?a[1]:a[2];if(!b||b.k==='miss')return c?(b?0:true):(b?0:false);return ev(b);},
    IFS:a=>{for(let i=0;i<a.length;i+=2){if(toBool(scal(ev(a[i]))))return ev(a[i+1]);}throw new XErr('#N/A');},
    SWITCH:a=>{const x=scal(ev(a[0]));let i=1;for(;i+1<a.length;i+=2){if(cmpv(x,scal(ev(a[i])))===0)return ev(a[i+1]);}if(i<a.length)return ev(a[i]);throw new XErr('#N/A');},
    IFERROR:a=>{need(a,2,2);try{const v=ev(a[0]);const s=isR(v)?single(v):v;if(isErr(s))return ev(a[1]);return v;}catch(e){if(isErr(e))return ev(a[1]);throw e;}},
    AND:a=>flat(A(a)).filter(x=>x!=null&&x!=='').every(x=>toBool(x)), OR:a=>flat(A(a)).filter(x=>x!=null&&x!=='').some(x=>toBool(x)), NOT:a=>!toBool(scal(ev(a[0]))),
    TRUE:()=>true, FALSE:()=>false,
    LEFT:a=>{const v=A(a).map(scal);const s=toStr(v[0]);const n=v[1]===undefined?1:toNum(v[1]);if(n<0)throw new XErr('#VALUE!');return s.slice(0,n);},
    RIGHT:a=>{const v=A(a).map(scal);const s=toStr(v[0]);const n=v[1]===undefined?1:toNum(v[1]);if(n<0)throw new XErr('#VALUE!');return n?s.slice(-n):'';},
    MID:a=>{need(a,3,3);const v=A(a).map(scal);const s=toStr(v[0]);const st=toNum(v[1]),n=toNum(v[2]);if(st<1||n<0)throw new XErr('#VALUE!');return s.substr(st-1,n);},
    LEN:a=>toStr(scal(ev(a[0]))).length, UPPER:a=>toStr(scal(ev(a[0]))).toUpperCase(), LOWER:a=>toStr(scal(ev(a[0]))).toLowerCase(),
    PROPER:a=>toStr(scal(ev(a[0]))).toLowerCase().replace(/(^|[^A-Za-z])([a-z])/g,(m,p,c)=>p+c.toUpperCase()),
    TRIM:a=>toStr(scal(ev(a[0]))).replace(/ +/g,' ').trim(),
    FIND:a=>{const v=A(a).map(scal);const f=toStr(v[0]),s=toStr(v[1]);const st=v[2]===undefined?1:toNum(v[2]);const i=s.indexOf(f,st-1);if(i<0)throw new XErr('#VALUE!');return i+1;},
    SEARCH:a=>{const v=A(a).map(scal);const f=toStr(v[0]),s=toStr(v[1]);const st=v[2]===undefined?1:toNum(v[2]);const rx=new RegExp(String(f).replace(/[.+^${}()|[\]\\]/g,'\\$&').replace(/\*/g,'.*').replace(/\?/g,'.'),'i');const sub=s.slice(st-1);const m=rx.exec(sub);if(!m)throw new XErr('#VALUE!');return st+m.index;},
    REPLACE:a=>{const v=A(a).map(scal);const s=toStr(v[0]);const st=toNum(v[1]),n=toNum(v[2]);return s.slice(0,st-1)+toStr(v[3])+s.slice(st-1+n);},
    SUBSTITUTE:a=>{const v=A(a).map(scal);const s=toStr(v[0]),o=toStr(v[1]),nw=toStr(v[2]);if(!o)return s;if(v[3]===undefined)return s.split(o).join(nw);const k=toNum(v[3]);let i=-1;for(let j=0;j<k;j++){i=s.indexOf(o,i+1);if(i<0)return s;}return s.slice(0,i)+nw+s.slice(i+o.length);},
    CONCAT:a=>flat(A(a)).map(toStr).join(''), CONCATENATE:a=>A(a).map(x=>toStr(scal(x))).join(''),
    REPT:a=>{const v=A(a).map(scal);return toStr(v[0]).repeat(Math.max(0,Math.floor(toNum(v[1]))));},
    VALUE:a=>toNum(toStr(scal(ev(a[0])))),
    ISBLANK:a=>{const v=ev(a[0]);const x=isR(v)?S.get(v.r1,v.c1):v;return x==null;}, ISERROR:a=>{try{const v=ev(a[0]);const x=isR(v)?single(v):v;return isErr(x);}catch(e){if(isErr(e))return true;throw e;}},
    ISNUMBER:a=>{try{const v=ev(a[0]);const x=isR(v)?single(v):v;return typeof x==='number';}catch(e){return false;}}, ISTEXT:a=>{try{const v=ev(a[0]);const x=isR(v)?single(v):v;return typeof x==='string';}catch(e){return false;}},
    CHOOSE:a=>{const i=Math.trunc(toNum(scal(ev(a[0]))));if(i<1||i>=a.length)throw new XErr('#VALUE!');return ev(a[i]);},
    VLOOKUP:a=>{need(a,3,4);const v=A(a);const x=scal(v[0]);const R=rangeArg(v[1]);const col=toNum(scal(v[2]));const ap=v[3]===undefined||v[3]===null?true:toBool(scal(v[3]));if(col<1||col>R.c2-R.c1+1)throw new XErr('#REF!');
      const first=[];for(let r=R.r1;r<=R.r2;r++)first.push(S.get(r,R.c1));const i=ap?approxIdx(first,x):exactIdx(first,x);if(i<0)throw new XErr('#N/A');const out=S.get(R.r1+i,R.c1+col-1);return out==null?0:out;},
    HLOOKUP:a=>{need(a,3,4);const v=A(a);const x=scal(v[0]);const R=rangeArg(v[1]);const row=toNum(scal(v[2]));const ap=v[3]===undefined||v[3]===null?true:toBool(scal(v[3]));if(row<1||row>R.r2-R.r1+1)throw new XErr('#REF!');
      const first=[];for(let c=R.c1;c<=R.c2;c++)first.push(S.get(R.r1,c));const i=ap?approxIdx(first,x):exactIdx(first,x);if(i<0)throw new XErr('#N/A');const out=S.get(R.r1+row-1,R.c1+i);return out==null?0:out;},
    INDEX:a=>{const v=A(a);const R=rangeArg(v[0]);let r=v[1]===undefined?0:toNum(scal(v[1])),c=v[2]===undefined?0:toNum(scal(v[2]));
      if(v[2]===undefined){ if(R.r1===R.r2){c=r;r=1;} else c=1; } if(r<1||c<1||r>R.r2-R.r1+1||c>R.c2-R.c1+1)throw new XErr('#REF!');const out=S.get(R.r1+r-1,R.c1+c-1);return out==null?0:out;},
    MATCH:a=>{need(a,2,3);const v=A(a);const x=scal(v[0]);const list=lookupList(isA(v[1])?v[1]:rangeArg(v[1]));if(!list)throw new XErr('#N/A');const t=v[2]===undefined?1:toNum(scal(v[2]));const i=t===0?exactIdx(list,x):approxIdx(list,x,t<0);if(i<0)throw new XErr('#N/A');return i+1;},
    DSUM:a=>dvals(a).filter(x=>typeof x==='number').reduce((p,q)=>P15(p+q),0),
    DAVERAGE:a=>stats(dvals(a).filter(x=>typeof x==='number')),
    DCOUNT:a=>dvals(a).filter(x=>typeof x==='number').length,
    DCOUNTA:a=>dvals(a).filter(x=>x!=null&&x!=='').length,
    DMAX:a=>{const x=dvals(a).filter(y=>typeof y==='number');return x.length?Math.max(...x):0;},
    DMIN:a=>{const x=dvals(a).filter(y=>typeof y==='number');return x.length?Math.min(...x):0;},
    DPRODUCT:a=>dvals(a).filter(x=>typeof x==='number').reduce((p,q)=>p*q,1),
    PMT:a=>{const v=A(a).map(x=>toNum(scal(x===undefined?0:x)));const [r,n,pv,fv=0,t=0]=v;if(r===0)return -(pv+fv)/n;const q=Math.pow(1+r,n);return -(r*(pv*q+fv))/((1+r*t)*(q-1));},
    FV:a=>{const v=A(a).map(x=>toNum(scal(x===undefined?0:x)));const [r,n,pmt,pv=0,t=0]=v;if(r===0)return -(pv+pmt*n);const q=Math.pow(1+r,n);return -(pv*q+pmt*(1+r*t)*(q-1)/r);},
    PV:a=>{const v=A(a).map(x=>toNum(scal(x===undefined?0:x)));const [r,n,pmt,fv=0,t=0]=v;if(r===0)return -(fv+pmt*n);const q=Math.pow(1+r,n);return -(fv+pmt*(1+r*t)*(q-1)/r)/q;},
    NPV:a=>{const v=A(a);const r=toNum(scal(v[0]));const xs=nums(v.slice(1));return xs.reduce((s,x,i)=>s+x/Math.pow(1+r,i+1),0);},
    SLN:a=>{const v=A(a).map(x=>toNum(scal(x)));return (v[0]-v[1])/v[2];},
    SYD:a=>{const v=A(a).map(x=>toNum(scal(x)));const [c,s,l,p]=v;return (c-s)*(l-p+1)*2/(l*(l+1));},
    ISODD:a=>Math.trunc(toNum(scal(ev(a[0]))))%2!==0, ISEVEN:a=>Math.trunc(toNum(scal(ev(a[0]))))%2===0,
    'PERCENTILE.INC':a=>{const v=A(a);const x=nums([v[0]]).sort((p,q)=>p-q);const k=toNum(scal(v[1]));if(!x.length||k<0||k>1)throw new XErr('#NUM!');const h=(x.length-1)*k,lo=Math.floor(h);return x[lo]+(h-lo)*((x[lo+1]??x[lo])-x[lo]);},
    PERCENTILE:a=>F['PERCENTILE.INC'](a),
    'QUARTILE.INC':a=>{const v=A(a);const q=toNum(scal(v[1]));const x=nums([v[0]]).sort((p,r)=>p-r);if(q<0||q>4)throw new XErr('#NUM!');const h=(x.length-1)*q/4,lo=Math.floor(h);return x[lo]+(h-lo)*((x[lo+1]??x[lo])-x[lo]);},
    QUARTILE:a=>F['QUARTILE.INC'](a),
    TEXT:a=>{need(a,2,2);const v=A(a).map(scal);return textFmt(v[0],toStr(v[1]));},
    DGET:a=>{const x=dvals(a);if(!x.length)throw new XErr('#VALUE!');if(x.length>1)throw new XErr('#NUM!');return x[0];}
  };
  function textFmt(x,f){ // TEXT(값, 서식) — 자주 쓰는 서식만
    const W=['일','월','화','수','목','금','토'], E=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'], EL=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'], ML=['January','February','March','April','May','June','July','August','September','October','November','December'];
    if(/[ymdah]/i.test(f.replace(/"[^"]*"/g,''))&&!/^[#0,.]+$/.test(f)){ const n=toNum(x), d=ymd(n), sec=Math.round((n%1)*86400);
      return f.replace(/"([^"]*)"|yyyy|yy|mmmm|mmm|mm|m|dddd|ddd|dd|d|aaaa|aaa|hh|h|ss|s/gi,(t,q)=>{ if(q!==undefined) return q; const T=t.toLowerCase();
        return T==='yyyy'?String(d.y):T==='yy'?pad(d.y%100):T==='mmmm'?ML[d.m-1]:T==='mmm'?ML[d.m-1].slice(0,3):T==='mm'?pad(d.m):T==='m'?String(d.m):T==='dddd'?EL[d.w]:T==='ddd'?E[d.w]:T==='dd'?pad(d.d):T==='d'?String(d.d):T==='aaaa'?W[d.w]+'요일':T==='aaa'?W[d.w]:T==='hh'?pad(Math.floor(sec/3600)%24):T==='h'?String(Math.floor(sec/3600)%24):T==='ss'?pad(sec%60):String(sec%60); }); }
    let n=toNum(x); if(/%/.test(f.replace(/"[^"]*"/g,''))) n*=100; const m=/^([^#0,.]*)([#0,]*)(?:\.([0#]+))?([^#0,.]*)$/.exec(f); if(!m) return gen(n);
    const dec=(m[3]||'').length, comma=m[2].includes(','); let s=Math.abs(rnd(n,dec)).toFixed(dec); if(comma){ const p=s.split('.'); p[0]=p[0].replace(/\B(?=(\d{3})+(?!\d))/g,','); s=p.join('.'); }
    if(/^#+$/.test(m[2].replace(/,/g,''))&&Math.abs(n)<1&&!dec) s=s.replace(/^0/,'');
    return (n<0?'-':'')+m[1]+s+m[4]; }
  function pad(n){return String(n).padStart(2,'0');}
  function call(n,args){ const f=F[n]; if(!f) throw new XErr('#NAME?'); const v=f(args); return v===undefined?null:v; }
  S.fnNames=Object.keys(F);
  return S;
}

/* ---------- 보여 주기 ---------- */
function pad(n){return String(n).padStart(2,'0');}
function show(v,fmt){
  if(v==null) return ''; if(isErr(v)) return v.err; if(typeof v==='boolean') return v?'TRUE':'FALSE';
  if(typeof v==='number'){
    if(fmt==='date'){const d=ymd(v);return `${d.y}-${pad(d.m)}-${pad(d.d)}`;}
    if(fmt==='time'){const s=Math.round((v%1)*86400);return `${pad(Math.floor(s/3600)%24)}:${pad(Math.floor(s/60)%60)}:${pad(s%60)}`;}
    if(fmt==='pct') return gen(Math.round(v*10000)/100)+'%';
    if(fmt==='won') return Math.round(v).toLocaleString('ko-KR');
    if(Number.isInteger(v)) return String(v);
    const s=String(parseFloat(v.toPrecision(10))); return s.length>12?String(parseFloat(v.toFixed(6))):s;
  }
  return String(v);
}
function same(a,b){
  if(isErr(a)||isErr(b)) return isErr(a)&&isErr(b)&&a.err===b.err;
  if(a==null&&b==null) return true;
  if(typeof a==='number'&&typeof b==='number') return Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(a),Math.abs(b));
  if(typeof a==='string'&&typeof b==='string') return a===b;
  return a===b;
}
/* 내가 적은 '예상 결과'(글자)를 계산 결과와 비교 */
function sameText(input,v,fmt){
  const s=norm(String(input)).trim().replace(/^"|"$/g,'');
  if(isErr(v)) return s.toUpperCase()===v.err;
  if(typeof v==='boolean') return s.toUpperCase()===(v?'TRUE':'FALSE');
  if(typeof v==='number'){
    if(fmt==='date'||fmt==='time') return s===show(v,fmt);
    const x=parseFloat(s.replace(/,/g,'').replace(/%$/,'')); if(isNaN(x)) return false; const val=/%$/.test(s)?x/100:x; return Math.abs(val-v)<=1e-6*Math.max(1,Math.abs(v)) || s===show(v,fmt);
  }
  return s===String(v==null?'':v);
}

window.XLCALC={sheet,shift,parse,addr,parseAddr,parseRange,colName,colNum,show,same,sameText,serial,isErr,norm};
})();

/* 엑셀 실습 화면 — HAE
   window.XLPRAC(실습 문제)를 시트 모양으로 보여 주고, 내가 쓴 수식을 js/xlcalc.js로 계산해 정답 수식 결과와 칸마다 비교해요.
   PM_XL.mount(el, {tasks, prog, save}) — prog는 기록(store.xl)이라 문제풀기 기록과 같이 저장돼요. */
(function(){
'use strict';
const X=()=>window.XLCALC;
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const KIND={f:'수식 입력',p:'결과 맞히기',cf:'조건부 서식',af:'고급 필터',v:'값 계산'};

function baseCells(t){ const x=X(), o={};
  Object.entries(t.cells||{}).forEach(([k,v])=>{
    if(typeof v==='string'&&v.slice(0,2)==='@D'){const p=v.slice(2).split('-').map(Number);o[k]=x.serial(p[0],p[1],p[2]);}
    else if(typeof v==='string'&&v.slice(0,2)==='@T'){const p=v.slice(2).split(':').map(Number);o[k]=(p[0]*3600+p[1]*60+(p[2]||0))/86400;}
    else o[k]=v; });
  return o; }
function cellsIn(range){ const x=X(), R=x.parseRange(range), out=[]; for(let r=R.r1;r<=R.r2;r++)for(let c=R.c1;c<=R.c2;c++) out.push({r,c,a:x.addr(r,c),dr:r-R.r1,dc:c-R.c1}); return out; }
function fmtOf(t,a){ const f=t.fmt||{}; if(f[a]) return f[a]; const col=a.replace(/\d+/g,''); return f[col]||null; }
function fixF(s){ s=X().norm(String(s||'')).trim().replace(/^\{\s*/,'').replace(/\s*\}$/,'').trim(); if(!s) return ''; return s[0]==='='?s:'='+s; } // 배열 수식 {=…}도 받아요
function applyStep(sh,st,formula){ if(st.k!=='f') return; cellsIn(st.to).forEach(p=>sh.set(p.a,X().shift(formula||st.ans,p.dr,p.dc))); }
function sheetAt(t,upto,prog){ const sh=X().sheet(baseCells(t),t.names); const mine=(prog&&prog.f)||{};
  t.steps.slice(0,upto).forEach((st,i)=>applyStep(sh,st,mine[i])); return sh; }

window.PM_XL={mount(el,opt){
  const tasks=opt.tasks||[], prog=opt.prog||{}, save=opt.save||function(){};
  let cur=null, si=0, sh=null, fb='', marks={}, hl={}, afRows=null, afInputs={}, info='', reveal=false, typed='';
  const P=id=>prog[id]||(prog[id]={s:0});
  function done(t){ const p=prog[t.id]; return p&&p.s>=t.steps.length; }

  /* ---------- 목록 ---------- */
  function list(){
    const cats=[]; tasks.forEach(t=>{ if(!cats.includes(t.cat)) cats.push(t.cat); });
    const nd=tasks.filter(done).length, ns=tasks.reduce((a,t)=>a+Math.min((prog[t.id]||{}).s||0,t.steps.length),0), all=tasks.reduce((a,t)=>a+t.steps.length,0);
    let h=`<div class="xl-intro panel"><b>엑셀 실습 ${tasks.length}개</b><span>표에 직접 수식을 써 보고, 정답 수식과 칸마다 결과를 비교해요. 첫 칸에 쓴 수식은 채우기 핸들처럼 나머지 칸으로 옮겨 계산해서 $ 절대 참조가 맞는지도 확인돼요.</span>
      <div class="xl-bar"><i style="width:${all?Math.round(ns/all*100):0}%"></i></div><small>완료 ${nd}/${tasks.length}개 · 단계 ${ns}/${all}</small></div>`;
    cats.forEach(c=>{ h+=`<h2 class="xl-cat">${esc(c)}</h2><div class="xl-list">`;
      tasks.filter(t=>t.cat===c).forEach(t=>{ const p=prog[t.id]||{}, n=t.steps.length, s=Math.min(p.s||0,n);
        const kinds=[...new Set(t.steps.map(x=>KIND[x.k]))].join(' · ');
        h+=`<button type="button" class="xl-item${s>=n?' ok':''}" data-xt="${esc(t.id)}"><b>${esc(t.t)}</b><span>${esc(kinds)} · ${n}단계${s?` · ${s>=n?'완료 ✓':s+'단계까지'}`:''}</span></button>`; });
      h+='</div>'; });
    el.innerHTML=h;
    el.querySelectorAll('[data-xt]').forEach(b=>b.onclick=()=>open(b.dataset.xt));
  }

  /* ---------- 문제 ---------- */
  function open(id,step){
    cur=tasks.find(t=>t.id===id); if(!cur) return list();
    const p=P(cur.id); si=step!=null?step:Math.min(p.s||0,cur.steps.length-1);
    if(p.s>=cur.steps.length&&step==null) si=0;
    reset(); draw(); el.scrollIntoView&&window.scrollTo(0,0);
  }
  function reset(){ sh=sheetAt(cur,si,P(cur.id)); fb=''; marks={}; hl={}; afRows=null; afInputs={}; info=''; reveal=false; typed=''; }
  function stepCells(st){ if(st.k==='f') return cellsIn(st.to).map(p=>p.a); if(st.k==='cf') return cellsIn(st.range).map(p=>p.a); if(st.k==='af') return cellsIn(st.crit).map(p=>p.a); return []; }
  function bounds(){ const x=X(); let mr=1,mc=1;
    const see=a=>{const p=x.parseAddr(a); if(p){mr=Math.max(mr,p.r);mc=Math.max(mc,p.c);}};
    Object.keys(cur.cells||{}).forEach(see); cur.steps.forEach(st=>stepCells(st).forEach(see));
    return {mr,mc:Math.max(mc,3)}; }
  function grid(st){
    const x=X(), B=bounds(), tg=new Set(stepCells(st));
    let h='<div class="xl-gridwrap"><table class="xl-grid"><thead><tr><th></th>';
    for(let c=1;c<=B.mc;c++) h+=`<th>${x.colName(c)}</th>`;
    h+='</tr></thead><tbody>';
    for(let r=1;r<=B.mr;r++){ h+=`<tr><th>${r}</th>`;
      for(let c=1;c<=B.mc;c++){ const a=x.addr(r,c); const v=sh.get(r,c); const raw=sh.raw[a];
        let cls=[]; if(tg.has(a)) cls.push('tg'); if(marks[a]) cls.push(marks[a]); if(hl[a]) cls.push('hl');
        if(typeof v==='number') cls.push('num'); if(typeof raw==='string'&&raw[0]==='=') cls.push('fx');
        if(st.k==='af'&&tg.has(a)){ h+=`<td class="${cls.join(' ')} in"><input data-af="${a}" value="${esc(afInputs[a]!=null?afInputs[a]:'')}" aria-label="${a} 조건" autocomplete="off" autocapitalize="off" spellcheck="false"></td>`; continue; }
        h+=`<td class="${cls.join(' ')}" data-a="${a}">${esc(x.show(v,fmtOf(cur,a)))}</td>`; }
      h+='</tr>'; }
    h+='</tbody></table></div>';
    return h;
  }
  function stepHead(st){
    if(st.k==='f'){ const cs=cellsIn(st.to); return cs.length>1?`<span class="xl-where"><b>${esc(st.to)}</b> — 첫 칸 <b>${cs[0].a}</b>에 쓸 수식 (나머지 칸은 채우기처럼 자동)</span>`:`<span class="xl-where"><b>${esc(st.to)}</b>에 쓸 수식</span>`; }
    if(st.k==='cf') return `<span class="xl-where">서식 범위 <b>${esc(st.range)}</b> — 첫 칸 <b>${cellsIn(st.range)[0].a}</b> 기준 수식</span>`;
    if(st.k==='af') return `<span class="xl-where">목록 범위 <b>${esc(st.list)}</b> · 조건 범위 <b>${esc(st.crit)}</b> (아래 표의 빈칸에 직접 입력)</span>`;
    if(st.k==='p') return `<code class="xl-code">${esc(st.f)}</code>`;
    return '';
  }
  function inputRow(st){
    const ph=st.k==='p'?'결과 (예: 6.66, 10원, #N/A)':st.k==='v'?'값 입력':'=수식';
    if(st.k==='af') return `<div class="xl-in"><button type="button" class="btn" data-x="check">필터 실행</button><button type="button" class="btn ghost" data-x="show">정답 보기</button></div>`;
    return `<div class="xl-in"><input id="xlIn" type="text" value="${esc(typed)}" inputmode="${st.k==='v'?'decimal':'text'}" placeholder="${ph}" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="${KIND[st.k]}"><button type="button" class="btn" data-x="check">확인</button></div>
      <div class="xl-tools">${st.need&&st.need.length?`<button type="button" class="iconbtn" data-x="hint">힌트</button>`:''}<button type="button" class="iconbtn" data-x="show">정답 보기</button></div>`;
  }
  function draw(){
    const st=cur.steps[si], n=cur.steps.length, p=P(cur.id);
    let h=`<div class="xl-head"><button type="button" class="iconbtn" data-x="list">← 실습 목록</button><span class="xl-cat-s">${esc(cur.cat)}</span></div>
      <h2 class="xl-title">${esc(cur.t)}</h2>${cur.lead?`<p class="xl-lead">${esc(cur.lead)}</p>`:''}
      <div class="xl-steps">${cur.steps.map((s,i)=>`<button type="button" data-si="${i}" class="${i===si?'on':''}${i<(p.s||0)?' ok':''}" aria-label="${i+1}단계">${i+1}</button>`).join('')}</div>
      <div class="panel xl-q"><div class="xl-qh"><span class="xl-k">${si+1}/${n} · ${KIND[st.k]}</span></div><p class="xl-qt">${esc(st.q)}</p>${stepHead(st)}${inputRow(st)}
      ${fb?`<div class="xl-fb">${fb}</div>`:''}</div>`;
    h+=grid(st);
    if(info) h+=`<p class="xl-info">${info}</p>`;
    if(st.k==='af'&&afRows) h+=afTable(afRows);
    h+=`<div class="xl-nav">${si>0?`<button type="button" class="btn ghost" data-x="prev">← 이전 단계</button>`:'<span></span>'}${si<n-1?`<button type="button" class="btn ${i_ok()?'':'ghost'}" data-x="next">다음 단계 →</button>`:`<button type="button" class="btn ${i_ok()?'':'ghost'}" data-x="list">실습 목록으로</button>`}</div>`;
    el.innerHTML=h; bind();
  }
  function i_ok(){ return (P(cur.id).s||0)>si; }
  function afTable(rows){ const x=X(), R=x.parseRange(cur.steps[si].list); let h=`<div class="xl-af"><b>필터 결과 ${rows.length}건</b><div class="xl-gridwrap"><table class="xl-grid sm"><tbody>`;
    const hdr=[]; for(let c=R.c1;c<=R.c2;c++) hdr.push(`<th>${esc(x.show(sh.get(R.r1,c)))}</th>`); h+=`<tr>${hdr.join('')}</tr>`;
    rows.forEach(r=>{ const tds=[]; for(let c=R.c1;c<=R.c2;c++) tds.push(`<td>${esc(x.show(sh.get(r,c)))}</td>`); h+=`<tr>${tds.join('')}</tr>`; });
    return h+'</tbody></table></div></div>'; }
  function bind(){
    el.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>act(b.dataset.x));
    el.querySelectorAll('[data-si]').forEach(b=>b.onclick=()=>{ si=+b.dataset.si; reset(); draw(); });
    el.querySelectorAll('td[data-a]').forEach(td=>td.onclick=()=>{ const a=td.dataset.a, raw=sh.raw[a]; const p=X().parseAddr(a);
      info=`<b>${a}</b> ${raw==null?'(빈 칸)':typeof raw==='string'&&raw[0]==='='?`<code>${esc(raw)}</code> → ${esc(X().show(sh.get(p.r,p.c),fmtOf(cur,a)))}`:esc(X().show(raw,fmtOf(cur,a)))}`; const i=el.querySelector('.xl-info'); if(i) i.innerHTML=info; else draw(); });
    el.querySelectorAll('[data-af]').forEach(inp=>inp.oninput=()=>{ afInputs[inp.dataset.af]=inp.value; });
    const inp=el.querySelector('#xlIn'); if(inp){ inp.onkeydown=e=>{ if(e.key==='Enter'){ e.preventDefault(); act('check'); } }; }
  }
  function pass(note){ const p=P(cur.id); if((p.s||0)<=si){ p.s=si+1; } save(); fb=`<b class="ok">정답!</b> ${note||''}`; }
  function act(x){
    const st=cur.steps[si];
    if(x==='list'){ cur=null; list(); window.scrollTo(0,0); return; }
    if(x==='prev'){ si--; reset(); draw(); return; }
    if(x==='next'){ si++; reset(); draw(); window.scrollTo(0,0); return; }
    if(x==='hint'){ fb=`<span class="xl-hint">이 단계에서 쓸 것: <b>${esc((st.need||[]).join(', '))}</b></span>`; draw(); return; }
    if(x==='show') return showAns(st);
    if(x==='check') return check(st);
  }
  function exNote(st){ return st.ex?`<span class="xl-ex">${esc(st.ex)}</span>`:''; }
  function showAns(st){
    const x=X(); const p=P(cur.id);
    if(st.k==='f'){ applyStep(sh,st); marks={}; stepCells(st).forEach(a=>marks[a]='ok'); (p.f||(p.f={}))[si]=st.ans; }
    if(st.k==='cf'){ hl=cfHits(st.ans); }
    if(st.k==='af'){ afInputs=Object.assign({},st.ans); runAf(st); }
    const ans=st.k==='f'||st.k==='cf'?`<code>${esc(st.ans)}</code>`:st.k==='p'?`<b>${esc(x.show(sh.calc(st.f)))}</b>`:st.k==='v'?`<b>${esc(st.a.join(' 또는 '))}</b>`:`<b>${esc(Object.entries(st.ans).map(([k,v])=>k+' '+v).join(' · '))}</b>`;
    if((p.s||0)<=si){ p.s=si+1; save(); }
    fb=`<span class="xl-show">정답: ${ans}</span>${exNote(st)}`; draw();
  }
  function cfHits(formula){ const out={}; cellsIn(cur.steps[si].range).forEach(p=>{ const v=sh.calc(X().shift(formula,p.dr,p.dc)); if(v===true||(typeof v==='number'&&v!==0)) out[p.a]=1; }); return out; }
  function runAf(st){ const x=X(); const C=x.parseRange(st.crit);
    stepCells(st).forEach(a=>sh.set(a,undefined));
    Object.entries(afInputs).forEach(([a,v])=>{ v=String(v||'').trim(); if(v!=='') sh.set(a,/^[+-]?\d+(\.\d+)?$/.test(v)?parseFloat(v):x.norm(v)); });
    let last=C.r1; for(let r=C.r1;r<=C.r2;r++) for(let c=C.c1;c<=C.c2;c++){ const raw=sh.raw[x.addr(r,c)]; if(raw!=null&&raw!=='') last=Math.max(last,r); }
    let maxc=C.c1; for(let c=C.c1;c<=C.c2;c++){ for(let r=C.r1;r<=C.r2;r++){ const raw=sh.raw[x.addr(r,c)]; if(raw!=null&&raw!=='') maxc=Math.max(maxc,c);} }
    if(last===C.r1){ afRows=[]; return []; }
    afRows=sh.filterRows(st.list,`${x.addr(C.r1,C.c1)}:${x.addr(last,maxc)}`); return afRows; }
  function check(st){
    const x=X(); const inp=el.querySelector('#xlIn'); const val=inp?inp.value:''; typed=val;
    if(st.k==='f'){
      const f=fixF(val); if(!f){ fb='수식을 입력해 주세요.'; draw(); return; }
      const exp=sheetAt(cur,si,P(cur.id)); applyStep(exp,st);
      applyStep(sh,st,f); marks={}; const bad=[];
      cellsIn(st.to).forEach(p=>{ const a=sh.get(p.r,p.c), b=exp.get(p.r,p.c); const ok=x.same(a,b); marks[p.a]=ok?'ok':'ng'; if(!ok) bad.push(`${p.a} 내 값 ${x.show(a,fmtOf(cur,p.a))||'(빈 값)'} / 정답 ${x.show(b,fmtOf(cur,p.a))}`); });
      if(!bad.length){ const up=f.toUpperCase(); const miss=(st.need||[]).filter(k=>!up.includes(k.toUpperCase()));
        (P(cur.id).f||(P(cur.id).f={}))[si]=f;
        pass((miss.length?`결과는 모두 맞아요. 이 단계는 <b>${esc(miss.join(', '))}</b> 연습이라 그 함수로도 써 보세요. `:'')+(f.replace(/\s/g,'').toUpperCase()!==st.ans.replace(/\s/g,'').toUpperCase()?`모범 답안: <code>${esc(st.ans)}</code> `:'')+exNote(st)); }
      else { const err=bad.length===cellsIn(st.to).length&&x.isErr(sh.calc(f))?' 수식에 오류가 있어요 — 괄호·쉼표·따옴표를 확인해 보세요.':'';
        fb=`<b class="ng">아직 달라요.</b>${err} <span class="xl-bad">${esc(bad.slice(0,3).join(' · '))}${bad.length>3?` 외 ${bad.length-3}칸`:''}</span>${cellsIn(st.to).length>1&&bad.length<cellsIn(st.to).length?'<span class="xl-hint">첫 칸만 맞고 아래·옆 칸이 틀리면 $ 절대 참조를 확인해 보세요.</span>':''}`; }
      draw(); return;
    }
    if(st.k==='cf'){
      const f=fixF(val); if(!f){ fb='수식을 입력해 주세요.'; draw(); return; }
      hl=cfHits(f); const want=cfHits(st.ans); const keys=new Set([...Object.keys(hl),...Object.keys(want)]); const diff=[...keys].filter(a=>!!hl[a]!==!!want[a]);
      if(!diff.length) pass(exNote(st)); else fb=`<b class="ng">색칠된 칸이 달라요.</b> <span class="xl-bad">${diff.length}칸 차이 (예: ${diff.slice(0,4).join(', ')})</span><span class="xl-hint">행 전체를 칠할 땐 열 앞에 $를 붙여요 (예: $B2).</span>`;
      draw(); return;
    }
    if(st.k==='af'){
      const mine=runAf(st).slice(); const tmp=x.sheet(baseCells(cur),cur.names); cur.steps.slice(0,si).forEach((s,i)=>applyStep(tmp,s,(P(cur.id).f||{})[i]));
      Object.entries(st.ans).forEach(([a,v])=>tmp.set(a,v)); const keys=Object.keys(st.ans); const C=x.parseRange(st.crit);
      const lastR=Math.max(...keys.map(k=>x.parseAddr(k).r)), lastC=Math.max(...keys.map(k=>x.parseAddr(k).c));
      const want=tmp.filterRows(st.list,`${x.addr(C.r1,C.c1)}:${x.addr(lastR,lastC)}`);
      if(mine.length===want.length&&mine.every((r,i)=>r===want[i])) pass(`${want.length}건이 정확히 걸러졌어요. `+exNote(st));
      else fb=`<b class="ng">결과가 달라요.</b> 내 결과 ${mine.length}건 / 정답 ${want.length}건<span class="xl-hint">첫 줄에는 표의 필드명을 똑같이 적고, 그리고(AND)는 같은 줄, 또는(OR)은 다른 줄에 적어요.</span>`;
      draw(); return;
    }
    if(st.k==='p'){
      if(!String(val).trim()){ fb='결과를 입력해 주세요.'; draw(); return; }
      const v=sh.calc(st.f); if(x.sameText(val,v,fmtOf(cur,'')) ) pass(exNote(st)); else fb=`<b class="ng">아니에요.</b> 다시 계산해 보세요.`;
      draw(); return;
    }
    if(st.k==='v'){
      const s=String(val).replace(/[,\s원점]/g,''); if(!s){ fb='값을 입력해 주세요.'; draw(); return; }
      const ok=(st.a||[]).some(a=>typeof a==='number'?Math.abs(parseFloat(s)-a)<1e-6:String(a)===s);
      if(ok) pass(exNote(st)); else fb=`<b class="ng">아니에요.</b> 표를 다시 보고 계산해 보세요.`;
      draw(); return;
    }
  }
  list();
}};
})();
