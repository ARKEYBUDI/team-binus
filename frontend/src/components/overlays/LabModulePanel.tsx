import { useEffect, useState } from 'react';
import {
  BookOpen,
  Code2,
  Cpu,
  ExternalLink,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { materialsApi } from '../../services/api.ts';
import { useOfficeStore } from '../../store/useOfficeStore.ts';
import type { DifficultyLevel, LabMaterial, LabType } from '../../types/office.ts';

export function LabModulePanel() {
  const activeSidePanel = useOfficeStore((state) => state.activeSidePanel);
  const profile = useOfficeStore((state) => state.profile);
  const setActiveSidePanel = useOfficeStore((state) => state.setActiveSidePanel);

  const labType: LabType | null =
    activeSidePanel === 'robotik' || activeSidePanel === 'software'
      ? activeSidePanel
      : null;

  const [materials, setMaterials] = useState<LabMaterial[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [contentMarkdown, setContentMarkdown] = useState('');
  const [resourceUrl, setResourceUrl] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('Beginner');

  const isAdmin = profile?.role === 'admin';

  useEffect(() => {
    if (!labType) {
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setShowForm(false);
    setEditingId(null);

    materialsApi
      .list(labType)
      .then((rows) => {
        if (cancelled) return;
        setMaterials(rows);
        setSelectedId(rows[0]?.id ?? null);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Gagal memuat materi lab.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [labType]);

  if (!labType) {
    return null;
  }

  const selectedMaterial = materials.find((m) => m.id === selectedId) ?? null;

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setContentMarkdown('');
    setResourceUrl('');
    setDifficulty('Beginner');
    setShowForm(false);
  };

  const startCreate = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setContentMarkdown('');
    setResourceUrl('');
    setDifficulty('Beginner');
    setShowForm(true);
  };

  const startEdit = (mat: LabMaterial) => {
    setEditingId(mat.id);
    setTitle(mat.title);
    setDescription(mat.description);
    setContentMarkdown(mat.content_markdown);
    setResourceUrl(mat.resource_url ?? '');
    setDifficulty(mat.difficulty);
    setShowForm(true);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    try {
      if (editingId) {
        const updated = await materialsApi.update(editingId, {
          title: title.trim(),
          description: description.trim(),
          content_markdown: contentMarkdown,
          resource_url: resourceUrl.trim() || null,
          difficulty,
        });
        setMaterials((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        setSelectedId(updated.id);
      } else {
        const created = await materialsApi.create({
          lab_type: labType,
          title: title.trim(),
          description: description.trim(),
          content_markdown: contentMarkdown,
          resource_url: resourceUrl.trim() || null,
          difficulty,
        });
        setMaterials((prev) => [created, ...prev]);
        setSelectedId(created.id);
      }
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan materi.');
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    try {
      await materialsApi.remove(id);
      setMaterials((prev) => {
        const remaining = prev.filter((m) => m.id !== id);
        if (selectedId === id) {
          setSelectedId(remaining[0]?.id ?? null);
        }
        return remaining;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus materi.');
    }
  };

  const HeaderIcon = labType === 'robotik' ? Cpu : Code2;

  return (
    <aside
      aria-label={labType === 'robotik' ? 'Robotics Learning Module' : 'Software Learning Module'}
      className="pointer-events-auto fixed bottom-4 right-4 top-20 z-30 flex w-[calc(100%-2rem)] max-w-md flex-col rounded-xl border border-[#2E2E34] bg-[#18181B]/95 shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#2E2E34] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2E2E34] bg-[#202024] text-[#529970]">
            <HeaderIcon className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#F4F4F5]">
              {labType === 'robotik' ? 'Robotics Learning Module' : 'Software Learning Module'}
            </h2>
            <p className="text-[11px] text-[#A1A1AA]">
              {labType === 'robotik'
                ? 'Skematik, kinematika, dan panduan embedded'
                : 'Kurikulum rekayasa perangkat lunak & repo tim'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {isAdmin && (
            <button
              type="button"
              onClick={showForm ? resetForm : startCreate}
              className="flex items-center gap-1 rounded-lg bg-[#3F7D58] px-2.5 py-1.5 text-[11px] font-medium text-[#F4F4F5] hover:bg-[#529970]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showForm ? 'Batal' : 'Tambah Materi'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveSidePanel(null)}
            aria-label="Tutup panel materi"
            className="rounded-lg p-1.5 text-[#A1A1AA] hover:bg-[#202024] hover:text-[#F4F4F5]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {error && (
        <div className="border-b border-[#7F3A3A] bg-[#2A1C1C] px-4 py-2 text-xs text-[#F2B8B5]">
          {error}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4">
        {isAdmin && showForm ? (
          <form onSubmit={handleSubmit} className="space-y-3">
            <h3 className="text-xs font-semibold text-[#F4F4F5]">
              {editingId ? 'Edit Materi Lab' : 'Tambah Materi Baru'}
            </h3>
            <input
              type="text"
              required
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Judul materi"
              className="w-full rounded-lg border border-[#2E2E34] bg-[#202024] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
            />
            <select
              value={difficulty}
              onChange={(event) => setDifficulty(event.target.value as DifficultyLevel)}
              className="w-full rounded-lg border border-[#2E2E34] bg-[#202024] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
            >
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
            <input
              type="text"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Ringkasan singkat materi"
              className="w-full rounded-lg border border-[#2E2E34] bg-[#202024] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
            />
            <input
              type="url"
              value={resourceUrl}
              onChange={(event) => setResourceUrl(event.target.value)}
              placeholder="URL Referensi / Repositori (opsional)"
              className="w-full rounded-lg border border-[#2E2E34] bg-[#202024] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
            />
            <textarea
              rows={7}
              value={contentMarkdown}
              onChange={(event) => setContentMarkdown(event.target.value)}
              placeholder="Isi materi, langkah praktik, atau catatan kode..."
              className="w-full rounded-lg border border-[#2E2E34] bg-[#202024] p-3 text-xs leading-relaxed text-[#F4F4F5] outline-none focus:border-[#529970]"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-[#3F7D58] py-2 text-xs font-medium text-[#F4F4F5] hover:bg-[#529970]"
            >
              {editingId ? 'Simpan Perubahan' : 'Publikasikan Materi'}
            </button>
          </form>
        ) : loading ? (
          <p className="text-xs text-[#A1A1AA]">Memuat modul pembelajaran...</p>
        ) : materials.length === 0 ? (
          <div className="rounded-lg border border-[#2E2E34] bg-[#202024] p-4 text-xs text-[#A1A1AA]">
            Belum ada materi di lab ini. {isAdmin ? 'Klik "Tambah Materi" untuk membuat modul pertama.' : ''}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Module selector list */}
            <div className="space-y-1.5">
              {materials.map((mat) => {
                const isSelected = mat.id === selectedId;
                return (
                  <button
                    key={mat.id}
                    type="button"
                    onClick={() => setSelectedId(mat.id)}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left transition-colors ${
                      isSelected
                        ? 'border-[#3F7D58] bg-[#3F7D58]/15 text-[#F4F4F5]'
                        : 'border-[#2E2E34] bg-[#202024] text-[#D4D4D8] hover:border-[#3F7D58]/60'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <p className="truncate text-xs font-medium">{mat.title}</p>
                    </div>
                    <span className="shrink-0 rounded bg-[#18181B] px-2 py-0.5 text-[10px] font-medium text-[#529970]">
                      {mat.difficulty}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Selected material detail */}
            {selectedMaterial && (
              <div className="rounded-lg border border-[#2E2E34] bg-[#202024] p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] text-[#529970]">
                      <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{selectedMaterial.difficulty}</span>
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-[#F4F4F5]">
                      {selectedMaterial.title}
                    </h3>
                  </div>

                  {isAdmin && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(selectedMaterial)}
                        aria-label="Edit materi"
                        className="rounded border border-[#2E2E34] bg-[#18181B] p-1.5 text-[#A1A1AA] hover:text-[#F4F4F5]"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(selectedMaterial.id)}
                        aria-label="Hapus materi"
                        className="rounded border border-[#2E2E34] bg-[#18181B] p-1.5 text-[#A1A1AA] hover:border-[#7F3A3A] hover:text-[#F2B8B5]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>

                {selectedMaterial.description && (
                  <p className="mt-2 text-xs text-[#A1A1AA]">{selectedMaterial.description}</p>
                )}

                {selectedMaterial.content_markdown && (
                  <div className="mt-3 whitespace-pre-wrap rounded-md border border-[#2E2E34] bg-[#18181B] p-3 text-xs leading-relaxed text-[#E4E4E7]">
                    {selectedMaterial.content_markdown}
                  </div>
                )}

                {selectedMaterial.resource_url && (
                  <a
                    href={selectedMaterial.resource_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#3F7D58] bg-[#3F7D58]/20 px-3 py-1.5 text-xs font-medium text-[#F4F4F5] hover:bg-[#3F7D58]/35"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-[#529970]" aria-hidden="true" />
                    <span>Buka Referensi</span>
                  </a>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
