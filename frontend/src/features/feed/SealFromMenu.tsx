import { notifyManager } from '@tanstack/react-query';
import type { RefObject } from 'react';
import { useSeal } from '../../api/lootDrops';
import { useMe } from '../../api/users';
import {
  addDays,
  chipDay,
  latestSealDay,
  todayIn,
  unlockInstant,
  type IsoDate,
} from '../../lib/time';
import { useUiStore } from '../../stores/ui';
import SealPanel from '../lootdrop/SealPanel';
import { sealProblem } from '../lootdrop/sealProblem';

/**
 * *Seal as Loot Drop* from a feed entry's more-actions menu (task 4.21, F-06): the seal panel with the quick dates, the
 * question that repeats the date in words, then `POST /entries/{id}/seal`. The entry is saved already, with all its
 * media, so sealing is the last step, as D-10 asks. A module of its own, loaded on the first Seal, so the panel and
 * its date picker stay out of the feed's first JavaScript (design.md §6).
 *
 * The panel stays open, saying it is busy, until every list has read the entry again (useSeal's afterSeal) and the
 * feed has drawn the sealed card in its place: nothing of the entry may show whole once the panel has gone (D-10, as
 * capture's seal does since task 4.20). Then it leaves, focus goes to the sealed card (`returnFocus`), and the shell's
 * live region says when it opens.
 */
export default function SealFromMenu({
  entryId,
  open,
  onOpenChange,
  returnFocus,
}: {
  entryId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The entry's own article in the feed, which shows the sealed card once it is sealed. */
  returnFocus: RefObject<HTMLElement | null>;
}) {
  const me = useMe();
  const seal = useSeal(entryId);
  if (!me.data) return null;
  const { timezone: zone, birthday } = me.data;

  const confirm = (day: IsoDate) =>
    seal.mutate(unlockInstant(day, zone), {
      onSuccess: () => {
        // The cache tells the screens in its next batch (TanStack's notifyManager); after it, the card is drawn.
        notifyManager.schedule(() => {
          onOpenChange(false);
          useUiStore.getState().announce(`Sealed as a Loot Drop. Opens ${chipDay(day, zone)}.`);
        });
      },
    });

  return (
    <SealPanel
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) seal.reset();
      }}
      title="Seal as Loot Drop"
      returnFocus={returnFocus}
      zone={zone}
      birthday={birthday}
      earliest={addDays(todayIn(zone), 1)}
      latest={latestSealDay(zone)}
      busy={seal.isPending}
      error={seal.isError ? sealProblem(seal.error) : null}
      primary
      onSeal={confirm}
    />
  );
}
