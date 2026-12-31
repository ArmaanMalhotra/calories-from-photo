/**
 * Energy used by exercise. Values are METs (multiples of resting) from the 2024 Adult Compendium of
 * Physical Activities, https://pacompendium.com. The numbers beside each line are its activity codes.
 */
export interface Activity {
  id: string;
  name: string;
  levels: { label: string; met: number }[];
}

export const ACTIVITIES: Activity[] = [
  { id: 'walk', name: 'Walking', levels: [{ label: 'Slow', met: 2.8 }, { label: 'Moderate', met: 3.8 }, { label: 'Brisk', met: 4.8 }] }, // 17152, 17355, 17200
  { id: 'run', name: 'Running', levels: [{ label: 'Jog', met: 7.5 }, { label: '6 mph (10 km/h)', met: 9.3 }, { label: '6.7 mph (11 km/h)', met: 10.5 }] }, // 12020, 12050, 12060
  { id: 'cycle', name: 'Cycling', levels: [{ label: 'Easy', met: 6.8 }, { label: 'Moderate', met: 8 }, { label: 'Fast', met: 10 }] }, // 01020, 01030, 01040
  { id: 'weights', name: 'Weights', levels: [{ label: 'Varied sets', met: 3.5 }, { label: 'Squats, deadlifts', met: 5 }, { label: 'Hard', met: 6 }] }, // 02054, 02052, 02050
  { id: 'swim', name: 'Swimming', levels: [{ label: 'Easy laps', met: 5.8 }, { label: 'Fast laps', met: 9.8 }] }, // 18240, 18230
  { id: 'yoga', name: 'Yoga', levels: [{ label: 'Gentle', met: 2.3 }, { label: 'Power', met: 4 }] }, // 02175, 02160
  { id: 'hiit', name: 'Intervals (HIIT)', levels: [{ label: 'Moderate', met: 7 }, { label: 'All out', met: 11 }] }, // 02210, 02214
  { id: 'elliptical', name: 'Elliptical', levels: [{ label: 'Moderate', met: 5 }, { label: 'Hard', met: 9 }] }, // 02048, 02049
  { id: 'row', name: 'Rowing machine', levels: [{ label: 'Moderate', met: 5 }, { label: 'Hard', met: 7.5 }] }, // 02071, 02072
  { id: 'hike', name: 'Hiking', levels: [{ label: 'Easy', met: 3.8 }, { label: 'Normal', met: 5.3 }, { label: 'With a pack', met: 7.8 }] }, // 17081, 17082, 17012
  { id: 'soccer', name: 'Football (soccer)', levels: [{ label: 'Casual', met: 7 }] }, // 15610
  { id: 'basketball', name: 'Basketball', levels: [{ label: 'Shooting', met: 5 }, { label: 'Game', met: 7.5 }] }, // 15070, 15055
  { id: 'tennis', name: 'Tennis', levels: [{ label: 'Hitting', met: 5 }, { label: 'Singles', met: 8 }] }, // 15695, 15690
  { id: 'dance', name: 'Dance class', levels: [{ label: 'Class', met: 5 }] }, // 03010
];

/** Calories beyond what the body would have used anyway (that part is already in the daily target). */
export const kcalUsed = (met: number, minutes: number, kg: number) => Math.round(((met - 1) * kg * minutes) / 60);
