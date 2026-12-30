import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'technician' | 'pending';
export type ExecutionMode = 'in_house' | 'rapid_kit' | 'outsource';
export type OutsourceStatus = 'pending' | 'sent' | 'received';
export type OrderStatus = 'pending' | 'partial' | 'ready' | 'reported';
export type DiscountType = 'percent' | 'flat';
export type PaymentMode = 'cash' | 'upi' | 'card' | 'credit';
export type PaymentStatus = 'paid' | 'partial' | 'unpaid';
export type ResultFlag = 'normal' | 'low' | 'high' | 'abnormal' | 'none';
export type ParamType = 'numeric' | 'select' | 'text';
export type AgeUnit = 'Years' | 'Months' | 'Days';
export type Gender = 'Male' | 'Female' | 'Other';

export interface StaffProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StaffInvite {
  id: string;
  email: string;
  displayName: string;
  role: 'admin' | 'technician';
  createdBy: string;
  createdAt?: Timestamp | null;
}

export interface LabSettings {
  labName: string;
  tagline: string;
  registrationNo: string;
  address: string;
  phone: string;
  email: string;
  labLogoDataUrl?: string;
  pathologistName: string;
  pathologistDegree: string;
  pathologistSignatureDataUrl?: string;
  footerNote: string;
  maxTechnicianDiscountPct: number;
  showRapidKitMeta: boolean;
  includePdfHeader?: boolean;
  pdfTopMarginMm?: number;
  clientName?: string;
  centerLocation?: string;
  reportFormat?: ReportFormatConfig;
  billFormat?: BillFormatConfig;
  whatsappTemplate: string;
  updatedBy: string;
  updatedAt?: Timestamp | null;
}

export type FormatBoxStyle = 'double' | 'single' | 'none';
export type FormatTableStyle = 'plain' | 'grid' | 'striped';
export type FormatFontSize = 'small' | 'medium' | 'large';

export interface ReportFormatConfig {
  reportTitle: string;
  boxStyle: FormatBoxStyle;
  tableStyle: FormatTableStyle;
  fontSize: FormatFontSize;
  uhidDefaultText: string;
  colInvestigationLabel: string;
  colResultLabel: string;
  colUnitLabel: string;
  colRangeLabel: string;
  showCategoryTitle: boolean;
  showMethodLine: boolean;
  showEndOfReport: boolean;
  endOfReportText: string;
  showSignature: boolean;
  // Individual patient header rows (show/hide + editable labels)
  showPatientName: boolean;
  labelPatientName: string;
  showAgeGender: boolean;
  labelAgeGender: string;
  showUhid: boolean;
  labelUhid: string;
  showVisitId: boolean;
  labelVisitId: string;
  showRefDoctor: boolean;
  labelRefDoctor: string;
  showIpOpNo: boolean;
  labelIpOpNo: string;
  showCollected: boolean;
  labelCollected: string;
  showReceived: boolean;
  labelReceived: string;
  showReported: boolean;
  labelReported: string;
  showStatus: boolean;
  labelStatus: string;
  showClientName: boolean;
  labelClientName: string;
  showAddress: boolean;
  labelAddress: string;
}

export interface BillFormatConfig {
  billTitle: string;
  boxStyle: FormatBoxStyle;
  tableStyle: FormatTableStyle;
  showLabNo: boolean;
  showDate: boolean;
  showMobile: boolean;
  showAgeGender: boolean;
  showReferredBy: boolean;
  showTestType: boolean;
  showOutsourceLabName: boolean;
  showDiscountRow: boolean;
  showPaymentStatus: boolean;
  showSignatory: boolean;
  subtotalLabel: string;
  netTotalLabel: string;
  paidLabel: string;
  balanceLabel: string;
  footerNote: string;
  signatoryLabel: string;
}

export interface TestParameterDef {
  id: string;
  name: string;
  paramType: ParamType;
  unit: string;
  refRange: string;
  refMale: string;
  refFemale: string;
  options: string[];
  defaultValue: string;
  abnormalOptions: string[];
}

export interface LabTest {
  id: string;
  name: string;
  code: string;
  category: string;
  sampleType: string;
  executionMode: ExecutionMode;
  rate: number;
  defaultOutsourceLabId: string;
  method: string;
  kitName: string;
  parameters: TestParameterDef[];
  active: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface OutsourceLab {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  address: string;
  notes: string;
  active: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface OrderParameterResult {
  id: string;
  name: string;
  paramType: ParamType;
  unit: string;
  refRange: string;
  refMale: string;
  refFemale: string;
  options: string[];
  abnormalOptions: string[];
  value: string;
  flag: ResultFlag;
}

export interface OrderedTest {
  testId: string;
  name: string;
  code: string;
  category: string;
  sampleType: string;
  executionMode: ExecutionMode;
  rate: number;
  method: string;
  kitName: string;
  kitLotNo: string;
  kitExpiry: string;
  outsourceLabId: string;
  outsourceLabName: string;
  outsourceStatus: OutsourceStatus;
  outsourceRefNo: string;
  outsourceCost: number;
  remarks: string;
  verified: boolean;
  parameters: OrderParameterResult[];
}

export interface OrderCounter {
  lastSerial: number;
  migrated: boolean;
  updatedBy: string;
  updatedAt?: Timestamp | null;
}

export interface PatientOrder {
  id: string;
  labNo: string;
  serialNo?: number;
  legacyLabNo?: string;
  patientName: string;
  age: number;
  ageUnit: AgeUnit;
  gender: Gender;
  mobile: string;
  referredBy: string;
  sampleType: string;
  visitDate: string; // YYYY-MM-DD
  orderStatus: OrderStatus;
  tests: OrderedTest[];
  subtotal: number;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  paymentMode: PaymentMode;
  paymentStatus: PaymentStatus;
  notes: string;
  hasOutsource: boolean;
  uhidNo?: string;
  ipOpNo?: string;
  collectedAt?: string;
  receivedAt?: string;
  reportedAt?: string;
  clientName?: string;
  centerLocation?: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type ActiveTab =
  | 'dashboard'
  | 'register'
  | 'orders'
  | 'outsource'
  | 'collection'
  | 'catalog'
  | 'formats'
  | 'staff'
  | 'settings';
