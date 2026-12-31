/** Tells screen readers a button is on or off: browsers read `aria-pressed`, iPhones read the accessibility state. */
export const pressedState = (on: boolean) => ({ accessibilityState: { selected: on }, 'aria-pressed': on });
