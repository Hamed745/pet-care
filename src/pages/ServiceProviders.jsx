import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Building2, GraduationCap, ShieldCheck, Stethoscope } from "lucide-react";
import { useApp } from "../store.jsx";
import { useLanguage } from "../i18n/LanguageContext.jsx";
import { useClinicAudience } from "../clinic/ClinicAudienceContext.jsx";

export default function ServiceProviders() {
  const { user } = useApp();
  const { language } = useLanguage();
  const { clinic, center, switchWorkspace } = useClinicAudience();
  const navigate = useNavigate();
  const ru = language === "ru";
  const label = (en, russian) => ru ? russian : en;

  const options = [
    {
      role: "clinic", route: "/clinic", icon: Stethoscope,
      name: label("Veterinary Clinic", "Ветеринарная клиника"),
      description: label("Register a clinic, submit required verification documents and manage veterinary appointments after approval.",
        "Зарегистрируйте клинику, отправьте документы и управляйте записями после одобрения."),
      existing: Boolean(clinic),
    },
    {
      role: "training", route: "/training/center", icon: GraduationCap,
      name: label("Dog Training Center", "Кинологический центр"),
      description: label("Register a training center, verify its business and qualifications, and manage initial assessment visits.",
        "Зарегистрируйте центр, подтвердите сведения и управляйте заявками на первичные встречи."),
      existing: Boolean(center),
    },
  ];

  const open = (option) => {
    switchWorkspace(option.role);
    navigate(option.route);
  };

  return <main className="mx-auto max-w-5xl space-y-7 pb-12">
    <section className="rounded-3xl border border-primary-100 bg-gradient-to-br from-primary-50 via-white to-stone-50 px-6 py-9 sm:px-10">
      <span className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-primary-700"><Building2 size={16}/>{label("PETCARE FOR PARTNERS", "PETCARE ДЛЯ ПАРТНЁРОВ")}</span>
      <h1 className="mt-3 text-3xl font-extrabold text-ink-900 sm:text-4xl">{label("Service Providers", "Поставщикам услуг")}</h1>
      <p className="mt-3 max-w-2xl text-sm leading-7 text-ink-600">{label("Choose the service you want to manage. Both journeys use your PetCare account, and approval is always handled by the PetCare administration.",
        "Выберите вид услуг. В обоих случаях используется ваш аккаунт PetCare, а публикацию подтверждает администрация.")}</p>
      <span className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-3 py-2 text-xs font-semibold text-primary-800"><ShieldCheck size={15}/>{label("Verification before public listing", "Публикация только после проверки")}</span>
    </section>
    <div className="grid gap-5 sm:grid-cols-2">
      {options.map((option) => <article key={option.role} className="flex h-full flex-col rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <span className="grid size-14 place-items-center rounded-2xl bg-primary-50 text-primary-700"><option.icon size={29}/></span>
        <h2 className="mt-5 text-xl font-extrabold">{option.name}</h2>
        <p className="mt-3 flex-1 text-sm leading-7 text-ink-600">{option.description}</p>
        {user ? <button onClick={() => open(option)} className="mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary-700 px-5 py-3 text-sm font-bold text-white hover:bg-primary-800">
            {option.existing ? label("Open workspace", "Открыть кабинет") : label("Start registration", "Начать регистрацию")}<ArrowRight size={17}/>
          </button> : <Link to={`/register?next=${encodeURIComponent(option.route)}`} className="mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary-700 px-5 py-3 text-sm font-bold text-white hover:bg-primary-800">
            {label("Create account", "Создать аккаунт")}<ArrowRight size={17}/>
          </Link>}
      </article>)}
    </div>
    {user && <div className="text-center">
      <button type="button" onClick={() => { switchWorkspace("owner"); navigate("/"); }}
        className="rounded-xl border border-stone-200 bg-white px-5 py-3 text-sm font-bold text-primary-700 hover:bg-primary-50">
        {label("Continue as Pet Owner", "Продолжить как владелец питомца")}
      </button>
    </div>}
    {!user && <p className="text-center text-sm text-ink-600">{label("Already registered?", "Уже есть аккаунт?")} <Link className="font-bold text-primary-700 underline underline-offset-4" to="/login" state={{ from: "/providers" }}>{label("Sign in and choose a service", "Войдите и выберите услугу")}</Link></p>}
  </main>;
}
