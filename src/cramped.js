import { global } from './vars.js';

// ---------------------------------------------------------------------------
// Cramped Quarters - grid city
//
// While the `cramped` challenge is active the city is a board of tiles instead
// of a list of buildings. Every structure has a footprint, must touch a road to
// work at full speed, needs power and water, and heavy industry next to housing
// makes people unhappy. Space is limited too: every place in the solar system
// hands out a fixed plot for orbital structures, and ships need docking space.
//
// This module is "pure": it only reads and writes game state, so it can be
// imported from functions.js, space.js and main.js without an import cycle.
// All rendering and payment lives in cramped_ui.js.
// ---------------------------------------------------------------------------

export const PLOT_W = 20;
export const PLOT_H = 20;
export const MAX_PLOTS = 4;
export const MAX_LEVEL = 5;
export const DUST_DAYS = 50;
export const GOAL_BUILDINGS = 50;
export const STORAGE_BASE = 0.6;
export const STORAGE_STEP = 0.02;

export const utilityTiles = {
    road: { w: 1, h: 1, cost: { Money: 250, Stone: 60 } },
    power_line: { w: 1, h: 1, cost: { Money: 200, Stone: 40 } },
    water_pipe: { w: 1, h: 1, cost: { Money: 200, Stone: 40 } }
};

export const housing = ['basic_housing','cottage','apartment','lodge','slave_pen'];
export const heavyIndustry = ['smelter','factory','red_factory','nanite_factory','foundry','coal_power','oil_power','fission_power','mass_driver'];
export const storageBuildings = ['shed','storage_yard','warehouse','bank','container_port','oil_depot'];
export const powerSources = ['coal_power','oil_power','fission_power'];
export const waterSources = ['water_tower','well'];

// Footprint in tiles. Anything not listed falls back to its category below.
const footprintTable = {
    // 1x1
    hut: [1,1], shed: [1,1], temple: [1,1], shrine: [1,1], bank: [1,1], well: [1,1],
    library: [1,1], oil_depot: [1,1], trade: [1,1], pylon: [1,1], conceal_ward: [1,1],
    meditation: [1,1], s_alter: [1,1], smokehouse: [1,1], silo: [1,1], mill: [1,1],
    windmill: [1,1], compost: [1,1], soul_well: [1,1], water_tower: [1,1], transmitters: [1,1],
    // 2x1
    cottage: [2,1], slave_pen: [2,1], lodge: [2,1], hospital: [2,1], boot_camp: [2,1],
    // 2x2
    basic_housing: [2,2], apartment: [2,2], garrison: [2,2], storage_yard: [2,2],
    warehouse: [2,2], casino: [2,2], banquet: [2,2], wardenclyffe: [2,2], biolab: [2,2],
    foundry: [2,2], smelter: [2,2], metal_refinery: [2,2], mine: [2,2], coal_mine: [2,2],
    lumber_yard: [2,2], sawmill: [2,2], rock_quarry: [2,2], cement_plant: [2,2],
    oil_power: [2,2], coal_power: [2,2], graveyard: [2,2], garage: [2,2],
    // 3x2
    factory: [3,2], red_factory: [3,2], nanite_factory: [3,2], university: [3,2],
    amphitheatre: [3,2], tourist_center: [3,2], g_factory: [3,2],
    // 3x3
    fission_power: [3,3], mass_driver: [3,3], spaceport: [3,3], world_collider: [3,3]
};

const categorySizes = {
    outskirts: [2,2], residential: [2,2], commercial: [2,2], science: [3,2],
    military: [2,2], trade: [2,2], industrial: [3,2], utility: [1,1]
};

// Places in the solar system and their relative size, used for docking space.
const regionSize = {
    spc_home: 0.6, spc_moon: 0.1, spc_red: 0.5, spc_hell: 0.4, spc_sun: 0.6,
    spc_gas: 1.25, spc_gas_moon: 0.2, spc_belt: 0.5, spc_dwarf: 0.5,
    spc_titan: 0.2, spc_enceladus: 0.1, spc_triton: 0.1, spc_kuiper: 0.5, spc_eris: 0.5
};

// Ships, drones and other vehicles that need room to park instead of Land.
const dockingRegion = {
    iron_ship: 'spc_belt', iridium_ship: 'spc_belt', elerium_ship: 'spc_belt',
    drone: 'spc_gas_moon', swarm_satellite: 'spc_sun',
    satellite: 'spc_home', gps: 'spc_home', nav_beacon: 'spc_home'
};

