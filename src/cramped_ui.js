import { global } from './vars.js';
import { loc } from './locale.js';
import { actions, checkCityRequirements, payCosts, checkAffordable, drawCity } from './actions.js';
import { messageQueue, landInfo, adjustCosts } from './functions.js';
import { incrementStruct } from './space.js';
import {
    crampedActive, gridState, plotIndex, setPlot, buyPlotCost, buyPlot, isUtility, needsGrid, firstUnplaced,
    footprint, footprintArea, entriesAt, entryById, buildings, usedCells, canPlace, addEntry,
    removeEntry, addDust, roadOk, powerOk, waterOk, efficiency, unserviced, coverage, storageTiles,
    unhappy, productionMult, storageMult, moralePenalty, houseCount, connectionCap, knowledgeBonus,
    buyConnection, completionMet, utilityTiles, PLOT_W, PLOT_H, GOAL_BUILDINGS, dockSpace
} from './cramped.js';

// ---------------------------------------------------------------------------
// Cramped Quarters - grid panel for the City tab.
//
// The palette builds structures through the normal action cost and payment
// code, so prices, queue discount and Land costs stay exactly as elsewhere.
// Only placement is new: a structure is placed on a free footprint first.
// ---------------------------------------------------------------------------

let pending = false;
let selected = false;
let boardOpen = false;

function panel(){
    let p = $('#crampedPanel');
    if (!p.length){
        p = $('<div id="crampedPanel" class="cramped-panel"></div>')
            .css({
                position: 'fixed', top: '6%', left: '50%', transform: 'translateX(-50%)',
                width: 'min(1080px, 94vw)', maxHeight: '86vh', overflow: 'auto',
                background: '#1b1b22', border: '1px solid #4a4a5a', borderRadius: '8px',
                padding: '10px 12px', zIndex: 3000, boxShadow: '0 12px 48px #000'
            })
            .appendTo('body');
    }
    return p;
}

// A line in the resource sidebar: always there while the challenge runs, and
// the way back to the board at any time.
function sidebarEntry(){
    try {
        buildSidebarEntry();
    }
    catch (e){
        // The sidebar must never break the game loop.
    }
}

function buildSidebarEntry(){
    let host = $('#resources');
    if (!host.length){
        return;
    }
    let box = $('#gridResource');
    if (!box.length){
        box = $('<div id="gridResource" class="gridResource" role="button" tabindex="0"></div>')
            .css({ cursor: 'pointer', padding: '2px 4px' })
            .on('click', function(){ openCramped(false); })
            .appendTo(host);
    }
    box.html(`<span class="has-text-warning">${loc('grid_title')}</span> <span style="color:#b9b9c9">${loc('grid_sidebar',[buildings().length, GOAL_BUILDINGS, Math.round(coverage() * 100)])}</span>`);
}

export function openCramped(key){
    if (!crampedActive()){
        return;
    }
    if (key){
        pending = { key: key, utility: false, paid: true };
    }
    boardOpen = true;
    // Show the board before anything that could fail, so a message problem
    // can never leave it closed.
    drawCramped();
    if (key){
        try { messageQueue(loc('grid_pick_cell',[titleOf(key)]), 'info', false, ['progress']); } catch (e){}
    }
    if ($('#crampedPanel').is(':hidden')){
        boardOpen = false;
        pending = false;
    }
}

export function closeCramped(){
    boardOpen = false;
    pending = false;
    selected = false;
    $('#crampedPanel').hide();
}

function titleOf(key){
    let act = actions.city[key];
    if (!act){
        return key;
    }
    try {
        return typeof act.title === 'function' ? act.title() : act.title;
    }
    catch (e){
        return key;
    }
}

function costText(key, isUtil){
    let parts = [];
    if (isUtil){
        let cost = utilityTiles[key].cost;
        Object.keys(cost).forEach(function(res){
            parts.push(`${loc(`resource_${res}_name`)} ${cost[res]}`);
        });
        return parts.join(', ');
    }
    let act = actions.city[key];
    if (!act || !act.cost){
        return '';
    }
    let costs;
    try { costs = adjustCosts(act); } catch (e){ return ''; }
    Object.keys(costs).forEach(function(res){
        if (['Custom','Structs','Morale','Army','HellArmy','Troops','Bool'].indexOf(res) >= 0){
            return;
        }
        let val = 0;
        try { val = costs[res](); }
        catch (e){ val = 0; }
        if (val > 0){
            parts.push(`${loc(`resource_${res}_name`)} ${val.toLocaleString()}`);
        }
    });
    return parts.join(', ');
}

