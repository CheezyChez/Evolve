// Expansion battle modes: send any number of free soldiers to fight. Soldiers die in battle.
// tower: Tower of Hell, 100 floors with a guardian every 25 floors and the Tower Lord on floor 100.
// ascent (Edenic Realm) and void (Oblivion): endless, like the Spire, every level is harder.
import { global } from './vars.js';
import { loc } from './locale.js';
import { vBind, messageQueue } from './functions.js';
import { armyRating, soldierDeath, garrisonSize } from './civics.js';
import { exHooks } from './expansion2.js';

export const exModes = {
    tower:  { store: 'portal', max: 100, hpBase: 900, growth: 1.075, lethal: 0.4, bonus: { army: 0.5, storage: 0.25 },
              unlock(){ return global.tech['hell_tower'] >= 1; }, foes: 6 },
    ascent: { store: 'eden', max: 0, hpBase: 25000, growth: 1.055, lethal: 0.3, bonus: { food: 1, growth: 1 }, record: 'ex_best_ascent',
              unlock(){ return global.tech['bloom'] >= 1; }, foes: 6 },
    void:   { store: 'eden', max: 0, hpBase: 50000, growth: 1.055, lethal: 0.35, bonus: { storage: 1, tax: 1 }, record: 'ex_best_void',
              unlock(){ return global.tech['descent'] >= 1; }, foes: 6 }
};

export function exModeState(m){
    let store = global[exModes[m].store];
    if (!store){ return { level: 0, hp: 0, send: 10, auto: false, log: '' }; }
    if (!store[`ex_mode_${m}`] || typeof store[`ex_mode_${m}`] !== 'object'){
        store[`ex_mode_${m}`] = { level: 0, hp: 0, send: 10, auto: false, log: '' };
    }
    return store[`ex_mode_${m}`];
}

export function exModeLevel(m){
    let store = global[exModes[m].store];
    return store && store[`ex_mode_${m}`] ? store[`ex_mode_${m}`].level || 0 : 0;
}

function isBoss(m, lvl){ return m === 'tower' && lvl === 100; }
function isGuardian(m, lvl){ return lvl % 25 === 0; }

// Health of the enemy on a level (1 = first)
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
    return loc(`ex_battle_${m}_foe${lvl % exModes[m].foes}`);
}

export function exFreeSoldiers(){
    if (!global.civic || !global.civic.garrison){ return 0; }
    return Math.max(0, Math.floor(garrisonSize() - (global.civic.garrison.wounded || 0)));
}

// One battle: n soldiers attack. Damage carries over from level to level until it runs out.
export function exBattle(m, n){
    let d = exModes[m];
    let s = exModeState(m);
    n = Math.floor(Math.min(Number(n) || 0, exFreeSoldiers()));
    if (n <= 0 || !d.unlock()){ return false; }
    if (d.max && s.level >= d.max){ return false; }

    let power = armyRating(n, 'army', 0);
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

    // Losses: the tougher the fight compared to your strength, the more soldiers die (at least one)
    let ratio = Math.min(1, Math.max(0.05, firstHp / Math.max(power, 1)));
    let dead = Math.round(n * d.lethal * ratio * (0.75 + Math.random() * 0.5));
    dead = Math.max(1, Math.min(n, dead));
    soldierDeath(dead);
    global.stats['ex_battle_dead'] = (global.stats['ex_battle_dead'] || 0) + dead;

    s.log = loc('ex_battle_log',[n.toLocaleString(), Math.round(power).toLocaleString(), cleared, dead.toLocaleString()]);
    if (d.record){
        global.stats[d.record] = Math.max(global.stats[d.record] || 0, s.level);
    }
    return true;
}

function levelCleared(m, lvl){
    if (m === 'tower'){
        if (lvl % 25 === 0 && lvl < 100){
            messageQueue(loc('ex_tower_boss_result',[lvl]),'warning',false,['progress','hell']);
        }
        if (lvl === 100){
            global.tech['hell_tower'] = 2;
            global.stats['ex_tower'] = (global.stats['ex_tower'] || 0) + 1;
            if (battleHooks.unlockAchieve){ battleHooks.unlockAchieve('tower_conqueror'); }
            messageQueue(loc('ex_tower_complete'),'special',false,['progress','hell']);
            if (battleHooks.renderFortress){ battleHooks.renderFortress(); }
        }
    }
    else if (lvl % 25 === 0){
        messageQueue(loc(`ex_battle_${m}_milestone`,[lvl]),'success',false,['progress']);
    }
}

// Set by portal.js (it can't be imported here without changing module start-up order)
export const battleHooks = {};

