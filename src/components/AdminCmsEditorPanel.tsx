import { useEffect, useMemo, useState } from 'react';
import { FileText, RotateCcw, Save } from 'lucide-react';
import type { SiteContentMap } from '../types';
import {
  DEFAULT_SITE_CONTENT,
  SITE_CONTENT_FIELDS,
  type SiteContentFieldMeta,
} from '../utils/siteContent';

interface AdminCmsEditorPanelProps {
  adminToken: string;
  siteContent?: SiteContentMap;
  onSiteContentUpdated: (next: SiteContentMap) => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

const PAGES: Array<{ id: SiteContentFieldMeta['page']; label: string }> = [
  { id: 'global', label: 'Global & Rodapé' },
  { id: 'home', label: 'Página Inicial' },
  { id: 'agenda', label: 'Página Agenda' },
  { id: 'ofertas', label: 'Página Ofertas' },
  { id: 'como-funciona', label: 'Como Funciona' },
];

export function AdminCmsEditorPanel({
  adminToken,
  siteContent,
  onSiteContentUpdated,
  onNotice,
  onError,
}: AdminCmsEditorPanelProps) {
  const [activePage, setActivePage] = useState<SiteContentFieldMeta['page']>('home');
  const [draft, setDraft] = useState<SiteContentMap>({
    ...DEFAULT_SITE_CONTENT,
    ...(siteContent || {}),
  });
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    setDraft({ ...DEFAULT_SITE_CONTENT, ...(siteContent || {}) });
  }, [siteContent]);

  const pageFields = useMemo(
    () => SITE_CONTENT_FIELDS.filter((f) => f.page === activePage),
    [activePage]
  );

  const dirtyCount = useMemo(() => {
    const baseline = { ...DEFAULT_SITE_CONTENT, ...(siteContent || {}) };
    return SITE_CONTENT_FIELDS.filter(
      (f) => (draft[f.key] ?? '') !== (baseline[f.key] ?? '')
    ).length;
  }, [draft, siteContent]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admin/site-content', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ updates: draft }),
      });
      const data = (await res.json()) as {
        content?: SiteContentMap;
        error?: string;
      };
      if (!res.ok) {
        onError(data.error || 'Erro ao guardar textos das páginas.');
        return;
      }
      const next = data.content || draft;
      setDraft({ ...DEFAULT_SITE_CONTENT, ...next });
      onSiteContentUpdated(next);
      onNotice('Textos das páginas guardados e publicados em tempo real.');
    } catch {
      onError('Falha de ligação ao guardar textos.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      const res = await fetch('/api/admin/site-content/reset', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = (await res.json()) as {
        content?: SiteContentMap;
        error?: string;
      };
      if (!res.ok) {
        onError(data.error || 'Erro ao restaurar textos padrão.');
        return;
      }
      const next = data.content || { ...DEFAULT_SITE_CONTENT };
      setDraft(next);
      onSiteContentUpdated(next);
      onNotice('Textos padrão de todas as páginas restaurados.');
    } catch {
      onError('Falha de comunicação ao restaurar textos.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0A0A0C] dark:text-white">
            Editor de Textos do Sistema (CMS)
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Edite títulos, descrições, avisos globais e botões CTA em todas as páginas públicas sem precisar de alterar código.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={resetting}
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl border border-[#E2E8F0] dark:border-[#2A2E38] bg-white dark:bg-[#13161E] text-xs font-semibold text-[#475569] dark:text-[#CBD5E1] hover:border-[#FF5A00] whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{resetting ? 'A restaurar...' : 'Restaurar Padrão'}</span>
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 h-9 rounded-xl bg-[#FF5A00] hover:bg-[#E04E00] disabled:opacity-60 text-white text-xs font-bold whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>
              {saving
                ? 'A guardar...'
                : dirtyCount > 0
                  ? `Guardar (${dirtyCount})`
                  : 'Guardar Textos'}
            </span>
          </button>
        </div>
      </div>

      {/* Page Selector */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#E8EDF2] dark:border-[#232734] pb-3">
        {PAGES.map((p) => {
          const active = activePage === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setActivePage(p.id)}
              className={`px-3.5 h-9 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#0A0A0C] dark:bg-[#FF5A00] text-white'
                  : 'border border-[#E2E8F0] dark:border-[#232734] bg-white dark:bg-[#13161E] text-[#475569] dark:text-[#CBD5E1] hover:border-[#89CFF0]'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {/* Fields Card */}
      <div className="rounded-2xl border border-[#E8EDF2] dark:border-[#232734] bg-white dark:bg-[#13161E] p-5 space-y-5">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#0284C7] dark:text-[#89CFF0]">
          <FileText className="w-4 h-4 text-[#FF5A00]" />
          <span>
            Campos editáveis em{' '}
            {PAGES.find((p) => p.id === activePage)?.label}
          </span>
        </div>

        <div className="space-y-4">
          {pageFields.map((field) => {
            const val = draft[field.key] ?? '';
            const isModified = val !== field.defaultValue;
            return (
              <div key={field.key} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={`cms-${field.key}`}
                    className="text-xs font-semibold text-[#0A0A0C] dark:text-white"
                  >
                    {field.label}
                  </label>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-[10px] text-[#94A3B8]">
                      {field.key}
                    </span>
                    {isModified && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            [field.key]: field.defaultValue,
                          }))
                        }
                        className="text-[11px] font-semibold text-[#FF5A00] hover:underline"
                      >
                        Repor
                      </button>
                    )}
                  </div>
                </div>

                {field.multiline ? (
                  <textarea
                    id={`cms-${field.key}`}
                    rows={3}
                    maxLength={2000}
                    value={val}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCEBF6] dark:border-[#282D3A] bg-[#F7FBFE] dark:bg-[#0A0A0C] text-sm text-[#0A0A0C] dark:text-white focus:outline-none focus:bg-white dark:focus:bg-[#11131B] focus:border-[#FF5A00]"
                  />
                ) : (
                  <input
                    id={`cms-${field.key}`}
                    type="text"
                    maxLength={500}
                    value={val}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    className="w-full px-3.5 h-10 rounded-xl border border-[#DCEBF6] dark:border-[#282D3A] bg-[#F7FBFE] dark:bg-[#0A0A0C] text-sm text-[#0A0A0C] dark:text-white focus:outline-none focus:bg-white dark:focus:bg-[#11131B] focus:border-[#FF5A00]"
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </form>
  );
}
