import { extraBuildings } from './path-content.js';
import { expansionTraitBonus } from './species.js';
import { skilledActive } from './skilled.js';
// Expansion 2: harder scenarios, Milestones (permanent perks), new Hell / Eden / Oblivion buildings,
// star and Mastery based reward scaling, and the artwork used by all of it.
// Only imports vars.js and locale.js at load time (anything else would change module start-up order).
import { global } from './vars.js';
import { loc } from './locale.js';

// Late-bound helpers (set by functions.js once it has loaded) so this file never imports it.
export const exHooks = { mastery(){ return 0; }, modeBonus(){ return 0; }, eventBonus(){ return 0; }, permBonus(){ return 0; }, permKnowMult(){ return 1; }, govBonus(){ return 0; }, petBonus(){ return 0; }, arpaBonus(){ return 0; } };

// Expansion 3.0: hooks for extower.js (kept here because this file always loads first)
export const towerHooks = { alevel(){ return 1; }, unlockAchieve(){}, pharaohReset(){}, render(){} };

// ---------------------------------------------------------------- scenarios
// t: what unlocks it, done: the reset that completes it, req: prestige needed for the safety nets
export const exScenarios = {
    plague:        { unlock(a){ return a['blackhole']; },            done: 'blackhole', req: 5000 },
    endless_night: { unlock(a){ return a['ascended']; },             done: 'ascend',    req: 10000 },
    iron_rule:     { unlock(a){ return a['corrupted']; },            done: 'descension', req: 15000 },
    last_light:    { unlock(a){ return a['corrupted'] && (global.stats['apotheosis'] > 0 || global.stats['extinction'] > 0); }, done: 'extinction', req: 25000 },
    // Alternative paths (like True Path and Warlord): a different route through the game with its own ending
    abyssal_path:  { unlock(a){ return a['corrupted']; }, done: 'abyssal', req: 15000, path: true },
    pilgrim_path:  { unlock(a){ return global.stats['apotheosis'] > 0 || global.stats['extinction'] > 0; }, done: 'transcend', req: 20000, path: true },
    // Expansion 3.0 skill challenge: Land Limit rules with no demolition, half storage, and no prestige bonuses
    rationed:      { unlock(a){ return a['land_limit']; }, done: 'bioseed', req: 1000 },
    // One Government: the first government you pick is yours for the whole run (a reward for each government you finish it with)
    one_gov:       { unlock(a){ return (global.stats.reset || 0) >= 3; }, done: 'bioseed', req: 500 }
};
export const exScenarioList = Object.keys(exScenarios);

export function exScenarioUnlocked(s){
    return global['sim'] || exScenarios[s].unlock(global.stats.achieve || {}) ? true : false;
}

// Penalties from the new scenarios (multiplied into expMod's penalty)
export function exPenalty(kind){
    let p = 1;
    let r = global.race || {};
    switch (kind){
        case 'food':
            if (r['plague']){ p *= 0.8; }
            if (r['endless_night']){ p *= 0.5; }
            break;
        case 'know':
            if (r['iron_rule']){ p *= 1.5; }
            if (r['last_light']){ p *= 2; }
            break;
        case 'storage':
            if (r['rationed']){ p *= 0.5; }
            if (r['endless_night']){ p *= 0.8; }
            if (r['last_light']){ p *= 0.6; }
            break;
        case 'army':
            if (r['iron_rule']){ p *= 0.7; }
            break;
        case 'tax':
            if (r['iron_rule']){ p *= 0.5; }
            break;
        case 'growth':
            if (r['plague']){ p *= 0.4; }
            if (r['last_light']){ p *= 0.6; }
            break;
    }
    return p;
}

export function exMoralePenalty(){
    return global.race && global.race['endless_night'] ? 15 : 0;
}

