import { getApiBaseUrl } from '@/lib/api-base-url';

export class ApiError extends Error {
  status: number
  code?: string
  recoveryExpiresAt?: string

  constructor(
    message: string,
    status: number,
    extras?: { code?: string; recoveryExpiresAt?: string },
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = extras?.code
    this.recoveryExpiresAt = extras?.recoveryExpiresAt
  }
}

// API Configuration and Utilities

// Get auth token from localStorage
const getAuthToken = () => {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('token');
  }
  return null;
};

// Dev mode logger — set by DevModeProvider
let _devLogger: ((log: any) => void) | null = null
export function setDevLogger(fn: ((log: any) => void) | null) { _devLogger = fn }

// API request wrapper with auth
async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getAuthToken();
  const url = `${getApiBaseUrl()}${endpoint}`;
  const method = (options.method || 'GET').toUpperCase();
  const bodyStr = options.body ? String(options.body) : undefined;

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
    ...options.headers,
  };

  const start = Date.now();
  let status: number | undefined;

  try {
    const response = await fetch(url, { ...options, headers });
    status = response.status;
    const duration = Date.now() - start;

    // Log to dev mode if active
    if (_devLogger && typeof window !== 'undefined' && localStorage.getItem('dev_mode_enabled') === 'true') {
      const parts = [`curl -X ${method} '${url}'`, `  -H 'Content-Type: application/json'`];
      if (token) parts.push(`  -H 'Authorization: Bearer ${token}'`);
      if (bodyStr && bodyStr !== '{}') parts.push(`  -d '${bodyStr}'`);
      _devLogger({
        id: Math.random().toString(36).slice(2),
        timestamp: new Date().toLocaleTimeString(),
        method, url, body: bodyStr, status, duration,
        curl: parts.join(' \\\n'),
      });
    }

    if (!response.ok) {
      let errorMessage = `HTTP ${response.status}`;
      let code: string | undefined;
      let recoveryExpiresAt: string | undefined;
      try {
        const contentType = response.headers.get('content-type');
        if (contentType && contentType.includes('application/json')) {
          const error = await response.json();
          const raw = error.message ?? error.error;
          errorMessage = Array.isArray(raw) ? raw.filter(Boolean).join(', ') : (raw || errorMessage);
          code = typeof error.code === 'string' ? error.code : undefined;
          recoveryExpiresAt = typeof error.recoveryExpiresAt === 'string' ? error.recoveryExpiresAt : undefined;
        } else {
          const text = await response.text();
          errorMessage = text || errorMessage;
        }
      } catch (e) { }
      throw new ApiError(errorMessage, response.status, { code, recoveryExpiresAt });
    }

    const contentType = response.headers.get('content-type');
    if (!contentType || !contentType.includes('application/json')) {
      return undefined as T;
    }
    const text = await response.text();
    if (!text || text.trim() === '') return undefined as T;
    return JSON.parse(text);
  } catch (err) {
    // Log failed requests too
    if (_devLogger && typeof window !== 'undefined' && localStorage.getItem('dev_mode_enabled') === 'true') {
      const parts = [`curl -X ${method} '${url}'`, `  -H 'Content-Type: application/json'`];
      if (token) parts.push(`  -H 'Authorization: Bearer ${token}'`);
      if (bodyStr && bodyStr !== '{}') parts.push(`  -d '${bodyStr}'`);
      _devLogger({
        id: Math.random().toString(36).slice(2),
        timestamp: new Date().toLocaleTimeString(),
        method, url, body: bodyStr, status: status || 0, duration: Date.now() - start,
        curl: parts.join(' \\\n'),
      });
    }
    throw err;
  }
}

// Farmer Interface
export interface Farmer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  farmhouseName?: string;
  status: 'active' | 'inactive';
  notes?: string;
  openingBalance?: number;
  joinDate?: string;
  createdAt?: string;
  updatedAt?: string;
}

// Retailer Interface
export interface Retailer {
  id: string;
  name: string;
  ownerName?: string;
  phone: string;
  email?: string;
  address?: string;
  status: 'active' | 'inactive';
  notes?: string;
  openingBalance?: number;
  joinDate?: string;
  createdAt?: string;
  updatedAt?: string;
}

// Vehicle Interface
export interface Vehicle {
  id: string;
  vehicleNumber: string;
  vehicleType: string;
  driverName: string;
  phone: string;
  ownerName?: string;
  address?: string;
  totalCapacity?: string | number;
  petrolTankCapacity?: string;
  mileage?: string;
  joinDate: string;
  status: 'active' | 'inactive';
  note?: string;
  createdAt?: string;
  updatedAt?: string;
}

// User Interface
export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  status: 'active' | 'inactive';
  joinDate: string;
  lastLogin?: string;
  notes?: string;
  tenantId?: string;
  organizationId?: string;
  deletedAt?: string | null;
  recoveryExpiresAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

// Inventory Interface
export interface InventoryItem {
  id: number;
  itemType: string;
  itemName: string;
  quantity: number;
  unit: string;
  minimumStockLevel: number;
  currentStockLevel: number;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
  lastUpdated?: string;
}

// Sale Interface
export interface SalePayment {
  id?: string;
  paymentMode: string;
  amount: number;
}

export interface Sale {
  id: string;
  invoiceNumber: string;
  saleNo?: string;
  purchaseBillNo?: string;
  cageNo?: string;
  customerName: string;
  saleDate: string;
  saleMode: 'from_vehicle' | 'from_godown';
  productType: 'eggs' | 'meat' | 'chicks' | 'other';
  birdType?: string;
  quantity: number;
  unit?: string;
  unitPrice: number;
  totalAmount: number;
  transportCharges: number;
  loadingCharges: number;
  commission: number;
  otherCharges: number;
  weightShortage: number;
  weightShortageKg?: number;
  mortalityDeduction: number;
  otherDeduction: number;
  grossAmount: number;
  netAmount: number;
  paymentStatus: 'paid' | 'pending' | 'partial';
  amountReceived: number;
  notes?: string;
  retailerId?: string;
  saleAttachment?: string;
  payments?: SalePayment[];
  createdAt?: string;
  updatedAt?: string;
}

// Sale DTO for create/update (backend expects strings for numeric fields)
export interface CreateSaleDto {
  invoiceNumber: string;
  customerName: string;
  saleDate: string;
  saleMode: 'from_vehicle' | 'from_godown';
  productType: 'eggs' | 'meat' | 'chicks' | 'other';
  birdType?: string;
  quantity: string;
  unit?: string;
  unitPrice: string;
  transportCharges?: string;
  loadingCharges?: string;
  commission?: string;
  otherCharges?: string;
  weightShortage?: string;
  mortalityDeduction?: string;
  otherDeduction?: string;
  paymentStatus?: 'paid' | 'pending' | 'partial';
  amountReceived?: string;
  notes?: string;
  retailerId?: string;
}

export interface UpdateSaleDto extends Partial<CreateSaleDto> { }

