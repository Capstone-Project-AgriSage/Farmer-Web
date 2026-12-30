export type AddressType = 'HOME' | 'FARM' | 'OTHER'

export interface AddressRequest {
  recipientName: string;
  recipientPhone: string;
  addressLine: string;
  province: string;
  ward?: string | null;
  district?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  addressType: AddressType;
  isDefault?: boolean;
}

export interface AddressResponse extends Required<Omit<AddressRequest, 'isDefault'>> {
  id: string;
  isDefault: boolean;
  createdAt: string;
}

export interface FarmerProfile {
  farmerProfileId: string;
  userId: string;
  fullName: string;
  phoneNumber: string | null;
  email: string | null;
  dateOfBirth: string | null;
  gender: 'MALE' | 'FEMALE' | 'OTHER' | null;
  customerGroup: { id: string; code: string; name: string } | null;
  createdAt: string;
}

export interface CartItem {
  id: string;
  storeProductId: string;
  productPackagingId: string;
  sku: string;
  productName: string;
  packagingName: string;
  imageUrl: string | null;
  quantity: number;
  unitPrice: number | null;
  lineTotalAmount: number | null;
  isAvailable: boolean;
  unavailableReason: 'NOT_SELLABLE' | 'NO_PRICE' | null;
  // Stock of an available line (2026-12-06); null for an unavailable line or an older API. Nothing is reserved.
  stockStatus?: 'ENOUGH' | 'NOT_ENOUGH' | 'OUT_OF_STOCK' | null;
  // The server's Vietnamese note for a short line, e.g. "Cửa hàng chỉ còn đủ 2 Hộp 6 chai."
  stockNote?: string | null;
  availableQuantity?: number | null;
}

// An available line the store cannot cover: checkout refuses it until it is lowered or removed.
export const isShortOfStock = (item: Pick<CartItem, 'isAvailable' | 'stockStatus' | 'availableQuantity' | 'quantity'>): boolean =>
  item.isAvailable && ((item.availableQuantity != null && item.quantity > item.availableQuantity) || (item.stockStatus != null && item.stockStatus !== 'ENOUGH'))

export interface Cart {
  id: string | null;
  items: CartItem[];
  subtotalAmount: number;
  priceListId: string | null;
}

export interface CheckoutRequest {
  source: 'FARMER_WEB' | 'FARMER_MOBILE';
  settlementType: 'FULL_PAYMENT' | 'CREDIT' | 'COD';
  fulfillmentType: 'PICKUP' | 'DELIVERY';
  addressId?: string | null;
  deliveryAddress?: Omit<AddressRequest, 'addressType' | 'isDefault'> | null;
  note?: string | null;
  /** CREDIT only: how it will be paid, from the quote the farmer saw and agreed to. */
  creditPlan?: CreditPlanChoice | null;
}

export type CreditPlanType = 'END_OF_MONTH' | 'INSTALLMENTS' | 'SEASON_END'

export interface CreditPlanChoice {
  plan: CreditPlanType;
  installments?: number;
  termsAccepted: boolean;
  /** Of the quote shown; the server refuses the order (TERMS_CHANGED) when the store's terms are no longer these. */
  termsKey: string;
}

export interface CreditPayment {
  number: number;
  dueDate: string;
  principal: number;
  interest: number;
  total: number;
}

export interface CreditPlanOption {
  plan: CreditPlanType;
  installments: number;
  available: boolean;
  unavailableReason: 'AMOUNT_TOO_SMALL' | 'NO_OPEN_SEASON' | null;
  totalInterest: number;
  totalAmount: number;
  payments: CreditPayment[];
  season?: SeasonRef | null;
}

/** POST /api/me/credit-plans/quote: payments as if the goods were received today and everything is paid on time. */
export interface CreditPlanQuote {
  amount: number;
  receivedOn: string;
  interestFreeMonths: number;
  monthlyInterestRate: number;
  overdueMonthlyRate: number;
  minInstallmentPrincipal: number;
  termsKey: string;
  eligible: boolean;
  reasonCode: string;
  availableCredit: number;
  overdueAmount: number;
  /** New credit is refused once a debt is more than this many days overdue. */
  cutoffDay?: number
  overdueCreditBlockDays?: number;
  plans: CreditPlanOption[];
}

