import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBill,
  evaluateResultFlag,
  getDisplayResultFlag,
  deriveOrderStatus,
  isOrderReportReady,
  normalizePhoneForWhatsApp,
  isValidWhatsAppPhone,
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  summarizeCollection,
  escapeCsvCell,
  isSafeImageDataUrl,
  buildCollectionCsv,
  emailToInviteKey,
  generateLabNo,
  findMatchingCatalogTest,
  hasCatalogParameterDiff,
  syncOrderTestWithCatalog,
  formatReportAgeGender,
  formatReportStatus,
  formatReportDoctor,
  formatReportTimestamp,
  buildReportHeaderFields,
  DEFAULT_REPORT_FORMAT,
  resolveReportFormat,
  resolveBillFormat,
  PATIENT_TITLES,
  formatPatientFullName,
  applyDuePayment,
  buildHomeCollectionItem,
  isServiceChargeTest,
  isOutsourcedTest,
  getPrintableReportTests,
  getPrintableReportCategories,
  testHasEnteredValues,
  buildOrderedTestFromCatalog,
  recalculateEditedOrder,
  HOME_COLLECTION_TEST_ID,
  formatSerialLabNo,
  formatUnifiedLabNo,
  getIstDateCompact,
  getOrderIstDateCompact,
  isContinuousSerialOrder,
  getOrderNumericSerial,
  sortOrdersBySerialDesc,
  buildSerialMigrationPlan,
  matchesOrderSearch,
} from './labLogic';
import type { LabTest, OrderedTest, PatientOrder } from '../types';

test('calculateBill applies percentage discount and enforces technician limit', () => {
  const bill = calculateBill({
    subtotal: 1000,
    discountType: 'percent',
    discountValue: 15,
    paidAmount: 500,
    role: 'technician',
    maxTechnicianDiscountPct: 10,
  });
  assert.equal(bill.discountAmount, 150);
  assert.equal(bill.totalAmount, 850);
  assert.equal(bill.balanceDue, 350);
  assert.equal(bill.paymentStatus, 'partial');
  assert.equal(bill.exceedsTechLimit, true);
});

test('calculateBill allows admin override with flat discount', () => {
  const bill = calculateBill({
    subtotal: 800,
    discountType: 'flat',
    discountValue: 200,
    paidAmount: 600,
    role: 'admin',
    maxTechnicianDiscountPct: 10,
  });
  assert.equal(bill.discountAmount, 200);
  assert.equal(bill.discountPct, 25);
  assert.equal(bill.totalAmount, 600);
  assert.equal(bill.balanceDue, 0);
  assert.equal(bill.paymentStatus, 'paid');
  assert.equal(bill.exceedsTechLimit, false);
});

test('evaluateResultFlag handles gender-specific ranges and inequalities', () => {
  const hb = {
    paramType: 'numeric' as const,
    refRange: '12.0 - 17.0',
    refMale: '13.0 - 17.0',
    refFemale: '12.0 - 15.0',
    abnormalOptions: [],
  };
  assert.equal(evaluateResultFlag(hb, '12.5', 'Male'), 'low');
  assert.equal(evaluateResultFlag(hb, '12.5', 'Female'), 'normal');
  assert.equal(evaluateResultFlag(hb, '16.0', 'Female'), 'high');

  const fbs = {
    paramType: 'numeric' as const,
    refRange: '< 100',
    refMale: '',
    refFemale: '',
    abnormalOptions: [],
  };
  assert.equal(evaluateResultFlag(fbs, '92', 'Male'), 'normal');
  assert.equal(evaluateResultFlag(fbs, '118', 'Male'), 'high');
});

test('evaluateResultFlag flags rapid kit reactive/positive results', () => {
  const hiv = {
    paramType: 'select' as const,
    refRange: 'Non-Reactive',
    refMale: '',
    refFemale: '',
    abnormalOptions: ['Reactive'],
  };
  assert.equal(evaluateResultFlag(hiv, 'Non-Reactive', 'Male'), 'normal');
  assert.equal(evaluateResultFlag(hiv, 'Reactive', 'Male'), 'abnormal');
  assert.equal(evaluateResultFlag(hiv, 'Positive', 'Female'), 'abnormal');

  const bloodGroup = {
    name: 'Blood Group',
    paramType: 'select' as const,
    refRange: '',
    refMale: '',
    refFemale: '',
    abnormalOptions: ['Positive'],
  };
  assert.equal(evaluateResultFlag(bloodGroup, 'Positive', 'Male'), 'none');
  assert.equal(evaluateResultFlag(bloodGroup, 'Negative', 'Female'), 'none');

  const rhFactor = {
    name: 'Rh factor',
    paramType: 'select' as const,
    refRange: '',
    refMale: '',
    refFemale: '',
    abnormalOptions: ['Positive'],
  };
  assert.equal(evaluateResultFlag(rhFactor, 'Positive', 'Male'), 'none');
  assert.equal(evaluateResultFlag(rhFactor, 'Negative', 'Female'), 'none');

  const aboRh = {
    name: 'ABO & Rh (D) Typing',
    paramType: 'text' as const,
    refRange: '',
    refMale: '',
    refFemale: '',
    abnormalOptions: [],
  };
  assert.equal(evaluateResultFlag(aboRh, 'Positive', 'Male'), 'none');
  assert.equal(evaluateResultFlag(aboRh, 'Negative', 'Female'), 'none');

  const rf = {
    name: 'Rheumatoid Factor',
    paramType: 'select' as const,
    refRange: 'Negative',
    refMale: '',
    refFemale: '',
    abnormalOptions: ['Positive'],
  };
  assert.equal(evaluateResultFlag(rf, 'Positive', 'Female'), 'abnormal');

  assert.equal(getDisplayResultFlag({ name: 'Blood Group', value: 'Positive', flag: 'abnormal' }), 'none');
  assert.equal(getDisplayResultFlag({ name: 'Rh factor', value: 'Negative', flag: 'normal' }), 'none');
  assert.equal(getDisplayResultFlag({ name: 'Rheumatoid Factor', value: 'Positive', flag: 'abnormal' }), 'abnormal');
});

