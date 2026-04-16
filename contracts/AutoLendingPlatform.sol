// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title AutoLendingPlatform
 * @notice Decentralized auto loan marketplace connecting Dealers, Lenders, and Customers.
 *
 * Flow:
 *  1. Dealer lists a vehicle (price in ETH).
 *  2. Lender creates a loan offer (interest rate, term range, amount range).
 *  3. Customer applies for a loan on a vehicle using an offer, pays 20% down payment into escrow.
 *  4. Lender funds the loan (remaining 80% paid into escrow).
 *  5. 2-of-3 multisig (Dealer + Lender + Customer) releases escrow to Dealer → loan is ACTIVE.
 *  6. Customer repays monthly; payments forwarded directly to Lender.
 *  7. Lender may declare default if payment overdue beyond grace period.
 *
 * Escrow Script equivalent (Bitcoin Multisig):
 *   OP_2 <DealerPubKey> <LenderPubKey> <CustomerPubKey> OP_3 OP_CHECKMULTISIG
 */
contract AutoLendingPlatform is ReentrancyGuard, Ownable {

    // ──────────────────────────────────────────────────────────────────────────
    // Enums
    // ──────────────────────────────────────────────────────────────────────────

    enum LoanStatus { PENDING, FUNDED, ACTIVE, COMPLETED, DEFAULTED, CANCELLED }

    // ──────────────────────────────────────────────────────────────────────────
    // Structs
    // ──────────────────────────────────────────────────────────────────────────

    struct Vehicle {
        uint256 id;
        address dealer;
        string  description;
        string  imageHash;   // IPFS CID or empty
        uint256 price;       // in wei
        bool    available;
        uint256 listedAt;
    }

    struct LoanOffer {
        uint256 id;
        address lender;
        uint256 interestRateBps;  // basis points — 100 = 1 %
        uint256 minTermMonths;
        uint256 maxTermMonths;
        uint256 minAmount;        // wei
        uint256 maxAmount;        // wei
        bool    active;
        uint256 createdAt;
    }

    struct LoanAgreement {
        uint256    id;
        address    customer;
        address    dealer;
        address    lender;
        uint256    vehicleId;
        uint256    offerId;
        uint256    loanAmount;       // lender's contribution (80 % of price)
        uint256    downPayment;      // customer's deposit   (20 % of price)
        uint256    interestRateBps;
        uint256    termMonths;
        uint256    monthlyPayment;
        uint256    totalRepayment;
        uint256    amountRepaid;
        uint256    startTime;
        uint256    nextPaymentDue;
        LoanStatus status;
        // 2-of-3 multisig tracking
        bool       dealerSigned;
        bool       lenderSigned;
        bool       customerSigned;
        uint8      signatureCount;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // State
    // ──────────────────────────────────────────────────────────────────────────

    uint256 private _vehicleCounter;
    uint256 private _offerCounter;
    uint256 private _agreementCounter;

    mapping(uint256 => Vehicle)       public vehicles;
    mapping(uint256 => LoanOffer)     public loanOffers;
    mapping(uint256 => LoanAgreement) public agreements;

    mapping(address => uint256[]) public dealerVehicles;
    mapping(address => uint256[]) public lenderOffers;
    mapping(address => uint256[]) public customerLoans;

    uint256[] public allVehicleIds;
    uint256[] public allOfferIds;
    uint256[] public allAgreementIds;

    uint256 public platformFeeBps  = 50;   // 0.5 % platform fee
    uint256 public totalEscrow;            // ETH currently held in escrow

    uint256 public constant GRACE_PERIOD       = 3 days;   // shortened for testnet demo
    uint256 public constant PAYMENT_INTERVAL   = 30 days;
    uint256 public constant DOWN_PAYMENT_BPS   = 2000;     // 20 %

    // ──────────────────────────────────────────────────────────────────────────
    // Events
    // ──────────────────────────────────────────────────────────────────────────

    event VehicleListed(uint256 indexed vehicleId, address indexed dealer, uint256 price, string description);
    event VehicleDelisted(uint256 indexed vehicleId);

    event LoanOfferCreated(uint256 indexed offerId, address indexed lender, uint256 interestRateBps, uint256 maxAmount);
    event LoanOfferDeactivated(uint256 indexed offerId);

    event LoanApplicationSubmitted(uint256 indexed agreementId, address indexed customer, uint256 indexed vehicleId, uint256 offerId);
    event LoanFunded(uint256 indexed agreementId, address indexed lender, uint256 amount);
    event AgreementSigned(uint256 indexed agreementId, address indexed signer, string role);
    event EscrowReleased(uint256 indexed agreementId, address indexed dealer, uint256 amount);
    event LoanActivated(uint256 indexed agreementId, uint256 startTime);
    event RepaymentMade(uint256 indexed agreementId, uint256 amount, uint256 amountRemaining);
    event LoanCompleted(uint256 indexed agreementId);
    event LoanDefaulted(uint256 indexed agreementId);
    event LoanCancelled(uint256 indexed agreementId);

    // ──────────────────────────────────────────────────────────────────────────
    // Constructor
    // ──────────────────────────────────────────────────────────────────────────

    constructor() Ownable(msg.sender) {}

    // ──────────────────────────────────────────────────────────────────────────
    // Dealer — Vehicle Management
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice List a vehicle for sale. Price is in wei.
    function listVehicle(
        string calldata description,
        string calldata imageHash,
        uint256 price
    ) external returns (uint256 vehicleId) {
        require(price > 0,                    "Price must be > 0");
        require(bytes(description).length > 0, "Description required");

        vehicleId = ++_vehicleCounter;

        vehicles[vehicleId] = Vehicle({
            id:          vehicleId,
            dealer:      msg.sender,
            description: description,
            imageHash:   imageHash,
            price:       price,
            available:   true,
            listedAt:    block.timestamp
        });

        dealerVehicles[msg.sender].push(vehicleId);
        allVehicleIds.push(vehicleId);

        emit VehicleListed(vehicleId, msg.sender, price, description);
    }

    /// @notice Remove a vehicle listing (only if not under active agreement).
    function delistVehicle(uint256 vehicleId) external {
        Vehicle storage v = vehicles[vehicleId];
        require(v.dealer == msg.sender, "Not your vehicle");
        require(v.available,            "Already unavailable");
        v.available = false;
        emit VehicleDelisted(vehicleId);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Lender — Offer Management
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Post a loan offer with customisable terms.
    function createLoanOffer(
        uint256 interestRateBps,
        uint256 minTermMonths,
        uint256 maxTermMonths,
        uint256 minAmount,
        uint256 maxAmount
    ) external returns (uint256 offerId) {
        require(interestRateBps > 0 && interestRateBps <= 5000, "Rate: 1-5000 bps");
        require(minTermMonths >= 1 && maxTermMonths <= 360,      "Term: 1-360 months");
        require(minTermMonths <= maxTermMonths,                   "Invalid term range");
        require(minAmount > 0 && minAmount <= maxAmount,         "Invalid amount range");

        offerId = ++_offerCounter;

        loanOffers[offerId] = LoanOffer({
            id:              offerId,
            lender:          msg.sender,
            interestRateBps: interestRateBps,
            minTermMonths:   minTermMonths,
            maxTermMonths:   maxTermMonths,
            minAmount:       minAmount,
            maxAmount:       maxAmount,
            active:          true,
            createdAt:       block.timestamp
        });

        lenderOffers[msg.sender].push(offerId);
        allOfferIds.push(offerId);

        emit LoanOfferCreated(offerId, msg.sender, interestRateBps, maxAmount);
    }

    /// @notice Deactivate a loan offer so no new applications can reference it.
    function deactivateLoanOffer(uint256 offerId) external {
        LoanOffer storage o = loanOffers[offerId];
        require(o.lender == msg.sender, "Not your offer");
        require(o.active,               "Already inactive");
        o.active = false;
        emit LoanOfferDeactivated(offerId);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Customer — Loan Application
    // ──────────────────────────────────────────────────────────────────────────

    /**
     * @notice Apply for a loan.
     * @dev Customer sends the 20 % down payment (vehicle.price * 2000 / 10000).
     *      Vehicle is reserved immediately; lender must fund within reasonable time.
     */
    function applyForLoan(
        uint256 vehicleId,
        uint256 offerId,
        uint256 termMonths
    ) external payable nonReentrant returns (uint256 agreementId) {
        Vehicle storage v   = vehicles[vehicleId];
        LoanOffer storage o = loanOffers[offerId];

        require(v.available,   "Vehicle not available");
        require(o.active,      "Offer not active");
        require(v.dealer    != msg.sender, "Dealer cannot be customer");
        require(o.lender    != msg.sender, "Lender cannot be customer");
        require(termMonths >= o.minTermMonths && termMonths <= o.maxTermMonths,
                "Term outside offer range");

        uint256 downPayment = (v.price * DOWN_PAYMENT_BPS) / 10000;
        uint256 loanAmount  = v.price - downPayment;

        require(loanAmount >= o.minAmount && loanAmount <= o.maxAmount,
                "Loan amount outside offer range");
        require(msg.value == downPayment, "Send exact down payment (20% of vehicle price)");

        // Simple-interest monthly payment:
        //   totalInterest  = principal * rateBps * months / (12 * 10000)
        //   totalRepayment = principal + totalInterest
        //   monthlyPayment = totalRepayment / months
        uint256 totalInterest  = (loanAmount * o.interestRateBps * termMonths) / (12 * 10000);
        uint256 totalRepayment = loanAmount + totalInterest;
        uint256 monthlyPayment = totalRepayment / termMonths;

        agreementId = ++_agreementCounter;

        agreements[agreementId] = LoanAgreement({
            id:              agreementId,
            customer:        msg.sender,
            dealer:          v.dealer,
            lender:          o.lender,
            vehicleId:       vehicleId,
            offerId:         offerId,
            loanAmount:      loanAmount,
            downPayment:     downPayment,
            interestRateBps: o.interestRateBps,
            termMonths:      termMonths,
            monthlyPayment:  monthlyPayment,
            totalRepayment:  totalRepayment,
            amountRepaid:    0,
            startTime:       0,
            nextPaymentDue:  0,
            status:          LoanStatus.PENDING,
            dealerSigned:    false,
            lenderSigned:    false,
            customerSigned:  false,
            signatureCount:  0
        });

        v.available = false;  // reserve vehicle
        customerLoans[msg.sender].push(agreementId);
        allAgreementIds.push(agreementId);
        totalEscrow += downPayment;

        emit LoanApplicationSubmitted(agreementId, msg.sender, vehicleId, offerId);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Lender — Fund the Loan
    // ──────────────────────────────────────────────────────────────────────────

    /**
     * @notice Lender sends the loan principal into escrow.
     * @dev Must send exactly agreement.loanAmount.
     */
    function fundLoan(uint256 agreementId) external payable nonReentrant {
        LoanAgreement storage a = agreements[agreementId];
        require(a.lender == msg.sender,         "Not the assigned lender");
        require(a.status == LoanStatus.PENDING, "Loan not in PENDING state");
        require(msg.value == a.loanAmount,      "Send exact loan amount");

        a.status = LoanStatus.FUNDED;
        totalEscrow += msg.value;

        emit LoanFunded(agreementId, msg.sender, msg.value);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // 2-of-3 Multisig — Sign Agreement
    // ──────────────────────────────────────────────────────────────────────────

    /**
     * @notice Any of the three parties signs the agreement.
     * @dev Once 2 out of 3 signatures are collected, escrow is released to the
     *      Dealer and the loan becomes ACTIVE.
     *
     *  Equivalent Bitcoin Script:
     *    OP_2 <DealerKey> <LenderKey> <CustomerKey> OP_3 OP_CHECKMULTISIG
     */
    function signAgreement(uint256 agreementId) external nonReentrant {
        LoanAgreement storage a = agreements[agreementId];
        require(a.status == LoanStatus.FUNDED, "Loan must be FUNDED before signing");
        require(
            msg.sender == a.dealer   ||
            msg.sender == a.lender   ||
            msg.sender == a.customer,
            "Caller is not a party to this agreement"
        );

        string memory role;

        if (msg.sender == a.dealer && !a.dealerSigned) {
            a.dealerSigned = true;
            a.signatureCount++;
            role = "Dealer";
        } else if (msg.sender == a.lender && !a.lenderSigned) {
            a.lenderSigned = true;
            a.signatureCount++;
            role = "Lender";
        } else if (msg.sender == a.customer && !a.customerSigned) {
            a.customerSigned = true;
            a.signatureCount++;
            role = "Customer";
        } else {
            revert("Already signed or not a party");
        }

        emit AgreementSigned(agreementId, msg.sender, role);

        // 2-of-3 threshold reached → release escrow and activate loan
        if (a.signatureCount >= 2) {
            _releaseEscrowAndActivate(agreementId);
        }
    }

    function _releaseEscrowAndActivate(uint256 agreementId) internal {
        LoanAgreement storage a = agreements[agreementId];

        uint256 escrowTotal  = a.loanAmount + a.downPayment;
        uint256 platformFee  = (escrowTotal * platformFeeBps) / 10000;
        uint256 dealerAmount = escrowTotal - platformFee;

        a.status         = LoanStatus.ACTIVE;
        a.startTime      = block.timestamp;
        a.nextPaymentDue = block.timestamp + PAYMENT_INTERVAL;
        totalEscrow     -= escrowTotal;

        (bool ok, ) = payable(a.dealer).call{value: dealerAmount}("");
        require(ok, "Escrow release to dealer failed");

        emit EscrowReleased(agreementId, a.dealer, dealerAmount);
        emit LoanActivated(agreementId, block.timestamp);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Customer — Repayment
    // ──────────────────────────────────────────────────────────────────────────

    /**
     * @notice Pay one monthly instalment.
     * @dev Send exactly agreement.monthlyPayment. Payment forwarded to lender.
     */
    function makeRepayment(uint256 agreementId) external payable nonReentrant {
        LoanAgreement storage a = agreements[agreementId];
        require(a.customer == msg.sender,       "Not your loan");
        require(a.status == LoanStatus.ACTIVE,  "Loan not active");
        require(msg.value == a.monthlyPayment,  "Send exact monthly payment");

        a.amountRepaid   += msg.value;
        a.nextPaymentDue  = block.timestamp + PAYMENT_INTERVAL;

        (bool ok, ) = payable(a.lender).call{value: msg.value}("");
        require(ok, "Payment to lender failed");

        uint256 remaining = a.totalRepayment > a.amountRepaid
            ? a.totalRepayment - a.amountRepaid
            : 0;

        emit RepaymentMade(agreementId, msg.value, remaining);

        if (a.amountRepaid >= a.totalRepayment) {
            a.status = LoanStatus.COMPLETED;
            emit LoanCompleted(agreementId);
        }
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Lender — Default Declaration
    // ──────────────────────────────────────────────────────────────────────────

    /**
     * @notice Lender declares a loan defaulted after grace period expires.
     * @dev Equivalent to a time-locked contract: OP_CHECKLOCKTIMEVERIFY.
     */
    function declareDefault(uint256 agreementId) external {
        LoanAgreement storage a = agreements[agreementId];
        require(a.lender == msg.sender,        "Only assigned lender");
        require(a.status == LoanStatus.ACTIVE, "Loan not active");
        require(block.timestamp > a.nextPaymentDue + GRACE_PERIOD,
                "Grace period has not expired yet");

        a.status = LoanStatus.DEFAULTED;
        emit LoanDefaulted(agreementId);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Cancel (PENDING only)
    // ──────────────────────────────────────────────────────────────────────────

    /**
     * @notice Cancel a PENDING loan application; refunds customer's down payment.
     * @dev Only the customer or lender can cancel before funding.
     */
    function cancelLoan(uint256 agreementId) external nonReentrant {
        LoanAgreement storage a = agreements[agreementId];
        require(
            msg.sender == a.customer || msg.sender == a.lender,
            "Not a party"
        );
        require(a.status == LoanStatus.PENDING, "Can only cancel PENDING loans");

        a.status = LoanStatus.CANCELLED;
        vehicles[a.vehicleId].available = true;
        totalEscrow -= a.downPayment;

        (bool ok, ) = payable(a.customer).call{value: a.downPayment}("");
        require(ok, "Down payment refund failed");

        emit LoanCancelled(agreementId);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // View Helpers
    // ──────────────────────────────────────────────────────────────────────────

    function getVehicleCount()   external view returns (uint256) { return _vehicleCounter;   }
    function getOfferCount()     external view returns (uint256) { return _offerCounter;     }
    function getAgreementCount() external view returns (uint256) { return _agreementCounter; }

    function getAllVehicleIds()   external view returns (uint256[] memory) { return allVehicleIds;   }
    function getAllOfferIds()     external view returns (uint256[] memory) { return allOfferIds;     }
    function getAllAgreementIds() external view returns (uint256[] memory) { return allAgreementIds; }

    function getDealerVehicles(address dealer)    external view returns (uint256[] memory) { return dealerVehicles[dealer]; }
    function getLenderOffers(address lender)      external view returns (uint256[] memory) { return lenderOffers[lender];  }
    function getCustomerLoans(address customer)   external view returns (uint256[] memory) { return customerLoans[customer]; }

    /// @notice Days overdue on the next payment (0 if not yet due or not active).
    function daysOverdue(uint256 agreementId) external view returns (uint256) {
        LoanAgreement storage a = agreements[agreementId];
        if (a.status != LoanStatus.ACTIVE) return 0;
        if (block.timestamp <= a.nextPaymentDue) return 0;
        return (block.timestamp - a.nextPaymentDue) / 1 days;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Admin
    // ──────────────────────────────────────────────────────────────────────────

    function setPlatformFee(uint256 feeBps) external onlyOwner {
        require(feeBps <= 500, "Max 5 %");
        platformFeeBps = feeBps;
    }

    /// @notice Withdraw accumulated platform fees (balance minus escrowed funds).
    function withdrawFees() external onlyOwner nonReentrant {
        uint256 fees = address(this).balance - totalEscrow;
        require(fees > 0, "No fees to withdraw");
        (bool ok, ) = payable(owner()).call{value: fees}("");
        require(ok, "Withdrawal failed");
    }

    receive() external payable {}
}
