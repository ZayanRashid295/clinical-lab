"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { productPath } from "./landing-v2-data";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

export const DEMO_PACK_FCPS = "fcps-medicine-and-allied";
export const DEMO_PACK_JCAT = "jcat-medicine-and-allied";
export const DEMO_TOKEN_KEY = "medprep.marketingDemoToken";
export const DEMO_PACK_KEY = "medprep.marketingDemoPack";

export type MarketingDemoPackId = typeof DEMO_PACK_FCPS | typeof DEMO_PACK_JCAT;

export function demoPackForTrack(track: "fcps" | "jcat"): MarketingDemoPackId {
  return track === "jcat" ? DEMO_PACK_JCAT : DEMO_PACK_FCPS;
}

export function productPathForDemoPack(pack: string): string {
  return productPath(pack === DEMO_PACK_JCAT ? "jcat" : "fcps");
}

export type DemoFetchErrorKind = "empty_pack" | "unauthorized" | "generic";

export function parseMarketingDemoError(raw: string, fallback: string): {
  message: string;
  kind: DemoFetchErrorKind;
} {
  const text = (raw || "").trim();
  if (!text) return { message: fallback, kind: "generic" };

  try {
    const parsed = JSON.parse(text) as { message?: string | string[]; statusCode?: number };
    const msg = Array.isArray(parsed.message)
      ? parsed.message.join(" ")
      : typeof parsed.message === "string"
        ? parsed.message
        : fallback;
    const lower = msg.toLowerCase();
    if (
      lower.includes("no demo questions") ||
      lower.includes("not published") ||
      lower.includes("not available")
    ) {
      return { message: msg, kind: "empty_pack" };
    }
    if (parsed.statusCode === 401 || lower.includes("token") || lower.includes("unauthorized")) {
      return { message: msg, kind: "unauthorized" };
    }
    return { message: msg, kind: "generic" };
  } catch {
    if (/no demo questions/i.test(text)) {
      return { message: "No demo questions are published for this pack yet.", kind: "empty_pack" };
    }
    return { message: text, kind: "generic" };
  }
}

async function readErrorMessage(res: Response, fallback: string) {
  const text = await res.text();
  return parseMarketingDemoError(text, fallback);
}

export type DemoLeadPayload = {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  graduatingYear?: string;
  country?: string;
  pack?: string;
};

export async function submitMarketingDemoLead(payload: DemoLeadPayload) {
  const res = await fetch(`${API_BASE}/marketing/demo/leads`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...payload,
      pack: payload.pack || DEMO_PACK_FCPS,
    }),
  });
  if (!res.ok) {
    const { message } = await readErrorMessage(res, "Could not start the sample session");
    throw new Error(message);
  }
  const result = (await res.json()) as { accessToken: string; pack: string };
  return { ...result, samplePath: `${productPathForDemoPack(result.pack)}/sample` };
}

export type DemoTopic = { id: string; name: string; questionCount: number };
export type DemoSystem = DemoTopic & { topics: DemoTopic[] };

export function fetchMarketingDemoSystems(pack: string, token: string): Promise<DemoSystem[]> {
  return getDemo(`${encodeURIComponent(pack)}/systems`, token);
}

export function fetchMarketingDemoPack(
  pack: string,
  token: string,
  systemIds: string[],
  topicIds: string[],
) {
  const query = new URLSearchParams({ systems: systemIds.join(","), topics: topicIds.join(",") });
  return getDemo(`${encodeURIComponent(pack)}?${query}`, token);
}

export type DemoProgressAnswer = { questionId: string; selected: string; seconds: number };

/** Tells the server what the visitor did. `keepalive` lets it finish when the page is closed. */
export async function sendMarketingDemoProgress(
  pack: string,
  token: string,
  answers: DemoProgressAnswer[],
  finished: boolean,
): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/marketing/demo/packs/${encodeURIComponent(pack)}/progress`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ answers, ...(finished ? { finished } : {}) }),
      keepalive: true,
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function getDemo(path: string, token: string) {
  const res = await fetch(`${API_BASE}/marketing/demo/packs/${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const { message, kind } = await readErrorMessage(res, "Could not load sample questions");
    const err = new Error(message) as Error & { kind?: DemoFetchErrorKind };
    err.kind = kind;
    throw err;
  }
  return res.json();
}

export function DemoLeadFormFields({
  onSuccess,
  badge,
  pack = DEMO_PACK_FCPS,
  submitSlot,
}: {
  badge: string;
  pack?: MarketingDemoPackId;
  onSuccess: (result: {
    accessToken: string;
    pack: string;
    samplePath: string;
  }) => void;
  submitSlot?: (props: { submitting: boolean }) => ReactNode;
}) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [graduatingYear, setGraduatingYear] = useState("");
  const [country, setCountry] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!firstName.trim() || !lastName.trim() || !email.trim() || !graduatingYear) {
      setError("Please complete all required fields.");
      return;
    }
    const digits = phone.replace(/\D/g, "").length;
    if (phone.trim() && (!/^\+?[\d\s().-]+$/.test(phone.trim()) || digits < 7 || digits > 15)) {
      setError("Please enter a valid contact number, for example 0300 1234567, or leave it empty.");
      return;
    }
    setSubmitting(true);
    try {
      const result = await submitMarketingDemoLead({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        graduatingYear,
        country: country || undefined,
        pack,
      });
      sessionStorage.setItem(DEMO_TOKEN_KEY, result.accessToken);
      sessionStorage.setItem(DEMO_PACK_KEY, result.pack);
      onSuccess(result);
    } catch (err: any) {
      setError(err?.message || "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={onSubmit}>
      <h3 className="modal-title">
        Complete the form to explore UScorly&apos;s {badge} demo
      </h3>
      {error ? (
        <p style={{ color: "#c23b3b", marginBottom: 12, fontSize: "0.9rem" }}>{error}</p>
      ) : null}
      <div className="field-row">
        <label className="field">
          First Name <span className="required">*</span>
          <input value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
        </label>
        <label className="field">
          Last Name <span className="required">*</span>
          <input value={lastName} onChange={(e) => setLastName(e.target.value)} required />
        </label>
      </div>
      <div className="field-row">
        <label className="field">
          Email <span className="required">*</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        <label className="field">
          Contact Number (optional)
          <input
            type="tel"
            autoComplete="tel"
            maxLength={25}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </label>
      </div>
      <div className="field-row" style={{ marginBottom: 20 }}>
        <label className="field">
          Graduating Year <span className="required">*</span>
          <select
            value={graduatingYear}
            onChange={(e) => setGraduatingYear(e.target.value)}
            required
          >
            <option value="" disabled>
              Please select...
            </option>
            <option>2026</option>
            <option>2027</option>
            <option>2028</option>
            <option>2029</option>
            <option>Already Graduated</option>
          </select>
        </label>
        <label className="field">
          Country
          <select value={country} onChange={(e) => setCountry(e.target.value)}>
            <option value="" disabled>
              Please select...
            </option>
            <option>Pakistan</option>
            <option>Other</option>
          </select>
        </label>
      </div>
      {submitSlot ? (
        submitSlot({ submitting })
      ) : (
        <button type="submit" disabled={submitting} style={{ width: "100%" }}>
          {submitting ? "Starting…" : "Submit"}
        </button>
      )}
    </form>
  );
}
