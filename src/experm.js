import { skilledActive } from './skilled.js';
// Expansion 3.0: everything you buy that stays after a reset (saved in global.stats.ex3, so it is the same for every
// species and universe, and the price never goes back down).
//  - Permanent Upgrades (ARPA -> CRISPR): paid with this run's resources, double cost per level
//  - Harmony Upgrades (ARPA -> CRISPR): paid with Harmony Crystals
//  - Tower of Hell Upgrades (ARPA -> CRISPR): paid with Demon Sigils from the Tower of Hell
//  - Void Powers (ARPA -> Void Powers): paid with Abyss Shards from the Abyss in Oblivion
//  - Sun Altar (ARPA -> Sun Altar): paid with Sun Relics from the Pyramid's undead Pharaoh
// Like every other perk they are switched off during Trial of the Gods.
import { global } from './vars.js';
import { loc } from './locale.js';
import { exHooks } from './expansion2.js';
import { vBind, messageQueue } from './functions.js';

export function ex3(){
    if (!global.stats['ex3'] || typeof global.stats.ex3 !== 'object'){ global.stats['ex3'] = {}; }
    let s = global.stats.ex3;
    ['perm','hg','up_tower','up_void','up_altar','up_eclipse','up_conquest'].forEach(function(k){ if (!s[k] || typeof s[k] !== 'object'){ s[k] = {}; } });
    ['seals','sigils','embers','shards','relics','pharaoh','toh_best','toh_runs','abyss_best','eclipse_best','gov_concord'].forEach(function(k){
        if (typeof s[k] !== 'number' || !isFinite(s[k])){ s[k] = 0; }
    });
    if (!s.toh_perk || typeof s.toh_perk !== 'object'){ s.toh_perk = {}; }
    // one-time move of the old City -> Science infinite upgrades into the permanent ones
    if (!s.migrated && global.city){
        Object.keys(exShops.perm.items).forEach(function(k){
            if (global.city[k] && typeof global.city[k].count === 'number'){
                s.perm[k] = Math.max(s.perm[k] || 0, global.city[k].count);
                delete global.city[k];
            }
        });
        s.migrated = 1;
    }
    return s;
}

