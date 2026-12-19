import { Document, Page, Text, View, Image, StyleSheet, Line, Svg } from "@react-pdf/renderer";
import { formatDate } from "@/lib/format-date";

export type CertificateData = {
  supervisorName: string;
  supervisorTitle?: string | null;
  studentName: string;
  clinicalSiteName: string;
  departmentName?: string | null;
  startDate: Date;
  endDate: Date;
  totalCases: number;
  totalHours: number;
  // Institution
  institutionName: string;
  institutionDepartment?: string | null;
  institutionAddress?: string | null;
  signatoryName?: string | null;
  signatoryTitle?: string | null;
  logoUrl?: string | null; // base64 data URL or public URL
};

const NAVY = "#1A2F4A";
const TEAL = "#028090";
const MINT = "#02C39A";
const MUTED = "#718096";
const LIGHT = "#F0F8FA";

const styles = StyleSheet.create({
  page: {
    paddingHorizontal: 48,
    paddingVertical: 40,
    fontFamily: "Helvetica",
    backgroundColor: "#FFFFFF",
    color: NAVY,
  },
  topBorder: { height: 6, backgroundColor: TEAL, marginBottom: 28 },
  header: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 24 },
  logoBox: { width: 80, height: 48, objectFit: "contain" },
  institutionBlock: { flex: 1, paddingLeft: 12 },
  institutionName: { fontSize: 13, fontFamily: "Helvetica-Bold", color: NAVY },
  institutionDept: { fontSize: 9, color: MUTED, marginTop: 2 },
  praxxtBadge: { fontSize: 8, color: TEAL, marginTop: 4 },
  divider: { borderBottom: `1pt solid ${MINT}`, marginBottom: 20 },
  titleSection: { alignItems: "center", marginBottom: 28 },
  certLabel: { fontSize: 10, color: TEAL, letterSpacing: 2, textTransform: "uppercase", marginBottom: 6 },
  certTitle: { fontSize: 22, fontFamily: "Helvetica-Bold", color: NAVY, textAlign: "center" },
  certSubtitle: { fontSize: 11, color: MUTED, marginTop: 4, textAlign: "center" },
  body: { backgroundColor: LIGHT, borderRadius: 6, padding: 24, marginBottom: 24 },
  presentedTo: { fontSize: 10, color: MUTED, textAlign: "center", marginBottom: 4 },
  supervisorName: { fontSize: 26, fontFamily: "Helvetica-Bold", color: TEAL, textAlign: "center", marginBottom: 2 },
  supervisorTitle: { fontSize: 11, color: NAVY, textAlign: "center", marginBottom: 16 },
  bodyText: { fontSize: 11, color: NAVY, textAlign: "center", lineHeight: 1.6 },
  bold: { fontFamily: "Helvetica-Bold" },
  statsRow: { flexDirection: "row", justifyContent: "center", gap: 32, marginTop: 20 },
  stat: { alignItems: "center" },
  statValue: { fontSize: 22, fontFamily: "Helvetica-Bold", color: TEAL },
  statLabel: { fontSize: 8, color: MUTED, textTransform: "uppercase", letterSpacing: 1, marginTop: 2 },
  signatorySection: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: 24 },
  sigLine: { flex: 1 },
  sigLabel: { fontSize: 9, color: MUTED, marginBottom: 4 },
  sigName: { fontSize: 11, fontFamily: "Helvetica-Bold", color: NAVY },
  sigTitle: { fontSize: 9, color: MUTED, marginTop: 2 },
  dateSeal: { alignItems: "flex-end" },
  dateLabel: { fontSize: 9, color: MUTED },
  dateValue: { fontSize: 10, fontFamily: "Helvetica-Bold", color: NAVY, marginTop: 2 },
  bottomBorder: { height: 3, backgroundColor: MINT, marginTop: 28 },
  footer: { marginTop: 10, flexDirection: "row", justifyContent: "space-between" },
  footerText: { fontSize: 7, color: MUTED },
});

