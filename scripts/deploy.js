const hre = require("hardhat");
const fs  = require("fs");
const path = require("path");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying with account:", deployer.address);
  console.log("Balance:", hre.ethers.formatEther(await hre.ethers.provider.getBalance(deployer.address)), "ETH");

  // ── Deploy ────────────────────────────────────────────────────────────────
  const Platform = await hre.ethers.getContractFactory("AutoLendingPlatform");
  const platform = await Platform.deploy();
  await platform.waitForDeployment();

  const address = await platform.getAddress();
  console.log("\nAutoLendingPlatform deployed to:", address);

  // ── Save deployment info ──────────────────────────────────────────────────
  const network = hre.network.name;
  const deploymentInfo = {
    network,
    address,
    deployer: deployer.address,
    deployedAt: new Date().toISOString(),
    blockNumber: await hre.ethers.provider.getBlockNumber(),
  };

  const deployFile = path.join(__dirname, `../deployments.${network}.json`);
  fs.writeFileSync(deployFile, JSON.stringify(deploymentInfo, null, 2));
  console.log(`Deployment info saved to deployments.${network}.json`);

  // ── Copy ABI to frontend ──────────────────────────────────────────────────
  const artifactPath  = path.join(__dirname, "../artifacts/contracts/AutoLendingPlatform.sol/AutoLendingPlatform.json");
  const frontendDir   = path.join(__dirname, "../frontend/src/contracts");
  const frontendFile  = path.join(frontendDir, "AutoLendingPlatform.json");

  if (!fs.existsSync(frontendDir)) fs.mkdirSync(frontendDir, { recursive: true });

  if (fs.existsSync(artifactPath)) {
    const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
    const frontendArtifact = {
      abi:     artifact.abi,
      address: address,
      network: network,
    };
    fs.writeFileSync(frontendFile, JSON.stringify(frontendArtifact, null, 2));
    console.log("ABI copied to frontend/src/contracts/AutoLendingPlatform.json");
  }

  console.log("\n✅ Done. Update frontend/src/constants/contracts.js with:");
  console.log(`   address: "${address}"`);

  // ── Verify on Etherscan (Sepolia only) ────────────────────────────────────
  if (network === "sepolia") {
    console.log("\nWaiting 30 s before verifying on Etherscan...");
    await new Promise(r => setTimeout(r, 30_000));
    try {
      await hre.run("verify:verify", { address, constructorArguments: [] });
      console.log("Contract verified on Etherscan ✅");
    } catch (e) {
      console.log("Verification failed (may already be verified):", e.message);
    }
  }
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
