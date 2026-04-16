import { useState } from "react";
import { ethers } from "ethers";

export default function LenderPanel({ state, createLoanOffer, deactivateLoanOffer, fundLoan, declareDefault, signAgreement }) {
  const [form, setForm] = useState({
    rateBps: "", minTerm: "", maxTerm: "", minAmt: "", maxAmt: "",
  });
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));

  const handleCreate = async () => {
    setBusy(true);
    await createLoanOffer(
      parseInt(form.rateBps),
      parseInt(form.minTerm),
      parseInt(form.maxTerm),
      form.minAmt,
      form.maxAmt
    );
    setForm({ rateBps: "", minTerm: "", maxTerm: "", minAmt: "", maxAmt: "" });
    setBusy(false);
  };

  const { myOffers, agreements, account } = state;

  const myAgreements = agreements.filter(a => a.lender.toLowerCase() === account?.toLowerCase());
  const pendingFund  = myAgreements.filter(a => a.status === "PENDING");
  const funded       = myAgreements.filter(a => a.status === "FUNDED");
  const active       = myAgreements.filter(a => a.status === "ACTIVE");
  const completed    = myAgreements.filter(a => a.status === "COMPLETED");

  const totalEarnings = myAgreements
    .filter(a => a.status === "COMPLETED" || a.status === "ACTIVE")
    .reduce((s, a) => s + parseFloat(a.amountRepaid), 0)
    .toFixed(4);

  return (
    <div>
      {/* Stats */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">My Offers</div>
          <div className="stat-value accent">{myOffers.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Active Offers</div>
          <div className="stat-value green">{myOffers.filter(o => o.active).length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Loans to Fund</div>
          <div className="stat-value yellow">{pendingFund.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Active Loans</div>
          <div className="stat-value accent">{active.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Completed</div>
          <div className="stat-value green">{completed.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Received (ETH)</div>
          <div className="stat-value green">{totalEarnings}</div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "360px 1fr", gap: 24, alignItems: "start" }}>
        {/* Create Offer */}
        <div className="card">
          <div className="card-title">💰 Create Loan Offer</div>

          <div className="form-group">
            <label className="form-label">Interest Rate (basis points — 100 = 1%)</label>
            <input className="input" type="number" min="1" max="5000"
              placeholder="e.g. 500 (5%)" value={form.rateBps}
              onChange={e => set("rateBps", e.target.value)} />
          </div>

          <div className="input-row">
            <div className="form-group">
              <label className="form-label">Min Term (months)</label>
              <input className="input" type="number" min="1" max="360"
                placeholder="e.g. 12" value={form.minTerm}
                onChange={e => set("minTerm", e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Max Term (months)</label>
              <input className="input" type="number" min="1" max="360"
                placeholder="e.g. 60" value={form.maxTerm}
                onChange={e => set("maxTerm", e.target.value)} />
            </div>
          </div>

          <div className="input-row">
            <div className="form-group">
              <label className="form-label">Min Loan Amount (ETH)</label>
              <input className="input" type="number" step="0.001"
                placeholder="0.01" value={form.minAmt}
                onChange={e => set("minAmt", e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Max Loan Amount (ETH)</label>
              <input className="input" type="number" step="0.001"
                placeholder="1.0" value={form.maxAmt}
                onChange={e => set("maxAmt", e.target.value)} />
            </div>
          </div>

          <button
            className="btn btn-primary btn-full"
            disabled={busy || !form.rateBps || !form.minTerm || !form.maxTerm || !form.minAmt || !form.maxAmt}
            onClick={handleCreate}
          >
            {busy ? "Creating…" : "Create Offer"}
          </button>
        </div>

        <div>
          {/* My Offers */}
          <div className="section-title">My Loan Offers</div>
          {myOffers.length === 0 ? (
            <div className="empty"><div className="empty-icon">📋</div>No offers yet</div>
          ) : (
            <div className="item-grid" style={{ marginBottom: 28 }}>
              {myOffers.map(o => (
                <div className="item-card" key={o.id}>
                  <div className="item-card-header">
                    <div className="item-card-title">Offer #{o.id}</div>
                    <span className={`badge ${o.active ? "badge-active" : "badge-cancelled"}`}>
                      {o.active ? "Active" : "Inactive"}
                    </span>
                  </div>
                  <div className="item-row"><span>Interest Rate</span><span>{o.interestPct}% ({o.interestRateBps} bps)</span></div>
                  <div className="item-row"><span>Term Range</span><span>{o.minTermMonths}–{o.maxTermMonths} months</span></div>
                  <div className="item-row"><span>Amount Range</span><span>{o.minAmount}–{o.maxAmount} ETH</span></div>
                  {o.active && (
                    <div className="item-actions">
                      <button className="btn btn-outline" style={{ fontSize: 12 }}
                        onClick={() => deactivateLoanOffer(o.id)}>Deactivate</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Applications waiting to be funded */}
          {pendingFund.length > 0 && (
            <>
              <div className="section-title">Applications to Fund</div>
              <div className="item-grid" style={{ marginBottom: 28 }}>
                {pendingFund.map(a => (
                  <div className="item-card" key={a.id}>
                    <div className="item-card-header">
                      <div>
                        <div className="item-card-title">Agreement #{a.id}</div>
                        <div className="item-id">Vehicle #{a.vehicleId}</div>
                      </div>
                      <span className="badge badge-pending">PENDING</span>
                    </div>
                    <div className="item-row"><span>Customer</span><span>{a.customer.slice(0, 10)}…</span></div>
                    <div className="item-row"><span>Loan Amount</span><span>{a.loanAmount} ETH</span></div>
                    <div className="item-row"><span>Term</span><span>{a.termMonths} months</span></div>
                    <div className="item-row"><span>Monthly</span><span>{a.monthlyPayment} ETH</span></div>
                    <div className="alert alert-warning" style={{ fontSize: 11, marginTop: 8 }}>
                      Send exactly {a.loanAmount} ETH to fund this loan into escrow.
                    </div>
                    <div className="item-actions">
                      <button className="btn btn-success" style={{ fontSize: 12 }}
                        onClick={() => fundLoan(a.id, a.monthlyPaymentWei && ethers.parseEther(a.loanAmount))}>
                        Fund Loan ({a.loanAmount} ETH)
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* Funded — waiting for signatures */}
          {funded.length > 0 && (
            <>
              <div className="section-title">Funded — Awaiting Signatures (2-of-3)</div>
              <div className="item-grid" style={{ marginBottom: 28 }}>
                {funded.map(a => (
                  <AgreementCard key={a.id} a={a} account={account}
                    onSign={() => signAgreement(a.id)} />
                ))}
              </div>
            </>
          )}

          {/* Active loans */}
          {active.length > 0 && (
            <>
              <div className="section-title">Active Loans</div>
              <div className="item-grid">
                {active.map(a => (
                  <AgreementCard key={a.id} a={a} account={account}
                    onDefault={() => declareDefault(a.id)} />
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function AgreementCard({ a, account, onSign, onDefault }) {
  const isLender = a.lender.toLowerCase() === account?.toLowerCase();
  const hasSigned = isLender && a.lenderSigned;
  const pct = Number(a.totalRepaymentWei) > 0
    ? Math.min(100, Math.round((Number(a.amountRepaidWei) / Number(a.totalRepaymentWei)) * 100))
    : 0;

  return (
    <div className="item-card">
      <div className="item-card-header">
        <div>
          <div className="item-card-title">Agreement #{a.id}</div>
          <div className="item-id">Vehicle #{a.vehicleId}</div>
        </div>
        <span className={`badge badge-${a.status.toLowerCase()}`}>{a.status}</span>
      </div>
      <div className="item-row"><span>Customer</span><span>{a.customer.slice(0, 10)}…</span></div>
      <div className="item-row"><span>Loan Amount</span><span>{a.loanAmount} ETH</span></div>
      <div className="item-row"><span>Monthly</span><span>{a.monthlyPayment} ETH</span></div>
      <div className="item-row"><span>Total</span><span>{a.totalRepayment} ETH</span></div>
      {a.status === "ACTIVE" && (
        <>
          <div className="item-row"><span>Next Due</span><span>{a.nextPaymentDue}</span></div>
          <div className="item-row"><span>Repaid</span><span>{a.amountRepaid} ETH</span></div>
          <div className="progress"><div className="progress-bar" style={{ width: pct + "%" }} /></div>
          <div style={{ fontSize: 11, color: "var(--muted)", textAlign: "right" }}>{pct}% repaid</div>
        </>
      )}

      {/* Multisig */}
      <div className="multisig">
        <span className={`sig-dot ${a.dealerSigned ? "signed" : "unsigned"}`} />
        <span style={{ fontSize: 11, color: a.dealerSigned ? "var(--green)" : "var(--muted)" }}>Dealer</span>
        <span className={`sig-dot ${a.lenderSigned ? "signed" : "unsigned"}`} style={{ marginLeft: 8 }} />
        <span style={{ fontSize: 11, color: a.lenderSigned ? "var(--green)" : "var(--muted)" }}>Lender</span>
        <span className={`sig-dot ${a.customerSigned ? "signed" : "unsigned"}`} style={{ marginLeft: 8 }} />
        <span style={{ fontSize: 11, color: a.customerSigned ? "var(--green)" : "var(--muted)" }}>Customer</span>
        <span style={{ marginLeft: "auto", fontSize: 11, color: "var(--muted)" }}>{a.signatureCount}/3</span>
      </div>

      <div className="item-actions">
        {a.status === "FUNDED" && !hasSigned && onSign && (
          <button className="btn btn-success" style={{ fontSize: 12 }} onClick={onSign}>Sign Agreement</button>
        )}
        {a.status === "ACTIVE" && onDefault && (
          <button className="btn btn-danger" style={{ fontSize: 12 }} onClick={onDefault}>Declare Default</button>
        )}
      </div>
    </div>
  );
}
