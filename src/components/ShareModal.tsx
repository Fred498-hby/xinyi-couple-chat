import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Link2, LockKeyhole, Share2, X } from 'lucide-react';
import { copyText } from '../lib/clipboard';
import { buildShareUrl } from '../lib/share';
import type { ConversationPayload } from '../lib/types';

interface ShareModalProps {
  open: boolean;
  onClose: () => void;
  payload: ConversationPayload;
  notify: (message: string) => void;
}

export function ShareModal({ open, onClose, payload, notify }: ShareModalProps) {
  const [anonymize, setAnonymize] = useState(false);
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    window.setTimeout(() => closeRef.current?.focus(), 50);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (open) setCopied(false);
  }, [anonymize, open]);

  const shareUrl = useMemo(
    () => buildShareUrl(payload, { anonymize }),
    [payload, anonymize],
  );
  const longUrl = shareUrl.length > 3500;

  if (!open) return null;

  const copyLink = async () => {
    const ok = await copyText(shareUrl);
    if (ok) {
      setCopied(true);
      notify('分享链接已复制');
      window.setTimeout(() => setCopied(false), 2200);
    } else {
      inputRef.current?.focus();
      inputRef.current?.select();
      notify('自动复制没有成功，请按 Ctrl+C 复制已选中的链接');
    }
  };

  const displayNames = anonymize
    ? '我 / TA'
    : `${payload.names.me} / ${payload.names.partner}`;

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="share-modal" role="dialog" aria-modal="true" aria-labelledby="share-modal-title">
        <button
          ref={closeRef}
          type="button"
          className="modal-close"
          onClick={onClose}
          aria-label="关闭分享窗口"
        >
          <X size={19} />
        </button>
        <div className="share-modal-icon"><Share2 size={22} /></div>
        <span className="eyebrow"><span className="eyebrow-dot" />只把这份解读，交给信任的人</span>
        <h2 id="share-modal-title">把这份解读，轻轻递给 TA</h2>
        <p className="share-modal-lede">
          对方打开链接后，会直接看到一份只读的对话解读，不需要登录，也不会改动你的草稿。
        </p>

        <label className="share-toggle">
          <input
            type="checkbox"
            checked={anonymize}
            onChange={(event) => setAnonymize(event.target.checked)}
          />
          <span className="toggle-track" aria-hidden="true"><span /></span>
          <span className="share-toggle-copy">
            <strong>使用匿名昵称</strong>
            <small>链接中显示为「我 / TA」，原文里的称呼也可能仍出现在聊天气泡中。</small>
          </span>
        </label>

        <div className="share-preview">
          <div className="share-preview-icon"><LockKeyhole size={19} /></div>
          <div>
            <strong>对方会看到</strong>
            <span>{displayNames} 的对话气象、情绪线索、潜台词与沟通卡点</span>
          </div>
          <span className="readonly-pill">只读</span>
        </div>

        <label className="share-url-label" htmlFor="share-url">专属分享链接</label>
        <div className="share-url-row">
          <div className="share-url-field">
            <Link2 size={16} />
            <input
              ref={inputRef}
              id="share-url"
              type="text"
              value={shareUrl}
              readOnly
              onFocus={(event) => event.currentTarget.select()}
              aria-describedby="share-url-note"
            />
          </div>
          <button type="button" className="btn btn-primary copy-link-button" onClick={() => void copyLink()}>
            {copied ? <Check size={17} /> : <Copy size={17} />}
            {copied ? '已复制' : '复制链接'}
          </button>
        </div>
        {longUrl && (
          <p className="share-long-warning">
            这个链接较长（{shareUrl.length.toLocaleString('zh-CN')} 个字符），少数聊天软件可能截断。若打不开，建议改用「下载卡片」发送摘要图片。
          </p>
        )}
        <p id="share-url-note" className="share-privacy-note">
          <LockKeyhole size={14} />
          <span>
            链接里的内容放在 <code>#</code> 之后，不会被发送到网站服务器；但任何拿到链接的人都能查看其中的对话与解读。
            不想让对方看到原话时，请回到编辑页删减后再分享。
          </span>
        </p>
        <div className="share-modal-footer">
          <span>复制后，关闭窗口不会影响链接的使用。</span>
          <button type="button" className="text-button" onClick={onClose}>先不分享，返回报告</button>
        </div>
      </section>
    </div>
  );
}
