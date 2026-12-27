import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Stack, useFocusEffect, useRouter } from "expo-router";
import {
  calendarMonths,
  LISTING_AVAILABILITY_DAYS,
  LISTING_BIO_MAX,
  LISTING_FISHERIES,
  LISTING_NAME_MAX,
  LISTING_PORTS,
  LISTING_REGIONS,
  LISTING_ROLES,
  LISTING_VESSELS,
  listingInputErrors,
  listingInputFromText,
  type ListingTextValues,
} from "@deckbook/types";
import { BrassButton } from "../../components/brass-button";
import { useSession } from "../../lib/auth-client";
import { authGuardState } from "../../lib/auth-guard";
import {
  boardStatus,
  fieldErrors,
  fisheryToday,
  isSampleProfileAccount,
  textFromListing,
  toggleDay,
  togglePick,
  type OwnerListing,
} from "../../lib/listing";
import {
  createOwnListing,
  fetchOwnListing,
  saveOwnOpenDates,
  setOwnListingPublished,
  updateOwnListing,
} from "../../lib/listing-api";
import { ROLE_LABELS } from "../../lib/roles";
import { serverError } from "../../lib/server-error";
import { color, font, radius, space } from "../../lib/tokens";

/* Your listing (SOW v2 Addendum 1). A crew member creates and manages their own
   listing: details, rates, whether it is on the board, and the days they are open.
   Every rule is the server's (apps/web/lib/crew-listings.ts); the validation and
   form parsing are the shared code from @deckbook/types, not a mirror.
   M-2: rates are free entry — no suggested figure, range or comparison.
   M-3: the calendar is theirs; nothing here assigns a day.
   D-3: port and regions are picked from lists, never typed. */

type Load =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "sample" }
  | { kind: "ready"; listing: OwnerListing | null };

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

