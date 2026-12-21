import QRCode from "qrcode";
import { Document, Font, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { durationLabel, longDate } from "@/lib/placement-letter";
import { verifyUrl, type LoadedPlacementLetter } from "@/lib/placement-letter-server";

// Copies of one letter: the hospital's and supervisor's show the whole
// group; a student's has "STUDENT COPY" and their own row highlighted.
export type LetterCopy = { kind: "hospital" } | { kind: "supervisor" } | { kind: "student"; rotationId: string };

Font.registerHyphenationCallback((word) => [word]);

const INK = "#1F1D33";
const MUTED = "#5F5C75";
const RULE = "#D9D7E3";
const HIGHLIGHT = "#FFF3B0";

const s = StyleSheet.create({
  page: { paddingTop: 36, paddingBottom: 60, paddingHorizontal: 54, fontSize: 10.5, fontFamily: "Helvetica", color: INK, lineHeight: 1.4 },
  head: { flexDirection: "row", alignItems: "center", borderBottom: `1.5pt solid ${INK}`, paddingBottom: 10 },
  logo: { width: 58, height: 58, objectFit: "contain", marginRight: 12 },
  school: { fontSize: 14, fontFamily: "Helvetica-Bold", textTransform: "uppercase" },
  dept: { fontSize: 10.5, fontFamily: "Helvetica-Bold", marginTop: 1 },
  small: { fontSize: 8.5, color: MUTED },
  copyRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginTop: 12 },
  copyStamp: { fontSize: 9, fontFamily: "Helvetica-Bold", border: `1pt solid ${INK}`, paddingVertical: 2, paddingHorizontal: 6, alignSelf: "flex-start" },
  refs: { marginTop: 6, fontSize: 9.5 },
  qr: { width: 62, height: 62 },
  qrNote: { fontSize: 6.5, color: MUTED, textAlign: "center", width: 62 },
  addressee: { marginTop: 14 },
  subject: { marginTop: 12, fontFamily: "Helvetica-Bold", textDecoration: "underline" },
  para: { marginTop: 9, textAlign: "justify" },
  table: { marginTop: 10, border: `0.75pt solid ${INK}` },
  tr: { flexDirection: "row", borderTop: `0.5pt solid ${RULE}` },
  th: { flexDirection: "row", backgroundColor: "#EEEDF4", fontFamily: "Helvetica-Bold", fontSize: 9 },
  cNo: { width: 26, padding: 4, textAlign: "center" },
  cName: { flex: 1, padding: 4 },
  cId: { width: 130, padding: 4 },
  cLevel: { width: 72, padding: 4 },
  cUnit: { width: 92, padding: 4 },
  bullet: { flexDirection: "row", marginTop: 3, paddingLeft: 8 },
  sign: { marginTop: 18 },
  signature: { width: 120, height: 42, objectFit: "contain", marginTop: 4 },
  signGap: { height: 38 },
  cc: { marginTop: 14, fontSize: 9, color: MUTED },
  footer: { position: "absolute", bottom: 26, left: 54, right: 54, borderTop: `0.5pt solid ${RULE}`, paddingTop: 5, fontSize: 7.5, color: MUTED, textAlign: "center" },
});

function copyLabel(letter: LoadedPlacementLetter, copy: LetterCopy): string {
  if (copy.kind === "hospital") return "HOSPITAL COPY";
  if (copy.kind === "supervisor") return "SUPERVISOR COPY";
  const mine = letter.students.find((st) => st.rotationId === copy.rotationId);
  return `STUDENT COPY: ${mine?.rotation.student.user.name ?? ""}`;
}

