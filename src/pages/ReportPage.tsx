import { useMemo, useState, type CSSProperties } from 'react';
import {
  ArrowDown,
  ArrowRight,
  CalendarClock,
  Check,
  ChevronDown,
  Cloud,
  CloudDrizzle,
  CloudRain,
  Copy,
  Download,
  Eye,
  Heart,
  HeartCrack,
  HeartHandshake,
  Info,
  Layers,
  Lightbulb,
  MessageCircle,
  MessageSquareQuote,
  PenLine,
  Quote,
  RefreshCw,
  ScanText,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  TriangleAlert,
  Wind,
} from 'lucide-react';
import { copyText } from '../lib/clipboard';
import { EMOTIONS } from '../lib/emotions';
import type {
  AnalysisResult,
  BlockerId,
  EmotionKey,
  EmotionResult,
  FrictionResult,
  Names,
  PerspectiveResult,
  RawMessage,
  RewriteResult,
  Speaker,
  SubtextResult,
  WeatherBand,
} from '../lib/types';

type CSSVars = CSSProperties & Record<`--${string}`, string | number>;

interface ReportPageProps {
  report: AnalysisResult;
  names: Names;
  createdAt: string;
  messages: RawMessage[];
  readOnly?: boolean;
  onEdit: () => void;
  onStartNew: () => void;
  onShare: () => void;
  onDownload: () => void | Promise<void>;
  onClear?: () => void;
  notify: (message: string) => void;
}

const WEATHER_ICONS: Record<WeatherBand, typeof Sun> = {
  clear: Sun,
  breeze: Wind,
  cloudy: Cloud,
  drizzle: CloudRain,
  storm: CloudDrizzle,
};

const FRICTION_ICONS: Record<BlockerId, typeof RefreshCw> = {
  pursueWithdraw: RefreshCw,
  brokenPromise: CalendarClock,
  sarcasmConcession: MessageSquareQuote,
  absolutes: Quote,
  implicitNeeds: Eye,
  invalidation: HeartCrack,
  mindReading: ScanText,
  stonewalling: MessageCircle,
  defensiveness: ShieldCheck,
  priorityConflict: Layers,
  controlThreat: TriangleAlert,
};

function firstChar(name: string, fallback: string): string {
  return Array.from(name.trim())[0] ?? fallback;
}

