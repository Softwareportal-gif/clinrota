import QRCode from "qrcode";
import { Document, Font, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { longDate } from "@/lib/placement-letter";
import { regulatoryBody } from "@/lib/regulatory-bodies";
import { verifyUrl } from "@/lib/placement-letter-server";
import type { LoadedEligibilityLetter } from "@/lib/eligibility-server";

Font.registerHyphenationCallback((word) => [word]);

const INK = "#1F1D33";
const MUTED = "#5F5C75";
const RULE = "#D9D7E3";

const s = StyleSheet.create({
  page: { paddingTop: 36, paddingBottom: 60, paddingHorizontal: 54, fontSize: 10.5, fontFamily: "Helvetica", color: INK, lineHeight: 1.45 },
  head: { flexDirection: "row", alignItems: "center", borderBottom: `1.5pt solid ${INK}`, paddingBottom: 10 },
  logo: { width: 58, height: 58, objectFit: "contain", marginRight: 12 },
  school: { fontSize: 14, fontFamily: "Helvetica-Bold", textTransform: "uppercase" },
  dept: { fontSize: 10.5, fontFamily: "Helvetica-Bold", marginTop: 1 },
  small: { fontSize: 8.5, color: MUTED },
  refRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginTop: 12 },
  qr: { width: 62, height: 62 },
  qrNote: { fontSize: 6.5, color: MUTED, textAlign: "center", width: 62 },
  subject: { marginTop: 12, fontFamily: "Helvetica-Bold", textDecoration: "underline" },
  para: { marginTop: 9, textAlign: "justify" },
  table: { marginTop: 10, border: `0.75pt solid ${INK}` },
  tr: { flexDirection: "row", borderTop: `0.5pt solid ${RULE}` },
  label: { width: 190, padding: 5, backgroundColor: "#EEEDF4", fontFamily: "Helvetica-Bold", fontSize: 9.5 },
  value: { flex: 1, padding: 5 },
  sign: { marginTop: 18 },
  signature: { width: 120, height: 42, objectFit: "contain", marginTop: 4 },
  signGap: { height: 38 },
  revoked: {
    position: "absolute",
    top: 300,
    left: 90,
    fontSize: 64,
    color: "#C0392B",
    opacity: 0.25,
    transform: "rotate(-25deg)",
    fontFamily: "Helvetica-Bold",
  },
  footer: { position: "absolute", bottom: 26, left: 54, right: 54, borderTop: `0.5pt solid ${RULE}`, paddingTop: 5, fontSize: 7.5, color: MUTED, textAlign: "center" },
});

const hours = (h: number) => (Number.isInteger(h) ? `${h}` : h.toFixed(1));

