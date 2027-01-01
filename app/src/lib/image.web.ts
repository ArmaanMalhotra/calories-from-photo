/**
 * Web version of image.ts. Browsers have no app documents folder, so a meal photo is
 * made into a small JPEG "data URL"; db.web.ts files it next to the log in browser storage.
 */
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
  // A data URL survives page reloads (blob: URLs don't), so it can be saved with the meal.
  return { uri: `data:image/jpeg;base64,${result.base64}`, base64: result.base64 };
}

/** The photo is already a self-contained data URL, so "persisting" is just keeping it. */
export function persistPhoto(uri: string): string | null {
  return uri.startsWith('data:') ? uri : null;
}

/** The web database removes a photo itself once no meal shows it. */
export function deletePhoto(_uri: string | null | undefined) {}

export function deleteAllPhotos() {}
