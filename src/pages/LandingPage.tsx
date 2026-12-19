import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ClipboardPaste,
  Eye,
  Heart,
  HeartHandshake,
  Leaf,
  LockKeyhole,
  MessagesSquare,
  Quote,
  ScanText,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
} from 'lucide-react';
import { LANDING_MOMENTS } from '../data/samples';
import { EMOTIONS } from '../lib/emotions';
import { BLOCKER_COPY } from '../lib/lexicon';

interface LandingPageProps {
  onStart: () => void;
  onDemo: () => void;
  onScroll: (id: string) => void;
}

function HeroScene() {
  return (
    <div
      className="hero-scene"
      role="img"
      aria-label="示例解读：阿屿说“我没事，你忙吧”，字面上是体谅，心里可能藏着失落，需要的是被主动惦记。"
    >
      <div className="scene-blob scene-blob--coral" />
      <div className="scene-blob scene-blob--sage" />
      <div className="scene-ring scene-ring--one" />
      <div className="scene-ring scene-ring--two" />
      <Sparkles className="scene-spark scene-spark--one" size={26} strokeWidth={1.4} />
      <Sparkles className="scene-spark scene-spark--two" size={19} strokeWidth={1.4} />

      <div className="scene-seal">
        <Leaf size={17} strokeWidth={1.8} />
        <span>
          本地解读
          <br />
          对话不上传
        </span>
      </div>

      <div className="scene-bubble scene-bubble--incoming">
        <div className="scene-bubble-meta">
          <span className="scene-avatar">屿</span>
          <span>阿屿 · 21:08</span>
        </div>
        <p>我没事，你忙吧。</p>
      </div>

      <div className="scene-card">
        <div className="scene-card-top">
          <span className="scene-wave" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          <span>心译 · 潜台词</span>
        </div>
        <div className="scene-surface">
          <span>字面上</span>
          <p>体谅你的忙碌</p>
        </div>
        <div className="scene-heart-label">
          <span>心里可能在想</span>
          <Heart size={13} fill="currentColor" strokeWidth={1.5} />
        </div>
        <p className="scene-heart">
          我有点失落，
          <br />
          只是不想显得不懂事。
        </p>
        <div className="scene-chips">
          <span className="chip chip--coral">委屈</span>
          <span className="chip chip--sage">失落</span>
          <span className="chip chip--ink">被忽视感</span>
        </div>
        <div className="scene-need">
          <span className="scene-need-icon">
            <Heart size={13} fill="currentColor" strokeWidth={1.5} />
          </span>
          <span>
            真正需要的是：<strong>被主动惦记</strong>
          </span>
        </div>
      </div>

      <div className="scene-bubble scene-bubble--reply">
        <div className="scene-bubble-meta">
          <span className="scene-avatar scene-avatar--me">满</span>
          <span>小满 · 21:12</span>
        </div>
        <p>你想多了，别那么敏感。</p>
        <span className="scene-warning">
          <TriangleAlert size={12} />
          可能是否定感受
        </span>
      </div>

      <div className="scene-note">
        <span className="scene-note-kicker">另一句，也容易被误读</span>
        <p>“行吧，你开心就好。”</p>
        <div className="scene-note-foot">
          <ArrowRight size={14} />
          <span>退让，不等于同意</span>
        </div>
      </div>
    </div>
  );
}

const HOW_STEPS = [
  {
    index: '01',
    icon: ClipboardPaste,
    tone: 'coral',
    title: '放下一段对话',
    body: '不用整理得很完美。把聊天原话按「我：」「TA：」贴进来，或直接贴上带昵称和时间的聊天记录。',
    small: '保留语气词和标点，往往更有帮助。',
  },
  {
    index: '02',
    icon: ScanText,
    tone: 'lavender',
    title: '看见字面之外',
    body: '心译会标出主要情绪、容易被忽略的细微感受，以及你们可能一起掉进的沟通卡点。',
    small: '只给可能的解释，不替你鉴定谁对谁错。',
  },
  {
    index: '03',
    icon: MessagesSquare,
    tone: 'sage',
    title: '换一种说法',
    body: '拿到贴合语境的回应建议，以及下一次可以试试的小约定。不是认输，是让需要更容易被接住。',
    small: '可以复制带走，也可以只当作一个参考。',
  },
];

