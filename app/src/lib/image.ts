/**
 * Photo helpers: shrink a photo before sending it to the AI (faster, cheaper,
 * no accuracy loss at ~1024 px), and keep a small copy for the meal history.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

const MAX_SIDE = 1024;

export async function prepareImage(uri: string, width?: number, height?: number) {
  const context = ImageManipulator.manipulate(uri);
  if (width && height) {
    if (width >= height && width > MAX_SIDE) context.resize({ width: MAX_SIDE });
    else if (height > width && height > MAX_SIDE) context.resize({ height: MAX_SIDE });
  } else {
    context.resize({ width: MAX_SIDE });
  }
  const rendered = await context.renderAsync();
  const result = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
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
  if (!uri) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    /* ignore */
  }
}
