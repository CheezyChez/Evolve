import { skilledActive } from './skilled.js';
// Expansion 3.0 core: superusers, the Trial of the Gods seal, low-FPS lite mode, offline play (service worker),
// the movable changelog, new random events (with temporary buffs) and pets.
import { global, exTrialSeal, exIsSuper, exSuperMint } from './vars.js';
import { loc } from './locale.js';
import { exHooks } from './expansion2.js';
import { messageQueue, vBind, drawPet } from './functions.js';
import { ex3 as permanentState } from './experm.js';
import { arenaOpts } from './exarena.js';
import { abyssLeave } from './extower.js';

// ------------------------------------------------------------------ save hook (called right before every save)
export function exSaveHook(){
    exTrialSeal(global);
}

// ------------------------------------------------------------------ superusers
// The first two players to reach the revised Oblivion ending (checked online with a shared counter) become superusers. Their token is
// kept in this browser and added to the end of exported save codes, never inside the save data.
const counterUrl = 'https://abacus.jasoncameron.dev/hit/evolve-fanfork-v3/first-extinction-v3021';
exHooks.exportSuffix = function(){
    if (!exIsSuper()){ return ''; }
    try { return '!EVSU.' + localStorage.getItem('evolve-su'); } catch (e){ return ''; }
};
exHooks.onExtinction = function(){
    if (exIsSuper() || global.stats['ex_su_ext_done']){ return; }
    global.stats['ex_su_ext_pending'] = 1;
};
let superBusy = false;
function superCheck(){
    if (superBusy){ return; }
    if (!global.stats['ex_su_ext_pending'] || global.stats['ex_su_ext_done'] || exIsSuper()){ return; }
    if (typeof fetch !== 'function' || (typeof navigator !== 'undefined' && navigator.onLine === false)){ return; }
    superBusy = true;
    fetch(counterUrl, { cache: 'no-store' }).then(r => r.json()).then(function(j){
        let n = Number(j && j.value);
        if (!isFinite(n) || n <= 0){ return; }
        global.stats['ex_su_ext_done'] = 1;
        delete global.stats['ex_su_ext_pending'];
        if (n <= 2){
            let id = '';
            let chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
            for (let i = 0; i < 16; i++){ id += chars[Math.floor(Math.random() * chars.length)]; }
            try { localStorage.setItem('evolve-su', exSuperMint(id)); } catch (e){}
            messageQueue(loc('ex3_super_granted',[n]),'special',true,['achievements']);
        }
    }).catch(function(){ /* offline: try again later */ }).finally(function(){ superBusy = false; });
}
export function exSuper(){ return exIsSuper(); }

// ------------------------------------------------------------------ lite mode (pictures off when the game is slow)
let fps = { frames: 0, start: 0, slow: 0, auto: typeof navigator !== 'undefined' && /CrOS/.test(navigator.userAgent) };
function applyLite(on){
    arenaOpts.lite = on;
    $('body').toggleClass('ex-lite', on);
}
export function exLiteSet(mode){
    global.settings['exLite'] = mode;
    applyLite(mode === 'on' || (mode === 'auto' && fps.auto));
}
exHooks.liteApply = function(){ exLiteSet(global.settings['exLite'] || 'auto'); };
function fpsWatch(now){
    requestAnimationFrame(fpsWatch);
    if (document.hidden){ fps.start = 0; return; }
    if (!fps.start){ fps.start = now; fps.frames = 0; return; }
    fps.frames++;
    if (now - fps.start >= 2000){
        let rate = fps.frames * 1000 / (now - fps.start);
        fps.start = now; fps.frames = 0;
        if ((global.settings['exLite'] || 'auto') !== 'auto' || fps.auto){ return; }
        fps.slow = rate < 22 ? fps.slow + 1 : 0;
        if (fps.slow >= 3){
            fps.auto = true;
            applyLite(true);
            messageQueue(loc('ex3_lite_on'),'warning',false,['events']);
        }
    }
}

