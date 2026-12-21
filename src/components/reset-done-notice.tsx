// Shown on a login page after someone chose a new password (?reset=done).
export function ResetDoneNotice({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <p role="status" className="mb-4 rounded-md border border-green-200 bg-green-50 px-3.5 py-2.5 text-sm text-green-800">
      Your password has been changed. Sign in with your new password.
    </p>
  );
}
