// Area of a combat ability, drawn on the map when a player uses it. Base values, talents not applied.
// Radii from the vault note darktide-ability-radii (each re-read in the game source):
//   veteran shout 9 m   talent/talent_settings_veteran.lua:199 (veteran_3)
//   ogryn taunt 12 m    ability_templates/ogryn_taunt_shout.lua:3
//   arbitrator shout 6 m ring  ability_templates/adamant_shout.lua:84
//   zealot relic 10 m   equipment/weapon_templates/combat_abilities/zealot_relic.lua:117 (channel 5.5 s)
//   psyker dome 6 m     drawn from the live force field unit instead (A lines)
// Ability ids are the entry names of scripts/settings/ability/player_abilities/abilities/*.lua.
'use strict';

const AREA = {
  veteran_combat_ability_shout: { r: 9, s: 3, label: 'voice of command' },
  ogryn_taunt_shout: { r: 12, s: 3, label: 'taunt' },
  adamant_shout: { r: 6, s: 3, label: 'shout' },
  adamant_shout_improved: { r: 6, s: 3, label: 'shout' },
  zealot_relic: { r: 10, s: 5.5, label: 'relic' },
};

module.exports = { AREA };
