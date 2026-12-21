// Expansion 3.0: top-down real-time battle arena.
// Used by the Tower of Hell, the Abyss (Oblivion), the Eclipse Temple and Pyramid, the Christmas boss fight,
// snowball fights and the Spire view.
// The fight is simulated in the game loop (exArenaTick, 4 times a second like every other game system), so it keeps
// going in the background. Drawing only happens while the arena is on screen, and drawing never makes up for lost
// time, so coming back to the tab doesn't play the fight in fast forward.
// Only imports vars.js and locale.js.
import { global } from './vars.js';
import { loc } from './locale.js';

export const W = 160, H = 90;          // arena size in arena units
const MAX_FIGURES = 48;                 // most unit figures simulated per side (bigger armies become squads)
const arenas = {};                      // id -> arena

// ------------------------------------------------------------------ settings shared with ex3 (lite mode)
export const arenaOpts = { lite: false, fpsCap: 30 };

function rnd(a, b){ return a + Math.random() * (b - a); }
function dist2(a, b){ let dx = a.x - b.x, dy = a.y - b.y; return dx * dx + dy * dy; }
function bigNum(v){
    v = Math.max(0, Math.round(v));
    if (v < 1e6){ return v.toLocaleString(); }
    let u = ['M','B','T','Qa','Qi','Sx'], i = -1, x = v / 1000;
    while (x >= 1000 && i < u.length - 1){ x /= 1000; i++; }
    return `${x.toFixed(2)}${u[i]}`;
}
function clamp(v, lo, hi){ return v < lo ? lo : (v > hi ? hi : v); }

// ------------------------------------------------------------------ arena lifecycle
// cfg: { theme, terrain: [{t:'lava'|'rock'|'pillar'|'water'|'snow'|'pit', x,y,r}], bases: [{x,y,r}],
//        onEnd(result), onUnitLost(side, n), hazards: {...} }
export function arenaCreate(id, cfg){
    let a = {
        id: id, theme: cfg.theme || 'tower', terrain: cfg.terrain || [], bases: cfg.bases || null,
        units: [], shots: [], fx: [], t: 0, state: 'fight', pause: 0, cfg: cfg, nextId: 1,
        title: cfg.title || '', sub: '', banner: '', bannerT: 0, timer: cfg.timer || 0, indestructible: !!cfg.indestructible,
        lost: { ally: 0, enemy: 0 }, lastStep: performance.now()
    };
    arenas[id] = a;
    return a;
}
export function arenaGet(id){ return arenas[id] || null; }
export function arenaRemove(id){ delete arenas[id]; }

// Soldiers / golems / mechs. opts: { n (real units), power (damage per real unit per shot), hp (per real unit),
// rate (shots/s), range, speed, kind, color, gun }
export function arenaAddAllies(a, opts){
    return addSide(a, 'ally', opts);
}
export function arenaAddEnemies(a, opts){
    return addSide(a, 'enemy', opts);
}
function addSide(a, side, o){
    let n = Math.max(0, Math.floor(o.n || 0));
    if (n <= 0){ return []; }
    let have = a.units.filter(u => u.side === side && u.alive).length;
    // Reinforcements with identical combat stats share a squad once the visual limit is reached.
    // Keep wounded or differently equipped units separate so their combat behavior is preserved.
    if (side === 'ally' && !o.boss && have >= MAX_FIGURES){
        let squad = a.units.filter(u => u.alive && u.side === side && !u.boss && !u.wounded
            && u.kind === (o.kind || 'soldier') && u.unitHp === o.hp && u.power === o.power
            && u.rate === (o.rate || 1) && u.range === (o.range || 30) && u.speed === (o.speed || 12)
            && u.ai === (o.ai || 'kite') && u.immortal === !!o.immortal && u.snow === !!o.snow
            && u.r === (o.r || 2.2) && u.color === (o.color || null)
            && u.armor === (o.armor || 0) && u.look === (o.look || null) && u.label === (o.label || '')
            && u.stunAfter === (o.stunAfter || 0) && u.summonGap === (o.summonGap || 0)
            && JSON.stringify(u.special) === JSON.stringify(o.special || null)
            && JSON.stringify(u.weapons) === JSON.stringify(o.weapons || null))
            .sort((x,y) => aliveCount(x) - aliveCount(y))[0];
        if (squad){
            squad.count += n;
            squad.hp += o.hp * n;
            squad.max += o.hp * n;
            return [squad];
        }
    }
    let slots = Math.max(1, MAX_FIGURES - have);
    let figures = Math.min(n, slots);
    let base = Math.floor(n / figures), extra = n % figures;
    let made = [];
    for (let i = 0; i < figures; i++){
        let count = base + (i < extra ? 1 : 0);
        if (count <= 0){ continue; }
        let spawn = o.spawn || (side === 'ally' ? 'left' : 'right');
        let x = spawn === 'left' ? rnd(4, 18) : (spawn === 'right' ? rnd(W - 24, W - 6) : (spawn === 'center' ? rnd(W / 2 - 12, W / 2 + 12) : rnd(10, W - 10)));
        let y = rnd(8, H - 8);
        if (o.at){ x = o.at.x + rnd(-6, 6); y = o.at.y + rnd(-6, 6); }
        let u = {
            id: a.nextId++, side: side, kind: o.kind || (side === 'ally' ? 'soldier' : 'imp'),
            x: x, y: y, px: x, py: y, vx: 0, vy: 0, face: side === 'ally' ? 0 : Math.PI,
            count: count, unitHp: o.hp, hp: o.hp * count, max: o.hp * count,
            power: o.power, rate: o.rate || 1, range: o.range || 30, speed: o.speed || 12,
            cd: Math.random() / (o.rate || 1), r: o.r || (o.boss ? 7 : (side === 'ally' ? 2.2 : 3)),
            boss: !!o.boss, ai: o.ai || (side === 'ally' ? 'kite' : 'melee'), color: o.color || null,
            strafe: Math.random() < 0.5 ? 1 : -1, strafeT: rnd(1, 3), alive: true, wounded: false, hitT: 0,
            special: o.special || null, specialCd: rnd(3, 6), dash: 0, label: o.label || '', armor: o.armor || 0,
            snow: !!o.snow, look: o.look || null, immortal: !!o.immortal, summonGap: o.summonGap || 0, weapons: o.weapons || null, shotN: 0, stunAfter: o.stunAfter || 0, hits: 0, stun: 0, atkT: 0
        };
        a.units.push(u);
        made.push(u);
    }
    return made;
}

export function arenaAlive(a, side){
    let n = 0;
    a.units.forEach(function(u){ if (u.alive && u.side === side){ n += aliveCount(u); } });
    return n;
}
export function arenaHp(a, side){
    let hp = 0, max = 0;
    a.units.forEach(function(u){ if (u.side === side){ max += u.max; if (u.alive){ hp += u.hp; } } });
    return { hp: hp, max: max };
}
function aliveCount(u){
    if (!u.alive){ return 0; }
    return Math.max(1, Math.ceil(u.hp / u.unitHp - 1e-9));
}
export function arenaWounded(a){
    let n = 0;
    a.units.forEach(function(u){ if (u.alive && u.side === 'ally' && u.wounded){ n += aliveCount(u); } });
    return n;
}
export function arenaClearSide(a, side){
    a.units = a.units.filter(u => u.side !== side);
}
export function arenaBanner(a, text, secs){
    a.banner = text; a.bannerT = secs || 2.5;
}

// ------------------------------------------------------------------ simulation
export function exArenaTick(dt){
    if (!Number.isFinite(dt) || dt <= 0){ return; }
    let now = performance.now();
    Object.keys(arenas).forEach(function(id){
        let a = arenas[id];
        // a few sub-steps keep fast units and Time Speed accurate
        let elapsed = a.cfg.realTime ? 0.25 : dt;
        let steps = Math.max(1, Math.ceil(elapsed / 0.05));
        a.units.forEach(function(u){ u.px = u.x; u.py = u.y; });
        for (let i = 0; i < steps; i++){ if (arenas[id] !== a){ break; }
            step(a, elapsed / steps); }
        a.lastStep = now;
        a.stepDt = 250;
    });
}

function nearest(a, u, side){
    let best = null, bd = Infinity;
    for (let i = 0; i < a.units.length; i++){
        let v = a.units[i];
        if (!v.alive || v.side !== side){ continue; }
        let d = dist2(u, v);
        if (d < bd){ bd = d; best = v; }
    }
    return best ? { u: best, d: Math.sqrt(bd) } : null;
}

function hazardAt(a, x, y){
    for (let i = 0; i < a.terrain.length; i++){
        let t = a.terrain[i];
        if ((t.t === 'lava' || t.t === 'acid' || t.t === 'void') && (x - t.x) ** 2 + (y - t.y) ** 2 < t.r * t.r){ return t; }
    }
    return null;
}
function blocked(a, x, y, r){
    for (let i = 0; i < a.terrain.length; i++){
        let t = a.terrain[i];
        if ((t.t === 'rock' || t.t === 'pillar' || t.t === 'wall' || t.t === 'tree') && (x - t.x) ** 2 + (y - t.y) ** 2 < (t.r + r) ** 2){ return t; }
    }
    return null;
}

function damage(a, target, amount, from){
    if (!target.alive){ return; }
    if (target.armor){ amount *= (1 - target.armor); }
    if (target.immortal || (a.indestructible && target.side === 'ally')){
        target.hitT = 0.15;
        // golems can't be broken, but enough hits knock them out for a moment
        if (target.stunAfter && target.stun <= 0){
            target.hits++;
            if (target.hits >= target.stunAfter){
                target.hits = 0;
                target.stun = 2.5;
                a.fx.push({ t: 'stun', x: target.x, y: target.y, age: 0 });
            }
        }
        return;
    }
    let before = aliveCount(target);
    target.hp -= amount;
    target.hitT = 0.15;
    if (target.side === 'ally' && !target.wounded && target.hp < target.max * 0.5){
        target.wounded = true;
    }
    if (target.hp <= 0){
        target.hp = 0;
        target.alive = false;
        a.fx.push({ t: 'die', x: target.x, y: target.y, age: 0, side: target.side, boss: target.boss, snow: target.snow });
    }
    let lostNow = before - aliveCount(target);
    if (lostNow > 0){
        a.lost[target.side] += lostNow;
        if (a.cfg.onUnitLost){ a.cfg.onUnitLost(target.side, lostNow, target); }
    }
}

function fire(a, u, target, opts){
    opts = opts || {};
    let speed = opts.speed || (u.side === 'ally' ? 90 : 45);
    let tx = target.x, ty = target.y;
    if (u.side === 'enemy' && !opts.homing){
        // enemies aim where you are, so moving soldiers dodge some shots
        tx += rnd(-2, 2); ty += rnd(-2, 2);
    }
    let dx = tx - u.x, dy = ty - u.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    a.shots.push({
        x: u.x, y: u.y, vx: dx / d * speed, vy: dy / d * speed, life: Math.min(3, (d + 10) / speed),
        side: u.side, dmg: opts.dmg !== undefined ? opts.dmg : u.power * aliveCount(u) * (u.wounded ? 0.75 : 1),
        target: opts.straight ? null : (opts.homing || u.side === 'ally' ? target : null), r: opts.r || (u.boss ? 1.6 : 0.8),
        color: opts.color || null, aoe: opts.aoe || 0, snow: u.snow, w: opts.w || null, age: 0
    });
    u.face = Math.atan2(dy, dx);
}

