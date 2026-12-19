import { sanitizePayload } from './share';
import type { ConversationPayload } from './types';

const DRAFT_KEY = 'xinyi.draft.v1';
const LAST_KEY = 'xinyi.last.v1';

export interface Draft {
  raw: string;
  meName: string;
  partnerName: string;
  sampleId: string | null;
}

export interface StoredLast {
  payload: ConversationPayload;
  raw: string;
  sampleId: string | null;
}

export const EMPTY_DRAFT: Draft = {
  raw: '',
  meName: '',
  partnerName: '',
  sampleId: null,
};

function storageAvailable(): boolean {
  return typeof window !== 'undefined' && !!window.sessionStorage;
}

export function loadDraft(): Draft | null {
  if (!storageAvailable()) return null;
  try {
    const raw = window.sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<Draft>;
    if (typeof value.raw !== 'string') return null;
    return {
      raw: value.raw,
      meName: typeof value.meName === 'string' ? value.meName : '',
      partnerName: typeof value.partnerName === 'string' ? value.partnerName : '',
      sampleId: typeof value.sampleId === 'string' ? value.sampleId : null,
    };
  } catch {
    return null;
  }
}

export function saveDraft(draft: Draft): void {
  if (!storageAvailable()) return;
  try {
    if (!draft.raw && !draft.meName && !draft.partnerName && !draft.sampleId) {
      window.sessionStorage.removeItem(DRAFT_KEY);
      return;
    }
    window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Storage can be disabled in private or embedded contexts; the app still works.
  }
}

export function loadLast(): StoredLast | null {
  if (!storageAvailable()) return null;
  try {
    const raw = window.sessionStorage.getItem(LAST_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as { payload?: unknown; raw?: unknown; sampleId?: unknown };
    const payload = sanitizePayload(value.payload);
    if (!payload) return null;
    return {
      payload,
      raw: typeof value.raw === 'string' ? value.raw : '',
      sampleId: typeof value.sampleId === 'string' ? value.sampleId : null,
    };
  } catch {
    return null;
  }
}

export function saveLast(last: StoredLast): void {
  if (!storageAvailable()) return;
  try {
    window.sessionStorage.setItem(LAST_KEY, JSON.stringify(last));
  } catch {
    // Ignore quota / disabled storage; sharing links carry state on their own.
  }
}

export function clearLast(): void {
  if (!storageAvailable()) return;
  try {
    window.sessionStorage.removeItem(LAST_KEY);
  } catch {
    // Ignore.
  }
}

export function clearAllLocalState(): void {
  if (!storageAvailable()) return;
  try {
    window.sessionStorage.removeItem(DRAFT_KEY);
    window.sessionStorage.removeItem(LAST_KEY);
  } catch {
    // Ignore.
  }
}
