import { Document, Page, Text, View, Image, StyleSheet, Svg, Line, Rect } from "@react-pdf/renderer";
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
  institutionName: string;
  institutionDepartment?: string | null;
  institutionAddress?: string | null;
  signatoryName?: string | null;
  signatoryTitle?: string | null;
  logoUrl?: string | null;
};

const NAVY   = "#0D1F3C";
const GOLD   = "#B8963E";
const GOLD2  = "#D4AF5A";
const CREAM  = "#FDFAF3";
const MUTED  = "#6B7280";
const WHITE  = "#FFFFFF";

const styles = StyleSheet.create({
  page: {
    backgroundColor: CREAM,
    fontFamily: "Helvetica",
    padding: 0,
  },
  // Outer frame: navy thick border
  outerFrame: {
    margin: 18,
    borderWidth: 3,
    borderColor: NAVY,
    flex: 1,
    flexDirection: "column",
  },
  // Inner frame: thin gold border inset
  innerFrame: {
    margin: 6,
    borderWidth: 1,
    borderColor: GOLD,
    flex: 1,
    flexDirection: "column",
    padding: 28,
  },
  // Top navy bar inside inner frame
  topBar: {
    backgroundColor: NAVY,
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
    paddingHorizontal: 24,
  },
  topBarText: {
    color: GOLD2,
    fontSize: 9,
    fontFamily: "Helvetica-Bold",
    letterSpacing: 3,
    textTransform: "uppercase",
  },
  // Header: logo centred
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  logoImg: {
    width: 56,
    height: 56,
    objectFit: "contain",
    marginRight: 14,
  },
  logoPlaceholder: {
    width: 56,
    height: 56,
    backgroundColor: NAVY,
    borderRadius: 4,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
  },
  logoPlaceholderText: {
    color: WHITE,
    fontSize: 20,
    fontFamily: "Helvetica-Bold",
  },
  institutionName: {
    fontSize: 15,
    fontFamily: "Helvetica-Bold",
    color: NAVY,
  },
  institutionDept: {
    fontSize: 9,
    color: MUTED,
    marginTop: 2,
  },
  // Gold rule
  goldRule: { marginVertical: 14 },
  // Central body
  certLabel: {
    fontSize: 9,
    color: GOLD,
    letterSpacing: 2.5,
    textTransform: "uppercase",
    textAlign: "center",
    marginBottom: 8,
  },
  presentedLabel: {
    fontSize: 9,
    color: MUTED,
    textAlign: "center",
    letterSpacing: 1,
    textTransform: "uppercase",
    marginBottom: 6,
  },
  supervisorName: {
    fontSize: 30,
    fontFamily: "Helvetica-Bold",
    color: NAVY,
    textAlign: "center",
    marginBottom: 4,
  },
  supervisorTitle: {
    fontSize: 11,
    color: GOLD,
    textAlign: "center",
    marginBottom: 14,
    fontFamily: "Helvetica-Oblique",
  },
  bodyText: {
    fontSize: 11,
    color: NAVY,
    textAlign: "center",
    lineHeight: 1.7,
  },
  bold: { fontFamily: "Helvetica-Bold" },
  // Stats
  statsRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 36,
    marginTop: 18,
    marginBottom: 2,
  },
  statBox: {
    alignItems: "center",
    borderWidth: 1,
    borderColor: GOLD,
    paddingVertical: 8,
    paddingHorizontal: 20,
    borderRadius: 2,
  },
  statValue: {
    fontSize: 20,
    fontFamily: "Helvetica-Bold",
    color: NAVY,
  },
  statLabel: {
    fontSize: 7,
    color: MUTED,
    letterSpacing: 1,
    textTransform: "uppercase",
    marginTop: 2,
  },
  // Signature row
  sigRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginTop: 20,
  },
  sigBlock: { flex: 1 },
  sigUnderline: { marginBottom: 4 },
  sigName: { fontSize: 11, fontFamily: "Helvetica-Bold", color: NAVY },
  sigTitle: { fontSize: 9, color: MUTED, marginTop: 2 },
  sigAddress: { fontSize: 8, color: MUTED, marginTop: 3 },
  dateBlock: { alignItems: "flex-end" },
  dateLabel: { fontSize: 8, color: MUTED, letterSpacing: 1, textTransform: "uppercase" },
  dateValue: { fontSize: 10, fontFamily: "Helvetica-Bold", color: NAVY, marginTop: 2 },
  // Bottom bar
  bottomBar: {
    backgroundColor: NAVY,
    height: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 16,
  },
  bottomBarText: { color: GOLD2, fontSize: 7, letterSpacing: 1.5 },
});

