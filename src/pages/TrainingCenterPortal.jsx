import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft, Building2, CalendarDays, Check, Clock3, ExternalLink,
  MapPin, PhoneCall, RefreshCw, ShieldCheck, UserRound, X,
} from "lucide-react";
import { useApp } from "../store.jsx";
import { useClinicAudience } from "../clinic/ClinicAudienceContext.jsx";
import TrainingCenterApplication from "./TrainingCenterApplication.jsx";
import { useLanguage } from "../i18n/LanguageContext.jsx";
import { trainingCenterApi } from "../services/trainingCenterApi.js";
import { trainingCopy, trainingStatus } from "../features/training/trainingCopy.js";
import { btn, btn2, card, input } from "../ui.js";
import BookingConversation from "../components/BookingConversation.jsx";

function CenterVisitCard({ visit, copy, onDecision, busy }) {
  const [note, setNote] = useState("");
  const actions = visit.status === "requested" ? [["confirmed", copy.confirm], ["declined", copy.decline]]
    : visit.status === "confirmed" ? [["completed", copy.complete], ["not_accepted", copy.notAccepted]] : [];
  return <article className={`${card} p-5`}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h3 className="text-base font-extrabold">{visit.petName} <span className="text-sm font-normal text-ink-500">{visit.petBreed}</span></h3>
        <p className="mt-1 text-xs text-ink-500">{visit.date} · {visit.time}</p></div>
      <span className="rounded-full bg-primary-50 px-3 py-1 text-xs font-bold text-primary-800">{trainingStatus(copy, visit.status)}</span>
    </div>
    {visit.note && <p className="mt-3 rounded-xl bg-stone-50 p-3 text-sm leading-6 text-ink-600">{visit.note}</p>}
    {visit.decisionNote && <p className="mt-3 rounded-xl bg-primary-50 p-3 text-xs text-ink-700">{copy.reviewNote}: {visit.decisionNote}</p>}
    <BookingConversation kind="training" bookingId={visit.id} status={visit.status}
      provider legacyNote={visit.decisionNote || ""} lastConversationRole={visit.lastConversationRole}/>
    {actions.length > 0 && <div className="mt-4 border-t border-stone-100 pt-4">
      <label className="block text-xs font-bold">{copy.decisionNote}<textarea rows={2} maxLength={350} className={`${input} mt-2`} value={note} onChange={(event) => setNote(event.target.value)}/></label>
      <div className="mt-3 flex flex-wrap gap-2">{actions.map(([status, label]) => <button key={status} disabled={busy === visit.id} type="button" className={status === "confirmed" || status === "completed" ? btn : btn2} onClick={() => onDecision(visit.id, status, note)}>{status === "confirmed" || status === "completed" ? <Check size={15}/> : <X size={15}/>} {label}</button>)}</div>
    </div>}
  </article>;
}

export function TrainingCenterPortal() {
  const { user } = useApp();
  const { markTrainingCenter } = useClinicAudience();
  const { language } = useLanguage();
  const copy = trainingCopy(language);
  const [center, setCenter] = useState(null);
  const [visits, setVisits] = useState([]);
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
          {visitsPending ? <p role="status">{copy.loading}</p> : visits.length === 0 ? <div className={`${card} py-10 text-center`}><CalendarDays size={28} className="mx-auto text-primary-700"/><p className="mt-4 font-bold">{copy.noCenterVisits}</p></div>
            : <div className="grid gap-3 md:grid-cols-2">{visits.map((visit) => <CenterVisitCard key={visit.id} visit={visit} copy={copy} onDecision={decision} busy={busy}/>)}</div>}
        </section>}
      </>}
  </main>;
}