function clipText(text: string, max = 64): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max)}…` : flat;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '今天';
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

function confidenceLabel(value: number): string {
  if (value >= 0.82) return '较有把握';
  if (value >= 0.68) return '可以留意';
  return '一种可能';
}

function nameOf(speaker: Speaker, names: Names): string {
  return speaker === 'me' ? names.me : names.partner;
}

interface SectionHeadingProps {
  index: string;
  kicker: string;
  title: string;
  lead: string;
  headingId: string;
}

function SectionHeading({ index, kicker, title, lead, headingId }: SectionHeadingProps) {
  return (
    <header className="report-section-head">
      <div>
        <div className="section-kicker"><span>{index}</span>{kicker}</div>
        <h2 id={headingId} className="report-section-title">{title}</h2>
      </div>
      <p className="report-section-lead">{lead}</p>
    </header>
  );
}

function WeatherGauge({ value }: { value: number }) {
  const normalized = Math.max(0, Math.min(100, value)) / 100;
  const angle = normalized * Math.PI;
  const cx = 130 - 90 * Math.cos(angle);
  const cy = 136 - 90 * Math.sin(angle);
  return (
    <div className="weather-gauge" role="img" aria-label={`对话紧绷指数 ${value}，满分 100`}>
      <svg viewBox="0 0 260 170" aria-hidden="true">
        <defs>
          <linearGradient id="weather-gauge-gradient" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#5C8C7B" />
            <stop offset="52%" stopColor="#E4B953" />
            <stop offset="100%" stopColor="#D65E48" />
          </linearGradient>
        </defs>
        <path
          d="M 40 136 A 90 90 0 0 1 220 136"
          fill="none"
          stroke="#EAE2D5"
          strokeWidth="14"
          strokeLinecap="round"
          pathLength="100"
        />
        <path
          d="M 40 136 A 90 90 0 0 1 220 136"
          fill="none"
          stroke="url(#weather-gauge-gradient)"
          strokeWidth="14"
          strokeLinecap="round"
          pathLength="100"
          strokeDasharray={`${Math.max(1.5, normalized * 100)} 100`}
        />
        <circle cx={cx} cy={cy} r="7.5" fill="#FFFDF8" stroke="#D65E48" strokeWidth="3.5" />
      </svg>
      <div className="gauge-center">
        <strong>{value}</strong>
        <span>紧绷指数</span>
      </div>
    </div>
  );
}

function EmotionCard({
  emotion,
  rank,
  names,
}: {
  emotion: EmotionResult;
  rank: number;
  names: Names;
}) {
  const meta = EMOTIONS[emotion.key];
  const top = emotion.evidence[0];
  const style: CSSVars = {
    '--ecolor': meta.color,
    '--ebg': meta.bg,
    '--eink': meta.ink,
  };
  const kind = emotion.warm ? '温暖底色' : emotion.subtle ? '容易被忽略' : '写在表面';
  const dominant: Speaker = emotion.speakerScores.me >= emotion.speakerScores.partner ? 'me' : 'partner';
  return (
    <article className={`emotion-card ${rank === 0 ? 'emotion-card--lead' : ''}`} style={style}>
      <div className="emotion-top">
        <span className="emotion-kind">{kind}</span>
        <span className="emotion-rank">0{rank + 1}</span>
      </div>
      <div className="emotion-title-row">
        <h3>{emotion.label}</h3>
        <span className="emotion-score" aria-label={`线索强度 ${emotion.score}`}>
          <strong>{emotion.score}</strong>
          <small>强度</small>
        </span>
      </div>
      <div className="emotion-meter" aria-hidden="true">
        <span style={{ width: `${emotion.score}%` }} />
      </div>
      <p className="emotion-reason">{emotion.topReason}</p>
      {top && (
        <blockquote className="emotion-quote">
          <span>{nameOf(top.speaker, names)}：</span>
          “{clipText(top.quote, 58)}”
        </blockquote>
      )}
      <div className="emotion-origin">
        <span><i className={`dot dot--${dominant}`} />更接近 {nameOf(dominant, names)} 的感受</span>
        <span className="emotion-raw-score" title="另一位说话人的线索强度">
          另一方 {emotion.speakerScores[dominant === 'me' ? 'partner' : 'me'] || '—'}
        </span>
      </div>
    </article>
  );
}

function SubtextCard({
  subtext,
  names,
}: {
  subtext: SubtextResult;
  names: Names;
}) {
  const meta = EMOTIONS[subtext.emotion];
  const style: CSSVars = {
    '--scolor': subtext.speaker === 'me' ? '#C95240' : '#3D695C',
    '--ssoft': subtext.speaker === 'me' ? '#FAE6DF' : '#E3EFE9',
    '--sink': subtext.speaker === 'me' ? '#82392D' : '#2C5246',
  };
  const order = Number(subtext.messageId.replace(/^m/, '')) || 0;
  const speakerName = nameOf(subtext.speaker, names);
  return (
    <article className={`subtext-card subtext-card--${subtext.speaker}`} style={style}>
      <header className="subtext-head">
        <div className="speaker-tag">
          <span className={`avatar avatar--${subtext.speaker}`}>{firstChar(speakerName, subtext.speaker === 'me' ? '我' : 'TA')}</span>
          <span>{speakerName}</span>
          <span className="speaker-sep">·</span>
          <span>第 {order} 句</span>
        </div>
        <span className={`subtle-badge ${subtext.generic ? 'subtle-badge--possibility' : ''}`}>
          <Eye size={13} />
          {subtext.generic ? '一种可能' : '容易被忽略'}
        </span>
      </header>

      <blockquote className="subtext-quote">“{subtext.quote}”</blockquote>

      <div className="subtext-translation">
        <div className="translation-block translation-block--surface">
          <span className="translation-label">字面上</span>
          <p>{subtext.surface}</p>
        </div>
        <div className="translation-arrow" aria-hidden="true">
          <ArrowDown size={17} />
        </div>
        <div className="translation-block translation-block--heart">
          <span className="translation-label">心里可能在想</span>
          <p>{subtext.heart}</p>
        </div>
      </div>

      <div className="subtext-need">
        <span className="subtext-need-icon"><Heart size={15} fill="currentColor" strokeWidth={1.5} /></span>
        <div>
          <span>真正需要的</span>
          <strong>{subtext.need}</strong>
        </div>
      </div>

      <details className="subtext-why">
        <summary>
          <span>为什么这样读</span>
          <span className="subtext-why-right">
            <span className={`confidence confidence--${confidenceLabel(subtext.confidence)}`}>
              {confidenceLabel(subtext.confidence)}
            </span>
            <ChevronDown size={16} className="details-chevron" />
          </span>
        </summary>
        <div className="subtext-why-body">
          <p>{subtext.why}</p>
          <span className="cue-chip">读到线索：「{subtext.cue}」</span>
          <span className="emotion-mini" style={{ color: meta.ink, background: meta.bg }}>
            {meta.label}
          </span>
        </div>
      </details>
    </article>
  );
}

function PerspectiveCard({
  perspective,
  names,
}: {
  perspective: PerspectiveResult;
  names: Names;
}) {
  const speakerName = nameOf(perspective.speaker, names);
  return (
    <article className={`perspective-card perspective-card--${perspective.speaker}`}>
      <header className="perspective-head">
        <div className="speaker-tag">
          <span className={`avatar avatar--${perspective.speaker}`}>
            {firstChar(speakerName, perspective.speaker === 'me' ? '我' : 'TA')}
          </span>
          <div>
            <strong>{speakerName}</strong>
            <span>在这段对话里的位置</span>
          </div>
        </div>
        <span className="share-pill">表达 {perspective.share}%</span>
      </header>
      <h3 className="perspective-headline">{perspective.headline}</h3>
      <p className="perspective-summary">{perspective.summary}</p>
      <div className="perspective-needs">
        <span className="micro-label">可能最需要的是</span>
        <div className="need-chips">
          {perspective.needs.map((need) => <span key={need}>{need}</span>)}
        </div>
      </div>
      <div className="perspective-reminder">
        <Lightbulb size={17} />
        <p>{perspective.reminder}</p>
      </div>
    </article>
  );
}

function FrictionCard({
  friction,
  rank,
  names,
  messageMap,
}: {
  friction: FrictionResult;
  rank: number;
  names: Names;
  messageMap: Map<string, RawMessage & { index: number }>;
}) {
  const Icon = FRICTION_ICONS[friction.id] ?? RefreshCw;
  const evidence = friction.evidenceIds
    .map((id) => ({ id, message: messageMap.get(id) }))
    .filter((item): item is { id: string; message: RawMessage & { index: number } } => !!item.message)
    .slice(0, 3);

  return (
    <article className={`friction-card friction-card--${friction.severity}`}>
      <div className="friction-top">
        <span className="friction-rank">卡点 0{rank + 1}</span>
        <span className={`severity-badge severity-badge--${friction.severity}`}>
          <span className="severity-dot" />
          {friction.severityLabel}
        </span>
      </div>
      <div className="friction-title-row">
        <span className="friction-icon"><Icon size={22} strokeWidth={1.7} /></span>
        <div>
          <h3>{friction.title}</h3>
          <p className="friction-tagline">{friction.tagline}</p>
        </div>
      </div>
      <p className="friction-description">{friction.description}</p>
      <div className="friction-feelings">
        <span className="micro-label">两个人可能都在经历</span>
        <p>{friction.feelings}</p>
      </div>
      {evidence.length > 0 && (
        <div className="friction-evidence" aria-label="对话里的证据">
          {evidence.map(({ id, message }) => (
            <div key={id} className={`evidence-line evidence-line--${message.speaker}`}>
              <i className={`dot dot--${message.speaker}`} />
              <span className="evidence-name">{nameOf(message.speaker, names)}</span>
              <span className="evidence-text">“{clipText(message.text, 72)}”</span>
            </div>
          ))}
        </div>
      )}
      <div className="friction-try">
        <span className="friction-try-label"><MessageCircle size={15} />可以试着这样停一下</span>
        <p>{friction.tryThis}</p>
      </div>
    </article>
  );
}

function RewriteCard({
  rewrite,
  names,
  copied,
  onCopy,
  onCopyHint,
}: {
  rewrite: RewriteResult;
  names: Names;
  copied: boolean;
  onCopy: () => void;
  onCopyHint: () => void;
}) {
  const speakerName = nameOf(rewrite.speaker, names);
  const style: CSSVars = {
    '--rcolor': rewrite.speaker === 'me' ? '#C95240' : '#3D695C',
    '--rsoft': rewrite.speaker === 'me' ? '#FBEAE4' : '#E7F1EC',
    '--rink': rewrite.speaker === 'me' ? '#7C3529' : '#2C5246',
  };
  return (
    <article className={`rewrite-card rewrite-card--${rewrite.speaker}`} style={style}>
      <header className="rewrite-head">
        <span className="rewrite-speaker">
          <span className={`avatar avatar--${rewrite.speaker}`}>{firstChar(speakerName, rewrite.speaker === 'me' ? '我' : 'TA')}</span>
          <span>{speakerName}</span>
        </span>
        <span className="rewrite-context">{rewrite.context}</span>
      </header>
      {rewrite.original && (
        <div className="rewrite-original">
          <span className="micro-label">原话</span>
          <p>“{rewrite.original}”</p>
        </div>
      )}
      <div className="rewrite-better">
        <div className="rewrite-better-head">
          <span><Quote size={15} />可以这样说</span>
          <button
            type="button"
            className={`copy-button ${copied ? 'is-copied' : ''}`}
            onClick={onCopy}
            onMouseEnter={onCopyHint}
            aria-label={copied ? '已复制这句建议' : '复制这句建议'}
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? '已复制' : '复制这句'}
          </button>
        </div>
        <p>{rewrite.better}</p>
      </div>
      <p className="rewrite-why"><Lightbulb size={15} /><span>{rewrite.why}</span></p>
    </article>
  );
}

export function ReportPage({
  report,
  names,
  createdAt,
  messages,
  readOnly = false,
  onEdit,
  onStartNew,
  onShare,
  onDownload,
  onClear,
  notify,
}: ReportPageProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const messageMap = useMemo(() => {
    return new Map(messages.map((message, index) => [`m${index + 1}`, { ...message, index: index + 1 }]));
  }, [messages]);
  const topEmotions = report.emotions.slice(0, 6);
  const dateLabel = formatDate(createdAt);
  const weatherMeta = WEATHER_ICONS[report.weather.band];
  const WeatherIcon = weatherMeta;
  const mainFriction = report.frictions[0];
  const hiddenEmotion = report.stats.hiddenEmotion
    ? EMOTIONS[report.stats.hiddenEmotion]
    : undefined;

  const handleCopyRewrite = async (rewrite: RewriteResult) => {
    const ok = await copyText(rewrite.better);
    if (ok) {
      setCopiedId(rewrite.id);
      notify('已复制这句建议');
      window.setTimeout(() => setCopiedId((current) => (current === rewrite.id ? null : current)), 1800);
    } else {
      notify('复制没有成功，可以手动选中文字');
    }
  };

  return (
    <main className={`report-page ${readOnly ? 'report-page--shared' : ''}`}>
      {readOnly && (
        <div className="shared-banner">
          <div className="shell shared-banner-inner">
            <div className="shared-banner-copy">
              <span className="shared-badge"><Share2 size={14} />朋友分享的解读</span>
              <span>这是一份只读的对话解读，内容只保存在当前链接里。</span>
            </div>
            <button type="button" className="btn btn-small btn-primary" onClick={onStartNew}>
              解读我的对话
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )}

      <div className="shell report-toolbar">
        <div className="report-id">
          <span className="step-mini">对话解读</span>
          <span className="report-id-text">{names.me} × {names.partner}</span>
          <span className="report-id-sep">·</span>
          <span className="report-id-date">{dateLabel}</span>
        </div>
        <div className="report-toolbar-actions">
          {readOnly ? (
            <>
              <button type="button" className="btn btn-ghost btn-small" onClick={() => void onDownload()}>
                <Download size={15} />下载卡片
              </button>
              <button type="button" className="btn btn-primary btn-small" onClick={onStartNew}>
                用我的对话试试<ArrowRight size={15} />
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-ghost btn-small" onClick={onEdit}>
                <PenLine size={15} />重新解读
              </button>
              <button type="button" className="btn btn-ghost btn-small" onClick={() => void onDownload()}>
                <Download size={15} />下载卡片
              </button>
              <button type="button" className="btn btn-primary btn-small" onClick={onShare}>
                <Share2 size={15} />分享解读
              </button>
            </>
          )}
        </div>
      </div>

      <div className="shell report-content">
        <section className="report-hero">
          <div className="report-hero-copy">
            <div className="report-meta-row">
              <span className={`weather-pill weather-pill--${report.weather.band}`}>
                <WeatherIcon size={15} />
                {report.weather.label}
              </span>
              <span className="meta-sep" />
              <span>{report.stats.messageCount} 条消息</span>
              <span className="meta-sep">·</span>
              <span>由语言线索生成</span>
            </div>
            <h1 className="report-headline">{report.headline}</h1>
            <p className="report-summary">{report.summary}</p>
            <div className="report-insight-pills">
              {hiddenEmotion && (
                <span className="insight-pill insight-pill--hidden">
                  <Eye size={14} />容易被忽略：{hiddenEmotion.label}
                </span>
              )}
              {mainFriction && (
                <span className="insight-pill">
                  <MessageCircle size={14} />主要卡点：{mainFriction.title}
                </span>
              )}
            </div>

            <div className="balance-block">
              <div className="balance-head">
                <span className="micro-label">对话参与度 <small>按表达字数估算</small></span>
                <span className="balance-note">{report.balance.note}</span>
              </div>
              <div
                className="balance-bar"
                role="img"
                aria-label={`${names.me} 表达占比 ${report.balance.meShare}%，${names.partner} 占比 ${100 - report.balance.meShare}%`}
                style={{ '--me-share': `${report.balance.meShare}%` } as CSSVars}
              >
                <span className="balance-me" />
                <span className="balance-partner" />
              </div>
              <div className="balance-legend">
                <span><i className="dot dot--me" />{names.me} <strong>{report.balance.meShare}%</strong> · {report.balance.meCount} 条</span>
                <span><i className="dot dot--partner" />{names.partner} <strong>{100 - report.balance.meShare}%</strong> · {report.balance.partnerCount} 条</span>
              </div>
            </div>
          </div>

          <aside className="weather-card" aria-label="对话气象">
            <div className="weather-card-head">
              <span>对话气象</span>
              <span>WEATHER · 仅作参考</span>
            </div>
            <WeatherGauge value={report.weather.tension} />
            <div className="weather-card-label">
              <strong>{report.weather.label}</strong>
              <span>{report.weather.line}</span>
            </div>
            <div className="weather-scale" aria-hidden="true">
              <span>舒展</span>
              <span>有点闷</span>
              <span>紧绷</span>
            </div>
            <p className="weather-foot"><Info size={13} />仅根据文字线索的粗略估计，不是心理测评。</p>
          </aside>
        </section>

        {report.safety.length > 0 && (
          <section className="safety-section" aria-label="安全提醒">
            {report.safety.map((item) => {
              const evidence = item.evidenceIds
                .map((id) => messageMap.get(id))
                .filter((message): message is RawMessage & { index: number } => !!message);
              return (
                <article key={item.flag} className={`safety-card safety-card--${item.level}`}>
                  <span className="safety-icon"><TriangleAlert size={23} /></span>
                  <div className="safety-body">
                    <span className="safety-kicker">{item.level === 'urgent' ? '请先停下来' : '需要留意'}</span>
                    <h2>{item.title}</h2>
                    <p>{item.message}</p>
                    {evidence.length > 0 && (
                      <div className="safety-evidence">
                        {evidence.map((message) => (
                          <span key={`${item.flag}-${message.index}`}>
                            {nameOf(message.speaker, names)}：“{clipText(message.text, 56)}”
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </section>
        )}

        <section className="report-section" aria-labelledby="emotions-heading">
          <SectionHeading
            index="01"
            kicker="情绪光谱"
            title="那些容易被忽略的感受"
            lead="百分比代表文字线索的强度，不是心理测评结果。越靠前的感受，越是这段对话里反复出现的底色；标着「容易被忽略」的，常常藏在退让、反话或短句里。"
            headingId="emotions-heading"
          />
          <div className="emotion-grid">
            {topEmotions.map((emotion, index) => (
              <EmotionCard key={emotion.key} emotion={emotion} rank={index} names={names} />
            ))}
          </div>
        </section>

        <section className="report-section" aria-labelledby="subtexts-heading">
          <SectionHeading
            index="02"
            kicker="字面之外"
            title="那些没说出口的潜台词"
            lead="同一句话，常常同时说着两件事：一件在字面上，一件在感受里。下面不是「读心术」，只是根据语气和语境，给出一些值得向对方确认的可能。"
            headingId="subtexts-heading"
          />
          {report.subtexts.length > 0 ? (
            <div className="subtext-grid">
              {report.subtexts.map((subtext) => (
                <SubtextCard key={subtext.id} subtext={subtext} names={names} />
              ))}
            </div>
          ) : (
            <div className="clear-communication-card">
              <span className="clear-communication-icon"><HeartHandshake size={26} /></span>
              <div>
                <h3>没有发现需要被特别「翻译」的潜台词</h3>
                <p>
                  这段话里，感受被说得相对直接。没有把需要藏进反话或试探里，本身就很难得；
                  你们只需要继续把这份清楚保持下去。
                </p>
              </div>
            </div>
          )}
          {report.strengths.length > 0 && (
            <div className="strengths-row">
              <div className="strengths-label"><Sparkles size={16} />这段对话里的亮光</div>
              <div className="strengths-list">
                {report.strengths.slice(0, 3).map((strength) => (
                  <div key={strength.title} className="strength-item">
                    <span className="strength-check"><Check size={14} /></span>
                    <div>
                      <strong>{strength.title}</strong>
                      <span>{strength.detail}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="report-section" aria-labelledby="perspectives-heading">
          <SectionHeading
            index="03"
            kicker="各自站在哪里"
            title="其实，你们都在要同一件事"
            lead="下面不是给谁下结论，而是试着把两个人的感受各放回原位。你可以不同意，只把它当成一次核对：对方是不是也在用他的方式，说着「我希望你在意」。"
            headingId="perspectives-heading"
          />
          <div className="perspective-grid">
            {report.perspectives.map((perspective) => (
              <PerspectiveCard key={perspective.speaker} perspective={perspective} names={names} />
            ))}
          </div>
        </section>

        <section className="report-section" aria-labelledby="frictions-heading">
          <SectionHeading
            index="04"
            kicker="沟通卡点"
            title="你们卡在哪里"
            lead="卡点不是谁的性格有问题，而是两个人一起掉进的互动模式。先看见它，才有可能从里面走出来。"
            headingId="frictions-heading"
          />
          {report.frictions.length > 0 ? (
            <div className="friction-grid">
              {report.frictions.map((friction, index) => (
                <FrictionCard
                  key={friction.id}
                  friction={friction}
                  rank={index}
                  names={names}
                  messageMap={messageMap}
                />
              ))}
            </div>
          ) : (
            <div className="no-friction-card">
              <span className="no-friction-icon"><Check size={24} /></span>
              <div>
                <h3>没有发现明显的沟通卡点</h3>
                <p>
                  这段对话里，没有看到明显的攻击、指责或回避循环。双方都保留了听见彼此的空间。
                  这不代表关系完美，只是这一次，你们处理得不错。
                </p>
              </div>
            </div>
          )}
        </section>

        <section className="report-section" aria-labelledby="rewrites-heading">
          <SectionHeading
            index="05"
            kicker="换一种说法"
            title="如果重来一次，可以怎么说"
            lead="换一种说法，不是认输，也不是委屈自己，而是把真正的需要说清楚，让对方有机会接住。挑一句最像你会说的，带回去就好。"
            headingId="rewrites-heading"
          />
          <div className="rewrite-grid">
            {report.rewrites.map((rewrite) => (
              <RewriteCard
                key={rewrite.id}
                rewrite={rewrite}
                names={names}
                copied={copiedId === rewrite.id}
                onCopy={() => void handleCopyRewrite(rewrite)}
                onCopyHint={() => undefined}
              />
            ))}
          </div>
        </section>

        <section className="agreements-panel" aria-labelledby="agreements-heading">
          <div className="agreements-copy">
            <div className="section-kicker section-kicker--light"><span>06</span>下一次，轻一点</div>
            <h2 id="agreements-heading">把改变，<br />变成一件小事。</h2>
            <p>不需要一下子做到全部。挑一条你们都感到舒服的，先试一周。</p>
            <span className="agreements-note"><ShieldCheck size={15} />约定是给关系用的，不是用来考核谁。</span>
          </div>
          <ol className="agreement-list">
            {report.agreements.map((agreement, index) => (
              <li key={agreement.title} className="agreement-item">
                <span className="agreement-num">0{index + 1}</span>
                <div>
                  <h3>{agreement.title}</h3>
                  <p>{agreement.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section className="shell report-end">
        <div className="report-end-copy">
          <div className="section-kicker"><span>07</span>读完之后</div>
          <h2>{readOnly ? '也想听听，你们的故事。' : '如果 TA 也愿意，\n把这份解读发给 TA。'}</h2>
          <p>
            {readOnly
              ? '心译不替你们判断对错，只想把那些容易被忽略的感受，轻轻翻译给彼此听。'
              : '分享链接会把称呼和对话编码在链接 # 之后，不会上传到服务器。只发给信任的人；如果在意隐私，分享时可以选用匿名昵称。'}
          </p>
        </div>
        <div className="report-end-actions">
          {readOnly ? (
            <button type="button" className="btn btn-primary btn-large" onClick={onStartNew}>
              解读我的对话<ArrowRight size={18} />
            </button>
          ) : (
            <>
              <button type="button" className="btn btn-primary btn-large" onClick={onShare}>
                <Share2 size={17} />生成分享链接
              </button>
              <button type="button" className="btn btn-ghost btn-large" onClick={onEdit}>
                <PenLine size={16} />回到原文再改改
              </button>
            </>
          )}
        </div>
      </section>

      <div className="shell report-bottom-note">
        <p><Info size={15} />心译只提供基于语言线索的可能解释，不是心理诊断，也不替你决定关系。</p>
        {!readOnly && onClear && (
          <button type="button" className="danger-link" onClick={onClear}>
            <Trash2 size={14} />清除本次记录
          </button>
        )}
      </div>
    </main>
  );
}
