import type { TextLine } from '../../src/lib/label-text';

export function boxesFrom(map: Float32Array, width: number, height: number): Omit<TextLine, 'text' | 'sure'>[];
export function lettersFrom(scores: Float32Array, steps: number, letters: string[]): { text: string; sure: number };
