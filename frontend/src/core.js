export const STATES = ['Pending', 'Sent', 'Received', 'Acknowledged'];
export const CONTACTS = {
  'family-demo': 'Demo family contact',
  'coordinator-demo': 'Demo coordinator'
};
export const SCENARIOS = {
  normal: { label: 'Normal motion', samples: [1, 1.2, 1.1, 1.4, 1.2, 1] },
  pothole: { label: 'Pothole-like motion', samples: [1, 1.8, 2.6, 1.4, 1, 1] },
  impact: { label: 'Simulated impact', samples: [1, 1.7, 4.8, 3.4, 1.2, 1] }
};
export function detectImpact(samples) {
  // Fictional traces only, not a validated crash detector.
  return samples.some((value, i) => i > 0 && value >= 3 && samples[i - 1] >= 3);
}
export function locationFor(quality, landmark = '', at = Date.now()) {
  if (quality === 'missing') return { quality, latitude: null, longitude: null,
    accuracy_m: null, updated_at: null, landmark };
  return { quality, latitude: 12.91, longitude: 80.12,
    accuracy_m: quality === 'fresh' ? 18 : 170,
    updated_at: new Date(at - (quality === 'stale' ? 15 * 60 * 1000 : 0)).toISOString(),
    landmark };
}
export function incidentPayload({ id, source, recipient, quality, landmark, peak }) {
  const at = new Date().toISOString();
  return { id, source, created_at: at, demo: true, recipient,
    peak_g: peak ?? null, location: locationFor(quality, landmark) };
}
export function mergeRecord(local, remote) {
  if (!remote || STATES.indexOf(remote.status) < STATES.indexOf(local.status)) return local;
  return { ...remote, events: [
    ...local.events.filter(e => e.status === 'Pending'),
    ...remote.events.filter(e => e.status !== 'Pending')
  ] };
}
export const payloadOf = ({id, source, created_at, demo, recipient, peak_g, location}) =>
  ({id, source, created_at, demo, recipient, peak_g, location});
