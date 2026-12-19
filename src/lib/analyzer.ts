import {
  CORE_NEEDS,
  EMOTION_ORDER,
  EMOTIONS,
  GENERIC_REWRITE,
  NEED_TAGS,
  POSITION,
  SURFACE_FRAME,
  UNSAID,
} from './emotions';
import {
  ABSOLUTE_RE,
  APOLOGY_SHUTDOWN_RE,
  BLOCKER_COPY,
  BROKEN_PROMISE_RE,
  CONTROL_RE,
  CUES,
  DEFENSIVE_RE,
  INVALIDATION_RE,
  MIND_READING_RE,
  PRIORITY_RE,
  PROMISE_BREAK_RE,
  PURSUIT_RE,
  RELATIONSHIP_THREAT_RE,
  SARCASM_RE,
  SELF_HARM_RE,
  SHORT_CLOSED_RE,
  SUBTEXT_RULES,
  VIOLENCE_RE,
  WITHDRAW_RE,
  hasConflictLanguage,
  type SubtextRule,
} from './lexicon';
import type {
  AgreementResult,
  AnalysisResult,
  BalanceResult,
  BlockerId,
  BlockerSeverity,
  ConversationPayload,
  EmotionEvidence,
  EmotionKey,
  EmotionResult,
  FrictionResult,
  Message,
  Names,
  PerspectiveResult,
  RawMessage,
  RewriteResult,
  SafetyFlag,
  SafetyResult,
  Speaker,
  StrengthResult,
  SubtextResult,
  WeatherResult,
} from './types';

interface CueHit {
  text: string;
  why: string;
  w: number;
}

interface Signal {
  message: Message;
  raw: Partial<Record<EmotionKey, number>>;
  cues: Partial<Record<EmotionKey, CueHit[]>>;
}

interface SubtextDraft extends SubtextResult {
  priority: number;
  selectionScore: number;
  order: number;
  ruleId?: string;
}

interface RewriteDraft extends Omit<RewriteResult, 'id'> {
  score: number;
}

interface FrictionDraft extends FrictionResult {
  score: number;
  script?: Omit<RewriteResult, 'id'>;
}

const OTHER: Record<Speaker, Speaker> = { me: 'partner', partner: 'me' };
const SPEAKERS: Speaker[] = ['me', 'partner'];

const CARE_CONTEXT_RE = /(还好吗|怎么了|不舒服|担心|对不起|抱歉|别难过|抱抱|陪你|我在|没事吧)/;
const FEELING_RE =
  /(我(觉得|感到|现在|有点|很|其实|真的|也|还)?(难受|难过|委屈|失落|不安|担心|害怕|累|生气|失望|需要|在意|想你)|(我|自己).{0,8}(难受|难过|委屈|失落|不安|担心|害怕|累了|失望|在意)|(有点|很|好|真的|还是|有些|特别)(难受|难过|委屈|失落|不安|担心|害怕|失望|在意)|我现在.*(难受|不安|开心)|我需要你|我希望你|我在意)/;
const APOLOGY_RE = /(对不起|抱歉|不好意思).*(让你|是我|没来得及|没注意|忽略|忘了|没有陪|晚回|没回|担心)/;
const PLAN_RE =
  /((以后|下次|忙之前|忙完).{0,20}(我|我们)(会|可以|提前|先|就)?[^。！？\n]{0,12}(提前|发|说|告诉|找你|约定|约好|定|留|一起)|(约好|约定|定个|定一个).{0,8}(时间|下次))/;
const CHECKIN_RE = /(你希望|你需要|你愿意|现在好点了吗|好点了吗|你想听|要不要我陪|我可以怎么|你愿意.*吗|好吗[？?]?)/;
const THANKS_RE = /(谢谢|感谢|有你真好|多亏有你|辛苦了)/;
const STRONG_WITHDRAW_RE =
  /(先不说了|不想说|不想聊|别问了|别烦我|先这样|先睡了|明天再说|以后再说|改天再说|让我静静|我想静静|我累了|需要冷静|冷静一下)/;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function scoreFromRaw(raw: number): number {
  if (raw <= 0) return 0;
  return clamp(Math.round(100 * (1 - Math.exp(-0.62 * raw))), 0, 97);
}

function uniqueById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

function pickSpread<T>(items: T[], limit: number): T[] {
  if (items.length <= limit) return items;
  if (limit === 1) return [items[0]];
  if (limit === 2) return [items[0], items[items.length - 1]];
  return [items[0], ...items.slice(1, limit - 1), items[items.length - 1]];
}

function matchCue(text: string, re: RegExp): string {
  const match = text.match(re);
  if (!match) return '';
  return match[0]
    .replace(/^[，,。.!！?？、；;：:\s]+/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 32);
}

function countMatches(text: string, re: RegExp): number {
  const flags = re.flags.includes('g') ? re.flags : `${re.flags}g`;
  try {
    return [...text.matchAll(new RegExp(re.source, flags))].length;
  } catch {
    return re.test(text) ? 1 : 0;
  }
}