function PlacementLetterDocument({ letter, copy, qr }: { letter: LoadedPlacementLetter; copy: LetterCopy; qr: string }) {
  const school = letter.program.institution;
  const settings = school.settings;
  const site = letter.clinicalSite;
  const levels = [...new Set(letter.students.map((st) => st.rotation.cohort?.name).filter(Boolean))];
  const hasUnits = letter.students.some((st) => st.rotation.siteDepartment);
  const count = letter.students.length;
  const contactLine = [settings?.address, school.contactPhone, school.contactEmail].filter(Boolean).join(" · ");
  const supervisorTitle = letter.supervisor.professionalTitle ? `, ${letter.supervisor.professionalTitle}` : "";
  const highlight = copy.kind === "student" ? copy.rotationId : null;

  return (
    <Document title={`Placement letter ${letter.reference}`} author={school.name}>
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

        <View style={s.copyRow}>
          <View>
            <Text style={s.copyStamp}>{copyLabel(letter, copy)}</Text>
            <View style={s.refs}>
              <Text>Our Ref: {letter.reference}</Text>
              <Text>Verification code: {letter.verifyCode}</Text>
              <Text style={{ marginTop: 6 }}>{longDate(letter.createdAt)}</Text>
            </View>
          </View>
          <View>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt */}
            <Image src={qr} style={s.qr} />
            <Text style={s.qrNote}>Scan to verify</Text>
          </View>
        </View>

        <View style={s.addressee}>
          <Text>{site.contactName ? site.contactName : "The Director of Nursing Services / Nurse Manager"}</Text>
          <Text>{site.name}</Text>
          {site.location ? <Text>{site.location}</Text> : null}
          <Text style={{ marginTop: 4, fontFamily: "Helvetica-Oblique" }}>
            Attention: {letter.supervisor.user.name}
            {supervisorTitle}, Clinical Supervisor
          </Text>
        </View>

        <Text style={{ marginTop: 12 }}>Dear Sir/Madam,</Text>
        <Text style={s.subject}>
          INTRODUCTION OF STUDENT{count === 1 ? "" : "S"} FOR CLINICAL PLACEMENT: {letter.program.name.toUpperCase()}
          {levels.length === 1 ? `, ${levels[0]!.toUpperCase()}` : ""}
        </Text>

        <Text style={s.para}>
          We write to introduce the under-listed student{count === 1 ? "" : "s"} of {settings?.departmentName ?? letter.program.name},{" "}
          {school.name}, for clinical placement at your facility from {longDate(letter.startDate, true)} to{" "}
          {longDate(letter.endDate, true)} ({durationLabel(letter.startDate, letter.endDate)}).
        </Text>

        <View style={s.table}>
          <View style={s.th}>
            <Text style={s.cNo}>No.</Text>
            <Text style={s.cName}>Name</Text>
            <Text style={s.cId}>Student ID</Text>
            <Text style={s.cLevel}>Level</Text>
            {hasUnits && <Text style={s.cUnit}>Unit</Text>}
          </View>
          {letter.students.map((st, i) => {
            const mine = st.rotationId === highlight;
            return (
              <View key={st.rotationId} style={[s.tr, mine ? { backgroundColor: HIGHLIGHT, fontFamily: "Helvetica-Bold" } : {}]} wrap={false}>
                <Text style={s.cNo}>{i + 1}</Text>
                <Text style={s.cName}>
                  {mine ? "> " : ""}
                  {st.rotation.student.user.name}
                </Text>
                <Text style={s.cId}>{st.rotation.student.studentIdNumber}</Text>
                <Text style={s.cLevel}>{st.rotation.cohort?.name ?? "—"}</Text>
                {hasUnits && <Text style={s.cUnit}>{st.rotation.siteDepartment?.name ?? "—"}</Text>}
              </View>
            );
          })}
        </View>

        <Text style={s.para}>
          The student{count === 1 ? " is" : "s are"} expected to report to the Nurse Manager on the first day at 8:00 am, in approved uniform and
          with their student ID card{count === 1 ? "" : "s"}. During the placement {count === 1 ? "the student" : "they"} will:
        </Text>
        <View style={s.bullet}>
          <Text>•  observe the hospital&apos;s rules and policies and keep patient information confidential;</Text>
        </View>
        <View style={s.bullet}>
          <Text>•  work under the supervision of {letter.supervisor.user.name}{supervisorTitle};</Text>
        </View>
        <View style={s.bullet}>
          <Text>•  record their cases and hours on Praxxt for their supervisor&apos;s approval.</Text>
        </View>
        <Text style={s.para}>
          The supervisor approves the students&apos; records and completes the end-of-placement evaluation on Praxxt.
        </Text>
        <Text style={s.para}>
          For any enquiries, please contact the {letter.signatoryTitle}, {letter.signatoryName}
          {letter.signatoryPhone ? `, on ${letter.signatoryPhone}` : ""} or {letter.signatoryEmail}.
        </Text>
        <Text style={s.para}>We count on your usual cooperation.</Text>

        <View style={s.sign} wrap={false}>
          <Text>Yours faithfully,</Text>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt */}
          {letter.signatureDataUrl ? <Image src={letter.signatureDataUrl} style={s.signature} /> : <View style={s.signGap} />}
          <Text style={{ fontFamily: "Helvetica-Bold" }}>{letter.signatoryName}</Text>
          <Text>{letter.signatoryTitle}</Text>
          <Text>{settings?.departmentName ?? letter.program.name}</Text>
        </View>

        <Text style={s.cc}>cc: Clinical Supervisor · Student{count === 1 ? "" : "s"} · Programme file</Text>

        <Text style={s.footer} fixed>
          Check this letter is genuine at {verifyUrl("").replace(/\/$/, "")} with code {letter.verifyCode} · Issued through Praxxt
        </Text>
      </Page>
    </Document>
  );
}

export async function renderPlacementLetterPdf(letter: LoadedPlacementLetter, copy: LetterCopy): Promise<Buffer> {
  const qr = await QRCode.toDataURL(verifyUrl(letter.verifyCode), { margin: 0, width: 240 });
  return renderToBuffer(<PlacementLetterDocument letter={letter} copy={copy} qr={qr} />);
}

export function placementLetterFileName(letter: LoadedPlacementLetter, copy: LetterCopy): string {
  const ref = letter.reference.replace(/\//g, "-");
  if (copy.kind !== "student") return `Placement-letter-${ref}-${copy.kind}.pdf`;
  const st = letter.students.find((x) => x.rotationId === copy.rotationId);
  const name = (st?.rotation.student.user.name ?? "student").replace(/[^A-Za-z0-9]+/g, "-");
  return `Placement-letter-${ref}-${name}.pdf`;
}

export function letterPdfResponse(buffer: Buffer, fileName: string): Response {
  return new Response(new Blob([buffer as unknown as BlobPart], { type: "application/pdf" }), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${fileName}"` },
  });
}
