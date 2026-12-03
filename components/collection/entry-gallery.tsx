'use client';

import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { thumbEdge } from '@/components/collection/entry-photos';
import { photoPath } from '@/components/collection/photo-urls';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { CollectionPhotoCover } from '@/lib/db/collection-photos';
import type { CollectionEntry } from '@/lib/domain/collection/entry';
import { useTRPC } from '@/lib/trpc/client';
import { cn } from '@/lib/utils';

export type GalleryViewing = {
  entry: CollectionEntry;
  cover: CollectionPhotoCover;
} | null;

type Direction = 'forward' | 'back' | 'none';

const enterFrom: Record<Direction, string> = {
  forward: 'animate-in fade-in slide-in-from-right-8 duration-300',
  back: 'animate-in fade-in slide-in-from-left-8 duration-300',
  none: '',
};

const arrowSteps: Partial<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
};

function revealThumb(node: HTMLButtonElement | null) {
  node?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function Gallery({ entry, cover }: NonNullable<GalleryViewing>) {
  const t = useTranslations('collection');
  const trpc = useTRPC();
  const list = useQuery(
    trpc.collection.photos.list.queryOptions({ entryId: entry.id }),
  );
  const photos: readonly CollectionPhotoCover[] = list.data?.length
    ? list.data
    : [cover];
  const [wanted, setWanted] = useState(0);
  const [direction, setDirection] = useState<Direction>('none');
  const index = Math.min(wanted, photos.length - 1);
  const photo = photos[index] ?? cover;
  const place = { position: index + 1, count: photos.length };
  const last = photos.length - 1;

  const show = (next: number) => {
    if (next < 0 || next > last || next === index) {
      return;
    }
    setDirection(next > index ? 'forward' : 'back');
    setWanted(next);
  };
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const step = arrowSteps[event.key];
      const next = index + (step ?? 0);
      if (step === undefined || next < 0 || next > last) {
        return;
      }
      event.preventDefault();
      setDirection(step > 0 ? 'forward' : 'back');
      setWanted(next);
    };
    // Base UI's dialog popup stops arrow keys from bubbling past it, so only
    // the capture phase sees them.
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [index, last]);

  return (
    <>
      <DialogHeader>
        <DialogTitle>{entry.name}</DialogTitle>
        <DialogDescription>{t('photoTitle', place)}</DialogDescription>
      </DialogHeader>
      <div className="relative overflow-hidden rounded-lg bg-muted">
        <Image
          key={photo.id}
          unoptimized
          src={photoPath(photo.id, 'display')}
          width={photo.width}
          height={photo.height}
          alt={t('photoAlt', { name: entry.name, ...place })}
          className={cn(
            'h-[60dvh] max-h-[70dvh] w-full object-contain',
            enterFrom[direction],
          )}
        />
        {photos.length > 1 && (
          <>
            <Button
              variant="secondary"
              size="icon-touch"
              className="absolute top-1/2 left-2 -translate-y-1/2 rounded-full opacity-80 shadow-md hover:opacity-100 disabled:opacity-0"
              aria-label={t('previousPhoto')}
              disabled={index === 0}
              onClick={() => show(index - 1)}
            >
              <IconChevronLeft />
            </Button>
            <Button
              variant="secondary"
              size="icon-touch"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full opacity-80 shadow-md hover:opacity-100 disabled:opacity-0"
              aria-label={t('nextPhoto')}
              disabled={index === last}
              onClick={() => show(index + 1)}
            >
              <IconChevronRight />
            </Button>
          </>
        )}
      </div>
      {photos.length > 1 && (
        <ul className="mx-auto flex w-fit max-w-full gap-2 overflow-x-auto p-1">
          {photos.map((thumb, position) => {
            const selected = position === index;
            const thumbPlace = { position: position + 1, count: photos.length };
            return (
              <li key={thumb.id} className="shrink-0">
                <button
                  ref={selected ? revealThumb : undefined}
                  type="button"
                  aria-label={t('viewPhoto', thumbPlace)}
                  aria-current={selected}
                  onClick={() => show(position)}
                  className={cn(
                    'block size-16 overflow-hidden rounded-md bg-muted ring-offset-2 ring-offset-background transition-[opacity,box-shadow] duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:size-20',
                    selected
                      ? 'opacity-100 ring-2 ring-primary'
                      : 'opacity-60 hover:opacity-100',
                  )}
                >
                  <Image
                    unoptimized
                    src={photoPath(thumb.id, 'thumb')}
                    alt=""
                    width={thumbEdge}
                    height={thumbEdge}
                    className="size-full object-cover"
                  />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

export function EntryGallery({
  viewing,
  onClose,
}: {
  viewing: GalleryViewing;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={viewing !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-3xl">
        {viewing && <Gallery key={viewing.entry.id} {...viewing} />}
      </DialogContent>
    </Dialog>
  );
}