// Spire mechs: every weapon has its own shot (mechs with two weapons take turns)
const weaponAlias = { fire: 'flame', magma: 'flame', shock: 'tesla', venom: 'acid', ice: 'cold', iron: 'kinetic', stone: 'rock', flesh: 'acid' };
function fireWeapon(a, u, target){
    let w = u.weapons[u.shotN++ % u.weapons.length];
    w = weaponAlias[w] || w;
    let dmg = u.power * aliveCount(u);
    let dx = target.x - u.x, dy = target.y - u.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    let ang = Math.atan2(dy, dx);
    let aim = function(off, dist){ return { x: u.x + Math.cos(ang + off) * dist, y: u.y + Math.sin(ang + off) * dist }; };
    switch (w){
        case 'laser': fire(a, u, target, { speed: 170, w: 'laser', dmg: dmg }); break;
        case 'kinetic': fire(a, u, target, { speed: 110, w: 'kinetic', dmg: dmg, r: 0.5 }); break;
        case 'shotgun':
            for (let k = -2; k <= 2; k++){ fire(a, u, aim(k * 0.12, d), { speed: 85, w: 'pellet', dmg: dmg / 5, r: 0.4, straight: true }); }
            break;
        case 'missile': fire(a, u, target, { speed: 38, w: 'missile', dmg: dmg, aoe: 5, r: 0.8 }); break;
        case 'flame':
            for (let k = 0; k < 3; k++){ fire(a, u, aim(rnd(-0.25, 0.25), d), { speed: rnd(30, 40), w: 'flame', dmg: dmg / 3, r: 0.9, straight: true }); }
            break;
        case 'plasma': fire(a, u, target, { speed: 55, w: 'plasma', dmg: dmg, r: 1.3 }); break;
        case 'sonic': fire(a, u, target, { speed: 60, w: 'sonic', dmg: dmg, r: 1.6, straight: true }); break;
        case 'tesla':
            // lightning hits right away
            damage(a, target, dmg, u);
            a.fx.push({ t: 'zap', x: u.x, y: u.y, x2: target.x, y2: target.y, age: 0, seed: Math.random() * 100 });
            u.face = ang;
            break;
        case 'cold': fire(a, u, target, { speed: 75, w: 'cold', dmg: dmg, r: 0.7 }); break;
        case 'acid': fire(a, u, target, { speed: 45, w: 'acid', dmg: dmg, r: 1 }); break;
        case 'rock': fire(a, u, target, { speed: 50, w: 'rock', dmg: dmg, r: 1.1 }); break;
        default: fire(a, u, target, { w: 'laser', speed: 170, dmg: dmg });
    }
}

function step(a, dt){
    a.t += dt;
    if (a.bannerT > 0){ a.bannerT -= dt; }
    if (a.pause > 0){ a.pause -= dt; }
    if (a.timer > 0 && a.state === 'fight'){
        a.timer -= dt;
        if (a.timer <= 0){ a.timer = 0; a.state = 'timeout'; if (a.cfg.onEnd){ a.cfg.onEnd('timeout', a); } }
    }
    // units
    for (let i = 0; i < a.units.length; i++){
        let u = a.units[i];
        if (!u.alive){ continue; }
        if (u.hitT > 0){ u.hitT -= dt; }
        if (u.atkT > 0){ u.atkT -= dt; }
        if (u.stun > 0){
            // stunned: can't move or attack until it wears off
            u.stun -= dt;
            continue;
        }
        let foeSide = u.side === 'ally' ? 'enemy' : 'ally';
        let n = a.state === 'fight' ? nearest(a, u, foeSide) : null;
        let spd = u.speed * (u.wounded ? 0.55 : 1);
        let rate = u.rate * (u.wounded ? 0.6 : 1);
        let mx = 0, my = 0;
        // bases (snowball fight): allies head for the closest base they don't hold yet
        let goal = null;
        if (a.bases && u.side === 'ally'){
            let bestB = null, bd = Infinity;
            a.bases.forEach(function(b){ if (b.owner !== 'ally'){ let d = (b.x - u.x) ** 2 + (b.y - u.y) ** 2; if (d < bd){ bd = d; bestB = b; } } });
            goal = bestB;
        }
        if (a.bases && u.side === 'enemy' && u.home){ goal = u.home; }
        if (n){
            let t = n.u, d = n.d;
            let dx = (t.x - u.x) / (d || 1), dy = (t.y - u.y) / (d || 1);
            if (u.ai === 'kite' || u.ai === 'ranged'){
                // keep at shooting distance and run sideways while shooting
                let want = u.range * (u.ai === 'kite' ? 0.7 : 0.8);
                if (d > u.range * 0.95){ mx += dx; my += dy; }
                else if (d < want * 0.6){ mx -= dx; my -= dy; }
                u.strafeT -= dt;
                if (u.strafeT <= 0){ u.strafe = -u.strafe; u.strafeT = rnd(0.8, 2.6); }
                mx += -dy * u.strafe * 0.8; my += dx * u.strafe * 0.8;
                if (goal && u.side === 'ally'){
                    let gx = goal.x - u.x, gy = goal.y - u.y, gd = Math.sqrt(gx * gx + gy * gy) || 1;
                    mx += gx / gd * 0.9; my += gy / gd * 0.9;
                }
                if (goal && u.side === 'enemy'){
                    let gx = goal.x - u.x, gy = goal.y - u.y, gd = Math.sqrt(gx * gx + gy * gy) || 1;
                    if (gd > goal.r * 0.8){ mx += gx / gd * 0.7; my += gy / gd * 0.7; }
                }
                u.cd -= dt;
                if (u.cd <= 0 && d <= u.range){
                    if (u.weapons){ fireWeapon(a, u, t); } else { fire(a, u, t); }
                    u.cd = 1 / rate * rnd(0.85, 1.15);
                }
            }
            else {
                // melee: run at the closest foe and hit it
                if (u.dash > 0){
                    u.dash -= dt;
                    spd *= 3.2;
                }
                if (d > u.r + t.r + 0.5){ mx += dx; my += dy; }
                u.cd -= dt;
                if (u.cd <= 0 && d <= u.r + t.r + 1.5){
                    damage(a, t, u.power * aliveCount(u), u);
                    a.fx.push({ t: 'slash', x: t.x, y: t.y, age: 0, ang: Math.atan2(dy, dx) });
                    u.atkT = 0.25;
                    u.cd = 1 / rate;
                }
                u.face = Math.atan2(dy, dx);
            }
            // boss / elite specials
            if (u.special){
                u.specialCd -= dt;
                if (u.specialCd <= 0){
                    special(a, u, t);
                    u.specialCd = u.boss ? rnd(3, 5) : rnd(5, 8);
                }
            }
        }
        else if (goal){
            let gx = goal.x - u.x, gy = goal.y - u.y, gd = Math.sqrt(gx * gx + gy * gy) || 1;
            if (gd > goal.r * 0.5){ mx += gx / gd; my += gy / gd; }
        }
        else if (u.side === 'ally'){
            // nothing to fight: regroup on the left
            let hx = 22 + (u.id % 5) * 3, hy = 12 + (u.id * 7) % (H - 24);
            let gx = hx - u.x, gy = hy - u.y, gd = Math.sqrt(gx * gx + gy * gy);
            if (gd > 2){ mx += gx / gd * 0.6; my += gy / gd * 0.6; }
        }
        // separation (units don't stack on each other)
        for (let j = 0; j < a.units.length; j++){
            let v = a.units[j];
            if (v === u || !v.alive){ continue; }
            let dx = u.x - v.x, dy = u.y - v.y;
            let rr = (u.r + v.r) * 1.15;
            let d2 = dx * dx + dy * dy;
            if (d2 < rr * rr && d2 > 0.0001){
                let d = Math.sqrt(d2);
                let push = (rr - d) / rr;
                mx += dx / d * push * 1.4; my += dy / d * push * 1.4;
            }
        }
        let ml = Math.sqrt(mx * mx + my * my);
        if (ml > 0.001){
            let nx = u.x + mx / ml * spd * dt, ny = u.y + my / ml * spd * dt;
            let blk = blocked(a, nx, ny, u.r);
            if (blk){
                // slide around rocks
                let ox = nx - blk.x, oy = ny - blk.y, od = Math.sqrt(ox * ox + oy * oy) || 1;
                nx = blk.x + ox / od * (blk.r + u.r + 0.1);
                ny = blk.y + oy / od * (blk.r + u.r + 0.1);
            }
            u.x = clamp(nx, u.r, W - u.r);
            u.y = clamp(ny, u.r + 4, H - u.r);
            u.walk = (u.walk || 0) + dt * spd;
        }
        // hazards (lava, acid, void rifts) hurt anything standing in them
        let hz = hazardAt(a, u.x, u.y);
        if (hz && !u.boss){
            damage(a, u, u.max * 0.08 * dt * (hz.power || 1), null);
        }
    }
    // shots
    for (let i = a.shots.length - 1; i >= 0; i--){
        let s = a.shots[i];
        if (s.target && s.target.alive){
            // allied bullets home in a little (they rarely miss), enemy shots fly straight
            let dx = s.target.x - s.x, dy = s.target.y - s.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
            let sp = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
            s.vx = s.vx * 0.7 + dx / d * sp * 0.3; s.vy = s.vy * 0.7 + dy / d * sp * 0.3;
        }
        s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; s.age += dt;
        let hit = null;
        for (let j = 0; j < a.units.length; j++){
            let v = a.units[j];
            if (!v.alive || v.side === s.side){ continue; }
            if ((v.x - s.x) ** 2 + (v.y - s.y) ** 2 < (v.r + s.r) ** 2){ hit = v; break; }
        }
        if (hit || s.life <= 0 || s.x < -5 || s.x > W + 5 || s.y < -5 || s.y > H + 5){
            if (hit){
                if (s.aoe){
                    let sx = s.x, sy = s.y;
                    a.units.forEach(function(v){
                        if (v.alive && v.side !== s.side && (v.x - sx) ** 2 + (v.y - sy) ** 2 < s.aoe * s.aoe){ damage(a, v, s.dmg, null); }
                    });
                    a.fx.push({ t: 'boom', x: sx, y: sy, age: 0, r: s.aoe });
                }
                else {
                    damage(a, hit, s.dmg, null);
                    a.fx.push({ t: s.snow ? 'snowhit' : 'hit', x: s.x, y: s.y, age: 0 });
                }
            }
            a.shots.splice(i, 1);
        }
    }
    if (a.shots.length > 400){ a.shots.splice(0, a.shots.length - 400); }
    // effects age
    for (let i = a.fx.length - 1; i >= 0; i--){
        a.fx[i].age += dt;
        if (a.fx[i].age > (a.fx[i].t === 'die' ? 1.2 : 0.5)){ a.fx.splice(i, 1); }
    }
    if (a.fx.length > 200){ a.fx.splice(0, a.fx.length - 200); }
    // remove long-dead figures
    if (a.units.length > 140){
        a.units = a.units.filter(u => u.alive);
    }
    // bases
    if (a.bases){
        a.bases.forEach(function(b){
            let al = 0, en = 0;
            a.units.forEach(function(u){
                if (u.alive && (u.x - b.x) ** 2 + (u.y - b.y) ** 2 < b.r * b.r){ if (u.side === 'ally'){ al++; } else { en++; } }
            });
            if (al > 0 && en === 0 && b.owner !== 'ally'){
                b.cap = (b.cap || 0) + dt;
                if (b.cap >= 3){ b.owner = 'ally'; b.cap = 0; a.fx.push({ t: 'flag', x: b.x, y: b.y, age: 0 }); }
            }
            else if (en > 0 && al === 0 && b.owner === 'ally'){
                b.cap = (b.cap || 0) + dt;
                if (b.cap >= 4){ b.owner = 'enemy'; b.cap = 0; }
            }
            else if (al === 0 && en === 0){ b.cap = 0; }
        });
    }
    if (a.cfg.onStep){ a.cfg.onStep(a, dt); }
}