function clip(text: string, max = 26): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max)}…` : flat;
}

function normalizeText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function buildMessages(rawMessages: RawMessage[]): Message[] {
  return rawMessages
    .map((message, index) => ({
      id: `m${index + 1}`,
      index: index + 1,
      speaker: message.speaker,
      text: normalizeText(message.text),
    }))
    .filter((message) => message.text.length > 0);
}

function nearbyConflict(index: number, messages: Message[]): boolean {
  const start = Math.max(0, index - 2);
  const end = Math.min(messages.length - 1, index + 1);
  for (let i = start; i <= end; i += 1) {
    if (i !== index && hasConflictLanguage(messages[i].text)) return true;
  }
  return hasConflictLanguage(messages[index].text);
}

function buildSignals(messages: Message[]): Signal[] {
  const signals: Signal[] = messages.map((message) => ({ message, raw: {}, cues: {} }));

  for (let index = 0; index < signals.length; index += 1) {
    const signal = signals[index];
    const { message } = signal;
    const text = message.text;
    const isShortClosed = SHORT_CLOSED_RE.test(text);
    const hasNearbyConflict = nearbyConflict(index, messages);

    const addRaw = (key: EmotionKey, weight: number, why: string, cueText: string) => {
      if (weight <= 0) return;
      signal.raw[key] = (signal.raw[key] ?? 0) + weight;
      const hits = signal.cues[key] ?? [];
      hits.push({ text: cueText || clip(text, 20), why, w: weight });
      signal.cues[key] = hits;
    };

    for (const key of EMOTION_ORDER) {
      for (const cue of CUES[key]) {
        // A short "嗯 / 好吧 / 行吧" is only emotionally loaded when it
        // follows conflict. Avoid labelling a plain acknowledgement.
        if (key === 'suppressed' && isShortClosed && cue.w === 0.48) continue;
        const match = text.match(cue.re);
        if (match) {
          addRaw(key, cue.w, cue.why, matchCue(text, cue.re));
        }
      }
    }

    // Sarcasm and invalidation are not care, even when they contain polite words.
    if (SARCASM_RE.test(text)) {
      for (const key of ['caring', 'hopeful', 'relieved', 'guilty'] as EmotionKey[]) {
        if (signal.raw[key]) signal.raw[key] = (signal.raw[key] ?? 0) * 0.35;
      }
    }
    if (INVALIDATION_RE.test(text)) {
      for (const key of ['caring', 'hopeful'] as EmotionKey[]) {
        if (signal.raw[key]) signal.raw[key] = (signal.raw[key] ?? 0) * 0.65;
      }
    }

    // If the other person just asked with care, a plain "我没事" is even less
    // certain to be a hidden hurt. Keep it as a low-confidence possibility.
    const previous = signals[index - 1];
    if (
      previous &&
      previous.message.speaker !== message.speaker &&
      CARE_CONTEXT_RE.test(previous.message.text) &&
      /^(我)?(真的?)?没事|^没关系/.test(text)
    ) {
      if (signal.raw.wronged) signal.raw.wronged *= 0.7;
      if (signal.raw.suppressed) signal.raw.suppressed *= 0.8;
      if (signal.raw.disappointed) signal.raw.disappointed *= 0.85;
    }

    if (/！{2,}|!{2,}/.test(text)) {
      addRaw('angry', 0.12, '连续感叹号让语气更重了', clip(text, 18));
      addRaw('anxious', 0.08, '语气急促，像是心里很满', clip(text, 18));
    }
    const questionCount = (text.match(/[？?]/g) ?? []).length;
    if (questionCount >= 2) {
      addRaw('anxious', 0.1, '一句里连着追问，心里可能很不安', clip(text, 18));
      addRaw('testing', 0.09, '用连续的提问确认对方的态度', clip(text, 18));
      addRaw('confused', 0.08, '有很多想问清楚的事', clip(text, 18));
    }

    let run = 1;
    while (index - run >= 0 && signals[index - run].message.speaker === message.speaker) {
      run += 1;
    }
    if (run >= 2) {
      addRaw('anxious', 0.08 * Math.min(3, run - 1), '连续发出几条消息，像是在等一个回应', '连续发出的消息');
    }
    if (run >= 3 && /(在吗|在干嘛|睡了吗|怎么不回|为什么不回|你在哪|理我|回我)/.test(text)) {
      addRaw('anxious', 0.2, '连着发出询问，对方一直没有回应', clip(text, 18));
    }

    if (isShortClosed && hasNearbyConflict) {
      addRaw('suppressed', 0.4, '在争执之后用很短的回应把门关上了', clip(text, 18));
      addRaw('disappointed', 0.16, '不再继续表达，可能因为有些失落', clip(text, 18));
      addRaw('unseen', 0.1, '像是觉得再说也没有用', clip(text, 18));
    }
  }

  return signals;
}

function buildEmotions(signals: Signal[]): EmotionResult[] {
  const results: EmotionResult[] = [];

  for (const key of EMOTION_ORDER) {
    let totalRaw = 0;
    const rawBySpeaker: Record<Speaker, number> = { me: 0, partner: 0 };
    const evidence: EmotionEvidence[] = [];
    let genericWhy = '';

    for (const signal of signals) {
      const raw = signal.raw[key] ?? 0;
      if (raw <= 0.04) continue;
      totalRaw += raw;
      rawBySpeaker[signal.message.speaker] += raw;
      const hits = [...(signal.cues[key] ?? [])].sort((a, b) => b.w - a.w);
      if (!genericWhy && hits[0]) genericWhy = hits[0].why;
      evidence.push({
        messageId: signal.message.id,
        speaker: signal.message.speaker,
        quote: signal.message.text,
        cue: hits[0]?.text ?? clip(signal.message.text, 20),
        why: hits.slice(0, 2).map((hit) => hit.why).join('；') || '从这句话里读出一点情绪线索',
        strength: raw,
      });
    }

    if (totalRaw <= 0) continue;
    const score = scoreFromRaw(totalRaw);
    if (score < 8) continue;
    evidence.sort((a, b) => b.strength - a.strength);
    const topEvidence = evidence.slice(0, 3);
    const meta = EMOTIONS[key];
    results.push({
      key,
      label: meta.label,
      score,
      subtle: meta.subtle,
      warm: meta.warm,
      speakerScores: {
        me: scoreFromRaw(rawBySpeaker.me),
        partner: scoreFromRaw(rawBySpeaker.partner),
      },
      evidence: topEvidence,
      topReason:
        topEvidence[0]?.why ||
        genericWhy ||
        '从语气和措辞里读到了一点这样的情绪线索',
      coreNeed: CORE_NEEDS[key],
    });
  }

  return results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return EMOTION_ORDER.indexOf(a.key) - EMOTION_ORDER.indexOf(b.key);
  });
}

function collectRuleSubtexts(messages: Message[]): SubtextDraft[] {
  const candidates: SubtextDraft[] = [];

  messages.forEach((message, index) => {
    let matched: SubtextRule | null = null;
    for (const rule of SUBTEXT_RULES) {
      if (!rule.re.test(message.text)) continue;
      if (rule.requireConflictContext && !nearbyConflict(index, messages)) continue;
      if (!matched || rule.priority > matched.priority) matched = rule;
    }
    if (!matched) return;

    let confidence = matched.confidence;
    const previous = messages[index - 1];
    if (
      (matched.id === 'noMatter' || matched.id === 'noMatterBusy') &&
      previous &&
      previous.speaker !== message.speaker &&
      CARE_CONTEXT_RE.test(previous.text)
    ) {
      confidence = Math.max(0.56, confidence - 0.14);
    }
    if (matched.id === 'iCanDoItMyself' && /^不用了[。.!！…~～\s]*$/.test(message.text)) {
      confidence -= 0.08;
    }
    const emotion = matched.emotion;
    const priority = matched.priority;
    candidates.push({
      id: `sub-${message.id}-${matched.id}`,
      messageId: message.id,
      speaker: message.speaker,
      quote: message.text,
      surface: matched.surface,
      heart: matched.heart,
      need: matched.need,
      emotion,
      confidence: clamp(confidence, 0.5, 0.95),
      why: matched.why,
      cue: matchCue(message.text, matched.re) || clip(message.text, 24),
      rewrite: matched.rewrite,
      title: matched.title,
      subtle: true,
      generic: false,
      priority,
      selectionScore: priority + confidence * 20,
      order: index,
      ruleId: matched.id,
    });
  });

  return candidates;
}

function addGenericSubtexts(
  candidates: SubtextDraft[],
  signals: Signal[],
  messages: Message[],
  limit = 3,
): SubtextDraft[] {
  if (candidates.length >= limit) return candidates;
  const usedMessages = new Set(candidates.map((candidate) => candidate.messageId));
  const existing = [...candidates];
  const ranked = signals
    .map((signal) => {
      const hiddenKeys = (Object.entries(signal.raw) as [EmotionKey, number][])
        .filter(([key]) => EMOTIONS[key].subtle && !EMOTIONS[key].warm && key !== 'suppressed')
        .sort((a, b) => b[1] - a[1]);
      return { signal, hiddenKeys, total: hiddenKeys.reduce((sum, [, value]) => sum + value, 0) };
    })
    .filter((entry) => entry.total > 0.42 && !usedMessages.has(entry.signal.message.id))
    .sort((a, b) => b.total - a.total);

  for (const entry of ranked) {
    if (existing.length >= limit) break;
    const top = entry.hiddenKeys[0];
    if (!top) continue;
    const [key] = top;
    const signal = entry.signal;
    const hits = [...(signal.cues[key] ?? [])].sort((a, b) => b.w - a.w);
    const cue = hits[0]?.text || clip(signal.message.text, 24);
    const meta = EMOTIONS[key];
    const order = messages.findIndex((message) => message.id === signal.message.id);
    existing.push({
      id: `sub-${signal.message.id}-generic-${key}`,
      messageId: signal.message.id,
      speaker: signal.message.speaker,
      quote: signal.message.text,
      surface: SURFACE_FRAME[key],
      heart: UNSAID[key],
      need: CORE_NEEDS[key],
      emotion: key,
      confidence: 0.45,
      why: `句子里有「${cue}」这样的线索，可能透出一点「${meta.label}」。先把它当作一个可以确认的猜测。`,
      cue,
      rewrite: GENERIC_REWRITE[key],
      title: '这句话里，可能还藏着…',
      subtle: true,
      generic: true,
      priority: 0,
      selectionScore: 50,
      order: Math.max(0, order),
    });
  }

  return existing;
}

function selectSubtexts(candidates: SubtextDraft[]): SubtextDraft[] {
  const sorted = [...candidates].sort(
    (a, b) => b.selectionScore - a.selectionScore || a.order - b.order,
  );
  const chosen: SubtextDraft[] = [];
  const takenMessages = new Set<string>();
  const choose = (candidate: SubtextDraft) => {
    if (takenMessages.has(candidate.messageId)) return;
    if (
      candidate.ruleId &&
      chosen.some(
        (item) =>
          item.ruleId === candidate.ruleId && item.speaker === candidate.speaker,
      )
    ) {
      return;
    }
    takenMessages.add(candidate.messageId);
    chosen.push(candidate);
  };

  sorted.slice(0, 3).forEach(choose);
  for (const speaker of SPEAKERS) {
    if (chosen.length >= 5 || chosen.some((candidate) => candidate.speaker === speaker)) continue;
    const next = sorted.find((candidate) => candidate.speaker === speaker);
    if (next) choose(next);
  }
  for (const candidate of sorted) {
    if (chosen.length >= 5) break;
    choose(candidate);
  }

  return chosen.slice(0, 5).sort((a, b) => a.order - b.order);
}

function otherSpeaker(speaker: Speaker): Speaker {
  return OTHER[speaker];
}

interface PursueOrientation {
  pursuer: Speaker;
  withdrawer: Speaker;
  pursuitMessages: Message[];
  withdrawMessages: Message[];
  hitCount: number;
}

function getPursueOrientation(messages: Message[]): PursueOrientation | null {
  let best: PursueOrientation | null = null;
  for (const pursuer of SPEAKERS) {
    const withdrawer = otherSpeaker(pursuer);
    const pursuitMessages = messages.filter(
      (message) => message.speaker === pursuer && PURSUIT_RE.test(message.text),
    );
    const withdrawMessages = messages.filter(
      (message) => message.speaker === withdrawer && WITHDRAW_RE.test(message.text),
    );
    if (!pursuitMessages.length || !withdrawMessages.length) continue;
    const hitCount =
      pursuitMessages.reduce((sum, message) => sum + Math.max(1, countMatches(message.text, PURSUIT_RE)), 0) +
      withdrawMessages.reduce((sum, message) => sum + Math.max(1, countMatches(message.text, WITHDRAW_RE)), 0);
    if (!best || hitCount > best.hitCount) {
      best = { pursuer, withdrawer, pursuitMessages, withdrawMessages, hitCount };
    }
  }
  if (!best) return null;
  const strongWithdrawal = best.withdrawMessages.some((message) =>
    STRONG_WITHDRAW_RE.test(message.text),
  );
  const hasQuestion = best.pursuitMessages.some((message) => /[？?]/.test(message.text));
  if (best.hitCount < 3 && !(strongWithdrawal && hasQuestion)) return null;
  return best;
}

interface PromiseBreakPair {
  promise: Message;
  breaking: Message;
  apologies: Message[];
}

function getPromiseBreakPair(messages: Message[]): PromiseBreakPair | null {
  const promises = messages.filter((message) => BROKEN_PROMISE_RE.test(message.text));
  const breaks = messages.filter((message) => PROMISE_BREAK_RE.test(message.text));
  let best: { promise: Message; breaking: Message; distance: number } | null = null;
  for (const promise of promises) {
    for (const breaking of breaks) {
      if (promise.id === breaking.id) continue;
      const distance = Math.abs(promise.index - breaking.index);
      if (distance > 5) continue;
      if (!best || distance < best.distance) best = { promise, breaking, distance };
    }
  }
  if (!best) return null;
  const low = Math.min(best.promise.index, best.breaking.index) - 1;
  const high = Math.max(best.promise.index, best.breaking.index) + 2;
  const apologies = messages.filter(
    (message) =>
      /(对不起|抱歉|下次.*补给你?|下次补偿|真的抱歉)/.test(message.text) &&
      message.index >= low &&
      message.index <= high,
  );
  return { promise: best.promise, breaking: best.breaking, apologies };
}

function makeFriction(
  id: BlockerId,
  score: number,
  evidenceIds: string[],
  description: string,
  feelings: string,
  tryThis: string,
  options: {
    severity?: BlockerSeverity;
    script?: Omit<RewriteResult, 'id'>;
  } = {},
): FrictionDraft {
  const copy = BLOCKER_COPY[id];
  const severity = options.severity ?? copy.severity;
  const severityLabel =
    severity === 'high' ? '先停一下' : severity === 'medium' ? '容易卡住' : '值得留意';
  return {
    id,
    title: copy.title,
    tagline: copy.tagline,
    severity,
    severityLabel,
    description,
    feelings,
    tryThis,
    evidenceIds: [...new Set(evidenceIds)],
    score,
    script: options.script,
  };
}

function detectFrictions(
  messages: Message[],
  signals: Signal[],
  names: Names,
  ruleSubtexts: SubtextDraft[],
): FrictionDraft[] {
  const drafts: FrictionDraft[] = [];

  // 1) Pursue - withdraw cycle.
  const orientation = getPursueOrientation(messages);
  if (orientation) {
    const { pursuer, withdrawer, pursuitMessages, withdrawMessages, hitCount } = orientation;
    const severity: BlockerSeverity = hitCount >= 3 ? 'high' : 'medium';
    const score = (severity === 'high' ? 5.6 : 3.8) + Math.min(0.7, hitCount * 0.08);
    const evidence = [
      ...pickSpread(pursuitMessages, 2),
      ...pickSpread(withdrawMessages, 2),
    ]
      .sort((a, b) => a.index - b.index)
      .slice(0, 4)
      .map((message) => message.id);
    drafts.push(
      makeFriction(
        'pursueWithdraw',
        score,
        evidence,
        `${names[pursuer]} 想立刻把话说清楚，${names[withdrawer]} 却本能地想先躲开压力。越追，越想逃；真正的问题反而被留在了原地。`,
        `表达多的一方觉得被晾着，越等越不安；退缩的一方觉得怎么说都不对，只想先离开压力。`,
        `先暂停，但给一个确定的回来时间。比如：「我现在有点乱，怕说重话。给我 20 分钟，今晚 9 点我们接着聊，我不是不管你了。」`,
        {
          severity,
          script: {
            speaker: withdrawer,
            context: `当${names[pursuer]}一直追问时，${names[withdrawer]}可以先这样回应`,
            original: clip(withdrawMessages[withdrawMessages.length - 1]?.text ?? '', 60),
            better: '我现在有点乱，怕说重话。给我 20 分钟缓一下，今晚九点我们接着聊，好吗？',
            why: '先暂停，但给出明确的回来时间，能让对方知道你不是要消失。',
          },
        },
      ),
    );
  }

  // 2) A broken plan / promise.
  const pair = getPromiseBreakPair(messages);
  if (pair) {
    const { promise, breaking, apologies } = pair;
    const evidence = [promise.id, breaking.id, ...apologies.map((message) => message.id)];
    const expected = names[promise.speaker];
    const score = 4.05 + (apologies.length ? 0.15 : 0);
    drafts.push(
      makeFriction(
        'brokenPromise',
        score,
        evidence,
        `${expected} 认真期待的约定临时变了卦。让期待落空的人难过的，往往不只是行程，而是「我是不是没有被放在心上」。`,
        `期待的人：失落、委屈；失约的人：愧疚，也可能因为被追问而竖起防御。`,
        `先接住失落，再解释原因：「我知道你为这次见面期待了很久，临时变卦让你很失望，对不起。我们重新定一个确定的时间，好吗？」`,
        {
          script: {
            speaker: breaking.speaker,
            context: `当约定临时落空时，${names[breaking.speaker]}可以先这样承接`,
            original: clip(breaking.text, 60),
            better: '我知道你为这次见面期待了很久，临时变卦让你很失望，对不起。我们重新定一个确定的时间，好吗？',
            why: '先承认对方的失落，再解释原因，比一开口就为自己辩护更容易被听进去。',
          },
        },
      ),
    );
  }

  // 3) Implicit needs tucked into "我没事 / 你忙吧 / 随便".
  const implicitIds = new Set([
    'noMatterBusy',
    'noMatter',
    'youGoAhead',
    'whateverDecide',
    'shortCold',
    'iCanDoItMyself',
    'illDoItMyself',
    'endTopic',
    'vaguePlan',
    'selfDoubt',
    'selfDoubtQuestion',
    'postponeConflict',
  ]);
  const implicit = ruleSubtexts
    .filter((candidate) => candidate.ruleId && implicitIds.has(candidate.ruleId))
    .sort((a, b) => b.selectionScore - a.selectionScore);
  if (implicit.length >= 2 || (implicit[0] && implicit[0].confidence >= 0.82)) {
    const topImplicit = implicit.slice(0, 4);
    const evidence = topImplicit.slice(0, 3).map((candidate) => candidate.messageId);
    const lead = topImplicit[0];
    const severity: BlockerSeverity = implicit.length >= 3 ? 'medium' : 'low';
    const score = (severity === 'medium' ? 3.35 : 2.65) + Math.min(0.5, implicit.length * 0.1);
    drafts.push(
      makeFriction(
        'implicitNeeds',
        score,
        evidence,
        `有些需要被放进了反话、试探或一句「没事」里。对方没接住时，失望就会悄悄变成「你根本不懂我」。把潜台词说完整，比期待对方猜中更有机会被理解。`,
        `把需要藏起来的人：委屈、怕被拒绝；没听懂的人：一头雾水，甚至觉得被反话推开。`,
        `不说「你忙吧」，而是说：「我有点失落，等你忙完能主动找我吗？」把需要说得具体一点，对方才知道该怎么做。`,
        {
          severity,
          script: lead
            ? {
                speaker: lead.speaker,
                context: `如果${names[lead.speaker]}愿意把潜台词说出来`,
                original: clip(lead.quote, 60),
                better: lead.rewrite,
                why: `把「${lead.title}」背后的需要说清楚，让对方不用猜。`,
              }
            : undefined,
        },
      ),
    );
  }

  // 4) Sarcastic concession / non-apology.
  const sarcastic = messages.filter(
    (message) =>
      (SARCASM_RE.test(message.text) || APOLOGY_SHUTDOWN_RE.test(message.text)) &&
      !PURSUIT_RE.test(message.text),
  );
  if (sarcastic.length > 0) {
    const severity: BlockerSeverity = sarcastic.length >= 2 ? 'medium' : 'medium';
    const score = 3.5 + Math.min(0.5, (sarcastic.length - 1) * 0.25);
    const lead = sarcastic[0];
    drafts.push(
      makeFriction(
        'sarcasmConcession',
        score,
        pickSpread(sarcastic, 3).map((message) => message.id),
        `「你开心就好」「都是我的错」这样的话，表面结束了争执，实际像是在说「我放弃被理解了」。反话会比争吵更容易留下隔阂。`,
        `说反话的人：委屈、无力；听到的人：被推开，或者一头雾水。`,
        `把反话翻译回需要：「我现在说气话，是因为我真的很失望。我想要的是……」也可以先回应对方：「我感觉你不是真的想认输，你愿意告诉我哪里最难受吗？」`,
        {
          severity,
          script: {
            speaker: lead.speaker,
            context: `当${names[lead.speaker]}说出「${clip(lead.text, 14)}」时`,
            original: clip(lead.text, 60),
            better: '我现在说这些话，其实是因为很委屈、很无力。我不是想认输，我是希望你先理解我的感受。',
            why: '把反话翻译回真实感受，对方才有机会理解，而不是只听见刺。',
          },
        },
      ),
    );
  }

  // 5) Absolutes: "always / never".
  const absolutes = messages.filter((message) => ABSOLUTE_RE.test(message.text));
  if (absolutes.length > 0) {
    const score = 3.25 + Math.min(0.6, (absolutes.length - 1) * 0.25);
    const lead = absolutes[0];
    const accused = otherSpeaker(lead.speaker);
    drafts.push(
      makeFriction(
        'absolutes',
        score,
        pickSpread(absolutes, 3).map((message) => message.id),
        `「总是」「从来」会把这一次的失落，说成对整个人的评价。对方听见的常常不是「我很在意」，而是「我做什么都不够好」，于是忙着辩护，反而没人照顾那份失望。`,
        `说的人：累积已久的委屈；听的人：被全盘否定，只想反驳。`,
        `只谈这一次：「昨天你答应帮我收衣服，后来忘了，我有点失落。」把一件具体的事说清楚，比概括对方整个人更容易被听进去。`,
        {
          script: {
            speaker: accused,
            context: `当${names[lead.speaker]}用「总是」概括你时`,
            original: clip(lead.text, 60),
            better: '我听见你不是在怪我整个人，而是这几件事让你失望了。你先告诉我最难受的是哪一件，我们一起改。',
            why: '先接住累积的失望，再谈具体事实，对方才不用靠「总是」来证明自己很在意。',
          },
        },
      ),
    );
  }

  // 6) Invalidation: "别想太多 / 至于吗 / 太敏感".
  const invalidations = messages.filter((message) => INVALIDATION_RE.test(message.text));
  if (invalidations.length > 0) {
    const score = 3.3 + Math.min(0.5, (invalidations.length - 1) * 0.25);
    const lead = invalidations[0];
    drafts.push(
      makeFriction(
        'invalidation',
        score,
        pickSpread(invalidations, 3).map((message) => message.id),
        `嘴上在让对方别难过，听起来却像是「你的感受不重要」。安慰如果没有先接住感受，很容易变成第二次受伤。`,
        `表达感受的人：不被理解，甚至怀疑自己是不是太矫情；说「别想太多」的人：也许只是想快点结束冲突。`,
        `先别急着消除情绪：「原来这件事让你这么难受，我之前没意识到。」`,
        {
          script: {
            speaker: lead.speaker,
            context: `当${names[lead.speaker]}想说「别想太多」时`,
            original: clip(lead.text, 60),
            better: '我刚刚说「别想太多」太快了。原来这件事让你这么难受，你愿意再告诉我，你最在意的是什么吗？',
            why: '先承认对方的感受，再讨论事情，安慰才不会变成第二次否定。',
          },
        },
      ),
    );
  }

  // 7) Mind reading: telling the other what they think / feel.
  const mindReads = messages.filter(
    (message) => MIND_READING_RE.test(message.text) && !ABSOLUTE_RE.test(message.text),
  );
  if (mindReads.length > 0) {
    const score = 2.95 + Math.min(0.5, (mindReads.length - 1) * 0.2);
    const lead = mindReads[0];
    drafts.push(
      makeFriction(
        'mindReading',
        score,
        pickSpread(mindReads, 3).map((message) => message.id),
        `当一句话替对方定义了动机，对方很容易先觉得被误解，再去争辩「我没有」，原本的感受反而没人照顾。试着把断定换成好奇，给彼此留一点解释的空间。`,
        `被揣测的人：觉得被误解、被审问；揣测的人：其实很不安，想尽快得到一个确定答案。`,
        `把断定换成好奇：「我有点不确定，你刚才那么说的时候，心里在想什么？」`,
        {
          script: {
            speaker: lead.speaker,
            context: `当${names[lead.speaker]}想替对方下结论时`,
            original: clip(lead.text, 60),
            better: '我有点不确定，你刚才那么说的时候，心里在想什么？',
            why: '把断定换成好奇，对方就不必先忙着证明自己没那个意思。',
          },
        },
      ),
    );
  }

  // 8) Defensive comebacks.
  const defensiveMessages = messages.filter((message) => DEFENSIVE_RE.test(message.text));
  if (defensiveMessages.length > 0) {
    const score = 2.65 + Math.min(0.5, (defensiveMessages.length - 1) * 0.18);
    const lead = defensiveMessages[0];
    drafts.push(
      makeFriction(
        'defensiveness',
        score,
        pickSpread(defensiveMessages, 3).map((message) => message.id),
        `一方在表达受伤，另一方听见的却是指控，于是立刻反击或自证。两个人都在保护自己，却没人接住对方。`,
        `表达的人：更委屈了，「你根本没在听」；防御的人：也觉得自己很冤，「我明明不是这个意思」。`,
        `先承认一点点：「我听见你很难受，我先不解释。」等对方情绪落地，再说自己的版本。`,
        {
          severity: defensiveMessages.length >= 2 ? 'medium' : 'low',
          script: {
            speaker: lead.speaker,
            context: `当${names[lead.speaker]}急着为自己解释时`,
            original: clip(lead.text, 60),
            better: '我刚才急着解释，是因为怕自己又被当成做错的人。其实我也听见了你的难受。',
            why: '先承认你听见了对方，再表达自己的委屈，冲突才不容易升级成互相自保。',
          },
        },
      ),
    );
  }

  // 9) Priority conflict: work / phone / friends vs "us".
  const priorityMessages = messages.filter((message) => PRIORITY_RE.test(message.text));
  if (priorityMessages.length > 0) {
    const score = 3.0 + Math.min(0.5, (priorityMessages.length - 1) * 0.2);
    const lead = priorityMessages[0];
    drafts.push(
      makeFriction(
        'priorityConflict',
        score,
        pickSpread(priorityMessages, 3).map((message) => message.id),
        `当「工作、手机、游戏」反复成为争吵的主角，争的往往不是时间表，而是「我是不是被放在前面」。直接比较谁更重要，容易让对方先感到被否定；说出具体想要被陪伴的时刻，会更容易被接住。`,
        `想被陪伴的人：排在后面的失落；被比较的人：自己的努力和压力没有被看见。`,
        `把比较换成具体请求：「今晚九点以后，能不能留半小时只给我？我不是要你放下工作。」`,
        {
          script: {
            speaker: lead.speaker,
            context: `当${names[lead.speaker]}想说「你心里只有工作/手机」时`,
            original: clip(lead.text, 60),
            better: '我不是要你放弃工作，也不是要你时时刻刻陪我。我想说的是，今晚我很想留一点时间给你和我。',
            why: '把抽象的比较换成具体的请求，对方更容易听见你的想念，而不是先感到被否定。',
          },
        },
      ),
    );
  }

  // 10) Stonewalling / closing the door, only when there is no clear pursue cycle.
  if (!orientation) {
    const closed = messages.filter(
      (message) => SHORT_CLOSED_RE.test(message.text) || WITHDRAW_RE.test(message.text),
    );
    if (closed.length >= 2) {
      const lead = closed[0];
      const score = 2.9 + Math.min(0.45, (closed.length - 1) * 0.15);
      drafts.push(
        makeFriction(
          'stonewalling',
          score,
          pickSpread(closed, 3).map((message) => message.id),
          `沉默、敷衍的「哦」和「随便」，像是在把门关上。门外的人会感到被抛下，门里的人可能只是太累或不知道怎么说了。`,
          `想继续沟通的人：被晾着、很无力；把门关上的人：被压得喘不过气，只想先安静。`,
          `如果此刻说不下去，可以明确暂停：「我现在接不住这个话题，但我不是不在乎你。我们晚一点再聊，几点可以？」`,
          {
            severity: 'medium',
            script: {
              speaker: lead.speaker,
              context: `当${names[lead.speaker]}想先暂停时`,
              original: clip(lead.text, 60),
              better: '我现在接不住这个话题，但我不是不在乎你。给我一点时间缓一缓，今晚我们再聊，好吗？',
              why: '沉默如果加上回来时间，就从「丢下你」变成了「我还会回来」。',
            },
          },
        ),
      );
    }
  }

  // 11) Controlling / threatening language becomes a high-priority stop sign.
  const threatMessages = messages.filter(
    (message) => CONTROL_RE.test(message.text) || VIOLENCE_RE.test(message.text),
  );
  if (threatMessages.length > 0) {
    drafts.push(
      makeFriction(
        'controlThreat',
        6.2,
        pickSpread(threatMessages, 3).map((message) => message.id),
        `对话里出现了限制、查证或威胁的措辞。健康的冲突可以表达生气，但不该用控制或伤害来逼对方服从。先确认彼此的安全与边界，再决定要不要继续谈。`,
        `被控制的一方：害怕、压迫，很难安心表达；使用威胁的一方：可能也在用强硬掩饰不安，但这不能成为伤害的理由。`,
        `先停止争辩，保护自己：「我不会在威胁下继续谈。等你愿意尊重我的边界，我们再聊。」必要时告诉可信赖的人，或联系 110 / 12338。`,
        { severity: 'high' },
      ),
    );
  }

  return drafts.sort((a, b) => b.score - a.score);
}

function detectSafety(messages: Message[]): SafetyResult[] {
  const results: SafetyResult[] = [];
  const add = (
    flag: SafetyFlag,
    level: 'caution' | 'urgent',
    title: string,
    message: string,
    matching: Message[],
  ) => {
    if (!matching.length) return;
    results.push({
      flag,
      level,
      title,
      message,
      evidenceIds: pickSpread(matching, 3).map((item) => item.id),
    });
  };

  add(
    'selfHarm',
    'urgent',
    '请先把安全放在第一位',
    '对话里出现了可能涉及自伤或轻生的表达，请认真对待，不要只当作气话。先确认彼此此刻是否安全，尽量不要让当事人独处。若你或对方正处于危险中，请立即联系身边可信任的人，拨打 110 / 120，或全国心理援助热线 12356。心译不能替代专业支持。',
    messages.filter((message) => SELF_HARM_RE.test(message.text)),
  );
  add(
    'violence',
    'urgent',
    '威胁或伤害的措辞，需要认真对待',
    '对话里出现了带有身体伤害或暴力意味的措辞。哪怕只是气话，也不该用伤害来威胁对方。先离开可能升级的现场，确认自己安全，再决定要不要继续谈；必要时请联系 110 或身边可信任的人。',
    messages.filter((message) => VIOLENCE_RE.test(message.text)),
  );
  add(
    'control',
    'caution',
    '关系里出现了控制信号',
    '对话里出现了查证、限制或强迫的措辞。健康的争吵可以表达生气，但不应以监控、查手机、限制行动来逼对方服从。先守住自己的边界，也把感受告诉一位可信赖的人；必要时联系 110 或 12338。',
    messages.filter((message) => CONTROL_RE.test(message.text)),
  );
  add(
    'relationshipThreat',
    'caution',
    '用关系安全来施压',
    '对话里出现了以分手、拉黑或离开作为威胁的表达。它可能是在说「我真的很受伤」，也会让另一方觉得关系随时会被收回。等情绪缓下来，再认真谈真正的问题；如果确实想结束关系，也值得在平静时好好说清楚。',
    messages.filter((message) => RELATIONSHIP_THREAT_RE.test(message.text)),
  );

  return results.sort((a, b) => (a.level === b.level ? 0 : a.level === 'urgent' ? -1 : 1));
}

function buildWeather(
  emotions: EmotionResult[],
  frictions: FrictionDraft[],
  safety: SafetyResult[],
): WeatherResult {
  const negative = emotions.filter((emotion) => !emotion.warm);
  const positive = emotions.filter((emotion) => emotion.warm);
  const base =
    (negative[0]?.score ?? 0) * 0.38 +
    (negative[1]?.score ?? 0) * 0.22 +
    (negative[2]?.score ?? 0) * 0.11;
  const blockerBoost = frictions.reduce((sum, friction) => {
    if (friction.severity === 'high') return sum + 6;
    if (friction.severity === 'medium') return sum + 3;
    return sum + 1.5;
  }, 0);
  const warmRelief = Math.min(
    12,
    (positive[0]?.score ?? 0) * 0.13 + (positive[1]?.score ?? 0) * 0.08,
  );
  const urgent = safety.some((item) => item.level === 'urgent');
  let tension = Math.round(clamp(base + blockerBoost - warmRelief, 5, 96));
  if (urgent) tension = Math.max(tension, 78);

  if (tension <= 26) {
    return { tension, band: 'clear', label: '晴朗', line: '整体轻盈舒展，彼此都在靠近。' };
  }
  if (tension <= 46) {
    return { tension, band: 'breeze', label: '微风', line: '有些小波动，但空气依然透气。' };
  }
  if (tension <= 64) {
    return { tension, band: 'cloudy', label: '多云', line: '在意还在，只是有些话没被接住。' };
  }
  if (tension <= 82) {
    return { tension, band: 'drizzle', label: '小雨', line: '失落正在累积，需要慢一点听彼此。' };
  }
  return { tension, band: 'storm', label: '雷雨', line: '对话已经很紧绷，先降温，再靠近。' };
}

function buildBalance(messages: Message[], names: Names): BalanceResult {
  const meMessages = messages.filter((message) => message.speaker === 'me');
  const partnerMessages = messages.filter((message) => message.speaker === 'partner');
  const meChars = meMessages.reduce((sum, message) => sum + message.text.replace(/\s/g, '').length, 0);
  const partnerChars = partnerMessages.reduce(
    (sum, message) => sum + message.text.replace(/\s/g, '').length,
    0,
  );
  const totalChars = Math.max(1, meChars + partnerChars);
  const meShare = meChars / totalChars;
  let more: Speaker | 'even' = 'even';
  if (meShare > 0.55) more = 'me';
  if (meShare < 0.45) more = 'partner';

  let note = '两个人的表达篇幅接近，对话的节奏大致对等。';
  if (more !== 'even') {
    const larger = Math.max(meShare, 1 - meShare);
    const largerName = names[more];
    const otherName = names[otherSpeaker(more)];
    note =
      larger >= 0.68
        ? `${largerName} 的表达占了约 ${Math.round(larger * 100)}%，可能承担了更多推进话题的压力；${otherName} 回应较少，也可能只是还没找到合适的入口。`
        : `${largerName} 的表达稍多一些，但差距不大；留意${otherName}是否也有机会把话说完。`;
  }

  return {
    meCount: meMessages.length,
    partnerCount: partnerMessages.length,
    meChars,
    partnerChars,
    meShare: Math.round(meShare * 100),
    more,
    note,
  };
}

function buildPerspectives(
  emotions: EmotionResult[],
  messages: Message[],
  names: Names,
  balance: BalanceResult,
  hasConflict: boolean,
): PerspectiveResult[] {
  const usedHeadlines = new Set<string>();
  return SPEAKERS.map((speaker) => {
    const speakerMessages = messages.filter((message) => message.speaker === speaker);
    const scored = emotions
      .filter((emotion) => emotion.speakerScores[speaker] >= 18)
      .sort((a, b) => b.speakerScores[speaker] - a.speakerScores[speaker]);
    const negative = scored.filter((emotion) => !emotion.warm);
    const overallLead = scored[0];
    const lead = hasConflict
      ? negative[0] ?? overallLead
      : overallLead?.warm
        ? overallLead
        : negative[0] ?? overallLead;
    const second = scored.find((emotion) => emotion.key !== lead?.key);
    const share = speaker === 'me' ? balance.meShare : 100 - balance.meShare;
    const isMore = balance.more === speaker;

    const isWithdrawn = speakerMessages.some(
      (message) => WITHDRAW_RE.test(message.text) || SHORT_CLOSED_RE.test(message.text),
    );
    const pointsOut = speakerMessages.some(
      (message) =>
        ABSOLUTE_RE.test(message.text) ||
        MIND_READING_RE.test(message.text) ||
        PRIORITY_RE.test(message.text),
    );
    const isDefensive = speakerMessages.some((message) => DEFENSIVE_RE.test(message.text));
    const invalidates = speakerMessages.some((message) => INVALIDATION_RE.test(message.text));
    const isDirect = speakerMessages.some((message) => FEELING_RE.test(message.text));
    const isCaring = speakerMessages.some(
      (message) => CUES.caring.some((cue) => cue.re.test(message.text)) && !SARCASM_RE.test(message.text),
    );

    let summary: string;
    if (!lead) {
      summary = `${names[speaker]} 在这段对话里的情绪线索不多，更多是在陈述或回应。也许可以多问一句，看看还有没有没被说出来的感受。`;
    } else {
      const firstSentence = `在这段对话里，${names[speaker]} 反复出现的是「${lead.label}」${
        second ? `，还有一点「${second.label}」` : ''
      }。`;
      const secondSentence = lead.warm
        ? '它是这段对话里的暖色，也在提醒你们：连接还在。'
        : lead.subtle
          ? '它没有完全说出口，而是藏在措辞、退让或停顿里。'
          : '这一层比较容易看见，下面可能还压着委屈或不安。';
      const balanceSentence = isMore
        ? `从篇幅看，${names[speaker]}承担了更多表达；这不一定是错，但值得确认这是不是双方都舒服的节奏。`
        : '';
      summary = `${firstSentence}${secondSentence}${balanceSentence}`;
    }

    const needs: string[] = [];
    const needSource = lead?.warm ? scored : negative.length ? negative : scored;
    for (const emotion of needSource.slice(0, 2)) {
      const tag = NEED_TAGS[emotion.key];
      if (!needs.includes(tag)) needs.push(tag);
    }
    if (!needs.length) needs.push('被听见', '被回应');

    let reminder = '把需要说具体一点，比让对方猜更容易被接住。';
    if (isWithdrawn && isDefensive) {
      reminder = '你的沉默或反驳，可能是在保护自己不被压垮。先说出「我需要缓一缓」，比把门直接关上更有机会被理解。';
    } else if (isWithdrawn) {
      reminder = '你的退让或沉默，可能是在保护自己不被压垮。直接说「我需要缓一缓」，并给出回来的时间，比把门关上更有机会被理解。';
    } else if (invalidates) {
      reminder = '先接住感受，再讲道理，对方才更可能听得进去。可以试着说：「原来这件事让你这么难受。」';
    } else if (pointsOut) {
      reminder = '你在意的是被看见，不一定要靠「总是」来证明。把一件事讲具体，反而更容易被接住。';
    } else if (isDefensive) {
      reminder = '你急着解释，是因为怕被误解。先承认对方有一点难受，再说自己的版本，会更容易被听见。';
    } else if (lead && (lead.key === 'suppressed' || lead.key === 'testing' || lead.key === 'wronged')) {
      reminder = '感受不需要先通过「合理」的考试；你可以直接说「我有点难受」，不需要先证明自己没想多。';
    } else if (isDirect || isCaring) {
      reminder = '你已经用比较直接或温和的方式在表达，继续保持这种清晰；也记得问问对方此刻需要什么。';
    }

    let headline = lead ? POSITION[lead.key] : '情绪更多是在平稳地流动';
    if (usedHeadlines.has(headline)) {
      const alternate = second ? POSITION[second.key] : '';
      headline = alternate && !usedHeadlines.has(alternate)
        ? alternate
        : '也在用自己的方式保护这段关系';
    }
    usedHeadlines.add(headline);

    return {
      speaker,
      headline,
      summary,
      needs: needs.slice(0, 3),
      reminder,
      share,
    };
  });
}

function buildRewrites(
  subtexts: SubtextDraft[],
  frictions: FrictionDraft[],
  emotions: EmotionResult[],
  names: Names,
): RewriteResult[] {
  const drafts: RewriteDraft[] = [];
  const seen = new Set<string>();
  const addDraft = (draft: RewriteDraft) => {
    const key = draft.better.replace(/\s+/g, '');
    if (!key || seen.has(key)) return;
    seen.add(key);
    drafts.push(draft);
  };

  const ruleSubtexts = subtexts
    .filter((subtext) => !subtext.generic)
    .sort((a, b) => b.selectionScore - a.selectionScore)
    .slice(0, 2);
  ruleSubtexts.forEach((subtext, index) => {
    addDraft({
      speaker: subtext.speaker,
    context: `如果${names[subtext.speaker]}把「${clip(subtext.quote, 16)}」换一种说法`,
      original: subtext.quote,
      better: subtext.rewrite,
      why: `把「${subtext.title}」背后的需要说清楚，让${names[otherSpeaker(subtext.speaker)]}不用猜。`,
      score: 100 - index,
    });
  });

  let blockerIndex = 0;
  for (const friction of frictions) {
    if (drafts.length >= 4) break;
    if (!friction.script) continue;
    addDraft({ ...friction.script, score: 90 - blockerIndex * 4 });
    blockerIndex += 1;
  }

  // If blockers were mostly style patterns without a bespoke script, add a
  // gentle "I statement" for each speaker from their strongest feeling.
  if (drafts.length < 3) {
    for (const speaker of SPEAKERS) {
      if (drafts.length >= 4) break;
      const scored = emotions
        .filter((emotion) => emotion.speakerScores[speaker] >= 20)
        .sort((a, b) => b.speakerScores[speaker] - a.speakerScores[speaker]);
      const preferred =
        frictions.length === 0
          ? scored
          : [...scored.filter((emotion) => !emotion.warm), ...scored.filter((emotion) => emotion.warm)];
      const lead = preferred.find(
        (emotion) => !seen.has(GENERIC_REWRITE[emotion.key].replace(/\s+/g, '')),
      );
      if (!lead) continue;
      addDraft({
        speaker,
        context: `如果${names[speaker]}想直接说出此刻的感受`,
        better: GENERIC_REWRITE[lead.key],
        why: `把「${lead.label}」背后的需要说清楚，比等对方猜更有可能被接住。`,
        score: 60,
      });
    }
  }
  if (drafts.length < 3) {
    for (const [key, context] of [
      ['caring', '如果想把在意说得更具体'],
      ['relieved', '如果想回应对方的认真倾听'],
      ['hopeful', '如果想为下一次留一个约定'],
    ] as [EmotionKey, string][]) {
      if (drafts.length >= 3) break;
      addDraft({
        speaker: 'me',
        context,
        better: GENERIC_REWRITE[key],
        why: '比起让对方猜，清晰而温和地表达需要，更容易得到回应。',
        score: 50,
      });
    }
  }

  return drafts
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((draft, index) => ({
      id: `rw-${index + 1}`,
      speaker: draft.speaker,
      context: draft.context,
      original: draft.original || undefined,
      better: draft.better,
      why: draft.why,
    }));
}

const BLOCKER_AGREEMENTS: Record<BlockerId, AgreementResult> = {
  pursueWithdraw: {
    title: '暂停，也要约好回来的时间',
    detail: '任何一方说「先缓缓」时，补上一句具体时间，比如「今晚九点继续」。让沉默有期限，不让人悬着。',
  },
  brokenPromise: {
    title: '先接住失落，再解释原因',
    detail: '约定落空时，先说「我知道你期待了很久，让你失望了」，再一起定一个确定的新时间。',
  },
  sarcasmConcession: {
    title: '不说反话，把难受说完整',
    detail: '把「你开心就好」换成「我其实很失落，希望你先听我说两句」。认输不能代替理解。',
  },
  absolutes: {
    title: '把「你总是」换成「这一次」',
    detail: '只谈眼前这一件具体的事，以及它带给你的感受，不替对方总结整个人。',
  },
  implicitNeeds: {
    title: '把潜台词说完整',
    detail: '少说「你忙吧」，多说「我有点失落，等你忙完能主动找我吗？」让对方知道该怎么靠近。',
  },
  invalidation: {
    title: '先接住感受，再讲道理',
    detail: '把「别想太多」换成「原来这件事让你这么难受」。被理解之后，人才有力气听解释。',
  },
  mindReading: {
    title: '把断定换成好奇',
    detail: '少问「你是不是就是不在乎」，多问「你刚才那么说的时候，心里在想什么？」',
  },
  stonewalling: {
    title: '给沉默一个期限',
    detail: '需要暂停时，不只说「先不说了」，也给出一个明确的回来时间。',
  },
  defensiveness: {
    title: '先承认听得见，再讲自己的版本',
    detail: '先说一句「我听见你很难受」，会让对方更愿意听你解释，而不是继续保护自己。',
  },
  priorityConflict: {
    title: '把比较换成具体的请求',
    detail: '不说「你心里只有工作」，改说「今晚九点以后，能留半小时只给我吗？」',
  },
  controlThreat: {
    title: '安全比赢更重要',
    detail: '任何一方都可以先离开威胁或控制的现场。等彼此能尊重边界，再决定是否继续谈。',
  },
};

const FALLBACK_AGREEMENTS: AgreementResult[] = [
  {
    title: '先接住，再讲道理',
    detail: '争执时先问一句：「你现在更希望我听你说，还是一起想办法？」',
  },
  {
    title: '把「你总是」换成「这一次」',
    detail: '只说眼前这一件具体的事，以及它带给你的感受，不替对方总结整个人。',
  },
  {
    title: '给沉默一个期限',
    detail: '需要暂停时，不只说「先不说了」，也给出一个明确的回来时间。',
  },
  {
    title: '每天留一个连接时刻',
    detail: '留十分钟不带手机的对话，只聊今天开心和难受的一件事，不急着解决。',
  },
];

const HEALTHY_AGREEMENTS: AgreementResult[] = [
  {
    title: '继续把感受放在明面上',
    detail: '「我有点难受」比「没事」更容易让对方知道怎么爱你。保持这种直接。',
  },
  {
    title: '把具体的约定做下去',
    detail: '继续用「忙之前说一声，结束后找你」这样的具体办法，减少等待里的猜测。',
  },
  {
    title: '别忘了一句谢谢',
    detail: '被认真听见之后，记得告诉对方：「谢谢你愿意听我说这些。」',
  },
];

function buildAgreements(frictions: FrictionDraft[]): AgreementResult[] {
  const agreements: AgreementResult[] = [];
  const seen = new Set<string>();
  const add = (agreement: AgreementResult) => {
    if (seen.has(agreement.title)) return;
    seen.add(agreement.title);
    agreements.push(agreement);
  };

  if (frictions.length === 0) {
    HEALTHY_AGREEMENTS.forEach(add);
    return agreements.slice(0, 3);
  }
  for (const friction of frictions) add(BLOCKER_AGREEMENTS[friction.id]);
  for (const fallback of FALLBACK_AGREEMENTS) {
    if (agreements.length >= 3) break;
    add(fallback);
  }
  return agreements.slice(0, 3);
}

function buildStrengths(
  messages: Message[],
  frictions: FrictionDraft[],
): StrengthResult[] {
  const strengths: StrengthResult[] = [];
  const add = (title: string, detail: string) => strengths.push({ title, detail });

  if (messages.some((message) => FEELING_RE.test(message.text))) {
    add('把感受直接说了出来', '没有让对方猜，而是把「我累了」或「我有点难受」放在了明面上。');
  }
  if (messages.some((message) => APOLOGY_RE.test(message.text))) {
    add('道歉里接住了对方的感受', '不只说「对不起」，也点出了对方为什么会难受。');
  }
  if (messages.some((message) => PLAN_RE.test(message.text))) {
    add('提出了具体可执行的约定', '把「以后会注意」换成了可以做到的具体动作。');
  }
  if (messages.some((message) => CHECKIN_RE.test(message.text))) {
    add('愿意询问对方的需要', '在表达自己的同时，也给对方留了回应的空间。');
  }
  if (messages.some((message) => THANKS_RE.test(message.text) && !SARCASM_RE.test(message.text))) {
    add('把感谢和肯定说了出来', '让对方知道，这份倾听被认真接住了。');
  }
  if (
    messages.some(
      (message) =>
        CUES.caring.some((cue) => cue.w >= 0.58 && cue.re.test(message.text)) &&
        !SARCASM_RE.test(message.text),
    )
  ) {
    add('冲突之外，仍留着关心的动作', '炖汤、买对方爱吃的蛋糕，都是关系里仍在流动的在意。');
  }
  if (frictions.length === 0) {
    add('没有发现明显的攻击或回避循环', '这段对话里，双方都保留了听见彼此的空间。');
  }
  return strengths.slice(0, 4);
}

function buildHeadline(
  frictions: FrictionDraft[],
  emotions: EmotionResult[],
  messages: Message[],
  names: Names,
  safety: SafetyResult[],
): string {
  if (safety.some((item) => item.level === 'urgent')) {
    return '先保护安全，\n再谈怎么沟通。';
  }
  const ids = new Set(frictions.map((friction) => friction.id));
  if (frictions.length === 0) {
    const warm = emotions.find((emotion) => emotion.warm);
    if (warm && warm.score >= 30) return '这段话，\n其实已经说得很清楚。';
    return '这场对话，\n大体是舒展的。';
  }
  if (ids.has('controlThreat')) return '先守住边界，\n再谈谁对谁错。';
  switch (frictions[0].id) {
    case 'pursueWithdraw': {
      const orientation = getPursueOrientation(messages);
      if (orientation) {
        return `${names[orientation.pursuer]}在等一个回应，\n${names[orientation.withdrawer]}在找一个出口。`;
      }
      break;
    }
    case 'brokenPromise':
      return '落空的不是一次约定，\n是被放在心上的感觉。';
    case 'invalidation':
      return '急着让难受消失，\n反而像第二次受伤。';
    case 'priorityConflict':
      return '想被放在前面一点，\n不代表要你放弃别的。';
    case 'absolutes':
    case 'mindReading':
      return '争的常常不是这件事，\n而是「你有没有把我放心上」。';
    case 'sarcasmConcession':
    case 'implicitNeeds':
      return '不是不在乎，\n是那些没说出口的话没被听懂。';
    case 'stonewalling':
      return '关上门的那一刻，\n两个人都留在了门外。';
    case 'defensiveness':
      return '都在保护自己，\n却忘了接住对方。';
    default:
      break;
  }
  return '有些话没有说错，\n只是没有被好好听见。';
}

function buildSummary(
  frictions: FrictionDraft[],
  subtexts: SubtextDraft[],
  emotions: EmotionResult[],
  messages: Message[],
  names: Names,
  safety: SafetyResult[],
): string {
  if (safety.some((item) => item.level === 'urgent')) {
    return '先不用急着分清谁对谁错。对话里出现了可能威胁安全或让人受到控制的信号，请优先离开危险、联系可信赖的人。下面的情绪与沟通分析仍然可以参考，但它不能替代专业支持。';
  }
  if (frictions.length === 0) {
    const warm = emotions.find((emotion) => emotion.warm);
    if (warm && warm.score >= 25) {
      return `这段话里没有发现明显的沟通卡点。两个人的感受在文字里是清楚的，也能看到「${warm.label}」在场。你们更多是在表达需要、回应彼此，而不是互相指责。把这份直接和在意继续保持下去。`;
    }
    const negative = emotions.find((emotion) => !emotion.warm && emotion.score >= 35);
    if (negative) {
      return `这段话里没有出现明显的攻击、回避或控制信号。不过「${negative.label}」已经浮了上来，也许还有一点感受没被好好接住。可以试着多问一句：「你还有哪里不舒服吗？」`;
    }
    return '这段话里没有发现明显的沟通卡点或对抗模式。它可能只是一次平常的交流；如果还有一点没说出口的感受，也可以试着用一句「我有点……」把它补上。';
  }

  const main = frictions[0];
  const ruleSubs = subtexts.filter((subtext) => !subtext.generic);
  const leadSub = ruleSubs[0] ?? subtexts[0];
  const topNegative = emotions.find((emotion) => !emotion.warm);

  if (main.id === 'pursueWithdraw') {
    const orientation = getPursueOrientation(messages);
    if (orientation) {
      return `这段对话里，${names[orientation.pursuer]}越想确认，${names[orientation.withdrawer]}越想先躲开。并不是没有在意，只是「${main.title}」把在意变成了拉扯：一个在等回应，一个在找出口。先让节奏慢下来，再谈事情本身。`;
    }
  }
  if (main.id === 'brokenPromise') {
    const pair = getPromiseBreakPair(messages);
    const expected = pair ? names[pair.promise.speaker] : '期待的那个人';
    return `这次冲突的表面是约定变了，底下却是「我有没有被放在心上」。${expected} 的失落需要先被接住；解释和补救，可以晚一步再说。`;
  }
  if (main.id === 'implicitNeeds' && leadSub) {
    return `表面在说一件小事，底下却是「${leadSub.need}」。${names[leadSub.speaker]} 的那句「${clip(leadSub.quote, 22)}」里，藏着一点「${EMOTIONS[leadSub.emotion].label}」。你们需要的不是猜得更准，而是把潜台词说出来。`;
  }
  if (main.id === 'sarcasmConcession') {
    return `这场对话里最刺耳的不是哪句重话，而是那些听起来像让步的反话。它们把「我很难受」说成了「随便你」，让另一方既接不住，也退不出来。先别急着分对错，把反话背后的委屈放回桌面。`;
  }
  if (main.id === 'invalidation') {
    const leadInvalidation = messages.find((message) => INVALIDATION_RE.test(message.text));
    const quoted = leadInvalidation ? `「${clip(leadInvalidation.text, 20)}」` : '那句急着让对方别难过的话';
    return `这段对话里，有一方在试着说出难受，另一方却急着让情绪消失。${quoted}听起来像在结束争执，落在心里却像「你的感受不重要」。先把感受接住，事情才有机会被一起解决。`;
  }
  if (main.id === 'absolutes' || main.id === 'mindReading') {
    return `这场对话里，最响的声音是「你总是」「你就是」。它们想表达的是累积的在意，却很容易被听成对整个人的否定。把结论缩回到具体的一件事，你们才有机会听见彼此真正想说的。`;
  }
  if (main.id === 'controlThreat') {
    return '先不用急着分析谁更在乎谁。对话里出现了控制、威胁或伤害的措辞，请把安全与边界放在第一位；等彼此都能尊重对方，再决定要不要继续沟通。';
  }
  if (main.id === 'priorityConflict') {
    return `这场对话争的表面是时间，底下是「我是不是排在你前面」。想被优先考虑并不丢人，只是当它被说成「你心里只有工作/手机」，对方会先感到被否定。把愿望说得更具体一点，会更容易被听见。`;
  }
  if (main.id === 'stonewalling') {
    return `这段对话里，有人把门关上了。沉默可能是太累，也可能是怕说出伤人的话；门外的人却很容易把沉默理解成「你不在乎」。给暂停一个期限，比一直敲门或一直躲开都更有用。`;
  }
  if (main.id === 'defensiveness') {
    return `这场对话里，两个人都在保护自己：一个怕不被理解，一个怕被当成做错的人。于是话越说越硬，真正的委屈反而退到了后面。先承认「我听见你很难受」，往往比继续解释更有用。`;
  }
  if (topNegative) {
    return `这段对话里，最响的声音是「${topNegative.label}」。你们此刻卡在「${main.tagline}」里——不是谁不在乎，而是彼此都在用会伤到对方的方式保护自己。`;
  }
  return `这段对话里有一些容易被忽略的情绪。你们此刻卡在「${main.tagline}」里，先放慢一点，把感受说完整，再处理事情。`;
}

function buildStats(emotions: EmotionResult[], frictions: FrictionDraft[]) {
  const hiddenEmotion = emotions.find(
    (emotion) => emotion.subtle && !emotion.warm && emotion.score >= 20,
  )?.key;
  return {
    messageCount: 0,
    hiddenEmotion,
    mainBlocker: frictions[0]?.id,
  };
}

export function analyzeConversation(
  rawMessages: RawMessage[],
  inputNames: Partial<Names> = {},
): AnalysisResult {
  const names: Names = {
    me: inputNames.me?.trim() || '我',
    partner: inputNames.partner?.trim() || 'TA',
  };
  const messages = buildMessages(rawMessages);
  if (messages.length === 0) {
    throw new Error('至少需要一条消息才能开始解读。');
  }

  const signals = buildSignals(messages);
  const emotions = buildEmotions(signals);
  const ruleSubtexts = collectRuleSubtexts(messages);
  const allFrictions = detectFrictions(messages, signals, names, ruleSubtexts);
  const selectedFrictions = allFrictions.slice(0, 4);
  const safety = detectSafety(messages);

  const topNegative = emotions.find((emotion) => !emotion.warm);
  let candidates = [...ruleSubtexts];
  if (
    candidates.length < 3 &&
    (selectedFrictions.length > 0 || (topNegative?.score ?? 0) > 60)
  ) {
    candidates = addGenericSubtexts(candidates, signals, messages, 3);
  }
  const subtexts = selectSubtexts(candidates);
  const weather = buildWeather(emotions, selectedFrictions, safety);
  const balance = buildBalance(messages, names);
  const perspectives = buildPerspectives(
    emotions,
    messages,
    names,
    balance,
    selectedFrictions.length > 0,
  );
  const rewrites = buildRewrites(subtexts, selectedFrictions, emotions, names);
  const agreements = buildAgreements(selectedFrictions);
  const strengths = buildStrengths(messages, selectedFrictions);
  const headline = buildHeadline(selectedFrictions, emotions, messages, names, safety);
  const summary = buildSummary(selectedFrictions, subtexts, emotions, messages, names, safety);
  const stats = buildStats(emotions, selectedFrictions);
  stats.messageCount = messages.length;

  return {
    version: '1.0',
    headline,
    summary,
    weather,
    balance,
    emotions,
    subtexts: subtexts.map(
      ({ priority: _priority, selectionScore: _selectionScore, order: _order, ruleId: _ruleId, ...rest }) => rest,
    ),
    frictions: selectedFrictions.map(
      ({ score: _score, script: _script, ...rest }) => rest,
    ),
    perspectives,
    rewrites,
    agreements,
    strengths,
    safety,
    stats,
  };
}

export function payloadToAnalysis(payload: ConversationPayload): AnalysisResult {
  return analyzeConversation(payload.messages, payload.names);
}
