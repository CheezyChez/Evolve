// Expansion 3.0 battle content, all fought in the top-down arena (exarena.js):
//  - Tower of Hell: 15 difficulties, one completion per run, rewards (prestige) only when you finish
//  - The Abyss (Oblivion): an endless purple raid, every floor gives Abyss Shards (Void Powers)
//  - Eclipse Temple (after bribing the Sphinx): unkillable golems climb endless floors for Eclipse Stones
//  - The Pyramid (after Eclipse floor 50): a random maze with an undead Pharaoh in the middle (a new reset)
//  - The Spire: a top-down map of your mechs fighting the floor guardian
import { global } from './vars.js';
import { loc } from './locale.js';
import { vBind, messageQueue } from './functions.js';
import { armyRating, soldierDeath } from './civics.js';
import { exFreeSoldiers } from './exbattle.js';
import { exHooks, exStarGain, towerHooks } from './expansion2.js';
import { ex3, exLevel, exPermBonus, exShopPanel } from './experm.js';
import { arenaCreate, arenaGet, arenaRemove, arenaAddAllies, arenaAddEnemies, arenaAlive, arenaHp, arenaWounded,
    arenaMount, arenaTerrain, arenaBanner, arenaClearSide, W, H } from './exarena.js';

// Late-bound hooks (set by portal.js / achieve.js / resets.js so this file doesn't import them)
export { towerHooks };

function stars(){ return Math.max(1, towerHooks.alevel() || 1); }
function rand(a, b){ return a + Math.random() * (b - a); }
function fmt(v){
    v = Math.round(v || 0);
    if (v >= 1e12){ return (v / 1e12).toFixed(2) + 'T'; }
    if (v >= 1e9){ return (v / 1e9).toFixed(2) + 'B'; }
    if (v >= 1e6){ return (v / 1e6).toFixed(2) + 'M'; }
    return v.toLocaleString();
}

// ------------------------------------------------------------------ soldiers
function perSoldier(){
    if (!global.civic || !global.civic.garrison){ return 1; }
    return Math.max(1, armyRating(100, 'army', 0) / 100);
}
function soldierStats(mode){
    let rating = perSoldier();
    let dmgUp = 1 + exPermBonus(mode === 'abyss' ? 'abyss_dmg' : 'tower_dmg') / 100;
    let hpUp = 1 + exPermBonus(mode === 'abyss' ? 'abyss_hp' : 'tower_hp') / 100;
    let spd = 1 + exPermBonus('tower_speed') / 100;
    return {
        power: rating * dmgUp, hp: 100 * (1 + 0.5 * Math.log(1 + rating)) * hpUp,
        rate: 1.2 * spd, range: 34, speed: 14 * spd, kind: 'soldier', ai: 'kite'
    };
}
function deploy(st, n){
    n = Math.floor(Math.min(Number(n) || 0, exFreeSoldiers()));
    if (n <= 0){ return 0; }
    global.civic.garrison.workers -= n;
    st.deployed += n;
    return n;
}
// Survivors go home (wounded ones arrive wounded)
function recall(st, a){
    let back = st.deployed;
    let wounded = a ? Math.min(back, arenaWounded(a)) : 0;
    if (back > 0 && global.civic && global.civic.garrison){
        global.civic.garrison.workers = Math.min(global.civic.garrison.max,global.civic.garrison.workers + back);
        global.civic.garrison.wounded = Math.min(global.civic.garrison.workers, (global.civic.garrison.wounded || 0) + wounded);
    }
    st.deployed = 0;
}
function soldierLost(st, n){
    n = Math.min(n, st.deployed);
    st.deployed -= n;
    let saved = Math.round(n * Math.min(0.6, exPermBonus('tower_save') / 100));
    let died = n - saved;
    if (saved > 0 && global.civic && global.civic.garrison){
        global.civic.garrison.workers = Math.min(global.civic.garrison.max,global.civic.garrison.workers + saved);
        global.civic.garrison.wounded = Math.min(global.civic.garrison.workers, (global.civic.garrison.wounded || 0) + saved);
    }
    if (died > 0){ soldierDeath(died,true); }
    global.stats['ex_battle_dead'] = (global.stats['ex_battle_dead'] || 0) + died;
}

// ------------------------------------------------------------------ enemy roster
const roster = {
    imp:    { ai: 'ranged', range: 40, rate: 0.7, speed: 9,  hp: 1,   dmg: 1,   r: 3 },
    hound:  { ai: 'melee',  range: 4,  rate: 1.4, speed: 26, hp: 0.7, dmg: 0.6, r: 2.6 },
    brute:  { ai: 'melee',  range: 4,  rate: 0.6, speed: 7,  hp: 3,   dmg: 2.2, r: 4.2, special: 'slam' },
    wraith: { ai: 'ranged', range: 60, rate: 0.4, speed: 11, hp: 0.8, dmg: 1.5, r: 3, special: 'snipe' },
    shade:  { ai: 'ranged', range: 45, rate: 0.8, speed: 12, hp: 0.9, dmg: 1,   r: 3 },
    stalker:{ ai: 'melee',  range: 4,  rate: 1.6, speed: 30, hp: 0.7, dmg: 0.7, r: 2.6 },
    mummy:  { ai: 'melee',  range: 4,  rate: 0.8, speed: 8,  hp: 1.6, dmg: 1.2, r: 3.2 },
    scarab: { ai: 'melee',  range: 4,  rate: 1.5, speed: 20, hp: 0.6, dmg: 0.6, r: 2.4 }
};
function spawnFoes(a, kinds, count, hp, dmg){
    for (let i = 0; i < count; i++){
        let k = kinds[i % kinds.length];
        let r = roster[k];
        arenaAddEnemies(a, { n: 1, kind: k, ai: r.ai, range: r.range, rate: r.rate, speed: r.speed, hp: hp * r.hp, power: dmg * r.dmg, r: r.r, special: r.special || null });
    }
}
// what each named boss looks like
const lordLook = { 1: 'brute', 2: 'beast', 3: 'beast', 4: 'hound', 5: 'golem', 6: 'elemental', 7: 'skeleton', 8: 'eye', 9: 'dragon', 10: 'wraith', 11: 'skeleton', 12: 'golem', 13: 'demon', 14: 'tentacle', 15: 'demon' };
const spireLook = { fire_elm: 'elemental', water_elm: 'elemental', rock_golem: 'golem', bone_golem: 'skeleton', mech_dino: 'dragon', plant: 'plant', crazed: 'demon', minotaur: 'beast',
    ooze: 'ooze', frost_giant: 'golem', dragon: 'dragon', mech_dragon: 'dragon', construct: 'golem', beholder: 'eye', worm: 'serpent', hydra: 'serpent', colossus: 'golem', lich: 'skeleton',
    djinni: 'elemental', snake: 'serpent', manticore: 'beast', fiend: 'demon', medusa: 'serpent', ettin: 'brute', faceless: 'tentacle', enchanted: 'wraith', gargoyle: 'golem', chimera: 'beast',
    gorgon: 'serpent', kraken: 'tentacle', homunculus: 'imp', giant_chicken: 'chicken', skeleton_pack: 'skeleton' };
const spireColor = { fire_elm: '#ff6a1a', water_elm: '#3a8ad8', ooze: '#7cc06a', frost_giant: '#9fd3f0', plant: '#3f8a3a', djinni: '#7a5ad8', bone_golem: '#e8e2d0', mech_dino: '#7f8c9a', mech_dragon: '#7f8c9a', construct: '#b08d57', kraken: '#3a5a8a', giant_chicken: '#e8e2d0' };
function spawnBoss(a, opts){
    arenaAddEnemies(a, Object.assign({ n: 1, boss: true, r: 7, spawn: 'right' }, opts));
}

// ------------------------------------------------------------------ Tower of Hell
export const towerMax = 15;
export function towerFloors(d){ return 8 + d * 2; }
function towerEnemyHp(d, f){ return 350 * (2.3 ** (d - 1)) * (1.07 ** (f - 1)); }
function towerEnemyDmg(d, f){ return 18 * (1.3 ** (d - 1)) * (1.03 ** (f - 1)); }