// ---------------------------------------------------------------- shop definitions
// kind: bonus type, val: bonus per level, base: cost of level 1, max: level cap (0 = none)
export const exShops = {
    perm: {
        store: 'perm', cur: 'res',
        items: {
            inf_lattice:   { kind: 'storage', val: 1, res: { Neutronium: 5000, Adamantite: 8000 }, ex: { sigils: 20 } },
            inf_granary:   { kind: 'food',    val: 2, res: { Infernite: 2000, Graphene: 50000 }, ex: { sigils: 15 } },
            inf_treasury:  { kind: 'tax',     val: 2, res: { Bolognium: 20000, Vitreloy: 20000 }, ex: { sigils: 20 } },
            inf_archive:   { kind: 'know',    val: 1, res: { Orichalcum: 50000, Aerogel: 25000 }, ex: { shards: 10 } },
            inf_forge:     { kind: 'army',    val: 2, res: { Adamantite: 25000, Infernite: 5000 }, ex: { sigils: 25 } },
            inf_fertility: { kind: 'growth',  val: 3, res: { Nano_Tube: 10000, Stanene: 100000 }, ex: { shards: 10 } },
            inf_soul:      { kind: 'morale',  val: 1, res: { Soul_Gem: 5, Elerium: 5000 }, ex: { relics: 2 } },
            inf_spirit:    { kind: 'minmorale', val: 1, max: 30, res: { Soul_Gem: 8, Iridium: 250000 }, ex: { relics: 3 } },
            inf_ledger:    { kind: 'reward',  val: 1, res: { Bolognium: 40000, Orichalcum: 60000 }, ex: { shards: 25 } }
        }
    },
    harmony: {
        store: 'hg', cur: 'Harmony',
        items: {
            hg_harvest:   { kind: 'food',      val: 3, base: 4,  max: 20 },
            hg_vaults:    { kind: 'storage',   val: 3, base: 4,  max: 20 },
            hg_tithe:     { kind: 'tax',       val: 3, base: 5,  max: 20 },
            hg_legion:    { kind: 'army',      val: 3, base: 5,  max: 20 },
            hg_chorus:    { kind: 'growth',    val: 4, base: 4,  max: 20 },
            hg_wisdom:    { kind: 'know',      val: 2, base: 6,  max: 15 },
            hg_serenity:  { kind: 'minmorale', val: 2, base: 6,  max: 10 },
            hg_euphony:   { kind: 'morale',    val: 1, base: 8,  max: 10 },
            hg_echo:      { kind: 'reward',    val: 3, base: 10, max: 15 },
            hg_golems:    { kind: 'golem',     val: 10, base: 8, max: 10 }
        }
    },
    tower: {
        store: 'up_tower', cur: 'sigils',
        items: {
            tw_rifles:  { kind: 'tower_dmg',  val: 10, base: 10 },
            tw_armor:   { kind: 'tower_hp',   val: 10, base: 10 },
            tw_boots:   { kind: 'tower_speed', val: 5, base: 15, max: 10 },
            tw_medics:  { kind: 'tower_save', val: 4, base: 20, max: 10 },
            tw_banner:  { kind: 'army',       val: 2, base: 15 },
            tw_spoils:  { kind: 'tower_loot', val: 5, base: 25 },
            tw_brazier: { kind: 'tax',        val: 2, base: 15 }
        }
    },
    void: {
        store: 'up_void', cur: 'shards',
        items: {
            vp_edge:     { kind: 'abyss_dmg',  val: 10, base: 8 },
            vp_ward:     { kind: 'abyss_hp',   val: 10, base: 8 },
            vp_hollow:   { kind: 'storage',    val: 3,  base: 12 },
            vp_tribute:  { kind: 'tax',        val: 3,  base: 12 },
            vp_whisper:  { kind: 'know',       val: 2,  base: 15, max: 15 },
            vp_dread:    { kind: 'morale',     val: 1,  base: 25, max: 10 },
            vp_rift:     { kind: 'reward',     val: 2,  base: 30 }
        }
    },
    conquest: {
        store: 'up_conquest', cur: 'seals',
        items: {
            cq_legion: { kind: 'army', val: 0.5, base: 10 },
            cq_supply: { kind: 'storage', val: 0.5, base: 10 },
            cq_rations: { kind: 'food', val: 1, base: 15 }
        }
    },
    eclipse: {
        store: 'up_eclipse', cur: 'stones',
        items: {
            ecp_vault: { kind: 'storage', val: 0.5, base: 50 },
            ecp_legion: { kind: 'army', val: 0.5, base: 60 },
            ecp_harvest: { kind: 'food', val: 1, base: 50 },
            ecp_dawn: { kind: 'minmorale', val: 1, base: 100, max: 20 }
        }
    },
    altar: {
        store: 'up_altar', cur: 'relics',
        items: {
            al_sunfire:  { kind: 'golem',   val: 15, base: 3 },
            al_dawn:     { kind: 'food',    val: 4,  base: 3 },
            al_gold:     { kind: 'tax',     val: 4,  base: 3 },
            al_scarab:   { kind: 'growth',  val: 4,  base: 4 },
            al_eternity: { kind: 'reward',  val: 3,  base: 6 },
            al_ankh:     { kind: 'relics',  val: 10, base: 5 },
            al_obelisk:  { kind: 'minmorale', val: 2, base: 5, max: 10 }
        }
    }
};

export function exLevel(shop, key){
    let s = ex3();
    let store = s[exShops[shop].store];
    return store && typeof store[key] === 'number' ? store[key] : 0;
}

