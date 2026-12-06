import { useEffect, useMemo, useRef, useState } from 'react';
import { ShoppingCart, Zap } from 'lucide-react';
import { usePOS } from '@/state/pos';
import { useToast } from '@/components/ui/toast';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Login } from '@/components/Login';
import { TopBar } from '@/components/TopBar';
import { SearchBar, matches } from '@/components/SearchBar';
import { CategoryBar } from '@/components/CategoryBar';
import { ProductGrid } from '@/components/ProductGrid';
import { Cart } from '@/components/Cart';
import { PaymentDialog } from '@/components/PaymentDialog';
import { ReceiptDialog, type Slip } from '@/components/ReceiptDialog';
import { receiptLines } from '@/lib/receipt';
import { usePrint } from '@/lib/usePrint';
import { RegisterDialog } from '@/components/RegisterDialog';
import { MySalesDialog } from '@/components/MySalesDialog';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { SupervisorApp } from '@/supervisor/SupervisorApp';
import type { Sale } from '@/lib/types';
import { fmt } from '@/lib/utils';

export default function App() {
  const { auth, products, lines, totals, clearCart, addToCart, searchRef, canSell, logout, pending, session, settings } = usePOS();
  const print = usePrint();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('all');
  const [payOpen, setPayOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [regOpen, setRegOpen] = useState(false);
  const [salesOpen, setSalesOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [slip, setSlip] = useState<Slip | null>(null);
  const saleSlip = (sale: Sale, copy: boolean, printed = false): Slip => ({
    lines: receiptLines(sale, settings, copy), title: copy ? 'Rasiidka (nuqul)' : 'Iibka waa guuleystay', subtitle: `Rasiid ${sale.receiptNo}`,
    pdfName: `rasiid-${sale.receiptNo}.pdf`, ref: sale.receiptNo, closeLabel: copy ? 'Xidh' : 'Iib cusub',
    drawer: !copy && !printed && sale.method === 'cash' && !!settings.printer?.openDrawer,
  });
  const onPaid = (sale: Sale) => {
    setPayOpen(false);
    const pr = settings.printer;
    const auto = !!pr && pr.mode !== 'off' && pr.autoPrint;
    const sl = saleSlip(sale, false, auto);
    setSlip(sl);
    if (auto) void print(sl.lines, { drawer: sale.method === 'cash' && !!pr?.openDrawer, ref: sale.receiptNo }); // daabac + fur sanduuqa toos ah
  };

  const items = useMemo(() => products.filter((p) => (cat === 'all' || p.category === cat) && matches(query, p)), [products, cat, query]);
  const quick = useMemo(() => products.filter((p) => p.quick && p.stock > 0).slice(0, 8), [products]);

  const openPay = () => {
    if (lines.length === 0) return;
    if (!canSell) { toast('Sanduuqa ma furna ama xidhid ayaa la codsaday.', 'warning'); return; }
    setCartOpen(false); setPayOpen(true);
  };
  const askClear = () => { if (lines.length) setClearOpen(true); };

  // Furayaasha kiiboodhka. F4 wuxuu kaliya furaa daaqadda; marnaba ma dhammeeyo lacag-bixinta.
  const h = useRef({ openPay, askClear });
  h.current = { openPay, askClear };
  const anyDialog = payOpen || clearOpen || regOpen || salesOpen || logoutOpen || !!slip;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2') { e.preventDefault(); searchRef.current?.focus(); searchRef.current?.select(); }
      else if (e.key === 'F4') { e.preventDefault(); if (!anyDialog) h.current.openPay(); }
      else if (e.key === 'F8') { e.preventDefault(); if (!anyDialog) h.current.askClear(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [anyDialog, searchRef]);

  if (!auth) return <Login />;
  if (auth.user.role === 'supervisor') return <SupervisorApp />;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-surface text-ink">
      <TopBar onRegister={() => setRegOpen(true)} onSales={() => setSalesOpen(true)} onLogout={() => (pending > 0 || lines.length > 0 ? setLogoutOpen(true) : logout())} />

      <main className="grid min-h-0 flex-1 grid-cols-1 gap-4 p-3 lg:grid-cols-[minmax(0,5fr)_minmax(340px,3fr)] lg:p-4">
        <section className="flex min-h-0 min-w-0 flex-col gap-3">
          <SearchBar query={query} setQuery={setQuery} />
          <CategoryBar value={cat} onChange={setCat} />
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-24 pr-0.5 lg:pb-2">
            {!query && cat === 'all' && quick.length > 0 && (
              <div className="mb-4">
                <p className="mb-2 flex items-center gap-1.5 text-sm font-bold"><Zap className="h-4 w-4 text-warning" />Degdeg ah</p>
                <div className="flex flex-wrap gap-2">
                  {quick.map((p) => (
                    <button key={p.id} onClick={() => addToCart(p)} className="flex h-11 items-center gap-2 rounded-xl border border-line bg-card px-3 text-sm font-semibold shadow-soft transition hover:border-primary hover:bg-primary-50 active:scale-95">
                      <span className="text-lg">{p.emoji}</span>{p.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <ProductGrid items={items} />
          </div>
        </section>

        <aside className="hidden min-h-0 lg:block"><Cart onPay={openPay} onClear={askClear} /></aside>
      </main>

      {/* Mobile / tablet: gaariga hoos ayuu ka furmaa */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-card/95 p-3 backdrop-blur lg:hidden" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <Button size="lg" className="h-14 w-full justify-between px-5" onClick={() => setCartOpen(true)}>
          <span className="flex items-center gap-2"><ShoppingCart className="h-5 w-5" />Eeg Gaariga ({lines.length})</span>
          <span className="text-lg font-extrabold tabular-nums">{fmt(totals.total)}</span>
        </Button>
      </div>

      <Dialog open={cartOpen} onOpenChange={setCartOpen}>
        <DialogContent title={`Gaariga Iibka (${lines.length})`} size="lg" fullOnMobile className="sm:h-[92dvh]">
          <div className="min-h-0 flex-1"><Cart embedded onPay={openPay} onClear={askClear} /></div>
        </DialogContent>
      </Dialog>

      <PaymentDialog open={payOpen} onClose={() => setPayOpen(false)} onDone={onPaid} />
      <ReceiptDialog slip={slip} onClose={() => { setSlip(null); setTimeout(() => searchRef.current?.focus(), 50); }} />
      <RegisterDialog open={regOpen} onClose={() => setRegOpen(false)} />
      <MySalesDialog open={salesOpen} onClose={() => setSalesOpen(false)} onReceipt={(s) => setSlip(saleSlip(s, true))} />
      <ConfirmDialog open={clearOpen} title="Nadiifi gaariga?" message="Dhammaan badeecooyinka gaariga waa laga saari doonaa. Tallaabadan dib looma celin karo." confirmLabel="Haa, nadiifi" danger
        onCancel={() => setClearOpen(false)} onConfirm={() => { clearCart(); setClearOpen(false); }} />
      <ConfirmDialog open={logoutOpen} title="Ka bax nidaamka?"
        message={pending > 0 ? `${pending} iib weli lama synchronize-gareyn. Waa la kaydiyay waxaana loo diri doonaa marka xidhiidhku soo laabto.` : 'Gaarigaaga hadda jira waa la kaydin doonaa.'}
        confirmLabel="Ka bax" onCancel={() => setLogoutOpen(false)} onConfirm={() => { setLogoutOpen(false); logout(); }} />
      {session?.status === 'closing_requested' && <div className="sr-only" role="status">Xidhidda shiftiga waa la codsaday.</div>}
    </div>
  );
}
