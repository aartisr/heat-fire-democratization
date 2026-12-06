import { useEffect, useRef, useState } from "react";
import { registerSW } from "virtual:pwa-register";

import {
  canUsePwa,
  dismissInstallOffer,
  type InstallPromptEvent,
  needsManualInstallGuide,
  shouldOfferInstall,
  useOnlineStatus,
  usePWAInstall,
  warmOfflineMonographAndWorkbench,
} from "../lib/pwa";

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        className="button-link secondary pwa-install-toolbar-btn"
        onClick={() => void install()}
      >
        Install app
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          className="button-link secondary pwa-install-toolbar-btn"
          onClick={() => setShowIOSGuide(true)}
        >
          Install on iOS
        </button>
        {showIOSGuide ? (
          <div className="pwa-ios-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="pwa-ios-install-title">
            <div className="pwa-ios-modal">
              <h3 id="pwa-ios-install-title">Install on iPhone or iPad</h3>
              <p>
                1. Tap the <strong>Share</strong> button in the Safari toolbar.
                <br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
              </p>
              <button type="button" className="button-link secondary" onClick={() => setShowIOSGuide(false)}>
                Close
              </button>
            </div>
          </div>
        ) : null}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div className="offline-indicator" role="status" aria-live="polite">
      <span className="offline-indicator-dot" aria-hidden="true" />
      Offline Mode — Cached monograph and workbench tools are active.
    </div>
  );
}

export function PwaControls() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [showManualInstall, setShowManualInstall] = useState(false);
  const [needRefresh, setNeedRefresh] = useState(false);
  const updateSwRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    if (!canUsePwa()) return;

    if (shouldOfferInstall() && needsManualInstallGuide()) setShowManualInstall(true);

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      if (shouldOfferInstall()) setInstallPrompt(event as InstallPromptEvent);
    };
    const onAppInstalled = () => setInstallPrompt(null);

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);

    let warmupTimer: number | undefined;
    if (import.meta.env.DEV) {
      void (async () => {
        try {
          const registrations = await navigator.serviceWorker.getRegistrations();
          await Promise.all(registrations.map((reg) => reg.unregister()));
          if ("caches" in window) {
            const keys = await window.caches.keys();
            await Promise.all(
              keys
                .filter((key) => key.startsWith("uhd-") || key.startsWith("workbox-"))
                .map((key) => window.caches.delete(key)),
            );
          }
        } catch {
          // Ignore cleanup errors when storage or service workers are restricted.
        }
      })();
    } else {
      try {
        const updateSW = registerSW({
          immediate: true,
          onNeedRefresh() {
            setNeedRefresh(true);
          },
          onOfflineReady() {
            void warmOfflineMonographAndWorkbench();
          },
          onRegisteredSW(_swUrl: string, registration?: ServiceWorkerRegistration) {
            if (registration) {
              warmupTimer = window.setTimeout(() => {
                void navigator.serviceWorker.ready.then(() => warmOfflineMonographAndWorkbench());
              }, 1500);
            }
          },
        });
        updateSwRef.current = updateSW;
      } catch {
        // Registration remains optional; an unavailable worker must never block the app.
      }
    }

    return () => {
      if (warmupTimer !== undefined) {
        window.clearTimeout(warmupTimer);
      }
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome !== "accepted") dismissInstallOffer();
    setInstallPrompt(null);
    setShowManualInstall(false);
  };

  const dismissInstall = () => {
    dismissInstallOffer();
    setInstallPrompt(null);
    setShowManualInstall(false);
  };

  const applyUpdate = () => {
    void updateSwRef.current?.(true);
  };

  return (
    <>
      <OfflineIndicator />
      {installPrompt || showManualInstall || needRefresh ? (
        <aside className="pwa-controls" aria-live="polite" aria-label="App installation and update options">
          {needRefresh ? (
            <div className="pwa-controls-card pwa-controls-card-update">
              <div><strong>A newer version is ready.</strong><span>Refresh when you are ready to use it.</span></div>
              <div className="pwa-controls-actions"><button type="button" className="button-link" onClick={applyUpdate}>Update now</button><button type="button" className="button-link secondary" onClick={() => setNeedRefresh(false)}>Later</button></div>
            </div>
          ) : null}
          {installPrompt ? (
            <div className="pwa-controls-card">
              <div><strong>Install this workspace</strong><span>Keep Urban Heat Democratization offline-ready.</span></div>
              <div className="pwa-controls-actions"><button type="button" className="button-link" onClick={() => void install()}>Install</button><button type="button" className="button-link secondary" onClick={dismissInstall}>Not now</button></div>
            </div>
          ) : null}
          {showManualInstall && !installPrompt ? (
            <div className="pwa-controls-card">
              <div><strong>Install this workspace</strong><span>On iPhone or iPad, use Share, then choose “Add to Home Screen.”</span></div>
              <div className="pwa-controls-actions"><button type="button" className="button-link secondary" onClick={dismissInstall}>Not now</button></div>
            </div>
          ) : null}
        </aside>
      ) : null}
    </>
  );
}