function EligibilityLetterDocument({ letter, qr }: { letter: LoadedEligibilityLetter; qr: string }) {
  const school = letter.program.institution;
  const settings = school.settings;
  const body = regulatoryBody(letter.regulatoryBody);
  const student = letter.student;
  const contactLine = [settings?.address, school.contactPhone, school.contactEmail].filter(Boolean).join(" · ");
  const rows: [string, string][] = [
    ["Name", student.user.name],
    ["Student ID", student.studentIdNumber],
    ["Programme", letter.program.name],
    ["Completed on", longDate(letter.completedOn)],
  ];
  // Training from before the school used Praxxt is certified by the school,
  // so it's listed apart from what supervisors approved on Praxxt.
  const hasPrior = letter.priorPlacements > 0 || letter.priorHours > 0 || letter.priorCases > 0;
  const onPraxxt = letter.placements > 0 || letter.clinicalHours > 0 || letter.approvedCases > 0;
  const record = (placements: number, h: number, cases: number) =>
    `${placements} placement${placements === 1 ? "" : "s"} · ${hours(h)} hour${h === 1 ? "" : "s"} · ${cases} case${cases === 1 ? "" : "s"}`;
  if (hasPrior) rows.push(["Before Praxxt (school record)", record(letter.priorPlacements, letter.priorHours, letter.priorCases)]);
  if (onPraxxt || !hasPrior) {
    rows.push([
      hasPrior ? "On Praxxt (supervisor-approved)" : "Clinical record (supervisor-approved)",
      record(letter.placements, letter.clinicalHours, letter.approvedCases),
    ]);
  }
  if (hasPrior && onPraxxt) {
    rows.push([
      "Total",
      record(letter.priorPlacements + letter.placements, letter.priorHours + letter.clinicalHours, letter.priorCases + letter.approvedCases),
    ]);
  }
  const recordNote = hasPrior
    ? onPraxxt
      ? "Training before the school used Praxxt is certified from the school's own records; the rest was kept on Praxxt, where each case and each hour was approved by the student's clinical supervisor."
      : "The clinical record above is certified from the school's own records."
    : "The clinical record above was kept on Praxxt, where each case and each hour was approved by the student's clinical supervisor.";

  return (
    <Document title={`Eligibility letter ${letter.reference}`} author={school.name}>
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt */}
          {settings?.logoUrl ? <Image src={settings.logoUrl} style={s.logo} /> : null}
          <View style={{ flex: 1 }}>
            <Text style={s.school}>{school.name}</Text>
            {settings?.departmentName ? <Text style={s.dept}>{settings.departmentName}</Text> : null}
            {contactLine ? <Text style={s.small}>{contactLine}</Text> : null}
          </View>
        </View>

        <View style={s.refRow}>
          <View>
            <Text>Our Ref: {letter.reference}</Text>
            <Text>Verification code: {letter.verifyCode}</Text>
            <Text style={{ marginTop: 6 }}>{longDate(letter.createdAt)}</Text>
          </View>
          <View>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt */}
            <Image src={qr} style={s.qr} />
            <Text style={s.qrNote}>Scan to verify</Text>
          </View>
        </View>

        <View style={{ marginTop: 14 }}>
          <Text>{body?.addressee ?? "The Registrar"}</Text>
          <Text>{body?.name ?? letter.regulatoryBody}</Text>
          {body?.address ? <Text>{body.address}</Text> : null}
        </View>

        <Text style={{ marginTop: 12 }}>Dear Sir/Madam,</Text>
        <Text style={s.subject}>LETTER OF ELIGIBILITY: {letter.examination.toUpperCase()}</Text>

        <Text style={s.para}>
          This is to certify that {student.user.name}, a student of {settings?.departmentName ?? letter.program.name}, {school.name}, completed
          the {letter.program.name} programme on {longDate(letter.completedOn)}, including the prescribed clinical training, and is eligible to
          sit the {letter.examination}.
        </Text>

        <View style={s.table}>
          {rows.map(([label, value], i) => (
            <View key={label} style={i === 0 ? { flexDirection: "row" } : s.tr}>
              <Text style={s.label}>{label}</Text>
              <Text style={s.value}>{value}</Text>
            </View>
          ))}
        </View>

        <Text style={s.para}>
          {recordNote}
          {body ? ` The ${body.short} can confirm this letter with the verification code below.` : ""}
        </Text>
        <Text style={s.para}>We would be grateful if the candidate is admitted to the examination. Thank you.</Text>

        <View style={s.sign} wrap={false}>
          <Text>Yours faithfully,</Text>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt */}
          {letter.signatureDataUrl ? <Image src={letter.signatureDataUrl} style={s.signature} /> : <View style={s.signGap} />}
          <Text style={{ fontFamily: "Helvetica-Bold" }}>{letter.signatoryName}</Text>
          <Text>{letter.signatoryTitle}</Text>
          <Text>{settings?.departmentName ?? letter.program.name}</Text>
          <Text style={s.small}>
            {[letter.signatoryPhone, letter.signatoryEmail].filter(Boolean).join(" · ")}
          </Text>
        </View>

        {letter.status === "REVOKED" && <Text style={s.revoked}>REVOKED</Text>}

        <Text style={s.footer} fixed>
          Check this letter is genuine at {verifyUrl("").replace(/\/$/, "")} with code {letter.verifyCode} · Issued through Praxxt
        </Text>
      </Page>
    </Document>
  );
}

export async function renderEligibilityLetterPdf(letter: LoadedEligibilityLetter): Promise<Buffer> {
  const qr = await QRCode.toDataURL(verifyUrl(letter.verifyCode), { margin: 0, width: 240 });
  return renderToBuffer(<EligibilityLetterDocument letter={letter} qr={qr} />);
}

export function eligibilityLetterFileName(letter: LoadedEligibilityLetter): string {
  const name = letter.student.user.name.replace(/[^A-Za-z0-9]+/g, "-");
  return `Eligibility-letter-${letter.reference.replace(/\//g, "-")}-${name}.pdf`;
}

export function eligibilityPdfResponse(letter: LoadedEligibilityLetter, buffer: Buffer): Response {
  return new Response(new Blob([buffer as unknown as BlobPart], { type: "application/pdf" }), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${eligibilityLetterFileName(letter)}"` },
  });
}