test('deriveOrderStatus tracks pending, partial, and ready', () => {
  const mkTest = (verified: boolean, value = ''): OrderedTest => ({
    testId: 't1',
    name: 'CBC',
    code: 'CBC',
    category: 'Hematology',
    sampleType: 'Whole Blood',
    executionMode: 'in_house',
    rate: 300,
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
    verified,
    parameters: [
      {
        id: 'hb',
        name: 'Hemoglobin',
        paramType: 'numeric',
        unit: 'g/dL',
        refRange: '12 - 17',
        refMale: '',
        refFemale: '',
        options: [],
        abnormalOptions: [],
        value,
        flag: 'none',
      },
    ],
  });

  assert.equal(deriveOrderStatus([mkTest(false, '')]), 'pending');
  assert.equal(deriveOrderStatus([mkTest(false, '14.2')]), 'partial');
  assert.equal(deriveOrderStatus([mkTest(true, '14.2')]), 'ready');
  assert.equal(isOrderReportReady('ready'), true);
  assert.equal(isOrderReportReady('reported'), true);
  assert.equal(isOrderReportReady('pending'), false);
  assert.equal(isOrderReportReady('partial'), false);
});

test('WhatsApp normalization and URL formatting', () => {
  assert.equal(normalizePhoneForWhatsApp('9876543210'), '919876543210');
  assert.equal(normalizePhoneForWhatsApp('09876543210'), '919876543210');
  assert.equal(isValidWhatsAppPhone('9876543210'), true);
  assert.equal(isValidWhatsAppPhone('12345'), false);
  const url = buildWhatsAppUrl('9876543210', 'Hello Rahul');
  assert.equal(url, 'https://wa.me/919876543210?text=Hello%20Rahul');
  const openUrl = buildWhatsAppUrl('', 'Hello');
  assert.equal(openUrl, 'https://wa.me/?text=Hello');
});

test('buildWhatsAppMessage generates tailored bill and due reminder messages', () => {
  const sampleOrder: PatientOrder = {
    id: 'ord_wa_1',
    labNo: 'SL-20261220-001',
    patientName: 'Mr. Rohan Das',
    age: 30,
    ageUnit: 'Years',
    gender: 'Male',
    mobile: '9876543210',
    referredBy: 'Dr. SELF',
    sampleType: 'Blood',
    visitDate: '2026-12-20',
    orderStatus: 'ready',
    tests: [
      {
        testId: 't1',
        name: 'CBC',
        code: 'CBC',
        category: 'Hematology',
        sampleType: 'Blood',
        executionMode: 'in_house',
        rate: 300,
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
      },
    ],
    subtotal: 300,
    discountType: 'flat',
    discountValue: 50,
    discountAmount: 50,
    totalAmount: 250,
    paidAmount: 100,
    balanceDue: 150,
    paymentMode: 'cash',
    paymentStatus: 'partial',
    hasOutsource: false,
    notes: '',
    createdBy: 'u1',
    createdByName: 'Admin',
  };

  const billMsg = buildWhatsAppMessage({
    order: sampleOrder,
    labName: 'Saral Lab',
    labPhone: '9000000000',
    template: '',
    includeResultsSummary: false,
    mode: 'bill',
  });
  assert.match(billMsg, /\*BILL \/ RECEIPT\*/);
  assert.match(billMsg, /CBC:/);
  assert.match(billMsg, /Discount:/);
  assert.match(billMsg, /Balance Due:/);
  assert.match(billMsg, /Contact: 9000000000/);

  const dueMsg = buildWhatsAppMessage({
    order: sampleOrder,
    labName: 'Saral Lab',
    labPhone: '9000000000',
    template: '',
    includeResultsSummary: false,
    mode: 'due',
  });
  assert.match(dueMsg, /gentle reminder/);
  assert.match(dueMsg, /\*Balance Due:/);
  assert.match(dueMsg, /SL-20261220-001/);

  const bothMsg = buildWhatsAppMessage({
    order: sampleOrder,
    labName: 'Saral Lab',
    labPhone: '9000000000',
    template: '',
    includeResultsSummary: false,
    mode: 'both',
  });
  assert.match(bothMsg, /Pathology Report & Bill PDF/);
  assert.match(bothMsg, /Report Status: READY/);
  assert.match(bothMsg, /CBC:/);
  assert.match(bothMsg, /Balance Due:/);
});

