import { skilledRecordReset, skilledRestore } from './skilled.js';
import { global, save, seededRandom, webWorker, clearSavedMessages, clearStates } from './vars.js';
import { tagEvent, calcPrestige, updateResetStats } from './functions.js';
import { races, planetTraits } from './races.js';
import { unlockAchieve, unlockFeat, checkAchievements, universeAffix, alevel } from './achieve.js';
import { trialUnseal } from './functions.js';
import { perkRank } from './functions.js';
import { exStarGain, exHooks, towerHooks } from './expansion2.js';

// Mutual Assured Destruction
export function warhead(){
    if (!global.civic.mad.armed && !global.race['cataclysm']){
        if (!global['sim']){
            save.setItem('evolveBak',LZString.compressToUTF16(JSON.stringify(global)));
        }
        clearSavedMessages();

        expansionChallengeCheck('mad');
        tagEvent('reset',{
            'end': 'mad'
        });

        let god = global.race.species;
        let old_god = global.race.gods;
        let orbit = global.city.calendar.orbit;
        let biome = global.city.biome;
        let atmo = global.city.ptrait;
        let geo = global.city.geology;

        let gains = calcPrestige('mad');

        global.stats.mad++;
        updateResetStats();
        if (global.race.universe === 'antimatter'){
            global.prestige.AntiPlasmid.count += gains.plasmid;
            global.stats.antiplasmid += gains.plasmid;
        }
        else {
            global.prestige.Plasmid.count += gains.plasmid;
            global.stats.plasmid += gains.plasmid;
        }
        global.stats.pdebt = gains.pdebt;

        unlockAchieve(`apocalypse`);
        unlockAchieve(`squished`,true);
        unlockAchieve(`extinct_${god}`);
        if (global.civic.govern.type === 'anarchy'){
            unlockAchieve(`anarchist`);
        }
        if (global.city.biome === 'hellscape' && races[global.race.species].type !== 'demonic'){
            unlockFeat('take_no_advice');
        }
        if (global.race['truepath']){
            unlockAchieve('ashanddust');
        }
        checkAchievements();

        grandDeathTour('md');

        let srace = global.race.hasOwnProperty('srace') ? global.race.srace : false;
        let corruption = global.race.hasOwnProperty('corruption') && global.race.corruption > 1 ? global.race.corruption - 1 : 0;
        global['race'] = { 
            species : 'protoplasm', 
            gods: god,
            old_gods: old_god,
            rapid_mutation: 1,
            ancient_ruins: 1,
            universe: global.race.universe,
            seeded: false,
            ascended: global.race.hasOwnProperty('ascended') ? global.race.ascended : false,
        };
        if (corruption > 0){
            global.race['corruption'] = corruption;
        }
        if (srace){
            global.race['srace'] = srace;
        }
        
        resetCommon({
            orbit: orbit, 
            biome: biome, 
            ptrait: atmo, 
            geology: geo
        });
        
        save.setItem('evolved',LZString.compressToUTF16(JSON.stringify(global)));
        window.location.reload();
    }
}

//Bioseed
export function bioseed(){
    if (!global['sim']){
        save.setItem('evolveBak',LZString.compressToUTF16(JSON.stringify(global)));
    }
    clearSavedMessages();

    expansionChallengeCheck('bioseed');
    tagEvent('reset',{
        'end': 'bioseed'
    });

    let god = global.race.species;
    let old_god = global.race.gods;
    let genus = races[god].type === 'hybrid' ? global.race.maintype : races[god].type;
    let orbit = global.city.calendar.orbit;
    let biome = global.city.biome;
    let atmo = global.city.ptrait;

    let gains = calcPrestige('bioseed');

    global.stats.bioseed++;
    updateResetStats();
    global.prestige.Phage.count += gains.phage;
    global.stats.phage += gains.phage;
    if (global.race.universe === 'antimatter'){
        global.prestige.AntiPlasmid.count += gains.plasmid;
        global.stats.antiplasmid += gains.plasmid;
    }
    else {
        global.prestige.Plasmid.count += gains.plasmid;
        global.stats.plasmid += gains.plasmid;
    }
    global.stats.pdebt = gains.pdebt;

    unlockAchieve(`seeder`);
    unlockAchieve(`biome_${biome}`);
    atmo.forEach(function(a){
        if (planetTraits.hasOwnProperty(a)){
            unlockAchieve(`atmo_${a}`);
        }
    });
    unlockAchieve(`genus_${genus}`);
    
    if (global.race['gravity_well']){
        unlockAchieve(`escape_velocity`);
    }
    if (global.race['truepath']){
        unlockAchieve(`exodus`);
    }
    if (atmo.includes('dense') && global.race.universe === 'heavy'){
        unlockAchieve(`double_density`);
    }
    if (global.race['junker'] && global.race.species === 'junker'){
        unlockFeat('organ_harvester');
    }
    if (global.city.biome === 'hellscape' && races[global.race.species].type !== 'demonic'){
        unlockFeat('ill_advised');
    }
    if (typeof global.tech['world_control'] === 'undefined'){
        unlockAchieve(`cult_of_personality`);
    }

    if (global.race['cataclysm']){
        unlockAchieve('iron_will',false,5);
    }
    if (global.race['gross_enabled'] && global.race['ooze'] && global.race.species !== 'custom' && global.race.species !== 'sludge' && global.race.species != 'hybrid'){
        unlockAchieve(`gross`);
    }

    let good_rocks = 0;
    let bad_rocks = 0;
    Object.keys(global.city.geology).forEach(function (g){
        if (global.city.geology[g] > 0) {
            good_rocks++;
        }
        else if (global.city.geology[g] < 0){
            bad_rocks++;
        }
    });
    if (good_rocks >= 4) {
        unlockAchieve('miners_dream');
    }
    if (bad_rocks >= 3){
        unlockFeat('rocky_road');
    }
    if (global.race['steelen'] && global.race['steelen'] >= 1){
        unlockAchieve(`steelen`);
    }

    switch (global.race.universe){
        case 'micro':
            if (global.race['small'] || global.race['compact']){
                unlockAchieve(`macro`,true);
            }
            else {
                unlockAchieve(`marble`,true);
            }
            break;
        default:
            break;
    }

    checkAchievements();

    let srace = global.race.hasOwnProperty('srace') ? global.race.srace : false;
    let corruption = global.race.hasOwnProperty('corruption') && global.race.corruption > 1 ? global.race.corruption - 1 : 0;
    let probes = global.starDock.probes.count + 1;
    let gecks = global.starDock.hasOwnProperty('geck') ? global.starDock.geck.count : 0;
    if (global.stats.achieve['explorer']){
        probes += perkRank('explorer');
    }
    global['race'] = {
        species : 'protoplasm',
        gods: god,
        old_gods: old_god,
        universe: global.race.universe,
        seeded: true,
        probes: probes,
        geck: gecks,
        seed: Math.floor(seededRandom(10000)),
        ascended: false,
    };
    if (corruption > 0){
        global.race['corruption'] = corruption;
    }
    if (srace){
        global.race['srace'] = srace;
    }

    resetCommon({
        orbit: orbit, 
        biome: biome, 
        ptrait: atmo, 
        geology: false
    });

    save.setItem('evolved',LZString.compressToUTF16(JSON.stringify(global)));
    window.location.reload();
}

