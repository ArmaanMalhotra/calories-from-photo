import * as ImagePicker from 'expo-image-picker';

import { Alert } from './alert';
import { prepareImage } from './image';

/** Opens the camera or photo library. Returns null if nothing was chosen. Must be called straight from a tap (browsers require it). */
export async function pickPhoto(source: 'camera' | 'library', maxSide?: number): Promise<{ uri: string; base64: string } | null> {
  try {
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Camera access needed', 'Allow camera access in your device’s settings, or choose a photo instead.');
        return null;
      }
    }
    const open = source === 'camera' ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
    const result = await open({ mediaTypes: ['images'], quality: 0.9 });
    const asset = result.canceled ? null : result.assets[0];
    return asset ? await prepareImage(asset.uri, asset.width, asset.height, maxSide) : null;
  } catch (e: any) {
    Alert.alert('Couldn’t open that photo', `Try a different one. (${String(e?.message ?? e)})`);
    return null;
  }
}
