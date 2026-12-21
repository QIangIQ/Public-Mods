# QIQ Companion wire format (v1)

Files in `%APPDATA%\Fatshark\Darktide\` written by QIangIQsCompanionLink (tmp + rename each write):

- `qiq_companion_fast.txt` - every tick (setting "Updates per second", default 10 in a mission, 1 elsewhere). Self-contained: the app may miss writes, so nothing is sent only once.
- `qiq_companion_slow.json` - about once a second, only when changed: `{v, link, screen, errors, mission{id,name_key,havoc_rank,faction}, team[{slot,name,archetype,level,self,bot}], party{members[...],voting}, lobby{available,rows[{name,order{rank,charges,location,circs[{name}]}}],mine}}`.

Fast file: one record per line, comma separated, first field = tag.

| tag | fields | meaning |
|---|---|---|
| H | seq, gameplay_t, screen, replay 0/1, cost_ms | header; cost_ms = Lua time of the previous tick |
| B | name:tag+tag, ... | breed table (0-based index), every write; tags are the game's breed.tags among horde roamer elite special ogryn monster captain ritualist witch minion |
| M | x, y, z, yaw | you; yaw degrees clockwise from world +y (camera) |
| P | slot, x, y, z, yaw, hp, hp_max, tg, tg_max, state, coherent | teammate |
| Q | slot, key, value | per-slot raw value (abl_*, blz_*, ammo, ammo_max, warp_pct); abl_loc, blz_loc, melee_loc, ranged_loc = in-game names (QCL_names.lua) |
| U | id, breed_index, x, y, z, hp_frac | minion (hp empty for horde/roamer unless enabled) |
| S | key, value | your raw values; quell_src (link / autoquell) quell_counting quell_s quell_landing (Link's own quell-to-0 numbers, or QIangIQsAutoQuell mod.quell_readout when loaded, which adds quell_overload_ok); range_m (own raycast, range_finder method); ping_ms (clients); ovf_generated ovf_replenished ovf_overflowed ovf_shareable ovf_shared ovf_shared_total ovf_received ovf_host (toughness procs, QCL_mods.lua) |
| F | template, stacks, remaining_s | your buffs (remaining empty = no duration) |
| C | key, value | cumulative since mission start: dmg hits crits weak kills (you), acc_shots acc_hits acc_weak (your shots with hit data), pd ph pc pw pk pt:<slot> (each player: damage, hits, crits, weakspots, kills, damage taken), down:<slot>, spawn:<b>, death:<b>, ff:<from>><to> / ffn:<from>><to> (friendly fire damage / hits by attacker and target slot) |
| E | eseq, t, kind, a, b | events (warn, state); every write repeats the last 3 s; the app drops seen eseq |
| D | key, value | director / main path (pacing keys only when hosting) |
| T | stat, value | combined stat_buffs (non-default) |
| A | kind, owner_slot, x, y, z, yaw, remaining_s | force fields (dome / wall / field) |
| K | x, y, z, charges, max_charges, path_d | medicae stations (refreshed 1/s) |
| O | name, type, stage, stage_count, progression, total_progression, second_progression, inc, inc_max, time_left, ui_state | active mission objectives |
| V | name, node, node_count, node_type, left, next_type, next_lo, next_hi, end_lo, end_hi, loops | host only: active terror events; seconds to the next spawning node and to the last node (lo = hi exact; hi empty = waits on a kill or flow condition, a restart_when loop, or past the 80-node walk) |
| Y | wave_timer, wave_counter, num_waves | host only: terror trickle, while active |
| Z | horde_type, pre_stinger_at, num_waves, coordinated, breeds (name:min-max joined by +) | host only: the next rolled horde; timer in D horde_timer / horde_next_at |
| X | slot, breed, spawned, spawn_timer, foreshadow_stinger_timer, injected, coordinated | host only: one per specials slot |

B entries are `name:tags:challenge_rating`. Q keys include abl_/blz_ charges, max, missing, pct, paused, name; melee, ranged; ammo; warp_pct; path_d; coh_r, coh_limit; wounds, wounds_max, corrupt.

## Director internals (2026-11-24, host only)
`D` keys from PacingManager internals (pacing runs on the server): `horde_timer`, `horde_next_at` (finite only), `horde_triggered`, `horde_req_m`, `horde_wave`, `horde_max_active`, `horde_time_based` (horde_pacing.lua:12-48, 81-170); `specials_alive`, `specials_max`, `specials_next` (smallest positive slot spawn_timer) (specials_pacing.lua:214-220, 382, 1663-1676); `ramp_wait` (pacing_manager.lua:784-801); `spawned_minions` (MinionSpawnManager:num_spawned_minions, minion_spawn_manager.lua:395).

## Slow file mission additions (2026-11-24, every peer)
`mission.havoc_challenge`, `havoc_resistance`, `havoc_circumstances` (array), `havoc_modifiers` (array of {name, level, values}; values from HavocSettings.modifier_templates[name][level], game_mode_extension_havoc.lua:47-80), `mutators` (sorted names of MutatorManager._mutators, mutator_manager.lua:29-66). App model: `app/lib/director.js`.

## Slow file additions for other mods (2026-11-24)
`team[].account` (who_are_you mod.account_name, who_are_you.lua:43-58), `team[].true_level` / `prestige` / `additional_level` (true_level mod.get_true_levels, true_level.lua:565-575); omitted when those mods are not loaded. `global_stats`: {stat name: number} read with Managers.stats:read_user_stat(1, name) over the 105 names GlobalStat reads (QCL_global_stats.lua), every 30 s when connected and off the menu screen.

## Titles and replay identity (2026-11-24)
Slow `team[].title`: ProfileUtils.character_title_no_color(profile) (through QIangIQsCustomTitles when loaded). Replay only: `Q,<slot>,title,<text>` (commas replaced by spaces), `Q,<slot>,true_level,<n>`, `Q,<slot>,prestige,<n>` from the recorded profile (Replays PLAY.roster_of) and true_level for the recorded character id; cached per player, refreshed when the roster entry changes or every ~300 ticks.

## Information Overload / DTLogs style counters (2026-11-24)
C (cumulative, every player slot, from AttackReportManager.add_attack_result on registered minions): `pdm/pdr/pdx:<slot>` damage by attack type melee / ranged / other (attack_settings.lua:20), `pdb:<slot>` damage to monsters and captains, `pkb/pke/pks/pkl:<slot>` kills of boss / elite / special / lesser, `pbig:<slot>` biggest single hit (max, not a sum), `blk:<slot>` and `blkb:<slot>` blocks and broken blocks (Block.player_blocked_attack, block.lua:231-232 server + rpc to clients). E `state` lines get a 6th field: the in-game name of the minion that last hit that player within 3 s, on DOWNED / DEAD. Slow `mission.outcome` = GameModeManager `_end_conditions_met_outcome` (game_mode_manager.lua:404-423) once the mission ends.
Correction (same day): on a client the server blanks the target of a hit on a dead minion (attack_report_manager.lua:211-223). So `pdm/pdr/pdx` and `pbig` count every player hit on a non-player target; `pdb` misses boss killing blows on a client; `pkb/pke/pks/pkl` are counted at MinionDeathManager.set_dead (runs on clients via rpc_minion_set_dead, minion_death_manager.lua:257-263) and credited to the player who last hit that minion, else to a killing blow with no target reported in the last second. Exact on the host, approximate on a client.

## Frame time, carried items, private session, kill feed, Broker stimm (2026-11-24)
S `fps`, `frame_ms` (average over the export interval), `frame_worst_ms` (worst frame in it), from mod.update's dt (frames over 0.25 s are pauses); C `hitch` = frames over max(28 ms, 1.8 x running average), per mission. Q `pocket` / `stimm` (+ `_loc`) = weapon template of slot_pocketable / slot_pocketable_small for every player; Q `stm_charges/stm_max/stm_missing/stm_pct/stm_name/stm_paused` = ability type "pocketable_ability" (Broker stimm), same API as abl / blz. E `kill`: slot, in-game breed name, group (boss / elite / special) at each non-lesser kill credited by the death hook. Slow `mission.private` = host_type() == "singleplay" or party_immaterium:is_in_private_session(). Darktide CPU / memory are not in the Link: the app reads them (lib/procstats.js).

## Dodges and toughness damage per player (2026-11-25)
C `pdg:<slot>` = successful dodges (attacks dodged) counted from the dodge sound the server plays on the dodging player for every client (dodge.lua:181-192 -> player_unit_fx_extension.lua:1713-1750, :2420-2424; husks have the extension, player_character_unit_template.lua:366/529). C `ptg:<slot>` = toughness damage taken: sum of increases of toughness_damage between Link ticks (husks read the synced field, player_husk_toughness_extension.lua:29-32, 86-90); damage and regen inside one tick (0.1 s) net out, so it can read slightly low.
C `pdo:<slot>` / `psl:<slot>` = dodge rolls / slides: one per entry into the "dodging" / "sliding" character state, from PlayerUnitMoodExtension.update on every player unit (as Power_DI datasource_templates.lua:1116-1140 and AnotherScoreboard). `pdg` stays as "attacks dodged".
Defense (as Power_DI's defense and blocked-attacks reports, report_templates.lua:68-86, :180-196): C `ptb/pte/pts/ptl:<slot>` damage received from boss / elite / special / lesser minions, `ptm/ptr/ptx:<slot>` damage received by attack type, `bkb/bke/bks/bkl:<slot>` blocks by enemy group.
