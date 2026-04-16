import { useState } from "react";

export default function DealerPanel({ state, listVehicle, delistVehicle }) {
  const [form, setForm] = useState({ description: "", imageHash: "", price: "" });
  const [busy, setBusy] = useState(false);

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));

  const handleList = async () => {
    if (!form.description || !form.price) return;
    setBusy(true);
    await listVehicle(form.description, form.imageHash, form.price);
    setForm({ description: "", imageHash: "", price: "" });
    setBusy(false);
  };

  const { myVehicles, vehicles } = state;

  return (
    <div>
      {/* Stats */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">My Vehicles</div>
          <div className="stat-value accent">{myVehicles.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Available</div>
          <div className="stat-value green">{myVehicles.filter(v => v.available).length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Sold / Reserved</div>
          <div className="stat-value yellow">{myVehicles.filter(v => !v.available).length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Listings</div>
          <div className="stat-value">{vehicles.length}</div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "350px 1fr", gap: 24, alignItems: "start" }}>
        {/* List Vehicle Form */}
        <div className="card">
          <div className="card-title">🚗 List a Vehicle</div>

          <div className="form-group">
            <label className="form-label">Description</label>
            <input
              className="input"
              placeholder="e.g. 2023 Toyota Camry XSE V6"
              value={form.description}
              onChange={e => set("description", e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Image Hash (IPFS CID, optional)</label>
            <input
              className="input"
              placeholder="Qm... or leave blank"
              value={form.imageHash}
              onChange={e => set("imageHash", e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Vehicle Price (ETH)</label>
            <input
              className="input"
              type="number"
              step="0.001"
              min="0"
              placeholder="e.g. 0.5"
              value={form.price}
              onChange={e => set("price", e.target.value)}
            />
          </div>

          <div className="alert alert-info" style={{ fontSize: 12, marginTop: 4 }}>
            Customer pays 20% down payment. Lender funds the remaining 80%.
          </div>

          <button
            className="btn btn-primary btn-full"
            style={{ marginTop: 8 }}
            disabled={busy || !form.description || !form.price}
            onClick={handleList}
          >
            {busy ? "Listing…" : "List Vehicle"}
          </button>
        </div>

        {/* My vehicle listings */}
        <div>
          <div className="section-title">My Listings</div>
          {myVehicles.length === 0 ? (
            <div className="empty"><div className="empty-icon">🚙</div>No vehicles listed yet</div>
          ) : (
            <div className="item-grid">
              {myVehicles.map(v => (
                <div className="item-card" key={v.id}>
                  <div className="item-card-header">
                    <div>
                      <div className="item-card-title">{v.description}</div>
                      <div className="item-id">Vehicle #{v.id} · Listed {v.listedAt}</div>
                    </div>
                    <span className={`badge ${v.available ? "badge-active" : "badge-cancelled"}`}>
                      {v.available ? "Available" : "Reserved"}
                    </span>
                  </div>
                  <div className="item-row"><span>Price</span><span>{v.price} ETH</span></div>
                  <div className="item-row"><span>Down Payment (20%)</span><span>{(parseFloat(v.price) * 0.2).toFixed(4)} ETH</span></div>
                  <div className="item-row"><span>Loan Amount (80%)</span><span>{(parseFloat(v.price) * 0.8).toFixed(4)} ETH</span></div>
                  {v.imageHash && (
                    <div className="item-row"><span>IPFS</span><span style={{ fontSize: 11, color: "var(--muted)" }}>{v.imageHash.slice(0, 20)}…</span></div>
                  )}
                  {v.available && (
                    <div className="item-actions">
                      <button className="btn btn-danger" style={{ fontSize: 12 }} onClick={() => delistVehicle(v.id)}>
                        Delist
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Agreements involving this dealer */}
          {(() => {
            const dealerAgreements = state.agreements.filter(
              a => a.dealer.toLowerCase() === state.account?.toLowerCase()
            );
            if (!dealerAgreements.length) return null;
            return (
              <>
                <div className="section-title" style={{ marginTop: 28 }}>Active Agreements</div>
                <div className="item-grid">
                  {dealerAgreements.map(a => (
                    <AgreementMiniCard key={a.id} a={a} />
                  ))}
                </div>
              </>
            );
          })()}
        </div>
      </div>
    </div>
  );
}

function AgreementMiniCard({ a }) {
  const pct = a.totalRepaymentWei > 0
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
      <div className="item-row"><span>Customer</span><span>{a.customer.slice(0, 8)}…</span></div>
      <div className="item-row"><span>Loan Amount</span><span>{a.loanAmount} ETH</span></div>
      <div className="item-row"><span>Repaid</span><span>{a.amountRepaid} ETH</span></div>
      {a.status === "ACTIVE" && (
        <>
          <div className="progress"><div className="progress-bar" style={{ width: pct + "%" }} /></div>
          <div style={{ fontSize: 11, color: "var(--muted)", textAlign: "right" }}>{pct}% repaid</div>
        </>
      )}
      <div className="multisig">
        <span className={`sig-dot ${a.dealerSigned ? "signed" : "unsigned"}`} />
        <span style={{ color: a.dealerSigned ? "var(--green)" : "var(--muted)" }}>Dealer</span>
        <span className={`sig-dot ${a.lenderSigned ? "signed" : "unsigned"}`} style={{ marginLeft: 8 }} />
        <span style={{ color: a.lenderSigned ? "var(--green)" : "var(--muted)" }}>Lender</span>
        <span className={`sig-dot ${a.customerSigned ? "signed" : "unsigned"}`} style={{ marginLeft: 8 }} />
        <span style={{ color: a.customerSigned ? "var(--green)" : "var(--muted)" }}>Customer</span>
      </div>
    </div>
  );
}