function chargeUtility(key){
    let cost = utilityTiles[key].cost;
    let ok = Object.keys(cost).every(function(res){
        return global.resource[res] && global.resource[res].amount >= cost[res];
    });
    if (!ok){
        return false;
    }
    Object.keys(cost).forEach(function(res){
        global.resource[res].amount -= cost[res];
    });
    return true;
}

function cellColour(entry){
    if (!crampedActive()){
        return '#ccc';
    }
    if (!entry){
        return '#28282e';
    }
    if (entry.key === 'road'){ return '#5a5a60'; }
    if (entry.key === 'power_line'){ return '#c8a54a'; }
    if (entry.key === 'water_pipe'){ return '#4a7fc8'; }
    let eff = efficiency(entry);
    if (eff >= 1){ return '#3f8f52'; }
    if (eff >= 0.5){ return '#8f7f2f'; }
    return '#8f3f3f';
}

const flags = { road: false, power_line: false, water_pipe: false };
const districts = ['grid_district_1','grid_district_2','grid_district_3','grid_district_4'];

function districtName(i){
    return loc(districts[i] || districts[0]);
}

function gradeOf(score){
    if (score >= 90){ return loc('grid_grade_a'); }
    if (score >= 75){ return loc('grid_grade_b'); }
    if (score >= 60){ return loc('grid_grade_c'); }
    if (score >= 40){ return loc('grid_grade_d'); }
    if (score >= 20){ return loc('grid_grade_e'); }
    return loc('grid_grade_f');
}

// A single number for how pleasant the quarter is: services minus the
// nuisances the player created (industry next to homes, demolition dust).
function liveability(){
    let eff = coverage();
    let bad = unhappy();
    let score = Math.round(eff * 100) - Math.min(60, bad.cap) - Math.min(20, bad.dust);
    score = Math.max(0, Math.min(100, score));
    return { score: score, grade: gradeOf(score), mood: bad };
}

function moodText(){
    let bad = unhappy();
    if (bad.cap >= 20){ return loc('grid_mood_choking'); }
    if (bad.cap > 0 || bad.dust > 0){ return loc('grid_mood_smoggy'); }
    return loc('grid_mood_healthy');
}

// Site, land and building materials, kept in the panel's side column.
function siteHtml(){
    let land = landInfo('city');
    let hold = [];
    ['Stone','Lumber','Cement','Money'].forEach(function(res){
        if (global.resource[res]){
            hold.push(`${loc(`resource_${res}_name`)} ${Math.floor(global.resource[res].amount).toLocaleString()}`);
        }
    });
    return `<div class="crq-site" style="font-size:12px;padding:6px 8px;margin-bottom:6px;background:#20202a;border:1px solid #3a3a48;border-radius:4px">
        <div>${loc('grid_site',[land.used, land.total, usedCells(plotIndex()), PLOT_W * PLOT_H])}</div>
        <div style="color:#b9b9c9">${hold.join(' · ')}</div>
    </div>`;
}

function legendHtml(){
    let chip = function(colour, text){
        return `<span style="display:inline-block;width:10px;height:10px;background:${colour};border:1px solid #14141a;margin-right:4px;vertical-align:middle"></span>${text}`;
    };
    return `<div class="crq-legend" style="font-size:11px;color:#b9b9c9;margin-top:4px;line-height:18px">
        ${chip('#5a5a60', loc('grid_road'))} ${chip('#c8a54a', loc('grid_power_line'))} ${chip('#4a7fc8', loc('grid_water_pipe'))}
        ${chip('#3f8f52', loc('grid_legend_ok'))} ${chip('#8f7f2f', loc('grid_legend_partial'))} ${chip('#8f3f3f', loc('grid_legend_bad'))}
    </div>`;
}

function placedCount(key){
    return gridState().built.filter(function(e){ return e.key === key; }).length;
}

// Buildings bought from the normal city list still need a tile. They show up
// here until placed, so a purchase always leads back to the grid.
function unplacedCount(key){
    let have = global.city && global.city[key] && typeof global.city[key].count === 'number' ? global.city[key].count : 0;
    return Math.max(0, have - placedCount(key));
}

