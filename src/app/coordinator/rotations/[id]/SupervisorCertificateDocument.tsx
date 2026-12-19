import React from "react";
import { Document, Page, Text, View, Image, StyleSheet, Svg, Circle } from "@react-pdf/renderer";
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
const MUTED  = "#6B7280";
const CIRCLE_COLOR = "rgba(180,180,220,0.18)";
const CIRCLE_TEXT  = "rgba(130,130,180,0.55)";

// react-pdf's SVGTextProps doesn't declare fontSize/fill/fontFamily in its TypeScript
// definitions even though they are valid SVG presentation attributes at runtime.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const SvgText = Text as React.ComponentType<any>;

// ─── Circular text helper ─────────────────────────────────────────────────────
// Places each character individually around an arc.
// topArc=true  → degrees increase through top (270°), chars face outward with rotation = deg+90
// topArc=false → bottom arc, degrees go high→low so text reads L→R, rotation = deg-90
function arcChars(
  text: string,
  cx: number, cy: number,
  r: number,
  startDeg: number, endDeg: number,
  fontSize: number,
  topArc: boolean,
) {
  const chars = text.split("");
  return chars.map((ch, i) => {
    const frac = chars.length <= 1 ? 0.5 : i / (chars.length - 1);
    const deg  = startDeg + frac * (endDeg - startDeg);
    const rad  = (deg * Math.PI) / 180;
    const x    = cx + r * Math.cos(rad);
    const y    = cy + r * Math.sin(rad);
    const rot  = topArc ? deg + 90 : deg - 90;
    return (
      <SvgText
        key={i}
        x={x} y={y}
        fontSize={fontSize}
        fill={CIRCLE_TEXT}
        fontFamily="Helvetica-Bold"
        transform={`rotate(${rot} ${x} ${y})`}
        textAnchor="middle"
      >
        {ch}
      </SvgText>
    );
  });
}

const styles = StyleSheet.create({
  page: {
    backgroundColor: "#FFFFFF",
    fontFamily: "Helvetica",
    padding: 0,
  },
  // Outer border
  border: {
    margin: 20,
    borderWidth: 1.5,
    borderColor: "#1A1A1A",
    flex: 1,
    flexDirection: "column",
    paddingHorizontal: 28,
    paddingTop: 24,
    paddingBottom: 20,
  },
  // Header
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  logoImg: {
    width: 48,
    height: 48,
    objectFit: "contain",
    marginRight: 12,
  },
  institutionName: {
    fontSize: 16,
    fontFamily: "Helvetica-Bold",
    color: NAVY,
    textAlign: "center",
  },
  institutionDept: {
    fontSize: 9,
    color: MUTED,
    textAlign: "center",
    marginTop: 2,
  },
  divider: {
    borderBottomWidth: 0.75,
    borderBottomColor: "#CCCCCC",
    marginVertical: 10,
  },
  // Certificate title
  certTitle: {
    fontSize: 14,
    fontFamily: "Helvetica-Bold",
    color: GOLD,
    textAlign: "center",
    letterSpacing: 1,
    textTransform: "uppercase",
    marginBottom: 2,
  },
  // Body content — rendered over the circle
  presentedLabel: {
    fontSize: 9,
    color: MUTED,
    textAlign: "center",
    letterSpacing: 0.5,
    marginBottom: 6,
    textTransform: "uppercase",
  },
  supervisorName: {
    fontSize: 24,
    fontFamily: "Helvetica-Bold",
    color: NAVY,
    textAlign: "center",
    marginBottom: 2,
  },
  supervisorTitle: {
    fontSize: 10,
    color: GOLD,
    textAlign: "center",
    fontFamily: "Helvetica-Oblique",
    marginBottom: 10,
  },
  bodyText: {
    fontSize: 11,
    color: "#333333",
    textAlign: "center",
    lineHeight: 1.65,
  },
  bold: { fontFamily: "Helvetica-Bold", color: NAVY },
  hoursLine: {
    fontSize: 12,
    color: "#333333",
    textAlign: "center",
    marginTop: 6,
  },
  hoursBold: {
    fontSize: 14,
    fontFamily: "Helvetica-Bold",
    color: NAVY,
  },
  // Footer
  footerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginTop: 16,
    paddingTop: 10,
    borderTopWidth: 0.5,
    borderTopColor: "#CCCCCC",
  },
  footerLeft: { flex: 1 },
  footerDept: { fontSize: 9, fontFamily: "Helvetica-Bold", color: NAVY },
  footerInst: { fontSize: 8, color: MUTED, marginTop: 1 },
  footerAddr: { fontSize: 7, color: MUTED, marginTop: 1 },
  footerRight: { alignItems: "flex-end" },
  dateLabel: { fontSize: 7, color: MUTED, letterSpacing: 0.5, textTransform: "uppercase" },
  dateValue: { fontSize: 9, fontFamily: "Helvetica-Bold", color: NAVY, marginTop: 2 },
});

