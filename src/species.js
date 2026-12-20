import { global } from './vars.js';
import { loc } from './locale.js';

export const expansionSpecies = {
    aurelian: { genus: 'humanoid', kind: 'food', value: 2 },
    nomari: { genus: 'humanoid', kind: 'growth', value: 3 },
    lynxari: { genus: 'carnivore', kind: 'army', value: 3 },
    bovari: { genus: 'herbivore', kind: 'storage', value: 3 },
    murin: { genus: 'small', kind: 'know', value: 1.5 },
    titanborn: { genus: 'giant', kind: 'storage', value: 4 },
    crocari: { genus: 'reptilian', kind: 'army', value: 3.5 },
    basilid: { genus: 'reptilian', kind: 'minmorale', value: 1 },
    corvian: { genus: 'avian', kind: 'know', value: 2 },
    mangrovi: { genus: 'plant', kind: 'storage', value: 3.5 },
    morellan: { genus: 'fungi', kind: 'food', value: 3 },
    silkweaver: { genus: 'insectoid', kind: 'tax', value: 3 },
    cetari: { genus: 'aquatic', kind: 'growth', value: 3.5 },
    nautilan: { genus: 'aquatic', kind: 'storage', value: 4.5 },
    mosskin: { genus: 'fey', kind: 'food', value: 3.5 },
    willowisp: { genus: 'fey', kind: 'morale', value: 1 },
    cinderdrake: { genus: 'heat', kind: 'army', value: 4 },
    glassling: { genus: 'heat', kind: 'know', value: 2.5 },
    ursari: { genus: 'polar', kind: 'army', value: 4.5 },
    snowhare: { genus: 'polar', kind: 'growth', value: 4 },
    fenneki: { genus: 'sand', kind: 'tax', value: 3.5 },
    duneworm: { genus: 'sand', kind: 'food', value: 4 },
    scarabid: { genus: 'sand', kind: 'storage', value: 5 },
    ashfiend: { genus: 'demonic', kind: 'tax', value: 4 },
    gloamkin: { genus: 'demonic', kind: 'army', value: 5 },
    sulfurite: { genus: 'demonic', kind: 'food', value: 4.5 },
    ophanim: { genus: 'angelic', kind: 'know', value: 3 },
    luminari: { genus: 'angelic', kind: 'minmorale', value: 1.5 },
    virtueborn: { genus: 'angelic', kind: 'growth', value: 4.5 },
    clockwork: { genus: 'synthetic', kind: 'tax', value: 4.5 },
    myrion: { genus: 'synthetic', kind: 'storage', value: 5.5 },
    circuitling: { genus: 'synthetic', kind: 'food', value: 5 },
    dreamer: { genus: 'eldritch', kind: 'know', value: 3.5 },
    riftborn: { genus: 'eldritch', kind: 'army', value: 5.5 },
    starspawn: { genus: 'eldritch', kind: 'storage', value: 6 },
    prismari: { genus: 'crystalline', kind: 'know', value: 2 },
    quartzkin: { genus: 'crystalline', kind: 'storage', value: 3 },
    obsidian: { genus: 'crystalline', kind: 'army', value: 4 },
    opaline: { genus: 'crystalline', kind: 'morale', value: 1 },
    berylite: { genus: 'crystalline', kind: 'food', value: 3 },
    zephyri: { genus: 'aetheric', kind: 'growth', value: 3 },
    nimbus: { genus: 'aetheric', kind: 'storage', value: 4 },
    aurorin: { genus: 'aetheric', kind: 'know', value: 2.5 },
    tempestri: { genus: 'aetheric', kind: 'army', value: 4.5 },
    halcyon: { genus: 'aetheric', kind: 'minmorale', value: 1 },
    urskin: { genus: 'omnivore', kind: 'food', value: 3 },
    bristari: { genus: 'omnivore', kind: 'storage', value: 4 },
    badgerfolk: { genus: 'omnivore', kind: 'army', value: 3 },
    procyoni: { genus: 'omnivore', kind: 'tax', value: 3 },
    hedgeling: { genus: 'omnivore', kind: 'know', value: 2.5 },

};
export const expansionGenera = ['crystalline','aetheric'];
export function registerExpansionSpecies(races, traits, genera){
    expansionGenera.forEach(genus => {
        let trait = `ex_${genus}_nature`;
        genera[genus] = { traits: { [trait]: 1 }, oppose: [] };
        traits[trait] = { name: loc(`trait_${trait}_name`), desc: loc(`trait_${trait}`), type: 'genus', origin: genus, taxonomy: 'utility', val: 2,
            vars(rank){ return [Math.max(0, Number(rank) || global.race[trait] || 1)]; } };
    });
    Object.keys(expansionSpecies).forEach(key => {
        let def = expansionSpecies[key];
        let trait = `ex_${key}_gift`;
        traits[trait] = {
            name: loc(`trait_${trait}_name`), desc: loc(`trait_${trait}`), type: 'major', origin: key, taxonomy: 'utility', val: 4,
            vars(rank){ return [def.value * (Number(rank) || global.race[trait] || 1)]; }
        };
        races[key] = {
            name: loc(`race_${key}`), desc: loc(`race_${key}_desc`), type: def.genus,
            home: loc(`race_${key}_home`), entity: loc(`race_${key}_entity`), traits: { [trait]: 1 },
            solar: Object.fromEntries(['red','hell','gas','gas_moon','dwarf'].map(planet => [planet, loc(`race_${key}_solar_${planet}`)])),
            fanaticism: trait, basic(){ return true; }
        };
    });
}
export function expansionTraitBonus(kind){
    let total = 0;
    Object.keys(expansionSpecies).forEach(key => {
        let def = expansionSpecies[key];
        if (def.kind === kind){ total += def.value * (global.race[`ex_${key}_gift`] || 0); }
    });
    if (kind === 'storage'){ total += global.race.ex_crystalline_nature || 0; }
    if (kind === 'growth'){ total += global.race.ex_aetheric_nature || 0; }
    return total;
}