export function towerState(){
    if (!global.portal){ return null; }
    if (!global.portal['ex_toh'] || typeof global.portal.ex_toh !== 'object'){
        global.portal['ex_toh'] = { diff: 0, floor: 0, deployed: 0, done: 0, auto: true, send: 50, pick: 1, log: '' };
    }
    let st = global.portal.ex_toh;
    ['diff','floor','deployed','done','send','pick'].forEach(function(k){ if (typeof st[k] !== 'number'){ st[k] = 0; } });
    if (!st.pick){ st.pick = 1; }
    return st;
}
export function towerUnlocked(d){
    return global.tech['hell_tower'] >= 1 && (d === 1 || ex3().toh_best >= d - 1);
}
export function towerStart(d){
    let st = towerState();
    if (!st || st.diff || st.done || !towerUnlocked(d)){ return false; }
    st.diff = d; st.floor = 1; st.log = '';
    startTowerArena(st);
    return true;
}
function startTowerArena(st){
    let a = arenaCreate('tower', {
        theme: 'tower', title: loc('ex3_toh_title',[st.diff, st.floor, towerFloors(st.diff)]),
        terrain: arenaTerrain('tower', st.diff * 131 + st.floor, { n: 6 }),
        onUnitLost(side, n){ if (side === 'ally'){ soldierLost(st, n); } },
        onStep: towerStep
    });
    spawnTowerFloor(a, st);
    if (st.deployed > 0){
        // soldiers already in the tower (after loading a save) come back in
        arenaAddAllies(a, Object.assign({ n: st.deployed }, soldierStats('tower')));
    }
    return a;
}
function spawnTowerFloor(a, st){
    let d = st.diff, f = st.floor;
    let hp = towerEnemyHp(d, f), dmg = towerEnemyDmg(d, f);
    let count = Math.min(14, 3 + Math.floor(f / 3) + Math.floor(d / 3));
    let last = f >= towerFloors(d);
    let boss = f % 5 === 0 || last;
    spawnFoes(a, f % 2 ? ['imp','hound','imp','brute','wraith'] : ['hound','imp','wraith','hound','brute'], boss ? Math.max(2, count - 3) : count, hp, dmg);
    if (boss){
        let ranged = (f / 5) % 2 === 1 || last;
        spawnBoss(a, {
            kind: 'demon', look: last ? lordLook[d] : 'demon', label: loc(last ? `ex3_toh_lord${d}` : 'ex3_toh_warden'),
            ai: ranged ? 'ranged' : 'melee', range: ranged ? 55 : 5, rate: ranged ? 0.8 : 1.1, speed: ranged ? 8 : 16,
            hp: hp * (last ? 30 : 12), power: dmg * 2.5, special: ranged ? ['volley','snipe','volley'] : ['dash','slam','dash']
        });
    }
    a.title = loc('ex3_toh_title',[d, f, towerFloors(d)]);
    arenaBanner(a, boss ? loc(last ? 'ex3_toh_banner_lord' : 'ex3_toh_banner_boss') : loc('ex3_floor_n',[f]), 2);
}
function towerStep(a, dt){
    let st = towerState();
    if (!st || !st.diff){ return; }
    autoReinforce(a, st, 'tower', dt);
    if (a.pause > 0){ return; }
    if (arenaAlive(a, 'enemy') === 0){
        if (st.floor >= towerFloors(st.diff)){
            towerComplete(a, st);
            return;
        }
        st.floor++;
        a.pause = 1.5;
        spawnTowerFloor(a, st);
    }
    a.sub = loc('ex3_arena_sub',[fmt(arenaAlive(a, 'ally')), fmt(arenaAlive(a, 'enemy'))]);
}
function autoReinforce(a, st, mode, dt){
    st._t = (st._t || 0) + dt;
    if (st.auto && st._t >= 1){
        st._t = 0;
        let n = deploy(st, exFreeSoldiers());
        if (n > 0){ arenaAddAllies(a, Object.assign({ n: n }, soldierStats(mode))); }
    }
}
export function towerSend(n){
    let st = towerState();
    if (!st || !st.diff){ return 0; }
    let a = arenaGet('tower') || startTowerArena(st);
    let sent = deploy(st, n);
    if (sent > 0){ arenaAddAllies(a, Object.assign({ n: sent }, soldierStats('tower'))); }
    return sent;
}
export function towerRetreat(){
    let st = towerState();
    if (!st || !st.diff){ return; }
    let a = arenaGet('tower');
    recall(st, a);
    if (a){ arenaClearSide(a, 'ally'); }
}
export function towerAbandon(){
    let st = towerState();
    if (!st || !st.diff){ return; }
    towerRetreat();
    arenaRemove('tower');
    st.done = st.diff; st.diff = 0; st.floor = 0;
    st.log = loc('ex3_toh_abandoned');
}

// Reward table: rolled when a difficulty is completed (nothing is given for single floors)
const towerDrops = [
    { k: 'sigils',   w: 30, amt(d){ return Math.round(rand(4, 10) * d); } },
    { k: 'embers',   w: 22, amt(d){ return Math.round(rand(1, 4) * d); } },
    { k: 'blood',    w: 14, amt(d){ return Math.round(rand(5, 15) * d); } },
    { k: 'artifact', w: 5,  amt(d){ return 1 + Math.floor(d / 6); } },
    { k: 'plasmid',  w: 10, amt(d){ return Math.round(rand(20, 60) * d * d); } },
    { k: 'phage',    w: 8,  amt(d){ return Math.round(rand(5, 15) * d); } },
    { k: 'dark',     w: 4,  amt(d){ return +(rand(0.05, 0.2) * d).toFixed(2); } },
    { k: 'harmony',  w: 3,  amt(d){ return +(rand(0.2, 0.6) * d).toFixed(2); } }
];
export function towerDropTable(){ return towerDrops; }
function grant(k, n){
    let s = ex3();
    let anti = global.race.universe === 'antimatter';
    switch (k){
        case 'sigils': s.sigils += n; break;
        case 'embers': s.embers += n; break;
        case 'blood': if (global.prestige['Blood_Stone']){ global.prestige.Blood_Stone.count += n; global.stats.blood = (global.stats.blood || 0) + n; } break;
        case 'artifact': global.prestige.Artifact.count += n; global.stats.artifact = (global.stats.artifact || 0) + n; break;
        case 'plasmid': if (anti){ global.prestige.AntiPlasmid.count += n; global.stats.antiplasmid += n; } else { global.prestige.Plasmid.count += n; global.stats.plasmid += n; } break;
        case 'phage': global.prestige.Phage.count += n; global.stats.phage += n; break;
        case 'dark': global.prestige.Dark.count = +(global.prestige.Dark.count + n).toFixed(3); global.stats.dark = +((global.stats.dark || 0) + n).toFixed(3); break;
        case 'harmony': global.prestige.Harmony.count = +(global.prestige.Harmony.count + n).toFixed(2); global.stats.harmony = +((global.stats.harmony || 0) + n).toFixed(2); break;
        case 'shards': s.shards += n; break;
    }
}
function towerComplete(a, st){
    let d = st.diff;
    let s = ex3();
    let star = stars();
    let mult = (1 + exPermBonus('tower_loot') / 100) * (1 + 0.05 * (star - 1));
    let got = { sigils: Math.round(5 * d * mult) };
    let rolls = 3 + Math.ceil(d / 2);
    let total = towerDrops.reduce((t, x) => t + x.w, 0);
    for (let i = 0; i < rolls; i++){
        let r = Math.random() * total;
        let pick = towerDrops[0];
        for (let j = 0; j < towerDrops.length; j++){ r -= towerDrops[j].w; if (r <= 0){ pick = towerDrops[j]; break; } }
        let amt = pick.amt(d) * mult;
        amt = pick.k === 'dark' || pick.k === 'harmony' ? +amt.toFixed(2) : Math.max(1, Math.round(amt));
        got[pick.k] = +((got[pick.k] || 0) + amt).toFixed(2);
    }
    Object.keys(got).forEach(k => grant(k, got[k]));
    s.toh_best = Math.max(s.toh_best, d);
    s.toh_runs++;
    s.toh_perk[d] = Math.max(s.toh_perk[d] || 0, star);
    global.stats['ex_tower'] = (global.stats['ex_tower'] || 0) + 1;
    if (d >= 5){ towerHooks.unlockAchieve('tower_conqueror'); }
    if (d >= towerMax){ towerHooks.unlockAchieve('tower_master15'); }
    let list = Object.keys(got).map(k => `${got[k].toLocaleString()} ${loc(`ex3_drop_${k}`)}`).join(', ');
    st.log = loc('ex3_toh_complete',[d, list]);
    messageQueue(st.log,'special',false,['progress','hell']);
    recall(st, a);
    arenaRemove('tower');
    st.done = d; st.diff = 0; st.floor = 0;
    if (towerHooks.render){ setTimeout(towerHooks.render, 500); }
}

