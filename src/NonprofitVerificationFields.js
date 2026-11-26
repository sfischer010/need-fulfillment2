import { useEffect, useState } from 'react';

// Shared by Register and My Profile: the parts of nonprofit verification that both forms need.
// The server repeats every check; this component only helps the user get it right the first time.

const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'ymail.com', 'hotmail.com', 'outlook.com', 'live.com',
  'msn.com', 'aol.com', 'icloud.com', 'me.com', 'mac.com', 'protonmail.com', 'proton.me', 'gmx.com',
  'mail.com', 'zoho.com', 'yandex.com', 'comcast.net', 'att.net', 'verizon.net', 'charter.net',
]);

export const einDigits = (value) => {
  const digits = String(value || '').replace(/\D/g, '');
  return digits.length === 9 ? digits : null;
};

const websiteDomain = (website) => {
  const text = String(website || '').trim();
  if (!text) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    return host.includes('.') ? host : null;
  } catch {
    return null;
  }
};

const emailMatchesWebsite = (email, domain) => {
  const emailDomain = String(email || '').toLowerCase().split('@')[1];
  if (!emailDomain || !domain || FREE_EMAIL_DOMAINS.has(emailDomain)) return false;
  return emailDomain === domain || emailDomain.endsWith(`.${domain}`);
};

function NonprofitVerificationFields({
  mode, // 'search' or 'manual'
  ein,
  selectedEin, // EIN of the organization picked from the search (search mode)
  website,
  setWebsite,
  attested,
  setAttested,
  setIrsLetter,
  existingDocumentName,
  userEmail,
}) {
  const [irsRecord, setIrsRecord] = useState(null); // { found, name, address, ... }
  const [lookupState, setLookupState] = useState('idle'); // idle | loading | done | error

  // Look the typed EIN up in the IRS records (shows the official name and address)
  useEffect(() => {
    const digits = einDigits(ein);
    if (!digits) {
      setIrsRecord(null);
      setLookupState('idle');
      return undefined;
    }
    let cancelled = false;
    setLookupState('loading');
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`http://localhost:5002/api/nonprofit-lookup?ein=${digits}`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (!cancelled) {
          setIrsRecord(data);
          setLookupState('done');
        }
      } catch (error) {
        console.error('IRS lookup failed:', error);
        if (!cancelled) setLookupState('error');
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ein]);

  const typedEin = einDigits(ein);
  const pickedEin = einDigits(selectedEin);
  const einMismatch = mode === 'search' && typedEin && pickedEin && typedEin !== pickedEin;
  const domain = websiteDomain(website);
  const domainMatch = emailMatchesWebsite(userEmail, domain);
  const einNotInIrs = lookupState === 'done' && irsRecord && !irsRecord.found;
  const letterNeeded = !domainMatch || einNotInIrs;

  return (
    <div className="space-y-4">
      {/* What the IRS has on record for the typed EIN */}
      {lookupState === 'loading' && <p className="text-sm text-gray-600">Checking IRS records…</p>}
      {lookupState === 'error' && (
        <p className="text-sm text-red-700">Couldn't reach the IRS records right now. You can still save; it will be checked again.</p>
      )}
      {einMismatch && (
        <p className="bg-red-100 text-red-700 p-2 rounded text-sm font-semibold">
          This EIN does not match the organization you selected. Please check it.
        </p>
      )}
      {lookupState === 'done' && irsRecord && irsRecord.found && !einMismatch && (
        <div className="bg-blue-50 border border-blue-200 rounded p-3 text-sm">
          <div className="font-semibold">IRS record for EIN {irsRecord.ein}</div>
          <div>{irsRecord.name}</div>
          <div>
            {irsRecord.address}, {irsRecord.city}, {irsRecord.state} {irsRecord.zip}
          </div>
          {mode === 'search' && (
            <div className="text-gray-600 mt-1">This is the address that will appear on the Needs Map.</div>
          )}
        </div>
      )}
      {einNotInIrs && (
        <p className="bg-yellow-50 border border-yellow-200 rounded p-2 text-sm">
          This EIN isn't in the IRS records yet (common for very new nonprofits).
          {mode === 'search' ? ' Use "Enter manually" instead.' : ' Please upload your IRS determination letter below.'}
        </p>
      )}

      <div className="form-group">
        <label className="block mb-1">Organization Website:</label>
        <input
          type="text"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          placeholder="www.example.org"
          required
          className="w-full border rounded px-3 py-2"
        />
      </div>

      {/* Proof that the user is connected to the organization */}
      <div className="border rounded p-3 bg-white space-y-2 text-sm">
        {domainMatch && !einNotInIrs ? (
          <p className="text-green-700">
            Your email ({userEmail}) is on {domain}, so an IRS letter is optional. Our team will still review your request.
          </p>
        ) : (
          <p>
            <strong>IRS determination letter required.</strong>{' '}
            {einNotInIrs
              ? 'Because this EIN is not in the IRS records yet, please upload the letter.'
              : domain
                ? `Your email address isn't on ${domain}, so please upload the IRS letter that confirms your organization's tax-exempt status.`
                : "Upload the IRS letter that confirms your organization's tax-exempt status (not needed if your email is on your organization's website domain)."}
          </p>
        )}
        <input
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          onChange={(e) => setIrsLetter(e.target.files && e.target.files[0] ? e.target.files[0] : null)}
          required={letterNeeded && !existingDocumentName}
        />
        <p className="text-gray-600">PDF, JPG or PNG, up to 10 MB. Only Need Fulfillment staff can see it.</p>
        {existingDocumentName && (
          <p className="text-gray-700">Already uploaded: {existingDocumentName}. Choose a new file only to replace it.</p>
        )}
      </div>

      <div className="flex items-start gap-2">
        <input
          type="checkbox"
          id="attestedRepresentative"
          checked={attested}
          onChange={(e) => setAttested(e.target.checked)}
          required
          className="mt-1"
        />
        <label htmlFor="attestedRepresentative">
          I confirm I am a legal or authorized representative of this organization.
        </label>
      </div>

      <p className="text-sm text-gray-600">
        Every organization is reviewed by our team before it appears on the Needs Map. We'll email you when it's verified.
      </p>
    </div>
  );
}

export default NonprofitVerificationFields;