// Alternative paths: the route you turned away from costs double
export function exPathCostMult(c_action){
    let r = global.race || {};
    let id = c_action && typeof c_action.id === 'string' ? c_action.id : '';
    if (r['abyssal_path'] && (id.startsWith('interstellar-') || id.startsWith('galaxy-'))){ return 2; }
    if (r['pilgrim_path'] && id.startsWith('portal-') && !exBuildings[id.slice(7)]){ return 2; }
    return 1;
}
// Alternative paths: their own region's buildings count twice as many times and are 50% stronger
function pathBoost(key){
    let b = exBuildings[key];
    let r = global.race || {};
    let t = global.tech || {};
    let cap = b.zone === 'oblivion' ? Infinity : b.cap, per = b.per;
    if ((r['abyssal_path'] && b.s === 'portal' && !b.zone) || (r['pilgrim_path'] && b.zone === 'gardens')){
        cap *= 2; per *= 1.5;
    }
    // Upgrade research: Brimstone Alloys (Abyss), Seraphic Hymns (Gardens), Void Harmonics (Oblivion)
    if ((t['abyss_up'] && b.s === 'portal' && !b.zone) || (t['garden_up'] && b.zone === 'gardens') || (t['obl_up'] && b.zone === 'oblivion')){
        per *= 1.5;
    }
    return { cap: cap, per: per, mult: per / b.per };
}

// Build costs (Last Light): +30% on everything but Knowledge and special costs
export function exBuildCostMult(){
    return global.race && global.race['last_light'] ? 1.3 : 1;
}

// Plague: citizens sometimes die (called once per long game loop)
let plagueTick = 0;
export function exDaily(messageQueue){
    if (!global.race || !global.race['plague'] || global.race.species === 'protoplasm' || !global.resource[global.race.species]){
        return;
    }
    plagueTick++;
    if (plagueTick % 3 !== 0){ return; }
    let pop = global.resource[global.race.species];
    if (pop.amount > 15 && Math.random() < 0.3){
        pop.amount--;
        if (global.civic && global.civic.d_job && global.civic[global.civic.d_job] && global.civic[global.civic.d_job].workers > 0){
            global.civic[global.civic.d_job].workers--;
        }
        global.stats['plague_dead'] = (global.stats['plague_dead'] || 0) + 1;
        if (messageQueue && Math.random() < 0.25){
            messageQueue(loc('ex_plague_death'),'danger',false,['events']);
        }
    }
}

// ---------------------------------------------------------------- achievement perks
function lvl(a){
    let l = global.stats.achieve && global.stats.achieve[a] && global.stats.achieve[a].l ? global.stats.achieve[a].l : 0;
    return Math.min(l, 5) + (l >= 10 ? 5 : 0);
}
export const exPerkData = {
    plague:           { v: 2, t: 'growth' },
    endless_night:    { v: 2, t: 'food' },
    iron_rule:        { v: 2, t: 'tax' },
    last_light:       { v: 3, t: 'storage' },
    extinction_event: { v: 2, t: 'reward' },
    abyssal_path:     { v: 3, t: 'army' },
    pilgrim_path:     { v: 3, t: 'growth' },
    tower_conqueror:  { v: 3, t: 'army' },
    rationed:         { v: 3, t: 'storage' },
    one_gov:          { v: 2, t: 'tax' }
};

// ---------------------------------------------------------------- buildings (Hell Abyss, Celestial Gardens, Oblivion)
// kind: which bonus, per: bonus per building, cap: buildings that count
export const exBuildings = {
    seraph_choir:     { s: 'eden',   kind: 'morale',  per: 1,   cap: 20, zone: 'gardens' },
    garden_plenty:    { s: 'eden',   kind: 'food',    per: 3,   cap: 25, zone: 'gardens' },
    halo_library:     { s: 'eden',   kind: 'know',    per: 1.5, cap: 25, zone: 'gardens' },
    cradle_souls:     { s: 'eden',   kind: 'growth',  per: 3,   cap: 25, zone: 'gardens' },
    sky_treasury:     { s: 'eden',   kind: 'tax',     per: 2,   cap: 25, zone: 'gardens' },
    // Expansion 3.0: the 5 Hell Abyss buildings were removed (the Abyss is now a raid in Oblivion)
    containment_spire: { s: 'eden', kind: 'storage', per: 1, cap: Infinity, zone: 'oblivion' },
    singularity_lens: { s: 'eden', kind: 'know', per: 0.25, cap: Infinity, zone: 'oblivion' },
    void_anchor:      { s: 'eden',   kind: 'storage', per: 2,   cap: 25, zone: 'oblivion' },
    entropy_siphon:   { s: 'eden',   kind: 'tax',     per: 3,   cap: 25, zone: 'oblivion' },
    bone_cathedral:   { s: 'eden',   kind: 'growth',  per: 2,   cap: 25, morale: 1, zone: 'oblivion' },
    // Tower of Hell summit: reward for beating the Tower Lord (floor bonuses come from exbattle.js)
    tower_summit:     { s: 'portal', kind: 'food',    per: 0,   cap: 0,   zone: 'tower' },
};
Object.keys(extraBuildings).forEach(key => {
    let b = extraBuildings[key];
    if (b.bonus){ exBuildings[key] = { s: b.store, kind: b.bonus.kind, per: b.bonus.value, cap: Infinity, ...(b.store === 'eden' ? { zone: 'gardens' } : {}) }; }
});

