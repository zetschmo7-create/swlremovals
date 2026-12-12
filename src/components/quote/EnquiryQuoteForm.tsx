"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { trackLeadInteraction } from "@/lib/lead-tracking";
import { Check, Loader2, MessageCircle } from "lucide-react";
import { getStoredAttribution } from "@/lib/attribution";
import { lookupPostcodeAddresses, normaliseLookupPostcode } from "@/lib/postcode-address-lookup";
import {
  BEDROOM_OPTIONS,
  ENQUIRY_SURVEY_WHATSAPP_HREF,
  enquiryPhoneError,
  MOVEFLOW_CONSENT_DISCLOSURE_TEXT,
  PROPERTY_TYPES,
  TIMEFRAME_OPTIONS,
} from "@/lib/enquiry";

export type EnquiryFormValues = {
  fullName: string;
  phone: string;
  email: string;
  propertyType: string;
  collectionPostcode: string;
  deliveryPostcode: string;
  bedrooms: string;
  timeframe: string;
  moveDate: string;
  collectionAddress: string;
  deliveryAddress: string;
  notes: string;
  companyWebsite: string;
  /** Contact consent — unticked by default */
  consentAccepted: boolean;
};

const INITIAL: EnquiryFormValues = {
  fullName: "",
  phone: "",
  email: "",
  propertyType: "",
  collectionPostcode: "",
  deliveryPostcode: "",
  bedrooms: "",
  timeframe: "",
  moveDate: "",
  collectionAddress: "",
  deliveryAddress: "",
  notes: "",
  companyWebsite: "",
  consentAccepted: false,
};

type Props = {
  variant?: "modal" | "page";
  onSuccess?: () => void;
};

function fieldClass(hasError: boolean) {
  return [
    "w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-charcoal outline-none transition-colors",
    "placeholder:text-charcoal-muted/70",
    "focus:border-green-700 focus:ring-2 focus:ring-green-700/15",
    hasError ? "border-red-400" : "border-border",
  ].join(" ");
}

function Label({
  htmlFor,
  children,
  required,
}: {
  htmlFor: string;
  children: React.ReactNode;
  required?: boolean;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1.5 block text-sm font-medium text-charcoal"
    >
      {children}
      {required ? <span className="text-green-800"> *</span> : null}
    </label>
  );
}

type AddressLookupState =
  | { status: "idle" | "loading" | "empty" | "error" | "invalid" }
  | { status: "found"; addresses: string[] };

