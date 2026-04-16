# Thekedaar — Decentralized Auto Loan Marketplace

A fully decentralized auto lending platform built on Ethereum. It connects **Dealers**, **Lenders**, and **Customers** to facilitate smart auto loans using Solidity smart contracts, a React frontend, and on-chain escrow with 2-of-3 multisig.

---

## What Is This?

**Thekedaar** is a DApp (Decentralized Application) that removes banks and intermediaries from the car loan process. Everything — loan terms, fund custody, repayments, and defaults — is enforced by a smart contract on the Ethereum blockchain.

| Role | What They Do |
|---|---|
| **Dealer** | Lists vehicles for sale at a fixed ETH price |
| **Lender** | Posts loan offers with custom interest rates and terms |
| **Customer** | Applies for a loan on a vehicle, pays in monthly instalments |

---

## What Can You Do With This?

### As a Dealer
- List any vehicle with a description, IPFS image hash, and price in ETH
- Remove listings that haven't been reserved
- View all your active listings and incoming loan agreements
- Receive the full vehicle payment (minus 0.5% platform fee) automatically when the escrow is released

### As a Lender
- Create loan offers specifying:
  - Interest rate (in basis points — e.g. 500 = 5%)
  - Minimum and maximum loan term (in months)
  - Minimum and maximum loan amount (in ETH)
- Browse incoming loan applications on your offers
- Fund a loan by sending the principal (80% of vehicle price) into escrow
- Sign the 2-of-3 multisig agreement to release escrow and activate the loan
- Receive monthly repayment payments directly to your wallet
- Declare a loan defaulted if a customer misses payments beyond the grace period

### As a Customer
- Browse all available vehicles on the marketplace
- Pick a vehicle and a compatible loan offer
- Apply for a loan by paying the 20% down payment into escrow
- Sign the 2-of-3 multisig agreement
- Make monthly repayments directly from MetaMask
- Cancel a pending application and get your down payment refunded
- Track repayment progress (progress bar showing % paid)

### As the Platform Admin (Contract Owner)
- View total ETH held in escrow
- Adjust the platform fee (max 5%)
- Withdraw accumulated platform fees

---

## How the Smart Contract Works

### Contract: `AutoLendingPlatform.sol`

Deployed on Ethereum Sepolia testnet. One single contract handles the entire platform.

#### Core Data Structures

```
Vehicle       — id, dealer, description, imageHash, price, available
LoanOffer     — id, lender, interestRateBps, minTerm, maxTerm, minAmount, maxAmount
LoanAgreement — id, customer, dealer, lender, vehicleId, offerId,
                loanAmount, downPayment, interestRate, termMonths,
                monthlyPayment, totalRepayment, amountRepaid,
                status, dealerSigned, lenderSigned, customerSigned
```

#### Loan Lifecycle

```
1. Dealer lists vehicle (price = X ETH)
         ↓
2. Lender creates loan offer (rate, term range, amount range)
         ↓
3. Customer applies → pays 20% down payment → status: PENDING
         ↓
4. Lender funds loan → sends 80% into escrow → status: FUNDED
         ↓
5. Any 2 of 3 parties sign (multisig) → escrow released to Dealer → status: ACTIVE
         ↓
6. Customer repays monthly → payments go to Lender
         ↓
7a. All paid → status: COMPLETED
7b. Payment overdue → Lender declares default → status: DEFAULTED
```

#### 2-of-3 Multisig Escrow

Once the loan is funded, the full vehicle price (down payment + loan amount) is locked in the contract. To release it to the dealer, **any 2 out of 3 parties** (Dealer, Lender, Customer) must call `signAgreement()`.

This is the Ethereum equivalent of Bitcoin's multisig:
```
OP_2 <DealerPublicKey> <LenderPublicKey> <CustomerPublicKey> OP_3 OP_CHECKMULTISIG
```

#### Monthly Payment Formula (Simple Interest)

```
Total Interest  = loanAmount × interestRateBps × termMonths / (12 × 10000)
Total Repayment = loanAmount + totalInterest
Monthly Payment = totalRepayment / termMonths
```

#### Security Features
- `ReentrancyGuard` on all fund-moving functions
- CEI (Checks-Effects-Interactions) pattern
- Platform fee capped at 5%
- Only assigned lender can fund a specific loan
- Only the customer can repay their own loan
- Cancel only works on PENDING loans (before lender commits funds)
- Default only allowed after grace period expires

---

## Project Structure

