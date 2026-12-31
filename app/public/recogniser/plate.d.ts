export const WINDOWS: [number, number][];
export function foodVectors(foods: { vectors: ArrayLike<number>; scale: number[]; dims: number; labels: string[] }): Float32Array[];
export function similarities(foods: Float32Array[], picture: ArrayLike<number>): number[];
export function plateFoods(labels: string[], foods: Float32Array[], whole: number[], parts: number[][], main?: string | null, limit?: number): { label: string; score: number }[];