// Cataclysm
export function cataclysm_end(){
    if (global.city.ptrait.includes('unstable') && global.tech['quaked']){
        if (webWorker.w){
            webWorker.w.terminate();
        }
        if (!global['sim']){
            save.setItem('evolveBak',LZString.compressToUTF16(JSON.stringify(global)));
        }

        expansionChallengeCheck('cataclysm');
        tagEvent('reset',{
            'end': 'cataclysm'
        });

        clearSavedMessages();

        let gains = calcPrestige('cataclysm');

        global.stats.cataclysm++;
        updateResetStats();

        global.prestige.Phage.count += gains.phage;
        global.stats.phage += gains.phage;
        if (global.race.universe === 'antimatter'){
            global.prestige.AntiPlasmid.count += gains.plasmid;
            global.stats.antiplasmid += gains.plasmid;
        }
        else {
            global.prestige.Plasmid.count += gains.plasmid;
            global.stats.plasmid += gains.plasmid;
        }
        global.stats.pdebt = gains.pdebt;

        unlockAchieve(`squished`,true);
        unlockAchieve(`extinct_${global.race.species}`);
        if (global.city.biome === 'hellscape' && races[global.race.species].type !== 'demonic'){
            unlockFeat('take_no_advice');
        }
        checkAchievements();
        unlockAchieve('shaken');
        if (global.race['cataclysm']){
            unlockAchieve('failed_history');
        }

        grandDeathTour('ct');

        let srace = global.race.hasOwnProperty('srace') ? global.race.srace : false;
        let corruption = global.race.hasOwnProperty('corruption') && global.race.corruption > 1 ? global.race.corruption - 1 : 0;
        let mainType = global.race.hasOwnProperty('maintype') ? global.race.maintype : false;
        global['race'] = {
            species : global.race.species,
            gods: global.race.gods,
            old_gods: global.race.old_gods,
            universe: global.race.universe,
            seeded: false,
            ascended: global.race.hasOwnProperty('ascended') ? global.race.ascended : false,
        };
        if (corruption > 0){
            global.race['corruption'] = corruption;
        }
        if (srace){
            global.race['srace'] = srace;
        }
        if (mainType){
            global.race['maintype'] = mainType;
        }
             
        resetCommon({
            orbit: global.city.calendar.orbit, 
            biome: global.city.biome, 
            ptrait: global.city.ptrait, 
            geology: global.city.geology
        });

        if (global.race.universe === 'antimatter') {
            global.race['weak_mastery'] = 1;
        }
        else {
            global.race['no_plasmid'] = 1;
        }

        let genes = ['crispr','trade','craft'];
        for (let i=0; i<genes.length; i++){
            global.race[`no_${genes[i]}`] = 1;
        }

        global.race['start_cataclysm'] = 1;
        global.race['cataclysm'] = 1;
        save.setItem('evolved',LZString.compressToUTF16(JSON.stringify(global)));
        window.location.reload();
    }
}

// Blackhole
export function big_bang(){
    if (!global['sim']){
        save.setItem('evolveBak',LZString.compressToUTF16(JSON.stringify(global)));
    }
    clearSavedMessages();

    expansionChallengeCheck('blackhole');
    tagEvent('reset',{
        'end': 'blackhole'
    });

    unlockAchieve(`extinct_${global.race.species}`);
    switch (global.race.universe){
        case 'heavy':
            unlockAchieve(`heavy`);
            break;
        case 'antimatter':
            unlockAchieve(`canceled`);
            break;
        case 'evil':
            unlockAchieve(`eviltwin`);
            break;
        case 'micro':
            unlockAchieve(`microbang`,true);
            break;
        case 'standard':
            unlockAchieve(`whitehole`);
            break;
        default:
            break;
    }

    if (global.space.hasOwnProperty('spaceport') && global.space.spaceport.count === 0){
        unlockAchieve(`red_dead`);
    }

    unlockAchieve(`squished`,true);
    if (global.race.universe === 'evil' && races[global.race.species].type === 'angelic'){
        unlockFeat('nephilim');
    }
    if (global.race['junker'] && global.race.species === 'junker'){
        unlockFeat('the_misery');
    }
    if (global.race['decay']){
        unlockAchieve(`dissipated`);
    }
    if (global.race['steelen']){
        unlockFeat('steelem');
    }

    grandDeathTour('bh');

    let god = global.race.species;
    let old_god = global.race.gods;
    let orbit = global.city.calendar.orbit;
    let biome = global.city.biome;
    let atmo = global.city.ptrait;

    let gains = calcPrestige('bigbang');

    checkAchievements();

    global.stats.blackhole++;
    updateResetStats();
    global.prestige.Phage.count += gains.phage;
    global.stats.phage += gains.phage;
    if (global.race.universe === 'antimatter'){
        global.prestige.AntiPlasmid.count += gains.plasmid;
        global.stats.antiplasmid += gains.plasmid;
    }
    else {
        global.prestige.Plasmid.count += gains.plasmid;
        global.stats.plasmid += gains.plasmid;
    }
    global.stats.pdebt = gains.pdebt;
    global.prestige.Dark.count = +(global.prestige.Dark.count + gains.dark).toFixed(3);
    global.stats.dark = +(global.stats.dark + gains.dark).toFixed(3);
    global.stats.universes++;

    let srace = global.race.hasOwnProperty('srace') ? global.race.srace : false;
    let corruption = global.race.hasOwnProperty('corruption') && global.race.corruption > 1 ? global.race.corruption - 1 : 0;
    //let gecks = global.starDock.hasOwnProperty('geck') ? global.starDock.geck.count : 0;
    global['race'] = {
        species : 'protoplasm',
        gods: god,
        old_gods: old_god,
        universe: 'bigbang',
        seeded: true,
        bigbang: true,
        probes: 4,
        //geck: gecks,
        seed: Math.floor(seededRandom(10000)),
        ascended: false
    };
    if (corruption > 0){
        global.race['corruption'] = corruption;
    }
    if (srace){
        global.race['srace'] = srace;
    }

    resetCommon({
        orbit: orbit, 
        biome: biome, 
        ptrait: atmo, 
        geology: false
    });

    save.setItem('evolved',LZString.compressToUTF16(JSON.stringify(global)));
    window.location.reload();
}