// ------------------------------------------------------------------ The Abyss (Oblivion)
function abyssHp(f){ return 4e5 * (1.11 ** (f - 1)); }
function abyssDmg(f){ return 300 * (1.05 ** (f - 1)); }
export function abyssState(){
    if (!global.eden){ return null; }
    if (!global.eden['ex_abyss'] || typeof global.eden.ex_abyss !== 'object'){
        global.eden['ex_abyss'] = { floor: 0, deployed: 0, auto: true, send: 100, active: 0, log: '' };
    }
    let st = global.eden.ex_abyss;
    ['floor','deployed','send','active'].forEach(function(k){ if (typeof st[k] !== 'number'){ st[k] = 0; } });
    return st;
}
export function abyssUnlocked(){ return global.tech['descent'] >= 1; }
function startAbyssArena(st){
    let f = st.floor + 1;
    let a = arenaCreate('abyss', {
        theme: 'abyss', title: loc('ex3_abyss_title',[f]),
        terrain: arenaTerrain('abyss', f * 97 + 13, { n: 7, extra: [{ t: 'void', x: W / 2 + rand(-20, 20), y: rand(20, H - 20), r: 5, power: 1.5 }] }),
        onUnitLost(side, n){ if (side === 'ally'){ soldierLost(st, n); } },
        onStep: abyssStep
    });
    spawnAbyssFloor(a, st);
    if (st.deployed > 0){ arenaAddAllies(a, Object.assign({ n: st.deployed }, soldierStats('abyss'))); }
    return a;
}
function spawnAbyssFloor(a, st){
    let f = st.floor + 1;
    let hp = abyssHp(f), dmg = abyssDmg(f);
    let count = Math.min(16, 4 + Math.floor(f / 4));
    let boss = f % 10 === 0;
    spawnFoes(a, ['shade','stalker','wraith','shade','brute'], boss ? count - 4 : count, hp, dmg);
    if (f % 10 === 5){
        for (let i = 0; i < 2; i++){
            spawnBoss(a, { kind: 'demon', look: 'tentacle', label: loc('ex3_abyss_boss'), ai: 'melee', range: 5, rate: 0.9, speed: 12, hp: hp * 6, power: dmg * 2, special: ['dash','slam'], color: '#593270' });
        }
    }
    a.bossBar = boss || f % 10 === 5;
    if (boss){
        spawnBoss(a, { kind: 'demon', look: 'tentacle', label: loc('ex3_abyss_boss'), ai: 'ranged', range: 55, rate: 0.9, speed: 10, hp: hp * 18, power: dmg * 3, special: ['volley','snipe','summon'], color: '#3b0a52' });
    }
    a.title = loc('ex3_abyss_title',[f]);
    arenaBanner(a, boss ? loc('ex3_abyss_banner_boss') : loc('ex3_floor_n',[f]), 1.6);
}
function abyssStep(a, dt){
    let st = abyssState();
    if (!st || !st.active){ return; }
    autoReinforce(a, st, 'abyss', dt);
    if (a.pause > 0){ return; }
    if (arenaAlive(a, 'enemy') === 0){
        st.floor++;
        let gain = Math.max(1, Math.round((1 + Math.floor(st.floor / 8)) * (1 + exPermBonus('shards') / 100) * (1 + 0.1 * (stars() - 1))));
        grant('shards', gain);
        let s = ex3();
        s.abyss_best = Math.max(s.abyss_best, st.floor);
        if (st.floor >= 100){ towerHooks.unlockAchieve('abyss_diver'); }
        if (st.floor === 100 && exHooks.renderOblivion){ setTimeout(exHooks.renderOblivion, 0); }
        global.stats['ex_best_void'] = Math.max(global.stats['ex_best_void'] || 0, st.floor);
        st.log = loc('ex3_abyss_cleared',[st.floor, gain]);
        if (global.settings.arpa && !global.settings.arpa['exvoid']){ global.settings.arpa['exvoid'] = true; }
        a.pause = 1.2;
        spawnAbyssFloor(a, st);
    }
    a.sub = loc('ex3_arena_sub',[fmt(arenaAlive(a, 'ally')), fmt(arenaAlive(a, 'enemy'))]);
}
export function abyssEnter(){
    let st = abyssState();
    if (!st || !abyssUnlocked()){ return; }
    st.active = 1;
    if (!arenaGet('abyss')){ startAbyssArena(st); }
}
export function abyssSend(n){
    let st = abyssState();
    if (!st || !abyssUnlocked()){ return 0; }
    abyssEnter();
    let sent = deploy(st, n);
    if (sent > 0){ arenaAddAllies(arenaGet('abyss'), Object.assign({ n: sent }, soldierStats('abyss'))); }
    return sent;
}
export function abyssLeave(){
    let st = abyssState();
    if (!st){ return; }
    let a = arenaGet('abyss');
    recall(st, a);
    arenaRemove('abyss');
    st.active = 0;
}

// ------------------------------------------------------------------ Eclipse Temple
export function eclipseState(){
    if (!global.portal){ return null; }
    if (!global.portal['ex_eclipse'] || typeof global.portal.ex_eclipse !== 'object'){
        global.portal['ex_eclipse'] = { floor: 0, golems: 0, stones: 0, up: {}, active: 0, buy: 1, pyr: null, log: '' };
    }
    let st = global.portal.ex_eclipse;
    ['floor','golems','stones','active','buy'].forEach(function(k){ if (typeof st[k] !== 'number'){ st[k] = 0; } });
    if (!st.up || typeof st.up !== 'object'){ st.up = {}; }
    if (!st.buy){ st.buy = 1; }
    if (!Array.isArray(st.feed)){ st.feed = []; }
    if (!st.progression_v2){
        st.progression_v2 = 1;
        if (st.golems > 0 || st.floor > 0){ global.tech.ex_eclipse_survey = 1; }
        if (st.floor >= 20){ global.tech.ex_eclipse_binding = 1; }
        if (st.floor >= 50){ global.tech.ex_eclipse_astronomy = 1; }
    }
    return st;
}
// Temple log: the newest lines first (the last one is also kept in st.log)
function eclLog(msg){
    let st = eclipseState();
    if (!st){ return; }
    st.log = msg;
    st.feed.unshift({ d: global.stats.days || 0, m: msg });
    if (st.feed.length > 8){ st.feed.length = 8; }
}
// Open once the Sphinx is dealt with: bribed, or its riddle answered (most players answer it and never bribe)
export function eclipseVisible(){ return (global.tech['sphinx_bribe'] >= 1 || global.tech['hell_spire'] >= 8) && !global.race['warlord'] ? true : false; }
export function eclipseUncovered(){ return global.tech['eclipse'] >= 1 ? true : false; }

export const golemCost = { Money: 60000000, Adamantite: 600000, Infernite: 25000 };
export function golemPrice(i){
    let st = eclipseState();
    let n = st.golems + (i || 0);
    let c = {};
    let cheap = 1 - Math.min(45, eclipseBonus('golem_cheap')) / 100;
    Object.keys(golemCost).forEach(r => c[r] = Math.round(golemCost[r] * (1.12 ** n) * cheap));
    return c;
}
export function golemBuy(n){
    let st = eclipseState();
    if (!global.tech.ex_eclipse_survey){ return 0; }
    let made = 0;
    for (let i = 0; i < n; i++){
        let c = golemPrice();
        if (!Object.keys(c).every(r => global.resource[r] && global.resource[r].amount >= c[r])){ break; }
        Object.keys(c).forEach(r => global.resource[r].amount -= c[r]);
        st.golems++; made++;
    }
    if (made > 0){
        eclLog(loc('ex3_ecl_log_golem',[made, st.golems]));
        let a = arenaGet('eclipse');
        if (a){ arenaAddAllies(a, Object.assign({ n: made }, golemStats())); }
    }
    return made;
}
// Eclipse Stone upgrades (this run only)
export const eclipseUps = {
    ec_might:  { kind: 'golem_run', val: 25, base: 5 },
    ec_haste:  { kind: 'golem_rate', val: 10, base: 8, max: 10 },
    ec_dawn:   { kind: 'food', val: 5, base: 4 },
    ec_gold:   { kind: 'tax', val: 5, base: 4 },
    ec_vault:  { kind: 'storage', val: 5, base: 4 }
    // (Eclipse Scrolls, -3% Knowledge costs, was removed in 3.0.2: Knowledge costs were already cut enough)
};
export function eclipseUpCost(k){
    let st = eclipseState();
    return Math.round(eclipseUps[k].base * (1.6 ** (st.up[k] || 0)));
}
export function eclipseUpBuy(k){
    let st = eclipseState();
    let it = eclipseUps[k];
    if (it.max && (st.up[k] || 0) >= it.max){ return false; }
    let c = eclipseUpCost(k);
    if (st.stones < c){ return false; }
    st.stones -= c;
    st.up[k] = (st.up[k] || 0) + 1;
    eclLog(loc('ex3_ecl_log_up',[loc(`ex3_${k}`), st.up[k]]));
    let a = arenaGet('eclipse');
    if (a){ a.units.forEach(function(u){ if (u.side === 'ally'){ let g = golemStats(); u.power = g.power; u.rate = g.rate; } }); }
    return true;
}
// Temple buildings (this run): bought with run resources, each one costs 25% more than the last
export const eclipseBlds = {
    eb_forge:    { kind: 'golem_run', val: 5, cost: { Money: 5e7, Adamantite: 300000 } },
    eb_shrine:   { kind: 'stones', val: 10, cost: { Money: 4e7, Infernite: 20000 } },
    eb_workshop: { kind: 'golem_cheap', val: 3, max: 15, cost: { Money: 6e7, Orichalcum: 200000 } },
    eb_market:   { kind: 'tax', val: 1, max: 20, cost: { Money: 8e7, Bolognium: 100000 } }
};
export function eclipseBldCost(k){
    let st = eclipseState(); let c = {};
    Object.keys(eclipseBlds[k].cost).forEach(r => c[r] = Math.round(eclipseBlds[k].cost[r] * (1.25 ** ((st.bld || {})[k] || 0))));
    return c;
}
export function eclipseBldCan(k){
    let st = eclipseState(), b = eclipseBlds[k];
    if (b.max && ((st.bld || {})[k] || 0) >= b.max){ return false; }
    let c = eclipseBldCost(k);
    return Object.keys(c).every(r => global.resource[r] && global.resource[r].amount >= c[r]);
}
export function eclipseBldBuy(k){
    if (!eclipseBldCan(k)){ return false; }
    let st = eclipseState(), c = eclipseBldCost(k);
    Object.keys(c).forEach(r => global.resource[r].amount -= c[r]);
    if (!st.bld || typeof st.bld !== 'object'){ st.bld = {}; }
    st.bld[k] = (st.bld[k] || 0) + 1;
    eclLog(loc('ex3_ecl_log_up',[loc(`ex3_${k}`), st.bld[k]]));
    let a = arenaGet('eclipse');
    if (a){ a.units.forEach(function(u){ if (u.side === 'ally'){ let g = golemStats(); u.power = g.power; } }); }
    return true;
}
export function eclipseBonus(kind){
    if (!global.portal || !global.portal['ex_eclipse']){ return 0; }
    let st = global.portal.ex_eclipse;
    let total = 0;
    Object.keys(eclipseUps).forEach(function(k){
        if (eclipseUps[k].kind === kind){ total += (st.up[k] || 0) * eclipseUps[k].val; }
    });
    Object.keys(eclipseBlds).forEach(function(k){
        if (eclipseBlds[k].kind === kind){ total += ((st.bld || {})[k] || 0) * eclipseBlds[k].val; }
    });
    return total;
}
function golemStats(){
    let st = eclipseState();
    // the Pharaoh's Blessing: +50% golem power for each Pyramid level beaten this run
    let power = 2e5 * (1 + exPermBonus('golem') / 100) * (1 + eclipseBonus('golem_run') / 100) * (1 + 0.5 * (st.blessed || 0));
    // golems walk up and punch (melee); 10 hits stun one for 2.5 seconds
    return { power: power, hp: 1e9, rate: 0.9 * (1 + eclipseBonus('golem_rate') / 100), range: 5, speed: 11, kind: 'golem', ai: 'melee', immortal: true, stunAfter: 10, r: 3.2 };
}
function eclipseHp(f){ return 6e5 * (1.13 ** (f - 1)); }
function startEclipseArena(st){
    let a = arenaCreate('eclipse', {
        theme: 'eclipse', title: loc('ex3_eclipse_title',[st.floor + 1]), indestructible: true,
        terrain: arenaTerrain('eclipse', st.floor * 71 + 5, { n: 7 }),
        onStep: eclipseStep
    });
    if (st.golems > 0){ arenaAddAllies(a, Object.assign({ n: st.golems }, golemStats())); }
    spawnEclipseFloor(a, st);
    return a;
}
function spawnEclipseFloor(a, st){
    let f = st.floor + 1;
    let hp = eclipseHp(f), dmg = 100 * (1.05 ** f);
    let count = Math.min(12, 3 + Math.floor(f / 5));
    let boss = f % 10 === 0;
    spawnFoes(a, ['mummy','scarab','scarab','wraith'], boss ? count - 3 : count, hp, dmg);
    if (boss){ spawnBoss(a, { kind: 'brute', look: 'golem', label: loc('ex3_eclipse_boss'), ai: 'melee', range: 5, rate: 0.7, speed: 8, hp: hp * 15, power: dmg * 3, special: ['slam','dash'], color: '#8a6d3b', r: 8 }); }
    a.title = loc('ex3_eclipse_title',[f]);
    arenaBanner(a, boss ? loc('ex3_eclipse_banner_boss') : loc('ex3_floor_n',[f]), 1.5);
}
function eclipseStep(a, dt){
    let st = eclipseState();
    if (!st || !st.active){ return; }
    if (a.pause > 0){ return; }
    if (arenaAlive(a, 'enemy') === 0){
        st.floor++;
        let gain = Math.round((1 + Math.floor(st.floor / 10)) * (1 + eclipseBonus('stones') / 100));
        st.stones += gain;
        let s = ex3();
        s.eclipse_best = Math.max(s.eclipse_best, st.floor);
        eclLog(loc(st.floor % 10 === 0 ? 'ex3_ecl_log_boss' : 'ex3_ecl_log_floor',[st.floor, gain]));
        if (st.floor === 50){
            eclLog(loc('ex3_pyramid_found'));
            messageQueue(loc('ex3_pyramid_found'),'special',false,['progress','hell']);
            if (towerHooks.renderEclipse){ setTimeout(towerHooks.renderEclipse, 200); }
        }
        if (st.floor >= 20 && !global.tech.ex_eclipse_binding){
            st.active = 0;
            arenaRemove('eclipse');
            messageQueue(loc('ex_eclipse_research_needed'),'warning',false,['progress']);
            return;
        }
        a.pause = 1.2;
        spawnEclipseFloor(a, st);
    }
    a.sub = loc('ex3_eclipse_sub',[st.golems, fmt(st.stones)]);
}
export function eclipseStart(){
    let st = eclipseState();
    if (!eclipseUncovered() || st.golems <= 0 || (st.floor >= 20 && !global.tech.ex_eclipse_binding)){ return; }
    st.active = 1;
    if (!arenaGet('eclipse')){ startEclipseArena(st); }
}