function gridHtml(){
    let st = gridState();
    let plot = plotIndex();
    let cells = [];
    for (let y = 0; y < PLOT_H; y++){
        for (let x = 0; x < PLOT_W; x++){
            let stack = entriesAt(plot, x, y);
            stack.sort(function(a, b){ return a.level - b.level; });
            let top = stack.length ? stack[stack.length - 1] : false;
            let mark = '';
            if (top){
                if (top.key === 'road'){ mark = '≡'; }
                else if (top.key === 'power_line'){ mark = 'P'; }
                else if (top.key === 'water_pipe'){ mark = 'W'; }
                else { mark = top.level ? String(top.level) : '▪'; }
            }
            cells.push(`<div class="crq-cell" data-x="${x}" data-y="${y}" title="${top ? titleOf(top.key) : loc('grid_empty')}" style="width:16px;height:16px;background:${cellColour(top)};border:1px solid #14141a;color:#fff;font-size:10px;line-height:16px;text-align:center;cursor:pointer">${mark}</div>`);
        }
    }
    return `<div class="crq-board" style="display:grid;grid-template-columns:repeat(${PLOT_W},16px);gap:0;width:${PLOT_W * 16}px">${cells.join('')}</div>`;
}

function paletteHtml(){
    let rows = [];
    let keys = Object.keys(actions.city).filter(function(key){
        try {
            if (!needsGrid(key)){ return false; }
            if (key.startsWith('land_') || key.startsWith('inf_')){ return false; }
            let act = actions.city[key];
            if (!act || !act.cost){ return false; }
            return checkCityRequirements(key);
        }
        catch (e){ return false; }
    });
    keys.forEach(function(key){
      try {
        let size = footprint(key);
        let active = pending && pending.key === key && !pending.utility;
        let open = unplacedCount(key);
        rows.push(`<button class="crq-pal${active ? ' is-active' : ''}" data-key="${key}" style="display:block;width:100%;text-align:left;margin:2px 0;padding:4px 6px;background:${active ? '#4a5fc8' : '#2a2a33'};color:#fff;border:1px solid #55555f;border-radius:4px;cursor:pointer">
            <strong>${titleOf(key)}</strong> <span style="color:#bdbdd0">${size[0]}x${size[1]}</span>${open > 0 ? ` <span class="has-text-warning">${loc('grid_place_unplaced',[open])}</span>` : ''}<br><span style="font-size:11px;color:#c9c9d4">${costText(key, false)}</span></button>`);
      }
      catch (e){
        // One odd building must not take the whole board down.
      }
    });
    if (!rows.length){
        rows.push(`<div class="has-text-grey">${loc('grid_no_buildings')}</div>`);
    }
    return rows.join('');
}

function spaceHtml(){
    let rows = dockSpace().filter(function(r){ return global.space && global.space[r.region] ? true : false; });
    if (!rows.length){ return ''; }
    let html = rows.map(function(r){
        let land = landInfo(r.region);
        return `<div style="font-size:12px">${loc(`space_${r.region.replace('spc_','')}_info_name`)}: ${loc('grid_dock',[r.used, r.cap])} · ${loc('grid_land',[land.used, land.total])}</div>`;
    }).join('');
    return `<div class="crq-space" style="margin-top:8px">${html}</div>`;
}

