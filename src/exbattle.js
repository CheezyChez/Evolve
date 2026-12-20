// Expansion battle modes, with animated battle scenes.
// tower:    Tower of Hell, 100 floors, guardian every 25 floors, the Tower Lord on floor 100. Uses soldiers.
// conquest: Fortress Conquest (Edenic Realm), endless fortresses to capture. Uses soldiers.
// ascent:   Endless Ascent (Edenic Realm), endless. Uses Radiant Champions (summoned with resources).
// void:     Endless Void (Oblivion), endless. Uses Void Constructs (built with resources).
// The original Spire also gets an animated scene (spireScene) showing your mechs fighting its guardian.
import { global } from './vars.js';
import { loc } from './locale.js';
import { vBind, messageQueue } from './functions.js';
import { armyRating, soldierDeath, garrisonSize } from './civics.js';
import { ex3 } from './experm.js';
import { exHooks } from './expansion2.js';

export const exModes = {
    conquest: { store: 'eden', unit: 'soldier', max: 0, hpBase: 150000, growth: 1.07, lethal: 0.35, bonus: { tax: 1, army: 0.5 }, record: 'ex_best_conquest',
                unlock(){ return global.tech['conquest'] >= 1; } },
    ascent:   { store: 'eden', unit: 'champion', max: 0, hpBase: 25000, growth: 1.055, lethal: 0.3, bonus: { food: 1, growth: 1 }, record: 'ex_best_ascent',
                unlock(){ return global.tech['bloom'] >= 1; } }
    // Expansion 3.0: the Tower of Hell and the Abyss (which replaced the Endless Void) are fought in extower.js
};

// Summoned units: cost per unit, base strength per unit, which buildings make them stronger / produce them daily
export const exUnits = {
    champion:  { cost: { Money: 5000000, Asphodel_Powder: 2 }, power: 250, boost: ['seraph_choir','garden_plenty','halo_library','cradle_souls','sky_treasury'], up: 'garden_up', daily: 'cradle_souls' },
    construct: { cost: { Money: 10000000, Neutronium: 5000, Orichalcum: 5000 }, power: 500, boost: ['void_anchor','entropy_siphon','bone_cathedral'], up: 'obl_up', daily: 'void_anchor' }
};

export function exModeState(m){
    let store = global[exModes[m].store];
    if (!store){ return { level: 0, hp: 0, send: 10, auto: false, log: '', units: 0, summon: 10, last: 0 }; }
    let key = `ex_mode_${m}`;
    if (!store[key] || typeof store[key] !== 'object'){
        store[key] = { level: 0, hp: 0, send: 10, auto: false, log: '', units: 0, summon: 10, last: 0, lastN: 0, lastDead: 0, lastCleared: 0 };
    }
    ['units','summon','last','lastN','lastDead','lastCleared'].forEach(function(k){
        if (typeof store[key][k] !== 'number'){ store[key][k] = k === 'summon' ? 10 : 0; }
    });
    return store[key];
}

export function exModeLevel(m){
    let store = global[exModes[m].store];
    return store && store[`ex_mode_${m}`] ? store[`ex_mode_${m}`].level || 0 : 0;
}

function isBoss(m, lvl){ return m === 'tower' && lvl === 100; }
function isGuardian(m, lvl){ return lvl % 25 === 0; }

export function exEnemyHP(m, lvl){
    let d = exModes[m];
    let hp = d.hpBase * (d.growth ** (lvl - 1));
    if (isBoss(m, lvl)){ hp *= 8; }
    else if (isGuardian(m, lvl)){ hp *= 2.5; }
    return Math.round(hp);
}

export function exEnemyName(m, lvl){
    if (isBoss(m, lvl)){ return loc('ex_battle_tower_boss'); }
    if (isGuardian(m, lvl)){ return loc(`ex_battle_${m}_guardian`); }
    return loc(`ex_battle_${m}_foe${lvl % 6}`);
}

export function exFreeSoldiers(){
    if (!global.civic || !global.civic.garrison){ return 0; }
    return Math.max(0, Math.floor(garrisonSize() - (global.civic.garrison.wounded || 0)));
}

function freeUnits(m){
    return exModes[m].unit === 'soldier' ? exFreeSoldiers() : Math.floor(exModeState(m).units);
}

export function exUnitPower(type){
    let u = exUnits[type];
    let built = 0;
    u.boost.forEach(function(k){
        built += global.eden[k] && global.eden[k].count ? global.eden[k].count : 0;
    });
    let p = u.power * (1 + built * 0.1);
    if (global.tech[u.up]){ p *= 1.5; }
    return p;
}

function strength(m, n){
    let unit = exModes[m].unit;
    if (unit === 'soldier'){ return armyRating(n, 'army', 0); }
    return n * exUnitPower(unit);
}

// Summon champions / build constructs
export function exChampionCap(){
    return 10 + ['seraph_choir','cradle_souls'].reduce((sum, k) => sum + (global.eden[k] ? global.eden[k].count : 0) * 25, 0);
}
export function exSummon(m, n){
    let unit = exModes[m].unit;
    if (unit === 'soldier'){ return 0; }
    let cost = exUnits[unit].cost;
    let state = exModeState(m);
    n = Math.max(0, Math.floor(Number(n) || 0));
    n = Math.min(n, Math.max(0, exChampionCap() - state.units));
    let bought = 0;
    while (bought < n){
        let scale = 1.02 ** state.units;
        if (!Object.keys(cost).every(r => global.resource[r] && global.resource[r].amount >= Math.ceil(cost[r] * scale))){ break; }
        Object.keys(cost).forEach(r => { global.resource[r].amount -= Math.ceil(cost[r] * scale); });
        state.units++;
        bought++;
    }
    return bought;
}

