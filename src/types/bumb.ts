export type UserRole = 'ADMIN' | 'STAFF' | 'CUSTOMER';

export const ALLOWED_ADMIN_EMAILS = [
  'atikasarisitinur@gmail.com',
  'teaterbuih19802@gmail.com',
  'aksespaknana@gmail.com',
] as const;

export function isAuthorizedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return (ALLOWED_ADMIN_EMAILS as readonly string[]).includes(email.trim().toLowerCase());
}

export function isAuthorizedAdminUser(
  user?: { email?: string | null; role?: UserRole | string | null } | null
): boolean {
  return Boolean(user && user.role === 'ADMIN' && isAuthorizedAdminEmail(user.email));
}

export interface AppUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  phone: string | null;
  organizationName: string | null;
  avatarUrl: string | null;
  role: UserRole;
}

export interface Category {
  id: number;
  organizationId?: number;
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
  productCount?: number;
}

export type CatalogCategory = Category;

export interface ProductInventorySummary {
  id?: number;
  organizationId?: number;
  productId?: number;
  assetCode: string;
  location: string;
  totalQuantity: number;
  availableQuantity: number;
  rentedQuantity?: number;
  maintenanceQuantity?: number;
  damagedQuantity?: number;
  unavailableQuantity?: number;
  lowStockThreshold?: number;
  physicalCondition: string;
  availabilityStatus: string;
  notes?: string | null;
}

export interface InventoryStatusSummary extends ProductInventorySummary {
  id: number;
  productId: number;
  rentedQuantity: number;
  maintenanceQuantity: number;
  damagedQuantity: number;
  lowStockThreshold: number;
}

export interface CatalogProduct {
  id: number;
  organizationId?: number;
  categoryId: number;
  categoryName: string;
  categorySlug: string;
  sku: string;
  name: string;
  slug: string;
  description: string;
  sizeSpec: string | null;
  materialNote: string | null;
  dailyRate: number;
  depositAmount: number;
  imageUrl: string | null;
  isActive: boolean;
  inventory: ProductInventorySummary | null;
}

export interface BookingDraftItem {
  product: CatalogProduct;
  quantity: number;
}

export interface AvailabilityResultItem {
  productId: number;
  sku: string;
  productName: string;
  requestedQty: number;
  totalQuantity: number;
  usableStock: number;
  reservedByApprovedBookings: number;
  reservedByRentals: number;
  pendingBookingRequested: number;
  availableForDates: number;
  isAvailable: boolean;
  conflictReason?: string;
}

export interface SopRule {
  id: string;
  code: string;
  title: string;
  description: string;
}

export interface RentalPolicy {
  id: number;
  organizationId?: number;
  title: string;
  summary: string;
  pickupLeadDays: number;
  returnGraceDays: number;
  identityCardRequired: boolean;
  identityRuleText: string;
  minDpPercent: number;
  lateFeePerDay: number;
  lateFeeRuleText: string;
  damagePolicyText: string;
  paymentInstructions: string;
  qrisImageUrl?: string | null;
  qrisLabel?: string;
  bankAccountInfo?: string;
  codEnabled?: boolean;
  codRuleText?: string;
  rulesJson: SopRule[];
  updatedAt?: string;
}

export type CouponDiscountType = 'PERCENT' | 'FIXED';

export interface DiscountCoupon {
  id: number;
  organizationId?: number;
  code: string;
  title: string;
  description?: string | null;
  audienceNote?: string | null;
  discountType: CouponDiscountType;
  discountValue: number;
  maxDiscountAmount?: number | null;
  minSubtotal: number;
  maxUses?: number | null;
  usedCount: number;
  validFrom?: string | null;
  validUntil?: string | null;
  isActive: boolean;
  createdByUid?: string | null;
  createdAt?: string;
  updatedAt?: string;
}
