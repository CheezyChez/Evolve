process.chdir(require('node:path').resolve(__dirname,'..'));
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const esbuild=require('../node_modules/esbuild');
const block=(file,start,end)=>{const source=fs.readFileSync(file,'utf8');return source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));};
(async()=>{
    const state={race:{species:'protoplasm'},tech:{},stats:{achieve:{},feat:{}},prestige:{},genes:{minor:{}},blood:{},pillars:{},settings:{},resource:{Money:{amount:100,max:100,display:true}},arpa:{test:{rank:0,complete:0}}};
    const bundle=await esbuild.build({entryPoints:['src/skilled.js'],bundle:true,format:'cjs',write:false,plugins:[{name:'state',setup(b){b.onResolve({filter:/\/vars\.js$/},a=>({path:a.path,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:'export const global=__state;'}));}}]});
    const scope={module:{exports:{}},__state:state};vm.runInNewContext(bundle.outputFiles[0].text,scope);const skill=scope.module.exports;
    skill.skilledSelect('architect',5);skill.skilledBegin();state.race.ex_skill.builds=199;
    let removed=false;
    const context={global:state,...skill,arpaProjects:{test:{cost:{Money:()=>100},grant:'test',rank:1}},arpaAdjustCosts:x=>x,drawTech(){},$:()=>({remove(){removed=true;}})};
    vm.runInNewContext(block('src/arpa.js','function payArpaCosts(','export function arpaAdjustCosts(')+block('src/arpa.js','export function buildArpa(','export function arpaProjectCosts(').replace('export function','function')+';this.api={buildArpa,payArpaCosts};',context);
    context.api.buildArpa('test',10,false,false);assert.equal(state.arpa.test.complete,1);assert.equal(state.resource.Money.amount,99);assert.equal(state.race.ex_skill.builds,200);
    context.api.buildArpa('test',10,false,false);assert.equal(state.arpa.test.complete,1);assert.equal(state.resource.Money.amount,99);
    skill.skilledRestore();state.race={species:'protoplasm'};skill.skilledSelect('campaign',1);skill.skilledBegin();state.race.ex_skill.balances={Money:0};state.resource.Money.amount=100;
    assert.equal(context.api.payArpaCosts({Money:()=>100}),false);assert.equal(state.resource.Money.amount,0);
    skill.skilledRestore();state.race={species:'human'};state.arpa.test={rank:0,complete:99};state.resource.Money.amount=100;
    assert.equal(context.api.buildArpa('test',25,false,false),true);assert.equal(state.arpa.test.rank,1);assert.equal(state.resource.Money.amount,99);assert.equal(removed,true);context.api.buildArpa('test',25,false,false);assert.equal(state.resource.Money.amount,99);
    // Exercise delayed network responses without sending anything to the shared live counter.
    const pending=[];let season='a';const world={total:0,key:'a',err:false,busy:false,last:Date.now()};
    const player={id:'a',canes:0,earned:0,boss_best:0,boss:{pending:20,dealt:0,sent:0,lastTier:1,share:100,shareTier:1}};
    const model={global:{prestige:{Plasmid:{count:0},Phage:{count:0}},stats:{plasmid:0,phage:0,died:0},civic:{garrison:{workers:100}}},world,worldUrl:'https://example.invalid',worldNs:'fixture',worldKey:()=>season,worldTok:()=>'',Date,Math,AbortController,fetch:()=>new Promise((resolve,reject)=>pending.push({resolve,reject})),setTimeout:()=>0,clearTimeout(){},messageQueue(){},sl:()=>'',armyRating:()=>100,soldierDeath(n){model.global.stats.died+=n;}};
    const eventSource=block('src/exevent.js','export function tyrantTierHp(','export function bossDeploy(').replaceAll('export function','function');
    vm.runInNewContext(eventSource+';this.api={worldSync,worldRewards,worldTick};function soldierPower(){return 1;}function rewardMessage(){}',model);
    const ev={s:player};model.api.worldSync(ev);model.api.worldSync(ev);assert.equal(pending.length,1);
    season='b';world.key='b';pending.shift().resolve({json:async()=>({value:1e9})});await new Promise(resolve=>setImmediate(resolve));assert.equal(world.total,0);assert.equal(player.boss.pending,20);assert.equal(model.global.prestige.Plasmid.count,0);assert.equal(world.last,0);
    season='b';world.key='b';model.api.worldSync(ev);season='c';world.key='c';pending.shift().reject(Error('old season disconnected'));await new Promise(resolve=>setImmediate(resolve));assert.equal(world.err,false);assert.equal(world.last,0);
    season='a';world.key='a';model.api.worldSync(ev);pending.shift().resolve({json:async()=>({value:1e9})});await new Promise(resolve=>setImmediate(resolve));assert.equal(player.boss.pending,0);assert.equal(player.boss.dealt,20);assert.equal(model.global.prestige.Plasmid.count,5);assert.equal(model.global.prestige.Phage.count,1);
    const canes=player.canes;model.api.worldRewards(ev);assert.equal(player.canes,canes);assert.equal(player.worldPerks,1);
    const observer={s:{id:'a',canes:0,earned:0,boss_best:0,boss:{lastTier:1,share:0}}};model.api.worldRewards(observer);assert.equal(observer.s.canes,0);assert.equal(observer.s.worldPerks,1);
    world.total=0;world.last=Date.now();world.err=false;const attrition={s:{id:'a',boss:{sent:100,shareTier:1,share:0,pending:0,attrition:0}}};for(let i=0;i<31;i++)model.api.worldTick(attrition,1);assert.ok(model.global.stats.died>0);assert.equal(model.global.civic.garrison.workers,100);assert.equal(attrition.s.boss.sent+model.global.stats.died,100);
    // Snowball return is capped and its callback is safe to run twice.
    const snow={global:{civic:{garrison:{workers:99,max:100}}},snowFight:{sent:40},current:()=>null,loc:()=>'',arenaBanner(){},messageQueue(){},setTimeout(){}};
    vm.runInNewContext(block('src/exevent.js','function snowEnd(','function buy(')+';this.snowEnd=snowEnd;',snow);const fight={};snow.snowEnd(fight,false);snow.snowEnd(fight,false);assert.equal(snow.global.civic.garrison.workers,100);assert.equal(snow.snowFight.sent,0);
    console.log('Passed ARPA construction budgets, combat-income enforcement, project caps, stale network responses, duplicate boss rewards, attrition accounting and snowball return caps.');
})().catch(error=>{console.error(error);process.exit(1)});