// Cost of the next level: base x 1.6 per level bought (x2 for the Permanent Upgrades); the price never resets
export function exShopCost(shop, key){
    let it = exShops[shop].items[key];
    let lvl = exLevel(shop, key);
    let mult = (shop === 'perm' ? 2 : 1.6) ** lvl;
    if (exShops[shop].cur === 'res'){
        let c = {};
        Object.keys(it.res).forEach(function(r){ c[r] = Math.round(it.res[r] * mult); });
        // and the fork's own currencies (Hell Sigils, Abyss Shards, Pharaoh Relics), doubling the same way
        Object.keys(it.ex || {}).forEach(function(r){ c[r] = Math.round(it.ex[r] * mult); });
        return c;
    }
    let c = {};
    c[exShops[shop].cur] = Math.round(it.base * mult);
    return c;
}

function have(cur){
    let s = ex3();
    if (cur === 'stones'){ return global.portal && global.portal.ex_eclipse ? global.portal.ex_eclipse.stones : 0; }
    if (cur === 'Harmony'){ return global.prestige.Harmony ? global.prestige.Harmony.count : 0; }
    if (['seals','sigils','shards','relics'].includes(cur)){ return s[cur]; }
    return global.resource[cur] ? global.resource[cur].amount : 0;
}
function spend(cur, n){
    let s = ex3();
    if (cur === 'stones'){ global.portal.ex_eclipse.stones -= n; }
    else if (cur === 'Harmony'){ global.prestige.Harmony.count -= n; }
    else if (['seals','sigils','shards','relics'].includes(cur)){ s[cur] -= n; }
    else { global.resource[cur].amount -= n; }
}
export function exCurName(cur){
    if (cur === 'stones'){ return loc('ex3_cur_stones'); }
    if (cur === 'Harmony'){ return loc('resource_Harmony_name'); }
    if (['seals','sigils','shards','relics','embers'].includes(cur)){ return loc(`ex3_cur_${cur}`); }
    return global.resource[cur] ? global.resource[cur].name : cur;
}

export function exShopCan(shop, key){
    if (trial()){ return false; }
    let it = exShops[shop].items[key];
    if (it.max && exLevel(shop, key) >= it.max){ return false; }
    if (shop === 'perm'){
        // a run resource you haven't discovered yet can't be spent
        if (!Object.keys(it.res).every(r => global.resource[r] && global.resource[r].display)){ return false; }
    }
    let c = exShopCost(shop, key);
    return Object.keys(c).every(r => have(r) >= c[r]);
}

export function exShopBuy(shop, key){
    if (!exShopCan(shop, key)){ return false; }
    let c = exShopCost(shop, key);
    Object.keys(c).forEach(r => spend(r, c[r]));
    let s = ex3();
    let store = s[exShops[shop].store];
    store[key] = (store[key] || 0) + 1;
    return true;
}

export function exPermanentPerkRows(){
    let rows = [];
    Object.keys(exShops).forEach(shop => {
        Object.keys(exShops[shop].items).forEach(key => {
            let level = exLevel(shop, key), item = exShops[shop].items[key];
            if (level > 0){
                let value = shop === 'perm' && item.kind === 'know' ? (1 - (1 - item.val / 100) ** level) * 100 : level * item.val;
                rows.push(`<div class="achievement"><span class="has-text-warning">${loc(`ex3_${key}`)} (${level})</span><span>${loc(`ex3_kind_${item.kind}`,[+value.toFixed(2)])}</span></div>`);
            }
        });
    });
    return rows.join('');
}
// ---------------------------------------------------------------- bonuses
function trial(){ if (skilledActive()){ return true; } return global.race && global.race['divine_trial'] ? true : false; }

