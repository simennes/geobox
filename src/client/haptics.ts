/** iPhones have no vibration API in any browser; there, TapTick covers button taps instead. */
export function vibrate(pattern: number | number[]): void {
  if ('vibrate' in navigator) navigator.vibrate(pattern);
}

export function isIos(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export const HAPTICS = {
  tap: 15,
  lockIn: 35,
  rejected: [50, 40, 50, 40, 90],
  lastSeconds: 40,
  finalSecond: 120,
};