function MoveAddressFields({
  formId,
  side,
  postcode,
  address,
  errors,
  onChange,
}: {
  formId: string;
  side: "collection" | "delivery";
  postcode: string;
  address: string;
  errors: Record<string, string>;
  onChange: (patch: Partial<EnquiryFormValues>) => void;
}) {
  const postcodeField = side === "collection" ? "collectionPostcode" : "deliveryPostcode";
  const addressField = side === "collection" ? "collectionAddress" : "deliveryAddress";
  const label = side === "collection" ? "Collection" : "Delivery";
  const addressSection = side === "collection" ? "section-collection" : "section-delivery";
  const [lookup, setLookup] = useState<AddressLookupState>({ status: "idle" });
  const activeRequest = useRef<AbortController | null>(null);
  const pendingLookup = useRef<ReturnType<typeof setTimeout> | null>(null);
  const normalizedPostcode = normaliseLookupPostcode(postcode);
  // Only clear addresses this lookup selected; postcode edits must not erase
  // a manual or manually corrected address.
  const selectedAddress = useRef<string | null>(null);

  function changePostcode(value: string) {
    if (normalizedPostcode === normaliseLookupPostcode(value)) {
      onChange({ [postcodeField]: value });
      return;
    }
    activeRequest.current?.abort();
    activeRequest.current = null;
    setLookup({ status: "idle" });
    const patch: Partial<EnquiryFormValues> = { [postcodeField]: value };
    if (selectedAddress.current !== null && selectedAddress.current === address) {
      patch[addressField] = "";
    }
    selectedAddress.current = null;
    onChange(patch);
  }

  const runLookup = useCallback(async (normalized: string) => {
    if (activeRequest.current) return;
    const request = new AbortController();
    activeRequest.current = request;
    const timeout = setTimeout(() => request.abort(), 6000);
    setLookup({ status: "loading" });
    try {
      const addresses = await lookupPostcodeAddresses(normalized, request.signal);
      if (activeRequest.current !== request) return;
      setLookup(addresses.length ? { status: "found", addresses } : { status: "empty" });
    } catch {
      if (activeRequest.current === request) setLookup({ status: "error" });
    } finally {
      clearTimeout(timeout);
      if (activeRequest.current === request) activeRequest.current = null;
    }
  }, []);

  // One scheduled lookup per complete postcode. A click consumes the pending
  // lookup so the automatic path and the button cannot send duplicate requests.
  useEffect(() => {
    if (!normalizedPostcode) return;
    const timer = setTimeout(() => {
      pendingLookup.current = null;
      void runLookup(normalizedPostcode);
    }, 350);
    pendingLookup.current = timer;
    return () => {
      clearTimeout(timer);
      if (pendingLookup.current === timer) pendingLookup.current = null;
      activeRequest.current?.abort();
      activeRequest.current = null;
    };
  }, [normalizedPostcode, runLookup]);

  function findAddress() {
    if (!normalizedPostcode) {
      setLookup({ status: "invalid" });
      return;
    }
    if (pendingLookup.current !== null) {
      clearTimeout(pendingLookup.current);
      pendingLookup.current = null;
    }
    void runLookup(normalizedPostcode);
  }

  const postcodeId = formId + "-" + postcodeField;
  const addressId = formId + "-" + addressField;
  const pickerId = addressId + "-picker";
  const message = {
    idle: "",
    loading: "Looking up addresses…",
    empty: "No addresses found. You can enter the address below.",
    error: "Address lookup isn’t available right now. You can enter the address below.",
    invalid: "Enter the full UK postcode to find an address.",
  };

  return (
    <div className="min-w-0 space-y-3">
      <div>
        <Label htmlFor={postcodeId} required>{label} postcode</Label>
        <div className="flex items-stretch gap-2">
          <input
            id={postcodeId}
            name={postcodeField}
            autoComplete={addressSection + " postal-code"}
            autoCapitalize="characters"
            spellCheck={false}
            className={fieldClass(Boolean(errors[postcodeField])) + " min-w-0 flex-1"}
            value={postcode}
            onChange={(event) => changePostcode(event.target.value)}
            required
          />
          <button
            type="button"
            aria-label={"Find " + side + " address"}
            onClick={findAddress}
            disabled={lookup.status === "loading" || lookup.status === "found"}
            className="shrink-0 rounded-xl border border-green-700 px-3 text-xs font-semibold text-green-800 hover:bg-green-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700 disabled:opacity-60"
          >
            Find address
          </button>
        </div>
        {errors[postcodeField] ? (
          <p className="mt-1 text-xs text-red-600">{errors[postcodeField]}</p>
        ) : null}
        <div role="status" className="text-xs text-charcoal-muted">
          {lookup.status === "found"
            ? lookup.addresses.length + (lookup.addresses.length === 1 ? " address found." : " addresses found.")
            : message[lookup.status]}
        </div>
      </div>

      {lookup.status === "found" ? (
        <div>
          <Label htmlFor={pickerId}>Choose {side} address</Label>
          <select
            id={pickerId}
            className={fieldClass(false)}
            value={lookup.addresses.includes(address) ? address : ""}
            onChange={(event) => {
              const choice = event.target.value;
              if (!lookup.addresses.includes(choice)) return;
              selectedAddress.current = choice;
              onChange({ [addressField]: choice });
            }}
          >
            <option value="" disabled>Select an address…</option>
            {lookup.addresses.map((choice) => (
              <option key={choice} value={choice}>{choice}</option>
            ))}
          </select>
        </div>
      ) : null}

      <div>
        <Label htmlFor={addressId}>{label} street address (optional)</Label>
        <input
          id={addressId}
          name={addressField}
          autoComplete={addressSection + " street-address"}
          maxLength={300}
          className={fieldClass(Boolean(errors[addressField]))}
          value={address}
          onChange={(event) => {
            selectedAddress.current = null;
            onChange({ [addressField]: event.target.value });
          }}
        />
        {errors[addressField] ? (
          <p className="mt-1 text-xs text-red-600">{errors[addressField]}</p>
        ) : null}
      </div>
    </div>
  );
}

