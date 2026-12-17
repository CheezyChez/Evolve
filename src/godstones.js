// God Stones: a helping hand for Trial of the Gods.
// During a Trial run you awaken the Altar (Trial tab), then finish sets of quests. Each finished set
// grants one God Stone, which you spend on a Blessing that weakens one of the Trial's penalties.
// Everything lives in global.race.godstones, so it belongs to the current run and resets with it.
import { global } from './vars.js';
import { loc } from './locale.js';
import { vBind, clearElement, messageQueue } from './functions.js';

// Each Blessing has 5 levels; each level costs one God Stone.
export const godBlessings = {
    wisdom:     { base: 2,   step: -0.2  },  // Knowledge costs x2 -> x1
    prosperity: { base: 1.5, step: -0.1  },  // build costs +50% -> +0%
    granary:    { base: 0.5, step: 0.1   },  // storage -50% -> 0%
    harvest:    { base: 0.6, step: 0.08  },  // food -40% -> 0%
    tribute:    { base: 0.6, step: 0.08  },  // taxes -40% -> 0%
    valor:      { base: 0.7, step: 0.06  },  // army -30% -> 0%
    fertility:  { base: 0.7, step: 0.06  },  // growth -30% -> 0%
    spirit:     { base: -25, step: 5     }   // max morale -25 -> 0
};
export const godMaxLevel = 5;

function pop(){ return global.resource[global.race.species] ? global.resource[global.race.species].amount : 0; }
function know(){ return global.resource['Knowledge'] ? global.resource.Knowledge.max : 0; }
function city(k){ return global.city[k] && global.city[k].count ? global.city[k].count : 0; }
function space(k){ return global.space[k] && global.space[k].count ? global.space[k].count : 0; }

// [label key, label args, current value getter, target]
function q(key, target, get){ return { key: key, target: target, get: get }; }
export const godQuests = [
    [ q('pop', 15, pop),  q('know', 800, know),        q('library', 3, function(){ return city('library'); }) ],
    [ q('pop', 40, pop),  q('know', 3000, know),       q('library', 10, function(){ return city('library'); }) ],
    [ q('pop', 75, pop),  q('know', 10000, know),      q('bank', 3, function(){ return city('bank'); }) ],
    [ q('pop', 120, pop), q('know', 40000, know),      q('temple', 5, function(){ return city('temple'); }) ],
    [ q('pop', 180, pop), q('know', 150000, know),     q('university', 5, function(){ return city('university'); }) ],
    [ q('pop', 220, pop), q('know', 400000, know),     q('factory', 3, function(){ return city('factory'); }) ],
    [ q('pop', 260, pop), q('know', 1000000, know),    q('moon_base', 1, function(){ return space('moon_base'); }) ],
    [ q('pop', 300, pop), q('know', 3000000, know),    q('living_quarters', 5, function(){ return space('living_quarters'); }) ],
    [ q('pop', 350, pop), q('know', 10000000, know),   q('gas_mining', 3, function(){ return space('gas_mining'); }) ],
    [ q('pop', 400, pop), q('know', 30000000, know),   q('swarm_satellite', 20, function(){ return space('swarm_satellite'); }) ]
];


