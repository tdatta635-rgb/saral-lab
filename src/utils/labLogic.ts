import type {
  AgeUnit,
  BillFormatConfig,
  DiscountType,
  Gender,
  LabSettings,
  LabTest,
  OrderParameterResult,
  OrderStatus,
  OrderedTest,
  OutsourceLab,
  PatientOrder,
  PaymentMode,
  PaymentStatus,
  ReportFormatConfig,
  ResultFlag,
  TestParameterDef,
  UserRole,
} from '../types';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'tdatta635@gmail.com';

const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;

export function isSafeImageDataUrl(value: string | undefined | null): boolean {
  if (!value) return true;
  return value.length <= 120000 && SAFE_IMAGE_DATA_URL_RE.test(value);
}

export function emailToInviteKey(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replaceAll('@', '_at_')
    .replaceAll('.', '_dot_')
    .replace(/[^a-zA-Z0-9_\-]/g, '_');
}

export function sanitizeId(input: string, prefix = 'id'): string {
  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return cleaned || `${prefix}_${Date.now()}`;
}

export function todayIsoDate(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDisplayDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthIdx = Number(m) - 1;
  if (monthIdx < 0 || monthIdx > 11) return isoDate;
  return `${d} ${months[monthIdx]} ${y}`;
}

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `₹${safe.toLocaleString('en-IN', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Formats a Date or epoch ms as YYYYMMDD in IST (Asia/Kolkata, UTC+5:30).
 */
export function getIstDateCompact(input: Date | number = new Date()): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) {
    return getIstDateCompact(new Date());
  }
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}${m}${d}`;
}

/**
 * Formats a continuous global serial number with a date in unified SL-YYYYMMDD-XXX format.
 * Serials 1..999 are zero-padded to 3 digits; serials >= 1000 expand naturally.
 */
export function formatUnifiedLabNo(dateCompactOrIso: string, serial: number): string {
  const cleanDate = String(dateCompactOrIso || '').replace(/[^0-9]/g, '').slice(0, 8);
  const datePart = /^\d{8}$/.test(cleanDate) ? cleanDate : getIstDateCompact();
  const safeSerial = Number.isFinite(serial) ? Math.max(1, Math.floor(serial)) : 1;
  const seq = String(safeSerial).padStart(3, '0');
  return `SL-${datePart}-${seq}`;
}

/**
 * Formats a continuous numeric serial number (1, 2, 3...) as a plain string.
 */
export function formatSerialLabNo(serial: number): string {
  const safe = Number.isFinite(serial) ? Math.max(1, Math.floor(serial)) : 1;
  return String(safe);
}

/**
 * Extracts a comparable millisecond timestamp from createdAt only (returns 0 if unavailable).
 */
