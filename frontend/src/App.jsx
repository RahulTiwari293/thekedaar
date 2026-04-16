import { useState } from "react";
import ConnectWallet   from "./components/ConnectWallet.jsx";
import DealerPanel     from "./components/DealerPanel.jsx";
import LenderPanel     from "./components/LenderPanel.jsx";
import CustomerPanel   from "./components/CustomerPanel.jsx";
import LoanMarketplace from "./components/LoanMarketplace.jsx";
import useContracts    from "./hooks/useContracts.js";

const TABS = [
  { id: "marketplace", label: "🏪 Marketplace" },
  { id: "dealer",      label: "🚗 Dealer" },
  { id: "lender",      label: "💰 Lender" },
  { id: "customer",    label: "🔑 Customer" },
];

export default function App() {
  const [tab, setTab] = useState("marketplace");
  const contracts = useContracts();
  const { state, connect } = contracts;

  const networkName = state.chainId === 11155111
    ? "Sepolia"
    : state.chainId === 31337
    ? "Localhost"
    : state.chainId
    ? `Chain ${state.chainId}`
    : null;

  return (
    <div className="app">
      {/* Header */}
      <header className="header">
        <div className="header-brand">
          <h1><span>Thekedaar</span></h1>
          <div className="header-sub">
            Decentralized Auto Loan Marketplace · Ethereum{networkName ? ` · ${networkName}` : ""}
            {state.isOwner && <span style={{ color: "var(--yellow)", marginLeft: 8 }}>★ Admin</span>}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {state.loading && (
            <span style={{ fontSize: 12, color: "var(--muted)" }}>Refreshing…</span>
          )}
          <ConnectWallet account={state.account} onConnect={connect} />
        </div>
      </header>

      {/* No wallet */}
      {!state.account && (
        <div className="card" style={{ textAlign: "center", padding: "48px 24px", marginBottom: 24 }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>🏦</div>
          <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>
            Smart Auto Loan Marketplace
          </div>
          <div style={{ color: "var(--muted)", marginBottom: 24, maxWidth: 480, margin: "0 auto 24px" }}>
            Connect your MetaMask wallet to access the decentralized auto lending platform.
            List vehicles, create loan offers, or apply for financing.
          </div>
          <button className="btn btn-primary" onClick={connect}>Connect MetaMask</button>

          <div style={{ marginTop: 32, display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, maxWidth: 600, margin: "32px auto 0" }}>
            {[
              { icon: "🚗", title: "Dealers", desc: "List vehicles, manage inventory, track sales" },
              { icon: "💰", title: "Lenders", desc: "Create loan offers, fund applications, earn interest" },
              { icon: "🔑", title: "Customers", desc: "Browse vehicles, apply for loans, repay monthly" },
            ].map(r => (
              <div key={r.title} className="feature-card">
                <div className="feature-icon">{r.icon}</div>
                <div className="feature-title">{r.title}</div>
                <div className="feature-desc">{r.desc}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Connected */}
      {state.account && (
        <>
          {/* Escrow Script Info Box */}
          <div className="alert alert-info" style={{ marginBottom: 24 }}>
            <strong>Escrow Multisig (2-of-3):</strong> When a loan is funded, ETH is held in contract escrow.
            Once 2 of 3 parties (Dealer, Lender, Customer) sign the agreement, funds are released to the Dealer
            and the loan becomes active — equivalent to{" "}
            <code style={{ background: "rgba(0,0,0,0.3)", padding: "1px 5px", borderRadius: 4, fontFamily: "monospace" }}>
              OP_2 &lt;Dealer&gt; &lt;Lender&gt; &lt;Customer&gt; OP_3 OP_CHECKMULTISIG
            </code>
          </div>

          {/* Tabs */}
          <div className="tabs">
            {TABS.map(t => (
              <button
                key={t.id}
                className={`tab ${tab === t.id ? "active" : ""}`}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Panel */}
          {tab === "marketplace" && (
            <LoanMarketplace state={state} />
          )}
          {tab === "dealer" && (
            <DealerPanel
              state={state}
              listVehicle={contracts.listVehicle}
              delistVehicle={contracts.delistVehicle}
            />
          )}
          {tab === "lender" && (
            <LenderPanel
              state={state}
              createLoanOffer={contracts.createLoanOffer}
              deactivateLoanOffer={contracts.deactivateLoanOffer}
              fundLoan={contracts.fundLoan}
              declareDefault={contracts.declareDefault}
              signAgreement={contracts.signAgreement}
            />
          )}
          {tab === "customer" && (
            <CustomerPanel
              state={state}
              applyForLoan={contracts.applyForLoan}
              makeRepayment={contracts.makeRepayment}
              cancelLoan={contracts.cancelLoan}
              signAgreement={contracts.signAgreement}
            />
          )}

          {/* Admin panel */}
          {state.isOwner && (
            <div className="card" style={{ marginTop: 32 }}>
              <div className="card-title">⚙️ Admin Panel</div>
              <div className="stats-grid" style={{ marginBottom: 0 }}>
                <div className="stat-card">
                  <div className="stat-label">Platform Fee</div>
                  <div className="stat-value accent">{state.platformFeeBps / 100}%</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Total Escrow</div>
                  <div className="stat-value green">{state.totalEscrow} ETH</div>
                </div>
              </div>
              <button className="btn btn-outline" style={{ marginTop: 16 }}
                onClick={contracts.withdrawFees}>
                Withdraw Platform Fees
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
