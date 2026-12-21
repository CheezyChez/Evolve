process.chdir(require('node:path').resolve(__dirname,'..'));
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const arenaSource=fs.readFileSync('src/exarena.js','utf8');
const mountSource=arenaSource.slice(arenaSource.indexOf('export function arenaMount('),arenaSource.indexOf('function draw(ctx,')).replace('export function','function');
function exerciseFrame({lite=false,animations=true,hidden=false,context=true}={}){
    let reads=0,draws=0,attached=true;
    const frames=[],nodes=[];
    const scope={global:{settings:{exAnimations:animations}},arenaOpts:{lite,fpsCap:30},W:160,H:90,loc:k=>k,bigNum:String,window:{devicePixelRatio:2},arenas:{test:{get title(){reads++;return 'Battle';},sub:'',units:[]}},requestAnimationFrame:fn=>frames.push(fn),draw(){draws++;},document:{hidden,body:{contains:()=>attached},createElement(tag){const node={style:{},setAttribute(){},offsetParent:{},clientWidth:600,getContext:()=>context?{setTransform(){}}:null};nodes.push(node);return node;}}};
    vm.runInNewContext(mountSource+';this.mount=arenaMount;',scope);
    scope.mount('test',{appendChild(){}},{});
    for(let frame=0;frame<=60;frame++)frames.shift()(frame*1000/60);
    const before=frames.length;attached=false;frames.shift()(1100);assert.equal(frames.length,before-1,'detached arenas stop scheduling');
    return {reads,draws,nodes};
}
const lite=exerciseFrame({lite:true});assert.ok(lite.reads>=6&&lite.reads<=8,`Lite summaries should respect 8 Hz: ${lite.reads}`);assert.equal(lite.draws,0);assert.equal(lite.nodes[0].style.display,'none');
for(const options of [{animations:false},{hidden:true},{context:false}]){
    const view=exerciseFrame(options);assert.ok(view.reads<=30,`inactive summaries respect frame cap: ${view.reads}`);assert.equal(view.draws,0);
}
assert.ok(exerciseFrame().draws>0,'normal animations still draw');
// Execute the actual Events view, replacing only DOM, timers and its service boundaries.
const events=fs.readFileSync('src/exevent.js','utf8');
const start=events.indexOf('let eventViewClock');
const eventSource=events.slice(start>=0?start:events.indexOf('export function drawEventTab(')).replace('export function','function');
let nextTimer=0,root=null,bindings=[],queries=0,tabPresent=true;
const intervals=new Map(),timeouts=new Map();
const tab={length:1,append(){root={offsetParent:{}};}};
const scope={net:{offset:null,busy:true},current:()=>null,state:()=>({}),loc:k=>k,sl:k=>k,xmasIcon:()=>'',exPetPanel(){},vBind:b=>bindings.push(b),clearElement(){root=null;},$:selector=>{if(selector==='#mTabEvent')return tabPresent?tab:{length:0};queries++;return [];},document:{getElementById:()=>root},setInterval(fn){const id=++nextTimer;intervals.set(id,fn);return id;},clearInterval:id=>intervals.delete(id),setTimeout(fn){const id=++nextTimer;timeouts.set(id,fn);return id;},clearTimeout:id=>timeouts.delete(id)};
vm.runInNewContext(eventSource+';this.draw=drawEventTab;',scope);
scope.draw();const staleClock=[...intervals.values()][0],staleMount=[...timeouts.values()][0];
for(let i=0;i<20;i++)scope.draw();
assert.equal(intervals.size,2,'redraw keeps only one pair of refresh intervals');assert.equal(timeouts.size,1,'redraw cancels the old pending mount');
const currentTick=bindings.at(-1).data.t;
staleClock();staleMount();assert.equal(bindings[0].data.t.n,0,'queued callbacks cannot update a replaced view');assert.equal(queries,0,'old mounts cannot bind a replacement view');
[...intervals.values()][0]();assert.equal(currentTick.n,1,'current clock still updates');
root=null;for(const fn of [...intervals.values()])fn();assert.equal(intervals.size,0,'removed views stop their timers');
tabPresent=false;scope.draw();assert.equal(timeouts.size,0,'absent tab cancels pending mounts');
console.log('Passed arena summary throttling, animation controls, missing-canvas fallback, detached frames and Events redraw/queued-callback cleanup.');
