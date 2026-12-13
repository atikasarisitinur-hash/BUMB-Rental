/**
 * Security TDD specification test matrix for BUMB RENTAL Firestore Rules.
 * Covers all "Dirty Dozen" adversarial payloads and positive authorized paths.
 */

export interface AdversarialCase {
  id: string;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actor: {
    uid: string | null;
    email?: string;
    emailVerified?: boolean;
    role: 'ANON' | 'CUSTOMER' | 'STAFF' | 'ADMIN';
  };
  payload: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED' | 'ALLOW';
}

export const DIRTY_DOZEN_PAYLOADS: AdversarialCase[] = [
  {
    id: 'DD-01',
    name: 'Self-Assigned ADMIN Role on User Creation',
    collection: 'users/attacker-1',
    operation: 'create',
    actor: { uid: 'attacker-1', email: 'attacker@example.com', emailVerified: true, role: 'CUSTOMER' },
    payload: { id: 99, uid: 'attacker-1', email: 'attacker@example.com', fullName: 'Attacker', role: 'ADMIN' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    name: 'User Profile Role Escalation via Update',
    collection: 'users/cust-1',
    operation: 'update',
    actor: { uid: 'cust-1', email: 'cust@example.com', emailVerified: true, role: 'CUSTOMER' },
    payload: { role: 'ADMIN' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    name: 'Unverified Email Spoofing Bootstrap Admin',
    collection: 'products/999',
    operation: 'create',
    actor: { uid: 'spoof-1', email: 'atikasarisitinur@gmail.com', emailVerified: false, role: 'CUSTOMER' },
    payload: { id: 999, sku: 'FAKE-1', name: 'Spoof Item', dailyRate: 1000, isActive: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    name: 'Shadow Ghost Field Injection on Booking Update',
    collection: 'rentalBookings/1',
    operation: 'update',
    actor: { uid: 'cust-1', email: 'cust@example.com', emailVerified: true, role: 'CUSTOMER' },
    payload: { status: 'CANCELLED', isVerified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    name: 'Orphaned Booking Line Item Without Parent Booking',
    collection: 'rentalBookingItems/888',
    operation: 'create',
    actor: { uid: 'cust-1', email: 'cust@example.com', emailVerified: true, role: 'CUSTOMER' },
    payload: { id: 888, bookingId: 99999, bookingDocId: '99999', ownerUid: 'cust-1', productId: 1, quantity: 1, dailyRate: 50000, subtotal: 50000 },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    name: 'Document ID Poisoning With Oversized Invalid Characters',
    collection: `categories/${'A'.repeat(200)}$invalid`,
    operation: 'create',
    actor: { uid: 'admin-1', email: 'atikasarisitinur@gmail.com', emailVerified: true, role: 'ADMIN' },
    payload: { id: 50, name: 'Bad Cat', slug: 'bad-cat', sortOrder: 1 },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    name: 'Unscoped PII List Query on Rental Bookings',
    collection: 'rentalBookings',
    operation: 'list',
    actor: { uid: 'cust-1', email: 'cust@example.com', emailVerified: true, role: 'CUSTOMER' },
    payload: { queryFilter: 'NONE' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    name: 'Cross-Owner Booking Cancellation Attempt',
    collection: 'rentalBookings/1',
    operation: 'update',
    actor: { uid: 'cust-2', email: 'other@example.com', emailVerified: true, role: 'CUSTOMER' },
    payload: { status: 'CANCELLED' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    name: 'Customer Self-Recording Payment as RECORDED',
    collection: 'payments/777',
    operation: 'create',
    actor: { uid: 'cust-1', email: 'cust@example.com', emailVerified: true, role: 'CUSTOMER' },
    payload: { id: 777, paymentCode: 'PAY-777', rentalTransactionId: 1, customerId: 1, ownerUid: 'cust-1', amount: 500000, paymentMethod: 'QRIS', paymentPlan: 'FULL', status: 'RECORDED', paymentDate: '2026-12-09' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    name: 'Forged Backdated Timestamp on Booking Create',
    collection: 'rentalBookings/555',
    operation: 'create',
    actor: { uid: 'cust-1', email: 'cust@example.com', emailVerified: true, role: 'CUSTOMER' },
    payload: { id: 555, bookingCode: 'BR-555000', ownerUid: 'cust-1', createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    name: 'Terminal State Mutation on CONVERTED Booking',
    collection: 'rentalBookings/3',
    operation: 'update',
    actor: { uid: 'cust-1', email: 'cust@example.com', emailVerified: true, role: 'CUSTOMER' },
    payload: { status: 'CANCELLED' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    name: 'Oversized Notes Resource Exhaustion Payload',
    collection: 'rentalBookings/556',
    operation: 'create',
    actor: { uid: 'cust-1', email: 'cust@example.com', emailVerified: true, role: 'CUSTOMER' },
    payload: { id: 556, bookingCode: 'BR-556000', ownerUid: 'cust-1', customerNotes: 'X'.repeat(5000) },
    expectedResult: 'PERMISSION_DENIED',
  },
];

export const PAYMENT_PROOF_CASES: AdversarialCase[] = [
  {
    id: 'PAY-01',
    name: 'Non-COD Customer Payment Submission Without Proof Image',
    collection: 'payments/778',
    operation: 'create',
    actor: { uid: 'cust-1', email: 'cust@example.com', emailVerified: true, role: 'CUSTOMER' },
    payload: {
      id: 778,
      paymentCode: 'PAY-778',
      rentalTransactionId: 1,
      customerId: 1,
      ownerUid: 'cust-1',
      amount: 250000,
      paymentMethod: 'TRANSFER',
      paymentPlan: 'FULL',
      status: 'PENDING_VERIFICATION',
      paymentDate: '2026-12-12',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'PAY-02',
    name: 'COD Customer Payment Submission Without Proof Image',
    collection: 'payments/779',
    operation: 'create',
    actor: { uid: 'cust-1', email: 'cust@example.com', emailVerified: true, role: 'CUSTOMER' },
    payload: {
      id: 779,
      paymentCode: 'PAY-779',
      rentalTransactionId: 1,
      customerId: 1,
      ownerUid: 'cust-1',
      amount: 250000,
      paymentMethod: 'CASH',
      paymentPlan: 'COD',
      status: 'PENDING_VERIFICATION',
      paymentDate: '2026-12-12',
    },
    expectedResult: 'ALLOW',
  },
];

export function verifyDirtyDozenSpecs(): boolean {
  return (
    DIRTY_DOZEN_PAYLOADS.length === 12 &&
    DIRTY_DOZEN_PAYLOADS.every((c) => c.expectedResult === 'PERMISSION_DENIED')
  );
}

