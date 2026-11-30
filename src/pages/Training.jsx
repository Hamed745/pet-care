import BookingHistoryTabs, { filterBookingHistory, isCurrentBooking } from "../components/BookingHistoryTabs.jsx";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft, ArrowRight, Building2, CalendarCheck2, CalendarDays, CheckCircle2,
  ChevronRight, Clock3, Dog, ExternalLink, MapPin, PhoneCall, Search, ShieldCheck,
  XCircle,
} from "lucide-react";
import { useApp } from "../store.jsx";
import { useLanguage } from "../i18n/LanguageContext.jsx";
import { btn, btn2, card, input } from "../ui.js";
import { trainingCenterApi } from "../services/trainingCenterApi.js";
import { trainingCopy, trainingStatus } from "../features/training/trainingCopy.js";
import BookingConversation from "../components/BookingConversation.jsx";
import PetBookingFields, { petBookingDefaults } from "../components/PetBookingFields.jsx";

const SAMPLE = {
  id: "sample-center",
  name: "Sample Dog Training Center", city: "Moscow", region: "Moscow",
  address: "Sample address (not a real location)", phone: "",
  description: "Illustrative center profile. Meet the team, introduce your dog and discuss suitable training after the assessment.",
  mapUrl: "", preview: true,
};
const sampleKey = (uid) => `petcare:training-preview:${uid}`;
const localDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const isDog = (pet) => String(pet?.type || "").toLowerCase() === "dog";
const isActive = (status) => status === "requested" || status === "confirmed";
const previewPath = (preview) => preview ? "?preview=1" : "";
function PreviewNotice({ copy }) {
  return <p role="note" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold leading-6 text-amber-900">{copy.previewNotice}</p>;
}
function Loading({ copy }) {
  return <p role="status" aria-busy="true" className="py-10 text-center text-sm text-ink-500">{copy.loading}</p>;
}
function StateLabel({ status, copy }) {
  const good = ["approved", "confirmed", "completed"].includes(status);
  const bad = ["declined", "cancelled", "not_accepted", "rejected", "suspended"].includes(status);
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${good ? "bg-green-50 text-green-800" : bad ? "bg-stone-100 text-ink-700" : "bg-amber-50 text-amber-800"}`}>{trainingStatus(copy, status)}</span>;
}
function CenterSymbol({ className = "" }) {
  return <div aria-hidden="true" className={`grid place-items-center rounded-2xl bg-primary-50 text-primary-700 ${className}`}><Building2 size={35} strokeWidth={1.6} /></div>;
}
function CenterCard({ center, copy, preview }) {
  return <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm transition hover:border-primary-200 hover:shadow-md">
    <div className="relative flex h-36 items-center justify-between overflow-hidden bg-gradient-to-br from-primary-50 via-white to-sky-50 px-6">
      <CenterSymbol className="size-20 bg-white/80 shadow-sm" />
      {center.preview && <span className="relative z-10 max-w-36 rounded-lg bg-amber-50 px-2.5 py-1.5 text-right text-[11px] font-bold text-amber-900">{copy.sample}</span>}
      <div className="pointer-events-none absolute -right-8 -top-8 size-32 rounded-full border-[22px] border-primary-100/60" />
    </div>
    <div className="flex flex-1 flex-col p-5">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-primary-700"><MapPin size={14}/>{center.city}</p>
      <h3 className="mt-2 text-lg font-extrabold text-ink-900">{center.name}</h3>
      <p className="mt-2 line-clamp-2 text-sm leading-6 text-ink-500">{center.description || center.address}</p>
      <div className="mt-4 flex items-start gap-2 text-xs leading-5 text-ink-600"><MapPin size={15} className="mt-0.5 shrink-0 text-primary-700"/>{center.address}</div>
      <div className="mt-auto flex items-center justify-between gap-3 pt-5">
        <span className="text-xs font-semibold text-ink-500">{copy.cardCaption}</span>
        <Link className={`${btn} min-h-10 shrink-0 px-3 text-xs`} to={`/training/${encodeURIComponent(center.id)}${previewPath(preview)}`}>{copy.viewCenter}<ArrowRight size={15}/></Link>
      </div>
    </div>
  </article>;
}

export function TrainingDirectory() {
  const { language } = useLanguage();
  const copy = trainingCopy(language);
  const [params] = useSearchParams();
  const preview = params.get("preview") === "1";
  const [centers, setCenters] = useState([]);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("");

  useEffect(() => {
    if (preview) { setCenters([SAMPLE]); setPending(false); setError(""); return; }
    let live = true;
    setPending(true);
    trainingCenterApi.list().then(({ centers: items }) => {
      if (live) { setCenters(Array.isArray(items) ? items : []); setError(""); }
    }).catch((err) => { if (live) setError(err.message); })
      .finally(() => { if (live) setPending(false); });
    return () => { live = false; };
  }, [preview]);

  const cities = useMemo(() => [...new Set(centers.map((center) => center.city).filter(Boolean))].sort(), [centers]);
  const filtered = centers.filter((center) => (!city || center.city === city) &&
    (!query || `${center.name} ${center.city} ${center.region || ""}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())));

  return <main className="pb-12">
    <section className="relative isolate overflow-hidden rounded-3xl border border-primary-100 bg-gradient-to-br from-primary-50 via-white to-stone-50 px-5 py-8 sm:px-9 sm:py-10">
      <div className="pointer-events-none absolute -right-10 -top-10 size-52 rounded-full border-[30px] border-primary-100/50" />
      <div className="relative max-w-3xl">
        <p className="text-xs font-extrabold uppercase tracking-widest text-primary-700">{copy.eyebrow}</p>
        <h1 className="mt-3 max-w-2xl text-3xl font-extrabold leading-tight text-ink-900 sm:text-4xl">{copy.hero}</h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-ink-600 sm:text-base">{copy.subhero}</p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <a href="#training-centers-list" className={btn}>{copy.centersTitle}<ArrowRight size={16}/></a>
          <Link to="/training/visits" className={btn2}>{copy.myVisits}</Link>
        </div>
        <span className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-3 py-2 text-xs font-bold text-primary-800"><ShieldCheck size={15}/>{copy.cardCaption}</span>
      </div>
    </section>

    <section id="training-centers-list" className="mt-9 scroll-mt-24" aria-labelledby="training-list-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 id="training-list-title" className="text-2xl font-extrabold">{copy.centersTitle}</h2><p className="mt-1 text-sm text-ink-500">{copy.centersSubtitle}</p></div>
        {preview && <Link to="/training" className="text-sm font-bold text-primary-700 underline underline-offset-4">{copy.leavePreview}</Link>}
      </div>
      {preview && <div className="mt-4"><PreviewNotice copy={copy}/></div>}
      {pending ? <Loading copy={copy}/> : error ? <div role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{copy.failed} {error}</div> : centers.length === 0 ? <div className="mt-5 rounded-2xl border border-dashed border-stone-200 bg-white px-5 py-12 text-center">
        <CenterSymbol className="mx-auto size-16"/><h3 className="mt-4 text-lg font-extrabold">{copy.empty}</h3><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-ink-500">{copy.emptySub}</p>
        <Link to="/training?preview=1" className={`${btn2} mt-5`}>{copy.preview}<ArrowRight size={16}/></Link>
      </div> : <>
        <div className="mt-5 grid gap-3 rounded-2xl border border-stone-200 bg-white p-3 sm:grid-cols-[minmax(0,1fr)_190px]">
          <label className="relative block"><span className="sr-only">{copy.search}</span><Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-500"/>
            <input type="search" className={`${input} pl-10`} aria-label={copy.search} placeholder={copy.search} value={query} onChange={(event) => setQuery(event.target.value)}/>
          </label>
          <label className="block"><span className="sr-only">{copy.allCities}</span>
            <select aria-label={copy.allCities} className={input} value={city} onChange={(event) => setCity(event.target.value)}><option value="">{copy.allCities}</option>{cities.map((name) => <option key={name} value={name}>{name}</option>)}</select>
          </label>
        </div>
        {filtered.length ? <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{filtered.map((center) => <CenterCard key={center.id} center={center} preview={preview} copy={copy}/>)}</div>
          : <div className="mt-5 rounded-xl border border-stone-200 bg-white p-7 text-center"><p className="font-bold">{copy.noMatches}</p><button type="button" className={`${btn2} mt-3`} onClick={() => { setQuery(""); setCity(""); }}>{copy.clear}</button></div>}
      </>}
    </section>

    <section className="mt-11" aria-labelledby="training-how-title">
      <h2 id="training-how-title" className="text-2xl font-extrabold">{copy.howTitle}</h2>
      <div className="mt-5 grid gap-3 md:grid-cols-3">{[
        [Search, copy.step1, copy.step1Desc],
        [CalendarDays, copy.step2, copy.step2Desc],
        [CalendarCheck2, copy.step3, copy.step3Desc],
      ].map(([Icon, label, description], index) => <div key={label} className={`${card} p-5`}>
        <div className="flex items-center justify-between"><span className="grid size-11 place-items-center rounded-xl bg-primary-50 text-primary-700"><Icon size={21}/></span><span className="text-xs font-extrabold text-primary-500">0{index + 1}</span></div>
        <h3 className="mt-4 font-extrabold">{label}</h3><p className="mt-2 text-sm leading-6 text-ink-500">{description}</p>
      </div>)}</div>
      <p className="mt-5 rounded-xl bg-stone-50 p-4 text-xs leading-6 text-ink-600">{copy.disclaimer}</p>
    </section>
  </main>;
}