// Sum of a bonus kind (percent) from every shop, plus the Hellfire Embers you carry and the Tower's level perks
export function exPermBonus(kind){
    if (trial() || (global.race && global.race['rationed'])){ return 0; }
    let total = 0;
    let s = ex3();
    Object.keys(exShops).forEach(function(shop){
        let items = exShops[shop].items;
        Object.keys(items).forEach(function(k){
            // Permanent Upgrades that cut costs compound instead (see exPermKnowMult)
            if (items[k].kind === kind && !(shop === 'perm' && kind === 'know')){ total += (s[exShops[shop].store][k] || 0) * items[k].val; }
        });
    });
    if (kind === 'army' || kind === 'tax'){ total += emberBonus(s.embers) * (kind === 'army' ? 1 : 0.5); }
    // Tower of Hell: a small perk for every difficulty you've completed, better with more stars
    Object.keys(s.toh_perk).forEach(function(d){
        let stars = s.toh_perk[d] || 0;
        let per = towerPerk(Number(d));
        if (per.kind === kind){ total += per.val * (1 + stars * 0.15); }
    });
    return total;
}
// Hellfire Embers: carried like Plasmids, the more you have the less each one adds
export function emberBonus(n){
    return n > 0 ? +(30 * Math.log(1 + n / 25)).toFixed(2) : 0;
}
const perkCycle = ['army','tax','storage','food','growth'];
export function towerPerk(d){
    return { kind: perkCycle[(d - 1) % perkCycle.length], val: 1 + Math.floor((d - 1) / 5) };
}

// Permanent Upgrades with -X% costs stack exponentially: each level takes X% off what is left, so they never hit a cap
export function exPermKnowMult(){
    if (trial() || (global.race && global.race['rationed'])){ return 1; }
    let m = 1;
    let items = exShops.perm.items;
    Object.keys(items).forEach(function(k){
        if (items[k].kind === 'know'){ m *= (1 - items[k].val / 100) ** exLevel('perm', k); }
    });
    return m;
}

exHooks.permBonus = exPermBonus;
exHooks.permKnowMult = exPermKnowMult;

// Expansion 3.0 ARPA projects (this run): Fort, Skyscraper, Shipyard, Grand Hotel, Grand Observatory, Colosseum
export function exArpaBonus(kind){
    let t = global.tech || {};
    let r = function(k){ return t[k] || 0; };
    switch (kind){
        // one job each: Fort houses soldiers (main.js), Skyscraper taxes, Shipyard storage, Hotel morale + growth,
        // Observatory Knowledge costs, Colosseum army + minimum morale
        case 'army': return r('ex_colosseum') * 2;
        case 'tax': return r('ex_skyscraper') * 3;
        case 'storage': return r('ex_shipyard') * 4;
        case 'growth': return r('ex_hotel') * 3;
        case 'know': return Math.min(r('ex_observatory'), 20);
        case 'morale': return Math.min(r('ex_hotel'), 15);
        case 'minmorale': return Math.min(r('ex_colosseum') * 2, 10);
    }
    return 0;
}
exHooks.arpaBonus = exArpaBonus;