// Original artwork for the Trial tab (inline SVG so it works offline and scales cleanly)
const svgIcon = function(body, size){ size = size || 28; return `<svg viewBox="0 0 32 32" width="${size}" height="${size}" style="vertical-align: middle; margin-right: 0.4rem;" aria-hidden="true">${body}</svg>`; };
export const godArt = {
    stone: function(size){ return svgIcon(`<defs><radialGradient id="gsGlow" cx="50%" cy="40%" r="60%"><stop offset="0%" stop-color="#fff6c2"/><stop offset="45%" stop-color="#c58bff"/><stop offset="100%" stop-color="#5a1fa0"/></radialGradient></defs><circle cx="16" cy="16" r="15" fill="#c58bff" opacity="0.18"/><polygon points="16,3 26,11 22,28 10,28 6,11" fill="url(#gsGlow)" stroke="#ffd76a" stroke-width="1.2"/><polyline points="6,11 16,14 26,11" fill="none" stroke="#ffe9a8" stroke-width="0.9" opacity="0.8"/><line x1="16" y1="14" x2="16" y2="28" stroke="#ffe9a8" stroke-width="0.8" opacity="0.6"/><line x1="16" y1="14" x2="10" y2="28" stroke="#ffe9a8" stroke-width="0.6" opacity="0.4"/><line x1="16" y1="14" x2="22" y2="28" stroke="#ffe9a8" stroke-width="0.6" opacity="0.4"/>`, size); },
    wisdom: svgIcon(`<path d="M4 8 Q10 5 16 9 Q22 5 28 8 V25 Q22 22 16 26 Q10 22 4 25 Z" fill="#3b4a8c" stroke="#9fb7ff" stroke-width="1.2"/><line x1="16" y1="9" x2="16" y2="26" stroke="#9fb7ff" stroke-width="1.2"/><path d="M7 12 Q10 11 13 12.5 M7 16 Q10 15 13 16.5 M19 12.5 Q22 11 25 12 M19 16.5 Q22 15 25 16" stroke="#dfe7ff" stroke-width="1" fill="none"/><circle cx="16" cy="5" r="2.2" fill="#ffe27a"/>`),
    prosperity: svgIcon(`<ellipse cx="16" cy="24" rx="10" ry="3.5" fill="#b8860b"/><rect x="6" y="18" width="20" height="6" fill="#d4a017"/><ellipse cx="16" cy="18" rx="10" ry="3.5" fill="#ffd34d" stroke="#8a6400" stroke-width="0.8"/><ellipse cx="16" cy="12" rx="7" ry="2.6" fill="#ffd34d" stroke="#8a6400" stroke-width="0.8"/><rect x="9" y="12" width="14" height="5" fill="#e3b22a"/><ellipse cx="16" cy="12" rx="7" ry="2.6" fill="#ffe27a"/><text x="16" y="14" font-size="5" text-anchor="middle" fill="#8a6400" font-weight="bold">$</text>`),
    granary: svgIcon(`<path d="M5 14 L16 5 L27 14 Z" fill="#a8432d"/><rect x="7" y="14" width="18" height="13" fill="#c0603f" stroke="#6e2a17" stroke-width="1"/><rect x="13" y="19" width="6" height="8" fill="#5a2312"/><line x1="13" y1="19" x2="19" y2="27" stroke="#d9a07f" stroke-width="0.8"/><line x1="19" y1="19" x2="13" y2="27" stroke="#d9a07f" stroke-width="0.8"/><circle cx="16" cy="11.5" r="1.8" fill="#f3e2b0"/>`),
    harvest: svgIcon(`<g stroke="#8a6d1f" stroke-width="1.1" fill="#f2c94c"><path d="M16 28 V10" fill="none"/><ellipse cx="16" cy="7" rx="2" ry="3.5"/><ellipse cx="12.5" cy="11" rx="1.8" ry="3" transform="rotate(-30 12.5 11)"/><ellipse cx="19.5" cy="11" rx="1.8" ry="3" transform="rotate(30 19.5 11)"/><ellipse cx="12.5" cy="16" rx="1.8" ry="3" transform="rotate(-30 12.5 16)"/><ellipse cx="19.5" cy="16" rx="1.8" ry="3" transform="rotate(30 19.5 16)"/></g><path d="M10 24 Q16 21 22 24" stroke="#6b8e23" stroke-width="2" fill="none"/>`),
    tribute: svgIcon(`<path d="M11 8 L13 4 H19 L21 8 Z" fill="#8b5a2b"/><path d="M10 9 Q4 18 7 25 Q16 30 25 25 Q28 18 22 9 Z" fill="#c68642" stroke="#6b3f1d" stroke-width="1"/><rect x="11" y="8" width="10" height="2.2" rx="1" fill="#6b3f1d"/><text x="16" y="22" font-size="9" text-anchor="middle" fill="#ffe27a" font-weight="bold">$</text>`),
    valor: svgIcon(`<path d="M16 3 L27 7 V15 Q27 24 16 29 Q5 24 5 15 V7 Z" fill="#5b6b7a" stroke="#cfd8e0" stroke-width="1.2"/><path d="M16 6 L24 9 V15 Q24 22 16 26 Z" fill="#7d8e9e"/><line x1="16" y1="8" x2="16" y2="24" stroke="#ffd34d" stroke-width="1.6"/><line x1="11" y1="13" x2="21" y2="13" stroke="#ffd34d" stroke-width="1.6"/>`),
    fertility: svgIcon(`<path d="M16 28 V14" stroke="#5c8a2e" stroke-width="2" fill="none"/><path d="M16 17 Q8 16 7 8 Q14 8 16 15" fill="#7cc242" stroke="#4c7a1f" stroke-width="0.9"/><path d="M16 14 Q22 12 25 5 Q18 5 16 12" fill="#9ad65a" stroke="#4c7a1f" stroke-width="0.9"/><ellipse cx="16" cy="28" rx="7" ry="2" fill="#6b4a2b"/>`),
    spirit: svgIcon(`<g stroke="#ffd34d" stroke-width="1.4"><line x1="16" y1="1.5" x2="16" y2="5"/><line x1="16" y1="27" x2="16" y2="30.5"/><line x1="1.5" y1="16" x2="5" y2="16"/><line x1="27" y1="16" x2="30.5" y2="16"/><line x1="5.5" y1="5.5" x2="8" y2="8"/><line x1="24" y1="24" x2="26.5" y2="26.5"/><line x1="26.5" y1="5.5" x2="24" y2="8"/><line x1="8" y1="24" x2="5.5" y2="26.5"/></g><path d="M16 24 Q7 18 9 12 Q11 8 16 12 Q21 8 23 12 Q25 18 16 24 Z" fill="#ff6b8a" stroke="#b8304f" stroke-width="1"/>`),
    quest: svgIcon(`<rect x="7" y="4" width="18" height="24" rx="2" fill="#e8d9b0" stroke="#8a6d3b" stroke-width="1.2"/><line x1="11" y1="11" x2="21" y2="11" stroke="#8a6d3b" stroke-width="1.2"/><line x1="11" y1="16" x2="21" y2="16" stroke="#8a6d3b" stroke-width="1.2"/><line x1="11" y1="21" x2="18" y2="21" stroke="#8a6d3b" stroke-width="1.2"/>`, 22),
    blessing: svgIcon(`<path d="M16 3 L19 12 L28 12 L21 18 L24 27 L16 21.5 L8 27 L11 18 L4 12 L13 12 Z" fill="#ffd34d" stroke="#b8860b" stroke-width="1"/>`, 22),
    banner: function(awake){
        let glow = awake ? `<circle cx="160" cy="44" r="26" fill="url(#gbGlow)"/>` : '';
        let rays = awake ? `<g stroke="#ffe9a8" stroke-width="1.2" opacity="0.7"><line x1="160" y1="8" x2="160" y2="16"/><line x1="136" y1="20" x2="141" y2="25"/><line x1="184" y1="20" x2="179" y2="25"/><line x1="128" y1="44" x2="134" y2="44"/><line x1="192" y1="44" x2="186" y2="44"/></g>` : '';
        return `<svg viewBox="0 0 320 96" width="320" height="96" style="display: block; margin: 0.25rem 0 0.5rem 0;" aria-hidden="true">
            <defs>
                <linearGradient id="gbSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${awake ? '#3a2466' : '#1d1b2b'}"/><stop offset="100%" stop-color="${awake ? '#7a4fb0' : '#34304a'}"/></linearGradient>
                <radialGradient id="gbGlow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#fff3b0" stop-opacity="0.9"/><stop offset="100%" stop-color="#c58bff" stop-opacity="0"/></radialGradient>
                <linearGradient id="gbStone" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#e9e3d3"/><stop offset="100%" stop-color="#a9a18c"/></linearGradient>
            </defs>
            <rect x="0" y="0" width="320" height="96" rx="8" fill="url(#gbSky)"/>
            <g fill="#ffffff" opacity="0.7"><circle cx="30" cy="14" r="1"/><circle cx="70" cy="26" r="0.8"/><circle cx="250" cy="12" r="1"/><circle cx="290" cy="30" r="0.8"/><circle cx="110" cy="10" r="0.7"/><circle cx="215" cy="22" r="0.7"/></g>
            ${glow}${rays}
            <polygon points="96,40 160,18 224,40" fill="url(#gbStone)" stroke="#6f6754" stroke-width="1.2"/>
            <rect x="100" y="40" width="120" height="6" fill="#d8d1bd" stroke="#6f6754" stroke-width="1"/>
            <g fill="url(#gbStone)" stroke="#6f6754" stroke-width="1"><rect x="106" y="46" width="10" height="36"/><rect x="126" y="46" width="10" height="36"/><rect x="184" y="46" width="10" height="36"/><rect x="204" y="46" width="10" height="36"/></g>
            <rect x="146" y="58" width="28" height="24" fill="#8f8873" stroke="#6f6754" stroke-width="1"/>
            <polygon points="160,30 168,37 165,50 155,50 152,37" fill="${awake ? '#c58bff' : '#5c5770'}" stroke="${awake ? '#ffd76a' : '#7d7890'}" stroke-width="1.2"/>
            <rect x="92" y="82" width="136" height="7" fill="#c9c1aa" stroke="#6f6754" stroke-width="1"/>
            <text x="12" y="20" font-size="11" fill="${awake ? '#ffe9a8' : '#a9a3bd'}" font-family="serif" font-style="italic">${awake ? 'The Altar is awake' : 'The Altar sleeps'}</text>
        </svg>`;
    }
};

