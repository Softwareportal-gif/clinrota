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
// react-pdf SVG does NOT support rgba() — hex + fillOpacity / strokeOpacity only
const CIRCLE_HEX     = "#B4B4DC";  // lavender fill
const CIRCLE_OPACITY = 0.28;       // visible like Northwestern
const ARC_HEX        = "#4A4A8A";  // dark navy-purple for arc text
const ARC_OPACITY    = 0.88;       // clearly readable

// SVGTextProps in @react-pdf/renderer doesn't expose presentation attrs in TypeScript
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const SvgText = Text as React.ComponentType<any>;

// ─── Circular arc text ────────────────────────────────────────────────────────
// topArc=true  → chars read along the top (through 270°), rotation = deg+90
// topArc=false → chars read along the bottom (through 90°), rotation = deg-90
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

// ─── Circle geometry — large, nearly fills the page width like Northwestern ───
// A4 portrait = 595pt wide. Inner border width ≈ 547pt (margin 24 each side).
const SVG_SIZE = 460;              // wide circle
const CX = 230, CY = 230;         // centre within SVG
const R  = 215;                    // radius — diameter 430pt ≈ 79% of inner width
const TEXT_R = 198;                // arc text sits inside the circle edge

const topArcStart = 192, topArcEnd = 348;
const botArcStart = 168, botArcEnd = 12;

const SVG_LEFT = Math.round((595 - SVG_SIZE) / 2);  // horizontally centred on page
const SVG_TOP  = 148;                                // just below the header area

const styles = StyleSheet.create({
  page: {
    backgroundColor: "#FFFFFF",
    fontFamily: "Helvetica",
    padding: 0,
  },
  border: {
    margin: 24,
    borderWidth: 1,
    borderColor: "#1A1A1A",
    flex: 1,
    flexDirection: "column",
    paddingHorizontal: 36,
    paddingTop: 28,
    paddingBottom: 28,
  },
  // ── Header: logo LEFT, institution name to its right (Northwestern style) ──
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  logoImg: {
    width: 42,
    height: 42,
    objectFit: "contain",
    marginRight: 10,
  },
  headerText: {
    flexDirection: "column",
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
  // ── Certificate title ─────────────────────────────────────────────────────
  certTitle: {
    fontSize: 13,
    fontFamily: "Helvetica-Bold",
    color: GOLD,
    textAlign: "center",
    letterSpacing: 1.5,
    textTransform: "uppercase",
    marginBottom: 4,
  },
  // ── Body text (centred over the watermark circle) ─────────────────────────
  presentedLabel: {
    fontSize: 9,
    color: MUTED,
    textAlign: "center",
    letterSpacing: 0.5,
    marginBottom: 10,
    textTransform: "uppercase",
  },
  supervisorName: {
    fontSize: 26,
    fontFamily: "Helvetica-Bold",
    color: GOLD,          // GOLD — matches Northwestern where the recipient's name is gold
    textAlign: "center",
    marginBottom: 4,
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
    marginTop: 10,
  },
  hoursBold: {
    fontSize: 13,
    fontFamily: "Helvetica-Bold",
    color: NAVY,
  },
  // ── Footer — left-aligned, no border line ────────────────────────────────
  footer: {
    marginTop: 12,
  },
  footerDept:  { fontSize: 9,  fontFamily: "Helvetica-Bold", color: NAVY },
  footerInst:  { fontSize: 8,  color: MUTED, marginTop: 1 },
  footerAddr:  { fontSize: 7,  color: MUTED, marginTop: 1 },
});

export function SupervisorCertificateDocument({ data }: { data: CertificateData }) {
  const startFmt = formatDate(data.startDate);
  const endFmt   = formatDate(data.endDate);

  // Arc text: department on top, institution name on bottom
  const topText    = (data.institutionDepartment ?? data.institutionName).toUpperCase();
  const bottomText = data.institutionName.toUpperCase();

  return (
    <Document title={`Certificate — ${data.supervisorName}`}>
      <Page size="A4" orientation="portrait" style={styles.page}>

        {/* ── Large circular watermark — absolutely positioned behind content ── */}
        <View style={{ position: "absolute", top: SVG_TOP, left: SVG_LEFT }}>
          <Svg width={SVG_SIZE} height={SVG_SIZE}>
            {/* Lavender circle fill */}
            <Circle
              cx={CX} cy={CY} r={R}
              fill={CIRCLE_HEX}
              fillOpacity={CIRCLE_OPACITY}
            />
            {/* Very thin circle outline */}
            <Circle
              cx={CX} cy={CY} r={R}
              fill="none"
              stroke={ARC_HEX}
              strokeOpacity={0.15}
              strokeWidth={0.5}
            />
            {/* Department name arced around the top */}
            {arcChars(topText, CX, CY, TEXT_R, topArcStart, topArcEnd, 10, true)}
            {/* Institution name arced around the bottom */}
            {arcChars(bottomText, CX, CY, TEXT_R, botArcStart, botArcEnd, 10, false)}
          </Svg>
        </View>

        {/* ── Main content ─────────────────────────────────────────────────── */}
        <View style={styles.border}>

          {/* Institution header — logo LEFT + name to the right */}
          <View style={styles.headerRow}>
            {data.logoUrl ? <Image src={data.logoUrl} style={styles.logoImg} /> : null}
            <View style={styles.headerText}>
              <Text style={styles.institutionName}>{data.institutionName}</Text>
              {data.institutionDepartment
                ? <Text style={styles.institutionDept}>{data.institutionDepartment}</Text>
                : null}
            </View>
          </View>

          {/* Certificate title — no divider, like Northwestern */}
          <Text style={styles.certTitle}>Certificate of Clinical Supervision</Text>

          {/* Body — centred over the circle watermark */}
          <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>

            <Text style={styles.presentedLabel}>This certificate is presented to</Text>

            {/* Supervisor name in GOLD — matches Northwestern recipient name style */}
            <Text style={styles.supervisorName}>{data.supervisorName}</Text>

            <Text style={[styles.bodyLine, { marginTop: 8 }]}>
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
              <Text style={[styles.hoursText]}>
                {"for a total of "}
                <Text style={styles.hoursBold}>{Math.round(data.totalHours)}</Text>
                {" hours of supervision"}
              </Text>
            )}
          </View>

          {/* Footer — left-aligned, no top border, like Northwestern */}
          <View style={styles.footer}>
            {(data.signatoryName || data.institutionDepartment) && (
              <Text style={styles.footerDept}>
                {data.signatoryName ?? data.institutionDepartment ?? ""}
                {data.signatoryTitle ? `, ${data.signatoryTitle}` : ""}
              </Text>
            )}
            <Text style={styles.footerInst}>{data.institutionName}</Text>
            {data.institutionAddress
              ? <Text style={styles.footerAddr}>{data.institutionAddress}</Text>
              : null}
          </View>

        </View>
      </Page>
    </Document>
  );
}
