export default function LoanMarketplace({ state }) {
  const { vehicles, offers, agreements, totalEscrow, isOwner, account } = state;

  const statusCounts = agreements.reduce((acc, a) => {
    acc[a.status] = (acc[a.status] || 0) + 1;
    return acc;
  }, {});

  return (
    <div>
      {/* Platform Stats */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Total Vehicles</div>
          <div className="stat-value accent">{vehicles.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Available Now</div>
          <div className="stat-value green">{vehicles.filter(v => v.available).length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Active Offers</div>
          <div className="stat-value accent">{offers.filter(o => o.active).length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Agreements</div>
          <div className="stat-value">{agreements.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Active Loans</div>
          <div className="stat-value yellow">{statusCounts.ACTIVE || 0}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Escrow (ETH)</div>
          <div className="stat-value green">{totalEscrow}</div>
        </div>
      </div>

      {/* Available Vehicles */}
      <div className="section-title">Vehicle Listings</div>
      {vehicles.length === 0 ? (
        <div className="empty"><div className="empty-icon">🏪</div>No vehicles listed yet</div>
      ) : (
        <div className="item-grid" style={{ marginBottom: 32 }}>
          {vehicles.map(v => <VehicleCard key={v.id} v={v} offers={offers} />)}
        </div>
      )}

      {/* Loan Offers */}
      <div className="section-title">Loan Offers</div>
      {offers.length === 0 ? (
        <div className="empty"><div className="empty-icon">💳</div>No loan offers yet</div>
      ) : (
        <div className="item-grid" style={{ marginBottom: 32 }}>
          {offers.map(o => <OfferCard key={o.id} o={o} />)}
        </div>
      )}

      {/* All Agreements */}
      <div className="section-title">All Agreements</div>
      {agreements.length === 0 ? (
        <div className="empty"><div className="empty-icon">📄</div>No agreements yet</div>
      ) : (
        <div className="item-grid">
          {agreements.map(a => <AgreementCard key={a.id} a={a} account={account} />)}
        </div>
      )}
    </div>
  );
}

function VehicleCard({ v, offers }) {
  const compatibleOffers = offers.filter(o => {
    const loanAmt = parseFloat(v.price) * 0.8;
    return o.active && loanAmt >= parseFloat(o.minAmount) && loanAmt <= parseFloat(o.maxAmount);
  });

  return (
    <div className="item-card">
      <div className="item-card-header">
        <div>
          <div className="item-card-title">{v.description}</div>
          <div className="item-id">Vehicle #{v.id} · {v.listedAt}</div>
        </div>
        <span className={`badge ${v.available ? "badge-active" : "badge-cancelled"}`}>
          {v.available ? "Available" : "Reserved"}
        </span>
      </div>
      <div className="item-row"><span>Price</span><span>{v.price} ETH</span></div>
      <div className="item-row"><span>Down Payment (20%)</span><span>{(parseFloat(v.price) * 0.2).toFixed(4)} ETH</span></div>
      <div className="item-row"><span>Loan Required (80%)</span><span>{(parseFloat(v.price) * 0.8).toFixed(4)} ETH</span></div>
      <div className="item-row"><span>Compatible Offers</span><span style={{ color: compatibleOffers.length > 0 ? "var(--green)" : "var(--red)" }}>{compatibleOffers.length}</span></div>
      <div className="item-row"><span>Dealer</span><span style={{ fontSize: 11 }}>{v.dealer.slice(0, 12)}…</span></div>
    </div>
  );
}

function OfferCard({ o }) {
  return (
    <div className="item-card">
      <div className="item-card-header">
        <div className="item-card-title">Offer #{o.id}</div>
        <span className={`badge ${o.active ? "badge-active" : "badge-cancelled"}`}>
          {o.active ? "Active" : "Inactive"}
        </span>
      </div>
      <div className="item-row"><span>Interest Rate</span><span>{o.interestPct}% / year</span></div>
      <div className="item-row"><span>Term</span><span>{o.minTermMonths}–{o.maxTermMonths} months</span></div>
      <div className="item-row"><span>Loan Size</span><span>{o.minAmount}–{o.maxAmount} ETH</span></div>
      <div className="item-row"><span>Lender</span><span style={{ fontSize: 11 }}>{o.lender.slice(0, 12)}…</span></div>
    </div>
  );
}

function AgreementCard({ a, account }) {
  const isParty = [a.customer, a.dealer, a.lender].some(
    addr => addr.toLowerCase() === account?.toLowerCase()
  );
  const pct = Number(a.totalRepaymentWei) > 0
    ? Math.min(100, Math.round((Number(a.amountRepaidWei) / Number(a.totalRepaymentWei)) * 100))
    : 0;

  return (
    <div className="item-card" style={{ borderColor: isParty ? "rgba(99,102,241,0.4)" : undefined }}>
      <div className="item-card-header">
        <div>
          <div className="item-card-title">
            Agreement #{a.id} {isParty && <span style={{ fontSize: 11, color: "var(--accent)" }}>★ Your</span>}
          </div>
          <div className="item-id">Vehicle #{a.vehicleId} · Offer #{a.offerId}</div>
        </div>
        <span className={`badge badge-${a.status.toLowerCase()}`}>{a.status}</span>
      </div>
      <div className="item-row"><span>Loan</span><span>{a.loanAmount} ETH</span></div>
      <div className="item-row"><span>Term</span><span>{a.termMonths} mo @ {(a.interestRateBps / 100).toFixed(1)}%</span></div>
      <div className="item-row"><span>Monthly</span><span>{a.monthlyPayment} ETH</span></div>
      {(a.status === "ACTIVE" || a.status === "COMPLETED") && (
        <>
          <div className="item-row"><span>Repaid</span><span>{a.amountRepaid} / {a.totalRepayment} ETH</span></div>
          <div className="progress"><div className="progress-bar" style={{ width: pct + "%" }} /></div>
        </>
      )}
      {/* Multisig status */}
      <div className="multisig">
        <span className={`sig-dot ${a.dealerSigned ? "signed" : "unsigned"}`} />
        <span style={{ fontSize: 11, color: a.dealerSigned ? "var(--green)" : "var(--muted)" }}>Dealer</span>
        <span className={`sig-dot ${a.lenderSigned ? "signed" : "unsigned"}`} style={{ marginLeft: 8 }} />
        <span style={{ fontSize: 11, color: a.lenderSigned ? "var(--green)" : "var(--muted)" }}>Lender</span>
        <span className={`sig-dot ${a.customerSigned ? "signed" : "unsigned"}`} style={{ marginLeft: 8 }} />
        <span style={{ fontSize: 11, color: a.customerSigned ? "var(--green)" : "var(--muted)" }}>Customer</span>
        <span style={{ marginLeft: "auto", fontSize: 11, color: "var(--muted)" }}>{a.signatureCount}/3</span>
      </div>
    </div>
  );
}
