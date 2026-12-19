import { exportSyncCode, importSyncCode } from '@op/core';
import type { MergeStats, SettingsMode } from '@op/core';
import { useState } from 'react';
import { Background } from '@/components/Background';
import { ContentPage } from '@/pages/ContentPage';
import { syncStorage } from '@/utils/safeLocalStorage';

const buttonClass =
  'rounded-lg bg-[#6366f1] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#5558e3] disabled:opacity-50';
const secondaryButtonClass =
  'rounded-lg border border-[#222230] px-4 py-2 text-sm font-semibold text-[#f0f0f5] transition-colors hover:border-[#6366f1]';
const textareaClass =
  'h-28 w-full resize-none rounded-lg border border-[#222230] bg-[#0a0a0f] p-3 font-mono text-xs break-all text-[#f0f0f5] focus:border-[#6366f1] focus:outline-none';

function describeStats(stats: MergeStats): string {
  const parts = [
    `${stats.positionsAdded} new watch position${stats.positionsAdded === 1 ? '' : 's'}`,
    `${stats.positionsUpdated} updated`,
  ];
  if (stats.settingsApplied.length) parts.push(`settings updated (${stats.settingsApplied.join(', ')})`);
  return `Imported: ${parts.join(', ')}.`;
}

export function SyncDevices() {
  const [exportCode, setExportCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [importCode, setImportCode] = useState('');
  const [settingsMode, setSettingsMode] = useState<SettingsMode>('newest');
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const handleExport = async () => {
    setCopied(false);
    const code = await exportSyncCode(syncStorage);
    setExportCode(code);
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      // Clipboard can be blocked; the code is still shown to copy by hand.
    }
  };

  const handleDownload = () => {
    const blob = new Blob([exportCode], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'op-archive-sync.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFile = async (file: File | undefined) => {
    if (file) setImportCode((await file.text()).trim());
  };

  const handleImport = async () => {
    try {
      const stats = await importSyncCode(syncStorage, importCode, { settings: settingsMode });
      setStatus({ ok: true, text: describeStats(stats) });
      setImportCode('');
    } catch (e) {
      setStatus({ ok: false, text: e instanceof Error ? e.message : 'Import failed.' });
    }
  };

  return (
    <div className="relative">
      <Background />
      <ContentPage
        title="Sync Devices"
        subtitle="Move your watch progress and settings between devices. Nothing is sent to our servers."
        sections={[
          {
            heading: '1. Export from this device',
            content: (
              <>
                <p className="text-sm text-[#9ca3af]">
                  Creates a code containing your resume positions and chat/player settings. Paste it into the app or
                  site on your other device.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={buttonClass} onClick={handleExport}>
                    {exportCode ? 'Refresh code' : 'Create sync code'}
                  </button>
                  {exportCode && (
                    <button type="button" className={secondaryButtonClass} onClick={handleDownload}>
                      Download as file
                    </button>
                  )}
                </div>
                {exportCode && (
                  <>
                    <textarea
                      readOnly
                      className={textareaClass}
                      value={exportCode}
                      onFocus={(e) => e.currentTarget.select()}
                    />
                    <p className="text-xs text-[#9ca3af]">
                      {copied ? 'Copied to clipboard. ' : ''}
                      {exportCode.length.toLocaleString()} characters. Anyone with this code can see your watch history,
                      so only paste it on your own devices.
                    </p>
                  </>
                )}
              </>
            ),
          },
          {
            heading: '2. Import on another device',
            content: (
              <>
                <textarea
                  className={textareaClass}
                  placeholder="Paste a sync code (starts with OPSYNC1.)"
                  value={importCode}
                  onChange={(e) => setImportCode(e.target.value)}
                />
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <label className={`${secondaryButtonClass} cursor-pointer`}>
                    Load from file
                    <input
                      type="file"
                      accept=".txt,text/plain"
                      className="hidden"
                      onChange={(e) => handleFile(e.target.files?.[0])}
                    />
                  </label>
                  <label className="flex items-center gap-2 text-[#9ca3af]">
                    Settings:
                    <select
                      className="rounded-md border border-[#222230] bg-[#0a0a0f] px-2 py-1 text-[#f0f0f5]"
                      value={settingsMode}
                      onChange={(e) => setSettingsMode(e.target.value as SettingsMode)}
                    >
                      <option value="newest">Use whichever is newer</option>
                      <option value="replace">Replace with imported</option>
                      <option value="keep">Keep this device&apos;s</option>
                    </select>
                  </label>
                  <button type="button" className={buttonClass} disabled={!importCode.trim()} onClick={handleImport}>
                    Import
                  </button>
                </div>
                {status && (
                  <p className={`text-sm ${status.ok ? 'text-emerald-400' : 'text-red-400'}`} role="status">
                    {status.text}
                  </p>
                )}
                <p className="text-xs text-[#9ca3af]">
                  Watch positions are merged, not replaced: for each video, the most recently watched device wins.
                </p>
              </>
            ),
          },
        ]}
      />
    </div>
  );
}
