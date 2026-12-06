import { Candy, CupSoda, Cookie, Droplets, Home, LayoutGrid, MoreHorizontal, Package, SprayCan, UtensilsCrossed, Wheat } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface Category { id: string; label: string; icon: LucideIcon; tint: string }
export const ALL: Category = { id: 'all', label: 'Dhammaan', icon: LayoutGrid, tint: 'bg-slate-100' };
export const CATEGORIES: Category[] = [
  { id: 'cuntooyin', label: 'Cuntooyinka', icon: UtensilsCrossed, tint: 'bg-orange-50' },
  { id: 'cabitaan', label: 'Cabitaannada', icon: CupSoda, tint: 'bg-sky-50' },
  { id: 'buskud', label: 'Buskudka', icon: Cookie, tint: 'bg-amber-50' },
  { id: 'macmacaan', label: 'Macmacaanka', icon: Candy, tint: 'bg-pink-50' },
  { id: 'guri', label: 'Alaabta Guriga', icon: Home, tint: 'bg-violet-50' },
  { id: 'nadaafad', label: 'Nadaafadda', icon: SprayCan, tint: 'bg-cyan-50' },
  { id: 'saliid', label: 'Saliidda', icon: Droplets, tint: 'bg-yellow-50' },
  { id: 'sonkor', label: 'Sonkorta', icon: Package, tint: 'bg-rose-50' },
  { id: 'bariis', label: 'Bariiska', icon: Wheat, tint: 'bg-lime-50' },
  { id: 'kale', label: 'Kuwo Kale', icon: MoreHorizontal, tint: 'bg-slate-100' },
];
export const tintOf = (id: string) => CATEGORIES.find((c) => c.id === id)?.tint ?? 'bg-slate-100';
