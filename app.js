'use strict';

// ── CONSTANTS ──────────────────────────────────────────────────────────────
const CONTRACT_KW  = 66;
const RATE_PER_KWH = 7.5;   // ₹ per kWh
const DAILY_BUDGET = parseFloat(localStorage.getItem('em_budget') || '1500');

// ── AUTH ───────────────────────────────────────────────────────────────────
function checkAuth() {
  const page = location.pathname.split('/').pop() || 'index.html';
  if (page === 'index.html') return;
  if (!sessionStorage.getItem('em_auth')) location.href = 'index.html';
}

function logout() {
  sessionStorage.removeItem('em_auth');
  location.href = 'index.html';
}

function getUser() {
  try { return JSON.parse(sessionStorage.getItem('em_auth') || '{}'); } catch { return {}; }
}

// ── MACHINE STORE ──────────────────────────────────────────────────────────
const DEFAULT_MACHINES = [
  { id:1, name:'Lathe M-01',    type:'Lathe',     zone:'Zone A', base:12.4, status:'on',   installedOn:'2024-01-15' },
  { id:2, name:'Press M-02',    type:'Press',     zone:'Zone A', base:8.1,  status:'on',   installedOn:'2024-01-15' },
  { id:3, name:'Furnace M-03',  type:'Furnace',   zone:'Zone B', base:18.7, status:'warn', installedOn:'2023-06-10' },
  { id:4, name:'HVAC Unit',     type:'HVAC',      zone:'Zone C', base:6.3,  status:'on',   installedOn:'2023-06-10' },
  { id:5, name:'Drill M-05',    type:'Drill',     zone:'Zone A', base:3.2,  status:'off',  installedOn:'2024-03-01' },
  { id:6, name:'Conveyor M-06', type:'Conveyor',  zone:'Zone B', base:3.8,  status:'on',   installedOn:'2024-03-01' },
  { id:7, name:'Compressor',    type:'Compressor',zone:'Zone C', base:5.1,  status:'on',   installedOn:'2024-06-20' },
  { id:8, name:'CNC M-08',      type:'CNC',       zone:'Zone B', base:9.6,  status:'off',  installedOn:'2025-01-05' },
];

function getMachines() {
  try { return JSON.parse(localStorage.getItem('em_machines') || 'null') || DEFAULT_MACHINES; }
  catch { return DEFAULT_MACHINES; }
}

function saveMachines(machines) {
  localStorage.setItem('em_machines', JSON.stringify(machines));
}

function getNextId() {
  const machines = getMachines();
  return machines.length ? Math.max(...machines.map(m => m.id)) + 1 : 1;
}

// ── LIVE DATA ──────────────────────────────────────────────────────────────
function liveKw(machine) {
  if (machine.status === 'off') return 0;
  const noise = (Math.random() - 0.5) * machine.base * 0.12;
  const warn_mult = machine.status === 'warn' ? 1.38 : 1;
  return Math.max(0.1, +(machine.base * warn_mult + noise).toFixed(2));
}

function totalLiveKw() {
  return getMachines().reduce((s, m) => s + liveKw(m), 0);
}

function costPerHour(kw) { return kw * RATE_PER_KWH; }
function todayCost(machine) {
  // simulate hours run * avg kw * rate
  const hrs = machine.status === 'off' ? 2.1 : 7 + Math.random() * 1.5;
  return +(machine.base * hrs * RATE_PER_KWH).toFixed(0);
}

// ── ALERTS STORE ───────────────────────────────────────────────────────────
const DEFAULT_ALERTS = [
  { id:1, severity:'critical', title:'Peak Demand Warning',    desc:'Load reached 94% of contracted limit (61.8 / 66 kW). Penalty charges may apply.',     time:'03:18 PM', machine:'System', read:false },
  { id:2, severity:'warn',     title:'Furnace M-03 Anomaly',   desc:'Power draw is 38% above 7-day baseline. Possible sensor fault or mechanical wear.',    time:'01:45 PM', machine:'Furnace M-03', read:false },
  { id:3, severity:'warn',     title:'Daily Budget Threshold', desc:'₹ 1,240 of ₹ 1,500 daily cap consumed. Current rate will exceed budget by ~17:00.',    time:'11:22 AM', machine:'System', read:false },
  { id:4, severity:'info',     title:'Shift Optimization',     desc:'Automated load scheduling reduced morning peak by 7.2 kW, saving ₹ 318 vs prior day.', time:'09:05 AM', machine:'System', read:true },
];