export function SupervisorCertificateDocument({ data }: { data: CertificateData }) {
  const dateRange = `${formatDate(data.startDate)} – ${formatDate(data.endDate)}`;
  const issuedDate = formatDate(new Date());

  return (
    <Document title={`Certificate — ${data.supervisorName}`}>
      <Page size="A4" orientation="landscape" style={styles.page}>
        {/* Top colour bar */}
        <View style={styles.topBorder} />

        {/* Header: logo + institution name */}
        <View style={styles.header}>
          {data.logoUrl ? (
            <Image src={data.logoUrl} style={styles.logoBox} />
          ) : (
            <View style={{ width: 80, height: 48, backgroundColor: TEAL, borderRadius: 4, justifyContent: "center", alignItems: "center" }}>
              <Text style={{ color: "#fff", fontSize: 14, fontFamily: "Helvetica-Bold" }}>P</Text>
            </View>
          )}
          <View style={styles.institutionBlock}>
            <Text style={styles.institutionName}>{data.institutionName}</Text>
            {data.institutionDepartment ? (
              <Text style={styles.institutionDept}>{data.institutionDepartment}</Text>
            ) : null}
            <Text style={styles.praxxtBadge}>Powered by Praxxt · www.praxxt.com</Text>
          </View>
        </View>

        <View style={styles.divider} />

        {/* Certificate title */}
        <View style={styles.titleSection}>
          <Text style={styles.certLabel}>Certificate of Appreciation</Text>
          <Text style={styles.certTitle}>Clinical Supervision Award</Text>
          <Text style={styles.certSubtitle}>In recognition of outstanding commitment to clinical training</Text>
        </View>

        {/* Body */}
        <View style={styles.body}>
          <Text style={styles.presentedTo}>THIS CERTIFICATE IS PRESENTED TO</Text>
          <Text style={styles.supervisorName}>{data.supervisorName}</Text>
          {data.supervisorTitle ? (
            <Text style={styles.supervisorTitle}>{data.supervisorTitle}</Text>
          ) : null}
          <Text style={styles.bodyText}>
            For serving as a Clinical Supervisor for{" "}
            <Text style={styles.bold}>{data.studentName}</Text>
            {" "}at{" "}
            <Text style={styles.bold}>{data.clinicalSiteName}</Text>
            {data.departmentName ? (
              <Text style={styles.bold}>{` — ${data.departmentName}`}</Text>
            ) : null}
          </Text>
          <Text style={[styles.bodyText, { marginTop: 4 }]}>
            from{" "}
            <Text style={styles.bold}>{dateRange}</Text>
          </Text>

          {/* Stats */}
          <View style={styles.statsRow}>
            <View style={styles.stat}>
              <Text style={styles.statValue}>{data.totalCases}</Text>
              <Text style={styles.statLabel}>Cases supervised</Text>
            </View>
            {data.totalHours > 0 && (
              <View style={styles.stat}>
                <Text style={styles.statValue}>{Math.round(data.totalHours)}</Text>
                <Text style={styles.statLabel}>Hours of supervision</Text>
              </View>
            )}
          </View>
        </View>

        {/* Signature + date */}
        <View style={styles.signatorySection}>
          <View style={styles.sigLine}>
            <Text style={styles.sigLabel}>Signed by</Text>
            <Text style={styles.sigName}>{data.signatoryName ?? data.institutionName}</Text>
            {data.signatoryTitle ? (
              <Text style={styles.sigTitle}>{data.signatoryTitle}</Text>
            ) : null}
            {data.institutionAddress ? (
              <Text style={[styles.sigTitle, { marginTop: 6 }]}>{data.institutionAddress}</Text>
            ) : null}
          </View>
          <View style={styles.dateSeal}>
            <Text style={styles.dateLabel}>DATE OF ISSUE</Text>
            <Text style={styles.dateValue}>{issuedDate}</Text>
          </View>
        </View>

        {/* Bottom bar */}
        <View style={styles.bottomBorder} />

        <View style={styles.footer}>
          <Text style={styles.footerText}>Praxxt Digital Clinical Logbook Platform · www.praxxt.com</Text>
          <Text style={styles.footerText}>Generated {issuedDate}</Text>
        </View>
      </Page>
    </Document>
  );
}
