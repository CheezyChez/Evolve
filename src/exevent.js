// Event tab: seasonal events that need a network connection. The real date comes from the Date header of
// this game's own web server, so changing the computer clock does not start or extend an event.
// Christmas event (December): earn Candy Canes, spend them on limited-time perks and permanent prizes.
import { global } from './vars.js';
import { loc } from './locale.js';
import { vBind, messageQueue, clearElement } from './functions.js';
import { unlockAchieve } from './achieve.js';
import { exHooks } from './expansion2.js';
import { armyRating } from './civics.js';
import { exFreeSoldiers } from './exbattle.js';
import { arenaCreate, arenaGet, arenaRemove, arenaAddAllies, arenaAddEnemies, arenaAlive, arenaMount, arenaTerrain, arenaBanner, W, H } from './exarena.js';
import { exPetPanel } from './ex3.js';

// ------------------------------------------------------------------ verified time
const net = { offset: null, checked: 0, error: false, busy: false };

export function eventSync(){
    if (net.busy || typeof fetch !== 'function'){ return; }
    net.busy = true;
    let url = window.location.href.split('#')[0].split('?')[0];
    fetch(`${url}?evtime=${Date.now()}`, { method: 'HEAD', cache: 'no-store' }).then(function(r){
        let d = r.headers.get('Date');
        let ms = d ? Date.parse(d) : NaN;
        if (!r.ok && r.status !== 304 || isNaN(ms)){ throw new Error('no date'); }
        net.offset = ms - Date.now();
        net.error = false;
    }).catch(function(){
        net.offset = null;
        net.error = true;
    }).finally(function(){
        net.checked = Date.now();
        net.busy = false;
    });
}

export function eventNow(){
    return net.offset === null ? null : new Date(Date.now() + net.offset);
}

// ------------------------------------------------------------------ events
export const exEvents = {
    xmas: {
        // December 1 to December 31 (UTC)
        active(now){ return now.getUTCMonth() === 11; },
        id(now){ return `xmas${now.getUTCFullYear()}`; },
        end(now){ return Date.UTC(now.getUTCFullYear() + 1, 0, 1); }
    }
};

export const xmasPrizes = {
    // limited-time perks: last until the event ends
    cocoa:      { cost: 150, kind: 'food',    val: 15, limited: true, icon: 'cocoa' },
    sleigh:     { cost: 200, kind: 'storage', val: 15, limited: true, icon: 'sleigh' },
    gifts:      { cost: 200, kind: 'tax',     val: 15, limited: true, icon: 'gift' },
    nutcracker: { cost: 200, kind: 'army',    val: 15, limited: true, icon: 'nutcracker' },
    mistletoe:  { cost: 150, kind: 'growth',  val: 15, limited: true, icon: 'mistletoe' },
    cheer:      { cost: 150, kind: 'morale',  val: 5,  limited: true, icon: 'star' },
    elves:      { cost: 250, kind: 'know',    val: 10, limited: true, icon: 'elf' },
    // permanent prizes
    ornament:   { cost: 300, kind: 'reward',  val: 1,  max: 3, icon: 'ornament' },
    stocking:   { cost: 400, plasmid: 250,          max: 5, icon: 'stocking' },
    present:    { cost: 300, phage: 50,             max: 5, icon: 'gift' },
    // Expansion 3.0: more permanent prizes (they keep working after the event ends)
    snow_globe:  { cost: 350, kind: 'storage',   val: 2, max: 3, perm: true, icon: 'globe' },
    gingerbread: { cost: 400, kind: 'minmorale', val: 1, max: 3, perm: true, icon: 'ginger' },
    sleigh_bell: { cost: 350, kind: 'tax',       val: 2, max: 3, perm: true, icon: 'bell' },
    north_star:  { cost: 350, kind: 'food',      val: 3, max: 3, perm: true, icon: 'nstar' },
    candy_forge: { cost: 400, kind: 'army',      val: 2, max: 3, perm: true, icon: 'forge' },
    frost_crown: { cost: 600, kind: 'morale',    val: 1, max: 3, perm: true, icon: 'crown' }
};

function state(){
    if (!global.stats['ex_event'] || typeof global.stats.ex_event !== 'object'){
        global.stats['ex_event'] = { id: '', canes: 0, earned: 0, spent: 0, perks: {}, bought: {}, gift: '', end: 0, ornaments: 0, frac: 0 };
    }
    let s = global.stats.ex_event;
    ['canes','earned','spent','end','ornaments','frac'].forEach(function(k){ if (typeof s[k] !== 'number'){ s[k] = 0; } });
    if (!s.perks || typeof s.perks !== 'object'){ s.perks = {}; }
    if (!s.bought || typeof s.bought !== 'object'){ s.bought = {}; }
    if (!s.keep || typeof s.keep !== 'object'){ s.keep = {}; }
    if (!s.q || typeof s.q !== 'object'){ s.q = { day: '', list: [] }; }
    if (!s.boss || typeof s.boss !== 'object'){ s.boss = { best: 0, day: '', paid: 0 }; }
    if (!s.snow || typeof s.snow !== 'object'){ s.snow = { day: '', won: {} }; }
    ['boss_best','realT'].forEach(function(k){ if (typeof s[k] !== 'number'){ s[k] = 0; } });
    return s;
}

function current(){
    let now = eventNow();
    if (!now){ return null; }
    let s = state();
    if (exEvents.xmas.active(now)){
        let id = exEvents.xmas.id(now);
        if (s.id !== id){
            // a new Christmas: fresh canes and shop (permanent prizes you already have stay)
            if (s.boss && s.boss.sent > 0 && global.civic && global.civic.garrison){ global.civic.garrison.workers += s.boss.sent; }
            s.id = id; s.canes = 50; s.earned = 50; s.spent = 0; s.perks = {}; s.bought = {}; s.gift = ''; s.frac = 0;
            s.q = { day: '', list: [] }; s.boss = { best: 0, day: '', paid: 0 }; s.snow = { day: '', won: {} };
            s.end = exEvents.xmas.end(now);
            messageQueue(loc('ex_xmas_start'),'special',false,['events']);
        }
        return { key: 'xmas', now: now, s: s };
    }
    return null;
}