function drawBoard(){
    sidebarEntry();
    let p = panel();
    if (!crampedActive()){
        p.empty();
        p.hide();
        return;
    }
    if (!boardOpen && !pending){
        p.hide();
        return;
    }
    p.show();
    let st = gridState();
    let unh = unhappy();
    let plots = [];
    for (let i = 0; i < st.plots; i++){
        plots.push(`<button class="crq-plot" data-plot="${i}" style="padding:2px 8px;margin-right:4px;background:${i === st.plot ? '#4a5fc8' : '#2a2a33'};color:#fff;border:1px solid #55555f;border-radius:4px;cursor:pointer">${loc('grid_plot_named',[districtName(i), usedCells(i), PLOT_W * PLOT_H])}</button>`);
    }
    if (st.plots < 4){
        let cost = buyPlotCost();
        let txt = Object.keys(cost).map(function(r){ return `${loc(`resource_${r}_name`)} ${cost[r].toLocaleString()}`; }).join(', ');
        plots.push(`<button class="crq-buy-plot" style="padding:2px 8px;background:#2a5a33;color:#fff;border:1px solid #55555f;border-radius:4px;cursor:pointer">${loc('grid_buy_plot')} (${txt})</button>`);
    }
    p.html(`
        <div class="crq-head" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
            <h3 class="name has-text-warning" style="margin:0">${loc('grid_title')}</h3>
            <div>${plots.join('')} <button class="crq-close" style="margin-left:6px;padding:0 8px;background:#40262a;color:#fff;border:1px solid #55555f;border-radius:4px;cursor:pointer">✕</button></div>
        </div>
        <div class="crq-status" style="font-size:12px;margin-bottom:6px">
            ${loc('grid_status',[buildings().length, GOAL_BUILDINGS, Math.round(coverage() * 100), storageTiles(), Math.round(storageMult() * 100), unh.cap])}
            <div>${loc('grid_liveability',[liveability().grade, liveability().score])} <span style="color:#8f8f9f">${moodText()}</span></div>
            ${unh.cap > 0 ? `<div class="has-text-danger">${loc('grid_unhappy',[unh.industry, unh.dust])}</div>` : ''}
            ${st.done ? `<div class="has-text-success">${loc('grid_done')}</div>` : ''}
            <div style="color:#6f6f80;font-size:11px">${loc('grid_diag',[crampedActive() ? 1 : 0, buildings().length, unplacedCount('shed') > -1 ? Object.keys(global.city || {}).filter(function(k){ return unplacedCount(k) > 0; }).length : 0])}</div>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
            <div>${siteHtml()}${gridHtml()}${legendHtml()}</div>
            <div class="crq-side" style="width:260px;max-height:420px;overflow:auto">
                <div class="crq-land" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;padding:4px 6px;background:#20202a;border:1px solid #3a3a48;border-radius:4px;font-size:12px">
                    <span>${loc('grid_land_row',[landInfo('city').used, landInfo('city').total])}</span>
                    <button class="crq-buy-plot" title="${loc('grid_buy_plot')}" style="padding:0 7px;background:#2a5a33;color:#fff;border:1px solid #55555f;border-radius:4px;cursor:pointer;font-weight:bold">+</button>
                </div>
                <div style="margin-bottom:6px;font-size:12px;color:#c9c9d4">${loc('grid_hint')}</div>
                <div style="margin-bottom:6px">
                    <button class="crq-util" data-key="road" style="padding:4px 6px;margin:2px;background:#2a2a33;color:#fff;border:1px solid #55555f;border-radius:4px;cursor:pointer">${loc('grid_road')} (${costText('road', true)})</button>
                    <button class="crq-util" data-key="power_line" style="padding:4px 6px;margin:2px;background:#2a2a33;color:#fff;border:1px solid #55555f;border-radius:4px;cursor:pointer">${loc('grid_power_line')} (${costText('power_line', true)})</button>
                    <button class="crq-util" data-key="water_pipe" style="padding:4px 6px;margin:2px;background:#2a2a33;color:#fff;border:1px solid #55555f;border-radius:4px;cursor:pointer">${loc('grid_water_pipe')} (${costText('water_pipe', true)})</button>
                </div>
                <div class="crq-palette">${paletteHtml()}</div>
                <div style="margin-top:8px">
                    <button class="crq-conn" style="padding:4px 6px;background:#2a5a33;color:#fff;border:1px solid #55555f;border-radius:4px;cursor:pointer">${loc('grid_connection',['5,000', connectionCap(), gridState().conn])}</button>
                    <button class="crq-demolish" style="padding:4px 6px;background:#5a2a2a;color:#fff;border:1px solid #55555f;border-radius:4px;cursor:pointer">${loc('grid_demolish')}</button>
                    <button class="crq-stack" style="padding:4px 6px;background:#2a3a5a;color:#fff;border:1px solid #55555f;border-radius:4px;cursor:pointer">${loc('grid_stack')}</button>
                </div>
                ${spaceHtml()}
            </div>
        </div>
    `);
    bind();
}

