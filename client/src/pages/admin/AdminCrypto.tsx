import { AppShell } from "@/components/gcc/AppShell";
import { CryptoAddresses } from "@/components/gcc/CryptoAddresses";
import { PageTitle } from "@/components/gcc/ui";

/**
 * The administrator's own crypto receiving addresses.
 *
 * The administrator holds a wallet like any consumer, so this is the same
 * component the consumer Settings page renders, over the same owner-scoped
 * procedures — the admin's addresses are stored against the admin's own user
 * id, not in a separate table or a shared row.
 */
export default function AdminCrypto() {
  return (
    <AppShell variant="admin">
      <div className="space-y-6">
        <PageTitle
          eyebrow="Admin account"
          title="Crypto receiving addresses"
          description="The addresses an exchange should send USDT to for the administrator's own account — one per network. These are external wallet addresses; the app does not watch any chain and credits nothing automatically."
        />
        <CryptoAddresses variant="admin" />
      </div>
    </AppShell>
  );
}
