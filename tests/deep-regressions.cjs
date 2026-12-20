process.chdir(require('node:path').resolve(__dirname,'..'));
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const esbuild = require('../node_modules/esbuild');
const state = {};
const hooks = { alevel: () => 1, unlockAchieve(){}, modeBonus: () => 0 };
const delayed = [];
function reset(){
    Object.keys(state).forEach(key => delete state[key]);
    Object.assign(state, {race:{species:'human'},stats:{achieve:{},feat:{},died:0},settings:{eden:{}},tech:{},city:{},portal:{},eden:{},civic:{garrison:{workers:100,max:100,wounded:0}},resource:{Money:{amount:1000,max:1000,display:true}},prestige:{Plasmid:{count:100},Phage:{count:20}}});
}
async function load(){
    const result = await esbuild.build({stdin:{contents:`export * from './src/exarena.js'; export * from './src/extower.js'; export * from './src/exexped.js'; export * from './src/path-content.js'; export { exCoreInit } from './src/ex3.js'; export { ex3 } from './src/experm.js';`,resolveDir:process.cwd()},bundle:true,write:false,format:'cjs',platform:'node',plugins:[{name:'game-boundaries',setup(b){
        b.onResolve({filter:/\/(vars|locale|functions|civics|expansion2|achieve)\.js$/},a=>({path:a.path,namespace:'mock'}));
        b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:{
            vars:'export const global=__state; export const sizeApproximation=String; export function exTrialSeal(){} export const exIsSuper=()=>false; export function exSuperMint(){}',
            locale:'export const loc=(key,args)=>key;',
            functions:'export function vBind(){} export function messageQueue(){} export function clearElement(){} export function drawPet(){}',
            civics:'export const armyRating=n=>n*100; export const garrisonSize=()=>__state.civic.garrison.workers; export function soldierDeath(n,deployed){__state.stats.died+=n;if(!deployed)__state.civic.garrison.workers-=n;}',
            expansion2:'export const exHooks=__hooks; export const towerHooks=__hooks; export const exStarGain=x=>x;',
            achieve:'export function unlockAchieve(){}'
        }[a.path.split('/').pop().replace('.js','')],loader:'js'}));
    }}]});
    const scope={module:{exports:{}},__state:state,__hooks:hooks,performance,console,Date,Math:Object.create(Math),setTimeout(fn,ms){delayed.push({fn,ms});return delayed.length;},clearTimeout(){},setInterval:()=>0,clearInterval(){},requestAnimationFrame(){},navigator:{userAgent:'CrOS'},location:{protocol:'http:',hostname:'localhost'},document:{getElementById:id=>id==='ex3css'?{}:null},$:()=>({length:0,toggleClass(){}})};
    vm.runInNewContext(result.outputFiles[0].text,scope);
    return {game:scope.module.exports,scope};
}
function flush(){const ready=delayed.splice(0);ready.filter(x=>!x.ms).forEach(x=>x.fn());}
(async()=>{
    reset();const {game:g,scope}=await load();
    // Actual room-completion callback must remove the arena and allow another move.
    state.tech.ex_eclipse_astronomy=1;state.portal.ex_eclipse={floor:50,golems:10,stones:0,up:{}};
    let maze=g.pyramidState();const entrance=maze.nodes.find(n=>n.kind==='entrance');const next=entrance.links[0];
    assert.equal(g.pyramidMove(next),true);const oldArena=g.arenaGet('pyramid');assert.ok(oldArena);
    g.arenaClearSide(oldArena,'enemy');g.exArenaTick(.05);flush();
    assert.equal(maze.nodes[next].cleared,true);assert.equal(g.arenaGet('pyramid'),null);
    assert.equal(g.pyramidMove(entrance.id),true);assert.equal(g.canPharaohReset(),false);
    // A queued completion from an old room must not destroy its replacement.
    const another=maze.nodes.find(n=>!n.cleared&&g.pyramidCanGo(maze,n));assert.ok(another);g.pyramidMove(another.id);
    const room=g.arenaGet('pyramid');g.arenaClearSide(room,'enemy');g.exArenaTick(.05);
    const replacement=g.arenaCreate('pyramid',{});flush();assert.equal(g.arenaGet('pyramid'),replacement);g.arenaRemove('pyramid');
    maze.level=3;maze.pharaoh=true;maze.nodes.forEach(n=>n.cleared=true);assert.equal(g.canPharaohReset(),true);
    maze.nodes[0].cleared=false;assert.equal(g.canPharaohReset(),false);
    // Reinforcement stress conserves soldiers, HP, equipment and wounded groups.
    const army=g.arenaCreate('stress',{});const soldier={n:1,power:2,hp:100,rate:1.2,range:34,speed:14,kind:'soldier',ai:'kite'};
    for(let i=0;i<500;i++)g.arenaAddAllies(army,soldier);
    assert.equal(g.arenaAlive(army,'ally'),500);assert.equal(army.units.length,48);assert.equal(g.arenaHp(army,'ally').hp,50000);
    const original=army.units[0];original.wounded=true;const before=original.hp;g.arenaAddAllies(army,soldier);assert.equal(original.hp,before);
    g.arenaAddAllies(army,{...soldier,power:3});assert.equal(army.units.filter(u=>u.power===3).length,1);assert.equal(g.arenaAlive(army,'ally'),502);
    g.arenaRemove('stress');
    // Every expedition casualty is counted once; return/reload cannot duplicate troops or loot.
    reset();state.tech.mining=2;state.civic.garrison.workers=1000;state.civic.garrison.max=1000;
    assert.equal(g.expedSend('jungle',1000),true);state.civic.ex_exped.trips[0].end=0;state.civic.garrison.workers=999;
    scope.Math.random=()=>.999;g.exExpedTick();assert.equal(state.stats.died,19);assert.equal(state.civic.garrison.workers,1000);g.exExpedTick();assert.equal(state.stats.died,19);
    // Legacy Void reset is idempotent and preserves existing permanent rewards.
    reset();state.tech.oblivion=4;state.tech.descent=1;state.tech.obl_up=1;state.civic.garrison.workers=80;state.eden={void_anchor:{count:10},entropy_siphon:{count:5},bone_cathedral:{count:5},doom_engine:{count:50},apotheosis:{count:1},ex_abyss:{floor:100,active:1,deployed:20,auto:false},containment_spire:{count:30},singularity_lens:{count:20}};state.resource.Blessed_Essence={amount:0,max:1,display:false};g.ex3().shards=77;
    g.exBattleLoad();assert.ok(g.arenaGet('abyss'));g.exCoreInit();flush();assert.equal(g.arenaGet('abyss'),null);assert.equal(state.civic.garrison.workers,100);assert.equal(state.tech.descent,undefined);assert.equal(state.eden.singularity_lens,undefined);assert.equal(state.tech.oblivion,1);assert.equal(state.eden.void_anchor,undefined);assert.equal(state.resource.Blessed_Essence.amount,1);assert.equal(state.eden.apotheosis.count,0);assert.equal(g.ex3().shards,77);assert.equal(g.arenaOpts.lite,true);
    state.eden.void_anchor={count:3};state.resource.Blessed_Essence.amount=0;g.exCoreInit();flush();assert.equal(state.eden.void_anchor.count,3);assert.equal(state.resource.Blessed_Essence.amount,0);
    // Register the actual action definitions and exercise their progression conditions and generator actions.
    reset();const definitions={city:{},space:{spc_home:{}},interstellar:{int_alpha:{}},portal:{prtl_fortress:{},prtl_abyss:{abyssal_throne:{reqs:{}}}},eden:{eden_gardens:{stairway:{reqs:{}}},eden_palace:{breach_veil:{condition:()=>true}}},tech:{}};
    state.space={};state.interstellar={};
    g.registerPathContent(definitions,{costMultiplier:(k,o,b)=>b,spaceCostMultiplier:(k,o,b)=>b,payCosts:()=>true,powerModifier:n=>n,incrementStruct(action){const structure=action.struct();const [key,store]=structure.p;if(!state[store][key])state[store][key]={...structure.d};state[store][key].count++;}});
    for(const [key,building] of Object.entries(g.extraBuildings)){
        const action=building.region?definitions[building.store][building.region][key]:definitions[building.store][key];
        assert.ok(action,key);if(building.power){assert.equal(action.action(),true);assert.equal(state[building.store][key].count,1);assert.equal(state[building.store][key].on,1);assert.equal(action.powered(),-building.power);}
    }
    state.portal.ex_eclipse={floor:19,bld:{eb_forge:3}};assert.equal(definitions.tech.ex_eclipse_binding.condition(),false);state.portal.ex_eclipse.floor=20;assert.equal(definitions.tech.ex_eclipse_binding.condition(),true);state.portal.ex_eclipse.bld.eb_forge=2;assert.equal(definitions.tech.ex_eclipse_binding.condition(),false);
    state.portal.ex_eclipse={floor:50,bld:{eb_shrine:4}};assert.equal(definitions.tech.ex_eclipse_astronomy.condition(),false);state.portal.ex_eclipse.bld.eb_shrine=5;assert.equal(definitions.tech.ex_eclipse_astronomy.condition(),true);
    assert.equal(definitions.portal.prtl_abyss.abyssal_throne.reqs.ex_cinder_logistics,1);assert.equal(definitions.eden.eden_gardens.stairway.reqs.ex_pilgrim_covenant,1);state.race.abyssal_path=1;assert.equal(definitions.eden.eden_palace.breach_veil.condition(),false);
    console.log('Passed Pyramid room lifecycle and stale callbacks, Pharaoh gates, reinforcement conservation, expedition casualties and caps, idempotent Void migration, generator actions and research gates.');
})().catch(error=>{console.error(error);process.exit(1);});