const VALUE_ITEMS = [
  {
    icon: HeartHandshake,
    title: '不贴标签，只描述线索',
    body: '我们只说「这句话里可能有……」，不诊断人格、不判定谁有问题，更不替你们决定这段关系。',
  },
  {
    icon: Eye,
    title: '不教你怎么赢，只帮你被听懂',
    body: '争对错很容易，看见彼此很难。心译把注意力从「谁错了」挪回「我们都在要什么」。',
  },
  {
    icon: ShieldCheck,
    title: '不把你的话带走',
    body: '没有账号，没有云端数据库，没有埋点。分析只在当前浏览器里完成；只有你主动生成的分享链接才带着内容。',
  },
];

export function LandingPage({ onStart, onDemo, onScroll }: LandingPageProps) {
  const emotionCount = Object.keys(EMOTIONS).length;
  const blockerCount = Object.keys(BLOCKER_COPY).length;

  return (
    <main className="landing-page">
      <section className="hero">
        <div className="hero-glow hero-glow--one" />
        <div className="hero-glow hero-glow--two" />
        <div className="shell hero-grid">
          <div className="hero-copy">
            <div className="eyebrow fade-up">
              <span className="eyebrow-dot" />
              给认真相爱的两个人 · 本地私密分析
            </div>
            <h1 className="hero-title fade-up delay-1">
              把<span className="marker">没说出口的</span>，
              <br />
              轻轻翻译给 <span className="latin-accent">TA</span> 听。
            </h1>
            <p className="hero-lede fade-up delay-2">
              心译会从一段聊天里，找出那些容易被忽略的委屈、试探与在乎，
              也提醒你们正在卡住的地方。不评判谁对谁错，只帮你们更靠近一点。
            </p>
            <div className="hero-actions fade-up delay-3">
              <button type="button" className="btn btn-primary btn-large" onClick={onStart}>
                开始解读对话
                <ArrowRight size={19} />
              </button>
              <button type="button" className="btn btn-ghost btn-large" onClick={onDemo}>
                先看一份示例解读
                <ArrowUpRight size={18} />
              </button>
            </div>
            <div className="hero-trust fade-up delay-4">
              <span><Check size={15} /> 免费使用，不限次数</span>
              <span><Check size={15} /> 无需登录</span>
              <span><Check size={15} /> 对话不上传服务器</span>
            </div>
          </div>
          <div className="hero-visual fade-up delay-2">
            <HeroScene />
          </div>
        </div>

        <div className="shell hero-stats fade-up delay-4">
          <div className="hero-stat">
            <strong>{emotionCount}<span>种</span></strong>
            <p>情绪线索，包括那些藏在退让里的</p>
          </div>
          <div className="hero-stat">
            <strong>{blockerCount}<span>类</span></strong>
            <p>常见沟通卡点，提醒你们在哪里打转</p>
          </div>
          <div className="hero-stat">
            <strong>0<span>条</span></strong>
            <p>对话被上传。除非你主动分享，否则只留在本机</p>
          </div>
        </div>
      </section>

      <section id="moments" className="section moments-section">
        <div className="shell">
          <div className="section-heading section-heading--center">
            <div className="section-kicker"><span>01</span>那些容易被错过的话</div>
            <h2 className="section-title">
              字面是一层，
              <br />
              情绪是另一层。
            </h2>
            <p className="section-lead">
              心译做的，不是拆穿，而是把第二层轻轻放到桌面上。
              很多伤人的话，原本只是想保护自己；很多「没事」，其实很希望被多问一句。
            </p>
          </div>
          <div className="moments-grid">
            {LANDING_MOMENTS.map((moment, index) => (
              <article key={moment.quote} className={`moment-card moment-card--${moment.tone}`}>
                <div className="moment-top">
                  <Quote size={22} strokeWidth={1.5} />
                  <span>0{index + 1}</span>
                </div>
                <p className="moment-quote">{moment.quote}</p>
                <div className="moment-bridge">
                  <span>字面上</span>
                  <span className="moment-line" />
                  <ArrowRight size={16} />
                </div>
                <p className="moment-translation">{moment.translation}</p>
                <div className="moment-labels">
                  {moment.labels.map((label) => <span key={label}>{label}</span>)}
                </div>
              </article>
            ))}
          </div>
          <div className="moments-footnote">
            <Sparkles size={16} />
            <span>这不是读心术。每一份解读都基于你在对话里给出的线索，只提供值得确认的可能。</span>
          </div>
        </div>
      </section>

      <section id="how" className="how-section">
        <div className="shell how-shell">
          <div className="how-head">
            <div>
              <div className="section-kicker"><span>02</span>三次呼吸的时间</div>
              <h2 className="section-title">把话听完整，<br />其实只要三步。</h2>
            </div>
            <p className="section-lead">
              不需要学习心理学名词，也不需要把聊天整理成「标准答案」。
              你只要把发生过的对话放进来，剩下的交给心译慢慢拆开。
            </p>
          </div>
          <div className="how-steps">
            {HOW_STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <article key={step.index} className={`how-card how-card--${step.tone}`}>
                  <div className="how-card-top">
                    <span className="how-number">{step.index}</span>
                    <span className="how-icon"><Icon size={24} strokeWidth={1.7} /></span>
                  </div>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                  <span className="how-small">{step.small}</span>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section id="privacy" className="values-section">
        <div className="values-orb values-orb--one" />
        <div className="values-orb values-orb--two" />
        <div className="shell values-grid">
          <div className="values-copy">
            <div className="section-kicker section-kicker--light"><span>03</span>我们不做裁判</div>
            <h2 className="section-title">只做一件事：<br />把心翻给心听。</h2>
            <p>
              你们可能已经听过很多「你应该」「你不该」。心译不想再给关系加一条判决，
              它只想把字面背后的感受、需要和卡点放到桌面上，让你们有机会重新选择怎么回应彼此。
            </p>
            <div className="privacy-badge">
              <span className="privacy-badge-icon"><LockKeyhole size={18} /></span>
              <span>
                <strong>所有分析都在你的浏览器里完成</strong>
                <small>没有账号 · 没有云端存储 · 没有第三方分析工具</small>
              </span>
            </div>
          </div>
          <div className="values-list">
            {VALUE_ITEMS.map((item, index) => {
              const Icon = item.icon;
              return (
                <article key={item.title} className="value-item">
                  <span className="value-index">0{index + 1}</span>
                  <span className="value-icon"><Icon size={22} strokeWidth={1.7} /></span>
                  <div>
                    <h3>{item.title}</h3>
                    <p>{item.body}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
        <div className="shell privacy-flow">
          <div className="privacy-flow-step"><span className="privacy-flow-dot" />你粘贴对话</div>
          <span className="privacy-flow-line" />
          <div className="privacy-flow-step"><span className="privacy-flow-dot" />浏览器本地解析</div>
          <span className="privacy-flow-line" />
          <div className="privacy-flow-step"><span className="privacy-flow-dot" />只有你能看见结果</div>
        </div>
      </section>

      <section className="closing-section">
        <div className="closing-orbit closing-orbit--one" />
        <div className="closing-orbit closing-orbit--two" />
        <div className="shell closing-inner">
          <div className="closing-mark"><Heart size={22} fill="currentColor" strokeWidth={1.5} /></div>
          <div className="section-kicker section-kicker--center">下一次，轻一点</div>
          <h2 className="closing-title">
            下一次，试着把
            <br />
            <span className="marker">「没事」</span>说完整。
          </h2>
          <p className="closing-lede">
            也许你们缺的不是更多道理，而是一句被正确听见的话。
            <br />
            现在，把一段对话放进来吧。
          </p>
          <div className="closing-actions">
            <button type="button" className="btn btn-primary btn-large" onClick={onStart}>
              开始解读对话
              <ArrowRight size={19} />
            </button>
            <button type="button" className="btn btn-ghost btn-large" onClick={onDemo}>
              看示例解读
            </button>
          </div>
          <div className="closing-note">
            <HeartHandshake size={15} />
            <span>如果你们正处在暴力、威胁或自伤风险中，请优先联系 110 / 120 / 12356，或身边可信任的人。</span>
          </div>
        </div>
      </section>
    </main>
  );
}