// Boss and elite moves: volleys of fireballs, dashes, ground slams, summoning
function special(a, u, t){
    let sp = Array.isArray(u.special) ? u.special[Math.floor(Math.random() * u.special.length)] : u.special;
    switch (sp){
        case 'volley': {
            let shots = u.boss ? 10 : 5;
            for (let k = 0; k < shots; k++){
                let ang = Math.PI * 2 * k / shots + a.t;
                let fake = { x: u.x + Math.cos(ang) * 50, y: u.y + Math.sin(ang) * 50 };
                fire(a, u, fake, { speed: 35, dmg: u.power * 0.6 * aliveCount(u), r: 1.4, color: '#ff6a2b' });
            }
            break;
        }
        case 'dash':
            u.dash = 0.6;
            a.fx.push({ t: 'warn', x: u.x, y: u.y, age: 0 });
            break;
        case 'slam': {
            let r = u.boss ? 18 : 10;
            a.units.forEach(function(v){
                if (v.alive && v.side !== u.side && (v.x - u.x) ** 2 + (v.y - u.y) ** 2 < r * r){ damage(a, v, u.power * 1.5 * aliveCount(u), u); }
            });
            a.fx.push({ t: 'boom', x: u.x, y: u.y, age: 0, r: r });
            break;
        }
        case 'snipe':
            fire(a, u, t, { speed: 80, dmg: u.power * 2.5 * aliveCount(u), r: 1, color: '#e07bff', homing: true });
            break;
        case 'summon':
            // summons have their own, longer wait (summonGap seconds); until then the boss fires a volley instead
            if (a.cfg.onSummon && a.t - (u.lastSummon === undefined ? -1e9 : u.lastSummon) >= (u.summonGap || 12)){
                u.lastSummon = a.t;
                a.cfg.onSummon(a, u);
            }
            else {
                for (let k = 0; k < 8; k++){
                    let ang = Math.PI * 2 * k / 8 + a.t;
                    fire(a, u, { x: u.x + Math.cos(ang) * 30, y: u.y + Math.sin(ang) * 30 }, { speed: 28, homing: false });
                }
            }
            break;
        case 'frost': {
            for (let k = 0; k < 14; k++){
                let fake = { x: rnd(0, W), y: rnd(0, H) };
                fire(a, u, fake, { speed: 30, dmg: u.power * 0.8 * aliveCount(u), r: 1.8, color: '#bfe9ff', aoe: 5 });
            }
            break;
        }
    }
}

// ------------------------------------------------------------------ terrain generator
export function arenaTerrain(theme, seed, opts){
    opts = opts || {};
    let s = seed || 1;
    function sr(){ s = (s * 9301 + 49297) % 233280; return s / 233280; }
    let list = [];
    let kinds = {
        tower: ['rock','lava','pillar'], abyss: ['void','rock','pillar'], eclipse: ['pillar','sand','rock'],
        pyramid: ['wall','pillar','sand'], xmas: ['tree','snow','rock'], snow: ['tree','snow','rock'], spire: ['rock','pillar'], meadow: ['tree','water','rock'], beach: ['water','sand','rock'], harvest: ['tree','rock','pillar']
    }[theme] || ['rock'];
    let n = opts.n || 7;
    for (let i = 0; i < n; i++){
        let t = kinds[Math.floor(sr() * kinds.length)];
        let x = 30 + sr() * (W - 60), y = 10 + sr() * (H - 20);
        let r = t === 'pillar' ? 2.5 + sr() * 1.5 : (t === 'tree' ? 3 + sr() * 2 : 4 + sr() * 6);
        list.push({ t: t, x: x, y: y, r: r });
    }
    (opts.extra || []).forEach(e => list.push(e));
    return list;
}

// ------------------------------------------------------------------ drawing
const themes = {
    tower:   { bg: '#2a0b06', bg2: '#3b1208', grid: 'rgba(255,120,60,.06)', title: '#ffb347' },
    abyss:   { bg: '#13041f', bg2: '#22073a', grid: 'rgba(200,120,255,.07)', title: '#e07bff' },
    eclipse: { bg: '#2b2210', bg2: '#3a2d12', grid: 'rgba(255,220,120,.06)', title: '#ffd66b' },
    pyramid: { bg: '#3a2c14', bg2: '#4a3818', grid: 'rgba(255,230,160,.07)', title: '#ffe7a3' },
    xmas:    { bg: '#e8f2ff', bg2: '#d4e6fb', grid: 'rgba(80,120,180,.08)', title: '#1d3b6a' },
    snow:    { bg: '#eef6ff', bg2: '#dceafa', grid: 'rgba(80,120,180,.08)', title: '#1d3b6a' },
    spire:   { bg: '#1a0a1f', bg2: '#2a0f33', grid: 'rgba(255,150,220,.06)', title: '#ff9adf' },
    hellgate:{ bg: '#300404', bg2: '#4a0808', grid: 'rgba(255,90,30,.09)', title: '#ff7a3a' },
    meadow:  { bg: '#7cc05a', bg2: '#8fd06a', grid: 'rgba(255,255,255,.08)', title: '#1f4a12' },
    beach:   { bg: '#f0d890', bg2: '#e8cc7a', grid: 'rgba(120,90,30,.08)', title: '#6a4a10' },
    harvest: { bg: '#2a1e10', bg2: '#3a2814', grid: 'rgba(255,150,40,.07)', title: '#ffb74d' }
};
const spireGround = {
    sand: '#5a4a2a', swamp: '#24391f', forest: '#1f3a1f', jungle: '#163a20', rocky: '#3c3a38', gravel: '#4a4640',
    muddy: '#3b2c1e', grass: '#2f4f23', brush: '#3a4524', concrete: '#4a4a4f'
};

export function arenaMount(id, container, opts){
    opts = opts || {};
    if (!container){ return; }
    let canvas = document.createElement('canvas');
    canvas.className = 'ex-arena';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', loc('ex_battle_scene'));
    canvas.style.width = '100%';
    canvas.style.aspectRatio = `${W} / ${H}`;
    canvas.style.maxHeight = opts.maxHeight || '340px';
    canvas.style.display = 'block';
    canvas.style.borderRadius = '6px';
    container.appendChild(canvas);
    let summary = document.createElement('div');
    summary.setAttribute('role', 'status');
    container.appendChild(summary);
    let ctx = canvas.getContext('2d');
    let lastDraw = 0;
    function frame(now){
        if (!document.body.contains(canvas)){ return; }
        requestAnimationFrame(frame);
        let cap = arenaOpts.lite ? 8 : arenaOpts.fpsCap;
        if (now - lastDraw < 1000 / cap){ return; }
        lastDraw = now;
        let state = arenas[id];
        let boss = state && state.units.find(u => u.boss);
        let text = state ? state.title + ' ' + state.sub : '';
        if (boss){ text += ` ${boss.label}: ${bigNum(boss.hp)} / ${bigNum(boss.max)} (${(100 * boss.hp / boss.max).toFixed(1)}%)`; }
        if (summary.textContent !== text){ summary.textContent = text; }
        canvas.style.display = !ctx || arenaOpts.lite || global.settings.exAnimations === false ? 'none' : 'block';
        if (!ctx || arenaOpts.lite || global.settings.exAnimations === false || document.hidden || canvas.offsetParent === null){ return; }
        let a = arenas[id];
        let cw = canvas.clientWidth || 600;
        let ch = Math.round(cw * H / W);
        let dpr = arenaOpts.lite ? 1 : Math.min(2, window.devicePixelRatio || 1);
        if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)){
            canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
        }
        let k = cw / W;
        ctx.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
        draw(ctx, a, now, opts);
    }
    requestAnimationFrame(frame);
}