test('summarizeCollection and CSV export aggregate accurately', () => {
  const orders: PatientOrder[] = [
    {
      id: 'ord_1',
      labNo: 'SL-20261219-001',
      patientName: 'Amit Sharma',
      age: 34,
      ageUnit: 'Years',
      gender: 'Male',
      mobile: '9876543210',
      referredBy: 'Dr. Verma',
      sampleType: 'Blood',
      visitDate: '2026-12-19',
      orderStatus: 'ready',
      tests: [
        {
          testId: 'cbc',
          name: 'CBC',
          code: 'CBC',
          category: 'Hematology',
          sampleType: 'Blood',
          executionMode: 'in_house',
          rate: 300,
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
        },
        {
          testId: 'vitd',
          name: 'Vitamin D',
          code: 'VITD',
          category: 'Special',
          sampleType: 'Serum',
          executionMode: 'outsource',
          rate: 1200,
          method: '',
          kitName: '',
          kitLotNo: '',
          kitExpiry: '',
          outsourceLabId: 'lab1',
          outsourceLabName: 'Metro Ref Lab',
          outsourceStatus: 'sent',
          outsourceRefNo: '',
          outsourceCost: 600,
          remarks: '',
          verified: false,
          parameters: [],
        },
      ],
      subtotal: 1500,
      discountType: 'flat',
      discountValue: 100,
      discountAmount: 100,
      totalAmount: 1400,
      paidAmount: 1000,
      balanceDue: 400,
      paymentMode: 'upi',
      paymentStatus: 'partial',
      notes: '',
      hasOutsource: true,
      createdBy: 'u1',
      createdByName: 'Admin',
    },
  ];
  const s = summarizeCollection(orders);
  assert.equal(s.patientCount, 1);
  assert.equal(s.grossTotal, 1500);
  assert.equal(s.totalDiscount, 100);
  assert.equal(s.netBilled, 1400);
  assert.equal(s.totalCollected, 1000);
  assert.equal(s.totalDue, 400);
  assert.equal(s.byPaymentMode.upi, 1000);
  assert.equal(s.inHouseTestCount, 1);
  assert.equal(s.outsourceTestCount, 1);
  assert.equal(s.outsourceBilledValue, 1200);

  const csv = buildCollectionCsv(orders);
  assert.ok(csv.includes('SL-20261219-001'));
  assert.ok(csv.includes('CBC; Vitamin D'));
});

test('emailToInviteKey and generateLabNo are safe', () => {
  assert.equal(emailToInviteKey('Lab.Tech@Example.COM'), 'lab_dot_tech_at_example_dot_com');
  assert.match(emailToInviteKey('Lab.Tech@Example.COM'), /^[a-zA-Z0-9_\-]+$/);
  assert.equal(generateLabNo('2026-12-19', 4), 'SL-20261219-005');
});

test('catalog parameter sync hydrates empty orders, fills missing units, and preserves entered values', () => {
  const catalogTest: LabTest = {
    id: 'test_cbc',
    name: 'CBC',
    code: 'CBC',
    category: 'Hematology',
    sampleType: 'Whole Blood',
    executionMode: 'in_house',
    rate: 300,
    defaultOutsourceLabId: '',
    method: 'Cell Counter',
    kitName: '',
    active: true,
    parameters: [
      {
        id: 'p_hb',
        name: 'Hemoglobin',
        paramType: 'numeric',
        unit: 'g/dL',
        refRange: '12.0 - 17.0',
        refMale: '13.0 - 17.0',
        refFemale: '12.0 - 15.0',
        options: [],
        defaultValue: '',
        abnormalOptions: [],
      },
      {
        id: 'p_wbc',
        name: 'TLC / WBC',
        paramType: 'numeric',
        unit: '/cumm',
        refRange: '4000 - 11000',
        refMale: '',
        refFemale: '',
        options: [],
        defaultValue: '',
        abnormalOptions: [],
      },
    ],
  };

  // Case 1: Order created when test had 0 parameters -> hydrate pulls both parameters & units
  const emptyOrderTest: OrderedTest = {
    testId: 'test_cbc',
    name: 'CBC',
    code: 'CBC',
    category: 'Hematology',
    sampleType: 'Whole Blood',
    executionMode: 'in_house',
    rate: 300,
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
    verified: false,
    parameters: [],
  };

  assert.equal(findMatchingCatalogTest(emptyOrderTest, [catalogTest])?.id, 'test_cbc');
  assert.equal(hasCatalogParameterDiff(emptyOrderTest, catalogTest), true);
  const hydrated = syncOrderTestWithCatalog(emptyOrderTest, catalogTest, 'Male', 'hydrate');
  assert.equal(hydrated.parameters.length, 2);
  assert.equal(hydrated.parameters[0].unit, 'g/dL');
  assert.equal(hydrated.parameters[1].unit, '/cumm');
  assert.equal(hydrated.method, 'Cell Counter');
  assert.equal(hasCatalogParameterDiff(hydrated, catalogTest), false);

  // Case 2: Order had 1 parameter with value entered, missing unit, plus 1 custom row -> full sync preserves both
  const partialOrderTest: OrderedTest = {
    ...emptyOrderTest,
    parameters: [
      {
        id: 'p_hb',
        name: 'Hemoglobin',
        paramType: 'numeric',
        unit: '',
        refRange: '',
        refMale: '',
        refFemale: '',
        options: [],
        abnormalOptions: [],
        value: '11.5',
        flag: 'none',
      },
      {
        id: 'p_custom',
        name: 'ESR (Extra)',
        paramType: 'numeric',
        unit: 'mm/hr',
        refRange: '0 - 15',
        refMale: '',
        refFemale: '',
        options: [],
        abnormalOptions: [],
        value: '18',
        flag: 'high',
      },
    ],
  };

  assert.equal(hasCatalogParameterDiff(partialOrderTest, catalogTest), true);
  const synced = syncOrderTestWithCatalog(partialOrderTest, catalogTest, 'Male', 'full');
  assert.equal(synced.parameters.length, 3);
  assert.equal(synced.parameters[0].name, 'Hemoglobin');
  assert.equal(synced.parameters[0].unit, 'g/dL');
  assert.equal(synced.parameters[0].value, '11.5');
  assert.equal(synced.parameters[0].flag, 'low');
  assert.equal(synced.parameters[1].name, 'TLC / WBC');
  assert.equal(synced.parameters[1].unit, '/cumm');
  assert.equal(synced.parameters[2].name, 'ESR (Extra)');
  assert.equal(synced.parameters[2].value, '18');
  // Ensure no undefined values sneak into Firestore payloads
  for (const p of synced.parameters) {
    assert.equal(typeof p.unit, 'string');
    assert.equal(typeof p.refRange, 'string');
    assert.equal(typeof p.refMale, 'string');
    assert.equal(typeof p.refFemale, 'string');
    assert.ok(Array.isArray(p.options));
    assert.ok(Array.isArray(p.abnormalOptions));
  }

  // Case 3: Custom one-off order with same name & placeholder 'result' row auto-matches and hydrates
  const placeholderOrderTest: OrderedTest = {
    ...emptyOrderTest,
    testId: 'custom_cbc_123',
    code: 'CBC',
    parameters: [
      {
        id: 'result',
        name: 'CBC',
        paramType: 'text',
        unit: '',
        refRange: '',
        refMale: '',
        refFemale: '',
        options: [],
        abnormalOptions: [],
        value: '',
        flag: 'none',
      },
    ],
  };
  assert.equal(findMatchingCatalogTest(placeholderOrderTest, [catalogTest])?.id, 'test_cbc');
  const hydratedCustom = syncOrderTestWithCatalog(placeholderOrderTest, catalogTest, 'Female', 'hydrate');
  assert.equal(hydratedCustom.parameters.length, 2);
  assert.equal(hydratedCustom.parameters[0].unit, 'g/dL');
});

