"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import api, { apiError } from "@/lib/api";
import { usdt } from "@/lib/format";
import { useAuth } from "@/lib/auth";
import RankBadge from "@/components/RankBadge";

interface Member {
  id: number; username: string; email: string; phone?: string; kyc_status?: string;
  email_verified_at?: string | null;
  total_fund: string; total_invested: string; wallet_address?: string | null;
  is_frozen: boolean; is_staff?: boolean; is_admin?: boolean; is_ld?: boolean; can_kyc?: boolean; can_cr?: boolean; referrals_count: number;
  rank?: { id: number; name: string }; sponsor?: { id: number; username: string } | null;
  matching_rank_id?: number | null; matching_rank?: { id: number; name: string } | null;
}
interface Rank { id: number; name: string; }
interface Contract {
  id: number; principal: string; total_return: string; total_paid: string;
  daily_roi_percent: string; status: string; source: string;
  activated_at: string | null; completed_at: string | null;
}

export default function AdminMembers() {
  const me = useAuth((s) => s.user);
  const isAdmin = !!me?.is_admin;
  const [items, setItems] = useState<Member[]>([]);
  const [ranks, setRanks] = useState<Rank[]>([]);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [summary, setSummary] = useState<{ total_fund: number; member_count: number } | null>(null);
  const [contracts, setContracts] = useState<{ username: string; items: Contract[] } | null>(null);

  // Detail modal
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [wallets, setWallets] = useState<{ A: number; E: number } | null>(null);
  const [sponsorInput, setSponsorInput] = useState("");
  const [busy, setBusy] = useState(false);
  const sel = items.find((m) => m.id === selectedId) || null;

  const load = useCallback(
    () => api.get(`/admin/members${search ? `?search=${encodeURIComponent(search)}` : ""}`).then((r) => setItems(r.data.data)),
    [search]
  );
  useEffect(() => {
    load();
    api.get("/admin/members-summary").then((r) => setSummary(r.data)).catch(() => { /* ignore */ });
    if (isAdmin) api.get("/ranks").then((r) => setRanks(r.data));
  }, [load, isAdmin]);

  const refreshDetail = useCallback(async (id: number | null) => {
    if (!id) return;
    try { const { data } = await api.get(`/admin/members/${id}`); setWallets(data.wallets); } catch { /* ignore */ }
  }, []);

  async function openMember(m: Member) {
    setSelectedId(m.id); setWallets(null); setSponsorInput(m.sponsor?.username || ""); setError(""); setMsg("");
    await refreshDetail(m.id);
  }
  function close_() { setSelectedId(null); setWallets(null); }

  // Run an action, then refresh the list + the open member's detail.
  async function run(fn: () => Promise<unknown>, okMsg?: string) {
    setError(""); setMsg(""); setBusy(true);
    try { await fn(); await load(); await refreshDetail(selectedId); if (okMsg) setMsg(okMsg); }
    catch (e) { setError(apiError(e)); } finally { setBusy(false); }
  }

  const freeze = (m: Member) => run(() => api.post(`/admin/members/${m.id}/freeze`));
  const verifyEmail = (m: Member) => {
    if (!window.confirm(`Mark @${m.username}'s email as verified? They will be able to log in.`)) return;
    run(() => api.post(`/admin/members/${m.id}/verify-email`), "Email verified.");
  };
  const setRank = (m: Member, rank_id: number) => run(() => api.post(`/admin/members/${m.id}/rank`, { rank_id }));
  const setMatchingRank = (m: Member, matching_rank_id: number | null) => run(() => api.post(`/admin/members/${m.id}/matching-rank`, { matching_rank_id }));
  const toggleCanKyc = (m: Member) => run(() => api.post(`/admin/members/${m.id}/can-kyc`));
  const toggleCanCr = (m: Member) => run(() => api.post(`/admin/members/${m.id}/can-cr`));
  const toggleLd = (m: Member) => run(() => api.post(`/admin/members/${m.id}/ld`));

  function adjust(m: Member) {
    const type = window.prompt("Wallet — A (capital), E (earnings), or L (LD WALLET):", "A"); if (!type) return;
    const direction = window.prompt("credit or debit:", "credit"); if (!direction) return;
    const amount = window.prompt("Amount:"); if (!amount) return;
    run(() => api.post(`/admin/members/${m.id}/adjust-wallet`, { type: type.trim().toUpperCase(), direction, amount }), "Wallet adjusted.");
  }
  function editContact(m: Member) {
    const newEmail = window.prompt("Email:", m.email); if (newEmail === null) return;
    const newPhone = window.prompt("Phone:", m.phone || "") ?? "";
    run(() => api.post(`/admin/members/${m.id}/contact`, { email: newEmail, phone: newPhone }), "Contact updated.");
  }
  function setWallet(m: Member) {
    const addr = window.prompt("USDT withdrawal address (BEP20). Leave blank to clear:", m.wallet_address || "");
    if (addr === null) return;
    run(() => api.post(`/admin/members/${m.id}/wallet-address`, { wallet_address: addr.trim() || null }), "Wallet address saved.");
  }
  async function resetPw(m: Member) {
    const pwd = window.prompt(`New password for ${m.username} (min 6, leave blank to auto-generate):`);
    if (pwd === null) return;
    setError(""); setBusy(true);
    try {
      const { data } = await api.post(`/admin/members/${m.id}/reset-password`, pwd ? { password: pwd } : {});
      window.alert(`Password reset for ${m.username}.\nNew password: ${data.new_password}\n\nShare it with the member securely.`);
    } catch (e) { setError(apiError(e)); } finally { setBusy(false); }
  }
  function saveSponsor() {
    if (!sel) return; const v = sponsorInput.trim(); if (!v) return;
    run(() => api.post(`/admin/members/${sel.id}/sponsor`, { sponsor: v }), "Sponsor updated.");
  }
  async function openContracts(m: Member) {
    setError("");
    try { const { data } = await api.get(`/admin/members/${m.id}/contracts`); setContracts({ username: m.username, items: data }); }
    catch (e) { setError(apiError(e)); }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-2xl font-bold">Members</h1>
        <input className="input-field w-64" placeholder="Search username/email/phone…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {error && !sel && <div className="text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3">{error}</div>}

      {summary && (
        <div className="glass p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs uppercase tracking-wide text-muted">Total Fund — all members</div>
            <div className="text-[11px] text-muted mt-0.5">{summary.member_count.toLocaleString()} members</div>
          </div>
          <div className="text-2xl font-bold gold-text tabular-nums">{usdt(summary.total_fund)}</div>
        </div>
      )}

      {/* Username list — click a row for full detail */}
      <div className="glass overflow-hidden">
        {items.map((m) => (
          <button key={m.id} onClick={() => openMember(m)}
            className="flex items-center gap-3 w-full text-left px-4 py-3 border-b border-[var(--line)] hover:bg-gold-light/5">
            <span className="w-8 h-8 rounded-full shrink-0 grid place-items-center text-xs font-semibold text-[#04102a] bg-gradient-to-br from-gold-light to-gold">
              {m.username[0]?.toUpperCase()}
            </span>
            <span className="flex-1 font-semibold text-gold-light">{m.username}</span>
            {m.is_admin && <span className="text-[10px] px-1.5 py-0.5 rounded bg-gold-light/15 text-gold-light">ADMIN</span>}
            {m.is_ld && <span className="text-[10px] px-1.5 py-0.5 rounded bg-gold-light/15 text-gold-light">LD</span>}
            {m.is_frozen && <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/15 text-red-400">Frozen</span>}
            <span className="text-muted">›</span>
          </button>
        ))}
        {items.length === 0 && <div className="py-6 text-center text-muted">No members.</div>}
      </div>

      {/* Detail modal */}
      {sel && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={(e) => { if (e.target === e.currentTarget && !busy) close_(); }}>
          <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--surface)]">
            <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--line)] sticky top-0 bg-[var(--surface)]">
              <span className="w-10 h-10 rounded-full grid place-items-center font-semibold text-[#04102a] bg-gradient-to-br from-gold-light to-gold">{sel.username[0]?.toUpperCase()}</span>
              <div className="flex-1 min-w-0">
                <div className="font-bold text-gold-light truncate">{sel.username}</div>
                <div className="text-xs">{sel.is_frozen ? <span className="text-red-400">Frozen</span> : <span className="text-green-400">Active</span>}</div>
              </div>
              <button onClick={close_} aria-label="Close" className="btn-ghost p-2"><X size={16} /></button>
            </div>

            <div className="p-4 space-y-3">
              {error && <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">{error}</div>}
              {msg && <div className="text-xs text-green-400 bg-green-500/10 border border-green-500/30 rounded-lg px-3 py-2">{msg}</div>}

              {/* Wallets */}
              <div className="grid grid-cols-3 gap-2">
                <WCard k="Total Fund" v={usdt(sel.total_invested)} cls="text-gold-light" />
                <WCard k="A-Wallet" v={wallets ? usdt(wallets.A) : "…"} />
                <WCard k="E-Wallet" v={wallets ? usdt(wallets.E) : "…"} cls="text-green-400" />
              </div>

              <button onClick={() => openContracts(sel)} className="w-full btn-ghost py-2 text-sm">📜 Smart Contracts</button>

              <Row k="Rank" v={
                isAdmin ? (
                  <select className="bg-[var(--surface-2)] border border-[var(--line)] rounded px-2 py-1 text-xs" value={sel.rank?.id ?? ""} onChange={(e) => setRank(sel, Number(e.target.value))}>
                    {ranks.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </select>
                ) : (sel.rank ? <RankBadge rank={sel.rank.name} /> : "—")
              } />
              <Row k="Contact" v={sel.phone || "—"} />
              <Row k="Email" v={<span className="break-all">{sel.email}</span>} />
              <Row k="Wallet address" v={<span className="font-mono text-xs break-all">{sel.wallet_address || "— not set —"}</span>} />

              {/* Sponsor — change */}
              {isAdmin && (
                <div className="pt-1">
                  <label className="text-[11px] uppercase tracking-wide text-muted">Sponsor (change)</label>
                  <div className="flex gap-2 mt-1">
                    <input className="input-field flex-1 text-sm" value={sponsorInput} onChange={(e) => setSponsorInput(e.target.value)} placeholder="sponsor username / referral code" />
                    <button onClick={saveSponsor} disabled={busy} className="btn-gold px-3 text-sm disabled:opacity-50">Save</button>
                  </div>
                </div>
              )}

              {/* Password — reset only (passwords are hashed and cannot be shown) */}
              {isAdmin && (
                <div className="pt-1">
                  <label className="text-[11px] uppercase tracking-wide text-muted">Password</label>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="flex-1 font-mono tracking-widest text-muted bg-[var(--surface-2)] border border-[var(--line)] rounded-lg px-3 py-2">••••••••••</span>
                    <button onClick={() => resetPw(sel)} disabled={busy} className="btn-ghost px-3 py-2 text-sm">🔑 Reset</button>
                  </div>
                  <p className="text-[11px] text-muted mt-1">🔒 Passwords are encrypted and cannot be shown — use Reset to set a new one.</p>
                </div>
              )}

              {/* Admin tools */}
              {isAdmin && (
                <div className="pt-2 border-t border-[var(--line)]">
                  <p className="text-[11px] uppercase tracking-wide text-muted mb-2">Admin tools</p>
                  <div className="flex flex-wrap gap-1.5">
                    <button onClick={() => freeze(sel)} disabled={busy} className="btn-ghost px-2.5 py-1 text-xs">{sel.is_frozen ? "Unfreeze" : "Freeze"}</button>
                    <button onClick={() => adjust(sel)} disabled={busy} className="btn-ghost px-2.5 py-1 text-xs">Adjust Wallet</button>
                    <button onClick={() => editContact(sel)} disabled={busy} className="btn-ghost px-2.5 py-1 text-xs">Edit Contact</button>
                    <button onClick={() => setWallet(sel)} disabled={busy} className="btn-ghost px-2.5 py-1 text-xs">Set Address</button>
                    {!sel.email_verified_at && <button onClick={() => verifyEmail(sel)} disabled={busy} className="px-2.5 py-1 text-xs rounded bg-green-500/20 text-green-300">✓ Verify Email</button>}
                    {!sel.is_admin && <button onClick={() => toggleCanKyc(sel)} disabled={busy} className={`px-2.5 py-1 text-xs rounded ${sel.can_kyc ? "bg-blue-500/20 text-blue-300" : "btn-ghost"}`}>{sel.can_kyc ? "✓ KYC" : "KYC"}</button>}
                    {!sel.is_admin && <button onClick={() => toggleCanCr(sel)} disabled={busy} className={`px-2.5 py-1 text-xs rounded ${sel.can_cr ? "bg-purple-500/20 text-purple-300" : "btn-ghost"}`}>{sel.can_cr ? "✓ Change Req" : "Change Req"}</button>}
                    {!sel.is_admin && <button onClick={() => toggleLd(sel)} disabled={busy} className={`px-2.5 py-1 text-xs rounded ${sel.is_ld ? "bg-gold-light/20 text-gold-light" : "btn-ghost"}`}>{sel.is_ld ? "✓ LD" : "LD"}</button>}
                    <select title="Matching rank override" className={`border border-[var(--line)] rounded px-1.5 py-1 text-xs ${sel.matching_rank ? "bg-amber-500/15 text-amber-300" : "bg-[var(--surface-2)]"}`}
                      value={sel.matching_rank?.id ?? ""} onChange={(e) => setMatchingRank(sel, e.target.value ? Number(e.target.value) : null)}>
                      <option value="">Match: auto</option>
                      {ranks.map((r) => <option key={r.id} value={r.id}>Match: {r.name}</option>)}
                    </select>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Smart Contracts grid */}
      {contracts && (
        <div className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4" onClick={(e) => { if (e.target === e.currentTarget) setContracts(null); }}>
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--surface)]">
            <div className="flex items-center gap-2 px-4 py-3 border-b border-[var(--line)] sticky top-0 bg-[var(--surface)]">
              <span className="font-semibold flex-1">📜 Smart Contracts — <span className="text-gold-light">{contracts.username}</span></span>
              <button onClick={() => setContracts(null)} aria-label="Close" className="btn-ghost p-2"><X size={16} /></button>
            </div>
            <div className="p-4">
              <div className="text-xs text-muted mb-3">
                {contracts.items.filter((c) => c.status === "active").length} belum habis ·{" "}
                {contracts.items.filter((c) => c.status === "completed").length} dah habis
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {contracts.items.map((c) => {
                  const paid = Number(c.total_paid), ret = Number(c.total_return) || 1;
                  const pct = Math.min(100, Math.round((paid / ret) * 100));
                  const done = c.status === "completed";
                  return (
                    <div key={c.id} className={`rounded-xl border p-3 ${done ? "border-gold/40 bg-gold-light/5" : "border-emerald-400/30 bg-black/20"}`}>
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-muted">Contract #{c.id}</span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${done ? "bg-gold-light/15 text-gold-light" : "bg-emerald-500/15 text-emerald-300"}`}>{done ? "Dah habis" : "Belum habis"}</span>
                      </div>
                      <div className="text-xl font-bold gold-text mt-1 tabular-nums">{usdt(c.principal)}</div>
                      <div className="mt-2 h-2 rounded-full bg-black/40 overflow-hidden">
                        <div className={done ? "h-full bg-gold" : "h-full bg-emerald-400"} style={{ width: `${pct}%` }} />
                      </div>
                      <div className="flex justify-between text-[11px] text-muted mt-1 tabular-nums">
                        <span>Paid {usdt(c.total_paid)}</span><span>/ {usdt(c.total_return)} (200%)</span>
                      </div>
                      <div className="text-[11px] text-muted mt-1">
                        {Number(c.daily_roi_percent)}% daily · {c.activated_at ? String(c.activated_at).slice(0, 10) : "—"}
                        {done && c.completed_at ? ` → done ${String(c.completed_at).slice(0, 10)}` : ""}
                      </div>
                    </div>
                  );
                })}
                {contracts.items.length === 0 && <div className="sm:col-span-2 text-center text-muted py-6">No contracts.</div>}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function WCard({ k, v, cls = "" }: { k: string; v: string; cls?: string }) {
  return (
    <div className="border border-[var(--line)] rounded-xl p-2.5 text-center bg-black/20">
      <div className="text-[10px] uppercase tracking-wide text-muted">{k}</div>
      <div className={`font-semibold mt-0.5 tabular-nums ${cls}`}>{v}</div>
    </div>
  );
}
function Row({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="flex justify-between items-center gap-3 py-2 border-b border-[var(--line)] text-sm">
      <span className="text-muted text-xs">{k}</span>
      <span className="text-right">{v}</span>
    </div>
  );
}