const noGrid = ['gift','food','lumber','stone','chrysotile','slaughter','slave_market','horseshoe','buy_land','info'];

export function crampedActive(){
    return !!(global.race && global.race['cramped']);
}

export function gridState(){
    if (!global.race){
        return { plots: 1, plot: 0, built: [], dust: [], conn: 0, done: false, day: 0, id: 1 };
    }
    if (!global.race['cramped_grid'] || typeof global.race.cramped_grid !== 'object'){
        global.race['cramped_grid'] = { plots: 1, plot: 0, built: [], dust: [], conn: 0, done: false, day: 0, id: 1 };
    }
    let st = global.race.cramped_grid;
    // The city that already stands when the challenge begins does not need to
    // be placed again: snapshot it as the starting point.
    if (!st.base || typeof st.base !== 'object'){
        st.base = {};
        Object.keys(global.city || {}).forEach(function(k){
            let c = global.city[k];
            if (c && typeof c.count === 'number'){
                st.base[k] = c.count;
            }
        });
    }
    if (!Array.isArray(st.built)){ st.built = []; }
    if (!Array.isArray(st.dust)){ st.dust = []; }
    if (typeof st.plots !== 'number' || st.plots < 1){ st.plots = 1; }
    if (st.plots > MAX_PLOTS){ st.plots = MAX_PLOTS; }
    if (typeof st.plot !== 'number' || st.plot < 0 || st.plot >= st.plots){ st.plot = 0; }
    if (typeof st.conn !== 'number'){ st.conn = 0; }
    if (typeof st.day !== 'number'){ st.day = 0; }
    if (typeof st.done !== 'boolean'){ st.done = false; }
    if (typeof st.id !== 'number'){ st.id = 1; }
    return st;
}

export function plotIndex(){
    return gridState().plot;
}

export function setPlot(i){
    let st = gridState();
    if (i >= 0 && i < st.plots){
        st.plot = i;
        return true;
    }
    return false;
}

export function buyPlotCost(){
    let st = gridState();
    let n = st.plots;
    return { Money: Math.round(50000 * Math.pow(2.2, n)), Stone: Math.round(8000 * Math.pow(2, n)), Cement: Math.round(1200 * Math.pow(1.8, n)) };
}

export function buyPlot(){
    let st = gridState();
    if (st.plots >= MAX_PLOTS){
        return false;
    }
    let cost = buyPlotCost();
    let ok = Object.keys(cost).every(function(res){
        return !global.resource[res] || global.resource[res].amount >= cost[res];
    });
    if (!ok){
        return false;
    }
    Object.keys(cost).forEach(function(res){
        if (global.resource[res]){
            global.resource[res].amount -= cost[res];
        }
    });
    st.plots++;
    st.plot = st.plots - 1;
    return true;
}

export function isUtility(key){
    return !!utilityTiles[key];
}

export function isShip(key){
    return !!dockingRegion[key];
}

export function needsGrid(key){
    return noGrid.indexOf(key) < 0 && !isUtility(key);
}

export function footprint(key){
    if (utilityTiles[key]){
        return [utilityTiles[key].w, utilityTiles[key].h];
    }
    if (footprintTable[key]){
        return footprintTable[key];
    }
    return [2,2];
}

export function footprintArea(key){
    let f = footprint(key);
    return f[0] * f[1];
}

function covers(e, x, y){
    return x >= e.x && x < e.x + e.w && y >= e.y && y < e.y + e.h;
}

export function entriesAt(plot, x, y, level){
    return gridState().built.filter(function(e){
        if (e.plot !== plot || !covers(e, x, y)){
            return false;
        }
        return typeof level === 'number' ? e.level === level : true;
    });
}

export function entryById(id){
    return gridState().built.filter(function(e){ return e.id === id; })[0] || false;
}

export function buildings(){
    return gridState().built.filter(function(e){ return !isUtility(e.key); });
}

export function usedCells(plot){
    let cells = {};
    gridState().built.forEach(function(e){
        if (e.plot !== plot || e.level !== 0){
            return;
        }
        for (let x = e.x; x < e.x + e.w; x++){
            for (let y = e.y; y < e.y + e.h; y++){
                cells[`${x},${y}`] = true;
            }
        }
    });
    return Object.keys(cells).length;
}

