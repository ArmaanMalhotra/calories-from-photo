import { Redirect } from 'expo-router';

/** A mistyped or old link lands on Today rather than a dead end. */
export default function NotFound() {
  return <Redirect href="/" />;
}
