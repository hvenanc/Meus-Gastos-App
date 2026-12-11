import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { getBank } from "../data/banks";
import { BankIcon, Field, Icon, useUI } from "./ui";

export type FinancialSourceOption = {
  id: string;
  name: string;
  bank: string;
  detail: string;
};

export function FinancialSourcePicker({
  label,
  options,
  value,
  onChange,
  emptyMessage,
}: {
  label: string;
  options: FinancialSourceOption[];
  value: string;
  onChange: (id: string) => void;
  emptyMessage: string;
}) {
  const { colors, styles } = useUI();
  const [query, setQuery] = useState("");
  const normalize = (text: string) =>
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  const selected = options.find((option) => option.id === value);
  const visible = options.filter((option) =>
    normalize(`${option.name} ${getBank(option.bank).name}`).includes(
      normalize(query),
    ),
  );

  return (
    <View style={{ marginBottom: 22, gap: 10 }}>
      <Text style={styles.label}>{label}</Text>
      {options.length > 4 && (
        <>
          <Field
            label="Buscar por nome ou banco"
            value={query}
            onChange={setQuery}
            placeholder="Digite o nome ou banco"
          />
          <Text style={styles.muted}>
            Selecionado: {selected?.name ?? "Nenhum"}
          </Text>
        </>
      )}
      {visible.map((option) => {
        const active = value === option.id;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            accessibilityLabel={`${option.name}, ${getBank(option.bank).name}, ${option.detail}`}
            onPress={() => onChange(option.id)}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              padding: 14,
              minHeight: 80,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: active ? colors.green : colors.border,
              backgroundColor: active ? colors.active : colors.panel,
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <BankIcon bank={option.bank} size={40} />
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Text
                style={{ color: colors.text, fontSize: 15, fontWeight: "600" }}
              >
                {option.name}
              </Text>
              <Text style={styles.muted}>{getBank(option.bank).name}</Text>
              <Text
                style={{
                  color: active ? colors.green : colors.muted,
                  fontSize: 12,
                  lineHeight: 18,
                }}
              >
                {option.detail}
              </Text>
            </View>
            <Icon
              name={active ? "checkmark-circle" : "ellipse-outline"}
              color={active ? colors.green : colors.muted}
            />
          </Pressable>
        );
      })}
      {!options.length && <Text style={styles.muted}>{emptyMessage}</Text>}
      {!!options.length && !visible.length && (
        <Text style={styles.muted}>
          Nenhum resultado. Tente outro nome ou banco.
        </Text>
      )}
    </View>
  );
}