export function vacuumCollapse(){
    if (global.tech.syphon >= 80 && global.race.universe === 'magic'){
        global.tech.syphon = 79;
        global.arpa.syphon.rank = 79;
        global.arpa.syphon.complete = 99;
        global.queue.queue = [];

        global.stats['current'] = Date.now();
        if (!global['sim']){
            save.setItem('evolveBak',LZString.compressToUTF16(JSON.stringify(global)));
        }
        clearSavedMessages();

        expansionChallengeCheck('vacuum');
        tagEvent('reset',{
            'end': 'vacuum'
        });

        unlockAchieve(`extinct_${global.race.species}`);
        unlockAchieve(`pw_apocalypse`);

        if (global.space.hasOwnProperty('spaceport') && global.space.spaceport.count === 0){
            unlockAchieve(`red_dead`);
        }
        if (!global.race['modified'] && global.race.species === 'balorg'){
            unlockAchieve('pass');
        }
        if (global.race['junker'] && global.race.species === 'junker'){
            unlockFeat('the_misery');
        }
        if (global.race['decay']){
            unlockAchieve(`dissipated`);
        }
        if (global.race['steelen']){
            unlockFeat('steelem');
        }

        grandDeathTour('vc');

        let god = global.race.species;
        let old_god = global.race.gods;
        let orbit = global.city.calendar.orbit;
        let biome = global.city.biome;
        let atmo = global.city.ptrait;

        let gains = calcPrestige('vacuum');

        checkAchievements();

        global.stats.blackhole++;
        updateResetStats();

        global.prestige.Phage.count += gains.phage;
        global.stats.phage += gains.phage;
        if (global.race.universe === 'antimatter'){
            global.prestige.AntiPlasmid.count += gains.plasmid;
            global.stats.antiplasmid += gains.plasmid;
        }
        else {
            global.prestige.Plasmid.count += gains.plasmid;
            global.stats.plasmid += gains.plasmid;
        }
        global.stats.pdebt = gains.pdebt;
        global.prestige.Dark.count = +(global.prestige.Dark.count + gains.dark).toFixed(3);
        global.stats.dark = +(global.stats.dark + gains.dark).toFixed(3);
        global.stats.universes++;

        let srace = global.race.hasOwnProperty('srace') ? global.race.srace : false;
        let corruption = global.race.hasOwnProperty('corruption') && global.race.corruption > 1 ? global.race.corruption - 1 : 0;
        //let gecks = global.starDock.hasOwnProperty('geck') ? global.starDock.geck.count : 0;
        global['race'] = {
            species : 'protoplasm',
            gods: god,
            old_gods: old_god,
            universe: 'bigbang',
            seeded: true,
            bigbang: true,
            probes: 4,
            //geck: gecks,
            seed: Math.floor(seededRandom(10000)),
            ascended: false,
        };
        if (corruption > 0){
            global.race['corruption'] = corruption;
        }
        if (srace){
            global.race['srace'] = srace;
        }

        resetCommon({
            orbit: orbit, 
            biome: biome, 
            ptrait: atmo, 
            geology: false
        });

        save.setItem('evolved',LZString.compressToUTF16(JSON.stringify(global)));
        window.location.reload();
    }
}

// Ascension
export function ascend(){
    clearSavedMessages();

    expansionChallengeCheck('ascend');
    tagEvent('reset',{
        'end': 'ascend'
    });

    let god = global.race.species;
    let old_god = global.race.gods;
    let orbit = global.city.calendar.orbit;
    let biome = global.city.biome;
    let atmo = global.city.ptrait;
    let geo = global.city.geology;

    let gains = calcPrestige('ascend');

    global.stats.ascend++;
    updateResetStats();

    global.prestige.Phage.count += gains.phage;
    global.stats.phage += gains.phage;
    if (global.race.universe === 'antimatter'){
        global.prestige.AntiPlasmid.count += gains.plasmid;
        global.stats.antiplasmid += gains.plasmid;
    }
    else {
        global.prestige.Plasmid.count += gains.plasmid;
        global.stats.plasmid += gains.plasmid;
    }
    global.stats.pdebt = gains.pdebt;
    global.prestige.Harmony.count = parseFloat((global.prestige.Harmony.count + gains.harmony).toFixed(2));
    global.stats.harmony = parseFloat((global.stats.harmony + gains.harmony).toFixed(2));

    atmo.forEach(function(a){
        if (planetTraits.hasOwnProperty(a)){
            unlockAchieve(`atmo_${a}`);
        }
    });

    if (typeof global.tech['world_control'] === 'undefined'){
        unlockAchieve(`cult_of_personality`);
    }

    let good_rocks = 0;
    Object.keys(global.city.geology).forEach(function (g){
        if (global.city.geology[g] > 0){
            good_rocks++;
        }
    });
    if (good_rocks >= 4) {
        unlockAchieve('miners_dream');
    }

    if (!global.galaxy.hasOwnProperty('dreadnought') || global.galaxy.dreadnought.count === 0){
        unlockAchieve(`dreaded`);
    }

    if (!global.race['modified'] && (global.race.species === 'synth' || global.race.species === 'nano') && global.race['emfield']){
        unlockFeat('digital_ascension');
    }

    if (global.race['gross_enabled'] && global.race['ooze'] && global.race.species !== 'custom' && global.race.species !== 'sludge' && global.race.species != 'hybrid'){
        unlockAchieve(`gross`);
    }

    checkAchievements();

    let srace = global.race.hasOwnProperty('srace') ? global.race.srace : false;
    let corruption = global.race.hasOwnProperty('corruption') && global.race.corruption > 1 ? global.race.corruption - 1 : 0;
    global['race'] = {
        species : 'protoplasm',
        gods: god,
        old_gods: old_god,
        universe: global.race.universe,
        seeded: false,
        seed: Math.floor(seededRandom(10000)),
        ascended: true,
    };
    if (corruption > 0){
        global.race['corruption'] = corruption;
    }
    if (srace){
        global.race['srace'] = srace;
    }

    Object.keys(geo).forEach(function (g){
        geo[g] = +(geo[g] + 0.02).toFixed(2);
    });

    resetCommon({
        orbit: orbit, 
        biome: biome, 
        ptrait: atmo, 
        geology: geo
    });

    save.setItem('evolved',LZString.compressToUTF16(JSON.stringify(global)));
    window.location.reload();
}

