// Expansion 3.0: Expeditions. Send spare soldiers on timed trips (real time, so they keep going while the game is closed)
// to places on a world map. They come back with resources, and from the far places Eclipse Shards and Pharaoh Relics.
// Soldiers on a trip are taken out of the garrison and come home when it ends; far places can cost a few of them.
import { global, sizeApproximation } from './vars.js';
import { loc } from './locale.js';
import { vBind, messageQueue } from './functions.js';
import { exHooks } from './expansion2.js';
import { exFreeSoldiers } from './exbattle.js';
import { soldierDeath } from './civics.js';

// x, y: place on the map (0-100); mins: trip length (real minutes); res: what they bring back;
// shards / relic: rare finds (relic is a chance); risk: % of the soldiers that may not come back
export const exDestinations = [
    { key: 'ruins',  x: 24, y: 62, mins: 5,   res: ['Money','Knowledge','Copper','Iron'],            shards: 0,  relic: 0,    risk: 0,  unlock(){ return true; } },
    { key: 'jungle', x: 40, y: 80, mins: 15,  res: ['Lumber','Food','Furs','Stone'],                 shards: 0,  relic: 0,    risk: 2,  unlock(){ return (global.tech['mining'] || 0) >= 2; } },
    { key: 'peaks',  x: 46, y: 30, mins: 30,  res: ['Iron','Steel','Titanium','Coal'],               shards: 1,  relic: 0,    risk: 4,  unlock(){ return (global.tech['high_tech'] || 0) >= 3; } },
    { key: 'sunken', x: 64, y: 72, mins: 60,  res: ['Alloy','Polymer','Uranium','Money'],            shards: 2,  relic: 0,    risk: 5,  unlock(){ return (global.tech['high_tech'] || 0) >= 6; } },
    { key: 'wreck',  x: 70, y: 18, mins: 120, res: ['Iridium','Helium_3','Nano_Tube','Neutronium'],   shards: 4,  relic: 0.1,  risk: 6,  unlock(){ return (global.tech['space_explore'] || 0) >= 3; } },
    { key: 'rift',   x: 86, y: 50, mins: 240, res: ['Infernite','Adamantite','Money','Graphene'],    shards: 7,  relic: 0.3,  risk: 8,  unlock(){ return (global.tech['portal'] || 0) >= 2; } },
    { key: 'eden',   x: 90, y: 14, mins: 480, res: ['Orichalcum','Bolognium','Money','Vitreloy'],    shards: 12, relic: 0.6,  risk: 10, unlock(){ return global.tech['edenic'] ? true : false; } }
];
const maxTrips = 3;
const minSend = 5;

function state(){
    if (!global.civic){ return null; }
    let s = global.civic['ex_exped'];
    if (!s || typeof s !== 'object'){ s = global.civic['ex_exped'] = { trips: [], log: [], send: 10, pick: 'ruins' }; }
    if (!Array.isArray(s.trips)){ s.trips = []; }
    if (!Array.isArray(s.log)){ s.log = []; }
    if (typeof s.send !== 'number'){ s.send = 10; }
    if (!s.pick){ s.pick = 'ruins'; }
    return s;
}
function dest(key){ return exDestinations.find(d => d.key === key); }
function freeSoldiers(){ return exFreeSoldiers(); }
function ex3(){
    if (!global.stats['ex3'] || typeof global.stats.ex3 !== 'object'){ global.stats['ex3'] = {}; }
    return global.stats.ex3;
}
function fmt(v){ return sizeApproximation(Math.round(v), 1); }
function log(msg){
    let s = state();
    s.log.unshift(msg);
    if (s.log.length > 8){ s.log.length = 8; }
}

// share of storage each resource fills on the way home: more soldiers and longer trips bring back more
function lootShare(d, n){
    return Math.min(0.75, 0.04 * Math.sqrt(n) * (1 + Math.log2(1 + d.mins / 5)) / 2);
}
export function expedPreview(key, n){
    let d = dest(key);
    if (!d){ return ''; }
    let share = lootShare(d, Math.max(n, 1));
    let parts = [loc('ex_exped_fill',[Math.round(share * 100)])];
    if (d.shards){ parts.push(loc('ex_exped_shards',[d.shards])); }
    if (d.relic){ parts.push(loc('ex_exped_relic',[Math.round(d.relic * 100)])); }
    if (d.risk){ parts.push(loc('ex_exped_risk',[d.risk])); }
    return parts.join(' · ');
}