// Limited perks count only while the verified date is before the event's end
function perkActive(key){
    let s = global.stats['ex_event'];
    if (!s || !s.perks || !s.perks[key]){ return false; }
    let now = eventNow();
    return now !== null && now.getTime() < s.end;
}

export function eventBonus(kind){
    let total = 0;
    Object.keys(xmasPrizes).forEach(function(k){
        let p = xmasPrizes[k];
        if (p.kind === kind && p.limited && perkActive(k)){ total += p.val; }
    });
    let s = global.stats['ex_event'];
    if (kind === 'reward'){
        total += s && s.ornaments ? s.ornaments * xmasPrizes.ornament.val : 0;
    }
    // permanent prizes (kept forever in s.keep)
    if (s && s.keep){
        Object.keys(s.keep).forEach(function(k){
            let p = xmasPrizes[k];
            if (p && p.perm && p.kind === kind){ total += s.keep[k] * p.val; }
        });
    }
    return total;
}
exHooks.eventBonus = function(kind){
    return global.race && global.race['divine_trial'] ? 0 : eventBonus(kind);
};

// Once per long game loop: earn Candy Canes and resync the clock.
// Expansion 3.0: passive Candy Canes come from real time played (1 per real minute), not game days or population,
// so Time Speed and huge populations don't make them too easy. Daily quests, the boss and snowball fights give the rest.
let lastWorld = 0;
export function eventTick(){
    if (!net.checked || Date.now() - net.checked > 600000){ eventSync(); }
    let ev = current();
    // the event ended (or the game went offline for good): troops at the Frost Tyrant come home
    if (!ev && net.offset !== null && global.stats.ex_event && global.stats.ex_event.boss && global.stats.ex_event.boss.sent > 0){ bossRecall(); }
    if (!ev || !global.race || global.race.species === 'protoplasm'){ return; }
    let tnow = Date.now();
    let secs = lastWorld ? Math.min(5, (tnow - lastWorld) / 1000) : 0;
    lastWorld = tnow;
    worldTick(ev, secs);
    if (document.getElementById('exEvent')){ worldArena(ev); }
    let now = Date.now();
    if (!ev.s.realT || now - ev.s.realT > 600000){ ev.s.realT = now; }
    let mins = (now - ev.s.realT) / 60000;
    if (mins >= 1){
        let n = Math.floor(mins);
        ev.s.realT += n * 60000;
        ev.s.canes += n;
        ev.s.earned += n;
    }
    questTick(ev);
}

// ------------------------------------------------------------------ daily quests (3 new ones every real day)
const questPool = ['build','citizens','research','knowledge','days','snowball','boss','spend','soldiers'];
function cityCount(){
    let n = 0;
    Object.keys(global.city || {}).forEach(function(k){ if (global.city[k] && typeof global.city[k].count === 'number'){ n += global.city[k].count; } });
    return n;
}
function techCount(){ let n = 0; Object.keys(global.tech || {}).forEach(k => n += Number(global.tech[k]) || 0); return n; }
function questValue(type, s){
    switch (type){
        case 'build': return cityCount();
        case 'citizens': return global.resource[global.race.species] ? global.resource[global.race.species].amount : 0;
        case 'research': return techCount();
        case 'knowledge': return global.stats.know || 0;
        case 'days': return global.stats.days || 0;
        case 'snowball': return Object.keys(s.snow.won || {}).length && s.snow.day === s.q.day ? 1 : 0;
        case 'boss': return s.boss.day === s.q.day ? 1 : 0;   // sent troops to the Frost Tyrant today
        case 'spend': return s.spent;
        case 'soldiers': return global.civic && global.civic.garrison ? global.civic.garrison.workers : 0;
    }
    return 0;
}
function questMake(type, s){
    let base = questValue(type, s);
    switch (type){
        // kept small so a brand new civilization can finish them too
        case 'build': return { type, base, need: 10, reward: 50 };
        case 'citizens': return { type, base: 0, need: Math.max(10, Math.round(base * 1.03) + 3), reward: 40 };
        case 'research': return { type, base, need: 3, reward: 60 };
        case 'knowledge': return { type, base, need: Math.max(500, Math.round(global.resource.Knowledge ? global.resource.Knowledge.max : 500)), reward: 50 };
        case 'days': return { type, base, need: 45, reward: 40 };
        case 'snowball': return { type, base: 0, need: 1, reward: 60 };
        case 'boss': return { type, base: 0, need: 1, reward: 50 };
        case 'spend': return { type, base, need: 100, reward: 40 };
        case 'soldiers': return { type, base: 0, need: Math.max(5, Math.round(base * 1.05) + 2), reward: 40 };
    }
}
function questTick(ev){
    let s = ev.s;
    let day = ev.now.toISOString().slice(0, 10);
    // v2 quests are easier: re-roll today's list once if none of it is finished yet
    if (s.q.day !== day || (s.q.v !== 2 && !s.q.list.some(q => q.done))){
        // the same three quests for everyone that day (picked from the date)
        let seed = Number(day.replace(/-/g, '')) % 233280;
        // quests that need an army are swapped out for players who don't have one yet
        let army = global.civic && global.civic.garrison && global.civic.garrison.display && global.civic.garrison.max >= 5;
        let pool = questPool.filter(k => army || !['snowball','boss','soldiers'].includes(k));
        let list = [];
        for (let i = 0; i < 3; i++){
            seed = (seed * 9301 + 49297) % 233280;
            let k = pool.splice(Math.floor(seed / 233280 * pool.length), 1)[0];
            list.push(questMake(k, s));
        }
        s.q = { day: day, list: list, v: 2 };
    }
    s.q.list.forEach(function(q){
        if (q.done){ return; }
        let have = questValue(q.type, s) - q.base;
        q.have = Math.max(0, have);
        if (have >= q.need){
            q.done = true;
            s.canes += q.reward; s.earned += q.reward;
            messageQueue(loc('ex3_quest_done',[loc(`ex3_quest_${q.type}`,[q.need.toLocaleString()]), q.reward]),'success',false,['events']);
        }
    });
}

