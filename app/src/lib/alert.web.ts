/**
 * Browser version of Alert.alert (React Native's Alert is a no-op on web).
 * - No buttons, or a single button: window.alert, then that button's onPress.
 * - A cancel button plus an action: window.confirm; OK runs the action.
 */
import type { AlertButton } from 'react-native';

function alert(title: string, message?: string, buttons?: AlertButton[]) {
  const text = message ? `${title}\n\n${message}` : title;
  const actions = (buttons ?? []).filter((b) => b.style !== 'cancel');
  const cancel = (buttons ?? []).find((b) => b.style === 'cancel');

  if (actions.length === 0 || (actions.length === 1 && !cancel)) {
    window.alert(text);
    actions[0]?.onPress?.();
    return;
  }
  // Two-choice dialogs: the first non-cancel button is the "OK" action.
  if (window.confirm(text)) actions[0].onPress?.();
  else cancel?.onPress?.();
}

export const Alert = { alert };