// Skyscraper Business District (ARPA -> Projects): things to do inside your Skyscraper
const bizActions = {
    meeting: { wait: 20 },
    startup: { wait: 10 },
    ipo:     { wait: 60 },
    expo:    { wait: 30 }
};
function bizState(){
    if (!global.arpa['ex_sky'] || typeof global.arpa.ex_sky !== 'object'){ global.arpa['ex_sky'] = {}; }
    return global.arpa.ex_sky;
}
function today(){ return (global.stats.days || 0); }
export function bizReady(k){
    let st = bizState();
    return (global.tech['ex_skyscraper'] || 0) > 0 && today() - (st[k] || -9999) >= bizActions[k].wait;
}
export function bizDo(k){
    if (!bizReady(k)){ return ''; }
    let floors = global.tech['ex_skyscraper'] || 0;
    let money = global.resource.Money, know = global.resource.Knowledge;
    let msg = '';
    switch (k){
        case 'meeting': {
            let gain = Math.round(money.max * Math.min(0.3, 0.02 * floors));
            money.amount = Math.min(money.max, money.amount + gain);
            msg = loc('ex3_biz_meeting_done',[gain.toLocaleString()]);
            break;
        }
        case 'startup': {
            let spend = Math.round(know.amount * 0.1);
            if (spend <= 0){ return ''; }
            know.amount -= spend;
            let gain = Math.round(spend * (1 + floors * 0.25));
            money.amount = Math.min(money.max, money.amount + gain);
            msg = loc('ex3_biz_startup_done',[spend.toLocaleString(), gain.toLocaleString()]);
            break;
        }
        case 'ipo': {
            if (!global.race['ex_ev'] || typeof global.race.ex_ev !== 'object'){ global.race['ex_ev'] = { t: 999, m: 850, buffs: [] }; }
            if (!Array.isArray(global.race.ex_ev.buffs)){ global.race.ex_ev.buffs = []; }
            global.race.ex_ev.buffs.push({ k: 'tax', v: 5 + floors, d: 20 });
            msg = loc('ex3_biz_ipo_done',[5 + floors]);
            break;
        }
        case 'expo': {
            let spend = Math.round(money.amount * 0.05);
            if (spend <= 0){ return ''; }
            money.amount -= spend;
            let gain = Math.round(know.max * Math.min(0.25, 0.03 * floors));
            know.amount = Math.min(know.max, know.amount + gain);
            msg = loc('ex3_biz_expo_done',[spend.toLocaleString(), gain.toLocaleString()]);
            break;
        }
    }
    bizState()[k] = today();
    if (msg){ messageQueue(msg,'success',false,['progress']); }
    return msg;
}
exHooks.arpaPhysics = function(parent){
    if (!(global.tech['ex_skyscraper'] > 0)){ return; }
    let id = `exBiz${++uid}`;
    parent.append(`<div id="${id}" style="margin:1rem 0;max-width:50rem;border:1px solid rgba(100,160,220,.5);border-radius:6px;padding:.5rem .7rem">
        <div style="display:flex;gap:.7rem;align-items:center">${skylineArt()}<div><h3 class="has-text-warning">${loc('ex3_biz_title')}</h3><div class="has-text-advanced">${loc('ex3_biz_desc')}</div></div></div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(14rem,1fr));gap:.4rem;margin-top:.4rem">
            <div v-for="a in acts()" :key="a.k" style="border:1px solid rgba(128,128,128,.35);border-radius:6px;padding:.3rem .5rem">
                <div class="has-text-warning">{{ a.name }}</div><div>{{ a.desc }}</div>
                <button class="button is-small" :disabled="!a.ready" @click="go(a.k)">{{ a.label }}</button>
            </div>
        </div>
    </div>`);
    let tick = { n: 0 };
    vBind({
        el: `#${id}`,
        data: { t: tick },
        methods: {
            acts(){
                this.t.n;
                let floors = global.tech['ex_skyscraper'] || 0;
                return Object.keys(bizActions).map(function(k){
                    let left = bizActions[k].wait - (today() - (bizState()[k] || -9999));
                    return { k: k, name: loc(`ex3_biz_${k}`), desc: loc(`ex3_biz_${k}_desc`,[floors]), ready: bizReady(k),
                        label: bizReady(k) ? loc('ex3_biz_go') : loc('ex3_biz_wait',[Math.max(0, left)]) };
                });
            },
            go(k){ bizDo(k); this.t.n++; }
        }
    });
    let timer = setInterval(function(){
        if (!document.getElementById(id)){ clearInterval(timer); return; }
        tick.n++;
    }, 2000);
};
function skylineArt(){
    return `<svg class="ex-art" width="96" height="60" viewBox="0 0 96 60" aria-hidden="true"><rect width="96" height="60" rx="6" fill="#1b2b44"/><circle cx="80" cy="12" r="6" fill="#ffe28a"/>
        <rect x="8" y="26" width="14" height="34" fill="#3a4a66"/><rect x="26" y="10" width="16" height="50" fill="#4b6286"/><rect x="46" y="20" width="12" height="40" fill="#3a4a66"/><rect x="62" y="30" width="22" height="30" fill="#2e3c55"/>
        <g fill="#ffe28a"><rect x="29" y="14" width="3" height="3"/><rect x="35" y="14" width="3" height="3"/><rect x="29" y="22" width="3" height="3"/><rect x="35" y="30" width="3" height="3"/><rect x="11" y="32" width="3" height="3"/><rect x="49" y="26" width="3" height="3"/><rect x="66" y="36" width="3" height="3"/><rect x="74" y="44" width="3" height="3"/></g>
        <path d="M34 10 V2" stroke="#ff6b6b" stroke-width="1.5"/></svg>`;
}

