import React, { useEffect, useState } from 'react';
import { Bell, Cpu, Database, Terminal } from 'lucide-react';
import { Button, Chip, Input, Modal } from '@heroui/react';
import type { TraderSettings } from '../lib/persistence';
import type { ConfigStatus, PublicRuntimeConfig } from '../types/trading';

interface SettingsModalProps {
  open: boolean;
  settings: TraderSettings;
  runtimeConfig: PublicRuntimeConfig | null;
  configStatus: ConfigStatus | null;
  onClose: () => void;
  onSave: (next: TraderSettings) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  runtimeConfig,
  configStatus,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<TraderSettings>(settings);

  useEffect(() => {
    if (open) {
      setDraft(settings);
    }
  }, [open, settings]);

  const enableWebPush = async () => {
    if (typeof Notification !== 'undefined') {
      const perm = await Notification.requestPermission();
      setDraft((prev) => ({ ...prev, webPushEnabled: perm === 'granted' }));
    }
  };

  return (
    <Modal>
      <Modal.Backdrop isOpen={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
        <Modal.Container>
          <Modal.Dialog className="max-h-[90vh] w-full max-w-2xl overflow-hidden">
            <Modal.CloseTrigger />
            <Modal.Header className="border-b border-white/[0.08] px-6 py-4">
              <Modal.Heading>Desk Engine, Neon DB & Worker Config</Modal.Heading>
            </Modal.Header>

        <Modal.Body className="max-h-[calc(90vh-9rem)] space-y-6 overflow-y-auto p-6 text-xs">
          {/* Active LLM Provider Selection */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-slate-200">
                <Cpu className="h-4 w-4 text-sky-400" />
                <span>AI Reasoning Engine (Cloudflare Worker Secrets)</span>
              </div>
              <span className="font-mono text-[11px] text-slate-500">Worker managed</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(runtimeConfig?.providers || []).map((p) => {
                const selected = draft.llmProvider === p.id;
                return (
                  <Button
                    key={p.id}
                    variant="tertiary"
                    aria-pressed={selected}
                    onPress={() => setDraft({ ...draft, llmProvider: p.id })}
                    className={`h-auto min-h-20 justify-start rounded-xl border p-3 text-left transition-colors ${
                      selected
                        ? 'border-accent/50 bg-accent/10'
                        : 'desk-layer-3 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{p.label}</span>
                      <Chip size="sm" variant="soft" color={p.configured ? 'accent' : 'default'}>
                        {p.configured ? 'READY' : `SET ${p.envKeyHint}`}
                      </Chip>
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-slate-400 truncate">
                      {p.model}
                      {p.endpointHint ? ` · ${p.endpointHint}` : ''}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500">
                      {p.reason || (p.configured ? 'Ready' : `missing ${p.envKeyHint}`)}
                    </div>
                  </Button>
                );
              })}
            </div>
          </div>

          {/* Neon.tech PostgreSQL Status */}
          <div className="rounded-xl border desk-layer-3 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Database
                className={`h-4 w-4 ${
                  runtimeConfig?.database.neonConnected ? 'text-accent' : 'text-slate-400'
                }`}
              />
              <div>
                <div className="font-semibold text-slate-200">
                  Neon.tech PostgreSQL ({runtimeConfig?.database.neonConnected ? 'Connected' : 'Not connected'})
                </div>
                <div className="text-[11px] text-slate-500">
                  {runtimeConfig?.database.neonConnected
                    ? 'Signals, journal entries, and backtests are persisting to Neon.tech PostgreSQL.'
                    : configStatus?.neon.reason || 'Status unavailable'}
                </div>
              </div>
            </div>
            <span className="font-mono text-[11px] text-slate-400">NEON_DATABASE_URL</span>
          </div>

          {/* Local MT5 Terminal Path */}
          <div className="space-y-2 border-t border-white/[0.07] pt-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                <Terminal className="h-4 w-4 text-accent" />
                <span>MetaTrader 5 Terminal Path</span>
              </div>
            </div>
            <Input
              fullWidth
              type="text"
              value={draft.mt5TerminalPath}
              onChange={(e) => setDraft({ ...draft, mt5TerminalPath: e.target.value })}
              placeholder="C:\Program Files\MetaTrader 5\terminal64.exe"
              className="font-mono text-slate-200"
            />
            <p className="text-slate-500">
              This local path is passed to the authenticated MT5 bridge when connecting.
            </p>
          </div>

          {/* Telegram & Web Push Alerts */}
          <div className="space-y-3 border-t border-white/[0.07] pt-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                <Bell className="h-4 w-4 text-sky-400" />
                <span>Telegram & Web Push Alerts</span>
              </div>
              {runtimeConfig?.telegramConfigured ? (
                <span className="font-mono text-[10px] text-accent">WORKER TELEGRAM READY</span>
              ) : (
                <span className="font-mono text-[10px] text-slate-500">WORKER SECRETS NOT SET</span>
              )}
            </div>
            <div className="rounded-lg border desk-layer-3 px-3 py-2.5 text-slate-400">
              Telegram credentials stay on the Worker. Set <span className="font-mono text-slate-300">TELEGRAM_BOT_TOKEN</span> and{' '}
              <span className="font-mono text-slate-300">TELEGRAM_CHAT_ID</span> as Cloudflare secrets; they are never stored in this browser.
            </div>

            <div className="flex items-center justify-between rounded-lg border desk-layer-3 px-3 py-2.5">
              <div>
                <div className="font-medium text-slate-200">Browser Web Push Notifications</div>
                <div className="text-[11px] text-slate-500">
                  {draft.webPushEnabled ? 'Granted for high-conviction signals' : 'Requires browser permission'}
                </div>
              </div>
              <Button variant="secondary" size="sm" onPress={enableWebPush}>
                {draft.webPushEnabled ? 'Enabled' : 'Enable'}
              </Button>
            </div>
          </div>
        </Modal.Body>

        <Modal.Footer className="border-t border-white/[0.08] px-6 py-4">
          <Button variant="secondary" size="sm" onPress={onClose}>
            Cancel
          </Button>
          <Button
            size="sm"
            className="desk-cta"
            onPress={() => {
              onSave(draft);
              onClose();
            }}
          >
            Save Configuration
          </Button>
        </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
};