function draw(ctx, a, now, opts){
    let theme = a ? a.theme : (opts.theme || 'tower');
    let th = themes[theme] || themes.tower;
    let bg = th.bg;
    if (theme === 'spire' && a && a.ground){ bg = spireGround[a.ground] || bg; }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    if (!arenaOpts.lite){
        // floor tiles
        ctx.strokeStyle = th.grid; ctx.lineWidth = 0.3;
        for (let x = 0; x <= W; x += 10){ ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
        for (let y = 0; y <= H; y += 10){ ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    }
    if (theme === 'hellgate'){
        // the open Waygate: a swirling ring of hellfire behind the Demon Lord, with embers rising
        let tt = now / 1000, px = W * 0.82, py = H / 2;
        let g = ctx.createRadialGradient(px, py, 4, px, py, 34);
        g.addColorStop(0, 'rgba(0,0,0,.9)'); g.addColorStop(0.55, 'rgba(120,0,40,.55)'); g.addColorStop(0.8, 'rgba(255,80,20,.45)'); g.addColorStop(1, 'rgba(255,80,20,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(px, py, 22, 34, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,140,40,.8)'; ctx.lineWidth = 0.8;
        for (let k = 0; k < 3; k++){ ctx.beginPath(); ctx.ellipse(px, py, 20 - k * 4, 31 - k * 6, 0, tt * (k % 2 ? -2 : 2) + k, tt * (k % 2 ? -2 : 2) + k + Math.PI * 1.3); ctx.stroke(); }
        ctx.fillStyle = 'rgba(255,150,60,.8)';
        for (let k = 0; k < 24; k++){ let ex = (k * 37.7) % W, ey = H - ((tt * 9 + k * 13.3) % H); ctx.fillRect(ex + Math.sin(tt + k) * 2, ey, 0.6, 0.6); }
    }
    if (!a){
        ctx.fillStyle = th.title; ctx.font = '5px Lato, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(opts.idle || loc('ex_arena_idle'), W / 2, H / 2);
        ctx.textAlign = 'left';
        return;
    }
    // interpolation between game steps (smooth movement at 4 game steps a second)
    let alpha = clamp((now - a.lastStep) / 250, 0, 1);
    let t = now / 1000;
    // terrain
    a.terrain.forEach(function(o){ drawTerrain(ctx, o, t, theme); });
    // bases
    if (a.bases){
        a.bases.forEach(function(b){
            ctx.fillStyle = b.owner === 'ally' ? 'rgba(60,140,255,.18)' : 'rgba(220,60,60,.15)';
            ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = b.owner === 'ally' ? '#3c8cff' : '#d04040'; ctx.lineWidth = 0.5; ctx.stroke();
            // snow fort walls
            ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#9cb8d8'; ctx.lineWidth = 0.3;
            for (let k = 0; k < 6; k++){
                let ang = k / 6 * Math.PI * 2;
                ctx.beginPath(); ctx.arc(b.x + Math.cos(ang) * (b.r - 1.5), b.y + Math.sin(ang) * (b.r - 1.5), 1.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            }
            // flag
            ctx.strokeStyle = '#555'; ctx.lineWidth = 0.4;
            ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x, b.y - 7); ctx.stroke();
            ctx.fillStyle = b.owner === 'ally' ? '#3c8cff' : '#d04040';
            ctx.beginPath(); ctx.moveTo(b.x, b.y - 7); ctx.lineTo(b.x + 4, b.y - 5.8); ctx.lineTo(b.x, b.y - 4.6); ctx.fill();
            if (b.cap > 0){
                ctx.fillStyle = '#ffd66b'; ctx.fillRect(b.x - 4, b.y + b.r + 0.5, 8 * Math.min(1, b.cap / 3), 0.8);
            }
        });
    }
    // dead bodies fade
    a.fx.forEach(function(f){
        if (f.t === 'die'){
            ctx.globalAlpha = Math.max(0, 1 - f.age / 1.2);
            if (f.snow){
                ctx.fillStyle = '#ffffff';
                ctx.beginPath(); ctx.arc(f.x, f.y, 2.4, 0, Math.PI * 2); ctx.fill();
            }
            else {
                ctx.fillStyle = f.side === 'ally' ? '#6b2b2b' : '#2b2b2b';
                ctx.beginPath(); ctx.ellipse(f.x, f.y, f.boss ? 7 : 2.6, f.boss ? 4 : 1.3, 0.4, 0, Math.PI * 2); ctx.fill();
                if (!arenaOpts.lite){
                    ctx.strokeStyle = f.side === 'ally' ? '#ff6b6b' : '#ffcf5c'; ctx.lineWidth = 0.4;
                    for (let k = 0; k < 6; k++){
                        let ang = k * 1.05; let rr = (f.boss ? 10 : 4) * f.age;
                        ctx.beginPath(); ctx.moveTo(f.x + Math.cos(ang) * rr * 0.5, f.y + Math.sin(ang) * rr * 0.5); ctx.lineTo(f.x + Math.cos(ang) * rr, f.y + Math.sin(ang) * rr); ctx.stroke();
                    }
                }
            }
            ctx.globalAlpha = 1;
        }
    });
    // units
    for (let i = 0; i < a.units.length; i++){
        let u = a.units[i];
        if (!u.alive){ continue; }
        let x = u.px + (u.x - u.px) * alpha, y = u.py + (u.y - u.py) * alpha;
        if (u.side === 'ally'){ drawAlly(ctx, u, x, y, t, theme); }
        else { drawEnemy(ctx, u, x, y, t, theme); }
    }
    // shots
    a.shots.forEach(function(s){
        if (s.snow){
            ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#a8c4e0'; ctx.lineWidth = 0.25;
            ctx.beginPath(); ctx.arc(s.x, s.y, 0.9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            return;
        }
        if (s.w){ drawWeaponShot(ctx, s); return; }
        if (s.side === 'ally'){
            ctx.strokeStyle = s.color || (theme === 'eclipse' || theme === 'pyramid' ? '#ffe28a' : '#fff59d'); ctx.lineWidth = 0.45;
            ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.025, s.y - s.vy * 0.025); ctx.stroke();
        }
        else {
            ctx.fillStyle = s.color || (theme === 'abyss' ? '#c86bff' : '#ff7a2b');
            ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
            if (!arenaOpts.lite){
                ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.arc(s.x - s.vx * 0.04, s.y - s.vy * 0.04, s.r * 0.8, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
            }
        }
    });
    // effects
    a.fx.forEach(function(f){
        let p = f.age / 0.5;
        if (f.t === 'hit'){
            ctx.fillStyle = `rgba(255,240,180,${1 - p})`; ctx.beginPath(); ctx.arc(f.x, f.y, 0.6 + p * 1.6, 0, Math.PI * 2); ctx.fill();
        }
        else if (f.t === 'snowhit'){
            ctx.fillStyle = `rgba(255,255,255,${1 - p})`;
            for (let k = 0; k < 5; k++){ ctx.beginPath(); ctx.arc(f.x + Math.cos(k * 1.3) * p * 2.5, f.y + Math.sin(k * 1.3) * p * 2.5, 0.4, 0, Math.PI * 2); ctx.fill(); }
        }
        else if (f.t === 'boom'){
            ctx.strokeStyle = `rgba(255,140,60,${1 - p})`; ctx.lineWidth = 0.8;
            ctx.beginPath(); ctx.arc(f.x, f.y, (f.r || 6) * p, 0, Math.PI * 2); ctx.stroke();
        }
        else if (f.t === 'zap'){
            // jagged lightning bolt
            ctx.strokeStyle = `rgba(140,200,255,${1 - p})`; ctx.lineWidth = 0.5;
            ctx.beginPath(); ctx.moveTo(f.x, f.y);
            let segs = 6;
            for (let k = 1; k < segs; k++){
                let q = k / segs, j = Math.sin(f.seed + k * 7.3) * 2;
                let nx = -(f.y2 - f.y), ny = f.x2 - f.x, nl = Math.sqrt(nx * nx + ny * ny) || 1;
                ctx.lineTo(f.x + (f.x2 - f.x) * q + nx / nl * j, f.y + (f.y2 - f.y) * q + ny / nl * j);
            }
            ctx.lineTo(f.x2, f.y2); ctx.stroke();
            ctx.fillStyle = `rgba(200,230,255,${1 - p})`; ctx.beginPath(); ctx.arc(f.x2, f.y2, 1 + p, 0, Math.PI * 2); ctx.fill();
        }
        else if (f.t === 'stun'){
            ctx.strokeStyle = `rgba(255,226,138,${1 - p})`; ctx.lineWidth = 0.5;
            ctx.beginPath(); ctx.arc(f.x, f.y, 2 + p * 4, 0, Math.PI * 2); ctx.stroke();
        }
        else if (f.t === 'slash'){
            ctx.strokeStyle = `rgba(255,255,255,${1 - p})`; ctx.lineWidth = 0.5;
            ctx.beginPath(); ctx.arc(f.x, f.y, 2.5, f.ang - 0.8, f.ang + 0.8); ctx.stroke();
        }
        else if (f.t === 'warn'){
            ctx.strokeStyle = `rgba(255,60,60,${1 - p})`; ctx.lineWidth = 0.6;
            ctx.beginPath(); ctx.arc(f.x, f.y, 4 + p * 6, 0, Math.PI * 2); ctx.stroke();
        }
        else if (f.t === 'flag'){
            ctx.fillStyle = `rgba(60,140,255,${1 - p})`; ctx.font = '4px Lato, sans-serif'; ctx.fillText('!', f.x + 2, f.y - 8 - p * 4);
        }
    });
    // header
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, 0, W, 6.5);
    ctx.fillStyle = theme === 'xmas' || theme === 'snow' ? '#ffffff' : th.title;
    ctx.font = '4px Lato, sans-serif';
    ctx.fillText(a.title || '', 2, 4.6);
    let right = '';
    if (a.timer > 0){ right = `${Math.ceil(a.timer)}s`; }
    if (a.sub){ right = a.sub + (right ? `  ${right}` : ''); }
    if (right){ ctx.textAlign = 'right'; ctx.fillText(right, W - 2, 4.6); ctx.textAlign = 'left'; }
    // big boss health bar under the header, with the exact numbers (a.bossBar)
    if (a.bossBar){
        let b = a.units.find(u => u.boss && u.alive);
        if (b){
            let f = Math.max(0, b.hp / b.max);
            ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(10, 7.5, W - 20, 5);
            ctx.fillStyle = '#c0392b'; ctx.fillRect(10, 7.5, (W - 20) * f, 5);
            ctx.strokeStyle = '#ffd66b'; ctx.lineWidth = 0.3; ctx.strokeRect(10, 7.5, W - 20, 5);
            ctx.fillStyle = '#ffffff'; ctx.font = '3.4px Lato, sans-serif'; ctx.textAlign = 'center';
            ctx.fillText(`${b.label}: ${bigNum(b.hp)} / ${bigNum(b.max)} (${(f * 100).toFixed(1)}%)`, W / 2, 11.2);
            ctx.textAlign = 'left';
        }
    }
    if (a.bannerT > 0 && a.banner){
        ctx.globalAlpha = Math.min(1, a.bannerT);
        ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, H / 2 - 7, W, 12);
        ctx.fillStyle = '#ffd66b'; ctx.font = '6px Lato, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(a.banner, W / 2, H / 2 + 1.5);
        ctx.textAlign = 'left'; ctx.globalAlpha = 1;
    }
}

// The gun on top of a mech: each weapon has its own shape and color
function drawMechGun(ctx, w, x, y, s){
    switch (w){
        case 'laser':
            ctx.fillStyle = '#3a3f47'; ctx.fillRect(x, y - 0.35 * s, 3.6 * s, 0.7 * s);
            ctx.fillStyle = '#ff3b3b'; ctx.fillRect(x + 3.2 * s, y - 0.3 * s, 0.6 * s, 0.6 * s);
            break;
        case 'kinetic':
            ctx.fillStyle = '#2b2b2b'; ctx.fillRect(x, y - 0.6 * s, 3 * s, 1.2 * s);
            ctx.fillStyle = '#555'; ctx.fillRect(x + 3 * s, y - 0.45 * s, 0.6 * s, 0.25 * s); ctx.fillRect(x + 3 * s, y + 0.2 * s, 0.6 * s, 0.25 * s);
            break;
        case 'shotgun':
            ctx.fillStyle = '#4a3a2a'; ctx.fillRect(x, y - 0.7 * s, 2.6 * s, 1.4 * s);
            ctx.fillStyle = '#1b1b1b'; ctx.beginPath(); ctx.moveTo(x + 2.6 * s, y - 0.7 * s); ctx.lineTo(x + 3.4 * s, y - 1.1 * s); ctx.lineTo(x + 3.4 * s, y + 1.1 * s); ctx.lineTo(x + 2.6 * s, y + 0.7 * s); ctx.fill();
            break;
        case 'missile':
            ctx.fillStyle = '#5d6b3a'; ctx.fillRect(x - 0.4 * s, y - 1 * s, 2.4 * s, 2 * s);
            ctx.fillStyle = '#c0392b';
            [-0.5, 0.5].forEach(function(o){ ctx.beginPath(); ctx.arc(x + 2 * s, y + o * s, 0.35 * s, 0, Math.PI * 2); ctx.fill(); });
            break;
        case 'flame':
            ctx.fillStyle = '#7a4a1a'; ctx.fillRect(x, y - 0.45 * s, 2.4 * s, 0.9 * s);
            ctx.fillStyle = '#ff7a1a'; ctx.beginPath(); ctx.arc(x + 2.6 * s, y, 0.45 * s, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.arc(x - 0.6 * s, y, 0.7 * s, 0, Math.PI * 2); ctx.fill();   // fuel tank
            break;
        case 'plasma':
            ctx.fillStyle = '#2e4a5a'; ctx.fillRect(x, y - 0.6 * s, 2.8 * s, 1.2 * s);
            ctx.fillStyle = '#7dffd8'; ctx.beginPath(); ctx.arc(x + 1.4 * s, y, 0.45 * s, 0, Math.PI * 2); ctx.arc(x + 3 * s, y, 0.5 * s, 0, Math.PI * 2); ctx.fill();
            break;
        case 'sonic':
            ctx.fillStyle = '#4a3a6a'; ctx.fillRect(x, y - 0.4 * s, 1.6 * s, 0.8 * s);
            ctx.fillStyle = '#c8aaff'; ctx.beginPath(); ctx.moveTo(x + 1.6 * s, y - 0.4 * s); ctx.lineTo(x + 3 * s, y - 1.2 * s); ctx.lineTo(x + 3 * s, y + 1.2 * s); ctx.lineTo(x + 1.6 * s, y + 0.4 * s); ctx.fill();
            break;
        case 'tesla':
            ctx.fillStyle = '#3a4450'; ctx.fillRect(x, y - 0.25 * s, 2.4 * s, 0.5 * s);
            ctx.strokeStyle = '#b87333'; ctx.lineWidth = 0.3 * s;
            for (let k = 0; k < 3; k++){ ctx.beginPath(); ctx.arc(x + (0.6 + k * 0.7) * s, y, 0.55 * s, 0, Math.PI * 2); ctx.stroke(); }
            ctx.fillStyle = '#8cc8ff'; ctx.beginPath(); ctx.arc(x + 2.7 * s, y, 0.45 * s, 0, Math.PI * 2); ctx.fill();
            break;
        case 'claws':
            ctx.strokeStyle = '#d0d0d0'; ctx.lineWidth = 0.35 * s;
            [-0.6, 0, 0.6].forEach(function(o){ ctx.beginPath(); ctx.moveTo(x, y + o * s); ctx.quadraticCurveTo(x + 2 * s, y + o * s, x + 2.6 * s, y + (o + 0.5) * s); ctx.stroke(); });
            break;
        case 'axe':
            ctx.fillStyle = '#6b4a2a'; ctx.fillRect(x, y - 0.2 * s, 2.6 * s, 0.4 * s);
            ctx.fillStyle = '#c0c6cc'; ctx.beginPath(); ctx.moveTo(x + 2 * s, y - 0.2 * s); ctx.quadraticCurveTo(x + 3.4 * s, y - 1.6 * s, x + 2.4 * s, y - 1.6 * s); ctx.lineTo(x + 2 * s, y); ctx.fill();
            break;
        case 'hammer':
            ctx.fillStyle = '#6b4a2a'; ctx.fillRect(x, y - 0.2 * s, 2.4 * s, 0.4 * s);
            ctx.fillStyle = '#7f8c8d'; ctx.fillRect(x + 2.2 * s, y - 1 * s, 1 * s, 2 * s);
            break;
        case 'cold':
            ctx.fillStyle = '#3a5a7a'; ctx.fillRect(x, y - 0.5 * s, 2.6 * s, 1 * s);
            ctx.fillStyle = '#bfe9ff'; ctx.beginPath(); ctx.moveTo(x + 2.6 * s, y - 0.5 * s); ctx.lineTo(x + 3.6 * s, y); ctx.lineTo(x + 2.6 * s, y + 0.5 * s); ctx.fill();
            break;
        case 'acid':
            ctx.fillStyle = '#3a5a2a'; ctx.fillRect(x, y - 0.5 * s, 2.6 * s, 1 * s);
            ctx.fillStyle = '#8fe33a'; ctx.beginPath(); ctx.arc(x + 2.8 * s, y, 0.5 * s, 0, Math.PI * 2); ctx.fill();
            break;
        case 'rock':
            ctx.fillStyle = '#5a4a3a'; ctx.fillRect(x, y - 0.6 * s, 2.2 * s, 1.2 * s);
            ctx.fillStyle = '#8d7a62'; ctx.fillRect(x + 2.2 * s, y - 0.8 * s, 1.2 * s, 1.6 * s);
            break;
        default:
            ctx.fillStyle = '#2b2b2b'; ctx.fillRect(x, y - 0.6 * s, 3.4 * s, 1.2 * s);
    }
}

function drawWeaponShot(ctx, s){
    let ang = Math.atan2(s.vy, s.vx);
    switch (s.w){
        case 'laser':
            ctx.strokeStyle = '#ff3b3b'; ctx.lineWidth = 0.5;
            ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.05, s.y - s.vy * 0.05); ctx.stroke();
            ctx.strokeStyle = '#ffd0d0'; ctx.lineWidth = 0.2; ctx.stroke();
            break;
        case 'kinetic':
            ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 0.35;
            ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.012, s.y - s.vy * 0.012); ctx.stroke();
            break;
        case 'pellet':
            ctx.fillStyle = '#e0e0e0'; ctx.beginPath(); ctx.arc(s.x, s.y, 0.35, 0, Math.PI * 2); ctx.fill();
            break;
        case 'missile':
            ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(ang);
            ctx.fillStyle = 'rgba(180,180,180,.45)'; ctx.beginPath(); ctx.arc(-2.2, 0, 0.7, 0, Math.PI * 2); ctx.arc(-3.4, 0, 0.5, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#ff9f1a'; ctx.beginPath(); ctx.moveTo(-1.2, -0.3); ctx.lineTo(-2, 0); ctx.lineTo(-1.2, 0.3); ctx.fill();
            ctx.fillStyle = '#d0d4d8'; ctx.fillRect(-1.2, -0.35, 2, 0.7);
            ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.moveTo(0.8, -0.35); ctx.lineTo(1.4, 0); ctx.lineTo(0.8, 0.35); ctx.fill();
            ctx.restore();
            break;
        case 'flame': {
            let g = Math.min(1, s.age / 0.5);
            ctx.fillStyle = `rgba(255,${Math.round(200 - g * 140)},40,${0.9 - g * 0.5})`;
            ctx.beginPath(); ctx.arc(s.x, s.y, 0.6 + g * 1.6, 0, Math.PI * 2); ctx.fill();
            break;
        }
        case 'plasma':
            ctx.fillStyle = 'rgba(80,255,200,.3)'; ctx.beginPath(); ctx.arc(s.x, s.y, 2, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#7dffd8'; ctx.beginPath(); ctx.arc(s.x, s.y, 1.1, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(s.x, s.y, 0.45, 0, Math.PI * 2); ctx.fill();
            break;
        case 'sonic': {
            ctx.strokeStyle = 'rgba(200,170,255,.85)'; ctx.lineWidth = 0.35;
            let rr = 1.2 + s.age * 4;
            for (let k = 0; k < 3; k++){
                ctx.beginPath(); ctx.arc(s.x - Math.cos(ang) * k * 0.9, s.y - Math.sin(ang) * k * 0.9, rr - k * 0.4, ang - 0.7, ang + 0.7); ctx.stroke();
            }
            break;
        }
        case 'cold':
            ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(ang);
            ctx.fillStyle = '#bfe9ff'; ctx.beginPath(); ctx.moveTo(1.2, 0); ctx.lineTo(-0.8, -0.45); ctx.lineTo(-1.6, 0); ctx.lineTo(-0.8, 0.45); ctx.fill();
            ctx.restore();
            break;
        case 'acid':
            ctx.fillStyle = '#8fe33a'; ctx.beginPath(); ctx.arc(s.x, s.y, 0.9, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = 'rgba(143,227,58,.4)'; ctx.beginPath(); ctx.arc(s.x - s.vx * 0.03, s.y - s.vy * 0.03, 0.6, 0, Math.PI * 2); ctx.fill();
            break;
        case 'rock':
            ctx.fillStyle = '#8d7a62'; ctx.fillRect(s.x - 0.8, s.y - 0.8, 1.6, 1.6);
            break;
    }
}

function drawTerrain(ctx, o, t, theme){
    switch (o.t){
        case 'lava':
            ctx.fillStyle = '#ff5a1f'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = `rgba(255,210,90,${0.4 + 0.3 * Math.sin(t * 2 + o.x)})`; ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 0.55, 0, Math.PI * 2); ctx.fill();
            break;
        case 'acid':
            ctx.fillStyle = 'rgba(110,220,80,.7)'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill();
            break;
        case 'void':
            ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = `rgba(200,100,255,${0.5 + 0.4 * Math.sin(t * 3 + o.y)})`; ctx.lineWidth = 0.6; ctx.stroke();
            break;
        case 'water':
            ctx.fillStyle = 'rgba(60,120,200,.6)'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill();
            break;
        case 'snow':
            ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(o.x, o.y, o.r, o.r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
            break;
        case 'sand':
            ctx.fillStyle = 'rgba(230,200,130,.35)'; ctx.beginPath(); ctx.ellipse(o.x, o.y, o.r * 1.4, o.r * 0.7, 0.3, 0, Math.PI * 2); ctx.fill();
            break;
        case 'rock':
            ctx.fillStyle = theme === 'abyss' ? '#3b2a4a' : (theme === 'xmas' || theme === 'snow' ? '#9aa8b8' : '#4a3a32');
            ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.beginPath(); ctx.arc(o.x - o.r * 0.3, o.y - o.r * 0.3, o.r * 0.45, 0, Math.PI * 2); ctx.fill();
            break;
        case 'pillar':
            ctx.fillStyle = theme === 'eclipse' || theme === 'pyramid' ? '#c9a86a' : (theme === 'abyss' ? '#4a2a5a' : '#6a4a3a');
            ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 0.4; ctx.stroke();
            break;
        case 'wall':
            ctx.fillStyle = '#8a6d3b'; ctx.fillRect(o.x - o.r, o.y - o.r, o.r * 2, o.r * 2);
            break;
        case 'tree':
            ctx.fillStyle = '#1b5e20'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(o.x - o.r * 0.3, o.y - o.r * 0.3, o.r * 0.4, 0, Math.PI * 2); ctx.fill();
            break;
    }
}

// Soldiers, golems and mechs, seen from above, with guns pointing at their target
function drawAlly(ctx, u, x, y, t, theme){
    let flash = u.hitT > 0;
    let bob = Math.sin((u.walk || 0) * 0.8) * 0.25;
    let ang = u.face;
    ctx.save();
    ctx.translate(x, y);
    if (u.kind === 'golem'){
        // stone golem seen from above: rocky shoulders, big boulder fists that punch, glowing sun-core eyes
        let s = (u.r || 3.2) / 3.2;
        let stone = flash ? '#ffffff' : (u.stun > 0 ? '#8c7a5c' : '#a98c5a');
        let dark = '#6b5433';
        let punch = u.atkT > 0 ? Math.sin((u.atkT / 0.25) * Math.PI) * 1.6 : 0;
        let stride = Math.sin((u.walk || 0) * 0.6) * 0.5;
        ctx.rotate(ang);
        ctx.scale(s, s);
        // feet
        ctx.fillStyle = dark;
        ctx.fillRect(-2.2 + stride, -1.7, 1.4, 1.1); ctx.fillRect(-2.2 - stride, 0.6, 1.4, 1.1);
        // body: a chunky rock with cracks
        ctx.fillStyle = stone;
        ctx.beginPath();
        ctx.moveTo(1.4, -1.9); ctx.lineTo(0.2, -2.6); ctx.lineTo(-1.6, -2.2); ctx.lineTo(-2.1, 0);
        ctx.lineTo(-1.6, 2.2); ctx.lineTo(0.2, 2.6); ctx.lineTo(1.4, 1.9); ctx.lineTo(1.8, 0); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = dark; ctx.lineWidth = 0.22;
        ctx.beginPath(); ctx.moveTo(-1.2, -1.2); ctx.lineTo(-0.3, -0.4); ctx.lineTo(-0.9, 0.6); ctx.moveTo(0.4, 1.0); ctx.lineTo(-0.2, 1.8); ctx.stroke();
        // glowing core in the chest
        ctx.fillStyle = u.stun > 0 ? '#7a6a40' : '#ffcf5c';
        ctx.beginPath(); ctx.arc(-0.4, 0, 0.45, 0, Math.PI * 2); ctx.fill();
        // arms: one punches forward when it hits, the other swings back
        ctx.fillStyle = stone;
        ctx.beginPath(); ctx.arc(1.3 + punch, -2.4, 1.05, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(1.0 - punch * 0.4, 2.4, 1.05, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = dark; ctx.lineWidth = 0.2;
        ctx.beginPath(); ctx.arc(1.3 + punch, -2.4, 1.05, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(1.0 - punch * 0.4, 2.4, 1.05, 0, Math.PI * 2); ctx.stroke();
        // head with two glowing eyes
        ctx.fillStyle = flash ? '#ffffff' : '#94784a';
        ctx.fillRect(0.6, -0.8, 1.3, 1.6);
        ctx.fillStyle = u.stun > 0 ? '#555' : '#ffe28a';
        ctx.fillRect(1.55, -0.55, 0.35, 0.3); ctx.fillRect(1.55, 0.25, 0.35, 0.3);
        ctx.restore();
        if (u.stun > 0){
            // dizzy stars spinning over a stunned golem
            ctx.fillStyle = '#ffe28a';
            for (let k = 0; k < 3; k++){
                let ang2 = t * 5 + k * Math.PI * 2 / 3;
                let sx = x + Math.cos(ang2) * 2.2 * s, sy = y - 3.6 * s + Math.sin(ang2) * 0.7;
                ctx.beginPath();
                for (let q = 0; q < 5; q++){
                    let a1 = q * Math.PI * 2 / 5 - Math.PI / 2, a2 = a1 + Math.PI / 5;
                    ctx.lineTo(sx + Math.cos(a1) * 0.7, sy + Math.sin(a1) * 0.7);
                    ctx.lineTo(sx + Math.cos(a2) * 0.3, sy + Math.sin(a2) * 0.3);
                }
                ctx.closePath(); ctx.fill();
            }
        }
        if (u.count > 1 && !arenaOpts.lite){
            ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '2px Lato, sans-serif';
            ctx.fillText(aliveCount(u), x + 3 * s, y - 2.4 * s);
        }
        return;
    }
    if (u.kind === 'mech'){
        let s = u.r / 2.2;
        ctx.rotate(ang);
        ctx.fillStyle = flash ? '#fff' : (u.color || '#7f8c9a');
        ctx.fillRect(-2.6 * s, -2.2 * s, 4.6 * s, 4.4 * s);
        ctx.fillStyle = '#3a4450'; ctx.fillRect(-3.2 * s, -2.8 * s, 1.4 * s, 5.6 * s);     // treads
        let ws = u.weapons || ['kinetic'];
        ws.forEach(function(w, i){
            let oy = ws.length > 1 ? (i ? 1.2 : -1.2) * s : 0;
            drawMechGun(ctx, weaponAlias[w] || w, 1.5 * s, oy, s);
        });
        ctx.fillStyle = '#ffcf5c'; ctx.beginPath(); ctx.arc(-0.2 * s, 0, 0.9 * s, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        return;
    }
    let body = u.snow ? '#2e6bd8' : (theme === 'abyss' ? '#5a7a9a' : '#4d6b3c');
    if (u.wounded){ body = '#7a5a3c'; }
    ctx.rotate(ang);
    // legs (walking)
    ctx.fillStyle = '#2b2b2b';
    ctx.fillRect(-1.6, -1.3 + bob, 1.2, 0.7); ctx.fillRect(-1.6, 0.6 - bob, 1.2, 0.7);
    // body + backpack
    ctx.fillStyle = flash ? '#ffffff' : body;
    ctx.beginPath(); ctx.ellipse(0, 0, 1.5, 1.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a3a2a'; ctx.fillRect(-1.9, -0.9, 0.8, 1.8);
    // gun
    if (u.snow){
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(1.8, 0.9, 0.6, 0, Math.PI * 2); ctx.fill();
    }
    else {
        ctx.fillStyle = '#1b1b1b'; ctx.fillRect(0.4, 0.5, 3.2, 0.55);
        ctx.fillRect(0.6, 0.4, 0.9, 0.9);
    }
    // helmet
    ctx.fillStyle = u.snow ? '#d33' : (u.wounded ? '#a08060' : '#3a5a2a');
    ctx.beginPath(); ctx.arc(0.1, 0, 0.95, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (u.wounded && !arenaOpts.lite){
        ctx.fillStyle = '#ff3b3b'; ctx.fillRect(x - 0.25, y - 3.1, 0.5, 1.4); ctx.fillRect(x - 0.7, y - 2.65, 1.4, 0.5);
    }
    if (u.count > 1 && !arenaOpts.lite){
        ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '2px Lato, sans-serif';
        ctx.fillText(u.count > 999 ? `${Math.round(aliveCount(u) / 100) / 10}k` : aliveCount(u), x + 1.8, y - 1.6);
    }
}

// Monsters: imps, hounds, brutes, wraiths... and big bosses with horns, glowing eyes and a health bar
function drawEnemy(ctx, u, x, y, t, theme){
    let flash = u.hitT > 0;
    let r = u.r;
    let pal = {
        tower: ['#8b1a1a', '#ff4d2b', '#2a0505'], abyss: ['#4b1d6b', '#e07bff', '#12031c'],
        eclipse: ['#5a4a2a', '#ffd66b', '#1f1608'], pyramid: ['#6b5a3a', '#7cf2ff', '#1f1608'],
        xmas: ['#1d4f8a', '#bfe9ff', '#0c2340'], hellgate: ['#6a0a0a', '#ffcc33', '#1a0000'], meadow: ['#7a4a2a', '#ffd23a', '#2a1a0a'], beach: ['#c0392b', '#fff', '#5a1a10'], harvest: ['#4a7a2a', '#ffb300', '#1a2a0a'], snow: ['#c0392b', '#ffffff', '#5a1010'], spire: ['#5a1f4a', '#ff9adf', '#1a0612']
    }[theme] || ['#8b1a1a', '#ff4d2b', '#2a0505'];
    let body = u.color || pal[0], eye = pal[1], dark = pal[2];
    ctx.save();
    ctx.translate(x, y);
    let pulse = 1 + Math.sin(t * 4 + u.id) * 0.04;
    if (u.boss && !arenaOpts.lite){
        let g = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 1.8);
        g.addColorStop(0, 'rgba(255,80,40,0)'); g.addColorStop(1, theme === 'abyss' ? 'rgba(200,100,255,.35)' : 'rgba(255,80,40,.3)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 1.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.rotate(u.face);
    ctx.scale(pulse, pulse);
    if (u.snow){
        // snowball elves
        ctx.fillStyle = flash ? '#fff' : '#2e7d32';
        ctx.beginPath(); ctx.ellipse(0, 0, 1.6, 1.8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.moveTo(-1, -1); ctx.lineTo(1.6, 0); ctx.lineTo(-1, 1); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(1.9, 0, 0.45, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        return;
    }
    let look = u.look || u.kind;
    let fill = flash ? '#fff' : body;
    let circ = function(x, y, rr, c){ ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fill(); };
    let eyes = function(x, sp, rr, c){ circ(x, -sp, rr, c || eye); circ(x, sp, rr, c || eye); };
    let horns = function(c){
        ctx.fillStyle = c || '#e8e2d0';
        ctx.beginPath(); ctx.moveTo(r * 0.3, -r * 0.6); ctx.lineTo(r * 1.4, -r * 1.2); ctx.lineTo(r * 0.6, -r * 0.2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(r * 0.3, r * 0.6); ctx.lineTo(r * 1.4, r * 1.2); ctx.lineTo(r * 0.6, r * 0.2); ctx.fill();
    };
    let wings = function(c, span){
        span = span || 1;
        ctx.fillStyle = flash ? '#fff' : c;
        [-1, 1].forEach(function(sd){
            let flap = Math.sin(t * 6 + u.id) * 0.25;
            ctx.beginPath(); ctx.moveTo(-r * 0.1, sd * r * 0.4);
            ctx.lineTo(-r * 0.9, sd * r * (1.9 + flap) * span); ctx.lineTo(-r * 0.4, sd * r * 1.1 * span);
            ctx.lineTo(-r * 1.4, sd * r * (1.5 + flap) * span); ctx.lineTo(-r * 0.6, sd * r * 0.5); ctx.closePath(); ctx.fill();
        });
    };
    let legs = function(n, len, c, wid){
        ctx.strokeStyle = c || dark; ctx.lineWidth = wid || r * 0.18;
        let wig = Math.sin(t * 12 + u.id) * 0.25;
        for (let k = 0; k < n; k++){
            let off = (k - (n - 1) / 2) / Math.max(1, n - 1) * r * 1.2;
            [-1, 1].forEach(function(sd){
                ctx.beginPath(); ctx.moveTo(off, sd * r * 0.5);
                ctx.lineTo(off + (k % 2 ? wig : -wig) * r, sd * r * (0.5 + len)); ctx.stroke();
            });
        }
    };
    switch (look){
        case 'imp': {
            // small red devil: bat wings, horns, tail and a pitchfork
            wings(dark, 0.7);
            ctx.strokeStyle = dark; ctx.lineWidth = r * 0.15;
            ctx.beginPath(); ctx.moveTo(-r * 0.7, 0); ctx.quadraticCurveTo(-r * 1.6, r * 0.5, -r * 1.8, -r * 0.1); ctx.stroke();
            circ(0, 0, r * 0.75, fill);
            horns();
            ctx.strokeStyle = '#555'; ctx.lineWidth = r * 0.12;
            ctx.beginPath(); ctx.moveTo(0, r * 0.8); ctx.lineTo(r * 1.8, r * 0.8); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(r * 1.8, r * 0.5); ctx.lineTo(r * 1.8, r * 1.1); ctx.moveTo(r * 1.8, r * 0.8); ctx.lineTo(r * 2.1, r * 0.8); ctx.stroke();
            eyes(r * 0.4, r * 0.25, r * 0.13);
            break;
        }
        case 'hound': case 'stalker': {
            // hellhound / stalker: four legs, long body, snout, pointed ears and a tail
            let lean = look === 'stalker' ? 1.6 : 1.4;
            legs(2, 0.7, dark, r * 0.22);
            ctx.strokeStyle = fill; ctx.lineWidth = r * 0.25;
            ctx.beginPath(); ctx.moveTo(-r * lean, 0); ctx.quadraticCurveTo(-r * (lean + 0.8), Math.sin(t * 8 + u.id) * r * 0.6, -r * (lean + 1.1), 0); ctx.stroke();
            ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(0, 0, r * lean, r * (look === 'stalker' ? 0.45 : 0.6), 0, 0, Math.PI * 2); ctx.fill();
            circ(r * (lean + 0.1), 0, r * 0.55, fill);
            ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(r * (lean + 0.6), 0, r * 0.4, r * 0.25, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(r * lean, -r * 0.35); ctx.lineTo(r * (lean - 0.4), -r * 0.9); ctx.lineTo(r * (lean + 0.2), -r * 0.5); ctx.fill();
            ctx.beginPath(); ctx.moveTo(r * lean, r * 0.35); ctx.lineTo(r * (lean - 0.4), r * 0.9); ctx.lineTo(r * (lean + 0.2), r * 0.5); ctx.fill();
            if (look === 'stalker'){ ctx.strokeStyle = dark; ctx.lineWidth = r * 0.1; for (let k = -1; k <= 1; k++){ ctx.beginPath(); ctx.moveTo(k * r * 0.5, -r * 0.4); ctx.lineTo(k * r * 0.5 + r * 0.2, r * 0.4); ctx.stroke(); } }
            eyes(r * (lean + 0.3), r * 0.22, r * 0.12);
            break;
        }
        case 'brute': {
            // ogre: wide shoulders, tusks and a spiked club
            ctx.fillStyle = '#6b4a2a'; ctx.fillRect(r * 0.4, -r * 1.5, r * 1.8, r * 0.35);
            circ(r * 2.2, -r * 1.33, r * 0.35, '#555');
            ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.85, r * 1.15, 0, 0, Math.PI * 2); ctx.fill();
            circ(r * 0.3, -r * 1.15, r * 0.45, fill); circ(r * 0.3, r * 1.15, r * 0.45, fill);
            circ(r * 0.55, 0, r * 0.5, dark);
            ctx.fillStyle = '#f2ecd8';
            [-1, 1].forEach(function(sd){ ctx.beginPath(); ctx.moveTo(r * 0.9, sd * r * 0.2); ctx.lineTo(r * 1.3, sd * r * 0.35); ctx.lineTo(r * 0.9, sd * r * 0.35); ctx.fill(); });
            eyes(r * 0.75, r * 0.2, r * 0.1);
            break;
        }
        case 'wraith': case 'shade': {
            // wraith: hooded, tattered cloak and a scythe / shade: a smoky shadow with eyes
            ctx.globalAlpha = look === 'shade' ? 0.65 : 0.9;
            ctx.fillStyle = fill;
            ctx.beginPath(); ctx.moveTo(r * 0.9, 0);
            for (let k = 0; k <= 8; k++){
                let ang = Math.PI * 0.45 + k / 8 * Math.PI * 1.1;
                let rr = r * (k % 2 ? 1.35 : 0.95) * (1 + Math.sin(t * 5 + k + u.id) * 0.08);
                ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
            }
            ctx.closePath(); ctx.fill();
            if (look === 'shade'){ for (let k = 0; k < 3; k++){ circ(-r * (1.2 + k * 0.5), Math.sin(t * 3 + k) * r * 0.4, r * (0.4 - k * 0.1), fill); } }
            ctx.globalAlpha = 1;
            if (look === 'wraith'){
                circ(r * 0.35, 0, r * 0.6, dark);
                ctx.strokeStyle = '#6b5a4a'; ctx.lineWidth = r * 0.12;
                ctx.beginPath(); ctx.moveTo(-r * 0.5, r * 1); ctx.lineTo(r * 1.6, r * 0.6); ctx.stroke();
                ctx.strokeStyle = '#d0d4d8'; ctx.lineWidth = r * 0.15;
                ctx.beginPath(); ctx.arc(r * 1.2, r * 0.2, r * 0.5, -0.4, 1.4); ctx.stroke();
            }
            eyes(r * 0.5, r * 0.22, r * 0.14);
            break;
        }
        case 'mummy': {
            // bandaged body with arms reaching forward
            ctx.fillStyle = flash ? '#fff' : '#d8cfb4';
            ctx.fillRect(r * 0.2, -r * 0.85, r * 1.2, r * 0.3); ctx.fillRect(r * 0.2, r * 0.55, r * 1.2, r * 0.3);
            ctx.beginPath(); ctx.ellipse(0, 0, r * 0.75, r * 0.95, 0, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#a89a78'; ctx.lineWidth = r * 0.08;
            for (let k = -3; k <= 3; k++){ ctx.beginPath(); ctx.moveTo(-r * 0.7, k * r * 0.25); ctx.lineTo(r * 0.7, k * r * 0.25 + r * 0.12); ctx.stroke(); }
            circ(r * 0.35, 0, r * 0.45, flash ? '#fff' : '#cfc4a4');
            eyes(r * 0.55, r * 0.17, r * 0.1, '#7cf2ff');
            break;
        }
        case 'scarab': {
            // beetle: six legs, split shell, mandibles
            legs(3, 0.6, '#2b2410');
            ctx.fillStyle = flash ? '#fff' : (u.color || '#3a6b4a');
            ctx.beginPath(); ctx.ellipse(-r * 0.1, 0, r * 1.05, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#1b1a0a'; ctx.lineWidth = r * 0.1; ctx.beginPath(); ctx.moveTo(-r * 1.1, 0); ctx.lineTo(r * 0.5, 0); ctx.stroke();
            ctx.fillStyle = 'rgba(255,230,150,.35)'; ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 0.35, r * 0.4, r * 0.15, 0, 0, Math.PI * 2); ctx.fill();
            circ(r * 0.85, 0, r * 0.4, '#2b2410');
            ctx.strokeStyle = '#2b2410'; ctx.lineWidth = r * 0.12;
            [-1, 1].forEach(function(sd){ ctx.beginPath(); ctx.moveTo(r * 1.1, sd * r * 0.15); ctx.quadraticCurveTo(r * 1.6, sd * r * 0.4, r * 1.5, sd * r * 0.05); ctx.stroke(); });
            break;
        }
        case 'eye': {
            // floating eye with eye-stalks (Many-Eyed, Eye-Spector)
            for (let k = 0; k < 7; k++){
                let ang = Math.PI * 0.6 + k / 6 * Math.PI * 0.8 + Math.sin(t * 3 + k) * 0.1;
                let ex = Math.cos(ang) * r * 1.6, ey = Math.sin(ang) * r * 1.6;
                ctx.strokeStyle = fill; ctx.lineWidth = r * 0.12; ctx.beginPath(); ctx.moveTo(Math.cos(ang) * r * 0.8, Math.sin(ang) * r * 0.8); ctx.lineTo(ex, ey); ctx.stroke();
                circ(ex, ey, r * 0.22, '#f2ecd8'); circ(ex, ey, r * 0.1, '#111');
            }
            circ(0, 0, r, fill);
            circ(r * 0.3, 0, r * 0.6, '#f2ecd8'); circ(r * 0.45, 0, r * 0.32, eye); circ(r * 0.5, 0, r * 0.14, '#111');
            break;
        }
        case 'dragon': {
            // dragon: big wings, long neck and tail
            wings(dark, 1.3);
            ctx.strokeStyle = fill; ctx.lineWidth = r * 0.35;
            ctx.beginPath(); ctx.moveTo(-r * 0.6, 0); ctx.quadraticCurveTo(-r * 1.8, Math.sin(t * 3) * r, -r * 2.4, 0); ctx.stroke();
            ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.9, r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
            ctx.lineWidth = r * 0.3; ctx.beginPath(); ctx.moveTo(r * 0.6, 0); ctx.lineTo(r * 1.4, 0); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(r * 1.3, -r * 0.35); ctx.lineTo(r * 2.1, 0); ctx.lineTo(r * 1.3, r * 0.35); ctx.closePath(); ctx.fill();
            horns('#f2ecd8');
            eyes(r * 1.55, r * 0.15, r * 0.08);
            if (Math.sin(t * 2 + u.id) > 0.6){ for (let k = 0; k < 4; k++){ circ(r * (2.3 + k * 0.4), Math.sin(t * 20 + k) * r * 0.2, r * (0.15 + k * 0.08), k % 2 ? '#ffb020' : '#ff5020'); } }
            break;
        }
        case 'golem': {
            // stone (or bone) colossus: blocky rock body, huge fists, glowing cracks
            ctx.fillStyle = fill;
            ctx.beginPath(); ctx.moveTo(r * 0.8, -r * 0.9); ctx.lineTo(-r * 0.2, -r * 1.1); ctx.lineTo(-r, -r * 0.4); ctx.lineTo(-r, r * 0.4); ctx.lineTo(-r * 0.2, r * 1.1); ctx.lineTo(r * 0.8, r * 0.9); ctx.lineTo(r, 0); ctx.closePath(); ctx.fill();
            let pun = Math.sin(t * 3 + u.id) * r * 0.3;
            ctx.fillStyle = dark; ctx.fillRect(r * 0.4 + pun, -r * 1.6, r * 0.9, r * 0.7); ctx.fillRect(r * 0.4 - pun, r * 0.9, r * 0.9, r * 0.7);
            ctx.strokeStyle = eye; ctx.lineWidth = r * 0.08;
            ctx.beginPath(); ctx.moveTo(-r * 0.6, -r * 0.5); ctx.lineTo(-r * 0.1, 0); ctx.lineTo(-r * 0.5, r * 0.5); ctx.stroke();
            ctx.fillStyle = dark; ctx.fillRect(r * 0.5, -r * 0.35, r * 0.6, r * 0.7);
            eyes(r * 0.95, r * 0.18, r * 0.09);
            break;
        }
        case 'skeleton': {
            // lich / bone lord: skull, ribs, crown and a staff
            ctx.strokeStyle = flash ? '#fff' : '#e8e2d0'; ctx.lineWidth = r * 0.14;
            ctx.beginPath(); ctx.moveTo(-r * 0.9, 0); ctx.lineTo(r * 0.3, 0); ctx.stroke();
            for (let k = 0; k < 4; k++){ let x = -r * 0.7 + k * r * 0.3; ctx.beginPath(); ctx.moveTo(x, -r * 0.7); ctx.quadraticCurveTo(x + r * 0.2, 0, x, r * 0.7); ctx.stroke(); }
            ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(-r * 0.6, -r * 1.2); ctx.lineTo(-r * 1.3, 0); ctx.lineTo(-r * 0.6, r * 1.2); ctx.lineTo(-r * 0.2, 0); ctx.fill();
            circ(r * 0.65, 0, r * 0.5, flash ? '#fff' : '#e8e2d0');
            ctx.fillStyle = '#ffd66b'; for (let k = -1; k <= 1; k++){ ctx.beginPath(); ctx.moveTo(r * 0.3, k * r * 0.3 - r * 0.1); ctx.lineTo(r * 0.05, k * r * 0.3); ctx.lineTo(r * 0.3, k * r * 0.3 + r * 0.1); ctx.fill(); }
            eyes(r * 0.8, r * 0.17, r * 0.12, '#111'); eyes(r * 0.82, r * 0.17, r * 0.06);
            ctx.strokeStyle = '#6b5a4a'; ctx.lineWidth = r * 0.12; ctx.beginPath(); ctx.moveTo(-r * 0.5, r); ctx.lineTo(r * 1.5, r * 0.9); ctx.stroke();
            circ(r * 1.6, r * 0.9, r * 0.25, eye);
            break;
        }
        case 'ooze': {
            // blob: wobbling jelly with things floating inside
            ctx.globalAlpha = 0.85; ctx.fillStyle = flash ? '#fff' : (u.color || '#7cc06a');
            ctx.beginPath();
            for (let k = 0; k <= 16; k++){ let ang = k / 16 * Math.PI * 2, rr = r * (1 + Math.sin(ang * 3 + t * 4 + u.id) * 0.12); ctx[k ? 'lineTo' : 'moveTo'](Math.cos(ang) * rr, Math.sin(ang) * rr); }
            ctx.fill(); ctx.globalAlpha = 1;
            circ(-r * 0.3, r * 0.2, r * 0.18, 'rgba(255,255,255,.35)'); circ(r * 0.1, -r * 0.4, r * 0.12, 'rgba(255,255,255,.35)');
            eyes(r * 0.5, r * 0.25, r * 0.15, '#111');
            break;
        }
        case 'serpent': {
            // giant snake / worm / centipede: a long wavy body of segments
            for (let k = 7; k >= 0; k--){
                let x = r * 0.9 - k * r * 0.45, y = Math.sin(t * 5 - k * 0.8 + u.id) * r * 0.5;
                circ(x, y, r * (0.55 - k * 0.03), flash ? '#fff' : (k % 2 ? body : dark));
            }
            circ(r * 1.2, Math.sin(t * 5 + u.id) * r * 0.5, r * 0.6, fill);
            eyes(r * 1.45, r * 0.25, r * 0.1);
            break;
        }
        case 'beast': {
            // big horned beast (minotaur, ape, manticore, chimera): heavy body, mane, horns
            legs(2, 0.6, dark, r * 0.3);
            ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(-r * 0.1, 0, r * 1.2, r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
            for (let k = 0; k < 8; k++){ let ang = Math.PI * 0.5 + k / 7 * Math.PI; circ(r * 0.6 + Math.cos(ang) * r * 0.55, Math.sin(ang) * r * 0.55, r * 0.3, dark); }
            circ(r * 0.95, 0, r * 0.5, fill);
            horns('#f2ecd8');
            eyes(r * 1.2, r * 0.2, r * 0.1);
            break;
        }
        case 'tentacle': {
            // void horror / kraken: a mass with waving tentacles and one big eye
            ctx.strokeStyle = fill; ctx.lineCap = 'round';
            for (let k = 0; k < 8; k++){
                let ang = k / 8 * Math.PI * 2;
                ctx.lineWidth = r * 0.25;
                ctx.beginPath(); ctx.moveTo(Math.cos(ang) * r * 0.6, Math.sin(ang) * r * 0.6);
                ctx.quadraticCurveTo(Math.cos(ang + 0.5 * Math.sin(t * 3 + k)) * r * 1.4, Math.sin(ang + 0.5 * Math.sin(t * 3 + k)) * r * 1.4, Math.cos(ang + 0.3) * r * 2, Math.sin(ang + 0.3) * r * 2);
                ctx.stroke();
            }
            ctx.lineCap = 'butt';
            circ(0, 0, r, fill);
            circ(r * 0.2, 0, r * 0.45, eye); circ(r * 0.3, 0, r * 0.18, '#111');
            break;
        }
        case 'elemental': {
            // living fire / water / spirit: a flickering swirl
            let c1 = u.color || body;
            for (let k = 0; k < 6; k++){
                let ang = t * 3 + k * Math.PI / 3;
                circ(Math.cos(ang) * r * 0.6, Math.sin(ang) * r * 0.6, r * (0.55 + Math.sin(t * 7 + k) * 0.1), flash ? '#fff' : c1);
            }
            circ(0, 0, r * 0.7, eye);
            eyes(r * 0.3, r * 0.2, r * 0.1, '#111');
            break;
        }
        case 'demonlord': {
            // the Elder Demon Lord: huge burning wings, a crown of fire, four great horns and four eyes
            if (!arenaOpts.lite){
                ctx.fillStyle = 'rgba(255,90,20,.35)';
                for (let k = 0; k < 10; k++){ let ang = k / 10 * Math.PI * 2 + t; ctx.beginPath(); ctx.arc(Math.cos(ang) * r * 1.1, Math.sin(ang) * r * 1.1, r * (0.35 + 0.15 * Math.sin(t * 8 + k)), 0, Math.PI * 2); ctx.fill(); }
            }
            wings('#2a0000', 1.5);
            circ(0, 0, r, fill);
            circ(-r * 0.2, 0, r * 0.65, flash ? '#fff' : '#3a0505');
            ctx.fillStyle = '#e8d8b0';
            [[-1, 0.55], [-1, 0.25], [1, 0.55], [1, 0.25]].forEach(function(h){
                ctx.beginPath(); ctx.moveTo(r * 0.1, h[0] * r * h[1]); ctx.quadraticCurveTo(-r * 0.6, h[0] * r * (h[1] + 1.1), -r * 1.5, h[0] * r * (h[1] + 0.7)); ctx.lineTo(-r * 0.1, h[0] * r * (h[1] + 0.25)); ctx.fill();
            });
            ctx.fillStyle = `rgb(255,${150 + Math.round(70 * Math.sin(t * 10))},40)`;
            for (let k = -2; k <= 2; k++){ ctx.beginPath(); ctx.moveTo(-r * 0.1, k * r * 0.18 - r * 0.08); ctx.lineTo(-r * (0.75 + 0.15 * Math.sin(t * 9 + k)), k * r * 0.22); ctx.lineTo(-r * 0.1, k * r * 0.18 + r * 0.08); ctx.fill(); }
            [[0.45, -0.38], [0.45, 0.38], [0.65, -0.16], [0.65, 0.16]].forEach(e => circ(r * e[0], r * e[1], r * 0.1, '#ffcc33'));
            ctx.fillStyle = '#120000'; ctx.beginPath(); ctx.ellipse(r * 0.85, 0, r * 0.12, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#fff'; for (let k = -1; k <= 1; k++){ ctx.beginPath(); ctx.moveTo(r * 0.78, k * r * 0.12 - r * 0.04); ctx.lineTo(r * 0.95, k * r * 0.12); ctx.lineTo(r * 0.78, k * r * 0.12 + r * 0.04); ctx.fill(); }
            break;
        }
        case 'pumpkin': {
            // the Pumpkin King: a huge glowing jack-o'-lantern with a crown and vine arms
            ctx.strokeStyle = flash ? '#fff' : '#3a6a1a'; ctx.lineWidth = r * 0.15;
            [-1, 1].forEach(sd => { ctx.beginPath(); ctx.moveTo(0, sd * r * 0.8); ctx.quadraticCurveTo(r * 0.6, sd * r * 1.6, r * 1.3, sd * r * (1.1 + Math.sin(t * 3) * 0.2)); ctx.stroke(); });
            for (let k = -2; k <= 2; k++){ ctx.fillStyle = flash ? '#fff' : (k % 2 ? '#e86a0a' : '#fb8c00'); ctx.beginPath(); ctx.ellipse(0, k * r * 0.32, r * 0.95, r * 0.42, 0, 0, Math.PI * 2); ctx.fill(); }
            let glow = `rgb(255,${200 + Math.round(40 * Math.sin(t * 6))},60)`;
            ctx.fillStyle = glow;
            [-1, 1].forEach(sd => { ctx.beginPath(); ctx.moveTo(r * 0.2, sd * r * 0.2); ctx.lineTo(r * 0.55, sd * r * 0.5); ctx.lineTo(r * 0.2, sd * r * 0.6); ctx.fill(); });
            ctx.beginPath(); ctx.moveTo(r * 0.75, -r * 0.45); ctx.lineTo(r * 0.85, -r * 0.2); ctx.lineTo(r * 0.75, 0); ctx.lineTo(r * 0.85, r * 0.2); ctx.lineTo(r * 0.75, r * 0.45); ctx.lineTo(r * 0.6, 0); ctx.fill();
            ctx.fillStyle = '#ffd66b'; ctx.beginPath(); ctx.moveTo(-r * 0.6, -r * 0.5); ctx.lineTo(-r * 1.2, -r * 0.5); ctx.lineTo(-r * 1.0, -r * 0.25); ctx.lineTo(-r * 1.3, 0); ctx.lineTo(-r * 1.0, r * 0.25); ctx.lineTo(-r * 1.2, r * 0.5); ctx.lineTo(-r * 0.6, r * 0.5); ctx.fill();
            circ(-r * 0.95, 0, r * 0.12, '#e53935');
            break;
        }
        case 'chicken': {
            // a giant chicken: round body, red comb and wattle, yellow beak, flapping wings, scratchy feet
            legs(1, 0.5, '#e0a020', r * 0.12);
            wings(flash ? '#fff' : '#d8d0c0', 0.6);
            circ(0, 0, r, flash ? '#fff' : '#f4efe4');
            circ(-r * 0.75, 0, r * 0.45, flash ? '#fff' : '#e8e0d0');
            circ(r * 0.7, 0, r * 0.45, flash ? '#fff' : '#f4efe4');
            ctx.fillStyle = '#d42a2a';
            for (let k = -1; k <= 1; k++){ circ(r * (0.6 - Math.abs(k) * 0.1), k * r * 0.16, r * 0.16, '#d42a2a'); }
            circ(r * 1.0, r * 0.12, r * 0.12, '#d42a2a');
            ctx.fillStyle = '#f0b020'; ctx.beginPath(); ctx.moveTo(r * 1.0, -r * 0.14); ctx.lineTo(r * 1.45, 0); ctx.lineTo(r * 1.0, r * 0.14); ctx.fill();
            eyes(r * 0.8, r * 0.22, r * 0.08, '#111');
            break;
        }
        case 'plant': {
            // a carnivorous plant: leafy base, vines and a big snapping flower head with teeth
            ctx.strokeStyle = flash ? '#fff' : '#2f6a2a'; ctx.lineWidth = r * 0.18;
            for (let k = 0; k < 5; k++){ let ang = Math.PI * 0.6 + k / 4 * Math.PI * 0.8 + Math.sin(t * 2 + k) * 0.15; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(Math.cos(ang) * r, Math.sin(ang) * r * 1.6, Math.cos(ang) * r * 1.7, Math.sin(ang) * r * 1.3); ctx.stroke(); }
            ctx.fillStyle = flash ? '#fff' : '#3f8a3a';
            [-1, 1].forEach(sd => { ctx.beginPath(); ctx.ellipse(-r * 0.3, sd * r * 0.7, r * 0.9, r * 0.35, sd * 0.5, 0, Math.PI * 2); ctx.fill(); });
            let snap = 0.25 + Math.abs(Math.sin(t * 4 + u.id)) * 0.35;
            [-1, 1].forEach(function(sd){
                ctx.fillStyle = flash ? '#fff' : '#c0305a';
                ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r * 0.95, sd * snap - (sd > 0 ? 0 : Math.PI * 0.5), sd * snap + (sd > 0 ? Math.PI * 0.5 : 0)); ctx.fill();
            });
            circ(0, 0, r * 0.35, '#5a0a20');
            ctx.fillStyle = '#fff';
            for (let k = 0; k < 4; k++){ ctx.beginPath(); ctx.moveTo(r * 0.3 + k * r * 0.15, -r * 0.08); ctx.lineTo(r * 0.38 + k * r * 0.15, r * 0.12); ctx.lineTo(r * 0.45 + k * r * 0.15, -r * 0.08); ctx.fill(); }
            circ(r * 0.2, -r * 0.55, r * 0.09, '#ffe14a');
            break;
        }
        case 'pharaoh': case 'snowlord': default: {
            // demons and lords: wings or cape, spiky body, horns; the Pharaoh has a striped headdress, the Frost Tyrant an ice crown
            if (u.boss || look === 'demon' || look === 'snowlord' || look === 'pharaoh'){ wings(dark, look === 'pharaoh' ? 0.8 : 1); }
            circ(0, 0, r, fill);
            ctx.fillStyle = dark;
            let spikes = u.boss ? 10 : 6;
            for (let k = 0; k < spikes; k++){
                let ang = k / spikes * Math.PI * 2;
                ctx.beginPath(); ctx.moveTo(Math.cos(ang - 0.18) * r, Math.sin(ang - 0.18) * r); ctx.lineTo(Math.cos(ang) * r * 1.35, Math.sin(ang) * r * 1.35); ctx.lineTo(Math.cos(ang + 0.18) * r, Math.sin(ang + 0.18) * r); ctx.fill();
            }
            if (look === 'pharaoh'){
                ctx.fillStyle = '#1f5fbf'; ctx.beginPath(); ctx.moveTo(r * 0.7, -r * 0.6); ctx.lineTo(-r * 0.9, -r * 1.1); ctx.lineTo(-r * 0.9, r * 1.1); ctx.lineTo(r * 0.7, r * 0.6); ctx.fill();
                ctx.strokeStyle = '#ffd66b'; ctx.lineWidth = r * 0.12;
                for (let k = -2; k <= 2; k++){ ctx.beginPath(); ctx.moveTo(r * 0.6, k * r * 0.22); ctx.lineTo(-r * 0.85, k * r * 0.42); ctx.stroke(); }
                circ(r * 0.55, 0, r * 0.45, flash ? '#fff' : '#d8cfb4');
                ctx.fillStyle = '#ffd66b'; ctx.beginPath(); ctx.moveTo(r * 0.95, 0); ctx.lineTo(r * 1.3, -r * 0.15); ctx.lineTo(r * 1.3, r * 0.15); ctx.fill();
            }
            else if (look === 'snowlord'){
                ctx.fillStyle = '#bfe9ff';
                for (let k = 0; k < 5; k++){ let ang = Math.PI * 0.7 + k / 4 * Math.PI * 0.6; ctx.beginPath(); ctx.moveTo(Math.cos(ang - 0.15) * r * 0.5, Math.sin(ang - 0.15) * r * 0.5); ctx.lineTo(Math.cos(ang) * r * 1.2, Math.sin(ang) * r * 1.2); ctx.lineTo(Math.cos(ang + 0.15) * r * 0.5, Math.sin(ang + 0.15) * r * 0.5); ctx.fill(); }
                ctx.fillStyle = '#e8f6ff'; ctx.beginPath(); ctx.ellipse(r * 0.7, 0, r * 0.25, r * 0.55, 0, 0, Math.PI * 2); ctx.fill();   // beard
            }
            else { horns(); }
            eyes(r * 0.55, r * 0.3, r * 0.17);
            ctx.strokeStyle = eye; ctx.lineWidth = r * 0.08;
            ctx.beginPath(); ctx.moveTo(r * 0.8, -r * 0.25); ctx.lineTo(r * 0.9, 0); ctx.lineTo(r * 0.8, r * 0.25); ctx.stroke();
            if (u.ai === 'ranged'){
                ctx.fillStyle = '#2b2b2b'; ctx.fillRect(r * 0.4, r * 0.7, r * 1.4, r * 0.25);
                circ(r * 1.8, r * 0.82, r * 0.22, eye);
            }
        }
    }
    ctx.restore();
    // health bar
    if ((u.boss || u.hp < u.max) && !(arenaOpts.lite && !u.boss)){
        let bw = u.boss ? 18 : r * 2.6;
        ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - bw / 2, y - r * 1.7 - 2, bw, u.boss ? 1.3 : 0.7);
        ctx.fillStyle = u.boss ? '#ff3b3b' : '#ff8a50'; ctx.fillRect(x - bw / 2, y - r * 1.7 - 2, bw * Math.max(0, u.hp / u.max), u.boss ? 1.3 : 0.7);
        if (u.boss && u.label){
            ctx.fillStyle = '#ffd66b'; ctx.font = '2.6px Lato, sans-serif'; ctx.textAlign = 'center';
            ctx.fillText(u.label, x, y - r * 1.7 - 2.8); ctx.textAlign = 'left';
        }
    }
}
