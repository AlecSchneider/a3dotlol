"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import {
  ANALYTICS_CONSENT_CHANGED_EVENT,
  type AnalyticsConsentChoice,
  readAnalyticsConsentEvent,
  subscribeToAnalyticsConsentStorage,
  writeAnalyticsConsent,
} from "~/lib/analytics";
import {
  captureNavigationClick,
  capturePageView,
  captureProductEvent,
  disableProductAnalytics,
  enableProductAnalytics,
} from "~/lib/product-analytics";

// undefined: storage has not been read yet. null: no active choice.
type ConsentState = AnalyticsConsentChoice | null | undefined;

// Both choices share one style so neither is visually preferred.
const choiceButtonClass =
  "min-h-11 border border-[var(--control-border)] whitespace-nowrap text-[var(--text-primary)] transition-colors hover:border-[var(--signal)] hover:text-[var(--signal)] sm:px-5";

export function AnalyticsConsent() {
  const pathname = usePathname();
  const [consent, setConsent] = useState<ConsentState>(undefined);

  useEffect(() => {
    let cancelled = false;

    const handleConsentChanged = (event: Event) => {
      const nextConsent = readAnalyticsConsentEvent(event);
      if (nextConsent) {
        void (async () => {
          if (nextConsent === "accepted") {
            const enabled = await enableProductAnalytics();

            if (!cancelled && enabled) {
              captureProductEvent("analytics consent accepted");
            }
          } else {
            disableProductAnalytics();
          }
        })();

        setConsent(nextConsent);
      }
    };

    const unsubscribeFromStorage = subscribeToAnalyticsConsentStorage(
      window,
      setConsent,
    );
    window.addEventListener(
      ANALYTICS_CONSENT_CHANGED_EVENT,
      handleConsentChanged,
    );
    return () => {
      cancelled = true;
      unsubscribeFromStorage();
      window.removeEventListener(
        ANALYTICS_CONSENT_CHANGED_EVENT,
        handleConsentChanged,
      );
    };
  }, []);

  useEffect(() => {
    // Disabling before the stored choice is known would erase the anonymous
    // identity of a visitor who has already accepted.
    if (consent === undefined) {
      return;
    }

    let cancelled = false;

    void (async () => {
      if (consent !== "accepted") {
        disableProductAnalytics();
        return;
      }

      const enabled = await enableProductAnalytics();

      if (cancelled || !enabled) {
        return;
      }

      capturePageView(pathname);
    })();

    return () => {
      cancelled = true;
    };
  }, [consent, pathname]);

  useEffect(() => {
    if (consent !== "accepted") {
      return;
    }

    const handleClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) {
        return;
      }

      const anchor = event.target.closest("a");
      if (anchor instanceof HTMLAnchorElement) {
        captureNavigationClick(anchor);
      }
    };

    document.addEventListener("click", handleClick);

    return () => {
      document.removeEventListener("click", handleClick);
    };
  }, [consent]);

  const updateConsent = (nextConsent: AnalyticsConsentChoice) => {
    try {
      writeAnalyticsConsent(window.localStorage, nextConsent);
    } catch {
      // The current-page choice still applies if storage is unavailable.
    }

    window.dispatchEvent(
      new CustomEvent(ANALYTICS_CONSENT_CHANGED_EVENT, {
        detail: nextConsent,
      }),
    );
  };

  return (
    <>
      {consent === null ? (
        // Sticky rather than fixed: at the end of the page it rests below the
        // footer, so the Impressum and privacy links are never covered.
        <section
          aria-label="Analytics consent"
          className="consent-banner sticky bottom-0 z-50 border-t border-[var(--control-border)] bg-[#0b0c0d] py-3.5 text-[13px] leading-5 text-[var(--text-subtle)]"
        >
          <div className="shell grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-12">
            <p>
              Optional PostHog analytics loads only with your consent. It
              measures page paths, interactions, performance, errors, and masked
              session replays. Forms and inputs are excluded; query strings,
              fragments, and form contents are not recorded.{" "}
              <Link
                className="text-[var(--text-primary)] underline decoration-white/30 underline-offset-4"
                href="/cookies"
              >
                Details and settings
              </Link>
            </p>
            <div className="grid grid-cols-2 gap-2 sm:max-w-md">
              <button
                className={choiceButtonClass}
                onClick={() => updateConsent("accepted")}
                type="button"
              >
                Accept analytics
              </button>
              <button
                className={choiceButtonClass}
                onClick={() => updateConsent("declined")}
                type="button"
              >
                Decline analytics
              </button>
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}
