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

// ─── Palette ─────────────────────────────────────────────────────────────────
const NAVY         = "#0D1F3C";
const GOLD         = "#B8963E";
const MUTED        = "#6B7280";
// react-pdf SVG does NOT support rgba() — use hex + fillOpacity / strokeOpacity
const CIRCLE_HEX   = "#B4B4DC";   // lavender-grey circle fill
const CIRCLE_OPACITY = 0.14;      // very transparent watermark
const ARC_HEX      = "#8080B8";   // arc text colour (hex only)
const ARC_OPACITY  = 0.45;        // subtle arc text

// SVGTextProps in @react-pdf/renderer doesn't expose fontSize / fill / fontFamily
// as named TypeScript props but they are valid SVG presentation attributes at runtime.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const SvgText = Text as React.ComponentType<any>;

// ─── Circular arc text helper ─────────────────────────────────────────────────
// topArc=true  → chars read along the top (through 270°), rotation = deg+90
// topArc=false → chars read along the bottom, degrees go high→low, rotation = deg-90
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
        x={x}
        y={y}
        fontSize={fontSize}
        fill={ARC_HEX}
        fillOpacity={ARC_OPACITY}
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
  // Single thin black outer border (like the Northwestern sample)
  border: {
    margin: 24,
    borderWidth: 1,
    borderColor: "#1A1A1A",
    flex: 1,
    flexDirection: "column",
    paddingHorizontal: 32,
    paddingTop: 28,
    paddingBottom: 24,
  },
  // ── Institution header ────────────────────────────────────────────────────
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  logoImg: {
    width: 44,
    height: 44,
    objectFit: "contain",
    marginRight: 10,
  },
  institutionName: {
    fontSize: 15,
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
    borderBottomWidth: 0.5,
    borderBottomColor: GOLD,
    marginVertical: 10,
    marginHorizontal: 20,
  },
  // ── Certificate title ─────────────────────────────────────────────────────
  certTitle: {
    fontSize: 13,
    fontFamily: "Helvetica-Bold",
    color: GOLD,
    textAlign: "center",
    letterSpacing: 1.5,
    textTransform: "uppercase",
    marginBottom: 2,
  },
  // ── Body text (over the circle) ───────────────────────────────────────────
  presentedLabel: {
    fontSize: 9,
    color: MUTED,
    textAlign: "center",
    letterSpacing: 0.5,
    marginBottom: 8,
    textTransform: "uppercase",
  },
  supervisorName: {
    fontSize: 26,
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
    marginBottom: 12,
  },
  bodyLine: {
    fontSize: 11,
    color: "#333333",
    textAlign: "center",
    lineHeight: 1.7,
  },
  bold: {
    fontFamily: "Helvetica-Bold",
    color: NAVY,
  },
  hoursText: {
    fontSize: 11,
    color: "#333333",
    textAlign: "center",
    marginTop: 8,
  },
  hoursBold: {
    fontSize: 13,
    fontFamily: "Helvetica-Bold",
    color: NAVY,
  },
  // ── Footer ────────────────────────────────────────────────────────────────
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginTop: 20,
    paddingTop: 10,
    borderTopWidth: 0.5,
    borderTopColor: "#CCCCCC",
  },
  footerLeft: { flex: 1 },
  footerSignatory: { fontSize: 9, fontFamily: "Helvetica-Bold", color: NAVY },
  footerInst:      { fontSize: 8, color: MUTED, marginTop: 1 },
  footerAddr:      { fontSize: 7, color: MUTED, marginTop: 1 },
  footerRight:     { alignItems: "flex-end" },
  dateLabel: { fontSize: 7, color: MUTED, letterSpacing: 0.5, textTransform: "uppercase" },
  dateValue: { fontSize: 9, fontFamily: "Helvetica-Bold", color: NAVY, marginTop: 2 },
  // Gold diamond accent (small decorative element in footer)
  diamond: { fontSize: 10, color: GOLD, marginTop: 4 },
});