export function TrainingCenterAdmin({ embedded = false }) {
  const { language } = useLanguage();
  const copy = trainingCopy(language);
  const [centers, setCenters] = useState([]);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [reasons, setReasons] = useState({});
  const [docPanels, setDocPanels] = useState({});
  const [documents, setDocuments] = useState({});
  const [viewedDocs, setViewedDocs] = useState({});
  const [docBusy, setDocBusy] = useState("");
  const verificationKinds = [["business_registration", copy.businessDoc], ["trainer_qualification", copy.qualificationDoc]];

  const loadDocuments = async (id) => {
    setDocBusy(id); setError("");
    try {
      const result = await trainingCenterApi.adminDocuments(id);
      setDocuments((current) => ({ ...current, [id]: result.documents || [] }));
      setDocPanels((current) => ({ ...current, [id]: true }));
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
  const refresh = useCallback(async () => {
    setPending(true); setError("");
    try {
      const { centers: result } = await trainingCenterApi.adminCenters();
      setCenters(Array.isArray(result) ? result : []);
    } catch (err) { setError(err.message); }
    finally { setPending(false); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const decision = async (id, status) => {
    const reason = (reasons[id] || "").trim();
    if (status === "approved" && !documentsReviewed(id)) { setError(copy.documentsViewed); return; }
    if (status !== "approved" && !reason) { setError(copy.reason); return; }
    setBusy(id); setError(""); setNotice("");
    try {
      const { center } = await trainingCenterApi.reviewCenter(id, status, reason);
      setCenters((current) => current.map((entry) => entry.id === id ? center : entry));
      setNotice(copy.reviewed);
    } catch (err) { setError(err.message); }
    finally { setBusy(""); }
  };

  const ranked = [...centers].sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending"));
  return <main className="mx-auto max-w-5xl space-y-5 pb-12">
    {!embedded && <Link to="/admin" className="inline-flex items-center gap-2 text-sm font-semibold text-primary-700"><ArrowLeft size={16}/>{copy.backAdmin}</Link>}
    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-extrabold uppercase tracking-widest text-primary-700">{copy.eyebrow}</p><h1 className="mt-2 text-3xl font-extrabold">{copy.adminTitle}</h1><p className="mt-2 text-sm text-ink-500">{copy.adminSub}</p></div><button type="button" className={btn2} onClick={refresh}><RefreshCw size={16}/>{copy.refresh}</button></div>
    {notice && <p role="status" className="rounded-xl bg-green-50 p-3 text-sm text-green-800">{notice}</p>}
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {pending ? <p role="status" className="py-8 text-center">{copy.loading}</p> : ranked.length === 0 ? <p className={`${card} py-12 text-center`}>{copy.noAdminCenters}</p>
      : <div className="grid gap-4">{ranked.map((center) => <article key={center.id} className={`${card} p-5 sm:p-6`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h2 className="text-lg font-extrabold">{center.name}</h2><p className="mt-1 text-sm text-ink-600"><MapPin size={15} className="mr-1 inline"/>{center.address}, {center.city}</p><p className="mt-1 text-sm text-ink-500"><PhoneCall size={15} className="mr-1 inline"/>{center.phone} · {center.managerEmail}</p></div>
          <span className="rounded-full bg-primary-50 px-3 py-1 text-xs font-bold text-primary-700">{trainingStatus(copy, center.status)}</span>
        </div>
        {center.description && <p className="mt-3 text-sm leading-6 text-ink-600">{center.description}</p>}
        <div className="mt-4 space-y-2 text-sm text-ink-600">
          <p><strong>{copy.managerName}:</strong> {center.managerName || "—"}</p>
          {center.experienceSummary && <p><strong>{copy.experienceSummary}:</strong> {center.experienceSummary}</p>}
        </div>
        {center.status === "pending" && <section className="mt-4 rounded-xl border border-stone-200 bg-stone-50 p-4">
          <button type="button" disabled={docBusy === center.id}
            onClick={() => loadDocuments(center.id)}
            className={btn2}><ShieldCheck size={16}/>{copy.reviewDocuments}</button>
          {docPanels[center.id] && <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {verificationKinds.map(([kind, label]) => {
              const metadata = documents[center.id]?.find((item) => item.kind === kind)?.metadata;
              const reviewed = Boolean(metadata?.updatedAt && viewedDocs[center.id]?.[kind] === metadata.updatedAt);
              return <div key={kind} className="rounded-lg border border-stone-200 bg-white p-3">
                <p className="text-xs font-bold">{label}</p>
                <p className="mt-1 text-xs text-ink-500">{metadata ? `${Math.ceil(metadata.size / 1024)} KB · ${metadata.scanStatus}` : copy.missingDocument}</p>
                {metadata && <button type="button" disabled={Boolean(docBusy)}
                  className="mt-2 text-xs font-bold text-primary-700 underline underline-offset-4"
                  onClick={() => downloadDocument(center.id, kind)}>
                    {copy.openDocument}{reviewed ? " ✓" : ""}
                  </button>}
              </div>;
            })}
          </div>}
          <p className="mt-3 text-xs text-ink-600">{copy.documentsViewed}</p>
        </section>}
        <label className="mt-4 block text-sm font-bold">{copy.reason}<textarea rows={2} maxLength={350} className={`${input} mt-2`} value={reasons[center.id] || ""} onChange={(event) => setReasons((current) => ({ ...current, [center.id]: event.target.value }))}/></label>
        <div className="mt-3 flex flex-wrap gap-2">
          {center.status === "pending" && <button disabled={busy === center.id || !documentsReviewed(center.id)} onClick={() => decision(center.id, "approved")} className={btn}><Check size={16}/>{copy.approve}</button>}
          {center.status === "pending" && <button disabled={busy === center.id} onClick={() => decision(center.id, "changes_requested")} className={btn2}>{copy.requestChanges}</button>}
          {center.status !== "rejected" && <button disabled={busy === center.id} onClick={() => decision(center.id, "rejected")} className={btn2}><X size={16}/>{copy.reject}</button>}
          {center.status === "approved" && <button disabled={busy === center.id} onClick={() => decision(center.id, "suspended")} className={btn2}><ShieldCheck size={16}/>{copy.suspend}</button>}
        </div>
      </article>)}</div>}
  </main>;
}
