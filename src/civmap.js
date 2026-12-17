import { global } from './vars.js';
import { loc } from './locale.js';
import { vBind, clearElement, landInfo, landWeight, isLandBuilding } from './functions.js';
import { actions } from './actions.js';
import { races } from './races.js';

// Expansion: Civilization Map tab. Shows every building you own, sorted into city sectors on your home planet,
// with sub-tabs for each region of space (planets, moons, systems, Hell, Tau Ceti and Eden).

const sectorColors = {
    residential: '#4caf50',
    commercial: '#ffb300',
    science: '#42a5f5',
    military: '#ef5350',
    industrial: '#a1887f',
    utility: '#26c6da',
    trade: '#ab47bc',
    outskirts: '#9ccc65',
    other: '#9e9e9e'
};

const sectorOrder = ['residential','commercial','trade','science','industrial','utility','military','outskirts','other'];

const sectorIcons = {
    residential: '<path d="M3 11 L12 3 L21 11 V21 H15 V15 H9 V21 H3 Z"/>',
    commercial: '<path d="M3 9 L5 3 H19 L21 9 Z M4 10 H20 V21 H14 V15 H10 V21 H4 Z"/>',
    trade: '<path d="M3 7 L12 3 L21 7 V17 L12 21 L3 17 Z M12 11 L3 7 M12 11 L21 7 M12 11 V21" stroke-width="1.5" stroke="currentColor" fill-opacity="0.35"/>',
    science: '<path d="M9 3 H15 V9 L20 19 Q21 21 19 21 H5 Q3 21 4 19 L9 9 Z"/>',
    industrial: '<path d="M2 21 V11 L8 7 V11 L14 7 V11 L18 9 V3 H21 V21 Z"/>',
    utility: '<path d="M13 2 L4 14 H11 L10 22 L20 9 H13 Z"/>',
    military: '<path d="M12 2 L20 5 V11 Q20 18 12 22 Q4 18 4 11 V5 Z"/>',
    outskirts: '<path d="M12 2 L19 13 H15 L20 20 H13 V23 H11 V20 H4 L9 13 H5 Z"/>',
    other: '<circle cx="12" cy="12" r="8"/>'
};

function sectorIcon(sector, size = 18){
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" style="vertical-align: middle; margin-right: 0.35rem; color: ${sectorColors[sector]}" fill="${sectorColors[sector]}">${sectorIcons[sector]}</svg>`;
}

// The space-like groups, in the order they appear as sub-tabs.
const groups = [
    { key: 'space', store: 'space', label: () => loc('tab_space'), color: '#64b5f6' },
    { key: 'interstellar', store: 'interstellar', label: () => loc('tab_interstellar'), color: '#ba68c8' },
    { key: 'galaxy', store: 'galaxy', label: () => loc('tab_galactic'), color: '#7986cb' },
    { key: 'portal', store: 'portal', label: () => loc('tab_portal'), color: '#e53935' },
    { key: 'tauceti', store: 'tauceti', label: () => loc('tab_tauceti'), color: '#ffb74d' },
    { key: 'eden', store: 'eden', label: () => loc('tab_eden'), color: '#fff176' }
];

function readText(v){
    try {
        let t = typeof v === 'function' ? v() : v;
        return typeof t === 'string' ? t.replace(/<[^>]*>/g, '') : '';
    }
    catch {
        return '';
    }
}

function countOf(store, key){
    let st = store ? store[key] : false;
    if (st && typeof st === 'object' && typeof st.count === 'number' && st.count > 0){
        return { count: st.count, on: typeof st.on === 'number' ? st.on : false };
    }
    return false;
}

function hashColor(str){
    let h = 0;
    for (let i = 0; i < str.length; i++){
        h = (h * 31 + str.charCodeAt(i)) % 360;
    }
    return `hsl(${h}, 55%, 55%)`;
}