export function exCount(key){
    let b = exBuildings[key];
    let store = global[b.s];
    return store && store[key] && store[key].count ? Math.min(store[key].count, pathBoost(key).cap) : 0;
}
function buildingBonus(kind){
    let total = 0;
    Object.keys(exBuildings).forEach(function(key){
        let b = exBuildings[key];
        let pb = pathBoost(key);
        if (b.kind === kind){ total += exCount(key) * pb.per; }
        if (b.also && b.also[kind]){ total += exCount(key) * b.also[kind] * pb.mult; }
        if (kind === 'morale' && b.morale){ total += exCount(key) * b.morale; }
    });
    return total;
}
export function exBuildingEffect(key, wiki){
    let b = exBuildings[key];
    let pb = wiki ? { cap: b.cap, per: b.per } : pathBoost(key);
    let text = loc(`ex_bonus_${b.kind}`,[+pb.per.toFixed(2)]);
    if (b.also){ Object.keys(b.also).forEach(function(k){ text += ` ${loc(`ex_bonus_${k}`,[+(b.also[k] * (pb.mult || 1)).toFixed(2)])}`; }); }
    if (b.morale){ text += ` ${loc('ex_bonus_morale',[b.morale])}`; }
    let have = wiki ? 0 : exCount(key);
    let capText = pb.cap === Infinity ? loc('ex_bonus_endless',[have]) : loc('ex_bonus_cap',[pb.cap, +(have * pb.per).toFixed(1)]);
    return `<div>${loc('ex3_lvl',[have])}</div><div>${text}</div><div class="has-text-caution">${capText}</div>`;
}

