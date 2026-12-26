'use client';

import { useShallow } from 'zustand/react/shallow';
import { isEquipmentId } from '@tactical/shared';
import type { BuyMenuItemHud } from '@/game/runtime/types';
import { uz } from '@/i18n/uz';
import { useHudStore } from '@/stores/hudStore';

const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const money = (amount: number): string => `${uz.economy.currency}${amount}`;
const itemName = (item: BuyMenuItemHud): string =>
  item.name ?? (isEquipmentId(item.id) ? uz.economy.equipment[item.id] : item.id);

/** The player's money, the last money earned ("+N", fades) and, in the buy zone, how long buying stays open. */
export function MoneyPanel() {
  const amount = useHudStore((s) => s.hud.round?.economy.money ?? null);
  const gain = useHudStore((s) => s.hud.round?.economy.lastGain ?? 0);
  const gainSeq = useHudStore((s) => s.hud.round?.economy.gainSeq ?? 0);
  const buySeconds = useHudStore((s) => s.hud.round?.economy.buySecondsLeft ?? null);
  const menuOpen = useHudStore((s) => s.hud.round?.economy.menuOpen ?? false);
  if (amount === null) return null;
  return (
    <div className="rounded-sm bg-black/35 px-4 py-2" data-testid="money-panel">
      <div className="flex items-baseline gap-3">
        <span className="text-2xl tabular-nums text-emerald-300" data-testid="money">
          {money(amount)}
        </span>
        {gainSeq > 0 && gain > 0 && (
          <span key={gainSeq} className="animate-money-gain text-sm text-emerald-200" data-testid="money-gain">
            +{gain}
          </span>
        )}
      </div>
      {buySeconds !== null && !menuOpen && (
        <div className="text-xs text-hud-dim" data-testid="buy-hint">
          {uz.economy.buyHint} · {clock(buySeconds)}
        </div>
      )}
    </div>
  );
}

/**
 * The buy menu (B, D-037, D-042): at the top one line per category, in a category one line per item for the player's
 * side, with the price and why it cannot be bought now. Number keys choose; B goes back, then closes.
 */
export function BuyMenu() {
  const categories = useHudStore(useShallow((s) => s.hud.round?.economy.categories ?? []));
  const category = useHudStore((s) => s.hud.round?.economy.category ?? null);
  const items = useHudStore(useShallow((s) => s.hud.round?.economy.items ?? []));
  const open = useHudStore((s) => s.hud.round?.economy.menuOpen ?? false);
  const buySeconds = useHudStore((s) => s.hud.round?.economy.buySecondsLeft ?? null);
  if (!open) return null;
  return (
    <div
      className="absolute left-6 top-1/2 w-80 -translate-y-1/2 rounded-sm border border-stone-700/70 bg-black/70 px-4 py-3 text-sm"
      data-testid="buy-menu"
      data-category={category ?? ''}
    >
      <div className="mb-2 flex justify-between text-xs uppercase tracking-widest text-hud-dim">
        <span>
          {uz.economy.menuTitle}
          {category && <span className="text-hud"> · {uz.economy.categories[category]}</span>}
        </span>
        {buySeconds !== null && <span className="tabular-nums">{clock(buySeconds)}</span>}
      </div>
      <ol className="space-y-1">
        {category === null
          ? categories.map((c) => (
              <li key={c.id} className="flex items-baseline gap-2 text-hud" data-testid={`buy-category-${c.key}`}>
                <span className="w-5 text-hud-dim">{c.key}</span>
                <span className="flex-1">{uz.economy.categories[c.id]}</span>
              </li>
            ))
          : items.map((item) => (
              <li
                key={item.id}
                className={`flex items-baseline gap-2 ${item.refusal ? 'text-stone-500' : 'text-hud'}`}
                data-testid={`buy-item-${item.key}`}
                data-refusal={item.refusal ?? ''}
              >
                <span className="w-5 text-hud-dim">{item.key}</span>
                <span className="flex-1">
                  {itemName(item)}
                  {item.refusal && <span className="ml-2 text-[11px] text-stone-500">· {uz.economy.refusals[item.refusal]}</span>}
                </span>
                <span className={`tabular-nums ${item.refusal === 'money' ? 'text-red-400/80' : ''}`}>{money(item.price)}</span>
              </li>
            ))}
      </ol>
      <div className="mt-2 flex justify-between text-[11px] text-stone-500">
        <span>{category === null ? uz.economy.menuCategoryHint : uz.economy.menuHint}</span>
        <span>{category === null ? uz.economy.menuClose : uz.economy.menuBack}</span>
      </div>
    </div>
  );
}
