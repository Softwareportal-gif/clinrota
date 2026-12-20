import { requireRole } from "@/lib/require-role";

// A starter file for the bulk placement upload. CSV opens straight in Excel.
export async function GET() {
  await requireRole("COORDINATOR");
  const csv = [
    "Name,Email,Student ID,1st choice,2nd choice,3rd choice",
    "Ama Serwaa,ama.serwaa@example.edu,10234,Korle Bu Teaching Hospital,Ridge Regional Hospital,37 Military Hospital",
  ].join("\r\n");
  return new Response(`\uFEFF${csv}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="bulk-placement-template.csv"',
    },
  });
}