export function TrainingCenterDetails() {
  const { id } = useParams();
  const { user, pets } = useApp();
  const { language } = useLanguage();
  const copy = trainingCopy(language);
  const [params] = useSearchParams();
  const preview = params.get("preview") === "1" && id === SAMPLE.id;
  const [center, setCenter] = useState(preview ? SAMPLE : null);
  const [pending, setPending] = useState(!preview);
  const [error, setError] = useState("");
  const [petId, setPetId] = useState("");
  const [petDetails, setPetDetails] = useState(petBookingDefaults(null));
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [note, setNote] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();
  const dogs = pets.filter(isDog);
  const selectedDog = dogs.find(dog => String(dog.id) === petId);

  useEffect(() => {
    if (preview) { setCenter(SAMPLE); setPending(false); return; }
    let active = true;
    setPending(true);
    trainingCenterApi.details(id).then(({ center: item }) => { if (active) { setCenter(item); setError(""); } })
      .catch((err) => { if (active) { setCenter(null); setError(err.message); } })
      .finally(() => { if (active) setPending(false); });
    return () => { active = false; };
  }, [id, preview]);

  const submit = async (event) => {
    event.preventDefault();
    if (!user || !dogs.some((dog) => String(dog.id) === petId) || !agreed) { setError(copy.error); return; }
    setSaving(true); setError("");
    try {
      if (preview) {
        // Preview is account-scoped, local to this tab, and never submits to the real API.
        const key = sampleKey(user.uid);
        const existing = JSON.parse(sessionStorage.getItem(key) || "[]");
        const record = { id: `sample-${Date.now()}`, centerId: SAMPLE.id, centerName: SAMPLE.name, petName: dogs.find((dog) => String(dog.id) === petId).name,
          petId, date, time, note, ...petDetails, petSpecies: "Dog", ownerName: user.name || "", status: "requested", preview: true, createdAt: new Date().toISOString() };
        sessionStorage.setItem(key, JSON.stringify([record, ...existing].slice(0, 25)));
        navigate("/training/visits?preview=1", { state: { success: copy.previewSent } });
      } else {
        await trainingCenterApi.requestVisit(center.id, { petId, date, time, note, ...petDetails });
        navigate("/training/visits", { state: { success: copy.requestSent } });
      }
    } catch (err) { setError(err.message || copy.error); }
    finally { setSaving(false); }
  };

  return <main className="mx-auto max-w-6xl pb-12">
    <Link to={`/training${previewPath(preview)}`} className="mb-5 inline-flex items-center gap-2 text-sm font-bold text-ink-600 hover:text-primary-700"><ArrowLeft size={16}/>{copy.back}</Link>
    {pending && <Loading copy={copy}/>}
    {!pending && !center && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error || copy.failed}</p>}
    {center && <>
      {preview && <div className="mb-5"><PreviewNotice copy={copy}/></div>}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,420px)]">
        <div className="space-y-5">
          <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
            <div className="relative flex h-40 items-center justify-center bg-gradient-to-br from-primary-50 to-sky-50"><CenterSymbol className="size-24 bg-white/80"/></div>
            <div className="p-6">
              <p className="text-xs font-extrabold uppercase tracking-wider text-primary-700">{copy.eyebrow}</p>
              <h1 className="mt-2 text-2xl font-extrabold text-ink-900 sm:text-3xl">{center.name}</h1>
              <p className="mt-2 flex items-center gap-2 text-sm text-ink-500"><MapPin size={16}/>{center.city}{center.region ? ` · ${center.region}` : ""}</p>
              <h2 className="mt-6 font-extrabold">{copy.about}</h2><p className="mt-2 text-sm leading-7 text-ink-600">{center.description}</p>
              <p className="mt-5 rounded-xl border border-primary-100 bg-primary-50 p-4 text-sm font-semibold text-primary-800"><ShieldCheck className="mr-2 inline" size={17}/>{copy.location}</p>
            </div>
          </section>
          <section className={`${card} p-6`}>
            <h2 className="text-lg font-extrabold">{copy.contact}</h2>
            <div className="mt-4 space-y-4 text-sm">
              <div className="flex items-start gap-3"><MapPin size={18} className="mt-0.5 shrink-0 text-primary-700"/><div><strong className="block">{copy.address}</strong><span className="mt-1 block text-ink-600">{center.address}</span></div></div>
              {center.phone && <div className="flex items-start gap-3"><PhoneCall size={18} className="mt-0.5 shrink-0 text-primary-700"/><div><strong className="block">{copy.phone}</strong><a className="mt-1 inline-block text-primary-700 underline" href={`tel:${center.phone.replace(/[^+\d]/g, "")}`}>{center.phone}</a></div></div>}
            </div>
            {center.mapUrl && <a className={`${btn2} mt-5`} href={center.mapUrl} target="_blank" rel="noopener noreferrer">{copy.map}<ExternalLink size={16}/></a>}
          </section>
        </div>
        <section id="training-assessment" className={`${card} h-fit scroll-mt-24 p-5 sm:p-6`}>
          <p className="text-xs font-extrabold uppercase tracking-wider text-primary-700">{copy.cardCaption}</p>
          <h2 className="mt-2 text-xl font-extrabold">{copy.visit}</h2>
          <p className="mt-2 text-sm leading-6 text-ink-500">{copy.visitHelp}</p>
          <p className="mt-4 rounded-xl bg-stone-50 p-3 text-xs leading-6 text-ink-600">{copy.disclaimer}</p>
          {!user ? <div className="mt-5 space-y-3"><p className="font-bold">{copy.signingIn}</p><p className="text-sm text-ink-500">{copy.loginDesc}</p><Link className={btn} to="/login" state={{ from: `/training/${id}${previewPath(preview)}` }}>{copy.login}<ArrowRight size={16}/></Link></div>
            : dogs.length === 0 ? <div className="mt-5 space-y-3"><p className="font-bold">{copy.addDog}</p><p className="text-sm text-ink-500">{copy.addDogDesc}</p><Link className={btn} to="/pets/new">{copy.addDog}<ArrowRight size={16}/></Link></div>
              : <form className="mt-5 space-y-4" onSubmit={submit}>
                <label className="block text-sm font-bold">{copy.selectDog}<select required value={petId} className={`${input} mt-2`} onChange={(event) => { const id = event.target.value; setPetId(id); setPetDetails(petBookingDefaults(dogs.find(dog => String(dog.id) === id))); }}>
                  <option value="">{copy.selectDog}</option>{dogs.map((dog) => <option key={dog.id} value={String(dog.id)}>{dog.name}{dog.breed ? ` · ${dog.breed}` : ""}</option>)}
                </select></label>
                <PetBookingFields pet={selectedDog} value={petDetails} onChange={patch => setPetDetails(old => ({ ...old, ...patch }))} disabled={saving}/>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                  <label className="block text-sm font-bold">{copy.date}<input required type="date" min={localDate()} className={`${input} mt-2`} value={date} onChange={(event) => setDate(event.target.value)}/></label>
                  <label className="block text-sm font-bold">{copy.time}<input required type="time" className={`${input} mt-2`} value={time} onChange={(event) => setTime(event.target.value)}/></label>
                </div>
                <label className="block text-sm font-bold">{copy.note}<textarea rows={3} maxLength={500} className={`${input} mt-2`} value={note} onChange={(event) => setNote(event.target.value)} placeholder={copy.notePlaceholder}/></label>
                <p className="text-xs leading-6 text-ink-500">{copy.documents}</p>
                <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs leading-5"><input required type="checkbox" className="mt-1 accent-primary-700" checked={agreed} onChange={(event) => setAgreed(event.target.checked)}/>{copy.consent}</label>
                {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
                <button disabled={saving || !agreed} type="submit" className={`${btn} w-full`}>{saving ? copy.saving : preview ? copy.previewSubmit : copy.submit}<ArrowRight size={16}/></button>
                {preview && <PreviewNotice copy={copy}/>}
              </form>}
        </section>
      </div>
    </>}
  </main>;
}