/** The plan an order was accepted with. `payments` is empty once goods were received: the debts are the schedule then. */
export interface OrderCreditPlan {
  plan: CreditPlanType;
  installments: number;
  interestFreeMonths: number;
  monthlyInterestRate: number;
  overdueMonthlyRate: number;
  acceptedAt: string;
  payments: CreditPayment[];
}

/** The three outstanding parts add up to outstandingAmount. planType null: a debt that bears no interest. */
export interface DebtInterestInfo {
  planType: CreditPlanType | null;
  installmentNumber: number;
  installmentCount: number;
  receivedOn: string | null;
  principalOutstanding: number;
  interestOutstanding: number;
  overdueInterestOutstanding: number;
  /** All interest added so far, paid or not. */
  interestAmount: number;
  overdueInterestAmount: number;
  /** Not owed yet: what this payment will still get by its due date when everything is paid on time. */
  upcomingInterest?: number;
}

/** A farmer's request to extend one debt entry; the store answers by extending it (APPROVED) or rejecting it with a note.
 * CLOSED: nothing was owed any more (paid, returned, reduced or written off), so the request closed by itself. */
export interface DebtExtensionRequest {
  id: string;
  debtEntryId: string;
  entryNumber: string;
  outstandingAmount: number;
  dueDate: string;
  reasonCode: string;
  note: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CLOSED';
  requestedAt: string;
  decidedAt: string | null;
  decisionNote: string | null;
}

export interface PayOsPaymentRequest {
  paymentContext: 'ORDER_PAYMENT' | 'DEBT_REPAYMENT';
  orderId?: string | null;
  amount?: number | null;
  /** DEBT_REPAYMENT only: the debt entries the farmer chose to pay; the amounts must add up to `amount`. Omitted = oldest due date first. */
  expectedVersion?: number;
  allocations?: { debtEntryId: string; amount: number }[];
}

export interface PayOsPaymentResponse {
  paymentId: string;
  paymentNumber: string;
  amount: number;
  checkoutUrl: string;
  qrCode: string | null;
  providerOrderCode: number;
  expiresAt: string | null;
  status: PaymentStatus;
}

export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'CANCELLED' | 'PARTIALLY_REFUNDED' | 'REFUNDED'

export type OrderStatus = 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'OUT_FOR_DELIVERY' | 'PREPARING' | 'READY_FOR_FULFILLMENT' | 'PARTIALLY_FULFILLED' | 'COMPLETED' | 'CANCELLED' | 'PARTIALLY_CANCELLED'

export type SettlementType = 'FULL_PAYMENT' | 'CREDIT' | 'COD'
export type FulfillmentType = 'PICKUP' | 'DELIVERY'

