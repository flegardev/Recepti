import { z } from "zod";

function isPublicSupabaseKey(key: string): boolean {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true;

  if (!/^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)) {
    return false;
  }
  try {
    const payload = JSON.parse(
      atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
    );
    return payload?.role === "anon";
  } catch {
    return false;
  }
}

const publicEnvironmentSchema = z.object({
  url: z.httpUrl(),
  key: z.string().min(20).refine(isPublicSupabaseKey),
});

const ownerEmailSchema = z
  .string()
  .transform((value) =>
    value.normalize("NFKC").trim().toLocaleLowerCase("en-US"),
  )
  .pipe(z.email());

const siteUrlSchema = z.url().refine((value) => {
  const url = new URL(value);
  return (
    ["http:", "https:"].includes(url.protocol) &&
    url.username === "" &&
    url.password === "" &&
    url.pathname === "/" &&
    url.search === "" &&
    url.hash === ""
  );
}, "NEXT_PUBLIC_SITE_URL must be an HTTP(S) origin without a path.");

export type PublicEnvironment = z.infer<typeof publicEnvironmentSchema>;

function parsePublicEnvironment() {
  return publicEnvironmentSchema.safeParse({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL?.trim(),
    key:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim(),
  });
}

export function hasSupabaseEnvironment(): boolean {
  return parsePublicEnvironment().success;
}

export function getPublicEnvironment(): PublicEnvironment {
  const parsed = parsePublicEnvironment();

  if (!parsed.success) {
    throw new Error(
      "Nana's Recipes is missing valid public Supabase configuration. Add the project URL and a publishable key (or legacy anon key). Never use a secret or service-role key.",
    );
  }

  return parsed.data;
}

export function parseOwnerEmails(ownerEmails?: string): readonly string[] {
  const supplied = ownerEmails === undefined ? [] : ownerEmails.split(",");
  if (ownerEmails !== undefined && supplied.some((email) => !email.trim())) {
    throw new Error(
      "OWNER_EMAILS must contain only non-empty comma-separated email addresses.",
    );
  }

  if (supplied.length === 0) {
    throw new Error("OWNER_EMAILS is required for owner-only authorization.");
  }

  const parsed = z.array(ownerEmailSchema).min(1).max(20).safeParse(supplied);
  if (!parsed.success) {
    throw new Error(
      "OWNER_EMAILS contains an invalid owner email configuration.",
    );
  }

  return [...new Set(parsed.data)];
}

export function getOwnerEmails(): readonly string[] {
  return parseOwnerEmails(process.env.OWNER_EMAILS);
}

export function getSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    const parsed = siteUrlSchema.safeParse(configured);
    if (!parsed.success)
      throw new Error(
        "NEXT_PUBLIC_SITE_URL must be an HTTP(S) origin without a path.",
      );
    return new URL(parsed.data).origin;
  }
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}