// ------------------------------------------------------------------ The Pyramid (random maze)
// The Pyramid is a square grid maze: walls are carved like a normal maze, then extra openings are knocked through so some
// routes loop around and join up again. The Entrance is at the bottom middle, the Pharaoh's Tomb at the top middle.
function genMaze(seed, level){
    let s = seed || 1;
    function sr(){ s = (s * 9301 + 49297) % 233280; return s / 233280; }
    let N = (level || 1) >= 2 ? 9 : 7;
    let nodes = [];
    for (let y = 0; y < N; y++){ for (let x = 0; x < N; x++){ nodes.push({ id: y * N + x, x: x, y: y, links: [], cleared: false, kind: 'hall', depth: 0 }); } }
    let at = function(x, y){ return x >= 0 && y >= 0 && x < N && y < N ? nodes[y * N + x] : null; };
    let link = function(a, b){ if (!a.links.includes(b.id)){ a.links.push(b.id); b.links.push(a.id); } };
    let dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    // carve a maze (depth-first)
    let start = at(Math.floor(N / 2), N - 1);
    let seen = { [start.id]: true }, stack = [start];
    while (stack.length){
        let c = stack[stack.length - 1];
        let opts = dirs.map(d => at(c.x + d[0], c.y + d[1])).filter(n => n && !seen[n.id]);
        if (!opts.length){ stack.pop(); continue; }
        let n = opts[Math.floor(sr() * opts.length)];
        link(c, n); seen[n.id] = true; stack.push(n);
    }
    // knock through extra walls so paths cross over and connect
    let extra = Math.round(N * N * 0.12);
    for (let k = 0, tries = 0; k < extra && tries < 500; tries++){
        let c = nodes[Math.floor(sr() * nodes.length)];
        let d = dirs[Math.floor(sr() * 4)];
        let n = at(c.x + d[0], c.y + d[1]);
        if (n && !c.links.includes(n.id)){ link(c, n); k++; }
    }
    // distance from the Entrance sets how tough each room is
    let dist = { [start.id]: 0 }, q = [start];
    while (q.length){ let c = q.shift(); c.links.forEach(function(l){ if (dist[l] === undefined){ dist[l] = dist[c.id] + 1; q.push(nodes[l]); } }); }
    let tomb = at(Math.floor(N / 2), 0);
    let far = Math.max(...Object.values(dist), 1);
    nodes.forEach(function(n){
        n.dist = dist[n.id] || 0;
        n.depth = Math.max(1, Math.round(n.dist * 8 / far));
        if (n.links.length === 1){ n.kind = 'dead'; }
    });
    start.kind = 'entrance'; start.cleared = true; start.depth = 0;
    tomb.kind = 'center'; tomb.depth = 9;
    return { grid: N, nodes: nodes, at: start.id, from: start.id, depth: 9, level: level || 1 };
}
export function pyramidState(){
    let st = eclipseState();
    if (!st){ return null; }
    if ((st.floor < 50 || !global.tech.ex_eclipse_astronomy) && !st.pyr){ return null; }
    // new Pyramids, and old-style ones (before the grid maze) are rebuilt as a grid; a beaten Pharaoh stays beaten
    if (!st.pyr || !st.pyr.grid){
        let old = st.pyr;
        st.pyr = genMaze(Math.floor(Math.random() * 200000) + 1, old && old.level || 1);
        if (old && old.pharaoh){ st.pyr.pharaoh = true; st.pyr.paid = old.paid; }
    }
    if (st.pyr.level > 1 && st.pyr.pharaoh && !st.pyr.nodes.some(n => n.kind === 'center' && n.cleared)){
        st.pyr.pharaoh = false;
        st.pyr.paid = 0;
    }
    // Pharaohs beaten before 3.0.9 gave no treasure: pay it once now
    if (st.pyr.pharaoh && !st.pyr.paid){
        st.pyr.paid = 1;
        let lvl = st.pyr.level || 1;
        st.stones += 150 * lvl;
        ex3().relics += 2 + lvl;
        st.blessed = Math.max(st.blessed || 0, lvl);
        if (global.resource.Money){ global.resource.Money.amount = Math.max(global.resource.Money.amount, global.resource.Money.max); }
        eclLog(loc('ex3_pharaoh_treasure',[150 * lvl, 2 + lvl, lvl * 50]));
        messageQueue(loc('ex3_pharaoh_treasure',[150 * lvl, 2 + lvl, lvl * 50]),'special',false,['progress']);
    }
    return st.pyr;
}
function nodeHp(n, p){
    let base = 3e6 * (1.55 ** n.depth) * (4 ** ((p && p.level || 1) - 1));
    return n.kind === 'center' ? base * 3 : (n.kind === 'dead' ? base * 0.6 : base);
}
// after the Pharaoh: a new, deeper Pyramid (4x tougher, bigger treasure); the Pharaoh reset stays available
export function pyramidDeeper(){
    let st = eclipseState();
    let p = pyramidState();
    if (!p || !p.pharaoh || arenaGet('pyramid')){ return false; }
    let next = genMaze(Math.floor(Math.random() * 200000) + 1, (p.level || 1) + 1);
    next.pharaoh = false;
    next.paid = 0;
    st.pyr = next;
    eclLog(loc('ex3_pyr_deeper_log',[next.level]));
    return true;
}
// a room you can go to: any room you have cleared, or any room joined to one you have cleared
export function pyramidCanGo(p, n){
    return !!n && (n.cleared || n.links.some(l => p.nodes[l].cleared));
}
export function pyramidMove(id){
    let p = pyramidState();
    if (!p || arenaGet('pyramid')){ return false; }
    let n = p.nodes[id];
    if (!pyramidCanGo(p, n) || id === p.at){ return false; }
    p.from = p.at;
    p.at = id;
    if (!n.cleared){ startPyramidFight(p, n); }
    return true;
}
function startPyramidFight(p, n){
    let st = eclipseState();
    let a = arenaCreate('pyramid', {
        theme: 'pyramid', title: loc(n.kind === 'center' ? 'ex3_pyr_center' : 'ex3_pyr_room',[n.depth]), indestructible: true,
        terrain: arenaTerrain('pyramid', n.id * 53 + 7, { n: 8 }),
        onStep: pyramidStep
    });
    a.node = n.id;
    arenaAddAllies(a, Object.assign({ n: Math.max(1, st.golems) }, golemStats()));
    let hp = nodeHp(n, p), dmg = 200 * (1.2 ** n.depth);
    if (n.kind === 'center'){
        spawnFoes(a, ['mummy','scarab','mummy','wraith'], 8, hp * 0.2, dmg);
        spawnBoss(a, { kind: 'pharaoh', label: loc('ex3_pharaoh'), ai: 'ranged', range: 50, rate: 0.7, speed: 9, hp: hp * 20, power: dmg * 4, special: ['volley','summon','slam'], color: '#3a2a12', r: 8, summonGap: 20 });
        a.cfg.onSummon = function(ar){ spawnFoes(ar, ['mummy','scarab'], 2, hp * 0.15, dmg); };
        arenaBanner(a, loc('ex3_pharaoh_banner'), 3);
        a.bossBar = true;
    }
    else {
        spawnFoes(a, ['mummy','scarab','wraith','scarab'], Math.min(10, 3 + n.depth), hp, dmg);
    }
}
// a resource cache from a Pyramid room: some of your storage of Money and a few late resources (minutes of storage)
function roomCache(mins){
    let got = [];
    ['Money','Adamantite','Infernite','Orichalcum','Bolognium'].forEach(function(r){
        let res = global.resource[r];
        if (!res || !res.display || !(res.max > 0)){ return; }
        let add = Math.round(res.max * Math.min(0.5, 0.01 * mins));
        if (add <= 0){ return; }
        res.amount = Math.min(res.max, res.amount + add);
        got.push(`${fmt(add)} ${res.name}`);
    });
    return got.length ? got.join(', ') : loc('ex3_pyr_nothing');
}
function pyramidStep(a, dt){
    let p = pyramidState();
    if (!p){ return; }
    let n = p.nodes[a.node];
    a.sub = loc('ex3_arena_sub',[fmt(arenaAlive(a, 'ally')), fmt(arenaAlive(a, 'enemy'))]);
    if (arenaAlive(a, 'enemy') === 0 && a.state === 'fight'){
        a.state = 'won';
        n.cleared = true;
        let st = eclipseState();
        let lvl = p.level || 1;
        if (n.kind === 'dead'){
            // dead ends hold the bigger treasure: Eclipse Stones, a resource cache and sometimes a Relic
            let gain = (10 + n.depth * 3) * lvl;
            st.stones += gain;
            let cache = roomCache(n.depth * 2 * lvl);
            let relic = Math.random() < 0.3 ? 1 : 0;
            if (relic){ ex3().relics += relic; }
            eclLog(loc(relic ? 'ex3_pyr_dead_relic' : 'ex3_pyr_dead_cache',[gain, cache]));
        }
        else if (n.kind === 'center'){
            p.pharaoh = true;
            p.paid = 1;
            // the Pharaoh's treasure, right away: Eclipse Stones, Relics, a full treasury and a blessing for your golems
            let lvl = p.level || 1;
            let stones = 150 * lvl, relics = 2 + lvl;
            st.stones += stones;
            ex3().relics += relics;
            st.blessed = Math.max(st.blessed || 0, lvl);
            if (global.resource.Money){ global.resource.Money.amount = Math.max(global.resource.Money.amount, global.resource.Money.max); }
            let a2 = arenaGet('eclipse');
            if (a2){ a2.units.forEach(function(u){ if (u.side === 'ally'){ u.power = golemStats().power; } }); }
            eclLog(loc('ex3_pharaoh_treasure',[stones, relics, lvl * 50]));
            eclLog(loc('ex3_pharaoh_dead'));
            messageQueue(loc('ex3_pharaoh_treasure',[stones, relics, lvl * 50]),'special',false,['progress']);
        }
        else {
            // every other room: a few Eclipse Stones and a small resource cache
            let gain = (3 + n.depth) * lvl;
            st.stones += gain;
            let cache = roomCache(n.depth * lvl);
            eclLog(loc('ex3_pyr_room_loot',[gain, cache]));
        }
        setTimeout(function(){
            if (arenaGet('pyramid') !== a){ return; }
            arenaRemove('pyramid');
            if (towerHooks.renderEclipse){ towerHooks.renderEclipse(); }
        }, 0);
    }
}
export function pyramidRetreat(){
    let p = pyramidState();
    if (!p){ return; }
    let a = arenaGet('pyramid');
    if (a){
        arenaRemove('pyramid');
        p.at = p.from !== undefined && p.nodes[p.from] && p.nodes[p.from].cleared ? p.from : p.nodes.find(n => n.kind === 'entrance').id;
    }
}

