import { isNegotiatingBooking } from "./BookingHistoryTabs.jsx";
import { ProviderBookingReadContext } from "./ProviderBookingCard.jsx";
import { useCallback, useEffect, useState, useContext } from "react";
import { MessageCircle, RefreshCw, Send } from "lucide-react";
import { bookingConversationApi } from "../services/bookingConversationApi.js";
import { useLanguage } from "../i18n/LanguageContext.jsx";

const ALLOWED_STATES = {
  clinic: ["pending"],
  training: ["requested"],
};

const textByLanguage = {
  en: {
    show: "Messages & replies", hide: "Hide conversation", refresh: "Refresh messages",
    title: "Booking conversation", empty: "No messages yet. Ask the other person a question here.",
    owner: "Pet owner", providerClinic: "Clinic", providerTraining: "Training center",
    reply: "Write a reply or question", placeholder: "Type your message…",
    submit: "Send message", sending: "Sending…", loading: "Loading messages…",
    readOnly: "This booking is closed. Previous messages can still be read.",
    legacy: "Previous note from the center",
    preview: "Real booking messages are not available in sample preview.",
    rules: "Messages are visible only to you and the booking provider. Do not send payment or identity documents.",
    latestOwner: "Owner's latest reply", latestProvider: "Provider's latest reply",
  },
  ru: {
    show: "Сообщения и ответы", hide: "Скрыть переписку", refresh: "Обновить сообщения",
    title: "Переписка по записи", empty: "Пока нет сообщений. Задайте вопрос другой стороне.",
    owner: "Владелец питомца", providerClinic: "Клиника", providerTraining: "Кинологический центр",
    reply: "Напишите ответ или вопрос", placeholder: "Ваше сообщение…",
    submit: "Отправить", sending: "Отправка…", loading: "Загружаем сообщения…",
    readOnly: "Запись закрыта. Переписку можно посмотреть, но отвечать уже нельзя.",
    legacy: "Предыдущее примечание центра",
    preview: "В демоверсии переписка с реальным центром недоступна.",
    rules: "Сообщения видите только вы и организация. Не отправляйте платёжные данные и документы.",
    latestOwner: "Последний ответ владельца", latestProvider: "Последний ответ организации",
  },
};

// Do not mount conversation effects or controls once a booking is confirmed or closed.
export default function BookingConversation(props) {
  if (!isNegotiatingBooking(props.kind, props.status)) return null;
  return <NegotiatingConversation key={props.kind + ":" + props.bookingId} {...props}/>;
}

