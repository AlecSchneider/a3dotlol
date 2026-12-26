"use client";

import Link from "next/link";
import { useRef, useState } from "react";

import { NoScriptNote } from "~/components/no-script-note";
import { captureProductEvent } from "~/lib/analytics-gate";
import { EMAIL_SIGNUP_CONFIG, getSignupLocale } from "~/lib/email-signup";
import { loadFormClient, preloadFormClient, readFormString } from "~/lib/forms";
import { useHydrated } from "~/lib/use-hydrated";

type RequestState = {
  message: string | null;
  status: "idle" | "submitting" | "success" | "error";
};

const idleState: RequestState = { message: null, status: "idle" };

export function EmailSignupForm() {
  const hydrated = useHydrated();
  const [signupState, setSignupState] = useState<RequestState>(idleState);
  const [purposeError, setPurposeError] = useState(false);
  const [withdrawalState, setWithdrawalState] =
    useState<RequestState>(idleState);
  const hasOpened = useRef(false);

  function handleFormFocus() {
    if (hasOpened.current) {
      return;
    }

    hasOpened.current = true;
    preloadFormClient();
    captureProductEvent("email_signup_opened", {
      product_key: EMAIL_SIGNUP_CONFIG.productKey,
    });
  }

  async function handleSignup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (signupState.status === "submitting") {
      return;
    }

    const form = event.currentTarget;
    const formData = new FormData(form);
    const email = readFormString(formData, "email");
    const productUpdates = formData.get("productUpdates") === "on";
    const publisherPromotions = formData.get("publisherPromotions") === "on";

    if (!productUpdates && !publisherPromotions) {
      setSignupState(idleState);
      setPurposeError(true);
      form.querySelector<HTMLInputElement>("#product-updates")?.focus();
      captureProductEvent("email_signup_failed", {
        failure_stage: "client_validation",
        product_key: EMAIL_SIGNUP_CONFIG.productKey,
      });
      return;
    }

    setPurposeError(false);
    setSignupState({ message: null, status: "submitting" });
    captureProductEvent("email_signup_submitted", {
      product_key: EMAIL_SIGNUP_CONFIG.productKey,
    });

    try {
      const request = {
        ...EMAIL_SIGNUP_CONFIG,
        email,
        locale: getSignupLocale(),
        productUpdates,
        publisherPromotions,
      };
      const { api, client } = await loadFormClient();
      await client.mutation(api.newsletter.subscribe, request);

      form.reset();
      setSignupState({
        message:
          "Your choices were saved. No marketing email will be sent until double opt-in is available.",
        status: "success",
      });
      captureProductEvent("email_signup_succeeded", {
        product_key: EMAIL_SIGNUP_CONFIG.productKey,
      });
    } catch {
      setSignupState({
        message: "Your choices could not be saved. Please wait and try again.",
        status: "error",
      });
      captureProductEvent("email_signup_failed", {
        failure_stage: "backend",
        product_key: EMAIL_SIGNUP_CONFIG.productKey,
      });
    }
  }

  async function handleWithdrawal(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (withdrawalState.status === "submitting") {
      return;
    }

    const form = event.currentTarget;
    const email = readFormString(new FormData(form), "withdrawalEmail");

    setWithdrawalState({ message: null, status: "submitting" });

    try {
      const request = {
        ...EMAIL_SIGNUP_CONFIG,
        email,
        locale: getSignupLocale(),
      };
      const { api, client } = await loadFormClient();
      await client.mutation(api.newsletter.withdraw, request);

      form.reset();
      setWithdrawalState({
        message:
          "Withdrawal processed. Both email purposes are now disabled if the address was registered.",
        status: "success",
      });
      captureProductEvent("email_signup_withdrawn", {
        product_key: EMAIL_SIGNUP_CONFIG.productKey,
      });
    } catch {
      setWithdrawalState({
        message:
          "Withdrawal could not be processed. Please wait and try again.",
        status: "error",
      });
      captureProductEvent("email_signup_failed", {
        failure_stage: "withdrawal_backend",
        product_key: EMAIL_SIGNUP_CONFIG.productKey,
      });
    }
  }

  const isSubmitting = signupState.status === "submitting";
  const isWithdrawing = withdrawalState.status === "submitting";
  // Before hydration the browser would submit the forms itself.
  const signupDisabled = !hydrated || isSubmitting;
  const withdrawalDisabled = !hydrated || isWithdrawing;

  return (
    <section
      aria-labelledby="email-signup-title"
      className="split border-t border-[var(--surface-border)] py-14 sm:py-20"
      id="email-updates"
    >
      <div>
        <p className="text-sm text-[var(--text-muted)]">Email updates</p>
        <h2
          className="mt-2 text-2xl leading-tight font-semibold tracking-[-0.03em]"
          id="email-signup-title"
        >
          Choose what you want to hear about
        </h2>
        <p className="mt-4 text-sm leading-6 text-[var(--text-subtle)]">
          Both choices are optional, start unchecked, and can be changed or
          withdrawn at any time. The site works the same without signing up.
        </p>
      </div>

      <div className="max-w-xl">
        <form
          className="ph-no-capture space-y-5"
          method="post"
          onFocusCapture={handleFormFocus}
          onSubmit={handleSignup}
        >
          <NoScriptNote />
          <div>
            <label
              className="block text-sm text-[var(--text-primary)]"
              htmlFor="signup-email"
            >
              Email address
            </label>
            <input
              aria-describedby="signup-email-help"
              autoComplete="email"
              className="homepage-input mt-2 w-full"
              disabled={signupDisabled}
              id="signup-email"
              maxLength={254}
              name="email"
              required
              type="email"
            />
            <p
              className="mt-2 text-[13px] leading-5 text-[var(--text-muted)]"
              id="signup-email-help"
            >
              Stored in Convex only for the choices below. It is not sent to
              analytics or Discord.
            </p>
          </div>

          <fieldset
            aria-describedby={
              purposeError
                ? "signup-purpose-help signup-purpose-error"
                : "signup-purpose-help"
            }
            className="space-y-3"
            onChange={() => setPurposeError(false)}
          >
            <legend className="text-sm text-[var(--text-primary)]">
              Email purposes
            </legend>
            <p
              className="text-[13px] leading-5 text-[var(--text-muted)]"
              id="signup-purpose-help"
            >
              Select at least one. Each consent is separate. Saving replaces the
              current choices for this address, so an unchecked purpose is
              withdrawn.
            </p>
            <ConsentChoice
              description="News about a3.lol and Alec’s €100k app challenge."
              disabled={signupDisabled}
              id="product-updates"
              label="a3.lol product updates"
              name="productUpdates"
            />
            <ConsentChoice
              description="Launches and promotions for other Alec Schneider Solutions apps."
              disabled={signupDisabled}
              id="publisher-promotions"
              label="Other product announcements"
              name="publisherPromotions"
            />
            {purposeError ? (
              <p
                className="border-l-2 border-[var(--danger)] pl-3 text-sm leading-6 text-[var(--danger)]"
                id="signup-purpose-error"
                role="alert"
              >
                Choose at least one type of email update.
              </p>
            ) : null}
          </fieldset>

          <p className="text-[13px] leading-6 text-[var(--text-muted)]">
            By selecting a purpose and submitting, you consent to that specific
            marketing use under Article 6(1)(a) GDPR. Collection is live, but
            email sending is not: records remain unverified until a
            double-opt-in system is added. Read the{" "}
            <Link
              className="text-[var(--text-primary)] underline decoration-white/30 underline-offset-4"
              href="/privacy#email-updates"
            >
              privacy notice
            </Link>
            .
          </p>

          <button
            className="homepage-button"
            disabled={signupDisabled}
            type="submit"
          >
            {isSubmitting ? "saving..." : "save email choices"}
          </button>

          <p
            aria-live="polite"
            className={`min-h-6 text-sm leading-6 ${
              signupState.status === "error"
                ? "text-[var(--danger)]"
                : "text-[var(--text-primary)]"
            }`}
            role="status"
          >
            {signupState.message}
          </p>
        </form>

        <details className="mt-6 border-t border-[var(--surface-border)] pt-5">
          <summary className="cursor-pointer py-3 text-sm leading-5 underline decoration-white/40 underline-offset-4">
            Withdraw both email consents
          </summary>
          <form
            className="ph-no-capture mt-5 space-y-4"
            method="post"
            onFocusCapture={preloadFormClient}
            onSubmit={handleWithdrawal}
          >
            <NoScriptNote />
            <div>
              <label
                className="block text-sm text-[var(--text-primary)]"
                htmlFor="withdrawal-email"
              >
                Registered email address
              </label>
              <input
                autoComplete="email"
                className="homepage-input mt-2 w-full"
                disabled={withdrawalDisabled}
                id="withdrawal-email"
                maxLength={254}
                name="withdrawalEmail"
                required
                type="email"
              />
            </div>
            <button
              className="min-h-11 border border-[var(--control-border)] px-4 text-sm transition-colors hover:border-[var(--signal)] hover:text-[var(--signal)] disabled:opacity-70"
              disabled={withdrawalDisabled}
              type="submit"
            >
              {isWithdrawing ? "withdrawing..." : "withdraw email consent"}
            </button>
            <p
              aria-live="polite"
              className={`min-h-6 text-sm leading-6 ${
                withdrawalState.status === "error"
                  ? "text-[var(--danger)]"
                  : "text-[var(--text-primary)]"
              }`}
              role="status"
            >
              {withdrawalState.message}
            </p>
          </form>
        </details>
      </div>
    </section>
  );
}

function ConsentChoice({
  description,
  disabled,
  id,
  label,
  name,
}: {
  description: string;
  disabled: boolean;
  id: string;
  label: string;
  name: "productUpdates" | "publisherPromotions";
}) {
  return (
    <label
      className="flex cursor-pointer items-start gap-3 border border-[var(--control-border)] bg-[var(--surface)] p-4 transition-colors hover:border-[var(--signal)]"
      htmlFor={id}
    >
      <input
        className="size-5 shrink-0 accent-[var(--signal)]"
        disabled={disabled}
        id={id}
        name={name}
        type="checkbox"
      />
      <span>
        <span className="block text-sm text-[var(--text-primary)]">
          {label}
        </span>
        <span className="mt-1 block text-[13px] leading-5 text-[var(--text-muted)]">
          {description}
        </span>
      </span>
    </label>
  );
}