test('buildReportHeaderFields formats the 2-column pathology report box accurately', () => {
  assert.equal(formatReportAgeGender(22, 'Years', 'Male'), '22 Y 0 M 0 D / M');
  assert.equal(formatReportAgeGender(6, 'Months', 'Female'), '0 Y 6 M 0 D / F');
  assert.equal(formatReportAgeGender(12, 'Days', 'Other'), '0 Y 0 M 12 D / O');
  assert.equal(formatReportStatus('ready'), 'Final Report');
  assert.equal(formatReportStatus('partial'), 'Partial Report');
  assert.equal(formatReportStatus('pending'), 'Pending');
  assert.equal(formatReportDoctor('Self'), 'Dr.SELF');
  assert.equal(formatReportDoctor('Dr. Verma'), 'Dr. Verma');
  assert.equal(formatReportTimestamp('17/Nov/2025 12:21PM'), '17/Nov/2025 12:21PM');
  assert.equal(formatReportTimestamp(null, '2025-11-17'), '17/Nov/2025');

  const fields = buildReportHeaderFields(
    {
      id: 'ord_r1',
      labNo: 'DIHHOPV806',
      patientName: 'Mr. GAURAV SINGH CHAUHAN',
      age: 22,
      ageUnit: 'Years',
      gender: 'Male',
      mobile: '9876543210',
      referredBy: 'Self',
      sampleType: 'Blood',
      visitDate: '2025-11-17',
      orderStatus: 'ready',
      tests: [],
      subtotal: 300,
      discountType: 'flat',
      discountValue: 0,
      discountAmount: 0,
      totalAmount: 300,
      paidAmount: 300,
      balanceDue: 0,
      paymentMode: 'cash',
      paymentStatus: 'paid',
      notes: '',
      hasOutsource: false,
      uhidNo: '',
      ipOpNo: '',
      collectedAt: '17/Nov/2025 12:21PM',
      reportedAt: '17/Nov/2025 07:23PM',
      createdBy: 'u1',
      createdByName: 'Admin',
    },
    {
      labName: 'Saral Lab',
      address: 'Main Road',
      clientName: 'PCC SIDDHARTH VIHAR 2',
      centerLocation: 'pratap vihar, Ghaziabad',
    },
  );

  assert.equal(fields.left.length, 4);
  assert.equal(fields.right.length, 4);
  assert.deepEqual(fields.left[0], { label: 'Patient Name', value: 'Mr. GAURAV SINGH CHAUHAN' });
  assert.deepEqual(fields.left[1], { label: 'Age/Gender', value: '22 Y 0 M 0 D / M' });
  assert.deepEqual(fields.left[2], { label: 'UHID/MR No', value: 'NIL' });
  assert.deepEqual(fields.left[3], { label: 'Ref Doctor', value: 'Dr.SELF' });
  assert.deepEqual(fields.right[0], { label: 'Collected', value: '17/Nov/2025 12:21PM' });
  assert.deepEqual(fields.right[1], { label: 'Reported', value: '17/Nov/2025 07:23PM' });
  assert.deepEqual(fields.right[2], { label: 'Status', value: 'Final Report' });
  assert.deepEqual(fields.right[3], { label: 'Address', value: 'pratap vihar, Ghaziabad' });
});