function GoldRule({ width = 420 }: { width?: number }) {
  return (
    <Svg height={10} width={width} style={styles.goldRule}>
      <Line x1={0} y1={5} x2={width} y2={5} strokeWidth={0.75} stroke={GOLD} />
      <Line x1={0} y1={8} x2={width} y2={8} strokeWidth={0.3} stroke={GOLD2} />
    </Svg>
  );
}

function CornerDiamond({ size = 8 }: { size?: number }) {
  const h = size / 2;
  return (
    <Svg height={size} width={size}>
      <Rect x={h - 3} y={h - 3} width={6} height={6} transform={`rotate(45 ${h} ${h})`} fill={GOLD} />
    </Svg>
  );
}

export function SupervisorCertificateDocument({ data }: { data: CertificateData }) {
  const dateRange = `${formatDate(data.startDate)} – ${formatDate(data.endDate)}`;
  const issuedDate = formatDate(new Date());
  const sigName = data.signatoryName ?? data.institutionName;

  return (
    <Document title={`Certificate — ${data.supervisorName}`}>
      <Page size="A4" orientation="landscape" style={styles.page}>
        <View style={styles.outerFrame}>
          <View style={styles.innerFrame}>

            {/* Top navy header bar */}
            <View style={styles.topBar}>
              <Text style={styles.topBarText}>Certificate of Recognition · Clinical Supervision Award</Text>
            </View>

            {/* Institution header */}
            <View style={styles.headerRow}>
              {data.logoUrl ? (
                <Image src={data.logoUrl} style={styles.logoImg} />
              ) : (
                <View style={styles.logoPlaceholder}>
                  <Text style={styles.logoPlaceholderText}>P</Text>
                </View>
              )}
              <View>
                <Text style={styles.institutionName}>{data.institutionName}</Text>
                {data.institutionDepartment ? (
                  <Text style={styles.institutionDept}>{data.institutionDepartment}</Text>
                ) : null}
              </View>
            </View>

            <GoldRule width={700} />

            {/* Presented to */}
            <Text style={styles.presentedLabel}>This certificate is proudly presented to</Text>
            <Text style={styles.supervisorName}>{data.supervisorName}</Text>
            {data.supervisorTitle ? (
              <Text style={styles.supervisorTitle}>{data.supervisorTitle}</Text>
            ) : null}

            {/* Body text */}
            <Text style={styles.bodyText}>
              {"In recognition of dedicated service as Clinical Supervisor for "}
              <Text style={styles.bold}>{data.studentName}</Text>
              {" at "}
              <Text style={styles.bold}>{data.clinicalSiteName}</Text>
              {data.departmentName ? <Text style={styles.bold}>{` (${data.departmentName})`}</Text> : null}
            </Text>
            <Text style={[styles.bodyText, { marginTop: 4 }]}>
              {"during the period  "}
              <Text style={styles.bold}>{dateRange}</Text>
            </Text>

            {/* Stats */}
            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text style={styles.statValue}>{data.totalCases}</Text>
                <Text style={styles.statLabel}>Cases Supervised</Text>
              </View>
              {data.totalHours > 0 && (
                <View style={styles.statBox}>
                  <Text style={styles.statValue}>{Math.round(data.totalHours)}</Text>
                  <Text style={styles.statLabel}>Hours of Supervision</Text>
                </View>
              )}
            </View>

            <GoldRule width={700} />

            {/* Signature row */}
            <View style={styles.sigRow}>
              <View style={styles.sigBlock}>
                <Svg height={1} width={200} style={styles.sigUnderline}>
                  <Line x1={0} y1={1} x2={200} y2={1} strokeWidth={0.75} stroke={NAVY} />
                </Svg>
                <Text style={styles.sigName}>{sigName}</Text>
                {data.signatoryTitle ? (
                  <Text style={styles.sigTitle}>{data.signatoryTitle}</Text>
                ) : null}
                {data.institutionAddress ? (
                  <Text style={styles.sigAddress}>{data.institutionAddress}</Text>
                ) : null}
              </View>

              {/* Centre decoration */}
              <View style={{ alignItems: "center", paddingHorizontal: 24 }}>
                <CornerDiamond size={14} />
              </View>

              <View style={styles.dateBlock}>
                <Text style={styles.dateLabel}>Date of Issue</Text>
                <Text style={styles.dateValue}>{issuedDate}</Text>
              </View>
            </View>

            {/* Bottom bar */}
            <View style={styles.bottomBar}>
              <Text style={styles.bottomBarText}>Powered by Praxxt Digital Clinical Logbook · www.praxxt.com</Text>
            </View>

          </View>
        </View>
      </Page>
    </Document>
  );
}