// ------------------------------------------------------------------ the Frost Tyrant (worldwide boss)
// One Frost Tyrant for every player: its health is shared online, so everyone's damage adds up. Deploy as many soldiers
// as you want; while they fight they deal damage every second (soldiers x army strength), which is sent to the shared
// counter every 15 seconds. Each tier has 1 billion health and every tier doubles. The event tab needs a connection,
// so nothing is dealt (or lost) while you are offline.
const worldUrl = 'https://abacus.jasoncameron.dev';
const worldNs = 'evolve-fanfork-v3', worldKey = 'frost-tyrant-2026';
// this counter's own key (anyone can read it in the game files; it only lets the game add damage)
const worldTok = 'e99d2f22-d639-4ac1-87f4-2b19e8d84afe';
const world = { total: null, err: false, busy: false, last: 0, synced: 0 };
function soldierPower(){ return global.civic && global.civic.garrison ? Math.max(1, armyRating(100, 'army', 0) / 100) : 1; }
export function tyrantTierHp(t){ return 1e9 * (2 ** (t - 1)); }
// which tier the world is on, and how much of it is left
export function tyrantTier(total){
    let t = 1, left = total || 0;
    while (left >= tyrantTierHp(t) && t < 60){ left -= tyrantTierHp(t); t++; }
    return { tier: t, done: left, hp: tyrantTierHp(t) };
}
function bossState(s){
    let b = s.boss;
    ['best','sent','pending','dealt','lastTier','share','shareTier'].forEach(function(k){ if (typeof b[k] !== 'number' || !isFinite(b[k])){ b[k] = 0; } });
    if (typeof b.day !== 'string'){ b.day = ''; }
    return b;
}
function worldSync(ev){
    if (world.busy || typeof fetch !== 'function'){ return; }
    let b = bossState(ev.s);
    let send = Math.floor(b.pending);
    world.busy = true;
    let req = send >= 1
        ? fetch(`${worldUrl}/update/${worldNs}/${worldKey}?value=${send}`, { method: 'POST', headers: { Authorization: `Bearer ${worldTok}` }, cache: 'no-store' })
        : fetch(`${worldUrl}/get/${worldNs}/${worldKey}`, { cache: 'no-store' });
    req.then(r => r.json()).then(function(j){
        if (typeof j.value !== 'number'){ throw new Error('bad'); }
        if (send >= 1){ b.pending = Math.max(0, b.pending - send); b.dealt += send; }
        world.total = j.value; world.err = false; world.synced = Date.now();
        worldRewards(ev);
    }).catch(function(){ world.err = true; }).finally(function(){ world.busy = false; world.last = Date.now(); });
}
function reward(ev, n, msg){
    ev.s.canes += n; ev.s.earned += n;
    messageQueue(`${msg} ${loc('ex3_canes_won',[n])}`,'success',false,['events']);
}
// tiers the world beat while your troops were out, and your own share of the current tier
function worldRewards(ev){
    let b = bossState(ev.s);
    let w = tyrantTier(world.total);
    if (!b.lastTier){ b.lastTier = w.tier; }
    if (w.tier > b.lastTier){
        if (b.sent > 0 || b.share > 0){
            let n = Math.min(5, w.tier - b.lastTier);
            reward(ev, 40 * n, loc('ex3_wboss_fell',[w.tier - 1]));
            b.best = Math.max(b.best, w.tier - 1);
            ev.s.boss_best = Math.max(ev.s.boss_best, w.tier - 1);
        }
        b.lastTier = w.tier;
    }
    if (b.shareTier !== w.tier){ b.shareTier = w.tier; b.share = 0; }
}
// your damage this tick (called from eventTick with real seconds)
function worldTick(ev, secs){
    let b = bossState(ev.s);
    if (b.sent > 0 && !world.err && world.total !== null){
        let dmg = b.sent * soldierPower() * secs;
        b.pending += dmg;
        // every 10% of the tier you deal yourself gives 10 Candy Canes (up to 10 times per tier)
        let w = tyrantTier(world.total);
        if (b.shareTier === w.tier){
            let before = Math.floor(b.share / (w.hp * 0.1));
            b.share += dmg;
            let after = Math.min(10, Math.floor(b.share / (w.hp * 0.1)));
            if (after > before){ reward(ev, 10 * (after - before), loc('ex3_wboss_share',[after * 10])); }
        }
    }
    let wait = b.sent > 0 || b.pending >= 1 ? 15000 : 30000;
    if (Date.now() - world.last > wait){ worldSync(ev); }
}
export function bossDeploy(n){
    let ev = current();
    if (!ev || world.err || world.total === null){ return false; }
    n = Math.min(Math.floor(n), exFreeSoldiers());
    if (!(n > 0)){ return false; }
    let b = bossState(ev.s);
    global.civic.garrison.workers -= n;
    b.sent += n;
    let day = ev.now.toISOString().slice(0, 10);
    if (b.day !== day){ b.day = day; reward(ev, 15, loc('ex3_wboss_daily')); }
    worldArena(ev);
    return true;
}
export function bossRecall(){
    let s = state();
    let b = bossState(s);
    if (b.sent > 0 && global.civic && global.civic.garrison){ global.civic.garrison.workers += b.sent; }
    b.sent = 0;
    arenaRemove('xmasboss');
}
// the battle picture: your troops against the shared Tyrant, whose health bar is the world's
function worldArena(ev){
    let b = bossState(ev.s);
    let a = arenaGet('xmasboss');
    if (b.sent <= 0){ if (a){ arenaRemove('xmasboss'); } return; }
    let w = tyrantTier(world.total || 0);
    if (!a || a.tier !== w.tier || a.sent !== b.sent){
        a = arenaCreate('xmasboss', { theme: 'xmas', indestructible: true, terrain: arenaTerrain('xmas', 777, { n: 6 }) });
        a.tier = w.tier; a.sent = b.sent;
        arenaAddAllies(a, { n: b.sent, power: 1, hp: 1e9, rate: 1.3, range: 34, speed: 15, kind: 'soldier', immortal: true });
        arenaAddEnemies(a, { n: 1, boss: true, kind: 'snowlord', label: loc('ex3_boss_name',[w.tier]), ai: 'ranged', range: 60, rate: 1.1, speed: 10,
            hp: 1e15, power: 1, special: ['frost','volley','dash'], r: 8, spawn: 'right', color: '#1d4f8a', immortal: true });
        arenaAddEnemies(a, { n: 4, kind: 'hound', ai: 'melee', speed: 24, rate: 1.4, hp: 1e15, power: 1, color: '#8fb8de', immortal: true });
    }
    let boss = a.units.find(u => u.boss);
    if (boss){ boss.hp = boss.max * Math.max(0.01, 1 - (w.done + b.pending) / w.hp); }
    a.title = loc('ex3_boss_title',[w.tier]);
    a.sub = loc('ex3_wboss_sub',[b.sent.toLocaleString()]);
}
export function bossInfoText(){
    let ev = current();
    if (!ev){ return ''; }
    let b = bossState(ev.s);
    if (world.err){ return loc('ex3_wboss_offline'); }
    if (world.total === null){ return loc('ex3_wboss_loading'); }
    let w = tyrantTier(world.total);
    let left = Math.max(0, w.hp - w.done - b.pending);
    return loc('ex3_wboss_info',[w.tier, fmtBig(left), fmtBig(w.hp), Math.max(0, (1 - left / w.hp) * 100).toFixed(2), b.sent.toLocaleString(), fmtBig(b.dealt + b.pending), fmtBig(b.sent * soldierPower())]);
}
function fmtBig(v){
    if (v < 1e4){ return Math.floor(v).toLocaleString(); }
    let u = ['K','M','B','T','Qa','Qi'], i = -1;
    while (v >= 1000 && i < u.length - 1){ v /= 1000; i++; }
    return `${v.toFixed(2)}${u[i]}`;
}