export function canPharaohReset(){
    let p = pyramidState();
    return !!(p && p.pharaoh && p.level >= 3 && p.nodes.every(n => n.cleared));
}
towerHooks.canPharaohReset = canPharaohReset;

// ------------------------------------------------------------------ battle bonuses for exBonus
let oldModeBonus = null;
function hookBonuses(){
    if (oldModeBonus){ return; }
    oldModeBonus = exHooks.modeBonus;
    exHooks.modeBonus = function(kind){
        let base = oldModeBonus ? oldModeBonus(kind) : 0;
        if (global.race && global.race['divine_trial']){ return base; }
        return base + eclipseBonus(kind);
    };
}
hookBonuses();

// ------------------------------------------------------------------ save / load safety
// Soldiers still inside a fight when the page was closed come home on load
export function exBattleLoad(){
    let t = global.portal && global.portal['ex_toh'];
    if (t && t.deployed > 0 && !arenaGet('tower')){
        if (t.diff){ startTowerArena(t); }
        else { recall(t, null); }
    }
    let ab = global.eden && global.eden['ex_abyss'];
    if (ab && ab.active && !arenaGet('abyss') && abyssUnlocked()){ startAbyssArena(ab); }
    else if (ab && ab.deployed > 0 && !ab.active){ recall(ab, null); }
    let ec = global.portal && global.portal['ex_eclipse'];
    if (ec && ec.active && !arenaGet('eclipse') && eclipseUncovered()){ startEclipseArena(ec); }
}

// ------------------------------------------------------------------ UI panels
let pid = 0;
function every(id, tick){
    let timer = setInterval(function(){
        let el = document.getElementById(id);
        if (!el){ clearInterval(timer); return; }
        if (el.offsetParent !== null){ tick.n++; }
    }, 1000);
}

export function towerPanel(){
    let id = `exToh${++pid}`;
    setTimeout(function(){ bindTower(id); }, 0);
    return `<div id="${id}" class="ex-panel" style="max-width:min(760px,100%);margin:.4rem 0"></div>`;
}
function bindTower(id){
    let el = $(`#${id}`);
    if (!el.length){ return; }
    let st = towerState();
    el.html(`<div class="ex-arena-wrap" v-pre></div>
        <div v-if="!st.diff && !st.done">
            <div class="has-text-advanced" style="margin:.3rem 0">${loc('ex3_toh_pick')}</div>
            <div style="display:flex;flex-wrap:wrap;gap:.3rem">
                <button v-for="d in diffs()" :key="d.n" class="button is-small" :class="d.cls" :disabled="!d.open" @click="start(d.n)" :title="d.title">{{ d.label }}</button>
            </div>
            <div class="has-text-advanced" style="margin-top:.3rem">${loc('ex3_toh_rules')}</div>
        </div>
        <div v-if="st.diff">
            <div><span class="has-text-warning">{{ head() }}</span></div>
            <div style="display:flex;gap:.4rem;align-items:center;flex-wrap:wrap;margin-top:.3rem">
                <span>${loc('ex3_free_soldiers')} {{ free() }}</span>
                <input class="input is-small" type="number" min="1" style="width:6rem" v-model.number="st.send">
                <button class="button is-small" @click="send(st.send)">${loc('ex_battle_send')}</button>
                <button class="button is-small" @click="send(free())">${loc('ex_battle_send_all')}</button>
                <label class="checkbox"><input type="checkbox" v-model="st.auto"> ${loc('ex3_auto_send')}</label>
                <button class="button is-small" @click="retreat()">${loc('ex3_retreat')}</button>
                <button class="button is-small is-danger is-outlined" @click="abandon()">${loc('ex3_abandon')}</button>
            </div>
            <div class="has-text-advanced">${loc('ex3_in_tower')} {{ fmt(st.deployed) }}</div>
        </div>
        <div v-if="st.done && !st.diff" class="has-text-success">${loc('ex3_toh_done_run')}</div>
        <div class="has-text-advanced" style="margin-top:.3rem">{{ st.log }}</div>
        <div class="has-text-advanced">{{ perks() }}</div>`);
    let tick = { n: 0 };
    vBind({
        el: `#${id}`,
        data: { st: st, t: tick },
        methods: {
            fmt(v){ return fmt(v); },
            free(){ this.t.n; return exFreeSoldiers().toLocaleString(); },
            diffs(){
                this.t.n;
                let best = ex3().toh_best;
                let list = [];
                for (let d = 1; d <= towerMax; d++){
                    list.push({ n: d, open: towerUnlocked(d), label: loc('ex3_toh_diff',[d]), cls: d <= best ? 'is-success is-outlined' : (towerUnlocked(d) ? 'is-warning is-outlined' : ''),
                        title: loc('ex3_toh_diff_info',[towerFloors(d), d <= best ? loc('ex3_toh_beaten') : '']) });
                }
                return list;
            },
            head(){ this.t.n; return loc('ex3_toh_head',[st.diff, st.floor, towerFloors(st.diff)]); },
            start(d){ towerStart(d); this.t.n++; },
            send(n){ towerSend(n); this.t.n++; },
            retreat(){ towerRetreat(); this.t.n++; },
            abandon(){ towerAbandon(); this.t.n++; },
            perks(){
                this.t.n;
                let s = ex3();
                let keys = Object.keys(s.toh_perk);
                if (!keys.length){ return ''; }
                let sum = {};
                keys.forEach(function(d){ let p = towerPerk(Number(d)); sum[p.kind] = (sum[p.kind] || 0) + p.val * (1 + (s.toh_perk[d] || 0) * 0.15); });
                return loc('ex3_toh_perks') + ' ' + Object.keys(sum).map(k => loc(`ex_bonus_${k}`,[+sum[k].toFixed(2)])).join(' ');
            }
        }
    });
    arenaMount('tower', el.find('.ex-arena-wrap')[0], { theme: 'tower', idle: loc('ex3_toh_idle') });
    every(id, tick);
}
function towerPerk(d){
    let cycle = ['army','tax','storage','food','growth'];
    return { kind: cycle[(d - 1) % cycle.length], val: 1 + Math.floor((d - 1) / 5) };
}