// Expense Interface
export interface Expense {
  id: string;
  expenseDate: string;
  expenseOwner?: string;
  category?: 'feed' | 'labor' | 'medicine' | 'utilities' | 'equipment' | 'maintenance' | 'transportation' | 'other';
  categoryId?: number;
  expenseCategory?: {
    id: number;
    name: string;
    description?: string;
    isActive: boolean;
    isDefault: boolean;
  };
  description: string;
  amount: number;
  paymentMethod: 'cash' | 'bank_transfer' | 'check' | 'credit_card' | 'upi';
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

// Expense DTO for create/update (backend expects string for amount)
export interface CreateExpenseDto {
  expenseDate: string;
  expenseOwner?: string;
  categoryId?: number;
  category?: 'feed' | 'labor' | 'medicine' | 'utilities' | 'equipment' | 'maintenance' | 'transportation' | 'other';
  description: string;
  amount: string;
  paymentMethod: 'cash' | 'bank_transfer' | 'check' | 'credit_card' | 'upi';
  notes?: string;
}

export interface UpdateExpenseDto extends Partial<CreateExpenseDto> { }

// Purchase Order Interface
export interface PurchaseOrderItem {
  id?: string;
  itemName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  totalPrice: number;
}

export interface PurchaseOrderCage {
  id?: string;
  cageId?: string;
  birdType?: string;
  numberOfBirds: number;
  cageWeight: number;       // legacy alias
  purchaseWeight: number;   // actual field from backend
  godownInwardWeight?: number;
  godownSaleWeight?: number;
  status?: 'pending' | 'sold' | 'in_godown' | 'godown_sold' | 'on_vehicle';
  saleId?: string;          // set when cage is sold
  godownSaleId?: string;
  godownSaleBirds?: number;
  godownInwardId?: string;
  purchaseOrderId?: string;
  purchaseOrder?: { orderNumber?: string; birdType?: string; supplierName?: string };
}

// Purchase Order DTO Items (backend expects strings for quantity and unitCost)
export interface CreatePurchaseOrderItemDto {
  description: string;
  quantity: string;
  unit: string;
  unitCost: string;
}

export interface CreatePurchaseOrderCageDto {
  cageId?: string;
  birdType?: string;
  numberOfBirds: number;
  cageWeight: number;
}

export interface PurchaseOrderPayment {
  id?: string;
  paymentMode: string;
  amount: number;
}

export interface PurchaseOrder {
  id: string;
  orderNumber: string;
  supplierName: string;
  orderDate: string;
  dueDate?: string;
  status: 'pending' | 'received' | 'cancelled';
  farmerId?: string;
  farmerMobile?: string;
  farmLocation?: string;
  vehicleId?: string;
  birdType?: string;
  purchaseMode?: 'cage' | 'bulk';
  totalBirds?: number | null;
  remainingWeight?: number | null;
  remainingBirds?: number | null;
  totalWeight?: number;
  ratePerKg?: number;
  totalAmount: number;
  transportCharges?: number;
  otherCharges?: number;
  grossAmount?: number;
  netAmount?: number;
  purchasePaymentStatus?: 'paid' | 'pending' | 'partial';
  totalPaymentMade?: number;
  balanceAmount?: number;
  notes?: string;
  items: PurchaseOrderItem[];
  cages?: PurchaseOrderCage[];
  payments?: PurchaseOrderPayment[];
  invoiceAttachment?: string;
  createdAt?: string;
  updatedAt?: string;
}

// Purchase Order DTO for create/update (backend expects strings for numeric fields)
export interface CreatePurchaseOrderDto {
  orderNumber: string;
  supplierName: string;
  orderDate: string;
  dueDate?: string;
  status?: 'pending' | 'received' | 'cancelled';
  farmerId?: string;
  farmerMobile?: string;
  farmLocation?: string;
  vehicleId?: string;
  birdType?: string;
  purchaseMode?: 'cage' | 'bulk';
  totalBirds?: number;
  totalWeight?: string;
  ratePerKg?: string;
  notes?: string;
  transportCharges?: string;
  loadingCharges?: string;
  commission?: string;
  otherCharges?: string;
  weightShortage?: string;
  mortalityDeduction?: string;
  otherDeduction?: string;
  purchasePaymentStatus?: 'paid' | 'pending' | 'partial';
  advancePaid?: string;
  paymentMode?: string;
  totalPaymentMade?: string;
  invoiceAttachment?: string;
  items?: CreatePurchaseOrderItemDto[];
  cages?: CreatePurchaseOrderCageDto[];
}

export interface UpdatePurchaseOrderDto extends Partial<CreatePurchaseOrderDto> { }

// Settings Interface
export interface Setting {
  key: string;
  value: string;
  category?: string;
  description?: string;
  updatedAt?: string;
}

// Godown Interfaces
export interface GodownInward {
  id: string;
  entryDate: string;
  inwardNo?: string;
  purchaseInvoiceNo?: string;
  birdType?: string;
  supplierName?: string;
  vehicleId?: string;
  numberOfBirds: number;
  averageWeight?: number;
  actualWeight?: number;
  weightLoss?: number;
  totalWeight?: number;
  ratePerKg?: number;
  totalAmount?: number;
  notes?: string;
  cages?: GodownCage[];
  createdAt?: string;
  updatedAt?: string;
}

export interface GodownSale {
  id: string;
  saleDate: string;
  saleNo?: string;
  invoiceNumber?: string;
  birdType?: string;
  customerName: string;
  retailerId?: string;
  vehicleId?: string;
  numberOfBirds: number;
  averageWeight?: number;
  totalWeight?: number;
  ratePerKg?: number;
  totalAmount?: number;
  paymentStatus: 'paid' | 'pending' | 'partial';
  amountReceived: number;
  notes?: string;
  cages?: GodownCage[];
  createdAt?: string;
  updatedAt?: string;
}

export interface GodownCage {
  id?: string;
  cageId?: string;
  birdType?: string;
  numberOfBirds?: number;
  cageWeight?: number;
  purchaseOrderId?: string;
  godownInwardId?: string;
  soldBirds?: number;
  soldWeight?: number;
  weightLoss?: number;
}

export interface GodownMortality {
  id: string;
  mortalityDate: string;
  numberOfBirdsDied: number;
  reason?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface GodownExpense {
  id: string;
  expenseDate: string;
  category: string;
  description: string;
  amount: number;
  paymentMethod: 'cash' | 'bank_transfer' | 'check' | 'credit_card' | 'upi';
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface GodownSummary {
  totalInward: number;
  totalSold?: number;
  totalSales?: number;
  totalMortality: number;
  totalReturns?: number;
  totalExpenses?: number;
  currentStock: number;
  totalInwardWeight?: number;
  totalSoldWeight?: number;
  totalMortalityWeight?: number;
  totalReturnWeight?: number;
  currentWeight?: number;
  totalInwardValue?: number;
  totalSoldValue?: number;
  currentValue?: number;
  byType?: { birdType: string; birds: number; weight: number; value: number }[];
}

export interface StockLedgerEntry {
  date: string;
  movementType: 'INWARD' | 'SALE' | 'MORTALITY' | 'RETURN';
  referenceType: string;
  referenceId: string;
  referenceNo: string;
  party: string;
  purchaseInvoiceNo?: string | null;
  vehicleId?: string | null;
  birdsIn: number;
  birdsOut: number;
  weightIn: number;
  weightOut: number;
  stockWeightIn?: number;
  stockWeightOut?: number;
  ratePerKg?: number | null;
  amount?: number | null;
  averageWeight?: number | null;
  weighedKg?: number | null;
  weightLoss?: number | null;
  notes?: string | null;
  birdType?: string | null;
  runningBirds: number;
  runningWeight: number;
}

export interface StockLedgerResponse {
  startDate: string | null;
  endDate: string | null;
  opening: { birds: number; weight: number };
  period: {
    birdsIn: number;
    birdsOut: number;
    weightIn: number;
    weightOut: number;
    amountIn: number;
    amountOut: number;
    soldBirds?: number;
    soldWeight?: number;
    billedSaleWeight?: number;
    mortalityBirds?: number;
    mortalityWeight?: number;
    returnBirds?: number;
    returnWeight?: number;
    inwardBirds?: number;
    inwardWeight?: number;
    fromWeight?: number;
    accountedWeight?: number;
    weightLoss?: number;
    weightLossValue?: number;
    weightLossCost?: number;
    unmeasuredLossCount?: number;
    weightLossPercent?: number;
    inwardValue?: number;
    openingValue?: number;
    soldBilledWeight?: number;
    discrepancyKg?: number;
    reconciliationFlagged?: boolean;
    reconciliationNote?: string;
    reconciliation?: {
      openingWeight: number;
      inwardWeight: number;
      returnWeightIn: number;
      soldWeight: number;
      mortalityWeight: number;
      returnWeightOut: number;
      closingWeight: number;
      availableWeight: number;
      weightLoss: number;
      discrepancyKg: number;
      weightLossPercent: number;
      averageRate: number;
      weightLossCost: number;
      flagged: boolean;
      note: string;
    };
  };
  avgWeight?: number;
  avgRate?: number;
  periodAverageRate?: number;
  closing: { birds: number; weight: number };
  entries: StockLedgerEntry[];
  totalEntries: number;
}

// Mortality (Transport) Interface
export interface MortalityRecord {
  id: string;
  recordNumber: string;
  purchaseInvoiceNo: string;
  purchaseOrderId?: string;
  purchaseDate: string;
  farmerName: string;
  farmLocation?: string;
  cageIdNumber?: string;
  totalBirdsPurchased: number;
  numberOfBirdsDied: number;
  weightOfDeadBirds?: number;
  ratePerKg?: number;
  amount?: number;
  cause: string;
  notes?: string;
  source?: 'godown' | 'travel_sales';
  birdType?: string;
  purchaseOrder?: { orderNumber?: string; birdType?: string; supplierName?: string };
  godownMortalityId?: string;
  mortalityDate?: string;
  createdAt?: string;
  updatedAt?: string;
}

// Product Interface
export interface Product {
  id: string;
  name: string;
  category?: string;
  productType?: 'eggs' | 'meat' | 'chicks' | 'feed' | 'medicine' | 'equipment' | 'other';
  unit?: string;
  price?: number;
  description?: string;
  status: 'active' | 'inactive';
  createdAt?: string;
  updatedAt?: string;
}

// Product DTO for create/update (backend expects string for price)
export interface CreateProductDto {
  name: string;
  category?: string;
  productType?: 'eggs' | 'meat' | 'chicks' | 'feed' | 'medicine' | 'equipment' | 'other';
  unit?: string;
  price?: string;
  description?: string;
  status?: 'active' | 'inactive';
}

export interface UpdateProductDto extends Partial<CreateProductDto> { }

// ============================================
// FARMERS API
// ============================================
export const farmersApi = {
  getAll: (page?: number, limit?: number, search?: string, status?: string) => {
    const params = new URLSearchParams();
    if (page) params.append('page', String(page));
    if (limit) params.append('limit', String(limit));
    if (search) params.append('search', search);
    if (status) params.append('status', status);
    return apiRequest<any>(`/farmers?${params.toString()}`);
  },

  getActive: () => apiRequest<Array<{ id: string; name: string; phone: string; address?: string }>>('/farmers/active/list'),

  getOne: (id: string) => apiRequest<Farmer>(`/farmers/${id}`),

  create: (data: Omit<Farmer, 'id' | 'createdAt' | 'updatedAt'>) =>
    apiRequest<Farmer>('/farmers', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: Partial<Farmer>) =>
    apiRequest<Farmer>(`/farmers/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    apiRequest<void>(`/farmers/${id}`, {
      method: 'DELETE',
    }),
};

// ============================================
// RETAILERS API
// ============================================
export const retailersApi = {
  getAll: (page?: number, limit?: number, search?: string) => {
    const params = new URLSearchParams();
    if (page) params.append('page', String(page));
    if (limit) params.append('limit', String(limit));
    if (search) params.append('search', search);
    return apiRequest<any>(`/retailers?${params.toString()}`);
  },

  getActive: () => apiRequest<Array<{ id: string; name: string; ownerName?: string; phone: string; address?: string }>>('/retailers/active/list'),

  getOne: (id: string) => apiRequest<Retailer>(`/retailers/${id}`),

  create: (data: Omit<Retailer, 'id' | 'createdAt' | 'updatedAt'>) =>
    apiRequest<Retailer>('/retailers', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: Partial<Retailer>) =>
    apiRequest<Retailer>(`/retailers/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    apiRequest<void>(`/retailers/${id}`, {
      method: 'DELETE',
    }),
};

// ============================================
// VEHICLES API
// ============================================
export const vehiclesApi = {
  getAll: (page?: number, limit?: number, search?: string) => {
    const params = new URLSearchParams();
    if (page) params.append('page', String(page));
    if (limit) params.append('limit', String(limit));
    if (search) params.append('search', search);
    return apiRequest<any>(`/vehicles?${params.toString()}`);
  },

  getActive: () => apiRequest<Array<{ id: string; vehicleNumber: string; driverName: string; phone: string }>>('/vehicles/active/list'),

  getOne: (id: string) => apiRequest<Vehicle>(`/vehicles/${id}`),

  create: (data: Omit<Vehicle, 'id' | 'createdAt' | 'updatedAt'>) =>
    apiRequest<Vehicle>('/vehicles', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: Partial<Vehicle>) =>
    apiRequest<Vehicle>(`/vehicles/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    apiRequest<void>(`/vehicles/${id}`, {
      method: 'DELETE',
    }),
};

// ============================================
// USERS API
// ============================================
export const usersApi = {
  getAll: () => apiRequest<User[]>('/users'),

  getOne: (id: string) => apiRequest<User>(`/users/${id}`),

  create: (data: { name: string; email: string; password: string; role: string; status: string; phone: string; notes?: string }) =>
    apiRequest<User>('/users', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: Partial<User>) =>
    apiRequest<User>(`/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  updateStatus: (id: string, status: 'active' | 'inactive') =>
    apiRequest<User>(`/users/${id}/${status === 'active' ? 'activate' : 'deactivate'}`, {
      method: 'PATCH',
      body: JSON.stringify({}),
    }),

  delete: (id: string) =>
    apiRequest<void>(`/users/${id}`, {
      method: 'DELETE',
    }),
};

// ============================================
// ============================================
// AUTH API
// ============================================
export const authApi = {
  // ── Legacy email/password (backward compat) ───────────────────────────────
  login: (email: string, password: string) =>
    apiRequest<{ accessToken: string; user: User } | { status: '2FA_REQUIRED'; tempToken: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  loginWithPhonePassword: (phoneNumber: string, password: string) =>
    apiRequest<{ accessToken: string; user: User } | { status: '2FA_REQUIRED'; tempToken: string }>('/auth/login/phone-password', {
      method: 'POST',
      body: JSON.stringify({ phoneNumber, password }),
    }),

  adminLoginWithPhonePassword: (phoneNumber: string, password: string) =>
    apiRequest<{ accessToken: string; user: User } | { status: '2FA_REQUIRED'; tempToken: string }>('/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify({ phoneNumber, password }),
    }),

  getPasswordStatus: () =>
    apiRequest<{ hasPassword: boolean }>('/auth/password'),

  setPassword: (data: { password: string; currentPassword?: string }) =>
    apiRequest<{ message: string; hasPassword: boolean }>('/auth/password', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  forgotPasswordPhone: (phoneNumber: string) =>
    apiRequest<{ message: string; devOtp?: string }>('/auth/password/forgot/phone', {
      method: 'POST',
      body: JSON.stringify({ phoneNumber }),
    }),

  resetPasswordPhone: (phoneNumber: string, otp: string, password: string) =>
    apiRequest<{ accessToken: string; user: User } | { status: '2FA_REQUIRED'; tempToken: string }>('/auth/password/reset/phone', {
      method: 'POST',
      body: JSON.stringify({ phoneNumber, otp, password }),
    }),

  forgotPasswordEmail: (email: string) =>
    apiRequest<{ message: string; devOtp?: string }>('/auth/password/forgot/email', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  resetPasswordEmail: (email: string, otp: string, password: string) =>
    apiRequest<{ accessToken: string; user: User } | { status: '2FA_REQUIRED'; tempToken: string }>('/auth/password/reset/email', {
      method: 'POST',
      body: JSON.stringify({ email, otp, password }),
    }),

  // ── Phone + OTP: Login ────────────────────────────────────────────────────
  loginSendOtp: (phoneNumber: string) =>
    apiRequest<{ message: string; devOtp: string }>('/auth/login/send-otp', {
      method: 'POST',
      body: JSON.stringify({ phoneNumber }),
    }),

  loginVerifyOtp: (phoneNumber: string, otp: string) =>
    apiRequest<{ accessToken: string; user: User } | { status: '2FA_REQUIRED'; tempToken: string }>('/auth/login/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ phoneNumber, otp }),
    }),

  loginSendEmailOtp: (email: string) =>
    apiRequest<{ message: string; devOtp: string }>('/auth/login/email/send-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  loginVerifyEmailOtp: (email: string, otp: string) =>
    apiRequest<{ accessToken: string; user: User } | { status: '2FA_REQUIRED'; tempToken: string }>('/auth/login/email/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email, otp }),
    }),

  // ── Phone + OTP: Registration ─────────────────────────────────────────────
  registerSendOtp: (name: string, phoneNumber: string) =>
    apiRequest<{ message: string; devOtp: string }>('/auth/register/send-otp', {
      method: 'POST',
      body: JSON.stringify({ name, phoneNumber }),
    }),

  registerVerifyOtp: (name: string, phoneNumber: string, otp: string, password: string) =>
    apiRequest<{ accessToken: string; user: User }>('/auth/register/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ name, phoneNumber, otp, password }),
    }),

  // ── Deprecated helpers (kept for any callers still using them) ────────────
  sendOtp: (identifier: string) =>
    apiRequest<{ message: string; devOtp: string }>('/auth/login/send-otp', {
      method: 'POST',
      body: JSON.stringify({ phoneNumber: identifier }),
    }),

  verifyOtp: (identifier: string, otp: string) =>
    apiRequest<{ accessToken: string; user: User } | { status: '2FA_REQUIRED'; tempToken: string }>('/auth/login/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ phoneNumber: identifier, otp }),
    }),

  logout: () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    }
  },

  // ── 2FA ───────────────────────────────────────────────────────────────────
  get2FAStatus: () =>
    apiRequest<{ isTwoFactorEnabled: boolean }>('/auth/2fa/status'),

  generate2FA: () =>
    apiRequest<{ otpauthUrl: string; qrCodeDataUrl: string; secret: string }>('/auth/2fa/generate', { method: 'POST' }),

  turnOn2FA: (code: string) =>
    apiRequest<{ message: string }>('/auth/2fa/turn-on', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  turnOff2FA: (code: string) =>
    apiRequest<{ message: string }>('/auth/2fa/turn-off', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  authenticate2FA: (tempToken: string, code: string) =>
    apiRequest<{ accessToken: string; user: User }>('/auth/2fa/authenticate', {
      method: 'POST',
      body: JSON.stringify({ tempToken, code }),
    }),

  sendDeleteOtp: () =>
    apiRequest<{ message: string; devOtp?: string; channel?: 'sms' | 'email'; deletesOrganization?: boolean }>('/auth/account/delete/send-otp', {
      method: 'POST',
    }),

  deleteAccount: (data: {
    confirmation: 'DELETE'
    otp: string
    totpCode?: string
    reason?: string
  }) =>
    apiRequest<{ message: string; recoveryExpiresAt: string }>('/auth/account/delete', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  recoverSendOtp: (data: { phoneNumber?: string; email?: string }) =>
    apiRequest<{ message: string; devOtp?: string }>('/auth/account/recover/send-otp', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  recoverVerifyOtp: (data: { phoneNumber?: string; email?: string; otp: string }) =>
    apiRequest<{ recoveryToken: string; expiresIn: number; twoFactorRequired: boolean }>('/auth/account/recover/verify-otp', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  restoreAccount: (data: { recoveryToken: string; totpCode?: string }) =>
    apiRequest<{ accessToken: string; user: User }>('/auth/account/recover/restore', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};

// ============================================
// TENANTS API
// ============================================
export interface Tenant {
  id: string;
  name: string;
  type?: string;
  phone?: string;
  email?: string;
  address?: string;
  currency?: string;
  countryCode?: string;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const tenantsApi = {
  create: (data: {
    name: string;
    type?: string;
    phone?: string;
    email?: string;
    address?: string;
    currency?: string;
    countryCode?: string;
  }) =>
    apiRequest<{ tenant: Tenant; accessToken: string; user: User }>('/tenants', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getMe: () => apiRequest<Tenant>('/tenants/me'),
};

// ============================================
// INVENTORY API
// ============================================
export const inventoryApi = {
  getAll: () => apiRequest<InventoryItem[]>('/inventory'),

  getOne: (id: number) => apiRequest<InventoryItem>(`/inventory/${id}`),

  create: (data: Omit<InventoryItem, 'id' | 'createdAt' | 'updatedAt' | 'lastUpdated'>) =>
    apiRequest<InventoryItem>('/inventory', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: number, data: Partial<InventoryItem>) =>
    apiRequest<InventoryItem>(`/inventory/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  delete: (id: number) =>
    apiRequest<void>(`/inventory/${id}`, {
      method: 'DELETE',
    }),
};

// ============================================
// SALES API
// ============================================
export const salesApi = {
  getAll: (filters?: {
    startDate?: string;
    endDate?: string;
    customer?: string;
    productType?: string;
    paymentStatus?: string;
    page?: number;
    limit?: number;
  }) => {
    const params = new URLSearchParams()
    if (filters?.startDate) params.append('startDate', filters.startDate)
    if (filters?.endDate) params.append('endDate', filters.endDate)
    if (filters?.customer) params.append('customer', filters.customer)
    if (filters?.productType) params.append('productType', filters.productType)
    if (filters?.paymentStatus) params.append('paymentStatus', filters.paymentStatus)
    if (filters?.page) params.append('page', String(filters.page))
    if (filters?.limit) params.append('limit', String(filters.limit))
    const qs = params.toString()
    return apiRequest<any>(`/sales${qs ? `?${qs}` : ''}`)
  },

  getInvoiceList: () => apiRequest<Array<{ id: string; invoiceNumber: string; saleDate: string; customerName: string }>>('/sales/invoices/list'),

  getOne: (id: string) => apiRequest<Sale>(`/sales/${id}`),

  create: (data: CreateSaleDto) =>
    apiRequest<Sale>('/sales', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: UpdateSaleDto) =>
    apiRequest<Sale>(`/sales/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    apiRequest<void>(`/sales/${id}`, {
      method: 'DELETE',
    }),

  uploadAttachment: async (id: string, file: File): Promise<Sale> => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    const formData = new FormData();
    formData.append('file', file);
    const response = await fetch(`${getApiBaseUrl()}/sales/${id}/upload-attachment`, {
      method: 'POST',
      headers: { ...(token && { Authorization: `Bearer ${token}` }) },
      body: formData,
    });
    if (!response.ok) {
      const err = await response.text();
      throw new Error(err || `HTTP ${response.status}`);
    }
    return response.json();
  },

  generateNextInvoiceNumber: () =>
    apiRequest<{ nextInvoiceNumber: string }>('/sales/generate/next-invoice-number'),
};

// ============================================
// BIRD RETURNS API
// ============================================
export interface BirdReturn {
  id: string;
  returnNumber: string;
  returnDate: string;
  saleId: string;
  sale?: Sale;
  customerName: string;
  retailerId?: string;
  retailer?: Retailer;
  numberOfBirdsReturned: number;
  weightReturned?: number;
  returnReason: 'dead' | 'sick' | 'underweight' | 'quality_issue' | 'customer_request' | 'other';
  reasonDescription?: string;
  refundAmount: number;
  adjustmentAmount: number;
  status: 'pending' | 'approved' | 'rejected' | 'processed';
  returnedToInventory: boolean;
  inventoryLocation?: string;
  approvedBy?: string;
  approvedAt?: string;
  processedBy?: string;
  processedAt?: string;
  notes?: string;
  attachmentUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBirdReturnDto {
  returnDate: string;
  saleId: string;
  customerName: string;
  retailerId?: string;
  numberOfBirdsReturned: number;
  weightReturned?: string;
  returnReason: 'dead' | 'sick' | 'underweight' | 'quality_issue' | 'customer_request' | 'other';
  reasonDescription?: string;
  refundAmount?: string;
  adjustmentAmount?: string;
  status?: 'pending' | 'approved' | 'rejected' | 'processed';
  returnedToInventory?: boolean;
  inventoryLocation?: string;
  notes?: string;
}

export interface UpdateBirdReturnDto extends Partial<CreateBirdReturnDto> {}

export const birdReturnsApi = {
  getAll: (filters?: {
    startDate?: string;
    endDate?: string;
    saleId?: string;
    status?: string;
    customerId?: string;
    page?: number;
    limit?: number;
  }) => {
    const params = new URLSearchParams();
    if (filters?.startDate) params.append('startDate', filters.startDate);
    if (filters?.endDate) params.append('endDate', filters.endDate);
    if (filters?.saleId) params.append('saleId', filters.saleId);
    if (filters?.status) params.append('status', filters.status);
    if (filters?.customerId) params.append('customerId', filters.customerId);
    if (filters?.page) params.append('page', String(filters.page));
    if (filters?.limit) params.append('limit', String(filters.limit));
    return apiRequest<any>(`/bird-returns?${params.toString()}`);
  },

  getStats: (startDate?: string, endDate?: string) => {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    return apiRequest<any>(`/bird-returns/stats?${params.toString()}`);
  },

  getBySaleId: (saleId: string) =>
    apiRequest<BirdReturn[]>(`/bird-returns/by-sale/${saleId}`),

  getOne: (id: string) => apiRequest<BirdReturn>(`/bird-returns/${id}`),

  create: (data: CreateBirdReturnDto) => {
    const payload: any = { ...data };
    if (!payload.retailerId) delete payload.retailerId;
    return apiRequest<BirdReturn>('/bird-returns', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  update: (id: string, data: UpdateBirdReturnDto) =>
    apiRequest<BirdReturn>(`/bird-returns/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  approve: (id: string) =>
    apiRequest<BirdReturn>(`/bird-returns/${id}/approve`, {
      method: 'PATCH',
    }),

  reject: (id: string, reason: string) =>
    apiRequest<BirdReturn>(`/bird-returns/${id}/reject`, {
      method: 'PATCH',
      body: JSON.stringify({ reason }),
    }),

  process: (id: string) =>
    apiRequest<BirdReturn>(`/bird-returns/${id}/process`, {
      method: 'PATCH',
    }),

  delete: (id: string) =>
    apiRequest<void>(`/bird-returns/${id}`, {
      method: 'DELETE',
    }),
};

// ============================================
// VEHICLE BIRD RETURNS API
// ============================================
export interface VehicleBirdReturn {
  id: string;
  returnNumber: string;
  returnDate: string;
  saleId: string;
  sale?: Sale;
  customerName: string;
  retailerId?: string;
  retailer?: Retailer;
  numberOfBirdsReturned: number;
  weightReturned?: number;
  returnReason: 'dead' | 'sick' | 'underweight' | 'quality_issue' | 'customer_request' | 'other';
  reasonDescription?: string;
  refundAmount: number;
  adjustmentAmount: number;
  status: 'pending' | 'approved' | 'rejected' | 'processed';
  returnedToInventory: boolean;
  inventoryLocation?: string;
  approvedBy?: string;
  approvedAt?: string;
  processedBy?: string;
  processedAt?: string;
  notes?: string;
  attachmentUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateVehicleBirdReturnDto {
  returnDate: string;
  saleId: string;
  customerName: string;
  retailerId?: string;
  numberOfBirdsReturned: number;
  weightReturned?: string;
  returnReason: 'dead' | 'sick' | 'underweight' | 'quality_issue' | 'customer_request' | 'other';
  reasonDescription?: string;
  refundAmount?: string;
  adjustmentAmount?: string;
  status?: 'pending' | 'approved' | 'rejected' | 'processed';
  returnedToInventory?: boolean;
  inventoryLocation?: string;
  notes?: string;
}

export interface UpdateVehicleBirdReturnDto extends Partial<CreateVehicleBirdReturnDto> {}

export const vehicleBirdReturnsApi = {
  getAll: (filters?: {
    startDate?: string;
    endDate?: string;
    saleId?: string;
    status?: string;
    customerId?: string;
    page?: number;
    limit?: number;
  }) => {
    const params = new URLSearchParams();
    if (filters?.startDate) params.append('startDate', filters.startDate);
    if (filters?.endDate) params.append('endDate', filters.endDate);
    if (filters?.saleId) params.append('saleId', filters.saleId);
    if (filters?.status) params.append('status', filters.status);
    if (filters?.customerId) params.append('customerId', filters.customerId);
    if (filters?.page) params.append('page', String(filters.page));
    if (filters?.limit) params.append('limit', String(filters.limit));
    return apiRequest<any>(`/vehicle-bird-returns?${params.toString()}`);
  },

  getStats: (startDate?: string, endDate?: string) => {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    return apiRequest<any>(`/vehicle-bird-returns/stats?${params.toString()}`);
  },

  getBySaleId: (saleId: string) =>
    apiRequest<VehicleBirdReturn[]>(`/vehicle-bird-returns/by-sale/${saleId}`),

  getOne: (id: string) => apiRequest<VehicleBirdReturn>(`/vehicle-bird-returns/${id}`),

  create: (data: CreateVehicleBirdReturnDto) =>
    apiRequest<VehicleBirdReturn>('/vehicle-bird-returns', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: UpdateVehicleBirdReturnDto) =>
    apiRequest<VehicleBirdReturn>(`/vehicle-bird-returns/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  approve: (id: string) =>
    apiRequest<VehicleBirdReturn>(`/vehicle-bird-returns/${id}/approve`, {
      method: 'PATCH',
    }),

  reject: (id: string, reason: string) =>
    apiRequest<VehicleBirdReturn>(`/vehicle-bird-returns/${id}/reject`, {
      method: 'PATCH',
      body: JSON.stringify({ reason }),
    }),

  process: (id: string) =>
    apiRequest<VehicleBirdReturn>(`/vehicle-bird-returns/${id}/process`, {
      method: 'PATCH',
    }),

  delete: (id: string) =>
    apiRequest<void>(`/vehicle-bird-returns/${id}`, {
      method: 'DELETE',
    }),
};

// ============================================
// EXPENSES API
// ============================================
export const expensesApi = {
  getAll: () => apiRequest<Expense[]>('/expenses'),

  getOne: (id: string) => apiRequest<Expense>(`/expenses/${id}`),

  create: (data: CreateExpenseDto) =>
    apiRequest<Expense>('/expenses', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: UpdateExpenseDto) =>
    apiRequest<Expense>(`/expenses/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    apiRequest<void>(`/expenses/${id}`, {
      method: 'DELETE',
    }),
};

// ============================================
// EXPENSE CATEGORIES API
// ============================================
export interface ExpenseCategory {
  id: number;
  name: string;
  description?: string;
  isActive: boolean;
  isDefault: boolean;
  sortOrder: number;
  appliesTo: 'main' | 'godown' | 'both';
  createdAt: string;
  updatedAt: string;
}

export interface CreateExpenseCategoryDto {
  name: string;
  description?: string;
  isActive?: boolean;
  sortOrder?: number;
  icon?: string;
  appliesTo?: 'main' | 'godown' | 'both';
}

export interface UpdateExpenseCategoryDto {
  name?: string;
  description?: string;
  isActive?: boolean;
  sortOrder?: number;
  icon?: string;
  appliesTo?: 'main' | 'godown' | 'both';
}

export const expenseCategoriesApi = {
  getAll: (includeInactive = false) =>
    apiRequest<ExpenseCategory[]>(`/expense-categories${includeInactive ? '?includeInactive=true' : ''}`),

  getActive: (type?: 'main' | 'godown') => apiRequest<ExpenseCategory[]>(`/expense-categories/active${type ? `?type=${type}` : ''}`),

  getOne: (id: number) => apiRequest<ExpenseCategory>(`/expense-categories/${id}`),

  create: (data: CreateExpenseCategoryDto) =>
    apiRequest<ExpenseCategory>('/expense-categories', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: number, data: UpdateExpenseCategoryDto) =>
    apiRequest<ExpenseCategory>(`/expense-categories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  delete: (id: number) =>
    apiRequest<void>(`/expense-categories/${id}`, {
      method: 'DELETE',
    }),

  seed: () =>
    apiRequest<void>('/expense-categories/seed', {
      method: 'POST',
    }),
};

// ============================================
// PURCHASES API
// ============================================
export const purchasesApi = {
  getAll: (filters?: {
    startDate?: string;
    endDate?: string;
    supplier?: string;
    status?: string;
    page?: number;
    limit?: number;
    birdType?: string;
  }) => {
    const params = new URLSearchParams();
    if (filters?.startDate) params.append('startDate', filters.startDate);
    if (filters?.endDate) params.append('endDate', filters.endDate);
    if (filters?.supplier) params.append('supplier', filters.supplier);
    if (filters?.status) params.append('status', filters.status);
    if (filters?.page) params.append('page', String(filters.page));
    if (filters?.limit) params.append('limit', String(filters.limit));
    if (filters?.birdType && filters.birdType !== 'all') params.append('birdType', filters.birdType);
    return apiRequest<any>(`/purchases?${params.toString()}`);
  },

  getInvoiceList: () => apiRequest<Array<{
    id: string;
    orderNumber: string;
    orderDate: string;
    supplierName: string;
    purchaseMode?: 'cage' | 'bulk';
    birdType?: string;
    totalWeight?: number;
    totalBirds?: number | null;
    remainingWeight?: number | null;
    remainingBirds?: number | null;
  }>>('/purchases/invoices/list'),

  getNextOrderNumber: () => apiRequest<{ nextOrderNumber: string }>('/purchases/generate/next-order-number'),

  getOne: (id: string) => apiRequest<PurchaseOrder>(`/purchases/${id}`),

  create: (data: CreatePurchaseOrderDto) =>
    apiRequest<PurchaseOrder>('/purchases', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: UpdatePurchaseOrderDto) =>
    apiRequest<PurchaseOrder>(`/purchases/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    apiRequest<void>(`/purchases/${id}`, {
      method: 'DELETE',
    }),

  uploadInvoice: async (id: string, file: File): Promise<PurchaseOrder> => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    const formData = new FormData();
    formData.append('file', file);
    const response = await fetch(`${getApiBaseUrl()}/purchases/${id}/upload-invoice`, {
      method: 'POST',
      headers: { ...(token && { Authorization: `Bearer ${token}` }) },
      body: formData,
    });
    if (!response.ok) {
      const err = await response.text();
      throw new Error(err || `HTTP ${response.status}`);
    }
    return response.json();
  },

  // Get cages for a purchase bill by order number, optionally filtered by status
  getCagesByOrderNumber: (orderNumber: string, status?: string) =>
    apiRequest<PurchaseOrderCage[]>(`/cages/by-purchase/${encodeURIComponent(orderNumber)}${status ? `?status=${status}` : ''}`),

  // Mark cage IDs as sold
  markCagesSold: (cageIds: string[], saleWeight?: number) =>
    apiRequest<void>('/cages/mark-sold', {
      method: 'PATCH',
      body: JSON.stringify({ cageIds, saleWeight }),
    }),

  // Mark cage IDs as in_godown (must pass godownInwardId so cages link to the entry)
  markCagesInGodown: (cageIds: string[], godownInwardId: string, godownInwardWeight?: number) =>
    apiRequest<void>('/cages/mark-in-godown', {
      method: 'PATCH',
      body: JSON.stringify({ cageIds, godownInwardId, godownInwardWeight }),
    }),

  // Get full cage journey for weight loss tracking
  getCageJourney: (orderNumber: string) =>
    apiRequest<any[]>(`/cages/journey/${encodeURIComponent(orderNumber)}`),

  // Get all cages currently in godown
  getInGodownCages: () => apiRequest<PurchaseOrderCage[]>('/cages/in-godown'),

  // Get cages by godown inward entry ID
  getCagesByInwardId: (inwardId: string, status?: string) =>
    apiRequest<PurchaseOrderCage[]>(`/cages/by-inward/${encodeURIComponent(inwardId)}${status ? `?status=${status}` : ''}`),

  // Get cages by godown sale ID
  getCagesBySaleId: (saleId: string) =>
    apiRequest<PurchaseOrderCage[]>(`/cages/by-godown-sale/${encodeURIComponent(saleId)}`),



  // Partial godown sale
  partialGodownSale: (cageId: string, godownSaleId: string, soldBirds: number, soldWeight: number) =>
    apiRequest<void>('/cages/partial-godown-sale', {
      method: 'PATCH',
      body: JSON.stringify({ cageId, godownSaleId, soldBirds, soldWeight }),
    }),
};

// ============================================
// SETTINGS API
// ============================================
export const settingsApi = {
  getAll: () => apiRequest<Setting[]>('/settings'),

  getOne: (key: string) => apiRequest<Setting>(`/settings/${key}`),

  update: (key: string, value: string) =>
    apiRequest<Setting>(`/settings/${key}`, {
      method: 'PATCH',
      body: JSON.stringify({ value }),
    }),

  createOrUpdate: (data: { key: string; value: string; category?: string; description?: string }) =>
    apiRequest<Setting>('/settings', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};

export interface CommunicationLog {
  id: string;
  recipient: string;
  channel: 'email' | 'sms';
  messageType: string;
  contentPreview?: string;
  status: 'sent' | 'failed';
  errorMessage?: string;
  sentAt: string;
}

export const notificationsApi = {
  getLogs: (limit: number = 50) =>
    apiRequest<CommunicationLog[]>(`/notifications/logs?limit=${limit}`),

  getCounts: () =>
    apiRequest<{ emailCount: number; smsCount: number }>('/notifications/counts'),

  testEmail: (email: string) =>
    apiRequest<{ success: boolean; message: string }>('/notifications/test-email', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  testSMS: (phone: string) =>
    apiRequest<{ success: boolean; message: string }>('/notifications/test-sms', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    }),
};

// ============================================
// GODOWN API
// ============================================
export const godownApi = {
  // Inward Entries
  inward: {
    getAll: (page?: number, limit?: number, search?: string) => {
      const q = new URLSearchParams();
      if (page) q.set('page', String(page));
      if (limit) q.set('limit', String(limit));
      if (search) q.set('search', search);
      const s = q.toString();
      return apiRequest<any>(`/godown/inward${s ? `?${s}` : ''}`);
    },
    getOne: (id: string) => apiRequest<GodownInward>(`/godown/inward/${id}`),
    getNextInwardNumber: () =>
      apiRequest<{ nextInwardNumber: string }>('/godown/inward/generate/next-inward-number'),
    create: (data: Omit<GodownInward, 'id' | 'createdAt' | 'updatedAt'>) =>
      apiRequest<GodownInward>('/godown/inward', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: Partial<GodownInward>) =>
      apiRequest<GodownInward>(`/godown/inward/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      apiRequest<void>(`/godown/inward/${id}`, {
        method: 'DELETE',
      }),
  },

  // Sales
  sales: {
    getAll: (page?: number, limit?: number, search?: string) => {
      const q = new URLSearchParams();
      if (page) q.set('page', String(page));
      if (limit) q.set('limit', String(limit));
      if (search) q.set('search', search);
      const s = q.toString();
      return apiRequest<any>(`/godown/sales${s ? `?${s}` : ''}`);
    },
    getOne: (id: string) => apiRequest<GodownSale>(`/godown/sales/${id}`),
    nextSaleNumber: () =>
      apiRequest<{ nextSaleNumber: string }>('/godown/sales/generate/next-sale-number'),
    create: (data: Omit<GodownSale, 'id' | 'createdAt' | 'updatedAt'>) =>
      apiRequest<GodownSale>('/godown/sales', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: Partial<GodownSale>) =>
      apiRequest<GodownSale>(`/godown/sales/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      apiRequest<void>(`/godown/sales/${id}`, {
        method: 'DELETE',
      }),
  },

  // Mortality
  mortality: {
    getAll: (page?: number, limit?: number, search?: string) => {
      const q = new URLSearchParams();
      if (page) q.set('page', String(page));
      if (limit) q.set('limit', String(limit));
      if (search) q.set('search', search);
      const s = q.toString();
      return apiRequest<any>(`/godown/mortality${s ? `?${s}` : ''}`);
    },
    getOne: (id: string) => apiRequest<GodownMortality>(`/godown/mortality/${id}`),
    create: (data: Omit<GodownMortality, 'id' | 'createdAt' | 'updatedAt'>) =>
      apiRequest<GodownMortality>('/godown/mortality', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: Partial<GodownMortality>) =>
      apiRequest<GodownMortality>(`/godown/mortality/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      apiRequest<void>(`/godown/mortality/${id}`, {
        method: 'DELETE',
      }),
  },

  // Expenses
  expenses: {
    getAll: (page?: number, limit?: number, search?: string, startDate?: string, endDate?: string) => {
      const q = new URLSearchParams();
      if (page) q.set('page', String(page));
      if (limit) q.set('limit', String(limit));
      if (search) q.set('search', search);
      if (startDate) q.set('startDate', startDate);
      if (endDate) q.set('endDate', endDate);
      const s = q.toString();
      return apiRequest<any>(`/godown/expenses${s ? `?${s}` : ''}`);
    },
    getOne: (id: string) => apiRequest<GodownExpense>(`/godown/expenses/${id}`),
    create: (data: Omit<GodownExpense, 'id' | 'createdAt' | 'updatedAt'>) =>
      apiRequest<GodownExpense>('/godown/expenses', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: Partial<GodownExpense>) =>
      apiRequest<GodownExpense>(`/godown/expenses/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      apiRequest<void>(`/godown/expenses/${id}`, {
        method: 'DELETE',
      }),
  },

  // Summary
  getSummary: () => apiRequest<GodownSummary>('/godown/summary'),

  // Stock Ledger
  getStockLedger: (filters?: {
    startDate?: string
    endDate?: string
    type?: string
    search?: string
    birdType?: string
  }) => {
    const q = new URLSearchParams()
    if (filters?.startDate) q.set('startDate', filters.startDate)
    if (filters?.endDate) q.set('endDate', filters.endDate)
    if (filters?.type && filters.type !== 'all') q.set('type', filters.type)
    if (filters?.birdType && filters.birdType !== 'all') q.set('birdType', filters.birdType)
    if (filters?.search) q.set('search', filters.search)
    const s = q.toString()
    return apiRequest<StockLedgerResponse>(`/godown/stock-ledger${s ? `?${s}` : ''}`)
  },
};

export type PaymentMethodVoucher =
  | 'cash'
  | 'cheque'
  | 'bank_transfer'
  | 'upi'
  | 'card';

export interface CreatePaymentVoucherPayload {
  voucherDate: string;
  voucherType: 'in' | 'out';
  payeeType: 'farmer' | 'retailer' | 'supplier' | 'employee' | 'other';
  payeeId?: number;
  payeeName: string;
  amount: number;
  paymentMethod: PaymentMethodVoucher;
  chequeNumber?: string;
  bankName?: string;
  transactionReference?: string;
  purpose: string;
  description?: string;
  referenceType?: 'purchase' | 'expense' | 'sale' | 'other';
  referenceId?: number;
  status?: 'pending' | 'paid' | 'cancelled';
  paidDate?: string;
  attachmentUrl?: string;
  notes?: string;
}

/** Response from POST /payment-vouchers (matches Nest + TypeORM shape) */
export interface PaymentVoucherRecord {
  id: number;
  voucherNumber: string;
  voucherDate: string;
  voucherType: 'in' | 'out';
  payeeType: string;
  payeeId?: number;
  payeeName: string;
  amount: number;
  paymentMethod: string;
  chequeNumber?: string;
  bankName?: string;
  transactionReference?: string;
  purpose: string;
  description?: string;
  referenceType?: string;
  referenceId?: number;
  status: string;
  paidDate?: string;
  attachmentUrl?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const paymentVouchersApi = {
  create: (data: CreatePaymentVoucherPayload) =>
    apiRequest<PaymentVoucherRecord>('/payment-vouchers', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  findAll: (params?: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== '') q.set(k, v);
      });
    }
    const s = q.toString();
    return apiRequest<PaymentVoucherRecord[]>(`/payment-vouchers${s ? `?${s}` : ''}`);
  },

  findOne: (id: number) => apiRequest<PaymentVoucherRecord>(`/payment-vouchers/${id}`),

  update: (id: number, data: Partial<CreatePaymentVoucherPayload>) =>
    apiRequest<PaymentVoucherRecord>(`/payment-vouchers/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  delete: (id: number) =>
    apiRequest<void>(`/payment-vouchers/${id}`, {
      method: 'DELETE',
    }),

  approve: (id: number) =>
    apiRequest<PaymentVoucherRecord>(`/payment-vouchers/${id}/approve`, { method: 'POST' }),

  cancel: (id: number) =>
    apiRequest<PaymentVoucherRecord>(`/payment-vouchers/${id}/cancel`, { method: 'POST' }),
};

export default {
  farmers: farmersApi,
  retailers: retailersApi,
  vehicles: vehiclesApi,
  users: usersApi,
  auth: authApi,
  tenants: tenantsApi,
  inventory: inventoryApi,
  sales: salesApi,
  expenses: expensesApi,
  purchases: purchasesApi,
  settings: settingsApi,
  godown: godownApi,
  paymentVouchers: paymentVouchersApi,
};


// ============================================
// PERMISSIONS API
// ============================================
export interface PermissionCheck {
  canCreate: boolean;
  canRead: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export interface UserPermissions {
  userId: string;
  role: string;
  permissions: Record<string, PermissionCheck>;
}

export const permissionsApi = {
  // Get current user's permissions for all resources
  getMyPermissions: () => apiRequest<UserPermissions>('/permissions/my-permissions'),

  // Check permission for a specific resource
  checkPermission: (resource: string) =>
    apiRequest<PermissionCheck & { resource: string }>(`/permissions/check/${resource}`),

  // Get all role permissions (admin only)
  getAllRolePermissions: () => apiRequest<any[]>('/permissions/roles'),

  // Update role permission (admin only)
  updateRolePermission: (role: string, resource: string, permissions: Partial<PermissionCheck>) =>
    apiRequest<any>(`/permissions/roles/${role}/${resource}`, {
      method: 'PUT',
      body: JSON.stringify(permissions),
    }),

  // Set user-specific permission (admin only)
  setUserPermission: (userId: string, resource: string, permissionName: string, permissions: Partial<PermissionCheck>) =>
    apiRequest<any>(`/permissions/users/${userId}/${resource}`, {
      method: 'POST',
      body: JSON.stringify({ permissionName, permissions }),
    }),

  // Delete user-specific permission (admin only)
  deleteUserPermission: (userId: string, resource: string) =>
    apiRequest<{ message: string }>(`/permissions/users/${userId}/${resource}`, {
      method: 'DELETE',
    }),

  // Delete all permissions for a role (admin only)
  deleteRole: (role: string) =>
    apiRequest<{ message: string }>(`/permissions/roles/${role}`, {
      method: 'DELETE',
    }),
};

// ============================================
// REPORTS API
// ============================================
export const reportsApi = {
  getOutstandingReport: (filters?: { page?: number; limit?: number; sortBy?: string; startDate?: string; endDate?: string; retailerId?: string; paymentStatus?: string; search?: string; birdType?: string }) => {
    const params = new URLSearchParams();
    if (filters?.page) params.append('page', String(filters.page));
    if (filters?.limit) params.append('limit', String(filters.limit));
    if (filters?.sortBy) params.append('sortBy', filters.sortBy || 'outstanding');
    if (filters?.startDate) params.append('startDate', filters.startDate);
    if (filters?.endDate) params.append('endDate', filters.endDate);
    if (filters?.retailerId) params.append('retailerId', filters.retailerId);
    if (filters?.paymentStatus) params.append('paymentStatus', filters.paymentStatus);
    if (filters?.search) params.append('search', filters.search);
    if (filters?.birdType && filters.birdType !== 'all') params.append('birdType', filters.birdType);
    return apiRequest<{
      data: any[];
      total: number;
      page: number;
      limit: number;
      summary: any;
    }>(`/reports/outstanding?${params.toString()}`);
  },

  getCollectionReport: (filters?: { startDate?: string; endDate?: string; mode?: string; page?: number; limit?: number; birdType?: string }) => {
    const params = new URLSearchParams();
    if (filters?.startDate) params.append('startDate', filters.startDate);
    if (filters?.endDate) params.append('endDate', filters.endDate);
    if (filters?.mode) params.append('mode', filters.mode);
    if (filters?.page) params.append('page', String(filters.page));
    if (filters?.limit) params.append('limit', String(filters.limit));
    if (filters?.birdType && filters.birdType !== 'all') params.append('birdType', filters.birdType);
    return apiRequest<{
      data: any[];
      total: number;
      page: number;
      limit: number;
      summary: any;
    }>(`/reports/collection?${params.toString()}`);
  },

  getBalanceSheet: (opts?: string | { asOnDate?: string; fromDate?: string; toDate?: string }) => {
    const params = new URLSearchParams();
    if (typeof opts === 'string') {
      if (opts) params.append('asOnDate', opts);
    } else if (opts) {
      if (opts.fromDate) params.append('fromDate', opts.fromDate);
      if (opts.toDate) {
        params.append('toDate', opts.toDate);
        params.append('asOnDate', opts.toDate);
      } else if (opts.asOnDate) {
        params.append('asOnDate', opts.asOnDate);
      }
    }
    const q = params.toString();
    return apiRequest<BalanceSheetReport>(`/reports/balance-sheet${q ? `?${q}` : ''}`);
  },

  getWeightLoss: (startDate?: string, endDate?: string) => {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    const q = params.toString();
    return apiRequest<any>(`/reports/weight-loss${q ? `?${q}` : ''}`);
  },
};

export type BalanceSheetLine = {
  key: string;
  label: string;
  amount: number;
  note?: string;
};

export type BalanceSheetReport = {
  asOnDate: string;
  fromDate?: string;
  toDate?: string;
  generatedAt: string;
  assets: { lines: BalanceSheetLine[]; total: number };
  liabilities: { lines: BalanceSheetLine[]; total: number };
  equity: { lines: BalanceSheetLine[]; total: number };
  totals: {
    assets: number;
    liabilitiesAndEquity: number;
    difference: number;
    isBalanced: boolean;
  };
  notes: {
    basis: string;
    inventory: {
      birds: number;
      weightKg: number;
      avgRatePerKg: number;
      godown?: { birds: number; weightKg: number; value: number };
      vehicle?: { birds: number; weightKg: number; value: number };
    };
    profitAndLoss: {
      revenue: number;
      costOfGoodsSold: number;
      grossProfit: number;
      operatingExpenses: number;
      netProfit: number;
    };
    cashMovements: {
      vehicleCollections: number;
      godownCollections: number;
      voucherIn: number;
      purchasePayments: number;
      expenses: number;
      voucherOut: number;
      netCash: number;
    };
  };
};


// ============================================
// MORTALITY (TRANSPORT) API
// ============================================
export const mortalityApi = {
  getAll: (startDate?: string, endDate?: string) => {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    return apiRequest<MortalityRecord[]>(`/mortality?${params.toString()}`);
  },

  getStats: (startDate?: string, endDate?: string, birdType?: string) => {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    if (birdType && birdType !== 'all') params.append('birdType', birdType);
    const qs = params.toString();
    return apiRequest<{
      totalBirdsPurchased: number;
      totalBirdsDeath: number;
      farmDeaths?: number;
      godownDeaths?: number;
      totalWeight?: number;
      totalValue: number;
      totalRecords: number;
    }>(`/mortality/stats${qs ? `?${qs}` : ''}`);
  },

  getOne: (id: string) => apiRequest<MortalityRecord>(`/mortality/${id}`),

  create: (data: Omit<MortalityRecord, 'id' | 'recordNumber' | 'createdAt' | 'updatedAt'>) =>
    apiRequest<MortalityRecord>('/mortality', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: Partial<Omit<MortalityRecord, 'id' | 'recordNumber' | 'createdAt' | 'updatedAt'>>) =>
    apiRequest<MortalityRecord>(`/mortality/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    apiRequest<void>(`/mortality/${id}`, {
      method: 'DELETE',
    }),
};

// ============================================
// PRODUCTS API
// ============================================
export const productsApi = {
  getAll: (category?: string, productType?: string, status?: string) => {
    const params = new URLSearchParams();
    if (category) params.append('category', category);
    if (productType) params.append('productType', productType);
    if (status) params.append('status', status);
    return apiRequest<Product[]>(`/products?${params.toString()}`);
  },

  getActive: () => apiRequest<Product[]>('/products/active'),

  getOne: (id: string) => apiRequest<Product>(`/products/${id}`),

  create: (data: CreateProductDto) =>
    apiRequest<Product>('/products', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: UpdateProductDto) =>
    apiRequest<Product>(`/products/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  updateStatus: (id: string, status: 'active' | 'inactive') =>
    apiRequest<Product>(`/products/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  delete: (id: string) =>
    apiRequest<void>(`/products/${id}`, {
      method: 'DELETE',
    }),
};

// ============================================
// BILLING API
// ============================================
export const billingApi = {
  getSummary: () => apiRequest<any>('/billing/summary'),
  getCompanyReport: (fromDate?: string, toDate?: string, birdType?: string) => {
    const params = new URLSearchParams();
    if (fromDate) params.append('from', fromDate);
    if (toDate) params.append('to', toDate);
    if (birdType && birdType !== 'all') params.append('birdType', birdType);
    const qs = params.toString();
    return apiRequest<any>(`/billing/company-report${qs ? `?${qs}` : ''}`);
  },

  // Parties
  getParties: () => apiRequest<any[]>('/billing/parties'),
  getParty: (id: string) => apiRequest<any>(`/billing/parties/${id}`),
  createParty: (data: any) => apiRequest<any>('/billing/parties', { method: 'POST', body: JSON.stringify(data) }),
  updateParty: (id: string, data: any) => apiRequest<any>(`/billing/parties/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteParty: (id: string) => apiRequest<void>(`/billing/parties/${id}`, { method: 'DELETE' }),

  // Sales
  getSales: (partyId?: string) => apiRequest<any[]>(`/billing/sales${partyId ? `?partyId=${partyId}` : ''}`),
  createSale: (data: any) => apiRequest<any>('/billing/sales', { method: 'POST', body: JSON.stringify(data) }),
  updateSale: (id: string, data: any) => apiRequest<any>(`/billing/sales/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteSale: (id: string) => apiRequest<void>(`/billing/sales/${id}`, { method: 'DELETE' }),

  // Payments
  getPayments: (partyId?: string) => apiRequest<any[]>(`/billing/payments${partyId ? `?partyId=${partyId}` : ''}`),
  createPayment: (data: any) => apiRequest<any>('/billing/payments', { method: 'POST', body: JSON.stringify(data) }),
  updatePayment: (id: string, data: any) => apiRequest<any>(`/billing/payments/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deletePayment: (id: string) => apiRequest<void>(`/billing/payments/${id}`, { method: 'DELETE' }),

  // Ledger
  getLedger: (partyId: string) => apiRequest<any[]>(`/billing/ledger/${partyId}`),
  getLedgerByName: (name: string) => apiRequest<any[]>(`/billing/ledger-by-name/${encodeURIComponent(name)}`),
  getLedgerByFarmerId: (farmerId: string) => apiRequest<any[]>(`/billing/ledger/by-farmer/${farmerId}`),
  getLedgerByRetailerId: (retailerId: string) => apiRequest<any[]>(`/billing/ledger/by-retailer/${retailerId}`),
};

export const openingBalanceApi = {
  getAll: () => apiRequest<any[]>('/billing/opening-balance'),
  update: (partyType: 'farmer' | 'retailer', partyId: string, amount: number) =>
    apiRequest<any>('/billing/opening-balance', {
      method: 'POST',
      body: JSON.stringify({ partyType, partyId, amount }),
    }),
};
