import type { MouseEvent } from 'react';
import { isIos } from '../haptics';

const SWITCH_ATTRIBUTE = { switch: '' };

/**
 * Makes the surrounding button tick when tapped on an iPhone. iOS only ticks for a real tap on a
 * native switch or its label (scripted clicks stopped working in iOS 26.5), so a see-through label covers the button.
 */
export function TapTick() {
  if (!isIos()) return null;
  const onSwitchClick = (event: MouseEvent<HTMLInputElement>) => {
    // The label's own click already reached the button.
    event.stopPropagation();
    // A tap that lands on a label does not submit the form by itself.
    const button = event.currentTarget.closest('button');
    if (button?.type === 'submit') button.form?.requestSubmit();
  };
  return (
    <label className="tap-tick" aria-hidden="true">
      <input type="checkbox" tabIndex={-1} onClick={onSwitchClick} {...SWITCH_ATTRIBUTE} />
    </label>
  );
}
