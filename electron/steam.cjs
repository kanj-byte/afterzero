// Optional, GENUINE Steamworks seam. Nothing here fakes a Steam integration:
//
//  - The bridge stays inactive unless BOTH are true:
//      1. `steamworks.js` (the real native Steamworks bindings) is installed, and
//      2. AZ_STEAM_APP_ID names the app's real numeric Steam App ID.
//  - Without those, it reports why it is inactive and the game runs normally.
//
// Remaining work before shipping on Steam (documented in docs/STEAM_PACKAGING.md):
//  - register the real App ID, rebuild steamworks.js for Electron, wire achievements /
//    Steam Cloud to the game's existing save + unlockAchievement calls, and call
//    client.processCallbacks() every frame (or via a timer) once active.

function tryInitSteam() {
  const appId = process.env.AZ_STEAM_APP_ID;
  if (!appId || !/^\d+$/.test(appId)) {
    return { active: false, reason: 'AZ_STEAM_APP_ID not set — Steamworks integration not configured' };
  }
  let steamworks;
  try {
    // eslint-disable-next-line global-require
    steamworks = require('steamworks.js');
  } catch {
    return { active: false, reason: 'steamworks.js not installed — real Steamworks not yet integrated' };
  }
  try {
    const client = steamworks.init(Number(appId));
    return { active: true, client, appId: Number(appId), reason: 'Steamworks initialised' };
  } catch (err) {
    return { active: false, reason: `Steam init failed (is Steam running with this App ID?): ${err && err.message ? err.message : err}` };
  }
}

module.exports = { tryInitSteam };
