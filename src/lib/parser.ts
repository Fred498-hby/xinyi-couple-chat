import type { Message, Names, ParseError, ParseResult, RawMessage, Speaker } from './types';

export const MAX_CHARS = 12000;
export const MAX_MESSAGES = 80;
export const MAX_MESSAGE_TEXT = 2000;

const ME_ALIASES = new Set(['我', 'me', 'a', '自己', '本人']);
const PARTNER_ALIASES = new Set(['ta', '他', '她', '对方', '你', 'b', '对象', '另一半']);
const TIMESTAMP_PATTERN = String.raw`\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\s+\d{1,2}:\d{2}(?::\d{2})?`;
const HEADER_NAME_FIRST = new RegExp(`^(.{1,24}?)\\s+(${TIMESTAMP_PATTERN})$`);
const HEADER_TIME_FIRST = new RegExp(`^(${TIMESTAMP_PATTERN})\\s+(.{1,24})$`);
const INLINE_PATTERN = /^(?:\[[^\]]{1,40}\]\s*)?([^:：\n]{1,24})[:：]\s*(.*)$/;

function cleanLabel(label: string): string {
  return label.replace(/\s+/g, ' ').trim();
}

function identifySpeaker(label: string, names: Names): Speaker | null {
  const normalized = cleanLabel(label).replace(/[（(].*?[)）]/g, '').toLowerCase();
  if (!normalized) return null;
  if (normalized === names.me.trim().toLowerCase()) return 'me';
  if (normalized === names.partner.trim().toLowerCase()) return 'partner';
  if (ME_ALIASES.has(normalized)) return 'me';
  if (PARTNER_ALIASES.has(normalized)) return 'partner';
  return null;
}

function normalizeMessageText(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function stripLeadingMarkers(line: string): string {
  return line.replace(/^\s*(?:[-*•·]\s+|\d+[.、)]\s+)/, '').trim();
}

function isSuspiciousUnknownLabel(line: string): string | null {
  if (/^https?:\/\//i.test(line) || /^\d{1,2}:\d{2}/.test(line)) return null;
  const match = line.match(INLINE_PATTERN);
  if (!match) return null;
  const content = match[2].trim();
  if (!content) return null;
  // A colon followed by text is normally a chat prefix. Allow a little
  // punctuation-only "content" so sentences like "他说：算了。" still work.
  if (/^[。.!！?？…~～，,、）)\]】]+$/.test(content)) return null;
  return cleanLabel(match[1]);
}

