import React from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";

type StepperProps = {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  testID?: string;
};

export function Stepper({ label, icon, value, onChange, min = 0, max = 20, testID }: StepperProps) {
  return (
    <View style={styles.stepperRow} testID={testID}>
      <View style={styles.stepperLabel}>
        <Ionicons name={icon} size={18} color="#2563EB" />
        <Text style={styles.stepperText}>{label}</Text>
      </View>
      <View style={styles.stepperControls}>
        <TouchableOpacity
          style={[styles.stepBtn, value <= min && styles.stepBtnDisabled]}
          onPress={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          testID={testID ? `${testID}-dec` : undefined}
        >
          <Ionicons name="remove" size={18} color={value <= min ? "#CBD5E1" : "#0F172A"} />
        </TouchableOpacity>
        <Text style={styles.stepValue}>{value}</Text>
        <TouchableOpacity
          style={[styles.stepBtn, value >= max && styles.stepBtnDisabled]}
          onPress={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          testID={testID ? `${testID}-inc` : undefined}
        >
          <Ionicons name="add" size={18} color={value >= max ? "#CBD5E1" : "#0F172A"} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

type ChipProps = { label: string; icon: keyof typeof Ionicons.glyphMap; selected: boolean; onPress: () => void; testID?: string };

export function Chip({ label, icon, selected, onPress, testID }: ChipProps) {
  return (
    <TouchableOpacity
      style={[styles.chip, selected && styles.chipSel]}
      onPress={onPress}
      testID={testID}
    >
      <Ionicons name={icon} size={14} color={selected ? "#FFFFFF" : "#2563EB"} />
      <Text style={[styles.chipText, selected && styles.chipTextSel]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  stepperRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F8FAFC",
    borderColor: "#E2E8F0",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 8,
  },
  stepperLabel: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepperText: { fontSize: 14, fontWeight: "600", color: "#0F172A" },
  stepperControls: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    borderColor: "#E2E8F0",
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  stepBtnDisabled: { backgroundColor: "#F1F5F9" },
  stepValue: { fontSize: 16, fontWeight: "700", color: "#0F172A", minWidth: 22, textAlign: "center" },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#EFF6FF",
    borderColor: "#BFDBFE",
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  chipSel: { backgroundColor: "#2563EB", borderColor: "#2563EB" },
  chipText: { fontSize: 13, color: "#2563EB", fontWeight: "600" },
  chipTextSel: { color: "#FFFFFF" },
});
