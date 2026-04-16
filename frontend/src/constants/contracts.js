import AutoLendingPlatformABI from "../contracts/AutoLendingPlatform.json";

// Update this address after deploying
export const ADDRESSES = {
  31337:    "0x5FbDB2315678afecb367f032d93F642f64180aa3",  // hardhat local (default first deploy)
  11155111: "0x811a81229F908dD20368Fb956974E804E93931B0",  // Sepolia — update after deploy
};

export const ABI = AutoLendingPlatformABI.abi || AutoLendingPlatformABI;
