// usage: node buildSaveEditorFork.js .   (run after changing fork upgrades)
// Builds save-editor-fork.js: every upgrade the fork adds, where it lives in the save, its name and level cap
const fs = require('fs');
const root = process.argv[2];
const S = JSON.parse(fs.readFileSync(root + '/strings/strings.json', 'utf8'));
const perm = fs.readFileSync(root + '/src/experm.js', 'utf8');
const tower = fs.readFileSync(root + '/src/extower.js', 'utf8');
const ev = fs.readFileSync(root + '/src/exevent.js', 'utf8');
const arpa = fs.readFileSync(root + '/src/arpa.js', 'utf8');
function items(block){
    const out = [];
    const re = /^\s{4,16}([a-z_0-9]+):\s*\{([^\n]*)\}/gm; let m;
    while ((m = re.exec(block))){ const mx = /max:\s*(\d+)/.exec(m[2]); out.push({ k: m[1], max: mx ? +mx[1] : 0, body: m[2] }); }
    return out;
}
function between(src, a, b){ const i = src.indexOf(a); const j = src.indexOf(b, i + a.length); return src.slice(i, j); }
const groups = [];
const shops = [['perm','perm','ex3_shop_perm'],['harmony','hg','ex3_shop_harmony'],['tower','up_tower','ex3_shop_tower'],['void','up_void','ex3_shop_void'],['conquest','up_conquest','ex3_shop_conquest'],['eclipse','up_eclipse','ex3_shop_eclipse'],['altar','up_altar','ex3_shop_altar']];
const shopSrc = between(perm, 'export const exShops = {', '\n};');
shops.forEach(([shop, store, title], i) => {
    const next = shops[i + 1] ? `\n    ${shops[i + 1][0]}: {` : '\n};';
    const blk = between(shopSrc + '\n};', `\n    ${shop}: {`, next);
    groups.push({ title: S[title] || shop, note: 'Permanent (stats.ex3.' + store + ')', path: ['stats','ex3',store],
        items: items(blk).map(it => ({ k: it.k, name: S['ex3_' + it.k] || it.k, max: it.max })) });
});
const ecl = between(tower, 'export const eclipseUps = {', '\n};');
groups.push({ title: (S.ex3_eclipse_name || 'Eclipse Temple') + ' upgrades', note: 'This run only (portal.ex_eclipse.up)', path: ['portal','ex_eclipse','up'],
    items: items(ecl).map(it => ({ k: it.k, name: S['ex3_' + it.k] || it.k, max: it.max })) });
const xm = between(ev, 'export const xmasPrizes = {', '\n};');
groups.push({ title: 'Event permanent prizes', note: 'Permanent (stats.ex_event.keep)', path: ['stats','ex_event','keep'],
    items: items(xm).filter(it => /perm:\s*true/.test(it.body)).map(it => ({ k: it.k, name: S['ex_xmas_' + it.k] || it.k, max: it.max })) });
const ap = [...arpa.matchAll(/^\s{4}(ex_[a-z_]+):\s*\{/gm)].map(m => m[1]);
groups.push({ title: 'ARPA projects (fork)', note: 'This run only (tech)', path: ['tech'],
    items: ap.map(k => ({ k: k, name: S['arpa_projects_' + k + '_title'] || k, max: 0 })) });
fs.writeFileSync(root + '/save-editor-fork.js', '// Generated from the game source: every upgrade the fan fork adds, for the Save Editor\nwindow.EVOLVE_FORK_UPGRADES = ' + JSON.stringify(groups, null, 1) + ';\n');
groups.forEach(g => console.log(g.title, g.items.length, g.items.map(i => i.k + (i.max ? '/' + i.max : '')).join(' ')));
