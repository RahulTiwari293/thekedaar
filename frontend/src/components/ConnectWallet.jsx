export default function ConnectWallet({ account, onConnect }) {
  const short = account
    ? account.slice(0, 6) + "…" + account.slice(-4)
    : null;

  return account ? (
    <button className="wallet-btn">
      <span className="wallet-dot" />
      {short}
    </button>
  ) : (
    <button className="wallet-btn" onClick={onConnect}>
      Connect Wallet
    </button>
  );
}
