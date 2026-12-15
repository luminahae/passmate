// 시험 설정 - 컴퓨터활용능력 2급 필기 (HAE)
// 2급 문제는 따로 없어서, 바로 앞에 불러온 컴활 1급 자료(data/c1)의 1·2과목 문제로 2급 시험을 만들어요.
//  · 2급 필기 = 1과목 컴퓨터 일반 20 + 2과목 스프레드시트 일반 20 = 40문제 40분, 과목마다 40점·평균 60점
//  · 문제·보기·정답·해설은 1급 자료 그대로 (고치지 않음). 3과목(액세스)과 긴 VBA 코드 문제만 빼요
//  · 그래서 진짜 2급 기출보다 조금 어려울 수 있어요
(function(){
  const C1=window.EXAM||{}, Q=window.QDATA||[];
  const VBA=/\bSub\b|End Sub|\bDim\b|Range\(|Cells\(|ActiveCell|Worksheets\(|MsgBox|For Each|\.Value\s*=|Private Sub|프로시저|VBA/;
  const use=q=>q.s<=2&&!(q.s===2&&VBA.test(String(q.q)+' '+(q.o||[]).join(' ')));
  window.QDATA=Q.filter(use);
  if(Array.isArray(window.CDATA)) window.CDATA=window.CDATA.filter(c=>c.s==null||c.s<=2);
  // 요약(SDATA)은 문제의 단원 번호(sec)가 그대로 맞도록 통째로 두고, 화면에는 1·2과목만 보여요
  const n=k=>window.QDATA.filter(q=>q.id[0]===k).length;
  window.EXAM={
    key:'c2', name:'컴퓨터활용능력 2급 필기', short:'컴활 2급', brand:'컴활2급 필기 특훈', brandSub:'COMPUTER SPECIALIST · LEVEL 2 · WRITTEN',
    subj:['','컴퓨터 일반','스프레드시트 일반'], per:20, min:40, store:'comhwal2_v1', cbtOrg:'상공회의소',
    isMain:C1.isMain, hide:C1.hide, setLabel:C1.setLabel,
    mainLabel:'회차별 시험지 (1급 1·2과목)', oldLabel:C1.oldLabel, oldNote:C1.oldNote, hasOb:true,
    rand:{K:{t:'기출만',d:'2024 상시 + 지난 기출 2010~2020 (1·2과목)',f:q=>q.id[0]!=='M'&&q.id[0]!=='N'},A:{t:'기출+모의',d:'모든 문제 (1·2과목)',f:()=>true}},
    cramSrc:C1.cramSrc,
    statLine:Q=>`(1급 기출·모의 중 1·2과목 ${Q.length}문제 · 2024 상시 ${Q.filter(q=>q.id[0]==='K').length} + 실전 모의 ${Q.filter(q=>q.id[0]==='M').length} + 지난 기출 ${Q.filter(q=>q.id[0]==='O'||q.id[0]==='X').length}${n('N')?' + 2027 개정 대비 '+n('N'):''})`,
    lvNote:'2급 문제는 컴활 1급의 1·2과목 문제로 풀어요 (긴 VBA 코드 문제는 뺐어요). 진짜 2급보다 조금 어려울 수 있어요.',
    pdfs:null
  };
})();