```
thekedaar/
│
├── contracts/
│   └── AutoLendingPlatform.sol     ← Single contract (39 functions)
│
├── scripts/
│   └── deploy.js                   ← Deploys contract, copies ABI to frontend
│
├── frontend/
│   ├── index.html
│   └── src/
│       ├── App.jsx                 ← Root: tabs, header, admin panel
│       ├── index.css               ← Theme: dark grey + mint green + brown
│       ├── main.jsx                ← React entry point
│       ├── constants/
│       │   └── contracts.js        ← Contract address per chainId
│       ├── hooks/
│       │   └── useContracts.js     ← All ethers.js logic (connect, refresh, actions)
│       └── components/
│           ├── ConnectWallet.jsx   ← Wallet pill button
│           ├── DealerPanel.jsx     ← List vehicles, view agreements
│           ├── LenderPanel.jsx     ← Create offers, fund loans, sign, default
│           ├── CustomerPanel.jsx   ← Apply, sign, repay, cancel
│           └── LoanMarketplace.jsx ← Full platform overview
│
├── hardhat.config.js               ← Solidity 0.8.24, viaIR optimizer, Sepolia config
├── package.json
└── .env                            ← SEPOLIA_RPC_URL, PRIVATE_KEY, ETHERSCAN_API_KEY
```

---

## Technical Stack

| Layer | Technology |
|---|---|
| Smart Contract | Solidity 0.8.24 |
| Contract Framework | Hardhat 2.22 |
| Security Libraries | OpenZeppelin 5.x (ReentrancyGuard, Ownable) |
| Frontend | React 18 + Vite 5 |
| Blockchain Library | ethers.js v6 |
| Notifications | react-hot-toast |
| Blockchain Network | Ethereum Sepolia Testnet |
| UI Theme | Dark grey + Mint green + Warm brown |

---

## Setup and Running

### Prerequisites
- Node.js 18+
- MetaMask browser extension
- Sepolia testnet ETH (from [sepoliafaucet.com](https://sepoliafaucet.com))

### Install Dependencies

```bash
cd thekedaar
npm install
cd frontend && npm install && cd ..
```

### Option A — Run Locally (No real ETH needed)

```bash
# Terminal 1 — start local Hardhat blockchain
npm run node

# Terminal 2 — deploy contract
npm run deploy:local

# Terminal 3 — start frontend
npm run frontend:dev
# → http://localhost:5173
```

Set MetaMask to **Localhost 8545** (chainId 31337).
Import a test wallet using one of the private keys printed by `npm run node`.

### Option B — Deploy to Sepolia Testnet

```bash
# Fill in your credentials
cp .env.example .env
# Edit .env: add SEPOLIA_RPC_URL and PRIVATE_KEY

# Deploy
npm run deploy:sepolia

# Update the Sepolia address in frontend/src/constants/contracts.js
# Then start the frontend
npm run frontend:dev
```

---

## Smart Contract Functions

| Function | Caller | Description |
|---|---|---|
| `listVehicle(desc, imgHash, price)` | Dealer | List a new vehicle |
| `delistVehicle(vehicleId)` | Dealer | Remove an available listing |
| `createLoanOffer(rateBps, minTerm, maxTerm, minAmt, maxAmt)` | Lender | Post a loan offer |
| `deactivateLoanOffer(offerId)` | Lender | Deactivate an offer |
| `applyForLoan(vehicleId, offerId, termMonths)` | Customer | Apply + pay 20% down |
| `fundLoan(agreementId)` | Lender | Send 80% loan amount into escrow |
| `signAgreement(agreementId)` | Any party | Sign the 2-of-3 multisig |
| `makeRepayment(agreementId)` | Customer | Pay one monthly instalment |
| `declareDefault(agreementId)` | Lender | Mark loan defaulted after grace period |
| `cancelLoan(agreementId)` | Customer/Lender | Cancel pending loan, refund down payment |
| `withdrawFees()` | Owner | Withdraw platform fees |
| `setPlatformFee(feeBps)` | Owner | Update platform fee (max 5%) |

---

## Events Emitted

```
VehicleListed          — vehicleId, dealer, price, description
LoanOfferCreated       — offerId, lender, interestRateBps, maxAmount
LoanApplicationSubmitted — agreementId, customer, vehicleId, offerId
LoanFunded             — agreementId, lender, amount
AgreementSigned        — agreementId, signer, role
EscrowReleased         — agreementId, dealer, amount
LoanActivated          — agreementId, startTime
RepaymentMade          — agreementId, amount, amountRemaining
LoanCompleted          — agreementId
LoanDefaulted          — agreementId
LoanCancelled          — agreementId
```

---

## Example Walkthrough

**Scenario: Alice (Dealer), Bob (Lender), Carol (Customer)**

1. **Alice** lists a 2023 Toyota Camry at `1.0 ETH`
2. **Bob** creates a loan offer: 5% interest, 12–36 months, 0.1–2.0 ETH
3. **Carol** applies for a 24-month loan → pays `0.2 ETH` (20%) down payment
4. **Bob** sees the application and funds it → sends `0.8 ETH` into escrow
5. **Alice** and **Bob** sign the agreement → 2-of-3 reached → `0.995 ETH` released to Alice (0.005 ETH platform fee)
6. **Carol** pays `~0.035 ETH/month` for 24 months → each payment goes to Bob
7. After month 24 → loan marked **COMPLETED**

---

## Deployed Contract

| Network | Address |
|---|---|
| Sepolia Testnet | `0x811a81229F908dD20368Fb956974E804E93931B0` |
| Localhost (Hardhat) | `0x5FbDB2315678afecb367f032d93F642f64180aa3` |