// Demonic Infusion
export function descension(){
    if (webWorker.w){
        webWorker.w.terminate();
    }
    if (!global['sim']){
        save.setItem('evolveBak',LZString.compressToUTF16(JSON.stringify(global)));
    }
    clearSavedMessages();

    expansionChallengeCheck('descension');
    tagEvent('reset',{
        'end': 'descension'
    });

    unlockAchieve(`squished`,true);
    unlockAchieve(`extinct_${global.race.species}`);
    if (global.race['witch_hunter'] && global.tech['forbidden'] >= 5 && global.race.universe === 'magic'){
        unlockAchieve(`nightmare`);
    }
    else {
        unlockAchieve(`corrupted`);
    }
    if(global.race['fasting'] && global.tech['dish_reset']){
        //also award on outerplane summon with finalize dish tech unlocked
        let affix = universeAffix();
        global.stats['endless_hunger'].b5[affix] = true;
        if (affix !== 'm' && affix !== 'l'){
            global.stats['endless_hunger'].b5.l = true;
        }

        if (global.stats.starved === 0){
            unlockFeat('immortal');
        }
    }
    if (races[global.race.species].type === 'angelic'){
        unlockFeat('twisted');
    }
    if (global.race['junker'] && global.race.species === 'junker'){
        unlockFeat('the_misery');
    }
    if (!global.race['modified'] && global.race['junker'] && global.race.species === 'junker'){
        unlockFeat(`garbage_pie`);
    }
    if (global.race['cataclysm']){
        unlockFeat(`finish_line`);
    }
    if (global.race['ooze'] && global.race.species === 'sludge'){
        unlockFeat('slime_lord');
    }

    grandDeathTour('di');

    let gains = calcPrestige('descend');
    global.prestige.Artifact.count += gains.artifact;
    global.stats.artifact += gains.artifact;

    let affix = universeAffix();
    if (global.stats.spire.hasOwnProperty(affix)){
        if (global.stats.spire[affix].hasOwnProperty('lord')){
            global.stats.spire[affix].lord++;
        }
        else {
            global.stats.spire[affix]['lord'] = 1;
        }

        if (global.tech['dl_reset']){
            global.stats.spire[affix]['dlstr'] = 0;
        }
        else { 
            if (global.stats.spire[affix].hasOwnProperty('dlstr')){
                global.stats.spire[affix].dlstr++;
            }
            else {
                global.stats.spire[affix]['dlstr'] = 1;
            }
        }
    }

    let god = global.race.species;
    let old_god = global.race.gods;
    let orbit = global.city.calendar.orbit;
    let biome = global.city.biome;
    let atmo = global.city.ptrait;
    let geo = global.city.geology;

    global.stats.descend++;
    updateResetStats();
    checkAchievements();

    let srace = global.race.hasOwnProperty('srace') ? global.race.srace : false;
    global['race'] = {
        species : 'protoplasm',
        gods: god,
        old_gods: old_god,
        universe: global.race.universe,
        seeded: false,
        seed: Math.floor(seededRandom(10000)),
        corruption: 5,
        ascended: global.race.hasOwnProperty('ascended') ? global.race.ascended : false,
    };
    if (srace){
        global.race['srace'] = srace;
    }

    resetCommon({
        orbit: orbit, 
        biome: biome, 
        ptrait: atmo, 
        geology: geo
    });

    save.setItem('evolved',LZString.compressToUTF16(JSON.stringify(global)));
    window.location.reload();
}

// Apotheosis
export function apotheosis(){
    clearSavedMessages();

    expansionChallengeCheck('apotheosis');
    tagEvent('reset',{
        'end': 'apotheosis'
    });

    let god = global.race.species;
    let old_god = global.race.gods;
    let orbit = global.city.calendar.orbit;
    let biome = global.city.biome;
    let atmo = global.city.ptrait;
    let geo = global.city.geology;

    let gains = calcPrestige('apotheosis');

    global.stats.apotheosis++;
    updateResetStats();

    global.prestige.Supercoiled.count += gains.supercoiled;
    global.stats.supercoiled += gains.supercoiled;
    if (global.race.universe === 'antimatter'){
        global.prestige.AntiPlasmid.count += gains.plasmid;
        global.stats.antiplasmid += gains.plasmid;
    }
    else {
        global.prestige.Plasmid.count += gains.plasmid;
        global.stats.plasmid += gains.plasmid;
    }
    global.stats.pdebt = gains.pdebt;
    // Expansion 3.0: Apotheosis also gives Phage and Harmony Crystals
    global.prestige.Phage.count += gains.phage;
    global.stats.phage += gains.phage;
    global.prestige.Harmony.count = +(global.prestige.Harmony.count + gains.harmony).toFixed(2);
    global.stats.harmony = +(global.stats.harmony + gains.harmony).toFixed(2);

    if (global.race['warlord']){
        global.prestige.Artifact.count += gains.artifact;
        global.stats.artifact += gains.artifact;
    }

    atmo.forEach(function(a){
        if (planetTraits.hasOwnProperty(a)){
            unlockAchieve(`atmo_${a}`);
        }
    });

    if (typeof global.tech['world_control'] === 'undefined'){
        unlockAchieve(`cult_of_personality`);
    }

    let good_rocks = 0;
    Object.keys(global.city.geology).forEach(function (g){
        if (global.city.geology[g] > 0){
            good_rocks++;
        }
    });
    if (good_rocks >= 4) {
        unlockAchieve('miners_dream');
    }

    if (global.race['gross_enabled'] && global.race['ooze'] && global.race.species !== 'custom' && global.race.species !== 'sludge' && global.race.species != 'hybrid'){
        unlockAchieve(`gross`);
    }

    checkAchievements();

    let srace = global.race.hasOwnProperty('srace') ? global.race.srace : false;
    let corruption = global.race.hasOwnProperty('corruption') && global.race.corruption > 1 ? global.race.corruption - 1 : 0;
    global['race'] = {
        species : 'protoplasm',
        gods: god,
        old_gods: old_god,
        universe: global.race.universe,
        seeded: false,
        seed: Math.floor(seededRandom(10000)),
        ascended: true,
    };
    if (corruption > 0){
        global.race['corruption'] = corruption;
    }
    if (srace){
        global.race['srace'] = srace;
    }

    Object.keys(geo).forEach(function (g){
        geo[g] = +(geo[g] + 0.02).toFixed(2);
    });

    resetCommon({
        orbit: orbit, 
        biome: biome, 
        ptrait: atmo, 
        geology: geo
    });

    save.setItem('evolved',LZString.compressToUTF16(JSON.stringify(global)));
    window.location.reload();
}