function extractCreatedAtMs(
  createdAt: PatientOrder['createdAt'] | string | null | undefined,
): number {
  const created = createdAt as
    | { toMillis?: () => number; toDate?: () => Date; seconds?: number; nanoseconds?: number }
    | string
    | null
    | undefined;
  if (created && typeof created === 'object') {
    try {
      if (typeof created.toMillis === 'function') {
        const ms = created.toMillis();
        if (Number.isFinite(ms)) return ms;
      }
      if (typeof created.toDate === 'function') {
        const ms = created.toDate().getTime();
        if (Number.isFinite(ms)) return ms;
      }
      if (typeof created.seconds === 'number' && Number.isFinite(created.seconds)) {
        const nanos = typeof created.nanoseconds === 'number' ? created.nanoseconds : 0;
        return created.seconds * 1000 + Math.floor(nanos / 1_000_000);
      }
    } catch {
      return 0;
    }
  } else if (typeof created === 'string') {
    const parsed = Date.parse(created);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

/**
 * Extracts a comparable millisecond timestamp for chronological ordering.
 */
export function extractOrderSortTimeMs(
  order: Pick<PatientOrder, 'createdAt' | 'visitDate'>,
): number {
  const createdMs = extractCreatedAtMs(order.createdAt);
  if (createdMs > 0) return createdMs;

  if (order.visitDate && /^\d{4}-\d{2}-\d{2}$/.test(order.visitDate.trim())) {
    const parsed = Date.parse(`${order.visitDate.trim()}T00:00:00+05:30`);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

/**
 * Derives an existing order's registration date as YYYYMMDD in IST.
 * Prefers createdAt converted to IST; falls back to visitDate if createdAt is missing.
 */
export function getOrderIstDateCompact(
  order: Pick<PatientOrder, 'createdAt' | 'visitDate'>,
): string {
  const createdMs = extractCreatedAtMs(order.createdAt);
  if (createdMs > 0) return getIstDateCompact(createdMs);
  if (order.visitDate && /^\d{4}-\d{2}-\d{2}$/.test(order.visitDate.trim())) {
    return order.visitDate.trim().replaceAll('-', '');
  }
  return getIstDateCompact();
}

const UNIFIED_LAB_NO_RE = /^SL-(\d{8})-(\d{3,})$/;

/**
 * Checks whether an order already uses the unified continuous SL-YYYYMMDD-XXX format
 * matching its stored global serialNo.
 */
export function isContinuousSerialOrder(
  order: Pick<PatientOrder, 'labNo' | 'serialNo'>,
): boolean {
  if (typeof order.serialNo !== 'number' || !Number.isInteger(order.serialNo) || order.serialNo < 1) {
    return false;
  }
  const match = (order.labNo || '').trim().match(UNIFIED_LAB_NO_RE);
  if (!match) return false;
  return match[2] === String(order.serialNo).padStart(3, '0');
}

/**
 * Returns the global numeric serial number for an order, or 0 if not yet migrated.
 * Does NOT blindly parse the suffix of legacy daily-resetting SL-YYYYMMDD-XXX strings
 * unless an authoritative serialNo is present.
 */
export function getOrderNumericSerial(
  order: Pick<PatientOrder, 'labNo' | 'serialNo'>,
): number {
  if (typeof order.serialNo === 'number' && Number.isInteger(order.serialNo) && order.serialNo >= 1) {
    return order.serialNo;
  }
  if (/^\d+$/.test((order.labNo || '').trim())) {
    const parsed = Number((order.labNo || '').trim());
    if (Number.isInteger(parsed) && parsed >= 1) return parsed;
  }
  return 0;
}

/**
 * Sorts orders newest-first by continuous global serial number descending (e.g., 010, 009... -> 001),
 * falling back to registration timestamp descending for unmigrated legacy orders.
 */
export function sortOrdersBySerialDesc(orders: PatientOrder[]): PatientOrder[] {
  return [...orders].sort((a, b) => {
    const serA = getOrderNumericSerial(a);
    const serB = getOrderNumericSerial(b);
    if (serA !== serB) {
      if (serA > 0 && serB > 0) return serB - serA;
      const timeDiff = extractOrderSortTimeMs(b) - extractOrderSortTimeMs(a);
      if (timeDiff !== 0) return timeDiff;
      return serB - serA;
    }
    const timeDiff = extractOrderSortTimeMs(b) - extractOrderSortTimeMs(a);
    if (timeDiff !== 0) return timeDiff;
    return b.id.localeCompare(a.id);
  });
}

export interface SerialMigrationUpdate {
  id: string;
  serialNo: number;
  labNo: string;
  legacyLabNo?: string;
}

export interface SerialMigrationPlan {
  updates: SerialMigrationUpdate[];
  nextLastSerial: number;
  unchangedCount: number;
  totalOrders: number;
}

/**
 * Builds an idempotent chronological merge & re-numbering plan assigning continuous
 * unified SL-YYYYMMDD-XXX numbers (oldest = 001, newest = 00N) using each order's own
 * registration date in IST. Preserves previous Lab No inside legacyLabNo without
 * overwriting an already archived legacyLabNo.
 */
export function buildSerialMigrationPlan(orders: PatientOrder[]): SerialMigrationPlan {
  const orderedAsc = [...orders].sort((a, b) => {
    const timeA = extractOrderSortTimeMs(a);
    const timeB = extractOrderSortTimeMs(b);
    if (timeA !== timeB) return timeA - timeB;
    const visitCmp = (a.visitDate || '').localeCompare(b.visitDate || '');
    if (visitCmp !== 0) return visitCmp;
    const serA = getOrderNumericSerial(a);
    const serB = getOrderNumericSerial(b);
    if (serA > 0 && serB > 0 && serA !== serB) return serA - serB;
    const labCmp = (a.labNo || '').localeCompare(b.labNo || '');
    if (labCmp !== 0) return labCmp;
    return a.id.localeCompare(b.id);
  });

  const updates: SerialMigrationUpdate[] = [];
  let unchangedCount = 0;

  orderedAsc.forEach((order, idx) => {
    const nextSerial = idx + 1;
    const dateCompact = getOrderIstDateCompact(order);
    const nextLabNo = formatUnifiedLabNo(dateCompact, nextSerial);
    const currentLabNo = (order.labNo || '').trim();
    const existingLegacy = (order.legacyLabNo || '').trim();

    const preservedLegacy = existingLegacy || currentLabNo;

    const sameSerial = order.serialNo === nextSerial;
    const sameLabNo = currentLabNo === nextLabNo;
    const sameLegacy = preservedLegacy ? existingLegacy === preservedLegacy : true;

    if (sameSerial && sameLabNo && sameLegacy) {
      unchangedCount += 1;
      return;
    }

    const patch: SerialMigrationUpdate = {
      id: order.id,
      serialNo: nextSerial,
      labNo: nextLabNo,
    };
    if (preservedLegacy && preservedLegacy !== existingLegacy) {
      patch.legacyLabNo = preservedLegacy.slice(0, 40);
    }
    updates.push(patch);
  });

  return {
    updates,
    nextLastSerial: orderedAsc.length,
    unchangedCount,
    totalOrders: orderedAsc.length,
  };
}

/**
 * Checks whether an order matches a search query across patient name, unified SL-YYYYMMDD-XXX
 * lab no, global serial (e.g. "9", "#9", "009"), archived legacyLabNo, mobile, or tests.
 */
export function matchesOrderSearch(order: PatientOrder, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const serialText = order.serialNo ? String(order.serialNo) : '';
  const paddedSerial = order.serialNo ? String(order.serialNo).padStart(3, '0') : '';
  return (
    order.patientName.toLowerCase().includes(q) ||
    order.labNo.toLowerCase().includes(q) ||
    (serialText && (serialText === q || `#${serialText}` === q)) ||
    (paddedSerial && (paddedSerial === q || `#${paddedSerial}` === q)) ||
    (order.legacyLabNo || '').toLowerCase().includes(q) ||
    order.mobile.includes(q) ||
    order.tests.some((t) => t.name.toLowerCase().includes(q) || t.code.toLowerCase().includes(q))
  );
}

/** @deprecated Legacy daily-reset helper kept only for reference; new orders use formatUnifiedLabNo with atomic global counter. */
export function generateLabNo(visitDate: string, existingCountForDate: number): string {
  const compact = visitDate.replaceAll('-', '');
  const seq = String(existingCountForDate + 1).padStart(3, '0');
  return `SL-${compact}-${seq}`;
}

export interface BillCalculation {
  subtotal: number;
  discountAmount: number;
  discountPct: number;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  paymentStatus: PaymentStatus;
  exceedsTechLimit: boolean;
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function calculateBill(params: {
  subtotal: number;
  discountType: DiscountType;
  discountValue: number;
  paidAmount: number;
  role: UserRole;
  maxTechnicianDiscountPct: number;
}): BillCalculation {
  const subtotal = Math.max(0, round2(Number.isFinite(params.subtotal) ? params.subtotal : 0));
  const rawDiscountVal = Math.max(0, Number.isFinite(params.discountValue) ? params.discountValue : 0);

  let discountAmount = 0;
  if (params.discountType === 'percent') {
    const pct = Math.min(100, rawDiscountVal);
    discountAmount = round2((subtotal * pct) / 100);
  } else {
    discountAmount = Math.min(subtotal, round2(rawDiscountVal));
  }

  discountAmount = Math.min(subtotal, Math.max(0, discountAmount));
  const discountPct = subtotal > 0 ? round2((discountAmount / subtotal) * 100) : 0;
  const maxPct = Math.max(0, Math.min(100, params.maxTechnicianDiscountPct));
  const exceedsTechLimit = params.role !== 'admin' && discountPct > maxPct + 0.01;

  const totalAmount = Math.max(0, round2(subtotal - discountAmount));
  const rawPaid = Math.max(0, Number.isFinite(params.paidAmount) ? params.paidAmount : 0);
  const paidAmount = Math.min(totalAmount, round2(rawPaid));
  const balanceDue = Math.max(0, round2(totalAmount - paidAmount));

  let paymentStatus: PaymentStatus = 'unpaid';
  if (totalAmount === 0 || balanceDue === 0) {
    paymentStatus = 'paid';
  } else if (paidAmount > 0) {
    paymentStatus = 'partial';
  }

  return {
    subtotal,
    discountAmount,
    discountPct,
    totalAmount,
    paidAmount,
    balanceDue,
    paymentStatus,
    exceedsTechLimit,
  };
}

export function applyDuePayment(params: {
  totalAmount: number;
  currentPaidAmount: number;
  receivedNow: number;
}): {
  paidAmount: number;
  balanceDue: number;
  paymentStatus: PaymentStatus;
  acceptedAmount: number;
} {
  const total = Math.max(0, round2(Number.isFinite(params.totalAmount) ? params.totalAmount : 0));
  const currentPaid = Math.min(
    total,
    Math.max(0, round2(Number.isFinite(params.currentPaidAmount) ? params.currentPaidAmount : 0)),
  );
  const currentDue = Math.max(0, round2(total - currentPaid));
  const rawReceived = Math.max(0, round2(Number.isFinite(params.receivedNow) ? params.receivedNow : 0));
  const acceptedAmount = Math.min(currentDue, rawReceived);
  const paidAmount = Math.min(total, round2(currentPaid + acceptedAmount));
  const balanceDue = Math.max(0, round2(total - paidAmount));
  const paymentStatus: PaymentStatus =
    total === 0 || balanceDue === 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';
  return { paidAmount, balanceDue, paymentStatus, acceptedAmount };
}

export function resolveReferenceRange(
  param: Pick<OrderParameterResult, 'refRange' | 'refMale' | 'refFemale'>,
  gender: Gender,
): string {
  if (gender === 'Male' && param.refMale.trim()) return param.refMale.trim();
  if (gender === 'Female' && param.refFemale.trim()) return param.refFemale.trim();
  return param.refRange.trim();
}

export function isBloodGroupOrRhParam(name: string | undefined): boolean {
  if (!name) return false;
  const normalized = name.trim().toLowerCase();
  return (
    /\bblood\s*(?:group|grp|type|typing)\b/.test(normalized) ||
    /\brh\b/.test(normalized) ||
    /\brhesus\b/.test(normalized) ||
    /\babo\b/.test(normalized)
  );
}

export function getDisplayResultFlag(
  param: Pick<OrderParameterResult, 'name' | 'value' | 'flag'>,
): ResultFlag {
  const lower = (param.value || '').trim().toLowerCase();
  if (
    isBloodGroupOrRhParam(param.name) &&
    (lower === 'positive' ||
      lower === 'negative' ||
      lower === 'pos' ||
      lower === 'neg' ||
      lower === '+' ||
      lower === '-')
  ) {
    return 'none';
  }
  return param.flag;
}

export function evaluateResultFlag(
  param: Pick<OrderParameterResult, 'paramType' | 'refRange' | 'refMale' | 'refFemale' | 'abnormalOptions'> & {
    name?: string;
  },
  value: string,
  gender: Gender,
): ResultFlag {
  const trimmed = value.trim();
  if (!trimmed) return 'none';

  if (param.paramType === 'select' || param.paramType === 'text') {
    const lower = trimmed.toLowerCase();
    if (
      isBloodGroupOrRhParam(param.name) &&
      (lower === 'positive' ||
        lower === 'negative' ||
        lower === 'pos' ||
        lower === 'neg' ||
        lower === '+' ||
        lower === '-')
    ) {
      return 'none';
    }
    const explicitAbnormal = param.abnormalOptions.some((opt) => opt.trim().toLowerCase() === lower);
    if (explicitAbnormal) return 'abnormal';
    if (
      lower === 'reactive' ||
      lower === 'positive' ||
      lower === 'weakly positive' ||
      lower === 'detected' ||
      lower === 'present'
    ) {
      return 'abnormal';
    }
    if (
      lower === 'non-reactive' ||
      lower === 'non reactive' ||
      lower === 'negative' ||
      lower === 'absent' ||
      lower === 'not detected' ||
      lower === 'normal'
    ) {
      return 'normal';
    }
    return 'none';
  }

  const num = Number(trimmed);
  if (!Number.isFinite(num)) return 'none';

  const rangeText = resolveReferenceRange(param, gender);
  if (!rangeText) return 'none';

  // Match "13.0 - 17.0" or "13–17"
  const betweenMatch = rangeText.match(/(-?\d+(?:\.\d+)?)\s*[-–—to]+\s*(-?\d+(?:\.\d+)?)/i);
  if (betweenMatch) {
    const low = Number(betweenMatch[1]);
    const high = Number(betweenMatch[2]);
    if (Number.isFinite(low) && Number.isFinite(high) && low <= high) {
      if (num < low) return 'low';
      if (num > high) return 'high';
      return 'normal';
    }
  }

  // Match "< 100" or "<= 100"
  const ltMatch = rangeText.match(/^(?:<|<=|up\s*to)\s*(-?\d+(?:\.\d+)?)/i);
  if (ltMatch) {
    const maxVal = Number(ltMatch[1]);
    const inclusive = rangeText.trim().startsWith('<=') || /^up\s*to/i.test(rangeText.trim());
    if (Number.isFinite(maxVal)) {
      const isAbnormal = inclusive ? num > maxVal : num >= maxVal;
      return isAbnormal ? 'high' : 'normal';
    }
  }

  // Match "> 40" or ">= 40"
  const gtMatch = rangeText.match(/^(?:>|>=)\s*(-?\d+(?:\.\d+)?)/i);
  if (gtMatch) {
    const minVal = Number(gtMatch[1]);
    const inclusive = rangeText.trim().startsWith('>=');
    if (Number.isFinite(minVal)) {
      const isAbnormal = inclusive ? num < minVal : num <= minVal;
      return isAbnormal ? 'low' : 'normal';
    }
  }

  return 'none';
}

export const HOME_COLLECTION_TEST_ID = 'charge_home_collection';
export const HOME_COLLECTION_CODE = 'HOME';
export const ONLY_OUTSOURCED_REPORT_MESSAGE =
  'Only outsourced tests in this order – provide external lab report directly';

export function isServiceChargeTest(test: Pick<OrderedTest, 'testId' | 'code'>): boolean {
  return test.testId === HOME_COLLECTION_TEST_ID || test.code === HOME_COLLECTION_CODE;
}

export function isOutsourcedTest(test: Pick<OrderedTest, 'executionMode' | 'category'>): boolean {
  if (test.executionMode === 'outsource') return true;
  const cat = String(test.category || '').trim().toLowerCase();
  return cat.includes('outsource');
}

export function getPrintableReportTests(tests: OrderedTest[]): OrderedTest[] {
  return tests.filter((t) => !isServiceChargeTest(t) && !isOutsourcedTest(t));
}

export function getPrintableReportCategories(tests: OrderedTest[]): string[] {
  const printable = getPrintableReportTests(tests);
  const categories: string[] = [];
  for (const t of printable) {
    if (!categories.includes(t.category)) categories.push(t.category);
  }
  return categories;
}

export function buildHomeCollectionItem(fee: number): OrderedTest {
  const safeFee = Math.max(0, round2(Number.isFinite(fee) ? fee : 0));
  return {
    testId: HOME_COLLECTION_TEST_ID,
    name: 'Home Collection Fee',
    code: HOME_COLLECTION_CODE,
    category: 'Service Charge',
    sampleType: 'Home Visit',
    executionMode: 'in_house',
    rate: safeFee,
    method: '',
    kitName: '',
    kitLotNo: '',
    kitExpiry: '',
    outsourceLabId: '',
    outsourceLabName: '',
    outsourceStatus: 'pending',
    outsourceRefNo: '',
    outsourceCost: 0,
    remarks: '',
    verified: true,
    parameters: [],
  };
}

export function deriveOrderStatus(tests: OrderedTest[]): OrderStatus {
  const medicalTests = tests.filter((t) => !isServiceChargeTest(t));
  if (medicalTests.length === 0) return 'pending';
  const allVerified = medicalTests.every((t) => {
    if (t.executionMode === 'outsource') {
      return t.verified || t.outsourceStatus === 'received';
    }
    return t.verified;
  });
  if (allVerified) return 'ready';

  const anyValue = medicalTests.some(
    (t) =>
      t.verified ||
      (t.executionMode === 'outsource' && t.outsourceStatus !== 'pending') ||
      t.parameters.some((p) => p.value.trim().length > 0),
  );
  return anyValue ? 'partial' : 'pending';
}

export function isOrderReportReady(orderStatus: OrderStatus): boolean {
  return orderStatus === 'ready' || orderStatus === 'reported';
}

export function testHasEnteredValues(test: OrderedTest): boolean {
  if (isServiceChargeTest(test)) return false;
  if (test.verified) return true;
  if (test.executionMode === 'outsource' && test.outsourceStatus !== 'pending') return true;
  return (test.parameters || []).some((p) => String(p.value || '').trim().length > 0);
}

export function buildOrderedTestFromCatalog(
  test: LabTest,
  outsourceLabs: OutsourceLab[],
): OrderedTest {
  const defaultLab =
    outsourceLabs.find((l) => l.id === test.defaultOutsourceLabId) || outsourceLabs[0];
  return {
    testId: test.id,
    name: test.name,
    code: test.code,
    category: test.category,
    sampleType: test.sampleType,
    executionMode: test.executionMode,
    rate: test.rate,
    method: test.method,
    kitName: test.kitName,
    kitLotNo: '',
    kitExpiry: '',
    outsourceLabId: test.executionMode === 'outsource' ? defaultLab?.id || '' : '',
    outsourceLabName: test.executionMode === 'outsource' ? defaultLab?.name || '' : '',
    outsourceStatus: 'pending',
    outsourceRefNo: '',
    outsourceCost: 0,
    remarks: '',
    verified: false,
    parameters: (test.parameters || [])
      .filter((p) => String(p.name || '').trim().length > 0)
      .map((p) => ({
        id: String(p.id || '').trim() || `p_${Date.now().toString(36)}`,
        name: String(p.name || '').trim(),
        paramType: p.paramType === 'select' || p.paramType === 'text' ? p.paramType : 'numeric',
        unit: String(p.unit || '').trim(),
        refRange: String(p.refRange || '').trim(),
        refMale: String(p.refMale || '').trim(),
        refFemale: String(p.refFemale || '').trim(),
        options: Array.isArray(p.options)
          ? p.options.map((o) => String(o || '').trim()).filter(Boolean)
          : [],
        abnormalOptions: Array.isArray(p.abnormalOptions)
          ? p.abnormalOptions.map((o) => String(o || '').trim()).filter(Boolean)
          : [],
        value: String(p.defaultValue || ''),
        flag: 'none',
      })),
  };
}

export interface EditedOrderResult {
  order: PatientOrder;
  overpaidRefund: number;
  discountClamped: boolean;
}

export function recalculateEditedOrder(
  originalOrder: PatientOrder,
  edits: {
    patientName: string;
    age: number;
    ageUnit: AgeUnit;
    gender: Gender;
    mobile: string;
    referredBy: string;
    tests: OrderedTest[];
  },
): EditedOrderResult {
  // Preserve original OrderedTest objects (entered values, flags, remarks, verification, outsource tracking)
  // for any test kept by testId; drop removed tests; keep newly added tests blank.
  const existingById = new Map<string, OrderedTest>();
  for (const t of originalOrder.tests) {
    existingById.set(t.testId, t);
  }

  const nextTests = edits.tests.map((incoming) => {
    const prev = existingById.get(incoming.testId);
    if (!prev) return incoming;
    // Allow updating Home Collection Fee rate while keeping all medical test results untouched
    if (isServiceChargeTest(incoming) && incoming.rate !== prev.rate) {
      return { ...prev, rate: Math.max(0, round2(Number.isFinite(incoming.rate) ? incoming.rate : 0)) };
    }
    return prev;
  });

  const subtotal = Math.max(
    0,
    round2(nextTests.reduce((sum, t) => sum + (Number.isFinite(t.rate) ? Math.max(0, t.rate) : 0), 0)),
  );

  const discountType = originalOrder.discountType;
  let discountValue = Math.max(0, Number.isFinite(originalOrder.discountValue) ? originalOrder.discountValue : 0);
  let discountClamped = false;

  let discountAmount = 0;
  if (discountType === 'percent') {
    const pct = Math.min(100, discountValue);
    discountValue = pct;
    discountAmount = round2((subtotal * pct) / 100);
  } else {
    if (discountValue > subtotal) {
      discountValue = subtotal;
      discountClamped = true;
    }
    discountAmount = Math.min(subtotal, round2(discountValue));
  }

  const totalAmount = Math.max(0, round2(subtotal - discountAmount));
  const alreadyPaid = Math.max(0, round2(Number.isFinite(originalOrder.paidAmount) ? originalOrder.paidAmount : 0));
  const overpaidRefund = Math.max(0, round2(alreadyPaid - totalAmount));
  const paidAmount = Math.min(totalAmount, alreadyPaid);
  const balanceDue = Math.max(0, round2(totalAmount - paidAmount));
  const paymentStatus: PaymentStatus =
    totalAmount === 0 || balanceDue === 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';

  const hasOutsource = nextTests.some((t) => t.executionMode === 'outsource');
  const medicalTests = nextTests.filter((t) => !isServiceChargeTest(t));
  const sampleTypes = Array.from(new Set(medicalTests.map((t) => String(t.sampleType || '').trim()).filter(Boolean)));
  const nextSampleType = (sampleTypes.join(', ') || originalOrder.sampleType || 'Blood').slice(0, 60);
  const orderStatus = deriveOrderStatus(nextTests);

  return {
    order: {
      ...originalOrder,
      patientName: edits.patientName.trim().slice(0, 120),
      age: Math.min(150, Math.max(0, Number.isFinite(edits.age) ? edits.age : 0)),
      ageUnit: edits.ageUnit,
      gender: edits.gender,
      mobile: edits.mobile.trim().slice(0, 20),
      referredBy: (edits.referredBy.trim() || 'Self').slice(0, 120),
      sampleType: nextSampleType,
      tests: nextTests,
      orderStatus,
      hasOutsource,
      subtotal,
      discountType,
      discountValue,
      discountAmount,
      totalAmount,
      paidAmount,
      balanceDue,
      paymentStatus,
    },
    overpaidRefund,
    discountClamped,
  };
}

export type WhatsAppSendMode = 'report' | 'bill' | 'both' | 'due';

export function normalizePhoneForWhatsApp(mobile: string): string {
  const digits = mobile.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

export function isValidWhatsAppPhone(mobile: string): boolean {
  const normalized = normalizePhoneForWhatsApp(mobile);
  return normalized.length >= 10 && normalized.length <= 15;
}

export function buildWhatsAppMessage(params: {
  order: PatientOrder;
  labName: string;
  labPhone: string;
  template: string;
  includeResultsSummary: boolean;
  mode?: WhatsAppSendMode;
}): string {
  const { order, labName, labPhone, template, includeResultsSummary, mode = 'report' } = params;
  const testNames = order.tests.filter((t) => !isServiceChargeTest(t)).map((t) => t.name).join(', ');
  const dateLabel = formatDisplayDate(order.visitDate);
  const contactLine = labPhone.trim() ? `\n\nContact: ${labPhone.trim()}` : '';

  if (mode === 'both') {
    const itemLines = order.tests.map((t) => `• ${t.name}: ${formatINR(t.rate)}`);
    const statusText =
      order.orderStatus === 'ready' || order.orderStatus === 'reported' ? 'READY' : 'IN PROCESS';
    const paymentLine =
      order.balanceDue === 0
        ? `Paid: ${formatINR(order.paidAmount)} (${order.paymentMode.toUpperCase()}) — Paid in Full`
        : `Paid: ${formatINR(order.paidAmount)} (${order.paymentMode.toUpperCase()})\nBalance Due: ${formatINR(order.balanceDue)}`;
    const discountLine =
      order.discountAmount > 0 ? `\nDiscount: -${formatINR(order.discountAmount)}` : '';
    let msg =
      `Hello ${order.patientName},\n` +
      `Please find your *Pathology Report & Bill PDF* from *${labName}*.\n\n` +
      `Lab No: ${order.labNo}\n` +
      `Date: ${dateLabel}\n` +
      `Report Status: ${statusText}\n\n` +
      `*Tests & Bill*\n${itemLines.join('\n')}\n\n` +
      `Subtotal: ${formatINR(order.subtotal)}${discountLine}\n` +
      `*Total Amount: ${formatINR(order.totalAmount)}*\n` +
      `${paymentLine}`;

    if (includeResultsSummary) {
      const lines: string[] = [];
      for (const test of order.tests) {
        if (isServiceChargeTest(test)) continue;
        if (test.executionMode === 'outsource' && test.outsourceStatus !== 'received') {
          lines.push(`• ${test.name}: Outsourced (${test.outsourceLabName || 'External Lab'}) — Pending`);
          continue;
        }
        const filled = test.parameters.filter((p) => p.value.trim().length > 0);
        if (filled.length > 0) {
          const paramSummary = filled
            .slice(0, 6)
            .map((p) => {
              const flag = getDisplayResultFlag(p);
              return `${p.name}: ${p.value}${p.unit ? ` ${p.unit}` : ''}${flag === 'high' ? ' (H)' : flag === 'low' ? ' (L)' : flag === 'abnormal' ? ' (*)' : ''}`;
            })
            .join(', ');
          lines.push(`• ${test.name}: ${paramSummary}`);
        }
      }
      if (lines.length > 0) {
        msg += `\n\nResult Summary:\n${lines.join('\n')}`;
      }
    }

    return msg + contactLine;
  }

  if (mode === 'bill') {
    const itemLines = order.tests.map((t) => `• ${t.name}: ${formatINR(t.rate)}`);
    const paymentLine =
      order.balanceDue === 0
        ? `Paid: ${formatINR(order.paidAmount)} (${order.paymentMode.toUpperCase()}) — Paid in Full`
        : `Paid: ${formatINR(order.paidAmount)} (${order.paymentMode.toUpperCase()})\nBalance Due: ${formatINR(order.balanceDue)}`;
    const discountLine =
      order.discountAmount > 0 ? `\nDiscount: -${formatINR(order.discountAmount)}` : '';
    return (
      `Hello ${order.patientName},\n` +
      `Thank you for visiting *${labName}*.\n\n` +
      `*BILL / RECEIPT*\n` +
      `Lab No: ${order.labNo}\n` +
      `Date: ${dateLabel}\n\n` +
      `Tests:\n${itemLines.join('\n')}\n\n` +
      `Subtotal: ${formatINR(order.subtotal)}${discountLine}\n` +
      `*Total Amount: ${formatINR(order.totalAmount)}*\n` +
      `${paymentLine}` +
      contactLine
    );
  }

  if (mode === 'due') {
    return (
      `Hello ${order.patientName},\n` +
      `This is a gentle reminder from *${labName}* regarding your pending lab bill.\n\n` +
      `Lab No: ${order.labNo}\n` +
      `Date: ${dateLabel}\n` +
      `Tests: ${testNames}\n` +
      `Total Bill: ${formatINR(order.totalAmount)}\n` +
      `Already Paid: ${formatINR(order.paidAmount)}\n` +
      `*Balance Due: ${formatINR(order.balanceDue)}*\n\n` +
      `Please clear the pending balance at your convenience. Ignore if already paid.` +
      contactLine
    );
  }

  const baseTemplate =
    template.trim() ||
    'Hello {patientName}, your pathology report from {labName} (Lab No: {labNo}, Date: {date}) for {tests} is {status}. Total Bill: {total}, Paid: {paid}, Balance Due: {balance}.';

  let msg = baseTemplate
    .replaceAll('{patientName}', order.patientName)
    .replaceAll('{labName}', labName)
    .replaceAll('{labNo}', order.labNo)
    .replaceAll('{date}', dateLabel)
    .replaceAll('{tests}', testNames)
    .replaceAll('{status}', order.orderStatus === 'ready' || order.orderStatus === 'reported' ? 'READY' : 'IN PROCESS')
    .replaceAll('{total}', formatINR(order.totalAmount))
    .replaceAll('{paid}', formatINR(order.paidAmount))
    .replaceAll('{balance}', formatINR(order.balanceDue));

  if (includeResultsSummary) {
    const lines: string[] = [];
    for (const test of order.tests) {
      if (test.executionMode === 'outsource' && test.outsourceStatus !== 'received') {
        lines.push(`• ${test.name}: Outsourced (${test.outsourceLabName || 'External Lab'}) — Pending`);
        continue;
      }
      const filled = test.parameters.filter((p) => p.value.trim().length > 0);
      if (filled.length > 0) {
        const paramSummary = filled
          .slice(0, 6)
          .map((p) => {
            const flag = getDisplayResultFlag(p);
            return `${p.name}: ${p.value}${p.unit ? ` ${p.unit}` : ''}${flag === 'high' ? ' (H)' : flag === 'low' ? ' (L)' : flag === 'abnormal' ? ' (*)' : ''}`;
          })
          .join(', ');
        lines.push(`• ${test.name}: ${paramSummary}`);
      }
    }
    if (lines.length > 0) {
      msg += `\n\nResult Summary:\n${lines.join('\n')}`;
    }
  }

  return msg + contactLine;
}

export function buildWhatsAppUrl(mobile: string, message: string): string {
  const phone = normalizePhoneForWhatsApp(mobile);
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export interface CollectionSummary {
  patientCount: number;
  grossTotal: number;
  totalDiscount: number;
  netBilled: number;
  totalCollected: number;
  totalDue: number;
  byPaymentMode: Record<PaymentMode, number>;
  inHouseTestCount: number;
  rapidKitTestCount: number;
  outsourceTestCount: number;
  outsourceBilledValue: number;
}

export function summarizeCollection(orders: PatientOrder[]): CollectionSummary {
  const summary: CollectionSummary = {
    patientCount: orders.length,
    grossTotal: 0,
    totalDiscount: 0,
    netBilled: 0,
    totalCollected: 0,
    totalDue: 0,
    byPaymentMode: { cash: 0, upi: 0, card: 0, credit: 0 },
    inHouseTestCount: 0,
    rapidKitTestCount: 0,
    outsourceTestCount: 0,
    outsourceBilledValue: 0,
  };

  for (const order of orders) {
    summary.grossTotal = round2(summary.grossTotal + order.subtotal);
    summary.totalDiscount = round2(summary.totalDiscount + order.discountAmount);
    summary.netBilled = round2(summary.netBilled + order.totalAmount);
    summary.totalCollected = round2(summary.totalCollected + order.paidAmount);
    summary.totalDue = round2(summary.totalDue + order.balanceDue);
    summary.byPaymentMode[order.paymentMode] = round2(
      (summary.byPaymentMode[order.paymentMode] || 0) + order.paidAmount,
    );

    for (const t of order.tests) {
      if (t.executionMode === 'in_house') summary.inHouseTestCount += 1;
      else if (t.executionMode === 'rapid_kit') summary.rapidKitTestCount += 1;
      else {
        summary.outsourceTestCount += 1;
        summary.outsourceBilledValue = round2(summary.outsourceBilledValue + t.rate);
      }
    }
  }

  return summary;
}

export function escapeCsvCell(value: string | number): string {
  const raw = String(value);
  const needsFormulaGuard = typeof value === 'string' && /^[=+\-@\t\r]/.test(raw);
  const str = needsFormulaGuard ? `'${raw}` : raw;
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function buildCollectionCsv(orders: PatientOrder[]): string {
  const headers = [
    'Lab No',
    'Date',
    'Patient Name',
    'Age/Gender',
    'Mobile',
    'Referred By',
    'Tests',
    'Subtotal',
    'Discount',
    'Net Total',
    'Paid',
    'Balance Due',
    'Payment Mode',
    'Status',
  ];
  const rows = orders.map((o) => [
    o.labNo,
    o.visitDate,
    o.patientName,
    `${o.age} ${o.ageUnit} / ${o.gender}`,
    o.mobile,
    o.referredBy,
    o.tests.map((t) => t.name).join('; '),
    o.subtotal.toFixed(2),
    o.discountAmount.toFixed(2),
    o.totalAmount.toFixed(2),
    o.paidAmount.toFixed(2),
    o.balanceDue.toFixed(2),
    o.paymentMode.toUpperCase(),
    o.paymentStatus.toUpperCase(),
  ]);
  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

function normalizeStrList(arr: string[] | undefined): string[] {
  if (!Array.isArray(arr)) return [];
  return arr.map((s) => String(s || '').trim()).filter(Boolean);
}

function listsEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((item, idx) => item === b[idx]);
}

export function normalizeCatalogParameter(param: TestParameterDef, initialValue?: string): OrderParameterResult {
  const options = normalizeStrList(param.options);
  const abnormalOptions = normalizeStrList(param.abnormalOptions);
  return {
    id: String(param.id || '').trim() || `p_${Date.now().toString(36)}`,
    name: String(param.name || '').trim(),
    paramType: param.paramType === 'select' || param.paramType === 'text' ? param.paramType : 'numeric',
    unit: String(param.unit || '').trim(),
    refRange: String(param.refRange || '').trim(),
    refMale: String(param.refMale || '').trim(),
    refFemale: String(param.refFemale || '').trim(),
    options,
    abnormalOptions,
    value: initialValue !== undefined ? initialValue : String(param.defaultValue || ''),
    flag: 'none',
  };
}

export function findMatchingCatalogTest(
  orderedTest: OrderedTest,
  catalogTests: LabTest[],
): LabTest | undefined {
  const byId = catalogTests.find((c) => c.id === orderedTest.testId);
  if (byId) return byId;

  const targetName = (orderedTest.name || '').trim().toLowerCase();
  if (targetName) {
    const byName = catalogTests.find((c) => (c.name || '').trim().toLowerCase() === targetName);
    if (byName) return byName;
  }

  const targetCode = (orderedTest.code || '').trim().toLowerCase();
  if (targetCode && targetCode !== 'custom') {
    const byCode = catalogTests.find((c) => (c.code || '').trim().toLowerCase() === targetCode);
    if (byCode) return byCode;
  }

  return undefined;
}

function isPlaceholderSingleParam(orderedTest: OrderedTest): boolean {
  if (orderedTest.parameters.length !== 1) return false;
  const only = orderedTest.parameters[0];
  return (
    only.id === 'result' &&
    !(only.unit || '').trim() &&
    (only.name || '').trim().toLowerCase() === (orderedTest.name || '').trim().toLowerCase()
  );
}

export function hasCatalogParameterDiff(
  orderedTest: OrderedTest,
  catalogTest: LabTest,
): boolean {
  const catParams = (catalogTest.parameters || []).filter((p) => String(p.name || '').trim().length > 0);
  if (catParams.length === 0) return false;

  if (orderedTest.parameters.length === 0 || isPlaceholderSingleParam(orderedTest)) {
    return true;
  }

  if (!((orderedTest.method || '').trim()) && (catalogTest.method || '').trim()) {
    return true;
  }

  for (const cp of catParams) {
    const cpName = cp.name.trim().toLowerCase();
    const match = orderedTest.parameters.find(
      (op) => op.id === cp.id || (op.name || '').trim().toLowerCase() === cpName,
    );
    if (!match) return true;
    const cpUnit = String(cp.unit || '').trim();
    const cpRef = String(cp.refRange || '').trim();
    const cpRefM = String(cp.refMale || '').trim();
    const cpRefF = String(cp.refFemale || '').trim();
    const cpOpts = normalizeStrList(cp.options);
    const cpAbn = normalizeStrList(cp.abnormalOptions);
    if (
      String(match.unit || '').trim() !== cpUnit ||
      String(match.refRange || '').trim() !== cpRef ||
      String(match.refMale || '').trim() !== cpRefM ||
      String(match.refFemale || '').trim() !== cpRefF ||
      match.paramType !== cp.paramType ||
      !listsEqual(normalizeStrList(match.options), cpOpts) ||
      !listsEqual(normalizeStrList(match.abnormalOptions), cpAbn)
    ) {
      return true;
    }
  }
  return false;
}

export function syncOrderTestWithCatalog(
  orderedTest: OrderedTest,
  catalogTest: LabTest,
  gender: Gender,
  mode: 'hydrate' | 'full',
): OrderedTest {
  const catParams = (catalogTest.parameters || []).filter((p) => String(p.name || '').trim().length > 0);
  const nextMethod = (orderedTest.method || '').trim() || String(catalogTest.method || '').trim();
  const nextKitName = (orderedTest.kitName || '').trim() || String(catalogTest.kitName || '').trim();

  if (catParams.length === 0) {
    return {
      ...orderedTest,
      method: nextMethod,
      kitName: nextKitName,
    };
  }

  const findExisting = (cp: TestParameterDef): OrderParameterResult | undefined => {
    const cpName = cp.name.trim().toLowerCase();
    return orderedTest.parameters.find(
      (op) => op.id === cp.id || (op.name || '').trim().toLowerCase() === cpName,
    );
  };

  if (mode === 'full' || orderedTest.parameters.length === 0 || isPlaceholderSingleParam(orderedTest)) {
    const fallbackSingleVal =
      isPlaceholderSingleParam(orderedTest) && catParams.length === 1
        ? orderedTest.parameters[0].value || ''
        : undefined;

    const syncedFromCatalog: OrderParameterResult[] = catParams.map((cp) => {
      const existing = findExisting(cp);
      const val = existing ? existing.value || '' : fallbackSingleVal !== undefined ? fallbackSingleVal : '';
      const normalized = normalizeCatalogParameter(cp, existing ? val : val || String(cp.defaultValue || ''));
      return {
        ...normalized,
        flag: evaluateResultFlag(normalized, normalized.value, gender),
      };
    });

    const matchedIds = new Set(syncedFromCatalog.map((p) => p.id));
    const matchedNames = new Set(syncedFromCatalog.map((p) => p.name.trim().toLowerCase()));
    const extraCustomRows: OrderParameterResult[] = isPlaceholderSingleParam(orderedTest)
      ? []
      : orderedTest.parameters
          .filter(
            (op) =>
              !matchedIds.has(op.id) &&
              !matchedNames.has((op.name || '').trim().toLowerCase()) &&
              ((op.name || '').trim().length > 0 || (op.value || '').trim().length > 0),
          )
          .map((op) => {
            const safe: OrderParameterResult = {
              id: op.id,
              name: String(op.name || '').trim(),
              paramType: op.paramType === 'select' || op.paramType === 'text' ? op.paramType : 'numeric',
              unit: String(op.unit || '').trim(),
              refRange: String(op.refRange || '').trim(),
              refMale: String(op.refMale || '').trim(),
              refFemale: String(op.refFemale || '').trim(),
              options: normalizeStrList(op.options),
              abnormalOptions: normalizeStrList(op.abnormalOptions),
              value: String(op.value || ''),
              flag: 'none',
            };
            return { ...safe, flag: evaluateResultFlag(safe, safe.value, gender) };
          });

    return {
      ...orderedTest,
      method: nextMethod,
      kitName: nextKitName,
      parameters: [...syncedFromCatalog, ...extraCustomRows],
    };
  }

  // Hydrate mode: preserve existing rows and only fill blank unit/refRange/options/metadata from catalog
  const hydratedParams: OrderParameterResult[] = orderedTest.parameters.map((op) => {
    const opName = (op.name || '').trim().toLowerCase();
    const cp = catParams.find((c) => c.id === op.id || c.name.trim().toLowerCase() === opName);
    if (!cp) {
      const safe: OrderParameterResult = {
        ...op,
        unit: String(op.unit || '').trim(),
        refRange: String(op.refRange || '').trim(),
        refMale: String(op.refMale || '').trim(),
        refFemale: String(op.refFemale || '').trim(),
        options: normalizeStrList(op.options),
        abnormalOptions: normalizeStrList(op.abnormalOptions),
        value: String(op.value || ''),
      };
      return { ...safe, flag: evaluateResultFlag(safe, safe.value, gender) };
    }
    const existingOpts = normalizeStrList(op.options);
    const catOpts = normalizeStrList(cp.options);
    const existingAbn = normalizeStrList(op.abnormalOptions);
    const catAbn = normalizeStrList(cp.abnormalOptions);
    const merged: OrderParameterResult = {
      ...op,
      name: (op.name || '').trim() || cp.name.trim(),
      paramType:
        cp.paramType === 'select' && catOpts.length > 0 && existingOpts.length === 0
          ? 'select'
          : op.paramType,
      unit: (op.unit || '').trim() || String(cp.unit || '').trim(),
      refRange: (op.refRange || '').trim() || String(cp.refRange || '').trim(),
      refMale: (op.refMale || '').trim() || String(cp.refMale || '').trim(),
      refFemale: (op.refFemale || '').trim() || String(cp.refFemale || '').trim(),
      options: existingOpts.length > 0 ? existingOpts : catOpts,
      abnormalOptions: existingAbn.length > 0 ? existingAbn : catAbn,
      value: String(op.value || ''),
    };
    return {
      ...merged,
      flag: evaluateResultFlag(merged, merged.value, gender),
    };
  });

  return {
    ...orderedTest,
    method: nextMethod,
    kitName: nextKitName,
    parameters: hydratedParams,
  };
}

const REPORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatReportAgeGender(age: number, ageUnit: AgeUnit, gender: Gender): string {
  const safeAge = Number.isFinite(age) ? Math.max(0, Math.floor(age)) : 0;
  const gShort = gender === 'Male' ? 'M' : gender === 'Female' ? 'F' : 'O';
  if (ageUnit === 'Months') return `0 Y ${safeAge} M 0 D / ${gShort}`;
  if (ageUnit === 'Days') return `0 Y 0 M ${safeAge} D / ${gShort}`;
  return `${safeAge} Y 0 M 0 D / ${gShort}`;
}

export function formatReportStatus(status: OrderStatus): string {
  if (status === 'ready' || status === 'reported') return 'Final Report';
  if (status === 'partial') return 'Partial Report';
  return 'Pending';
}

export function formatReportDoctor(referredBy: string): string {
  const trimmed = (referredBy || '').trim();
  if (!trimmed || trimmed.toLowerCase() === 'self') return 'Dr.SELF';
  return trimmed;
}

function formatDateToReportString(d: Date): string {
  const day = String(d.getDate()).padStart(2, '0');
  const mon = REPORT_MONTHS[d.getMonth()];
  const year = d.getFullYear();
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  if (hours === 0) hours = 12;
  const hrStr = String(hours).padStart(2, '0');
  return `${day}/${mon}/${year} ${hrStr}:${minutes}${ampm}`;
}

export function formatReportTimestamp(
  value: string | { seconds?: number; toDate?: () => Date } | null | undefined,
  fallbackIsoDate?: string,
): string {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed) return trimmed;
  } else if (value && typeof value === 'object') {
    try {
      if (typeof value.toDate === 'function') {
        const dt = value.toDate();
        if (dt instanceof Date && !Number.isNaN(dt.getTime())) {
          return formatDateToReportString(dt);
        }
      } else if (typeof value.seconds === 'number' && Number.isFinite(value.seconds)) {
        const dt = new Date(value.seconds * 1000);
        if (!Number.isNaN(dt.getTime())) {
          return formatDateToReportString(dt);
        }
      }
    } catch {
      // Fall through to fallbackIsoDate
    }
  }

  if (fallbackIsoDate && /^\d{4}-\d{2}-\d{2}$/.test(fallbackIsoDate.trim())) {
    const [y, m, d] = fallbackIsoDate.trim().split('-');
    const monthIdx = Number(m) - 1;
    if (monthIdx >= 0 && monthIdx <= 11) {
      return `${d}/${REPORT_MONTHS[monthIdx]}/${y}`;
    }
  }
  return '';
}

export interface ReportHeaderRow {
  label: string;
  value: string;
}

export interface ReportHeaderFields {
  left: ReportHeaderRow[];
  right: ReportHeaderRow[];
}

export const DEFAULT_REPORT_FORMAT: ReportFormatConfig = {
  reportTitle: 'PATHOLOGY REPORT',
  boxStyle: 'double',
  tableStyle: 'plain',
  fontSize: 'medium',
  uhidDefaultText: 'NIL',
  colInvestigationLabel: 'Investigation',
  colResultLabel: 'Result',
  colUnitLabel: 'Unit',
  colRangeLabel: 'Reference Range',
  showCategoryTitle: true,
  showMethodLine: true,
  showEndOfReport: true,
  endOfReportText: '*** End of Report ***',
  showSignature: true,
  showPatientName: true,
  labelPatientName: 'Patient Name',
  showAgeGender: true,
  labelAgeGender: 'Age/Gender',
  showUhid: true,
  labelUhid: 'UHID/MR No',
  showVisitId: false,
  labelVisitId: 'Visit ID',
  showRefDoctor: true,
  labelRefDoctor: 'Ref Doctor',
  showIpOpNo: false,
  labelIpOpNo: 'IP/OP NO',
  showCollected: true,
  labelCollected: 'Collected',
  showReceived: false,
  labelReceived: 'Received',
  showReported: true,
  labelReported: 'Reported',
  showStatus: true,
  labelStatus: 'Status',
  showClientName: false,
  labelClientName: 'Client Name',
  showAddress: true,
  labelAddress: 'Address',
};

export const DEFAULT_BILL_FORMAT: BillFormatConfig = {
  billTitle: 'BILL / RECEIPT',
  boxStyle: 'none',
  tableStyle: 'plain',
  showLabNo: true,
  showDate: true,
  showMobile: true,
  showAgeGender: true,
  showReferredBy: true,
  showTestType: true,
  showOutsourceLabName: true,
  showDiscountRow: true,
  showPaymentStatus: true,
  showSignatory: false,
  subtotalLabel: 'Subtotal',
  netTotalLabel: 'Net Total',
  paidLabel: 'Paid',
  balanceLabel: 'Balance Due',
  footerNote: 'Thank you for choosing us.',
  signatoryLabel: 'Authorized Signatory',
};

export function resolveReportFormat(
  settings?: Pick<LabSettings, 'reportFormat'> | null,
): ReportFormatConfig {
  const custom = settings?.reportFormat;
  if (!custom || typeof custom !== 'object') return { ...DEFAULT_REPORT_FORMAT };
  return {
    ...DEFAULT_REPORT_FORMAT,
    ...custom,
    boxStyle: custom.boxStyle === 'single' || custom.boxStyle === 'none' ? custom.boxStyle : 'double',
    tableStyle: custom.tableStyle === 'grid' || custom.tableStyle === 'striped' ? custom.tableStyle : 'plain',
    fontSize: custom.fontSize === 'small' || custom.fontSize === 'large' ? custom.fontSize : 'medium',
  };
}

export function resolveBillFormat(
  settings?: Pick<LabSettings, 'billFormat'> | null,
): BillFormatConfig {
  const custom = settings?.billFormat;
  if (!custom || typeof custom !== 'object') return { ...DEFAULT_BILL_FORMAT };
  return {
    ...DEFAULT_BILL_FORMAT,
    ...custom,
    boxStyle: custom.boxStyle === 'double' || custom.boxStyle === 'single' ? custom.boxStyle : 'none',
    tableStyle: custom.tableStyle === 'grid' || custom.tableStyle === 'striped' ? custom.tableStyle : 'plain',
  };
}

export function buildReportHeaderFields(
  order: PatientOrder,
  settings: Pick<LabSettings, 'labName' | 'address' | 'clientName' | 'centerLocation' | 'reportFormat'>,
): ReportHeaderFields {
  const fmt = resolveReportFormat(settings);
  const uhid = (order.uhidNo || '').trim() || (fmt.uhidDefaultText || '').trim() || 'NIL';
  const ipOp = (order.ipOpNo || '').trim();
  const collected = formatReportTimestamp(
    (order.collectedAt || '').trim() || order.createdAt || null,
    order.visitDate,
  );
  const received = formatReportTimestamp(
    (order.receivedAt || '').trim() || order.createdAt || null,
    order.visitDate,
  );
  const isFinal = order.orderStatus === 'ready' || order.orderStatus === 'reported';
  const reported = formatReportTimestamp(
    (order.reportedAt || '').trim() || (isFinal ? order.updatedAt || null : null),
    isFinal ? order.visitDate : undefined,
  );
  const clientName =
    (order.clientName || '').trim() || (settings.clientName || '').trim() || settings.labName || '';
  const address =
    (order.centerLocation || '').trim() || (settings.centerLocation || '').trim() || settings.address || '';

  const left: ReportHeaderRow[] = [];
  if (fmt.showPatientName) left.push({ label: fmt.labelPatientName || 'Patient Name', value: (order.patientName || '').trim() });
  if (fmt.showAgeGender) left.push({ label: fmt.labelAgeGender || 'Age/Gender', value: formatReportAgeGender(order.age, order.ageUnit, order.gender) });
  if (fmt.showUhid) left.push({ label: fmt.labelUhid || 'UHID/MR No', value: uhid });
  if (fmt.showVisitId) left.push({ label: fmt.labelVisitId || 'Visit ID', value: order.labNo });
  if (fmt.showRefDoctor) left.push({ label: fmt.labelRefDoctor || 'Ref Doctor', value: formatReportDoctor(order.referredBy) });
  if (fmt.showIpOpNo) left.push({ label: fmt.labelIpOpNo || 'IP/OP NO', value: ipOp });

  const right: ReportHeaderRow[] = [];
  if (fmt.showCollected) right.push({ label: fmt.labelCollected || 'Collected', value: collected });
  if (fmt.showReceived) right.push({ label: fmt.labelReceived || 'Received', value: received });
  if (fmt.showReported) right.push({ label: fmt.labelReported || 'Reported', value: reported });
  if (fmt.showStatus) right.push({ label: fmt.labelStatus || 'Status', value: formatReportStatus(order.orderStatus) });
  if (fmt.showClientName) right.push({ label: fmt.labelClientName || 'Client Name', value: clientName });
  if (fmt.showAddress) right.push({ label: fmt.labelAddress || 'Address', value: address });

  return { left, right };
}

export const PATIENT_TITLES = [
  'NONE',
  'BABY',
  'BABY OF MALE',
  'BABY OF FEMALE',
  'DR',
  'MASTER',
  'MISTRESS',
  'MR',
  'MRS',
  'MS',
] as const;

export type PatientTitle = (typeof PATIENT_TITLES)[number];

export function formatPatientFullName(title: string, name: string): string {
  const cleanName = String(name || '').trim();
  const cleanTitle = String(title || '').trim().toUpperCase();
  if (!cleanName) return '';
  if (!cleanTitle || cleanTitle === 'NONE') return cleanName.slice(0, 120);
  const displayTitle =
    cleanTitle === 'MR' || cleanTitle === 'MRS' || cleanTitle === 'MS' || cleanTitle === 'DR'
      ? `${cleanTitle}.`
      : cleanTitle;
  return `${displayTitle} ${cleanName}`.slice(0, 120);
}