function planetGlyph(key, color, size = 22){
    let ring = /gas|belt|titan|kuiper|ring|eris|triton/.test(key);
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" style="vertical-align: middle; margin-right: 0.35rem;">
        <circle cx="12" cy="12" r="7" fill="${color}"/>
        <circle cx="9.5" cy="9.5" r="2.5" fill="#ffffff" fill-opacity="0.25"/>
        ${ring ? `<ellipse cx="12" cy="12" rx="11" ry="3.5" fill="none" stroke="${color}" stroke-width="1.5" transform="rotate(-20 12 12)"/>` : ''}
    </svg>`;
}

// Each building gets a row of small blocks, one per building (scaled down past 50) so big sectors look big.
function blocks(count, color){
    let n = count <= 50 ? count : Math.min(80, 50 + Math.floor(Math.log10(count) * 10));
    let out = '';
    for (let i = 0; i < n; i++){
        out += `<span style="display: inline-block; width: 7px; height: 7px; margin: 1px; border-radius: 1px; background: ${color};"></span>`;
    }
    return out;
}

function homeName(){
    try {
        return races[global.race.species].home;
    }
    catch {
        return loc('tab_city1');
    }
}


// Visual city: every building drawn as its own little silhouette, grouped into districts with roads between them.
const glyphs = {
    house: '<path d="M2 8 L8 2 L14 8 V15 H10 V11 H6 V15 H2 Z"/>',
    tower: '<path d="M4 15 V4 L8 1 L12 4 V15 Z M6 6 H7 V8 H6 Z M9 6 H10 V8 H9 Z M6 10 H7 V12 H6 Z M9 10 H10 V12 H9 Z" fill-rule="evenodd"/>',
    dome: '<path d="M1 15 V11 A7 7 0 0 1 15 11 V15 Z M7.5 1 H8.5 V4 H7.5 Z"/>',
    factory: '<path d="M1 15 V7 L5 4 V7 L9 4 V7 L11 6 V1 H14 V15 Z"/>',
    farm: '<path d="M1 6 H15 V15 H1 Z M1 9 H15 M1 12 H15" stroke="#00000055" stroke-width="1"/><path d="M5 6 L8 2 L11 6 Z"/>',
    crate: '<path d="M2 4 H14 V15 H2 Z M2 4 L14 15 M14 4 L2 15" stroke="#00000055" stroke-width="1"/>',
    tree: '<path d="M8 1 L14 11 H9 V15 H7 V11 H2 Z"/>',
    shield: '<path d="M8 1 L14 3 V8 Q14 13 8 15 Q2 13 2 8 V3 Z"/>',
    bolt: '<path d="M9 1 L3 9 H7 L6 15 L13 6 H9 Z"/>',
    temple: '<path d="M1 5 L8 1 L15 5 Z M2 6 H14 V7 H2 Z M3 8 H5 V13 H3 Z M7 8 H9 V13 H7 Z M11 8 H13 V13 H11 Z M1 13 H15 V15 H1 Z"/>',
    derrick: '<path d="M8 1 L13 15 H11 L8 6 L5 15 H3 Z M5 10 H11 V11 H5 Z"/>',
    flask: '<path d="M6 1 H10 V5 L14 13 Q15 15 13 15 H3 Q1 15 2 13 L6 5 Z"/>',
    ship: '<path d="M1 10 H15 L12 15 H4 Z M7 2 V10 H8 V2 Z M8 3 L13 8 H8 Z"/>',
    coin: '<circle cx="8" cy="8" r="6.5"/><path d="M7 4 H9 V12 H7 Z" fill="#00000055"/>'
};

function glyphFor(key, sector){
    let rules = [
        [/housing|cottage|apartment|lodge|hut|nest|burrow|habitat|living|condo|hovel/, 'house'],
        [/farm|mill|silo|grain|smokehouse|garden|compost|soul_well|slave_pen/, 'farm'],
        [/shed|storage|warehouse|depot|silo|vault|crate/, 'crate'],
        [/bank|casino|market|trade|tourist|exchange/, 'coin'],
        [/temple|shrine|church|cathedral|ziggurat|amphitheatre|colosseum|monument/, 'temple'],
        [/university|library|wardenclyffe|biolab|lab|school|observ/, 'flask'],
        [/garrison|barracks|boot_camp|fort|watch|tower|hospital/, 'shield'],
        [/power|reactor|coal_power|oil_power|fission|mill_power|windmill|solar|wind/, 'bolt'],
        [/mine|quarry|oil_well|well|pump|drill|extractor/, 'derrick'],
        [/factory|foundry|smelter|refinery|plant|forge|cement|sawmill|lumber_yard|metal/, 'factory'],
        [/wharf|harbor|port|dock|boat/, 'ship'],
        [/tree|grove|forest|nursery|park|sanctuary/, 'tree'],
        [/dome|dorm|arcology|skyscraper|spire|apartment/, 'tower']
    ];
    for (let i = 0; i < rules.length; i++){
        if (rules[i][0].test(key)){
            return glyphs[rules[i][1]];
        }
    }
    let bySector = { residential: 'house', commercial: 'coin', trade: 'crate', science: 'flask', industrial: 'factory', utility: 'bolt', military: 'shield', outskirts: 'tree', other: 'dome' };
    return glyphs[bySector[sector] || 'dome'];
}

function shade(hex, idx){
    // Same sector colour family, a different lightness for each building type so they can be told apart.
    let n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    let f = [1, 0.75, 1.25, 0.6, 1.4, 0.9, 1.15][idx % 7];
    let c = v => Math.max(0, Math.min(255, Math.round(v * f)));
    return `rgb(${c(r)},${c(g)},${c(b)})`;
}

const visualCap = 60;     // most pictures drawn for one building type (the legend still shows the full count)
const cell = 18;          // size of one plot in pixels
const plotCols = 14;      // plots across one district

// Placements are saved in the run (global.race.cmap) so buildings stay where they were put:
// each new building takes a random free plot, a demolished one frees the newest plot of its type.
function placeState(){
    if (!global.race['cmap'] || typeof global.race.cmap !== 'object'){
        global.race['cmap'] = {};
    }
    return global.race.cmap;
}

function syncPlots(sector, list, capacity){
    let st = placeState();
    let spots = Array.isArray(st[sector]) ? st[sector] : [];
    let want = {};
    list.forEach(b => { want[b.key] = Math.min(b.count, visualCap); });
    // Remove spots for buildings that were demolished (newest first).
    let have = {};
    for (let i = spots.length - 1; i >= 0; i--){
        let k = spots[i][2];
        have[k] = (have[k] || 0) + 1;
    }
    for (let i = spots.length - 1; i >= 0; i--){
        let k = spots[i][2];
        if ((want[k] || 0) < have[k]){
            have[k]--;
            spots.splice(i, 1);
        }
    }
    let needed = Object.keys(want).reduce((t,k) => t + Math.max(0, want[k] - (have[k] || 0)), 0);
    let rows = Math.max(2, Math.ceil(Math.max(capacity, spots.length + needed) / plotCols));
    spots.forEach(sp => { rows = Math.max(rows, sp[1] + 1); });
    let used = {};
    spots.forEach(sp => { used[`${sp[0]},${sp[1]}`] = true; });
    Object.keys(want).forEach(function(k){
        for (let n = (have[k] || 0); n < want[k]; n++){
            let free = [];
            for (let y = 0; y < rows; y++){
                for (let x = 0; x < plotCols; x++){
                    if (!used[`${x},${y}`]){ free.push([x,y]); }
                }
            }
            if (free.length === 0){
                rows++;
                for (let x = 0; x < plotCols; x++){ free.push([x, rows - 1]); }
            }
            let pick = free[Math.floor(Math.random() * free.length)];
            used[`${pick[0]},${pick[1]}`] = true;
            spots.push([pick[0], pick[1], k]);
        }
    });
    st[sector] = spots;
    return { spots, rows };
}

function landMode(){
    return global.race['land_limit'] ? true : false;
}

export function cityVisual(){
    let land = landMode() ? landInfo('city') : false;
    let html = `<div style="display: flex; flex-wrap: wrap; gap: 10px; padding: 10px; border-radius: 8px; background: repeating-linear-gradient(45deg, #23361f, #23361f 12px, #263b22 12px, #263b22 24px); border: 6px solid #4a4a4a;">`;
    if (land){
        html += `<div style="flex: 1 1 100%; color: #e0d68a;">${loc('map_land_status',[land.used, land.total, Math.max(0, land.free)])}</div>`;
    }
    let sectors = mapCitySectors();
    sectors.forEach(function(sec){
        let color = sectorColors[sec.key];
        let styles = {};
        sec.list.forEach(function(b, idx){ styles[b.key] = { col: shade(color, idx), g: glyphFor(b.key, sec.key), b: b }; });
        // Land Limit: a district is exactly as big as the land its buildings use. Otherwise it is roomy and grows.
        let landUsed = 0;
        if (land){
            sec.list.forEach(b => { if (isLandBuilding('city', b.key)){ landUsed += b.count * landWeight('city', b.key); } });
        }
        let capacity = land ? Math.max(landUsed, 1) : Math.ceil(sec.list.reduce((t,b) => t + Math.min(b.count, visualCap), 0) * 1.6) + 4;
        let { spots, rows } = syncPlots(sec.key, sec.list, capacity);
        let w = plotCols * cell, h = rows * cell;
        let svg = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display: block; max-width: 100%; background: #2f2a22; border-radius: 3px;">`;
        if (land){
            // Plots the district's buildings take up are paved; the rest of the drawn area is unused.
            let occupied = {};
            spots.forEach(sp => { occupied[`${sp[0]},${sp[1]}`] = true; });
            let extra = Math.max(0, landUsed - spots.length);
            for (let i = 0; i < plotCols * rows; i++){
                let cx = i % plotCols, cy = Math.floor(i / plotCols);
                let paved = occupied[`${cx},${cy}`] || (extra > 0 && extra-- > 0);
                svg += `<rect x="${cx * cell + 1}" y="${cy * cell + 1}" width="${cell - 2}" height="${cell - 2}" rx="2" fill="${paved ? '#4a4338' : '#2b3a26'}"/>`;
            }
        }
        else {
            for (let y = 0; y <= rows; y++){ svg += `<line x1="0" y1="${y * cell}" x2="${w}" y2="${y * cell}" stroke="#ffffff10"/>`; }
            for (let x = 0; x <= plotCols; x++){ svg += `<line x1="${x * cell}" y1="0" x2="${x * cell}" y2="${h}" stroke="#ffffff10"/>`; }
        }
        spots.forEach(function(sp){
            let t = styles[sp[2]];
            if (!t){ return; }
            let idx = spots.filter(o => o[2] === sp[2]).indexOf(sp);
            let off = t.b.on !== false && idx >= t.b.on;
            svg += `<g transform="translate(${sp[0] * cell + 1} ${sp[1] * cell + 1})"${off ? ' opacity="0.35"' : ''} fill="${t.col}"><title>${t.b.name}${off ? ` (${loc('map_off')})` : ''}</title>${t.g}</g>`;
        });
        svg += `</svg>`;
        let legend = sec.list.map(b => `<span style="display: inline-block; margin-right: 0.6rem; white-space: nowrap;"><svg width="12" height="12" viewBox="0 0 16 16" fill="${styles[b.key].col}" style="vertical-align: middle;">${styles[b.key].g}</svg> ${b.name} ×${b.count}</span>`).join('');
        html += `<div style="flex: 0 1 auto; background: rgba(20,20,20,0.55); border: 4px solid #5c5c5c; outline: 2px dashed #d9c76a55; outline-offset: -3px; border-radius: 4px; padding: 6px 8px; max-width: ${w + 24}px;">
            <div style="color: ${color}; font-weight: bold; margin-bottom: 4px;">${sec.icon}${sec.name} <span style="color: #bbbbbb; font-weight: normal;">(${sec.total}${land ? ` · ${loc('map_land_short',[landUsed])}` : ''})</span></div>
            ${svg}
            <div style="font-size: 0.75rem; color: #cccccc; margin-top: 6px;">${legend}</div></div>`;
    });
    if (land && land.free > 0){
        // Unbuilt land: grows when you buy land, win it in war or finish Land Reclamation.
        let fcols = plotCols * 2, maxPlots = fcols * 6;
        let per = Math.max(1, Math.ceil(land.free / maxPlots));
        let plots = Math.ceil(land.free / per);
        let rows = Math.ceil(plots / fcols), w = fcols * cell, h = rows * cell;
        let svg = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display: block; max-width: 100%; background: #2f2a22; border-radius: 3px;">`;
        for (let i = 0; i < plots; i++){
            let x = (i % fcols) * cell, y = Math.floor(i / fcols) * cell;
            svg += `<rect x="${x + 1}" y="${y + 1}" width="${cell - 2}" height="${cell - 2}" rx="2" fill="#3e5a2f" stroke="#6b8f4e" stroke-dasharray="2 2"/>`;
        }
        svg += `</svg>`;
        html += `<div style="flex: 0 1 auto; background: rgba(20,20,20,0.35); border: 4px dashed #6b8f4e; border-radius: 4px; padding: 6px 8px; max-width: ${w + 24}px;">
            <div style="color: #9ccc65; font-weight: bold; margin-bottom: 4px;">${loc('map_land_free')} <span style="color: #bbbbbb; font-weight: normal;">(${land.free}${per > 1 ? ` · ${loc('map_land_per',[per])}` : ''})</span></div>${svg}</div>`;
    }
    html += `</div>`;
    return html;
}

