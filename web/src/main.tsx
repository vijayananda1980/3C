import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { api, getSession, onSessionChange } from "./api";
import type { AppConfig } from "./types";
import { SignIn } from "./SignIn";
import { Home } from "./Home";

// Follow the phone's light or dark setting.
const dark = matchMedia("(prefers-color-scheme: dark)");
const applyTheme = () => document.documentElement.classList.toggle("dark", dark.matches);
applyTheme();
dark.addEventListener("change", applyTheme);

navigator.serviceWorker?.register("/sw.js").catch(() => {});

function Root() {
  const [signedIn, setSignedIn] = useState(!!getSession());
  const [config, setConfig] = useState<AppConfig | null>(null);
  useEffect(() => onSessionChange(setSignedIn), []);
  useEffect(() => {
    api<AppConfig>("/config", { auth: false }).then(setConfig).catch(() => {});
  }, []);
  return signedIn ? <Home config={config} /> : <SignIn config={config} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