export function parseConversation(
  rawInput: string,
  inputNames: Partial<Names> = {},
): ParseResult {
  const names: Names = {
    me: inputNames.me?.trim() || '我',
    partner: inputNames.partner?.trim() || 'TA',
  };
  const errors: ParseError[] = [];
  const warnings: string[] = [];
  const raw = rawInput.replace(/\r\n/g, '\n');

  if (!raw.trim()) {
    return { ok: false, messages: [], format: 'empty', errors, warnings };
  }
  if (raw.length > MAX_CHARS) {
    errors.push({ message: `对话内容超过 ${MAX_CHARS.toLocaleString('zh-CN')} 个字符，请分成几次解读。` });
  }

  const messages: Message[] = [];
  const unknownLabels = new Map<string, number>();
  let usedInline = false;
  let usedWechat = false;
  let openHeaderId: string | null = null;
  let continuationId: string | null = null;
  const lines = raw.split('\n');

  for (let i = 0; i < lines.length; i += 1) {
    const lineNumber = i + 1;
    const stripped = stripLeadingMarkers(lines[i]);
    if (!stripped) {
      continue;
    }

    // 1) Common WeChat-style export header: "昵称 2026-12-19 20:10:00"
    //    or timestamp-first form.
    const nameFirst = stripped.match(HEADER_NAME_FIRST);
    const timeFirst = stripped.match(HEADER_TIME_FIRST);
    let headerLabel: string | null = null;
    let headerSpeaker: Speaker | null = null;
    if (nameFirst) {
      headerLabel = cleanLabel(nameFirst[1]);
      headerSpeaker = identifySpeaker(headerLabel, names);
    } else if (timeFirst) {
      headerLabel = cleanLabel(timeFirst[2]);
      headerSpeaker = identifySpeaker(headerLabel, names);
    }
    if (headerSpeaker) {
      const msg: Message = {
        id: `m${messages.length + 1}`,
        index: messages.length + 1,
        speaker: headerSpeaker,
        text: '',
      };
      messages.push(msg);
      openHeaderId = msg.id;
      continuationId = null;
      usedWechat = true;
      continue;
    }

    const openMessage = openHeaderId
      ? messages.find((message) => message.id === openHeaderId)
      : undefined;

    // 2) Inline "label: content" form, including inside copied exports.
    const inline = stripped.match(INLINE_PATTERN);
    const inlineSpeaker = inline ? identifySpeaker(inline[1], names) : null;
    if (inline && inlineSpeaker) {
      const text = inline[2].trim();
      if (!text) {
        if (openHeaderId) openHeaderId = null;
        continue;
      }
      const msg: Message = {
        id: `m${messages.length + 1}`,
        index: messages.length + 1,
        speaker: inlineSpeaker,
        text: normalizeMessageText(text),
      };
      messages.push(msg);
      openHeaderId = null;
      usedInline = true;
      continuationId = msg.id;
      continue;
    }

    // 3) A line without a recognised speaker prefix continues the previous
    //    message. This preserves multi-line messages from pasted exports.
    const openId = openMessage?.id ?? continuationId;
    const target = openId ? messages.find((message) => message.id === openId) : undefined;
    if (target) {
      target.text = normalizeMessageText(`${target.text}\n${stripped}`);
      continue;
    }

    const possibleUnknown = isSuspiciousUnknownLabel(stripped);
    if (possibleUnknown) {
      unknownLabels.set(possibleUnknown, (unknownLabels.get(possibleUnknown) ?? 0) + 1);
    }

    if (messages.length === 0) {
      if (possibleUnknown) {
        errors.push({
          line: lineNumber,
          message: `认不出说话人「${possibleUnknown}」。请把它改成你填写的称呼、「我」或「TA」。`,
        });
        break;
      }
      errors.push({
        line: lineNumber,
        message: `第 ${lineNumber} 行没有识别到说话人。请在句首加上「我：」或「TA：」。`,
      });
      break;
    }
  }

  // Clean up empty header-only entries.
  let normalized: Message[] = messages
    .filter((message) => message.text.trim().length > 0)
    .map((message, index) => ({ ...message, id: `m${index + 1}`, index: index + 1 }));

  const repeatedUnknown = [...unknownLabels.entries()].filter(([, count]) => count >= 2);
  if (repeatedUnknown.length > 0) {
    errors.push({
      message: `认不出说话人「${repeatedUnknown[0][0]}」。请把它改成你填写的称呼、「我」或「TA」。`,
    });
  }
  if (normalized.length > MAX_MESSAGES) {
    errors.push({ message: `一次最多解读 ${MAX_MESSAGES} 条消息，当前有 ${normalized.length} 条。` });
  }
  const tooLong = normalized.find((message) => message.text.length > MAX_MESSAGE_TEXT);
  if (tooLong) {
    errors.push({ message: `第 ${tooLong.index} 条消息太长（超过 ${MAX_MESSAGE_TEXT} 字），请压缩后再试。` });
  }
  if (normalized.length === 1 && errors.length === 0) {
    errors.push({ message: '至少需要 2 条消息，才读得出一点对话的轮廓。' });
  }
  if (normalized.length >= 2 && errors.length === 0) {
    const speakers = new Set(normalized.map((message) => message.speaker));
    if (speakers.size === 1) {
      warnings.push('目前只识别到一个人的发言；如果对方也有回应，解读会更完整。');
    }
  }

  const format: ParseResult['format'] =
    usedInline && usedWechat ? 'mixed' : usedWechat ? 'wechat' : usedInline ? 'inline' : 'empty';
  if (!raw.trim()) normalized = [];

  return {
    ok: errors.length === 0 && normalized.length >= 2,
    messages: normalized,
    format,
    errors,
    warnings,
  };
}

export function messagesToRaw(messages: Message[]): RawMessage[] {
  return messages.map(({ speaker, text }) => ({ speaker, text }));
}

export function payloadToRawText(payload: ConversationPayloadLike): string {
  return payload.messages
    .map((message) => `${message.speaker === 'me' ? payload.names.me : payload.names.partner}：${message.text.replace(/\n/g, ' ')}`)
    .join('\n');
}

interface ConversationPayloadLike {
  names: Names;
  messages: RawMessage[];
}

export function validateConversationPayload(value: unknown): value is ConversationPayloadLike {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<ConversationPayloadLike>;
  if (!candidate.names || typeof candidate.names.me !== 'string' || typeof candidate.names.partner !== 'string') return false;
  if (candidate.names.me.length > 24 || candidate.names.partner.length > 24) return false;
  if (!Array.isArray(candidate.messages) || candidate.messages.length < 1 || candidate.messages.length > MAX_MESSAGES) return false;
  return candidate.messages.every(
    (message) =>
      !!message &&
      (message.speaker === 'me' || message.speaker === 'partner') &&
      typeof message.text === 'string' &&
      message.text.trim().length > 0 &&
      message.text.length <= MAX_MESSAGE_TEXT,
  );
}

export function normalizeRawMessages(messages: RawMessage[]): RawMessage[] {
  return messages.map((message) => ({ speaker: message.speaker, text: normalizeMessageText(message.text) }));
}
