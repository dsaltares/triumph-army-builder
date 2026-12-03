'use client';

import {
  type DragEvent,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { cn } from '@/lib/utils';

export const imageFiles = (files: FileList | null | undefined) =>
  [...(files ?? [])].filter((file) => file.type.startsWith('image/'));

export const dropTargetClass = (dragging: boolean) =>
  cn(
    'flex flex-col gap-2 rounded-lg outline-offset-4 transition-colors',
    dragging && 'bg-muted/50 outline-2 outline-dashed outline-ring',
  );

const carriesFiles = (event: DragEvent) =>
  event.dataTransfer.types.includes('Files');

export const usePhotoDrop = ({
  disabled,
  onFiles,
}: {
  disabled: boolean;
  onFiles: (files: File[]) => void;
}) => {
  const [dragging, setDragging] = useState(false);
  const depth = useRef(0);
  const receive = useEffectEvent(onFiles);

  useEffect(() => {
    if (disabled) {
      return;
    }
    const onPaste = (event: ClipboardEvent) => {
      const files = imageFiles(event.clipboardData?.files);
      if (files.length === 0) {
        return;
      }
      event.preventDefault();
      receive(files);
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [disabled]);

  const reset = () => {
    depth.current = 0;
    setDragging(false);
  };

  const dropProps = {
    onDragEnter: (event: DragEvent) => {
      if (!carriesFiles(event)) {
        return;
      }
      event.preventDefault();
      depth.current += 1;
      setDragging(true);
    },
    onDragOver: (event: DragEvent) => {
      if (!carriesFiles(event)) {
        return;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
    },
    onDragLeave: (event: DragEvent) => {
      if (!carriesFiles(event)) {
        return;
      }
      depth.current -= 1;
      if (depth.current <= 0) {
        reset();
      }
    },
    onDrop: (event: DragEvent) => {
      if (!carriesFiles(event)) {
        return;
      }
      event.preventDefault();
      reset();
      const files = imageFiles(event.dataTransfer.files);
      if (!disabled && files.length > 0) {
        onFiles(files);
      }
    },
  };

  return { dragging: dragging && !disabled, dropProps };
};
