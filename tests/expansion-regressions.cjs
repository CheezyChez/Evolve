process.chdir(require('node:path').resolve(__dirname,'..'));
const esbuild = require('../node_modules/esbuild');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const state = { stats: { achieve: {} }, race: {}, settings: {}, portal: {}, city: {}, tech: {}, eden: {}, prestige: {}, resource: {}, civic: { garrison: { workers: 20, max: 25, wounded: 0, crew: 0 } } };
const hooks = { alevel: () => 1, unlockAchieve() {} };
const context = { module: { exports: {} }, performance, console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval, document: { getElementById: () => null }, __state: state, __hooks: hooks };
async function load(entry){
 const result = await esbuild.build({stdin:{contents:`export * from './src/${entry}.js'`,resolveDir:process.cwd()},bundle:true,write:false,format:'cjs',platform:'node',plugins:[{name:'mock-game-boundaries',setup(build){
  build.onResolve({filter:/\/(vars|locale|functions|expansion2|civics|ex3|achieve)\.js$/}, args => ({path: args.path,namespace:'mock'}));
  build.onLoad({filter:/.*/,namespace:'mock'}, args => {
   const name=path.basename(args.path,'.js');
   const contents={ vars:'export const global = __state;', locale:'export function loc(key, values){ return key; }', achieve:'export function unlockAchieve(){}', ex3:'export function exPetPanel(){}', functions:'export function vBind(){} export function messageQueue(){} export function clearElement(){}', expansion2:'export const exHooks = __hooks; export const towerHooks = __hooks; export function exStarGain(x){return x;}', civics:'export function armyRating(){ return 100; } export function garrisonSize(){ return __state.civic.garrison.workers; } export function soldierDeath(n){ __state.civic.garrison.workers -= n; }' }[name];
   return {contents,loader:'js'};
  });
 }}]});
 const scope = vm.createContext({...context,module:{exports:{}}}); vm.runInContext(result.outputFiles[0].text,scope); return scope.module.exports;
}
(async()=>{
 const perm=await load('experm');
 state.portal.ex_eclipse={stones:500,floor:50,golems:2,up:{}};
 assert.equal(perm.exShopCost('eclipse','ecp_vault').stones,50);
 assert.equal(perm.exShopBuy('eclipse','ecp_vault'),true);
 assert.equal(state.portal.ex_eclipse.stones,450);
 assert.equal(perm.exShopCost('eclipse','ecp_vault').stones,80);
 state.portal={}; assert.equal(perm.exPermBonus('storage'),0.5);
 state.race.rationed=true; assert.equal(perm.exPermBonus('storage'),0); delete state.race.rationed;
 const tower=await load('extower');
 state.portal.ex_eclipse={stones:0,floor:50,golems:2,up:{}};
 let maze=tower.pyramidState(); assert.equal(maze.nodes.filter(n=>n.cleared).length,1);
 maze.pharaoh=true; maze.paid=1; maze.nodes.find(n=>n.kind==='center').cleared=true;
 assert.equal(tower.pyramidDeeper(),true);
 maze=tower.pyramidState(); assert.equal(maze.level,2); assert.equal(maze.pharaoh,false);
 maze.pharaoh=true;maze.paid=1;assert.equal(tower.pyramidState().pharaoh,false);
 const arena=await load('exarena'); let seconds=0,maxStep=0;
 arena.arenaCreate('dungeon',{onStep(a,dt){ seconds+=dt;maxStep=Math.max(maxStep,dt); }});
 arena.exArenaTick(2.5);assert.ok(Math.abs(seconds-2.5)<1e-9);assert.ok(maxStep<=0.05);
 let realSeconds=0;arena.arenaCreate('boss',{realTime:true,onStep(a,dt){realSeconds+=dt;}});arena.exArenaTick(2.5);assert.ok(Math.abs(realSeconds-0.25)<1e-9);
 const battle=await load('exbattle'); state.resource={Money:{amount:1e12},Asphodel_Powder:{amount:10000}};
 assert.equal(battle.exSummon('ascent',100),10);assert.equal(battle.exSummon('ascent',1),0);
 state.eden.seraph_choir={count:1};assert.equal(battle.exSummon('ascent',100),25);
 const event=await load('exevent');
 state.stats.ex_event={boss:{sent:50},keep:{}};state.civic.garrison.workers=24;
 event.bossRecall();assert.equal(state.civic.garrison.workers,25);assert.equal(state.stats.ex_event.boss.sent,0);
 assert.equal(event.tyrantTier(1e9).tier,2);
 assert.ok(event.tyrantTier(1e9 * (2 ** 61 - 1)).tier > 60);
 const fs=require('node:fs');const main=fs.readFileSync('src/main.js','utf8');
 const helper=main.slice(main.indexOf('function completeSpireFloor('),main.indexOf('function midLoop(){'));
 const spireState={portal:{spire:{count:20,boss:'other',progress:0}},stats:{spire:{},blood:100},genes:{},tech:{hell_spire:9},race:{species:'human'},prestige:{Blood_Stone:{count:100}}};
 const spireHooks={};vm.runInNewContext(helper,{global:spireState,exHooks:spireHooks,alevel:()=>4,arpa(){},drawTech(){},messageQueue(){},loc:()=>'',universeAffix:()=> 's',unlockAchieve(){},genSpireFloor(){},renderFortress(){}});
 assert.equal(spireHooks.setSpireFloor(40),true);assert.equal(spireState.portal.spire.count,40);assert.equal(spireState.portal.spire.cleared,19);assert.equal(spireState.prestige.Blood_Stone.count,100);assert.equal(spireHooks.setSpireFloor(NaN),false);
 console.log('Passed boss recall capacity, unlimited tier progression, Spire floor selection without Blood Stones, and independent cost creep.');
 console.log('Passed Eclipse permanence, cost creep, challenge exclusion, Pyramid completion/migration, accelerated simulation, real-time boss simulation, and champion capacity regressions.');
})().catch(e=>{console.error(e);process.exit(1);});