export function levelOccupied(plot, x, y, level){
    return entriesAt(plot, x, y, level).length > 0;
}

export function canPlace(key, plot, x, y, level){
    if (!crampedActive()){
        return { ok: false, reason: 'off' };
    }
    let st = gridState();
    if (plot >= st.plots){
        return { ok: false, reason: 'plot' };
    }
    let size = footprint(key);
    let w = size[0];
    let h = size[1];
    if (x < 0 || y < 0 || x + w > PLOT_W || y + h > PLOT_H){
        return { ok: false, reason: 'bounds' };
    }
    level = level || 0;
    if (level === 0){
        for (let cx = x; cx < x + w; cx++){
            for (let cy = y; cy < y + h; cy++){
                if (levelOccupied(plot, cx, cy, 0)){
                    return { ok: false, reason: 'occupied' };
                }
            }
        }
        return { ok: true, level: 0 };
    }
    let levels = [];
    for (let cx = x; cx < x + w; cx++){
        for (let cy = y; cy < y + h; cy++){
            let stack = entriesAt(plot, cx, cy);
            if (!stack.length){
                return { ok: false, reason: 'empty' };
            }
            levels.push(stack.reduce(function(m, e){ return Math.max(m, e.level); }, 0));
        }
    }
    let flat = levels.every(function(l){ return l === levels[0]; });
    if (!flat){
        return { ok: false, reason: 'uneven' };
    }
    let next = levels[0] + 1;
    if (next > MAX_LEVEL){
        return { ok: false, reason: 'height' };
    }
    for (let cx = x; cx < x + w; cx++){
        for (let cy = y; cy < y + h; cy++){
            if (levelOccupied(plot, cx, cy, next)){
                return { ok: false, reason: 'occupied' };
            }
        }
    }
    return { ok: true, level: next };
}

export function addEntry(key, plot, x, y, level, cost){
    let st = gridState();
    let size = footprint(key);
    let entry = {
        id: st.id++, key: key, plot: plot, x: x, y: y,
        w: size[0], h: size[1], level: level || 0,
        cost: cost || false, built: st.day
    };
    st.built.push(entry);
    return entry;
}

export function removeEntry(id){
    let st = gridState();
    let before = st.built.length;
    st.built = st.built.filter(function(e){ return e.id !== id; });
    return st.built.length < before;
}

// A demolished building raises dust: nearby housing loses morale for a while
// and a few people move away.
export function addDust(entry){
    let st = gridState();
    st.dust.push({ plot: entry.plot, x: entry.x, y: entry.y, w: entry.w, h: entry.h, day: st.day });
}

function near(plot, rect, other, range){
    for (let x = rect.x - range; x <= rect.x + rect.w - 1 + range; x++){
        for (let y = rect.y - range; y <= rect.y + rect.h - 1 + range; y++){
            if (covers(other, x, y)){
                return true;
            }
        }
    }
    return false;
}

function nearKey(entry, keys, range){
    return gridState().built.some(function(e){
        return e.key !== entry.key && keys.indexOf(e.key) >= 0 && near(entry.plot, entry, e, range);
    });
}

export function roadOk(entry){
    return nearKey(entry, ['road'], 1);
}

export function powerOk(entry){
    return nearKey(entry, ['power_line'].concat(powerSources), 3);
}

export function waterOk(entry){
    return nearKey(entry, ['water_pipe'].concat(waterSources), 3);
}

export function efficiency(entry){
    if (isUtility(entry.key)){
        return 1;
    }
    let e = 1;
    if (!roadOk(entry)){ e *= 0.75; }
    if (!powerOk(entry)){ e *= 0.5; }
    if (!waterOk(entry)){ e *= 0.5; }
    return e;
}

export function unserviced(){
    return buildings().filter(function(e){
        return !roadOk(e) || !powerOk(e) || !waterOk(e);
    }).length;
}

export function coverage(){
    let list = buildings();
    if (!list.length){
        return 1;
    }
    let total = list.reduce(function(sum, e){ return sum + efficiency(e); }, 0);
    return total / list.length;
}

export function storageTiles(){
    let tiles = 0;
    gridState().built.forEach(function(e){
        if (storageBuildings.indexOf(e.key) >= 0){
            tiles += e.w * e.h * (1 + Math.abs(e.level));
        }
    });
    return tiles;
}

