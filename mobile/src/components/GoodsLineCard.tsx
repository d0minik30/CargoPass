/**
 * components/GoodsLineCard.tsx
 *
 * What: one goods line of the shipment (description, NC code, quantity, unit, weights, value),
 *       each field with its check (`goods.<index>.<field>`).
 * Why:  the declaration lists every goods line; the operator fixes them one card at a time.
 */
import React from "react";
import { StyleSheet, View } from "react-native";
import { spacing } from "../theme/tokens";
import type { FieldCheck, GoodsLine } from "../types";
import { Card } from "./Card";
import { FieldRow, checkFor } from "./FieldRow";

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

// shortcut: "1,5" is read as 1.5 and anything that is not a number is saved as empty; the field's check then says what is wrong.
const toNumber = (v: string): number | null => {
  const n = Number(v.trim().replace(",", "."));
  return v.trim() === "" || !Number.isFinite(n) ? null : n;
};

interface GoodsLineCardProps {
  line: GoodsLine;
  index: number;
  checks: FieldCheck[];
  /** The whole line with one field changed. */
  onChange: (line: GoodsLine) => void;
}

export function GoodsLineCard({ line, index, checks, onChange }: GoodsLineCardProps) {
  const commit = (key: keyof GoodsLine, numeric: boolean | undefined) => (v: string) => {
    const value = numeric ? toNumber(v) : key === "description" ? v : v.trim() === "" ? null : v;
    onChange({ ...line, [key]: value });
  };

  return (
    <Card title={`Goods line ${index + 1}`}>
      <View style={styles.grid}>
        {GOODS_FIELDS.map(({ key, label, ro, numeric, hint }) => (
          <View key={key} style={key === "description" ? styles.full : styles.cell}>
            <FieldRow label={label} roLabel={ro} hint={hint} value={line[key] === null ? "" : String(line[key])} check={checkFor(checks, `goods.${index}.${key}`)} onChange={commit(key, numeric)} />
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  full: { width: "100%" },
  cell: { flexGrow: 1, flexBasis: 180 },
});