export function abyssPanel(){
    let id = `exAbyss${++pid}`;
    setTimeout(function(){ bindAbyss(id); }, 0);
    return `<div id="${id}" class="ex-panel" style="max-width:min(760px,100%);margin:.4rem 0"></div>`;
}
function bindAbyss(id){
    let el = $(`#${id}`);
    if (!el.length){ return; }
    let st = abyssState();
    el.html(`<div class="ex-arena-wrap" v-pre></div>
        <div style="display:flex;gap:.4rem;align-items:center;flex-wrap:wrap;margin-top:.3rem">
            <span>${loc('ex3_free_soldiers')} {{ free() }}</span>
            <input class="input is-small" type="number" min="1" style="width:6rem" v-model.number="st.send">
            <button class="button is-small" @click="send(st.send)">${loc('ex_battle_send')}</button>
            <button class="button is-small" @click="send(-1)">${loc('ex_battle_send_all')}</button>
            <label class="checkbox"><input type="checkbox" v-model="st.auto"> ${loc('ex3_auto_send')}</label>
            <button class="button is-small" v-if="st.active" @click="leave()">${loc('ex3_retreat')}</button>
        </div>
        <div class="has-text-advanced">${loc('ex3_abyss_info')}</div>
        <div class="has-text-advanced">{{ info() }}</div>
        <div class="has-text-success">{{ st.log }}</div>`);
    let tick = { n: 0 };
    vBind({
        el: `#${id}`,
        data: { st: st, t: tick },
        methods: {
            free(){ this.t.n; return exFreeSoldiers().toLocaleString(); },
            send(n){ abyssSend(n < 0 ? exFreeSoldiers() : n); this.t.n++; },
            leave(){ abyssLeave(); this.t.n++; },
            info(){ this.t.n; let s = ex3(); return loc('ex3_abyss_status',[st.floor, s.abyss_best, Math.floor(s.shards).toLocaleString(), fmt(st.deployed)]); }
        }
    });
    arenaMount('abyss', el.find('.ex-arena-wrap')[0], { theme: 'abyss', idle: loc('ex3_abyss_idle') });
    every(id, tick);
}

// Eclipse Temple tab (Civilization -> Eclipse Temple)
export function drawEclipseTab(){
    let parent = $('#exEclipse');
    if (!parent.length){ return; }
    parent.empty();
    if (!eclipseVisible()){ return; }
    parent.append(eclipseBanner());
    parent.append(`<div class="has-text-advanced">${loc('ex_eclipse_research_guide')}</div>`);
    if (!eclipseUncovered()){
        parent.append(`<div class="has-text-advanced" style="margin:.5rem 0">${loc('ex3_eclipse_buried')}</div>`);
        return;
    }
    let st = eclipseState();
    let id = `exEcl${++pid}`;
    parent.append(`<div id="${id}" style="max-width:min(820px,100%)">
        <div class="ex-arena-wrap" v-pre></div>
        <div style="display:flex;gap:.4rem;align-items:center;flex-wrap:wrap;margin-top:.3rem">
            <span class="has-text-warning">${loc('ex3_golems')} {{ st.golems }}</span>
            <input class="input is-small" type="number" min="1" style="width:5rem" v-model.number="st.buy">
            <button class="button is-small" @click="buy()">{{ buyLabel() }}</button>
            <button class="button is-small" v-if="!st.active" :disabled="st.golems < 1" @click="go()">${loc('ex3_eclipse_go')}</button>
        </div>
        <div class="has-text-advanced">${loc('ex3_golem_info')}</div>
        <div class="has-text-advanced">{{ info() }}</div>
        <h3 class="has-text-warning" style="margin-top:.6rem">${loc('ex3_ecl_log_title')}</h3>
        <div style="border:1px solid rgba(200,170,90,.35);border-radius:6px;padding:.3rem .5rem;max-height:9.5rem;overflow-y:auto;font-size:.9rem">
            <div v-if="!feed().length" class="has-text-advanced">${loc('ex3_ecl_log_empty')}</div>
            <div v-for="(l, i) in feed()" :key="i" :class="i === 0 ? 'has-text-success' : 'has-text-advanced'">{{ l.text }}</div>
        </div>
        <h3 class="has-text-warning" style="margin-top:.6rem">${loc('ex3_eb_head')}</h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(14rem,1fr));gap:.4rem">
            <div v-for="b in blds()" :key="b.k" :class="['ex-card', b.maxed ? 'ex-maxed' : (b.can ? 'ex-can' : 'ex-cant')]" style="border:1px solid rgba(200,170,90,.5);border-radius:6px;padding:.3rem .5rem">
                <div class="has-text-warning">{{ b.name }} <span class="has-text-advanced">{{ b.lvl }}</span></div>
                <div>{{ b.desc }}</div>
                <button class="button is-small" style="white-space:normal;height:auto" :disabled="!b.can" @click="bld(b.k)">{{ b.cost }}</button>
            </div>
        </div>
        <h3 class="has-text-warning" style="margin-top:.6rem">${loc('ex3_eclipse_ups')}</h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(14rem,1fr));gap:.4rem">
            <div v-for="u in ups()" :key="u.k" :class="['ex-card', u.maxed ? 'ex-maxed' : (u.can ? 'ex-can' : 'ex-cant')]" style="border:1px solid rgba(200,170,90,.5);border-radius:6px;padding:.3rem .5rem">
                <div class="has-text-warning">{{ u.name }} <span class="has-text-advanced">{{ u.lvl }}</span></div>
                <div>{{ u.desc }}</div>
                <button class="button is-small" :disabled="!u.can" @click="up(u.k)">{{ u.cost }}</button>
            </div>
        </div>
        <div id="${id}pyr"></div>
    </div>`);
    let tick = { n: 0 };
    vBind({
        el: `#${id}`,
        data: { st: st, t: tick },
        methods: {
            buy(){ golemBuy(Math.max(1, Math.floor(st.buy || 1))); this.t.n++; },
            buyLabel(){
                this.t.n;
                let c = golemPrice();
                return loc('ex3_golem_buy',[Object.keys(c).map(r => `${fmt(c[r])} ${global.resource[r] ? global.resource[r].name : r}`).join(', ')]);
            },
            go(){ eclipseStart(); this.t.n++; },
            feed(){ this.t.n; return (st.feed || []).map(l => ({ text: `${loc('ex3_ecl_log_day',[l.d])} ${l.m}` })); },
            info(){ this.t.n; return loc('ex3_eclipse_status',[st.floor, ex3().eclipse_best, fmt(st.stones), fmt(golemStats().power)]); },
            ups(){
                this.t.n;
                return Object.keys(eclipseUps).map(function(k){
                    let it = eclipseUps[k], lvl = st.up[k] || 0, maxed = it.max && lvl >= it.max;
                    return { k: k, name: loc(`ex3_${k}`), lvl: it.max ? loc('ex3_lvl_max',[lvl, it.max]) : loc('ex3_lvl',[lvl]),
                        desc: loc(`ex3_kind_${it.kind}`,[it.val]), can: !maxed && st.stones >= eclipseUpCost(k), maxed: !!maxed,
                        cost: maxed ? loc('ex3_maxed') : loc('ex3_buy',[`${eclipseUpCost(k)} ${loc('ex3_cur_stones')}`]) };
                });
            },
            up(k){ eclipseUpBuy(k); this.t.n++; },
            bld(k){ eclipseBldBuy(k); this.t.n++; },
            blds(){
                this.t.n;
                return Object.keys(eclipseBlds).map(function(k){
                    let b = eclipseBlds[k], n = (st.bld || {})[k] || 0, maxed = b.max && n >= b.max, c = eclipseBldCost(k);
                    return { k: k, name: loc(`ex3_${k}`), lvl: b.max ? loc('ex3_lvl_max',[n, b.max]) : loc('ex3_lvl',[n]), desc: loc(`ex3_${k}_desc`,[b.val]),
                        can: !maxed && eclipseBldCan(k), maxed: !!maxed,
                        cost: maxed ? loc('ex3_maxed') : loc('ex3_buy',[Object.keys(c).map(r => `${fmt(c[r])} ${global.resource[r] ? global.resource[r].name : r}`).join(', ')]) };
                });
            }
        }
    });
    arenaMount('eclipse', $(`#${id} .ex-arena-wrap`)[0], { theme: 'eclipse', idle: loc('ex3_eclipse_idle') });
    every(id, tick);
    exShopPanel('eclipse', parent);
    drawPyramid($(`#${id}pyr`));
}