// ---------------------------------------------------------------- milestones (permanent perks)
function aStats(){
    let stars = 0, divine = 0, exp = 0;
    let achieve = global.stats.achieve || {};
    Object.keys(achieve).forEach(function(a){
        let l = achieve[a] && achieve[a].l ? Math.min(achieve[a].l, 10) : 0;
        stars += l;
        if (l >= 10){ divine++; }
    });
    ['barren_soil','red_tape','gloom_age','cramped','gauntlet','land_limit','dark_ages','doomsday','total_collapse','hell_siege','eden_gate',
     'plague','endless_night','iron_rule','last_light','abyssal_path','pilgrim_path','rationed','one_gov'].forEach(function(a){
        if (achieve[a] && achieve[a].l > 0){ exp++; }
    });
    return { stars, divine, exp };
}
// get(): current value, need: goal, b: { kind: % } bonuses
export const exMilestones = [
    { key: 'survivor',    icon: 'hourglass', get(){ return global.stats.reset || 0; }, need: 10,  b: { food: 2 } },
    { key: 'veteran',     icon: 'hourglass', get(){ return global.stats.reset || 0; }, need: 50,  b: { storage: 3 } },
    { key: 'eternal',     icon: 'hourglass', get(){ return global.stats.reset || 0; }, need: 200, b: { tax: 5, food: 3 } },
    { key: 'stargazer',   icon: 'star',  get(){ return aStats().stars; }, need: 100,  b: { know: 3 } },
    { key: 'constellation', icon: 'star', get(){ return aStats().stars; }, need: 500,  b: { storage: 5 } },
    { key: 'galaxy_brain', icon: 'star', get(){ return aStats().stars; }, need: 1500, b: { know: 5, reward: 5 } },
    { key: 'challenger',  icon: 'sword', get(){ return aStats().exp; }, need: 5,  b: { army: 3 } },
    { key: 'conqueror',   icon: 'sword', get(){ return aStats().exp; }, need: 15, b: { army: 5, tax: 3, food: 3, storage: 3 } },
    { key: 'wanderer',    icon: 'sword', get(){ return ['abyssal_path','pilgrim_path','pathfinder','what_is_best'].filter(function(a){ return global.stats.achieve && global.stats.achieve[a] && global.stats.achieve[a].l > 0; }).length; }, need: 2, b: { tax: 4, growth: 4 } },
    { key: 'divine_touch', icon: 'crown', get(){ return aStats().divine; }, need: 1,  b: { morale: 2 } },
    { key: 'pantheon',    icon: 'crown', get(){ return aStats().divine; }, need: 10, b: { growth: 5, reward: 5 } },
    { key: 'adept',       icon: 'book',  get(){ return Math.floor(exHooks.mastery()); }, need: 25,  b: { reward: 5 } },
    { key: 'master',      icon: 'book',  get(){ return Math.floor(exHooks.mastery()); }, need: 100, b: { reward: 10 } },
    { key: 'grand_master', icon: 'book', get(){ return Math.floor(exHooks.mastery()); }, need: 250, b: { reward: 15, know: 3 } },
    { key: 'tower_climber', icon: 'sword', get(){ return global.stats.ex_tower || 0; }, need: 1, b: { army: 5, storage: 5 } },
    { key: 'tower_master', icon: 'sword', get(){ return global.stats.ex_tower || 0; }, need: 5, b: { reward: 10, army: 5 } },
    { key: 'eden_warlord', icon: 'crown', get(){ return global.stats.ex_best_conquest || 0; }, need: 50,  b: { tax: 5, army: 5 } },
    { key: 'eden_emperor', icon: 'crown', get(){ return global.stats.ex_best_conquest || 0; }, need: 150, b: { tax: 10, reward: 5 } },
    { key: 'ascendant',   icon: 'star', get(){ return global.stats.ex_best_ascent || 0; }, need: 50,  b: { food: 5, growth: 5 } },
    { key: 'seraph',      icon: 'star', get(){ return global.stats.ex_best_ascent || 0; }, need: 150, b: { food: 10, reward: 5 } },
    { key: 'void_diver',  icon: 'skull', get(){ return global.stats.ex_best_void || 0; }, need: 50,  b: { storage: 5, tax: 5 } },
    { key: 'abyss_gazer', icon: 'skull', get(){ return global.stats.ex_best_void || 0; }, need: 150, b: { tax: 10, reward: 5 } },
    { key: 'last_of_kind', icon: 'skull', get(){ return global.stats.extinction || 0; }, need: 1, b: { growth: 5, morale: 2 } },
    { key: 'oblivion_walker', icon: 'skull', get(){ return global.stats.extinction || 0; }, need: 5, b: { reward: 10, storage: 5 } }
];
export function exMilestoneDone(m){
    return m.get() >= m.need;
}
// Milestone perks are permanent, but like every other perk they are switched off during Trial of the Gods
function milestoneBonus(kind){
    if (global.race && global.race['divine_trial']){ return 0; }
    let total = 0;
    exMilestones.forEach(function(m){
        if (m.b[kind] && exMilestoneDone(m)){ total += m.b[kind]; }
    });
    return total;
}