// Expansion: Extinction (end of the Oblivion section, which locks you out of Apotheosis)
// type: 'extinction' (Oblivion), 'abyssal' (Abyssal Path ending) or 'transcend' (Pilgrim's Path ending)
export function exResetGains(type){
    let base = calcPrestige('descend');
    let stars = exStarGain(alevel());
    let micro = global.race.universe === 'micro';
    let sc = micro ? stars ** 2 : stars ** 3;
    switch (type){
        case 'abyssal':
            return {
                plasmid: Math.round(base.plasmid * 1.5), phage: Math.round(base.phage * 1.5),
                supercoiled: 0, harmony: 0,
                artifact: micro ? 1 : Math.floor(stars) + 2, pdebt: base.pdebt || 0
            };
        case 'pharaoh': {
            // Expansion 3.0: the undead Pharaoh's curse. Like Extinction, plus Sun Relics (stars and the Ankh upgrade raise them)
            let relicMult = 1 + exHooks.permBonus('relics') / 100;
            return {
                plasmid: Math.round(base.plasmid * 1.4), phage: Math.round(base.phage * 1.4),
                supercoiled: 0, harmony: +(stars * (micro ? 0.3 : 1.2)).toFixed(2),
                artifact: micro ? 1 : Math.max(1, Math.floor(stars)), pdebt: base.pdebt || 0,
                relics: Math.round((10 + stars * 6) * relicMult * (micro ? 0.25 : 1))
            };
        }
        case 'transcend':
            return {
                plasmid: base.plasmid, phage: base.phage,
                supercoiled: Math.round(sc * 1.25), harmony: +(stars * (micro ? 0.4 : 1.5)).toFixed(2),
                artifact: 0, pdebt: base.pdebt || 0
            };
        default:
            base = calcPrestige('apotheosis');
            return {
                plasmid: Math.round(base.plasmid * 2), phage: Math.round(base.phage * 2),
                supercoiled: Math.round(base.supercoiled * 2), harmony: +(base.harmony * 2).toFixed(2),
                artifact: micro ? 1 : Math.max(1, Math.floor(stars)), pdebt: base.pdebt || 0
            };
    }
}
export function extinctionGains(){
    return exResetGains('extinction');
}
export function extinction(){
    exReset('extinction');
}
export function abyssalReset(){
    exReset('abyssal');
}
export function transcendReset(){
    exReset('transcend');
}
export function pharaohReset(){
    if (!towerHooks.canPharaohReset || !towerHooks.canPharaohReset()){ return false; }
    exReset('pharaoh');
}
towerHooks.pharaohReset = function(){ pharaohReset(); };

function exReset(type){
    clearSavedMessages();

    expansionChallengeCheck(type);
    tagEvent('reset',{
        'end': type
    });

    let god = global.race.species;
    let old_god = global.race.gods;
    let orbit = global.city.calendar.orbit;
    let biome = global.city.biome;
    let atmo = global.city.ptrait;
    let geo = global.city.geology;

    let gains = exResetGains(type);

    let statKey = type === 'extinction' ? 'extinction' : `ex_${type}`;
    global.stats[statKey] = (global.stats[statKey] || 0) + 1;
    updateResetStats();

    if (global.race.universe === 'antimatter'){
        global.prestige.AntiPlasmid.count += gains.plasmid;
        global.stats.antiplasmid += gains.plasmid;
    }
    else {
        global.prestige.Plasmid.count += gains.plasmid;
        global.stats.plasmid += gains.plasmid;
    }
    global.stats.pdebt = gains.pdebt;
    global.prestige.Phage.count += gains.phage;
    global.stats.phage += gains.phage;
    global.prestige.Supercoiled.count += gains.supercoiled;
    global.stats.supercoiled += gains.supercoiled;
    global.prestige.Harmony.count = +(global.prestige.Harmony.count + gains.harmony).toFixed(2);
    global.stats.harmony = +(global.stats.harmony + gains.harmony).toFixed(2);
    global.prestige.Artifact.count += gains.artifact;
    global.stats.artifact += gains.artifact;

    if (type === 'extinction'){
        if (exHooks.onExtinction){ exHooks.onExtinction(); }
        unlockAchieve('extinction_event');
    }
    if (type === 'pharaoh'){
        if (!global.stats['ex3'] || typeof global.stats.ex3 !== 'object'){ global.stats['ex3'] = {}; }
        global.stats.ex3.relics = (global.stats.ex3.relics || 0) + (gains.relics || 0);
        global.stats.ex3.pharaoh = (global.stats.ex3.pharaoh || 0) + 1;
        unlockAchieve('pharaoh_slayer');
    }
    if (type === 'transcend'){
        unlockAchieve(`genus_${races[global.race.species].type}`);
        unlockAchieve(`biome_${global.city.biome}`);
    }
    else { unlockAchieve(`extinct_${global.race.species}`); }
    checkAchievements();

    let srace = global.race.hasOwnProperty('srace') ? global.race.srace : false;
    let corruption = global.race.hasOwnProperty('corruption') && global.race.corruption > 1 ? global.race.corruption - 1 : 0;
    global['race'] = {
        species : 'protoplasm',
        gods: god,
        old_gods: old_god,
        universe: global.race.universe,
        seeded: false,
        seed: Math.floor(seededRandom(10000)),
        ascended: global.race.hasOwnProperty('ascended') ? global.race.ascended : false,
    };
    if (corruption > 0){
        global.race['corruption'] = corruption;
    }
    if (srace){
        global.race['srace'] = srace;
    }

    resetCommon({
        orbit: orbit,
        biome: biome,
        ptrait: atmo,
        geology: geo
    });

    save.setItem('evolved',LZString.compressToUTF16(JSON.stringify(global)));
    window.location.reload();
}

