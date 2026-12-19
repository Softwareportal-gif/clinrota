import React from "react";
import { Document, Page, Text, View, Image, StyleSheet, Svg, Circle, Polygon } from "@react-pdf/renderer";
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

const NAVY       = "#0D1F3C";
const GOLD       = "#B8963E";
const GOLD_LIGHT = "#F5E8C0";
const IVORY      = "#FFFEF7";
const IVORY_FTR  = "#F5F0E6";
const WHITE      = "#FFFFFF";
const MUTED_W    = "#A8BDD0"; // muted white-ish for text on navy bg
const MUTED      = "#9CA3AF";
const BODY       = "#555555";

// SVG Polygon has loose TypeScript types in react-pdf
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const SvgPolygon = Polygon as React.ComponentType<any>;

function starPoints(cx: number, cy: number, outerR: number, innerR: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    pts.push(`${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`);
  }
  return pts.join(" ");
}

const MEDAL = 110;
const MCX   = 55;
const MCY   = 55;

const styles = StyleSheet.create({
  page: {
    backgroundColor: IVORY,
    fontFamily: "Helvetica",
    padding: 0,
    flexDirection: "column",
  },

  // ── Navy header band ────────────────────────────────────────────────────────
  header: {
    backgroundColor: NAVY,
    paddingHorizontal: 36,
    paddingTop: 18,
    paddingBottom: 18,
    flexDirection: "row",
    alignItems: "center",
  },
  logoImg: {
    width: 40,
    height: 40,
    objectFit: "contain",
    marginRight: 14,
  },
  headerTextCol: { flexDirection: "column" },
  instName:  { fontSize: 15, fontFamily: "Helvetica-Bold", color: WHITE },
  instDept:  { fontSize: 8,  color: MUTED_W, marginTop: 3, letterSpacing: 0.5 },

  // ── Gold title bar ──────────────────────────────────────────────────────────
  titleBar: {
    backgroundColor: GOLD,
    paddingVertical: 9,
    paddingHorizontal: 36,
    alignItems: "center",
  },
  titleText: {
    fontSize: 10,
    fontFamily: "Helvetica-Bold",
    color: WHITE,
    letterSpacing: 2.5,
    textTransform: "uppercase",
  },

  // ── Main content ────────────────────────────────────────────────────────────
  content: {
    flex: 1,
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 60,
    paddingTop: 32,
    paddingBottom: 24,
  },

  presentedLabel: {
    fontSize: 9,
    color: MUTED,
    letterSpacing: 0.5,
    textTransform: "uppercase",
    marginBottom: 6,
    marginTop: 24,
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
    marginBottom: 20,
  },

  bodyLine: {
    fontSize: 11,
    color: BODY,
    textAlign: "center",
    lineHeight: 1.75,
  },
  bold: {
    fontFamily: "Helvetica-Bold",
    color: NAVY,
  },
  hoursBlock: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "center",
  },
  hoursNum:   { fontSize: 22, fontFamily: "Helvetica-Bold", color: NAVY },
  hoursLabel: { fontSize: 11, color: BODY, marginLeft: 5 },

  // ── Footer strip ────────────────────────────────────────────────────────────
  footer: {
    backgroundColor: IVORY_FTR,
    borderTopWidth: 0.5,
    borderTopColor: "#E8E0C8",
    paddingHorizontal: 36,
    paddingTop: 12,
    paddingBottom: 16,
  },
  footerSignatory: { fontSize: 9, fontFamily: "Helvetica-Bold", color: NAVY },
  footerInst:      { fontSize: 8, color: MUTED, marginTop: 2 },
  footerAddr:      { fontSize: 7, color: MUTED, marginTop: 1 },
});

export function SupervisorCertificateDocument({ data }: { data: CertificateData }) {
  const startFmt = formatDate(data.startDate);
  const endFmt   = formatDate(data.endDate);
  const star = starPoints(MCX, MCY, 26, 11);

  return (
    <Document title={`Certificate — ${data.supervisorName}`}>
      <Page size="A4" orientation="portrait" style={styles.page}>

        {/* ── Navy header band ──────────────────────────────────────────────── */}
        <View style={styles.header}>
          {data.logoUrl ? <Image src={data.logoUrl} style={styles.logoImg} /> : null}
          <View style={styles.headerTextCol}>
            <Text style={styles.instName}>{data.institutionName}</Text>
            {data.institutionDepartment
              ? <Text style={styles.instDept}>{data.institutionDepartment}</Text>
              : null}
          </View>
        </View>

        {/* ── Gold title bar ────────────────────────────────────────────────── */}
        <View style={styles.titleBar}>
          <Text style={styles.titleText}>Certificate of Clinical Supervision</Text>
        </View>

        {/* ── Main content ──────────────────────────────────────────────────── */}
        <View style={styles.content}>

          {/* Medal */}
          <Svg width={MEDAL} height={MEDAL}>
            {/* Outer gold ring */}
            <Circle cx={MCX} cy={MCY} r={50} fill={GOLD_LIGHT} stroke={GOLD} strokeWidth={2.5} />
            {/* Inner decorative ring */}
            <Circle cx={MCX} cy={MCY} r={40} fill="none" stroke={GOLD} strokeWidth={0.75} strokeOpacity={0.5} />
            {/* Star */}
            <SvgPolygon points={star} fill={GOLD} fillOpacity={0.95} />
          </Svg>

          <Text style={styles.presentedLabel}>Presented to</Text>
          <Text style={styles.supervisorName}>{data.supervisorName}</Text>
          {data.supervisorTitle
            ? <Text style={styles.supervisorTitle}>{data.supervisorTitle}</Text>
            : <View style={{ marginBottom: 16 }} />}

          <Text style={styles.bodyLine}>{"For serving as a Clinical Supervisor for"}</Text>

          <Text style={[styles.bodyLine, { marginTop: 4 }]}>
            <Text style={styles.bold}>{data.studentName}</Text>
            {data.clinicalSiteName
              ? <Text style={styles.bodyLine}>{" at "}<Text style={styles.bold}>{data.clinicalSiteName}</Text></Text>
              : null}
          </Text>

          <Text style={[styles.bodyLine, { marginTop: 4 }]}>
            {"from "}<Text style={styles.bold}>{startFmt}</Text>{" – "}<Text style={styles.bold}>{endFmt}</Text>
          </Text>

          {data.totalHours > 0 && (
            <View style={styles.hoursBlock}>
              <Text style={styles.hoursNum}>{Math.round(data.totalHours)}</Text>
              <Text style={styles.hoursLabel}>{" hours of clinical supervision"}</Text>
            </View>
          )}
        </View>

        {/* ── Footer strip ──────────────────────────────────────────────────── */}
        <View style={styles.footer}>
          {(data.signatoryName || data.institutionDepartment) && (
            <Text style={styles.footerSignatory}>
              {data.signatoryName ?? data.institutionDepartment ?? ""}
              {data.signatoryTitle ? `, ${data.signatoryTitle}` : ""}
            </Text>
          )}
          <Text style={styles.footerInst}>{data.institutionName}</Text>
          {data.institutionAddress
            ? <Text style={styles.footerAddr}>{data.institutionAddress}</Text>
            : null}
        </View>

      </Page>
    </Document>
  );
}
