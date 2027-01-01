import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { Database, LogOut, Menu, X } from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase.ts';
import {
  REGISTERED_DATASETS,
  SAMPLE_SEED_ORDERS,
  SAMPLE_SEED_REVIEWS,
} from './data/commerceiqData.ts';
import type { LiveOrderDoc, LiveReviewDoc } from './lib/powerBiExport.ts';
import { countLoadedDatasets, type UploadedAnalyticsBundle } from './lib/historicalUpload.ts';
import { parseHistoricalSnapshotsDocs } from './lib/historicalCloudSync.ts';
import { type DataScope, ScopeToggle } from './components/BiCharts.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { ExecutiveOverview } from './views/ExecutiveOverview.tsx';
import { SalesOperations } from './views/SalesOperations.tsx';
import { CustomerIntelligence } from './views/CustomerIntelligence.tsx';
import { ReviewIntelligence } from './views/ReviewIntelligence.tsx';
import { LiveIngestion } from './views/LiveIngestion.tsx';
import { AiAssistant, type AssistantLastResult } from './views/AiAssistant.tsx';
import { AgentControlRoom, type AgentLogDoc } from './views/AgentControlRoom.tsx';
import { PowerBiAndSystem } from './views/PowerBiAndSystem.tsx';

type TabKey =
  | 'overview'
  | 'sales'
  | 'customers'
  | 'reviews'
  | 'assistant'
  | 'agents'
  | 'system';

