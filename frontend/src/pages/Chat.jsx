
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

import {
    AlertCircle,
    Bot,
    Check,
    Clock,
    Copy,
    Download,
    FileDown,
    FileText,
    Loader2,
    MessageSquare,
    MoreHorizontal,
    Pencil,
    Plus,
    RefreshCw,
    Search,
    Send,
    Sparkles,
    Square,
    ThumbsDown,
    ThumbsUp,
    Trash2,
    User,
    X,
    ExternalLink,
} from 'lucide-react';

import {
    streamChatQuestion,
    getConversations,
    getConversationDetails,
    deleteConversation,
    renameConversation,
} from '../services/api';


// ==========================================
// DATE HELPERS
// ==========================================

const getDateGroup = (dateValue) => {
    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
        return 'Older';
    }

    const now = new Date();

    const today = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate()
    );

    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const sevenDaysAgo = new Date(today);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    if (date >= today) return 'Today';

    if (date >= yesterday && date < today) return 'Yesterday';

    if (date >= sevenDaysAgo) return 'Previous 7 Days';

    return 'Older';
};


const formatConversationDate = (dateValue) => {
    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
        return '';
    }

    return date.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
    });
};


// ==========================================
// EXPORT HELPERS
// ==========================================

const escapeHtml = (value = '') => {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
};