// ---------------------------------------------------------------- totals used by the game
// Bonus multiplier for food / storage / army / tax / growth, and Knowledge cost multiplier for 'know'
export function exBonus(kind){
    if (skilledActive()){ return 1; }
    // Trial of the Gods and Rationed Stars turn prestige bonuses off
    let trial = global.race && (global.race['divine_trial'] || global.race['rationed']);
    let perk = 0;
    if (!trial){
        Object.keys(exPerkData).forEach(function(a){
            if (exPerkData[a].t === kind){ perk += lvl(a) * exPerkData[a].v; }
        });
    }
    let pct = expansionTraitBonus(kind) + perk + (trial ? 0 : milestoneBonus(kind)) + buildingBonus(kind) + exHooks.modeBonus(kind) + exHooks.eventBonus(kind) + exHooks.permBonus(kind) + exHooks.petBonus(kind) + exHooks.govBonus(kind) + exHooks.arpaBonus(kind);
    if (kind === 'know'){
        // the -1% Permanent Upgrades compound on top, past the usual 50% floor
        return Math.max(0.5, 1 - pct / 100) * exHooks.permKnowMult();
    }
    return 1 + pct / 100;
}
export function exMoraleBonus(){
    if (skilledActive()){ return 0; }
    return expansionTraitBonus('morale') + milestoneBonus('morale') + buildingBonus('morale') + exHooks.eventBonus('morale') + exHooks.permBonus('morale') + exHooks.petBonus('morale') + exHooks.arpaBonus('morale');
}
// Expansion 3.0: perks that raise the lowest your morale can fall
export function exMinMorale(){
    if (skilledActive()){ return 0; }
    return expansionTraitBonus('minmorale') + exHooks.permBonus('minmorale') + exHooks.eventBonus('minmorale') + exHooks.petBonus('minmorale') + exHooks.arpaBonus('minmorale');
}
// Reset rewards (Plasmids, Phage, Dark Energy...): milestones and the Extinction perk
export function exRewardMult(){
    if (skilledActive()){ return 1; }
    let pct = milestoneBonus('reward') + exHooks.eventBonus('reward') + exHooks.permBonus('reward');
    if (!(global.race && global.race['divine_trial'])){
        pct += lvl('extinction_event') * exPerkData.extinction_event.v;
    }
    return 1 + pct / 100;
}

// Stars above 5 keep raising Harmony, Artifact and Supercoiled rewards (each extra star counts 0.4)
export function exStarGain(level){
    return Math.min(level, 5) + Math.max(0, level - 5) * 0.4;
}
// Reset Plasmid cap keeps growing a little past 5 stars
export function exCapStars(level){
    return Math.min(level, 5) + Math.max(0, level - 5) * 0.5;
}

// ---------------------------------------------------------------- artwork
const iconPaths = {
    hourglass: '<path d="M20 12h24M20 52h24M23 12c0 12 18 14 18 20s-18 8-18 20M41 12c0 12-18 14-18 20s18 8 18 20" stroke="#ffd66b" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M27 46c2-4 8-4 10 0z" fill="#ffd66b"/>',
    star: '<path d="M32 10l6.5 14 15 1.6-11.2 10 3.2 14.9L32 43l-13.5 7.5 3.2-14.9-11.2-10 15-1.6z" fill="#ffd66b" stroke="#fff3c4" stroke-width="1.5"/>',
    sword: '<path d="M44 12l8 0 0 8-22 22-6-6zM18 40l6 6M14 44l6 6M20 50l-6-6" stroke="#ffd66b" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M44 12l8 0 0 8-22 22-6-6z" fill="#c9a43b"/>',
    crown: '<path d="M12 46l4-24 10 12 6-16 6 16 10-12 4 24z" fill="#ffd66b" stroke="#fff3c4" stroke-width="1.5"/><rect x="12" y="46" width="40" height="6" rx="2" fill="#c9a43b"/>',
    book: '<path d="M14 16c8-2 14 0 18 4 4-4 10-6 18-4v32c-8-2-14 0-18 4-4-4-10-6-18-4z" fill="#3e5a8a" stroke="#ffd66b" stroke-width="2"/><path d="M32 20v32" stroke="#ffd66b" stroke-width="2"/>',
    skull: '<path d="M32 12c-11 0-18 8-18 18 0 6 3 10 6 12v8h24v-8c3-2 6-6 6-12 0-10-7-18-18-18z" fill="#e8e2d0"/><circle cx="25" cy="31" r="5" fill="#222"/><circle cx="39" cy="31" r="5" fill="#222"/><path d="M28 44v6M32 44v6M36 44v6" stroke="#222" stroke-width="2"/>'
};
export function exIcon(icon, done, size){
    size = size || 40;
    let bg = done ? '#5b4413' : '#2b2b2b';
    let ring = done ? '#ffd66b' : '#555';
    return `<svg class="ex-icon" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true" style="vertical-align:middle;${done ? '' : 'filter:grayscale(1);opacity:.55;'}"><circle cx="32" cy="32" r="30" fill="${bg}" stroke="${ring}" stroke-width="3"/>${iconPaths[icon] || iconPaths.star}</svg>`;
}

