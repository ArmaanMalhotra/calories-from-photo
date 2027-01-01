/**
 * Photo helpers: shrink a photo before sending it to the AI (faster, cheaper,
 * no accuracy loss at ~1024 px), and keep a small copy for the meal history.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

const MAX_SIDE = 1024;

export async function prepareImage(uri: string, width?: number, height?: number, maxSide = MAX_SIDE) {
  const context = ImageManipulator.manipulate(uri);
  if (width && height) {
    if (width >= height && width > maxSide) context.resize({ width: maxSide });
    else if (height > width && height > maxSide) context.resize({ height: maxSide });
  } else {
    context.resize({ width: maxSide });
  }
  const rendered = await context.renderAsync();
  const result = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: maxSide > MAX_SIDE ? 0.92 : 0.7, base64: true });
  if (!result.base64) throw new Error('Could not read the photo.');
  return { uri: result.uri, base64: result.base64 };
}

/** Copies a (cache) photo into the app's permanent documents folder. Returns the new URI. */
export function persistPhoto(cacheUri: string): string | null {
  try {
    const dir = new Directory(Paths.document, 'meal-photos');
    if (!dir.exists) dir.create();
    const src = new File(cacheUri);
    const dest = new File(dir, `${Date.now()}.jpg`);
    src.copySync(dest);
    return dest.uri;
  } catch {
    return null; // history photo is nice-to-have; never block saving a meal
  }
}

export function deletePhoto(uri: string | null | undefined) {
  if (!uri || !uri.startsWith('file:')) return; // remote images (e.g. Open Food Facts) aren't ours to delete
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    /* ignore */
  }
}

/** Removes every saved meal photo (used by "Delete all my data"). */
export function deleteAllPhotos() {
  try {
    const dir = new Directory(Paths.document, 'meal-photos');
    if (dir.exists) dir.delete();
  } catch {
    /* ignore */
  }
}
