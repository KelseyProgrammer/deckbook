"use client";

import { useActionState } from "react";
import {
  LISTING_BIO_MAX,
  LISTING_FISHERIES,
  LISTING_NAME_MAX,
  LISTING_PORTS,
  LISTING_REGIONS,
  LISTING_ROLES,
  LISTING_VESSELS,
} from "@deckbook/types";
import type { ListingFormValues } from "../../../lib/listing-form";
import { saveListing, type ListingFormState } from "./actions";

/* The listing form (SOW v2 Addendum 1). One form for create and edit; the server
   re-validates everything (lib/crew-listings.ts). Rates are free entry — no
   suggested figure, no range, no comparison (M-2). Port and regions are picked
   from lists, never typed (D-3). */

const ROLE_LABELS: Record<string, string> = {
  MATE: "Mate",
  DECKHAND: "Deckhand",
  CAPTAIN: "Captain",
  SECOND_CAPTAIN: "Second Captain",
  ENGINEER: "Engineer",
  COOK: "Cook",
  STEWARDESS: "Stewardess",
  SONAR_OPERATOR: "Sonar Operator",
};

function Choices({
  legend,
  hint,
  name,
  options,
  selected,
  labels,
  error,
}: {
  legend: string;
  hint: string;
  name: string;
  options: readonly string[];
  selected: string[];
  labels?: Record<string, string>;
  error?: string;
}) {
  return (
    <fieldset className="listing__choices" aria-describedby={`${name}-hint`}>
      <legend className="field__label">{legend}</legend>
      <div className="listing__chips">
        {options.map((o) => (
          <label key={o} className="listing__chip">
            <input type="checkbox" name={name} value={o} defaultChecked={selected.includes(o)} />
            <span>{labels?.[o] ?? o}</span>
          </label>
        ))}
      </div>
      <span id={`${name}-hint`} className={error ? "listing__field-error" : "field__hint"} role={error ? "alert" : undefined}>
        {error ?? hint}
      </span>
    </fieldset>
  );
}

export function ListingForm({ values: saved, isNew }: { values: ListingFormValues; isNew: boolean }) {
  const [state, action, pending] = useActionState<ListingFormState, FormData>(saveListing, {});
  const err = state.fields ?? {};
  // After a submit, show what was submitted — see ListingFormState.values.
  const values = state.values ?? saved;

  return (
    <form className="listing__form" action={action} noValidate>
      <label className="field">
        <span className="field__label">Name on your listing</span>
        <input name="displayName" type="text" defaultValue={values.displayName} maxLength={LISTING_NAME_MAX} autoComplete="name" />
        {err.displayName ? <span className="listing__field-error" role="alert">{err.displayName}</span> : null}
      </label>

      <Choices
        legend="Roles"
        hint="Pick at least one, up to three."
        name="roles"
        options={LISTING_ROLES}
        selected={values.roles}
        labels={ROLE_LABELS}
        error={err.roles}
      />

      <label className="field">
        <span className="field__label">Home port</span>
        {/* Keyed on the value: React resets a form to its defaults after an action, and
            a <select> only picks up a changed default when it remounts — without the key
            a rejected save snapped the port back to "Choose a port…". */}
        <select key={values.homePort} name="homePort" defaultValue={values.homePort}>
          <option value="" disabled>Choose a port…</option>
          {LISTING_PORTS.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
        {err.homePort ? <span className="listing__field-error" role="alert">{err.homePort}</span> : null}
      </label>

      <Choices
        legend="Regions you work"
        hint="Optional. Up to four."
        name="regions"
        options={LISTING_REGIONS}
        selected={values.regions}
        error={err.regions}
      />

      <label className="field field--short">
        <span className="field__label">Seasons of experience</span>
        <input name="yearsExperience" type="text" inputMode="numeric" defaultValue={values.yearsExperience} />
        {err.yearsExperience ? <span className="listing__field-error" role="alert">{err.yearsExperience}</span> : null}
      </label>

      <fieldset className="listing__rates">
        <legend className="field__label">Your rates</legend>
        <p className="field__hint">
          You set these. Boats see exactly what you enter, in whole dollars per day.
        </p>
        <div className="listing__rate-row">
          <label className="field">
            <span className="field__label">Day rate</span>
            <input name="dayRateUsd" type="text" inputMode="numeric" defaultValue={values.dayRateUsd} />
            {err.dayRateUsd ? <span className="listing__field-error" role="alert">{err.dayRateUsd}</span> : null}
          </label>
          <label className="field">
            <span className="field__label">Half day <span className="listing__opt">(optional)</span></span>
            <input name="halfDayRateUsd" type="text" inputMode="numeric" defaultValue={values.halfDayRateUsd} />
            {err.halfDayRateUsd ? <span className="listing__field-error" role="alert">{err.halfDayRateUsd}</span> : null}
          </label>
          <label className="field">
            <span className="field__label">Tournament day <span className="listing__opt">(optional)</span></span>
            <input name="tournamentRateUsd" type="text" inputMode="numeric" defaultValue={values.tournamentRateUsd} />
            {err.tournamentRateUsd ? <span className="listing__field-error" role="alert">{err.tournamentRateUsd}</span> : null}
          </label>
        </div>
        <p className="field__hint">
          Boats can only request a half day or a tournament day if you list a rate for it.
        </p>
      </fieldset>

      <Choices
        legend="Fisheries"
        hint="Optional. Up to six."
        name="fisheries"
        options={LISTING_FISHERIES}
        selected={values.fisheries}
        error={err.fisheries}
      />

      <Choices
        legend="Vessel experience"
        hint="Optional. Up to five."
        name="vesselExperience"
        options={LISTING_VESSELS}
        selected={values.vesselExperience}
        error={err.vesselExperience}
      />

      <label className="field">
        <span className="field__label">About you <span className="listing__opt">(optional)</span></span>
        <textarea name="bio" rows={4} maxLength={LISTING_BIO_MAX} defaultValue={values.bio} />
        <span className={err.bio ? "listing__field-error" : "field__hint"} role={err.bio ? "alert" : undefined}>
          {err.bio ?? `Up to ${LISTING_BIO_MAX} characters. Shown on your public page.`}
        </span>
      </label>

      {state.error ? (
        <p className="auth__error" role="alert">
          <span className="auth__error-label">Not saved</span>
          {state.error}
        </p>
      ) : null}
      {state.saved ? <p className="listing__saved" role="status">Saved.</p> : null}

      <button className="btn btn--brass listing__submit" type="submit" disabled={pending}>
        {pending ? "Saving…" : isNew ? "Save my listing" : "Save changes"}
      </button>
    </form>
  );
}
