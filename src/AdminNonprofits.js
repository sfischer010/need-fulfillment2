import React, { useCallback, useEffect, useState } from 'react';

// Admin area: verify nonprofits before they appear on the Needs Map.
// The server checks admin rights on every request; hiding the nav link is not the only protection.

// Requests go through the fetch fix in index.js, but the "View document" link is a plain link,
// so on the live site it must use the site's own address instead of localhost
const ON_LOCALHOST = ['localhost', '127.0.0.1'].includes(window.location.hostname);
const API = `${ON_LOCALHOST ? 'http://localhost:5002' : ''}/api/admin/nonprofits`;

const TABS = [
  { key: 'pending', label: 'Pending' },
  { key: 'needs_review', label: 'Needs review' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
];

const formatDate = (value) => (value ? new Date(value).toLocaleString() : '—');

const YesNo = ({ value, yes = 'Yes', no = 'No' }) => (
  <span className={value ? 'text-green-700 font-semibold' : 'text-red-700 font-semibold'}>{value ? yes : no}</span>
);

function AdminNonprofits() {
  const [tab, setTab] = useState('pending');
  const [nonprofits, setNonprofits] = useState([]);
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState({ text: '', type: '' });
  const [notes, setNotes] = useState({}); // reason text per nonprofit
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API}?status=${tab}`);
      if (!response.ok) throw new Error(await response.text());
      const data = await response.json();
      setNonprofits(data.nonprofits);
      setCounts(data.counts || {});
    } catch (error) {
      console.error('Error loading nonprofits:', error);
      setMessage({ text: 'Could not load nonprofits. Please refresh.', type: 'failure' });
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (nonprofit, action) => {
    const note = (notes[nonprofit.id] || '').trim();
    if ((action === 'reject' || action === 'revoke') && !note) {
      setMessage({ text: 'Please write a reason first. It is emailed to the organization.', type: 'failure' });
      return;
    }
    const verbs = { approve: 'Approve', reject: 'Reject', revoke: 'Revoke verification for' };
    if (!window.confirm(`${verbs[action]} "${nonprofit.name}"? The submitter will be emailed.`)) return;

    setBusyId(nonprofit.id);
    try {
      const response = await fetch(`${API}/${nonprofit.id}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note }),
      });
      const text = await response.text();
      if (!response.ok) throw new Error(text);
      const done = { approve: 'approved', reject: 'rejected', revoke: 'revoked' };
      setMessage({ text: `"${nonprofit.name}" ${done[action]}. The submitter has been emailed.`, type: 'success' });
      setNotes((n) => ({ ...n, [nonprofit.id]: '' }));
      await load();
    } catch (error) {
      setMessage({ text: error.message || 'Something went wrong. Please try again.', type: 'failure' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="p-6 space-y-6 text-cyan-950 max-w-5xl">
      <h2 className="text-2xl font-bold">Admin: Nonprofit Verification</h2>
      <p className="text-sm text-gray-700">
        Check each organization against its official IRS record. The latest IRS Form 990 lists the organization's
        website (near the top, "Website"), which is how you confirm the website the submitter gave is really theirs.
      </p>

      {message.text && (
        <div className={message.type === 'success' ? 'bg-green-100 text-green-700 p-2 rounded' : 'bg-red-100 text-red-700 p-2 rounded'}>
          {message.text}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => { setTab(t.key); setMessage({ text: '', type: '' }); }}
            className={`px-4 py-2 rounded font-semibold ${tab === t.key ? 'bg-[#1f9ce9] text-white' : 'bg-gray-100 hover:bg-gray-200'}`}
          >
            {t.label} ({counts[t.key] || 0})
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-gray-500">Loading…</p>
      ) : nonprofits.length === 0 ? (
        <div className="border border-dashed rounded p-6 text-center text-gray-600">Nothing here.</div>
      ) : (
        <ul className="space-y-4">
          {nonprofits.map((n) => (
            <li key={n.id} className="border rounded p-4 shadow-sm space-y-3 text-left">
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <div className="text-lg font-bold">{n.name}</div>
                  <div className="text-sm">EIN {n.ein}</div>
                  <div className="text-sm">{n.address}, {n.city}, {n.state} {n.zip}</div>
                </div>
                <div className="text-sm text-right">
                  <div>Submitted {formatDate(n.submittedat)}</div>
                  {n.reviewedat && <div>Reviewed {formatDate(n.reviewedat)}</div>}
                  {n.lastirscheck && <div>Last IRS check {formatDate(n.lastirscheck)}</div>}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-x-6 gap-y-1 text-sm">
                <div><strong>Submitted by:</strong> {n.submittedby || '—'} ({n.email || 'no email'})</div>
                <div>
                  <strong>Website they gave:</strong>{' '}
                  {n.website ? (
                    <a href={/^https?:\/\//i.test(n.website) ? n.website : `https://${n.website}`} target="_blank" rel="noopener noreferrer" className="text-blue-600 underline">
                      {n.website}
                    </a>
                  ) : '—'}
                </div>
                <div><strong>EIN found in IRS records:</strong> <YesNo value={n.einfoundinirs} /></div>
                <div>
                  <strong>Email on website domain:</strong> <YesNo value={n.emaildomainmatch} />
                  {n.emaildomainmatch && <span className="text-gray-600"> (hint only: confirm the website on the Form 990)</span>}
                </div>
                <div><strong>Confirmed authorized representative:</strong> <YesNo value={n.attested} /></div>
                <div>
                  <strong>IRS letter:</strong>{' '}
                  {n.hasdocument ? (
                    <a href={`${API}/${n.id}/document`} target="_blank" rel="noopener noreferrer" className="text-blue-600 underline">
                      View {n.documentname || 'document'}
                    </a>
                  ) : (
                    <span className="text-gray-600">none uploaded</span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-4 text-sm">
                {n.irsrecordurl && (
                  <a href={n.irsrecordurl} target="_blank" rel="noopener noreferrer" className="text-blue-600 underline">
                    Official IRS record (ProPublica)
                  </a>
                )}
                {n.latestfilingpdf ? (
                  <a href={n.latestfilingpdf} target="_blank" rel="noopener noreferrer" className="text-blue-600 underline">
                    Latest IRS Form 990 (PDF, shows website)
                  </a>
                ) : (
                  n.irsrecordurl && <span className="text-gray-600">No Form 990 PDF available</span>
                )}
              </div>

              {n.description && <p className="text-sm"><strong>Description:</strong> {n.description}</p>}
              {n.reviewnote && <p className="text-sm"><strong>Note:</strong> {n.reviewnote}</p>}

              <div className="space-y-2">
                {tab !== 'approved' && tab !== 'rejected' && (
                  <textarea
                    value={notes[n.id] || ''}
                    onChange={(e) => setNotes((s) => ({ ...s, [n.id]: e.target.value }))}
                    placeholder="Reason (required to reject; emailed to the submitter)"
                    rows={2}
                    className="w-full border rounded p-2 text-sm"
                  />
                )}
                {tab === 'approved' && (
                  <textarea
                    value={notes[n.id] || ''}
                    onChange={(e) => setNotes((s) => ({ ...s, [n.id]: e.target.value }))}
                    placeholder="Reason for revoking (required; emailed to the submitter)"
                    rows={2}
                    className="w-full border rounded p-2 text-sm"
                  />
                )}
                <div className="flex flex-wrap gap-2">
                  {['pending', 'needs_review', 'rejected'].includes(tab) && (
                    <button
                      disabled={busyId === n.id}
                      onClick={() => act(n, 'approve')}
                      className="px-4 py-2 rounded bg-green-600 text-white hover:bg-green-700 disabled:opacity-50"
                    >
                      Approve
                    </button>
                  )}
                  {['pending', 'needs_review'].includes(tab) && (
                    <button
                      disabled={busyId === n.id}
                      onClick={() => act(n, 'reject')}
                      className="px-4 py-2 rounded bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      Reject
                    </button>
                  )}
                  {tab === 'approved' && (
                    <button
                      disabled={busyId === n.id}
                      onClick={() => act(n, 'revoke')}
                      className="px-4 py-2 rounded bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      Revoke verification
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default AdminNonprofits;
