import React, { useState } from 'react';
import { Button, Chip, Input, Modal, Tooltip } from '@heroui/react';
import { Check, Copy, Download, PlugZap, Terminal } from 'lucide-react';
import { MT5_BRIDGE_AGENT_PY } from '../server/mt5BridgeTemplate';
import { apiFetch, responseError } from '../lib/api';
import type { TraderSettings } from '../lib/persistence';

export interface Mt5LiveConnectionInfo {
  connected: boolean;
  terminalName?: string;
  terminalBuild?: number;
  company?: string;
  accountLogin?: number;
  accountServer?: string;
  balance?: number;
  equity?: number;
  currency?: string;
  error?: string;
}

interface Mt5TerminalModalProps {
  open: boolean;
  authenticated: boolean;
  settings: TraderSettings;
  bridgeUrl: string;
  connectionInfo: Mt5LiveConnectionInfo;
  onClose: () => void;
  onOpenDesk: () => void;
  onSaveSettings: (next: TraderSettings) => void;
  onConnectionChange: (info: Mt5LiveConnectionInfo) => void;
}

export const Mt5TerminalModal: React.FC<Mt5TerminalModalProps> = ({
  open,
  authenticated,
  settings,
  bridgeUrl,
  connectionInfo,
  onClose,
  onOpenDesk,
  onSaveSettings,
  onConnectionChange,
}) => {
  const [terminalPath, setTerminalPath] = useState(settings.mt5TerminalPath);
  const [symbolSuffix, setSymbolSuffix] = useState(settings.mt5SymbolSuffix || '');
  const [accountServer, setAccountServer] = useState(settings.mt5AccountServer || '');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const handleDownloadAgent = () => {
    const blob = new Blob([MT5_BRIDGE_AGENT_PY], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mt5_bridge_agent.py';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyCmd = async () => {
    await navigator.clipboard.writeText('pip install MetaTrader5 fastapi uvicorn pandas pydantic && python mt5_bridge_agent.py');
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 2000);
  };

  const handleConnect = async () => {
    setConnecting(true);
    const nextSettings: TraderSettings = {
      ...settings,
      mt5TerminalPath: terminalPath.trim(),
      mt5SymbolSuffix: symbolSuffix.trim(),
      mt5AccountServer: accountServer.trim(),
    };
    onSaveSettings(nextSettings);

    try {
      const resp = await apiFetch('/api/mt5/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          terminal_path: nextSettings.mt5TerminalPath,
          ...(loginId ? { login: Number(loginId) } : {}),
          ...(password ? { password } : {}),
          ...(accountServer ? { server: accountServer } : {}),
        }),
      });
      if (!resp.ok) {
        throw await responseError(resp, 'MT5 Terminal refused connection.');
      }
      const data = await resp.json() as Mt5LiveConnectionInfo;
      onConnectionChange({
        connected: true,
        terminalName: data.terminalName,
        terminalBuild: data.terminalBuild,
        company: data.company,
        accountLogin: data.accountLogin,
        accountServer: data.accountServer,
        balance: data.balance,
        equity: data.equity,
        currency: data.currency,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not reach MT5 Bridge Agent.';
      onConnectionChange({
        connected: false,
        error: `${msg} Ensure the authenticated MT5 bridge is running and reachable at ${bridgeUrl || 'the configured Worker endpoint'}.`,
      });
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = () => {
    onConnectionChange({ connected: false });
  };

  return (
    <Modal>
      <Modal.Backdrop isOpen={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
        <Modal.Container>
          <Modal.Dialog className="max-h-[90vh] w-full max-w-2xl overflow-hidden">
            <Modal.CloseTrigger />
        <Modal.Header className="border-b border-white/[0.08] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Terminal className="h-4 w-4 text-accent" />
            <Modal.Heading>MetaTrader 5 Terminal & Cloudflare Bridge</Modal.Heading>
          </div>
        </Modal.Header>

        <Modal.Body className="max-h-[calc(90vh-9rem)] space-y-6 overflow-y-auto p-6 text-xs">
          {/* Connection Status Banner */}
          <div
            className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-4 ${
              connectionInfo.connected
                ? 'border-accent/30 bg-accent/[0.07]'
            : 'border-white/[0.08] bg-[#171920]'
            }`}
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-semibold text-white">
                <span>
                  {connectionInfo.connected
                    ? `Connected: ${connectionInfo.terminalName || 'MetaTrader 5'} (Build ${connectionInfo.terminalBuild || 'Live'})`
                    : 'Local MT5 Terminal Bridge Disconnected'}
                </span>
              </div>
              {connectionInfo.connected ? (
                connectionInfo.accountLogin !== undefined || connectionInfo.equity !== undefined ? (
                  <div className="font-mono text-[11px] text-accent tabular-nums">
                    {connectionInfo.company} · Login {connectionInfo.accountLogin} · {connectionInfo.accountServer} · Equity {connectionInfo.equity?.toLocaleString()} {connectionInfo.currency}
                  </div>
                ) : (
                  <div className="text-slate-400">
                    Live market stream connected. Account details are not loaded in public mode.
                  </div>
                )
              ) : (
                <div className="text-slate-400">
                  {connectionInfo.error ||
                    (authenticated
                      ? 'Charts currently run on the real-time Server Market Stream. Connect your local MT5 Terminal path below to stream broker quotes.'
                      : 'Live market quotes connect automatically on Signal Desk when the configured MT5 bridge is reachable.')}
                </div>
              )}
            </div>

            {connectionInfo.connected && (
              <Chip size="sm" variant="soft" color="accent">Connected</Chip>
            )}
            {authenticated && connectionInfo.connected && (
              <Button variant="secondary" size="sm" onPress={handleDisconnect}>
                Disconnect
              </Button>
            )}
          </div>

          {/* MT5 Terminal Path & Broker Configuration */}
          {authenticated ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="sm:col-span-2 block space-y-1.5">
              <span className="font-medium text-slate-300">MT5 Terminal Executable Path (`terminal64.exe`)</span>
              <Input
                fullWidth
                type="text"
                value={terminalPath}
                onChange={(e) => setTerminalPath(e.target.value)}
                placeholder="C:\Program Files\MetaTrader 5\terminal64.exe"
                className="font-mono text-xs"
              />
              <span className="block text-[11px] text-slate-500">
                Supports custom broker folders (e.g. ICMarkets, Exness, XM, FTMO) passed straight to `mt5.initialize(path=...)`.
              </span>
            </label>

            <label className="block space-y-1.5">
              <span className="font-medium text-slate-300">Worker Bridge Endpoint</span>
              <div className="rounded-lg border border-white/[0.08] bg-[#0f1015] px-3 py-2.5 font-mono text-xs text-slate-400">
                {bridgeUrl || 'MT5_BRIDGE_URL is not configured'}
              </div>
            </label>

            <label className="block space-y-1.5">
              <span className="font-medium text-slate-300">Broker Symbol Suffix (Optional)</span>
              <Input
                fullWidth
                type="text"
                value={symbolSuffix}
                onChange={(e) => setSymbolSuffix(e.target.value)}
                placeholder="e.g. m, .raw, .pro"
                className="font-mono text-xs"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="font-medium text-slate-300">MT5 Login ID (Optional)</span>
              <Input
                fullWidth
                type="text"
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                placeholder="Leave blank to use active MT5 session"
                className="font-mono text-xs"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="font-medium text-slate-300">Broker Server (Optional)</span>
              <Input
                fullWidth
                type="text"
                value={accountServer}
                onChange={(e) => setAccountServer(e.target.value)}
                placeholder="e.g. ICMarketsSC-Live04"
                className="font-mono text-xs"
              />
            </label>

            <label className="sm:col-span-2 block space-y-1.5">
              <span className="font-medium text-slate-300">MT5 Investor / Account Password (Only if switching accounts)</span>
              <Input
                fullWidth
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Not saved to disk"
                className="font-mono text-xs"
              />
            </label>
            </div>
          ) : (
            <div className="rounded-xl border border-white/[0.08] bg-[#080A0F] p-4 space-y-2">
              <p className="text-slate-300">
                Google sign-in is not required to view live prices. Account switching and account details remain protected.
              </p>
              <div className="font-mono text-[11px] text-slate-500">
                {bridgeUrl || 'MT5_BRIDGE_URL is not configured'}
              </div>
            </div>
          )}

          {/* Local Windows/VPS Bridge Setup Instructions */}
          <div className="rounded-xl border border-white/[0.08] bg-[#080A0F] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-slate-200">Local MT5 Bridge Agent (`mt5_bridge_agent.py`)</div>
              <Button variant="secondary" size="sm" onPress={handleDownloadAgent}>
                <Download className="h-3.5 w-3.5" />
                Download Agent
              </Button>
            </div>
            <p className="text-slate-400 leading-relaxed">
              Run the bridge on the Windows machine or VPS where MetaTrader 5 is installed. Set the same secret used by the Worker as <span className="font-mono text-slate-300">MT5_BRIDGE_TOKEN</span> on that machine. Use Cloudflare Tunnel to reach it; do not open a router port.
            </p>
            <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#0f1015] px-3 py-2 font-mono text-[11px] text-slate-300">
              <span className="truncate">pip install MetaTrader5 fastapi uvicorn pandas pydantic && python mt5_bridge_agent.py</span>
              <Tooltip delay={0}>
                <Button isIconOnly aria-label="Copy bridge command" variant="tertiary" size="sm" onPress={handleCopyCmd}>
                  {copiedCmd ? <Check className="h-3.5 w-3.5 text-accent" /> : <Copy className="h-3.5 w-3.5" />}
                </Button>
                <Tooltip.Content showArrow><Tooltip.Arrow />Copy command</Tooltip.Content>
              </Tooltip>
            </div>
          </div>
        </Modal.Body>

        <Modal.Footer className="border-t border-white/[0.08] px-6 py-4">
          <Button variant="secondary" size="sm" onPress={onClose}>
            Close
          </Button>
          {authenticated ? (
            <Button size="sm" onPress={handleConnect} isDisabled={connecting} className="desk-cta">
              <PlugZap className="h-3.5 w-3.5" />
              {connecting ? 'Connecting MT5...' : 'Save Path & Connect MT5'}
            </Button>
          ) : (
            <Button size="sm" onPress={onOpenDesk} className="desk-cta">
              <PlugZap className="h-3.5 w-3.5" />
              Open Live Market
            </Button>
          )}
        </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
};
