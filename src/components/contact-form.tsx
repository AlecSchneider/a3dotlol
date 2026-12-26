"use client";

import Link from "next/link";
import { useRef, useState } from "react";

import { NoScriptNote } from "~/components/no-script-note";
import { captureProductEvent } from "~/lib/analytics-gate";
import { loadFormClient, preloadFormClient, readFormString } from "~/lib/forms";
import { useHydrated } from "~/lib/use-hydrated";

type FormState = {
  error: string | null;
  status: "idle" | "submitting" | "success" | "error";
};

const initialState: FormState = {
  error: null,
  status: "idle",
};

export function ContactForm({ formName }: { formName: "contact" | "support" }) {
  const [state, setState] = useState<FormState>(initialState);
  const hasStarted = useRef(false);

  function handleFormFocus() {
    if (hasStarted.current) {
      return;
    }

    hasStarted.current = true;
    preloadFormClient();
    captureProductEvent("contact form started", {
      form_name: formName,
    });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (state.status === "submitting") {
      return;
    }

    const form = event.currentTarget;
    const formData = new FormData(form);

    setState({ error: null, status: "submitting" });

    try {
      const request = {
        email: readFormString(formData, "email"),
        message: readFormString(formData, "message"),
        name: readFormString(formData, "name"),
        subject: readFormString(formData, "subject"),
        website: readFormString(formData, "website"),
      };
      const { api, client } = await loadFormClient();
      await client.action(api.contact.submit, request);

      form.reset();
      captureProductEvent("contact form submitted", {
        form_name: formName,
      });
      setState({ error: null, status: "success" });
    } catch {
      captureProductEvent("contact form failed", {
        form_name: formName,
        reason: "submission_failed",
      });
      setState({
        error:
          "The message could not be sent. Please try again or email alec@a3.lol.",
        status: "error",
      });
    }
  }

  const isSubmitting = state.status === "submitting";
  // Before hydration the browser would submit the form itself.
  const formDisabled = !useHydrated() || isSubmitting;

  return (
    <form
      className="ph-no-capture space-y-5"
      method="post"
      onFocusCapture={handleFormFocus}
      onSubmit={handleSubmit}
    >
      <NoScriptNote />
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField
          autoComplete="name"
          disabled={formDisabled}
          id="contact-name"
          label="Name (optional)"
          maxLength={100}
          name="name"
          type="text"
        />
        <FormField
          autoComplete="email"
          disabled={formDisabled}
          id="contact-email"
          label="Email"
          maxLength={254}
          name="email"
          required
          type="email"
        />
      </div>

      <FormField
        autoComplete="off"
        disabled={formDisabled}
        id="contact-subject"
        label="Subject (optional)"
        maxLength={120}
        name="subject"
        type="text"
      />

      <div>
        <label
          className="block text-sm text-[var(--text-primary)]"
          htmlFor="contact-message"
        >
          Message
        </label>
        <textarea
          className="homepage-input mt-2 min-h-44 w-full resize-y"
          disabled={formDisabled}
          id="contact-message"
          maxLength={2000}
          name="message"
          required
        />
        <p className="mt-2 text-[13px] leading-5 text-[var(--text-muted)]">
          Maximum 2,000 characters. Please do not send passwords, payment data,
          health information, or other sensitive data.
        </p>
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-[10000px] h-px w-px overflow-hidden"
        hidden
      >
        <label htmlFor="contact-website">Website</label>
        <input
          autoComplete="off"
          disabled={formDisabled}
          id="contact-website"
          name="website"
          tabIndex={-1}
          type="text"
        />
      </div>

      <p className="text-[13px] leading-6 text-[var(--text-muted)]">
        Required fields are used to reply to your request. The message is routed
        through Convex to a private Discord channel and automatically deleted
        there after 90 days. Details are in the{" "}
        <Link
          className="underline decoration-white/30 underline-offset-4"
          href="/privacy#contact"
        >
          privacy notice
        </Link>
        .
      </p>

      <button className="homepage-button" disabled={formDisabled} type="submit">
        {isSubmitting ? "sending..." : "send message"}
      </button>

      <p
        className={`min-h-6 text-sm ${
          state.status === "error"
            ? "text-[var(--danger)]"
            : "text-[var(--text-primary)]"
        }`}
        role="status"
      >
        {state.status === "success"
          ? "Thanks — your message was sent."
          : state.error}
      </p>
    </form>
  );
}

function FormField({
  autoComplete,
  disabled,
  id,
  label,
  maxLength,
  name,
  required = false,
  type,
}: {
  autoComplete: string;
  disabled: boolean;
  id: string;
  label: string;
  maxLength: number;
  name: string;
  required?: boolean;
  type: "email" | "text";
}) {
  return (
    <div>
      <label className="block text-sm text-[var(--text-primary)]" htmlFor={id}>
        {label}
      </label>
      <input
        autoComplete={autoComplete}
        className="homepage-input mt-2 w-full"
        disabled={disabled}
        id={id}
        maxLength={maxLength}
        name={name}
        required={required}
        type={type}
      />
    </div>
  );
}
