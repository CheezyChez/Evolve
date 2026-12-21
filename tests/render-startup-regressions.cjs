process.chdir(require('node:path').resolve(__dirname,'..'));
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const esbuild = require('../node_modules/esbuild');
const state = {race:{},tech:{high_tech:2},city:{},space:{},interstellar:{},portal:{},eden:{},settings:{space:{alpha:true,proxima:true},showDeep:true,civTabs:1,spaceTabs:2}};
const bindings = [];
const markup = [];
const element = new Proxy({}, {get:(_,key)=>key==='length'?1:(...args)=>{if(key==='append')markup.push(...args);return element;}});
(async()=>{
    const result = await esbuild.build({entryPoints:['src/path-content.js'],bundle:true,write:false,format:'cjs',plugins:[{name:'state',setup(b){
        b.onResolve({filter:/\/(vars|locale)\.js$/},a=>({path:a.path,namespace:'mock'}));
        b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:a.path.endsWith('vars.js')?'export const global=__state;':'export const loc=(key)=>key;'}));
    }}]});
    const scope={module:{exports:{}},__state:state};vm.runInNewContext(result.outputFiles[0].text,scope);
    const {registerPathContent,extraBuildings}=scope.module.exports;
    const definitions={city:{},space:{spc_home:{}},interstellar:{int_alpha:{info:{name:'Alpha Centauri'}}},portal:{prtl_fortress:{},prtl_abyss:{abyssal_throne:{reqs:{}}}},eden:{eden_gardens:{stairway:{reqs:{}}},eden_palace:{}},tech:{}};
    const bonuses={global:state,extraBuildings,loc:(key,args)=>key+JSON.stringify(args)};
    const expansion=fs.readFileSync('src/expansion2.js','utf8');
    vm.runInNewContext(expansion.slice(expansion.indexOf('function pathBoost('),expansion.indexOf('// Build costs'))+expansion.slice(expansion.indexOf('export const exBuildings ='),expansion.indexOf('// ---------------------------------------------------------------- milestones')).replace('export const','const').replaceAll('export function','function')+';this.effect=exBuildingEffect;',bonuses);
    registerPathContent(definitions,{exBuildingEffect:(key,wiki)=>bonuses.effect(key,wiki),costMultiplier:(k,o,n)=>n,spaceCostMultiplier:(k,o,n)=>n,powerModifier:n=>n*2});
    // Execute the complete production renderer, with only its DOM/service boundaries doubled.
    const source=fs.readFileSync('src/actions.js','utf8');
    const take=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start))).replace('export function','function');
    const context={global:state,$:()=>element,deepClone:obj=>JSON.parse(JSON.stringify(obj)),checkTechQualifications:a=>!a.condition||a.condition(),removeAction(){},checkAffordable:()=>true,adjustCosts:a=>a.cost,checkPowerRequirements:()=>true,loc:k=>k,vBind:b=>bindings.push(b),popover(){}};
    vm.createContext(context);
    vm.runInContext(take('export function initStruct(','function evoExtraState(')+take('export function setAction(','// Land Limit:'),context);
    for(const [key,b] of Object.entries(extraBuildings)){
        if(b.path)state.race[b.path]=1;
        const action=b.region?definitions[b.store][b.region][key]:definitions[b.store][key];
        assert.doesNotThrow(()=>context.setAction(action,b.store,key),key);
        const saved=state[b.store][key];assert.equal(saved.count,0,key);if(b.power)assert.equal(saved.on,0,key);
        assert.equal(bindings.at(-1).data.act,saved,`${key} binds initialized state`);
        saved.count=7;if(b.power)saved.on=3;
        context.setAction(action,b.store,key);
        assert.equal(state[b.store][key],saved);assert.equal(saved.count,7);if(b.power)assert.equal(saved.on,3);
    }
    // Live descriptions include power and alternative-path modifiers; wiki keeps base values.
    assert.equal(definitions.interstellar.int_alpha.ex_stellar_collector.effect(),'+2400MW');
    assert.equal(definitions.interstellar.int_alpha.ex_stellar_collector.effect(true),'+1200MW');
    const foundry=definitions.portal.prtl_fortress.ex_cinder_foundry;
    assert.ok(foundry.effect().includes('ex_bonus_army[3]'));
    state.tech.abyss_up=1;assert.ok(foundry.effect().includes('ex_bonus_army[4.5]'));
    assert.ok(foundry.effect(true).includes('ex_bonus_army[2]'));
    // A reload with the Alpha tab selected must render every following region.
    const space=fs.readFileSync('src/space.js','utf8');
    definitions.interstellar.int_proxima={info:{name:'Proxima Centauri'},next:{id:'interstellar-next',title:'Next building',struct:()=>({p:['next','interstellar'],d:{count:0}})}};
    delete state.interstellar.ex_stellar_collector;bindings.length=0;
    Object.assign(context,{interstellarProjects:definitions.interstellar,clearElement(){},checkRequirements:()=>true});
    vm.runInContext(space.slice(space.indexOf('function deepSpace(){'),space.indexOf('function galaxySpace(){')),context);
    context.deepSpace();
    assert.ok(bindings.some(b=>b.el==='#interstellar-ex_stellar_collector'));
    assert.ok(bindings.some(b=>b.el==='#interstellar-next'),'later regions render after the new Alpha generator');
    // Rendering an unavailable path must not create save entries.
    delete state.race.pilgrim_path;delete state.eden.ex_pilgrim_hospice;
    context.setAction(definitions.eden.eden_gardens.ex_pilgrim_hospice,'eden','ex_pilgrim_hospice');
    assert.equal(state.eden.ex_pilgrim_hospice,undefined);
    console.log('Passed complete building renderer startup for all eight new structures, reactive defaults, preserved progress, path gates and later Interstellar regions.');
})().catch(error=>{console.error(error);process.exit(1);});