export function expedSend(key, n){
    let s = state(), d = dest(key);
    if (!s || !d || !d.unlock()){ return false; }
    n = Math.floor(Math.min(n, freeSoldiers()));
    if (n < minSend){ messageQueue(loc('ex_exped_need',[minSend]),'warning',false,['progress']); return false; }
    if (s.trips.length >= maxTrips){ messageQueue(loc('ex_exped_max',[maxTrips]),'warning',false,['progress']); return false; }
    global.civic.garrison.workers -= n;
    let now = Date.now();
    s.trips.push({ key: key, n: n, start: now, end: now + d.mins * 60000 });
    log(loc('ex_exped_left',[fmt(n), loc(`ex_exped_${key}`)]));
    return true;
}
// call a trip home early: the soldiers come back with nothing
export function expedRecall(i){
    let s = state();
    let t = s && s.trips[i];
    if (!t){ return; }
    s.trips.splice(i, 1);
    if (global.civic.garrison){ global.civic.garrison.workers = Math.min(global.civic.garrison.max, global.civic.garrison.workers + t.n); }
    log(loc('ex_exped_recalled',[loc(`ex_exped_${t.key}`)]));
}
function finish(t){
    let d = dest(t.key);
    let lost = d.risk ? Math.floor(t.n * Math.random() * d.risk / 100) : 0;
    let back = t.n - lost;
    if (lost > 0){ soldierDeath(lost, true); }
    if (global.civic.garrison){ global.civic.garrison.workers = Math.min(global.civic.garrison.max, global.civic.garrison.workers + back); }
    let share = lootShare(d, back);
    let got = [];
    d.res.forEach(function(r){
        let res = global.resource[r];
        if (!res || !res.display || !(res.max > 0)){ return; }
        let add = Math.round(res.max * share);
        if (add <= 0){ return; }
        res.amount = Math.min(res.max, res.amount + add);
        got.push(`${fmt(add)} ${res.name}`);
    });
    let x = ex3();
    if (d.shards){
        let sh = Math.max(1, Math.round(d.shards * Math.min(2, Math.sqrt(back / 50))));
        x.shards = (x.shards || 0) + sh;
        got.push(loc('ex_exped_got_shards',[sh]));
    }
    if (d.relic && Math.random() < d.relic){
        x.relics = (x.relics || 0) + 1;
        got.push(loc('ex_exped_got_relic'));
    }
    x.exped = (x.exped || 0) + 1;
    let msg = loc('ex_exped_back',[loc(`ex_exped_${t.key}`), fmt(back), got.length ? got.join(', ') : loc('ex_exped_nothing')]) + (lost ? ` ${loc('ex_exped_lost',[fmt(lost)])}` : '');
    log(msg);
    messageQueue(msg,'success',false,['progress']);
}
// once per long loop: bring finished trips home
export function exExpedTick(){
    let s = global.civic && global.civic['ex_exped'];
    if (!s || !Array.isArray(s.trips) || !s.trips.length){ return; }
    let now = Date.now();
    for (let i = s.trips.length - 1; i >= 0; i--){
        if (now >= s.trips[i].end){ let t = s.trips.splice(i, 1)[0]; finish(t); }
    }
}

