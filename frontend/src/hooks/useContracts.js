import { useState, useEffect, useCallback, useRef } from "react";
import { ethers } from "ethers";
import toast from "react-hot-toast";
import { ADDRESSES, ABI } from "../constants/contracts.js";

const STATUS_LABELS = ["PENDING", "FUNDED", "ACTIVE", "COMPLETED", "DEFAULTED", "CANCELLED"];

// Public read-only RPCs — tried in order until one works
const PUBLIC_RPCS = [
  "https://rpc.ankr.com/eth_sepolia",
  "https://ethereum-sepolia-rpc.publicnode.com",
  "https://sepolia.drpc.org",
  "https://rpc2.sepolia.org",
];
const SEPOLIA_CHAIN = 11155111;

const initialState = {
  account:        null,
  chainId:        null,
  isOwner:        false,
  vehicles:       [],
  offers:         [],
  agreements:     [],
  myVehicles:     [],
  myOffers:       [],
  myLoans:        [],
  totalEscrow:    "0",
  platformFeeBps: 50,
  loading:        false,
};

export default function useContracts() {
  const [state, setState]       = useState(initialState);
  const [contract, setContract] = useState(null);
  const [signer, setSigner]     = useState(null);
  const contractRef             = useRef(null);  // always-current ref for use inside closures
  const readContractRef         = useRef(null);  // read-only contract (no wallet needed)

  // ── Connect wallet ─────────────────────────────────────────────────────────
  const connect = useCallback(async () => {
    if (!window.ethereum) { toast.error("MetaMask not installed"); return; }

    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      await provider.send("eth_requestAccounts", []);
      const s = await provider.getSigner();
      const address = await s.getAddress();
      const { chainId } = await provider.getNetwork();
      const chainIdNum = Number(chainId);

      const contractAddress = ADDRESSES[chainIdNum];
      if (!contractAddress || contractAddress === "0x0000000000000000000000000000000000000000") {
        // Auto-switch to Sepolia if on wrong network
        try {
          await window.ethereum.request({
            method: "wallet_switchEthereumChain",
            params: [{ chainId: "0xaa36a7" }], // Sepolia
          });
          // After switch, re-run connect
          connect();
          return;
        } catch (switchErr) {
          toast.error(`Wrong network. Please switch MetaMask to Sepolia (chainId 11155111).`);
          setState(p => ({ ...p, account: address, chainId: chainIdNum }));
          return;
        }
      }

      const c = new ethers.Contract(contractAddress, ABI, s);
      contractRef.current = c;
      setSigner(s);
      setContract(c);
      setState(p => ({ ...p, account: address, chainId: chainIdNum }));
      toast.success("Wallet connected");
    } catch (e) {
      toast.error(e.message || "Connection failed");
    }
  }, []);

  // ── Refresh all data ───────────────────────────────────────────────────────
  const refresh = useCallback(async (c = contract, account = state.account) => {
    // Use read-only contract if no wallet connected — shows public listings to anyone
    const effectiveContract = c || readContractRef.current;
    if (!effectiveContract) return;
    c = effectiveContract;

    setState(p => ({ ...p, loading: true }));
    try {
      const owner = await c.owner();
      const [vehicleCount, offerCount, agreementCount, escrow, feeBps] = await Promise.all([
        c.getVehicleCount(),
        c.getOfferCount(),
        c.getAgreementCount(),
        c.totalEscrow(),
        c.platformFeeBps(),
      ]);

      // Fetch all vehicles
      const vIds  = Array.from({ length: Number(vehicleCount) }, (_, i) => i + 1);
      const vehicles = await Promise.all(vIds.map(id => c.vehicles(id)));

      // Fetch all offers
      const oIds  = Array.from({ length: Number(offerCount) }, (_, i) => i + 1);
      const offers = await Promise.all(oIds.map(id => c.loanOffers(id)));

      // Fetch all agreements
      const aIds  = Array.from({ length: Number(agreementCount) }, (_, i) => i + 1);
      const agreements = await Promise.all(aIds.map(id => c.agreements(id)));

      const fmt = (val) => ethers.formatEther(val);

      const mapVehicle = (v, i) => ({
        id:          i + 1,
        dealer:      v.dealer,
        description: v.description,
        imageHash:   v.imageHash,
        price:       fmt(v.price),
        priceWei:    v.price,
        available:   v.available,
        listedAt:    new Date(Number(v.listedAt) * 1000).toLocaleDateString(),
      });

      const mapOffer = (o, i) => ({
        id:              i + 1,
        lender:          o.lender,
        interestRateBps: Number(o.interestRateBps),
        interestPct:     (Number(o.interestRateBps) / 100).toFixed(2),
        minTermMonths:   Number(o.minTermMonths),
        maxTermMonths:   Number(o.maxTermMonths),
        minAmount:       fmt(o.minAmount),
        maxAmount:       fmt(o.maxAmount),
        active:          o.active,
      });

      const mapAgreement = (a, i) => ({
        id:              i + 1,
        customer:        a.customer,
        dealer:          a.dealer,
        lender:          a.lender,
        vehicleId:       Number(a.vehicleId),
        offerId:         Number(a.offerId),
        loanAmount:      fmt(a.loanAmount),
        downPayment:     fmt(a.downPayment),
        interestRateBps: Number(a.interestRateBps),
        termMonths:      Number(a.termMonths),
        monthlyPayment:  fmt(a.monthlyPayment),
        monthlyPaymentWei: a.monthlyPayment,
        totalRepayment:  fmt(a.totalRepayment),
        amountRepaid:    fmt(a.amountRepaid),
        amountRepaidWei: a.amountRepaid,
        totalRepaymentWei: a.totalRepayment,
        nextPaymentDue:  Number(a.nextPaymentDue) > 0
          ? new Date(Number(a.nextPaymentDue) * 1000).toLocaleDateString()
          : "—",
        status:          STATUS_LABELS[Number(a.status)] || "UNKNOWN",
        statusNum:       Number(a.status),
        dealerSigned:    a.dealerSigned,
        lenderSigned:    a.lenderSigned,
        customerSigned:  a.customerSigned,
        signatureCount:  Number(a.signatureCount),
      });

      const mappedVehicles    = vehicles.map(mapVehicle);
      const mappedOffers      = offers.map(mapOffer);
      const mappedAgreements  = agreements.map(mapAgreement);

      const acct = account ? account.toLowerCase() : null;
      setState(p => ({
        ...p,
        isOwner:        acct ? owner.toLowerCase() === acct : false,
        vehicles:       mappedVehicles,
        offers:         mappedOffers,
        agreements:     mappedAgreements,
        myVehicles:     acct ? mappedVehicles.filter(v => v.dealer.toLowerCase() === acct) : [],
        myOffers:       acct ? mappedOffers.filter(o => o.lender.toLowerCase() === acct) : [],
        myLoans:        acct ? mappedAgreements.filter(a =>
          a.customer.toLowerCase() === acct ||
          a.dealer.toLowerCase()   === acct ||
          a.lender.toLowerCase()   === acct
        ) : [],
        totalEscrow:    fmt(escrow),
        platformFeeBps: Number(feeBps),
        loading:        false,
      }));
    } catch (e) {
      console.error("Refresh error:", e);
      setState(p => ({ ...p, loading: false }));
    }
  }, [contract, state.account]);

  // ── Load public listings on mount (no wallet needed) ──────────────────────
  useEffect(() => {
    const addr = ADDRESSES[SEPOLIA_CHAIN];
    if (!addr || addr === "0x0000000000000000000000000000000000000000") return;

    async function tryPublicFetch() {
      // First: try MetaMask's own provider without requesting accounts
      if (window.ethereum) {
        try {
          const provider = new ethers.BrowserProvider(window.ethereum);
          const network  = await provider.getNetwork();
          if (Number(network.chainId) === SEPOLIA_CHAIN) {
            const readOnly = new ethers.Contract(addr, ABI, provider);
            readContractRef.current = readOnly;
            await refresh(readOnly, null);
            return;
          }
        } catch (_) { /* not on Sepolia or no MetaMask — fall through */ }
      }

      // Fallback: try public RPCs in order
      for (const rpc of PUBLIC_RPCS) {
        try {
          const provider = new ethers.JsonRpcProvider(rpc);
          const readOnly  = new ethers.Contract(addr, ABI, provider);
          readContractRef.current = readOnly;
          await refresh(readOnly, null);
          return;
        } catch (e) {
          console.warn(`RPC ${rpc} failed:`, e.message);
        }
      }
      console.error("All public RPCs failed — marketplace data unavailable");
    }

    tryPublicFetch();
  }, []); // eslint-disable-line

  // ── Auto-refresh + MetaMask listeners ─────────────────────────────────────
  useEffect(() => {
    if (!contract) return;
    refresh();
    const id = setInterval(refresh, 15_000);
    return () => clearInterval(id);
  }, [contract]); // eslint-disable-line

  useEffect(() => {
    if (!window.ethereum) return;
    const onAccount = () => { connect(); };
    const onChain   = () => { connect(); };
    window.ethereum.on("accountsChanged", onAccount);
    window.ethereum.on("chainChanged",   onChain);
    return () => {
      window.ethereum.removeListener("accountsChanged", onAccount);
      window.ethereum.removeListener("chainChanged",   onChain);
    };
  }, [connect]);

  // ── Helpers ────────────────────────────────────────────────────────────────
  const tx = async (fn, successMsg) => {
    if (!contractRef.current) {
      toast.error("Wallet not connected or contract not found. Please reconnect.");
      return;
    }
    const t = toast.loading("Sending transaction…");
    try {
      const res = await fn();
      await res.wait();
      toast.success(successMsg, { id: t });
      await refresh();
    } catch (e) {
      const msg = e?.reason || e?.message || "Transaction failed";
      toast.error(msg.length > 80 ? msg.slice(0, 80) + "…" : msg, { id: t });
    }
  };

  // ── Dealer actions ─────────────────────────────────────────────────────────
  const listVehicle = (description, imageHash, priceEth) =>
    tx(() => contractRef.current.listVehicle(description, imageHash, ethers.parseEther(priceEth)),
       "Vehicle listed!");

  const delistVehicle = (vehicleId) =>
    tx(() => contractRef.current.delistVehicle(vehicleId), "Vehicle delisted");

  // ── Lender actions ─────────────────────────────────────────────────────────
  const createLoanOffer = (rateBps, minTerm, maxTerm, minAmtEth, maxAmtEth) =>
    tx(() => contractRef.current.createLoanOffer(
        rateBps,
        minTerm,
        maxTerm,
        ethers.parseEther(minAmtEth),
        ethers.parseEther(maxAmtEth)
      ), "Loan offer created!");

  const deactivateLoanOffer = (offerId) =>
    tx(() => contractRef.current.deactivateLoanOffer(offerId), "Offer deactivated");

  const fundLoan = (agreementId, loanAmountWei) =>
    tx(() => contractRef.current.fundLoan(agreementId, { value: loanAmountWei }),
       "Loan funded — escrow holding funds!");

  const declareDefault = (agreementId) =>
    tx(() => contractRef.current.declareDefault(agreementId), "Default declared");

  // ── Shared actions ─────────────────────────────────────────────────────────
  const signAgreement = (agreementId) =>
    tx(() => contractRef.current.signAgreement(agreementId),
       "Signed! Escrow releases when 2-of-3 sign.");

  // ── Customer actions ───────────────────────────────────────────────────────
  const applyForLoan = (vehicleId, offerId, termMonths, downPaymentWei) =>
    tx(() => contractRef.current.applyForLoan(vehicleId, offerId, termMonths, { value: downPaymentWei }),
       "Loan application submitted!");

  const makeRepayment = (agreementId, monthlyPaymentWei) =>
    tx(() => contractRef.current.makeRepayment(agreementId, { value: monthlyPaymentWei }),
       "Repayment made!");

  const cancelLoan = (agreementId) =>
    tx(() => contractRef.current.cancelLoan(agreementId), "Loan cancelled, down payment refunded");

  // ── Admin ──────────────────────────────────────────────────────────────────
  const withdrawFees = () =>
    tx(() => contractRef.current.withdrawFees(), "Platform fees withdrawn");

  return {
    state,
    connect,
    refresh,
    // dealer
    listVehicle, delistVehicle,
    // lender
    createLoanOffer, deactivateLoanOffer, fundLoan, declareDefault,
    // shared
    signAgreement,
    // customer
    applyForLoan, makeRepayment, cancelLoan,
    // admin
    withdrawFees,
  };
}