// ------------------------------------------------------------------ styles
const css = `
#mainTabs > nav li.ex-hidden-tab { display: none !important; }
#mainTabs .tabs ul { display: flex; flex-wrap: wrap; flex-shrink: 1; min-width: 0; }
#mainTabs > nav.tabs li > a { padding-left: .75em; padding-right: .75em; }
#mTabTrial, #mTabMap, #mTabEvent { height: calc(100vh - 7.5rem); overflow-y: auto; overflow-x: hidden; scrollbar-width: thin; padding-bottom: 3rem; }
#exEclipse, #arpaExVoid, #arpaExAltar { padding-bottom: 3rem; }
.ex-card.ex-can { border-color: #2fbf71 !important; box-shadow: inset 0 0 0 1px rgba(47,191,113,.45); }
.ex-card.ex-can .button { border-color: currentColor; }
.ex-card.ex-cant { opacity: .6; border-style: dashed !important; }
.ex-card.ex-cant .button { opacity: .5; }
.ex-card.ex-maxed { border-color: #d4af37 !important; }
.ex-card.ex-maxed .button { color: #d4af37 !important; }
.ex-card .ex-need { color: #e05555; font-size: .8rem; }
.arpaProject .buy .button.ex-arpa-can { opacity: 1; }
.arpaProject .buy .button.ex-arpa-cant { opacity: .5 !important; }
.main .resTabs > section { padding-bottom: 6rem; }
#popper.ex-sticky { pointer-events: auto; max-height: 70vh; overflow-y: auto; }
body.ex-lite svg, body.ex-lite img, body.ex-lite canvas, body.ex-lite .ex-art, body.ex-lite .ex-banner, body.ex-lite svg.ex-icon, body.ex-lite .ex-pic, body.ex-lite #playerPet svg { display: none !important; }
body.ex-lite .ex-pyr-map svg { display: block !important; }
.ex-ach-failed { color: #d9534f; border-color: #d9534f !important; }
.ex-ach-locked { opacity: .45; filter: grayscale(1); }
.achievement .ex-ach-pct { display: block; width: auto; font-size: .75rem; }
.achievement .ex-ach-bar { display: block; width: 100%; max-width: 20rem; }
.ex-ach-bar { display: block; height: .35rem; background: rgba(128,128,128,.35); border-radius: 3px; overflow: hidden; margin-top: .15rem; }
.ex-ach-bar > span { display: block; height: 100%; background: #c9a43b; }
`;
function injectCss(){
    if (document.getElementById('ex3css')){ return; }
    let st = document.createElement('style');
    st.id = 'ex3css';
    st.textContent = css;
    document.head.appendChild(st);
}

// ------------------------------------------------------------------ offline play
function registerOffline(){
    try {
        if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')){
            navigator.serviceWorker.register('sw.js').catch(function(){});
        }
    } catch (e){}
}

// ------------------------------------------------------------------ temporary buffs (from random events)
function evState(){
    if (!global.race['ex_ev'] || typeof global.race.ex_ev !== 'object'){
        global.race['ex_ev'] = { t: 999, m: 850, buffs: [] };
    }
    let e = global.race.ex_ev;
    if (!Array.isArray(e.buffs)){ e.buffs = []; }
    return e;
}
function buff(kind, val, days){
    evState().buffs.push({ k: kind, v: val, d: days });
}
function buffBonus(kind){
    let e = global.race && global.race['ex_ev'];
    if (!e || !Array.isArray(e.buffs)){ return 0; }
    return e.buffs.reduce((t, b) => t + (b.k === kind ? b.v : 0), 0);
}

