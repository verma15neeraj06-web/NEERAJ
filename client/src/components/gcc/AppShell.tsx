import { useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import {
  ArrowDownToLine,
  ArrowLeftRight,
  Award,
  Banknote,
  BarChart3,
  BedDouble,
  Building2,
  CalendarClock,
  Car,
  Clapperboard,
  ClipboardList,
  Cloud,
  Coins,
  CreditCard,
  FileText,
  Fuel,
  Gem,
  Gift,
  Globe2,
  IdCard,
  PieChart,
  Plane,
  HandCoins,
  Inbox,
  KeyRound,
  Landmark,
  Laptop,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  Link2,
  LogOut,
  Mail,
  Menu,
  Plug,
  Printer,
  Receipt,
  Settings,
  ShieldCheck,
  Ship,
  Shirt,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Stethoscope,
  UserCog,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "@/_core/useAuth";
import { cn } from "@/lib/utils";
import { Coin } from "./Coin";
import { LanguagePicker } from "./LanguagePicker";

const CONSUMER_NAV = [
  { href: "/wallet", label: "Wallet", icon: Wallet },
  { href: "/wallet/transfer", label: "Transfer", icon: ArrowLeftRight },
  { href: "/wallet/cross-border", label: "Cross-border", icon: Globe2 },
  { href: "/wallet/payments", label: "Deposit & payout", icon: CreditCard },
  { href: "/wallet/dual-rail", label: "Dual-rail stack", icon: Layers },
  { href: "/wallet/deposit", label: "Deposit funds", icon: ArrowDownToLine },
  { href: "/wallet/withdraw", label: "Withdraw & advance", icon: HandCoins },
  { href: "/wallet/ledger", label: "Ledger", icon: Receipt },
  { href: "/wallet/flights", label: "Flights & aviation", icon: Plane },
  { href: "/wallet/fuel", label: "Petrol & gas stations", icon: Fuel },
  { href: "/wallet/hotels", label: "Hotels & motels", icon: BedDouble },
  { href: "/wallet/cabs", label: "Cabs, taxis & Ola", icon: Car },
  { href: "/wallet/groceries", label: "Grocery stores", icon: ShoppingBasket },
  { href: "/wallet/cinemas", label: "Cinema & Cinépolis", icon: Clapperboard },
  { href: "/wallet/ships", label: "Sea ships & cruises", icon: Ship },
  { href: "/wallet/google-services", label: "Google & digital services", icon: Cloud },
  { href: "/wallet/jewelry", label: "Gems & jewelry", icon: Gem },
  { href: "/wallet/apparel", label: "Clothes, hosiery & bags", icon: Shirt },
  { href: "/wallet/cosmetics", label: "Cosmetics & beauty", icon: Sparkles },
  { href: "/wallet/recharges", label: "Mobile, DTH & recharge", icon: Smartphone },
  { href: "/wallet/electronics", label: "Phones, laptops & PCs", icon: Laptop },
  { href: "/wallet/healthcare", label: "Hospitals & medical", icon: Stethoscope },
  { href: "/wallet/id-card", label: "My ID card", icon: IdCard },
  { href: "/wallet/referrals", label: "Referrals", icon: Gift },
  { href: "/wallet/settings", label: "Settings", icon: Settings },
  { href: "/wallet/export", label: "Export data", icon: FileText },
];

const ADMIN_NAV = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/approvals", label: "Approvals", icon: ShieldCheck },
  { href: "/admin/coin-bank", label: "Coin bank", icon: Landmark },
  { href: "/admin/acceptance", label: "Acceptance channels", icon: Globe2 },
  { href: "/admin/rails", label: "Payment rails", icon: Plug },
  { href: "/admin/dual-rail", label: "Dual-rail stack", icon: Layers },
  { href: "/admin/current-account", label: "Current account", icon: Wallet },
  { href: "/admin/allocation", label: "Fund allocation", icon: PieChart },
  { href: "/admin/accounts", label: "Accounts", icon: Users },
  { href: "/admin/incomplete-registrations", label: "Incomplete records", icon: ClipboardList },
  { href: "/admin/official-email", label: "Official email", icon: Mail },
  { href: "/admin/settings", label: "Scheme settings", icon: Settings },
  { href: "/admin/appointments", label: "Appointments", icon: FileText },
  { href: "/admin/resignations", label: "Resignations", icon: UserCog },
  { href: "/admin/pension-register", label: "Pension register", icon: CalendarClock },
  { href: "/admin/awards", label: "Awards", icon: Award },
  { href: "/admin/id-cards", label: "Photo ID cards", icon: IdCard },
  { href: "/admin/banknotes", label: "Banknotes", icon: Banknote },
  { href: "/admin/quality-index", label: "Quality index", icon: Globe2 },
  { href: "/admin/partners", label: "Partners", icon: Building2 },
  { href: "/admin/emergency-fund", label: "Emergency fund", icon: LifeBuoy },
  { href: "/admin/emergency-countries", label: "Emergency by country", icon: Globe2 },
  { href: "/admin/deduction", label: "Deduction account", icon: Coins },
  { href: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/admin/ledger", label: "Admin ledger", icon: Receipt },
  { href: "/admin/gateway", label: "Payment gateway", icon: CreditCard },
  { href: "/admin/deposits", label: "Deposit claims", icon: ArrowDownToLine },
  { href: "/admin/crypto", label: "Crypto addresses", icon: Wallet },
  { href: "/admin/referrals", label: "Referrals", icon: Gift },
  { href: "/admin/flights", label: "Flight bookings", icon: Plane },
  { href: "/admin/fuel", label: "Fuel & petrol stations", icon: Fuel },
  { href: "/admin/hotels", label: "Hotels & motels", icon: BedDouble },
  { href: "/admin/cabs", label: "Cabs, taxis & rides", icon: Car },
  { href: "/admin/groceries", label: "Grocery stores", icon: ShoppingBasket },
  { href: "/admin/cinemas", label: "Cinema & Cinépolis", icon: Clapperboard },
  { href: "/admin/ships", label: "Sea ships & cruises", icon: Ship },
  { href: "/admin/google-services", label: "Google & digital services", icon: Cloud },
  { href: "/admin/jewelry", label: "Gems & jewelry", icon: Gem },
  { href: "/admin/apparel", label: "Clothes, hosiery & bags", icon: Shirt },
  { href: "/admin/cosmetics", label: "Cosmetics & beauty", icon: Sparkles },
  { href: "/admin/recharges", label: "Mobile, DTH & recharge", icon: Smartphone },
  { href: "/admin/electronics", label: "Phones, laptops & PCs", icon: Laptop },
  { href: "/admin/healthcare", label: "Hospitals & medical", icon: Stethoscope },
  { href: "/admin/bridge", label: "Teamily sync bridge", icon: Link2 },
  { href: "/admin/password-resets", label: "Password resets", icon: KeyRound },
  { href: "/admin/consumer-data", label: "Shared consumer data", icon: Inbox },
  { href: "/currency", label: "Coin & note printing", icon: Printer },
];

function NavLink({
  href,
  label,
  icon: Icon,
  active,
  onClick,
}: {
  href: string;
  label: string;
  icon: typeof Wallet;
  active: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className={cn(
        "group flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors",
        active
          ? "bg-primary/15 text-foreground shadow-[inset_0_0_0_1px_rgb(18_161_80_/_0.35)]"
          : "text-muted-foreground hover:bg-secondary hover:text-foreground",
      )}
    >
      <Icon className={cn("h-4 w-4 shrink-0", active ? "text-mint" : "text-muted-foreground group-hover:text-foreground")} />
      <span className="truncate">{label}</span>
    </Link>
  );
}

export function AppShell({
  children,
  variant = "consumer",
}: {
  children: ReactNode;
  variant?: "consumer" | "admin";
}) {
  const { user, logout } = useAuth();
  const [location, navigate] = useLocation();
  const [open, setOpen] = useState(false);
  const nav = variant === "admin" ? ADMIN_NAV : CONSUMER_NAV;

  async function onLogout() {
    await logout();
    navigate("/");
  }

  const isActive = (href: string) =>
    href === "/admin" || href === "/wallet" ? location === href : location.startsWith(href);

  const sidebar = (
    <div className="flex h-full flex-col">
      <Link href="/" className="flex items-center gap-2.5 px-4 py-4" onClick={() => setOpen(false)}>
        <Coin size={30} />
        <div className="min-w-0">
          <p className="truncate text-[13px] font-bold leading-tight tracking-tight">Global Consumer Coin</p>
          <p className="text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">
            {variant === "admin" ? "Admin console" : "Consumer wallet"}
          </p>
        </div>
      </Link>

      <nav className="scroll-thin flex-1 space-y-0.5 overflow-y-auto px-2 pb-4">
        {nav.map((item) => (
          <NavLink key={item.href} {...item} active={isActive(item.href)} onClick={() => setOpen(false)} />
        ))}

        {variant === "consumer" && user?.role === "admin" && (
          <div className="mt-3 border-t border-border pt-3">
            <Link
              href="/admin"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-gold-soft hover:bg-secondary"
            >
              <ShieldCheck className="h-4 w-4" />
              Admin console
            </Link>
          </div>
        )}
        {variant === "admin" && (
          <div className="mt-3 border-t border-border pt-3">
            <Link
              href="/wallet"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-mint hover:bg-secondary"
            >
              <Wallet className="h-4 w-4" />
              My wallet
            </Link>
          </div>
        )}
      </nav>

      <div className="border-t border-border p-3">
        <div className="mb-2 flex items-center justify-between gap-2 px-1">
          <p className="truncate text-[12.5px] font-medium text-foreground">{user?.name ?? user?.email}</p>
        </div>
        <p className="mb-2 truncate px-1 text-[11px] text-muted-foreground">{user?.email}</p>
        <div className="mb-2 px-1">
          <LanguagePicker className="w-full" />
        </div>
        <button
          onClick={onLogout}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <LogOut className="h-3.5 w-3.5" />
          Log out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] border-r border-border bg-card/60 backdrop-blur lg:block">
        {sidebar}
      </aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[268px] border-r border-border bg-card">
            <button
              onClick={() => setOpen(false)}
              className="absolute right-3 top-4 rounded-md p-1.5 text-muted-foreground hover:bg-secondary"
              aria-label="Close menu"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="lg:pl-[248px]">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-border bg-background/90 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/75 lg:hidden">
          <button
            onClick={() => setOpen(true)}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Coin size={24} />
          <span className="text-[13px] font-semibold">GCC</span>
          <div className="ml-auto">
            <LanguagePicker compact />
          </div>
        </header>

        {/* Desktop header. The sidebar is fixed, so without this the page content
            scrolled under nothing and the wallet ID / language control vanished
            the moment you scrolled. It is sticky for the same reason the main
            page's is: the identity of the account you are looking at should stay
            on screen. */}
        <header className="sticky top-0 z-20 hidden items-center gap-3 border-b border-border bg-background/90 px-6 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/75 lg:flex">
          <span className="text-[12.5px] font-medium text-foreground/80">
            {variant === "admin" ? "Administrator console" : "Consumer wallet"}
          </span>
          <div className="ml-auto flex items-center gap-3">
            <LanguagePicker compact />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1180px] px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      </div>
    </div>
  );
}
