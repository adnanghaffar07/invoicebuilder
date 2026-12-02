import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { money, num, totals } from "@/lib/invoice";
import type { InvoiceDraft, Loc, Party } from "@/lib/types";

const s = StyleSheet.create({
  page: { paddingVertical: 40, paddingHorizontal: 44, fontSize: 10, fontFamily: "Helvetica", color: "#1d1f24", lineHeight: 1.45 },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 30 },
  brand: { flexDirection: "row", alignItems: "center", gap: 10, maxWidth: 300 },
  logo: { maxHeight: 54, maxWidth: 220, objectFit: "contain" },
  company: { fontSize: 15 },
  numBox: { alignItems: "flex-end" },
  invNo: { fontSize: 24, lineHeight: 1.2, marginBottom: 10 },
  meta: { fontSize: 8.5, color: "#6b7280" },
  cols: { flexDirection: "row", gap: 24, marginBottom: 26 },
  col: { flex: 1 },
  h4: { fontFamily: "Helvetica-Bold", marginBottom: 3 },
  h5: { fontFamily: "Helvetica-Bold", fontSize: 11.5, marginBottom: 7 },
  block: { marginBottom: 24 },
  table: { marginBottom: 16 },
  th: { flexDirection: "row", backgroundColor: "#e2e6ec", borderRadius: 4, paddingVertical: 11, paddingHorizontal: 6, fontFamily: "Helvetica-Bold", fontSize: 8.5, color: "#3b3f46" },
  tr: { flexDirection: "row", paddingVertical: 12, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: "#e2e6ec" },
  cName: { flex: 1 },
  cQty: { width: 54, textAlign: "right" },
  cPrice: { width: 78, textAlign: "right" },
  cTax: { width: 44, textAlign: "right" },
  cTot: { width: 86, textAlign: "right" },
  bold: { fontFamily: "Helvetica-Bold" },
  small: { fontSize: 8.5, color: "#6b7280" },
  sum: { marginLeft: "auto", width: 200, marginBottom: 20 },
  sumHead: { backgroundColor: "#e2e6ec", borderRadius: 4, padding: 7, textAlign: "right", fontFamily: "Helvetica-Bold", marginBottom: 6 },
  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 },
  total: { borderTopWidth: 1, borderTopColor: "#e2e6ec", marginTop: 3, paddingTop: 5, fontFamily: "Helvetica-Bold" },
  notes: { color: "#3b3f46" },
});

function partyLines(p: Party, client: boolean) {
  return [
    p.company,
    [p.first, p.last].filter(Boolean).join(" "),
    [p.addr1, p.addr2].filter(Boolean).join(", "),
    [p.city, p.postal].filter(Boolean).join(" "),
    p.country,
    p.email,
    p.phone ? `${p.phoneCode || ""}${p.phone}`.replace(/\s+/g, "") : "",
    p.web,
    !client && p.taxId ? `Tax ID: ${p.taxId}` : "",
    client ? p.info : "",
  ].filter(Boolean);
}

export function InvoicePdf({ v, logo }: { v: InvoiceDraft; logo: string | null }) {
  const t = totals(v.items);
  const p = v.payment;
  const pay = ([["Bank", p.bank], ["Beneficiary Name", p.beneficiary], ["Transfer Type", p.transferType], ["Account No", p.account],
    ["Routing No", p.routing], ["SWIFT / IBAN", p.swift], ["Email", p.email], ["", p.other]] as [string, string][]).filter((r) => r[1]);
  const inColumn = (loc: Loc) => loc === "sender" || loc === "client";
  const extras = (loc: Loc) => (
    <>
      {v.showPayment && pay.length > 0 && v.paymentLoc === loc && (
        <View style={inColumn(loc) ? { marginTop: 12 } : s.block} wrap={false}>
          <Text style={inColumn(loc) ? s.h4 : s.h5}>{inColumn(loc) ? "Payment information" : "PAYMENT INFORMATION"}</Text>
          {pay.map(([l, x], i) => <Text key={i}>{l ? `${l}: ` : ""}{x}</Text>)}
        </View>
      )}
      {v.custom.filter((c) => c.loc === loc).map((c) => (
        <Text key={c.key} style={{ marginTop: loc === "sender" || loc === "client" ? 6 : 0 }}>
          <Text style={s.bold}>{c.name}: </Text>{c.content}
        </Text>
      ))}
      {v.showNotes && v.notes && v.notesLoc === loc && <Text style={[s.notes, { marginTop: 8 }]}>{v.notes}</Text>}
    </>
  );
  const items = v.items.filter((i) => i.name || i.qty || i.price || i.desc);

  return (
    <Document title={`Invoice ${v.number}`} author={v.sender.company}>
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          <View style={s.brand}>
            {logo && <Image src={logo} style={s.logo} />}
            <Text style={s.company}>{v.sender.company}</Text>
          </View>
          <View style={s.numBox}>
            <Text style={s.invNo}>Invoice: {v.number}</Text>
            <Text style={s.meta}>Issued on: {v.issueDate}</Text>
            {v.dueDate ? <Text style={s.meta}>Due by: {v.dueDate}</Text> : null}
          </View>
        </View>

        <View style={s.cols}>
          <View style={s.col}>
            <Text style={s.h4}>From</Text>
            {partyLines(v.sender, false).map((l, i) => <Text key={i}>{l}</Text>)}
            {extras("sender")}
          </View>
          <View style={s.col}>
            <Text style={s.h4}>To</Text>
            {partyLines(v.client, true).map((l, i) => <Text key={i}>{l}</Text>)}
            {extras("client")}
          </View>
        </View>

        <View style={{ marginBottom: 14 }}>{extras("above")}</View>

        <View style={s.table}>
          <View style={s.th} fixed>
            <Text style={s.cName}>Product</Text>
            <Text style={s.cQty}>Quantity</Text>
            <Text style={s.cPrice}>Unit Price</Text>
            <Text style={s.cTax}>Tax</Text>
            <Text style={s.cTot}>Total</Text>
          </View>
          {items.map((i) => (
            <View key={i.key} style={s.tr} wrap={false}>
              <View style={s.cName}>
                <Text style={s.bold}>{i.name}</Text>
                {i.desc ? <Text style={s.small}>{i.desc}</Text> : null}
              </View>
              <Text style={s.cQty}>{i.qty}</Text>
              <Text style={s.cPrice}>{money(num(i.price), v.currency)}</Text>
              <Text style={s.cTax}>{num(i.tax) ? `${num(i.tax)}%` : ""}</Text>
              <Text style={s.cTot}>{money(num(i.qty) * num(i.price), v.currency)}</Text>
            </View>
          ))}
        </View>
        {extras("items")}

        <View style={s.sum} wrap={false}>
          <Text style={s.sumHead}>Invoice Summary</Text>
          <View style={s.row}><Text>Subtotal</Text><Text>{money(t.sub, v.currency)}</Text></View>
          <View style={s.row}><Text>Tax</Text><Text>{money(t.tax, v.currency)}</Text></View>
          <View style={[s.row, s.total]}><Text>Total</Text><Text>{money(t.total, v.currency)}</Text></View>
        </View>
        {extras("summary")}
      </Page>
    </Document>
  );
}