// One battle: n units attack. Damage carries over from level to level until it runs out.
export function exBattle(m, n){
    let d = exModes[m];
    let s = exModeState(m);
    n = Math.floor(Math.min(Number(n) || 0, freeUnits(m)));
    if (n <= 0 || !d.unlock()){ return false; }
    if (d.max && s.level >= d.max){ return false; }

    let power = strength(m, n);
    let damage = power;
    let cleared = 0;
    let firstHp = 0;
    while (damage > 0 && !(d.max && s.level >= d.max)){
        let lvl = s.level + 1;
        let full = exEnemyHP(m, lvl);
        if (!s.hp || s.hp > full){ s.hp = full; }
        if (!firstHp){ firstHp = s.hp; }
        if (damage >= s.hp){
            damage -= s.hp;
            s.level = lvl;
            s.hp = 0;
            cleared++;
            levelCleared(m, lvl);
        }
        else {
            s.hp = Math.round(s.hp - damage);
            damage = 0;
        }
    }

    // Losses: the tougher the fight compared to your strength, the more units die (at least one)
    let ratio = Math.min(1, Math.max(0.05, firstHp / Math.max(power, 1)));
    let dead = Math.round(n * d.lethal * ratio * (0.75 + Math.random() * 0.5));
    dead = Math.max(1, Math.min(n, dead));
    if (d.unit === 'soldier'){
        soldierDeath(dead);
        global.stats['ex_battle_dead'] = (global.stats['ex_battle_dead'] || 0) + dead;
    }
    else {
        s.units = Math.max(0, s.units - dead);
    }

    s.log = loc(`ex_battle_log_${d.unit}`,[n.toLocaleString(), Math.round(power).toLocaleString(), cleared, dead.toLocaleString()]);
    s.last = Date.now(); s.lastN = n; s.lastDead = dead; s.lastCleared = cleared;
    if (d.record){
        global.stats[d.record] = Math.max(global.stats[d.record] || 0, s.level);
    }
    return true;
}

function levelCleared(m, lvl){
    if (m === 'conquest'){ ex3().seals += 1 + Math.floor(lvl / 25); }
    if (m === 'tower'){
        if (lvl % 25 === 0 && lvl < 100){
            messageQueue(loc('ex_tower_boss_result',[lvl]),'warning',false,['progress','hell']);
        }
        if (lvl === 100){
            global.tech['hell_tower'] = 2;
            global.stats['ex_tower'] = (global.stats['ex_tower'] || 0) + 1;
            if (battleHooks.unlockAchieve){ battleHooks.unlockAchieve('tower_conqueror'); }
            messageQueue(loc('ex_tower_complete'),'special',false,['progress','hell']);
            if (battleHooks.renderFortress){ setTimeout(battleHooks.renderFortress, 2500); }
        }
    }
    else if (lvl % 25 === 0){
        messageQueue(loc(`ex_battle_${m}_milestone`,[lvl]),'success',false,['progress']);
    }
}

// Set by portal.js (it can't be imported here without changing module start-up order)
export const battleHooks = {};

// Once per long game loop: buildings produce units, and auto-send attacks (like the Spire's mechs)
export function exBattleTick(){
    Object.keys(exModes).forEach(function(m){
        let d = exModes[m];
        let store = global[d.store];
        if (!store || !d.unlock()){ return; }
        if (d.unit !== 'soldier'){
            let daily = exUnits[d.unit].daily;
            let made = global.eden[daily] && global.eden[daily].count ? global.eden[daily].count : 0;
            if (made > 0){ exModeState(m).units = Math.min(exChampionCap(), exModeState(m).units + made); }
        }
        let s = store[`ex_mode_${m}`];
        if (s && s.auto && freeUnits(m) >= Math.max(1, s.send)){
            exBattle(m, s.send);
        }
    });
}

export function exModeBonus(kind){
    let total = 0;
    Object.keys(exModes).forEach(function(m){
        let b = exModes[m].bonus[kind];
        if (b){ total += exModeLevel(m) * b; }
    });
    return total;
}
exHooks.modeBonus = function(kind){ return exModeBonus(kind); };

// ------------------------------------------------------------------ panel UI
export function exModePanel(m){
    setTimeout(function(){ bindPanel(m); }, 0);
    return `<div id="exMode-${m}" class="ex-mode" style="border:1px solid rgba(200,120,60,.5);border-radius:6px;padding:.5rem .7rem;margin:.4rem 0;max-width:min(640px,100%);box-sizing:border-box;overflow-wrap:anywhere"></div>`;
}

