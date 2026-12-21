import { Resend } from "resend";

// Nothing in this codebase sent a custom email before this — the only
// existing Resend usage is NextAuth's own `Resend` *provider* in
// src/auth.ts, which handles magic-link sign-in emails internally and
// isn't reusable for an arbitrary "you've been invited" message. This is
// a small, direct use of the same already-configured Resend account.

export type SendEmailResult = { ok: true } | { ok: false; error: string };

// User-facing messages only — never the raw SDK/exception text, which can
// contain internal implementation detail ("Pass it to the constructor..."
// style messages). The real error always goes to console.error for our
// own debugging; only these two ever reach a coordinator's screen.
const CONFIG_ERROR_MESSAGE = "Email service is not configured. Contact your system administrator.";
const GENERIC_SEND_ERROR_MESSAGE = "Couldn't send this email. Try again or contact your system administrator.";

// Resend's own structured error codes for "the API key itself is the
// problem" (as opposed to e.g. a bad recipient address or rate limiting).
const CONFIG_ERROR_CODES = new Set(["missing_api_key", "invalid_api_key", "restricted_api_key"]);

export async function sendEmail({
  to,
  subject,
  html,
  attachments,
}: {
  to: string;
  subject: string;
  html: string;
  attachments?: { filename: string; content: Buffer }[];
}): Promise<SendEmailResult> {
  try {
    // Constructed inside the try, not at module scope — the Resend
    // constructor throws synchronously (not just at send time) when the
    // API key is missing/empty, and that needs to become a per-recipient
    // "failed to send" result, not an unhandled 500 that takes the whole
    // batch down with it.
    const resend = new Resend(process.env.RESEND_API_KEY);
    const result = await resend.emails.send({
      from: process.env.EMAIL_FROM ?? "Praxxt <onboarding@resend.dev>",
      to,
      subject,
      html,
      ...(attachments && attachments.length > 0 && { attachments }),
    });
    if (result.error) {
      console.error(`[email] Resend API error sending to ${to}:`, result.error);
      const isConfigError = CONFIG_ERROR_CODES.has(result.error.name);
      return { ok: false, error: isConfigError ? CONFIG_ERROR_MESSAGE : GENERIC_SEND_ERROR_MESSAGE };
    }
    return { ok: true };
  } catch (err) {
    console.error(`[email] Failed to send to ${to}:`, err);
    // The constructor's synchronous throw for a missing/empty key is a
    // plain Error, not a structured result — the message text itself is
    // the only signal, so a substring check is the practical way to
    // distinguish "the key is the problem" from some other thrown error
    // (e.g. a network failure) without leaking either one's raw text.
    const message = err instanceof Error ? err.message : "";
    const isConfigError = message.toLowerCase().includes("api key");
    return { ok: false, error: isConfigError ? CONFIG_ERROR_MESSAGE : GENERIC_SEND_ERROR_MESSAGE };
  }
}

// The student invite email doesn't carry its own sign-in token — it just
// points them at the login page's existing "Email me a sign-in link"
// magic-link option, which already works for any User row regardless of
// whether passwordHash is set. Simpler and safer than trying to mint a
// NextAuth verification token administratively from outside a real
// sign-in request.
// Ward supervisor's assignment notification — points at the same
// magic-link login as the student invite, for the same reason (no admin-
// minted token; whoever is signed in as this User can already use it).
// Every value put into an email's HTML is escaped, so a name or message
// containing markup (e.g. "<a href=...>") shows as text instead of
// becoming a link or button in the recipient's inbox.
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function wardSupervisorAssignedEmailHtml({
  supervisorName,
  studentName,
  wardName,
  clinicalSiteName,
  loginUrl,
}: {
  supervisorName: string;
  studentName: string;
  wardName: string;
  clinicalSiteName: string;
  loginUrl: string;
}): string {
  return `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
      <h2>You've been assigned as a ward supervisor</h2>
      <p>Hi ${escapeHtml(supervisorName)},</p>
      <p>
        ${escapeHtml(studentName)} has started logging cases on ${escapeHtml(wardName)} at ${escapeHtml(clinicalSiteName)} with you
        as their ward supervisor. You'll review their case entries from this ward — their main
        clinical supervisor still handles overall grading.
      </p>
      <p>
        To sign in, go to <a href="${escapeHtml(loginUrl)}">${escapeHtml(loginUrl)}</a> and use
        "Email me a sign-in link" with this same email address — no password needed.
      </p>
      <p>See you there.</p>
    </div>
  `;
}

