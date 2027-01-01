/** Pictures to share are drawn in the browser for now (share-picture.web.ts). */
import type { ShareContent } from './share-picture-types';

export const canSharePicture: boolean = false;
export const sharesDirectly = (): boolean => false;
export async function drawPicture(_content: ShareContent): Promise<{ uri: string; photos: number; share: () => Promise<boolean> } | null> {
  return null;
}