// Terraform
export function terraform(planet){
    clearSavedMessages();

    expansionChallengeCheck('terraform');
    tagEvent('reset',{
        'end': 'terraform'
    });

    let god = global.race.species;
    let old_god = global.race.gods;
    let orbit = global.city.calendar.orbit;
    let biome = planet.biome;
    let atmo = planet.traitlist;
    let geo = planet.geology;

    let gains = calcPrestige('terraform');

    global.stats.terraform++;
    updateResetStats();

    global.prestige.Phage.count += gains.phage;
    global.stats.phage += gains.phage;
    if (global.race.universe === 'antimatter'){
        global.prestige.AntiPlasmid.count += gains.plasmid;
        global.stats.antiplasmid += gains.plasmid;
    }
    else {
        global.prestige.Plasmid.count += gains.plasmid;
        global.stats.plasmid += gains.plasmid;
    }
    global.stats.pdebt = gains.pdebt;
    global.prestige.Harmony.count = parseFloat((global.prestige.Harmony.count + gains.harmony).toFixed(2));
    global.stats.harmony = parseFloat((global.stats.harmony + gains.harmony).toFixed(2));

    atmo.forEach(function(a){
        if (planetTraits.hasOwnProperty(a)){
            unlockAchieve(`atmo_${a}`);
        }
    });

    if (typeof global.tech['world_control'] === 'undefined'){
        unlockAchieve(`cult_of_personality`);
    }

    let good_rocks = 0;
    Object.keys(global.city.geology).forEach(function (g){
        if (global.city.geology[g] > 0){
            good_rocks++;
        }
    });
    if (good_rocks >= 4) {
        unlockAchieve('miners_dream');
    }

    if (global.race['gross_enabled'] && global.race['ooze'] && global.race.species !== 'custom' && global.race.species !== 'sludge' && global.race.species != 'hybrid'){
        unlockAchieve(`gross`);
    }

    checkAchievements();

    let srace = global.race.hasOwnProperty('srace') ? global.race.srace : false;
    let corruption = global.race.hasOwnProperty('corruption') && global.race.corruption > 1 ? global.race.corruption - 1 : 0;
    global['race'] = {
        species : 'protoplasm',
        gods: god,
        old_gods: old_god,
        universe: global.race.universe,
        seeded: false,
        seed: Math.floor(seededRandom(10000)),
        ascended: global.race.hasOwnProperty('ascended') ? global.race.ascended : false,
        rejuvenated: true,
    };
    if (corruption > 0){
        global.race['corruption'] = corruption;
    }
    if (srace){
        global.race['srace'] = srace;
    }

    resetCommon({
        orbit: orbit, 
        biome: biome, 
        ptrait: atmo, 
        geology: geo
    });

    save.setItem('evolved',LZString.compressToUTF16(JSON.stringify(global)));
    window.location.reload();
}

// AI Appocalypse
export function aiApocalypse(){
    if (!global['sim']){
        save.setItem('evolveBak',LZString.compressToUTF16(JSON.stringify(global)));
    }
    clearSavedMessages();

    expansionChallengeCheck('ai apocalypse');
    tagEvent('reset',{
        'end': 'ai apocalypse'
    });

    unlockAchieve(`extinct_${global.race.species}`);
    unlockAchieve(`obsolete`);

    unlockAchieve(`squished`,true);
    if (global.race['junker'] && global.race.species === 'junker'){
        unlockFeat('the_misery');
    }

    grandDeathTour('ai');

    let god = global.race.species;
    let old_god = global.race.gods;
    let orbit = global.city.calendar.orbit;
    let biome = global.city.biome;
    let atmo = global.city.ptrait;
    let geo = global.city.geology;

    let gains = calcPrestige('ai');
    checkAchievements();

    global.stats.aiappoc++;
    updateResetStats();
    global.prestige.Phage.count += gains.phage;
    global.stats.phage += gains.phage;
    if (global.race.universe === 'antimatter'){
        global.prestige.AntiPlasmid.count += gains.plasmid;
        global.stats.antiplasmid += gains.plasmid;
    }
    else {
        global.prestige.Plasmid.count += gains.plasmid;
        global.stats.plasmid += gains.plasmid;
    }
    global.stats.pdebt = gains.pdebt;
    global.prestige.AICore.count += gains.cores;
    global.stats.cores += gains.cores;

    let srace = races[god].type !== 'synthetic' && !['junker','sludge','ultra_sludge'].includes(god) ? god : (global.race.hasOwnProperty('srace') ? global.race.srace : god);
    global.stats.synth[god] = true;

    let corruption = global.race.hasOwnProperty('corruption') && global.race.corruption > 1 ? global.race.corruption - 1 : 0;
    global['race'] = {
        species : 'protoplasm',
        gods: god,
        old_gods: old_god,
        srace: srace,
        universe: global.race.universe,
        seeded: false,
        seed: Math.floor(seededRandom(10000)),
        ascended: global.race.hasOwnProperty('ascended') ? global.race.ascended : false,
    };
    if (corruption > 0){
        global.race['corruption'] = corruption;
    }

    resetCommon({
        orbit: orbit, 
        biome: biome, 
        ptrait: atmo, 
        geology: geo
    });

    save.setItem('evolved',LZString.compressToUTF16(JSON.stringify(global)));
    window.location.reload();
}

