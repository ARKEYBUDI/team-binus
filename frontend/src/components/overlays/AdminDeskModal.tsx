import { useEffect, useState } from 'react';
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Plus,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { adminApi, galleryApi, tasksApi } from '../../services/api.ts';
import { useOfficeStore } from '../../store/useOfficeStore.ts';
import type {
  DeskTask,
  MemberRoomSlot,
  RoomSlot,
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

export function AdminDeskModal() {
  const activeModal = useOfficeStore((state) => state.activeModal);
  const profile = useOfficeStore((state) => state.profile);
  const galleryProfiles = useOfficeStore((state) => state.galleryProfiles);
  const deskTasks = useOfficeStore((state) => state.deskTasks);
  const setActiveModal = useOfficeStore((state) => state.setActiveModal);
  const setGalleryProfiles = useOfficeStore((state) => state.setGalleryProfiles);
  const setDeskTasks = useOfficeStore((state) => state.setDeskTasks);

  const [tab, setTab] = useState<'assign' | 'all'>('assign');
  const [roomSlot, setRoomSlot] = useState<MemberRoomSlot>('member_room_1');
  const [assigneeId, setAssigneeId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [filterRoom, setFilterRoom] = useState<'all' | MemberRoomSlot>('all');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isOpen = activeModal === 'admin_desk';
  const isAdmin = profile?.role === 'admin';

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

  useEffect(() => {
    if (!isOpen || !isAdmin) return;
    tasksApi
      .list()
      .then(setDeskTasks)
      .catch(() => {
        // ignore if table not migrated yet
      });
  }, [isOpen, isAdmin, setDeskTasks]);

  useEffect(() => {
    const occupant = galleryProfiles.find((p) => p.room_slot === roomSlot);
    if (occupant) {
      setAssigneeId(occupant.id);
    } else if (!assigneeId && galleryProfiles.length > 0) {
      const firstMember =
        galleryProfiles.find((p) => p.role === 'member') ?? galleryProfiles[0];
      setAssigneeId(firstMember.id);
    }
  }, [roomSlot, galleryProfiles, assigneeId]);

  if (!isOpen) {
    return null;
  }

  const adminOccupant = galleryProfiles.find((p) => p.room_slot === 'admin_room');

  const handleAssignRoomSlot = async (slot: RoomSlot, userId: string) => {
    if (!userId) return;
    setError(null);
    setNotice(null);
    try {
      await adminApi.updateUser(userId, { room_slot: slot });
      const fresh = await galleryApi.listProfiles();
      setGalleryProfiles(fresh);
      setNotice('Penempatan ruangan diperbarui.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui ruangan.');
    }
  };

  const handleCreateTask = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!assigneeId) {
      setError('Pilih anggota penerima tugas terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const created = await tasksApi.create({
        assignee_id: assigneeId,
        room_slot: roomSlot,
        title: title.trim(),
        description: description.trim(),
        priority,
        due_date: dueDate ? new Date(dueDate).toISOString() : null,
      });
      setDeskTasks([created, ...deskTasks]);
      setTitle('');
      setDescription('');
      setDueDate('');
      setNotice(
        `Tugas dikirim ke meja ${roomSlot === 'member_room_1' ? 'Ruang Member 1' : 'Ruang Member 2'}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat tugas.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (task: DeskTask, status: TaskStatus) => {
    setError(null);
    try {
      const updated = await tasksApi.update(task.id, { status });
      setDeskTasks(deskTasks.map((t) => (t.id === updated.id ? updated : t)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status.');
    }
  };

  const handleDelete = async (taskId: string) => {
    setError(null);
    try {
      await tasksApi.remove(taskId);
      setDeskTasks(deskTasks.filter((t) => t.id !== taskId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus tugas.');
    }
  };

  const filteredTasks =
    filterRoom === 'all'
      ? deskTasks
      : deskTasks.filter((t) => t.room_slot === filterRoom);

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
      aria-labelledby="admin-desk-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-xl border border-[#2E2E34] bg-[#18181B] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2E2E34] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#2E2E34] bg-[#202024] text-[#529970]">
              <Briefcase className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="admin-desk-title" className="text-sm font-semibold text-[#F4F4F5]">
                Ruang Admin — Task Assignment Console
              </h2>
              <p className="text-xs text-[#A1A1AA]">
                {adminOccupant
                  ? `Ditempati oleh ${adminOccupant.full_name} (${adminOccupant.division})`
                  : 'Meja kerja khusus Admin untuk penugasan meja anggota'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            aria-label="Tutup Ruang Admin"
            className="rounded-lg p-1.5 text-[#A1A1AA] hover:bg-[#202024] hover:text-[#F4F4F5]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {!isAdmin ? (
          <div className="p-6 text-xs leading-relaxed text-[#A1A1AA]">
            Meja ini digunakan oleh Administrator untuk mendistribusikan tugas ke meja
            <span className="font-medium text-[#F4F4F5]"> Ruang Member 1</span> dan{' '}
            <span className="font-medium text-[#F4F4F5]">Ruang Member 2</span>. Silakan
            kunjungi ruangan kerja Anda untuk memeriksa dan memperbarui progres tugas.
          </div>
        ) : (
          <>
            {/* Room Occupant Quick Assign */}
            <div className="grid grid-cols-1 gap-2.5 border-b border-[#2E2E34] bg-[#202024]/50 px-5 py-3 sm:grid-cols-3">
              {(
                [
                  { slot: 'admin_room', label: 'Ruang Admin' },
                  { slot: 'member_room_1', label: 'Ruang Member 1' },
                  { slot: 'member_room_2', label: 'Ruang Member 2' },
                ] as Array<{ slot: RoomSlot; label: string }>
              ).map(({ slot, label }) => {
                const currentOcc = galleryProfiles.find((p) => p.room_slot === slot);
                return (
                  <div
                    key={slot}
                    className="rounded-lg border border-[#2E2E34] bg-[#18181B] px-3 py-2"
                  >
                    <div className="mb-1 flex items-center justify-between gap-1.5 text-[10px] font-medium uppercase tracking-wider text-[#A1A1AA]">
                      <span className="flex items-center gap-1.5">
                        <UserCheck className="h-3 w-3 text-[#529970]" aria-hidden="true" />
                        <span>{label}</span>
                      </span>
                      {currentOcc && slot !== 'admin_room' && (
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[9px] font-medium normal-case ${
                            currentOcc.room_access_enabled
                              ? 'border-[#3F7D58]/60 bg-[#3F7D58]/15 text-[#529970]'
                              : 'border-[#7F3A3A] bg-[#2A1C1C] text-[#F2B8B5]'
                          }`}
                        >
                          {currentOcc.room_access_enabled ? 'Akses Aktif' : 'Izin Dicabut'}
                        </span>
                      )}
                    </div>
                    <select
                      value={currentOcc?.id ?? ''}
                      onChange={(e) => handleAssignRoomSlot(slot, e.target.value)}
                      className="w-full rounded border border-[#2E2E34] bg-[#202024] px-2 py-1 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
                    >
                      <option value="">-- Belum Ditempati --</option>
                      {galleryProfiles.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.full_name} ({p.role})
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-2 border-b border-[#2E2E34] px-5 py-2.5">
              <button
                type="button"
                onClick={() => setTab('assign')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  tab === 'assign'
                    ? 'bg-[#3F7D58] text-[#F4F4F5]'
                    : 'bg-[#202024] text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Assign Desk Task</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('all')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  tab === 'all'
                    ? 'bg-[#3F7D58] text-[#F4F4F5]'
                    : 'bg-[#202024] text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Semua Tugas ({deskTasks.length})</span>
              </button>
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

            <div className="flex-1 overflow-y-auto p-5">
              {tab === 'assign' ? (
                <form
                  onSubmit={handleCreateTask}
                  className="grid grid-cols-1 gap-4 sm:grid-cols-2"
                >
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#F4F4F5]">
                      Target Meja Ruangan
                    </label>
                    <select
                      value={roomSlot}
                      onChange={(e) => setRoomSlot(e.target.value as MemberRoomSlot)}
                      className="w-full rounded-lg border border-[#2E2E34] bg-[#202024] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
                    >
                      <option value="member_room_1">Ruang Member 1</option>
                      <option value="member_room_2">Ruang Member 2</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#F4F4F5]">
                      Penerima Tugas (Assignee)
                    </label>
                    <select
                      value={assigneeId}
                      onChange={(e) => setAssigneeId(e.target.value)}
                      required
                      className="w-full rounded-lg border border-[#2E2E34] bg-[#202024] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
                    >
                      <option value="">-- Pilih Anggota --</option>
                      {galleryProfiles.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.full_name} — {p.division}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-[#F4F4F5]">
                      Judul Tugas
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={140}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Kalibrasi PID Lengan Robotik 6-DOF"
                      className="w-full rounded-lg border border-[#2E2E34] bg-[#202024] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#F4F4F5]">
                      Prioritas
                    </label>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as TaskPriority)}
                      className="w-full rounded-lg border border-[#2E2E34] bg-[#202024] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#F4F4F5]">
                      Tenggat Waktu (Opsional)
                    </label>
                    <input
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full rounded-lg border border-[#2E2E34] bg-[#202024] px-3 py-2 text-xs text-[#F4F4F5] outline-none focus:border-[#529970]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-[#F4F4F5]">
                      Deskripsi & Kriteria Selesai
                    </label>
                    <textarea
                      rows={4}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Jelaskan detail pekerjaan, link referensi, atau target output..."
                      className="w-full rounded-lg border border-[#2E2E34] bg-[#202024] p-3 text-xs leading-relaxed text-[#F4F4F5] outline-none focus:border-[#529970]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full rounded-lg bg-[#3F7D58] py-2.5 text-xs font-medium text-[#F4F4F5] hover:bg-[#529970] disabled:opacity-60"
                    >
                      {submitting ? 'Mengirim Tugas...' : 'Kirim Tugas ke Meja Anggota'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    {(
                      [
                        { id: 'all', label: 'Semua Meja' },
                        { id: 'member_room_1', label: 'Ruang Member 1' },
                        { id: 'member_room_2', label: 'Ruang Member 2' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setFilterRoom(item.id)}
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                          filterRoom === item.id
                            ? 'border-[#529970] bg-[#3F7D58]/20 text-[#F4F4F5]'
                            : 'border-[#2E2E34] bg-[#202024] text-[#A1A1AA]'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  {filteredTasks.length === 0 ? (
                    <p className="text-xs text-[#A1A1AA]">Belum ada tugas terdaftar.</p>
                  ) : (
                    filteredTasks.map((task) => (
                      <div
                        key={task.id}
                        className="rounded-lg border border-[#2E2E34] bg-[#202024] p-3.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[10px] font-medium uppercase ${PRIORITY_STYLES[task.priority]}`}
                              >
                                {task.priority}
                              </span>
                              <span className="rounded bg-[#18181B] px-1.5 py-0.5 text-[10px] text-[#A1A1AA]">
                                {task.room_slot === 'member_room_1'
                                  ? 'Ruang Member 1'
                                  : 'Ruang Member 2'}
                              </span>
                              <h3 className="text-xs font-semibold text-[#F4F4F5]">
                                {task.title}
                              </h3>
                            </div>
                            <p className="mt-1 text-[11px] text-[#A1A1AA]">
                              Assignee: {task.assignee?.full_name ?? 'Member'}
                              {task.due_date && (
                                <span className="ml-3 inline-flex items-center gap-1">
                                  <Calendar className="h-3 w-3" aria-hidden="true" />
                                  {new Date(task.due_date).toLocaleDateString()}
                                </span>
                              )}
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <select
                              value={task.status}
                              onChange={(e) =>
                                handleStatusChange(task, e.target.value as TaskStatus)
                              }
                              className="rounded border border-[#2E2E34] bg-[#18181B] px-2 py-1 text-[11px] text-[#F4F4F5] outline-none focus:border-[#529970]"
                            >
                              {Object.entries(STATUS_LABELS).map(([val, label]) => (
                                <option key={val} value={val}>
                                  {label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => handleDelete(task.id)}
                              aria-label={`Hapus ${task.title}`}
                              className="rounded border border-[#2E2E34] bg-[#18181B] p-1.5 text-[#A1A1AA] hover:border-[#7F3A3A] hover:text-[#F2B8B5]"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        {task.description && (
                          <p className="mt-2 text-xs text-[#D4D4D8]">{task.description}</p>
                        )}
                        {task.member_note && (
                          <div className="mt-2 flex items-start gap-1.5 rounded border border-[#2E2E34] bg-[#18181B] px-2.5 py-2 text-[11px] text-[#A7E0BD]">
                            <CheckCircle2
                              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#529970]"
                              aria-hidden="true"
                            />
                            <span>Catatan Member: {task.member_note}</span>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
