/* VoxMask background service worker: badge, keyboard shortcut, first run. */
importScripts('sites.js');
const S = self.VoxMaskSites;

async function getTabStatus(tabId) {
  const key = 'tab:' + tabId;
  const got = await chrome.storage.session.get(key);
  return got[key] || {};
}

let queue = Promise.resolve();
function setFrameStatus(tabId, frameId, status) {
  queue = queue.then(() => writeFrameStatus(tabId, frameId, status)).catch(() => {});
  return queue;
}

async function writeFrameStatus(tabId, frameId, status) {
  const key = 'tab:' + tabId;
  const frames = await getTabStatus(tabId);
  frames[frameId] = status;
  await chrome.storage.session.set({ [key]: frames });
  await refreshBadge(tabId, frames);
}

function summarize(frames) {
  const list = Object.values(frames || {});
  return {
    masking: list.some((f) => f.masking),
    live: list.reduce((n, f) => n + (f.live || 0), 0),
    speechApiUsed: list.some((f) => f.speechApiUsed),
    restartHint: list.some((f) => f.restartHint),
  };
}

async function refreshBadge(tabId, frames) {
  const sum = summarize(frames);
  let text = '';
  let color = '#7c6cff';
  if (sum.masking) {
    text = 'ON';
    color = '#16a34a';
  }
  if (sum.speechApiUsed || sum.restartHint) {
    text = '!';
    color = '#f59e0b';
  }
  try {
    await chrome.action.setBadgeText({ tabId, text });
    await chrome.action.setBadgeBackgroundColor({ tabId, color });
    if (chrome.action.setBadgeTextColor) await chrome.action.setBadgeTextColor({ tabId, color: '#ffffff' });
  } catch (e) { /* tab closed */ }
}

async function clearTab(tabId) {
  await chrome.storage.session.remove('tab:' + tabId);
  try { await chrome.action.setBadgeText({ tabId, text: '' }); } catch (e) { /* ignore */ }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false;
  if (msg.type === 'voxmask:frame-status' && sender.tab) {
    setFrameStatus(sender.tab.id, sender.frameId || 0, msg.status || {});
    return false;
  }
  if (msg.type === 'voxmask:get-tab-status') {
    getTabStatus(msg.tabId).then((frames) => sendResponse(summarize(frames)));
    return true;
  }
  return false;
});

chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.status === 'loading' && info.url !== undefined) clearTab(tabId);
});
chrome.tabs.onRemoved.addListener((tabId) => clearTab(tabId));

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-site') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.url) return;
  let host;
  try {
    const u = new URL(tab.url);
    if (!/^https?:$/.test(u.protocol)) return;
    host = S.normalizeHost(u.hostname);
  } catch (e) {
    return;
  }
  const settings = S.withDefaults(await chrome.storage.local.get(null));
  const now = S.decide(host, settings).active;
  const overrides = S.setSiteChoice(settings, host, !now);
  await chrome.storage.local.set({ overrides, enabled: true });
});

chrome.runtime.onInstalled.addListener(async (details) => {
  const current = await chrome.storage.local.get(null);
  await chrome.storage.local.set(S.withDefaults(current));
  if (details.reason === 'install') {
    chrome.tabs.create({ url: chrome.runtime.getURL('src/lab.html?welcome=1') });
  }
});