function Chips({
  label,
  hint,
  options,
  picked,
  onToggle,
  labels,
  error,
}: {
  label: string;
  hint: string;
  options: readonly string[];
  picked: string[];
  onToggle: (value: string) => void;
  labels?: Record<string, string>;
  error?: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.chips}>
        {options.map((o) => {
          const on = picked.includes(o);
          return (
            <Pressable
              key={o}
              style={[styles.chip, on && styles.chipOn]}
              onPress={() => onToggle(o)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              // aria-checked as well: react-native-web does not turn accessibilityState
              // into the attribute, so the web build never said which chips were picked.
              aria-checked={on}
              accessibilityLabel={labels?.[o] ?? o}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{labels?.[o] ?? o}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={error ? styles.fieldError : styles.hint}>{error ?? hint}</Text>
    </View>
  );
}

export default function ListingScreen() {
  const router = useRouter();
  const { data: session, isPending, error: sessionError } = useSession();
  const gate = authGuardState({ isPending, session, error: sessionError });
  const isCrew = (session?.user as { accountType?: string } | undefined)?.accountType === "CREW";

  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [form, setForm] = useState<ListingTextValues>(textFromListing(null));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState<null | "save" | "publish" | "days">(null);
  const [openDays, setOpenDays] = useState<string[]>([]);
  const [daysNote, setDaysNote] = useState<string | null>(null);

  const today = useMemo(() => fisheryToday(), []);
  const months = useMemo(() => calendarMonths(today, LISTING_AVAILABILITY_DAYS), [today]);

  // Server state → screen state. Form text is only replaced on load and after a
  // successful save, so nothing the person is typing is ever overwritten.
  const adopt = useCallback((listing: OwnerListing | null, replaceForm: boolean) => {
    setLoad({ kind: "ready", listing });
    setOpenDays(listing?.openDates ?? []);
    if (replaceForm) setForm(textFromListing(listing));
  }, []);

  const fetchListing = useCallback(async () => {
    setLoad({ kind: "loading" });
    try {
      const r = await fetchOwnListing();
      if (r.listing) adopt(r.listing, true);
      else if (isSampleProfileAccount(r.error)) setLoad({ kind: "sample" });
      else if (r.status === 404) adopt(null, true);
      else setLoad({ kind: "error" });
    } catch {
      setLoad({ kind: "error" });
    }
  }, [adopt]);

  // Redirect only on the authoritative no-session answer (auth-guard.ts).
  useFocusEffect(
    useCallback(() => {
      if (gate === "SIGNED_OUT") {
        router.replace("/sign-in");
        return;
      }
      if (gate === "SIGNED_IN" && isCrew) void fetchListing();
    }, [gate, isCrew, router, fetchListing]),
  );

  const set = (key: keyof ListingTextValues) => (value: string) => {
    setSaved(false);
    setForm((f) => ({ ...f, [key]: value }));
  };
  const pick = (key: "roles" | "regions" | "fisheries" | "vesselExperience", max: number) => (value: string) => {
    setSaved(false);
    setForm((f) => ({ ...f, [key]: togglePick(f[key], value, max) }));
  };

  const listing = load.kind === "ready" ? load.listing : null;

  async function onSave() {
    if (busy) return;
    const input = listingInputFromText(form);
    // Same check the server runs, so the messages appear without a round trip. The
    // server still decides.
    const local = listingInputErrors(input);
    if (local) {
      setErrors(local);
      setFormError("Check the highlighted fields.");
      setSaved(false);
      return;
    }
    setBusy("save");
    setErrors({});
    setFormError(null);
    try {
      const r = listing ? await updateOwnListing(input) : await createOwnListing(input);
      if (!r.listing) {
        setErrors(fieldErrors(r.error));
        setFormError(serverError(r.error) ?? "Couldn't save your listing — try again.");
        return;
      }
      adopt(r.listing, true);
      setSaved(true);
    } catch {
      setFormError("Couldn't save your listing — try again.");
    } finally {
      setBusy(null);
    }
  }

  async function onPublish(published: boolean) {
    if (busy) return;
    setBusy("publish");
    setFormError(null);
    try {
      const r = await setOwnListingPublished(published);
      if (r.listing) adopt(r.listing, false);
      else setFormError(serverError(r.error) ?? "Couldn't change that — try again.");
    } catch {
      setFormError("Couldn't change that — try again.");
    } finally {
      setBusy(null);
    }
  }

  async function onSaveDays() {
    if (busy) return;
    setBusy("days");
    setDaysNote(null);
    try {
      const r = await saveOwnOpenDates(openDays);
      if (r.listing) {
        adopt(r.listing, false);
        setDaysNote("Days saved.");
      } else {
        setDaysNote(serverError(r.error) ?? "Couldn't save your days — try again.");
      }
    } catch {
      setDaysNote("Couldn't save your days — try again.");
    } finally {
      setBusy(null);
    }
  }

  if (gate === "CHECKING" || (gate === "SIGNED_IN" && isCrew && load.kind === "loading")) {
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ title: "Your listing" }} />
        <ActivityIndicator color={color.navyDeep} />
        <Text style={styles.muted}>Loading your listing…</Text>
      </View>
    );
  }

  if (gate === "UNKNOWN" || load.kind === "error") {
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ title: "Your listing" }} />
        <Text style={styles.muted}>Couldn&apos;t load your listing — check your connection.</Text>
        <Pressable style={styles.ghost} onPress={() => void fetchListing()} accessibilityRole="button">
          <Text style={styles.ghostText}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  if (!isCrew) {
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ title: "Listings" }} />
        <Text style={styles.heading}>Listings are the crew side</Text>
        <Text style={[styles.muted, styles.centerBody]}>
          You&apos;re signed in with a boat account. Crew list their own services; boats find them on
          the board and send booking requests.
        </Text>
        <Pressable style={styles.ghost} onPress={() => router.replace("/")} accessibilityRole="button">
          <Text style={styles.ghostText}>See the crew board</Text>
        </Pressable>
      </View>
    );
  }

  // An account that drives a sample profile (the demo accounts) can't also create a
  // listing — say so instead of showing a form the server would refuse. Same words as web.
  if (load.kind === "sample") {
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ title: "Your listing" }} />
        <Text style={styles.heading} accessibilityRole="header">This account drives a sample profile</Text>
        <Text style={[styles.muted, styles.centerBody]}>
          Sample profiles can&apos;t be edited. To create a listing of your own, sign up with a new
          crew account.
        </Text>
        <Pressable style={styles.ghost} onPress={() => router.replace("/account")} accessibilityRole="button">
          <Text style={styles.ghostText}>Back to your account</Text>
        </Pressable>
      </View>
    );
  }

  const status = listing ? boardStatus(listing) : null;
  const booked = listing?.bookedDates ?? [];

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Stack.Screen options={{ title: listing ? "Your listing" : "Create your listing" }} />

      {status ? (
        <View style={styles.panel}>
          <Text style={styles.heading} accessibilityRole="header">{status.heading}</Text>
          <Text style={styles.body}>{status.body}</Text>
          {status.action === "PUBLISH" && (
            <BrassButton
              label={busy === "publish" ? "Working…" : "Put my listing on the board"}
              onPress={() => void onPublish(true)}
              disabled={busy !== null}
            />
          )}
          {status.action === "UNPUBLISH" && (
            <>
              <Pressable
                style={styles.ghost}
                onPress={() => router.push(`/crew/${listing!.id}`)}
                accessibilityRole="button"
              >
                <Text style={styles.ghostText}>See your public page</Text>
              </Pressable>
              <Pressable
                style={[styles.ghost, busy !== null && styles.disabled]}
                onPress={() => void onPublish(false)}
                disabled={busy !== null}
                accessibilityRole="button"
                accessibilityState={{ disabled: busy !== null }}
              >
                <Text style={styles.ghostText}>
                  {busy === "publish" ? "Working…" : "Take my listing off the board"}
                </Text>
              </Pressable>
            </>
          )}
        </View>
      ) : (
        <View style={styles.panel}>
          <Text style={styles.body}>
            This is what boats see on the crew board. You set your own rates and choose the days
            you&apos;re open. Nothing goes on the board until you put it there.
          </Text>
        </View>
      )}

      <View style={styles.panel}>
        <Text style={styles.eyebrow}>{listing ? "DETAILS" : "YOUR DETAILS"}</Text>

        <View style={styles.field}>
          <Text style={styles.label}>Name on your listing</Text>
          <TextInput
            style={styles.input}
            value={form.displayName}
            onChangeText={set("displayName")}
            maxLength={LISTING_NAME_MAX}
            autoCapitalize="words"
            autoCorrect={false}
            accessibilityLabel="Name on your listing"
          />
          {errors.displayName ? <Text style={styles.fieldError}>{errors.displayName}</Text> : null}
        </View>

        <Chips
          label="Roles"
          hint="Pick at least one, up to three."
          options={LISTING_ROLES}
          picked={form.roles}
          onToggle={pick("roles", 3)}
          labels={ROLE_LABELS}
          error={errors.roles}
        />

        <Chips
          label="Home port"
          hint="Pick one."
          options={LISTING_PORTS}
          picked={form.homePort ? [form.homePort] : []}
          onToggle={(port) => {
            setSaved(false);
            setForm((f) => ({ ...f, homePort: f.homePort === port ? "" : port }));
          }}
          error={errors.homePort}
        />

        <Chips
          label="Regions you work"
          hint="Optional. Up to four."
          options={LISTING_REGIONS}
          picked={form.regions}
          onToggle={pick("regions", 4)}
          error={errors.regions}
        />

        <View style={styles.field}>
          <Text style={styles.label}>Seasons of experience</Text>
          <TextInput
            style={[styles.input, styles.inputShort]}
            value={form.yearsExperience}
            onChangeText={set("yearsExperience")}
            keyboardType="number-pad"
            accessibilityLabel="Seasons of experience"
          />
          {errors.yearsExperience ? <Text style={styles.fieldError}>{errors.yearsExperience}</Text> : null}
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Your rates</Text>
          <Text style={styles.hint}>
            You set these. Boats see exactly what you enter, in whole dollars per day.
          </Text>
        </View>
        {(
          [
            ["dayRateUsd", "Day rate"],
            ["halfDayRateUsd", "Half day (optional)"],
            ["tournamentRateUsd", "Tournament day (optional)"],
          ] as const
        ).map(([key, label]) => (
          <View key={key} style={styles.field}>
            <Text style={styles.label}>{label}</Text>
            <TextInput
              style={[styles.input, styles.inputRate]}
              value={form[key]}
              onChangeText={set(key)}
              keyboardType="number-pad"
              accessibilityLabel={label}
            />
            {errors[key] ? <Text style={styles.fieldError}>{errors[key]}</Text> : null}
          </View>
        ))}
        <Text style={styles.hint}>
          Boats can only request a half day or a tournament day if you list a rate for it.
        </Text>

        <Chips
          label="Fisheries"
          hint="Optional. Up to six."
          options={LISTING_FISHERIES}
          picked={form.fisheries}
          onToggle={pick("fisheries", 6)}
          error={errors.fisheries}
        />

        <Chips
          label="Vessel experience"
          hint="Optional. Up to five."
          options={LISTING_VESSELS}
          picked={form.vesselExperience}
          onToggle={pick("vesselExperience", 5)}
          error={errors.vesselExperience}
        />

        <View style={styles.field}>
          <Text style={styles.label}>About you (optional)</Text>
          <TextInput
            style={[styles.input, styles.inputBio]}
            value={form.bio}
            onChangeText={set("bio")}
            maxLength={LISTING_BIO_MAX}
            multiline
            textAlignVertical="top"
            accessibilityLabel="About you"
          />
          <Text style={errors.bio ? styles.fieldError : styles.hint}>
            {errors.bio ?? `Up to ${LISTING_BIO_MAX} characters. Shown on your public page.`}
          </Text>
        </View>

        {formError ? (
          <View style={styles.notSaved} accessibilityRole="alert">
            <Text style={styles.eyebrow}>NOT SAVED</Text>
            <Text style={styles.body}>{formError}</Text>
          </View>
        ) : null}
        {saved ? <Text style={styles.body}>Saved.</Text> : null}

        <BrassButton
          label={busy === "save" ? "Saving…" : listing ? "Save changes" : "Save my listing"}
          onPress={() => void onSave()}
          disabled={busy !== null}
        />
      </View>

      {listing ? (
        <View style={styles.panel}>
          <Text style={styles.eyebrow}>DAYS YOU&apos;RE OPEN</Text>
          <Text style={styles.body}>
            Tap the days you&apos;re open for a trip, up to {LISTING_AVAILABILITY_DAYS} days ahead.
            Days with an accepted booking show as booked. Any day you leave unmarked shows as closed.
          </Text>
          {months.map((month) => (
            <View key={month.label} style={styles.month}>
              <Text style={styles.monthName}>{month.label}</Text>
              <View style={styles.week}>
                {WEEKDAYS.map((w, i) => (
                  <Text key={i} style={styles.weekday}>{w}</Text>
                ))}
              </View>
              <View style={styles.days}>
                {Array.from({ length: month.leadingBlanks }, (_, i) => (
                  <View key={`blank-${i}`} style={styles.dayCell} />
                ))}
                {month.days.map((d) => {
                  const isBooked = booked.includes(d.date);
                  const isOpen = !isBooked && openDays.includes(d.date);
                  const name = `${month.label.split(" ")[0]} ${d.day}`;
                  return (
                    <View key={d.date} style={styles.dayCell}>
                      <Pressable
                        style={[styles.day, isOpen && styles.dayOpen, isBooked && styles.dayBooked]}
                        onPress={() => {
                          setDaysNote(null);
                          setOpenDays((days) => toggleDay(days, d.date, booked));
                        }}
                        disabled={isBooked}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: isOpen, disabled: isBooked }}
                        aria-checked={isOpen}
                        aria-disabled={isBooked}
                        accessibilityLabel={isBooked ? `${name}, booked` : name}
                      >
                        <Text style={[styles.dayText, (isOpen || isBooked) && styles.dayTextOn]}>{d.day}</Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </View>
          ))}
          <View style={styles.legend}>
            <View style={[styles.key, styles.dayOpen]} />
            <Text style={styles.muted}>open</Text>
            <View style={[styles.key, styles.dayBooked]} />
            <Text style={styles.muted}>booked</Text>
            <View style={styles.key} />
            <Text style={styles.muted}>closed</Text>
          </View>
          {daysNote ? <Text style={styles.body}>{daysNote}</Text> : null}
          <BrassButton
            label={busy === "days" ? "Saving…" : "Save my open days"}
            onPress={() => void onSaveDays()}
            disabled={busy !== null}
          />
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.boardBg },
  content: { paddingBottom: space.s7 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space.s4,
    padding: space.s5,
    backgroundColor: color.boardBg,
  },
  centerBody: { textAlign: "center" },
  panel: {
    backgroundColor: color.whiteCrisp,
    marginTop: space.s3,
    marginHorizontal: space.s3,
    padding: space.s5,
    gap: space.s4,
    borderWidth: 1,
    borderColor: color.lineOnWhite,
    borderRadius: radius,
  },
  eyebrow: {
    fontFamily: font.mono,
    fontSize: 11,
    letterSpacing: 0.5,
    color: color.inkSoft,
    textTransform: "uppercase",
  },
  heading: {
    fontFamily: font.display,
    fontSize: 20,
    color: color.ink,
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  body: { fontFamily: font.body, fontSize: 14, lineHeight: 20, color: color.ink },
  muted: { fontFamily: font.body, fontSize: 13, color: color.inkSoft },
  field: { gap: space.s2 },
  label: {
    fontFamily: font.mono,
    fontSize: 11,
    letterSpacing: 0.5,
    color: color.inkSoft,
    textTransform: "uppercase",
  },
  hint: { fontFamily: font.body, fontSize: 13, color: color.inkSoft },
  fieldError: { fontFamily: font.body, fontSize: 13, color: "#9b2c1f" },
  input: {
    borderWidth: 1,
    borderColor: color.lineOnWhite,
    borderRadius: radius,
    minHeight: 48,
    paddingHorizontal: space.s3,
    fontFamily: font.body,
    fontSize: 15,
    color: color.ink,
    backgroundColor: color.whiteCrisp,
  },
  inputShort: { width: 120 },
  inputRate: { fontFamily: font.mono, width: 160 },
  inputBio: { minHeight: 112, paddingVertical: space.s3 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.s2 },
  chip: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: space.s3,
    borderWidth: 1,
    borderColor: color.lineStrong,
    borderRadius: radius,
    backgroundColor: color.whiteCrisp,
  },
  chipOn: { backgroundColor: color.navyDeep, borderColor: color.navyDeep },
  chipText: { fontFamily: font.body, fontSize: 14, color: color.ink },
  chipTextOn: { color: color.whiteCrisp },
  notSaved: {
    borderWidth: 1,
    borderColor: color.brassEngrave,
    borderRadius: radius,
    padding: space.s3,
    gap: space.s1,
  },
  ghost: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    borderWidth: 1,
    borderColor: color.lineStrong,
    borderRadius: radius,
    paddingVertical: space.s3,
    paddingHorizontal: space.s5,
    backgroundColor: color.whiteCrisp,
  },
  ghostText: { fontFamily: font.body, fontSize: 15, fontWeight: "600", color: color.ink },
  disabled: { opacity: 0.5 },
  month: { gap: space.s2 },
  monthName: {
    fontFamily: font.display,
    fontSize: 16,
    color: color.ink,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  week: { flexDirection: "row" },
  weekday: {
    width: `${100 / 7}%`,
    textAlign: "center",
    fontFamily: font.mono,
    fontSize: 10,
    color: color.inkSoft,
  },
  days: { flexDirection: "row", flexWrap: "wrap" },
  dayCell: { width: `${100 / 7}%`, padding: 2 },
  day: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: color.lineOnWhite,
    borderRadius: radius,
    backgroundColor: color.whiteCrisp,
  },
  dayOpen: { backgroundColor: color.brass, borderColor: color.brass },
  dayBooked: { backgroundColor: color.navyDeep, borderColor: color.navyDeep },
  dayText: { fontFamily: font.mono, fontSize: 12, color: color.ink },
  dayTextOn: { color: color.whiteCrisp },
  legend: { flexDirection: "row", alignItems: "center", gap: space.s2 },
  key: {
    width: 14,
    height: 14,
    borderWidth: 1,
    borderColor: color.lineStrong,
    borderRadius: radius,
    backgroundColor: color.whiteCrisp,
    marginLeft: space.s2,
  },
});
