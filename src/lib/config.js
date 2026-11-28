export const DEFAULT_CONFIG = Object.freeze({
  paused: false,
  keepDisplayOn: false,
  inactivityTimeoutMinutes: 30,
  onlyOnAC: false,
  notifications: false,
});

function timeout(value) {
  const number = value === null || value === '' ? NaN : Number(value);
  if (!Number.isFinite(number)) return DEFAULT_CONFIG.inactivityTimeoutMinutes;
  return Math.min(240, Math.max(5, Math.round(number)));
}

export function normalizeConfig(raw) {
  const source = raw ?? {};
  return {
    paused: source.paused === true,
    keepDisplayOn: source.keepDisplayOn === true,
    inactivityTimeoutMinutes: timeout(source.inactivityTimeoutMinutes),
    onlyOnAC: source.onlyOnAC === true,
    notifications: source.notifications === true,
  };
}

export function serializeConfig(config) {
  return JSON.stringify(normalizeConfig(config), null, 2) + '\n';
}
