// ── AGENT-OWNED: a consumer's own live data, in one portable document ────────
//
// "Give all the live data of an individual consumer in a form that can be
// copied and pasted into another site."
//
// This assembles everything the signed-in consumer can see about their own
// account into one plain JSON object: profile, wallet, scheme settings that
// affect them, totals, ledger, transfers, cross-border payments, deposit
// claims, payout destinations, gateway orders, referrals, ID card, awards,
// appointments, resignations, support/complaints and crypto addresses.
//
// Owner-scoped: every query filters by the caller's own userId, which comes
// from the session and never from an input. Nothing here reads another
// account's rows, and nothing here is admin data.
import { desc, eq } from "drizzle-orm";
import { db } from "./_core/db";
import { outboundFetch } from "./_core/fetch";
import * as s from "../drizzle/schema";
import * as q from "./db";
import * as dc from "./deposit-claims";
import * as g from "./gateway";
import * as xb from "./services/crossborder";

export async function exportConsumerData(userId: string) {
  const overview = await q.getOverview(userId);
  const [
    ledger,
    transfers,
    crossBorder,
    depositClaims,
    destinations,
    orders,
    referrals,
    idCard,
    awards,
    appointments,
    resignations,
    complaints,
    cryptoAddresses,
    emergency,
  ] = await Promise.all([
    q.listLedger(userId, 1000),
    q.listTransfers(userId),
    xb.list(userId),
    dc.listDepositClaims(userId),
    g.listPayoutAccounts(userId),
    g.listOrders(userId),
    q.myReferrals(userId).catch(() => null),
    q.getMyIdCard(userId),
    db
      .select()
      .from(s.awards)
      .where(eq(s.awards.userId, userId))
      .orderBy(desc(s.awards.awardedAt))
      .limit(200),
    db
      .select()
      .from(s.appointments)
      .where(eq(s.appointments.userId, userId))
      .orderBy(desc(s.appointments.createdAt))
      .limit(200),
    db
      .select()
      .from(s.resignations)
      .where(eq(s.resignations.userId, userId))
      .orderBy(desc(s.resignations.createdAt))
      .limit(200),
    q.listComplaints(userId),
    q.listCryptoAddresses(userId),
    q.myEmergencyFund(userId),
  ]);

  const st = overview.settings;
  const w = overview.wallet;
  const p = overview.profile;

  return {
    format: "gcc-wallet-consumer-export",
    version: 1,
    generatedAt: new Date().toISOString(),
    note: "GCC is an in-app settlement unit, not legal tender. 1 GCC is pegged at the USD value in scheme.coinUsd.",
    account: {
      userId,
      email: p?.email ?? null,
      role: "consumer",
    },
    profile: p
      ? {
          fullName: p.fullName,
          gender: p.gender,
          age: p.age,
          occupation: p.occupation,
          email: p.email,
          mobile: p.mobile,
          address: p.address,
          city: p.city,
          state: p.state,
          countryCode: p.countryCode,
          pinCode: p.pinCode,
          nomineeName: p.nomineeName,
          nomineeRelation: p.nomineeRelation,
          nomineeContact: p.nomineeContact,
          language: p.language,
          bloodGroup: p.bloodGroup,
          createdAt: p.createdAt,
        }
      : null,
    wallet: w
      ? {
          walletId: w.walletId,
          balance: w.balance,
          reserved: w.reserved,
          pensionBalance: w.pensionBalance,
          advanceOutstanding: w.advanceOutstanding,
          advanceMonths: w.advanceMonths,
          status: w.status,
          activatedAt: w.activatedAt,
          plantationDailyOverride: w.plantationDailyOverride,
          createdAt: w.createdAt,
        }
      : null,
    scheme: {
      coinUsd: st.coinUsd,
      hourlyRate: st.hourlyRate,
      dailyPlantation: st.dailyPlantation,
      salaryFrequency: st.salaryFrequency,
      advanceMaxMonths: st.advanceMaxMonths,
      benefitsActive: overview.benefitsActive,
      plantation: overview.plantation,
    },
    totals: overview.totals,
    appointment: overview.appointment,
    pendingResignation: overview.pendingResignation,
    registrationMissing: overview.registrationMissing,
    emergencyFund: emergency,
    ledger,
    transfers,
    crossBorder,
    depositClaims,
    payoutDestinations: destinations,
    gatewayOrders: orders,
    referrals: referrals
      ? {
          code: referrals.code,
          link: referrals.link,
          total: referrals.total,
          paidCount: referrals.paidCount,
          pendingCount: referrals.pendingCount,
          earned: referrals.earned,
          pending: referrals.pending,
          rows: referrals.rows,
        }
      : null,
    idCard,
    awards,
    appointments,
    resignations,
    supportAndComplaints: complaints,
    cryptoAddresses,
  };
}

