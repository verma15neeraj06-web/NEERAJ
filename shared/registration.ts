// ─────────────────────────────────────────────────────────────────────────────
// Global Consumer Coin (GCC) — registration completeness rules (client + server).
//
// §1.2 lists the registration record as a whole: identity, address and nominee.
// Every one of those fields is compulsory to open an account, so the same rule
// is expressed once here and used by both registration forms and by the server
// procedure that actually writes the row. A form that only marks inputs
// `required` can be bypassed by calling the API directly; this is the check the
// server runs, and the client runs it first so the user sees the list of what is
// still missing instead of one browser tooltip at a time.
// ─────────────────────────────────────────────────────────────────────────────

export type RegistrationField =
  | "fullName"
  | "email"
  | "password"
  | "gender"
  | "age"
  | "bloodGroup"
  | "photoKey"
  | "occupation"
  | "mobile"
  | "address"
  | "city"
  | "state"
  | "countryCode"
  | "pinCode"
  | "nomineeName"
  | "nomineeRelation"
  | "nomineeContact"
  | "language";

/** The label shown to the user for each field, in the order the form asks them. */
export const REGISTRATION_FIELD_LABELS: Record<RegistrationField, string> = {
  fullName: "Full name",
  email: "Email",
  password: "Password",
  gender: "Gender",
  age: "Age",
  bloodGroup: "Blood group",
  photoKey: "Photograph",
  occupation: "Occupation",
  mobile: "Mobile",
  address: "Address",
  city: "City",
  state: "State / province",
  countryCode: "Country",
  pinCode: "PIN / postal code",
  nomineeName: "Nominee name",
  nomineeRelation: "Nominee relation",
  nomineeContact: "Nominee contact",
  language: "Preferred language",
};

/** Every field, in form order — the single list the forms and the server share. */
export const REGISTRATION_FIELDS = Object.keys(REGISTRATION_FIELD_LABELS) as RegistrationField[];

export const REGISTRATION_GENDERS = ["male", "female", "other"] as const;

/**
 * The blood groups the form offers, and the only values the server accepts.
 *
 * A closed list rather than free text: the value is printed on a card the member
 * may one day need a stranger to read, and "O pos", "o+" and "O+" must not end
 * up as three different things on three different cards. The eight ABO/Rh groups
 * are the full set a transfusion decision uses.
 */
export const REGISTRATION_BLOOD_GROUPS = [
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
  "O+",
  "O-",
] as const;

export type BloodGroup = (typeof REGISTRATION_BLOOD_GROUPS)[number];

/**
 * Normalise a typed blood group to its canonical form, or null when it is not
 * one of the eight.
 *
 * Case and spacing are forgiven ("o +"/"O+"/" o+ " all become "O+"), because
 * that is ordinary typing rather than a different blood group. Anything else —
 * "O pos", "0+", a Rh factor on its own — is refused rather than stored, since
 * a wrong blood group on an ID card is worse than a blank one.
 */
export function normalizeBloodGroup(value: string | null | undefined): BloodGroup | null {
  const raw = String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
  if (!raw) return null;
  return (REGISTRATION_BLOOD_GROUPS as readonly string[]).includes(raw) ? (raw as BloodGroup) : null;
}

/**
 * The photograph a member attaches during registration.
 *
 * Compulsory, like the blood group: it is printed on the photo ID card, and a
 * card without a face is not a photo ID. The account still opens if the upload
 * fails — the member is told to add it in Settings — but the record is reported
 * incomplete until a photograph is on file, and no card can be issued without
 * one. The limits are the same ones the upload procedure enforces, expressed
 * here so the form can refuse a 12 MB HEIC before it spends a round trip on it.
 */
export const REGISTRATION_PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const REGISTRATION_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** Why a chosen photograph cannot be used, or null when it can. */
export function registrationPhotoProblem(
  file: { type: string; size: number } | null | undefined,
): string | null {
  if (!file) return null;
  if (!(REGISTRATION_PHOTO_TYPES as readonly string[]).includes(file.type)) {
    return "The photograph must be a JPEG, PNG or WebP image.";
  }
  if (file.size > REGISTRATION_PHOTO_MAX_BYTES) {
    return `The photograph must be 5 MB or smaller — this one is ${(file.size / (1024 * 1024)).toFixed(1)} MB.`;
  }
  return null;
}

export type RegistrationValues = Partial<
  Record<RegistrationField, string | number | null | undefined>
>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function text(v: string | number | null | undefined): string {
  return String(v ?? "").trim();
}

