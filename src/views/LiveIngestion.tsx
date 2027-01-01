import React, { useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { Trash2, Plus, Zap, Pencil, Check, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType, firebaseMeta } from '../lib/firebase.ts';
import {
  BRAZIL_STATES,
  OLIST_CATEGORIES,
  ORDER_STATUSES,
  VALIDATION_LIMITS,
} from '../data/commerceiqData.ts';
import type { LiveOrderDoc, LiveReviewDoc } from '../lib/powerBiExport.ts';
import { predictReviewSentiment } from '../lib/sqlSecurity.ts';

interface LiveIngestionProps {
  userId: string | null;
  userEmail: string | null;
  orders: LiveOrderDoc[];
  reviews: LiveReviewDoc[];
  flashedOrderIds: Set<string>;
  onSignIn: () => void;
  onQuickSeed: () => void;
  seeding: boolean;
}

const SIM_NAMES = [
  'Camila Ferreira',
  'Thiago Mendes',
  'Juliana Ribeiro',
  'André Carvalho',
  'Larissa Gomes',
  'Pedro Martins',
];

export function LiveIngestion({
  userId,
  userEmail,
  orders,
  reviews,
  flashedOrderIds,
  onSignIn,
  onQuickSeed,
  seeding,
}: LiveIngestionProps) {
  const isAdmin = userEmail === 'fatimasajid11.ai@gmail.com';
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // New Order Form State
  const [orderCode, setOrderCode] = useState(`ORD-${Math.floor(1000 + Math.random() * 9000)}`);
  const [customerName, setCustomerName] = useState('');
  const [customerState, setCustomerState] = useState<string>('SP');
  const [category, setCategory] = useState<string>('health_beauty');
  const [status, setStatus] = useState<string>('processing');
  const [itemValue, setItemValue] = useState('349.90');
  const [freightValue, setFreightValue] = useState('28.50');
  const [orderMonth, setOrderMonth] = useState('2026-12');

  // New Review Form State
  const [reviewOrderCode, setReviewOrderCode] = useState('ORD-LIVE-101');
  const [reviewScore, setReviewScore] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [reviewMonth, setReviewMonth] = useState('2026-12');

  // Inline Edit State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<string>('delivered');
  const [editItemValue, setEditItemValue] = useState<string>('');
  const [editState, setEditState] = useState<string>('SP');

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 4500);
  };

  const handleAddOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;

    const cleanCode = orderCode.trim().replace(/[^a-zA-Z0-9_\-]/g, '-');
    const cleanName = customerName.trim();
    const parsedItem = Number(itemValue);
    const parsedFreight = Number(freightValue);

    if (cleanCode.length < VALIDATION_LIMITS.orderCodeMin || cleanCode.length > VALIDATION_LIMITS.orderCodeMax) {
      notify('err', 'Order code must be 3–40 alphanumeric/dash characters.');
      return;
    }
    if (cleanName.length < VALIDATION_LIMITS.customerNameMin || cleanName.length > VALIDATION_LIMITS.customerNameMax) {
      notify('err', 'Please enter a customer name (max 80 chars).');
      return;
    }
    if (!Number.isFinite(parsedItem) || parsedItem < 0 || parsedItem > VALIDATION_LIMITS.itemValueMax) {
      notify('err', 'Item value must be between 0 and 500,000.');
      return;
    }
    if (!Number.isFinite(parsedFreight) || parsedFreight < 0 || parsedFreight > VALIDATION_LIMITS.freightValueMax) {
      notify('err', 'Freight value must be between 0 and 50,000.');
      return;
    }
    if (!VALIDATION_LIMITS.monthPattern.test(orderMonth)) {
      notify('err', 'Month must follow YYYY-MM format.');
      return;
    }

    setSubmitting(true);
    try {
      await addDoc(collection(db, 'orders'), {
        ownerId: userId,
        orderCode: cleanCode,
        customerName: cleanName,
        customerState,
        category,
        status,
        itemValue: Number(parsedItem.toFixed(2)),
        freightValue: Number(parsedFreight.toFixed(2)),
        orderMonth,
        source: 'live',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCustomerName('');
      setOrderCode(`ORD-${Math.floor(1000 + Math.random() * 9000)}`);
      notify('ok', `Order ${cleanCode} ingested live — all dashboard visuals updated.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save live order.');
      handleFirestoreError(err, OperationType.CREATE, 'orders');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSimulateKafkaEvent = async () => {
    if (!userId) return;
    setSubmitting(true);
    const code = `KFK-${Date.now().toString().slice(-6)}`;
    const randomState = BRAZIL_STATES[Math.floor(Math.random() * BRAZIL_STATES.length)];
    const randomCat = OLIST_CATEGORIES[Math.floor(Math.random() * OLIST_CATEGORIES.length)];
    const randomName = SIM_NAMES[Math.floor(Math.random() * SIM_NAMES.length)];
    const randomStatus = ORDER_STATUSES[Math.floor(Math.random() * 4)]; // skip canceled
    const randomValue = Number((120 + Math.random() * 1100).toFixed(2));
    const randomFreight = Number((18 + Math.random() * 65).toFixed(2));

    try {
      await addDoc(collection(db, 'orders'), {
        ownerId: userId,
        orderCode: code,
        customerName: randomName,
        customerState: randomState,
        category: randomCat,
        status: randomStatus,
        itemValue: randomValue,
        freightValue: randomFreight,
        orderMonth: '2026-12',
        source: 'kafka_sim',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      notify('ok', `Stream event ${code} (${randomState}, BRL ${randomValue}) committed.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to emit stream order.');
      handleFirestoreError(err, OperationType.CREATE, 'orders');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    const cleanCode = reviewOrderCode.trim().replace(/[^a-zA-Z0-9_\-]/g, '-');
    const cleanText = reviewText.trim();
    if (cleanCode.length < 3 || cleanCode.length > 40) {
      notify('err', 'Review order code must be 3–40 characters.');
      return;
    }
    if (!cleanText || cleanText.length > VALIDATION_LIMITS.reviewTextMax) {
      notify('err', 'Review text must be 1–500 characters.');
      return;
    }
    if (!VALIDATION_LIMITS.monthPattern.test(reviewMonth)) {
      notify('err', 'Month must follow YYYY-MM format.');
      return;
    }
    const predictedSentiment = predictReviewSentiment(reviewScore, cleanText);

    setSubmitting(true);
    try {
      await addDoc(collection(db, 'reviews'), {
        ownerId: userId,
        orderCode: cleanCode,
        reviewScore,
        reviewText: cleanText,
        predictedSentiment,
        reviewMonth,
        source: 'live',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setReviewText('');
      notify('ok', `Review saved as ${predictedSentiment} — sentiment charts updated live.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save live review.');
      handleFirestoreError(err, OperationType.CREATE, 'reviews');
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (order: LiveOrderDoc) => {
    setEditingId(order.id);
    setEditStatus(order.status);
    setEditItemValue(String(order.itemValue));
    setEditState(order.customerState);
  };

  const saveEdit = async (order: LiveOrderDoc) => {
    const val = Number(editItemValue);
    if (!Number.isFinite(val) || val < 0 || val > VALIDATION_LIMITS.itemValueMax) {
      notify('err', 'Invalid item value.');
      return;
    }
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: editStatus,
        itemValue: Number(val.toFixed(2)),
        customerState: editState,
        updatedAt: serverTimestamp(),
      });
      setEditingId(null);
      notify('ok', `Updated ${order.orderCode} — charts recalculated in real time.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to update order.');
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const removeOrder = async (order: LiveOrderDoc) => {
    try {
      await deleteDoc(doc(db, 'orders', order.id));
      notify('ok', `Deleted ${order.orderCode} from live database.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `orders/${order.id}`);
    }
  };

  const removeReview = async (review: LiveReviewDoc) => {
    try {
      await deleteDoc(doc(db, 'reviews', review.id));
      notify('ok', `Deleted review for ${review.orderCode}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `reviews/${review.id}`);
    }
  };

  if (!userId) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
        <h2 className="text-base font-semibold text-slate-900">
          Connect your Google Account for Real-Time Database Sync
        </h2>
        <p className="mt-2 text-sm text-slate-600 max-w-lg mx-auto">
          Sign in to add, edit, or delete live orders and reviews in Cloud Firestore. Every database change updates all KPIs, charts, and review analytics immediately with zero refresh.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="mt-5 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 cursor-pointer"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Live Action Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="text-xs text-slate-600">
          <span className="font-semibold text-slate-900">Real-time Cloud Firestore:</span>{' '}
          <span className="font-mono">{firebaseMeta.projectId}</span>
          <span className="mx-1.5" aria-hidden="true">·</span>
          <span>Edit records below or directly in Firebase Console to see instant visual updates.</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onQuickSeed}
            disabled={seeding}
            className="px-3.5 py-2 text-xs font-medium text-slate-800 border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {seeding ? 'Loading...' : 'Load Sample Live Batch'}
          </button>
          <button
            type="button"
            onClick={handleSimulateKafkaEvent}
            disabled={submitting}
            className="px-3.5 py-2 text-xs font-medium text-white bg-amber-700 rounded-md hover:bg-amber-800 disabled:opacity-50 cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
          >
            <Zap className="w-3.5 h-3.5" />
            Simulate Stream Order
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 text-xs font-medium rounded-md border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Dual Ingestion Forms */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleAddOrder}
          className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Ingest New Order</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Writes to Firestore collection <code className="font-mono">/orders</code> and broadcasts immediately
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Order Code</label>
              <input
                type="text"
                required
                value={orderCode}
                onChange={(e) => setOrderCode(e.target.value)}
                className="w-full h-9 px-3 text-xs font-mono border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Customer Name</label>
              <input
                type="text"
                required
                placeholder="e.g. Ana Paula Souza"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full h-9 px-3 text-xs border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">State</label>
              <select
                value={customerState}
                onChange={(e) => setCustomerState(e.target.value)}
                className="w-full h-9 px-2.5 text-xs border border-slate-200 rounded-md bg-white"
              >
                {BRAZIL_STATES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full h-9 px-2.5 text-xs border border-slate-200 rounded-md bg-white"
              >
                {ORDER_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Item Value (BRL)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={itemValue}
                onChange={(e) => setItemValue(e.target.value)}
                className="w-full h-9 px-3 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Freight (BRL)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={freightValue}
                onChange={(e) => setFreightValue(e.target.value)}
                className="w-full h-9 px-3 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-9 px-2.5 text-xs border border-slate-200 rounded-md bg-white"
              >
                {OLIST_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reporting Month</label>
              <input
                type="text"
                required
                pattern="[0-9]{4}-[0-9]{2}"
                value={orderMonth}
                onChange={(e) => setOrderMonth(e.target.value)}
                className="w-full h-9 px-3 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Save Live Order
          </button>
        </form>

        <form
          onSubmit={handleAddReview}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Ingest Customer Review</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Writes to <code className="font-mono">/reviews</code> with instant sentiment classification
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Order Reference</label>
              <input
                type="text"
                required
                value={reviewOrderCode}
                onChange={(e) => setReviewOrderCode(e.target.value)}
                className="w-full h-9 px-3 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Star Score</label>
              <select
                value={reviewScore}
                onChange={(e) => setReviewScore(Number(e.target.value))}
                className="w-full h-9 px-2.5 text-xs border border-slate-200 rounded-md bg-white"
              >
                {[5, 4, 3, 2, 1].map((s) => (
                  <option key={s} value={s}>{s} Stars</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Review Text (PT or EN)</label>
            <textarea
              required
              rows={3}
              maxLength={500}
              placeholder="e.g. Entrega atrasada, não recebi meu pedido."
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              className="w-full p-3 text-xs border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-500/30"
            />
          </div>

          <div className="flex items-end justify-between gap-3">
            <div className="w-32">
              <label className="block text-xs font-medium text-slate-700 mb-1">Month</label>
              <input
                type="text"
                required
                pattern="[0-9]{4}-[0-9]{2}"
                value={reviewMonth}
                onChange={(e) => setReviewMonth(e.target.value)}
                className="w-full h-9 px-3 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              Save Live Review
            </button>
          </div>
        </form>
      </div>

      {/* Inline Editable Orders Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">
            Live Orders Database Editor ({orders.length})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Modify any order&apos;s status, state, or value directly — Executive Overview and Sales charts reflect edits immediately
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-medium text-slate-500">
                <th className="py-2.5 px-5">Order Code</th>
                <th className="py-2.5 px-3">Customer</th>
                <th className="py-2.5 px-3">State</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Item (BRL)</th>
                <th className="py-2.5 px-3">Source</th>
                <th className="py-2.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-slate-500">
                    No live orders yet. Use the form above or click Load Sample Live Batch.
                  </td>
                </tr>
              ) : (
                orders.map((order) => {
                  const locked = order.status === 'canceled' && !isAdmin;
                  const isEditing = editingId === order.id;
                  return (
                    <tr
                      key={order.id}
                      className={flashedOrderIds.has(order.id) ? 'row-flash' : 'hover:bg-slate-50'}
                    >
                      <td className="py-2.5 px-5 font-mono text-xs font-medium text-slate-900">
                        {order.orderCode}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-700">{order.customerName}</td>
                      <td className="py-2.5 px-3 text-xs">
                        {isEditing ? (
                          <select
                            value={editState}
                            onChange={(e) => setEditState(e.target.value)}
                            className="h-7 px-2 text-xs border border-slate-300 rounded bg-white"
                          >
                            {BRAZIL_STATES.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        ) : (
                          order.customerState
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-xs capitalize">
                        {isEditing ? (
                          <select
                            value={editStatus}
                            onChange={(e) => setEditStatus(e.target.value)}
                            className="h-7 px-2 text-xs border border-slate-300 rounded bg-white"
                          >
                            {ORDER_STATUSES.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className={
                              order.status === 'delivered'
                                ? 'text-emerald-700 font-medium'
                                : order.status === 'canceled'
                                  ? 'text-rose-700 font-medium'
                                  : 'text-amber-700 font-medium'
                            }
                          >
                            {order.status}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={editItemValue}
                            onChange={(e) => setEditItemValue(e.target.value)}
                            className="h-7 w-24 px-2 text-right text-xs border border-slate-300 rounded"
                          />
                        ) : (
                          order.itemValue.toFixed(2)
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-500">{order.source}</td>
                      <td className="py-2.5 px-5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                onClick={() => saveEdit(order)}
                                aria-label="Save order changes"
                                className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                aria-label="Cancel edit"
                                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={locked}
                              title={locked ? 'Canceled orders are locked' : 'Edit order'}
                              onClick={() => startEdit(order)}
                              aria-label="Edit order"
                              className="p-1.5 text-slate-600 hover:bg-slate-100 rounded disabled:opacity-30 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => removeOrder(order)}
                            aria-label="Delete order"
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Reviews Editor */}
      {reviews.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              Live Reviews Database ({reviews.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-5">Order Code</th>
                  <th className="py-2.5 px-3">Score</th>
                  <th className="py-2.5 px-3">Sentiment</th>
                  <th className="py-2.5 px-3">Review</th>
                  <th className="py-2.5 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reviews.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-5 font-mono text-xs">{r.orderCode}</td>
                    <td className="py-2.5 px-3 font-mono text-xs tabular-nums">{r.reviewScore}</td>
                    <td className="py-2.5 px-3 text-xs capitalize">{r.predictedSentiment}</td>
                    <td className="py-2.5 px-3 text-xs text-slate-600 max-w-md truncate">{r.reviewText}</td>
                    <td className="py-2.5 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => removeReview(r)}
                        aria-label="Delete review"
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
