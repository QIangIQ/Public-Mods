// Values derived in the app from the Link's raw numbers.
'use strict';

// Dodge efficiency: same maths as NumericUI's _calculate_dodge_diminishing_return
// (NumericUI/scripts/mods/NumericUI/HudElementDodgeCount.lua:211-243), fed by the raw S keys.
function dodge(s) {
  if (s.dodges == null) return null;
  const extra = Math.round(s.extra_dodges || 0);
  const drStart = (s.dodge_dr_start ?? 2) + extra;
  const drLimit = drStart + (s.dodge_dr_limit ?? 1);
  let n = Math.min(s.dodges, drLimit + drStart);
  const cooled = s.dodge_cd_left != null && s.dodge_cd_left < 0;
  if (cooled && !s.is_dodging) n = 0;
  if (cooled && !s.slide_was_cd && s.sliding) n = 0;
  const mod = s.dodge_dr_dist ?? 1;
  const dr = (1 - mod) + mod * (1 - Math.min(Math.max(n - drStart, 0), drLimit) / drLimit);
  return { current: n, efficient: drStart, limit: drLimit, distance: dr };
}

// Seconds until a knocked-down teammate dies, from the slope of their health while DOWNED
// (a knocked-down player's health is the bleedout pool; note in Dio's Handholder
// DiosHandholder_bleedout.lua). Needs at least 1 s of samples; null otherwise.
function bleedout(hist) {
  if (!hist || hist.length < 2) return null;
  const a = hist[0], b = hist[hist.length - 1];
  const dt = b[0] - a[0];
  if (dt < 1) return null;
  const rate = (a[1] - b[1]) / dt;
  return rate > 0 ? b[1] / rate : null;
}

module.exports = { dodge, bleedout };
