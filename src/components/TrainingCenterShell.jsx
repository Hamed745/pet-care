import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Building2, GraduationCap, LogOut, RefreshCw } from "lucide-react";
import { useApp } from "../store.jsx";
import { useLanguage } from "../i18n/LanguageContext.jsx";
import { logoutUser } from "../services/authService.js";
import LanguageSwitcher from "./LanguageSwitcher.jsx";
import { ToastStack } from "./ui.jsx";

export default function TrainingCenterShell({ children, toastItems, onDismiss }) {
  const { user, setUser, showToast } = useApp();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const label = (en, ru) => language === "ru" ? ru : en;
  const signOut = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await logoutUser();
      setUser(null);
      navigate("/login", { replace: true });
    } catch {
      showToast(label("Unable to sign out. Try again.", "Не удалось выйти."), "error");
    } finally { setBusy(false); }
  };
  return <div className="min-h-screen bg-stone-50">
    <header className="sticky top-0 z-40 border-b border-stone-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Link to="/training/center" className="inline-flex items-center gap-3 font-extrabold text-ink-900">
          <span className="grid size-10 place-items-center rounded-xl bg-primary-700 text-white"><GraduationCap size={23}/></span>
          <span>PetCare <span className="text-primary-700">{label("Training Center", "Кинологический центр")}</span></span>
        </Link>
        <nav className="flex flex-wrap items-center gap-2 text-sm" aria-label={label("Training center navigation", "Навигация центра")}>
          <Link to="/training/center" className="inline-flex items-center gap-2 rounded-xl bg-primary-50 px-3 py-2 font-bold text-primary-800"><GraduationCap size={16}/>{label("Dashboard", "Кабинет")}</Link>
          <Link to="/providers" className="inline-flex items-center gap-2 rounded-xl px-3 py-2 font-semibold text-ink-700 hover:bg-stone-100"><Building2 size={16}/>{label("Service Providers", "Поставщики услуг")}</Link>
        </nav>
        <div className="flex items-center gap-2">
          <LanguageSwitcher/>
          <span className="hidden max-w-36 truncate text-xs text-ink-600 lg:inline">{user?.name || user?.email}</span>
          <button type="button" onClick={signOut} disabled={busy}
            className="inline-flex items-center gap-2 rounded-xl border border-stone-200 px-3 py-2 text-sm font-bold text-ink-700 hover:bg-stone-50 disabled:opacity-50">
            <LogOut size={16}/>{label("Log out", "Выйти")}
          </button>
        </div>
      </div>
    </header>
    <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6">{children}</main>
    <ToastStack items={toastItems} onDismiss={onDismiss}/>
  </div>;
}