// ------------------------------------------------------------------ pets
// Up to two pets at a time (the original cat or dog counts as one). Rename them in the Events tab.
export const exPetTypes = {
    parrot:     { kind: 'know',    val: 2, col: '#2ecc71' },
    hamster:    { kind: 'food',    val: 3, col: '#e0a96d' },
    turtle:     { kind: 'storage', val: 3, col: '#5d8a3a' },
    fox:        { kind: 'tax',     val: 3, col: '#e67e22' },
    owl:        { kind: 'know',    val: 3, col: '#8d6e63' },
    horse:      { kind: 'army',    val: 3, col: '#795548' },
    bunny:      { kind: 'growth',  val: 4, col: '#f5f5f5' },
    dragonling: { kind: 'army',    val: 2, also: { tax: 2 }, col: '#c0392b' },
    slime:      { kind: 'minmorale', val: 2, col: '#7cc06a' },
    axolotl:    { kind: 'morale',  val: 2, col: '#f8a5c2' },
    penguin:    { kind: 'storage', val: 2, also: { food: 2 }, col: '#2c3e50' },
    raccoon:    { kind: 'tax',     val: 2, also: { storage: 2 }, col: '#7f8c8d' }
};
function pets(){
    if (!global.race['ex_pets'] || !Array.isArray(global.race.ex_pets)){ global.race['ex_pets'] = []; }
    return global.race.ex_pets;
}
export function exPetCount(){
    return pets().length + (global.race['pet'] ? 1 : 0);
}
function adopt(type){
    if (exPetCount() >= 2){ return false; }
    pets().push({ type: type, name: loc(`ex3_pet_${type}_name${Math.floor(Math.random() * 3)}`) });
    return true;
}
export function exPetRelease(i){
    pets().splice(i, 1);
}
export function exPetRename(i, name){
    name = String(name || '').replace(/[<>&"'`]/g, '').trim().slice(0, 24);
    if (!name){ return; }
    if (i === 'orig'){ if (global.race['pet']){ global.race.pet.custom = name; drawPet(); } }
    else if (pets()[i]){ pets()[i].name = name; }
}
function petBonus(kind){
    let total = buffBonus(kind);
    if (!global.race || !Array.isArray(global.race['ex_pets'])){ return total; }
    global.race.ex_pets.forEach(function(p){
        let t = exPetTypes[p.type];
        if (!t){ return; }
        if (t.kind === kind){ total += t.val; }
        if (t.also && t.also[kind]){ total += t.also[kind]; }
    });
    return total;
}
exHooks.petBonus = petBonus;

export function exPetIcon(type, size){
    size = size || 40;
    let t = exPetTypes[type] || { col: '#999' };
    let c = t.col;
    let body = {
        parrot: `<ellipse cx="32" cy="36" rx="11" ry="15" fill="${c}"/><circle cx="32" cy="20" r="9" fill="${c}"/><path d="M39 20 l8 3 -8 3z" fill="#f1c40f"/><circle cx="34" cy="18" r="2" fill="#222"/><path d="M26 48 l-4 10 M36 48 l2 10" stroke="#e74c3c" stroke-width="3"/>`,
        hamster: `<ellipse cx="32" cy="38" rx="17" ry="14" fill="${c}"/><circle cx="22" cy="26" r="5" fill="${c}"/><circle cx="42" cy="26" r="5" fill="${c}"/><circle cx="27" cy="36" r="2" fill="#222"/><circle cx="37" cy="36" r="2" fill="#222"/><ellipse cx="32" cy="41" rx="3" ry="2" fill="#f8a5c2"/>`,
        turtle: `<ellipse cx="32" cy="38" rx="18" ry="12" fill="${c}"/><path d="M20 36 h24 M26 30 l6 14 6-14" stroke="#3d5c24" stroke-width="2" fill="none"/><circle cx="52" cy="38" r="5" fill="#8bc34a"/><circle cx="54" cy="37" r="1" fill="#222"/>`,
        fox: `<path d="M16 22 l6 14 h20 l6-14 -10 8 h-12z" fill="${c}"/><path d="M22 36 q10 16 20 0z" fill="#fff"/><circle cx="27" cy="34" r="2" fill="#222"/><circle cx="37" cy="34" r="2" fill="#222"/><circle cx="32" cy="42" r="2" fill="#222"/>`,
        owl: `<ellipse cx="32" cy="36" rx="15" ry="17" fill="${c}"/><circle cx="26" cy="30" r="6" fill="#fff"/><circle cx="38" cy="30" r="6" fill="#fff"/><circle cx="26" cy="30" r="3" fill="#222"/><circle cx="38" cy="30" r="3" fill="#222"/><path d="M30 37 l2 4 2-4z" fill="#f1c40f"/><path d="M18 20 l6 4 M46 20 l-6 4" stroke="${c}" stroke-width="4"/>`,
        horse: `<path d="M18 50 l4-22 c2-8 12-12 20-8 l6 6 -4 4 -6-2 -2 22z" fill="${c}"/><path d="M30 22 q-6 4 -8 14" stroke="#3e2723" stroke-width="3" fill="none"/><circle cx="40" cy="24" r="1.5" fill="#222"/>`,
        bunny: `<ellipse cx="32" cy="40" rx="13" ry="12" fill="${c}" stroke="#ccc"/><ellipse cx="26" cy="20" rx="4" ry="11" fill="${c}" stroke="#ccc"/><ellipse cx="38" cy="20" rx="4" ry="11" fill="${c}" stroke="#ccc"/><circle cx="28" cy="38" r="2" fill="#222"/><circle cx="36" cy="38" r="2" fill="#222"/><circle cx="32" cy="43" r="1.6" fill="#f8a5c2"/>`,
        dragonling: `<path d="M14 30 q10-14 18 0 q8-14 18 0 l-8 4 h-20z" fill="#8e2a1f"/><ellipse cx="32" cy="40" rx="12" ry="10" fill="${c}"/><path d="M26 30 l-3-6 M38 30 l3-6" stroke="#f1c40f" stroke-width="2"/><circle cx="28" cy="38" r="2" fill="#f1c40f"/><circle cx="36" cy="38" r="2" fill="#f1c40f"/>`,
        slime: `<path d="M14 48 q0-26 18-26 q18 0 18 26z" fill="${c}" opacity=".9"/><circle cx="27" cy="38" r="2.5" fill="#222"/><circle cx="38" cy="38" r="2.5" fill="#222"/><path d="M28 44 q4 3 8 0" stroke="#222" stroke-width="1.5" fill="none"/>`,
        axolotl: `<ellipse cx="32" cy="38" rx="16" ry="10" fill="${c}"/><path d="M16 32 l-6-4 M16 36 l-7 0 M16 40 l-6 4 M48 32 l6-4 M48 36 l7 0 M48 40 l6 4" stroke="#e84393" stroke-width="2"/><circle cx="27" cy="36" r="2" fill="#222"/><circle cx="37" cy="36" r="2" fill="#222"/><path d="M29 41 q3 2 6 0" stroke="#222" stroke-width="1.2" fill="none"/>`,
        penguin: `<ellipse cx="32" cy="36" rx="13" ry="18" fill="${c}"/><ellipse cx="32" cy="40" rx="8" ry="12" fill="#fff"/><circle cx="28" cy="26" r="1.8" fill="#fff"/><circle cx="36" cy="26" r="1.8" fill="#fff"/><path d="M30 30 l2 3 2-3z" fill="#f39c12"/>`,
        raccoon: `<ellipse cx="32" cy="36" rx="15" ry="13" fill="${c}"/><path d="M20 32 h24 v6 h-24z" fill="#222"/><circle cx="27" cy="35" r="2" fill="#fff"/><circle cx="37" cy="35" r="2" fill="#fff"/><path d="M20 24 l4 6 M44 24 l-4 6" stroke="${c}" stroke-width="5"/>`
    }[type] || '';
    return `<svg class="ex-art" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="#2b3a2b"/>${body}</svg>`;
}

// Pets panel (shown in the Events tab)
let petUid = 0;
export function exPetPanel(parent){
    if (!global.race || global.race.species === 'protoplasm'){ return; }
    let id = `exPets${++petUid}`;
    parent.append(`<div id="${id}" style="margin-top:1rem">
        <h3 class="has-text-warning">${loc('ex3_pets_title')}</h3>
        <div class="has-text-advanced">${loc('ex3_pets_desc')}</div>
        <div v-if="!list().length" class="has-text-advanced" style="margin:.3rem 0">${loc('ex3_pets_none')}</div>
        <div style="display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.3rem">
            <div v-for="p in list()" :key="p.i" style="display:flex;gap:.5rem;align-items:center;border:1px solid rgba(128,128,128,.4);border-radius:6px;padding:.4rem;min-width:16rem">
                <span v-html="p.icon"></span>
                <div style="flex:1">
                    <div class="has-text-warning">{{ p.name }} <span class="has-text-advanced">({{ p.kind }})</span></div>
                    <div>{{ p.desc }}</div>
                    <div style="display:flex;gap:.25rem;margin-top:.2rem">
                        <input class="input is-small" style="width:8rem" maxlength="24" :placeholder="p.name" v-model="names[p.i]">
                        <button v-if="p.i !== 'orig'" class="button is-small" @click="pet(p.i)">Pet</button>
                        <button class="button is-small" @click="rename(p.i)">${loc('ex3_pet_rename')}</button>
                        <button v-if="p.i !== 'orig'" class="button is-small is-outlined" @click="release(p.i)">${loc('ex3_pet_release')}</button>
                    </div>
                </div>
            </div>
        </div>
    </div>`);
    let tick = { n: 0 };
    vBind({
        el: `#${id}`,
        data: { t: tick, names: { orig: '', 0: '', 1: '' } },
        methods: {
            list(){
                this.t.n;
                let out = [];
                if (global.race['pet']){
                    let pt = global.race.pet.type;
                    out.push({ i: 'orig', icon: `<span style="font-size:2rem">${pt === 'cat' ? '🐈' : '🐕'}</span>`, kind: loc(`ex3_pet_kind_${pt}`),
                        name: global.race.pet.custom || loc(`event_${pt}_name${global.race.pet.name}`), desc: loc('ex3_pet_orig_desc') });
                }
                pets().forEach(function(p, i){
                    let t = exPetTypes[p.type] || {};
                    let desc = loc(`ex_bonus_${t.kind}`,[t.val]) + (t.also ? ' ' + Object.keys(t.also).map(k => loc(`ex_bonus_${k}`,[t.also[k]])).join(' ') : '');
                    out.push({ i: i, icon: exPetIcon(p.type, 44), kind: loc(`ex3_pet_kind_${p.type}`), name: p.name, desc: desc });
                });
                return out;
            },
            pet(i){ let p = pets()[i]; if (p){ p.petted = (p.petted || 0) + 1; messageQueue(`${p.name} enjoys your company.`, 'success', false, ['events']); } },
            rename(i){ exPetRename(i, this.names[i]); this.names[i] = ''; this.t.n++; },
            release(i){ exPetRelease(i); this.t.n++; }
        }
    });
}

// ------------------------------------------------------------------ random events
// Extra events run on their own timers, so the original events keep their normal frequency.
function res(name, amount){
    let r = global.resource[name];
    if (!r || !r.display){ return 0; }
    let max = r.max > 0 ? r.max : Infinity;
    let before = r.amount;
    r.amount = Math.max(0, Math.min(max, r.amount + amount));
    return Math.round(r.amount - before);
}
function resPct(name, pct){
    let r = global.resource[name];
    if (!r || !r.display){ return 0; }
    let base = r.max > 0 ? r.max : Math.max(r.amount, 100);
    return res(name, base * pct);
}
function pick(list){ return list[Math.floor(Math.random() * list.length)]; }
const civRes = ['Lumber','Stone','Furs','Copper','Iron','Aluminium','Cement','Coal'];

export const exMinorEvents = {
    squirrel_tax(){ return loc('ex3_ev_squirrel_tax'); },
    sandwich(){ let n = resPct('Knowledge', 0.03); return loc('ex3_ev_sandwich',[n.toLocaleString()]); },
    bard(){ buff('tax', 1, 10); return loc('ex3_ev_bard'); },
    goose(){ buff('morale', 2, 5); return loc('ex3_ev_goose'); },
    pet_rock(){ return loc('ex3_ev_pet_rock'); },
    hotdog(){ let n = resPct('Knowledge', 0.02); return loc('ex3_ev_hotdog',[n.toLocaleString()]); },
    hammers(){ let r = pick(['Iron','Copper','Stone']); let n = resPct(r, 0.05); return loc('ex3_ev_hammers',[n.toLocaleString(), global.resource[r] ? global.resource[r].name : r]); },
    duck_cloud(){ buff('morale', 1, 8); return loc('ex3_ev_duck_cloud'); },
    penguins(){ return loc('ex3_ev_penguins'); },
    pushups(){ buff('army', 2, 10); return loc('ex3_ev_pushups'); },
    revolving(){ return loc('ex3_ev_revolving'); },
    tuesday(){ return loc('ex3_ev_tuesday'); },
    fake_map(){ let n = -res('Money', -Math.min(global.resource.Money ? global.resource.Money.amount * 0.02 : 0, 1e9)); return loc('ex3_ev_fake_map',[n.toLocaleString()]); },
    sourdough(){ buff('food', 2, 10); return loc('ex3_ev_sourdough'); },
    potato(){ let n = resPct('Food', 0.1); return loc('ex3_ev_potato',[n.toLocaleString()]); },
    chairs(){ let n = -res('Lumber', -(global.resource.Lumber ? global.resource.Lumber.amount * 0.03 : 0)); return loc('ex3_ev_chairs',[n.toLocaleString()]); },
    toast(){ let n = resPct('Knowledge', 0.04); return loc('ex3_ev_toast',[n.toLocaleString()]); },
    owl_mail(){ return loc('ex3_ev_owl_mail'); },
    socks(){ buff('morale', 3, 4); return loc('ex3_ev_socks'); },
    toaster(){ buff('growth', 3, 6); return loc('ex3_ev_toaster'); },
    stray(){
        let type = pick(Object.keys(exPetTypes));
        if (adopt(type)){ return loc('ex3_ev_stray',[loc(`ex3_pet_kind_${type}`), pets()[pets().length - 1].name]); }
        return loc('ex3_ev_stray_full',[loc(`ex3_pet_kind_${type}`)]);
    }
};
export const exMajorEvents = {
    gold_meteor(){ let n = resPct('Money', 0.15); return loc('ex3_ev_gold_meteor',[n.toLocaleString()]); },
    invention_fair(){ let n = resPct('Knowledge', 0.2); return loc('ex3_ev_invention_fair',[n.toLocaleString()]); },
    bumper_harvest(){ let n = resPct('Food', 0.5); buff('food', 5, 15); return loc('ex3_ev_bumper_harvest',[n.toLocaleString()]); },
    stock_boom(){ buff('tax', 10, 30); return loc('ex3_ev_stock_boom'); },
    frog_plague(){ buff('food', -8, 15); return loc('ex3_ev_frog_plague'); },
    alignment(){ buff('storage', 8, 20); buff('tax', 5, 20); buff('food', 5, 20); return loc('ex3_ev_alignment'); },
    sinkhole(){ let r = pick(civRes); let n = -res(r, -(global.resource[r] ? global.resource[r].amount * 0.1 : 0)); return loc('ex3_ev_sinkhole',[n.toLocaleString(), global.resource[r] ? global.resource[r].name : r]); },
    recruits(){
        let g = global.civic && global.civic.garrison;
        if (!g || !g.display){ return loc('ex3_ev_parade'); }
        let n = Math.max(0, Math.min(Math.ceil(g.max * 0.1), g.max - g.workers));
        g.workers += n;
        return loc('ex3_ev_recruits',[n]);
    },
    tourists(){ let a = resPct('Money', 0.08); let b = resPct('Knowledge', 0.08); return loc('ex3_ev_tourists',[a.toLocaleString(), b.toLocaleString()]); },
    strike(){ buff('tax', -5, 10); buff('morale', -3, 10); return loc('ex3_ev_strike'); },
    genius(){ buff('know', 8, 25); return loc('ex3_ev_genius'); },
    festival(){ buff('morale', 6, 12); buff('growth', 10, 12); return loc('ex3_ev_festival'); }
};

function eventTick(){
    if (skilledActive()){ return; }
    if (!global.race || global.race.species === 'protoplasm' || !global.resource[global.race.species]){ return; }
    let e = evState();
    // buffs wear off
    e.buffs.forEach(b => b.d--);
    e.buffs = e.buffs.filter(b => b.d > 0);
    if (Math.floor(Math.random() * (e.t + 1)) === 0){
        let keys = Object.keys(exMajorEvents);
        let msg = exMajorEvents[pick(keys)]();
        messageQueue(msg,'caution',false,['events','major_events']);
        e.t = 999;
    }
    else { e.t--; }
    if (Math.floor(Math.random() * (e.m + 1)) === 0){
        let keys = Object.keys(exMinorEvents);
        if (exPetCount() >= 2){ keys = keys.filter(k => k !== 'stray'); }
        let msg = exMinorEvents[pick(keys)]();
        messageQueue(msg,false,false,['events','minor_events']);
        e.m = 850;
    }
    else { e.m--; }
}

function prestigeSidebar(){
    if (!$('#resources').length || $('#exPrestigeResources').length){ return; }
    permanentState();
    $('#resources').append('<div id="exPrestigeResources"><div v-for="r in currencies()" :key="r.key"><span>{{ r.name }}</span> <span class="has-text-warning">{{ r.amount }}</span></div></div>');
    vBind({
        el: '#exPrestigeResources',
        data: { stats: global.stats, portal: global.portal },
        methods: {
            currencies(){
                let s = this.stats.ex3;
                let result = ['sigils','shards','relics','seals'].filter(k => s[k] > 0).map(k => ({ key: k, name: loc(`ex3_cur_${k}`), amount: Math.floor(s[k]).toLocaleString() }));
                let temple = this.portal.ex_eclipse;
                if (temple && temple.stones > 0){ result.push({ key: 'stones', name: loc('ex3_cur_stones'), amount: Math.floor(temple.stones).toLocaleString() }); }
                return result;
            }
        }
    });
}
// ------------------------------------------------------------------ init / daily
export function exCoreInit(){
    let persistent = permanentState();
    if (!(persistent.void_revision >= 2)){
        persistent.void_revision = 2;
        if (global.tech.oblivion >= 4){
            if (global.eden.ex_abyss){ abyssLeave(); }
            global.tech.oblivion = 1;
            delete global.tech.descent;
            delete global.tech.obl_up;
            ['void_anchor','entropy_siphon','bone_cathedral','doom_engine','ex_abyss','containment_spire','singularity_lens'].forEach(key => { delete global.eden[key]; });
            if (global.eden.apotheosis){ global.eden.apotheosis.count = 0; }
            if (global.resource.Blessed_Essence){ global.resource.Blessed_Essence.amount = Math.max(1,global.resource.Blessed_Essence.amount); global.resource.Blessed_Essence.display = true; }
            if (global.settings.eden){ global.settings.eden.wastes = false; global.settings.eden.heart = false; global.settings.eden.threshold = true; global.settings.eden.void = false; }
            setTimeout(function(){
                messageQueue('Oblivion has been rebuilt. Your expedition returns to the threshold, and Apotheosis remains available. Permanent Abyss Shards and upgrades are preserved.', 'warning', true, ['progress']);
                if (exHooks.renderOblivion){ exHooks.renderOblivion(); }
            }, 0);
        }
    }
    injectCss();
    prestigeSidebar();
    registerOffline();
    if (!global.settings['exLite']){ global.settings['exLite'] = 'auto'; }
    exLiteSet(global.settings.exLite);
    requestAnimationFrame(fpsWatch);
    if (global.race && global.race['ex_tainted_msg']){
        delete global.race['ex_tainted_msg'];
        setTimeout(function(){ messageQueue(loc('ex3_trial_voided'),'danger',true,['progress']); }, 1500);
    }
    setTimeout(superCheck, 5000);
}
let dayCount = 0;
export function exCoreDaily(){
    eventTick();
    prestigeSidebar();
    if (exHooks.skillStatus){ exHooks.skillStatus(); }
    dayCount++;
    if (dayCount % 10 === 0 && exHooks.trackAchievements){ exHooks.trackAchievements(); }
    if (dayCount % 120 === 0){ superCheck(); }
}
