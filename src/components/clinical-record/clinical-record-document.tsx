import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import type { ClinicalRecordData } from "@/lib/clinical-record";
import { formatDate } from "@/lib/format-date";

const NAVY = "#17153B";
const MUTED = "#6E6B87";
const LINE = "#E4E2EF";

const styles = StyleSheet.create({
  page: { padding: 36, paddingBottom: 48, fontSize: 9.5, fontFamily: "Helvetica", color: "#2A2747" },
  school: { fontSize: 13, fontWeight: 700, color: NAVY, textAlign: "center" },
  dept: { fontSize: 9, color: MUTED, textAlign: "center", marginTop: 2 },
  title: { fontSize: 12, fontWeight: 700, textAlign: "center", marginTop: 10, marginBottom: 12, letterSpacing: 1 },
  h2: { fontSize: 10.5, fontWeight: 700, color: NAVY, marginTop: 14, marginBottom: 5, borderBottom: `1pt solid ${LINE}`, paddingBottom: 3 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  item: { width: "50%", marginBottom: 5 },
  label: { fontSize: 7.5, color: "#9E9BB5" },
  value: { fontSize: 9.5 },
  row: { flexDirection: "row", borderBottom: `0.5pt solid ${LINE}`, paddingVertical: 3.5 },
  headRow: { flexDirection: "row", borderBottom: `1pt solid #9E9BB5`, paddingVertical: 3.5, fontWeight: 700 },
  totalRow: { flexDirection: "row", paddingVertical: 5, fontWeight: 700 },
  note: { fontSize: 8, color: MUTED, marginTop: 4 },
  empty: { fontSize: 8.5, color: "#9E9BB5", fontStyle: "italic" },
  result: { marginTop: 8, padding: 8, border: `1pt solid ${NAVY}`, flexDirection: "row", justifyContent: "space-between" },
  signRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 34 },
  signBox: { width: "45%" },
  signLine: { borderTop: `0.75pt solid #2A2747`, paddingTop: 3, fontSize: 8.5 },
  footer: { position: "absolute", bottom: 20, left: 36, right: 36, fontSize: 7, color: "#9E9BB5", flexDirection: "row", justifyContent: "space-between" },
});

const pts = (n: number) => (Math.round(n * 10) / 10).toString();
const pct = (n: number | null) => (n === null ? "Not yet" : `${n.toFixed(1)}%`);