// A drawing error must never leave the board silently closed: report it in
// the message log and let the next attempt try again.
export function drawCramped(){
    try {
        drawBoard();
    }
    catch (e){
        boardOpen = false;
        pending = false;
        try { $('#crampedPanel').hide(); } catch (e2){}
        try { messageQueue(loc('grid_draw_error',[e && e.message ? e.message : String(e)]), 'danger', false, ['major_events']); } catch (e3){}
    }
}

function bind(){
    let p = panel();
    p.find('.crq-plot').off('click').on('click', function(){
        setPlot(parseInt($(this).attr('data-plot'), 10));
        selected = false;
        drawCramped();
    });
    p.find('.crq-buy-plot').off('click').on('click', function(){
        if (buyPlot()){
            messageQueue(loc('grid_plot_bought'), 'success', false, ['progress']);
            messageQueue(loc('grid_district_open',[districtName(gridState().plots - 1)]), 'info', false, ['progress']);
        }
        else {
            messageQueue(loc('grid_plot_cost'), 'danger', false, ['progress']);
        }
        drawCramped();
    });
    p.find('.crq-util').off('click').on('click', function(){
        pending = { key: $(this).attr('data-key'), utility: true };
        selected = false;
        messageQueue(loc('grid_pick_cell',[loc(`grid_${pending.key}`)]), 'info', false, ['progress']);
        drawCramped();
    });
    p.find('.crq-pal').off('click').on('click', function(){
        let palKey = $(this).attr('data-key');
        pending = { key: palKey, utility: false, paid: unplacedCount(palKey) > 0 };
        selected = false;
        messageQueue(loc('grid_pick_cell',[titleOf(pending.key)]), 'info', false, ['progress']);
        drawCramped();
    });
    p.find('.crq-demolish').off('click').on('click', function(){
        demolishSelected();
    });
    p.find('.crq-close').off('click').on('click', function(){
        closeCramped();
    });
    p.find('.crq-stack').off('click').on('click', function(){
        stackSelected();
    });
    p.find('.crq-conn').off('click').on('click', function(){
        if (buyConnection()){
            messageQueue(loc('grid_conn_bought'), 'success', false, ['progress']);
        }
        else {
            messageQueue(loc('grid_conn_fail'), 'danger', false, ['progress']);
        }
        drawCramped();
    });
    p.find('.crq-cell').off('click').on('click', function(){
        let x = parseInt($(this).attr('data-x'), 10);
        let y = parseInt($(this).attr('data-y'), 10);
        let plot = plotIndex();
        if (pending){
            build(pending, plot, x, y);
        }
        else {
            let stack = entriesAt(plot, x, y);
            stack.sort(function(a, b){ return a.level - b.level; });
            selected = stack.length ? stack[stack.length - 1] : false;
            if (selected){
                messageQueue(loc('grid_selected',[titleOf(selected.key), Math.round(efficiency(selected) * 100)]), 'info', false, ['progress']);
            }
            drawCramped();
        }
    });
}

function build(pendingItem, plot, x, y){
    let key = pendingItem.key;
    let res = canPlace(key, plot, x, y, 0);
    if (!res.ok){
        messageQueue(loc(`grid_err_${res.reason}`), 'danger', false, ['progress']);
        return false;
    }
    if (pendingItem.paid){
        addEntry(key, plot, x, y, 0, true);
        messageQueue(loc('grid_placed',[titleOf(key)]), 'info', false, ['progress']);
        pending = false;
        boardOpen = false;
        drawCramped();
        drawCity();
        return true;
    }
    if (pendingItem.utility){
        if (!chargeUtility(key)){
            messageQueue(loc('grid_err_cost'), 'danger', false, ['progress']);
            return false;
        }
        addEntry(key, plot, x, y, 0, true);
        messageQueue(loc('grid_placed',[loc(`grid_${key}`)]), 'info', false, ['progress']);
        if (flags[key] === false){
            flags[key] = true;
            messageQueue(loc(`grid_first_${key}`), 'success', false, ['progress']);
        }
        pending = false;
        drawCramped();
        return true;
    }
    let act = actions.city[key];
    if (!act || !checkCityRequirements(key)){
        messageQueue(loc('grid_err_reqs'), 'danger', false, ['progress']);
        return false;
    }
    if (!checkAffordable(act)){
        messageQueue(loc('grid_err_cost'), 'danger', false, ['progress']);
        return false;
    }
    if (!payCosts(act)){
        messageQueue(loc('grid_err_cost'), 'danger', false, ['progress']);
        return false;
    }
    addEntry(key, plot, x, y, 0, false);
    incrementStruct(key, 'city');
    messageQueue(loc('grid_placed',[titleOf(key)]), 'info', false, ['progress']);
    pending = false;
    drawCramped();
    return true;
}

