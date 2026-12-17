import { useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  Laptop,
  Plus,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { tasksApi } from '../../services/api.ts';
import { useOfficeStore } from '../../store/useOfficeStore.ts';
import type {
  DeskTask,
  MemberRoomSlot,
  TaskPriority,
  TaskStatus,
} from '../../types/office.ts';

const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  review: 'Review',
  done: 'Done',
};

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  low: 'border-[#2E2E34] bg-[#18181B] text-[#A1A1AA]',
  medium: 'border-[#3F7D58]/60 bg-[#3F7D58]/15 text-[#529970]',
  high: 'border-[#B08A3E]/70 bg-[#B08A3E]/15 text-[#E0B866]',
};

export function MemberDeskModal() {
  const activeModal = useOfficeStore((state) => state.activeModal);
  const profile = useOfficeStore((state) => state.profile);
  const galleryProfiles = useOfficeStore((state) => state.galleryProfiles);
  const deskTasks = useOfficeStore((state) => state.deskTasks);
  const setActiveModal = useOfficeStore((state) => state.setActiveModal);
  const setDeskTasks = useOfficeStore((state) => state.setDeskTasks);

  const roomSlot: MemberRoomSlot | null =
    activeModal === 'member_desk_1'
      ? 'member_room_1'
      : activeModal === 'member_desk_2'
        ? 'member_room_2'
        : null;

  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<string, TaskStatus>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Admin quick add form inside member room
  const [showAdd, setShowAdd] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPriority, setNewPriority] = useState<TaskPriority>('medium');

  useEffect(() => {
    if (!roomSlot) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [roomSlot, setActiveModal]);

  useEffect(() => {
    if (!roomSlot) return;
    setError(null);
    setNotice(null);
    setShowAdd(false);
    tasksApi
      .list()
      .then(setDeskTasks)
      .catch(() => {
        // ignore if schema not pushed yet
      });
  }, [roomSlot, setDeskTasks]);

  if (!roomSlot) {
    return null;
  }

  const isAdmin = profile?.role === 'admin';
  const occupant = galleryProfiles.find((p) => p.room_slot === roomSlot);
  const roomTasks = deskTasks.filter((t) => t.room_slot === roomSlot);
  const roomTitle = roomSlot === 'member_room_1' ? 'Ruang Member 1' : 'Ruang Member 2';

  const handleSaveProgress = async (task: DeskTask) => {
    const nextStatus = statusDrafts[task.id] ?? task.status;
    const nextNote = noteDrafts[task.id] ?? task.member_note ?? '';
    setSavingId(task.id);
    setError(null);
    setNotice(null);
    try {
      const updated = await tasksApi.update(task.id, {
        status: nextStatus,
        member_note: nextNote.trim() || null,
      });
      setDeskTasks(deskTasks.map((t) => (t.id === updated.id ? updated : t)));
      setNotice(`Progres "${task.title}" tersimpan.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui progres.');
    } finally {
      setSavingId(null);
    }
  };

  const handleAdminQuickAdd = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const targetId = occupant?.id ?? profile?.id;
    if (!targetId) {
      setError('Belum ada anggota yang ditempatkan di ruangan ini.');
      return;
    }
    setError(null);
    try {
      const created = await tasksApi.create({
        assignee_id: targetId,
        room_slot: roomSlot,
        title: newTitle.trim(),
        description: newDesc.trim(),
        priority: newPriority,
      });
      setDeskTasks([created, ...deskTasks]);
      setNewTitle('');
      setNewDesc('');
      setShowAdd(false);
      setNotice('Tugas baru ditambahkan ke meja.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambah tugas.');
    }
  };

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
      aria-labelledby="member-desk-title"
    >
      <div className="flex max-h-[86vh] w-full max-w-2xl flex-col rounded-xl border border-[#2E2E34] bg-[#18181B] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2E2E34] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#2E2E34] bg-[#202024] text-[#529970]">
              <Laptop className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="member-desk-title" className="text-sm font-semibold text-[#F4F4F5]">
                {roomTitle} — Workstation Tasks
              </h2>
              <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#A1A1AA]">
                <User className="h-3 w-3 text-[#529970]" aria-hidden="true" />
                <span>
                  {occupant
                    ? `${occupant.full_name} (${occupant.division})`
                    : 'Meja belum ditempati anggota'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAdmin && occupant && (
              <button
                type="button"
                onClick={() => setShowAdd((prev) => !prev)}
                className="flex items-center gap-1 rounded-lg bg-[#3F7D58] px-3 py-1.5 text-xs font-medium text-[#F4F4F5] hover:bg-[#529970]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{showAdd ? 'Batal' : 'Tambah Tugas'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              aria-label="Tutup meja kerja"
              className="rounded-lg p-1.5 text-[#A1A1AA] hover:bg-[#202024] hover:text-[#F4F4F5]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {error && (
          <div className="border-b border-[#7F3A3A] bg-[#2A1C1C] px-5 py-2 text-xs text-[#F2B8B5]">
            {error}
          </div>
        )}
        {notice && (
          <div className="border-b border-[#3F7D58]/50 bg-[#3F7D58]/15 px-5 py-2 text-xs text-[#A7E0BD]">
            {notice}
          </div>
        )}

        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {isAdmin && showAdd && (
            <form
              onSubmit={handleAdminQuickAdd}
              className="space-y-3 rounded-lg border border-[#3F7D58]/60 bg-[#202024] p-4"
            >
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Judul tugas baru untuk meja ini"
                className="w-full rounded-lg border border-[#2E2E34] bg-[#18181B] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
              />
              <div className="flex gap-2">
                <select
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
                  className="rounded-lg border border-[#2E2E34] bg-[#18181B] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
                <input
                  type="text"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Deskripsi singkat..."
                  className="flex-1 rounded-lg border border-[#2E2E34] bg-[#18181B] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#3F7D58] px-4 py-2 text-xs font-medium text-[#F4F4F5] hover:bg-[#529970]"
                >
                  Assign
                </button>
              </div>
            </form>
          )}

          {roomTasks.length === 0 ? (
            <div className="rounded-lg border border-[#2E2E34] bg-[#202024] p-4 text-xs text-[#A1A1AA]">
              {profile?.role === 'member' && occupant && occupant.id !== profile.id
                ? 'Tugas pribadi di meja lain hanya dapat dilihat oleh pemilik meja atau Admin.'
                : 'Belum ada tugas yang ditempatkan di meja ini.'}
            </div>
          ) : (
            roomTasks.map((task) => {
              const canUpdate = isAdmin || task.assignee_id === profile?.id;
              const currentStatus = statusDrafts[task.id] ?? task.status;
              const currentNote = noteDrafts[task.id] ?? task.member_note ?? '';

              return (
                <div
                  key={task.id}
                  className="rounded-lg border border-[#2E2E34] bg-[#202024] p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-medium uppercase ${PRIORITY_STYLES[task.priority]}`}
                        >
                          {task.priority}
                        </span>
                        <span className="rounded border border-[#2E2E34] bg-[#18181B] px-1.5 py-0.5 text-[10px] font-medium text-[#F4F4F5]">
                          {STATUS_LABELS[task.status]}
                        </span>
                        <h3 className="text-xs font-semibold text-[#F4F4F5]">{task.title}</h3>
                      </div>
                      {task.due_date && (
                        <p className="mt-1 flex items-center gap-1 text-[11px] text-[#A1A1AA]">
                          <Calendar className="h-3 w-3" aria-hidden="true" />
                          <span>Due {new Date(task.due_date).toLocaleDateString()}</span>
                        </p>
                      )}
                    </div>

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={async () => {
                          await tasksApi.remove(task.id);
                          setDeskTasks(deskTasks.filter((t) => t.id !== task.id));
                        }}
                        aria-label={`Hapus ${task.title}`}
                        className="rounded border border-[#2E2E34] bg-[#18181B] p-1.5 text-[#A1A1AA] hover:border-[#7F3A3A] hover:text-[#F2B8B5]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  {task.description && (
                    <p className="mt-2 text-xs leading-relaxed text-[#D4D4D8]">
                      {task.description}
                    </p>
                  )}

                  {canUpdate && (
                    <div className="mt-3 space-y-2 border-t border-[#2E2E34] pt-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={currentStatus}
                          onChange={(e) =>
                            setStatusDrafts((prev) => ({
                              ...prev,
                              [task.id]: e.target.value as TaskStatus,
                            }))
                          }
                          className="rounded-lg border border-[#2E2E34] bg-[#18181B] px-2.5 py-1.5 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
                        >
                          {Object.entries(STATUS_LABELS).map(([val, label]) => (
                            <option key={val} value={val}>
                              {label}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={currentNote}
                          onChange={(e) =>
                            setNoteDrafts((prev) => ({
                              ...prev,
                              [task.id]: e.target.value,
                            }))
                          }
                          placeholder="Catatan progres atau link hasil (PR / Drive)..."
                          className="flex-1 rounded-lg border border-[#2E2E34] bg-[#18181B] px-3 py-1.5 text-xs text-[#F4F4F5] placeholder-[#71717A] outline-none focus:border-[#529970]"
                        />
                        <button
                          type="button"
                          disabled={savingId === task.id}
                          onClick={() => handleSaveProgress(task)}
                          className="flex items-center gap-1 rounded-lg bg-[#3F7D58] px-3 py-1.5 text-xs font-medium text-[#F4F4F5] hover:bg-[#529970] disabled:opacity-60"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{savingId === task.id ? 'Menyimpan...' : 'Simpan'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
