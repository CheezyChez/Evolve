import { global } from './vars.js';
import { loc } from './locale.js';
import { actions, checkCityRequirements, payCosts, checkAffordable } from './actions.js';
import { messageQueue, landInfo, adjustCosts } from './functions.js';
import { incrementStruct } from './space.js';
import {
    crampedActive, gridState, plotIndex, setPlot, buyPlotCost, buyPlot, isUtility, needsGrid,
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

function panel(){
    let p = $('#crampedPanel');
    if (!p.length){
        p = $('<div id="crampedPanel" class="cramped-panel"></div>');
        if ($('#city').length){
            p.insertAfter('#city');
        }
        else {
            p.appendTo('#cityArea, #main, body');
        }
    }
    return p;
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
    let costs = adjustCosts(act);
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
        if (!needsGrid(key)){ return false; }
        if (key.startsWith('land_') || key.startsWith('inf_')){ return false; }
        let act = actions.city[key];
        if (!act || !act.cost){ return false; }
        return checkCityRequirements(key);
    });
    keys.forEach(function(key){
        let size = footprint(key);
        let active = pending && pending.key === key && !pending.utility;
        rows.push(`<button class="crq-pal${active ? ' is-active' : ''}" data-key="${key}" style="display:block;width:100%;text-align:left;margin:2px 0;padding:4px 6px;background:${active ? '#4a5fc8' : '#2a2a33'};color:#fff;border:1px solid #55555f;border-radius:4px;cursor:pointer">
            <strong>${titleOf(key)}</strong> <span style="color:#bdbdd0">${size[0]}x${size[1]}</span><br><span style="font-size:11px;color:#c9c9d4">${costText(key, false)}</span></button>`);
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

export function drawCramped(){
    let p = panel();
    if (!crampedActive()){
        p.empty();
        p.hide();
        return;
    }
    p.show();
    let st = gridState();
    let unh = unhappy();
    let plots = [];
    for (let i = 0; i < st.plots; i++){
        plots.push(`<button class="crq-plot" data-plot="${i}" style="padding:2px 8px;margin-right:4px;background:${i === st.plot ? '#4a5fc8' : '#2a2a33'};color:#fff;border:1px solid #55555f;border-radius:4px;cursor:pointer">${loc('grid_plot',[i + 1, usedCells(i), PLOT_W * PLOT_H])}</button>`);
    }
    if (st.plots < 4){
        let cost = buyPlotCost();
        let txt = Object.keys(cost).map(function(r){ return `${loc(`resource_${r}_name`)} ${cost[r].toLocaleString()}`; }).join(', ');
        plots.push(`<button class="crq-buy-plot" style="padding:2px 8px;background:#2a5a33;color:#fff;border:1px solid #55555f;border-radius:4px;cursor:pointer">${loc('grid_buy_plot')} (${txt})</button>`);
    }
    p.html(`
        <div class="crq-head" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
            <h3 class="name has-text-warning" style="margin:0">${loc('grid_title')}</h3>
            <div>${plots.join('')}</div>
        </div>
        <div class="crq-status" style="font-size:12px;margin-bottom:6px">
            ${loc('grid_status',[buildings().length, GOAL_BUILDINGS, Math.round(coverage() * 100), storageTiles(), Math.round(storageMult() * 100), unh.cap])}
            ${unh.cap > 0 ? `<div class="has-text-danger">${loc('grid_unhappy',[unh.industry, unh.dust])}</div>` : ''}
            ${st.done ? `<div class="has-text-success">${loc('grid_done')}</div>` : ''}
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
            <div>${gridHtml()}</div>
            <div class="crq-side" style="width:260px;max-height:420px;overflow:auto">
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
        pending = { key: $(this).attr('data-key'), utility: false };
        selected = false;
        messageQueue(loc('grid_pick_cell',[titleOf(pending.key)]), 'info', false, ['progress']);
        drawCramped();
    });
    p.find('.crq-demolish').off('click').on('click', function(){
        demolishSelected();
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
    if (pendingItem.utility){
        if (!chargeUtility(key)){
            messageQueue(loc('grid_err_cost'), 'danger', false, ['progress']);
            return false;
        }
        addEntry(key, plot, x, y, 0, true);
        messageQueue(loc('grid_placed',[loc(`grid_${key}`)]), 'info', false, ['progress']);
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
