/* EUROPE 1914 — Autonomous World Simulation 2.0
 * Profile: historical strategic behaviour, active pace, no scripted historical events.
 * This module uses the existing map, diplomacy hooks and military simulation.
 */
(function () {
 'use strict';
 const STORAGE_KEY = 'wwi-autonomous-ai-v1';
 const PROFILE_KEY = 'wwi-simulation-profile';
 const EVENT_MODE_KEY = 'wwi-event-mode';
 const PROFILE = 'historical';
 const EVENT_MODE = 'none';
 const WEEK_GUARD = '__wwiAiLastProcessedWeek';
 const RIVALRIES = {
  'AUSTRO_HUNGARY|SRB': { tension: 68, growth: .46, attacker: 'AUSTRO_HUNGARY', threshold: 82, label: 'Австро-сербский кризис' },
  'DEU|FRA': { tension: 48, growth: .27, attacker: 'DEU', threshold: 86, label: 'Эльзасско-лотарингский вопрос' },
  'DEU|RUSSIAN_EMPIRE': { tension: 45, growth: .25, attacker: 'DEU', threshold: 87, label: 'Германо-русское соперничество' },
  'AUSTRO_HUNGARY|RUSSIAN_EMPIRE': { tension: 43, growth: .23, attacker: 'AUSTRO_HUNGARY', threshold: 88, label: 'Балканское соперничество' },
  'RUSSIAN_EMPIRE|TUR': { tension: 42, growth: .22, attacker: 'RUSSIAN_EMPIRE', threshold: 88, label: 'Русско-османское соперничество' },
  'AUSTRO_HUNGARY|ITA': { tension: 38, growth: .18, attacker: 'ITA', threshold: 90, label: 'Адриатический спор' },
  'DEU|GBR': { tension: 34, growth: .16, attacker: 'DEU', threshold: 92, label: 'Морское и колониальное соперничество' },
  'BGR|SRB': { tension: 40, growth: .24, attacker: 'BGR', threshold: 88, label: 'Балканский территориальный спор' },
  'GRC|TUR': { tension: 38, growth: .20, attacker: 'GRC', threshold: 89, label: 'Эгейский конфликт интересов' },
  'AUSTRO_HUNGARY|ROU': { tension: 34, growth: .17, attacker: 'ROU', threshold: 91, label: 'Трансильванский вопрос' }
 };
 const HOSTILITY = {
  'AUSTRO_HUNGARY|SRB': .92, 'DEU|FRA': .76, 'DEU|RUSSIAN_EMPIRE': .72,
  'AUSTRO_HUNGARY|RUSSIAN_EMPIRE': .70, 'RUSSIAN_EMPIRE|TUR': .68,
  'AUSTRO_HUNGARY|ITA': .56, 'DEU|GBR': .48, 'BGR|SRB': .66,
  'GRC|TUR': .60, 'ROU|AUSTRO_HUNGARY': .52
 };
 let state = readState();
 let statusNode = null;
 function readState() {
  try {
   const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
   if (saved && saved.version === 2) return saved;
  } catch (_) {}
  return { version: 2, relations: {}, snapshots: {}, lastNewsWeek: {}, lastWeek: 0, warsStarted: 0, warsEnded: 0 };
 }
 function save() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {} }
 function pairKey(a, b) { return [a, b].sort().join('|'); }
 function isLandEdge(i, j) {
  const key = i < j ? i + ',' + j : j + ',' + i;
  return !(typeof seaConnectionPairs !== 'undefined' && seaConnectionPairs.has(key));
 }
 function ensureStatus() {
  if (statusNode || !document.getElementById('military-status')) return;
  statusNode = document.createElement('div');
  statusNode.id = 'ai-simulation-status';
  statusNode.style.cssText = 'margin-top:6px;padding:6px 8px;border-left:2px solid #c5a15b;background:#c5a15b12;color:var(--muted,#b8b2a5);font-size:11px;line-height:1.45';
  document.getElementById('military-status').insertAdjacentElement('afterend', statusNode);
 }
 function report(message) {
  ensureStatus();
  if (statusNode) statusNode.textContent = message;
 }
 function addNews(title, description, id) {
  if (typeof eventState === 'undefined' || !Array.isArray(eventState.history)) return;
  eventState.history.push({ id: id || 'ai-diplomacy', title, date: currentGameDate().toISOString().slice(0, 10), mapNote: description });
  if (eventState.history.length > 300) eventState.history.splice(0, eventState.history.length - 300);
  if (typeof persistEvents === 'function') persistEvents();
  if (typeof renderEventPanel === 'function') renderEventPanel();
 }
 function countriesOnMap() {
  return [...new Set(Object.keys(regionByCid || {}).map(cid => stateParent(cid)))].filter(key => (compositeStates[key]?.parts || [key]).some(cid => (regionByCid[cid] || []).length));
 }
 function buildBorderCounts(graph) {
  const counts = new Map();
  for (const [i, neighbours] of graph) {
   const aLayer = regionLayers[i];
   if (!aLayer) continue;
   const a = stateParent(aLayer.feature.properties.cid);
   for (const j of neighbours) {
    if (j <= i || !isLandEdge(i, j)) continue;
    const bLayer = regionLayers[j];
    if (!bLayer) continue;
    const b = stateParent(bLayer.feature.properties.cid);
    if (!a || !b || a === b) continue;
    const key = pairKey(a, b);
    counts.set(key, (counts.get(key) || 0) + 1);
   }
  }
  return counts;
 }
 function relationFor(key, base) {
  if (!state.relations[key]) state.relations[key] = { tension: base?.tension ?? 12, growth: base?.growth ?? .025, lastNotice: 0, cooldownUntil: 0 };
  return state.relations[key];
 }
 function atWar(a, b) {
  return (activeWars || []).some(w => w.status === 'active' &&
   ((sideHas(w, 'attacker', a) && sideHas(w, 'defender', b)) ||
    (sideHas(w, 'attacker', b) && sideHas(w, 'defender', a))));
 }
 function sideHas(war, side, key) {
  const list = side === 'attacker' ? war.attackerCids : war.defenderCids;
  return (list || []).some(cid => stateParent(cid) === key);
 }
 function countryStrength(key) {
  const s = getMilitaryState(key);
  return Math.max(1, Number(s.fielded || 0) + Math.max(0, Number(s.maxMobilization || 0) - Number(s.fielded || 0) - Number(s.casualties || 0)) * .24);
 }
 function pickMainPart(key) {
  if (typeof stateMainPart === 'function') return stateMainPart(key);
  return (compositeStates[key]?.parts || [key]).find(cid => regionByCid[cid]?.length) || key;
 }
 function declareAiWar(attacker, defender, relation, week) {
  const a = pickMainPart(attacker), d = pickMainPart(defender);
  if (!a || !d || !regionByCid[a]?.length || !regionByCid[d]?.length) return false;
  if (atWar(attacker, defender)) return false;
  const war = eventStartWar(a, d, relation.label || (militaryLabel(attacker) + ' — ' + militaryLabel(defender)));
  if (!war) return false;
  war.aiGenerated = true;
  war.aiProfile = PROFILE;
  war.aiStartWeek = week;
  const defenderCount = (compositeStates[defender]?.parts || [defender]).reduce((n, cid) => n + (regionByCid[cid]?.length || 0), 0);
  const attackerCount = (compositeStates[attacker]?.parts || [attacker]).reduce((n, cid) => n + (regionByCid[cid]?.length || 0), 0);
  state.snapshots[war.id] = { attacker, defender, attackerCount, defenderCount, startWeek: week };
  relation.cooldownUntil = week + 156;
  relation.tension = 18;
  state.warsStarted++;
  addNews('Военный кризис перерос в войну: ' + militaryLabel(attacker) + ' — ' + militaryLabel(defender),
   'Правительства не смогли урегулировать территориальные и стратегические противоречия. Война началась по решению автономного ИИ, без заранее заданного исторического события.', 'ai-war');
  save();
  return true;
 }
 function processDiplomacy(borderCounts, countries, week) {
  let highest = null;
  for (const [key, borders] of borderCounts) {
   const [a, b] = key.split('|');
   if (!countries.includes(a) || !countries.includes(b) || atWar(a, b)) continue;
   const base = RIVALRIES[key] || { tension: 12, growth: .025, threshold: 96, attacker: a, label: 'Пограничное соперничество' };
   const relation = relationFor(key, base);
   if (week < relation.cooldownUntil) continue;
   const strategicGrowth = base.growth * Math.min(1.7, 1 + Math.max(0, borders - 1) * .035);
   relation.tension = Math.min(100, relation.tension + strategicGrowth);
   if (!highest || relation.tension > highest.tension) highest = { a, b, tension: relation.tension, label: base.label };
   if (relation.tension >= 55 && relation.tension < base.threshold && relation.lastNotice < Math.floor(relation.tension / 10) * 10) {
    relation.lastNotice = Math.floor(relation.tension / 10) * 10;
    addNews('Дипломатический кризис: ' + base.label,
     'Напряжённость между ' + militaryLabel(a) + ' и ' + militaryLabel(b) + ' достигла ' + Math.round(relation.tension) + '/100. Генеральные штабы изучают варианты мобилизации, правительства обмениваются нотами протеста.', 'ai-crisis');
   }
   if (relation.tension < base.threshold) continue;
   const attacker = base.attacker === b ? b : a;
   const defender = attacker === a ? b : a;
   const ratio = countryStrength(attacker) / countryStrength(defender);
   const aggression = HOSTILITY[key] ?? .32;
   const readiness = Math.max(.18, Math.min(1.25, .48 + ratio * .24));
   const chance = Math.min(.22, (.025 + (relation.tension - base.threshold) * .008) * aggression * readiness);
   if (Math.random() < chance && declareAiWar(attacker, defender, relation, week)) return { started: true, attacker, defender };
  }
  return { started: false, highest };
 }
 function updateWarOutcomes(week) {
  for (const war of (activeWars || []).filter(w => w.status === 'active' && w.aiGenerated)) {
   const snapshot = state.snapshots[war.id];
   if (!snapshot) continue;
   const defenderParts = compositeStates[snapshot.defender]?.parts || [snapshot.defender];
   const attackerParts = compositeStates[snapshot.attacker]?.parts || [snapshot.attacker];
   const defenderRemaining = defenderParts.reduce((n, cid) => n + (regionByCid[cid]?.length || 0), 0);
   const attackerRemaining = attackerParts.reduce((n, cid) => n + (regionByCid[cid]?.length || 0), 0);
   const defenderState = getMilitaryState(snapshot.defender);
   const attackerState = getMilitaryState(snapshot.attacker);
   const defenderLossRatio = defenderState.maxMobilization ? defenderState.casualties / defenderState.maxMobilization : 0;
   const attackerLossRatio = attackerState.maxMobilization ? attackerState.casualties / attackerState.maxMobilization : 0;
   let result = '';
   if (snapshot.defenderCount > 0 && defenderRemaining / snapshot.defenderCount <= .28) result = 'Поражение ' + militaryLabel(snapshot.defender) + ': большая часть территории потеряна.';
   else if (snapshot.attackerCount > 0 && attackerRemaining / snapshot.attackerCount <= .28) result = 'Поражение ' + militaryLabel(snapshot.attacker) + ': наступление обернулось катастрофой.';
   else if (defenderLossRatio >= .48) result = 'Капитуляция ' + militaryLabel(snapshot.defender) + ': армия истощена.';
   else if (attackerLossRatio >= .48) result = 'Отступление ' + militaryLabel(snapshot.attacker) + ': армия истощена.';
   else if (week - snapshot.startWeek >= 156) result = 'Перемирие после затяжной войны: стороны истощены.';
   if (!result) continue;
   war.status = 'ended';
   war.result = result;
   state.warsEnded++;
   relationFor(pairKey(snapshot.attacker, snapshot.defender)).cooldownUntil = week + 208;
   addNews('Завершение войны: ' + war.name, result + ' Территориальные изменения, достигнутые на поле боя, сохраняются.', 'ai-peace');
   delete state.snapshots[war.id];
  }
 }
 async function processWeek(event) {
  const week = Number(event?.detail?.week || 0);
  if (!week || week === window[WEEK_GUARD]) return;
  window[WEEK_GUARD] = week;
  if (typeof buildAdjacencyGraph !== 'function' || !regionLayers?.length) return;
  let graph;
  try { graph = await buildAdjacencyGraph(); } catch (error) {
   report('Автономный ИИ: ошибка географии фронтов — ' + error.message);
   return;
  }
  const countries = countriesOnMap();
  const borders = buildBorderCounts(graph);
  const diplomacy = processDiplomacy(borders, countries, week);
  updateWarOutcomes(week);
  save();
  const active = (activeWars || []).filter(w => w.status === 'active').length;
  const top = diplomacy.highest;
  report('Автономный ИИ · Historical / Active · войны начаты: ' + state.warsStarted +
   ' · завершены: ' + state.warsEnded + ' · активны: ' + active +
   (top ? ' · напряжённость: ' + militaryLabel(top.a) + ' / ' + militaryLabel(top.b) + ' — ' + Math.round(top.tension) + '/100' : ''));
  if (typeof persistMilitary === 'function') persistMilitary();
 }
 function applyConfiguration() {
  localStorage.setItem(PROFILE_KEY, PROFILE);
  localStorage.setItem(EVENT_MODE_KEY, EVENT_MODE);
  // Keep the existing event engine available for custom user-created events,
  // but suppress its prewritten historical catalogue.
  localStorage.setItem('wwi-auto-events-disabled', '1');
  if (typeof autoEventsToggle !== 'undefined' && autoEventsToggle) autoEventsToggle.checked = true;
  report('Автономный ИИ включён. Профиль: Historical · интенсивность: Active · исторический каталог: отключён.');
 }
 window.addEventListener('wwi:week', processWeek);
 window.addEventListener('wwi:time-reset', () => {
  state = { version: 2, relations: {}, snapshots: {}, lastNewsWeek: {}, lastWeek: 0, warsStarted: 0, warsEnded: 0 };
  window[WEEK_GUARD] = 0;
  save();
  report('Мир сброшен. Автономная дипломатия начинает расчёт с исходной даты.');
 });
 applyConfiguration();
})();
