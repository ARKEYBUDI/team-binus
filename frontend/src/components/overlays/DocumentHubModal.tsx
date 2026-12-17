import { useEffect, useState } from 'react';
import {
  Download,
  ExternalLink,
  File as FileIcon,
  FolderArchive,
  Link2,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { filesApi, linksApi } from '../../services/api.ts';
import { useOfficeStore } from '../../store/useOfficeStore.ts';
import type { LinkProvider, StorageFileItem, WorkspaceLink } from '../../types/office.ts';

const PROVIDERS: Array<{ id: LinkProvider | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'github', label: 'GitHub' },
  { id: 'gdrive', label: 'Google Drive' },
  { id: 'notion', label: 'Notion' },
  { id: 'other', label: 'Other' },
];

export function DocumentHubModal() {
  const activeModal = useOfficeStore((state) => state.activeModal);
  const profile = useOfficeStore((state) => state.profile);
  const setActiveModal = useOfficeStore((state) => state.setActiveModal);

  const [tab, setTab] = useState<'links' | 'files'>('links');
  const [providerFilter, setProviderFilter] = useState<LinkProvider | 'all'>('all');
  const [search, setSearch] = useState('');
  const [links, setLinks] = useState<WorkspaceLink[]>([]);
  const [files, setFiles] = useState<StorageFileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showAddLink, setShowAddLink] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newProvider, setNewProvider] = useState<LinkProvider>('github');
  const [newCategory, setNewCategory] = useState('Repository');
  const [uploading, setUploading] = useState(false);

  const isOpen = activeModal === 'dokumen';

  const loadLinks = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await linksApi.list(providerFilter, search);
      setLinks(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar tautan.');
    } finally {
      setLoading(false);
    }
  };

  const loadFiles = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await filesApi.list();
      setFiles(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat file storage.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    if (tab === 'links') {
      void loadLinks();
    } else {
      void loadFiles();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, tab, providerFilter]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, setActiveModal]);

  if (!isOpen) {
    return null;
  }

  const handleAddLink = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    try {
      const created = await linksApi.create({
        title: newTitle.trim(),
        url: newUrl.trim(),
        provider: newProvider,
        category: newCategory.trim() || 'General',
      });
      setLinks((prev) => [created, ...prev]);
      setNewTitle('');
      setNewUrl('');
      setShowAddLink(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambahkan tautan.');
    }
  };

  const handleDeleteLink = async (id: string) => {
    try {
      await linksApi.remove(id);
      setLinks((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus tautan.');
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      await filesApi.upload(file);
      await loadFiles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah file.');
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  const filteredFiles = search.trim()
    ? files.filter((file) =>
        file.name.toLowerCase().includes(search.trim().toLowerCase()),
      )
    : files;

  return (
    <div
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          setActiveModal(null);
        }
      }}
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#141417]/75 p-4 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dokumen-hub-title"
    >
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-xl border border-[#2E2E34] bg-[#18181B] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2E2E34] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#2E2E34] bg-[#202024] text-[#529970]">
              <FolderArchive className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="dokumen-hub-title" className="text-sm font-semibold text-[#F4F4F5]">
                Ruang Dokumen & Storage Hub
              </h2>
              <p className="text-xs text-[#A1A1AA]">
                Tautan repositori GitHub, Google Drive, dan berkas tim di Supabase Storage
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            aria-label="Tutup Ruang Dokumen"
            className="rounded-lg p-1.5 text-[#A1A1AA] hover:bg-[#202024] hover:text-[#F4F4F5]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation + Search */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2E2E34] px-5 py-3">
          <div className="flex items-center gap-1.5 rounded-lg border border-[#2E2E34] bg-[#202024] p-1">
            <button
              type="button"
              onClick={() => setTab('links')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === 'links'
                  ? 'bg-[#3F7D58] text-[#F4F4F5]'
                  : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
              }`}
            >
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cloud Links</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('files')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === 'files'
                  ? 'bg-[#3F7D58] text-[#F4F4F5]'
                  : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
              }`}
            >
              <FileIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Direct Files</span>
            </button>
          </div>

          <div className="flex flex-1 items-center justify-end gap-2">
            <div className="relative w-full max-w-xs">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A1A1AA]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && tab === 'links') {
                    void loadLinks();
                  }
                }}
                placeholder={tab === 'links' ? 'Cari tautan atau kategori...' : 'Cari file...'}
                className="w-full rounded-lg border border-[#2E2E34] bg-[#202024] py-1.5 pl-8 pr-3 text-xs text-[#F4F4F5] placeholder-[#71717A] outline-none focus:border-[#529970]"
              />
            </div>

            {tab === 'links' ? (
              <button
                type="button"
                onClick={() => setShowAddLink((prev) => !prev)}
                className="flex shrink-0 items-center gap-1.5 rounded-lg bg-[#3F7D58] px-3 py-1.5 text-xs font-medium text-[#F4F4F5] hover:bg-[#529970]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tambah Link</span>
              </button>
            ) : (
              <label className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-[#3F7D58] px-3 py-1.5 text-xs font-medium text-[#F4F4F5] hover:bg-[#529970]">
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{uploading ? 'Mengunggah...' : 'Upload File'}</span>
                <input
                  type="file"
                  className="hidden"
                  disabled={uploading}
                  onChange={handleFileUpload}
                />
              </label>
            )}
          </div>
        </div>

        {tab === 'links' && (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-[#2E2E34] px-5 py-2.5">
            {PROVIDERS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setProviderFilter(p.id)}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  providerFilter === p.id
                    ? 'border-[#529970] bg-[#3F7D58]/20 text-[#F4F4F5]'
                    : 'border-[#2E2E34] bg-[#202024] text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}

        {error && (
          <div className="border-b border-[#7F3A3A] bg-[#2A1C1C] px-5 py-2 text-xs text-[#F2B8B5]">
            {error}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'links' && showAddLink && (
            <form
              onSubmit={handleAddLink}
              className="mb-4 grid grid-cols-1 gap-3 rounded-lg border border-[#2E2E34] bg-[#202024] p-4 sm:grid-cols-2"
            >
              <input
                type="text"
                required
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                placeholder="Judul resource (e.g. Firmware Robotik v2)"
                className="rounded-lg border border-[#2E2E34] bg-[#18181B] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
              />
              <input
                type="url"
                required
                value={newUrl}
                onChange={(event) => setNewUrl(event.target.value)}
                placeholder="https://github.com/org/repo"
                className="rounded-lg border border-[#2E2E34] bg-[#18181B] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
              />
              <select
                value={newProvider}
                onChange={(event) => setNewProvider(event.target.value as LinkProvider)}
                className="rounded-lg border border-[#2E2E34] bg-[#18181B] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
              >
                <option value="github">GitHub</option>
                <option value="gdrive">Google Drive</option>
                <option value="notion">Notion</option>
                <option value="other">Other</option>
              </select>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newCategory}
                  onChange={(event) => setNewCategory(event.target.value)}
                  placeholder="Kategori (e.g. Teknis, Lomba)"
                  className="flex-1 rounded-lg border border-[#2E2E34] bg-[#18181B] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#3F7D58] px-4 py-2 text-xs font-medium text-[#F4F4F5] hover:bg-[#529970]"
                >
                  Simpan
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <p className="text-xs text-[#A1A1AA]">Memuat data...</p>
          ) : tab === 'links' ? (
            links.length === 0 ? (
              <p className="text-xs text-[#A1A1AA]">
                Belum ada tautan resource tersimpan untuk filter ini.
              </p>
            ) : (
              <div className="space-y-2.5">
                {links.map((item) => {
                  const canDelete =
                    profile?.role === 'admin' || item.uploaded_by === profile?.id;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-[#2E2E34] bg-[#202024] px-4 py-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="rounded border border-[#2E2E34] bg-[#18181B] px-1.5 py-0.5 text-[10px] font-medium uppercase text-[#529970]">
                            {item.provider}
                          </span>
                          <span className="rounded bg-[#2E2E34] px-1.5 py-0.5 text-[10px] text-[#A1A1AA]">
                            {item.category}
                          </span>
                          <h3 className="truncate text-xs font-medium text-[#F4F4F5]">
                            {item.title}
                          </h3>
                        </div>
                        <p className="mt-1 truncate text-[11px] text-[#A1A1AA]">
                          {item.url}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 rounded-md border border-[#2E2E34] bg-[#18181B] px-2.5 py-1.5 text-[11px] font-medium text-[#F4F4F5] hover:border-[#529970]"
                        >
                          <ExternalLink className="h-3 w-3 text-[#529970]" aria-hidden="true" />
                          <span>Buka</span>
                        </a>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDeleteLink(item.id)}
                            aria-label={`Hapus ${item.title}`}
                            className="rounded-md border border-[#2E2E34] bg-[#18181B] p-1.5 text-[#A1A1AA] hover:border-[#7F3A3A] hover:text-[#F2B8B5]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : filteredFiles.length === 0 ? (
            <p className="text-xs text-[#A1A1AA]">
              Belum ada berkas di bucket workspace-files.
            </p>
          ) : (
            <div className="space-y-2.5">
              {filteredFiles.map((file) => {
                const sizeKb = file.metadata?.size
                  ? `${Math.max(1, Math.round(file.metadata.size / 1024))} KB`
                  : '';
                return (
                  <div
                    key={file.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[#2E2E34] bg-[#202024] px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-[#F4F4F5]">{file.name}</p>
                      {sizeKb && <p className="mt-0.5 text-[11px] text-[#A1A1AA]">{sizeKb}</p>}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => filesApi.download(file.name)}
                        className="flex items-center gap-1 rounded-md border border-[#2E2E34] bg-[#18181B] px-2.5 py-1.5 text-[11px] font-medium text-[#F4F4F5] hover:border-[#529970]"
                      >
                        <Download className="h-3 w-3 text-[#529970]" aria-hidden="true" />
                        <span>Unduh</span>
                      </button>
                      {profile?.role === 'admin' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await filesApi.remove(file.name);
                            await loadFiles();
                          }}
                          aria-label={`Hapus ${file.name}`}
                          className="rounded-md border border-[#2E2E34] bg-[#18181B] p-1.5 text-[#A1A1AA] hover:border-[#7F3A3A] hover:text-[#F2B8B5]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
