// Event tab: seasonal events that need a network connection. The real date comes from the Date header of
// this game's own web server, so changing the computer clock does not start or extend an event.
// Christmas event (December): earn Candy Canes, spend them on limited-time perks and permanent prizes.
import { global } from './vars.js';
import { loc } from './locale.js';
import { vBind, messageQueue, clearElement } from './functions.js';
import { unlockAchieve } from './achieve.js';
import { exHooks } from './expansion2.js';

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
    present:    { cost: 300, phage: 50,             max: 5, icon: 'gift' }
};

function state(){
    if (!global.stats['ex_event'] || typeof global.stats.ex_event !== 'object'){
        global.stats['ex_event'] = { id: '', canes: 0, earned: 0, spent: 0, perks: {}, bought: {}, gift: '', end: 0, ornaments: 0, frac: 0 };
    }
    let s = global.stats.ex_event;
    ['canes','earned','spent','end','ornaments','frac'].forEach(function(k){ if (typeof s[k] !== 'number'){ s[k] = 0; } });
    if (!s.perks || typeof s.perks !== 'object'){ s.perks = {}; }
    if (!s.bought || typeof s.bought !== 'object'){ s.bought = {}; }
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
            s.id = id; s.canes = 50; s.earned = 50; s.spent = 0; s.perks = {}; s.bought = {}; s.gift = ''; s.frac = 0;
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
    if (kind === 'reward'){
        let s = global.stats['ex_event'];
        total += s && s.ornaments ? s.ornaments * xmasPrizes.ornament.val : 0;
    }
    return total;
}
exHooks.eventBonus = function(kind){
    return global.race && global.race['divine_trial'] ? 0 : eventBonus(kind);
};

// Once per long game loop: earn Candy Canes (1 per game day, more with a big population), resync the clock
export function eventTick(){
    if (!net.checked || Date.now() - net.checked > 600000){ eventSync(); }
    let ev = current();
    if (!ev || !global.race || global.race.species === 'protoplasm'){ return; }
    let pop = global.resource[global.race.species] ? global.resource[global.race.species].amount : 0;
    ev.s.frac += 0.5 + Math.min(pop, 5000) / 1000;
    if (ev.s.frac >= 1){
        let n = Math.floor(ev.s.frac);
        ev.s.frac -= n;
        ev.s.canes += n;
        ev.s.earned += n;
    }
}

function buy(key){
    let ev = current();
    if (!ev){ return false; }
    let s = ev.s, p = xmasPrizes[key];
    let owned = p.limited ? (s.perks[key] ? 1 : 0) : (key === 'ornament' ? s.ornaments : (s.bought[key] || 0));
    if (owned >= (p.max || 1) || s.canes < p.cost){ return false; }
    s.canes -= p.cost;
    s.spent += p.cost;
    if (p.limited){ s.perks[key] = 1; }
    else if (key === 'ornament'){ s.ornaments++; }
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
    stocking: '<path d="M22 10 h18 v26 l10 8 a6 6 0 0 1 -6 10 l-16 -6 a8 8 0 0 1 -6 -8z" fill="#c0392b"/><rect x="20" y="8" width="22" height="8" fill="#fff"/>'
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
            <h3 class="has-text-warning" style="margin-top:.8rem">${loc('ex_xmas_limited')}</h3>
            <div class="has-text-advanced">${loc('ex_xmas_limited_desc')}</div>
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:.5rem;margin:.4rem 0">
                <div v-for="p in prizes(true)" :key="p.key" style="display:flex;gap:.5rem;align-items:center;border:1px solid rgba(128,128,128,.4);border-radius:6px;padding:.4rem">
                    <span v-html="p.icon"></span>
                    <div style="flex:1"><div class="has-text-warning">{{ p.name }}</div><div>{{ p.desc }}</div>
                        <button class="button is-small" style="margin-top:.2rem" :disabled="!p.can" @click="buy(p.key)">{{ p.label }}</button></div>
                </div>
            </div>
            <h3 class="has-text-warning" style="margin-top:.8rem">${loc('ex_xmas_permanent')}</h3>
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:.5rem;margin:.4rem 0">
                <div v-for="p in prizes(false)" :key="p.key" style="display:flex;gap:.5rem;align-items:center;border:1px solid rgba(128,128,128,.4);border-radius:6px;padding:.4rem">
                    <span v-html="p.icon"></span>
                    <div style="flex:1"><div class="has-text-warning">{{ p.name }}</div><div>{{ p.desc }}</div>
                        <button class="button is-small" style="margin-top:.2rem" :disabled="!p.can" @click="buy(p.key)">{{ p.label }}</button></div>
                </div>
            </div>
            <div class="has-text-advanced">${loc('ex_xmas_spirit_note')} ({{ fmt(s.spent) }}/1,000)</div>
        </div>
    </div>`);
    let tick = { n: 0 };
    vBind({
        el: '#exEvent',
        data: { s: state(), t: tick },
        methods: {
            fmt(v){ return Math.floor(v || 0).toLocaleString(); },
            mode(){
                this.t.n;
                if (net.offset === null){ return net.error ? 'offline' : 'checking'; }
                return current() ? 'xmas' : 'none';
            },
            retry(){ eventSync(); },
            ornaments(){ let s = global.stats['ex_event']; return s && s.ornaments ? loc('ex_xmas_ornament_have',[s.ornaments]) : ''; },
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
            buy(k){ buy(k); this.t.n++; },
            prizes(limited){
                this.t.n; this.s.canes;
                let s = this.s;
                return Object.keys(xmasPrizes).filter(function(k){ return !!xmasPrizes[k].limited === limited; }).map(function(k){
                    let p = xmasPrizes[k];
                    let owned = p.limited ? (s.perks[k] ? 1 : 0) : (k === 'ornament' ? s.ornaments : (s.bought[k] || 0));
                    let max = p.max || 1;
                    let desc = p.kind ? loc(`ex_bonus_${p.kind}`,[p.val]) : (p.plasmid ? loc('ex_xmas_plasmid',[p.plasmid]) : loc('ex_xmas_phage',[p.phage]));
                    return {
                        key: k, name: loc(`ex_xmas_${k}`), desc: desc, icon: xmasIcon(p.icon, 40),
                        can: owned < max && s.canes >= p.cost,
                        label: owned >= max ? loc('ex_xmas_owned') : loc('ex_xmas_buy',[p.cost]) + (max > 1 ? ` (${owned}/${max})` : '')
                    };
                });
            }
        }
    });
    // refresh the clock-based parts every few seconds
    let timer = setInterval(function(){
        if (!document.getElementById('exEvent')){ clearInterval(timer); return; }
        tick.n++;
    }, 3000);
}
