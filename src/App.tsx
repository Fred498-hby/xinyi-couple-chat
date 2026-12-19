import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { ArrowRight, Link2, TriangleAlert } from 'lucide-react';
import { SiteFooter, SiteHeader } from './components/Chrome';
import { ShareModal } from './components/ShareModal';
import { SAMPLE_BY_ID, sampleToPayload } from './data/samples';
import { analyzeConversation } from './lib/analyzer';
import { downloadReportPoster } from './lib/poster';
import { payloadToRawText } from './lib/parser';
import { appBaseUrl, decodeShareHash } from './lib/share';
import {
  clearAllLocalState,
  clearLast,
  EMPTY_DRAFT,
  loadDraft,
  loadLast,
  saveDraft,
  saveLast,
  type Draft,
  type StoredLast,
} from './lib/storage';
import type { ConversationPayload } from './lib/types';
import { ComposePage } from './pages/ComposePage';
import { LandingPage } from './pages/LandingPage';
import { ReportPage } from './pages/ReportPage';

type Route =
  | { name: 'landing' }
  | { name: 'compose' }
  | { name: 'result' }
  | { name: 'share'; payload: ConversationPayload | null };

interface ToastState {
  id: number;
  message: string;
}

function parseRoute(hash: string): Route {
  const clean = hash.replace(/^#\/?/, '');
  if (!clean) return { name: 'landing' };
  const [path] = clean.split('?');
  if (path === 'compose') return { name: 'compose' };
  if (path === 'result') return { name: 'result' };
  if (path === 'share') return { name: 'share', payload: decodeShareHash(hash) };
  return { name: 'landing' };
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  const [draft, setDraft] = useState<Draft>(() => loadDraft() ?? { ...EMPTY_DRAFT });
  const [last, setLast] = useState<StoredLast | null>(() => loadLast());
  const [shareOpen, setShareOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  const navigate = useCallback((path: string) => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (window.location.hash !== path) {
      window.location.hash = path;
    }
    // Update the route in the same React batch as the caller's state changes.
    // Without this, clearing `last` on the result page can briefly render the
    // result route with no data and redirect to the composer before the
    // hashchange event arrives.
    setRoute(parseRoute(path));
  }, []);

  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    const handleHashChange = () => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      setRoute(parseRoute(window.location.hash));
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const previous = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    root.scrollTop = 0;
    document.body.scrollTop = 0;
    window.scrollTo(0, 0);
    root.style.scrollBehavior = previous;
  }, [route]);

  useEffect(() => {
    saveDraft(draft);
  }, [draft]);

  useEffect(() => {
    if (route.name !== 'result') setShareOpen(false);
  }, [route.name]);

  useEffect(() => {
    if (route.name === 'result' && !last) navigate('#/compose');
  }, [route.name, last, navigate]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const notify = useCallback((message: string) => {
    setToast({ id: Date.now(), message });
  }, []);

  const activePayload: ConversationPayload | null =
    route.name === 'share'
      ? route.payload
      : route.name === 'result'
        ? last?.payload ?? null
        : null;

  const activeReport = useMemo(() => {
    if (!activePayload) return null;
    return analyzeConversation(activePayload.messages, activePayload.names);
  }, [activePayload]);

  const updateDraft = useCallback((next: Draft) => setDraft(next), []);

  const handleAnalyze = useCallback(
    (payload: ConversationPayload) => {
      const raw = payload.raw ?? payloadToRawText(payload);
      const stored: StoredLast = {
        payload: { ...payload, raw: undefined },
        raw,
        sampleId: draft.sampleId,
      };
      setLast(stored);
      saveLast(stored);
      navigate('#/result');
    },
    [draft.sampleId, navigate],
  );

  const handleDemo = useCallback(() => {
    const sample = SAMPLE_BY_ID['slow-reply'];
    const payload = { ...sampleToPayload(sample), createdAt: new Date().toISOString() };
    const stored: StoredLast = {
      payload: { ...payload, raw: undefined },
      raw: payload.raw ?? '',
      sampleId: sample.id,
    };
    setLast(stored);
    saveLast(stored);
    navigate('#/result');
  }, [navigate]);

  const handleEdit = useCallback(() => {
    if (!last) return;
    const nextDraft: Draft = {
      raw: last.raw || payloadToRawText(last.payload),
      meName: last.payload.names.me,
      partnerName: last.payload.names.partner,
      sampleId: last.sampleId,
    };
    setDraft(nextDraft);
    navigate('#/compose');
  }, [last, navigate]);

  const handleDownload = useCallback(async () => {
    if (!activeReport || !activePayload || isDownloading) return;
    setIsDownloading(true);
    try {
      await downloadReportPoster(activeReport, activePayload.names, appBaseUrl());
      notify('分享卡片已生成，可保存或发给对方');
    } catch (error) {
      notify(error instanceof Error ? error.message : '生成图片失败，请再试一次');
    } finally {
      setIsDownloading(false);
    }
  }, [activePayload, activeReport, isDownloading, notify]);

  const handleClear = useCallback(() => {
    clearLast();
    clearAllLocalState();
    setLast(null);
    setDraft({ ...EMPTY_DRAFT });
    setShareOpen(false);
    navigate('#/');
  }, [navigate]);

  const scrollToSection = useCallback(
    (id: string) => {
      const scroll = () => {
        const element = document.getElementById(id);
        if (element) {
          element.scrollIntoView({
            behavior: prefersReducedMotion() ? 'auto' : 'smooth',
            block: 'start',
          });
        }
      };
      if (route.name === 'landing') {
        scroll();
      } else {
        navigate('#/');
        window.setTimeout(scroll, 120);
      }
    },
    [navigate, route.name],
  );

  const headerMode = route.name === 'landing' ? 'landing' : 'app';
  const goHome = useCallback(() => navigate('#/'), [navigate]);
  const goCompose = useCallback(() => navigate('#/compose'), [navigate]);

  let content: React.ReactNode;
  if (route.name === 'landing') {
    content = <LandingPage onStart={goCompose} onDemo={handleDemo} onScroll={scrollToSection} />;
  } else if (route.name === 'compose') {
    content = (
      <ComposePage
        draft={draft}
        onDraftChange={updateDraft}
        onAnalyze={handleAnalyze}
        onHome={goHome}
      />
    );
  } else if (route.name === 'share' && !route.payload) {
    content = (
      <main className="share-error-page">
        <div className="shell share-error-inner">
          <div className="share-error-art"><TriangleAlert size={34} /></div>
          <span className="eyebrow"><span className="eyebrow-dot" />链接好像不完整</span>
          <h1>这条分享链接<br />没能被完整打开。</h1>
          <p>
            可能是聊天软件把它截断了，也可能是复制时少了一部分。
            可以请对方重新生成一次分享链接，或者直接用你的对话开始。
          </p>
          <div className="share-error-actions">
            <button type="button" className="btn btn-primary btn-large" onClick={goCompose}>
              用我的对话试试<ArrowRight size={18} />
            </button>
            <button type="button" className="btn btn-ghost btn-large" onClick={goHome}>
              <Link2 size={16} />回到首页
            </button>
          </div>
        </div>
      </main>
    );
  } else if (activePayload && activeReport) {
    const readOnly = route.name === 'share';
    content = (
      <ReportPage
        report={activeReport}
        names={activePayload.names}
        createdAt={activePayload.createdAt}
        messages={activePayload.messages}
        readOnly={readOnly}
        onEdit={handleEdit}
        onStartNew={goCompose}
        onShare={() => setShareOpen(true)}
        onDownload={handleDownload}
        onClear={readOnly ? undefined : handleClear}
        notify={notify}
      />
    );
  } else {
    content = (
      <main className="route-fallback">
        <div className="shell">
          <p>正在整理你的解读…</p>
        </div>
      </main>
    );
  }

  return (
    <div className={`app ${route.name === 'landing' ? 'app--landing' : 'app--inner'}`}>
      <SiteHeader
        mode={headerMode}
        onHome={goHome}
        onStart={goCompose}
        onScroll={scrollToSection}
      />
      {content}
      <SiteFooter onHome={goHome} onStart={goCompose} onScroll={scrollToSection} />
      {shareOpen && last && route.name === 'result' && (
        <ShareModal
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          payload={last.payload}
          notify={notify}
        />
      )}
      {toast && (
        <div key={toast.id} className="toast" role="status" aria-live="polite">
          {toast.message}
        </div>
      )}
      {isDownloading && <span className="sr-only" role="status">正在生成分享卡片</span>}
    </div>
  );
}
