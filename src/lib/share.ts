import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import { MAX_MESSAGES, MAX_MESSAGE_TEXT, normalizeRawMessages } from './parser';
import type { ConversationPayload, Names, RawMessage } from './types';

const MAX_ENCODED_LENGTH = 60000;

export interface ShareOptions {
  anonymize?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function sanitizePayload(value: unknown, requireTwo = true): ConversationPayload | null {
  if (!isRecord(value) || value.v !== 1) return null;
  if (!isRecord(value.names)) return null;
  const me = typeof value.names.me === 'string' ? value.names.me.trim() : '';
  const partner = typeof value.names.partner === 'string' ? value.names.partner.trim() : '';
  if (!me || !partner || me.length > 24 || partner.length > 24) return null;
  if (!Array.isArray(value.messages)) return null;
  if (value.messages.length < (requireTwo ? 2 : 1) || value.messages.length > MAX_MESSAGES) return null;

  const messages: RawMessage[] = [];
  for (const raw of value.messages) {
    if (!isRecord(raw)) return null;
    if (raw.speaker !== 'me' && raw.speaker !== 'partner') return null;
    if (typeof raw.text !== 'string') return null;
    const text = raw.text.replace(/\r\n/g, '\n').trim();
    if (!text || text.length > MAX_MESSAGE_TEXT) return null;
    messages.push({ speaker: raw.speaker, text });
  }
  const createdAt =
    typeof value.createdAt === 'string' && !Number.isNaN(Date.parse(value.createdAt))
      ? new Date(value.createdAt).toISOString()
      : new Date().toISOString();
  return {
    v: 1,
    names: { me, partner },
    messages: normalizeRawMessages(messages),
    createdAt,
  };
}

export function compactPayload(
  payload: ConversationPayload,
  options: ShareOptions = {},
): ConversationPayload {
  const names: Names = options.anonymize
    ? { me: '我', partner: 'TA' }
    : { me: payload.names.me.trim() || '我', partner: payload.names.partner.trim() || 'TA' };
  return {
    v: 1,
    names,
    messages: normalizeRawMessages(payload.messages),
    createdAt: payload.createdAt || new Date().toISOString(),
  };
}

export function encodeConversation(payload: ConversationPayload): string {
  return compressToEncodedURIComponent(JSON.stringify(compactPayload(payload)));
}

export function decodeConversation(encoded: string): ConversationPayload | null {
  if (!encoded || encoded.length > MAX_ENCODED_LENGTH) return null;
  try {
    const json = decompressFromEncodedURIComponent(encoded);
    if (!json) return null;
    return sanitizePayload(JSON.parse(json));
  } catch {
    return null;
  }
}

export function buildShareUrl(payload: ConversationPayload, options: ShareOptions = {}): string {
  const encoded = compressToEncodedURIComponent(JSON.stringify(compactPayload(payload, options)));
  const current = typeof window !== 'undefined' ? window.location.href : 'https://example.com/';
  const base = current.split('#')[0];
  return `${base}#/share?d=${encoded}`;
}

export function extractShareCode(hash: string): string | null {
  const clean = hash.replace(/^#\/?/, '');
  if (!clean.startsWith('share')) return null;
  const queryIndex = clean.indexOf('?');
  if (queryIndex < 0) return null;
  const query = clean.slice(queryIndex + 1);
  for (const part of query.split('&')) {
    if (part.startsWith('d=')) return part.slice(2) || null;
  }
  return null;
}

export function decodeShareHash(hash: string): ConversationPayload | null {
  const code = extractShareCode(hash);
  return code ? decodeConversation(code) : null;
}

export function appBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  return window.location.href.split('#')[0];
}

