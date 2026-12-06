import { SearchX, WifiOff } from 'lucide-react';
import { usePOS } from '@/state/pos';
import type { Product } from '@/lib/types';
import { ProductCard } from './ProductCard';
import { Skeleton } from '@/components/ui/skeleton';

export function ProductGrid({ items }: { items: Product[] }) {
  const { loading, catalogMissing } = usePOS();
  if (loading) {
    return <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">{Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="h-72" />)}</div>;
  }
  if (catalogMissing) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-card px-6 py-16 text-center">
        <WifiOff className="mb-3 h-10 w-10 text-muted" /><p className="font-semibold">Liiska badeecooyinka lama haysto</p>
        <p className="mt-1 max-w-sm text-sm text-muted">Marka koowaad, ku xidh server-ka dukaanka si liiska badeecooyinka loo soo dejiyo.</p>
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-card px-6 py-16 text-center">
        <SearchX className="mb-3 h-10 w-10 text-muted" /><p className="font-semibold">Badeeco lama helin</p>
        <p className="mt-1 text-sm text-muted">Isku day magac, barcode ama qayb kale.</p>
      </div>
    );
  }
  return <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">{items.map((p) => <ProductCard key={p.id} p={p} />)}</div>;
}
