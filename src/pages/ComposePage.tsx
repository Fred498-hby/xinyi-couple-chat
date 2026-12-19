import { useMemo } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CircleAlert,
  Feather,
  Info,
  LockKeyhole,
  MessageCircle,
  RotateCcw,
} from 'lucide-react';
import { SAMPLES, type SampleConversation } from '../data/samples';
import { MAX_CHARS, normalizeRawMessages, parseConversation } from '../lib/parser';
import type { ConversationPayload, Names, Speaker } from '../lib/types';
import type { Draft } from '../lib/storage';
import { EMPTY_DRAFT } from '../lib/storage';

interface ComposePageProps {
  draft: Draft;
  onDraftChange: (next: Draft) => void;
  onAnalyze: (payload: ConversationPayload) => void;
  onHome: () => void;
}

function firstChar(name: string, fallback: string): string {
  return Array.from(name.trim())[0] ?? fallback;
}

function previewName(speaker: Speaker, names: Names): string {
  return speaker === 'me' ? names.me : names.partner;
}

export function ComposePage({ draft, onDraftChange, onAnalyze, onHome }: ComposePageProps) {
  const names: Names = {
    me: draft.meName.trim() || '我',
    partner: draft.partnerName.trim() || 'TA',
  };
  const nameError =
    draft.meName.trim() &&
    draft.partnerName.trim() &&
    draft.meName.trim().toLowerCase() === draft.partnerName.trim().toLowerCase()
      ? '两个称呼一样了，分不清是谁说的话。换一个更好区分的吧。'
      : '';
  const parsed = useMemo(
    () => parseConversation(draft.raw, names),
    [draft.raw, draft.meName, draft.partnerName],
  );
  const hasText = draft.raw.trim().length > 0;
  const canAnalyze = parsed.ok && !nameError;
  const previewMessages = parsed.messages.slice(0, 60);
  const speakerCount = new Set(parsed.messages.map((message) => message.speaker)).size;
  const activeSample = SAMPLES.find((sample) => sample.id === draft.sampleId);

  const selectSample = (sample: SampleConversation) => {
    onDraftChange({
      raw: sample.raw,
      meName: sample.names.me,
      partnerName: sample.names.partner,
      sampleId: sample.id,
    });
  };

  const updateName = (field: 'meName' | 'partnerName', value: string) => {
    onDraftChange({ ...draft, [field]: value, sampleId: null });
  };

  const updateRaw = (value: string) => {
    onDraftChange({ ...draft, raw: value, sampleId: null });
  };

  const handleAnalyze = () => {
    if (!canAnalyze) return;
    const payload: ConversationPayload = {
      v: 1,
      names,
      messages: normalizeRawMessages(parsed.messages),
      createdAt: new Date().toISOString(),
      raw: draft.raw,
    };
    onAnalyze(payload);
  };

  return (
    <main className="compose-page">
      <div className="shell compose-shell">
        <div className="compose-heading">
          <button type="button" className="back-link" onClick={onHome}>
            <ArrowLeft size={16} />
            返回首页
          </button>
          <div className="compose-heading-grid">
            <div>
              <div className="eyebrow"><span className="eyebrow-dot" />开始解读 · 01 / 01</div>
              <h1 className="compose-title">
                把你们的对话，
                <br />
                放在这里。
              </h1>
            </div>
            <p className="compose-lede">
              不用整理得很完美。保留原本的语气和标点，往往比「说得漂亮」更能读懂那些没说出口的部分。
              如果不知道写什么，可以先从下面选一个真实场景。
            </p>
          </div>
        </div>

        <div className="sample-strip" aria-label="示例对话">
          <div className="sample-strip-title">
            <span className="sample-dot" />
            <span>没有素材？选一个场景开场</span>
          </div>
          <div className="sample-buttons">
            {SAMPLES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                className={`sample-tab sample-tab--${sample.tone} ${
                  draft.sampleId === sample.id ? 'is-active' : ''
                }`}
                onClick={() => selectSample(sample)}
                aria-pressed={draft.sampleId === sample.id}
                title={sample.caption}
              >
                <span className="sample-tab-title">{sample.title}</span>
                <span className="sample-tab-dot" />
              </button>
            ))}
          </div>
          {activeSample && <span className="sample-caption">{activeSample.caption}</span>}
        </div>

        <div className="compose-grid">
          <section className="compose-card" aria-labelledby="compose-card-title">
            <div className="card-head">
              <div className="card-head-title">
                <span className="step-mini">01</span>
                <h2 id="compose-card-title">聊天原文</h2>
              </div>
              <button
                type="button"
                className="clear-button"
                onClick={() => onDraftChange({ ...EMPTY_DRAFT })}
                disabled={!draft.raw && !draft.meName && !draft.partnerName}
              >
                <RotateCcw size={14} />
                清空
              </button>
            </div>

            <div className="name-grid">
              <label className="name-field">
                <span className="name-label"><i className="dot dot--me" />我是</span>
                <input
                  type="text"
                  value={draft.meName}
                  onChange={(event) => updateName('meName', event.target.value)}
                  placeholder="我"
                  maxLength={8}
                  autoComplete="off"
                  spellCheck={false}
                />
              </label>
              <label className="name-field">
                <span className="name-label"><i className="dot dot--partner" />TA 是</span>
                <input
                  type="text"
                  value={draft.partnerName}
                  onChange={(event) => updateName('partnerName', event.target.value)}
                  placeholder="TA"
                  maxLength={8}
                  autoComplete="off"
                  spellCheck={false}
                />
              </label>
            </div>
            {nameError && <p className="field-error" role="alert">{nameError}</p>}

            <div className="editor-wrap">
              <div className="editor-label-row">
                <label htmlFor="chat-input">对话内容</label>
                <span className="editor-state">
                  {parsed.ok
                    ? `已识别 ${parsed.messages.length} 条 · ${speakerCount} 位说话人`
                    : hasText
                      ? '再检查一下格式'
                      : '等待粘贴对话'}
                </span>
              </div>
              <textarea
                id="chat-input"
                className={`chat-textarea ${parsed.errors.length && hasText ? 'has-error' : ''}`}
                value={draft.raw}
                onChange={(event) => updateRaw(event.target.value)}
                maxLength={MAX_CHARS}
                spellCheck={false}
                placeholder={'小满：你今天还回来吃饭吗？\n阿屿：刚开完会，可能得晚点，你先吃吧\n小满：我没事，你忙吧。'}
                aria-describedby="chat-format-tip"
              />
              <div className="editor-meta">
                <span>
                  {hasText
                    ? parsed.messages.length
                      ? `按原文顺序识别到 ${parsed.messages.length} 条消息`
                      : '还没有识别到消息'
                    : '每一行是一句话，以说话人开头'}
                </span>
                <span className="char-count">{draft.raw.length} / {MAX_CHARS}</span>
              </div>
            </div>

            {hasText && parsed.errors.length > 0 && (
              <div className="form-errors" role="alert">
                <CircleAlert size={18} />
                <div>
                  {parsed.errors.slice(0, 3).map((error, index) => (
                    <p key={`${error.line ?? 'e'}-${index}`}>{error.message}</p>
                  ))}
                </div>
              </div>
            )}
            {parsed.warnings.map((warning) => (
              <p key={warning} className="form-warning">
                <Info size={15} />
                {warning}
              </p>
            ))}

            <p id="chat-format-tip" className="format-tip">
              <Info size={15} />
              <span>
                每行一句，以「我：」「TA：」或你们的昵称开头。也支持「昵称 + 时间」的聊天记录格式；
                「A：」视作我，「B：」视作 TA。
              </span>
            </p>

            <button
              type="button"
              className="btn btn-primary btn-large analyze-button"
              onClick={handleAnalyze}
              disabled={!canAnalyze}
            >
              开始解读
              <ArrowRight size={19} />
            </button>
            <p className="analyze-hint">
              {!hasText
                ? '先粘贴对话，或从上方选一个示例开始。'
                : nameError
                  ? nameError
                  : parsed.ok
                    ? '准备好了。解读只会在当前浏览器里进行。'
                    : '修正上面的提示后，就可以开始解读了。'}
            </p>
          </section>

          <aside className="compose-side" aria-label="对话预览与隐私说明">
            <section className="preview-card">
              <div className="preview-head">
                <div>
                  <span className="step-mini">实时预览</span>
                  <h2>你们说的话</h2>
                </div>
                <span className="count-pill">{parsed.messages.length} 条</span>
              </div>

              {parsed.messages.length > 0 ? (
                <>
                  <div className="preview-thread" aria-live="polite">
                    {previewMessages.map((message) => {
                      const speakerName = previewName(message.speaker, names);
                      return (
                        <div
                          key={message.id}
                          className={`thread-row thread-row--${message.speaker}`}
                        >
                          {message.speaker === 'partner' && (
                            <span className="thread-avatar thread-avatar--partner">
                              {firstChar(speakerName, 'TA')}
                            </span>
                          )}
                          <div className="thread-bubble-wrap">
                            <span className="thread-name">{speakerName} · {message.index}</span>
                            <div className="thread-bubble">{message.text}</div>
                          </div>
                          {message.speaker === 'me' && (
                            <span className="thread-avatar thread-avatar--me">
                              {firstChar(speakerName, '我')}
                            </span>
                          )}
                        </div>
                      );
                    })}
                    {parsed.messages.length > previewMessages.length && (
                      <p className="thread-more">还有 {parsed.messages.length - previewMessages.length} 条消息已识别，解读时会一起纳入。</p>
                    )}
                  </div>
                  <div className="thread-legend">
                    <span><i className="dot dot--me" />{names.me}</span>
                    <span><i className="dot dot--partner" />{names.partner}</span>
                    <span className="thread-note">按原文顺序显示</span>
                  </div>
                </>
              ) : (
                <div className="preview-empty">
                  <div className="preview-empty-art" aria-hidden="true">
                    <span className="empty-bubble empty-bubble--one" />
                    <span className="empty-bubble empty-bubble--two" />
                    <span className="empty-icon"><MessageCircle size={28} strokeWidth={1.5} /></span>
                  </div>
                  <h3>对话会在这里出现</h3>
                  <p>在左边粘贴你们的聊天，或者点一个示例，看看心译会怎样读它。</p>
                </div>
              )}
            </section>

            <section className="privacy-card">
              <span className="privacy-card-icon"><LockKeyhole size={19} /></span>
              <div>
                <h3>这段话，只留在这里</h3>
                <p>没有账号，没有云端存储。草稿只保存在当前浏览器标签页，关掉标签页就会清空。</p>
              </div>
            </section>

            <section className="prompt-card">
              <h3><Feather size={17} />怎样的材料更容易被读懂？</h3>
              <ul>
                <li>保留原话、语气词和标点，不用刻意修饰。</li>
                <li>最好有来有往，双方各有一两句。</li>
                <li>一次只放一件正在发生的事，别把几个月前的争吵全搬进来。</li>
              </ul>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}