function NegotiatingConversation({
  kind, bookingId, status, preview = false, provider = false,
  legacyNote = "", lastConversationRole = null, initialExpanded = false, ownerName = "",
}) {
  const { language } = useLanguage();
  const copy = language === "ru" ? textByLanguage.ru : textByLanguage.en;
  const [expanded, setExpanded] = useState(initialExpanded);
  const onRead = useContext(ProviderBookingReadContext);
  const [messages, setMessages] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const providerLabel = kind === "clinic" ? copy.providerClinic : copy.providerTraining;
  const serverOpen = open && (ALLOWED_STATES[kind]?.includes(status) || false);

  const refresh = useCallback(async () => {
    if (preview || !bookingId) return;
    setLoading(true);
    setError("");
    try {
      const result = await bookingConversationApi.list(kind, bookingId);
      setMessages(Array.isArray(result.messages) ? result.messages : []);
      setOpen(result.open === true);
    } catch (cause) {
      setOpen(false);
      setError(cause.message || "Unable to load messages.");
    } finally {
      setLoading(false);
    }
  }, [preview, kind, bookingId]);

  useEffect(() => {
    if (!expanded || preview) return;
    let active = true;
    setLoading(true);
    setError("");
    bookingConversationApi.list(kind, bookingId).then((result) => {
      if (!active) return;
      setMessages(Array.isArray(result.messages) ? result.messages : []);
      setOpen(result.open === true);
    }).catch((cause) => {
      if (active) { setOpen(false); setError(cause.message || "Unable to load messages."); }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [expanded, kind, bookingId, preview]);

  useEffect(() => {
    if (!provider || !onRead || !expanded || preview || loading || !messages.length) return;
    const sequence = Math.max(0, ...messages.map(message => Number(message.sequence || 0)));
    if (!sequence) return;
    let active = true;
    bookingConversationApi.markRead(kind, bookingId, sequence).then(result => {
      if (active) onRead(previous => Math.max(previous, Number(result.providerReadSequence || 0)));
    }).catch(() => {}); // A failed receipt keeps the new-reply indicator visible.
    return () => { active = false; };
  }, [provider, onRead, expanded, preview, loading, messages, kind, bookingId]);

  const send = async (event) => {
    event.preventDefault();
    if (!draft.trim() || sending || !serverOpen) return;
    setSending(true);
    setError("");
    try {
      await bookingConversationApi.send(kind, bookingId, draft.trim());
      setDraft("");
      await refresh();
    } catch (cause) {
      setError(cause.message || "Unable to send message.");
    } finally {
      setSending(false);
    }
  };

  const hint = lastConversationRole === (provider ? "owner" : "provider") ?
    (provider ? copy.latestOwner : copy.latestProvider) : "";

  return <section className="mt-4 border-t border-stone-200 pt-3" aria-label={copy.title}>
    <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
      className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-primary-100 bg-primary-50 px-3 py-2 text-sm font-bold text-primary-800 hover:bg-primary-100">
      <MessageCircle size={16}/>
      {expanded ? copy.hide : copy.show}
      {!expanded && hint && <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold">{hint}</span>}
    </button>
    {expanded && <div className="mt-3 rounded-xl border border-stone-200 bg-stone-50 p-3 sm:p-4">
      {preview ? <p className="text-sm text-ink-600">{copy.preview}</p> : <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-extrabold text-ink-900">{copy.title}</h4>
          <button type="button" onClick={refresh} disabled={loading || sending}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-primary-700 disabled:opacity-50">
            <RefreshCw size={14}/>{copy.refresh}
          </button>
        </div>
        {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-800">{error}</p>}
        {loading && <p role="status" className="mt-3 text-xs text-ink-500">{copy.loading}</p>}
        {legacyNote && <div className="mt-3 rounded-lg border border-primary-100 bg-primary-50 p-3">
          <p className="text-xs font-bold text-primary-700">{copy.legacy}</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink-800">{legacyNote}</p>
        </div>}
        <div className="mt-3 max-h-80 space-y-2 overflow-y-auto" aria-live="polite">
          {messages.length === 0 && !legacyNote && !loading && !error && serverOpen && <p className="text-xs leading-6 text-ink-500">{copy.empty}</p>}
          {messages.map((message) => {
            const mine = provider ? message.role === "provider" : message.role === "owner";
            return <div key={message.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[92%] rounded-xl px-3 py-2 ${mine ? "bg-primary-100 text-ink-900" : "border border-stone-200 bg-white text-ink-800"}`}>
                <p className="text-[11px] font-extrabold">{message.role === "owner" ? (ownerName || copy.owner) : providerLabel}</p>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6">{message.text}</p>
                {message.createdAt && <time className="mt-1 block text-[10px] text-ink-500" dateTime={message.createdAt}>
                  {new Date(message.createdAt).toLocaleString(language === "ru" ? "ru-RU" : "en-GB")}
                </time>}
              </div>
            </div>;
          })}
        </div>
        {serverOpen && !error ? <form onSubmit={send} className="mt-4 space-y-2">
          <label htmlFor={`reply-${kind}-${bookingId}`} className="block text-xs font-bold text-ink-800">{copy.reply}</label>
          <textarea id={`reply-${kind}-${bookingId}`} rows={3} maxLength={1000} required
            className="w-full rounded-xl border border-stone-200 bg-white p-3 text-sm outline-none focus:border-primary-600"
            placeholder={copy.placeholder} value={draft}
            onChange={(event) => setDraft(event.target.value)}/>
          <button type="submit" disabled={sending || loading || !draft.trim()}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-primary-700 px-4 py-2 text-sm font-bold text-white hover:bg-primary-800 disabled:opacity-50">
            <Send size={15}/>{sending ? copy.sending : copy.submit}
          </button>
          <p className="text-xs leading-5 text-ink-500">{copy.rules}</p>
        </form> : !error && !loading && <p className="mt-3 rounded-lg bg-stone-100 p-3 text-xs text-ink-600">{copy.readOnly}</p>}
      </>}
    </div>}
  </section>;
}