function getAlerts() {
  try { return JSON.parse(localStorage.getItem('em_alerts') || 'null') || DEFAULT_ALERTS; }
  catch { return DEFAULT_ALERTS; }
}

function saveAlerts(alerts) {
  localStorage.setItem('em_alerts', JSON.stringify(alerts));
}

function unreadCount() {
  return getAlerts().filter(a => !a.read).length;
}

// ── REPORT DATA ─────────────────────────────────────────────────────────────
const MONTHLY_HISTORY = {
  'Jan 2026': { units:3620, cost:27150, penalties:800,  savings:1200 },
  'Feb 2026': { units:3480, cost:26100, penalties:400,  savings:2800 },
  'Mar 2026': { units:3840, cost:28800, penalties:1200, savings:3400 },
  'Apr 2026': { units:1560, cost:11700, penalties:200,  savings:800  },
};

// ── CLOCK ──────────────────────────────────────────────────────────────────
function startClock(el) {
  if (!el) return;
  const tick = () => {
    const n = new Date();
    el.textContent = n.toLocaleTimeString('en-IN', { hour:'2-digit', minute:'2-digit', second:'2-digit' });
  };
  tick();
  setInterval(tick, 1000);
}

// ── TOAST ──────────────────────────────────────────────────────────────────
let _toastTimer;
function toast(msg, type = 'accent') {
  let el = document.getElementById('_toast');
  if (!el) {
    el = document.createElement('div');
    el.id = '_toast'; el.className = 'toast';
    document.body.appendChild(el);
  }
  const icon = type === 'ok' ? '✓' : type === 'danger' ? '✕' : '⚡';
  const col  = type === 'ok' ? 'var(--ok)' : type === 'danger' ? 'var(--danger)' : 'var(--accent)';
  el.style.borderColor = col; el.style.color = col;
  el.innerHTML = `<span>${icon}</span>${msg}`;
  el.classList.add('show');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

// ── MODAL ──────────────────────────────────────────────────────────────────
function openModal(id)  { document.getElementById(id)?.classList.add('open'); }
function closeModal(id) { document.getElementById(id)?.classList.remove('open'); }

// ── RING ───────────────────────────────────────────────────────────────────
function updateRing(ringId, valId, kw, max) {
  const arc = document.querySelector(`#${ringId} .ring-fill`);
  const val = document.getElementById(valId);
  if (!arc || !val) return;
  const r = 65, circ = 2 * Math.PI * r;
  const pct = Math.min(kw / max, 1);
  arc.style.strokeDasharray  = circ;
  arc.style.strokeDashoffset = circ * (1 - pct);
  arc.style.stroke = pct > .88 ? 'var(--danger)' : pct > .72 ? 'var(--warn)' : 'var(--accent)';
  val.textContent = kw.toFixed(1);
}

// ── NAV BADGE SYNC ─────────────────────────────────────────────────────────
function syncBadges() {
  const n = unreadCount();
  document.querySelectorAll('.nav-badge').forEach(b => {
    b.textContent = n;
    b.style.display = n === 0 ? 'none' : '';
  });
}

// ── SIDEBAR USER ───────────────────────────────────────────────────────────
function renderSbUser() {
  const u = getUser();
  const nameEl = document.getElementById('sb-uname');
  const roleEl = document.getElementById('sb-urole');
  if (nameEl) nameEl.textContent = u.name || 'Factory Admin';
  if (roleEl) roleEl.textContent = u.role || 'Administrator';
}

// ── INIT ───────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  checkAuth();
  startClock(document.getElementById('tb-clock'));
  syncBadges();
  renderSbUser();
  document.querySelectorAll('.overlay').forEach(o => {
    o.addEventListener('click', e => { if (e.target === o) o.classList.remove('open'); });
  });
});
