import { ArrowRight, LockKeyhole } from 'lucide-react';
import { Brand, GithubMark } from './Brand';
import { GITHUB_URL } from '../lib/links';

export type HeaderMode = 'landing' | 'app';

interface SiteHeaderProps {
  mode: HeaderMode;
  onHome: () => void;
  onStart: () => void;
  onScroll: (id: string) => void;
}

export function SiteHeader({ mode, onHome, onStart, onScroll }: SiteHeaderProps) {
  if (mode === 'app') {
    return (
      <header className="site-header site-header--app">
        <div className="shell site-header-inner">
          <Brand onClick={onHome} compact />
          <div className="site-header-right">
            <span className="header-privacy">
              <LockKeyhole size={14} />
              对话只在浏览器里分析
            </span>
            <button type="button" className="header-link" onClick={onHome}>
              返回首页
            </button>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="site-header site-header--landing">
      <div className="shell site-header-inner">
        <Brand onClick={onHome} />
        <nav className="site-nav" aria-label="首页导航">
          <button type="button" className="nav-link" onClick={() => onScroll('moments')}>
            容易被错过的话
          </button>
          <button type="button" className="nav-link" onClick={() => onScroll('how')}>
            怎么用
          </button>
          <button type="button" className="nav-link" onClick={() => onScroll('privacy')}>
            隐私与边界
          </button>
        </nav>
        <button type="button" className="btn btn-ink btn-small header-cta" onClick={onStart}>
          开始解读
          <ArrowRight size={16} />
        </button>
      </div>
    </header>
  );
}

interface SiteFooterProps {
  onHome: () => void;
  onStart: () => void;
  onScroll: (id: string) => void;
}

export function SiteFooter({ onHome, onStart, onScroll }: SiteFooterProps) {
  return (
    <footer className="site-footer">
      <div className="shell">
        <div className="footer-main">
          <div className="footer-brand">
            <Brand onClick={onHome} light />
            <p>把没说出口的，轻轻翻译给 TA 听。</p>
            <span className="footer-meta">一个不评判对错的情侣对话情绪辅助工具</span>
          </div>
          <div className="footer-col">
            <h3>开始了解</h3>
            <button type="button" onClick={onStart}>解读一段对话</button>
            <button type="button" onClick={() => onScroll('moments')}>那些容易被错过的话</button>
            <button type="button" onClick={() => onScroll('how')}>心译怎么工作</button>
          </div>
          <div className="footer-col">
            <h3>我们相信</h3>
            <button type="button" onClick={() => onScroll('privacy')}>隐私与边界</button>
            <span>不贴标签，不替你做决定</span>
            <span>对话不上传、不保存到云端</span>
          </div>
          <div className="footer-col footer-help">
            <h3>如果此刻更紧急</h3>
            <p>遇到暴力、威胁或自伤风险，请优先联系身边可信任的人与专业支持。</p>
            <div className="footer-hotlines">
              <span>紧急报警 <strong>110</strong></span>
              <span>急救 <strong>120</strong></span>
              <span>心理援助 <strong>12356</strong></span>
              <span>妇女维权 <strong>12338</strong></span>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© 2026 心译 XINYI · 用理解代替猜测</span>
          <span className="footer-disclaimer">不是心理诊断或治疗，也不替代专业支持。</span>
          <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="footer-github">
            <GithubMark size={16} />
            代码在 GitHub
          </a>
        </div>
      </div>
    </footer>
  );
}

