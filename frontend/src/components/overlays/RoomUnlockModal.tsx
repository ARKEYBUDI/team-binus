import { useEffect, useState } from 'react';
import { KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
import { roomsApi } from '../../services/api.ts';
import { useOfficeStore } from '../../store/useOfficeStore.ts';
import type { RoomSlot } from '../../types/office.ts';

function getRoomTitle(slot: RoomSlot): string {
  switch (slot) {
    case 'admin_room':
      return 'Ruang Admin';
    case 'member_room_1':
      return 'Ruang Member 1';
    case 'member_room_2':
      return 'Ruang Member 2';
  }
}

export function RoomUnlockModal() {
  const activeModal = useOfficeStore((state) => state.activeModal);
  const unlockModalRoom = useOfficeStore((state) => state.unlockModalRoom);
  const setActiveModal = useOfficeStore((state) => state.setActiveModal);
  const unlockRoom = useOfficeStore((state) => state.unlockRoom);

  const [accessKey, setAccessKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isOpen = activeModal === 'room_unlock' && unlockModalRoom !== null;

  useEffect(() => {
    if (!isOpen) {
      setAccessKey('');
      setError(null);
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, setActiveModal]);

  if (!isOpen || !unlockModalRoom) {
    return null;
  }

  const roomLabel = getRoomTitle(unlockModalRoom);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleaned = accessKey.trim().toUpperCase();
    if (!cleaned) {
      setError('Masukkan kunci akses ruangan terlebih dahulu.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const result = await roomsApi.unlock(unlockModalRoom, cleaned);
      if (result.unlocked) {
        unlockRoom(unlockModalRoom);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Kunci akses ditolak atau tidak valid.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          setActiveModal(null);
        }
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-[#2E2E34] bg-[#18181B] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#2E2E34] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2E2E34] bg-[#202024] text-[#529970]">
              <Lock className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#F4F4F5]">
                Kunci Keamanan {roomLabel}
              </h2>
              <p className="text-xs text-[#A1A1AA]">
                Masukkan kunci ruangan dari Admin untuk membuka pintu
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            aria-label="Tutup modal kunci ruangan"
            className="rounded-lg p-1.5 text-[#A1A1AA] hover:bg-[#202024] hover:text-[#F4F4F5]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div className="rounded-lg border border-[#7F3A3A] bg-[#2A1C1C] px-3 py-2 text-xs text-[#F2B8B5]">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="room-access-key-input"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#F4F4F5]"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#529970]" aria-hidden="true" />
              <span>Kunci Akses Ruangan</span>
            </label>
            <input
              id="room-access-key-input"
              type="text"
              autoFocus
              required
              value={accessKey}
              onChange={(event) => setAccessKey(event.target.value.toUpperCase())}
              placeholder="Contoh: RM1-A4B2C9D1"
              className="w-full rounded-lg border border-[#2E2E34] bg-[#202024] px-3 py-2.5 font-mono text-sm uppercase tracking-wider text-[#F4F4F5] outline-none focus:border-[#529970]"
            />
            <p className="mt-1.5 text-[11px] text-[#A1A1AA]">
              Pintu akan terbuka otomatis setelah kunci terverifikasi oleh server.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="rounded-lg border border-[#2E2E34] bg-[#202024] px-3.5 py-2 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-1.5 rounded-lg bg-[#3F7D58] px-4 py-2 text-xs font-medium text-[#F4F4F5] hover:bg-[#529970] disabled:opacity-60"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{submitting ? 'Memverifikasi...' : 'Buka Pintu Ruangan'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