// ---------------------------------------------------------------- shop UI (used in CRISPR, Void Powers, Sun Altar)
let uid = 0;
export function exShopPanel(shop, parent, opts){
    opts = opts || {};
    let id = `exShop${shop}${++uid}`;
    let def = exShops[shop];
    parent.append(`<div id="${id}" class="ex-shop" style="margin:.6rem 0 1rem 0;max-width:62rem">
        <h3 class="has-text-warning">${loc(`ex3_shop_${shop}`)}</h3>
        <div class="has-text-advanced" style="margin-bottom:.3rem">${loc(`ex3_shop_${shop}_desc`)}</div>
        <div v-if="cur()" class="has-text-success" style="margin-bottom:.3rem">{{ cur() }}</div>
        <div v-if="trial()" class="has-text-danger">${loc('ex3_shop_trial')}</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(15rem,1fr));gap:.4rem">
            <div v-for="it in items()" :key="it.key" :class="['ex-card', it.maxed ? 'ex-maxed' : (it.can ? 'ex-can' : 'ex-cant')]" style="border:1px solid rgba(128,128,128,.4);border-radius:6px;padding:.35rem .5rem;display:flex;gap:.45rem;align-items:flex-start">
                <span v-html="it.icon"></span>
                <div style="flex:1;min-width:0">
                    <div class="has-text-warning">{{ it.name }} <span class="has-text-advanced">{{ it.lvl }}</span></div>
                    <div>{{ it.desc }}</div>
                    <div class="has-text-advanced" style="font-size:.85rem">{{ it.now }}</div>
                    <div v-if="it.need" class="ex-need">{{ it.need }}</div>
                    <button class="button is-small" style="margin-top:.2rem;white-space:normal;height:auto" :disabled="!it.can" @click="buy(it.key)">{{ it.cost }}</button>
                </div>
            </div>
        </div>
    </div>`);
    let tick = { n: 0 };
    vBind({
        el: `#${id}`,
        data: { t: tick },
        methods: {
            trial(){ return trial(); },
            cur(){
                this.t.n;
                if (def.cur === 'res'){ return ''; }
                return loc('ex3_have',[Math.floor(have(def.cur)).toLocaleString(), exCurName(def.cur)]) + (shop === 'tower' ? ` · ${loc('ex3_embers_have',[Math.floor(ex3().embers).toLocaleString(), emberBonus(ex3().embers), +(emberBonus(ex3().embers) / 2).toFixed(2)])}` : '');
            },
            items(){
                this.t.n;
                return Object.keys(def.items).map(function(k){
                    let it = def.items[k];
                    let lvl = exLevel(shop, k);
                    let cost = exShopCost(shop, k);
                    let maxed = it.max && lvl >= it.max;
                    let costText = maxed ? loc('ex3_maxed') : loc('ex3_buy',[Object.keys(cost).map(r => `${cost[r].toLocaleString()} ${exCurName(r)}`).join(', ')]);
                    return {
                        key: k, name: loc(`ex3_${k}`), icon: shopIcon(it.kind),
                        lvl: it.max ? loc('ex3_lvl_max',[lvl, it.max]) : loc('ex3_lvl',[lvl]),
                        desc: loc(`ex3_kind_${it.kind}`,[it.val]),
                        now: loc('ex3_now',[loc(`ex3_kind_${it.kind}`,[shop === 'perm' && it.kind === 'know' ? +((1 - (1 - it.val / 100) ** lvl) * 100).toFixed(2) : +(lvl * it.val).toFixed(2)])]),
                        can: exShopCan(shop, k), cost: costText, maxed: !!maxed,
                        // what is missing, so it's clear why you can't buy it yet
                        need: maxed || exShopCan(shop, k) || trial() ? '' : loc('ex3_need_more',[Object.keys(cost).filter(r => have(r) < cost[r] || (shop === 'perm' && def.cur === 'res' && global.resource[r] && !global.resource[r].display)).map(r => exCurName(r)).join(', ')])
                    };
                });
            },
            buy(k){
                if (exShopBuy(shop, k)){
                    messageQueue(loc('ex3_bought',[loc(`ex3_${k}`), exLevel(shop, k)]),'success',false,['progress']);
                }
                this.t.n++;
            }
        }
    });
    let timer = setInterval(function(){
        if (!document.getElementById(id)){ clearInterval(timer); return; }
        if (document.getElementById(id).offsetParent !== null){ tick.n++; }
    }, 1000);
}