export interface DeliveryAddressResponse {
  recipientName: string | null;
  recipientPhone: string | null;
  addressLine: string | null;
  ward: string | null;
  district: string | null;
  province: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface OrderItemResponse {
  id: string;
  storeProductId: string;
  productPackagingId: string;
  sku: string | null;
  productName: string;
  packagingName: string;
  quantity: number;
  conversionToBase: number;
  baseQuantity: number;
  unitPrice: number;
  lineTotalAmount: number;
  fulfilledBaseQuantity: number;
  cancelledBaseQuantity: number;
  remainingBaseQuantity: number;
  status: string | null;
}

export interface OrderResponse {
  id: string;
  orderNumber: string;
  source: string;
  settlementType: SettlementType;
  fulfillmentType: FulfillmentType;
  status: OrderStatus;
  deliveryAddress: DeliveryAddressResponse | null;
  subtotalAmount: number;
  totalAmount: number;
  note: string | null;
  createdAt: string;
  confirmedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  items: OrderItemResponse[];
  creditPlan?: OrderCreditPlan | null;
}

/** Row of GET /api/me/orders — summary only, the lines come with the single-order call. */
export interface OrderListItem {
  id: string;
  orderNumber: string;
  settlementType: SettlementType;
  fulfillmentType: FulfillmentType;
  status: OrderStatus;
  totalAmount: number;
  itemCount: number;
  createdAt: string;
  confirmedAt: string | null;
}

export interface PaymentListItem {
  id: string;
  paymentNumber: string;
  paymentContext: string;
  paymentMethod: string;
  amount: number;
  status: PaymentStatus;
  payerName: string | null;
  confirmedAt: string | null;
  initiatedAt: string;
}

export interface RefundResponse {
  id: string;
  refundNumber: string;
  refundMethod: string | null;
  amount: number;
  status: string;
  requestedAt: string;
  completedAt: string | null;
}

export interface OrderPaymentSummary {
  orderId: string;
  orderTotal: number;
  paidAmount: number;
  remainingToPay: number;
  payments: PaymentListItem[];
  refunds: RefundResponse[];
}

/** GET /api/me/payments/{id} and POST /api/payments/{id}/sync. */
export interface PaymentResponse {
  id: string;
  paymentNumber: string;
  paymentMethod: string;
  amount: number;
  status: PaymentStatus;
  checkoutUrl: string | null;
  providerOrderCode: number | null;
  confirmedAt: string | null;
  allocations: { orderId: string | null; orderNumber: string | null; allocatedAmount: number }[] | null;
}

export type DeliveryStatus = 'DRAFT' | 'ASSIGNED' | 'OUT_FOR_DELIVERY' | 'PARTIALLY_DELIVERED' | 'RETRY_PENDING' | 'DELIVERED' | 'CANCELLED'
export type DeliveryAttemptStatus = 'IN_PROGRESS' | 'SUCCESS' | 'PARTIAL_SUCCESS' | 'FAILED' | 'CANCELLED'

/** One position of the driver's phone (FLOW_2 §9a). */
export interface TrackPoint {
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  recordedAt: string;
}

/** GET /api/me/orders/{orderId}/deliveries/{deliveryId}/tracking: the driver while the trip runs, nothing after. */
export interface MyDeliveryTracking {
  deliveryId: string;
  deliveryNumber: string;
  status: DeliveryStatus;
  inProgress: boolean;
  attemptNumber: number | null;
  startedAt: string | null;
  driver: { fullName: string | null; phoneNumber: string | null } | null;
  /** The delivery address; null when it has no coordinates. */
  destination: { latitude: number; longitude: number } | null;
  lastPoint: TrackPoint | null;
  trail: TrackPoint[];
}

export interface MyDeliveryAttempt {
  attemptNumber: number;
  status: DeliveryAttemptStatus;
  startedAt: string;
  completedAt: string | null;
  receiverName: string | null;
  proofImageUrl: string | null;
  failureReasonCode: string | null;
}

export interface MyDelivery {
  id: string;
  deliveryNumber: string;
  status: DeliveryStatus;
  scheduledAt: string | null;
  dispatchedAt: string | null;
  completedAt: string | null;
  assignedTo: { fullName: string | null; phoneNumber: string | null } | null;
  items: {
    orderItemId: string;
    productName: string;
    packagingName: string;
    plannedQuantity: number;
    deliveredQuantity: number;
    remainingQuantity: number;
  }[];
  attempts: MyDeliveryAttempt[];
}

export interface MyCreditSummary {
  capacity?: { usedCredit: number; purchasableCredit: number; blockReason?: string | null }
  status: string | null;
  creditLimit: number;
  availableCredit: number;
  outstandingReceivable: number;
  /** Credit held for orders that are placed on credit but not delivered yet. */
  reservedCredit: number;
  paymentTermDays: number | null;
}

export type DebtEntryStatus = 'OPEN' | 'PARTIALLY_PAID' | 'PAID' | 'DISPUTED' | 'ADJUSTED' | 'CANCELLED'

// Debt by crop season (FE_GUIDE_FLOW_3 §3.2): each entry has an origin season (never changes) and a collection season (moves when
// the store extends the due date).
export type DueState = 'NOT_DUE' | 'DUE_SOON' | 'OVERDUE'
export type DueRule = 'SEASON' | 'CAPPED' | 'TERM_DAYS' | 'MANUAL' | 'NONE'
export interface SeasonRef { id: string; code: string; name: string }

/** Debt grouped by (collection season, due date). A null season means the due date follows the credit tier. */
export interface DebtGroup {
  collectionSeason: SeasonRef | null;
  dueDate: string;
  outstandingAmount: number;
  entryCount: number;
  dueState: DueState;
}

export interface DebtAccount {
  id: string;
  status: string;
  currentBalance: number;
  overdueAmount: number;
  openEntryCount: number;
  oldestDueDate: string | null;
  lastTransactionAt: string | null;
  groups?: DebtGroup[];
}

export interface DebtEntryListItem {
  id: string;
  entryNumber: string;
  sourceType: string;
  orderNumber: string | null;
  originalAmount: number;
  totalPaid: number;
  /** Returns, reductions and write-offs: originalAmount + interest = totalPaid + reducedAmount + outstandingAmount (absent on an older API). */
  reducedAmount?: number;
  outstandingAmount: number;
  dueDate: string;
  isOverdue: boolean;
  overdueDays: number;
  status: DebtEntryStatus;
  createdAt: string;
  originSeason?: SeasonRef | null;
  collectionSeason?: SeasonRef | null;
  /** The due date when the debt was recorded; extensions move dueDate, not this. */
  originalDueDate?: string;
  rolloverCount?: number;
  isRolledOver?: boolean;
  /** null once the entry is fully paid. */
  dueState?: DueState | null;
  interest?: DebtInterestInfo | null;
}

/** What paying `amount` on one entry today does: interest first, then principal, and how much monthly interest the
 * purchase then no longer gets by its due dates (0 for END_OF_MONTH, which has no interest before its due date). */
export interface DebtPrepayPreview {
  remainingTotal: number;
  remainingInterest: number;
  remainingPrincipal: number;
  entryId: string;
  amount: number;
  toInterest: number;
  toPrincipal: number;
  upcomingInterestBefore: number;
  upcomingInterestAfter: number;
  interestSaved: number;
}

export interface DebtTransaction {
  id: string;
  transactionType: string;
  amountDelta: number;
  balanceAfter: number;
  occurredAt: string;
  status: string;
  note: string | null;
}

export interface DebtEntryAction {
  id: string;
  actionType: string;
  reason: string;
  adjustmentAmount: number | null;
  oldDueDate: string | null;
  newDueDate: string | null;
  createdAt: string;
  /** Why the store changed the debt; null on changes made before reason codes existed. */
  reasonCode?: string | null;
}

/** GET /api/me/crop-seasons/current: the season a credit order placed today would belong to. Only an estimate. */
export interface MyCurrentSeason {
  cropSeasonId: string | null;
  code: string | null;
  name: string | null;
  harvestStart: string | null;
  harvestEnd: string | null;
  expectedDueDate: string | null;
  dueRule: DueRule;
  termDays: number | null;
  isEstimate: boolean;
}

export interface DebtEntryDetail extends DebtEntryListItem {
  orderId: string | null;
  fulfillmentValue: number;
  prepaymentAppliedAmount: number;
  actions: DebtEntryAction[];
  transactions: DebtTransaction[];
}

export interface AllocationPreview {
  accountVersion?: number;
  toOverdueInterest?: number;
  toPrincipal?: number
  toInterest?: number
  interestSaved?: number
  amount: number;
  allocations: { debtEntryId: string; entryNumber: string; dueDate: string; outstandingAmount: number; allocatedAmount: number }[];
  unallocatedAmount: number;
}

export interface CatalogProductListItem {
  id: string;
  sku: string | null;
  name: string;
  imageUrl: string | null;
  categoryId: string;
  categoryName: string | null;
  brandName: string | null;
  fromPrice: number | null;
}

export interface CatalogPackaging {
  availableQuantity?: number;
  id: string;
  unitName: string | null;
  symbol: string | null;
  packagingName: string | null;
  conversionToBase: number;
  isBaseUnit: boolean;
  price: number | null;
}

export interface CatalogProduct {
  id: string;
  sku: string | null;
  name: string;
  description: string | null;
  usageInstructions: string | null;
  imageUrl: string | null;
  categoryId: string;
  categoryName: string | null;
  brandName: string | null;
  packagings: CatalogPackaging[];
  ingredients: { name: string | null; concentration: string | null }[];
}

export interface CatalogCategory {
  id: string;
  name: string;
  displayOrder: number;
  isActive: boolean;
  children: CatalogCategory[];
}

export interface PagedResult<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// ---- AI diagnosis (/api/me/diagnosis-cases, AI_DIAGNOSIS.md 2.0) ----
// No store review since 2026-10-21: the farmer sees the AI result at once. The API never returns a probability.

export type DiagnosisCaseStatus =
  | 'SUBMITTED' | 'PROCESSING' | 'AI_COMPLETED' | 'UNDER_REVIEW' | 'VERIFIED' | 'INCONCLUSIVE' | 'FAILED' | 'CANCELLED'

/** CONFIDENT: treatments and products. UNCERTAIN: no chemical treatment, no product. VERIFIED: an old case a store reviewed. */
export type DiagnosisCertainty = 'CONFIDENT' | 'UNCERTAIN' | 'VERIFIED'

export interface DiagnosisDisease {
  id: string;
  code: string;
  name: string;
  isHealthy: boolean;
  symptoms: string | null;
  prevention: string | null;
}

export interface DiagnosisImage {
  id: string;
  /** Signed URL, valid until expiresAt (about an hour). */
  imageUrl: string;
  expiresAt: string;
  isPrimary: boolean;
  fileName: string | null;
  uploadedAt: string;
}

export interface DiagnosisTreatment {
  id: string;
  type: 'CULTURAL' | 'CHEMICAL' | 'PREVENTIVE' | 'OTHER' | string;
  title: string;
  instructions: string;
  precautions: string | null;
  rankOrder: number;
  reason: string | null;
  activeIngredientName?: string | null;
}

/** A sellable product of the store; storeProductId is the catalog id (/products/:id). No price here. */
export interface DiagnosisProduct {
  storeProductId: string;
  productId: string;
  name: string;
  sku: string;
  imageUrl: string | null;
  reason: string | null;
  rankOrder: number;
}

export interface DiagnosisResult {
  disease: DiagnosisDisease;
  /** Only on an old VERIFIED case. */
  reviewerComment: string | null;
  treatments: DiagnosisTreatment[];
  products: DiagnosisProduct[];
  certainty: DiagnosisCertainty;
  /** RETAKE_PHOTO_OR_ASK_STORE when the AI is not sure; PHOTO_NOT_RECOGNIZED when it barely leans to any class (D20). */
  hint: string | null;
  /** A second disease named with an UNCERTAIN guess ("A hoặc B", D20); absent on an older server. */
  alternative?: { code: string; name: string } | null;
}

export interface DiagnosisInconclusive {
  comment: string | null;
  hint: string;
}

export interface MyDiagnosisCase {
  id: string;
  caseNumber: string;
  status: DiagnosisCaseStatus;
  submittedAt: string;
  completedAt: string | null;
  farmerNote: string | null;
  image: DiagnosisImage | null;
  result: DiagnosisResult | null;
  inconclusive: DiagnosisInconclusive | null;
  /** The AI failed (or the case stalled): the farmer may run it again. */
  canRetry: boolean;
  /** The crop chosen before the photo (AI_DIAGNOSIS.md 2.2); absent on an older server, read as rice. */
  cropType?: string;
  cropName?: string;
}

export interface MyDiagnosisCaseListItem {
  id: string;
  caseNumber: string;
  status: DiagnosisCaseStatus;
  submittedAt: string;
  completedAt: string | null;
  diseaseCode: string | null;
  diseaseName: string | null;
  certainty: DiagnosisCertainty | null;
  cropType?: string;
  cropName?: string;
  /** As on DiagnosisResult (D20); absent on an older server. */
  hint?: string | null;
  alternativeDiseaseCode?: string | null;
  alternativeDiseaseName?: string | null;
}

export interface DebtStatementBalance {
  principal: number;
  interest: number;
  overdueInterest: number;
  total: number;
}

export interface DebtStatementLine {
  date: string;
  kind: 'PURCHASE' | 'MANUAL_DEBT' | 'INTEREST' | 'OVERDUE_INTEREST' | 'PAYMENT' | 'RETURN' | 'REDUCTION';
  reference: string | null;
  detail: string | null;
  increase: number;
  decrease: number;
  balance: number;
}

/** FLOW_3 §8l: opening + increases - decreases = closing. */
export interface DebtStatement {
  fromDate: string;
  toDate: string;
  generatedAt: string;
  store: { name: string; phoneNumber: string | null; address: string | null };
  customer: { name: string; phoneNumber: string | null; address: string | null };
  opening: DebtStatementBalance;
  lines: DebtStatementLine[];
  totals: { purchases: number; interest: number; overdueInterest: number; payments: number; returns: number; reductions: number };
  closing: DebtStatementBalance;
  openEntries: { debtEntryId: string; entryNumber: string; orderNumber: string | null; dueDate: string; overdueDays: number; principal: number; interest: number; overdueInterest: number; total: number }[];
  overdueAmount: number;
}