const scenarioArt = {
    plague: '<rect width="64" height="64" rx="10" fill="#1c2b1a"/><circle cx="32" cy="32" r="11" fill="#7cc06a"/><g stroke="#7cc06a" stroke-width="3" stroke-linecap="round"><path d="M32 21v-9M32 43v9M21 32h-9M43 32h9M24 24l-6-6M40 40l6 6M40 24l6-6M24 40l-6 6"/></g><circle cx="32" cy="32" r="4" fill="#1c2b1a"/>',
    endless_night: '<rect width="64" height="64" rx="10" fill="#0b1030"/><circle cx="12" cy="14" r="1.5" fill="#fff"/><circle cx="50" cy="10" r="1.2" fill="#fff"/><circle cx="54" cy="40" r="1.5" fill="#fff"/><circle cx="20" cy="50" r="1" fill="#fff"/><path d="M40 16a18 18 0 1 0 8 30 14 14 0 1 1-8-30z" fill="#dfe6ff"/>',
    iron_rule: '<rect width="64" height="64" rx="10" fill="#2a2a2e"/><path d="M14 40l4-20 8 10 6-14 6 14 8-10 4 20z" fill="#9aa3ad" stroke="#d9dee3" stroke-width="1.5"/><rect x="14" y="40" width="36" height="6" fill="#6c757d"/><g fill="none" stroke="#c0c6cc" stroke-width="2.5"><ellipse cx="20" cy="53" rx="4" ry="3"/><ellipse cx="28" cy="53" rx="4" ry="3"/><ellipse cx="36" cy="53" rx="4" ry="3"/><ellipse cx="44" cy="53" rx="4" ry="3"/></g>',
    abyssal_path: '<rect width="64" height="64" rx="10" fill="#2a0505"/><path d="M8 58 L22 30 L30 44 L40 22 L56 58z" fill="#140202"/><path d="M26 58 Q32 40 38 58z" fill="#ff6a2b"/><path d="M20 14 l6 6 6-8 6 8 6-6 -2 12 h-20z" fill="#ffb347" stroke="#ffdf9a" stroke-width="1"/>',
    pilgrim_path: '<rect width="64" height="64" rx="10" fill="#e9f3ff"/><g fill="#fff"><ellipse cx="18" cy="48" rx="14" ry="5"/><ellipse cx="46" cy="52" rx="16" ry="5"/></g><path d="M20 50 L28 42 L34 36 L40 28 L46 20" stroke="#c9a43b" stroke-width="3" fill="none" stroke-dasharray="3 2"/><circle cx="48" cy="14" r="7" fill="#ffd66b"/><ellipse cx="48" cy="14" rx="11" ry="3" fill="none" stroke="#ffd66b" stroke-width="1.5"/>',
    rationed: '<rect width="64" height="64" rx="10" fill="#0d1526"/><circle cx="12" cy="12" r="1.3" fill="#fff"/><circle cx="52" cy="18" r="1" fill="#fff"/><circle cx="44" cy="8" r="1.2" fill="#fff"/><path d="M32 8 l7 16 -7 -4 -7 4z" fill="#d9dee3"/><rect x="29" y="20" width="6" height="14" fill="#b0bec5"/><path d="M32 34 l-4 8 h8z" fill="#ff7043"/><rect x="12" y="44" width="40" height="12" rx="2" fill="#5d4037"/><path d="M12 50 H52 M24 44 V56 M40 44 V56" stroke="#3e2723" stroke-width="1.5"/><text x="32" y="53" fill="#ffd54f" font-size="7" text-anchor="middle" font-family="sans-serif">1/2</text>',
    last_light: '<rect width="64" height="64" rx="10" fill="#120d08"/><circle cx="32" cy="22" r="14" fill="#ffb347" opacity=".18"/><path d="M32 8c5 7 7 11 7 15a7 7 0 0 1-14 0c0-4 2-8 7-15z" fill="#ffcf5c"/><path d="M32 15c2 4 3 6 3 8a3 3 0 0 1-6 0c0-2 1-4 3-8z" fill="#fff4c2"/><rect x="26" y="30" width="12" height="24" rx="2" fill="#efe6d2"/><path d="M20 56h24" stroke="#8a7a5c" stroke-width="3" stroke-linecap="round"/>'
};
scenarioArt.one_gov = '<rect width="64" height="64" rx="10" fill="#3a1f0f"/><path d="M32 8 L52 20 H12z" fill="#d4af37"/><rect x="14" y="22" width="36" height="4" fill="#d4af37"/><g fill="#e8e2d0"><rect x="16" y="28" width="5" height="18"/><rect x="26" y="28" width="5" height="18"/><rect x="35" y="28" width="5" height="18"/><rect x="44" y="28" width="5" height="18"/></g><rect x="12" y="46" width="40" height="5" fill="#d4af37"/><circle cx="32" cy="57" r="4" fill="#c0392b"/><path d="M30 57h4M32 55v4" stroke="#fff" stroke-width="1"/>';
export function exScenarioArt(s, size){
    size = size || 56;
    return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true" style="vertical-align:middle;border-radius:10px">${scenarioArt[s] || ''}</svg>`;
}

