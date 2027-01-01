/** The app's own line icons (24×24, 2 px strokes). */
import Svg, { Circle, Path } from 'react-native-svg';

const PATHS = {
  plus: ['M12 5v14', 'M5 12h14'],
  minus: ['M5 12h14'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  left: ['M15 5l-7 7 7 7'],
  right: ['M9 5l7 7-7 7'],
  down: ['M5 9l7 7 7-7'],
  camera: ['M4 8h3.2L9 5.5h6L16.8 8H20a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z', 'M12 16.6a3.3 3.3 0 1 0 0-6.6 3.3 3.3 0 0 0 0 6.6z'],
  image: ['M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z', 'M3.5 17l5-5 4 4 3-3 5 5', 'M15.5 9.2h.01'],
  search: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'M16.2 16.2L21 21'],
  barcode: ['M4 6v12', 'M7.5 6v12', 'M11 6v12', 'M13.5 6v12', 'M17 6v12', 'M20 6v12'],
  label: ['M6 3.5h12v17H6z', 'M9 8h6', 'M9 12h6', 'M9 16h3.5'],
  repeat: ['M4 12a8 8 0 0 1 13.7-5.6L20 8.6', 'M20 4v4.6h-4.6', 'M20 12a8 8 0 0 1-13.7 5.6L4 15.4', 'M4 20v-4.6h4.6'],
  flame: ['M12 21c-3.9 0-6.5-2.6-6.5-6.1 0-3 1.9-4.7 3.4-6.6C10 6.9 10.6 5.3 10.5 3c3.2 1.5 4.7 3.9 4.6 6.6.9-.4 1.4-1.2 1.6-2.2 1.2 1.6 1.8 3.7 1.8 5.9 0 4.6-2.7 7.7-6.5 7.7z'],
  today: ['M4 11l8-6.5 8 6.5', 'M6 9.5V20h12V9.5', 'M10 20v-5h4v5'],
  chart: ['M4 20h16', 'M7 16v-4', 'M12 16V7', 'M17 16v-6.5'],
  settings: ['M4 7h9', 'M17 7h3', 'M4 17h3', 'M11 17h9', 'M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', 'M9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'],
  sparkle: ['M12 4l1.8 5.2L19 11l-5.2 1.8L12 18l-1.8-5.2L5 11l5.2-1.8z', 'M19 17v3', 'M17.5 18.5h3'],
  drop: ['M12 3.5c3.4 4 6 7 6 10.5a6 6 0 0 1-12 0c0-3.5 2.6-6.5 6-10.5z'],
  move: ['M3 12.5h4l2.5-7 5 13 2.5-6h4'],
  mic: ['M12 14.5a3 3 0 0 0 3-3v-5a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3z', 'M6 11.5a6 6 0 0 0 12 0', 'M12 17.5v3'],
  heart: ['M12 20.2C7 16.6 4 13.6 4 10.1A4.2 4.2 0 0 1 8.2 5.8c1.6 0 3 .8 3.8 2.1.8-1.3 2.2-2.1 3.8-2.1a4.2 4.2 0 0 1 4.2 4.3c0 3.5-3 6.5-8 10.1z'],
  trash: ['M5 7h14', 'M9.5 7V4.5h5V7', 'M7 7l.8 12.5h8.4L17 7'],
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22, color, strokeWidth = 2, filled }: { name: IconName; size?: number; color: string; strokeWidth?: number; filled?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      {PATHS[name].map((d) => (
        <Path key={d} d={d} fill={filled ? color : 'none'} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {name === 'image' ? <Circle cx={15.5} cy={9.2} r={1.3} fill={color} /> : null}
    </Svg>
  );
}