function drawPyramid(el){
    let p = pyramidState();
    if (!p){
        el.append(`<div class="has-text-advanced" style="margin-top:.6rem">${loc('ex3_pyramid_locked')}</div>`);
        return;
    }
    let id = `exPyr${++pid}`;
    el.append(`<div id="${id}" style="margin-top:.8rem">
        <h3 class="has-text-warning">${loc('ex3_pyramid')}</h3>
        <div class="has-text-advanced">${loc('ex3_pyramid_desc')}</div>
        <div class="has-text-warning" style="margin-top:.2rem">{{ goal() }}</div>
        <div style="display:flex;gap:.8rem;flex-wrap:wrap;align-items:flex-start;margin-top:.4rem">
            <div style="flex:0 0 auto"><div class="ex-pyr-map" v-html="map()"></div>
                <div style="font-size:.8rem;display:flex;flex-wrap:wrap;gap:.2rem .7rem;max-width:300px;margin-top:.2rem">
                    <span><span style="color:#ffd66b">&#9679;</span> ${loc('ex3_pyr_key_you')}</span>
                    <span><span style="color:#c9a86a">&#9679;</span> ${loc('ex3_pyr_key_cleared')}</span>
                    <span><span style="color:#e0b84a">&#9670;</span> ${loc('ex3_pyr_key_dead')}</span>
                    <span><span style="color:#ffe7a3">?</span> ${loc('ex3_pyr_key_unknown')}</span>
                    <span><span style="color:#ffd66b">&#9813;</span> ${loc('ex3_pyr_key_tomb')}</span>
                </div>
            </div>
            <div style="flex:1;min-width:14rem">
                <div class="has-text-warning">{{ where() }}</div>
                <div v-if="!fighting()" style="display:flex;flex-direction:column;gap:.3rem;margin-top:.3rem">
                    <div class="has-text-advanced">${loc('ex3_pyr_click')}</div>
                    <button v-for="c in exits()" :key="c.id" class="button is-small" @click="go(c.id)">{{ c.label }}</button>
                    <button v-if="pharaoh()" class="button is-warning" style="margin-top:.4rem" @click="deeper()">{{ deeperLabel() }}</button>
                    <button v-if="pharaoh()" class="button is-danger" style="margin-top:.4rem" :disabled="!canCurse()" @click="curse()">${loc('ex3_pharaoh_reset')}</button>
                    <div v-if="pharaoh()" class="has-text-advanced" v-html="proj()"></div>
                </div>
                <div v-else>
                    <button class="button is-small" @click="retreat()">${loc('ex3_retreat')}</button>
                </div>
            </div>
        </div>
        <div class="ex-arena-wrap" v-pre style="margin-top:.4rem"></div>
    </div>`);
    let tick = { n: 0 };
    let roomName = function(n){
        if (n.kind === 'entrance'){ return loc('ex3_pyr_entrance'); }
        if (n.kind === 'center'){ return loc(n.cleared ? 'ex3_pyr_center_done' : 'ex3_pyr_center'); }
        return loc(n.cleared ? 'ex3_pyr_room_done' : 'ex3_pyr_room_unknown',[n.depth]);
    };
    // click a room on the map to go there
    $(document).off('click.exPyr').on('click.exPyr', '.ex-pyr-map [data-room]', function(){ pyramidMove(Number(this.getAttribute('data-room'))); tick.n++; });
    vBind({
        el: `#${id}`,
        data: { t: tick },
        methods: {
            fighting(){ this.t.n; return !!arenaGet('pyramid'); },
            where(){ this.t.n; let n = pyramidState().nodes[pyramidState().at]; return loc('ex3_pyr_here',[roomName(n)]); },
            exits(){
                this.t.n;
                let q = pyramidState(), n = q.nodes[q.at];
                return n.links.map(function(k){
                    let c = q.nodes[k];
                    let dir = c.y < n.y ? 'n' : (c.y > n.y ? 's' : (c.x > n.x ? 'e' : 'w'));
                    return { id: k, label: loc('ex3_pyr_dir',[loc(`ex3_pyr_dir_${dir}`), c.cleared ? roomName(c) : loc('ex3_pyr_unexplored_d',[c.depth])]) };
                });
            },
            goal(){ this.t.n; let q = pyramidState(); return q.pharaoh ? loc('ex3_pyr_goal_done',[q.level || 1]) : loc('ex3_pyr_goal2',[q.level || 1, q.nodes.filter(n => n.cleared).length, q.nodes.length]); },
            deeper(){ pyramidDeeper(); this.t.n++; },
            deeperLabel(){ this.t.n; return loc('ex3_pyr_deeper',[(pyramidState().level || 1) + 1]); },
            go(k){ pyramidMove(k); this.t.n++; },
            retreat(){ pyramidRetreat(); this.t.n++; },
            pharaoh(){ this.t.n; return pyramidState().pharaoh ? true : false; },
            canCurse(){ this.t.n; return canPharaohReset(); },
            proj(){ return exHooks.projection ? exHooks.projection('pharaoh') : ''; },
            curse(){ if (canPharaohReset()){ towerHooks.pharaohReset(); } },
            map(){ this.t.n; return mazeSvg(pyramidState()); }
        }
    });
    arenaMount('pyramid', $(`#${id} .ex-arena-wrap`)[0], { theme: 'pyramid', idle: loc('ex3_pyr_idle') });
    every(id, tick);
}