// Auto-send: once per long game loop, like the Spire's mechs keep climbing on their own
export function exBattleTick(){
    Object.keys(exModes).forEach(function(m){
        let store = global[exModes[m].store];
        if (!store || !store[`ex_mode_${m}`]){ return; }
        let s = store[`ex_mode_${m}`];
        if (s.auto && exModes[m].unlock() && exFreeSoldiers() >= Math.max(1, s.send)){
            exBattle(m, s.send);
        }
    });
}

exHooks.modeBonus = function(kind){ return exModeBonus(kind); };

// Bonus from all modes for one kind (food, storage, army, tax, growth)
export function exModeBonus(kind){
    let total = 0;
    Object.keys(exModes).forEach(function(m){
        let b = exModes[m].bonus[kind];
        if (b){ total += exModeLevel(m) * b; }
    });
    return total;
}

const bossArt = `<svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true" style="vertical-align:middle;margin-right:.5rem"><rect width="64" height="64" rx="10" fill="#2a0303"/><path d="M14 18 L20 6 L24 18 M50 18 L44 6 L40 18" stroke="#ffb347" stroke-width="3" fill="none"/><ellipse cx="32" cy="34" rx="18" ry="20" fill="#7a0d0d"/><path d="M22 30 l7 3 M42 30 l-7 3" stroke="#ffcf5c" stroke-width="3"/><circle cx="26" cy="34" r="2.5" fill="#ffcf5c"/><circle cx="38" cy="34" r="2.5" fill="#ffcf5c"/><path d="M24 46 q8 6 16 0" stroke="#ffcf5c" stroke-width="2" fill="none"/><path d="M26 46 l2 4 2-4 2 4 2-4 2 4 2-4" stroke="#fff" stroke-width="1" fill="none"/></svg>`;

// UI: a panel inside the region header. Returns the placeholder and binds it right after it is drawn.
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
    el.html(`
        <div v-if="!done()">
            <div style="display:flex;align-items:center;flex-wrap:wrap">
                <span v-if="boss()" v-html="art"></span>
                <span><span class="has-text-warning">{{ levelLabel() }}</span> - <span :class="boss() ? 'has-text-danger' : 'has-text-caution'">{{ enemy() }}</span></span>
            </div>
            <progress class="progress is-danger is-small" style="margin:.3rem 0" :value="hpLeft()" :max="hpMax()"></progress>
            <div class="has-text-advanced">${loc('ex_battle_hp')} {{ fmt(hpLeft()) }} / {{ fmt(hpMax()) }}</div>
        </div>
        <div v-else class="has-text-success">${loc('ex_battle_tower_done')}</div>
        <div v-if="!done()" style="display:flex;gap:.4rem;align-items:center;flex-wrap:wrap;margin-top:.3rem">
            <span>${loc('ex_battle_free')} {{ fmt(free()) }}</span>
            <input class="input is-small" type="number" min="1" style="width:7rem" v-model.number="s.send">
            <button class="button is-small" :disabled="free() < 1" @click="send(s.send)">${loc('ex_battle_send')}</button>
            <button class="button is-small" :disabled="free() < 1" @click="send(free())">${loc('ex_battle_send_all')}</button>
            <label class="checkbox" style="margin-left:.3rem"><input type="checkbox" v-model="s.auto"> ${loc('ex_battle_auto')}</label>
        </div>
        <div class="has-text-advanced" style="margin-top:.3rem">{{ s.log }}</div>
        <div class="has-text-success">{{ bonus() }}</div>
        <div v-if="record()" class="has-text-advanced">{{ record() }}</div>
    `);
    vBind({
        el: `#exMode-${m}`,
        data: { s: s, g: global.civic.garrison, art: bossArt },
        methods: {
            fmt(v){ return Math.round(v).toLocaleString(); },
            done(){ return d.max && s.level >= d.max; },
            boss(){ return isBoss(m, s.level + 1); },
            levelLabel(){ return d.max ? loc('ex_battle_floor',[s.level + 1, d.max]) : loc('ex_battle_level',[s.level + 1]); },
            enemy(){ return exEnemyName(m, s.level + 1); },
            hpMax(){ return exEnemyHP(m, s.level + 1); },
            hpLeft(){ return s.hp && s.hp <= exEnemyHP(m, s.level + 1) ? s.hp : exEnemyHP(m, s.level + 1); },
            free(){ return this.g.workers >= 0 ? exFreeSoldiers() : 0; },
            send(n){ exBattle(m, n); },
            bonus(){
                return loc('ex_battle_bonus') + ' ' + Object.keys(d.bonus).map(function(k){
                    return loc(`ex_bonus_${k}`,[+(s.level * d.bonus[k]).toFixed(2)]);
                }).join(' ');
            },
            record(){ return d.record ? loc('ex_battle_record',[(global.stats[d.record] || 0).toLocaleString()]) : ''; }
        }
    });
}