export type RegistrationCheckOptions = {
  /**
   * Leave the password out of the check.
   *
   * A stored profile row has a password HASH, never the password itself, so
   * checking a saved record against the form's rule would report "Password" as
   * missing on every single account. The administrator's view of incomplete
   * records passes this; the two forms and the server procedure that writes a
   * new record do not.
   */
  skipPassword?: boolean;
};

/**
 * The fields that are still missing or malformed, as user-facing labels.
 *
 * An empty array means the registration record is complete. The labels carry the
 * reason where there is one ("Password (at least 8 characters)") so the caller
 * can show them as a list without a second lookup.
 */
export function missingRegistrationFields(
  values: RegistrationValues,
  opts: RegistrationCheckOptions = {},
): string[] {
  const missing: string[] = [];

  for (const key of [
    "fullName",
    "occupation",
    "mobile",
    "address",
    "city",
    "state",
    "pinCode",
    "nomineeName",
    "nomineeRelation",
    "nomineeContact",
  ] as const) {
    if (!text(values[key])) missing.push(REGISTRATION_FIELD_LABELS[key]);
  }

  const email = text(values.email);
  if (!email) missing.push(REGISTRATION_FIELD_LABELS.email);
  else if (!EMAIL_RE.test(email)) missing.push("Email (not a valid address)");

  if (!opts.skipPassword) {
    const password = String(values.password ?? "");
    if (!password) missing.push(REGISTRATION_FIELD_LABELS.password);
    else if (password.length < 8) missing.push("Password (at least 8 characters)");
  }

  const gender = text(values.gender).toLowerCase();
  if (!gender || !(REGISTRATION_GENDERS as readonly string[]).includes(gender)) {
    missing.push(REGISTRATION_FIELD_LABELS.gender);
  }

  // Compulsory like the rest of the record, but with its own reason when it is
  // filled and wrong: "Blood group" alone would not tell the member that
  // "O pos" is the problem.
  const bloodGroup = text(values.bloodGroup);
  if (!bloodGroup) missing.push(REGISTRATION_FIELD_LABELS.bloodGroup);
  else if (!normalizeBloodGroup(bloodGroup)) {
    missing.push(`Blood group (${REGISTRATION_BLOOD_GROUPS.join(", ")})`);
  }

  // The photograph is compulsory for the same reason the blood group is: it is
  // printed on the card, and a card issued without one is a card the member
  // cannot use as a photo ID. The value checked here is the stored upload key,
  // not the File — the forms pass a marker while a file is chosen but not yet
  // uploaded, because the upload needs a session that does not exist until the
  // account has been created.
  if (!text(values.photoKey)) missing.push(REGISTRATION_FIELD_LABELS.photoKey);

  const ageRaw = text(values.age);
  if (!ageRaw) {
    missing.push(REGISTRATION_FIELD_LABELS.age);
  } else {
    const age = Number(ageRaw);
    if (!Number.isInteger(age) || age < 1 || age > 120) missing.push("Age (1–120)");
  }

  const countryCode = text(values.countryCode).toUpperCase();
  if (!countryCode) missing.push(REGISTRATION_FIELD_LABELS.countryCode);
  else if (!/^[A-Z]{2}$/.test(countryCode)) missing.push(REGISTRATION_FIELD_LABELS.countryCode);

  if (!text(values.language)) missing.push(REGISTRATION_FIELD_LABELS.language);

  return missing;
}

/** True when every compulsory registration field is present and well-formed. */
export function registrationIsComplete(
  values: RegistrationValues,
  opts: RegistrationCheckOptions = {},
): boolean {
  return missingRegistrationFields(values, opts).length === 0;
}

export type RegistrationSummary = {
  /** The outstanding fields, as user-facing labels, in form order. */
  missing: string[];
  /** How many are outstanding. */
  remaining: number;
  /** How many the record has in total. */
  total: number;
  /** True when nothing is outstanding. */
  complete: boolean;
};

/**
 * The whole picture of a registration record in one object — what the summary
 * at the top of the form renders. Kept here rather than in the component so the
 * count and the list can never disagree, and so it is testable without a DOM.
 */
export function registrationSummary(
  values: RegistrationValues,
  opts: RegistrationCheckOptions = {},
): RegistrationSummary {
  const missing = missingRegistrationFields(values, opts);
  return {
    missing,
    remaining: missing.length,
    total: REGISTRATION_FIELDS.length,
    complete: missing.length === 0,
  };
}

/**
 * The fields a SAVED profile row is missing.
 *
 * Same rule as the form, minus the password — a stored row holds a hash, so the
 * password can never be "missing" there. This is what the administrator's
 * incomplete-registrations list runs, so the two views cannot disagree about
 * what "complete" means.
 */
export function missingStoredRegistrationFields(values: RegistrationValues): string[] {
  return missingRegistrationFields(values, { skipPassword: true });
}