/**
 * The destination the consumer asked to share their export with. Fixed here
 * rather than taken from the request, so the server can only ever send a
 * consumer's own data to this one site.
 */
export const SHARE_DESTINATION = "https://global-consumer-coin-40314377976.asia-south1.run.app";

/**
 * Sends the signed-in consumer's own export to SHARE_DESTINATION.
 *
 * The destination is a fixed constant, the payload is the caller's own export
 * (owner-scoped), and the response reports what the destination actually
 * answered — it never claims a share that did not happen.
 */
export async function shareConsumerData(userId: string) {
  const payload = await exportConsumerData(userId);
  // The receiving site exposes the import as the tRPC mutations
  // `consumerData.receive` (one request) and `consumerData.receiveChunk` /
  // `receiveComplete` (a document too large for the 128 KB request cap). Both
  // speak the app's own superjson wire envelope: `{ json, meta }`.
  const { default: superjson } = await import("superjson");
  const post = async (path: string, input: unknown) => {
    const url = `${SHARE_DESTINATION}/trpc/${path}`;
    const res = await outboundFetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(superjson.serialize(input)),
      timeoutMs: 15_000,
    });
    const text = await res.text().catch(() => "");
    return { url, res, text };
  };

  const documentText = JSON.stringify(payload);
  // Leave headroom for the superjson envelope and JSON escaping.
  const CHUNK = 50_000;
  try {
    if (documentText.length <= CHUNK) {
      const { url, res, text } = await post("consumerData.receive", { document: payload });
      return {
        shared: res.ok,
        destination: SHARE_DESTINATION,
        endpoint: url,
        status: res.status,
        response: text.slice(0, 500),
      };
    }

    const uploadId = crypto.randomUUID();
    const chunks: string[] = [];
    for (let i = 0; i < documentText.length; i += CHUNK) {
      chunks.push(documentText.slice(i, i + CHUNK));
    }
    if (chunks.length > 64) {
      return {
        shared: false,
        destination: SHARE_DESTINATION,
        endpoint: `${SHARE_DESTINATION}/trpc/consumerData.receiveChunk`,
        status: 0,
        response: `The export is ${documentText.length} characters, which needs ${chunks.length} chunks; the limit is 64.`,
      };
    }
    for (let idx = 0; idx < chunks.length; idx++) {
      const { res, text } = await post("consumerData.receiveChunk", {
        uploadId,
        idx,
        data: chunks[idx],
      });
      if (!res.ok) {
        return {
          shared: false,
          destination: SHARE_DESTINATION,
          endpoint: `${SHARE_DESTINATION}/trpc/consumerData.receiveChunk`,
          status: res.status,
          response: `Chunk ${idx} of ${chunks.length} was refused: ${text.slice(0, 400)}`,
        };
      }
    }
    const { url, res, text } = await post("consumerData.receiveComplete", { uploadId });
    return {
      shared: res.ok,
      destination: SHARE_DESTINATION,
      endpoint: url,
      status: res.status,
      response: text.slice(0, 500),
    };
  } catch (e) {
    return {
      shared: false,
      destination: SHARE_DESTINATION,
      endpoint: `${SHARE_DESTINATION}/trpc/consumerData.receive`,
      status: 0,
      response: e instanceof Error ? e.message : String(e),
    };
  }
}