// Matrix
export function matrix(){
    if (webWorker.w){
        webWorker.w.terminate();
    }
    if (!global['sim']){
        save.setItem('evolveBak',LZString.compressToUTF16(JSON.stringify(global)));
    }
    clearSavedMessages();

    expansionChallengeCheck('matrix');
    tagEvent('reset',{
        'end': 'matrix'
    });

    let god = global.race.species;
    let old_god = global.race.gods;
    let genus = races[god].type === 'hybrid' ? global.race.maintype : races[god].type;
    let orbit = global.city.calendar.orbit;
    let biome = global.city.biome;
    let atmo = global.city.ptrait;
    let geo = global.city.geology;

    let gains = calcPrestige('matrix');

    unlockAchieve(`biome_${biome}`);
    atmo.forEach(function(a){
        if (planetTraits.hasOwnProperty(a)){
            unlockAchieve(`atmo_${a}`);
        }
    });
    unlockAchieve(`genus_${genus}`);
    if (global.race['gross_enabled'] && global.race['ooze'] && global.race.species !== 'custom' && global.race.species !== 'sludge' && global.race.species != 'hybrid'){
        unlockAchieve(`gross`);
    }
    unlockAchieve(`bluepill`);

    trackWomling();
    checkAchievements();

    global.stats.matrix++;
    updateResetStats();
    if (global.race.universe === 'antimatter'){
        global.prestige.AntiPlasmid.count += gains.plasmid;
        global.stats.antiplasmid += gains.plasmid;
    }
    else {
        global.prestige.Plasmid.count += gains.plasmid;
        global.stats.plasmid += gains.plasmid;
    }
    global.stats.pdebt = gains.pdebt;
    global.prestige.Phage.count += gains.phage;
    global.stats.phage += gains.phage;

    global.prestige.AICore.count += gains.cores;
    global.stats.cores += gains.cores;

    let srace = global.race.hasOwnProperty('srace') ? global.race.srace : false;
    let corruption = global.race.hasOwnProperty('corruption') && global.race.corruption > 1 ? global.race.corruption - 1 : 0;
    global['race'] = {
        species : 'protoplasm',
        gods: god,
        old_gods: old_god,
        universe: global.race.universe,
        seeded: false,
        seed: Math.floor(seededRandom(10000)),
        ascended: global.race.hasOwnProperty('ascended') ? global.race.ascended : false,
    };
    if (corruption > 0){
        global.race['corruption'] = corruption;
    }
    if (srace){
        global.race['srace'] = srace;
    }

    resetCommon({
        orbit: orbit, 
        biome: biome, 
        ptrait: atmo, 
        geology: geo
    });

    save.setItem('evolved',LZString.compressToUTF16(JSON.stringify(global)));
    window.location.reload();
}

// Retirement
export function retirement(){
    if (webWorker.w){
        webWorker.w.terminate();
    }
    if (!global['sim']){
        save.setItem('evolveBak',LZString.compressToUTF16(JSON.stringify(global)));
    }
    clearSavedMessages();

    expansionChallengeCheck('retired');
    tagEvent('reset',{
        'end': 'retired'
    });

    let god = global.race.species;
    let old_god = global.race.gods;
    let genus = races[god].type === 'hybrid' ? global.race.maintype : races[god].type;
    let orbit = global.city.calendar.orbit;
    let biome = global.city.biome;
    let atmo = global.city.ptrait;
    let geo = global.city.geology;

    let gains = calcPrestige('retired');

    unlockAchieve(`biome_${biome}`);
    atmo.forEach(function(a){
        if (planetTraits.hasOwnProperty(a)){
            unlockAchieve(`atmo_${a}`);
        }
    });
    unlockAchieve(`genus_${genus}`);
    if (global.race['gross_enabled'] && global.race['ooze'] && global.race.species !== 'custom' && global.race.species !== 'sludge' && global.race.species != 'hybrid'){
        unlockAchieve(`gross`);
    }
    unlockAchieve(`retired`);

    trackWomling();
    checkAchievements();

    global.stats.retire++;
    updateResetStats();
    if (global.race.universe === 'antimatter'){
        global.prestige.AntiPlasmid.count += gains.plasmid;
        global.stats.antiplasmid += gains.plasmid;
    }
    else {
        global.prestige.Plasmid.count += gains.plasmid;
        global.stats.plasmid += gains.plasmid;
    }
    global.stats.pdebt = gains.pdebt;
    global.prestige.Phage.count += gains.phage;
    global.stats.phage += gains.phage;

    global.prestige.AICore.count += gains.cores;
    global.stats.cores += gains.cores;

    let srace = global.race.hasOwnProperty('srace') ? global.race.srace : false;
    let corruption = global.race.hasOwnProperty('corruption') && global.race.corruption > 1 ? global.race.corruption - 1 : 0;
    global['race'] = {
        species : 'protoplasm',
        gods: god,
        old_gods: old_god,
        universe: global.race.universe,
        seeded: false,
        seed: Math.floor(seededRandom(10000)),
        ascended: global.race.hasOwnProperty('ascended') ? global.race.ascended : false,
    };
    if (corruption > 0){
        global.race['corruption'] = corruption;
    }
    if (srace){
        global.race['srace'] = srace;
    }

    resetCommon({
        orbit: orbit, 
        biome: biome, 
        ptrait: atmo, 
        geology: geo
    });

    save.setItem('evolved',LZString.compressToUTF16(JSON.stringify(global)));
    window.location.reload();
}

// Garden of Eden
export function gardenOfEden(){
    if (webWorker.w){
        webWorker.w.terminate();
    }
    if (!global['sim']){
        save.setItem('evolveBak',LZString.compressToUTF16(JSON.stringify(global)));
    }
    clearSavedMessages();

    expansionChallengeCheck('eden');
    tagEvent('reset',{
        'end': 'eden'
    });

    let god = global.race.species;
    let old_god = global.race.gods;
    let genus = races[god].type === 'hybrid' ? global.race.maintype : races[god].type;
    let orbit = global.city.calendar.orbit;
    let biome = global.city.biome;
    let atmo = global.city.ptrait;
    let geo = global.city.geology;

    let gains = calcPrestige('eden');

    unlockAchieve(`biome_${biome}`);
    atmo.forEach(function(a){
        if (planetTraits.hasOwnProperty(a)){
            unlockAchieve(`atmo_${a}`);
        }
    });
    unlockAchieve(`genus_${genus}`);
    if (global.race['gross_enabled'] && global.race['ooze'] && global.race.species !== 'custom' && global.race.species !== 'sludge' && global.race.species != 'hybrid'){
        unlockAchieve(`gross`);
    }
    unlockAchieve(`adam_eve`);

    trackWomling();
    checkAchievements();

    global.stats.eden++;
    updateResetStats();
    if (global.race.universe === 'antimatter'){
        global.prestige.AntiPlasmid.count += gains.plasmid;
        global.stats.antiplasmid += gains.plasmid;
    }
    else {
        global.prestige.Plasmid.count += gains.plasmid;
        global.stats.plasmid += gains.plasmid;
    }
    global.stats.pdebt = gains.pdebt;
    global.prestige.Phage.count += gains.phage;
    global.stats.phage += gains.phage;

    global.prestige.AICore.count += gains.cores;
    global.stats.cores += gains.cores;

    let srace = global.race.hasOwnProperty('srace') ? global.race.srace : false;
    let corruption = global.race.hasOwnProperty('corruption') && global.race.corruption > 1 ? global.race.corruption - 1 : 0;
    global['race'] = {
        species : 'protoplasm',
        gods: god,
        old_gods: old_god,
        universe: global.race.universe,
        seeded: false,
        seed: Math.floor(seededRandom(10000)),
        ascended: global.race.hasOwnProperty('ascended') ? global.race.ascended : false,
    };
    if (corruption > 0){
        global.race['corruption'] = corruption;
    }
    if (srace){
        global.race['srace'] = srace;
    }

    resetCommon({
        orbit: orbit, 
        biome: biome, 
        ptrait: atmo, 
        geology: geo
    });

    save.setItem('evolved',LZString.compressToUTF16(JSON.stringify(global)));
    window.location.reload();
}

