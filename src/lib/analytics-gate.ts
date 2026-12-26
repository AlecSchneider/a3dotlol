"use client";

import {
  ANALYTICS_CONSENT_CHANGED_EVENT,
  type AnalyticsConsentChoice,
  readAnalyticsConsentEvent,
  subscribeToAnalyticsConsentStorage,
} from "~/lib/analytics";
import type * as ProductAnalytics from "~/lib/product-analytics";
import type {
  ProductEventMap,
  ProductEventName,
} from "~/lib/product-analytics";

type Analytics = typeof ProductAnalytics;

// The PostHog SDK, its setup and the event filters live in product-analytics,
// which is only downloaded after a visitor accepts analytics. Pages import this
// file instead, so the initial bundle never contains any of them.
let analytics: Analytics | null = null;
let analyticsPromise: Promise<Analytics> | null = null;
let analyticsDesired = false;

async function loadAnalytics() {
  analyticsPromise ??= import("~/lib/product-analytics")
    .then((module) => {
      analytics = module;
      return module;
    })
    .catch((error: unknown) => {
      analyticsPromise = null;
      throw error;
    });

  return analyticsPromise;
}

// Grants permission as well as starting the SDK. In the app, only the consent
// watcher may call it; everything else uses resumeProductAnalytics.
export async function enableProductAnalytics() {
  const projectToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;

  if (!projectToken) {
    analyticsDesired = false;
    return false;
  }

  analyticsDesired = true;

  try {
    const loaded = await loadAnalytics();

    // Consent may have been withdrawn during the download. Nothing below this
    // check is asynchronous, so a withdrawal cannot interleave with the start.
    if (!analyticsDesired) {
      return false;
    }

    loaded.startPostHog(projectToken);
    return true;
  } catch {
    // A blocked or failed analytics chunk must never break the page.
    return false;
  }
}

// Waits for analytics, or retries a failed download, only while it is still
// permitted. React can run an effect from before a withdrawal after it.
export async function resumeProductAnalytics() {
  return analyticsDesired && (await enableProductAnalytics());
}

export function disableProductAnalytics() {
  analyticsDesired = false;
  analytics?.stopPostHog();

  // Pending imports check analyticsDesired before initialization. Do not queue
  // a stale shutdown that could override a subsequent explicit acceptance.
  clearPersistedPostHogState();
}

// Reports the stored choice and every later change, from this tab or another.
// Permission changes before onChange runs: if that waited for React to
// re-render, a download finishing in between could still start the SDK.
export function watchAnalyticsConsent(
  onChange: (choice: AnalyticsConsentChoice | null) => void,
) {
  let stopped = false;

  const applyChoice = (choice: AnalyticsConsentChoice | null) => {
    if (choice === "accepted") {
      void enableProductAnalytics();
    } else {
      disableProductAnalytics();
    }

    onChange(choice);
  };

  const handleConsentChanged = (event: Event) => {
    const choice = readAnalyticsConsentEvent(event);

    if (!choice) {
      return;
    }

    applyChoice(choice);

    if (choice === "accepted") {
      void resumeProductAnalytics().then((enabled) => {
        if (enabled && !stopped) {
          captureProductEvent("analytics consent accepted");
        }
      });
    }
  };

  const unsubscribeFromStorage = subscribeToAnalyticsConsentStorage(
    window,
    applyChoice,
  );
  window.addEventListener(
    ANALYTICS_CONSENT_CHANGED_EVENT,
    handleConsentChanged,
  );

  return () => {
    stopped = true;
    unsubscribeFromStorage();
    window.removeEventListener(
      ANALYTICS_CONSENT_CHANGED_EVENT,
      handleConsentChanged,
    );
  };
}

function clearPersistedPostHogState() {
  const projectToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;

  if (!projectToken || typeof window === "undefined") {
    return;
  }

  const persistenceToken = projectToken
    .replace(/\+/g, "PL")
    .replace(/\//g, "SL")
    .replace(/=/g, "EQ");
  const persistenceKey = `ph_${persistenceToken}_posthog`;
  const keys = [
    persistenceKey,
    `${persistenceKey}__flags`,
    `${persistenceKey}__surveys`,
    `__ph_opt_in_out_${projectToken}`,
    `ph_replay_retry_${JSON.stringify([projectToken, projectToken])}`,
  ];

  for (const name of ["localStorage", "sessionStorage"] as const) {
    try {
      const storage = window[name];
      for (const key of keys) {
        storage.removeItem(key);
      }
    } catch {
      // Consent withdrawal still applies in memory when storage is blocked.
    }
  }
}

export function captureProductEvent<Event extends ProductEventName>(
  eventName: Event,
  properties: ProductEventMap[Event] = {} as ProductEventMap[Event],
) {
  withAnalytics((active) => active.captureProductEvent(eventName, properties));
}

export function capturePageView(pathname: string) {
  withAnalytics((active) => active.capturePageView(pathname));
}

export function captureNavigationClick(anchor: HTMLAnchorElement) {
  withAnalytics((active) => active.captureNavigationClick(anchor));
}

function withAnalytics(run: (active: Analytics) => void) {
  if (!analyticsDesired || !analytics) {
    return;
  }

  try {
    run(analytics);
  } catch {
    // Analytics must never break the page.
  }
}
