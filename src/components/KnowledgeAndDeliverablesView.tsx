import React, { useState } from 'react';
import { Button, Card, Chip, Tabs } from '@heroui/react';
import { Check, Copy, Download, FileCode2, BookText } from 'lucide-react';
import { KNOWLEDGE_BASE_SECTIONS } from '../data/knowledgeBase';
import { DELIVERABLES } from '../data/deliverables';

export const KnowledgeBaseView: React.FC = () => {
  const [activeId, setActiveId] = useState(KNOWLEDGE_BASE_SECTIONS[0].id);

  return (
    <Tabs
      className="space-y-5"
      selectedKey={activeId}
      onSelectionChange={(key) => setActiveId(String(key))}
      variant="secondary"
    >
      <Tabs.ListContainer>
        <Tabs.List aria-label="Knowledge modules" className="max-w-full">
          {KNOWLEDGE_BASE_SECTIONS.map((section) => (
            <Tabs.Tab key={section.id} id={section.id}>
              {section.title}
              <Tabs.Indicator />
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </Tabs.ListContainer>

      {KNOWLEDGE_BASE_SECTIONS.map((section) => (
        <Tabs.Panel key={section.id} className="pt-2" id={section.id}>
          <Card className="hero-card">
            <Card.Header className="border-b border-white/[0.08] pb-4">
              <div className="flex items-center gap-2 text-xs font-medium text-accent">
                <BookText className="h-3.5 w-3.5" />
                {section.category} RAG Knowledge Module
              </div>
              <Card.Title className="text-xl">{section.title}</Card.Title>
              <Card.Description>{section.summary}</Card.Description>
            </Card.Header>

            <Card.Content className="space-y-5">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Enforced Desk Rules</h3>
                <ul className="mt-2 space-y-2 text-sm text-slate-200">
                  {section.rules.map((rule, index) => (
                    <li key={index} className="flex items-start gap-2">
                      <span className="mt-0.5 font-mono text-xs text-accent">0{index + 1}.</span>
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="border-t border-white/[0.08] pt-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Full Markdown Reference (Injected into AI Context)
                  </h3>
                  <Chip size="sm" variant="soft" color="accent">Markdown</Chip>
                </div>
                <pre className="max-h-[600px] overflow-x-auto whitespace-pre-wrap rounded-xl border border-white/[0.08] bg-[#0f1015] p-4 font-mono text-xs leading-relaxed text-slate-300">
                  {section.markdown}
                </pre>
              </div>
            </Card.Content>
          </Card>
        </Tabs.Panel>
      ))}
    </Tabs>
  );
};

export const DeliverablesView: React.FC = () => {
  const [selectedId, setSelectedId] = useState(DELIVERABLES[0].id);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const selected = DELIVERABLES.find((d) => d.id === selectedId) || DELIVERABLES[0];

  const handleCopy = async () => {
    await navigator.clipboard.writeText(selected.content);
    setCopiedId(selected.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([selected.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = selected.filename.split('/').pop() || 'deliverable.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Tabs
      className="space-y-5"
      selectedKey={selectedId}
      onSelectionChange={(key) => setSelectedId(String(key))}
      variant="secondary"
    >
      <Tabs.ListContainer>
        <Tabs.List aria-label="Architecture and code deliverables">
          {DELIVERABLES.map((item) => (
            <Tabs.Tab key={item.id} id={item.id}>
              {item.title}
              <Tabs.Indicator />
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </Tabs.ListContainer>

      {DELIVERABLES.map((item) => (
        <Tabs.Panel key={item.id} className="pt-2" id={item.id}>
          <Card className="hero-card overflow-hidden">
            <Card.Header className="flex-row flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-400">
                  <FileCode2 className="h-3.5 w-3.5 text-accent" />
                  {item.filename}
                </div>
                <Card.Title className="mt-1 text-base">{item.title}</Card.Title>
                <Card.Description className="mt-1">{item.description}</Card.Description>
              </div>

              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" onPress={handleCopy}>
                  {copiedId === item.id ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedId === item.id ? 'Copied' : 'Copy'}
                </Button>
                <Button size="sm" onPress={handleDownload} className="desk-cta">
                  <Download className="h-3.5 w-3.5" />
                  Download File
                </Button>
              </div>
            </Card.Header>
            <pre className="max-h-[600px] overflow-x-auto whitespace-pre bg-[#0f1015] p-5 font-mono text-xs leading-relaxed text-slate-300">
              {item.content}
            </pre>
          </Card>
        </Tabs.Panel>
      ))}
    </Tabs>
  );
};