export function mapCitySectors(){
    let sectors = {};
    Object.keys(actions.city).forEach(function(key){
        let c = actions.city[key];
        let have = countOf(global.city, key);
        if (!c || !have){
            return;
        }
        let sector = sectorColors[c.category] ? c.category : 'other';
        if (!sectors[sector]){
            sectors[sector] = [];
        }
        sectors[sector].push({ key, name: readText(c.title) || key, count: have.count, on: have.on });
    });
    return sectorOrder.filter(s => sectors[s]).map(function(s){
        let list = sectors[s].sort((a,b) => b.count - a.count);
        return {
            key: s,
            name: s === 'other' ? loc('map_sector_other') : loc(`city_dist_${s}`),
            icon: sectorIcon(s),
            total: list.reduce((t,b) => t + b.count, 0),
            list: list.map(b => Object.assign(b, { blocks: blocks(b.count, sectorColors[s]) }))
        };
    });
}

export function mapRegions(groupKey){
    let group = groups.find(g => g.key === groupKey);
    if (!group){
        return [];
    }
    let defs = actions[groupKey];
    let store = global[group.store];
    if (!group || !defs || !store){
        return [];
    }
    let out = [];
    Object.keys(defs).forEach(function(region){
        let r = defs[region];
        if (!r || typeof r !== 'object' || !r.info){
            return;
        }
        let list = [];
        Object.keys(r).forEach(function(key){
            if (key === 'info'){
                return;
            }
            let have = countOf(store, key);
            if (have){
                list.push({ key, name: readText(r[key].title) || key, count: have.count, on: have.on });
            }
        });
        if (list.length === 0){
            return;
        }
        let color = hashColor(region);
        list.sort((a,b) => b.count - a.count);
        out.push({
            key: region,
            name: readText(r.info.name) || region,
            zone: r.info.zone ? loc(`map_zone_${r.info.zone}`) : '',
            icon: planetGlyph(region, color),
            total: list.reduce((t,b) => t + b.count, 0),
            list: list.map(b => Object.assign(b, { blocks: blocks(b.count, color) }))
        });
    });
    return out;
}