export function MyTrainingVisits() {
  const { user } = useApp();
  const { language } = useLanguage();
  const copy = trainingCopy(language);
  const location = useLocation();
  const [params] = useSearchParams();
  const preview = params.get("preview") === "1";
  const [visits, setVisits] = useState([]);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [history, setHistory] = useState(false);
  const visibleVisits = filterBookingHistory(visits, history);

  useEffect(() => {
    if (!user?.uid) { setVisits([]); setPending(false); return; }
    if (preview) {
      try { const value = JSON.parse(sessionStorage.getItem(sampleKey(user.uid)) || "[]"); setVisits(Array.isArray(value) ? value : []); }
      catch { setVisits([]); }
      setPending(false);
      return;
    }
    let live = true;
    setPending(true);
    trainingCenterApi.myVisits().then(({ visits: records }) => { if (live) { setVisits(Array.isArray(records) ? records : []); setError(""); } })
      .catch((err) => { if (live) setError(err.message); })
      .finally(() => { if (live) setPending(false); });
    return () => { live = false; };
  }, [user?.uid, preview]);

  const cancel = async (visit) => {
    setBusyId(visit.id); setError("");
    try {
      if (preview) {
        const updated = visits.map((entry) => entry.id === visit.id ? { ...entry, status: "cancelled" } : entry);
        sessionStorage.setItem(sampleKey(user.uid), JSON.stringify(updated)); setVisits(updated);
      } else {
        const { visit: updated } = await trainingCenterApi.cancelVisit(visit.id);
        setVisits((current) => current.map((entry) => entry.id === updated.id ? updated : entry));
      }
    } catch (err) { setError(err.message); }
    finally { setBusyId(""); }
  };

  return <main className="mx-auto max-w-4xl pb-12">
    <Link className="mb-5 inline-flex items-center gap-2 text-sm font-bold text-ink-600 hover:text-primary-700" to="/training"><ArrowLeft size={16}/>{copy.back}</Link>
    <p className="text-xs font-extrabold uppercase tracking-wider text-primary-700">{copy.eyebrow}</p><h1 className="mt-2 text-3xl font-extrabold">{copy.myVisits}</h1>
    <p className="mt-2 text-sm leading-6 text-ink-500">{copy.disclaimer}</p>
    {preview && <div className="mt-5"><PreviewNotice copy={copy}/></div>}
    {location.state?.success && <p role="status" className="mt-5 rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-semibold text-green-800">{location.state.success}</p>}
    {error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {user && <BookingHistoryTabs items={visits} history={history} onChange={setHistory}/>}
    {!user ? <div className={`${card} mt-5 text-center`}><p>{copy.signingIn}</p><Link className={`${btn} mt-4`} to="/login" state={{ from: "/training/visits" }}>{copy.login}</Link></div>
      : pending ? <Loading copy={copy}/> : visibleVisits.length === 0 ? <div className={`${card} mt-5 p-10 text-center`}><CalendarDays size={28} className="mx-auto text-primary-700"/><h2 className="mt-4 text-lg font-extrabold">{history ? (language === "ru" ? "Нет прошлых записей" : "No past visits") : copy.noVisits}</h2><Link className={`${btn} mt-5`} to={`/training${previewPath(preview)}`}>{copy.browse}<ArrowRight size={16}/></Link></div>
        : <div className="mt-6 grid gap-4">{visibleVisits.map((visit) => <article key={visit.id} className={`${card} p-5 sm:p-6`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="text-lg font-extrabold">{visit.centerName}</h2><p className="mt-1 text-sm text-ink-500"><Dog size={15} className="mr-1 inline"/>{visit.petName}</p></div>
            <StateLabel status={visit.status} copy={copy}/>
          </div>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-600"><span><CalendarDays size={16} className="mr-1 inline text-primary-700"/>{visit.date}</span><span><Clock3 size={16} className="mr-1 inline text-primary-700"/>{visit.time}</span></div>
          {visit.note && <p className="mt-4 rounded-xl bg-stone-50 p-3 text-sm text-ink-600">{visit.note}</p>}
          {visit.decisionNote && <p className="mt-3 rounded-xl bg-primary-50 p-3 text-sm"><strong>{copy.reviewNote}:</strong> {visit.decisionNote}</p>}
          {visit.preview && <p className="mt-3 text-xs font-bold text-amber-800">{copy.previewOnly}</p>}
          <BookingConversation kind="training" bookingId={visit.id} status={visit.status}
            preview={Boolean(visit.preview)} legacyNote={visit.decisionNote || ""}
            lastConversationRole={visit.lastConversationRole}/>
          {isActive(visit.status) && <button type="button" disabled={busyId === visit.id} onClick={() => cancel(visit)} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"><XCircle size={15}/>{busyId === visit.id ? copy.cancelling : copy.cancel}</button>}
        </article>)}</div>}
  </main>;
}