const kindIcon = {
    food: ['#7cc06a','<path d="M32 50 V22 M32 30 l-8-6 M32 36 l8-6 M32 24 l-6-8 M32 24 l6-8" stroke="#ffd66b" stroke-width="3" fill="none" stroke-linecap="round"/>'],
    storage: ['#c9a43b','<rect x="16" y="22" width="32" height="24" rx="2" fill="#8a6d3b" stroke="#ffd66b" stroke-width="2"/><path d="M16 30 h32" stroke="#ffd66b" stroke-width="2"/>'],
    tax: ['#ffd66b','<circle cx="32" cy="32" r="13" fill="#ffcf5c" stroke="#c9a43b" stroke-width="3"/><path d="M32 24 v16 M27 28 h8 a3 3 0 0 1 0 6 h-6 a3 3 0 0 0 0 6 h8" stroke="#8a6d12" stroke-width="2" fill="none"/>'],
    army: ['#e57373','<path d="M20 44 L40 20 l4 4 -20 24z" fill="#cfd8dc"/><path d="M18 42 l6 6 M22 46 l-6 2 2-6" stroke="#8d6e63" stroke-width="3"/>'],
    growth: ['#f48fb1','<path d="M32 46 c-12-8-14-16-8-20 4-3 8 0 8 3 0-3 4-6 8-3 6 4 4 12-8 20z" fill="#f06292"/>'],
    know: ['#64b5f6','<path d="M16 20c8-2 12 0 16 4 4-4 8-6 16-4v24c-8-2-12 0-16 4-4-4-8-6-16-4z" fill="#3e5a8a" stroke="#bbdefb" stroke-width="2"/>'],
    morale: ['#fff176','<circle cx="32" cy="32" r="13" fill="#fff176"/><circle cx="27" cy="29" r="2" fill="#333"/><circle cx="37" cy="29" r="2" fill="#333"/><path d="M25 36 q7 6 14 0" stroke="#333" stroke-width="2" fill="none"/>'],
    minmorale: ['#aed581','<circle cx="32" cy="32" r="13" fill="#aed581"/><circle cx="27" cy="29" r="2" fill="#333"/><circle cx="37" cy="29" r="2" fill="#333"/><path d="M25 37 h14" stroke="#333" stroke-width="2"/><path d="M20 48 h24" stroke="#33691e" stroke-width="3"/>'],
    reward: ['#ce93d8','<path d="M32 14 l5 11 12 1 -9 8 3 12 -11-6 -11 6 3-12 -9-8 12-1z" fill="#e1bee7" stroke="#8e24aa" stroke-width="1.5"/>'],
    golem: ['#d7b26b','<rect x="22" y="20" width="20" height="24" rx="3" fill="#b08d57"/><rect x="18" y="26" width="6" height="12" fill="#8a6d3b"/><rect x="40" y="26" width="6" height="12" fill="#8a6d3b"/><circle cx="32" cy="28" r="3" fill="#ffe28a"/>'],
    relics: ['#ffd66b','<path d="M32 14 a6 6 0 1 1 0 12 a6 6 0 1 1 0 -12 M32 26 v24 M22 34 h20" stroke="#ffd66b" stroke-width="3" fill="none"/>'],
    shards: ['#e07bff','<path d="M32 12 l8 14 -8 26 -8 -26z" fill="#9c4dcc" stroke="#e1bee7" stroke-width="1.5"/>'],
    abyss_dmg: ['#e07bff','<path d="M20 44 L40 20 l4 4 -20 24z" fill="#ce93d8"/>'],
    abyss_hp: ['#e07bff','<path d="M32 14 l14 6 v10 c0 10-6 16-14 20 -8-4-14-10-14-20 v-10z" fill="#6a1b9a" stroke="#e1bee7" stroke-width="2"/>'],
    tower_dmg: ['#ff8a50','<path d="M14 34 h26 v-4 h8 v8 h-8 v-4" stroke="#ffccbc" stroke-width="3" fill="none"/>'],
    tower_hp: ['#ff8a50','<path d="M32 14 l14 6 v10 c0 10-6 16-14 20 -8-4-14-10-14-20 v-10z" fill="#bf360c" stroke="#ffccbc" stroke-width="2"/>'],
    tower_speed: ['#ff8a50','<path d="M18 40 l10-16 6 8 10-12" stroke="#ffccbc" stroke-width="3" fill="none"/>'],
    tower_save: ['#ff8a50','<rect x="26" y="16" width="12" height="32" fill="#fff"/><rect x="16" y="26" width="32" height="12" fill="#fff"/><rect x="28" y="18" width="8" height="28" fill="#e53935"/><rect x="18" y="28" width="28" height="8" fill="#e53935"/>'],
    tower_loot: ['#ff8a50','<rect x="16" y="28" width="32" height="18" fill="#8a6d3b"/><path d="M16 28 q16-14 32 0" fill="#a1887f"/><circle cx="32" cy="34" r="3" fill="#ffd66b"/>']
};
export function shopIcon(kind, size){
    size = size || 34;
    let k = kindIcon[kind] || kindIcon.reward;
    return `<svg class="ex-art" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="#232323" stroke="${k[0]}" stroke-width="3"/>${k[1]}</svg>`;
}

