import { calcPrestige, vBind } from './../functions.js';
import { loc } from './../locale.js';
import { exShops } from './../experm.js';
import { eclipseBlds, towerMax, towerFloors } from './../extower.js';
import { extraBuildings } from './../path-content.js';
import { skilledRuns, campaignRoute } from './../skilled.js';
import { expansionSpecies, expansionGenera } from './../species.js';
import { infoBoxBuilder, subSideMenu } from './functions.js';

// Build numeric reference rows from the same definitions used by the game.
export function expansionReferenceData(){
    return {
        shops: Object.entries(exShops).map(([key, shop]) => ({ key, currency: shop.cur, growth: key === 'perm' ? 2 : 1.6,
            items: Object.entries(shop.items).map(([id,item]) => ({ id, kind:item.kind, value:item.val, cap:item.max || null,
                costs: shop.cur === 'res' ? {...item.res,...item.ex} : {[shop.cur]:item.base} })) })),
        temple: Object.entries(eclipseBlds).map(([key,b]) => ({key,kind:b.kind,value:b.val,cap:b.max || null})),
        power: Object.entries(extraBuildings).filter(([,b]) => b.power).map(([key,b]) => ({key,store:b.store,power:b.power})),
        tower: { difficulties:towerMax, firstFloors:towerFloors(1), lastFloors:towerFloors(towerMax) },
        skills: Object.entries(skilledRuns).map(([key,r]) => ({key,goal:r.goal,storage:r.storage.map(n=>Math.round(n*100)),builds:r.builds})),
        route: campaignRoute.map(n=>n+1),
        species: { added:Object.keys(expansionSpecies).length, genera:expansionGenera }
    };
}
function table(headers, rows){
    return `<div style="overflow-x:auto"><table class="table"><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(cell=>`<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
const limit = value => value || loc('wiki_exp_no_cap');
export function skilledReferenceTable(){
    return table([loc('skill_title'),loc('wiki_exp_goal'),loc('wiki_exp_storage_tiers'),loc('wiki_exp_build_tiers')],
        expansionReferenceData().skills.map(r=>[loc(`skill_${r.key}`),loc(`wiki_resets_${r.goal}`),r.storage.map(n=>`${n}%`).join(' / '),r.builds.every(n=>n===Infinity)?loc('wiki_exp_no_budget'):r.builds.join(' / ')]));
}
export function appendExpansionReference(parent){
    const data=expansionReferenceData();
    const section=(name,paragraphs,para_data={})=>{
        let box=infoBoxBuilder(parent,{name:`exp_${name}`,template:'challenges',paragraphs,h_level:2,para_data});
        subSideMenu('add','challenges-gameplay',`exp_${name}`,loc(`wiki_challenges_exp_${name}`));
        return box;
    };
    let shops=section('shops',3);
    data.shops.forEach(shop=>{
        shops.append(`<h3 class="has-text-caution">${loc(`ex3_shop_${shop.key}`)}</h3>`);
        const rows=shop.items.map(item=>[loc(`ex3_${item.id}`),loc(`ex3_kind_${item.kind}`,[item.value]),limit(item.cap),
            Object.entries(item.costs).map(([key,value])=>`${value.toLocaleString()} ${['sigils','shards','relics','seals','stones'].includes(key)?loc(`ex3_cur_${key}`):loc(`resource_${key}_name`)}`).join(', '),`×${shop.growth}`]);
        shops.append(table([loc('wiki_exp_upgrade'),loc('wiki_exp_base_effect'),loc('wiki_exp_level_cap'),loc('wiki_exp_first_cost'),loc('wiki_exp_cost_growth')],rows));
    });
    let eclipse=section('eclipse',5);
    eclipse.append(table([loc('wiki_exp_building'),loc('wiki_exp_base_effect'),loc('wiki_exp_level_cap')],data.temple.map(b=>[loc(`ex3_${b.key}`),loc(`ex3_${b.key}_desc`,[b.value]),limit(b.cap)])));
    section('arpa',3);
    let power=section('power',1);
    power.append(table([loc('wiki_exp_building'),loc('wiki_exp_region'),loc('wiki_exp_power')],data.power.map(b=>[loc(b.key),loc(`wiki_exp_region_${b.store}`),`${b.power.toLocaleString()} MW`])));
    section('species',2,{1:[data.species.added,data.species.genera.map(key=>loc(`genelab_genus_${key}`)).join(' & ')]});
    section('tools',4);
    section('progress',2);
}

let calculatorId = 0;
export function apotheosisReferenceCalculator(parent){
    const id = `apotheosisReference${++calculatorId}`;
    const fields = ['cit','sol','know'];
    const rewards = ['plasmid','phage','supercoiled','harmony'];
    const universes = ['standard','evil','antimatter','micro','heavy','magic'];
    parent.append(`<div id="${id}"><p>${loc('wiki_exp_apotheosis_calc_note')}</p>
        ${fields.map(key=>`<label style="display:block">${loc(`wiki_exp_calc_${key}`)} <input class="input is-small" style="width:12rem;display:inline-block" type="number" min="0" v-model.number="form.${key}"></label>`).join('')}
        <label>${loc('wiki_exp_calc_stars')} <select v-model.number="form.stars">${Array.from({length:10},(_,i)=>`<option value="${i+1}">${i+1}</option>`).join('')}</select></label>
        <label>${loc('wiki_exp_calc_universe')} <select v-model="form.uni">${universes.map(key=>`<option value="${key}">${loc(`universe_${key}`)}</option>`).join('')}</select></label>
        <div>${rewards.map(key=>`<div>${loc(`wiki_exp_calc_${key}`)}: {{ projection.${key}.toLocaleString() }}</div>`).join('')}</div></div>`);
    vBind({el:`#${id}`,data:{form:{cit:1000,sol:0,know:100000000,stars:1,uni:'standard'}},computed:{
        projection(){
            const finite = value => Number.isFinite(Number(value)) ? Math.max(0,Number(value)) : 0;
            return calcPrestige('apotheosis',{cit:finite(this.form.cit),sol:finite(this.form.sol),know:finite(this.form.know),genes:Math.max(0,Math.min(9,Math.floor(finite(this.form.stars))-1)),uni:this.form.uni,synth:false});
        }
    }});
}