// ------------------------------------------------------------------ snowball fight (capture every snow fort)
const snowDiff = { easy: { elves: 8, reward: 20 }, normal: { elves: 14, reward: 40 }, hard: { elves: 22, reward: 70 } };
const snowFight = { sent: 0, diff: '' };
export function snowStart(diff){
    let ev = current();
    if (!ev || arenaGet('snowball') || !snowDiff[diff]){ return false; }
    let n = Math.min(exFreeSoldiers(), 40);
    if (n < 5){ return false; }
    global.civic.garrison.workers -= n;
    snowFight.sent = n; snowFight.diff = diff;
    let bases = [{ x: 60, y: 22, r: 9, owner: 'enemy' }, { x: 95, y: 66, r: 9, owner: 'enemy' }, { x: 132, y: 30, r: 9, owner: 'enemy' }];
    let a = arenaCreate('snowball', {
        theme: 'snow', title: loc('ex3_snow_title',[loc(`ex3_snow_${diff}`)]), timer: 120, bases: bases,
        terrain: arenaTerrain('snow', 31, { n: 6 }),
        onStep(ar){
            let held = ar.bases.filter(b => b.owner === 'ally').length;
            ar.sub = loc('ex3_snow_sub',[held, ar.bases.length]);
            if (held === ar.bases.length && ar.state === 'fight'){ ar.state = 'won'; snowEnd(ar, true); }
            else if (arenaAlive(ar, 'ally') === 0 && ar.state === 'fight'){ ar.state = 'lost'; snowEnd(ar, false); }
        },
        onEnd(why, ar){ snowEnd(ar, false); }
    });
    // snowballs don't hurt for real: knocked-out soldiers just walk home
    arenaAddAllies(a, { n: n, power: 1, hp: 3, rate: 0.9, range: 28, speed: 16, snow: true });
    let elves = snowDiff[diff].elves;
    let made = arenaAddEnemies(a, { n: elves, kind: 'imp', ai: 'ranged', range: 26, rate: 0.8, speed: 13, hp: 3, power: 1, snow: true, spawn: 'any' });
    made.forEach(function(u, i){ u.home = bases[i % bases.length]; u.x = u.home.x + (Math.random() - 0.5) * 10; u.y = u.home.y + (Math.random() - 0.5) * 10; u.px = u.x; u.py = u.y; });
    arenaBanner(a, loc('ex3_snow_go'), 2);
    return true;
}
function snowEnd(a, won){
    if (a._ended){ return; }
    a._ended = true;
    if (global.civic && global.civic.garrison){ global.civic.garrison.workers += snowFight.sent; }
    snowFight.sent = 0;
    let ev = current();
    let msg = loc(won ? 'ex3_snow_won' : 'ex3_snow_lost');
    if (won && ev){
        let day = ev.now.toISOString().slice(0, 10);
        if (ev.s.snow.day !== day){ ev.s.snow = { day: day, won: {} }; }
        if (!ev.s.snow.won[snowFight.diff]){
            ev.s.snow.won[snowFight.diff] = 1;
            let r = snowDiff[snowFight.diff].reward;
            ev.s.canes += r; ev.s.earned += r;
            msg += ' ' + loc('ex3_canes_won',[r]);
        }
        else { msg += ' ' + loc('ex3_snow_again'); }
    }
    arenaBanner(a, msg, 4);
    messageQueue(msg, won ? 'success' : 'warning', false, ['events']);
    setTimeout(function(){ arenaRemove('snowball'); }, 4000);
}