function groupTotal(groupKey){
    return mapRegions(groupKey).reduce((t,r) => t + r.total, 0);
}

// Overview star map: your home planet in the middle, Sol regions on orbits, the far reaches around the edge.
function overviewSvg(){
    let w = 640, h = 360, cx = w / 2, cy = h / 2;
    let homeTotal = mapCitySectors().reduce((t,s) => t + s.total, 0);
    let svg = `<svg viewBox="0 0 ${w} ${h}" style="width: 100%; max-width: 720px; background: radial-gradient(#1a2333, #05070b); border-radius: 8px;">`;
    for (let i = 0; i < 60; i++){
        let x = (i * 97) % w, y = (i * 53 + (i % 7) * 31) % h;
        svg += `<circle cx="${x}" cy="${y}" r="${i % 5 === 0 ? 1.2 : 0.6}" fill="#ffffff" fill-opacity="0.6"/>`;
    }
    let sol = mapRegions('space').filter(r => r.key !== 'spc_home');
    let ringR = [60, 90, 120, 150];
    ringR.forEach(function(r){
        svg += `<ellipse cx="${cx}" cy="${cy}" rx="${r * 1.6}" ry="${r * 0.8}" fill="none" stroke="#ffffff" stroke-opacity="0.08"/>`;
    });
    sol.forEach(function(r, i){
        let orbit = ringR[i % ringR.length];
        let a = (i / Math.max(sol.length, 1)) * Math.PI * 2 + 0.4;
        let x = cx + Math.cos(a) * orbit * 1.6, y = cy + Math.sin(a) * orbit * 0.8;
        let col = hashColor(r.key);
        svg += `<g data-view="space" style="cursor: pointer;"><circle cx="${x}" cy="${y}" r="${5 + Math.min(6, Math.log10(r.total + 1) * 2)}" fill="${col}"/>
            <text x="${x}" y="${y - 10}" fill="#dddddd" font-size="10" text-anchor="middle">${r.name} (${r.total})</text></g>`;
    });
    svg += `<g data-view="home" style="cursor: pointer;"><circle cx="${cx}" cy="${cy}" r="16" fill="#3d8bfd"/><circle cx="${cx - 5}" cy="${cy - 5}" r="5" fill="#ffffff" fill-opacity="0.3"/>
        <text x="${cx}" y="${cy + 30}" fill="#ffffff" font-size="12" text-anchor="middle">${homeName()} (${homeTotal})</text></g>`;
    let far = groups.filter(g => g.key !== 'space').map(g => ({ g, total: groupTotal(g.key) })).filter(f => f.total > 0);
    let spots = [[70, 50], [w - 70, 50], [70, h - 40], [w - 70, h - 40], [cx, 28]];
    far.forEach(function(f, i){
        let [x, y] = spots[i % spots.length];
        svg += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="${f.g.color}" stroke-opacity="0.25" stroke-dasharray="4 4"/>
            <g data-view="${f.g.key}" style="cursor: pointer;"><circle cx="${x}" cy="${y}" r="11" fill="${f.g.color}"/>
            <text x="${x}" y="${y + 24}" fill="#dddddd" font-size="11" text-anchor="middle">${f.g.label()} (${f.total})</text></g>`;
    });
    svg += `</svg>`;
    return svg;
}

let mapSig = '';
function mapSignature(){
    let home = mapCitySectors().map(sec => sec.key + sec.list.length).join(',');
    let far = groups.map(g => g.key + ':' + mapRegions(g.key).map(r => r.key + r.list.length + (global.settings.mapView === 'overview' ? '=' + r.total : '')).join(',')).join(';');
    return home + '|' + far + (global.settings.mapView === 'overview' ? '|' + mapCitySectors().reduce((t,sec) => t + sec.total, 0) : '');
}

// Called once per game day: redraws the map when a new kind of building or region appears (counts update live).
export function mapTick(){
    if ($('#civMap').length === 0 || (!global.settings.tabLoad && global.settings.civTabs !== 10)){
        return;
    }
    if (mapSignature() !== mapSig){
        drawMapTab();
    }
}

export function drawMapTab(){
    let tab = $('#mTabMap');
    if (tab.length === 0){
        return;
    }
    clearElement(tab);
    if (!global.settings['mapView']){
        global.settings['mapView'] = 'overview';
    }
    let views = [{ key: 'overview', label: loc('map_overview') }, { key: 'home', label: homeName() }]
        .concat(groups.filter(g => mapRegions(g.key).length > 0).map(g => ({ key: g.key, label: g.label() })));
    if (!views.find(v => v.key === global.settings.mapView)){
        global.settings.mapView = 'overview';
    }
    let view = global.settings.mapView;

    let html = `<div id="civMap" style="padding: 0.5rem 1rem;">
        <h2 class="has-text-warning" style="font-size: 1.25rem;">${loc('map_title')}</h2>
        <div class="tabs is-small" style="margin-bottom: 0.5rem;"><ul>
            ${views.map(v => `<li class="${v.key === view ? 'is-active' : ''}"><a data-view="${v.key}">${v.label}</a></li>`).join('')}
        </ul></div>`;

    if (view === 'overview'){
        html += `<p class="has-text-advanced" style="margin-bottom: 0.5rem;">${loc('map_overview_desc')}</p>${overviewSvg()}`;
    }
    else if (view === 'home'){
        let hs = global.settings['mapHomeStyle'] === 'list' ? 'list' : 'visual';
        html += `<p class="has-text-advanced" style="margin-bottom: 0.5rem;">${loc('map_home_desc',[homeName()])}</p>
        <div class="buttons has-addons" style="margin-bottom: 0.5rem;">
            <button class="button is-small${hs === 'visual' ? ' is-primary' : ''}" data-hs="visual">${loc('map_style_visual')}</button>
            <button class="button is-small${hs === 'list' ? ' is-primary' : ''}" data-hs="list">${loc('map_style_list')}</button>
        </div>`;
        if (hs === 'visual'){
            html += `<div v-html="cityVisual()"></div>`;
        }
        else {
        html += `<div class="columns is-multiline" style="margin: 0;">
            <div v-for="sec in sectors()" class="column is-half-tablet is-one-third-widescreen" style="padding: 0.35rem;">
                <div style="border: 1px solid rgba(128,128,128,0.4); border-radius: 6px; padding: 0.5rem;">
                    <h3 class="has-text-warning"><span v-html="sec.icon"></span>{{ sec.name }} <span class="has-text-advanced">({{ sec.total }})</span></h3>
                    <div v-for="b in sec.list" style="margin-top: 0.25rem;">
                        <div>{{ b.name }} <span class="has-text-success">×{{ b.count }}</span><span v-if="b.on !== false" class="has-text-caution"> ({{ b.on }} ${loc('map_on')})</span></div>
                        <div v-html="b.blocks"></div>
                    </div>
                </div>
            </div>
        </div>`;
        }
    }
    else {
        html += `<div class="columns is-multiline" style="margin: 0;">
            <div v-for="reg in regions('${view}')" class="column is-half-tablet is-one-third-widescreen" style="padding: 0.35rem;">
                <div style="border: 1px solid rgba(128,128,128,0.4); border-radius: 6px; padding: 0.5rem;">
                    <h3 class="has-text-warning"><span v-html="reg.icon"></span>{{ reg.name }} <span class="has-text-advanced">({{ reg.total }})</span></h3>
                    <p v-if="reg.zone" class="has-text-advanced" style="font-size: 0.8rem;">{{ reg.zone }}</p>
                    <div v-for="b in reg.list" style="margin-top: 0.25rem;">
                        <div>{{ b.name }} <span class="has-text-success">×{{ b.count }}</span><span v-if="b.on !== false" class="has-text-caution"> ({{ b.on }} ${loc('map_on')})</span></div>
                        <div v-html="b.blocks"></div>
                    </div>
                </div>
            </div>
        </div>`;
    }
    html += `</div>`;
    tab.append(html);
    mapSig = mapSignature();

    tab.off('click.civmaphs').on('click.civmaphs', '[data-hs]', function(){
        global.settings.mapHomeStyle = $(this).attr('data-hs');
        drawMapTab();
    });
    tab.off('click.civmap').on('click.civmap', '[data-view]', function(){
        global.settings.mapView = $(this).attr('data-view');
        drawMapTab();
    });

    if (view !== 'overview'){
        vBind({
            el: '#civMap',
            data: {
                c: global.city,
                sp: global.space || {},
                i: global.interstellar || {},
                g: global.galaxy || {},
                p: global.portal || {},
                t: global.tauceti || {},
                e: global.eden || {}
            },
            methods: {
                sectors(){
                    return mapCitySectors();
                },
                regions(k){
                    return mapRegions(k);
                },
                cityVisual(){
                    return cityVisual();
                }
            }
        });
    }
}