const downloadMarkdown = (messages, conversationTitle) => {
    const content = messages.map((message) => {
        const heading = message.role === 'user'
            ? '## User'
            : '## Assistant';

        const sources = Array.isArray(message.sources)
            ? message.sources.map((source, index) => {
                const name =
                    source.filename ||
                    source.source_filename ||
                    source.document_name ||
                    source.name ||
                    `Source ${index + 1}`;

                const page = source.page_number || source.page;

                return `- ${name}${page ? ` (Page ${page})` : ''}`;
            }).join('\n')
            : '';

        return [
            heading,
            '',
            message.content || '',
            sources ? '\n### Sources\n' + sources : '',
        ].join('\n');
    }).join('\n\n---\n\n');

    const markdown = [
        `# ${conversationTitle || 'Knowledge Assistant Conversation'}`,
        '',
        `Exported: ${new Date().toLocaleString()}`,
        '',
        content,
    ].join('\n');

    const blob = new Blob([markdown], {
        type: 'text/markdown;charset=utf-8',
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = `${(conversationTitle || 'conversation')
        .replace(/[^a-z0-9-_]/gi, '_')}.md`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
};


const exportConversationPdf = (messages, conversationTitle) => {
    const printWindow = window.open('', '_blank');

    if (!printWindow) {
        throw new Error(
            'Popup blocked. Please allow popups to export PDF.'
        );
    }

    const messageHtml = messages.map((message) => {
        const isUser = message.role === 'user';

        const sources = Array.isArray(message.sources)
            ? message.sources.map((source, index) => {
                const name =
                    source.filename ||
                    source.source_filename ||
                    source.document_name ||
                    source.name ||
                    `Source ${index + 1}`;

                const page = source.page_number || source.page;

                return `<li>${escapeHtml(name)}${page ? ` — Page ${escapeHtml(page)}` : ''}</li>`;
            }).join('')
            : '';

        return `
            <section class="message">
                <h3>${isUser ? 'User' : 'Assistant'}</h3>
                <div class="content">${escapeHtml(message.content || '').replace(/\n/g, '<br>')}</div>
                ${sources ? `<div class="sources"><strong>Sources</strong><ul>${sources}</ul></div>` : ''}
            </section>
        `;
    }).join('');

    printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>${escapeHtml(conversationTitle || 'Conversation')}</title>
            <meta charset="UTF-8">
            <style>
                body {
                    font-family: Arial, sans-serif;
                    max-width: 850px;
                    margin: 35px auto;
                    padding: 20px;
                    color: #222;
                    line-height: 1.6;
                }
                h1 {
                    border-bottom: 2px solid #ddd;
                    padding-bottom: 12px;
                }
                .message {
                    margin: 25px 0;
                    padding: 15px;
                    border: 1px solid #ddd;
                    border-radius: 8px;
                    break-inside: avoid;
                }
                .message h3 {
                    margin-top: 0;
                    color: #087e9c;
                }
                .content {
                    white-space: normal;
                    overflow-wrap: anywhere;
                }
                .sources {
                    margin-top: 15px;
                    padding-top: 10px;
                    border-top: 1px solid #ddd;
                    font-size: 13px;
                }
                @media print {
                    body { margin: 0; }
                    .message { break-inside: avoid; }
                }
            </style>
        </head>
        <body>
            <h1>${escapeHtml(conversationTitle || 'Knowledge Assistant Conversation')}</h1>
            <p>Exported: ${escapeHtml(new Date().toLocaleString())}</p>
            ${messageHtml}
            <script>
                window.onload = () => window.print();
            </script>
        </body>
        </html>
    `);

    printWindow.document.close();
};


// ==========================================
// FEEDBACK STORAGE
// ==========================================

const getFeedbackKey = (messageId) => `rag-feedback-${messageId}`;

const readFeedback = (messageId) => {
    try {
        return localStorage.getItem(getFeedbackKey(messageId));
    } catch {
        return null;
    }
};

const saveFeedback = (messageId, value) => {
    try {
        localStorage.setItem(getFeedbackKey(messageId), value);
    } catch (error) {
        console.error('Unable to save feedback locally:', error);
    }
};


// ==========================================
// MARKDOWN ANSWER COMPONENT
// ==========================================

const FormattedAnswer = ({ content }) => {
    return (
        <div className="prose prose-invert max-w-none
            prose-headings:text-slate-100
            prose-p:text-slate-300
            prose-p:leading-7
            prose-strong:text-white
            prose-li:text-slate-300
            prose-a:text-cyan-400
            prose-blockquote:border-cyan-500
            prose-blockquote:text-slate-400
            prose-code:text-cyan-300
            prose-pre:bg-[#081326]
            prose-th:text-slate-200
            prose-td:text-slate-300">

            <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                    table: ({ children }) => (
                        <div className="my-4 overflow-x-auto rounded-xl border border-white/10">
                            <table className="w-full text-sm">
                                {children}
                            </table>
                        </div>
                    ),

                    th: ({ children }) => (
                        <th className="border-b border-white/10 bg-white/5 px-4 py-3 text-left">
                            {children}
                        </th>
                    ),

                    td: ({ children }) => (
                        <td className="border-b border-white/5 px-4 py-3">
                            {children}
                        </td>
                    ),

                    code: ({ children, className }) => {
                        const isBlock = Boolean(className);

                        return isBlock ? (
                            <code className={className}>
                                {children}
                            </code>
                        ) : (
                            <code className="rounded bg-white/10 px-1.5 py-0.5">
                                {children}
                            </code>
                        );
                    },
                }}
            >
                {content || ''}
            </ReactMarkdown>
        </div>
    );
};


// ==========================================
// SOURCE CITATIONS
// ==========================================

const SourceCards = ({ sources }) => {
    if (!Array.isArray(sources) || sources.length === 0) {
        return null;
    }

    return (
        <div className="mt-5 border-t border-white/10 pt-4">

            <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-slate-300">
                <FileText size={14} className="text-cyan-400" />
                Retrieved Sources ({sources.length})
            </div>

            <div className="space-y-2">
                {sources.map((source, index) => {
                    const sourceName =
                        source.filename ||
                        source.source_filename ||
                        source.document_name ||
                        source.name ||
                        `Source ${index + 1}`;

                    const pageNumber =
                        source.page_number ??
                        source.page ??
                        source.metadata?.page_number ??
                        source.metadata?.page;

                    const relevance =
                        source.score ??
                        source.relevance_score ??
                        source.similarity_score;

                    const sourceContent =
                        source.content ||
                        source.text ||
                        source.page_content ||
                        '';

                    const sourceUrl =
                        source.url ||
                        source.source_url ||
                        source.document_url;

                    return (
                        <div
                            key={source.chunk_id || source.id || index}
                            className="rounded-xl border border-white/[0.06] bg-[#0b1528] px-3 py-3"
                        >
                            <div className="flex flex-wrap items-center justify-between gap-2">

                                <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-cyan-300">
                                    <FileText size={14} className="shrink-0" />

                                    <span className="break-all">
                                        {sourceName}
                                    </span>
                                </div>

                                {sourceUrl && (
                                    <a
                                        href={sourceUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        title="Open source"
                                        className="text-slate-500 transition hover:text-cyan-300"
                                    >
                                        <ExternalLink size={14} />
                                    </a>
                                )}
                            </div>

                            <div className="mt-2 flex flex-wrap gap-2 text-[10px] text-slate-500">

                                {pageNumber !== undefined && pageNumber !== null && (
                                    <span className="rounded-md bg-white/5 px-2 py-1">
                                        Page {pageNumber}
                                    </span>
                                )}

                                {source.document_id && (
                                    <span className="rounded-md bg-white/5 px-2 py-1">
                                        Document ID: {source.document_id}
                                    </span>
                                )}

                                {source.chunk_id && (
                                    <span className="rounded-md bg-white/5 px-2 py-1">
                                        Chunk: {source.chunk_id}
                                    </span>
                                )}

                                {typeof relevance === 'number' && (
                                    <span className="rounded-md bg-white/5 px-2 py-1">
                                        Score: {relevance.toFixed(3)}
                                    </span>
                                )}
                            </div>

                            {sourceContent && (
                                <p className="mt-2 line-clamp-4 text-xs leading-5 text-slate-400">
                                    {sourceContent}
                                </p>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
};


// ==========================================
// MESSAGE ACTIONS
// ==========================================

const MessageActions = ({
    message,
    onCopy,
    onRegenerate,
    onFeedback,
    isLastAssistant,
    isLoading,
}) => {
    const [copied, setCopied] = useState(false);

    const handleCopy = async () => {
        try {
            await onCopy(message.content);
            setCopied(true);

            setTimeout(() => setCopied(false), 1500);
        } catch (error) {
            console.error('Copy failed:', error);
        }
    };

    const currentFeedback =
        message.feedback || readFeedback(message.id);

    return (
        <div className="mt-3 flex flex-wrap items-center gap-2">

            <button
                type="button"
                onClick={handleCopy}
                disabled={!message.content}
                title="Copy answer"
                className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] text-slate-500 transition hover:bg-white/5 hover:text-cyan-300 disabled:opacity-30"
            >
                {copied ? <Check size={13} /> : <Copy size={13} />}
                {copied ? 'Copied' : 'Copy'}
            </button>

            {isLastAssistant && (
                <button
                    type="button"
                    onClick={onRegenerate}
                    disabled={isLoading}
                    title="Regenerate response"
                    className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] text-slate-500 transition hover:bg-white/5 hover:text-cyan-300 disabled:opacity-30"
                >
                    <RefreshCw size={13} />
                    Regenerate
                </button>
            )}

            <span className="mx-1 h-4 w-px bg-white/10" />

            <button
                type="button"
                onClick={() => onFeedback(message.id, 'positive')}
                title="Good response"
                className={`rounded-lg p-1.5 transition hover:bg-white/5 ${
                    currentFeedback === 'positive'
                        ? 'text-emerald-400'
                        : 'text-slate-500 hover:text-emerald-400'
                }`}
            >
                <ThumbsUp size={14} />
            </button>

            <button
                type="button"
                onClick={() => onFeedback(message.id, 'negative')}
                title="Poor response"
                className={`rounded-lg p-1.5 transition hover:bg-white/5 ${
                    currentFeedback === 'negative'
                        ? 'text-red-400'
                        : 'text-slate-500 hover:text-red-400'
                }`}
            >
                <ThumbsDown size={14} />
            </button>
        </div>
    );
};


// ==========================================
// CONVERSATION SIDEBAR
// ==========================================

const ConversationSidebar = ({
    conversations,
    activeConversationId,
    isLoading,
    searchTerm,
    onSearchChange,
    onSelect,
    onNewChat,
    onRename,
    onDelete,
}) => {
    const [editingId, setEditingId] = useState(null);
    const [editingTitle, setEditingTitle] = useState('');
    const [openMenuId, setOpenMenuId] = useState(null);

    const groupedConversations = useMemo(() => {
        const groups = {
            Today: [],
            Yesterday: [],
            'Previous 7 Days': [],
            Older: [],
        };

        conversations.forEach((conversation) => {
            const group = getDateGroup(conversation.updated_at);
            groups[group].push(conversation);
        });

        return groups;
    }, [conversations]);

    const startRename = (conversation) => {
        setEditingId(conversation.conversation_id);
        setEditingTitle(conversation.title);
        setOpenMenuId(null);
    };

    const saveRename = async (conversationId) => {
        const title = editingTitle.trim();

        if (!title) return;

        await onRename(conversationId, title);

        setEditingId(null);
        setEditingTitle('');
    };

    return (
        <aside className="flex h-full w-full flex-col border-r border-white/[0.07] bg-[#0b1528]">

            <div className="border-b border-white/[0.07] p-5">

                <div className="mb-5 flex items-center justify-between">
                    <div>
                        <h2 className="text-lg font-semibold text-white">
                            Conversations
                        </h2>

                        <p className="mt-1 text-xs text-slate-500">
                            Your knowledge workspace
                        </p>
                    </div>

                    <button
                        onClick={onNewChat}
                        title="New conversation"
                        className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-lg shadow-cyan-950/30 transition hover:brightness-110"
                    >
                        <Plus size={18} />
                    </button>
                </div>

                <div className="relative">
                    <Search
                        size={16}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                    />

                    <input
                        type="text"
                        value={searchTerm}
                        onChange={(event) => onSearchChange(event.target.value)}
                        placeholder="Search conversations..."
                        className="w-full rounded-xl border border-white/10 bg-[#101d33] py-2.5 pl-9 pr-9 text-sm text-slate-200 outline-none placeholder:text-slate-500 focus:border-cyan-500/50"
                    />

                    {searchTerm && (
                        <button
                            onClick={() => onSearchChange('')}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
                        >
                            <X size={15} />
                        </button>
                    )}
                </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3">

                {isLoading ? (
                    <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
                        <Loader2 size={16} className="animate-spin" />
                        Loading conversations...
                    </div>
                ) : conversations.length === 0 ? (
                    <div className="px-4 py-12 text-center">
                        <MessageSquare
                            size={28}
                            className="mx-auto mb-3 text-slate-600"
                        />

                        <p className="text-sm font-medium text-slate-300">
                            {searchTerm
                                ? 'No matching conversations'
                                : 'No conversations yet'}
                        </p>

                        <p className="mt-1 text-xs text-slate-500">
                            {searchTerm
                                ? 'Try a different search term.'
                                : 'Start a new chat to begin.'}
                        </p>
                    </div>
                ) : (
                    Object.entries(groupedConversations).map(
                        ([groupName, items]) => {
                            if (items.length === 0) return null;

                            return (
                                <div key={groupName} className="mb-5">
                                    <div className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                                        {groupName}
                                    </div>

                                    <div className="space-y-1">
                                        {items.map((conversation) => {
                                            const isActive =
                                                activeConversationId === conversation.conversation_id;

                                            const isEditing =
                                                editingId === conversation.conversation_id;

                                            return (
                                                <div
                                                    key={conversation.conversation_id}
                                                    className={`group relative rounded-xl transition ${
                                                        isActive
                                                            ? 'border border-cyan-500/20 bg-cyan-500/[0.09]'
                                                            : 'border border-transparent hover:bg-white/[0.04]'
                                                    }`}
                                                >
                                                    <div className="flex items-center gap-2 px-3 py-3">

                                                        <div className="min-w-0 flex-1">
                                                            {isEditing ? (
                                                                <div className="flex items-center gap-1">
                                                                    <input
                                                                        autoFocus
                                                                        value={editingTitle}
                                                                        onChange={(event) => setEditingTitle(event.target.value)}
                                                                        onKeyDown={(event) => {
                                                                            if (event.key === 'Enter') {
                                                                                saveRename(conversation.conversation_id);
                                                                            }

                                                                            if (event.key === 'Escape') {
                                                                                setEditingId(null);
                                                                            }
                                                                        }}
                                                                        className="min-w-0 flex-1 rounded-md border border-cyan-500/30 bg-[#081326] px-2 py-1 text-xs text-white outline-none"
                                                                    />

                                                                    <button
                                                                        onClick={() => saveRename(conversation.conversation_id)}
                                                                        title="Save title"
                                                                        className="rounded-md p-1 text-emerald-400 hover:bg-emerald-400/10"
                                                                    >
                                                                        <Check size={15} />
                                                                    </button>

                                                                    <button
                                                                        onClick={() => setEditingId(null)}
                                                                        title="Cancel"
                                                                        className="rounded-md p-1 text-slate-400 hover:bg-white/10"
                                                                    >
                                                                        <X size={15} />
                                                                    </button>
                                                                </div>
                                                            ) : (
                                                                <button
                                                                    onClick={() => onSelect(conversation.conversation_id)}
                                                                    className="w-full text-left"
                                                                >
                                                                    <div className="truncate text-sm font-medium text-slate-200">
                                                                        {conversation.title || 'New Conversation'}
                                                                    </div>

                                                                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
                                                                        <Clock size={11} />
                                                                        {formatConversationDate(conversation.updated_at)}
                                                                    </div>
                                                                </button>
                                                            )}
                                                        </div>

                                                        {!isEditing && (
                                                            <div className="relative shrink-0">
                                                                <button
                                                                    onClick={() => setOpenMenuId(
                                                                        openMenuId === conversation.conversation_id
                                                                            ? null
                                                                            : conversation.conversation_id
                                                                    )}
                                                                    title="Conversation actions"
                                                                    className="rounded-lg p-1.5 text-slate-500 opacity-0 transition hover:bg-white/10 hover:text-white group-hover:opacity-100"
                                                                >
                                                                    <MoreHorizontal size={17} />
                                                                </button>

                                                                {openMenuId === conversation.conversation_id && (
                                                                    <div className="absolute right-0 top-8 z-30 w-36 overflow-hidden rounded-xl border border-white/10 bg-[#15243b] p-1 shadow-xl">
                                                                        <button
                                                                            onClick={() => startRename(conversation)}
                                                                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-slate-300 hover:bg-white/10"
                                                                        >
                                                                            <Pencil size={13} />
                                                                            Rename
                                                                        </button>

                                                                        <button
                                                                            onClick={() => {
                                                                                setOpenMenuId(null);
                                                                                onDelete(conversation.conversation_id);
                                                                            }}
                                                                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-red-400 hover:bg-red-400/10"
                                                                        >
                                                                            <Trash2 size={13} />
                                                                            Delete
                                                                        </button>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            );
                        }
                    )
                )}
            </div>

            <div className="border-t border-white/[0.07] px-5 py-3">
                <p className="text-center text-[10px] text-slate-600">
                    Enterprise RAG Knowledge Intelligence
                </p>
            </div>
        </aside>
    );
};


// ==========================================
// CHAT MESSAGE COMPONENT
// ==========================================

const ChatMessage = ({
    message,
    isLastAssistant,
    isLoading,
    onCopy,
    onRegenerate,
    onFeedback,
}) => {
    const isUser = message.role === 'user';
    const isStreaming = message.isStreaming === true;

    return (
        <div className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}>

            {!isUser && (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white">
                    <Bot size={19} />
                </div>
            )}

            <div className={`max-w-[88%] rounded-2xl px-5 py-4 ${
                isUser
                    ? 'rounded-br-md bg-gradient-to-r from-cyan-600 to-blue-600 text-white'
                    : 'rounded-bl-md border border-white/[0.07] bg-[#111c32] text-slate-300'
            }`}>

                {isUser ? (
                    <p className="whitespace-pre-wrap text-sm leading-7">
                        {message.content}
                    </p>
                ) : (
                    <>
                        {message.content ? (
                            <FormattedAnswer content={message.content} />
                        ) : isStreaming ? (
                            <div className="flex items-center gap-2 text-sm text-slate-400">
                                <Loader2
                                    size={15}
                                    className="animate-spin text-cyan-400"
                                />
                                Retrieving information and generating answer...
                            </div>
                        ) : (
                            <p className="text-sm text-slate-400">
                                No answer was generated.
                            </p>
                        )}

                        {isStreaming && message.content && (
                            <span className="ml-1 inline-block h-4 w-1 animate-pulse rounded-full bg-cyan-400 align-middle" />
                        )}

                        {!isStreaming && (
                            <>
                                <SourceCards sources={message.sources} />

                                {message.content && (
                                    <MessageActions
                                        message={message}
                                        onCopy={onCopy}
                                        onRegenerate={onRegenerate}
                                        onFeedback={onFeedback}
                                        isLastAssistant={isLastAssistant}
                                        isLoading={isLoading}
                                    />
                                )}
                            </>
                        )}
                    </>
                )}
            </div>

            {isUser && (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
                    <User size={18} />
                </div>
            )}
        </div>
    );
};


// ==========================================
// MAIN CHAT PAGE
// ==========================================

const Chat = () => {
    const [messages, setMessages] = useState([]);
    const [question, setQuestion] = useState('');

    const [conversations, setConversations] = useState([]);
    const [activeConversationId, setActiveConversationId] = useState(null);

    const [searchTerm, setSearchTerm] = useState('');

    const [isLoading, setIsLoading] = useState(false);
    const [isLoadingHistory, setIsLoadingHistory] = useState(true);
    const [isLoadingConversation, setIsLoadingConversation] = useState(false);

    const [error, setError] = useState('');

    const messagesEndRef = useRef(null);
    const searchTimeoutRef = useRef(null);
    const streamAbortControllerRef = useRef(null);


    // Current conversation title for exports.
    const activeConversationTitle = useMemo(() => {
        const conversation = conversations.find(
            (item) => item.conversation_id === activeConversationId
        );

        return conversation?.title || 'Knowledge Assistant Conversation';
    }, [conversations, activeConversationId]);


    // ==========================================
    // SCROLL TO LATEST MESSAGE
    // ==========================================

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({
            behavior: 'smooth',
        });
    }, [messages, isLoading]);


    // ==========================================
    // LOAD CONVERSATIONS
    // ==========================================

    const loadConversations = useCallback(async (term = '') => {
        setIsLoadingHistory(true);

        try {
            const data = await getConversations(0, 100, term);
            setConversations(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error('Failed to load conversations:', err);

            setError(
                err.response?.data?.detail ||
                'Unable to load conversation history.'
            );
        } finally {
            setIsLoadingHistory(false);
        }
    }, []);


    useEffect(() => {
        loadConversations();
    }, [loadConversations]);


    // ==========================================
    // SEARCH WITH DEBOUNCING
    // ==========================================

    useEffect(() => {
        if (searchTimeoutRef.current) {
            clearTimeout(searchTimeoutRef.current);
        }

        searchTimeoutRef.current = setTimeout(() => {
            loadConversations(searchTerm);
        }, 350);

        return () => {
            if (searchTimeoutRef.current) {
                clearTimeout(searchTimeoutRef.current);
            }
        };
    }, [searchTerm, loadConversations]);


    // ==========================================
    // STOP GENERATION
    // ==========================================

    const handleStopGeneration = () => {
        streamAbortControllerRef.current?.abort();
    };


    // ==========================================
    // NEW CHAT
    // ==========================================

    const handleNewChat = () => {
        if (isLoading) {
            handleStopGeneration();
        }

        setActiveConversationId(null);
        setMessages([]);
        setQuestion('');
        setError('');
    };


    // ==========================================
    // SELECT EXISTING CONVERSATION
    // ==========================================

    const handleSelectConversation = async (conversationId) => {
        if (conversationId === activeConversationId) {
            return;
        }

        if (isLoading) {
            handleStopGeneration();
        }

        setActiveConversationId(conversationId);
        setIsLoadingConversation(true);
        setError('');

        try {
            const data = await getConversationDetails(conversationId);

            setMessages(
                (data.messages || []).map((message) => ({
                    id: message.id,
                    role: message.role,
                    content: message.content,
                    sources: message.sources || [],
                    feedback: readFeedback(String(message.id)),
                }))
            );
        } catch (err) {
            console.error('Failed to load conversation:', err);

            setError(
                err.response?.data?.detail ||
                'Unable to load this conversation.'
            );
        } finally {
            setIsLoadingConversation(false);
        }
    };


    // ==========================================
    // RENAME CONVERSATION
    // ==========================================

    const handleRenameConversation = async (conversationId, title) => {
        try {
            await renameConversation(conversationId, title);
            await loadConversations(searchTerm);
        } catch (err) {
            console.error('Failed to rename conversation:', err);

            setError(
                err.response?.data?.detail ||
                'Unable to rename conversation.'
            );

            throw err;
        }
    };


    // ==========================================
    // DELETE CONVERSATION
    // ==========================================

    const handleDeleteConversation = async (conversationId) => {
        const confirmed = window.confirm(
            'Are you sure you want to delete this conversation? This action cannot be undone.'
        );

        if (!confirmed) return;

        try {
            await deleteConversation(conversationId);

            if (activeConversationId === conversationId) {
                handleNewChat();
            }

            await loadConversations(searchTerm);
        } catch (err) {
            console.error('Failed to delete conversation:', err);

            setError(
                err.response?.data?.detail ||
                'Unable to delete conversation.'
            );
        }
    };


    // ==========================================
    // COPY ANSWER
    // ==========================================

    const handleCopyAnswer = async (content) => {
        await navigator.clipboard.writeText(content);
    };


    // ==========================================
    // MESSAGE FEEDBACK
    // ==========================================

    const handleFeedback = (messageId, value) => {
        const currentValue = readFeedback(String(messageId));

        // Clicking the same feedback again removes it.
        const nextValue = currentValue === value ? null : value;

        if (nextValue) {
            saveFeedback(String(messageId), nextValue);
        } else {
            try {
                localStorage.removeItem(getFeedbackKey(String(messageId)));
            } catch (error) {
                console.error('Unable to remove local feedback:', error);
            }
        }

        setMessages((previous) =>
            previous.map((message) =>
                String(message.id) === String(messageId)
                    ? {
                        ...message,
                        feedback: nextValue,
                    }
                    : message
            )
        );

    };


    // ==========================================
    // STREAMING REQUEST
    // ==========================================

    const runStreamingRequest = async ({
        questionText,
        conversationId,
        assistantMessageId,
        regenerate = false,
    }) => {
        const controller = new AbortController();

        streamAbortControllerRef.current = controller;

        setIsLoading(true);
        setError('');

        try {
            await streamChatQuestion(
                questionText,
                conversationId,
                ({ event: eventName, data }) => {

                    // START EVENT
                    if (eventName === 'start') {
                        if (data.conversation_id) {
                            setActiveConversationId(data.conversation_id);
                        }
                    }

                    // SOURCES EVENT
                    else if (eventName === 'sources') {
                        const sources = Array.isArray(data.sources)
                            ? data.sources
                            : [];

                        setMessages((previous) =>
                            previous.map((message) =>
                                message.id === assistantMessageId
                                    ? {
                                        ...message,
                                        sources,
                                    }
                                    : message
                            )
                        );
                    }

                    // TOKEN EVENT
                    else if (eventName === 'token') {
                        const token =
                            data.token ??
                            data.content ??
                            data.text ??
                            '';

                        if (token) {
                            setMessages((previous) =>
                                previous.map((message) =>
                                    message.id === assistantMessageId
                                        ? {
                                            ...message,
                                            content: message.content + token,
                                        }
                                        : message
                                )
                            );
                        }
                    }

                    // DONE EVENT
                    else if (eventName === 'done') {
                        if (data.conversation_id) {
                            setActiveConversationId(data.conversation_id);
                        }

                        setMessages((previous) =>
                            previous.map((message) =>
                                message.id === assistantMessageId
                                    ? {
                                        ...message,
                                        content:
                                            typeof data.answer === 'string'
                                                ? data.answer
                                                : message.content,
                                        sources: Array.isArray(data.sources)
                                            ? data.sources
                                            : message.sources,
                                        isStreaming: false,
                                    }
                                    : message
                            )
                        );
                    }
                },
                controller.signal,
                {
                    regenerate,
                }
            );

            setMessages((previous) =>
                previous.map((message) =>
                    message.id === assistantMessageId
                        ? {
                            ...message,
                            isStreaming: false,
                        }
                        : message
                )
            );

            await loadConversations(searchTerm);

        } catch (err) {
            console.error('Streaming request failed:', err);

            if (err.name === 'AbortError') {
                setMessages((previous) =>
                    previous.map((message) =>
                        message.id === assistantMessageId
                            ? {
                                ...message,
                                isStreaming: false,
                            }
                            : message
                    )
                );
            } else {
                setMessages((previous) =>
                    previous.map((message) =>
                        message.id === assistantMessageId
                            ? {
                                ...message,
                                isStreaming: false,
                                content: message.content ||
                                    'Unable to generate an answer.',
                            }
                            : message
                    )
                );

                setError(
                    err.message ||
                    'Something went wrong while generating the answer.'
                );
            }
        } finally {
            if (streamAbortControllerRef.current === controller) {
                streamAbortControllerRef.current = null;
            }

            setIsLoading(false);
        }
    };


    // ==========================================
    // SEND MESSAGE
    // ==========================================

    const handleSendMessage = async (event) => {
        event?.preventDefault();

        const trimmedQuestion = question.trim();

        if (!trimmedQuestion || isLoading) return;

        if (trimmedQuestion.length < 3) {
            setError('Please enter at least 3 characters.');
            return;
        }

        const timestamp = Date.now();

        const userMessage = {
            id: `user-${timestamp}`,
            role: 'user',
            content: trimmedQuestion,
        };

        const assistantMessage = {
            id: `assistant-${timestamp}`,
            role: 'assistant',
            content: '',
            sources: [],
            isStreaming: true,
        };

        setMessages((previous) => [
            ...previous,
            userMessage,
            assistantMessage,
        ]);

        setQuestion('');

        await runStreamingRequest({
            questionText: trimmedQuestion,
            conversationId: activeConversationId,
            assistantMessageId: assistantMessage.id,
        });
    };


    // ==========================================
    // REGENERATE LAST ANSWER
    // ==========================================

    const handleRegenerate = async (assistantMessageId) => {
        if (isLoading) return;

        const assistantIndex = messages.findIndex(
            (message) => message.id === assistantMessageId
        );

        if (assistantIndex <= 0) return;

        const assistantMessage = messages[assistantIndex];

        if (assistantMessage.role !== 'assistant') return;

        const previousUserMessage = [...messages.slice(0, assistantIndex)]
            .reverse()
            .find((message) => message.role === 'user');

        if (!previousUserMessage) {
            setError('Unable to find the original question.');
            return;
        }

        // Keep the existing assistant message position and replace its content.
        setMessages((previous) =>
            previous.map((message) =>
                message.id === assistantMessageId
                    ? {
                        ...message,
                        content: '',
                        sources: [],
                        isStreaming: true,
                    }
                    : message
            )
        );

        await runStreamingRequest({
            questionText: previousUserMessage.content,
            conversationId: activeConversationId,
            assistantMessageId,
            regenerate: true,
        });
    };


    // ==========================================
    // EXPORT MARKDOWN
    // ==========================================

    const handleExportMarkdown = () => {
        if (messages.length === 0) return;

        downloadMarkdown(messages, activeConversationTitle);
    };


    // ==========================================
    // EXPORT PDF
    // ==========================================

    const handleExportPdf = () => {
        if (messages.length === 0) return;

        try {
            exportConversationPdf(messages, activeConversationTitle);
        } catch (err) {
            setError(err.message || 'Unable to export PDF.');
        }
    };


    // ==========================================
    // KEYBOARD HANDLING
    // ==========================================

    const handleInputKeyDown = (event) => {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            handleSendMessage();
        }
    };


    // ==========================================
    // CLEANUP
    // ==========================================

    useEffect(() => {
        return () => {
            streamAbortControllerRef.current?.abort();

            if (searchTimeoutRef.current) {
                clearTimeout(searchTimeoutRef.current);
            }
        };
    }, []);


    // ==========================================
    // FIND LAST ASSISTANT MESSAGE
    // ==========================================

    const lastAssistantMessageId = useMemo(() => {
        const lastAssistant = [...messages]
            .reverse()
            .find((message) => message.role === 'assistant');

        return lastAssistant?.id;
    }, [messages]);


    // ==========================================
    // RENDER
    // ==========================================

    return (
        <div className="flex h-[calc(100vh-64px)] min-h-[600px] overflow-hidden rounded-2xl border border-white/[0.07] bg-[#080f1e]">

            {/* SIDEBAR */}
            <div className="hidden w-[290px] shrink-0 md:block">
                <ConversationSidebar
                    conversations={conversations}
                    activeConversationId={activeConversationId}
                    isLoading={isLoadingHistory}
                    searchTerm={searchTerm}
                    onSearchChange={setSearchTerm}
                    onSelect={handleSelectConversation}
                    onNewChat={handleNewChat}
                    onRename={handleRenameConversation}
                    onDelete={handleDeleteConversation}
                />
            </div>


            {/* MAIN CHAT */}
            <main className="flex min-w-0 flex-1 flex-col">

                {/* HEADER */}
                <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] bg-[#0b1528] px-5 py-4">

                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/20 to-violet-500/20 text-cyan-300">
                            <Sparkles size={20} />
                        </div>

                        <div>
                            <h1 className="text-sm font-semibold text-white">
                                Knowledge Assistant
                            </h1>

                            <p className="mt-0.5 text-xs text-slate-500">
                                Enterprise RAG-powered conversations
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">

                        <button
                            onClick={handleExportMarkdown}
                            disabled={messages.length === 0 || isLoading}
                            title="Download Markdown"
                            className="flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-2 text-xs text-slate-300 transition hover:border-cyan-500/40 hover:text-cyan-300 disabled:opacity-30"
                        >
                            <Download size={14} />
                            <span className="hidden sm:inline">Markdown</span>
                        </button>

                        <button
                            onClick={handleExportPdf}
                            disabled={messages.length === 0 || isLoading}
                            title="Export PDF"
                            className="flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-2 text-xs text-slate-300 transition hover:border-cyan-500/40 hover:text-cyan-300 disabled:opacity-30"
                        >
                            <FileDown size={14} />
                            <span className="hidden sm:inline">PDF</span>
                        </button>

                        <button
                            onClick={handleNewChat}
                            className="flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-cyan-500/40 hover:bg-cyan-500/10 hover:text-cyan-300 md:hidden"
                        >
                            <Plus size={15} />
                            New Chat
                        </button>
                    </div>
                </header>


                {/* MESSAGES */}
                <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">

                    {isLoadingConversation ? (
                        <div className="flex h-full items-center justify-center gap-3 text-sm text-slate-400">
                            <Loader2 size={19} className="animate-spin text-cyan-400" />
                            Loading conversation...
                        </div>
                    ) : messages.length === 0 ? (
                        <div className="flex h-full flex-col items-center justify-center px-4 text-center">

                            <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl border border-cyan-400/20 bg-gradient-to-br from-cyan-500/15 to-violet-500/15 text-cyan-300">
                                <Sparkles size={30} />
                            </div>

                            <h2 className="text-2xl font-semibold text-white">
                                Ask your knowledge base
                            </h2>

                            <p className="mt-3 max-w-md text-sm leading-6 text-slate-400">
                                Ask questions about your uploaded documents.
                                The assistant retrieves relevant information and
                                generates context-aware answers.
                            </p>

                            <div className="mt-8 grid w-full max-w-2xl gap-3 sm:grid-cols-2">
                                {[
                                    'Summarize the uploaded documents.',
                                    'What are the key policies in the knowledge base?',
                                    'Explain the important information in my documents.',
                                    'Find relationships between the key topics.',
                                ].map((suggestion) => (
                                    <button
                                        key={suggestion}
                                        onClick={() => setQuestion(suggestion)}
                                        className="rounded-xl border border-white/[0.08] bg-[#111c32] p-4 text-left text-sm text-slate-300 transition hover:border-cyan-500/30 hover:bg-cyan-500/[0.05]"
                                    >
                                        <MessageSquare
                                            size={15}
                                            className="mb-3 text-cyan-400"
                                        />
                                        {suggestion}
                                    </button>
                                ))}
                            </div>
                        </div>
                    ) : (
                        <div className="mx-auto max-w-4xl space-y-6">

                            {messages.map((message) => (
                                <ChatMessage
                                    key={message.id}
                                    message={message}
                                    isLastAssistant={
                                        message.id === lastAssistantMessageId
                                    }
                                    isLoading={isLoading}
                                    onCopy={handleCopyAnswer}
                                    onRegenerate={() => handleRegenerate(message.id)}
                                    onFeedback={handleFeedback}
                                />
                            ))}

                            <div ref={messagesEndRef} />
                        </div>
                    )}
                </div>


                {/* ERROR */}
                {error && (
                    <div className="mx-5 mb-3 flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-xs text-red-300">
                        <AlertCircle size={15} />
                        <span className="flex-1">{error}</span>

                        <button
                            onClick={() => setError('')}
                            className="text-red-300 hover:text-white"
                        >
                            <X size={15} />
                        </button>
                    </div>
                )}


                {/* INPUT AREA */}
                <div className="border-t border-white/[0.07] bg-[#0b1528] p-4 sm:px-6">

                    <form
                        onSubmit={handleSendMessage}
                        className="mx-auto max-w-4xl"
                    >
                        <div className="flex items-end gap-3 rounded-2xl border border-white/10 bg-[#111c32] p-3 transition focus-within:border-cyan-500/40">

                            <textarea
                                value={question}
                                onChange={(event) => setQuestion(event.target.value)}
                                onKeyDown={handleInputKeyDown}
                                placeholder="Ask a question about your knowledge base..."
                                rows={1}
                                disabled={isLoading}
                                className="max-h-36 min-h-[44px] flex-1 resize-none bg-transparent px-2 py-3 text-sm text-slate-200 outline-none placeholder:text-slate-500 disabled:opacity-50"
                            />

                            {isLoading ? (
                                <button
                                    type="button"
                                    onClick={handleStopGeneration}
                                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-500 text-white shadow-lg shadow-red-950/30 transition hover:bg-red-600"
                                    title="Stop generation"
                                >
                                    <Square size={17} fill="currentColor" />
                                </button>
                            ) : (
                                <button
                                    type="submit"
                                    disabled={!question.trim()}
                                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-lg shadow-cyan-950/30 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                                    title="Send message"
                                >
                                    <Send size={18} />
                                </button>
                            )}
                        </div>

                        <p className="mt-2 text-center text-[10px] text-slate-600">
                            Press Enter to send · Shift + Enter for a new line
                        </p>
                    </form>
                </div>
            </main>
        </div>
    );
};

export default Chat;
