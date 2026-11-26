import React, { useContext, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { AuthContext } from './AuthContext';

interface MyNeed {
  id: number;
  n_id: number;
  need: string;
  details: string;
  posteddate: string;
  fulfilled: boolean;
  fulfillmentdate: string | null;
  fulfillmentnotes: string | null;
}

type Filter = 'open' | 'fulfilled' | 'all';

const API = 'http://localhost:5002/api/my-needs';

const formatDate = (value: string | null) =>
  value ? new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '';

const MyNeeds: React.FC = () => {
  const { isLoggedIn } = useContext(AuthContext);

  const [needs, setNeeds] = useState<MyNeed[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('open');
  const [statusMessage, setStatusMessage] = useState('');
  const [statusType, setStatusType] = useState<'success' | 'failure' | ''>('');

  // Which card is being edited / marked fulfilled, and the draft text for it
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editText, setEditText] = useState('');
  const [fulfillingId, setFulfillingId] = useState<number | null>(null);
  const [fulfillNotes, setFulfillNotes] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const showStatus = (message: string, type: 'success' | 'failure') => {
    setStatusMessage(message);
    setStatusType(type);
  };

  const loadNeeds = async () => {
    try {
      const response = await fetch(API);
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      const data: MyNeed[] = await response.json();
      setNeeds(data);
    } catch (error) {
      console.error('Error fetching my needs:', error);
      showStatus('Could not load your needs. Please try again.', 'failure');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isLoggedIn) loadNeeds();
  }, [isLoggedIn]);

  if (!isLoggedIn) {
    return <Navigate to="/login" />;
  }

  const request = async (id: number, url: string, method: string, body: object | undefined, successMessage: string) => {
    setBusyId(id);
    try {
      const response = await fetch(url, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!response.ok) throw new Error(await response.text());
      showStatus(successMessage, 'success');
      await loadNeeds();
      return true;
    } catch (error) {
      console.error(`${method} ${url} failed:`, error);
      showStatus('Something went wrong. Please try again.', 'failure');
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const saveEdit = async (id: number) => {
    if (!editText.trim()) {
      showStatus('Description cannot be empty.', 'failure');
      return;
    }
    if (await request(id, `${API}/${id}`, 'PUT', { description: editText }, 'Need updated.')) {
      setEditingId(null);
    }
  };

  const markFulfilled = async (id: number) => {
    if (await request(id, `${API}/${id}/fulfilled`, 'PUT', { fulfilled: true, notes: fulfillNotes },
      'Need marked as fulfilled. It has been removed from the Needs Map.')) {
      setFulfillingId(null);
      setFulfillNotes('');
    }
  };

  const reopen = (id: number) =>
    request(id, `${API}/${id}/fulfilled`, 'PUT', { fulfilled: false }, 'Need reopened. It is back on the Needs Map.');

  const remove = (need: MyNeed) => {
    if (!window.confirm(`Delete your "${need.need}" need? This cannot be undone.`)) return;
    request(need.id, `${API}/${need.id}`, 'DELETE', undefined, 'Need deleted.');
  };

  const openCount = needs.filter((n) => !n.fulfilled).length;
  const fulfilledCount = needs.length - openCount;
  const visibleNeeds = needs.filter((n) =>
    filter === 'all' ? true : filter === 'open' ? !n.fulfilled : n.fulfilled
  );

  const tabClass = (tab: Filter) =>
    `px-4 py-2 rounded font-semibold transition ${
      filter === tab ? 'bg-blue-600 text-white' : 'bg-gray-100 text-cyan-950 hover:bg-gray-200'
    }`;

  return (
    <div id="my-needs" className="form-container p-6 space-y-6 text-cyan-950">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl font-bold">My Needs</h2>
        <Link to="/post-need" className="px-4 py-2 rounded bg-[#1f9ce9] text-white font-semibold hover:bg-[#19528a]">
          + Post a Need
        </Link>
      </div>

      <div
        id="status"
        className={`${statusMessage ? '' : 'hidden'} ${
          statusType === 'success' ? 'bg-green-100 text-green-700 p-2 rounded' : 'bg-red-100 text-red-700 p-2 rounded'
        }`}
      >
        {statusMessage}
      </div>

      <div className="flex flex-wrap gap-2">
        <button className={tabClass('open')} onClick={() => setFilter('open')}>Open ({openCount})</button>
        <button className={tabClass('fulfilled')} onClick={() => setFilter('fulfilled')}>Fulfilled ({fulfilledCount})</button>
        <button className={tabClass('all')} onClick={() => setFilter('all')}>All ({needs.length})</button>
      </div>

      {loading ? (
        <p className="text-gray-500">Loading your needs...</p>
      ) : visibleNeeds.length === 0 ? (
        <div className="border border-dashed border-gray-300 rounded p-6 text-center text-gray-600">
          {needs.length === 0 ? (
            <>
              You haven't posted any needs yet.{' '}
              <Link to="/post-need" className="text-blue-600 hover:underline">Post your first need</Link>.
            </>
          ) : filter === 'open' ? (
            'You have no open needs.'
          ) : (
            'You have no fulfilled needs yet.'
          )}
        </div>
      ) : (
        <ul className="space-y-4">
          {visibleNeeds.map((need) => {
            const busy = busyId === need.id;
            return (
              <li key={need.id} className="border border-gray-300 rounded p-4 text-left shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-lg">{need.need}</span>
                    <span
                      className={`text-xs px-2 py-0.5 rounded ${
                        need.fulfilled ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'
                      }`}
                    >
                      {need.fulfilled ? 'Fulfilled' : 'Open'}
                    </span>
                  </div>
                  <span className="text-sm text-gray-500">Posted {formatDate(need.posteddate)}</span>
                </div>

                {editingId === need.id ? (
                  <div className="mt-3 space-y-2">
                    <textarea
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      maxLength={500}
                      className="w-full p-2 border border-gray-300 rounded"
                      aria-label="Edit description"
                    />
                    <div className="flex gap-2">
                      <button
                        disabled={busy}
                        onClick={() => saveEdit(need.id)}
                        className="px-3 py-1 rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        Save
                      </button>
                      <button onClick={() => setEditingId(null)} className="px-3 py-1 rounded bg-gray-200 hover:bg-gray-300">
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 whitespace-pre-wrap">{need.details}</p>
                )}

                {need.fulfilled && (
                  <p className="mt-2 text-sm text-green-700">
                    Fulfilled {formatDate(need.fulfillmentdate)}
                    {need.fulfillmentnotes ? ` — ${need.fulfillmentnotes}` : ''}
                  </p>
                )}

                {fulfillingId === need.id && (
                  <div className="mt-3 space-y-2">
                    <label htmlFor={`notes-${need.id}`} className="block text-sm font-medium">
                      How was it fulfilled? (optional)
                    </label>
                    <textarea
                      id={`notes-${need.id}`}
                      value={fulfillNotes}
                      onChange={(e) => setFulfillNotes(e.target.value)}
                      maxLength={500}
                      className="w-full p-2 border border-gray-300 rounded"
                    />
                    <div className="flex gap-2">
                      <button
                        disabled={busy}
                        onClick={() => markFulfilled(need.id)}
                        className="px-3 py-1 rounded bg-green-600 text-white hover:bg-green-700 disabled:opacity-50"
                      >
                        Confirm Fulfilled
                      </button>
                      <button onClick={() => setFulfillingId(null)} className="px-3 py-1 rounded bg-gray-200 hover:bg-gray-300">
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {editingId !== need.id && fulfillingId !== need.id && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {need.fulfilled ? (
                      <button
                        disabled={busy}
                        onClick={() => reopen(need.id)}
                        className="px-3 py-1 rounded bg-blue-100 text-blue-700 hover:bg-blue-200 disabled:opacity-50"
                      >
                        Reopen
                      </button>
                    ) : (
                      <>
                        <button
                          disabled={busy}
                          onClick={() => {
                            setFulfillingId(need.id);
                            setFulfillNotes('');
                            setEditingId(null);
                          }}
                          className="px-3 py-1 rounded bg-green-600 text-white hover:bg-green-700 disabled:opacity-50"
                        >
                          Mark Fulfilled
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => {
                            setEditingId(need.id);
                            setEditText(need.details);
                            setFulfillingId(null);
                          }}
                          className="px-3 py-1 rounded bg-gray-200 hover:bg-gray-300 disabled:opacity-50"
                        >
                          Edit
                        </button>
                      </>
                    )}
                    <button
                      disabled={busy}
                      onClick={() => remove(need)}
                      className="px-3 py-1 rounded bg-red-100 text-red-700 hover:bg-red-200 disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default MyNeeds;
