import { useCallback, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  LayoutDashboard,
  UserPlus,
  FileText,
  Building2,
  Wallet,
  FlaskConical,
  FileSliders,
  Users,
  Settings,
  LogOut,
  Menu,
  X,
} from 'lucide-react';

import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import type {
  ActiveTab,
  LabSettings,
  LabTest,
  OrderCounter,
  OutsourceLab,
  OutsourceStatus,
  PatientOrder,
  StaffInvite,
  StaffProfile,
  UserRole,
} from './types';
import {
  DEFAULT_LAB_SETTINGS,
  STARTER_OUTSOURCE_LABS,
  STARTER_TESTS,
} from './data/starterCatalog';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  buildSerialMigrationPlan,
  deriveOrderStatus,
  emailToInviteKey,
  formatUnifiedLabNo,
  getIstDateCompact,
  getOrderNumericSerial,
  isContinuousSerialOrder,
  sanitizeId,
  sortOrdersBySerialDesc,
  type WhatsAppSendMode,
} from './utils/labLogic';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen, PendingAccessScreen } from './components/AuthScreen';
import { DashboardView } from './components/DashboardView';
import { RegisterPatientView } from './components/RegisterPatientView';
import { OrdersView } from './components/OrdersView';
import { OrderDetailModal } from './components/OrderDetailModal';
import { EditRegistrationModal } from './components/EditRegistrationModal';
import { OutsourceView } from './components/OutsourceView';
import { DailyCollectionView } from './components/DailyCollectionView';
import { CatalogView } from './components/CatalogView';
import { FormatDesignerView } from './components/FormatDesignerView';
import { SettingsView, StaffView } from './components/StaffSettingsView';
import { WhatsAppModal } from './components/WhatsAppModal';

const NAV_ITEMS: { id: ActiveTab; label: string; icon: typeof LayoutDashboard; adminOnly?: boolean }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'register', label: 'New Patient', icon: UserPlus },
  { id: 'orders', label: 'Patients & Reports', icon: FileText },
  { id: 'outsource', label: 'Outsource Labs', icon: Building2 },
  { id: 'collection', label: 'Daily Collection', icon: Wallet },
  { id: 'catalog', label: 'Test Rates', icon: FlaskConical },
  { id: 'formats', label: 'Report & Bill Format', icon: FileSliders, adminOnly: true },
  { id: 'staff', label: 'Staff & Roles', icon: Users, adminOnly: true },
  { id: 'settings', label: 'Lab Settings', icon: Settings, adminOnly: true },
];

const FALLBACK_SETTINGS: LabSettings = {
  ...DEFAULT_LAB_SETTINGS,
  updatedBy: '',
  updatedAt: null,
};

function SaralLabApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<StaffProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [checkingProfile, setCheckingProfile] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (!sidebarOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sidebarOpen]);

  const [settings, setSettings] = useState<LabSettings>(FALLBACK_SETTINGS);
  const settingsDocExistsRef = useRef(false);
  const [tests, setTests] = useState<LabTest[]>([]);
  const [outsourceLabs, setOutsourceLabs] = useState<OutsourceLab[]>([]);
  const [orders, setOrders] = useState<PatientOrder[]>([]);
  const [orderCounter, setOrderCounter] = useState<OrderCounter | null>(null);
  const [staffList, setStaffList] = useState<StaffProfile[]>([]);
  const [invites, setInvites] = useState<StaffInvite[]>([]);

  const [seeding, setSeeding] = useState(false);
  const [migratingSerials, setMigratingSerials] = useState(false);
  const [toast, setToast] = useState('');

  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [selectedSection, setSelectedSection] = useState<'results' | 'report' | 'bill'>('results');
  const [whatsAppState, setWhatsAppState] = useState<{
    order: PatientOrder;
    mode: WhatsAppSendMode;
    includeOutsourced?: boolean;
    includeHeader?: boolean;
  } | null>(null);

  const openWhatsApp = useCallback(
    (
      order: PatientOrder,
      mode: WhatsAppSendMode = 'both',
      opts?: { includeOutsourced?: boolean; includeHeader?: boolean },
    ) => {
      setWhatsAppState({
        order,
        mode,
        includeOutsourced: opts?.includeOutsourced,
        includeHeader: opts?.includeHeader,
      });
    },
    [],
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 2800);
  }, []);

  const ensureStaffProfile = useCallback(async (firebaseUser: User): Promise<StaffProfile> => {
    const staffRef = doc(db, 'staff', firebaseUser.uid);
    const snap = await getDoc(staffRef);
    if (snap.exists()) {
      return snap.data() as StaffProfile;
    }

    const email = (firebaseUser.email || '').toLowerCase();
    const displayName = (firebaseUser.displayName || email.split('@')[0] || 'Staff Member').slice(0, 100);
    let assignedRole: UserRole = 'pending';
    let isActive = false;

    if (email === BOOTSTRAPPED_ADMIN_EMAIL && firebaseUser.emailVerified) {
      assignedRole = 'admin';
      isActive = true;
    } else if (email && firebaseUser.emailVerified) {
      try {
        const inviteKey = emailToInviteKey(email);
        const inviteSnap = await getDoc(doc(db, 'staffInvites', inviteKey));
        if (inviteSnap.exists()) {
          const inviteData = inviteSnap.data() as StaffInvite;
          if (inviteData.role === 'admin' || inviteData.role === 'technician') {
            assignedRole = inviteData.role;
            isActive = true;
          }
        }
      } catch {
        // Pending if invite lookup is unavailable
      }
    }

    const payload = {
      uid: firebaseUser.uid,
      email: firebaseUser.email || email,
      displayName,
      role: assignedRole,
      active: isActive,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(staffRef, payload);
    const createdSnap = await getDoc(staffRef);
    return createdSnap.data() as StaffProfile;
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError('');
      if (!nextUser) {
        setProfile(null);
        setAuthReady(true);
        return;
      }
      try {
        const prof = await ensureStaffProfile(nextUser);
        setProfile(prof);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Unable to load staff profile.');
        setProfile(null);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, [ensureStaffProfile]);

  const isActiveStaff = Boolean(profile && profile.active && (profile.role === 'admin' || profile.role === 'technician'));
  const isAdmin = Boolean(profile && profile.active && profile.role === 'admin');
  const uid = user?.uid ?? '';

  // Live listener on current user's staff doc so deleting or deactivating immediately revokes access
  useEffect(() => {
    if (!authReady || !uid) return;
    const unsubSelf = onSnapshot(
      doc(db, 'staff', uid),
      (snap) => {
        if (!snap.exists()) {
          setOrders([]);
          setOrderCounter(null);
          setTests([]);
          setOutsourceLabs([]);
          setStaffList([]);
          setInvites([]);
          setSelectedOrderId(null);
          setWhatsAppState(null);
          setProfile({
            uid,
            email: user?.email || '',
            displayName: user?.displayName || 'Staff',
            role: 'pending',
            active: false,
          });
          return;
        }
        const nextProfile = snap.data() as StaffProfile;
        setProfile(nextProfile);
        if (!nextProfile.active || (nextProfile.role !== 'admin' && nextProfile.role !== 'technician')) {
          setOrders([]);
          setOrderCounter(null);
          setTests([]);
          setOutsourceLabs([]);
          setStaffList([]);
          setInvites([]);
          setSelectedOrderId(null);
          setWhatsAppState(null);
        }
      },
      () => {
        // Ignore transient disconnect errors; auth check handles missing profile
      },
    );
    return unsubSelf;
  }, [authReady, uid, user?.email, user?.displayName]);

  // Subscribe to settings, tests, outsourceLabs, orders (only when active staff)
  useEffect(() => {
    if (!authReady || !uid || !isActiveStaff) return;

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'lab'),
      (snap) => {
        settingsDocExistsRef.current = snap.exists();
        if (snap.exists()) {
          setSettings(snap.data() as LabSettings);
        }
      },
      (err) => {
        console.warn('Settings snapshot skipped:', err.message);
      },
    );

    const unsubTests = onSnapshot(
      query(collection(db, 'tests'), limit(200)),
      (snap) => {
        const items = snap.docs.map((d) => d.data() as LabTest);
        items.sort((a, b) => a.name.localeCompare(b.name));
        setTests(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'tests'),
    );

    const unsubLabs = onSnapshot(
      query(collection(db, 'outsourceLabs'), limit(100)),
      (snap) => {
        const items = snap.docs.map((d) => d.data() as OutsourceLab);
        items.sort((a, b) => a.name.localeCompare(b.name));
        setOutsourceLabs(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'outsourceLabs'),
    );

    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(250)),
      (snap) => {
        const loaded = snap.docs.map((d) => d.data() as PatientOrder);
        setOrders(sortOrdersBySerialDesc(loaded));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders'),
    );

    const unsubCounter = onSnapshot(
      doc(db, 'counters', 'orders'),
      (snap) => {
        if (snap.exists()) {
          setOrderCounter(snap.data() as OrderCounter);
        } else {
          setOrderCounter(null);
        }
      },
      (err) => {
        console.warn('Order counter snapshot skipped:', err.message);
      },
    );

    return () => {
      unsubSettings();
      unsubTests();
      unsubLabs();
      unsubOrders();
      unsubCounter();
    };
  }, [authReady, uid, isActiveStaff]);

  // Admin-only subscriptions for Staff & Invites
  useEffect(() => {
    if (!authReady || !uid || !isAdmin) return;

    const unsubStaff = onSnapshot(
      query(collection(db, 'staff'), limit(100)),
      (snap) => {
        setStaffList(snap.docs.map((d) => d.data() as StaffProfile));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'staff'),
    );

    const unsubInvites = onSnapshot(
      query(collection(db, 'staffInvites'), limit(100)),
      (snap) => {
        setInvites(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<StaffInvite, 'id'>),
          })),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'staffInvites'),
    );

    return () => {
      unsubStaff();
      unsubInvites();
    };
  }, [authReady, uid, isAdmin]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setOrders([]);
    setOrderCounter(null);
    setTests([]);
    setOutsourceLabs([]);
    setStaffList([]);
    setInvites([]);
    setSelectedOrderId(null);
  };

  const handleRefreshProfile = async () => {
    if (!user) return;
    setCheckingProfile(true);
    try {
      const prof = await ensureStaffProfile(user);
      setProfile(prof);
    } finally {
      setCheckingProfile(false);
    }
  };

  // Explicit Admin action: load starter catalog + outsource labs + settings
  const handleLoadStarterCatalog = async () => {
    if (!user || !isAdmin) return;
    setSeeding(true);
    try {
      const batch = writeBatch(db);
      const settingsRef = doc(db, 'settings', 'lab');
      const existingSettings = await getDoc(settingsRef);
      if (!existingSettings.exists()) {
        batch.set(settingsRef, {
          ...DEFAULT_LAB_SETTINGS,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      }

      const existingLabIds = new Set((await getDocs(query(collection(db, 'outsourceLabs'), limit(100)))).docs.map((d) => d.id));
      for (const lab of STARTER_OUTSOURCE_LABS) {
        if (!existingLabIds.has(lab.id)) {
          batch.set(doc(db, 'outsourceLabs', lab.id), {
            ...lab,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      const existingTestIds = new Set((await getDocs(query(collection(db, 'tests'), limit(200)))).docs.map((d) => d.id));
      for (const test of STARTER_TESTS) {
        if (!existingTestIds.has(test.id)) {
          batch.set(doc(db, 'tests', test.id), {
            ...test,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
      showToast('Starter tests & outsource labs loaded.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'tests');
    } finally {
      setSeeding(false);
    }
  };

  const handleCreateOrder = async (
    orderData: Omit<
      PatientOrder,
      'labNo' | 'serialNo' | 'legacyLabNo' | 'createdAt' | 'updatedAt' | 'createdBy' | 'createdByName'
    >,
  ) => {
    if (!user || !profile) return;
    const path = `orders/${orderData.id}`;
    const hasLegacy = orders.some((o) => !isContinuousSerialOrder(o));
    const maxNumericSerial = orders.reduce((m, o) => Math.max(m, getOrderNumericSerial(o)), 0);

    try {
      const assigned = await runTransaction(db, async (tx) => {
        const counterRef = doc(db, 'counters', 'orders');
        const counterSnap = await tx.get(counterRef);

        let nextSerial: number;
        if (counterSnap.exists()) {
          const data = counterSnap.data() as OrderCounter;
          const current = typeof data.lastSerial === 'number' && Number.isInteger(data.lastSerial) && data.lastSerial >= 0
            ? data.lastSerial
            : 0;
          nextSerial = current + 1;
          tx.update(counterRef, {
            lastSerial: nextSerial,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          if (hasLegacy) {
            throw new Error(
              isAdmin
                ? 'Please run "Migrate Numbers" in Patients & Reports first to unify existing records into SL-YYYYMMDD-XXX format before adding new patients.'
                : 'Ask Admin to run the one-time "Migrate Numbers" update in Patients & Reports before adding new patients.',
            );
          }
          nextSerial = maxNumericSerial + 1;
          tx.set(counterRef, {
            lastSerial: nextSerial,
            migrated: false,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        }

        const labNo = formatUnifiedLabNo(getIstDateCompact(), nextSerial);
        const orderRef = doc(db, 'orders', orderData.id);
        tx.set(orderRef, {
          ...orderData,
          serialNo: nextSerial,
          labNo,
          createdBy: user.uid,
          createdByName: profile.displayName.slice(0, 100),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return { nextSerial, labNo };
      });

      showToast(`Registered ${orderData.patientName} (${assigned.labNo})`);
      setSelectedOrderId(orderData.id);
      setSelectedSection('bill');
      setActiveTab('orders');
    } catch (err) {
      if (err instanceof Error && err.message.includes('Migrate Numbers')) {
        throw err;
      }
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  // Explicit Admin-only one-time migration: re-number all existing orders chronologically (1..N)
  // while archiving old SL-YYYYMMDD-NNN numbers in legacyLabNo and syncing counters/orders.
  const handleMigrateSerialNumbers = async () => {
    if (!user || !isAdmin || migratingSerials) return;
    setMigratingSerials(true);
    try {
      const allSnap = await getDocs(collection(db, 'orders'));
      const allOrders = allSnap.docs.map((d) => d.data() as PatientOrder);
      const plan = buildSerialMigrationPlan(allOrders);

      const BATCH_LIMIT = 400;
      for (let i = 0; i < plan.updates.length; i += BATCH_LIMIT) {
        const chunk = plan.updates.slice(i, i + BATCH_LIMIT);
        const batch = writeBatch(db);
        for (const item of chunk) {
          const patch: Record<string, unknown> = {
            labNo: item.labNo,
            serialNo: item.serialNo,
            updatedAt: serverTimestamp(),
          };
          if (item.legacyLabNo) {
            patch.legacyLabNo = item.legacyLabNo;
          }
          batch.update(doc(db, 'orders', item.id), patch);
        }
        await batch.commit();
      }

      const counterRef = doc(db, 'counters', 'orders');
      const counterSnap = await getDoc(counterRef);
      if (counterSnap.exists()) {
        const existingCounter = counterSnap.data() as OrderCounter;
        const safeLast = Math.max(
          typeof existingCounter.lastSerial === 'number' ? existingCounter.lastSerial : 0,
          plan.nextLastSerial,
        );
        await updateDoc(counterRef, {
          lastSerial: safeLast,
          migrated: true,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(counterRef, {
          lastSerial: plan.nextLastSerial,
          migrated: true,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      }

      if (plan.updates.length === 0) {
        showToast(
          plan.totalOrders > 0
            ? `All ${plan.totalOrders} patients already use unified SL-YYYYMMDD-XXX (001–${String(plan.nextLastSerial).padStart(3, '0')}).`
            : 'Global serial counter initialized. Next patient will get 001.',
        );
      } else {
        showToast(
          `Merged ${plan.updates.length} patient${plan.updates.length === 1 ? '' : 's'} into SL-YYYYMMDD-XXX (001–${String(plan.nextLastSerial).padStart(3, '0')}). Next: ${formatUnifiedLabNo(getIstDateCompact(), plan.nextLastSerial + 1)}.`,
        );
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'orders');
    } finally {
      setMigratingSerials(false);
    }
  };

  const handleSaveOrder = async (updated: PatientOrder) => {
    if (!profile) return;
    const path = `orders/${updated.id}`;
    try {
      const existing = orders.find((o) => o.id === updated.id);
      const patch: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };

      const setIfChanged = (key: string, nextVal: unknown, prevVal: unknown) => {
        if (!existing || nextVal !== prevVal) {
          patch[key] = nextVal;
        }
      };

      // Shared operational fields allowed for active technicians (non-reported) and admins
      setIfChanged('orderStatus', updated.orderStatus, existing?.orderStatus);
      setIfChanged('paidAmount', updated.paidAmount, existing?.paidAmount);
      setIfChanged('balanceDue', updated.balanceDue, existing?.balanceDue);
      setIfChanged('paymentMode', updated.paymentMode, existing?.paymentMode);
      setIfChanged('paymentStatus', updated.paymentStatus, existing?.paymentStatus);
      setIfChanged('notes', String(updated.notes || '').slice(0, 500), existing?.notes ?? '');
      setIfChanged('hasOutsource', Boolean(updated.hasOutsource), existing?.hasOutsource);

      if (!existing || JSON.stringify(updated.tests) !== JSON.stringify(existing.tests)) {
        patch.tests = updated.tests;
      }

      const nextUhid = String(updated.uhidNo || '').slice(0, 60);
      const nextIpOp = String(updated.ipOpNo || '').slice(0, 60);
      const nextCollected = String(updated.collectedAt || '').slice(0, 40);
      const nextReceived = String(updated.receivedAt || '').slice(0, 40);
      const nextReported = String(updated.reportedAt || '').slice(0, 40);
      const nextClient = String(updated.clientName || '').slice(0, 120);
      const nextCenter = String(updated.centerLocation || '').slice(0, 160);

      setIfChanged('uhidNo', nextUhid, existing?.uhidNo ?? '');
      setIfChanged('ipOpNo', nextIpOp, existing?.ipOpNo ?? '');
      setIfChanged('collectedAt', nextCollected, existing?.collectedAt ?? '');
      setIfChanged('receivedAt', nextReceived, existing?.receivedAt ?? '');
      setIfChanged('reportedAt', nextReported, existing?.reportedAt ?? '');
      setIfChanged('clientName', nextClient, existing?.clientName ?? '');
      setIfChanged('centerLocation', nextCenter, existing?.centerLocation ?? '');

      // Registration details & recalculated billing allowed for both active technicians and admins
      setIfChanged('patientName', updated.patientName, existing?.patientName);
      setIfChanged('age', updated.age, existing?.age);
      setIfChanged('ageUnit', updated.ageUnit, existing?.ageUnit);
      setIfChanged('gender', updated.gender, existing?.gender);
      setIfChanged('mobile', String(updated.mobile || '').slice(0, 20), existing?.mobile ?? '');
      setIfChanged('referredBy', String(updated.referredBy || '').slice(0, 120), existing?.referredBy ?? '');
      setIfChanged('sampleType', String(updated.sampleType || '').slice(0, 60), existing?.sampleType ?? '');
      setIfChanged('subtotal', updated.subtotal, existing?.subtotal);
      setIfChanged('discountAmount', updated.discountAmount, existing?.discountAmount);
      setIfChanged('totalAmount', updated.totalAmount, existing?.totalAmount);

      if (isAdmin) {
        setIfChanged('visitDate', updated.visitDate, existing?.visitDate);
        setIfChanged('discountType', updated.discountType, existing?.discountType);
        setIfChanged('discountValue', updated.discountValue, existing?.discountValue);
      } else if (
        existing &&
        updated.discountType === 'flat' &&
        updated.discountValue < existing.discountValue
      ) {
        // Technicians may only clamp flat discounts downward when subtotal shrinks
        setIfChanged('discountValue', updated.discountValue, existing.discountValue);
      }

      if (Object.keys(patch).length <= 1) {
        showToast('No changes to save.');
        return;
      }

      await updateDoc(doc(db, 'orders', updated.id), patch);
      showToast('Order updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    const path = `orders/${orderId}`;
    try {
      await deleteDoc(doc(db, 'orders', orderId));
      if (selectedOrderId === orderId) setSelectedOrderId(null);
      showToast('Order deleted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const handleQuickAddOutsourceLab = async (name: string, phone: string): Promise<OutsourceLab> => {
    const id = `out_${sanitizeId(name, 'lab')}_${Date.now().toString(36).slice(-4)}`;
    const payload = {
      id,
      name: name.slice(0, 120),
      contactPerson: '',
      phone: phone.slice(0, 40),
      address: '',
      notes: '',
      active: true,
    };
    try {
      await setDoc(doc(db, 'outsourceLabs', id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(`Added outsource lab: ${name}`);
      return { ...payload, createdAt: null, updatedAt: null };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `outsourceLabs/${id}`);
    }
  };

  const handleSaveOutsourceLab = async (lab: Omit<OutsourceLab, 'createdAt' | 'updatedAt'>) => {
    const ref = doc(db, 'outsourceLabs', lab.id);
    try {
      const exists = outsourceLabs.some((l) => l.id === lab.id);
      if (exists) {
        if (isAdmin) {
          await updateDoc(ref, {
            name: lab.name,
            contactPerson: lab.contactPerson,
            phone: lab.phone,
            address: lab.address,
            notes: lab.notes,
            active: lab.active,
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            contactPerson: lab.contactPerson,
            phone: lab.phone,
            address: lab.address,
            notes: lab.notes,
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        await setDoc(ref, {
          ...lab,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      showToast('Outsource lab saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `outsourceLabs/${lab.id}`);
    }
  };

  const handleDeleteOutsourceLab = async (labId: string) => {
    try {
      await deleteDoc(doc(db, 'outsourceLabs', labId));
      showToast('Outsource lab removed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `outsourceLabs/${labId}`);
    }
  };

  const handleUpdateOutsourceTest = async (
    order: PatientOrder,
    testId: string,
    patch: {
      outsourceLabId: string;
      outsourceLabName: string;
      outsourceStatus: OutsourceStatus;
      outsourceRefNo: string;
      outsourceCost: number;
    },
  ) => {
    const nextTests = order.tests.map((t) =>
      t.testId === testId
        ? {
            ...t,
            ...patch,
            verified: patch.outsourceStatus === 'received' ? true : t.verified,
          }
        : t,
    );
    await handleSaveOrder({
      ...order,
      tests: nextTests,
      orderStatus: deriveOrderStatus(nextTests),
    });
  };

  const handleSaveTest = async (test: Omit<LabTest, 'createdAt' | 'updatedAt'>) => {
    const ref = doc(db, 'tests', test.id);
    try {
      const exists = tests.some((t) => t.id === test.id);
      if (exists) {
        await updateDoc(ref, {
          name: test.name,
          code: test.code,
          category: test.category,
          sampleType: test.sampleType,
          executionMode: test.executionMode,
          rate: test.rate,
          defaultOutsourceLabId: test.defaultOutsourceLabId,
          method: test.method,
          kitName: test.kitName,
          parameters: test.parameters,
          active: test.active,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...test,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      showToast(`Saved ${test.name}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `tests/${test.id}`);
    }
  };

  const handleDeleteTest = async (testId: string) => {
    try {
      await deleteDoc(doc(db, 'tests', testId));
      showToast('Test deleted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `tests/${testId}`);
    }
  };

  const handleUpdateStaff = async (targetUid: string, role: UserRole, active: boolean) => {
    try {
      await updateDoc(doc(db, 'staff', targetUid), {
        role,
        active,
        updatedAt: serverTimestamp(),
      });
      showToast('Staff access updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `staff/${targetUid}`);
    }
  };

  const handleDeleteStaff = async (member: StaffProfile) => {
    if (!user || !isAdmin) return;
    if (member.uid === user.uid || member.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) {
      showToast('Cannot delete this protected account.');
      return;
    }
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'staff', member.uid));
      if (member.email) {
        const inviteKey = emailToInviteKey(member.email);
        batch.delete(doc(db, 'staffInvites', inviteKey));
      }
      await batch.commit();
      showToast(`Permanently removed ${member.displayName}. Re-entry requires Admin approval.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `staff/${member.uid}`);
    }
  };

  const handleCreateInvite = async (email: string, displayName: string, role: 'admin' | 'technician') => {
    if (!user) return;
    const key = emailToInviteKey(email);
    try {
      await setDoc(doc(db, 'staffInvites', key), {
        email,
        displayName,
        role,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
      showToast(`Authorized ${email}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `staffInvites/${key}`);
    }
  };

  const handleDeleteInvite = async (inviteId: string) => {
    try {
      await deleteDoc(doc(db, 'staffInvites', inviteId));
      showToast('Invite removed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `staffInvites/${inviteId}`);
    }
  };

  const handleSaveSettings = async (next: Omit<LabSettings, 'updatedAt' | 'updatedBy'>) => {
    if (!user) return;
    try {
      const ref = doc(db, 'settings', 'lab');
      if (settingsDocExistsRef.current) {
        await updateDoc(ref, {
          ...next,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...next,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
        settingsDocExistsRef.current = true;
      }
      showToast('Settings saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/lab');
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center p-6">
        <div className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-600">
          <span className="w-2 h-2 rounded-full bg-[#0F4C5C] animate-pulse" />
          Loading Saral Lab...
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onSignIn={handleSignIn} loading={authLoading} error={authError} />;
  }

  if (!profile || !isActiveStaff) {
    return (
      <PendingAccessScreen
        profile={
          profile || {
            uid: user.uid,
            email: user.email || '',
            displayName: user.displayName || 'Staff',
            role: 'pending',
            active: false,
          }
        }
        onSignOut={handleSignOut}
        onRefresh={handleRefreshProfile}
        checking={checkingProfile}
      />
    );
  }

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  const currentTabMeta = visibleNav.find((n) => n.id === activeTab) || visibleNav[0];
  const selectedOrder = selectedOrderId ? orders.find((o) => o.id === selectedOrderId) || null : null;
  const editingOrder = editingOrderId ? orders.find((o) => o.id === editingOrderId) || null : null;
  const unmigratedOrdersCount = orders.filter((o) => !isContinuousSerialOrder(o)).length;
  const hasUnmigratedOrders = unmigratedOrdersCount > 0 || (orders.length > 0 && !orderCounter);
  const maxExistingSerial = orders.reduce((m, o) => Math.max(m, getOrderNumericSerial(o)), 0);
  const nextSerialPreview = Math.max(orderCounter?.lastSerial ?? 0, maxExistingSerial) + 1;
  const nextLabNoPreview = formatUnifiedLabNo(getIstDateCompact(), nextSerialPreview);

  return (
    <div className="min-h-screen bg-[#F4F7FA] flex text-[#0F172A]">
      {/* Backdrop overlay for closing sidebar on outside click */}
      <div
        aria-hidden="true"
        onClick={() => setSidebarOpen(false)}
        className={`fixed inset-0 z-40 bg-[#0B2D38]/45 backdrop-blur-[1px] transition-opacity duration-200 no-print ${
          sidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Collapsible Sidebar Drawer (Desktop & Mobile) */}
      <aside
        id="main-sidebar"
        aria-hidden={!sidebarOpen}
        className={`fixed inset-y-0 left-0 z-50 w-64 max-w-[82vw] bg-[#0B2D38] text-slate-100 border-r border-white/10 shadow-2xl flex flex-col transform transition-transform duration-200 ease-out no-print ${
          sidebarOpen ? 'translate-x-0 pointer-events-auto' : '-translate-x-full pointer-events-none'
        }`}
      >
        <div className="h-16 px-4 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {settings.labLogoDataUrl ? (
              <img
                src={settings.labLogoDataUrl}
                alt={`${settings.labName || 'Lab'} logo`}
                className="w-8 h-8 rounded-lg object-contain bg-white border border-white/20 p-0.5 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-[#1D6FA5] text-white flex items-center justify-center shrink-0">
                <FlaskConical className="w-4 h-4" />
              </div>
            )}
            <span className="font-display font-bold text-base tracking-tight text-white truncate">
              {settings.labName || 'Saral Lab'}
            </span>
          </div>
          <button
            type="button"
            aria-label="Close navigation menu"
            tabIndex={sidebarOpen ? 0 : -1}
            onClick={() => setSidebarOpen(false)}
            className="p-2 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav aria-label="Main navigation" className="flex-1 p-3 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                tabIndex={sidebarOpen ? 0 : -1}
                onClick={() => {
                  setActiveTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg cursor-pointer whitespace-nowrap transition-colors relative ${
                  active
                    ? 'bg-white/14 text-white shadow-xs ring-1 ring-inset ring-white/15'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-1 rounded-r bg-[#38BDF8]"
                  />
                )}
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#7DD3FC]' : 'text-slate-400'}`} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-2 bg-[#08242E]">
          <div className="px-3 py-2">
            <div className="text-xs font-semibold text-white truncate">{profile.displayName}</div>
            <div className="text-[11px] text-slate-300 truncate mt-0.5">
              {profile.role === 'admin' ? 'Admin' : 'Technician'} · {profile.email}
            </div>
          </div>
          <button
            type="button"
            tabIndex={sidebarOpen ? 0 : -1}
            onClick={() => {
              setSidebarOpen(false);
              handleSignOut();
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 hover:text-rose-200 hover:bg-rose-500/20 rounded-lg cursor-pointer transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 w-full">
        <header className="h-16 bg-white border-b border-[#DCE3EC] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20 shadow-[0_1px_2px_rgba(15,23,42,0.03)] no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={sidebarOpen}
              aria-controls="main-sidebar"
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="p-2 rounded-lg text-[#0F4C5C] hover:text-[#0B3946] hover:bg-[#E8F1F4] border border-transparent hover:border-[#CBD5E1] cursor-pointer shrink-0 transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-lg font-semibold text-[#0F172A] tracking-tight truncate whitespace-nowrap">
              {currentTabMeta.label}
            </h1>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 w-full">
          {toast && (
            <div
              role="status"
              className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg bg-[#0F4C5C] text-white text-xs font-medium shadow-lg border border-white/10 no-print"
            >
              {toast}
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              orders={orders}
              tests={tests}
              role={profile.role}
              onNavigate={setActiveTab}
              onOpenOrder={(ord, sec = 'results') => {
                setSelectedOrderId(ord.id);
                setSelectedSection(sec);
              }}
              onLoadStarterCatalog={handleLoadStarterCatalog}
              seeding={seeding}
            />
          )}

          {activeTab === 'register' && (
            <RegisterPatientView
              tests={tests}
              outsourceLabs={outsourceLabs}
              nextLabNoPreview={nextLabNoPreview}
              needsMigrationFirst={orders.some((o) => !isContinuousSerialOrder(o)) && !orderCounter}
              settings={settings}
              role={profile.role}
              onCreateOrder={handleCreateOrder}
              onQuickAddOutsourceLab={handleQuickAddOutsourceLab}
            />
          )}

          {activeTab === 'orders' && (
            <OrdersView
              orders={orders}
              role={profile.role}
              hasUnmigratedOrders={hasUnmigratedOrders}
              unmigratedOrdersCount={unmigratedOrdersCount}
              migratingSerials={migratingSerials}
              onMigrateSerialNumbers={handleMigrateSerialNumbers}
              onOpenOrder={(ord, sec) => {
                setSelectedOrderId(ord.id);
                setSelectedSection(sec);
              }}
              onEditRegistration={(ord) => setEditingOrderId(ord.id)}
              onNewPatient={() => setActiveTab('register')}
              onOpenWhatsApp={openWhatsApp}
              onDeleteOrder={handleDeleteOrder}
            />
          )}

          {activeTab === 'outsource' && (
            <OutsourceView
              orders={orders}
              outsourceLabs={outsourceLabs}
              role={profile.role}
              onSaveLab={handleSaveOutsourceLab}
              onDeleteLab={handleDeleteOutsourceLab}
              onUpdateOutsourceTest={handleUpdateOutsourceTest}
              onOpenOrder={(ord, sec) => {
                setSelectedOrderId(ord.id);
                setSelectedSection(sec);
              }}
            />
          )}

          {activeTab === 'collection' && (
            <DailyCollectionView orders={orders} settings={settings} />
          )}

          {activeTab === 'catalog' && (
            <CatalogView
              tests={tests}
              outsourceLabs={outsourceLabs}
              role={profile.role}
              onSaveTest={handleSaveTest}
              onDeleteTest={handleDeleteTest}
              onLoadStarterCatalog={handleLoadStarterCatalog}
              seeding={seeding}
            />
          )}

          {activeTab === 'formats' && isAdmin && (
            <FormatDesignerView settings={settings} onSaveSettings={handleSaveSettings} />
          )}

          {activeTab === 'staff' && isAdmin && (
            <StaffView
              staffList={staffList}
              invites={invites}
              currentUid={user.uid}
              onUpdateStaff={handleUpdateStaff}
              onDeleteStaff={handleDeleteStaff}
              onCreateInvite={handleCreateInvite}
              onDeleteInvite={handleDeleteInvite}
            />
          )}

          {activeTab === 'settings' && isAdmin && (
            <SettingsView settings={settings} onSaveSettings={handleSaveSettings} />
          )}
        </main>
      </div>

      {selectedOrder && (
        <OrderDetailModal
          order={selectedOrder}
          initialSection={selectedSection}
          settings={settings}
          outsourceLabs={outsourceLabs}
          catalogTests={tests}
          isAdmin={isAdmin}
          onClose={() => setSelectedOrderId(null)}
          onSaveOrder={handleSaveOrder}
          onDeleteOrder={isAdmin ? handleDeleteOrder : undefined}
          onOpenWhatsApp={openWhatsApp}
        />
      )}

      {editingOrder && (
        <EditRegistrationModal
          order={editingOrder}
          catalogTests={tests}
          outsourceLabs={outsourceLabs}
          onClose={() => setEditingOrderId(null)}
          onSaveOrder={handleSaveOrder}
        />
      )}

      {whatsAppState && (
        <WhatsAppModal
          order={whatsAppState.order}
          settings={settings}
          initialMode={whatsAppState.mode}
          includeOutsourced={whatsAppState.includeOutsourced}
          includeHeader={whatsAppState.includeHeader}
          onClose={() => setWhatsAppState(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SaralLabApp />
    </ErrorBoundary>
  );
}