export const godAltarCost = { Knowledge: 400, Money: 500 };

// Repair saves from 2.0.2, where God Stone data was stored in global.race.gods and overwrote the species
// your people worship (which broke Fanaticism, the Temple description and other religion features).
export function godMigrate(){
    let fallback = global.race.species === 'human' ? 'elven' : 'human';
    if (global.race['gods'] && typeof global.race.gods === 'object'){
        if (!global.race['godstones'] || typeof global.race.godstones !== 'object'){
            global.race['godstones'] = global.race.gods;
        }
        global.race['gods'] = fallback;
    }
    if (global.race['old_gods'] && typeof global.race.old_gods === 'object'){
        global.race['old_gods'] = 'none';
    }
}

export function godState(){
    if (!global.race['godstones'] || typeof global.race.godstones !== 'object'){
        global.race['godstones'] = { unlocked: false, stones: 0, earned: 0, set: 0, up: {} };
    }
    Object.keys(godBlessings).forEach(function(b){
        if (typeof global.race.godstones.up[b] !== 'number'){
            global.race.godstones.up[b] = 0;
        }
    });
    return global.race.godstones;
}

// Strength of one Trial penalty after Blessings (only used while Trial of the Gods is active)
export function godPenalty(blessing){
    let b = godBlessings[blessing];
    let lvl = global.race['godstones'] && global.race.godstones.up ? (global.race.godstones.up[blessing] || 0) : 0;
    return +(b.base + b.step * Math.min(lvl, godMaxLevel)).toFixed(4);
}

