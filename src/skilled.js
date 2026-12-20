import { global } from './vars.js';

export const skilledRuns = {
    storage: { goal: 'bioseed', builds: [Infinity,Infinity,Infinity,Infinity,Infinity], storage: [0.32,0.28,0.24,0.20,0.16] },
    architect: { goal: 'mad', builds: [320,280,240,220,200], storage: [1,1,1,1,1] },
    campaign: { goal: 'bioseed', builds: [Infinity,Infinity,Infinity,Infinity,Infinity], storage: [1,0.95,0.9,0.85,0.8] }
};
export const campaignRoute = [0,1,0,2,1,2,0,2,1,2];
export function skilled(){
    let run = global.race && global.race.ex_skill;
    if (!run || typeof run !== 'object' || !skilledRuns[run.mode]){ return null; }
    run.tier = Math.max(1, Math.min(5, Math.floor(Number(run.tier) || 1)));
    run.stage = Math.max(0, Math.min(10, Math.floor(Number(run.stage) || 0)));
    run.builds = Math.max(0, Number(run.builds) || 0);
    return run;
}
export function skilledActive(){ let run = skilled(); return !!(run && run.started); }
export function skilledStorage(){ let run = skilled(); return run && run.started ? skilledRuns[run.mode].storage[run.tier - 1] : 1; }
export function skilledBuildLimit(){ let run = skilled(); return run ? skilledRuns[run.mode].builds[run.tier - 1] : Infinity; }
export function skilledSelect(mode, tier){
    if (!skilledRuns[mode] || global.race.species !== 'protoplasm'){ return false; }
    global.race.ex_skill = { mode, tier: Math.max(1,Math.min(5,Math.floor(Number(tier) || 1))), builds: 0, stage: 0, started: false };
    ['divine_trial','rationed','truepath','warlord','lone_survivor','fasting','junker','cataclysm','banana','abyssal_path','pilgrim_path','simulation','plague','endless_night','iron_rule','last_light','one_gov','land_limit','sludge','ultra_sludge','orbit_decay','gravity_well','witch_hunter','emfield','inflation','decay','joyless','steelen','slow_growth','weak_army','poor_taxes','dull_minds','no_trade','no_craft','no_plasmid','no_crispr','weak_mastery','nerfed','badgenes'].forEach(k => { delete global.race[k]; });
    global.tech.evo_humanoid = Math.max(global.tech.evo_humanoid || 0, 1);
    return true;
}
export function skilledBegin(){
    let run = skilled();
    if (!run || run.started){ return; }
    global.stats.ex_skill_sealed = {
        prestige: global.prestige, genes: global.genes, blood: global.blood, pillars: global.pillars,
        achieve: global.stats.achieve, feat: global.stats.feat, minorOrder: [...(global.settings.mtorder || [])]
    };
    global.prestige = Object.fromEntries(Object.entries(global.prestige).map(([key,value]) => [key, { ...value, count: 0 }]));
    global.genes = { minor: {} };
    global.blood = {};
    global.pillars = {};
    global.stats.achieve = {};
    global.stats.feat = {};
    global.stats.ex_skill_earned = {};
    global.stats.ex_skill_feats = {};
    run.started = true;
    global.race.species = 'human';
    global.race.no_plasmid = 1;
    global.race.no_crispr = 1;
    global.race.gods = 'none';
    global.race.old_gods = 'none';
    global.race.ascended = false;
    global.race.maintype = 'humanoid';
    global.tech.evo_humanoid = 2;
    ['ancient_ruins','rapid_mutation','corruption','rejuvenated'].forEach(key => { delete global.race[key]; });
    delete global.race.godstones;
}
export function skilledSetup(){
    let run = skilled();
    if (!run || run.mode !== 'campaign'){ return; }
    global.tech.military = Math.max(global.tech.military || 0, 3);
    global.tech.science = Math.max(global.tech.science || 0, 1);
    ['Food','Money','Knowledge'].forEach(key => { global.resource[key].display = true; });
    global.tech.currency = Math.max(global.tech.currency || 0, 1);
    global.city.garrison = { count: 4, on: 4 };
    global.civic.garrison.workers = 20;
    global.civic.garrison.max = 20;
    global.civic.garrison.display = true;
    global.settings.showMil = true;
    global.settings.showCivic = true;
    // This army arrives with supplies captured in its founding campaign.
    ['Food','Money','Lumber','Stone'].forEach(k => { if (global.resource[k]){ global.resource[k].amount = Math.min(100,global.resource[k].max); } });
    run.balances = Object.fromEntries(Object.keys(global.resource).map(key => [key,global.resource[key].amount]));
}
export function skilledCanBuild(action){
    return !skilledActive() || !action.struct || skilled().builds < skilledBuildLimit();
}
export function skilledPaid(action){
    if (skilledActive() && action.struct){ skilled().builds++; }
}
export function skilledCombatOnly(){ return skilledActive() && skilled().mode === 'campaign'; }
let combatIncome = false;
export function skilledCanGain(value){ return value <= 0 || !skilledCombatOnly() || combatIncome; }
export function skilledEnforceIncome(){
    if (!skilledCombatOnly()){ return; }
    let run = skilled();
    if (!run.balances){ run.balances = {}; }
    Object.keys(global.resource).forEach(key => {
        if (key === global.race.species){ return; }
        let resource = global.resource[key];
        if (typeof resource.amount !== 'number'){ return; }
        let allowed = run.balances[key] || 0;
        resource.amount = Math.max(0, Math.min(resource.amount, allowed));
        run.balances[key] = resource.amount;
    });
}
export function skilledCapture(nation){
    if (!skilledCombatOnly()){ return; }
    skilledEnforceIncome();
    let run = skilled();
    let expected = campaignRoute[Math.min(run.stage,9)];
    if (nation !== expected){ return; }
    combatIncome = true;
    try {
        let fraction = 0.35 - (run.tier - 1) * 0.04;
        Object.keys(global.resource).forEach(key => {
            let r = global.resource[key];
            if (!r.display || key === global.race.species || ['RNA','DNA','Mana','Soul_Gem','Supply','Slave','Infected'].includes(key)){ return; }
            let capacity = r.max > 0 ? r.max : 1000000;
            r.amount = Math.min(capacity, r.amount + Math.max(10, Math.floor(capacity * fraction)));
            run.balances[key] = r.amount;
        });
        let recruits = Math.max(1, 7 - run.tier);
        global.civic.garrison.workers = Math.min(global.civic.garrison.max, global.civic.garrison.workers + recruits);
        let wins = run.wins || 0;
        run.wins = wins + 1;
        if (run.wins >= 2 + run.tier){ run.stage = Math.min(10,run.stage + 1); run.wins = 0; }
    }
    finally { combatIncome = false; }
}
export function skilledRecordReset(type){
    let run = skilled();
    if (!run || !run.started){ return; }
    let goal = skilledRuns[run.mode].goal;
    if (type !== goal || (run.mode === 'campaign' && run.stage < 10)){ return; }
    if (!global.stats.ex_skilled){ global.stats.ex_skilled = {}; }
    global.stats.ex_skilled[run.mode] = Math.max(global.stats.ex_skilled[run.mode] || 0, run.tier);
}
export function skilledRestore(){
    let sealed = global.stats.ex_skill_sealed;
    if (!sealed){ return; }
    Object.keys(sealed.prestige).forEach(key => {
        let earned = global.prestige[key] ? global.prestige[key].count : 0;
        sealed.prestige[key].count += earned;
    });
    global.prestige = sealed.prestige;
    global.genes = sealed.genes;
    global.settings.mtorder = sealed.minorOrder || global.settings.mtorder;
    global.blood = sealed.blood;
    global.pillars = sealed.pillars;
    ['achieve','feat'].forEach(kind => {
        let earned = global.stats[kind];
        global.stats[kind] = sealed[kind];
        Object.keys(earned).forEach(key => {
            if (typeof earned[key] === 'number'){ global.stats[kind][key] = Math.max(global.stats[kind][key] || 0, earned[key]); }
            else {
                if (!global.stats[kind][key]){ global.stats[kind][key] = {}; }
                Object.keys(earned[key]).forEach(affix => { global.stats[kind][key][affix] = Math.max(global.stats[kind][key][affix] || 0, earned[key][affix]); });
            }
        });
    });
    let earned = global.stats.ex_skill_earned || {};
    Object.keys(earned).forEach(key => {
        if (!global.stats.achieve[key]){ global.stats.achieve[key] = {}; }
        Object.keys(earned[key]).forEach(affix => { global.stats.achieve[key][affix] = Math.max(global.stats.achieve[key][affix] || 0, earned[key][affix]); });
    });
    Object.keys(global.stats.ex_skill_feats || {}).forEach(key => { global.stats.feat[key] = Math.max(global.stats.feat[key] || 0, global.stats.ex_skill_feats[key]); });
    delete global.stats.ex_skill_feats;
    delete global.stats.ex_skill_earned;
    delete global.stats.ex_skill_sealed;
}