const banners = {
    abyss: `<defs><linearGradient id="exAb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a0505"/><stop offset="1" stop-color="#ff5a1f"/></linearGradient></defs>
        <rect width="600" height="90" fill="url(#exAb)"/>
        <path d="M0 90 L60 40 L110 70 L170 25 L230 65 L300 30 L360 70 L420 20 L480 60 L540 35 L600 70 L600 90z" fill="#140202"/>
        <path d="M250 90 Q300 50 350 90z" fill="#ffb347" opacity=".75"/>
        <g fill="#ffcf5c"><circle cx="120" cy="20" r="2"/><circle cx="330" cy="15" r="1.6"/><circle cx="470" cy="25" r="2.2"/><circle cx="560" cy="12" r="1.4"/></g>`,
    gardens: `<defs><linearGradient id="exGd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6d5"/><stop offset="1" stop-color="#9fd8a0"/></linearGradient></defs>
        <rect width="600" height="90" fill="url(#exGd)"/>
        <circle cx="300" cy="18" r="40" fill="#fff" opacity=".55"/>
        <g fill="#fff"><ellipse cx="80" cy="30" rx="50" ry="12"/><ellipse cx="500" cy="24" rx="60" ry="13"/><ellipse cx="300" cy="48" rx="70" ry="10" opacity=".7"/></g>
        <g fill="#3f8f4a"><circle cx="60" cy="74" r="18"/><circle cx="160" cy="70" r="22"/><circle cx="440" cy="72" r="20"/><circle cx="540" cy="76" r="16"/></g>
        <rect x="0" y="80" width="600" height="10" fill="#5aa760"/>
        <path d="M292 80 v-28 a8 8 0 0 1 16 0 v28z" fill="#f3e7b5" stroke="#c9a43b"/>`,
    oblivion: `<defs><radialGradient id="exOb" cx=".5" cy=".5" r=".7"><stop offset="0" stop-color="#3b0a52"/><stop offset=".55" stop-color="#0d0216"/><stop offset="1" stop-color="#000"/></radialGradient></defs>
        <rect width="600" height="90" fill="url(#exOb)"/>
        <g fill="#fff" opacity=".7"><circle cx="40" cy="15" r="1"/><circle cx="130" cy="60" r="1.2"/><circle cx="210" cy="20" r=".8"/><circle cx="420" cy="70" r="1"/><circle cx="520" cy="18" r="1.3"/><circle cx="575" cy="55" r=".9"/></g>
        <circle cx="300" cy="45" r="26" fill="#000" stroke="#a24bd6" stroke-width="2"/>
        <ellipse cx="300" cy="45" rx="60" ry="9" fill="none" stroke="#e07bff" stroke-width="1.5" opacity=".7"/>
        <path d="M290 30 l8 10 -6 8 10 10" stroke="#e07bff" stroke-width="1.5" fill="none"/>
        <circle cx="160" cy="45" r="10" fill="#4a3b55"/><path d="M152 40 l6 4 -3 6 8 3" stroke="#000" stroke-width="1.5" fill="none"/>`,
    tower: `<defs><linearGradient id="exTw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a0000"/><stop offset="1" stop-color="#7a1a00"/></linearGradient></defs>
        <rect width="600" height="90" fill="url(#exTw)"/>
        <path d="M0 90 Q150 70 300 84 T600 80 V90z" fill="#2a0303"/>
        <path d="M270 90 L278 22 L290 22 L292 8 L308 8 L310 22 L322 22 L330 90z" fill="#120202" stroke="#ff6a2b" stroke-width="1.5"/>
        <g fill="#ffb347"><rect x="294" y="30" width="4" height="6"/><rect x="302" y="44" width="4" height="6"/><rect x="292" y="58" width="4" height="6"/><rect x="304" y="70" width="4" height="6"/></g>
        <path d="M292 8 l4 -6 4 6 4 -6 4 6" stroke="#ffcf5c" stroke-width="1.5" fill="none"/>
        <g fill="#ff6a2b" opacity=".7"><circle cx="120" cy="40" r="2"/><circle cx="470" cy="30" r="2.5"/><circle cx="520" cy="60" r="1.5"/></g>`,
    extinction: `<rect width="600" height="90" fill="#0a0000"/>
        <circle cx="300" cy="120" r="90" fill="#3a0d0d"/><circle cx="300" cy="120" r="90" fill="none" stroke="#ff5a1f" stroke-width="2" opacity=".6"/>
        <path d="M240 50 l20 -12 M330 40 l25 8 M290 34 l4 -20" stroke="#ff8a50" stroke-width="2"/>
        <g fill="#ffcf5c"><circle cx="220" cy="30" r="3"/><circle cx="380" cy="24" r="2.5"/></g>`
};
export function exBanner(key){
    return `<div class="ex-banner" style="margin:0.4rem 0;max-width:600px"><svg viewBox="0 0 600 90" width="100%" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${loc(`ex_banner_${key}`)}" style="display:block;border-radius:6px;max-height:90px">${banners[key] || ''}</svg></div>`;
}

