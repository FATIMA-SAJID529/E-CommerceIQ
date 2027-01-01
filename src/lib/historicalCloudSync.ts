import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import type { UploadedAnalyticsBundle } from './historicalUpload.ts';

export const SNAPSHOT_KEYS = [
  'kpis',
  'statusAnalysis',
  'monthlyRevenue',
  'categorySales',
  'regionalSales',
  'segments',
  'retentionRows',
  'kmeansTuning',
  'rfmSample',
  'reviewModelMetricsRaw',
  'reviewModelMetrics',
] as const;

type SnapshotKey = (typeof SNAPSHOT_KEYS)[number];
const MAX_PAYLOAD_BYTES = 740000;
const utf8Encoder = new TextEncoder();

export function parseHistoricalSnapshotsDocs(
  docs: Array<{ id: string; data: Record<string, unknown> }>,
): UploadedAnalyticsBundle | null {
  if (docs.length === 0) return null;
  const bundle: UploadedAnalyticsBundle = { uploadedFiles: [] };
  let foundAny = false;

  for (const { id, data } of docs) {
    const raw = data.payloadJson;
    if (typeof raw !== 'string' || !raw) continue;
    try {
      const parsed = JSON.parse(raw);
      if (id === 'meta' && parsed && Array.isArray(parsed.uploadedFiles)) {
        bundle.uploadedFiles = parsed.uploadedFiles.map(String);
        foundAny = true;
      } else if ((SNAPSHOT_KEYS as readonly string[]).includes(id)) {
        (bundle as unknown as Record<string, unknown>)[id] = parsed;
        foundAny = true;
      }
    } catch {
      // skip malformed snapshot payload
    }
  }

  return foundAny ? bundle : null;
}

export async function saveBundleToFirestore(
  ownerId: string,
  bundle: UploadedAnalyticsBundle,
): Promise<{ savedKeys: string[]; skippedKeys: string[] }> {
  const savedKeys: string[] = [];
  const skippedKeys: string[] = [];
  const entries: Array<{ id: string; json: string }> = [];

  for (const key of SNAPSHOT_KEYS) {
    const val = (bundle as unknown as Record<SnapshotKey, unknown>)[key];
    if (val === undefined || val === null) continue;
    if (Array.isArray(val) && val.length === 0) continue;
    const json = JSON.stringify(val);
    if (utf8Encoder.encode(json).length > MAX_PAYLOAD_BYTES) {
      skippedKeys.push(`${key} (exceeds 740KB doc limit)`);
      continue;
    }
    entries.push({ id: key, json });
  }

  if (bundle.uploadedFiles.length > 0) {
    entries.push({
      id: 'meta',
      json: JSON.stringify({ uploadedFiles: bundle.uploadedFiles }),
    });
  }

  if (entries.length === 0) {
    return { savedKeys, skippedKeys };
  }

  const batch = writeBatch(db);
  for (const entry of entries) {
    const ref = doc(db, 'historicalSnapshots', entry.id);
    let exists = false;
    try {
      const existing = await getDoc(ref);
      exists = existing.exists();
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `historicalSnapshots/${entry.id}`);
    }
    if (exists) {
      batch.update(ref, {
        payloadJson: entry.json,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(ref, {
        ownerId,
        payloadJson: entry.json,
        updatedAt: serverTimestamp(),
      });
    }
    savedKeys.push(entry.id);
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'historicalSnapshots');
  }

  return { savedKeys, skippedKeys };
}

export async function clearFirestoreSnapshots(): Promise<void> {
  try {
    const snap = await getDocs(query(collection(db, 'historicalSnapshots'), limit(20)));
    if (snap.empty) return;
    const batch = writeBatch(db);
    for (const d of snap.docs) {
      batch.delete(d.ref);
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'historicalSnapshots');
  }
}
