import { useState } from "react";
import { ArrowUpCircle, LoaderCircle } from "lucide-react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { useI18n } from "../i18n";

const UPDATE_CHECK_INTERVAL = 60 * 60 * 1000;
const MIN_CHECK_INTERVAL = 60 * 1000;

export function UpdateBanner({ beforeUpdate }: { beforeUpdate: () => Promise<boolean> }) {
  const { locale, t } = useI18n();
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState(false);
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      let lastCheck = Date.now();
      const check = () => {
        if (!navigator.onLine || registration.installing || Date.now() - lastCheck < MIN_CHECK_INTERVAL) return;
        lastCheck = Date.now();
        void registration.update().catch(() => undefined);
      };
      window.setInterval(check, UPDATE_CHECK_INTERVAL);
      window.addEventListener("online", check);
      document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
    },
  });

  if (!needRefresh) return null;

  const applyUpdate = async () => {
    setError(false);
    setApplying(true);
    try {
      if (!await beforeUpdate()) {
        setError(true);
        setApplying(false);
        return;
      }
      await updateServiceWorker();
      // The service worker reloads the page when it takes control.
    } catch {
      setError(true);
      setApplying(false);
    }
  };

  const currentBuild = new Date(__APP_BUILD_ID__).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" });
  return <div className="update-banner" role="status" aria-live="polite" data-build-id={__APP_BUILD_ID__}>
    <ArrowUpCircle size={19} aria-hidden="true" />
    <div className="update-banner-copy"><strong>{t("update.available")}</strong><span>{t("update.currentBuild", { version: currentBuild })}</span>{error && <span className="update-banner-error">{t("update.error")}</span>}</div>
    <button type="button" onClick={() => void applyUpdate()} disabled={applying}>{applying ? <><LoaderCircle size={16} className="spin" />{t("update.applying")}</> : t("update.action")}</button>
  </div>;
}
