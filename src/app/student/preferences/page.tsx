import { redirect } from "next/navigation";

// Choosing hospitals now lives on My placements, beside the placements
// themselves. This address stays for links already sent in emails.
export default function StudentPreferencesPage() {
  redirect("/student/placements");
}
