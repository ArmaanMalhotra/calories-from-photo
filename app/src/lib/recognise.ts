/**
 * On-device photo recognition. Only the website has it so far (recognise.web.ts);
 * on iPhone, photos go to the AI service chosen in Settings.
 */
import type { Recognised, RecogniserProgress } from './recognise-types';

export const canRecognise = false;

export async function prepareRecogniser() {}
export const startRecogniser = (_onProgress?: (p: RecogniserProgress) => void) => () => {};
export const recogniserSaved = async () => false;
export const askBeforeDownload = async () => false;

export async function recognisePhoto(_uri: string, _onProgress?: (p: RecogniserProgress) => void): Promise<Recognised> {
  throw new Error('Photo recognition on this device isn’t available yet.');
}