function bindPanel(m){
    let el = $(`#exMode-${m}`);
    if (!el.length || el.data('bound')){ return; }
    el.data('bound', true);
    let d = exModes[m];
    let s = exModeState(m);
    let unit = d.unit;
    el.html(`
        <div class="ex-scene" v-pre style="margin-bottom:.4rem"></div>
        <div v-if="!done()">
            <div><span class="has-text-warning">{{ levelLabel() }}</span> - <span :class="boss() ? 'has-text-danger' : 'has-text-caution'">{{ enemy() }}</span></div>
            <progress class="progress is-danger is-small" style="margin:.3rem 0" :value="hpLeft()" :max="hpMax()"></progress>
            <div class="has-text-advanced">${loc('ex_battle_hp')} {{ fmt(hpLeft()) }} / {{ fmt(hpMax()) }}</div>
        </div>
        <div v-else class="has-text-success">${loc('ex_battle_tower_done')}</div>
        ${unit === 'soldier' ? '' : `
        <div style="display:flex;gap:.4rem;align-items:center;flex-wrap:wrap;margin-top:.3rem">
            <span>${loc(`ex_unit_${unit}_have`)} {{ fmt(s.units) }} / {{ fmt(cap()) }}</span>
            <input class="input is-small" type="number" min="1" style="width:6rem" v-model.number="s.summon">
            <button class="button is-small" @click="summon(s.summon)">${loc(`ex_unit_${unit}_summon`)}</button>
            <span class="has-text-advanced">{{ nextCost() }}</span>
        </div>
        <div class="has-text-advanced">${loc(`ex_unit_${unit}_info`)} {{ fmt(unitPower()) }}</div>`}
        <div v-if="!done()" style="display:flex;gap:.4rem;align-items:center;flex-wrap:wrap;margin-top:.3rem">
            <span>${loc(`ex_battle_free_${unit}`)} {{ fmt(free()) }}</span>
            <input class="input is-small" type="number" min="1" style="width:6rem" v-model.number="s.send">
            <button class="button is-small" @click="send(s.send)">${loc('ex_battle_send')}</button>
            <button class="button is-small" @click="send(free())">${loc('ex_battle_send_all')}</button>
            <label class="checkbox" style="margin-left:.3rem"><input type="checkbox" v-model="s.auto"> ${loc('ex_battle_auto')}</label>
        </div>
        <div class="has-text-advanced" style="margin-top:.3rem">{{ s.log }}</div>
        <div class="has-text-success">{{ bonus() }}</div>
        <div v-if="record()" class="has-text-advanced">{{ record() }}</div>
    `);
    vBind({
        el: `#exMode-${m}`,
        data: { s: s, g: global.civic.garrison },
        methods: {
            fmt(v){ return Math.round(v || 0).toLocaleString(); },
            done(){ return d.max && s.level >= d.max; },
            boss(){ return isBoss(m, s.level + 1); },
            levelLabel(){ return d.max ? loc('ex_battle_floor',[s.level + 1, d.max]) : loc(`ex_battle_level_${m}`,[s.level + 1]); },
            enemy(){ return exEnemyName(m, s.level + 1); },
            hpMax(){ return exEnemyHP(m, s.level + 1); },
            hpLeft(){ return s.hp && s.hp <= exEnemyHP(m, s.level + 1) ? s.hp : exEnemyHP(m, s.level + 1); },
            free(){ return this.g.workers >= 0 && s.units >= 0 ? freeUnits(m) : 0; },
            cap(){ return exChampionCap(); },
            nextCost(){ return Object.keys(exUnits[unit].cost).map(r => `${Math.ceil(exUnits[unit].cost[r] * 1.02 ** s.units).toLocaleString()} ${global.resource[r] ? global.resource[r].name : r}`).join(', '); },
            unitPower(){ return unit === 'soldier' ? 0 : exUnitPower(unit); },
            summon(n){ exSummon(m, n); },
            send(n){ exBattle(m, n); },
            bonus(){
                return loc('ex_battle_bonus') + ' ' + Object.keys(d.bonus).map(function(k){
                    return loc(`ex_bonus_${k}`,[+(s.level * d.bonus[k]).toFixed(2)]);
                }).join(' ');
            },
            record(){ return d.record ? loc('ex_battle_record',[(global.stats[d.record] || 0).toLocaleString()]) : ''; }
        }
    });
    startScene($(`#exMode-${m} .ex-scene`)[0], function(){
        let lvl = s.level + 1;
        return {
            mode: m, unit: unit, units: freeUnits(m), level: d.max ? Math.min(lvl, d.max) : lvl,
            boss: isBoss(m, lvl), guardian: isGuardian(m, lvl) && !isBoss(m, lvl), done: d.max && s.level >= d.max,
            hp: d.max && s.level >= d.max ? 0 : (s.hp && s.hp <= exEnemyHP(m, lvl) ? s.hp : exEnemyHP(m, lvl)) / exEnemyHP(m, lvl),
            last: s.last, lastN: s.lastN, lastDead: s.lastDead, lastCleared: s.lastCleared, name: exEnemyName(m, lvl)
        };
    });
}

// ------------------------------------------------------------------ Spire scene (original game's Spire)
export function spireScene(){
    setTimeout(function(){
        let el = document.getElementById('exSpireScene');
        if (!el || el.dataset.bound){ return; }
        el.dataset.bound = '1';
        let lastFloor = -1, lastT = 0;
        startScene(el, function(){
            let sp = global.portal['spire'] || { count: 0, progress: 0, boss: 'crazed' };
            let mechs = global.portal['mechbay'] && global.portal.mechbay.active ? global.portal.mechbay.active : 0;
            if (lastFloor === -1){ lastFloor = sp.count; }
            if (sp.count !== lastFloor){ lastFloor = sp.count; lastT = Date.now(); }
            return {
                mode: 'spire', unit: 'mech', units: mechs, level: sp.count, boss: false, guardian: true, done: false,
                hp: Math.max(0, 1 - (sp.progress || 0) / 100), continuous: mechs > 0,
                last: lastT, lastN: 0, lastDead: 0, lastCleared: lastT ? 1 : 0,
                name: loc(`portal_mech_boss_${sp.boss || 'crazed'}`)
            };
        });
    }, 0);
    return `<div v-pre id="exSpireScene" style="max-width:min(640px,100%);margin:.4rem 0"></div>`;
}