// The maze map: a square grid. Rooms you've cleared are gold, rooms you can walk into show "?", the rest is dark.
// Every gold or "?" room can be clicked.
function mazeSvg(p){
    let N = p.grid, cs = Math.floor(300 / N), pad = 6, w = N * cs + pad * 2;
    let cx = n => pad + n.x * cs, cy = n => pad + n.y * cs;
    let out = '';
    p.nodes.forEach(function(n){
        let go = pyramidCanGo(p, n);
        let known = n.cleared || go;
        let x = cx(n), y = cy(n);
        let fill = n.id === p.at ? '#ffd66b' : (n.cleared ? '#c9a86a' : (go ? '#5a4520' : '#1a1206'));
        if (n.kind === 'center' && !n.cleared){ fill = go ? '#7a5a10' : '#3a2a08'; }
        out += `<rect ${go && n.id !== p.at ? `data-room="${n.id}" style="cursor:pointer"` : ''} x="${x + 1}" y="${y + 1}" width="${cs - 2}" height="${cs - 2}" fill="${fill}" rx="2"><title>${known ? (n.kind === 'center' ? loc('ex3_pyr_key_tomb') : (n.cleared ? loc('ex3_pyr_key_cleared') : loc('ex3_pyr_key_unknown'))) : ''}</title></rect>`;
        let mark = n.kind === 'entrance' ? 'E' : (n.kind === 'center' ? '&#9813;' : (!n.cleared && go ? '?' : (n.kind === 'dead' && n.cleared ? '&#9670;' : '')));
        if (mark){ out += `<text ${go && n.id !== p.at ? `data-room="${n.id}" style="cursor:pointer"` : ''} x="${x + cs / 2}" y="${y + cs / 2 + cs * 0.15}" font-size="${Math.round(cs * 0.45)}" text-anchor="middle" fill="${n.cleared || n.id === p.at ? '#3a2c14' : '#ffe7a3'}">${mark}</text>`; }
        // walls: drawn where two rooms are not joined (and always around the edge)
        let wall = function(x1, y1, x2, y2){ out += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#e8d29a" stroke-width="2" stroke-linecap="round" opacity="${known ? 0.9 : 0.25}"/>`; };
        let nb = (dx, dy) => p.nodes.find(m => m.x === n.x + dx && m.y === n.y + dy);
        let e = nb(1, 0), sth = nb(0, 1);
        if (!e || !n.links.includes(e.id)){ wall(x + cs, y, x + cs, y + cs); }
        if (!sth || !n.links.includes(sth.id)){ wall(x, y + cs, x + cs, y + cs); }
        if (n.x === 0){ wall(x, y, x, y + cs); }
        if (n.y === 0){ wall(x, y, x + cs, y); }
    });
    let me = p.nodes[p.at];
    out += `<rect x="${cx(me) + 1}" y="${cy(me) + 1}" width="${cs - 2}" height="${cs - 2}" fill="none" stroke="#fff" stroke-width="2" rx="2"/>`;
    return `<svg class="ex-art" viewBox="0 0 ${w} ${w}" width="${w}" height="${w}" role="img" aria-label="${loc('ex3_pyramid')}" style="background:#120c02;border-radius:6px">${out}</svg>`;
}

function eclipseBanner(){
    return `<div class="ex-banner ex-art" style="margin:.4rem 0;max-width:600px"><svg viewBox="0 0 600 90" width="100%" role="img" aria-label="${loc('ex3_eclipse_name')}" style="display:block;border-radius:6px;max-height:90px">
        <defs><linearGradient id="exEc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#120c02"/><stop offset="1" stop-color="#6b4a12"/></linearGradient></defs>
        <rect width="600" height="90" fill="url(#exEc)"/>
        <circle cx="470" cy="30" r="20" fill="#ffd66b"/><circle cx="478" cy="26" r="19" fill="#120c02"/>
        <path d="M0 90 L0 74 Q150 66 300 72 T600 70 L600 90z" fill="#c9a86a"/>
        <path d="M200 74 L300 18 L400 74z" fill="#a8864a" stroke="#ffe7a3" stroke-width="1"/>
        <g fill="#7a5f36"><rect x="90" y="40" width="10" height="34"/><rect x="120" y="40" width="10" height="34"/><rect x="85" y="34" width="50" height="8"/></g>
        <path d="M290 74 v-14 h20 v14" fill="#3a2c14"/>
        <text x="20" y="22" fill="#ffe7a3" font-family="Lato, sans-serif" font-size="16">${loc('ex3_eclipse_name')}</text></svg></div>`;
}

// ------------------------------------------------------------------ Spire map (original game's Spire)
const groupBosses = ['swarm','zombie','raptor','bandit','bat','spider','centipede','ape','croc'];
const hazardTerrain = { freeze: 'snow', hot: 'lava', corrosive: 'acid', humid: 'water', river: 'water', flooded: 'water', rain: 'water', tar: 'acid',
    steam: 'water', hilly: 'rock', mountain: 'rock', quake: 'rock', chasm: 'void', radioactive: 'acid', dust: 'sand', gravity: 'void' };
let spireFloorSeen = -1;
export function spireTick(){
    if (!global.portal || !global.portal['spire'] || !global.portal['mechbay']){ arenaRemove('spire'); return; }
    let sp = global.portal.spire;
    let a = arenaGet('spire');
    // with the Waygate open, every mech is diverted to fight the Demon Lord (as in the base game)
    let wg = global.portal['waygate'];
    let lord = !!(wg && global.tech['waygate'] >= 2 && wg.on === 1 && wg.progress < 100);
    let key = lord ? 'lord' : sp.count;
    if (!a || spireFloorSeen !== key){
        spireFloorSeen = key;
        if (lord){ arenaRemove('spire'); }
        let terrain = arenaTerrain('spire', sp.count * 17 + 3, { n: 5 });
        Object.keys(sp.status || {}).forEach(function(h, i){
            let t = hazardTerrain[h];
            if (t){ for (let k = 0; k < 3; k++){ terrain.push({ t: t, x: 40 + ((i * 37 + k * 29) % 90), y: 15 + ((i * 23 + k * 31) % 60), r: 5 + k, power: 0 }); } }
        });
        if (lord){
            // the far side of the Waygate: lava and hellfire rock instead of the Spire floor
            terrain = arenaTerrain('spire', 666, { n: 3 }).map(tr => Object.assign(tr, { t: 'rock' }));
            for (let k = 0; k < 6; k++){ terrain.push({ t: 'lava', x: 30 + ((k * 41) % 100), y: 12 + ((k * 29) % 66), r: 5 + (k % 3) * 2, power: 0 }); }
        }
        a = arenaCreate('spire', { theme: lord ? 'hellgate' : 'spire', indestructible: true, terrain: terrain, title: lord ? loc('ex3_waygate_title') : loc('ex_scene_spire',[sp.count]) });
        a.lord = lord;
        a.ground = sp.type;
        let mechs = global.portal.mechbay.mechs || [];
        let active = Math.min(mechs.length, global.portal.mechbay.active || mechs.length);
        let colors = { small: '#90a4ae', medium: '#78909c', large: '#607d8b', titan: '#455a64', collector: '#a1887f' };
        // every mech shows up (up to 48 figures, then they are drawn as squads)
        // mechs are grouped by size and weapons, so each weapon looks and shoots its own way
        let groups = {};
        mechs.slice(0, active).forEach(function(m){
            let w = (m.hardpoint && m.hardpoint.length ? m.hardpoint : ['laser']).slice(0, 2);
            let key = m.size + '|' + w.join(',');
            if (!groups[key]){ groups[key] = { size: m.size, weapons: w, n: 0 }; }
            groups[key].n++;
        });
        Object.keys(groups).forEach(function(key){
            let gr = groups[key];
            let r = { small: 2.2, medium: 2.8, large: 3.4, titan: 4.4, collector: 2.4 }[gr.size] || 2.6;
            let w0 = gr.weapons[0] || 'laser';
            // close range weapons walk up, long range ones hang back
            let range = { flame: 16, shotgun: 20, sonic: 24, tesla: 26, claws: 6, axe: 6, hammer: 6, fire: 18, acid: 18, venom: 18 }[w0] || (w0 === 'missile' ? 55 : 40);
            let rate = { kinetic: 2.4, shotgun: 1, missile: 0.5, flame: 4, plasma: 0.8, tesla: 1.4, sonic: 1, laser: 1.6 }[w0] || 1.2;
            arenaAddAllies(a, { n: gr.n, kind: 'mech', weapons: gr.weapons, power: 1, hp: 1e9, rate: rate, range: range, speed: 8, r: r, color: colors[gr.size] || '#7f8c9a', immortal: true,
                ai: ['claws','axe','hammer'].includes(w0) ? 'melee' : 'kite' });
        });
        let boss = sp.boss || 'crazed';
        let name = loc(`portal_mech_boss_${boss}`);
        if (lord){
            spawnBoss(a, { kind: 'demon', look: 'demonlord', color: '#5a0a0a', label: loc('ex3_demon_lord'), ai: 'melee', range: 6, rate: 0.6, speed: 5, hp: 1e12, power: 1, special: ['dash','slam'], immortal: true, r: 13, spawn: 'right' });
            a.units.forEach(function(u){ if (u.boss){ u.x = W * 0.8; u.y = H / 2; u.r = 11; } });
            // the Demon Lord's legions pour out of the gate
            spawnFoes(a, ['imp','hound','imp','brute'], 8, 1e12, 1);
            a.units.forEach(function(u){ if (u.side === 'enemy'){ u.immortal = true; } });
            a.bossBar = true;
            arenaBanner(a, loc('ex3_waygate_banner'), 3);
        }
        else if (groupBosses.includes(boss)){
            // the group looks like what it is
            let gk = { swarm: 'scarab', zombie: 'mummy', raptor: 'hound', bandit: 'brute', bat: 'shade', spider: 'scarab', centipede: 'stalker', ape: 'brute', croc: 'stalker' }[boss] || 'hound';
            spawnFoes(a, [gk], 9, 1e12, 1);
            a.units.forEach(function(u){ if (u.side === 'enemy'){ u.immortal = true; } });
            a.groupFoe = true;
        }
        else {
            spawnBoss(a, { kind: 'demon', look: spireLook[boss] || 'demon', color: spireColor[boss] || undefined, label: name, ai: 'melee', range: 5, rate: 0.6, speed: 6, hp: 1e12, power: 1, special: ['dash','slam'], immortal: true, r: 8 });
        }
    }
    a.bossBar = true;
    // the guardian's health shows the floor's progress (or the Demon Lord fight's progress)
    let left = Math.max(0, 1 - ((lord ? wg.progress : sp.progress) || 0) / 100);
    let foes = a.units.filter(u => u.side === 'enemy');
    foes.forEach(function(u, i){
        if (a.groupFoe || (a.lord && !u.boss)){
            // group bosses (and the Demon Lord's legions): members fall one by one as progress goes up
            u.alive = i < Math.ceil(foes.length * left);
            u.hp = u.max;
        }
        else { u.hp = u.max * Math.max(0.01, left); }
    });
    a.sub = lord ? loc('ex3_waygate_sub',[+(wg.progress || 0).toFixed(1), wg.time || '']) : loc('ex3_spire_sub',[+(sp.progress || 0).toFixed(1), loc(`portal_spire_type_${sp.type}`)]);
}
export function spireMap(){
    setTimeout(function(){
        let el = document.getElementById('exSpireMap');
        if (!el || el.dataset.bound){ return; }
        el.dataset.bound = '1';
        spireTick();
        arenaMount('spire', el, { theme: 'spire', maxHeight: '300px' });
    }, 0);
    return `<div v-pre id="exSpireMap" style="max-width:min(640px,100%);margin:.4rem 0"></div>`;
}

// ------------------------------------------------------------------ per game tick (from main.js long loop)
export function exTowerDaily(){
    if (!global.stats.achieve.pharaoh_slayer && (ex3().pharaoh > 0 || (global.portal.ex_eclipse && global.portal.ex_eclipse.pyr && global.portal.ex_eclipse.pyr.pharaoh))){ towerHooks.unlockAchieve('pharaoh_slayer'); }
    if (global.portal && global.portal['ex_eclipse'] && global.portal.ex_eclipse.pyr){ pyramidState(); }
    if (global.portal && global.portal['spire'] && document.getElementById('exSpireMap')){ spireTick(); }
    if (global.settings && eclipseVisible() && !global.settings['showEclipse']){ global.settings['showEclipse'] = true; }
    // the temple was uncovered while its page still shows the buried notice (or nothing): draw it again
    let ecl = document.getElementById('exEclipse');
    if (ecl && eclipseVisible() && eclipseUncovered() && ecl.offsetParent !== null && !ecl.querySelector('.ex-arena-wrap')){ drawEclipseTab(); }
    // The Tower always shows once it has been researched (older saves could lose the flag)
    if (global.tech['hell_tower'] >= 1 && global.settings.portal && !global.settings.portal['tower']){
        global.settings.portal['tower'] = true;
        if (towerHooks.render){ towerHooks.render(); }
    }
}

towerHooks.renderEclipse = function(){ drawEclipseTab(); };
