/** iPhones have no vibration API, but flipping a hidden native switch during a tap gives a small tick. */
function flipHiddenSwitch(): void {
  const label = document.createElement('label');
  label.style.display = 'none';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  label.append(input);
  document.head.append(label);
  label.click();
  label.remove();
}

export function vibrate(pattern: number | number[]): void {
  if ('vibrate' in navigator) navigator.vibrate(pattern);
  else if (window.matchMedia('(pointer: coarse)').matches) flipHiddenSwitch();
}

export const HAPTICS = {
  tap: 15,
  lockIn: 35,
  rejected: [50, 40, 50, 40, 90],
  lastSeconds: 40,
  finalSecond: 120,
};
