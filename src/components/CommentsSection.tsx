import {
  Check,
  ChevronDown,
  ExternalLink,
  Loader2,
  Lock,
  MessageSquare,
  Reply,
  Send,
} from 'lucide-react';
import { useState } from 'react';
import type { AuthUser, ScratchComment } from '../types/scratch';
import { ApiError } from '../utils/api';
import { formatRelativeTr, parseCommentTokens } from '../utils/scratchHelpers';
import { Avatar } from './Media';

interface CommentsSectionProps {
  comments: ScratchComment[];
  loading: boolean;
  error: string | null;
  commentsAllowed?: boolean;
  authUser: AuthUser | null;
  onOpenAuth: (tab?: 'scratch-auth' | 'password') => void;
  onOpenProfile: (username: string) => void;
  onOpenProject: (id: number) => void;
  onSubmitComment: (content: string, parentId?: string) => Promise<void>;
  externalUrl?: string;
}

const MAX_CHARS = 500;

export function CommentsSection({
  comments,
  loading,
  error,
  commentsAllowed = true,
  authUser,
  onOpenAuth,
  onOpenProfile,
  onOpenProject,
  onSubmitComment,
  externalUrl,
}: CommentsSectionProps) {
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [directAuthNeeded, setDirectAuthNeeded] = useState(false);
  const [copiedDraft, setCopiedDraft] = useState(false);
  const [replyTarget, setReplyTarget] = useState<{ parentId: string; username: string } | null>(null);
  const [expandedThreads, setExpandedThreads] = useState<Record<string, boolean>>({});

  const remaining = MAX_CHARS - text.length;

  const copyDraft = async (draft: string) => {
    try {
      await navigator.clipboard.writeText(draft);
      setCopiedDraft(true);
      setTimeout(() => setCopiedDraft(false), 2500);
    } catch {
      setCopiedDraft(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) {
      onOpenAuth('scratch-auth');
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) {
      setSubmitError('Lütfen bir yorum yazın.');
      return;
    }
    if (trimmed.length > MAX_CHARS) {
      setSubmitError(`Yorum en fazla ${MAX_CHARS} karakter olabilir.`);
      return;
    }

    setSubmitError(null);
    setDirectAuthNeeded(false);

    if (authUser.authMode === 'scratch-auth') {
      await copyDraft(trimmed);
      setDirectAuthNeeded(true);
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitComment(trimmed, replyTarget?.parentId);
      setText('');
      setReplyTarget(null);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'DIRECT_AUTH_REQUIRED') {
        await copyDraft(trimmed);
        setDirectAuthNeeded(true);
      } else {
        setSubmitError(err instanceof Error ? err.message : 'Yorum gönderilemedi.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const renderContent = (raw: string) => {
    const tokens = parseCommentTokens(raw);
    return tokens.map((token, idx) => {
      if (token.type === 'mention') {
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onOpenProfile(token.username)}
            className="font-medium accent-text hover:underline cursor-pointer"
          >
            @{token.username}
          </button>
        );
      }
      if (token.type === 'projectLink') {
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onOpenProject(token.id)}
            className="font-medium accent-text hover:underline cursor-pointer"
          >
            {token.label}
          </button>
        );
      }
      return <span key={idx}>{token.value}</span>;
    });
  };

  const renderComment = (comment: ScratchComment, isReply = false, rootParentId?: string) => (
    <div key={comment.id} className={`flex items-start gap-3 ${isReply ? 'pl-3 sm:pl-4 pt-3' : 'py-4'}`}>
      <button
        type="button"
        onClick={() => onOpenProfile(comment.author)}
        className="cursor-pointer shrink-0"
        aria-label={`${comment.author} profili`}
      >
        <Avatar src={comment.avatarUrl} username={comment.author} size={isReply ? 'sm' : 'md'} />
      </button>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => onOpenProfile(comment.author)}
            className="text-sm font-semibold hover:underline cursor-pointer"
            style={{ color: 'var(--text-primary)' }}
          >
            {comment.author}
          </button>
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {comment.datetime.includes('T') ? formatRelativeTr(comment.datetime) : comment.datetime}
          </span>
        </div>
        <p className="text-sm leading-relaxed whitespace-pre-wrap break-words" style={{ color: 'var(--text-secondary)' }}>
          {renderContent(comment.content)}
        </p>
        {commentsAllowed && (
          <button
            type="button"
            onClick={() => {
              if (!authUser) {
                onOpenAuth('scratch-auth');
                return;
              }
              setReplyTarget({ parentId: rootParentId ?? comment.id, username: comment.author });
              setText(`@${comment.author} `);
            }}
            className="inline-flex items-center gap-1 text-xs font-medium accent-text hover:underline pt-0.5 cursor-pointer"
          >
            <Reply className="w-3 h-3" />
            <span>Yanıtla</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-display text-lg font-bold flex items-center gap-2">
          <MessageSquare className="w-4.5 h-4.5 accent-text" aria-hidden="true" />
          <span>Yorumlar</span>
          {comments.length > 0 && (
            <span className="text-sm font-mono-nums font-normal" style={{ color: 'var(--text-muted)' }}>
              ({comments.length})
            </span>
          )}
        </h2>
        {externalUrl && (
          <a
            href={externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-medium accent-text hover:underline whitespace-nowrap"
          >
            Scratch&apos;te Aç
          </a>
        )}
      </div>

      {/* Composer */}
      {commentsAllowed ? (
        <form onSubmit={handleSubmit} className="space-y-2.5">
          <div className="flex items-start gap-3">
            <Avatar
              src={authUser?.avatarUrl}
              username={authUser?.username ?? '?'}
              size="md"
              className="hidden sm:flex"
            />
            <div className="flex-1 space-y-2">
              {replyTarget && (
                <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
                  <span>@{replyTarget.username} yorumuna yanıt yazıyorsun</span>
                  <button
                    type="button"
                    onClick={() => {
                      setReplyTarget(null);
                      setText('');
                    }}
                    className="accent-text hover:underline cursor-pointer"
                  >
                    Vazgeç
                  </button>
                </div>
              )}
              <textarea
                rows={3}
                maxLength={MAX_CHARS}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  if (directAuthNeeded) setDirectAuthNeeded(false);
                }}
                onFocus={() => {
                  if (!authUser) onOpenAuth('scratch-auth');
                }}
                placeholder={
                  authUser
                    ? 'Yorum yaz...'
                    : 'Yorum yazmak için Scratch hesabınla giriş yap...'
                }
                aria-label="Yorum yaz"
                className="glass-input w-full rounded-2xl px-4 py-3 text-sm resize-y min-h-[88px]"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span
                  className="text-xs font-mono-nums"
                  style={{ color: remaining < 40 ? '#e11d48' : 'var(--text-muted)' }}
                >
                  {remaining} karakter kaldı
                </span>
                <div className="flex items-center gap-2">
                  {text && (
                    <button
                      type="button"
                      onClick={() => {
                        setText('');
                        setReplyTarget(null);
                        setSubmitError(null);
                        setDirectAuthNeeded(false);
                      }}
                      className="btn-ghost px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      İptal
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-accent px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>Gönder</span>
                  </button>
                </div>
              </div>

              {directAuthNeeded && (
                <div
                  className="p-3.5 rounded-2xl text-xs space-y-2.5 animate-fade-up"
                  style={{
                    background: 'var(--input-bg)',
                    border: '1px solid var(--divider)',
                  }}
                  role="status"
                >
                  <p className="leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {copiedDraft ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-500 mr-1">
                        <Check className="w-3.5 h-3.5" />
                        Yorumun panoya kopyalandı.
                      </span>
                    ) : null}
                    Scratch Auth şifresiz doğrulama sağladığı için doğrudan yorum gönderimi şifreli oturum ister. Yorumunu Scratch&apos;e yapıştırıp hemen gönderebilir veya şifreli giriş yapabilirsin.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {externalUrl && (
                      <a
                        href={externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-accent px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <span>Scratch&apos;te Yapıştır &amp; Gönder</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenAuth('password')}
                      className="btn-ghost px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Şifre ile Giriş Yap</span>
                    </button>
                  </div>
                </div>
              )}

              {submitError && (
                <p className="text-xs text-rose-500" role="alert">
                  {submitError}
                </p>
              )}
            </div>
          </div>
        </form>
      ) : (
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          Bu içerik için yorumlar kapatılmış.
        </p>
      )}

      <div className="border-t" style={{ borderColor: 'var(--divider)' }} />

      {/* Comment list */}
      {loading ? (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl skeleton-glass shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-32 rounded skeleton-glass" />
                <div className="h-3.5 w-full rounded skeleton-glass" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="py-6 text-center space-y-2">
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            {error}
          </p>
          {externalUrl && (
            <a
              href={externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-ghost inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium"
            >
              Scratch üzerinden görüntüle
            </a>
          )}
        </div>
      ) : comments.length === 0 ? (
        <p className="py-6 text-sm text-center" style={{ color: 'var(--text-muted)' }}>
          Henüz yorum bulunmuyor.
        </p>
      ) : (
        <div className="divide-glass">
          {comments.map((comment) => {
            const expanded = Boolean(expandedThreads[comment.id]);
            const visibleReplies = expanded ? comment.replies : comment.replies.slice(0, 2);
            const hiddenCount = comment.replies.length - visibleReplies.length;
            return (
              <div key={comment.id}>
                {renderComment(comment)}
                {visibleReplies.length > 0 && (
                  <div
                    className="ml-6 sm:ml-10 mb-3 pl-3 border-l space-y-1"
                    style={{ borderColor: 'var(--divider)' }}
                  >
                    {visibleReplies.map((r) => renderComment(r, true, comment.id))}
                    {hiddenCount > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedThreads((prev) => ({ ...prev, [comment.id]: true }))
                        }
                        className="mt-1 ml-3 inline-flex items-center gap-1 text-xs font-medium accent-text hover:underline cursor-pointer"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                        <span>Diğer {hiddenCount} yanıtı gör</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