function buy(key){
    let ev = current();
    if (!ev){ return false; }
    let s = ev.s, p = xmasPrizes[key];
    let owned = p.limited ? (s.perks[key] ? 1 : 0) : (key === 'ornament' ? s.ornaments : (p.perm ? (s.keep[key] || 0) : (s.bought[key] || 0)));
    if (owned >= (p.max || 1) || s.canes < p.cost){ return false; }
    s.canes -= p.cost;
    s.spent += p.cost;
    if (p.limited){ s.perks[key] = 1; }
    else if (key === 'ornament'){ s.ornaments++; }
    else if (p.perm){ s.keep[key] = (s.keep[key] || 0) + 1; }
    else {
        s.bought[key] = (s.bought[key] || 0) + 1;
        if (p.plasmid){
            let res = global.race.universe === 'antimatter' ? 'AntiPlasmid' : 'Plasmid';
            global.prestige[res].count += p.plasmid;
        }
        if (p.phage){ global.prestige.Phage.count += p.phage; }
    }
    messageQueue(loc('ex_xmas_bought',[loc(`ex_xmas_${key}`)]),'success',false,['events']);
    if (s.spent >= 1000){ unlockAchieve('xmas_spirit'); }
    return true;
}

function openGift(){
    let ev = current();
    if (!ev){ return 0; }
    let day = ev.now.toISOString().slice(0, 10);
    if (ev.s.gift === day){ return 0; }
    ev.s.gift = day;
    let n = 25 + Math.floor(Math.random() * 51);
    if (ev.now.getUTCDate() === 25){ n += 200; }
    ev.s.canes += n;
    ev.s.earned += n;
    messageQueue(loc('ex_xmas_gift_got',[n]),'success',false,['events']);
    return n;
}

