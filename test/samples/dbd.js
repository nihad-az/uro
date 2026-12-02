/* A small slice of dbd.tricky.lol's answers, in the same shape as the live API (checked 2 Dec 2026). */
const perks = {
  Ace_In_The_Hole: { categories: ['support'], name: 'Ace in the Hole', description: 'Items from Chests have a <b>{Tunable.S07P03.ModifyChestItemSecondAddonChance%}%</b> chance of an add-on.<br><span class="x">Keep</span> them.', role: 'survivor', character: 6, tunables: { 'modifychestitemsecondaddonchance%': [50, 75, 100] }, image: '/Game/UI/UMGAssets/Icons/Perks/DLC3/iconPerks_aceInTheHole' },
  BloodHound: { name: 'Bloodhound', description: 'Pools of blood are shown for <b>{Tunable.K01P01.Duration}</b> seconds. <img src=x onerror=alert(1)>', role: 'killer', character: 268435456, tunables: { duration: [2, 3, 4] }, image: '/Game/UI/UMGAssets/Icons/Perks/Kate/iconPerks_bloodhound' },
  SecondWind: { name: 'Second Wind', description: 'Become {Keyword.BrokenStatus} after healing. Press {Input.ActivatableButton1}.', role: 'survivor', character: 4, tunables: {}, image: '/Game/UI/UMGAssets/Icons/Perks/iconPerks_secondWind' },
  K26P01: { name: 'Dead Man’s Switch', description: 'Blocks gens.', role: 'killer', character: 268435484, tunables: {}, image: '/Game/UI/UMGAssets/Icons/Perks/iconPerks_deadManSwitch' }
};
for (let i = 0; i < 6; i++) perks['KP' + i] = { name: 'Killer Perk ' + i, description: 'K ' + i, role: 'killer', character: null, tunables: {}, image: '/x/iconPerks_k' + i };
for (let i = 0; i < 6; i++) perks['SP' + i] = { name: 'Survivor Perk ' + i, description: 'S ' + i, role: 'survivor', character: null, tunables: {}, image: '/x/iconPerks_s' + i };
const characters = {
  4: { name: 'Nea Karlsson', role: 'survivor' }, 6: { name: 'Ace Visconti', role: 'survivor' },
  268435456: { name: 'The Trapper', role: 'killer', item: 'Item_Slasher_Beartrap' },
  268435484: { name: 'The Mastermind', role: 'killer', item: 'Item_Slasher_Wesker' }
};
const items = {
  Item_Camper_Toolbox: { type: 'item', item_type: 'toolbox', name: 'Toolbox', bloodweb: 1, event: null, rarity: 'uncommon', image: '/x/iconItems_toolbox' },
  Item_Camper_MedKit: { type: 'item', item_type: 'medkit', name: 'Camping Aid Kit', bloodweb: 1, event: null, rarity: 'common', image: '/x/iconItems_medkit' },
  Item_Camper_AnniversaryToolbox: { type: 'item', item_type: 'toolbox', name: 'Anniversary Toolbox', bloodweb: 1, event: 'Anniversary2021', rarity: 'common', image: '/x/a' },
  Item_Camper_K32Emp: { type: 'item', item_type: null, name: 'EMP', bloodweb: 0, event: null, rarity: 'common', image: '/x/emp' },
  Item_Slasher_Beartrap: { type: 'power', item_type: null, name: 'Bear Trap', description: 'Traps.', image: '/x/iconPowers_trap' },
  Item_Slasher_Wesker: { type: 'power', item_type: null, name: 'Virulent Bound', description: 'Dash.', image: '/x/iconPowers_wesker' }
};
const addons = {};
for (let i = 0; i < 4; i++) addons['Addon_Toolbox_' + i] = { type: 'itemaddon', item_type: 'toolbox', parents: [], name: 'Toolbox Addon ' + i, description: 'T' + i, bloodweb: 1, rarity: 'common', image: '/x/iconAddon_tb' + i };
for (let i = 0; i < 3; i++) addons['Addon_Medkit_' + i] = { type: 'itemaddon', item_type: 'medkit', parents: [], name: 'Medkit Addon ' + i, description: 'M' + i, bloodweb: 1, rarity: 'rare', image: '/x/iconAddon_mk' + i };
for (let i = 0; i < 4; i++) addons['Addon_Beartrap_' + i] = { type: 'poweraddon', item_type: null, parents: ['Item_Slasher_Beartrap'], name: 'Trap Addon ' + i, description: 'B' + i, bloodweb: 1, rarity: 'veryrare', image: '/x/iconAddon_bt' + i };
for (let i = 0; i < 3; i++) addons['Addon_Wesker_' + i] = { type: 'poweraddon', item_type: null, parents: ['Item_Slasher_Wesker'], name: 'Uroboros Addon ' + i, description: 'W' + i, bloodweb: 1, rarity: 'rare', image: '/x/iconAddon_w' + i };
const shrine = { id: 621, perks: [{ id: 'BloodHound', bloodpoints: 100000, shards: 2000 }, { id: 'K26P01', bloodpoints: 100000, shards: 2000 }, { id: 'Ace_In_The_Hole', bloodpoints: 100000, shards: 2000 }, { id: 'SecondWind', bloodpoints: 100000, shards: 2000 }], start: 1796137200, end: 1796741999 };
module.exports = { perks, characters, items, addons, shrine };
