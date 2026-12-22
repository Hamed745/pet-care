import ProviderApprovalTable from "../admin/ProviderApprovalTable.jsx";
import BookingHistoryTabs, { filterBookingHistory, isCurrentBooking } from "../components/BookingHistoryTabs.jsx";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Building2, CalendarDays, Check, Clock3, ExternalLink,
  RefreshCw, ShieldCheck, UserRound, X,
} from "lucide-react";
import { useApp } from "../store.jsx";
import { useClinicAudience } from "../clinic/ClinicAudienceContext.jsx";
import TrainingCenterApplication from "./TrainingCenterApplication.jsx";
import { useLanguage } from "../i18n/LanguageContext.jsx";
import { trainingCenterApi } from "../services/trainingCenterApi.js";
import { trainingCopy, trainingStatus } from "../features/training/trainingCopy.js";
import { btn, btn2, card, input } from "../ui.js";
import BookingConversation from "../components/BookingConversation.jsx";
import ProviderBookingCard from "../components/ProviderBookingCard.jsx";

function CenterVisitCard({ visit, copy, onDecision, busy }) {
  const [note, setNote] = useState("");
  const actions = visit.status === "requested" ? [["confirmed", copy.confirm], ["declined", copy.decline]]
    : visit.status === "confirmed" ? [["completed", copy.complete], ["not_accepted", copy.notAccepted]] : [];
  return <ProviderBookingCard booking={visit} kind="training" statusLabel={trainingStatus(copy, visit.status)}>
    <BookingConversation kind="training" bookingId={visit.id} status={visit.status}
      provider initialExpanded ownerName={visit.ownerName} legacyNote={visit.decisionNote || ""} lastConversationRole={visit.lastConversationRole}/>
    {actions.length > 0 && <div className="mt-4 border-t border-stone-100 pt-4">
      <label className="block text-xs font-bold">{copy.decisionNote}<textarea rows={2} maxLength={350} className={`${input} mt-2`} value={note} onChange={(event) => setNote(event.target.value)}/></label>
      <div className="mt-3 flex flex-wrap gap-2">{actions.map(([status, label]) => <button key={status} disabled={busy === visit.id} type="button" className={status === "confirmed" || status === "completed" ? btn : btn2} onClick={() => onDecision(visit.id, status, note)}>{status === "confirmed" || status === "completed" ? <Check size={15}/> : <X size={15}/>} {label}</button>)}</div>
    </div>}
  </ProviderBookingCard>;
}