export function unhappy(){
    let st = gridState();
    if (st.done){
        return { industry: 0, dust: 0, cap: 0 };
    }
    let industry = 0;
    buildings().forEach(function(e){
        if (heavyIndustry.indexOf(e.key) >= 0 && nearKey(e, housing, 2)){
            industry++;
        }
    });
    let cap = Math.min(20, industry * 10);
    if (industry >= 3){
        cap += 10;
    }
    let dust = 0;
    st.dust.forEach(function(d){
        if (st.day - d.day >= DUST_DAYS){
            return;
        }
        let hit = buildings().some(function(e){
            return housing.indexOf(e.key) >= 0 && near(d.plot, d, e, 2);
        });
        if (hit){ dust += 5; }
    });
    return { industry: industry, dust: dust, cap: cap + Math.min(20, dust) };
}

export function productionMult(){
    if (!crampedActive() || gridState().done){
        return 1;
    }
    return coverage();
}

export function storageMult(){
    if (!crampedActive() || gridState().done){
        return 1;
    }
    return Math.min(1, STORAGE_BASE + (storageTiles() * STORAGE_STEP));
}

export function moralePenalty(){
    if (!crampedActive()){
        return 0;
    }
    return unhappy().cap;
}

export function houseCount(){
    return buildings().filter(function(e){ return housing.indexOf(e.key) >= 0; }).length;
}

export function connectionCap(){
    return houseCount();
}

export function knowledgeBonus(){
    if (!crampedActive() || gridState().done){
        return 1;
    }
    return 1 + (gridState().conn * 0.01);
}

export function buyConnection(){
    let st = gridState();
    if (!crampedActive() || st.done || st.conn >= connectionCap()){
        return false;
    }
    if (global.resource.Money.amount < 5000){
        return false;
    }
    global.resource.Money.amount -= 5000;
    st.conn++;
    return true;
}

export function completionMet(){
    let list = buildings();
    if (list.length < GOAL_BUILDINGS){
        return false;
    }
    return list.every(function(e){
        return roadOk(e) && powerOk(e) && waterOk(e);
    });
}

export function placedCountOf(key){
    return gridState().built.filter(function(e){ return e.key === key; }).length;
}

// Buildings bought from the normal list that still need a tile.
export function unplacedCountOf(key){
    let have = global.city && global.city[key] && typeof global.city[key].count === 'number' ? global.city[key].count : 0;
    let base = gridState().base && typeof gridState().base[key] === 'number' ? gridState().base[key] : 0;
    return Math.max(0, have - base - placedCountOf(key));
}

export function firstUnplaced(){
    let keys = Object.keys(global.city || {});
    for (let i = 0; i < keys.length; i++){
        let k = keys[i];
        if (!global.city[k] || typeof global.city[k].count !== 'number' || global.city[k].count <= 0){
            continue;
        }
        if (needsGrid(k) && unplacedCountOf(k) > 0){
            return k;
        }
    }
    return false;
}

// The grid goal: 50 placed buildings, all fully serviced.
export function goalMet(){
    return gridState().done;
}

// Called once per game day.
export function crampedTick(){
    if (!crampedActive()){
        return;
    }
    let st = gridState();
    st.day++;
    st.dust = st.dust.filter(function(d){ return st.day - d.day < DUST_DAYS; });
    if (!st.done && completionMet()){
        st.done = true;
        return true;
    }
    return false;
}

// ---- Outer space -----------------------------------------------------------
// Every place has a plot for orbital structures (the Land Limit weights) and a
// separate dock for ships and satellites.

export function dockCap(region){
    let size = regionSize[region] || 0.3;
    return Math.max(4, Math.round((60 + (200 * size)) * 0.05));
}

export function dockRegionOf(key){
    return dockingRegion[key] || false;
}

export function dockUsed(region){
    let used = 0;
    if (!global.space){
        return 0;
    }
    Object.keys(dockingRegion).forEach(function(key){
        if (dockingRegion[key] === region && global.space[key] && typeof global.space[key].count === 'number'){
            used += global.space[key].count;
        }
    });
    return used;
}

export function dockFull(key){
    let region = dockRegionOf(key);
    if (!region){
        return false;
    }
    return dockUsed(region) >= dockCap(region);
}

export function dockSpace(){
    return Object.keys(regionSize).map(function(region){
        return { region: region, used: dockUsed(region), cap: dockCap(region) };
    });
}