function Info({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.item}>
      <Text style={styles.label}>{label.toUpperCase()}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

export function ClinicalRecordDocument({ data, printedAt }: { data: ClinicalRecordData; printedAt: Date }) {
  const { rotation, score, stored } = data;
  const student = rotation.student;
  const parts = score ? score.parts.filter((p) => p.weight > 0) : [];
  const overridden = !!stored?.isOverridden && !!score?.complete;
  const finalScore = overridden ? stored!.finalScore : score?.computedFinalScore ?? 0;
  const passed = overridden ? stored!.passed : !!score?.passed;
  const level = student.cohort ? `${student.cohort.name} · ${student.cohort.academicYear}` : "—";

  return (
    <Document title={`${student.user.name} — Clinical record — ${rotation.clinicalSite.name}`}>
      <Page size="A4" style={styles.page}>
        <Text style={styles.school}>{data.institutionName}</Text>
        <Text style={styles.dept}>{data.departmentName ?? rotation.program.name}</Text>
        <Text style={styles.title}>CLINICAL PLACEMENT RECORD</Text>

        <Text style={styles.h2}>Student</Text>
        <View style={styles.grid}>
          <Info label="Name" value={student.user.name ?? "—"} />
          <Info label="Index / student ID" value={student.studentIdNumber} />
          <Info label="Programme" value={rotation.program.name} />
          <Info label="Level" value={level} />
        </View>

        <Text style={styles.h2}>Placement</Text>
        <View style={styles.grid}>
          <Info
            label="Clinical site"
            value={`${rotation.clinicalSite.name}${rotation.siteDepartment ? ` — ${rotation.siteDepartment.name}` : ""}`}
          />
          <Info label="Dates" value={`${formatDate(rotation.startDate)} – ${formatDate(rotation.endDate)}`} />
          <Info label="Clinical supervisor" value={rotation.supervisor.user.name ?? "—"} />
          <Info label="Wards" value={data.wards.length ? data.wards.join(", ") : "—"} />
          <Info
            label="Approved hours"
            value={data.requiredHours !== null ? `${pts(data.approvedHours)} of ${data.requiredHours} required` : pts(data.approvedHours)}
          />
          <Info
            label="Approved cases"
            value={data.requiredCases !== null ? `${data.cases.length} of ${data.requiredCases} required` : String(data.cases.length)}
          />
        </View>

        <Text style={styles.h2}>Clinical score</Text>
        {parts.length === 0 ? (
          <Text style={styles.empty}>No score yet.</Text>
        ) : (
          <View>
            <View style={styles.headRow}>
              <Text style={{ flex: 3 }}>Part</Text>
              <Text style={{ flex: 1, textAlign: "right" }}>Weight</Text>
              <Text style={{ flex: 1, textAlign: "right" }}>Result</Text>
              <Text style={{ flex: 1.3, textAlign: "right" }}>Points</Text>
            </View>
            {parts.map((p) => (
              <View key={p.key} style={styles.row}>
                <Text style={{ flex: 3 }}>{p.label}</Text>
                <Text style={{ flex: 1, textAlign: "right" }}>{pts(p.max)}%</Text>
                <Text style={{ flex: 1, textAlign: "right" }}>{pct(p.percent)}</Text>
                <Text style={{ flex: 1.3, textAlign: "right" }}>
                  {pts(p.earned)} / {pts(p.max)}
                </Text>
              </View>
            ))}
            <View style={styles.totalRow}>
              <Text style={{ flex: 5 }}>{score!.complete ? "Total" : "Total so far"}</Text>
              <Text style={{ flex: 1.3, textAlign: "right" }}>{pts(score!.computedFinalScore)} / 100</Text>
            </View>

            <View style={styles.result}>
              <Text style={{ fontWeight: 700 }}>
                {score!.complete ? `Final score: ${finalScore.toFixed(1)}%` : "Placement in progress: score not final"}
              </Text>
              <Text style={{ fontWeight: 700 }}>
                {score!.complete ? (passed ? "PASS" : "FAIL") : ""} {score!.complete ? `(pass mark ${pts(score!.passThreshold)}%)` : ""}
              </Text>
            </View>
            {overridden && (
              <Text style={styles.note}>
                Score set by the coordinator ({stored!.overriddenBy?.name ?? "coordinator"}): {stored!.overrideReason}. Calculated score:{" "}
                {score!.computedFinalScore.toFixed(1)}%.
              </Text>
            )}
            {score!.complete && score!.requirementsMissing.length > 0 && !overridden && (
              <Text style={styles.note}>Not passed: still needs {score!.requirementsMissing.join(" and ")}.</Text>
            )}
          </View>
        )}

        <Text style={styles.h2}>Final supervisor evaluation</Text>
        {data.finalEvaluation ? (
          <Text>
            Submitted {formatDate(data.finalEvaluation.date)} by {data.finalEvaluation.supervisorName}: {pct(score?.supervisorScore ?? null)}
          </Text>
        ) : (
          <Text style={styles.empty}>Not yet submitted.</Text>
        )}

        <Text style={styles.h2}>Weekly ward evaluations ({data.unitEvaluations.length})</Text>
        {data.unitEvaluations.length === 0 ? (
          <Text style={styles.empty}>None completed.</Text>
        ) : (
          <View>
            <View style={styles.headRow}>
              <Text style={{ flex: 2 }}>Ward</Text>
              <Text style={{ flex: 2 }}>Period</Text>
              <Text style={{ flex: 3 }}>Evaluated by</Text>
              <Text style={{ flex: 1, textAlign: "right" }}>Score</Text>
            </View>
            {data.unitEvaluations.map((u, i) => (
              <View key={i} style={styles.row} wrap={false}>
                <Text style={{ flex: 2 }}>{u.unitName}</Text>
                <Text style={{ flex: 2 }}>
                  {formatDate(u.periodStart)} – {formatDate(u.periodEnd)}
                </Text>
                <Text style={{ flex: 3 }}>
                  {u.evaluator}
                  {u.rank ? `, ${u.rank}` : ""}
                  {u.licence ? ` (${u.licence})` : ""}
                </Text>
                <Text style={{ flex: 1, textAlign: "right" }}>{pct(u.percent)}</Text>
              </View>
            ))}
          </View>
        )}

        <Text style={styles.h2}>Approved cases ({data.cases.length})</Text>
        {data.cases.length === 0 ? (
          <Text style={styles.empty}>No approved cases.</Text>
        ) : (
          <View>
            <View style={styles.headRow}>
              <Text style={{ flex: 1.3 }}>Date</Text>
              <Text style={{ flex: 3 }}>Case</Text>
              <Text style={{ flex: 1.7 }}>Ward</Text>
              <Text style={{ flex: 2 }}>Approved by</Text>
            </View>
            {data.cases.map((c) => (
              <View key={c.id} style={styles.row} wrap={false}>
                <Text style={{ flex: 1.3 }}>{formatDate(c.date)}</Text>
                <Text style={{ flex: 3 }}>{c.title}</Text>
                <Text style={{ flex: 1.7 }}>{c.ward ?? "—"}</Text>
                <Text style={{ flex: 2 }}>{c.approvedBy ?? "—"}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={styles.signRow} wrap={false}>
          <View style={styles.signBox}>
            <Text style={styles.signLine}>Clinical supervisor: {rotation.supervisor.user.name}</Text>
            <Text style={styles.note}>Signature and date</Text>
          </View>
          <View style={styles.signBox}>
            <Text style={styles.signLine}>Clinical coordinator</Text>
            <Text style={styles.note}>Signature, stamp and date</Text>
          </View>
        </View>

        <View style={styles.footer} fixed>
          <Text>Printed from Praxxt on {formatDate(printedAt)}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
