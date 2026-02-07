import { RepRecord } from './types';

const STORAGE_KEY = 'formcoach_reps';

export function saveRep(rep: RepRecord): void {
  const reps = loadReps();
  reps.unshift(rep); // newest first
  // Keep max 50 reps
  if (reps.length > 50) reps.length = 50;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(reps));
  } catch {
    // localStorage full — remove oldest
    reps.length = 25;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(reps));
  }
}

export function loadReps(): RepRecord[] {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    if (!data) return [];
    return JSON.parse(data) as RepRecord[];
  } catch {
    return [];
  }
}

export function deleteRep(id: string): void {
  const reps = loadReps().filter(r => r.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(reps));
}

export function clearReps(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