// ------------------------------------------------------------------ art
const art = {
    cane: '<path d="M22 54 V22 a10 10 0 0 1 20 0 v4" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M22 54 V22 a10 10 0 0 1 20 0 v4" stroke="#e53935" stroke-width="8" fill="none" stroke-linecap="round" stroke-dasharray="5 5"/>',
    cocoa: '<rect x="16" y="26" width="26" height="26" rx="4" fill="#c0392b"/><path d="M42 32 h6 a5 5 0 0 1 0 10 h-6" stroke="#c0392b" stroke-width="4" fill="none"/><ellipse cx="29" cy="27" rx="12" ry="3" fill="#6d3b1f"/><path d="M24 20 q3-5 0-10 M32 20 q3-5 0-10" stroke="#ddd" stroke-width="2" fill="none"/>',
    sleigh: '<path d="M10 40 h34 l8-12 h4 l-8 16 h-38z" fill="#c0392b"/><path d="M8 50 h46" stroke="#ffd66b" stroke-width="3"/><path d="M14 44 v6 M44 44 v6" stroke="#ffd66b" stroke-width="2"/><rect x="18" y="26" width="12" height="12" fill="#2e7d32"/><rect x="31" y="30" width="9" height="8" fill="#1565c0"/>',
    gift: '<rect x="14" y="26" width="36" height="26" fill="#2e7d32"/><rect x="12" y="20" width="40" height="8" fill="#388e3c"/><rect x="29" y="20" width="6" height="32" fill="#e53935"/><path d="M32 20 c-8-10 -16-4 -10 0 M32 20 c8-10 16-4 10 0" stroke="#e53935" stroke-width="3" fill="none"/>',
    nutcracker: '<rect x="24" y="8" width="16" height="10" fill="#222"/><rect x="24" y="18" width="16" height="12" fill="#f1c27d"/><rect x="24" y="24" width="16" height="4" fill="#fff"/><rect x="22" y="30" width="20" height="16" fill="#c0392b"/><rect x="24" y="46" width="6" height="10" fill="#1565c0"/><rect x="34" y="46" width="6" height="10" fill="#1565c0"/><circle cx="32" cy="36" r="1.5" fill="#ffd66b"/>',
    mistletoe: '<path d="M32 10 v12" stroke="#7a5230" stroke-width="2"/><ellipse cx="24" cy="30" rx="9" ry="5" fill="#2e7d32" transform="rotate(-30 24 30)"/><ellipse cx="40" cy="30" rx="9" ry="5" fill="#2e7d32" transform="rotate(30 40 30)"/><circle cx="30" cy="34" r="3" fill="#fff"/><circle cx="35" cy="35" r="3" fill="#fff"/><circle cx="32" cy="39" r="3" fill="#fff"/>',
    star: '<path d="M32 8l6.5 14 15 1.6-11.2 10 3.2 14.9L32 41l-13.5 7.5 3.2-14.9-11.2-10 15-1.6z" fill="#ffd66b"/>',
    elf: '<path d="M20 26 L32 4 L44 26z" fill="#2e7d32"/><circle cx="32" cy="5" r="3" fill="#fff"/><circle cx="32" cy="34" r="10" fill="#f1c27d"/><path d="M22 32 l-6 -4 M42 32 l6 -4" stroke="#f1c27d" stroke-width="3"/><rect x="24" y="44" width="16" height="12" fill="#c0392b"/><circle cx="28" cy="33" r="1.5" fill="#222"/><circle cx="36" cy="33" r="1.5" fill="#222"/>',
    ornament: '<rect x="28" y="10" width="8" height="6" fill="#ffd66b"/><circle cx="32" cy="34" r="18" fill="#1565c0"/><path d="M16 32 q16 8 32 0" stroke="#ffd66b" stroke-width="3" fill="none"/><circle cx="26" cy="28" r="3" fill="#fff" opacity=".6"/>',
    stocking: '<path d="M22 10 h18 v26 l10 8 a6 6 0 0 1 -6 10 l-16 -6 a8 8 0 0 1 -6 -8z" fill="#c0392b"/><rect x="20" y="8" width="22" height="8" fill="#fff"/>',
    globe: '<rect x="18" y="48" width="28" height="8" rx="2" fill="#6d4c41"/><circle cx="32" cy="30" r="18" fill="#cfe8ff" stroke="#fff" stroke-width="2"/><path d="M20 40 h24" stroke="#fff" stroke-width="4"/><path d="M32 20 l6 14 h-12z" fill="#1b5e20"/><circle cx="24" cy="24" r="1.5" fill="#fff"/><circle cx="40" cy="22" r="1.2" fill="#fff"/><circle cx="36" cy="30" r="1" fill="#fff"/>',
    ginger: '<path d="M16 56 V34 L32 18 L48 34 V56z" fill="#a0522d"/><path d="M14 36 L32 16 L50 36" stroke="#fff" stroke-width="3" fill="none" stroke-dasharray="3 2"/><rect x="28" y="42" width="8" height="14" fill="#5d2f12"/><rect x="20" y="38" width="6" height="6" fill="#ffd66b"/><rect x="38" y="38" width="6" height="6" fill="#ffd66b"/><circle cx="24" cy="30" r="2" fill="#e53935"/><circle cx="40" cy="30" r="2" fill="#43a047"/>',
    bell: '<path d="M32 12 c-10 0 -14 10 -14 22 l-4 8 h36 l-4 -8 c0 -12 -4 -22 -14 -22z" fill="#ffd66b" stroke="#c9a43b" stroke-width="2"/><circle cx="32" cy="46" r="4" fill="#c9a43b"/><path d="M24 10 q8 -6 16 0" stroke="#c0392b" stroke-width="3" fill="none"/>',
    nstar: '<path d="M32 4 L36 28 L60 32 L36 36 L32 60 L28 36 L4 32 L28 28z" fill="#fff8c4" stroke="#ffd66b" stroke-width="1.5"/><circle cx="32" cy="32" r="5" fill="#ffd66b"/>',
    forge: '<rect x="12" y="34" width="40" height="18" rx="2" fill="#5d4037"/><path d="M16 34 l6 -16 h20 l6 16" fill="#8d6e63"/><path d="M26 30 q6 -14 12 0" fill="#ff7043"/><path d="M22 46 l6 -10 m4 10 l6 -10" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M22 46 l6 -10" stroke="#e53935" stroke-width="3" stroke-dasharray="2 2"/>',
    crown: '<path d="M12 44 l4 -22 10 10 6 -16 6 16 10 -10 4 22z" fill="#bfe9ff" stroke="#fff" stroke-width="1.5"/><rect x="12" y="44" width="40" height="6" rx="2" fill="#7fb3d5"/><circle cx="32" cy="34" r="3" fill="#4fc3f7"/>'
};
export function xmasIcon(k, size){
    size = size || 40;
    return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true" style="vertical-align:middle">${art[k] || art.star}</svg>`;
}
function banner(){
    let flakes = '';
    for (let i = 0; i < 28; i++){
        let x = (i * 53) % 600, d = 4 + (i % 5), r = 1 + (i % 3) * 0.6;
        flakes += `<circle cx="${x}" cy="-5" r="${r}" fill="#fff" opacity=".85"><animate attributeName="cy" from="-5" to="125" dur="${d}s" begin="-${(i * 0.37) % d}s" repeatCount="indefinite"/><animate attributeName="cx" values="${x};${x + 8};${x}" dur="${d}s" repeatCount="indefinite"/></circle>`;
    }
    return `<svg viewBox="0 0 600 120" width="100%" role="img" aria-label="${loc('ex_xmas_title')}" style="display:block;border-radius:8px;max-height:120px">
        <defs><linearGradient id="xmSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1a3a"/><stop offset="1" stop-color="#23406e"/></linearGradient></defs>
        <rect width="600" height="120" fill="url(#xmSky)"/>
        <path d="M0 100 Q150 86 300 98 T600 94 V120 H0z" fill="#f4f8ff"/>
        <g transform="translate(470 18)"><path d="M30 0 L60 40 H44 L68 72 H-8 L16 40 H0z" fill="#1b5e20"/><rect x="24" y="72" width="12" height="12" fill="#6d4c41"/>
        <path d="M30 -10 l3 7 7 1 -5 5 1 7 -6 -3 -6 3 1 -7 -5 -5 7 -1z" fill="#ffd66b"/>
        <circle cx="20" cy="50" r="3" fill="#e53935"/><circle cx="40" cy="58" r="3" fill="#1e88e5"/><circle cx="32" cy="30" r="3" fill="#fdd835"/><circle cx="14" cy="64" r="3" fill="#fdd835"/><circle cx="50" cy="66" r="3" fill="#e53935"/></g>
        <g transform="translate(40 40) scale(.9)">${art.cane}</g>
        <g transform="translate(90 50) scale(.7)">${art.gift}</g>
        <text x="300" y="52" text-anchor="middle" font-family="Lato, sans-serif" font-size="26" fill="#fff">${loc('ex_xmas_title')}</text>
        ${flakes}
    </svg>`;
}