export function TrainingCenterPortal() {
  const { user } = useApp();
  const { markTrainingCenter } = useClinicAudience();
  const { language } = useLanguage();
  const copy = trainingCopy(language);
  const [center, setCenter] = useState(null);
  const [visits, setVisits] = useState([]);
  const [history, setHistory] = useState(false);
  const visibleVisits = filterBookingHistory(visits, history);
  const [pending, setPending] = useState(true);
  const [visitsPending, setVisitsPending] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [editing, setEditing] = useState(false);

  const refresh = useCallback(async () => {
    if (!user?.uid) { setCenter(null); setVisits([]); setPending(false); return; }
    setPending(true); setError("");
    try {
      const { center: found } = await trainingCenterApi.myCenter();
      setCenter(found); setEditing(false);
      if (found?.status === "approved") {
        setVisitsPending(true);
        const { visits: items } = await trainingCenterApi.centerVisits();
        setVisits(Array.isArray(items) ? items : []);
      } else setVisits([]);
    } catch (err) { setError(err.message); }
    finally { setPending(false); setVisitsPending(false); }
  }, [user?.uid]);

  useEffect(() => { refresh(); }, [refresh]);

  const decision = async (id, status, note) => {
    setBusy(id); setError("");
    try {
      const { visit } = await trainingCenterApi.decideVisit(id, status, note);
      setVisits((current) => current.map((entry) => entry.id === visit.id ? visit : entry));
    } catch (err) { setError(err.message); }
    finally { setBusy(""); }
  };

  return <main className="mx-auto max-w-5xl space-y-6 pb-12">
    <header className="rounded-3xl border border-primary-100 bg-gradient-to-br from-primary-50 to-white px-6 py-8">
      <p className="text-xs font-extrabold uppercase tracking-wider text-primary-700">{copy.eyebrow}</p>
      <h1 className="mt-2 text-3xl font-extrabold">{copy.centerPortal}</h1>
      <p className="mt-2 text-sm leading-7 text-ink-600">{copy.portalSub}</p>
    </header>
    {!user ? <section className={card}><p className="text-sm">{copy.centerLogin}</p><Link className={`${btn} mt-4`} to="/login" state={{ from: "/training/center" }}>{copy.login}</Link></section>
      : pending ? <p role="status" className="py-10 text-center text-sm text-ink-500">{copy.loading}</p> : <>
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
        {(!center || ["draft", "rejected", "changes_requested"].includes(center.status) || editing) &&
          <TrainingCenterApplication key={center?.status || "new"} center={center} copy={copy}
            onSaved={(updated) => { setCenter(updated); markTrainingCenter(updated); setEditing(false); setVisits([]); }}
            onCancel={editing ? () => setEditing(false) : undefined}/>}
        {center && !editing && <section className={`${card} p-5 sm:p-6`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><p className="text-xs font-extrabold uppercase tracking-wider text-primary-700">{copy.managedStatus}</p><h2 className="mt-2 text-xl font-extrabold">{center.name}</h2><p className="mt-1 text-sm text-ink-500">{center.address} · {center.city}</p></div>
            <span className="rounded-full bg-primary-50 px-3 py-1.5 text-xs font-bold text-primary-700">{trainingStatus(copy, center.status)}</span>
          </div>
          {center.reviewReason && <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{center.reviewReason}</p>}
          {center.status === "pending" && <p className="mt-4 text-sm text-ink-600">{copy.pendingDesc}</p>}
          {center.status === "approved" && <div className="mt-4 flex flex-wrap gap-2"><button type="button" className={btn2} onClick={() => setEditing(true)}>{copy.editProfile}</button><Link className={btn2} to={`/training/${center.id}`}>{copy.viewCenter}<ExternalLink size={15}/></Link></div>}
          <button type="button" className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-primary-700 hover:underline" onClick={refresh}><RefreshCw size={15}/>{copy.refresh}</button>
        </section>}
        {center?.status === "approved" && !editing && <section className="space-y-4">
          <div><h2 className="text-xl font-extrabold">{copy.currentVisits}</h2><p className="mt-1 text-sm text-ink-500">{copy.disclaimer}</p></div>
          <BookingHistoryTabs items={visits} history={history} onChange={setHistory}/>
          {visitsPending ? <p role="status">{copy.loading}</p> : visibleVisits.length === 0 ? <div className={`${card} py-10 text-center`}><CalendarDays size={28} className="mx-auto text-primary-700"/><p className="mt-4 font-bold">{history ? (language === "ru" ? "Нет прошлых записей" : "No past visits") : copy.noCenterVisits}</p></div>
            : <div className="grid gap-3">{visibleVisits.map((visit) => <CenterVisitCard key={visit.id} visit={visit} copy={copy} onDecision={decision} busy={busy}/>)}</div>}
        </section>}
      </>}
  </main>;
}

export function TrainingCenterAdmin({ refreshKey = 0 }) {
  const { language } = useLanguage();
  const copy = trainingCopy(language);
  const [centers, setCenters] = useState([]);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState(null);
  useEffect(() => {
    let active = true;
    setPending(true);
    setError("");
    setNotice("");
    setSelected(null);
    trainingCenterApi.adminCenters()
      .then(({ centers: result }) => {
        if (active) setCenters(Array.isArray(result) ? result : []);
      })
      .catch(err => { if (active) setError(err.message); })
      .finally(() => { if (active) setPending(false); });
    return () => { active = false; };
  }, [refreshKey]);

  const ranked = [...centers].sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending"));
  return <section className="pa-card">
    {notice && <p role="status" className="pa-alert pa-ok">{notice}</p>}
    {error ? <p role="alert" className="pa-alert pa-error">{error}</p>
      : pending ? <p role="status" className="pa-muted">{copy.loading}</p>
      : <ProviderApprovalTable training items={ranked} language={language}
          onReview={item => { setNotice(""); setSelected(item); }}/>}
    {selected && <CenterReview key={selected.id} center={selected} language={language}
      onClose={() => setSelected(null)}
      onReviewed={updated => {
        setCenters(current => current.map(item => item.id === updated.id ? updated : item));
        setSelected(null);
        setNotice(copy.reviewed);
      }}/>}
  </section>;
}

function CenterReview({ center, language, onClose, onReviewed }) {
  const copy = trainingCopy(language);
  const tr = (en, ru) => language === "ru" ? ru : en;
  const [error, setError] = useState("");
  const [reasonText, setReasonText] = useState("");
  const [busy, setBusy] = useState("");
  const [documents, setDocuments] = useState({});
  const [viewedDocs, setViewedDocs] = useState({});
  const [docBusy, setDocBusy] = useState("");
  const verificationKinds = [["business_registration", copy.businessDoc], ["trainer_qualification", copy.qualificationDoc]];
  const locked = Boolean(busy || docBusy);
  const close = () => { if (!locked) onClose(); };
  useEffect(() => {
    const handleKey = event => { if (event.key === "Escape" && !locked) onClose(); };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [locked, onClose]);

  const loadDocuments = async (id) => {
    setDocBusy(id); setError("");
    try {
      const result = await trainingCenterApi.adminDocuments(id);
      setDocuments((current) => ({ ...current, [id]: result.documents || [] }));
    } catch (err) { setError(err.message); }
    finally { setDocBusy(""); }
  };
  const downloadDocument = async (id, kind) => {
    setDocBusy(`${id}:${kind}`); setError("");
    try {
      const blob = await trainingCenterApi.adminDownloadDocument(id, kind);
      if (!["application/pdf", "image/jpeg", "image/png"].includes(blob.type)) throw new Error(copy.uploadError);
      const extension = blob.type === "application/pdf" ? "pdf" : blob.type === "image/jpeg" ? "jpg" : "png";
      const url = URL.createObjectURL(blob);
      try {
        const a = document.createElement("a");
        a.href = url; a.download = `training-${kind}.${extension}`;
        document.body.appendChild(a); a.click(); a.remove();
      } finally { window.setTimeout(() => URL.revokeObjectURL(url), 2000); }
      const stamp = documents[id]?.find((item) => item.kind === kind)?.metadata?.updatedAt;
      if (stamp) setViewedDocs((current) => ({
        ...current, [id]: { ...current[id], [kind]: stamp },
      }));
    } catch (err) { setError(err.message); }
    finally { setDocBusy(""); }
  };
  const documentsReviewed = (id) => verificationKinds.every(([kind]) => {
    const stamp = documents[id]?.find((item) => item.kind === kind)?.metadata?.updatedAt;
    return Boolean(stamp && viewedDocs[id]?.[kind] === stamp);
  });
  const decision = async (id, status) => {
    const reason = reasonText.trim();
    if (status === "approved" && !documentsReviewed(id)) { setError(copy.documentsViewed); return; }
    if (status !== "approved" && !reason) { setError(copy.reason); return; }
    setBusy(id); setError("");
    try {
      const { center } = await trainingCenterApi.reviewCenter(id, status, reason);
      onReviewed(center);
    } catch (err) { setError(err.message); }
    finally { setBusy(""); }
  };

  const actions = <>
    <label className="pa-form-field mt-3">{copy.reason}
      <textarea rows={2} maxLength={350} value={reasonText} onChange={event => setReasonText(event.target.value)}/>
    </label>
    <div className="pa-modal-actions flex-wrap">
      {center.status === "pending" && <button type="button" className="pa-outline-button" disabled={locked}
        onClick={() => decision(center.id, "changes_requested")}>{copy.requestChanges}</button>}
      <button type="button" className="pa-outline-button" disabled={locked}
        onClick={() => decision(center.id, "rejected")}>{copy.reject}</button>
      {center.status === "approved" && <button type="button" className="pa-outline-button" disabled={locked}
        onClick={() => decision(center.id, "suspended")}>{copy.suspend}</button>}
      {center.status === "pending" && <button type="button" className="pa-primary-button"
        disabled={locked || !documentsReviewed(center.id)}
        onClick={() => decision(center.id, "approved")}>{copy.approve}</button>}
    </div>
  </>;

  return <div className="pa-modal-backdrop" role="presentation"
    onMouseDown={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="pa-modal" role="dialog" aria-modal="true" aria-labelledby="center-review-title">
      <div className="pa-modal-header">
        <h2 id="center-review-title">{center.name || copy.adminTitle}</h2>
        <button type="button" autoFocus aria-label={tr("Close", "Закрыть")} disabled={locked} onClick={close}><X size={19}/></button>
      </div>
      <div className="space-y-2 break-words text-sm">
        <p><strong>{copy.managerName}</strong> {[center.managerName, center.managerEmail].filter(Boolean).join(" · ") || "—"}</p>
        <p><strong>{copy.addressField}</strong> {[center.address, center.city, center.region].filter(Boolean).join(", ") || "—"}</p>
        <p><strong>{copy.phoneField}</strong> {center.phone || "—"}</p>
        {center.mapUrl?.startsWith("https://") && <a className="underline" href={center.mapUrl} target="_blank" rel="noopener noreferrer">{tr("Open location", "Открыть на карте")}</a>}
        {center.description && <p>{center.description}</p>}
        {center.experienceSummary && <p><strong>{copy.experienceSummary}</strong> {center.experienceSummary}</p>}
        <p><strong>{copy.statusTitle}</strong> {trainingStatus(copy, center.status)}</p>
        {center.reviewReason && <p><strong>{tr("Last feedback", "Последний комментарий")}</strong> {center.reviewReason}</p>}
      </div>
        <section className="mt-4 rounded-xl border border-stone-200 bg-stone-50 p-4">
          <button type="button" disabled={locked}
            onClick={() => loadDocuments(center.id)}
            className="pa-outline-button"><ShieldCheck size={16}/>{copy.reviewDocuments}</button>
          {documents[center.id] && <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {verificationKinds.map(([kind, label]) => {
              const metadata = documents[center.id]?.find((item) => item.kind === kind)?.metadata;
              const reviewed = Boolean(metadata?.updatedAt && viewedDocs[center.id]?.[kind] === metadata.updatedAt);
              return <div key={kind} className="rounded-lg border border-stone-200 bg-white p-3">
                <p className="text-xs font-bold">{label}</p>
                <p className="mt-1 text-xs text-ink-500">{metadata ? `${Math.ceil(metadata.size / 1024)} KB · ${metadata.scanStatus}` : copy.missingDocument}</p>
                {metadata && <button type="button" disabled={locked}
                  className="mt-2 text-xs font-bold text-primary-700 underline underline-offset-4"
                  onClick={() => downloadDocument(center.id, kind)}>
                    {copy.openDocument}{reviewed ? " ✓" : ""}
                  </button>}
              </div>;
            })}
          </div>}
          {center.status === "pending" && <p className="pa-muted">{copy.documentsViewed}</p>}
        </section>
      {error && <p role="alert" className="pa-alert pa-error">{error}</p>}
      {center.status === "pending" ? actions : center.status !== "rejected" &&
        <details className="mt-3 rounded-xl border border-stone-200 p-3">
          <summary className="cursor-pointer text-xs font-semibold">{tr("Advanced center status actions", "Дополнительные действия со статусом центра")}</summary>
          {actions}
        </details>}
      <div className="pa-modal-actions">
        <button type="button" disabled={locked} className="pa-outline-button" onClick={close}>{tr("Close", "Закрыть")}</button>
      </div>
    </div>
  </div>;
}