// ------------------------------------------------------------------ animated canvas scene
const themes = {
    tower:    { sky: ['#1a0303','#4a0d05'], ground: '#2a0a05', title: '#ffb347' },
    conquest: { sky: ['#cfe8ff','#fff6d5'], ground: '#6aa95a', title: '#2a4a1a' },
    ascent:   { sky: ['#fff8dc','#d6ecff'], ground: '#ffffff', title: '#8a6d12' },
    void:     { sky: ['#000000','#1d0630'], ground: '#140222', title: '#e07bff' },
    spire:    { sky: ['#0d0420','#3a0d3d'], ground: '#1a0a1f', title: '#ff9adf' }
};

function startScene(container, getState){
    if (!container){ return; }
    let canvas = document.createElement('canvas');
    canvas.setAttribute('role','img');
    canvas.setAttribute('aria-label', loc('ex_battle_scene'));
    canvas.style.width = '100%';
    canvas.style.height = '150px';
    canvas.style.display = 'block';
    canvas.style.borderRadius = '6px';
    container.appendChild(canvas);
    let ctx = canvas.getContext('2d');
    let seenLast = getState().last || 0;
    let anim = null;      // current charge animation
    let deathFx = null;   // enemy defeated burst
    let shots = [];       // continuous projectiles (spire)
    let stars = Array.from({ length: 40 }, function(){ return [Math.random(), Math.random() * 0.6, Math.random()]; });

    function frame(t){
        if (!document.body.contains(canvas)){ return; }
        let hide = global.settings.exAnimations === false || document.body.classList.contains('ex-lite');
        canvas.style.display = hide ? 'none' : 'block';
        if (hide || document.hidden || canvas.offsetParent === null){ requestAnimationFrame(frame); return; }
        let w = canvas.clientWidth || 600, h = 150;
        let dpr = window.devicePixelRatio || 1;
        if (canvas.width !== Math.round(w * dpr)){ canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        let st = getState();
        let th = themes[st.mode];

        // new battle?
        if (st.last && st.last !== seenLast){
            seenLast = st.last;
            if (st.lastN > 0){
                let shown = Math.min(14, Math.max(3, Math.round(Math.log2(st.lastN + 1) * 2)));
                let dead = Math.min(shown - 1, Math.max(1, Math.round(shown * st.lastDead / st.lastN)));
                anim = { start: t, shown: shown, dead: dead };
            }
            if (st.lastCleared > 0){ deathFx = { start: t + (st.lastN > 0 ? 900 : 0) }; }
        }

        // background
        let g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]);
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        if (st.mode === 'void' || st.mode === 'spire'){
            ctx.fillStyle = 'rgba(255,255,255,.7)';
            stars.forEach(function(s){ ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t / 900 + s[2] * 6)); ctx.fillRect(s[0] * w, s[1] * h, 1.5, 1.5); });
            ctx.globalAlpha = 1;
        }
        if (st.mode === 'ascent' || st.mode === 'conquest'){
            ctx.fillStyle = 'rgba(255,255,255,.8)';
            [[0.15,0.2,40],[0.55,0.12,55],[0.85,0.28,35]].forEach(function(c){
                let x = ((c[0] * w + t / 60 * (c[2] / 40)) % (w + 120)) - 60;
                ctx.beginPath(); ctx.ellipse(x, c[1] * h, c[2], 10, 0, 0, Math.PI * 2); ctx.fill();
            });
        }
        if (st.mode === 'tower'){
            ctx.fillStyle = 'rgba(0,0,0,.35)';
            for (let i = 0; i < 8; i++){ ctx.fillRect(i * w / 8 + 4, 0, 2, h - 30); }
            ctx.fillStyle = `rgba(255,${100 + Math.round(40 * Math.sin(t / 300))},40,.25)`;
            ctx.fillRect(0, h - 38, w, 8);
        }
        ctx.fillStyle = th.ground; ctx.fillRect(0, h - 30, w, 30);

        // title
        ctx.font = '12px Lato, sans-serif'; ctx.fillStyle = th.title;
        ctx.fillText(st.mode === 'spire' ? loc('ex_scene_spire',[st.level]) : (exModes[st.mode].max ? loc('ex_battle_floor',[st.level, exModes[st.mode].max]) : loc(`ex_battle_level_${st.mode}`,[st.level])), 8, 16);

        // enemy
        let ex = w - 90, ey = h - 30;
        let enemyAlpha = 1, enemyScale = st.boss ? 1.4 : (st.guardian ? 1.2 : 1);
        if (deathFx){
            let dt = t - deathFx.start;
            if (dt > 0 && dt < 700){ enemyAlpha = 1 - dt / 700; burst(ctx, ex, ey - 35 * enemyScale, dt / 700, st.mode); }
            else if (dt >= 700 && dt < 1300){ enemyAlpha = (dt - 700) / 600; }
            else if (dt >= 1300){ deathFx = null; }
        }
        let flash = anim && t - anim.start > 650 && t - anim.start < 1100 && Math.floor((t - anim.start) / 80) % 2 === 0;
        if (!st.done){
            ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, enemyAlpha));
            drawEnemy(ctx, st.mode, ex, ey + Math.sin(t / 400) * 2, enemyScale, flash, st.boss, t, st.guardian ? 'g' : st.level % 6);
            ctx.restore();
            ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(ex - 45, 20, 90, 6);
            ctx.fillStyle = st.boss ? '#ff3b3b' : '#e0533a'; ctx.fillRect(ex - 45, 20, 90 * Math.max(0, Math.min(1, st.hp)), 6);
            ctx.font = st.boss ? 'bold 11px Lato, sans-serif' : '11px Lato, sans-serif';
            ctx.fillStyle = st.boss ? '#ff6b6b' : th.title;
            let nm = st.name.length > 34 ? st.name.slice(0, 33) + '…' : st.name;
            ctx.fillText(nm, Math.max(8, Math.min(w - ctx.measureText(nm).width - 6, ex - ctx.measureText(nm).width / 2)), 14);
        }
        else {
            ctx.font = 'bold 14px Lato, sans-serif'; ctx.fillStyle = '#ffcf5c';
            let v = loc('ex_scene_victory');
            ctx.fillText(v, w / 2 - ctx.measureText(v).width / 2, h / 2);
        }

        // your units
        let idle = Math.min(8, Math.max(st.units > 0 ? 1 : 0, Math.round(Math.log2((st.units || 0) + 1))));
        if (anim){
            let dt = t - anim.start;
            let total = 1900;
            for (let i = 0; i < anim.shown; i++){
                let row = i % 3, col = Math.floor(i / 3);
                let homeX = 30 + col * 16 + row * 6, homeY = ey - row * 7;
                let targetX = ex - 60 - row * 8 + (i % 2) * 6;
                let x = homeX, fallen = i < anim.dead && dt > 1000;
                if (dt < 650){ x = homeX + (targetX - homeX) * (dt / 650); }
                else if (dt < 1100){ x = targetX + Math.sin(dt / 40 + i) * 3; }
                else if (dt < total){ x = fallen ? targetX : targetX + (homeX - targetX) * ((dt - 1100) / (total - 1100)); }
                if (fallen){
                    ctx.save(); ctx.globalAlpha = Math.max(0, 1 - (dt - 1000) / 900);
                    drawUnit(ctx, st.unit, x, homeY, true, t);
                    ctx.restore();
                }
                else {
                    drawUnit(ctx, st.unit, x, homeY + (dt < 650 ? Math.abs(Math.sin(dt / 60 + i)) * -3 : 0), false, t);
                }
                if (dt > 650 && dt < 1100 && i % 2 === 0){ spark(ctx, targetX + 12, homeY - 14, t + i * 37); }
            }
            if (dt > total){ anim = null; }
        }
        else {
            for (let i = 0; i < idle; i++){
                let row = i % 3, col = Math.floor(i / 3);
                drawUnit(ctx, st.unit, 30 + col * 16 + row * 6, ey - row * 7 + Math.sin(t / 300 + i) * 1.2, false, t);
            }
            if (st.continuous && idle > 0){
                if (shots.length < 6 && Math.random() < 0.08){ shots.push({ x: 60, y: ey - 20 - Math.random() * 10, born: t }); }
                shots = shots.filter(function(sh){
                    let p = (t - sh.born) / 600;
                    if (p > 1){ spark(ctx, ex - 15, sh.y, t); return false; }
                    ctx.fillStyle = '#7cf'; ctx.fillRect(sh.x + (ex - 20 - sh.x) * p, sh.y, 6, 2);
                    return true;
                });
            }
            if (!idle){
                ctx.font = '11px Lato, sans-serif'; ctx.fillStyle = th.title;
                ctx.fillText(loc(`ex_scene_none_${st.unit}`), 8, h - 10);
            }
        }
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
}

