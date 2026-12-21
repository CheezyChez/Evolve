import { global } from './vars.js';
import { loc } from './locale.js';

export const extraBuildings = {
    ex_wind_farm: { store: 'city', region: null, reqs: { high_tech: 2 }, power: 3, cost: { Money: 15000, Steel: 1200, Copper: 600 } },
    ex_orbital_solar: { store: 'space', region: 'spc_home', reqs: { orbit: 2 }, power: 35, cost: { Money: 300000, Steel: 18000, Aluminium: 12000 } },
    ex_stellar_collector: { store: 'interstellar', region: 'int_alpha', reqs: { alpha: 1 }, power: 1200, cost: { Money: 2500000, Neutronium: 15000, Graphene: 50000 } },
    ex_hell_turbine: { store: 'portal', region: 'prtl_fortress', reqs: { hell_gate: 1 }, power: 500, cost: { Money: 1500000, Infernite: 2000, Adamantite: 15000 } },
    ex_cinder_foundry: { store: 'portal', region: 'prtl_fortress', path: 'abyssal_path', reqs: { ex_cinder_logistics: 1 }, bonus: { kind: 'army', value: 2 }, cost: { Money: 1000000, Infernite: 500, Steel: 50000 } },
    ex_memory_crypt: { store: 'portal', region: 'prtl_fortress', path: 'abyssal_path', reqs: { ex_cinder_logistics: 1 }, bonus: { kind: 'know', value: 0.5 }, cost: { Money: 1500000, Soul_Gem: 2, Infernite: 700 } },
    ex_pilgrim_hospice: { store: 'eden', region: 'eden_gardens', path: 'pilgrim_path', reqs: { ex_pilgrim_covenant: 1 }, bonus: { kind: 'growth', value: 3 }, cost: { Money: 4000000000, Asphodel_Powder: 4000, Bolognium: 5000000 } },
    ex_wayfarer_library: { store: 'eden', region: 'eden_gardens', path: 'pilgrim_path', reqs: { ex_pilgrim_covenant: 1 }, bonus: { kind: 'know', value: 0.5 }, cost: { Money: 5000000000, Asphodel_Powder: 6000, Stanene: 20000000 } }
};
export function registerPathContent(actions, helpers){
    Object.keys(extraBuildings).forEach(key => {
        let b = extraBuildings[key];
        let group = b.region ? actions[b.store][b.region] : actions[b.store];
        group[key] = {
            id: `${b.store}-${key}`, category: b.power ? 'utility' : 'science',
            title(){ return loc(key); }, desc(){ return loc(`${key}_desc`); }, reqs: b.reqs,
            condition(){ return !b.path || !!global.race[b.path]; },
            cost: Object.fromEntries(Object.entries(b.cost).map(([resource,base]) => [resource, function(offset,wiki){
                return b.store === 'city' ? helpers.costMultiplier(key,offset,base,1.18,wiki) : helpers.spaceCostMultiplier(key,offset,base,1.18,b.store);
            }])),
            effect(wiki){ return b.power ? `+${wiki ? b.power : -helpers.powerModifier(-b.power)}MW` : helpers.exBuildingEffect(key,wiki); },
            action(){
                if (!helpers.payCosts(this)){ return false; }
                helpers.incrementStruct(this);
                if (b.power){ global[b.store][key].on++; }
                return true;
            },
            struct(){ return { d: b.power ? { count: 0, on: 0 } : { count: 0 }, p: [key,b.store] }; },
            ...(b.power ? { powered(){ return helpers.powerModifier(-b.power); } } : {})
        };
    });
    [
        { key: 'ex_cinder_logistics', path: 'abyssal_path', reqs: { hell_gate: 1 }, knowledge: 250000 },
        { key: 'ex_pilgrim_covenant', path: 'pilgrim_path', reqs: { gardens: 1 }, knowledge: 5000000 }
    ].forEach(research => {
        actions.tech[research.key] = {
            id: `tech-${research.key}`, category: 'science', title(){ return loc(research.key); }, desc(){ return loc(`${research.key}_desc`); },
            reqs: research.reqs, grant: [research.key,1], condition(){ return !!global.race[research.path]; },
            cost: { Knowledge(){ return research.knowledge; } }, effect(){ return loc(`${research.key}_desc`); },
            action(){
                if (!helpers.payCosts(this)){ return false; }
                if (research.path === 'abyssal_path'){ global.tech.abyss = Math.max(global.tech.abyss || 0,1); }
                return true;
            }, queue_complete(){ return global.tech[research.key] ? 0 : 1; }
        };
    });
    [
        { key: 'ex_eclipse_survey', knowledge: 1000000, floor: 0 },
        { key: 'ex_eclipse_binding', knowledge: 8000000, floor: 20, building: 'eb_forge', count: 3 },
        { key: 'ex_eclipse_astronomy', knowledge: 25000000, floor: 50, building: 'eb_shrine', count: 5 }
    ].forEach(research => {
        actions.tech[research.key] = {
            id: `tech-${research.key}`, title(){ return loc(research.key); }, desc(){ return loc(`${research.key}_desc`); },
            category: 'hell_dimension', reqs: { eclipse: 1 }, grant: [research.key,1],
            condition(){
                let temple = global.portal.ex_eclipse;
                return !!(temple && temple.floor >= research.floor && (!research.building || ((temple.bld || {})[research.building] || 0) >= research.count));
            },
            cost: { Knowledge(){ return research.knowledge; } }, effect(){ return loc(`${research.key}_desc`); },
            action(){ return helpers.payCosts(this); }, queue_complete(){ return global.tech[research.key] ? 0 : 1; }
        };
    });
    let throne = actions.portal.prtl_ruins && actions.portal.prtl_ruins.abyssal_throne;
    if (!throne){
        Object.values(actions.portal).forEach(region => { if (region.abyssal_throne){ region.abyssal_throne.reqs.ex_cinder_logistics = 1; } });
    }
    else { throne.reqs.ex_cinder_logistics = 1; }
    actions.eden.eden_gardens.stairway.reqs.ex_pilgrim_covenant = 1;
    // Pilgrims leave the final cataclysm behind. Abyssal armies turn away from Eden.
    let breach = actions.eden.eden_palace && actions.eden.eden_palace.breach_veil;
    if (breach){ let original = breach.condition; breach.condition = function(){ return !global.race.abyssal_path && original.call(this); }; }
}
