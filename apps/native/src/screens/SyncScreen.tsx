import { exportSyncCode, importSyncCode } from '@op/core';
import type { SettingsMode } from '@op/core';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Focusable } from '../components/Focusable';
import { Screen } from '../components/Screen';
import { syncStorage } from '../storage';
import { colors, isTV, scale } from '../theme';

const MODES: { value: SettingsMode; label: string }[] = [
  { value: 'newest', label: 'Newer settings win' },
  { value: 'replace', label: 'Use imported settings' },
  { value: 'keep', label: "Keep this device's" },
];

export function SyncScreen() {
  const [exported, setExported] = useState('');
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<SettingsMode>('newest');
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const doExport = async () => {
    const code = await exportSyncCode(syncStorage);
    setExported(code);
    await Clipboard.setStringAsync(code);
    setStatus({ ok: true, text: 'Sync code copied. Paste it on your other device.' });
  };

  const doImport = async (code: string) => {
    try {
      const s = await importSyncCode(syncStorage, code, { settings: mode });
      setStatus({
        ok: true,
        text: `Imported ${s.positionsAdded} new and ${s.positionsUpdated} updated watch positions${
          s.settingsApplied.length ? ', plus settings' : ''
        }.`,
      });
      setInput('');
    } catch (e) {
      setStatus({ ok: false, text: e instanceof Error ? e.message : 'Import failed.' });
    }
  };

  return (
    <Screen title="Sync devices">
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.lead}>
          Move watch progress and settings between this app and the website. Nothing is sent to a server.
        </Text>

        <Text style={styles.heading}>Export</Text>
        <Focusable hasTVPreferredFocus style={styles.button} onPress={doExport}>
          <Text style={styles.buttonText}>Copy sync code</Text>
        </Focusable>
        {exported ? (
          <Text style={styles.code} numberOfLines={3} selectable>
            {exported}
          </Text>
        ) : null}

        <Text style={styles.heading}>Import</Text>
        {/* Typing a long code on a TV remote is painful: TVs can paste or use the phone keyboard bridge. */}
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={setInput}
          placeholder="Paste a code starting with OPSYNC1."
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          multiline={!isTV}
        />
        <View style={styles.row}>
          <Focusable style={styles.secondary} onPress={async () => setInput((await Clipboard.getStringAsync()).trim())}>
            <Text style={styles.buttonText}>Paste</Text>
          </Focusable>
          <Focusable
            style={[styles.button, !input.trim() && styles.disabled]}
            onPress={() => input.trim() && doImport(input)}
          >
            <Text style={styles.buttonText}>Import</Text>
          </Focusable>
        </View>

        <View style={styles.row}>
          {MODES.map((m) => (
            <Focusable
              key={m.value}
              style={[styles.chip, mode === m.value && styles.chipActive]}
              onPress={() => setMode(m.value)}
            >
              <Text style={styles.chipText}>{m.label}</Text>
            </Focusable>
          ))}
        </View>

        {status && (
          <Text style={[styles.status, { color: status.ok ? colors.success : colors.danger }]}>{status.text}</Text>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: scale(isTV ? 48 : 16), gap: scale(12), maxWidth: 900 },
  lead: { color: colors.muted, fontSize: scale(14) },
  heading: { marginTop: scale(12), color: colors.accent, fontSize: scale(18), fontWeight: '700' },
  button: {
    alignSelf: 'flex-start',
    backgroundColor: colors.accent,
    paddingHorizontal: scale(18),
    paddingVertical: scale(10),
  },
  secondary: { borderColor: colors.border, paddingHorizontal: scale(18), paddingVertical: scale(10) },
  disabled: { opacity: 0.5 },
  buttonText: { color: '#fff', fontSize: scale(15), fontWeight: '700' },
  code: { color: colors.muted, fontFamily: 'monospace', fontSize: scale(11) },
  input: {
    minHeight: scale(80),
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 12,
    color: colors.text,
    backgroundColor: colors.surface,
    fontFamily: 'monospace',
    fontSize: scale(12),
    textAlignVertical: 'top',
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: scale(10) },
  chip: { backgroundColor: colors.surface, paddingHorizontal: scale(12), paddingVertical: scale(6) },
  chipActive: { borderColor: colors.accent },
  chipText: { color: colors.text, fontSize: scale(13) },
  status: { fontSize: scale(14) },
});
