/**
 * web/components/GoodsLineCard.tsx
 *
 * What: one goods line of the shipment (description, NC code, quantity, unit, weights, value),
 *       each field with its check (`goods.<index>.<field>`).
 * Why:  the declaration lists every goods line; the operator fixes them one card at a time.
 */
import React from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { spacing } from "../../theme/tokens";
import type { FieldCheck, GoodsLine } from "../../types";
import { Card } from "../../components/Card";
import { EurConverter } from "./EurConverter";
import { FieldRow, checkFor } from "./FieldRow";
import { useWebStrings } from "../i18n/useWebStrings";

/** Labels per goods field (English · Romanian SPV term); also used to name goods checks elsewhere. */
export const GOODS_FIELDS: { key: keyof GoodsLine; label: string; ro: string; numeric?: boolean; hint?: string }[] = [
  { key: "description", label: "Description", ro: "Denumire marfă" },
  { key: "ncCode", label: "NC code", ro: "Cod tarifar (cod NC)" },
  { key: "quantity", label: "Quantity", ro: "Cantitate", numeric: true },
  { key: "unit", label: "Unit", ro: "Unitate de măsură", hint: "A code such as KGM or H87" },
  { key: "netKg", label: "Net weight, kg", ro: "Greutate netă", numeric: true },
  { key: "grossKg", label: "Gross weight, kg", ro: "Greutate brută", numeric: true },
  { key: "valueLei", label: "Value excl. VAT, lei", ro: "Valoare fără TVA", numeric: true },
];

interface GoodsLineCardProps {
  line: GoodsLine;
  index: number;
  checks: FieldCheck[];
  /** The typed text of one field; the screen parses numbers and saves. */
  onChange: (key: keyof GoodsLine, text: string) => void;
  /** Invoice date (YYYY-MM-DD) for the EUR rate; null = today's rate. */
  rateDate?: string | null;
  style?: StyleProp<ViewStyle>;
}

export function GoodsLineCard({ line, index, checks, onChange, rateDate, style }: GoodsLineCardProps) {
  const t = useWebStrings();
  return (
    <Card title={t.fields.goodsLine(index + 1)} style={style}>
      <View style={styles.grid}>
        {GOODS_FIELDS.map(({ key, label, ro, hint }) => (
          <View key={key} style={key === "description" ? styles.full : styles.cell}>
            <FieldRow label={label} roLabel={ro} hint={hint ? t.fields.unitHint : undefined} value={line[key] === null ? "" : String(line[key])} check={checkFor(checks, `goods.${index}.${key}`)} onChange={(text) => onChange(key, text)} />
          </View>
        ))}
      </View>
      <EurConverter date={rateDate} onLei={(text) => onChange("valueLei", text)} />
    </Card>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  full: { width: "100%" },
  cell: { flexGrow: 1, flexBasis: 140 }, // two a row in a goods card three across the page
});
