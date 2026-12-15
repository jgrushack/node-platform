// With shouldCreateUser: false, Supabase refuses a magic link for an address
// it doesn't know. Current servers answer otp_disabled ("Signups not allowed
// for otp"); signup_disabled is accepted too in case that changes.
export function isUnknownAddress(error: { code?: string; message?: string }) {
  return (
    error.code === "otp_disabled" ||
    error.code === "signup_disabled" ||
    /signups not allowed/i.test(error.message ?? "")
  );
}
