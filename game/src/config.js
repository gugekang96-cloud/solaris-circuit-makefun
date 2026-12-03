// Solaris Circuit — Vehicle specs, rival profiles, and race configuration
window.Solaris = window.Solaris || {};

const GAME_CONFIG = {
  fixedDt: 1 / 60,
  totalLaps: 3,
  kmhScale: 0.42, // world px/s -> display KM/H (~270-305 KM/H peak with nitro)
  cupPoints: [25, 18, 15, 12, 10, 8],
  storageKeyRecords: 'solaris_circuit_records_v1',
  storageKeyGhosts: 'solaris_circuit_ghosts_v1',
};

const CAR_SPECS = [
  {
    id: 'valkyrie',
    name: 'VALKYRIE GT-7',
    number: '07',
    role: 'Balanced Grand Tourer',
    primary: '#e63946',
    secondary: '#ffd166',
    trim: '#1b1f2a',
    shape: 'gt',
    topSpeed: 645,
    accel: 495,
    brake: 650,
    grip: 7.4,
    driftGrip: 2.35,
    turnRate: 3.15,
    driftBoostPower: 1.0,
    stats: { speed: 84, accel: 84, grip: 85, drift: 86 },
  },
  {
    id: 'zephyr',
    name: 'ZEPHYR RS',
    number: '14',
    role: 'High-Grip Apex Carver',
    primary: '#0ea5e9',
    secondary: '#f8fafc',
    trim: '#0f2942',
    shape: 'aero',
    topSpeed: 626,
    accel: 525,
    brake: 700,
    grip: 8.6,
    driftGrip: 2.75,
    turnRate: 3.45,
    driftBoostPower: 0.96,
    stats: { speed: 78, accel: 90, grip: 96, drift: 80 },
  },
  {
    id: 'titan',
    name: 'TITAN V10',
    number: '88',
    role: 'Top-Speed Prototype',
    primary: '#2563eb',
    secondary: '#fb923c',
    trim: '#111827',
    shape: 'proto',
    topSpeed: 678,
    accel: 468,
    brake: 615,
    grip: 6.7,
    driftGrip: 2.15,
    turnRate: 2.95,
    driftBoostPower: 1.05,
    stats: { speed: 97, accel: 79, grip: 74, drift: 82 },
  },
  {
    id: 'kestrel',
    name: 'KESTREL DRIFT',
    number: '23',
    role: 'Agile Drift Specialist',
    primary: '#10b981',
    secondary: '#fde047',
    trim: '#0f241d',
    shape: 'wide',
    topSpeed: 636,
    accel: 512,
    brake: 660,
    grip: 7.1,
    driftGrip: 2.0,
    turnRate: 3.38,
    driftBoostPower: 1.18,
    stats: { speed: 81, accel: 88, grip: 80, drift: 98 },
  },
];

const AI_RIVALS = [
  { name: 'L. MORETTI', carId: 'titan', primary: '#f97316', secondary: '#fef3c7', number: '11', skill: 0.99, aggro: 0.85, laneBias: -0.22 },
  { name: 'K. TAKAHASHI', carId: 'zephyr', primary: '#06b6d4', secondary: '#ffffff', number: '04', skill: 0.955, aggro: 0.65, laneBias: 0.18 },
  { name: 'S. LINDQVIST', carId: 'kestrel', primary: '#a855f7', secondary: '#fde047', number: '19', skill: 0.925, aggro: 0.72, laneBias: -0.05 },
  { name: 'M. DELGADO', carId: 'valkyrie', primary: '#eab308', secondary: '#1e293b', number: '32', skill: 0.895, aggro: 0.60, laneBias: 0.30 },
  { name: 'R. VOSS', carId: 'titan', primary: '#ec4899', secondary: '#f8fafc', number: '55', skill: 0.865, aggro: 0.52, laneBias: -0.32 },
];

function getCarSpecById(id) {
  return CAR_SPECS.find((c) => c.id === id) || CAR_SPECS[0];
}

function formatRaceTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--.--';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const hundredths = Math.floor((seconds - Math.floor(seconds)) * 100);
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  const hh = String(hundredths).padStart(2, '0');
  return `${mm}:${ss}.${hh}`;
}

function ordinalSuffix(pos) {
  if (pos === 1) return 'ST';
  if (pos === 2) return 'ND';
  if (pos === 3) return 'RD';
  return 'TH';
}

window.Solaris.Config = {
  GAME_CONFIG,
  CAR_SPECS,
  AI_RIVALS,
  getCarSpecById,
  formatRaceTime,
  ordinalSuffix,
};
