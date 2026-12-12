const SYNODIC_DAYS = 29.530588853;
const KNOWN_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
const DAY_MS = 86_400_000;

export function lunarAge(at: Date) {
  const days = (at.getTime() - KNOWN_NEW_MOON) / DAY_MS;
  return ((days % SYNODIC_DAYS) + SYNODIC_DAYS) % SYNODIC_DAYS;
}

export const nearNewMoon = (at: Date) => {
  const age = lunarAge(at);
  return age < 1 || age > SYNODIC_DAYS - 1;
};

export const nearFullMoon = (at: Date) => Math.abs(lunarAge(at) - SYNODIC_DAYS / 2) < 1;