function spark(ctx, x, y, t){
    ctx.strokeStyle = '#ffe680'; ctx.lineWidth = 1.5;
    for (let k = 0; k < 4; k++){
        let a = (t / 50 + k * 1.6) % (Math.PI * 2);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7); ctx.stroke();
    }
}

function burst(ctx, x, y, p, mode){
    let col = mode === 'void' ? '224,123,255' : (mode === 'ascent' ? '255,214,107' : '255,120,40');
    for (let k = 0; k < 12; k++){
        let a = k / 12 * Math.PI * 2;
        ctx.fillStyle = `rgba(${col},${1 - p})`;
        ctx.beginPath(); ctx.arc(x + Math.cos(a) * 40 * p, y + Math.sin(a) * 40 * p, 4 * (1 - p) + 1, 0, Math.PI * 2); ctx.fill();
    }
}

function drawUnit(ctx, type, x, y, dead, t){
    ctx.save();
    ctx.translate(x, y);
    if (dead){ ctx.rotate(Math.PI / 2.4); }
    switch (type){
        case 'champion':
            ctx.fillStyle = 'rgba(255,214,107,.35)'; ctx.beginPath(); ctx.arc(0, -14, 11, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(-2, -16); ctx.lineTo(-10, -22 + Math.sin(t / 120) * 2); ctx.lineTo(-4, -10); ctx.fill();
            ctx.beginPath(); ctx.moveTo(2, -16); ctx.lineTo(10, -22 + Math.sin(t / 120) * 2); ctx.lineTo(4, -10); ctx.fill();
            ctx.fillStyle = '#ffd66b'; ctx.fillRect(-3, -16, 6, 12);
            ctx.beginPath(); ctx.arc(0, -19, 3, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(0, -24, 4, 1.4, 0, 0, Math.PI * 2); ctx.stroke();
            ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(4, -12); ctx.lineTo(11, -20); ctx.stroke();
            break;
        case 'construct':
            ctx.fillStyle = '#7a2fa8'; ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(7, -12); ctx.lineTo(0, 0); ctx.lineTo(-7, -12); ctx.closePath(); ctx.fill();
            ctx.strokeStyle = '#e07bff'; ctx.lineWidth = 1; ctx.stroke();
            ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -13, 2.2, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(0.6, -13, 1, 0, Math.PI * 2); ctx.fill();
            break;
        case 'mech':
            ctx.fillStyle = '#8fa3b8'; ctx.fillRect(-7, -20, 14, 10);
            ctx.fillStyle = '#5c6f82'; ctx.fillRect(-6, -10, 3, 10); ctx.fillRect(3, -10, 3, 10);
            ctx.fillStyle = '#ffcf5c'; ctx.fillRect(-3, -18, 6, 3);
            ctx.fillStyle = '#3c4a57'; ctx.fillRect(7, -17, 9, 3);
            break;
        default: // soldier
            ctx.fillStyle = '#3b6fb6'; ctx.fillRect(-3, -15, 6, 10);
            ctx.fillStyle = '#2a4f85'; ctx.fillRect(-3, -5, 2, 5); ctx.fillRect(1, -5, 2, 5);
            ctx.fillStyle = '#f1c27d'; ctx.beginPath(); ctx.arc(0, -18, 3, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#9aa3ad'; ctx.beginPath(); ctx.arc(0, -19, 3.3, Math.PI, 0); ctx.fill();
            ctx.strokeStyle = '#ccc'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(4, -4); ctx.lineTo(9, -24); ctx.stroke();
            ctx.fillStyle = '#7a8899'; ctx.fillRect(-6, -14, 3, 7);
    }
    ctx.restore();
}

export function drawEnemy(ctx, mode, x, y, sc, flash, boss, t, v){
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    let hit = flash ? '#ffffff' : null;
    switch (mode){
        case 'ascent': {
            // each foe looks like its name (Seraph Sentinels, Cherub Swarm, Radiant Knights, Living Halo, Choir of Swords, Gate Keeper, Throne Warden)
            let gold = hit || '#ffd66b', white = hit || '#f4f6ff', skin = hit || '#f6e1c3';
            let wing = function(cx, cy, s2){
                ctx.fillStyle = white;
                [-1, 1].forEach(function(sd){ ctx.beginPath(); ctx.moveTo(cx + sd * 2 * s2, cy); ctx.quadraticCurveTo(cx + sd * 22 * s2, cy - (16 + Math.sin(t / 200) * 4) * s2, cx + sd * 14 * s2, cy + 8 * s2); ctx.fill(); });
            };
            let halo = function(cx, cy, rr){ ctx.strokeStyle = '#ffd66b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(cx, cy, rr, rr * 0.3, 0, 0, Math.PI * 2); ctx.stroke(); };
            if (v === 0){ // Seraph Sentinels: six-winged angel with a spear
                [0, 10, 20].forEach(dy => wing(0, -44 + dy, 0.9));
                ctx.fillStyle = white; ctx.fillRect(-7, -36, 14, 36);
                ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, -42, 6, 0, Math.PI * 2); ctx.fill(); halo(0, -51, 8);
                ctx.strokeStyle = '#c9a030'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-14, -60); ctx.stroke();
                ctx.fillStyle = '#e8eefc'; ctx.beginPath(); ctx.moveTo(-14, -68); ctx.lineTo(-18, -58); ctx.lineTo(-10, -58); ctx.fill();
            }
            else if (v === 1){ // Cherub Swarm: little winged cherubs with bows
                [[-20, -40], [4, -54], [16, -30], [-6, -22], [26, -52]].forEach(function(c, k){
                    let cy = c[1] + Math.sin(t / 180 + k) * 3;
                    wing(c[0], cy, 0.4);
                    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(c[0], cy, 5, 0, Math.PI * 2); ctx.fill();
                    ctx.beginPath(); ctx.arc(c[0], cy - 7, 3.5, 0, Math.PI * 2); ctx.fill();
                    ctx.strokeStyle = '#c9a030'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(c[0] - 6, cy, 5, -Math.PI / 2, Math.PI / 2, true); ctx.stroke();
                });
            }
            else if (v === 2){ // Radiant Knights: golden armour, shield and sword
                [-16, 14].forEach(function(dx, k){
                    ctx.save(); ctx.translate(dx, 0); ctx.scale(k ? 0.8 : 1, k ? 0.8 : 1);
                    ctx.fillStyle = gold; ctx.fillRect(-7, -34, 14, 22); ctx.fillRect(-6, -12, 5, 12); ctx.fillRect(1, -12, 5, 12);
                    ctx.beginPath(); ctx.arc(0, -40, 7, Math.PI, 0); ctx.fill(); ctx.fillRect(-7, -40, 14, 6);
                    ctx.fillStyle = '#5a4010'; ctx.fillRect(-5, -38, 10, 2);
                    ctx.fillStyle = white; ctx.beginPath(); ctx.moveTo(-16, -32); ctx.lineTo(-6, -32); ctx.lineTo(-6, -18); ctx.lineTo(-11, -12); ctx.lineTo(-16, -18); ctx.fill();
                    ctx.fillStyle = '#ffd66b'; ctx.fillRect(-12, -30, 2, 14); ctx.fillRect(-15, -25, 8, 2);
                    ctx.strokeStyle = '#e8eefc'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(8, -20); ctx.lineTo(20, -46); ctx.stroke();
                    ctx.restore();
                });
            }
            else if (v === 3){ // Living Halo: a burning golden ring with an eye
                let cy = -36;
                ctx.strokeStyle = 'rgba(255,214,107,.5)'; ctx.lineWidth = 1.5;
                for (let k = 0; k < 12; k++){ let a = k / 12 * Math.PI * 2 + t / 900; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 26, cy + Math.sin(a) * 26); ctx.lineTo(Math.cos(a) * 36, cy + Math.sin(a) * 36); ctx.stroke(); }
                ctx.strokeStyle = gold; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(0, cy, 20, 0, Math.PI * 2); ctx.stroke();
                ctx.fillStyle = white; ctx.beginPath(); ctx.ellipse(0, cy, 10, 6, 0, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = '#3a8ad8'; ctx.beginPath(); ctx.arc(Math.sin(t / 600) * 3, cy, 4, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(Math.sin(t / 600) * 3, cy, 1.8, 0, Math.PI * 2); ctx.fill();
            }
            else if (v === 4){ // Choir of Swords: flying blades in a singing ring
                for (let k = 0; k < 6; k++){
                    let a = k / 6 * Math.PI * 2 + t / 700, cx = Math.cos(a) * 24, cy = -36 + Math.sin(a) * 18;
                    ctx.save(); ctx.translate(cx, cy); ctx.rotate(a + Math.PI / 2); ctx.scale(1.6, 1.6);
                    ctx.fillStyle = white; ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(2.5, 6); ctx.lineTo(-2.5, 6); ctx.fill();
                    ctx.fillStyle = gold; ctx.fillRect(-6, 6, 12, 2.5); ctx.fillRect(-1.2, 8.5, 2.4, 6);
                    ctx.restore();
                }
                ctx.fillStyle = 'rgba(255,214,107,.8)'; ctx.font = '12px serif'; ctx.fillText('♪', -4, -32 + Math.sin(t / 250) * 4);
            }
            else if (v === 5){ // Gate Keeper: a pearly gate and its keeper with a golden key
                ctx.fillStyle = hit || '#e8e2f0'; ctx.fillRect(-36, -58, 8, 58); ctx.fillRect(28, -58, 8, 58);
                ctx.strokeStyle = hit || '#d8d0e8'; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.arc(0, -54, 32, Math.PI, 0); ctx.stroke();
                for (let k = -24; k <= 24; k += 8){ ctx.beginPath(); ctx.moveTo(k, -50); ctx.lineTo(k, 0); ctx.stroke(); }
                ctx.fillStyle = white; ctx.fillRect(-6, -30, 12, 30);
                ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, -35, 5.5, 0, Math.PI * 2); ctx.fill(); halo(0, -43, 7);
                ctx.strokeStyle = '#ffd66b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(10, -24, 3, 0, Math.PI * 2); ctx.moveTo(10, -21); ctx.lineTo(10, -10); ctx.lineTo(13, -10); ctx.stroke();
            }
            else { // Throne Warden: a crowned angel on a golden throne
                ctx.fillStyle = gold; ctx.fillRect(-22, -62, 44, 8); ctx.fillRect(-22, -62, 6, 62); ctx.fillRect(16, -62, 6, 62); ctx.fillRect(-22, -16, 44, 6);
                wing(0, -40, 1.2);
                ctx.fillStyle = white; ctx.fillRect(-8, -40, 16, 24);
                ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, -46, 7, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = '#ffd66b'; ctx.beginPath(); ctx.moveTo(-7, -52); ctx.lineTo(-7, -60); ctx.lineTo(-3, -55); ctx.lineTo(0, -62); ctx.lineTo(3, -55); ctx.lineTo(7, -60); ctx.lineTo(7, -52); ctx.fill();
                ctx.strokeStyle = '#ffd66b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(14, -10); ctx.lineTo(14, -50); ctx.stroke();
                ctx.beginPath(); ctx.arc(14, -53, 3, 0, Math.PI * 2); ctx.stroke();
            }
            break;
        }
        case 'conquest': {
            // each fortress looks like its name (Watchtower, Marble Keep, Golden Bastion, Sky Castle, Cloud Fort, Radiant Stronghold, Citadel of the Host)
            let flag = function(fx, fy){ ctx.strokeStyle = '#333'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 18); ctx.stroke(); ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.moveTo(fx, fy - 18); ctx.lineTo(fx + 14 + Math.sin(t / 150) * 2, fy - 14); ctx.lineTo(fx, fy - 10); ctx.fill(); };
            let crenel = function(x0, w0, y0, c){ ctx.fillStyle = c; for (let k = 0; k * 8 < w0; k++){ ctx.fillRect(x0 + k * 8, y0 - 5, 5, 5); } };
            let door = function(dy){ ctx.fillStyle = '#3a2a1a'; ctx.beginPath(); ctx.moveTo(-7, dy); ctx.lineTo(-7, dy - 13); ctx.arc(0, dy - 13, 7, Math.PI, 0); ctx.lineTo(7, dy); ctx.fill(); };
            let cloud = function(cy, wd){ ctx.fillStyle = hit || '#ffffff'; for (let k = 0; k < 5; k++){ ctx.beginPath(); ctx.arc(-wd / 2 + k * wd / 4, cy + (k % 2) * 3, 10, 0, Math.PI * 2); ctx.fill(); } };
            if (v === 0){ // Watchtower: one tall, thin tower
                ctx.fillStyle = hit || '#8a8f99'; ctx.fillRect(-10, -70, 20, 70);
                crenel(-13, 26, -70, hit || '#6c727c'); ctx.fillRect(-13, -72, 26, 4);
                ctx.fillStyle = '#ffd66b'; ctx.fillRect(-3, -60, 6, 8); ctx.fillRect(-3, -40, 6, 8);
                flag(0, -75); door(0);
            }
            else if (v === 1){ // Marble Keep: a white square keep
                ctx.fillStyle = hit || '#eeeae2'; ctx.fillRect(-28, -48, 56, 48);
                crenel(-28, 56, -48, hit || '#d6d0c4');
                ctx.strokeStyle = 'rgba(120,120,140,.35)'; ctx.lineWidth = 1;
                for (let k = 0; k < 4; k++){ ctx.beginPath(); ctx.moveTo(-28, -10 - k * 10); ctx.lineTo(28, -10 - k * 10); ctx.stroke(); }
                flag(0, -53); door(0);
            }
            else if (v === 2){ // Golden Bastion: thick golden walls with angled bastions
                ctx.fillStyle = hit || '#d4af37'; ctx.fillRect(-30, -34, 60, 34);
                ctx.beginPath(); ctx.moveTo(-46, 0); ctx.lineTo(-30, -40); ctx.lineTo(-24, 0); ctx.fill();
                ctx.beginPath(); ctx.moveTo(46, 0); ctx.lineTo(30, -40); ctx.lineTo(24, 0); ctx.fill();
                crenel(-30, 60, -34, hit || '#b08d20');
                ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(-26, -30, 4, 26);
                flag(0, -39); door(0);
            }
            else if (v === 3){ // Sky Castle: a pointed-roof castle floating on a cloud
                let fy = -18 + Math.sin(t / 500) * 3;
                ctx.fillStyle = hit || '#b8c4d8'; ctx.fillRect(-22, fy - 34, 44, 34); ctx.fillRect(-30, fy - 46, 12, 46); ctx.fillRect(18, fy - 46, 12, 46);
                ctx.fillStyle = hit || '#3a5a9a';
                [[-24, fy - 46], [24, fy - 46], [0, fy - 34]].forEach(r2 => { ctx.beginPath(); ctx.moveTo(r2[0] - 8, r2[1]); ctx.lineTo(r2[0], r2[1] - 16); ctx.lineTo(r2[0] + 8, r2[1]); ctx.fill(); });
                door(fy); cloud(fy + 4, 60);
            }
            else if (v === 4){ // Cloud Fort: a low fort made of cloud
                cloud(-6, 70);
                ctx.fillStyle = hit || '#f2f6ff';
                [-24, 0, 24].forEach(cx => { ctx.beginPath(); ctx.arc(cx, -26, 14, 0, Math.PI * 2); ctx.fill(); });
                ctx.fillRect(-36, -26, 72, 20);
                ctx.fillStyle = hit || '#cfd9ee'; ctx.fillRect(-36, -8, 72, 4);
                flag(0, -40); door(-4);
            }
            else if (v === 5){ // Radiant Stronghold: a shining castle with light pouring off it
                ctx.fillStyle = 'rgba(255,240,180,.35)';
                for (let k = 0; k < 8; k++){ let a = -Math.PI + k / 7 * Math.PI; ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(Math.cos(a - 0.08) * 70, -30 + Math.sin(a - 0.08) * 70); ctx.lineTo(Math.cos(a + 0.08) * 70, -30 + Math.sin(a + 0.08) * 70); ctx.fill(); }
                ctx.fillStyle = hit || '#fff6d5'; ctx.fillRect(-30, -36, 60, 36); ctx.fillRect(-36, -50, 12, 50); ctx.fillRect(24, -50, 12, 50);
                crenel(-30, 60, -36, hit || '#ffd66b'); crenel(-36, 12, -50, hit || '#ffd66b'); crenel(24, 12, -50, hit || '#ffd66b');
                ctx.fillStyle = '#ffd66b'; ctx.beginPath(); ctx.arc(0, -24, 5, 0, Math.PI * 2); ctx.fill();
                flag(30, -55); door(0);
            }
            else { // Citadel of the Host: a great walled citadel with many towers
                ctx.fillStyle = hit || '#8a8f99'; ctx.fillRect(-44, -30, 88, 30);
                ctx.fillStyle = hit || '#a0a6b0'; ctx.fillRect(-20, -62, 40, 62);
                ctx.fillStyle = hit || '#6c727c';
                [-50, -26, 18, 42].forEach(tx => ctx.fillRect(tx, -46, 10, 46));
                crenel(-44, 88, -30, hit || '#6c727c'); crenel(-20, 40, -62, hit || '#6c727c');
                ctx.fillStyle = '#ffd66b'; [-12, 4].forEach(wx => ctx.fillRect(wx, -52, 6, 8));
                flag(0, -67); flag(-45, -51); flag(47, -51); door(0);
            }
            break;
        }
        default: // tower demons and spire guardians
            ctx.fillStyle = hit || (mode === 'spire' ? '#5b1f6e' : '#8b1a1a');
            ctx.beginPath(); ctx.ellipse(0, -24, 14, 22, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillRect(-14, -6, 6, 6); ctx.fillRect(8, -6, 6, 6);
            ctx.strokeStyle = hit || '#ffb347'; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.moveTo(-8, -40); ctx.lineTo(-14, -54); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(8, -40); ctx.lineTo(14, -54); ctx.stroke();
            ctx.fillStyle = '#ffcf5c'; ctx.beginPath(); ctx.arc(-5, -30, 2.5, 0, Math.PI * 2); ctx.arc(5, -30, 2.5, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#2a0303'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(14, -24); ctx.lineTo(26, -40); ctx.stroke();
            if (boss){
                ctx.fillStyle = '#ffcf5c';
                ctx.beginPath(); ctx.moveTo(-10, -46); ctx.lineTo(-10, -56); ctx.lineTo(-5, -50); ctx.lineTo(0, -58); ctx.lineTo(5, -50); ctx.lineTo(10, -56); ctx.lineTo(10, -46); ctx.fill();
                ctx.fillStyle = `rgba(255,${120 + Math.round(60 * Math.sin(t / 120))},40,.5)`;
                for (let k = 0; k < 5; k++){ ctx.beginPath(); ctx.arc(-16 + k * 8, -2 - Math.abs(Math.sin(t / 150 + k)) * 8, 3, 0, Math.PI * 2); ctx.fill(); }
            }
    }
    ctx.restore();
}