// Same shape/wording pattern as studentInviteEmailHtml — a supervisor
// account created by a coordinator (either a brand-new hire, or added
// specifically as a ward supervisor) rather than seeded.
export function supervisorInviteEmailHtml({
  supervisorName,
  institutionName,
  loginUrl,
}: {
  supervisorName: string;
  institutionName: string;
  loginUrl: string;
}): string {
  return `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
      <h2>You've been added to Praxxt</h2>
      <p>Hi ${escapeHtml(supervisorName)},</p>
      <p>
        ${escapeHtml(institutionName)} has set up your Praxxt supervisor account so you can review
        and sign off on students' clinical case entries.
      </p>
      <p>
        To sign in, go to <a href="${escapeHtml(loginUrl)}">${escapeHtml(loginUrl)}</a> and use
        "Email me a sign-in link" with this same email address — no password needed.
      </p>
      <p>See you there.</p>
    </div>
  `;
}

export function coordinatorInviteEmailHtml({
  coordinatorName,
  programName,
  loginUrl,
  academic = false,
}: {
  coordinatorName: string;
  programName: string;
  loginUrl: string;
  academic?: boolean;
}): string {
  return `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
      <h2>You've been added to Praxxt</h2>
      <p>Hi ${escapeHtml(coordinatorName)},</p>
      <p>
        ${
          academic
            ? `You've been made the academic coordinator of ${escapeHtml(programName)} on Praxxt, so you can issue its students' letters of eligibility for their licensing examinations.`
            : `You've been made a coordinator of ${escapeHtml(programName)} on Praxxt, so you can add its students and supervisors and manage their placements.`
        }
      </p>
      <p>
        To sign in, go to <a href="${escapeHtml(loginUrl)}">${escapeHtml(loginUrl)}</a> and use
        "Email me a sign-in link" with this same email address — no password needed.
      </p>
      <p>See you there.</p>
    </div>
  `;
}

export function studentInviteEmailHtml({
  studentName,
  programName,
  loginUrl,
}: {
  studentName: string;
  programName: string;
  loginUrl: string;
}): string {
  return `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
      <h2>You've been added to Praxxt</h2>
      <p>Hi ${escapeHtml(studentName)},</p>
      <p>
        Your clinical program (${escapeHtml(programName)}) has set up your Praxxt account so you can
        start logging clinical cases and tracking your rotations.
      </p>
      <p>
        To sign in, go to <a href="${escapeHtml(loginUrl)}">${escapeHtml(loginUrl)}</a> and use
        "Email me a sign-in link" with this same email address — no password needed.
      </p>
      <p>See you there.</p>
    </div>
  `;
}

// Sent to a supervisor when a student submits a log entry for their review.
export function logSubmittedEmailHtml({
  supervisorName,
  studentName,
  caseTitle,
  reviewUrl,
}: {
  supervisorName: string;
  studentName: string;
  caseTitle: string;
  reviewUrl: string;
}): string {
  return `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
      <h2>New case entry awaiting your review</h2>
      <p>Hi ${escapeHtml(supervisorName)},</p>
      <p>
        ${escapeHtml(studentName)} has submitted a case entry titled
        <strong>${escapeHtml(caseTitle)}</strong> for your review.
      </p>
      <p>
        <a href="${escapeHtml(reviewUrl)}" style="display:inline-block;padding:8px 16px;background:#2563eb;color:#fff;border-radius:6px;text-decoration:none;font-weight:600;">Review entry</a>
      </p>
      <p style="font-size:0.85em;color:#6b7280;">
        If the button doesn't work, copy this link: ${escapeHtml(reviewUrl)}
      </p>
    </div>
  `;
}

// Sent to a unit's in-charge (no account needed) when a student asks for an
// end-of-period evaluation, and again as a reminder.
export function unitEvaluationRequestEmailHtml({
  evaluatorName,
  studentName,
  unitName,
  siteName,
  periodLabel,
  url,
  isReminder,
}: {
  evaluatorName: string;
  studentName: string;
  unitName: string;
  siteName: string;
  periodLabel: string;
  url: string;
  isReminder: boolean;
}): string {
  return `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
      <h2>${isReminder ? "Reminder: " : ""}Please evaluate ${escapeHtml(studentName)}</h2>
      <p>Hi ${escapeHtml(evaluatorName)},</p>
      <p>
        ${escapeHtml(studentName)} worked on <strong>${escapeHtml(unitName)}</strong> at
        ${escapeHtml(siteName)} (${escapeHtml(periodLabel)}) and has asked you for a short
        end-of-period evaluation. It takes about 3 minutes, and you don't need an account or password.
      </p>
      <p>
        <a href="${escapeHtml(url)}" style="display:inline-block;padding:10px 18px;background:#5A3BF0;color:#fff;border-radius:6px;text-decoration:none;font-weight:600;">Evaluate ${escapeHtml(studentName)}</a>
      </p>
      <p style="font-size:0.85em;color:#6b7280;">
        Your answers are saved as you go, so if you're called away you can come back to this link later and carry on.
        It keeps working until you submit. If the button doesn't work, copy this link:
        ${escapeHtml(url)}
      </p>
      <p style="font-size:0.85em;color:#6b7280;">
        If you didn't supervise this student, you can ignore this email.
      </p>
    </div>
  `;
}

// Sent nightly to supervisors who have pending log entries awaiting review.
export function supervisorDigestEmailHtml({
  supervisorName,
  pendingCount,
  loginUrl,
}: {
  supervisorName: string;
  pendingCount: number;
  loginUrl: string;
}): string {
  return `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
      <h2>You have ${pendingCount} case entr${pendingCount === 1 ? "y" : "ies"} awaiting review</h2>
      <p>Hi ${escapeHtml(supervisorName)},</p>
      <p>
        ${pendingCount === 1 ? "A student has" : `${pendingCount} students have`} submitted case entries
        that are waiting for your review on Praxxt.
      </p>
      <p>
        <a href="${escapeHtml(loginUrl)}" style="display:inline-block;padding:8px 16px;background:#2563eb;color:#fff;border-radius:6px;text-decoration:none;font-weight:600;">Go to Praxxt</a>
      </p>
    </div>
  `;
}

// Sent to the admin contact address when any signed-in user creates a
// support ticket — includes enough about the submitter to reply directly
// without looking them up, since there's no in-app reply thread.
export function supportTicketEmailHtml({
  subject,
  description,
  submitterName,
  submitterEmail,
  submitterRole,
}: {
  subject: string;
  description: string;
  submitterName: string;
  submitterEmail: string;
  submitterRole: string;
}): string {
  return `
    <div style="font-family: sans-serif; max-width: 560px; margin: 0 auto;">
      <h2>New support ticket: ${escapeHtml(subject)}</h2>
      <p>
        <strong>From:</strong> ${escapeHtml(submitterName)} (${escapeHtml(submitterRole)}) —
        <a href="mailto:${escapeHtml(submitterEmail)}">${escapeHtml(submitterEmail)}</a>
      </p>
      <p style="white-space: pre-wrap;">${escapeHtml(description)}</p>
    </div>
  `;
}

// Sent to a student when the coordinator posts their placement from a bulk
// placement batch.
export function placementPostedEmailHtml({
  studentName,
  siteName,
  dates,
  supervisorName,
  placementUrl,
}: {
  studentName: string;
  siteName: string;
  dates: string;
  supervisorName: string;
  placementUrl: string;
}): string {
  return `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
      <h2>Your clinical placement</h2>
      <p>Hi ${escapeHtml(studentName)},</p>
      <p>You've been placed at <strong>${escapeHtml(siteName)}</strong>, ${escapeHtml(dates)}.</p>
      <p>Your clinical supervisor is ${escapeHtml(supervisorName)}.</p>
      <p>
        Before you start, upload any required documents that are missing. From your first day you can log
        your cases and hours in Praxxt.
      </p>
      <p>
        <a href="${escapeHtml(placementUrl)}" style="display:inline-block;padding:8px 16px;background:#2563eb;color:#fff;border-radius:6px;text-decoration:none;font-weight:600;">View your placement</a>
      </p>
      <p style="font-size:0.85em;color:#6b7280;">
        If the button doesn't work, copy this link: ${escapeHtml(placementUrl)}
      </p>
    </div>
  `;
}

// Sent to a school's administrator when Praxxt (or another administrator
// of the school) adds them.
export function schoolAdminInviteEmailHtml({
  adminName,
  schoolName,
  loginUrl,
}: {
  adminName: string;
  schoolName: string;
  loginUrl: string;
}): string {
  return `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
      <h2>Welcome to Praxxt</h2>
      <p>Hi ${escapeHtml(adminName)},</p>
      <p>
        You're now the Praxxt administrator for ${escapeHtml(schoolName)}. From your account you add the
        school's programmes (for example Nursing or Midwifery) and a clinical coordinator for each, who then
        brings in the students.
      </p>
      <p>
        To sign in, go to <a href="${escapeHtml(loginUrl)}">${escapeHtml(loginUrl)}</a> and use
        "Email me a sign-in link" with this same email address — no password needed.
      </p>
      <p>See you there.</p>
    </div>
  `;
}

// Sent with the invoice PDF attached when Praxxt issues an invoice.
export function invoiceEmailHtml({
  billToName,
  schoolName,
  number,
  total,
  dueDate,
}: {
  billToName: string;
  schoolName: string;
  number: string;
  total: string;
  dueDate: string | null;
}): string {
  return `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
      <h2>Invoice ${escapeHtml(number)}</h2>
      <p>Dear ${escapeHtml(billToName)},</p>
      <p>
        Please find attached invoice ${escapeHtml(number)} for ${escapeHtml(schoolName)}'s Praxxt subscription,
        for <strong>${escapeHtml(total)}</strong>${dueDate ? `, due by ${escapeHtml(dueDate)}` : ""}.
        Payment details are on the invoice.
      </p>
      <p>Your school's administrators can also download it from Billing in their Praxxt account.</p>
      <p>Thank you,<br/>The Praxxt team</p>
    </div>
  `;
}

// Sent to a clinical supervisor with their copy of a placement letter.
export function supervisorLetterEmailHtml({
  supervisorName,
  schoolName,
  programName,
  siteName,
  dates,
  studentNames,
  coordinatorName,
  loginUrl,
}: {
  supervisorName: string;
  schoolName: string;
  programName: string;
  siteName: string;
  dates: string;
  studentNames: string[];
  coordinatorName: string;
  loginUrl: string;
}): string {
  return `
    <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto;">
      <h2>Students placed with you</h2>
      <p>Dear ${escapeHtml(supervisorName)},</p>
      <p>
        ${escapeHtml(schoolName)} has placed the following ${escapeHtml(programName)} student${studentNames.length === 1 ? "" : "s"}
        with you at ${escapeHtml(siteName)}, ${escapeHtml(dates)}:
      </p>
      <ul>${studentNames.map((n) => `<li>${escapeHtml(n)}</li>`).join("")}</ul>
      <p>Your copy of the placement letter is attached.</p>
      <p>
        You'll approve their cases and hours, and complete their end-of-placement evaluation, on Praxxt:
        <a href="${escapeHtml(loginUrl)}">${escapeHtml(loginUrl)}</a>.
      </p>
      <p>Thank you,<br/>${escapeHtml(coordinatorName)}<br/>${escapeHtml(schoolName)}</p>
    </div>
  `;
}

// Sent to each student when a coordinator opens a clinical placement period.
export function placementPeriodOpenEmailHtml({
  studentName,
  programName,
  placementDates,
  deadline,
  minSelections,
  maxSelections,
  preferencesUrl,
}: {
  studentName: string;
  programName: string;
  placementDates: string;
  deadline: string;
  minSelections: number;
  maxSelections: number;
  preferencesUrl: string;
}): string {
  const range = minSelections === maxSelections ? `${minSelections}` : `${minSelections} to ${maxSelections}`;
  return `
    <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto;">
      <h2>Choose your clinical placement</h2>
      <p>Hi ${escapeHtml(studentName)},</p>
      <p>
        Clinical placement for ${escapeHtml(programName)} runs <strong>${escapeHtml(placementDates)}</strong>.
        Rank ${range} hospitals you'd like to be placed at, in order of preference, by <strong>${escapeHtml(deadline)}</strong>.
      </p>
      <p>
        <a href="${escapeHtml(preferencesUrl)}" style="display:inline-block;background:#5A3BF0;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;">
          Choose my hospitals
        </a>
      </p>
      <p style="color:#666;font-size:13px;">Places are limited at each hospital. Choices submitted earlier are considered first when a hospital fills up.</p>
    </div>
  `;
}

// Sent to a student when their eligibility letter is issued.
export function eligibilityIssuedEmailHtml({
  studentName,
  bodyName,
  examination,
  letterUrl,
}: {
  studentName: string;
  bodyName: string;
  examination: string;
  letterUrl: string;
}): string {
  return `
    <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto;">
      <h2>Your eligibility letter has been issued</h2>
      <p>Hi ${escapeHtml(studentName)},</p>
      <p>
        Your school has issued your letter of eligibility for the ${escapeHtml(examination)}, addressed to the ${escapeHtml(bodyName)}.
        The council can now see it.
      </p>
      <p>
        <a href="${escapeHtml(letterUrl)}" style="display:inline-block;background:#5A3BF0;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;">
          Download my letter
        </a>
      </p>
    </div>
  `;
}

// Sent when Praxxt adds a licensing council's staff member.
export function agencyInviteEmailHtml({
  name,
  councilName,
  loginUrl,
}: {
  name: string;
  councilName: string;
  loginUrl: string;
}): string {
  return `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
      <h2>Your Praxxt council account</h2>
      <p>Hi ${escapeHtml(name)},</p>
      <p>
        Praxxt has set up an account for you at the ${escapeHtml(councilName)}. Through it you can see
        every eligibility letter schools on Praxxt have issued to the council, check each candidate's
        clinical record, and download the letters.
      </p>
      <p>
        To sign in, go to <a href="${escapeHtml(loginUrl)}">${escapeHtml(loginUrl)}</a> and use
        "Email me a sign-in link" with this same email address.
      </p>
    </div>
  `;
}

// A short notice: heading, one or more paragraphs and an optional button.
// Used for letter revocations, council decisions and the council digest.
export function noticeEmailHtml({
  heading,
  greetingName,
  paragraphs,
  button,
  list,
}: {
  heading: string;
  greetingName?: string;
  paragraphs: string[];
  button?: { label: string; url: string };
  list?: string[];
}): string {
  return `
    <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto;">
      <h2>${escapeHtml(heading)}</h2>
      ${greetingName ? `<p>Hi ${escapeHtml(greetingName)},</p>` : ""}
      ${paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
      ${list && list.length ? `<ul>${list.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>` : ""}
      ${
        button
          ? `<p><a href="${escapeHtml(button.url)}" style="display:inline-block;background:#5A3BF0;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;">${escapeHtml(button.label)}</a></p>`
          : ""
      }
    </div>
  `;
}