test('resolveReportFormat and resolveBillFormat apply custom labels and row toggles', () => {
  const defaultBill = resolveBillFormat(null);
  assert.equal(defaultBill.billTitle, 'BILL / RECEIPT');
  assert.equal(defaultBill.tableStyle, 'plain');
  assert.equal(defaultBill.showTestType, true);

  const customFmt = resolveReportFormat({
    reportFormat: {
      ...DEFAULT_REPORT_FORMAT,
      showUhid: false,
      showVisitId: true,
      labelVisitId: 'Sample ID',
      labelAddress: 'Location',
      uhidDefaultText: 'N/A',
      tableStyle: 'grid',
      boxStyle: 'single',
    },
  });
  assert.equal(customFmt.tableStyle, 'grid');
  assert.equal(customFmt.boxStyle, 'single');

  const fields = buildReportHeaderFields(
    {
      id: 'ord_r2',
      labNo: 'SL-20261220-007',
      patientName: 'Sita Devi',
      age: 40,
      ageUnit: 'Years',
      gender: 'Female',
      mobile: '9876543210',
      referredBy: 'Dr. Mehta',
      sampleType: 'Blood',
      visitDate: '2026-12-20',
      orderStatus: 'pending',
      tests: [],
      subtotal: 500,
      discountType: 'flat',
      discountValue: 0,
      discountAmount: 0,
      totalAmount: 500,
      paidAmount: 500,
      balanceDue: 0,
      paymentMode: 'upi',
      paymentStatus: 'paid',
      notes: '',
      hasOutsource: false,
      createdBy: 'u1',
      createdByName: 'Admin',
    },
    {
      labName: 'Saral Lab',
      address: 'Station Road',
      reportFormat: customFmt,
    },
  );
  assert.ok(fields.left.every((r) => r.label !== 'UHID/MR No'));
  assert.ok(fields.left.some((r) => r.label === 'Sample ID' && r.value === 'SL-20261220-007'));
  assert.ok(fields.right.some((r) => r.label === 'Location' && r.value === 'Station Road'));
});

test('PATIENT_TITLES includes all requested titles and formatPatientFullName formats cleanly', () => {
  const expected = [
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
  ];
  assert.deepEqual([...PATIENT_TITLES], expected);
  assert.equal(formatPatientFullName('NONE', 'Ramesh'), 'Ramesh');
  assert.equal(formatPatientFullName('MR', 'Ramesh'), 'MR. Ramesh');
  assert.equal(formatPatientFullName('MRS', 'Sunita'), 'MRS. Sunita');
  assert.equal(formatPatientFullName('MS', 'Anita'), 'MS. Anita');
  assert.equal(formatPatientFullName('DR', 'Sharma'), 'DR. Sharma');
  assert.equal(formatPatientFullName('BABY OF MALE', 'Rani'), 'BABY OF MALE Rani');
  assert.equal(formatPatientFullName('BABY OF FEMALE', 'Priya'), 'BABY OF FEMALE Priya');
  assert.equal(formatPatientFullName('BABY', 'Aarav'), 'BABY Aarav');
  assert.equal(formatPatientFullName('MASTER', 'Rohan'), 'MASTER Rohan');
  assert.equal(formatPatientFullName('MISTRESS', 'Meera'), 'MISTRESS Meera');
  assert.equal(formatPatientFullName('MR', '   '), '');
});

test('applyDuePayment handles partial, full, and overpayment clamping cleanly', () => {
  const partial = applyDuePayment({ totalAmount: 1000, currentPaidAmount: 300, receivedNow: 250 });
  assert.equal(partial.acceptedAmount, 250);
  assert.equal(partial.paidAmount, 550);
  assert.equal(partial.balanceDue, 450);
  assert.equal(partial.paymentStatus, 'partial');

  const full = applyDuePayment({ totalAmount: 1000, currentPaidAmount: 550, receivedNow: 450 });
  assert.equal(full.acceptedAmount, 450);
  assert.equal(full.paidAmount, 1000);
  assert.equal(full.balanceDue, 0);
  assert.equal(full.paymentStatus, 'paid');

  const over = applyDuePayment({ totalAmount: 500, currentPaidAmount: 200, receivedNow: 900 });
  assert.equal(over.acceptedAmount, 300);
  assert.equal(over.paidAmount, 500);
  assert.equal(over.balanceDue, 0);
  assert.equal(over.paymentStatus, 'paid');

  const zero = applyDuePayment({ totalAmount: 0, currentPaidAmount: 0, receivedNow: 50 });
  assert.equal(zero.acceptedAmount, 0);
  assert.equal(zero.balanceDue, 0);
  assert.equal(zero.paymentStatus, 'paid');
});

test('escapeCsvCell neutralizes spreadsheet formula injection and isSafeImageDataUrl blocks SVG', () => {
  assert.equal(escapeCsvCell('=CMD|"/C calc"!A0'), '"\'=CMD|""/C calc""!A0"');
  assert.equal(escapeCsvCell('+SUM(A1:A2)'), "'+SUM(A1:A2)");
  assert.equal(escapeCsvCell('-100'), "'-100");
  assert.equal(escapeCsvCell('@evil'), "'@evil");
  assert.equal(escapeCsvCell(-100), '-100');
  assert.equal(escapeCsvCell('Rahul Sharma'), 'Rahul Sharma');

  assert.equal(isSafeImageDataUrl(''), true);
  assert.equal(isSafeImageDataUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isSafeImageDataUrl('data:image/jpeg;base64,/9j/4AAQ='), true);
  assert.equal(isSafeImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeImageDataUrl('javascript:alert(1)'), false);
});