const NAV_ITEMS: Array<{ key: TabKey; label: string }> = [
  { key: 'overview', label: 'Executive Overview' },
  { key: 'sales', label: 'Sales & Operations' },
  { key: 'customers', label: 'Customer Intelligence' },
  { key: 'reviews', label: 'Review Intelligence' },
  { key: 'assistant', label: 'AI Business Assistant' },
  { key: 'agents', label: 'Agent Control Room' },
  { key: 'system', label: 'System & Data' },
];

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function DashboardShell() {
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [scope, setScope] = useState<DataScope>('combined');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [ingestionOpen, setIngestionOpen] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [orders, setOrders] = useState<LiveOrderDoc[]>([]);
  const [reviews, setReviews] = useState<LiveReviewDoc[]>([]);
  const [agentLogs, setAgentLogs] = useState<AgentLogDoc[]>([]);
  const [lastResult, setLastResult] = useState<AssistantLastResult | null>(null);
  const [streamConnected, setStreamConnected] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [flashedOrderIds, setFlashedOrderIds] = useState<Set<string>>(new Set());
  const [cloudHasSnapshots, setCloudHasSnapshots] = useState(false);

  const [uploaded, setUploaded] = useState<UploadedAnalyticsBundle>(() => {
    try {
      const raw = window.localStorage.getItem('commerceiq_uploaded_analytics');
      if (raw) {
        const parsed = JSON.parse(raw) as UploadedAnalyticsBundle;
        if (parsed && Array.isArray(parsed.uploadedFiles)) return parsed;
      }
    } catch {
      // ignore corrupted cache
    }
    return { uploadedFiles: [] };
  });

  const handleUploadedChange = (next: UploadedAnalyticsBundle) => {
    setUploaded(next);
    try {
      window.localStorage.setItem('commerceiq_uploaded_analytics', JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  };

  const initialOrdersLoadedRef = useRef(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setOrders([]);
        setReviews([]);
        setAgentLogs([]);
        setStreamConnected(false);
        initialOrdersLoadedRef.current = false;
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;
  const isAdminUser = Boolean(
    user && user.email === 'fatimasajid11.ai@gmail.com' && user.emailVerified,
  );

  // Real-time Firestore listener: /historicalSnapshots (public non-PII aggregate baseline)
  useEffect(() => {
    const path = 'historicalSnapshots';
    return onSnapshot(
      query(collection(db, path), limit(20)),
      (snapshot) => {
        if (snapshot.empty) {
          setCloudHasSnapshots(false);
          return;
        }
        const docs = snapshot.docs.map((d) => ({
          id: d.id,
          data: d.data() as Record<string, unknown>,
        }));
        const parsed = parseHistoricalSnapshotsDocs(docs);
        if (parsed) {
          setCloudHasSnapshots(true);
          setUploaded((prev) => {
            const merged: UploadedAnalyticsBundle = {
              ...parsed,
              reviewPredictionsSample: prev.reviewPredictionsSample,
              churnModelMetrics: prev.churnModelMetrics,
            };
            try {
              window.localStorage.setItem('commerceiq_uploaded_analytics', JSON.stringify(merged));
            } catch {
              // ignore storage quota errors
            }
            return merged;
          });
        }
      },
      (error) => {
        // Non-blocking warning if rules not yet deployed or offline
        console.warn('Historical snapshots stream unavailable:', error.message);
      },
    );
  }, []);

  // Real-time Firestore listener: /orders
  useEffect(() => {
    if (!authReady || !uid) return;
    const path = 'orders';
    const q = isAdminUser
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('ownerId', '==', uid), limit(100));

    return onSnapshot(
      q,
      (snapshot) => {
        setStreamConnected(true);
        const docs: LiveOrderDoc[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId ?? data.owner_id ?? ''),
            orderCode: String(data.orderCode ?? data.order_code ?? d.id),
            customerName: String(data.customerName ?? data.customer_name ?? 'Unnamed'),
            customerState: String(data.customerState ?? data.customer_state ?? 'SP'),
            category: String(data.category ?? data.product_category_name_english ?? 'general'),
            status: String(data.status ?? data.order_status ?? 'processing'),
            itemValue: Number(data.itemValue ?? data.item_value ?? data.price ?? data.total_revenue ?? 0),
            freightValue: Number(data.freightValue ?? data.freight_value ?? 0),
            orderMonth: String(data.orderMonth ?? data.order_month ?? '2026-12'),
            source: String(data.source ?? 'live'),
            createdAtMs: toMillis(data.createdAt),
            updatedAtMs: toMillis(data.updatedAt),
          };
        });
        docs.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setOrders(docs);

        if (initialOrdersLoadedRef.current) {
          const changed = new Set<string>();
          for (const change of snapshot.docChanges()) {
            if (change.type === 'added' || change.type === 'modified') {
              changed.add(change.doc.id);
            }
          }
          if (changed.size > 0) {
            setFlashedOrderIds(changed);
            window.setTimeout(() => setFlashedOrderIds(new Set()), 1800);
          }
        } else {
          initialOrdersLoadedRef.current = true;
        }
      },
      (error) => {
        setStreamConnected(false);
        setAuthError(`Firestore orders stream error: ${error.message}`);
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );
  }, [authReady, uid, isAdminUser]);

  // Real-time Firestore listener: /reviews
  useEffect(() => {
    if (!authReady || !uid) return;
    const path = 'reviews';
    const q = isAdminUser
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('ownerId', '==', uid), limit(100));

    return onSnapshot(
      q,
      (snapshot) => {
        const docs: LiveReviewDoc[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId ?? ''),
            orderCode: String(data.orderCode ?? d.id),
            reviewScore: Number(data.reviewScore ?? 5),
            reviewText: String(data.reviewText ?? ''),
            predictedSentiment: String(data.predictedSentiment ?? 'neutral'),
            reviewMonth: String(data.reviewMonth ?? '2026-12'),
            source: String(data.source ?? 'live'),
            createdAtMs: toMillis(data.createdAt),
            updatedAtMs: toMillis(data.updatedAt),
          };
        });
        docs.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setReviews(docs);
      },
      (error) => {
        setAuthError(`Firestore reviews stream error: ${error.message}`);
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );
  }, [authReady, uid, isAdminUser]);

  // Real-time Firestore listener: /agentLogs
  useEffect(() => {
    if (!authReady || !uid) return;
    const path = 'agentLogs';
    const q = isAdminUser
      ? query(collection(db, path), limit(50))
      : query(collection(db, path), where('ownerId', '==', uid), limit(50));

    return onSnapshot(
      q,
      (snapshot) => {
        const docs: AgentLogDoc[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            question: String(data.question ?? ''),
            status: String(data.status ?? 'completed'),
            specialists: Array.isArray(data.specialists) ? data.specialists.map(String) : [],
            pipeline: Array.isArray(data.pipeline) ? data.pipeline.map(String) : [],
            durationMs: Number(data.durationMs ?? 0),
            summary: String(data.summary ?? ''),
            createdAtMs: toMillis(data.createdAt),
          };
        });
        docs.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setAgentLogs(docs);
      },
      (error) => {
        setAuthError(`Firestore agentLogs stream error: ${error.message}`);
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );
  }, [authReady, uid, isAdminUser]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleQuickSeed = async () => {
    if (!uid) return;
    setSeeding(true);
    setAuthError(null);
    try {
      const metaRef = doc(db, 'systemMeta', uid);
      const metaSnap = await getDoc(metaRef);
      if (metaSnap.exists() && metaSnap.data()?.seeded === true && (orders.length > 0 || reviews.length > 0)) {
        setSeeding(false);
        return;
      }
      const batch = writeBatch(db);
      for (const sample of SAMPLE_SEED_ORDERS) {
        batch.set(doc(collection(db, 'orders')), {
          ownerId: uid,
          ...sample,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const rev of SAMPLE_SEED_REVIEWS) {
        batch.set(doc(collection(db, 'reviews')), {
          ownerId: uid,
          ...rev,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      const originUrl = (typeof window !== 'undefined' ? window.location.origin : '').slice(0, 240);
      if (metaSnap.exists()) {
        batch.update(metaRef, { seeded: true, powerBiUrl: originUrl, updatedAt: serverTimestamp() });
      } else {
        batch.set(metaRef, {
          ownerId: uid,
          seeded: true,
          powerBiUrl: originUrl,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to populate Firestore.');
      handleFirestoreError(err, OperationType.WRITE, 'systemMeta/seed');
    } finally {
      setSeeding(false);
    }
  };

  const handleNavigate = (tab: string) => {
    setActiveTab(tab as TabKey);
    setMobileMenuOpen(false);
  };

  const registeredCount = REGISTERED_DATASETS.length;
  const { loadedCount } = countLoadedDatasets(uploaded);
  const loadedPct = Math.round((loadedCount / registeredCount) * 100);

  return (
    <div className="min-h-screen flex bg-[#F4F6FA] text-[#0A1329]">
      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/45 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Architectural Midnight Sidebar (Exact 7 Pages) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#0A1329] border-r border-[#162244] text-slate-100 flex flex-col transition-transform lg:translate-x-0 lg:static lg:z-auto ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand */}
        <div className="px-5 pt-5 pb-4 flex items-center justify-between border-b border-slate-400/15">
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-[8px] bg-[#1E5BF0] flex items-center justify-center shrink-0"
              style={{ boxShadow: '0 0 0 1px rgba(255,255,255,0.12) inset, 0 6px 18px rgba(30,91,240,0.35)' }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M4 17L10 11L14 15L20 7" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="20" cy="7" r="2" fill="#2DD4BF" />
              </svg>
            </div>
            <div>
              <div className="font-display text-[16px] font-bold text-[#F8FAFC] leading-none tracking-[-0.02em]">
                CommerceIQ
              </div>
              <div className="font-mono text-[9.5px] text-[#60A5FA] uppercase tracking-[0.06em] mt-1">
                Executive BI Suite
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation"
            className="lg:hidden p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation */}
        <div className="flex-1 px-3 py-4 overflow-y-auto">
          <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.09em] text-[#64748B] px-2.5 mb-2">
            Workspace
          </div>
          <nav className="space-y-1">
            {NAV_ITEMS.map(({ key, label }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleNavigate(key)}
                  className={`w-full text-left px-3 py-2 rounded-[8px] text-[13.5px] transition-colors cursor-pointer border ${
                    active
                      ? 'bg-[#1E5BF0]/20 border-[#60A5FA]/35 text-white font-semibold shadow-[inset_3px_0_0_#3B82F6]'
                      : 'border-transparent text-[#CBD5E1] font-medium hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="mt-5 pt-4 border-t border-slate-400/15 space-y-2.5">
            <div className="p-3 rounded-[10px] bg-white/[0.035] border border-slate-400/15 text-[11.5px] text-[#94A3B8] leading-relaxed">
              <strong className="text-[#E2E8F0] font-semibold">Data Lakehouse</strong>
              <div className="h-1 rounded-full bg-slate-400/20 my-2 overflow-hidden">
                <span
                  className="block h-full rounded-full bg-[#2DD4BF]"
                  style={{ width: `${Math.max(loadedCount > 0 ? 4 : 0, loadedPct)}%` }}
                />
              </div>
              {loadedCount} of {registeredCount} data tables loaded
              <br />
              Review summary built-in · {orders.length} live orders
            </div>

            <div className="p-3 rounded-[10px] bg-white/[0.035] border border-slate-400/15 text-[11.5px] text-[#94A3B8] leading-relaxed">
              <strong className="text-[#E2E8F0] font-semibold">Architecture</strong>
              <br />
              BI · Six-Agent AI · Hadoop / Spark / Kafka
            </div>
          </div>
        </div>

        {/* Auth & Caveat */}
        <div className="p-4 border-t border-slate-400/15 space-y-3">
          {user ? (
            <div className="flex items-center justify-between gap-2 text-xs text-[#CBD5E1]">
              <span className="truncate font-medium">{user.displayName || user.email}</span>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                aria-label="Sign out"
                className="text-[#94A3B8] hover:text-white cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void handleSignIn()}
              className="w-full py-2 px-3 bg-[#1E5BF0] hover:bg-[#2563EB] text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors"
            >
              Connect Live Database
            </button>
          )}
          <p className="text-[10.5px] text-[#64748B] leading-snug">
            Sentiment labels are rating-supervised model predictions, not ground truth.
          </p>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Global Control Bar: Combined | Historical | Live + Live Ingestion drawer trigger */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 text-slate-600 hover:text-[#0A1329] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <ScopeToggle scope={scope} onChange={setScope} />
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {streamConnected && (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[#0D9488] whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-[#0D9488]" aria-hidden="true" />
                Firestore Live
              </span>
            )}
            <button
              type="button"
              onClick={() => setIngestionOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0A1329] hover:bg-[#1E5BF0] rounded-lg cursor-pointer whitespace-nowrap transition-colors"
            >
              <Database className="w-3.5 h-3.5" />
              Live Ingestion
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1460px] w-full mx-auto">
          {authError && (
            <div className="mb-4 px-4 py-2.5 bg-[#FEF2F2] border border-red-200 rounded-lg text-xs text-[#B91C1C]">
              {authError}
            </div>
          )}

          {activeTab === 'overview' && (
            <ExecutiveOverview
              scope={scope}
              orders={orders}
              reviews={reviews}
              uploaded={uploaded}
              onNavigate={handleNavigate}
            />
          )}

          {activeTab === 'sales' && (
            <SalesOperations scope={scope} orders={orders} uploaded={uploaded} />
          )}

          {activeTab === 'customers' && (
            <CustomerIntelligence scope={scope} orders={orders} uploaded={uploaded} />
          )}

          {activeTab === 'reviews' && (
            <ReviewIntelligence scope={scope} reviews={reviews} uploaded={uploaded} />
          )}

          {activeTab === 'assistant' && (
            <AiAssistant
              scope={scope}
              userId={uid}
              orders={orders}
              reviews={reviews}
              uploaded={uploaded}
              lastResult={lastResult}
              onResult={setLastResult}
            />
          )}

          {activeTab === 'agents' && (
            <AgentControlRoom
              logs={agentLogs}
              lastResult={lastResult}
              onNavigate={handleNavigate}
            />
          )}

          {activeTab === 'system' && (
            <PowerBiAndSystem
              userId={uid}
              isAdmin={isAdminUser}
              cloudHasSnapshots={cloudHasSnapshots}
              orders={orders}
              reviews={reviews}
              uploaded={uploaded}
              onUploadedChange={handleUploadedChange}
              onSignIn={handleSignIn}
            />
          )}

          <footer className="mt-8 pt-4 border-t border-slate-200 flex flex-wrap justify-between gap-2 font-mono text-[11px] text-[#64748B]">
            <span>CommerceIQ · Signature Executive Edition</span>
            <span>Big Data &amp; Six-Agent BI · Historical + Live Firestore</span>
          </footer>
        </main>
      </div>

      {/* Live Data Ingestion Slide-Over Drawer (keeps sidebar strictly 7 pages) */}
      {ingestionOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setIngestionOpen(false)}
          />
          <div className="relative z-10 w-full max-w-3xl bg-[#F4F6FA] h-full overflow-y-auto shadow-2xl border-l border-slate-200">
            <div className="sticky top-0 z-10 h-14 px-5 bg-white border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[#0A1329]">
                Live Database Ingestion (Cloud Firestore)
              </h2>
              <button
                type="button"
                onClick={() => setIngestionOpen(false)}
                aria-label="Close drawer"
                className="p-1.5 text-slate-500 hover:text-[#0A1329] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5">
              <LiveIngestion
                userId={uid}
                userEmail={user?.email ?? null}
                orders={orders}
                reviews={reviews}
                flashedOrderIds={flashedOrderIds}
                onSignIn={handleSignIn}
                onQuickSeed={handleQuickSeed}
                seeding={seeding}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DashboardShell />
    </ErrorBoundary>
  );
}