export function EnquiryQuoteForm({ variant = "modal", onSuccess }: Props) {
  const formId = useId();
  const [values, setValues] = useState<EnquiryFormValues>(INITIAL);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [succeeded, setSucceeded] = useState(false);
  const openTracked = useRef(false);
  const phoneInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (openTracked.current) return;
    openTracked.current = true;
    trackLeadInteraction("quote_form_open", `native_enquiry_${variant}`);
  }, [variant]);

  const update = useCallback((patch: Partial<EnquiryFormValues>) => {
    setValues((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    // This form uses noValidate to show inline messages. Validate the required
    // phone here too before a request can send an acknowledgement or lead.
    const phoneError = enquiryPhoneError(values.phone, true);
    if (phoneError) {
      setSubmitError(null);
      setErrors({ phone: phoneError });
      phoneInput.current?.focus();
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    setErrors({});

    try {
      const { companyWebsite, consentAccepted, ...leadFields } = values;
      const response = await fetch("/api/enquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...leadFields,
          consentAccepted,
          attribution: getStoredAttribution(),
          // Anti-autofill honeypot name — never use company/website semantics
          swl_hp_token: companyWebsite,
          pageUrl:
            typeof window !== "undefined" ? window.location.href : "",
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        accepted?: boolean;
        honeypot?: boolean;
        submissionRef?: string;
        error?: string;
        errors?: Record<string, string>;
        configMissing?: boolean;
        recipients?: Array<{ recipient: string; accepted: boolean }>;
      };

      const businessAccepted =
        payload.accepted === true &&
        payload.ok === true &&
        typeof payload.submissionRef === "string" &&
        payload.submissionRef.length > 0 &&
        payload.honeypot !== true &&
        Array.isArray(payload.recipients) &&
        payload.recipients.length > 0 &&
        payload.recipients.every((entry) => entry.accepted === true);

      // Never treat HTTP 200 alone as success (honeypot / soft failures).
      if (!businessAccepted) {
        if (payload.errors) setErrors(payload.errors);
        const refHint =
          typeof payload.submissionRef === "string" && payload.submissionRef
            ? ` (ref ${payload.submissionRef})`
            : "";
        setSubmitError(
          (payload.error ||
            "We could not send your enquiry. Please try again.") + refHint
        );
        return;
      }

      // This records provider acceptance, not inbox delivery or a booked move.
      trackLeadInteraction("quote_form_ready", `native_enquiry_${variant}_accepted`);
      setSucceeded(true);
      onSuccess?.();
    } catch {
      setSubmitError(
        "We could not send your enquiry. Please check your connection and try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (succeeded) {
    return (
      <div
        className={`text-center ${variant === "page" ? "py-10" : "py-8 px-1"}`}
      >
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-green-800/10">
          <Check className="h-7 w-7 text-green-800" aria-hidden />
        </div>
        <h3 className="font-display text-2xl font-semibold text-charcoal tracking-tight">
          Thank you, we&apos;ve received your enquiry.
        </h3>
        <p className="mt-3 text-charcoal-light leading-relaxed max-w-md mx-auto">
          Our team will be in touch about your move. If you&apos;d like to
          arrange a free, no-obligation in-person survey, message us on
          WhatsApp.
        </p>
        <a
          href={ENQUIRY_SURVEY_WHATSAPP_HREF}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-6 inline-flex items-center justify-center gap-2 rounded-full bg-[#25D366] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1ebe57]"
        >
          <MessageCircle className="h-5 w-5" aria-hidden />
          Arrange a free survey on WhatsApp
        </a>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="relative space-y-5">
      <div>
        <p className="text-[11px] font-medium tracking-[0.18em] uppercase text-green-700">
          About your move
        </p>
      </div>

      {/*
        Honeypot: obscure name + password managers ignored.
        Autofill of a field named "companyWebsite" previously returned a soft
        success with no email — real users saw thank-you with no notification.
      */}
      <div
        className="absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0"
        aria-hidden
      >
        <label htmlFor={`${formId}-swl_hp_token`}>Leave blank</label>
        <input
          id={`${formId}-swl_hp_token`}
          name="swl_hp_token"
          type="text"
          tabIndex={-1}
          autoComplete="new-password"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          data-lpignore="true"
          data-1p-ignore="true"
          data-form-type="other"
          value={values.companyWebsite}
          onChange={(e) => update({ companyWebsite: e.target.value })}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <Label htmlFor={`${formId}-fullName`} required>
            Full name
          </Label>
          <input
            id={`${formId}-fullName`}
            name="fullName"
            autoComplete="name"
            className={fieldClass(Boolean(errors.fullName))}
            value={values.fullName}
            onChange={(e) => update({ fullName: e.target.value })}
            required
          />
          {errors.fullName ? (
            <p className="mt-1 text-xs text-red-600">{errors.fullName}</p>
          ) : null}
        </div>

        <div>
          <Label htmlFor={`${formId}-phone`} required>Phone</Label>
          <input
            id={`${formId}-phone`}
            name="phone"
            ref={phoneInput}
            type="tel"
            required
            aria-invalid={errors.phone ? true : undefined}
            aria-describedby={errors.phone ? formId + "-phone-error" : undefined}
            inputMode="tel"
            autoComplete="tel"
            // Keep digits exactly as typed — no intl widget / locale rewrite
            data-intl-tel-input="off"
            className={fieldClass(Boolean(errors.phone))}
            value={values.phone}
            onChange={(e) => update({ phone: e.target.value })}
          />
          {errors.phone ? (
            <p id={formId + "-phone-error"} className="mt-1 text-xs text-red-600">{errors.phone}</p>
          ) : null}
        </div>

        <div className="md:col-span-2">
          <Label htmlFor={`${formId}-email`} required>
            Email
          </Label>
          <input
            id={`${formId}-email`}
            name="email"
            type="email"
            autoComplete="email"
            className={fieldClass(Boolean(errors.email))}
            value={values.email}
            onChange={(e) => update({ email: e.target.value })}
            required
          />
          {errors.email ? (
            <p className="mt-1 text-xs text-red-600">{errors.email}</p>
          ) : null}
        </div>

        <div>
          <Label htmlFor={`${formId}-propertyType`} required>
            Property type
          </Label>
          <select
            id={`${formId}-propertyType`}
            name="propertyType"
            className={fieldClass(Boolean(errors.propertyType))}
            value={values.propertyType}
            onChange={(e) => update({ propertyType: e.target.value })}
            required
          >
            <option value="">Select…</option>
            {PROPERTY_TYPES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          {errors.propertyType ? (
            <p className="mt-1 text-xs text-red-600">{errors.propertyType}</p>
          ) : null}
        </div>

        <div>
          <Label htmlFor={`${formId}-bedrooms`} required>
            Bedrooms
          </Label>
          <select
            id={`${formId}-bedrooms`}
            name="bedrooms"
            className={fieldClass(Boolean(errors.bedrooms))}
            value={values.bedrooms}
            onChange={(e) => update({ bedrooms: e.target.value })}
            required
          >
            <option value="">Select…</option>
            {BEDROOM_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          {errors.bedrooms ? (
            <p className="mt-1 text-xs text-red-600">{errors.bedrooms}</p>
          ) : null}
        </div>

        <MoveAddressFields
          formId={formId}
          side="collection"
          postcode={values.collectionPostcode}
          address={values.collectionAddress}
          errors={errors}
          onChange={update}
        />
        <MoveAddressFields
          formId={formId}
          side="delivery"
          postcode={values.deliveryPostcode}
          address={values.deliveryAddress}
          errors={errors}
          onChange={update}
        />

        <div>
          <Label htmlFor={`${formId}-timeframe`} required>
            When are you moving?
          </Label>
          <select
            id={`${formId}-timeframe`}
            name="timeframe"
            className={fieldClass(Boolean(errors.timeframe))}
            value={values.timeframe}
            onChange={(e) => update({ timeframe: e.target.value })}
            required
          >
            <option value="">Select…</option>
            {TIMEFRAME_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          {errors.timeframe ? (
            <p className="mt-1 text-xs text-red-600">{errors.timeframe}</p>
          ) : null}
        </div>

        <div>
          <Label htmlFor={`${formId}-moveDate`}>Exact move date (if known)</Label>
          <input
            id={`${formId}-moveDate`}
            name="moveDate"
            type="date"
            className={fieldClass(Boolean(errors.moveDate))}
            value={values.moveDate}
            onChange={(e) => update({ moveDate: e.target.value })}
          />
          {errors.moveDate ? (
            <p className="mt-1 text-xs text-red-600">{errors.moveDate}</p>
          ) : null}
        </div>

        <div className="md:col-span-2">
          <Label htmlFor={`${formId}-notes`}>Notes (optional)</Label>
          <textarea
            id={`${formId}-notes`}
            name="notes"
            rows={4}
            maxLength={2000}
            className={fieldClass(Boolean(errors.notes))}
            value={values.notes}
            onChange={(e) => update({ notes: e.target.value })}
            placeholder="Access details, parking, special items, or anything else we should know"
          />
          {errors.notes ? (
            <p className="mt-1 text-xs text-red-600">{errors.notes}</p>
          ) : null}
        </div>
      </div>

      <div className="rounded-xl border border-border/70 bg-cream/40 px-3.5 py-3">
        <label
          htmlFor={`${formId}-consent`}
          className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-charcoal"
        >
          <input
            id={`${formId}-consent`}
            name="consentAccepted"
            type="checkbox"
            checked={values.consentAccepted}
            onChange={(e) =>
              update({ consentAccepted: e.target.checked })
            }
            className="mt-1 h-4 w-4 shrink-0 rounded border-border text-green-800 focus:ring-green-700/30"
          />
          <span>{MOVEFLOW_CONSENT_DISCLOSURE_TEXT}</span>
        </label>
      </div>

      {submitError ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {submitError}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-green-800 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-green-900 disabled:cursor-not-allowed disabled:opacity-70 md:w-auto md:min-w-[220px]"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Sending…
          </>
        ) : (
          "Request my quotation"
        )}
      </button>

      <p className="text-xs text-charcoal-muted leading-relaxed">
        Address lookup uses only your postcode. Your enquiry is sent to SW London Removals.
      </p>
    </form>
  );
}
