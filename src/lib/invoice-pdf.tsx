import { readFile } from "node:fs/promises";
import path from "node:path";
import { Document, Font, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { appBaseUrl } from "@/lib/app-url";
import { formatMoneyCode, type TaxLine } from "@/lib/billing";
import { amountPaid, type LoadedInvoice } from "@/lib/billing-server";
import { formatDate, formatDateRange } from "@/lib/format-date";

// The Praxxt letterhead (letterhead/Praxxt-Letterhead.pdf) as an invoice.
// Wrap whole words only: the default splits "subscription" as "subscrip-tion".
Font.registerHyphenationCallback((word) => [word]);
const PURPLE = "#5A3BF0";
const INK = "#17153B";
const MUTED = "#6E6B87";
const RULE = "#E4E2EF";

const s = StyleSheet.create({
  page: { paddingTop: 40, paddingBottom: 70, paddingHorizontal: 50, fontSize: 10, fontFamily: "Helvetica", color: INK },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  logo: { width: 130 },
  headerRight: { alignItems: "flex-end" },
  tagline: { fontSize: 10, fontFamily: "Helvetica-Bold", color: PURPLE },
  headerSmall: { fontSize: 8.5, color: MUTED, marginTop: 2 },
  headerContact: { fontSize: 8.5, color: INK, marginTop: 2 },
  rule: { borderBottom: `2pt solid ${PURPLE}`, marginTop: 14, marginBottom: 22 },
  titleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 },
  title: { fontSize: 22, fontFamily: "Helvetica-Bold", letterSpacing: 1 },
  stamp: { fontSize: 12, fontFamily: "Helvetica-Bold", paddingVertical: 3, paddingHorizontal: 8, borderRadius: 3 },
  meta: { alignItems: "flex-end" },
  metaRow: { flexDirection: "row", marginBottom: 2 },
  metaLabel: { width: 80, textAlign: "right", color: MUTED, marginRight: 8, fontSize: 9 },
  metaValue: { fontSize: 9, fontFamily: "Helvetica-Bold" },
  blockLabel: { fontSize: 8, color: MUTED, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 3 },
  billTo: { marginBottom: 20 },
  tableHead: { flexDirection: "row", borderBottom: `1pt solid ${INK}`, paddingBottom: 4, fontFamily: "Helvetica-Bold", fontSize: 9 },
  tableRow: { flexDirection: "row", borderBottom: `0.5pt solid ${RULE}`, paddingVertical: 6 },
  cDesc: { flex: 1, paddingRight: 8 },
  cQty: { width: 60, textAlign: "right" },
  cPrice: { width: 90, textAlign: "right" },
  cAmount: { width: 100, textAlign: "right" },
  totals: { marginTop: 10, alignSelf: "flex-end", width: 250 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
  grandTotal: { borderTop: `1pt solid ${INK}`, marginTop: 4, paddingTop: 6, fontFamily: "Helvetica-Bold", fontSize: 11 },
  due: { flexDirection: "row", justifyContent: "space-between", marginTop: 6, padding: 6, backgroundColor: "#F3F1FF", fontFamily: "Helvetica-Bold" },
  notes: { marginTop: 28 },
  notesText: { fontSize: 9, lineHeight: 1.4 },
  footer: { position: "absolute", bottom: 30, left: 50, right: 50, borderTop: `0.5pt solid ${RULE}`, paddingTop: 6, textAlign: "center", fontSize: 8, color: MUTED },
});

const STAMP: Record<string, { text: string; color: string; bg: string } | undefined> = {
  DRAFT: { text: "DRAFT", color: MUTED, bg: "#F1F0F6" },
  PAID: { text: "PAID", color: "#15803D", bg: "#DCFCE7" },
  VOID: { text: "VOID", color: "#B91C1C", bg: "#FEE2E2" },
};

async function logoSource(): Promise<string | { data: Buffer; format: "png" }> {
  try {
    return { data: await readFile(path.join(process.cwd(), "public", "brand", "praxxt-logo.png")), format: "png" };
  } catch {
    // On a host where public/ isn't on the function's disk, fetch it instead.
    return `${appBaseUrl()}/brand/praxxt-logo.png`;
  }
}

function InvoiceDocument({ invoice, logo }: { invoice: LoadedInvoice; logo: Awaited<ReturnType<typeof logoSource>> }) {
  const money = (minor: number) => formatMoneyCode(minor, invoice.currency);
  const paid = amountPaid(invoice);
  const taxes = invoice.taxes as TaxLine[];
  const stamp = STAMP[invoice.status];

  return (
    <Document title={`Invoice ${invoice.number ?? "(draft)"} — ${invoice.institution.name}`} author="Praxxt">
      <Page size="A4" style={s.page}>
        <View style={s.header}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt */}
          <Image src={logo} style={s.logo} />
          <View style={s.headerRight}>
            <Text style={s.tagline}>Clinical education platform</Text>
            <Text style={s.headerSmall}>A product of Ikona Health and Research Consult</Text>
            <Text style={s.headerContact}>hello@praxxt.com · praxxt.com</Text>
          </View>
        </View>
        <View style={s.rule} />

        <View style={s.titleRow}>
          <View>
            <Text style={s.title}>INVOICE</Text>
            {stamp && <Text style={[s.stamp, { color: stamp.color, backgroundColor: stamp.bg, marginTop: 6, alignSelf: "flex-start" }]}>{stamp.text}</Text>}
          </View>
          <View style={s.meta}>
            <View style={s.metaRow}>
              <Text style={s.metaLabel}>Invoice no.</Text>
              <Text style={s.metaValue}>{invoice.number ?? "Draft"}</Text>
            </View>
            <View style={s.metaRow}>
              <Text style={s.metaLabel}>Date</Text>
              <Text style={s.metaValue}>{formatDate(invoice.issuedAt ?? invoice.createdAt)}</Text>
            </View>
            {invoice.dueDate && (
              <View style={s.metaRow}>
                <Text style={s.metaLabel}>Due</Text>
                <Text style={s.metaValue}>{formatDate(invoice.dueDate)}</Text>
              </View>
            )}
            <View style={s.metaRow}>
              <Text style={s.metaLabel}>Period</Text>
              <Text style={s.metaValue}>{formatDateRange(invoice.periodStart, invoice.periodEnd)}</Text>
            </View>
          </View>
        </View>

        <View style={s.billTo}>
          <Text style={s.blockLabel}>Bill to</Text>
          <Text style={{ fontFamily: "Helvetica-Bold" }}>{invoice.billToName}</Text>
          {invoice.billToName !== invoice.institution.name && <Text>{invoice.institution.name}</Text>}
          {invoice.billToAddress ? <Text>{invoice.billToAddress}</Text> : null}
          {invoice.billToEmail ? <Text style={{ color: MUTED }}>{invoice.billToEmail}</Text> : null}
        </View>

        <View style={s.tableHead}>
          <Text style={s.cDesc}>Description</Text>
          <Text style={s.cQty}>Students</Text>
          <Text style={s.cPrice}>Price each</Text>
          <Text style={s.cAmount}>Amount</Text>
        </View>
        {invoice.lines.map((line) => (
          <View key={line.id} style={s.tableRow} wrap={false}>
            <Text style={s.cDesc}>{line.description}</Text>
            <Text style={s.cQty}>{line.quantity}</Text>
            <Text style={s.cPrice}>{money(line.unitPrice)}</Text>
            <Text style={s.cAmount}>{money(line.amount)}</Text>
          </View>
        ))}

        <View style={s.totals} wrap={false}>
          <View style={s.totalRow}>
            <Text>Subtotal</Text>
            <Text>{money(invoice.subtotal)}</Text>
          </View>
          {taxes.map((t) => (
            <View key={t.name} style={s.totalRow}>
              <Text>
                {t.name} ({t.percent}%)
              </Text>
              <Text>{money(t.amount)}</Text>
            </View>
          ))}
          <View style={[s.totalRow, s.grandTotal]}>
            <Text>Total</Text>
            <Text>{money(invoice.total)}</Text>
          </View>
          {paid > 0 && (
            <View style={s.totalRow}>
              <Text>Paid</Text>
              <Text>− {money(paid)}</Text>
            </View>
          )}
          {invoice.status !== "VOID" && (
            <View style={s.due}>
              <Text>Balance due</Text>
              <Text>{money(Math.max(invoice.total - paid, 0))}</Text>
            </View>
          )}
        </View>

        {invoice.status === "VOID" && invoice.voidReason ? (
          <View style={s.notes}>
            <Text style={s.blockLabel}>Voided</Text>
            <Text style={s.notesText}>{invoice.voidReason}</Text>
          </View>
        ) : null}
        {invoice.notes ? (
          <View style={s.notes} wrap={false}>
            <Text style={s.blockLabel}>Payment details and notes</Text>
            <Text style={s.notesText}>{invoice.notes}</Text>
          </View>
        ) : null}

        <Text style={s.footer} fixed>
          Praxxt · A product of Ikona Health and Research Consult · praxxt.com · hello@praxxt.com
        </Text>
      </Page>
    </Document>
  );
}

export async function renderInvoicePdf(invoice: LoadedInvoice): Promise<Buffer> {
  return renderToBuffer(<InvoiceDocument invoice={invoice} logo={await logoSource()} />);
}

export function invoiceFileName(invoice: { number: string | null; institution: { name: string } }): string {
  const school = invoice.institution.name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${invoice.number ?? "Draft-invoice"}-${school}.pdf`;
}

export function pdfResponse(buffer: Buffer, fileName: string): Response {
  // Node's Buffer is a valid body at runtime; the cast only settles TS's DOM typing.
  return new Response(new Blob([buffer as unknown as BlobPart], { type: "application/pdf" }), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${fileName}"` },
  });
}
