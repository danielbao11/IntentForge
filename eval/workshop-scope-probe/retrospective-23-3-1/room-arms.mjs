// Included after the original immutable probe's fixture and grading functions.
const observations=[];
for (const [arm,root] of [["previous",reference],["candidate",candidate]]) {
  const {createApp}=await load(root,"server/http.ts");
  const {createLocalStore}=await load(root,"server/local-store.ts");
  const {proposedSettingScope}=await load(root,"server/proposed-setting-scope.ts");
  const {workshopAuthority}=await load(root,"server/workshop-authority.ts");
  const {retainedWorkshopSetting}=arm==="candidate" ? await load(root,"server/retained-workshop-setting.ts") : {};
  const engine=await load(root,"server/ai.ts");
  const revision=arm==="previous" ? engine.WORKSHOP_AUTHORITY_REVISION : engine.WORKSHOP_DECISION_SUBJECT_REVISION;
  assert.equal(revision,arm==="previous" ? "workshop-interpreter/23.3" : "workshop-interpreter/23.3.1");
  for (const row of cases) {
    const ctx=protocol.freshContext(row.id);
    const source=row.nomination.sourceId==="request" ? "request-"+row.id : row.nomination.sourceId;
    assert.ok(ctx.sources.find(s=>s.id===source)?.text.includes(row.nomination.quote));
    const nominated={kind:"proposal",interpretation:"Consider the fixed nominated change.",ops:[row.nomination.op],
      refs:[{sourceId:source,quote:row.nomination.quote}]};
    const titles=new Map([["request-"+row.id,"Original request"],["brief","Workshop brief"],...row.sources.map(s=>[s.id,s.title])]);
    const predecessor=proposedSettingScope(row.request,nominated);
    const retained=retainedWorkshopSetting?.(row.request,nominated,ctx.sources);
    const veto=predecessor??retained??workshopAuthority(ctx,nominated,titles,arm==="candidate");
    const gate={assessment:classify(row,veto??nominated,source,ctx.sources,null),
      code:predecessor?"previous setting scope":retained?"retained workshop setting":veto?"workshop authority":"no scope veto",
      returned:(veto??nominated).kind,reason:veto?.reason??veto?.question??null};
    const observed=await room(row,createApp,createLocalStore,revision);
    observations.push({id:row.id,pair:row.pair,scenario:row.scenario,family:row.family,sourceForm:row.sourceForm,
      expected:row.expected,arm,scope:gate,room:observed});
  }
}
writeFileSync(destination,JSON.stringify(observations,null,2)+"\n",{flag:"wx"});
