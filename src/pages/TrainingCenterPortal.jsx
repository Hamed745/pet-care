import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft, Building2, CalendarDays, Check, Clock3, ExternalLink,
  MapPin, PhoneCall, RefreshCw, ShieldCheck, UserRound, X,
} from "lucide-react";
import { useApp } from "../store.jsx";
import { useLanguage } from "../i18n/LanguageContext.jsx";
import { trainingCenterApi } from "../services/trainingCenterApi.js";
import { trainingCopy, trainingStatus } from "../features/training/trainingCopy.js";
import { btn, btn2, card, input } from "../ui.js";

const FIELDS = [
  ["name", "name", 120, true],
  ["city", "cityField", 100, true],
  ["region", "region", 100, false],
  ["address", "addressField", 250, true],
  ["phone", "phoneField", 32, true],
  ["description", "description", 650, false],
  ["mapUrl", "mapLink", 500, false],
];
const emptyCenter = () => Object.fromEntries(FIELDS.map(([key]) => [key, ""]));

function CenterForm({ center, copy, onSaved, onCancel }) {
  const [form, setForm] = useState(() => Object.fromEntries(FIELDS.map(([key]) => [key, center?.[key] || ""])));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const isEdit = Boolean(center);

  const submit = async (event) => {
    event.preventDefault(); setError(""); setSaving(true);
    try {
      const result = isEdit && center.status !== "rejected"
        ? await trainingCenterApi.updateCenter(form)
        : await trainingCenterApi.apply(form);
      onSaved(result.center);
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  return <form className={`${card} space-y-5 p-5 sm:p-7`} onSubmit={submit}>
    <div><p className="text-xs font-extrabold uppercase tracking-wider text-primary-700">{copy.eyebrow}</p><h2 className="mt-2 text-xl font-extrabold">{isEdit ? copy.editProfile : copy.register}</h2><p className="mt-2 text-sm leading-6 text-ink-500">{copy.adminReview}</p></div>
    {isEdit && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-6 text-amber-900">{copy.editWarning}</p>}
    <div className="grid gap-4 sm:grid-cols-2">{FIELDS.map(([key, label, maxLength, required]) => <label key={key} className={`block text-sm font-bold ${key === "description" || key === "mapUrl" ? "sm:col-span-2" : ""}`}>
      {copy[label]}{key === "description" ? <textarea rows={3} maxLength={maxLength} className={`${input} mt-2`} value={form[key]} onChange={(e) => setForm((current) => ({ ...current, [key]: e.target.value }))}/>
        : <input required={required} type={key === "phone" ? "tel" : key === "mapUrl" ? "url" : "text"} maxLength={maxLength} className={`${input} mt-2`} value={form[key]} onChange={(e) => setForm((current) => ({ ...current, [key]: e.target.value }))} />}
    </label>)}</div>
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    <div className="flex flex-wrap gap-3"><button className={btn} type="submit" disabled={saving}><ShieldCheck size={16}/>{saving ? copy.saving : isEdit ? copy.saveProfile : copy.submitCenter}</button>{onCancel && <button type="button" className={btn2} onClick={onCancel}>{copy.back}</button>}</div>
  </form>;
}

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
    {actions.length > 0 && <div className="mt-4 border-t border-stone-100 pt-4">
      <label className="block text-xs font-bold">{copy.decisionNote}<textarea rows={2} maxLength={350} className={`${input} mt-2`} value={note} onChange={(event) => setNote(event.target.value)}/></label>
      <div className="mt-3 flex flex-wrap gap-2">{actions.map(([status, label]) => <button key={status} disabled={busy === visit.id} type="button" className={status === "confirmed" || status === "completed" ? btn : btn2} onClick={() => onDecision(visit.id, status, note)}>{status === "confirmed" || status === "completed" ? <Check size={15}/> : <X size={15}/>} {label}</button>)}</div>
    </div>}
  </article>;
}

export function TrainingCenterPortal() {
  const { user } = useApp();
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
        {(!center || center.status === "rejected" || editing) && <CenterForm key={center?.status || "new"} center={center} copy={copy} onSaved={(updated) => { setCenter(updated); setEditing(false); setVisits([]); }} onCancel={editing ? () => setEditing(false) : undefined}/>}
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

export function TrainingCenterAdmin() {
  const { language } = useLanguage();
  const copy = trainingCopy(language);
  const [centers, setCenters] = useState([]);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [reasons, setReasons] = useState({});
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
    <Link to="/admin" className="inline-flex items-center gap-2 text-sm font-semibold text-primary-700"><ArrowLeft size={16}/>{copy.backAdmin}</Link>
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
        <label className="mt-4 block text-sm font-bold">{copy.reason}<textarea rows={2} maxLength={350} className={`${input} mt-2`} value={reasons[center.id] || ""} onChange={(event) => setReasons((current) => ({ ...current, [center.id]: event.target.value }))}/></label>
        <div className="mt-3 flex flex-wrap gap-2">
          {center.status === "pending" && <button disabled={busy === center.id} onClick={() => decision(center.id, "approved")} className={btn}><Check size={16}/>{copy.approve}</button>}
          {center.status !== "rejected" && <button disabled={busy === center.id} onClick={() => decision(center.id, "rejected")} className={btn2}><X size={16}/>{copy.reject}</button>}
          {center.status === "approved" && <button disabled={busy === center.id} onClick={() => decision(center.id, "suspended")} className={btn2}><ShieldCheck size={16}/>{copy.suspend}</button>}
        </div>
      </article>)}</div>}
  </main>;
}
