import { useState } from "react";
import { ethers } from "ethers";

export default function CustomerPanel({ state, applyForLoan, makeRepayment, cancelLoan, signAgreement }) {
  const { vehicles, offers, myLoans, account } = state;
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [selectedOffer,   setSelectedOffer]   = useState(null);
  const [term, setTerm] = useState("");
  const [busy, setBusy] = useState(false);

  const availableVehicles = vehicles.filter(v => v.available);
  const loanAmountWei = selectedVehicle?.priceWei
    ? (BigInt(selectedVehicle.priceWei.toString()) * BigInt(8000)) / BigInt(10000)
    : BigInt(0);

  const compatibleOffers = selectedVehicle
    ? offers.filter(o => {
        return o.active
          && loanAmountWei >= BigInt(ethers.parseEther(o.minAmount).toString())
          && loanAmountWei <= BigInt(ethers.parseEther(o.maxAmount).toString());
      })
    : [];

  // Replicate exact contract math: (price * 2000) / 10000 — avoids float mismatch
  const downPaymentWei = selectedVehicle?.priceWei
    ? (BigInt(selectedVehicle.priceWei.toString()) * BigInt(2000)) / BigInt(10000)
    : BigInt(0);
  const downPayment = selectedVehicle
    ? ethers.formatEther(downPaymentWei)
    : "0";

  const handleApply = async () => {
    if (!selectedVehicle || !selectedOffer || !term) return;
    setBusy(true);
    await applyForLoan(
      selectedVehicle.id,
      selectedOffer.id,
      parseInt(term),
      downPaymentWei   // BigInt wei — exact match to contract calculation
    );
    setSelectedVehicle(null);
    setSelectedOffer(null);
    setTerm("");
    setBusy(false);
  };

  const myCustomerLoans = myLoans.filter(a => a.customer.toLowerCase() === account?.toLowerCase());
  const active    = myCustomerLoans.filter(a => a.status === "ACTIVE");
  const pending   = myCustomerLoans.filter(a => a.status === "PENDING" || a.status === "FUNDED");
  const completed = myCustomerLoans.filter(a => a.status === "COMPLETED");
  const other     = myCustomerLoans.filter(a => !["ACTIVE","PENDING","FUNDED","COMPLETED"].includes(a.status));

  return (
    <div>
      {/* Stats */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Active Loans</div>
          <div className="stat-value accent">{active.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Pending / Funded</div>
          <div className="stat-value yellow">{pending.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Completed</div>
          <div className="stat-value green">{completed.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Available Vehicles</div>
          <div className="stat-value">{availableVehicles.length}</div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "380px 1fr", gap: 24, alignItems: "start" }}>
        {/* Apply for loan */}
        <div className="card">
          <div className="card-title">🔑 Apply for a Loan</div>

          {/* Step 1: pick vehicle */}
          <div className="form-group">
            <label className="form-label">1. Select Vehicle</label>
            <select className="select"
              value={selectedVehicle?.id ?? ""}
              onChange={e => {
                const id = parseInt(e.target.value);
                setSelectedVehicle(vehicles.find(v => v.id === id) || null);
                setSelectedOffer(null);
                setTerm("");
              }}>
              <option value="">— choose vehicle —</option>
              {availableVehicles.map(v => (
                <option key={v.id} value={v.id}>
                  #{v.id} {v.description} — {v.price} ETH
                </option>
              ))}
            </select>
          </div>

          {selectedVehicle && (
            <div className="alert alert-info" style={{ fontSize: 12 }}>
              Down payment required: <strong>{downPayment} ETH</strong> (20%)
              · Loan: <strong>{ethers.formatEther(loanAmountWei)} ETH</strong>
            </div>
          )}

          {/* Step 2: pick offer */}
          <div className="form-group">
            <label className="form-label">2. Select Loan Offer</label>
            <select className="select"
              disabled={!selectedVehicle}
              value={selectedOffer?.id ?? ""}
              onChange={e => {
                const id = parseInt(e.target.value);
                setSelectedOffer(offers.find(o => o.id === id) || null);
              }}>
              <option value="">— choose offer —</option>
              {compatibleOffers.map(o => (
                <option key={o.id} value={o.id}>
                  #{o.id} {o.interestPct}% · {o.minTermMonths}–{o.maxTermMonths} mo
                </option>
              ))}
            </select>
            {selectedVehicle && compatibleOffers.length === 0 && (
              <div style={{ fontSize: 11, color: "var(--red)", marginTop: 4 }}>
                No active offers match this vehicle's loan amount.
              </div>
            )}
          </div>

          {/* Step 3: term */}
          <div className="form-group">
            <label className="form-label">3. Loan Term (months)</label>
            <input className="input" type="number"
              disabled={!selectedOffer}
              min={selectedOffer?.minTermMonths ?? 1}
              max={selectedOffer?.maxTermMonths ?? 360}
              placeholder={selectedOffer ? `${selectedOffer.minTermMonths}–${selectedOffer.maxTermMonths}` : ""}
              value={term}
              onChange={e => setTerm(e.target.value)} />
          </div>

          {/* Preview */}
          {selectedVehicle && selectedOffer && term && (
            <div style={{ background: "rgba(255,255,255,0.03)", border: "1px solid var(--border)", borderRadius: 8, padding: 12, marginBottom: 14, fontSize: 12 }}>
              <div className="item-row">
                <span>Monthly Payment (est.)</span>
                <span style={{ color: "var(--accent)", fontWeight: 600 }}>
                  {(() => {
                    const principal = parseFloat(ethers.formatEther(loanAmountWei));
                    const interest  = principal * (selectedOffer.interestRateBps / 10000) * parseInt(term) / 12;
                    return ((principal + interest) / parseInt(term)).toFixed(6);
                  })()} ETH
                </span>
              </div>
              <div className="item-row">
                <span>Total Interest</span>
                <span>
                  {(() => {
                    const principal = parseFloat(ethers.formatEther(loanAmountWei));
                    return (principal * (selectedOffer.interestRateBps / 10000) * parseInt(term) / 12).toFixed(6);
                  })()} ETH
                </span>
              </div>
            </div>
          )}

          <button
            className="btn btn-primary btn-full"
            disabled={busy || !selectedVehicle || !selectedOffer || !term}
            onClick={handleApply}
          >
            {busy ? "Submitting…" : `Apply & Pay Down Payment (${downPayment} ETH)`}
          </button>
        </div>

        {/* My loans */}
        <div>
          {/* Active loans with repayment */}
          {active.length > 0 && (
            <>
              <div className="section-title">Active Loans — Make Repayment</div>
              <div className="item-grid" style={{ marginBottom: 24 }}>
                {active.map(a => <ActiveLoanCard key={a.id} a={a}
                  onPay={() => makeRepayment(a.id, a.monthlyPaymentWei)}
                  onSign={() => signAgreement(a.id)}
                  account={account} />)}
              </div>
            </>
          )}

          {/* Pending / Funded loans — sign escrow */}
          {pending.length > 0 && (
            <>
              <div className="section-title">Pending / Awaiting Signatures</div>
              <div className="item-grid" style={{ marginBottom: 24 }}>
                {pending.map(a => <PendingLoanCard key={a.id} a={a}
                  onCancel={() => cancelLoan(a.id)}
                  onSign={() => signAgreement(a.id)}
                  account={account} />)}
              </div>
            </>
          )}

          {/* Completed */}
          {completed.length > 0 && (
            <>
              <div className="section-title">Completed Loans</div>
              <div className="item-grid" style={{ marginBottom: 24 }}>
                {completed.map(a => <LoanSummaryCard key={a.id} a={a} />)}
              </div>
            </>
          )}

          {/* Other (defaulted, cancelled) */}
          {other.length > 0 && (
            <>
              <div className="section-title">Other</div>
              <div className="item-grid">
                {other.map(a => <LoanSummaryCard key={a.id} a={a} />)}
              </div>
            </>
          )}

          {myCustomerLoans.length === 0 && (
            <div className="empty"><div className="empty-icon">🏦</div>No loan applications yet</div>
          )}
        </div>
      </div>
    </div>
  );
}

function ActiveLoanCard({ a, onPay, account }) {
  const pct = Number(a.totalRepaymentWei) > 0
    ? Math.min(100, Math.round((Number(a.amountRepaidWei) / Number(a.totalRepaymentWei)) * 100))
    : 0;
  return (
    <div className="item-card">
      <div className="item-card-header">
        <div>
          <div className="item-card-title">Loan #{a.id}</div>
          <div className="item-id">Vehicle #{a.vehicleId}</div>
        </div>
        <span className="badge badge-active">ACTIVE</span>
      </div>
      <div className="item-row"><span>Monthly Payment</span><span style={{ color: "var(--accent)", fontWeight: 600 }}>{a.monthlyPayment} ETH</span></div>
      <div className="item-row"><span>Repaid</span><span>{a.amountRepaid} / {a.totalRepayment} ETH</span></div>
      <div className="item-row"><span>Next Due</span><span>{a.nextPaymentDue}</span></div>
      <div className="progress"><div className="progress-bar" style={{ width: pct + "%" }} /></div>
      <div style={{ fontSize: 11, color: "var(--muted)", textAlign: "right", marginBottom: 8 }}>{pct}% repaid</div>
      <button className="btn btn-success btn-full" style={{ fontSize: 12 }} onClick={onPay}>
        Pay {a.monthlyPayment} ETH
      </button>
    </div>
  );
}

function PendingLoanCard({ a, onCancel, onSign, account }) {
  const customerSigned = a.customerSigned;
  return (
    <div className="item-card">
      <div className="item-card-header">
        <div>
          <div className="item-card-title">Loan #{a.id}</div>
          <div className="item-id">Vehicle #{a.vehicleId}</div>
        </div>
        <span className={`badge badge-${a.status.toLowerCase()}`}>{a.status}</span>
      </div>
      <div className="item-row"><span>Loan Amount</span><span>{a.loanAmount} ETH</span></div>
      <div className="item-row"><span>Down Payment</span><span>{a.downPayment} ETH</span></div>
      <div className="item-row"><span>Term</span><span>{a.termMonths} months</span></div>

      {a.status === "FUNDED" && (
        <>
          <div className="multisig">
            <span className={`sig-dot ${a.dealerSigned ? "signed" : "unsigned"}`} />
            <span style={{ fontSize: 11, color: a.dealerSigned ? "var(--green)" : "var(--muted)" }}>Dealer</span>
            <span className={`sig-dot ${a.lenderSigned ? "signed" : "unsigned"}`} style={{ marginLeft: 8 }} />
            <span style={{ fontSize: 11, color: a.lenderSigned ? "var(--green)" : "var(--muted)" }}>Lender</span>
            <span className={`sig-dot ${a.customerSigned ? "signed" : "unsigned"}`} style={{ marginLeft: 8 }} />
            <span style={{ fontSize: 11, color: a.customerSigned ? "var(--green)" : "var(--muted)" }}>You</span>
          </div>
          {!customerSigned && (
            <button className="btn btn-success btn-full" style={{ fontSize: 12, marginBottom: 6 }} onClick={onSign}>
              Sign Agreement (2-of-3)
            </button>
          )}
        </>
      )}

      {a.status === "PENDING" && (
        <>
          <div className="alert alert-warning" style={{ fontSize: 11, marginTop: 8 }}>
            Waiting for lender to fund the loan escrow.
          </div>
          <button className="btn btn-danger btn-full" style={{ fontSize: 12, marginTop: 4 }} onClick={onCancel}>
            Cancel & Refund Down Payment
          </button>
        </>
      )}
    </div>
  );
}

function LoanSummaryCard({ a }) {
  return (
    <div className="item-card">
      <div className="item-card-header">
        <div>
          <div className="item-card-title">Loan #{a.id}</div>
          <div className="item-id">Vehicle #{a.vehicleId}</div>
        </div>
        <span className={`badge badge-${a.status.toLowerCase()}`}>{a.status}</span>
      </div>
      <div className="item-row"><span>Loan Amount</span><span>{a.loanAmount} ETH</span></div>
      <div className="item-row"><span>Total Repaid</span><span>{a.amountRepaid} ETH</span></div>
      <div className="item-row"><span>Term</span><span>{a.termMonths} months</span></div>
    </div>
  );
}
