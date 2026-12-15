import { startHealth } from "./lib/health";
import { startHeartRate } from "./lib/heartRate";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import App from "./App";
import { loadTranslations } from "./i18n";
import { startCrashLog } from "./lib/crashLog";

startCrashLog();
import { ErrorBoundary } from "./components/ErrorBoundary";
import { getState, hydrate } from "./lib/store";
import { applyLook, applyTheme, platform } from "./lib/platform";
import { startNativeServices } from "./lib/native";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/800.css";
import "@fontsource/unbounded/600.css";
import "@fontsource/unbounded/700.css";
import "@fontsource/space-grotesk/500.css";
import "@fontsource/space-grotesk/700.css";
import "./styles.css";

document.documentElement.dataset.platform = platform;

if (platform === "web" && import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}

// Restore saved data (and the Malay or Chinese words, if chosen) before the first render.
hydrate()
  .then(() => (getState().language && getState().language !== "en" ? loadTranslations() : undefined))
  .catch(() => {})
  .finally(() => {
  // Before the first frame, so a "Dark" choice never flashes light.
  applyLook(getState().look);
  applyTheme(getState().theme);
  document.documentElement.lang = getState().language === "zh" ? "zh-CN" : getState().language === "ms" ? "ms-MY" : "en";
  startNativeServices();
  startHealth();
  startHeartRate();
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <MotionConfig reducedMotion="user">
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </MotionConfig>
    </StrictMode>,
  );
});
