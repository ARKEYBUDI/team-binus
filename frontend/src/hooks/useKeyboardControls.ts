import { useEffect, useRef } from 'react';

export interface KeyboardMovementState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
}

export function useKeyboardControls(): React.MutableRefObject<KeyboardMovementState> {
  const keysRef = useRef<KeyboardMovementState>({
    forward: false,
    backward: false,
    left: false,
    right: false,
  });

  useEffect(() => {
    const updateKey = (code: string, pressed: boolean): boolean => {
      switch (code) {
        case 'KeyW':
        case 'ArrowUp':
          keysRef.current.forward = pressed;
          return true;
        case 'KeyS':
        case 'ArrowDown':
          keysRef.current.backward = pressed;
          return true;
        case 'KeyA':
        case 'ArrowLeft':
          keysRef.current.left = pressed;
          return true;
        case 'KeyD':
        case 'ArrowRight':
          keysRef.current.right = pressed;
          return true;
        default:
          return false;
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditableElement(event.target)) {
        return;
      }
      if (updateKey(event.code, true) && event.code.startsWith('Arrow')) {
        event.preventDefault();
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      updateKey(event.code, false);
    };

    const resetAll = () => {
      keysRef.current.forward = false;
      keysRef.current.backward = false;
      keysRef.current.left = false;
      keysRef.current.right = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', resetAll);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', resetAll);
    };
  }, []);

  return keysRef;
}