test('buildHomeCollectionItem integrates with billing while staying out of medical order status and report WhatsApp text', () => {
  const hc = buildHomeCollectionItem(150);
  assert.equal(hc.testId, HOME_COLLECTION_TEST_ID);
  assert.equal(hc.rate, 150);
  assert.equal(isServiceChargeTest(hc), true);
  assert.equal(deriveOrderStatus([hc]), 'pending');

  const cbc: OrderedTest = {
    testId: 't_cbc',
    name: 'CBC',
    code: 'CBC',
    category: 'Hematology',
    sampleType: 'Blood',
    executionMode: 'in_house',
    rate: 300,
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
  assert.equal(isServiceChargeTest(cbc), false);
  assert.equal(deriveOrderStatus([cbc, hc]), 'ready');

  const order: PatientOrder = {
    id: 'ord_hc',
    labNo: 'SL-20261220-010',
    patientName: 'Sita Devi',
    age: 45,
    ageUnit: 'Years',
    gender: 'Female',
    mobile: '9876543210',
    referredBy: 'Self',
    sampleType: 'Blood',
    visitDate: '2026-12-20',
    orderStatus: 'ready',
    tests: [cbc, hc],
    subtotal: 450,
    discountType: 'flat',
    discountValue: 0,
    discountAmount: 0,
    totalAmount: 450,
    paidAmount: 450,
    balanceDue: 0,
    paymentMode: 'cash',
    paymentStatus: 'paid',
    hasOutsource: false,
    notes: '',
    createdBy: 'u1',
    createdByName: 'Tech',
  };

  const reportMsg = buildWhatsAppMessage({
    order,
    labName: 'Saral Lab',
    labPhone: '',
    template: 'Tests: {tests}',
    includeResultsSummary: false,
    mode: 'report',
  });
  assert.equal(reportMsg, 'Tests: CBC');

  const billMsg = buildWhatsAppMessage({
    order,
    labName: 'Saral Lab',
    labPhone: '',
    template: '',
    includeResultsSummary: false,
    mode: 'bill',
  });
  assert.match(billMsg, /Home Collection Fee:/);
});

test('outsourced tests and empty outsource categories are excluded from printable Pathology Reports but kept in billing', () => {
  const mk = (overrides: Partial<OrderedTest>): OrderedTest => ({
    testId: 't1',
    name: 'CBC',
    code: 'CBC',
    category: 'Hematology',
    sampleType: 'Whole Blood',
    executionMode: 'in_house',
    rate: 300,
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
    ...overrides,
  });

  const cbc = mk({ testId: 'cbc', name: 'CBC', category: 'Hematology', executionMode: 'in_house', rate: 300 });
  const rapid = mk({ testId: 'hiv', name: 'HIV Rapid', category: 'Serology', executionMode: 'rapid_kit', rate: 250 });
  const outByMode = mk({
    testId: 'vitd',
    name: 'Vitamin D',
    category: 'Biochemistry',
    executionMode: 'outsource',
    outsourceLabName: 'Metro Lab',
    rate: 1200,
  });
  const outByCategory = mk({
    testId: 'special1',
    name: 'ANA Profile',
    category: 'SPECIAL / OUTSOURCE',
    executionMode: 'in_house',
    rate: 1800,
  });
  const hc = buildHomeCollectionItem(100);

  assert.equal(isOutsourcedTest(cbc), false);
  assert.equal(isOutsourcedTest(rapid), false);
  assert.equal(isOutsourcedTest(outByMode), true);
  assert.equal(isOutsourcedTest(outByCategory), true);

  const mixed = [cbc, outByMode, outByCategory, rapid, hc];
  assert.deepEqual(
    getPrintableReportTests(mixed).map((t) => t.testId),
    ['cbc', 'hiv'],
  );
  assert.deepEqual(getPrintableReportCategories(mixed), ['Hematology', 'Serology']);

  // Outsourced-only edge case returns empty report tests and categories
  assert.deepEqual(getPrintableReportTests([outByMode, outByCategory]), []);
  assert.deepEqual(getPrintableReportCategories([outByMode, outByCategory]), []);

  // Billing summary keeps outsourced tests intact
  const order: PatientOrder = {
    id: 'o2',
    labNo: 'SL-20261221-002',
    patientName: 'Sita Devi',
    age: 40,
    ageUnit: 'Years',
    gender: 'Female',
    mobile: '9876543210',
    sampleType: 'Whole Blood',
    referredBy: 'Self',
    visitDate: '2026-12-21',
    orderStatus: 'ready',
    tests: mixed,
    subtotal: 3650,
    discountType: 'flat',
    discountValue: 0,
    discountAmount: 0,
    totalAmount: 3650,
    paidAmount: 3650,
    balanceDue: 0,
    paymentMode: 'upi',
    paymentStatus: 'paid',
    hasOutsource: true,
    notes: '',
    createdBy: 'u1',
    createdByName: 'Admin',
  };
  const summary = summarizeCollection([order]);
  assert.equal(summary.outsourceTestCount, 1);
  assert.equal(summary.outsourceBilledValue, 1200);
  assert.equal(summary.netBilled, 3650);
});

test('recalculateEditedOrder preserves entered values, drops removed tests, adds blank tests, and recalculates billing', () => {
  const cbcWithValue: OrderedTest = {
    testId: 'cbc',
    name: 'CBC',
    code: 'CBC',
    category: 'Hematology',
    sampleType: 'Whole Blood',
    executionMode: 'in_house',
    rate: 400,
    method: '',
    kitName: '',
    kitLotNo: '',
    kitExpiry: '',
    outsourceLabId: '',
    outsourceLabName: '',
    outsourceStatus: 'pending',
    outsourceRefNo: '',
    outsourceCost: 0,
    remarks: 'Normal smear',
    verified: true,
    parameters: [
      {
        id: 'hb',
        name: 'Hemoglobin',
        paramType: 'numeric',
        unit: 'g/dL',
        refRange: '12 - 17',
        refMale: '',
        refFemale: '',
        options: [],
        abnormalOptions: [],
        value: '13.8',
        flag: 'normal',
      },
    ],
  };

  const wrongTest: OrderedTest = {
    ...cbcWithValue,
    testId: 'lipid',
    name: 'Lipid Profile',
    code: 'LIP',
    rate: 600,
    verified: false,
    remarks: '',
    parameters: [
      {
        ...cbcWithValue.parameters[0],
        id: 'chol',
        name: 'Total Cholesterol',
        value: '190',
      },
    ],
  };

  const original: PatientOrder = {
    id: 'o3',
    labNo: 'SL-20261221-003',
    patientName: 'Ramesh',
    age: 35,
    ageUnit: 'Years',
    gender: 'Male',
    mobile: '9876500000',
    sampleType: 'Whole Blood',
    referredBy: 'Self',
    visitDate: '2026-12-21',
    orderStatus: 'partial',
    tests: [cbcWithValue, wrongTest],
    subtotal: 1000,
    discountType: 'percent',
    discountValue: 10,
    discountAmount: 100,
    totalAmount: 900,
    paidAmount: 500,
    balanceDue: 400,
    paymentMode: 'cash',
    paymentStatus: 'partial',
    hasOutsource: false,
    notes: '',
    createdBy: 'u1',
    createdByName: 'Tech',
  };

  const tshCatalog: LabTest = {
    id: 'tsh',
    name: 'TSH',
    code: 'TSH',
    category: 'Thyroid',
    sampleType: 'Serum',
    executionMode: 'in_house',
    rate: 500,
    defaultOutsourceLabId: '',
    method: 'CLIA',
    kitName: '',
    active: true,
    parameters: [
      {
        id: 'tsh_val',
        name: 'TSH',
        paramType: 'numeric',
        unit: 'uIU/mL',
        refRange: '0.4 - 4.0',
        refMale: '',
        refFemale: '',
        options: [],
        abnormalOptions: [],
        defaultValue: '',
      },
    ],
  };

  assert.equal(testHasEnteredValues(cbcWithValue), true);
  const blankTsh = buildOrderedTestFromCatalog(tshCatalog, []);
  assert.equal(testHasEnteredValues(blankTsh), false);

  // Keep CBC (entered values preserved), remove Lipid, add blank TSH
  const edited = recalculateEditedOrder(original, {
    patientName: 'Ramesh Kumar',
    age: 36,
    ageUnit: 'Years',
    gender: 'Male',
    mobile: '9876543211',
    referredBy: 'Dr. Verma',
    tests: [
      { ...cbcWithValue, parameters: [] }, // even if caller passed stripped copy, original values survive
      blankTsh,
    ],
  });

  assert.equal(edited.order.patientName, 'Ramesh Kumar');
  assert.equal(edited.order.age, 36);
  assert.equal(edited.order.referredBy, 'Dr. Verma');
  assert.equal(edited.order.tests.length, 2);
  assert.equal(edited.order.tests[0].parameters[0].value, '13.8');
  assert.equal(edited.order.tests[0].verified, true);
  assert.equal(edited.order.tests[1].testId, 'tsh');
  assert.equal(edited.order.tests[1].parameters[0].value, '');
  assert.equal(edited.order.subtotal, 900);
  assert.equal(edited.order.discountAmount, 90);
  assert.equal(edited.order.totalAmount, 810);
  assert.equal(edited.order.paidAmount, 500);
  assert.equal(edited.order.balanceDue, 310);
  assert.equal(edited.order.paymentStatus, 'partial');
  assert.equal(edited.overpaidRefund, 0);
  assert.equal(edited.order.orderStatus, 'partial');

  // Test overpayment refund & flat discount clamping when subtotal shrinks below flat discount & paidAmount
  const flatOriginal: PatientOrder = {
    ...original,
    discountType: 'flat',
    discountValue: 500,
    discountAmount: 500,
    totalAmount: 500,
    paidAmount: 450,
    balanceDue: 50,
    paymentStatus: 'partial',
  };
  const shrunk = recalculateEditedOrder(flatOriginal, {
    patientName: 'Ramesh',
    age: 35,
    ageUnit: 'Years',
    gender: 'Male',
    mobile: '',
    referredBy: 'Self',
    tests: [cbcWithValue], // subtotal 400 < flat discount 500
  });
  assert.equal(shrunk.discountClamped, true);
  assert.equal(shrunk.order.discountValue, 400);
  assert.equal(shrunk.order.totalAmount, 0);
  assert.equal(shrunk.order.paidAmount, 0);
  assert.equal(shrunk.overpaidRefund, 450);
  assert.equal(shrunk.order.balanceDue, 0);
  assert.equal(shrunk.order.paymentStatus, 'paid');
});

test('unified SL-YYYYMMDD-XXX migration uses IST registration date, continuous global serial, preserves legacyLabNo, is idempotent, sorts desc, and searches cleanly', () => {
  const mkOrder = (overrides: Partial<PatientOrder> & { id: string; labNo: string; visitDate: string }): PatientOrder => ({
    patientName: 'Test Patient',
    age: 30,
    ageUnit: 'Years',
    gender: 'Male',
    mobile: '9876543210',
    referredBy: 'Self',
    sampleType: 'Blood',
    orderStatus: 'ready',
    tests: [],
    subtotal: 300,
    discountType: 'flat',
    discountValue: 0,
    discountAmount: 0,
    totalAmount: 300,
    paidAmount: 300,
    balanceDue: 0,
    paymentMode: 'cash',
    paymentStatus: 'paid',
    notes: '',
    hasOutsource: false,
    createdBy: 'u1',
    createdByName: 'Admin',
    ...overrides,
  });

  // Verify IST conversion across midnight UTC boundary (2026-12-23T20:00:00Z = 2026-12-24 01:30 IST)
  assert.equal(getIstDateCompact(Date.parse('2026-12-23T20:00:00Z')), '20261224');
  assert.equal(formatUnifiedLabNo('20261221', 1), 'SL-20261221-001');
  assert.equal(formatUnifiedLabNo('2026-12-30', 10), 'SL-20261230-010');
  assert.equal(formatUnifiedLabNo('20270105', 1000), 'SL-20270105-1000');

  const oOld = mkOrder({
    id: 'ord_a',
    labNo: '1', // Simulate record previously converted to plain numeric
    serialNo: 1,
    legacyLabNo: 'SL-20261221-001',
    visitDate: '2026-12-21',
    patientName: 'Aarav',
    createdAt: { seconds: Math.floor(Date.parse('2026-12-21T05:00:00Z') / 1000), nanoseconds: 0 } as unknown as PatientOrder['createdAt'],
  });
  const oMid = mkOrder({
    id: 'ord_b',
    labNo: 'SL-20261221-002',
    visitDate: '2026-12-21',
    patientName: 'Bhavna',
    createdAt: { seconds: Math.floor(Date.parse('2026-12-21T06:00:00Z') / 1000), nanoseconds: 0 } as unknown as PatientOrder['createdAt'],
  });
  const oNew = mkOrder({
    id: 'ord_c',
    labNo: 'SL-20261224-001',
    visitDate: '2026-12-24',
    patientName: 'Chirag',
    // UTC is still 23 Dec, IST is 24 Dec 01:30 AM -> must produce SL-20261224-003!
    createdAt: { seconds: Math.floor(Date.parse('2026-12-23T20:00:00Z') / 1000), nanoseconds: 0 } as unknown as PatientOrder['createdAt'],
  });

  assert.equal(formatSerialLabNo(7), '7');
  assert.equal(getOrderIstDateCompact(oNew), '20261224');
  assert.equal(isContinuousSerialOrder(oOld), false); // plain "1" must migrate to SL-YYYYMMDD-001
  assert.equal(isContinuousSerialOrder(oNew), false); // missing serialNo must migrate
  assert.equal(getOrderNumericSerial(oNew), 0); // do not trust legacy suffix without serialNo

  // Run migration on unsorted input
  const plan1 = buildSerialMigrationPlan([oNew, oOld, oMid]);
  assert.equal(plan1.totalOrders, 3);
  assert.equal(plan1.nextLastSerial, 3);
  assert.equal(plan1.unchangedCount, 0);
  assert.deepEqual(
    plan1.updates.map((u) => ({ id: u.id, serialNo: u.serialNo, labNo: u.labNo, legacyLabNo: u.legacyLabNo })),
    [
      // oOld keeps its previously archived legacyLabNo (does NOT overwrite with "1")
      { id: 'ord_a', serialNo: 1, labNo: 'SL-20261221-001', legacyLabNo: undefined },
      { id: 'ord_b', serialNo: 2, labNo: 'SL-20261221-002', legacyLabNo: 'SL-20261221-002' },
      { id: 'ord_c', serialNo: 3, labNo: 'SL-20261224-003', legacyLabNo: 'SL-20261224-001' },
    ],
  );

  // Simulate applying updates and re-running migration to prove idempotency
  const migrated = [oOld, oMid, oNew].map((orig) => {
    const upd = plan1.updates.find((u) => u.id === orig.id)!;
    return {
      ...orig,
      serialNo: upd.serialNo,
      labNo: upd.labNo,
      legacyLabNo: upd.legacyLabNo ?? orig.legacyLabNo,
    };
  });

  assert.equal(migrated[0].legacyLabNo, 'SL-20261221-001');
  assert.equal(isContinuousSerialOrder(migrated[0]), true);
  assert.equal(isContinuousSerialOrder(migrated[2]), true);
  assert.equal(getOrderNumericSerial(migrated[2]), 3);

  const plan2 = buildSerialMigrationPlan(migrated);
  assert.equal(plan2.updates.length, 0);
  assert.equal(plan2.unchangedCount, 3);
  assert.equal(plan2.nextLastSerial, 3);

  // Newest global serial appears at top (descending)
  const sortedDesc = sortOrdersBySerialDesc([migrated[0], migrated[2], migrated[1]]);
  assert.deepEqual(
    sortedDesc.map((o) => o.labNo),
    ['SL-20261224-003', 'SL-20261221-002', 'SL-20261221-001'],
  );

  // Search works with unified SL-YYYYMMDD-XXX, raw serial, padded serial, #serial, and archived legacyLabNo
  assert.equal(matchesOrderSearch(migrated[2], 'SL-20261224-003'), true);
  assert.equal(matchesOrderSearch(migrated[2], '20261224'), true);
  assert.equal(matchesOrderSearch(migrated[2], '3'), true);
  assert.equal(matchesOrderSearch(migrated[2], '003'), true);
  assert.equal(matchesOrderSearch(migrated[2], '#3'), true);
  assert.equal(matchesOrderSearch(migrated[2], 'SL-20261224-001'), true);
  assert.equal(matchesOrderSearch(migrated[2], 'chirag'), true);
  assert.equal(matchesOrderSearch(migrated[2], 'SL-20261221-002'), false);

  // Empty DB plan initializes counter to 0
  const emptyPlan = buildSerialMigrationPlan([]);
  assert.equal(emptyPlan.updates.length, 0);
  assert.equal(emptyPlan.nextLastSerial, 0);
});