function resetCommon(args){
    skilledRestore();
    trialUnseal();
    global.city = {
        calendar: {
            day: 0,
            year: 0,
            weather: 2,
            temp: 1,
            moon: 0,
            wind: 0,
            orbit: args.orbit
        },
        biome: args.biome,
        ptrait: args.ptrait
    };

    if (args.geology){
        global.city['geology'] = args.geology;
    }

    global.tech = { theology: 1 };
    clearStates();
    global.new = true;
    global.seed = Math.rand(0,10000);
}

function trackWomling(){
    let uni = universeAffix();
    if (global.race['womling_friend']){
        if (uni !== 'm'){
            global.stats.womling.friend.l++;
        }
        if (uni !== 'l'){
            if (!global.stats.womling.friend.hasOwnProperty(uni)){
                global.stats.womling.friend[uni] = 0;
            }
            global.stats.womling.friend[uni]++;
        }
    }
    else if (global.race['womling_lord']){
        if (uni !== 'm'){
            global.stats.womling.lord.l++;
        }
        if (uni !== 'l'){
            if (!global.stats.womling.lord.hasOwnProperty(uni)){
                global.stats.womling.lord[uni] = 0;
            }
            global.stats.womling.lord[uni]++;
        }
    }
    else if (global.race['womling_god']){
        if (uni !== 'm'){
            global.stats.womling.god.l++;
        }
        if (uni !== 'l'){
            if (!global.stats.womling.god.hasOwnProperty(uni)){
                global.stats.womling.god[uni] = 0;
            }
            global.stats.womling.god[uni]++;
        }
    }

    if (global.stats.womling.friend.l > 0 && global.stats.womling.lord.l > 0 && global.stats.womling.god.l > 0){
        unlockAchieve('overlord',uni === 'm' ? true : false,alevel(),'l');
    }
    if (global.stats.womling.friend[uni] > 0 && global.stats.womling.lord[uni] > 0 && global.stats.womling.god[uni] > 0){
        unlockAchieve('overlord',uni === 'm' ? true : false,alevel(),uni);
    }
}

function grandDeathTour(type){
    if (global.race.species === 'ultra_sludge'){
        let rank = alevel();
        let uni = universeAffix();

        if (global.stats.death_tour[type][uni] < rank){
            global.stats.death_tour[type][uni] = rank;
        }

        let gdt_rank = 5;
        Object.keys(global.stats.death_tour).forEach(function(k){
            let universe = 0;
            Object.keys(global.stats.death_tour[k]).forEach(function(u){
                if (u !== 'm' && global.stats.death_tour[k][u] > universe){
                    universe = global.stats.death_tour[k][u];
                }
            });
            if (gdt_rank > universe){
                gdt_rank = universe;
            }
        });

        if (gdt_rank > 0){
            unlockFeat('grand_death_tour',false,gdt_rank);
        }
    }
}

// Expansion challenges: which resets complete which challenge
const expansionResetTier = {
    'mad': 1, 'bioseed': 2, 'cataclysm': 2, 'blackhole': 3, 'vacuum': 3, 'terraform': 3,
    'ascend': 4, 'ai apocalypse': 4, 'matrix': 4, 'retired': 4, 'descension': 5, 'eden': 5, 'apotheosis': 6, 'extinction': 6, 'abyssal': 5, 'transcend': 6
};
function expansionChallengeCheck(type){
    if (exHooks.trackAchievements){ exHooks.trackAchievements(); }
    skilledRecordReset(type);
    if (global.race.ex_skill && (global.stats.ex_skilled || {})[global.race.ex_skill.mode] >= global.race.ex_skill.tier){ unlockAchieve(`skilled_${global.race.ex_skill.mode}`); }
    // Expansion: every Ascension and Apotheosis gives one permanent extra gene for the race lab (no cap)
    if (type === 'ascend' || type === 'apotheosis'){
        global.stats['ex_genes'] = (global.stats['ex_genes'] || 0) + 1;
    }
    if (type === 'apotheosis'){
        if (!global.stats['apo_uni']){
            global.stats['apo_uni'] = {};
        }
        global.stats.apo_uni[universeAffix()] = 1;
        global.stats.apo_uni['l'] = 1;
    }
    let tier = expansionResetTier[type] || 0;
    let done = {
        // barren_soil, red_tape and cramped are completed mid-run by reaching a goal (see expansionGoals in main.js)
        gloom_age: type === 'blackhole',
        land_limit: type === 'bioseed' && !global.race['rationed'],
        rationed: type === 'bioseed',
        dark_ages: type === 'blackhole',
        doomsday: type === 'ascend' && global.stats.days <= 2000,
        total_collapse: type === 'ascend',
        hell_siege: type === 'descension',
        eden_gate: type === 'apotheosis',
        plague: type === 'blackhole',
        endless_night: type === 'ascend',
        iron_rule: type === 'descension',
        last_light: type === 'extinction',
        abyssal_path: type === 'abyssal',
        pilgrim_path: type === 'transcend',
        one_gov: tier >= 2
    };
    // One Government: a reward the first time you finish it with each government
    if (global.race['one_gov'] && tier >= 2 && global.civic.govern && global.civic.govern.type !== 'anarchy'){
        if (!global.stats['ex3'] || typeof global.stats.ex3 !== 'object'){ global.stats['ex3'] = {}; }
        let og = global.stats.ex3.one_gov_done || (global.stats.ex3.one_gov_done = {});
        let g = global.civic.govern.type;
        if (!og[g]){
            og[g] = 1;
            global.stats.ex3.sigils = (global.stats.ex3.sigils || 0) + 30;
            global.stats.ex3.relics = (global.stats.ex3.relics || 0) + 2;
        }
    }
    Object.keys(done).forEach(function(c){
        if (global.race[c] && done[c]){
            unlockAchieve(c);
        }
    });
    let had = function(c){ return global.race[c] || global.race[`exp_done_${c}`]; };
    if (type === 'bioseed' && had('barren_soil') && had('red_tape') && had('gloom_age') && had('cramped')){
        unlockAchieve('gauntlet');
    }
}
