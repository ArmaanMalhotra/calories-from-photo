/**
 * Reading nutrition labels on this device. Only the website has it so far (read-label.web.ts);
 * on iPhone, label photos go to the AI service chosen in Settings.
 */
import type { LabelFound, LabelProgress } from './read-label-types';

export const canReadLabels = false;
export const askBeforeLabelReader = async () => false;
export const closeLabelReader = () => {};
export async function readLabelHere(_uri: string, _onProgress: (p: LabelProgress) => void): Promise<LabelFound> {
  throw new Error('Reading labels on this device isn’t available yet.');
}