export function SupervisorCertificateDocument({ data }: { data: CertificateData }) {
  const startFmt  = formatDate(data.startDate);
  const endFmt    = formatDate(data.endDate);
  const issuedDate = formatDate(new Date());

  // Top arc text: department or institution name (uppercased)
  const topText    = (data.institutionDepartment ?? data.institutionName).toUpperCase();
  // Bottom arc text: 20–24 chars looks best; fallback to fixed string
  const bottomText = data.institutionName.length > 24
    ? data.institutionName.slice(0, 24).toUpperCase()
    : data.institutionName.toUpperCase();

  // Circle geometry (coordinate relative to the absolute SVG positioned on page)
  // Page 595×842, margin 20, border 1.5, hPad 28
  // Inner width ≈ 595 - 2*(20+1.5+28) = 495
  // SVG: 300×300, centered → left offset = (495-300)/2 = 97.5 + 20+1.5+28 = 147
  // On page: left=147, top≈190 (header ~100 + title ~40 + gap ~50)
  const CX = 150; // circle center in SVG coords
  const CY = 150;
  const R  = 138; // circle radius
  const TEXT_R = 122; // radius of circular text characters

  // Top arc: from 200° to 340° (through 270°=top)
  // Bottom arc: from 160° to 20° (decreasing = left-to-right from outside)
  const topArcStart  = 205;
  const topArcEnd    = 335;
  const botArcStart  = 155;
  const botArcEnd    = 25;

  return (
    <Document title={`Certificate — ${data.supervisorName}`}>
      <Page size="A4" orientation="portrait" style={styles.page}>

        {/* ── Circular watermark (absolutely positioned behind content) ─── */}
        <View style={{ position: "absolute", top: 188, left: 147 }}>
          <Svg height={300} width={300}>
            {/* Filled circle background */}
            <Circle cx={CX} cy={CY} r={R} fill={CIRCLE_COLOR} />
            {/* Thin circle stroke */}
            <Circle cx={CX} cy={CY} r={R} fill="none" strokeWidth={0.5} stroke="rgba(130,130,180,0.3)" />
            {/* Top arc text */}
            {arcChars(topText, CX, CY, TEXT_R, topArcStart, topArcEnd, 7.5, true)}
            {/* Bottom arc text */}
            {arcChars(bottomText, CX, CY, TEXT_R, botArcStart, botArcEnd, 7.5, false)}
          </Svg>
        </View>

        {/* ── Main content (renders on top of circle) ─────────────────── */}
        <View style={styles.border}>

          {/* Institution header */}
          <View style={styles.headerRow}>
            {data.logoUrl ? (
              <Image src={data.logoUrl} style={styles.logoImg} />
            ) : null}
            <View>
              <Text style={styles.institutionName}>{data.institutionName}</Text>
              {data.institutionDepartment ? (
                <Text style={styles.institutionDept}>{data.institutionDepartment}</Text>
              ) : null}
            </View>
          </View>

          <View style={styles.divider} />

          {/* Certificate title */}
          <Text style={styles.certTitle}>Certificate of Clinical Supervision</Text>

          {/* Body: flows over the circle */}
          <View style={{ flex: 1, justifyContent: "center", alignItems: "center", paddingVertical: 16 }}>
            <Text style={styles.presentedLabel}>This certificate is presented to</Text>

            <Text style={styles.supervisorName}>{data.supervisorName}</Text>

            {data.supervisorTitle ? (
              <Text style={styles.supervisorTitle}>{data.supervisorTitle}</Text>
            ) : null}

            <Text style={[styles.bodyText, { marginTop: 8 }]}>
              {"For serving as a Clinical Supervisor for"}
            </Text>
            <Text style={[styles.bodyText, { marginTop: 4 }]}>
              <Text style={styles.bold}>{data.studentName}</Text>
            </Text>
            <Text style={[styles.bodyText, { marginTop: 6 }]}>
              {"from "}
              <Text style={styles.bold}>{startFmt}</Text>
              {" – "}
              <Text style={styles.bold}>{endFmt}</Text>
            </Text>

            {data.totalHours > 0 && (
              <Text style={[styles.hoursLine, { marginTop: 8 }]}>
                {"for a total of "}
                <Text style={styles.hoursBold}>{Math.round(data.totalHours)} hours</Text>
              </Text>
            )}
          </View>

          {/* Footer */}
          <View style={styles.footerRow}>
            <View style={styles.footerLeft}>
              {data.signatoryName || data.institutionDepartment ? (
                <Text style={styles.footerDept}>
                  {data.signatoryName ?? data.institutionDepartment ?? ""}
                  {data.signatoryTitle ? `, ${data.signatoryTitle}` : ""}
                </Text>
              ) : null}
              <Text style={styles.footerInst}>{data.institutionName}</Text>
              {data.institutionAddress ? (
                <Text style={styles.footerAddr}>{data.institutionAddress}</Text>
              ) : null}
            </View>
            <View style={styles.footerRight}>
              <Text style={styles.dateLabel}>Date of Issue</Text>
              <Text style={styles.dateValue}>{issuedDate}</Text>
            </View>
          </View>

        </View>
      </Page>
    </Document>
  );
}