// ------------------------------------------------------------------ the map
function mapSvg(){
    let s = state();
    let W = 340, H = 210;
    let px = v => v / 100 * (W - 30) + 15, py = v => v / 100 * (H - 30) + 15;
    let home = { x: 8, y: 90 };
    let out = `<defs><radialGradient id="exSea" cx="50%" cy="50%" r="70%"><stop offset="0" stop-color="#2a4a5a"/><stop offset="1" stop-color="#152a35"/></radialGradient></defs>
        <rect width="${W}" height="${H}" fill="url(#exSea)" rx="6"/>`;
    // land masses
    out += `<path d="M10 200 Q20 120 70 110 Q110 60 150 70 Q200 30 250 40 Q330 20 335 90 Q330 160 280 170 Q240 210 180 195 Q120 210 60 205z" fill="#3d5a3a" opacity=".9"/>
        <path d="M120 150 Q150 130 190 140 Q230 150 220 180 Q180 200 140 185z" fill="#2f4a2d"/>`;
    // paths from home
    exDestinations.forEach(function(d){
        let open = d.unlock();
        out += `<path d="M${px(home.x)} ${py(home.y)} Q${(px(home.x) + px(d.x)) / 2} ${Math.min(py(home.y), py(d.y)) - 20} ${px(d.x)} ${py(d.y)}" fill="none" stroke="${open ? 'rgba(255,230,160,.45)' : 'rgba(255,255,255,.08)'}" stroke-width="1.2" stroke-dasharray="3 3"/>`;
    });
    // soldiers on the way (out and back)
    let now = Date.now();
    s.trips.forEach(function(t){
        let d = dest(t.key);
        let p = Math.min(1, (now - t.start) / (t.end - t.start));
        let k = p < 0.5 ? p * 2 : 2 - p * 2;
        let x0 = px(home.x), y0 = py(home.y), x2 = px(d.x), y2 = py(d.y), x1 = (x0 + x2) / 2, y1 = Math.min(y0, y2) - 20;
        let bx = (1 - k) * (1 - k) * x0 + 2 * (1 - k) * k * x1 + k * k * x2, by = (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * y1 + k * k * y2;
        out += `<circle cx="${bx}" cy="${by}" r="4" fill="#3b6fb6" stroke="#fff" stroke-width="1"/>`;
    });
    // home base
    out += `<g transform="translate(${px(home.x)},${py(home.y)})"><rect x="-7" y="-7" width="14" height="10" fill="#b0763a"/><path d="M-9 -7 L0 -14 L9 -7z" fill="#8a3a2a"/><text y="14" font-size="8" text-anchor="middle" fill="#fff">${loc('ex_exped_home')}</text></g>`;
    // places
    exDestinations.forEach(function(d){
        let open = d.unlock(), on = s.pick === d.key;
        let busy = s.trips.some(t => t.key === d.key);
        let x = px(d.x), y = py(d.y);
        out += `<g data-exped="${d.key}" style="cursor:pointer" transform="translate(${x},${y})">
            <title>${open ? loc(`ex_exped_${d.key}`) : loc('ex_exped_locked_hint',[loc(`ex_exped_${d.key}_unlock`)])}</title>
            ${on ? '<circle r="13" fill="none" stroke="#ffd66b" stroke-width="2"/>' : ''}
            <circle r="9" fill="${open ? (busy ? '#3b6fb6' : '#e0b84a') : '#555'}" stroke="#fff" stroke-width="1"/>
            <text y="3.5" font-size="10" text-anchor="middle" fill="${open ? '#1a1206' : '#ccc'}">${open ? expIcon(d.key) : '?'}</text>
            <text y="21" font-size="8" text-anchor="middle" fill="${open ? '#fff' : '#aaa'}">${open ? loc(`ex_exped_${d.key}`) : '???'}</text></g>`;
    });
    return `<svg class="ex-art" viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W * 1.6}px" role="img" aria-label="${loc('ex_exped_title')}">${out}</svg>`;
}
function expIcon(k){
    return { ruins: '&#127963;', jungle: '&#127796;', peaks: '&#9968;', sunken: '&#9875;', wreck: '&#128640;', rift: '&#128293;', eden: '&#10024;' }[k] || '?';
}
function left(t){
    let ms = Math.max(0, t.end - Date.now());
    let m = Math.floor(ms / 60000), sec = Math.floor(ms / 1000) % 60;
    return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m ${sec}s`;
}

let eid = 0;
export function drawExped(){
    if (!global.civic || !global.civic['garrison'] || !global.civic.garrison.display){ return; }
    if (document.getElementById('exExped')){ $('#exExped').remove(); }
    let s = state();
    let id = `exExped`;
    let wrap = $(`<div id="${id}" class="tile is-child" style="margin-top:.6rem;max-width:min(720px,100%)">
        <h2 class="has-text-warning">${loc('ex_exped_title')}</h2>
        <div class="has-text-advanced">${loc('ex_exped_desc',[maxTrips])}</div>
        <div style="display:flex;flex-wrap:wrap;gap:.8rem;align-items:flex-start;margin-top:.3rem">
            <div class="ex-exped-map" style="flex:1 1 340px;min-width:260px" v-html="map()"></div>
            <div style="flex:1 1 14rem">
                <div class="has-text-warning">{{ name() }}</div>
                <div v-if="open()">
                    <div class="has-text-advanced">{{ info() }}</div>
                    <div>{{ preview() }}</div>
                    <div style="display:flex;gap:.3rem;align-items:center;flex-wrap:wrap;margin-top:.3rem">
                        <span>${loc('ex_exped_free')} {{ free() }}</span>
                        <input class="input is-small" type="number" min="${minSend}" style="width:6rem" v-model.number="s.send">
                        <button class="button is-small" @click="send(s.send)">${loc('ex_exped_send')}</button>
                        <button class="button is-small" @click="send(freeN())">${loc('ex_exped_send_all')}</button>
                    </div>
                </div>
                <div v-else class="has-text-danger">{{ lockText() }}</div>
                <div style="margin-top:.4rem" class="has-text-warning">${loc('ex_exped_trips')} {{ s.trips.length }} / ${maxTrips}</div>
                <div v-for="(t, i) in trips()" :key="t.start" style="display:flex;gap:.4rem;align-items:center">
                    <span>{{ t.label }}</span>
                    <progress class="progress is-info is-small" style="width:5rem;margin:0" :value="t.p" max="100"></progress>
                    <span class="has-text-advanced">{{ t.left }}</span>
                    <button class="button is-small is-outlined" @click="recall(i)">${loc('ex_exped_recall')}</button>
                </div>
                <div class="has-text-advanced" style="margin-top:.4rem;font-size:.85rem">
                    <div v-for="(m, i) in s.log" :key="i">{{ m }}</div>
                </div>
            </div>
        </div>
    </div>`);
    $('#military').append(wrap);
    let tick = { n: 0 };
    $(document).off('click.exExped').on('click.exExped', '.ex-exped-map [data-exped]', function(){ state().pick = this.getAttribute('data-exped'); tick.n++; });
    vBind({
        el: `#${id}`,
        data: { s: s, t: tick, g: global.civic.garrison },
        methods: {
            map(){ this.t.n; this.s.trips.length; return mapSvg(); },
            d(){ return dest(this.s.pick) || exDestinations[0]; },
            name(){ this.t.n; let d = this.d(); return d.unlock() ? loc(`ex_exped_${d.key}`) : '???'; },
            open(){ this.t.n; return this.d().unlock(); },
            info(){ this.t.n; let d = this.d(); return loc(`ex_exped_${d.key}_desc`) + ' ' + loc('ex_exped_time',[d.mins >= 60 ? `${d.mins / 60}h` : `${d.mins}m`]); },
            lockText(){ this.t.n; return loc('ex_exped_locked_hint',[loc(`ex_exped_${this.d().key}_unlock`)]); },
            preview(){ this.t.n; return expedPreview(this.d().key, Math.min(this.s.send || 0, this.freeN()) || this.s.send); },
            free(){ this.g.workers; return fmt(freeSoldiers()); },
            freeN(){ this.g.workers; return freeSoldiers(); },
            send(n){ expedSend(this.d().key, n); this.t.n++; },
            recall(i){ expedRecall(i); this.t.n++; },
            trips(){
                this.t.n;
                return this.s.trips.map(t => ({ start: t.start, label: `${loc(`ex_exped_${t.key}`)} (${fmt(t.n)})`, p: Math.min(100, (Date.now() - t.start) / (t.end - t.start) * 100), left: left(t) }));
            }
        }
    });
    let timer = setInterval(function(){
        if (!document.getElementById(id)){ clearInterval(timer); return; }
        tick.n++;
    }, 1000);
}
exHooks.drawExped = drawExped;
