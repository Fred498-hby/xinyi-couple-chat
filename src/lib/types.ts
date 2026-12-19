export type Speaker = 'me' | 'partner';

export type EmotionKey =
  | 'wronged'
  | 'disappointed'
  | 'anxious'
  | 'unseen'
  | 'tired'
  | 'suppressed'
  | 'angry'
  | 'hopeful'
  | 'caring'
  | 'lonely'
  | 'guilty'
  | 'helpless'
  | 'testing'
  | 'defensive'
  | 'relieved'
  | 'confused';

export type BlockerId =
  | 'pursueWithdraw'
  | 'brokenPromise'
  | 'sarcasmConcession'
  | 'absolutes'
  | 'implicitNeeds'
  | 'invalidation'
  | 'mindReading'
  | 'stonewalling'
  | 'defensiveness'
  | 'priorityConflict'
  | 'controlThreat';

export type SafetyFlag = 'selfHarm' | 'violence' | 'control' | 'relationshipThreat';

export type WeatherBand = 'clear' | 'breeze' | 'cloudy' | 'drizzle' | 'storm';

export interface Names {
  me: string;
  partner: string;
}

export interface RawMessage {
  speaker: Speaker;
  text: string;
}

export interface Message extends RawMessage {
  id: string;
  index: number;
}

export interface ConversationPayload {
  v: 1;
  names: Names;
  messages: RawMessage[];
  createdAt: string;
  raw?: string;
}

export interface ParseError {
  line?: number;
  message: string;
}

export interface ParseResult {
  ok: boolean;
  messages: Message[];
  format: 'inline' | 'wechat' | 'mixed' | 'empty';
  errors: ParseError[];
  warnings: string[];
}

export interface EmotionMeta {
  key: EmotionKey;
  label: string;
  color: string;
  bg: string;
  ink: string;
  subtle: boolean;
  warm: boolean;
}

export interface EmotionEvidence {
  messageId: string;
  speaker: Speaker;
  quote: string;
  cue: string;
  why: string;
  strength: number;
}

export interface EmotionResult {
  key: EmotionKey;
  label: string;
  score: number;
  subtle: boolean;
  warm: boolean;
  speakerScores: Record<Speaker, number>;
  evidence: EmotionEvidence[];
  topReason: string;
  coreNeed: string;
}

export interface SubtextResult {
  id: string;
  messageId: string;
  speaker: Speaker;
  quote: string;
  surface: string;
  heart: string;
  need: string;
  emotion: EmotionKey;
  confidence: number;
  why: string;
  cue: string;
  rewrite: string;
  title: string;
  subtle: boolean;
  generic: boolean;
}

export type BlockerSeverity = 'high' | 'medium' | 'low';

export interface FrictionResult {
  id: BlockerId;
  title: string;
  tagline: string;
  severity: BlockerSeverity;
  severityLabel: string;
  description: string;
  feelings: string;
  tryThis: string;
  evidenceIds: string[];
}

export interface PerspectiveResult {
  speaker: Speaker;
  headline: string;
  summary: string;
  needs: string[];
  reminder: string;
  share: number;
}

export interface RewriteResult {
  id: string;
  speaker: Speaker;
  context: string;
  original?: string;
  better: string;
  why: string;
}

export interface AgreementResult {
  title: string;
  detail: string;
}

export interface StrengthResult {
  title: string;
  detail: string;
}

export interface SafetyResult {
  flag: SafetyFlag;
  level: 'caution' | 'urgent';
  title: string;
  message: string;
  evidenceIds: string[];
}

export interface BalanceResult {
  meCount: number;
  partnerCount: number;
  meChars: number;
  partnerChars: number;
  meShare: number;
  more: Speaker | 'even';
  note: string;
}

export interface WeatherResult {
  tension: number;
  band: WeatherBand;
  label: string;
  line: string;
}

export interface AnalysisStats {
  messageCount: number;
  hiddenEmotion?: EmotionKey;
  mainBlocker?: BlockerId;
}

export interface AnalysisResult {
  version: '1.0';
  headline: string;
  summary: string;
  weather: WeatherResult;
  balance: BalanceResult;
  emotions: EmotionResult[];
  subtexts: SubtextResult[];
  frictions: FrictionResult[];
  perspectives: PerspectiveResult[];
  rewrites: RewriteResult[];
  agreements: AgreementResult[];
  strengths: StrengthResult[];
  safety: SafetyResult[];
  stats: AnalysisStats;
}