// ---------------------------------------------------------------- ARPA hooks
exHooks.genetics = function(parent){ if (parent && parent.length){ exShopPanel('perm', parent); } };
exHooks.crispr = function(parent){
    if (!parent || !parent.length){ return; }
    parent.append(`<div class="ex-crispr-split" style="margin-top:1rem;border-top:1px solid rgba(128,128,128,.4);padding-top:.4rem"></div>`);

    exShopPanel('harmony', parent);
    if (ex3().seals > 0){ exShopPanel('conquest', parent); }
    let s = ex3();
    if (global.tech['hell_tower'] || s.toh_best > 0 || s.sigils > 0){
        exShopPanel('tower', parent);
    }
};
export function drawVoidTab(){
    let el = $('#arpaExVoid');
    if (!el.length){ return; }
    el.empty();
    el.append(`<div class="has-text-warning">${loc('ex3_void_tab_desc')}</div>`);
    exShopPanel('void', el);
}
export function drawAltarTab(){
    let el = $('#arpaExAltar');
    if (!el.length){ return; }
    el.empty();
    el.append(`<div class="has-text-warning">${loc('ex3_altar_tab_desc')}</div>`);
    exShopPanel('altar', el);
}
exHooks.arpaTabs = function(){
    let s = ex3();
    if (global.settings.arpa){
        global.settings.arpa['exvoid'] = s.shards > 0 || s.abyss_best > 0 || Object.keys(s.up_void).length > 0 ? true : false;
        global.settings.arpa['exaltar'] = s.pharaoh > 0 || s.relics > 0 ? true : false;
    }
    drawVoidTab();
    drawAltarTab();
};
