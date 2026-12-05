/**
 * screens/AiPlaygroundScreen.tsx
 *
 * What: pick an AI task (GET /ai/tasks), type text, optionally pick a photo,
 *       run it with runAi and show the JSON result and how long it took.
 * Why:  proves the whole pipeline works on the phone: app -> backend ->
 *       model (local LFM3, Claude or mock) -> validated JSON. Real screens
 *       later call runAi the same way.
 */
import React, { useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { AppButton } from "../components/AppButton";
import { AppTextField } from "../components/AppTextField";
import { Card } from "../components/Card";
import { Screen } from "../components/Screen";
import { Banner, ErrorView, LoadingView } from "../components/StateViews";
import { listAiTasks, runAi, type AiRunOutcome } from "../services/ai";
import { errorMessage } from "../services/apiClient";
import { pickImageBase64, type PickedImage } from "../services/imagePicker";
import { useTheme } from "../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontSize, radius, spacing } from "../theme/tokens";
import type { AiTaskInfo } from "../types";

/** Tasks that need a list next to the text, and what the list is called. */
const LIST_FIELD: Record<string, { key: string; label: string; example: string }> = {
  extract: { key: "fields", label: "Fields to extract (comma separated)", example: "name, date, total" },
  classify: { key: "labels", label: "Labels to choose from (comma separated)", example: "bug, question, idea" },
};

const splitList = (text: string): string[] =>
  text
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

export function AiPlaygroundScreen() {
  const { colors } = useTheme();
  const [tasks, setTasks] = useState<AiTaskInfo[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [list, setList] = useState("");
  const [image, setImage] = useState<PickedImage | null>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<AiRunOutcome<unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = (): void => {
    setLoadError(null);
    listAiTasks()
      .then((loaded) => {
        setTasks(loaded);
        setTaskId((current) => current ?? loaded[0]?.id ?? null);
      })
      .catch((caught: unknown) => setLoadError(errorMessage(caught)));
  };
  useEffect(load, []);

  const task = tasks?.find((candidate) => candidate.id === taskId);
  const listField = taskId ? LIST_FIELD[taskId] : undefined;

  const selectTask = (id: string): void => {
    setTaskId(id);
    setList("");
    setResult(null);
    setError(null);
    if (!tasks?.find((candidate) => candidate.id === id)?.acceptsImage) setImage(null);
  };

  const pick = async (): Promise<void> => {
    try {
      const picked = await pickImageBase64();
      if (picked) setImage(picked);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not open the photo.");
    }
  };

  const run = async (): Promise<void> => {
    if (!task || running) return;
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const input: Record<string, unknown> = { text };
      if (listField) input[listField.key] = splitList(list);
      if (image && task.acceptsImage) input.imageBase64 = image.base64;
      setResult(await runAi<unknown>(task.id, input));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setRunning(false);
    }
  };

  if (loadError) return <ErrorView message={loadError} onRetry={load} />;
  if (!tasks) return <LoadingView label="Loading AI tasks..." />;

  return (
    <Screen scroll>
      <Card title="Task">
        <View style={styles.chips}>
          {tasks.map((candidate) => {
            const selected = candidate.id === taskId;
            return (
              <Pressable
                key={candidate.id}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => selectTask(candidate.id)}
                style={[styles.chip, { borderColor: colors.primary, backgroundColor: selected ? colors.primary : "transparent" }]}
              >
                <Text style={{ color: selected ? colors.onPrimary : colors.primary, fontWeight: "600" }}>{candidate.id}</Text>
              </Pressable>
            );
          })}
        </View>
        {task ? <Text style={[styles.muted, { color: colors.textMuted }]}>{task.description}</Text> : null}
      </Card>

      <Card title="Input">
        <AppTextField label="Text" value={text} onChangeText={setText} multiline maxLength={8000} />
        {listField ? (
          <AppTextField label={listField.label} value={list} onChangeText={setList} placeholder={listField.example} autoCapitalize="none" />
        ) : null}
        {task?.acceptsImage ? (
          <View style={styles.imageRow}>
            <AppButton label={image ? "Change photo" : "Add photo"} icon="image-outline" variant="secondary" onPress={() => void pick()} />
            {image ? (
              <>
                <Image source={{ uri: image.uri }} style={styles.preview} accessibilityLabel="Selected photo" />
                <AppButton label="Remove" variant="ghost" onPress={() => setImage(null)} />
              </>
            ) : null}
          </View>
        ) : null}
        <AppButton label="Run" icon="sparkles-outline" loading={running} disabled={!task} onPress={() => void run()} />
      </Card>

      {error ? <Banner tone="danger" message={error} /> : null}

      {result ? (
        <Card title="Result">
          <Text style={[styles.muted, { color: colors.textMuted }]}>
            {result.provider} · {result.model} · {result.durationMs} ms
          </Text>
          <Text selectable style={[styles.json, { color: colors.text, backgroundColor: colors.background }]}>
            {JSON.stringify(result.output, null, 2)}
          </Text>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: {
    minHeight: MIN_TOUCH_SIZE,
    paddingHorizontal: spacing.lg,
    borderWidth: 1,
    borderRadius: radius.pill,
    justifyContent: "center",
  },
  muted: { fontSize: fontSize.small },
  imageRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, flexWrap: "wrap" },
  preview: { width: 64, height: 64, borderRadius: radius.sm },
  json: { fontFamily: "monospace", fontSize: fontSize.small, padding: spacing.md, borderRadius: radius.sm },
});