// Called every game tick: keeps the tab visible during a Trial and hands out stones for finished quest sets
export function godTick(){
    let active = global.race['divine_trial'] && global.race.species && global.race.species !== 'protoplasm' ? true : false;
    if (global.settings.showTrial !== active){
        global.settings.showTrial = active;
        if (!active && global.settings.civTabs === 9){
            global.settings.civTabs = 1;
        }
    }
    if (!active){
        return;
    }
    let g = godState();
    if (!g.unlocked || g.set >= godQuests.length){
        return;
    }
    let set = godQuests[g.set];
    if (set.every(function(quest){ return quest.get() >= quest.target; })){
        g.set++;
        g.stones++;
        g.earned++;
        messageQueue(loc('gods_stone_earned',[g.set]), 'success', false, ['progress']);
    }
}

function fmt(n){
    return Math.floor(n).toLocaleString();
}

export function drawTrialTab(){
    let tab = $('#mTabTrial');
    if (tab.length === 0){
        return;
    }
    clearElement(tab);
    godState();
    let html = `<div id="godStones" class="godStones" style="padding: 0.5rem 1rem;">
        <h2 class="has-text-warning" style="font-size: 1.25rem;">${godArt.stone(30)}${loc('gods_title')}</h2>
        <div v-if="g.unlocked">${godArt.banner(true)}</div><div v-else>${godArt.banner(false)}</div>
        <p style="margin: 0.25rem 0 0.75rem 0;">${loc('gods_intro')}</p>
        <div v-if="!g.unlocked">
            <p class="has-text-caution">${loc('gods_locked')}</p>
            <button class="button" style="margin-top: 0.5rem;" @click="awaken()" :disabled="!canAwaken()">${loc('gods_awaken',[fmt(godAltarCost.Knowledge), fmt(godAltarCost.Money)])}</button>
        </div>
        <div v-else>
            <p style="font-size: 1.1rem;">${godArt.stone(24)}<span class="has-text-warning">${loc('gods_stones')}</span> {{ g.stones }} <span class="has-text-advanced" style="margin-left: 1rem;">${loc('gods_earned')} {{ g.earned }} / ${godQuests.length}</span></p>
            <h3 class="has-text-warning" style="margin-top: 0.75rem;">${godArt.quest}${loc('gods_quests')}</h3>
            <div v-if="g.set < ${godQuests.length}">
                <p class="has-text-advanced">${loc('gods_set')} {{ g.set + 1 }} / ${godQuests.length}</p>
                <ul style="margin-left: 0.5rem; list-style: none;">
                    <li v-for="(qq, i) in quests()" :class="qq.done ? 'has-text-success' : ''">{{ qq.done ? '✔' : '•' }} {{ qq.label }}: {{ qq.cur }} / {{ qq.max }}</li>
                </ul>
            </div>
            <p v-else class="has-text-success">${loc('gods_all_done')}</p>
            <h3 class="has-text-warning" style="margin-top: 0.75rem;">${godArt.blessing}${loc('gods_blessings')}</h3>
            <p class="has-text-advanced">${loc('gods_blessings_desc')}</p>
            <table style="margin-top: 0.25rem;">
                <tr v-for="b in blessings()">
                    <td style="padding: 0.2rem 0.4rem 0.2rem 0;"><span v-html="b.icon"></span></td>
                    <td style="padding: 0.2rem 1rem 0.2rem 0;"><span class="has-text-warning">{{ b.name }}</span></td>
                    <td style="padding: 0.2rem 1rem 0.2rem 0;">{{ b.effect }}</td>
                    <td style="padding: 0.2rem 1rem 0.2rem 0;">{{ b.lvl }} / ${godMaxLevel}</td>
                    <td><button class="button is-small" :disabled="g.stones < 1 || b.lvl >= ${godMaxLevel}" @click="bless(b.key)">${loc('gods_bless')}</button></td>
                </tr>
            </table>
        </div>
    </div>`;
    tab.append(html);
    vBind({
        el: '#godStones',
        data: { g: global.race.godstones, r: global.resource },
        methods: {
            canAwaken(){
                return global.resource.Knowledge.amount >= godAltarCost.Knowledge && global.resource.Money.amount >= godAltarCost.Money;
            },
            awaken(){
                if (this.canAwaken() && !global.race.godstones.unlocked){
                    global.resource.Knowledge.amount -= godAltarCost.Knowledge;
                    global.resource.Money.amount -= godAltarCost.Money;
                    global.race.godstones.unlocked = true;
                    messageQueue(loc('gods_awakened'), 'success', false, ['progress']);
                }
            },
            quests(){
                let set = godQuests[global.race.godstones.set] || [];
                return set.map(function(quest){
                    let cur = quest.get();
                    return { label: loc(`gods_q_${quest.key}`), cur: fmt(Math.min(cur, quest.target)), max: fmt(quest.target), done: cur >= quest.target };
                });
            },
            blessings(){
                return Object.keys(godBlessings).map(function(key){
                    let now = godPenalty(key);
                    let effect = key === 'spirit' ? loc('gods_effect_morale',[now]) : loc(`gods_effect_${key}`,[Math.round(Math.abs(now - 1) * 100)]);
                    return { key: key, name: loc(`gods_b_${key}`), lvl: global.race.godstones.up[key], effect: effect, icon: godArt[key] };
                });
            },
            bless(key){
                let g = global.race.godstones;
                if (g.stones >= 1 && g.up[key] < godMaxLevel){
                    g.stones--;
                    g.up[key]++;
                }
            }
        }
    });
}