// ---------------------------------------------------------------- Milestones panel (Perks tab and wiki)
export function exMilestoneHTML(wiki){
    let html = `<div class="ex-milestones"><h3 class="has-text-warning" style="margin-top:1rem">${loc('ex_milestones_title')}</h3><div class="has-text-advanced" style="margin-bottom:.5rem">${loc('ex_milestones_desc')}</div>`;
    if (!wiki && global.race && global.race['divine_trial']){
        html += `<div class="has-text-danger">${loc('ex_milestones_trial')}</div>`;
    }
    exMilestones.forEach(function(m){
        let done = !wiki && exMilestoneDone(m);
        let cur = wiki ? 0 : Math.min(m.get(), m.need);
        let bonus = Object.keys(m.b).map(function(k){ return loc(`ex_bonus_${k}`,[m.b[k]]); }).join(' ');
        html += `<div class="achievement"><span class="${done ? 'has-text-success' : 'has-text-advanced'}">${loc(`ex_ms_${m.key}`)}</span><span>${loc(`ex_ms_${m.key}_goal`,[m.need.toLocaleString()])}${wiki ? '' : ` (${cur.toLocaleString()}/${m.need.toLocaleString()})`} ${bonus}</span></div>`;
    });
    html += `</div>`;
    return html;
}
