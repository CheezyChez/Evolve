process.chdir(require('node:path').resolve(__dirname,'..'));
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),esbuild=require('../node_modules/esbuild');
const strings=JSON.parse(fs.readFileSync('strings/strings.json','utf8'));
const functions=fs.readFileSync('src/functions.js','utf8');
const expansion=fs.readFileSync('src/expansion2.js','utf8');
const state={race:{species:'human',universe:'standard'},stats:{know:100000000,pdebt:0,achieve:{}},resource:{human:{amount:1000}},civic:{garrison:{workers:0},foreign:{gov0:{},gov1:{},gov2:{}}},settings:{},tech:{},portal:{},eden:{}};
let stars=1;
const context={global:state,races:{human:{type:'humanoid'}},traits:{},alevel:()=>stars,jobScale:n=>n,exRewardMult:()=>1};
vm.runInNewContext(expansion.slice(expansion.indexOf('export function exStarGain('),expansion.indexOf('// ---------------------------------------------------------------- artwork')).replaceAll('export function','function'),context);
vm.runInNewContext(functions.slice(functions.indexOf('export function challenge_multiplier('),functions.indexOf('export function adjustCosts(')).replaceAll('export function','function')+';this.calc=calcPrestige;this.constants=getResetConstants;',context);
assert.equal(context.constants('apotheosis',{synth:false}).phage_mult,4);
for(const uni of ['standard','micro','antimatter','heavy']){
    state.race.universe=uni;
    for(stars=1;stars<=10;stars++){
        const live=context.calc('apotheosis');
        const wiki=context.calc('apotheosis',{cit:1000,sol:0,know:100000000,genes:stars-1,uni,synth:false});
        assert.deepEqual(JSON.parse(JSON.stringify(wiki)),JSON.parse(JSON.stringify(live)),`${uni}, ${stars} stars`);
        assert.ok(wiki.phage>0,`${uni}, ${stars} stars must award Phage`);
        if(stars===10){assert.equal(wiki.supercoiled,uni==='micro'?49:343);}
    }
}
stars=1;state.race.universe='standard';
const messageContext={message_logs:{view:'none'},global:{settings:{msgFilters:{all:{max:2,save:2},achievements:{max:2,save:2}}},lastMsg:{all:[]}}};
const messageCode=functions.slice(functions.indexOf('export function messageQueue('),functions.indexOf('\n}',functions.indexOf('export function messageQueue('))+2).replace('export function','function');
vm.runInNewContext(messageCode+';this.queue=messageQueue;',messageContext);messageContext.queue('wiki award','success',false,['achievements']);messageContext.queue('second award','success',false,['achievements']);messageContext.queue('third award','success',false,['achievements']);assert.equal(messageContext.message_logs.achievements.length,2);assert.equal(messageContext.global.lastMsg.all.length,2);
(async()=>{
    const sections=[];let widget;
    const out=await esbuild.build({entryPoints:['src/wiki/expansion.js'],bundle:true,format:'cjs',write:false,platform:'node',plugins:[{name:'wiki-boundaries',setup(b){
        b.onResolve({filter:/\/functions\.js$/},a=>({path:a.path,namespace:a.importer.includes('/wiki/')&&a.path==='./functions.js'?'wiki':'game'}));
        b.onResolve({filter:/\/(vars|locale|civics)\.js$/},a=>({path:a.path,namespace:'boundary'}));
        b.onLoad({filter:/.*/,namespace:'wiki'},()=>({contents:'export const infoBoxBuilder=(p,args)=>__section(args); export function subSideMenu(){};'}));
        b.onLoad({filter:/.*/,namespace:'game'},()=>({contents:'export const calcPrestige=__calc; export const vBind=options=>__widget(options); export function messageQueue(){} export function clearElement(){}'}));
        b.onLoad({filter:/.*/,namespace:'boundary'},a=>({contents:a.path.includes('vars')?'export const global=__state;':a.path.includes('locale')?'export const loc=__loc;':'export const armyRating=()=>1; export const garrisonSize=()=>0; export function soldierDeath(){}'}));
    }}]});
    const rendered=[];const loc=(key,args=[])=>{assert.ok(Object.hasOwn(strings,key),`Missing reference string ${key}`);return args.reduce((s,value,i)=>s.replaceAll(`%${i}`,String(value)),strings[key]);};
    const c={module:{exports:{}},__state:state,__calc:context.calc,__loc:loc,__widget:options=>{widget=options;},__section:args=>{sections.push(args);for(let i=1;i<=args.paragraphs;i++)loc(`wiki_${args.template}_${args.name}_para${i}`,args.para_data[i]||[]);return {append:html=>rendered.push(html)};}};
    vm.runInNewContext(out.outputFiles[0].text,c);const wiki=c.module.exports;const data=wiki.expansionReferenceData();
    assert.equal(data.tower.difficulties,15);assert.equal(data.tower.firstFloors,10);assert.equal(data.tower.lastFloors,38);
    assert.equal(data.shops.length,7);assert.equal(data.shops.find(s=>s.key==='perm').growth,2);assert.equal(data.shops.find(s=>s.key==='eclipse').growth,1.6);
    assert.equal(data.power.map(b=>b.power).join(','),'3,35,1200,500');assert.equal(data.species.added,50);
    wiki.appendExpansionReference({});wiki.skilledReferenceTable();wiki.apotheosisReferenceCalculator({append:html=>rendered.push(html)});
    assert.ok(sections.some(s=>s.name==='exp_eclipse'));assert.ok(sections.some(s=>s.name==='exp_shops'));
    assert.ok(rendered.every(html=>!html.includes('undefined')));
    assert.equal(widget.computed.projection.call({form:{cit:1000,sol:0,know:100000000,stars:10,uni:'standard'}}).supercoiled,343);
    const changelog=fs.readFileSync('src/wiki/change.js','utf8').replace(/^import .*;\n/gm,'');const history={};vm.runInNewContext(changelog.replaceAll('export const','var').replaceAll('export function','function')+';this.entries=changeList;',history);
    const version=[...fs.readFileSync('src/vars.js','utf8').matchAll(/global\['version'\] = '([^']+)'/g)].at(-1)[1];assert.equal(history.entries[0].version,version);assert.ok(history.entries.slice(0,3).every(x=>x.changes.length>0));
    for(const key of ['ex_breach_veil_warn','wiki_challenges_exp_oblivion_para2','tech_ex_veil_effect'])assert.ok(!/locks Apotheosis|locks out Apotheosis/.test(strings[key]));
    assert.ok(!/City tab|reset with your civilization/.test(strings.wiki_challenges_exp_infinite_para1));
    console.log('Passed live/wiki Apotheosis parity at all ten stars in four universes, positive Phage rewards, generated shop/power/Tower references, localization coverage, projection widget and changelog version coverage.');
})().catch(error=>{console.error(error);process.exit(1)});