// ------------------------------------------------------------------ tab
export function drawEventTab(){
    let tab = $('#mTabEvent');
    if (!tab.length){ return; }
    clearElement(tab);
    if (net.offset === null && !net.busy){ eventSync(); }
    tab.append(`<div id="exEvent" style="max-width:820px">
        <div v-if="mode() === 'checking'" class="has-text-advanced">${loc('ex_event_checking')}</div>
        <div v-if="mode() === 'offline'">
            <h2 class="has-text-warning">${loc('ex_event_tab')}</h2>
            <p class="has-text-danger">${loc('ex_event_offline')}</p>
            <button class="button" @click="retry()">${loc('ex_event_retry')}</button>
        </div>
        <div v-if="mode() === 'none'">
            <h2 class="has-text-warning">${loc('ex_event_tab')}</h2>
            <p>${loc('ex_event_none')}</p>
            <p class="has-text-advanced">${loc('ex_event_upcoming')}</p>
            <p v-if="ornaments()" class="has-text-success">${loc('ex_event_keep')} {{ ornaments() }}</p>
        </div>
        <div v-if="mode() === 'xmas'">
            ${banner()}
            <div style="display:flex;align-items:center;gap:.6rem;flex-wrap:wrap;margin:.6rem 0">
                ${xmasIcon('cane', 36)}
                <span class="has-text-warning" style="font-size:1.2rem">{{ fmt(s.canes) }} ${loc('ex_xmas_canes')}</span>
                <span class="has-text-advanced">${loc('ex_xmas_ends')} {{ left() }}</span>
            </div>
            <div class="has-text-advanced">${loc('ex_xmas_earn')}</div>
            <div style="margin:.5rem 0">
                <button class="button is-success" :disabled="giftDone()" @click="gift()">${xmasIcon('gift', 22)} {{ giftLabel() }}</button>
            </div>
            <h3 class="has-text-warning" style="margin-top:.8rem">${loc('ex3_quests')}</h3>
            <div class="has-text-advanced">${loc('ex3_quests_desc')}</div>
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:.5rem;margin:.4rem 0">
                <div v-for="q in quests()" :key="q.type" style="border:1px solid rgba(128,128,128,.4);border-radius:6px;padding:.4rem">
                    <div :class="q.done ? 'has-text-success' : 'has-text-warning'">{{ q.name }}</div>
                    <div class="ex-ach-bar"><span :style="{ width: q.pct + '%' }"></span></div>
                    <div class="has-text-advanced">{{ q.prog }} · ${loc('ex3_quest_reward')} {{ q.reward }}</div>
                </div>
            </div>
            <h3 class="has-text-warning" style="margin-top:.8rem">${loc('ex3_boss_head')}</h3>
            <div class="has-text-advanced">${loc('ex3_boss_desc')}</div>
            <div class="ex-boss-arena" v-pre style="margin:.3rem 0"></div>
            <div style="display:flex;gap:.4rem;align-items:center;flex-wrap:wrap">
                <span>${loc('ex3_free_soldiers')} {{ free() }}</span>
                <input class="input is-small" type="number" min="1" style="width:7rem" v-model.number="send">
                <button class="button is-small is-danger" @click="boss(send)">${loc('ex3_wboss_send')}</button>
                <button class="button is-small is-danger is-outlined" @click="boss(1e15)">${loc('ex3_wboss_send_all')}</button>
                <button class="button is-small" @click="recall()">${loc('ex3_wboss_recall')}</button>
            </div>
            <div class="has-text-advanced">{{ bossInfo() }}</div>
            <div>
            </div>
            <h3 class="has-text-warning" style="margin-top:.8rem">${loc('ex3_snow_head')}</h3>
            <div class="has-text-advanced">${loc('ex3_snow_desc')}</div>
            <div class="ex-snow-arena" v-pre style="margin:.3rem 0"></div>
            <div style="display:flex;gap:.4rem;align-items:center;flex-wrap:wrap">
                <button v-for="d in ['easy','normal','hard']" :key="d" class="button is-small is-info" :disabled="fighting('snowball')" @click="snow(d)">{{ snowLabel(d) }}</button>
            </div>
            <h3 class="has-text-warning" style="margin-top:.8rem">${loc('ex_xmas_limited')}</h3>
            <div class="has-text-advanced">${loc('ex_xmas_limited_desc')}</div>
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:.5rem;margin:.4rem 0">
                <div v-for="p in prizes(true)" :key="p.key" :class="['ex-card', p.maxed ? 'ex-maxed' : (p.can ? 'ex-can' : 'ex-cant')]" style="display:flex;gap:.5rem;align-items:center;border:1px solid rgba(128,128,128,.4);border-radius:6px;padding:.4rem">
                    <span v-html="p.icon"></span>
                    <div style="flex:1"><div class="has-text-warning">{{ p.name }}</div><div>{{ p.desc }}</div>
                        <button class="button is-small" style="margin-top:.2rem" :disabled="!p.can" @click="buy(p.key)">{{ p.label }}</button></div>
                </div>
            </div>
            <h3 class="has-text-warning" style="margin-top:.8rem">${loc('ex_xmas_permanent')}</h3>
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:.5rem;margin:.4rem 0">
                <div v-for="p in prizes(false)" :key="p.key" :class="['ex-card', p.maxed ? 'ex-maxed' : (p.can ? 'ex-can' : 'ex-cant')]" style="display:flex;gap:.5rem;align-items:center;border:1px solid rgba(128,128,128,.4);border-radius:6px;padding:.4rem">
                    <span v-html="p.icon"></span>
                    <div style="flex:1"><div class="has-text-warning">{{ p.name }}</div><div>{{ p.desc }}</div>
                        <button class="button is-small" style="margin-top:.2rem" :disabled="!p.can" @click="buy(p.key)">{{ p.label }}</button></div>
                </div>
            </div>
            <div class="has-text-advanced">${loc('ex_xmas_spirit_note')} ({{ fmt(s.spent) }}/1,000)</div>
        </div>
        <div v-if="mode() !== 'xmas' && keeps()" class="has-text-success" style="margin-top:.5rem">{{ keeps() }}</div>
    </div>`);
    let tick = { n: 0 };
    vBind({
        el: '#exEvent',
        data: { s: state(), t: tick, send: 100 },
        methods: {
            fmt(v){ return Math.floor(v || 0).toLocaleString(); },
            mode(){
                this.t.n;
                if (net.offset === null){ return net.error ? 'offline' : 'checking'; }
                return current() ? 'xmas' : 'none';
            },
            retry(){ eventSync(); },
            ornaments(){ let s = global.stats['ex_event']; return s && s.ornaments ? loc('ex_xmas_ornament_have',[s.ornaments]) : ''; },
            keeps(){
                let s = global.stats['ex_event'];
                if (!s || !s.keep){ return ''; }
                let list = Object.keys(s.keep).filter(k => s.keep[k] > 0 && xmasPrizes[k]).map(k => `${loc(`ex_xmas_${k}`)} x${s.keep[k]}`);
                return list.length ? loc('ex3_xmas_keeps',[list.join(', ')]) : '';
            },
            left(){
                this.t.n;
                let now = eventNow();
                if (!now){ return ''; }
                let ms = Math.max(0, this.s.end - now.getTime());
                let d = Math.floor(ms / 86400000), h = Math.floor(ms % 86400000 / 3600000);
                return loc('ex_xmas_left',[d, h]);
            },
            giftDone(){
                this.t.n;
                let now = eventNow();
                return !now || this.s.gift === now.toISOString().slice(0, 10);
            },
            giftLabel(){ return this.giftDone() ? loc('ex_xmas_gift_done') : loc('ex_xmas_gift'); },
            gift(){ openGift(); this.t.n++; },
            quests(){
                this.t.n;
                return (this.s.q && this.s.q.list ? this.s.q.list : []).map(function(q){
                    let have = q.done ? q.need : Math.min(q.need, q.have || 0);
                    return { type: q.type, done: q.done, reward: q.reward, name: loc(`ex3_quest_${q.type}`,[q.need.toLocaleString()]),
                        pct: Math.round(have / q.need * 100), prog: q.done ? loc('ex3_quest_complete') : `${Math.floor(have).toLocaleString()} / ${q.need.toLocaleString()}` };
                });
            },
            fighting(id){ this.t.n; return !!arenaGet(id); },
            boss(n){ if (!bossDeploy(n || 0)){ messageQueue(loc(world.err || world.total === null ? 'ex3_wboss_offline' : 'ex3_need_soldiers',[1]),'warning',false,['events']); } this.t.n++; },
            recall(){ bossRecall(); this.t.n++; },
            free(){ this.t.n; return exFreeSoldiers().toLocaleString(); },
            bossInfo(){ this.t.n; return bossInfoText(); },
            snow(d){ if (!snowStart(d)){ messageQueue(loc('ex3_need_soldiers',[5]),'warning',false,['events']); } this.t.n++; },
            snowLabel(d){
                this.t.n;
                let won = this.s.snow && this.s.snow.won && this.s.snow.won[d] && eventNow() && this.s.snow.day === eventNow().toISOString().slice(0, 10);
                return loc('ex3_snow_btn',[loc(`ex3_snow_${d}`), snowDiff[d].reward]) + (won ? ' ✓' : '');
            },
            buy(k){ buy(k); this.t.n++; },
            prizes(limited){
                this.t.n; this.s.canes;
                let s = this.s;
                return Object.keys(xmasPrizes).filter(function(k){ return !!xmasPrizes[k].limited === limited; }).map(function(k){
                    let p = xmasPrizes[k];
                    let owned = p.limited ? (s.perks[k] ? 1 : 0) : (k === 'ornament' ? s.ornaments : (p.perm ? (s.keep[k] || 0) : (s.bought[k] || 0)));
                    let max = p.max || 1;
                    let desc = p.kind ? loc(`ex_bonus_${p.kind}`,[p.val]) + (p.perm ? ` ${loc('ex3_xmas_forever')}` : '') : (p.plasmid ? loc('ex_xmas_plasmid',[p.plasmid]) : loc('ex_xmas_phage',[p.phage]));
                    return {
                        key: k, name: loc(`ex_xmas_${k}`), desc: desc, icon: xmasIcon(p.icon, 40),
                        can: owned < max && s.canes >= p.cost, maxed: owned >= max,
                        label: owned >= max ? loc('ex_xmas_owned') : loc('ex_xmas_buy',[p.cost]) + (max > 1 ? ` (${owned}/${max})` : '')
                    };
                });
            }
        }
    });
    // refresh the clock-based parts every few seconds
    let timer = setInterval(function(){
        if (!document.getElementById('exEvent')){ clearInterval(timer); return; }
        if (document.getElementById('exEvent').offsetParent !== null){ tick.n++; }
    }, 2000);
    let mountArenas = function(){
        let b = $('#exEvent .ex-boss-arena')[0], sn = $('#exEvent .ex-snow-arena')[0];
        if (b && !b.dataset.bound){ b.dataset.bound = 1; arenaMount('xmasboss', b, { theme: 'xmas', idle: loc('ex3_boss_idle'), maxHeight: '260px' }); }
        if (sn && !sn.dataset.bound){ sn.dataset.bound = 1; arenaMount('snowball', sn, { theme: 'snow', idle: loc('ex3_snow_idle'), maxHeight: '260px' }); }
    };
    setTimeout(mountArenas, 50);
    let mt = setInterval(function(){ if (!document.getElementById('exEvent')){ clearInterval(mt); return; } mountArenas(); }, 3000);
    exPetPanel(tab);
}