export function demolishSelected(){
    if (!selected){
        return false;
    }
    let entry = entryById(selected.id);
    if (!entry){
        return false;
    }
    removeEntry(entry.id);
    if (!isUtility(entry.key) && global.city[entry.key]){
        global.city[entry.key].count = Math.max(0, (global.city[entry.key].count || 0) - 1);
        if (typeof global.city[entry.key].on === 'number' && global.city[entry.key].on > global.city[entry.key].count){
            global.city[entry.key].on = global.city[entry.key].count;
        }
    }
    addDust(entry);
    let st = gridState();
    let pop = global.resource[global.race.species];
    let left = 0;
    if (pop && pop.amount > 10){
        left = Math.min(3, Math.max(1, Math.round(pop.amount * 0.005)));
        pop.amount -= left;
        global.civic[global.civic.d_job].workers += left;
    }
    messageQueue(loc('grid_demolished',[titleOf(entry.key), left]), 'warning', false, ['progress']);
    selected = false;
    drawCramped();
    return true;
}

export function stackSelected(){
    if (!selected){
        return false;
    }
    let entry = entryById(selected.id);
    if (!entry || entry.level >= 5){
        return false;
    }
    let res = canPlace(entry.key, entry.plot, entry.x, entry.y, entry.level + 1);
    if (!res.ok){
        messageQueue(loc(`grid_err_${res.reason}`), 'danger', false, ['progress']);
        return false;
    }
    let act = actions.city[entry.key];
    let mult = Math.pow(2, res.level);
    if (act && act.cost){
        let costs = adjustCosts(act);
        let canPay = Object.keys(costs).every(function(r){
            if (['Custom','Structs','Morale','Army','HellArmy','Troops','Bool'].indexOf(r) >= 0){ return true; }
            let val = 0;
            try { val = costs[r]() * mult; } catch (e){ val = 0; }
            return !global.resource[r] || global.resource[r].amount >= val;
        });
        if (!canPay){
            messageQueue(loc('grid_err_cost'), 'danger', false, ['progress']);
            return false;
        }
        Object.keys(costs).forEach(function(r){
            if (['Custom','Structs','Morale','Army','HellArmy','Troops','Bool'].indexOf(r) >= 0){ return; }
            let val = 0;
            try { val = costs[r]() * mult; } catch (e){ val = 0; }
            if (global.resource[r]){ global.resource[r].amount -= val; }
        });
    }
    addEntry(entry.key, entry.plot, entry.x, entry.y, res.level, false);
    incrementStruct(entry.key, 'city');
    messageQueue(loc('grid_stacked',[titleOf(entry.key), res.level + 1]), 'info', false, ['progress']);
    selected = false;
    drawCramped();
    return true;
}

// Buying a city building goes through its action; wrap each one so the board
// opens the moment that purchase lands, without waiting for a timer.
function hookActions(){
    if (!actions || !actions.city){
        return;
    }
    Object.keys(actions.city).forEach(function(key){
        let act = actions.city[key];
        if (!act || typeof act.action !== 'function' || act.__crqHooked){
            return;
        }
        let orig = act.action;
        act.action = function(args){
            let room = global.city && global.city[key] ? (global.city[key].count || 0) : 0;
            let out = orig.call(this, args);
            let now = global.city && global.city[key] ? (global.city[key].count || 0) : 0;
            if (crampedActive() && now > room){
                openCramped(key);
            }
            return out;
        };
        act.__crqHooked = true;
    });
}

hookActions();
setInterval(hookActions, 3000);

// The interval also catches purchases made by other paths and keeps the
// sidebar line up to date.
setInterval(function(){
    if (!crampedActive()){
        return;
    }
    sidebarEntry();
    // Repair a board that should be open but is not.
    if (boardOpen && $('#crampedPanel').length && $('#crampedPanel').is(':hidden')){
        drawCramped();
    }
    if (!boardOpen && !pending){
        let key = firstUnplaced();
        if (key){
            openCramped(key);
        }
    }
}, 1200);