export function SupervisorCertificateDocument({ data }: { data: CertificateData }) {
  const startFmt   = formatDate(data.startDate);
  const endFmt     = formatDate(data.endDate);
  const issuedDate = formatDate(new Date());

  // Arc text: use department for top arc, institution name for bottom
  const topText    = (data.institutionDepartment ?? data.institutionName).toUpperCase();
  const bottomText = data.institutionName.toUpperCase();

  // Circle geometry
  // A4 portrait = 595pt wide. Inner usable width ≈ 595 - 2*(24+1+32) = 481
  // SVG 280×280, centered → left = (481-280)/2 + 24 + 1 + 32 = 157.5 ≈ 158
  // Top of circle: below header (~110) + title (~30) + gap (~20) = top ~160
  const SVG_SIZE = 280;
  const CX = 140, CY = 140; // centre within the SVG
  const R  = 128;            // circle radius
  const TEXT_R = 113;        // arc text radius (inward from edge)

  // Top arc: 200°→340° (through 270°=top of circle)
  // Bottom arc: 160°→20° (decreasing = reads L→R from outside)
  const topArcStart = 205, topArcEnd = 335;
  const botArcStart = 155, botArcEnd = 25;

  // Absolute position of SVG in page coords (margin 24, border 1, hPad 32)
  const SVG_LEFT = Math.round((595 - SVG_SIZE) / 2);  // horizontally centred on page
  const SVG_TOP  = 160;

  return (
    <Document title={`Certificate — ${data.supervisorName}`}>
      <Page size="A4" orientation="portrait" style={styles.page}>

        {/* ── Circular watermark — absolutely behind all content ─────────── */}
        <View style={{ position: "absolute", top: SVG_TOP, left: SVG_LEFT }}>
          <Svg width={SVG_SIZE} height={SVG_SIZE}>
            {/* Lavender circle fill — MUST use hex + fillOpacity, not rgba() */}
            <Circle
              cx={CX} cy={CY} r={R}
              fill={CIRCLE_HEX}
              fillOpacity={CIRCLE_OPACITY}
            />
            {/* Thin circle outline */}
            <Circle
              cx={CX} cy={CY} r={R}
              fill="none"
              stroke={ARC_HEX}
              strokeOpacity={0.2}
              strokeWidth={0.5}
            />
            {/* Institution name arced around the top */}
            {arcChars(topText, CX, CY, TEXT_R, topArcStart, topArcEnd, 7, true)}
            {/* Institution name arced around the bottom */}
            {arcChars(bottomText, CX, CY, TEXT_R, botArcStart, botArcEnd, 7, false)}
          </Svg>
        </View>

        {/* ── Main content ─────────────────────────────────────────────────── */}
        <View style={styles.border}>

          {/* Institution header */}
          <View style={styles.headerRow}>
            {data.logoUrl ? <Image src={data.logoUrl} style={styles.logoImg} /> : null}
            <View>
              <Text style={styles.institutionName}>{data.institutionName}</Text>
              {data.institutionDepartment
                ? <Text style={styles.institutionDept}>{data.institutionDepartment}</Text>
                : null}
            </View>
          </View>

          {/* Gold divider */}
          <View style={styles.divider} />

          {/* Title */}
          <Text style={styles.certTitle}>Certificate of Clinical Supervision</Text>

          {/* Body — centred over the circle watermark */}
          <View style={{ flex: 1, justifyContent: "center", alignItems: "center", paddingVertical: 20 }}>

            <Text style={styles.presentedLabel}>This certificate is presented to</Text>

            <Text style={styles.supervisorName}>{data.supervisorName}</Text>

            {data.supervisorTitle
              ? <Text style={styles.supervisorTitle}>{data.supervisorTitle}</Text>
              : null}

            <Text style={[styles.bodyLine, { marginTop: 10 }]}>
              {"For serving as a Clinical Supervisor for"}
            </Text>
            <Text style={[styles.bodyLine, { marginTop: 4 }]}>
              <Text style={styles.bold}>{data.studentName}</Text>
              {data.clinicalSiteName
                ? <Text style={styles.bodyLine}>{" at "}<Text style={styles.bold}>{data.clinicalSiteName}</Text></Text>
                : null}
            </Text>
            <Text style={[styles.bodyLine, { marginTop: 8 }]}>
              {"from "}
              <Text style={styles.bold}>{startFmt}</Text>
              {" – "}
              <Text style={styles.bold}>{endFmt}</Text>
            </Text>

            {data.totalHours > 0 && (
              <Text style={[styles.hoursText, { marginTop: 10 }]}>
                {"for a total of "}
                <Text style={styles.hoursBold}>{Math.round(data.totalHours)}</Text>
                {" hours of supervision"}
              </Text>
            )}
          </View>

          {/* Footer */}
          <View style={styles.footer}>
            <View style={styles.footerLeft}>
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
              <Text style={styles.diamond}>◆</Text>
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
