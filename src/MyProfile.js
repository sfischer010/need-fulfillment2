import React, { useState, useEffect } from 'react';
import NonprofitSearch from './NonprofitSearch';
import NonprofitVerificationFields from './NonprofitVerificationFields';

// How each verification status is shown to the user
const NONPROFIT_STATUS_DISPLAY = {
  pending: { label: 'Pending review', className: 'bg-yellow-100 text-yellow-800', text: "Our team is reviewing your organization. It will appear on the Needs Map once it's verified. We'll email you." },
  approved: { label: '✓ Verified', className: 'bg-green-100 text-green-800', text: 'Your organization is verified and appears on the Needs Map.' },
  rejected: { label: 'Not approved', className: 'bg-red-100 text-red-700', text: 'Update your details or upload your IRS determination letter, then save to submit again.' },
  needs_review: { label: 'Needs review', className: 'bg-orange-100 text-orange-800', text: "Our monthly check couldn't find your EIN in the current IRS records, so it's hidden from the Needs Map until our team reviews it." },
};

function MyProfile() {
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [zip, setZip] = useState('');
  const [needsNow, setNeedsNow] = useState(false);
  const [geoLocation, setGeoLocation] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [statusType, setStatusType] = useState(''); // 'success' or 'failure'
  const [isStatusVisible, setIsStatusVisible] = useState(false);
  const [isGeolocateClicked, setIsGeolocateClicked] = useState(false); // Track if geolocate is clicked
  const [isNonprofit, setIsNonprofit] = useState(false);
  // auto-search mode nonprofit details
  const [nonprofitName, setNonprofitName] = useState('');
  // toggle to allow manual entry for nonprofit information
  const [isManualNonprofit, setIsManualNonprofit] = useState(false);
  // manual nonprofit fields
  const [manualNonprofitName, setManualNonprofitName] = useState('');
  const [manualNonprofitAddress, setManualNonprofitAddress] = useState('');
  const [manualNonprofitCity, setManualNonprofitCity] = useState('');
  const [manualNonprofitState, setManualNonprofitState] = useState('');
  const [manualNonprofitZip, setManualNonprofitZip] = useState('');
  const [nonprofitEIN, setNonprofitEIN] = useState('');
  // True when the profile loaded with a saved nonprofit (used for the red "will be deleted" warning)
  const [hadSavedNonprofit, setHadSavedNonprofit] = useState(false);
  // Verification
  const [selectedNonprofitEIN, setSelectedNonprofitEIN] = useState(''); // EIN of the org picked in the search
  const [nonprofitWebsite, setNonprofitWebsite] = useState('');
  const [attestedRepresentative, setAttestedRepresentative] = useState(false);
  const [irsLetter, setIrsLetter] = useState(null);
  const [fileInputKey, setFileInputKey] = useState(0); // changing it clears the file picker after saving
  const [nonprofitStatus, setNonprofitStatus] = useState('');
  const [nonprofitReviewNote, setNonprofitReviewNote] = useState('');
  const [nonprofitDocumentName, setNonprofitDocumentName] = useState('');
  const stateAbbreviationMapping = {
    "Alabama": "AL",
    "Alaska": "AK",
    "Arizona": "AZ",
    "Arkansas": "AR",
    "California": "CA",
    "Colorado": "CO",
    "Connecticut": "CT",
    "Delaware": "DE",
    "Florida": "FL",
    "Georgia": "GA",
    "Hawaii": "HI",
    "Idaho": "ID",
    "Illinois": "IL",
    "Indiana": "IN",
    "Iowa": "IA",
    "Kansas": "KS",
    "Kentucky": "KY",
    "Louisiana": "LA",
    "Maine": "ME",
    "Maryland": "MD",
    "Massachusetts": "MA",
    "Michigan": "MI",
    "Minnesota": "MN",
    "Mississippi": "MS",
    "Missouri": "MO",
    "Montana": "MT",
    "Nebraska": "NE",
    "Nevada": "NV",
    "New Hampshire": "NH",
    "New Jersey": "NJ",
    "New Mexico": "NM",
    "New York": "NY",
    "North Carolina": "NC",
    "North Dakota": "ND",
    "Ohio": "OH",
    "Oklahoma": "OK",
    "Oregon": "OR",
    "Pennsylvania": "PA",
    "Rhode Island": "RI",
    "South Carolina": "SC",
    "South Dakota": "SD",
    "Tennessee": "TN",
    "Texas": "TX",
    "Utah": "UT",
    "Vermont": "VT",
    "Virginia": "VA",
    "Washington": "WA",
    "West Virginia": "WV",
    "Wisconsin": "WI",
    "Wyoming": "WY"
  };

  useEffect(() => {
    console.log('[DEBUG] MyProfile MOUNTED');
    return () => console.log('[DEBUG] MyProfile UNMOUNTED');
  }, []);

  const fetchProfile = async () => {
      try {
        const response = await fetch('http://localhost:5002/api/get-profile');
        if (!response.ok) {
          throw new Error('Failed to fetch profile data');
        }
        const data = await response.json();
        console.log('Fetched profile data:', data); // Debug log to verify API response
        console.log('data.u_email');
        console.log(data.u_email);
        // Map the fetched data to state variables
        setEmail(data.u_email || '');
        setFirstName(data.u_firstname || '');
        setLastName(data.u_lastname || '');
        setCity(data.u_city || '');
        setState(data.u_state || '');
        setZip(data.u_zip || '');
        setNeedsNow(data.u_hasneedsnow || false);
        setGeoLocation(data.u_geolocation || '');
        // Postgres returns column aliases in lowercase (nonprofitein, not NonprofitEIN)
        setIsNonprofit(!!data.nonprofitname); // Set based on nonprofit data presence
        setHadSavedNonprofit(!!data.nonprofitname);
        setNonprofitName(data.nonprofitname || '');
        setManualNonprofitName(data.nonprofitname || '');
        setManualNonprofitAddress(data.manualnonprofitaddress || '');
        setManualNonprofitCity(data.manualnonprofitcity || '');
        setManualNonprofitState(data.manualnonprofitstate || '');
        setManualNonprofitZip(data.manualnonprofitzip || '');
        setNonprofitEIN(data.nonprofitein || '');
        setSelectedNonprofitEIN(data.nonprofitein || ''); // the saved org counts as the selected one
        setNonprofitWebsite(data.nonprofitwebsite || '');
        setAttestedRepresentative(!!data.nonprofitattested);
        setNonprofitStatus(data.nonprofitstatus || '');
        setNonprofitReviewNote(data.nonprofitreviewnote || '');
        setNonprofitDocumentName(data.nonprofitdocumentname || '');

        console.log('State updated with profile data'); // Debug log to confirm state update
      } catch (error) {
        console.error('Error fetching profile data:', error);
        setStatusMessage('Failed to load profile data.');
        setStatusType('failure');
        setIsStatusVisible(true);
      }
  };

  useEffect(() => {
    fetchProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGeolocate = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const { latitude, longitude } = position.coords;
          setGeoLocation(`${latitude},${longitude}`);
          setStatusMessage(`Geolocation successful: ${latitude}, ${longitude}`);
          setStatusType('success');
          setIsStatusVisible(true);
  
          try {
            const response = await fetch(`http://localhost:5002/api/geocode?latitude=${latitude}&longitude=${longitude}`);
            if (!response.ok) {
              throw new Error('Failed to fetch address details');
            }
            const data = await response.json();
            setCity(data.city || '');
            setState(stateAbbreviationMapping[data.state] || '');  // Map state name to its abbreviation
            setZip(data.zip || '');
          } catch (error) {
            console.error('Error fetching address details:', error);
          }
        },
        (error) => {
          console.error('Geolocation error:', error);
          setStatusMessage('Failed to retrieve geolocation.');
          setStatusType('failure');
          setIsStatusVisible(true);
        }
      );
    } else {
      setStatusMessage('Geolocation is not supported by this browser.');
      setStatusType('failure');
      setIsStatusVisible(true);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    console.log('[DEBUG] MyProfile handleSubmit started. zip =', zip, 'geoLocation =', geoLocation);

    if (isNonprofit && !isManualNonprofit && !(nonprofitName && selectedNonprofitEIN)) {
      setStatusMessage('Please click your organization in the search results to select it.');
      setStatusType('failure');
      setIsStatusVisible(true);
      window.scrollTo(0, 0);
      return;
    }

    if (!geoLocation) {
      console.log('[DEBUG] MyProfile stopped: no geoLocation');
      setStatusMessage('Please click "Geolocate Me" to provide your location.');
      setStatusType('failure');
      setIsStatusVisible(true);
      return;
    }

    const userData = {
      U_Email: email,
      U_FirstName: firstName,
      U_LastName: lastName,
      U_City: city,
      U_State: state,
      U_Zip: zip,
      U_HasNeedsNow: needsNow,
      U_GeoLocation: geoLocation,
      isNonprofit,
      isManualNonprofit,
      NonprofitName: nonprofitName,
      SelectedNonprofitEIN: selectedNonprofitEIN,
      NonprofitEIN: nonprofitEIN,
      ManualNonprofitName: manualNonprofitName,
      ManualNonprofitAddress: manualNonprofitAddress,
      ManualNonprofitCity: manualNonprofitCity,
      ManualNonprofitState: manualNonprofitState,
      ManualNonprofitZip: manualNonprofitZip,
      NonprofitWebsite: nonprofitWebsite,
      attestedRepresentative,
    };

    // Sent as a form (not JSON) so the IRS letter file can be included
    const formData = new FormData();
    Object.entries(userData).forEach(([key, value]) => formData.append(key, value ?? ''));
    if (isNonprofit && irsLetter) formData.append('irsLetter', irsLetter);

    try {
      const response = await fetch('http://localhost:5002/api/edit-profile', {
        method: 'POST',
        body: formData,
      });
      console.log('[DEBUG] MyProfile sent:', userData);
      console.log('[DEBUG] MyProfile edit-profile answered:', response.status, await response.clone().text());

      if (response.ok) {
        const message = await response.text();
        setStatusMessage(message.includes('submitted for verification')
          ? 'Profile saved! Your nonprofit has been submitted for verification. We emailed you a confirmation.'
          : 'Profile saved successfully!');
        setStatusType('success');
        setHadSavedNonprofit(isNonprofit); // a removed nonprofit is gone; a saved one now exists
        setIrsLetter(null);
        setFileInputKey((k) => k + 1);
        fetchProfile(); // refresh the verification status shown on the page
      } else {
        // Show the server's reason (e.g. nonprofit address not found) when it gives one
        const reason = await response.text();
        setStatusMessage(reason && reason.length < 300 ? reason : 'Failed to save profile.');
        setStatusType('failure');
      }
      setIsStatusVisible(true);
    } catch (error) {
      console.error('Error saving profile:', error);
      setStatusMessage('Error saving profile.');
      setStatusType('failure');
      setIsStatusVisible(true);
    }
  };

  return (
    <div className="form-container w-full p-6 text-cyan-950">
      <h2 className="text-2xl font-bold">My Profile</h2>
      <div
        id="status"
        className={`${isStatusVisible ? '' : 'hidden'} ${statusType === 'success' ? 'bg-green-100 text-green-700 p-2 rounded' : 'bg-red-100 text-red-700 p-2 rounded'}`}
      >
        {statusMessage}
      </div>
      <strong>Important: Geolocate Yourself!</strong>
      <p className="nospace">Before proceeding, please click the <strong>"Geolocate Me"</strong> button. This is necessary for the Needs Map to center on your general location, ensuring that you can find nearby needs and resources effectively.</p>
      <form onSubmit={handleSubmit}>
      <div className="form-group flex justify-start mb-4">
        <button type="button" className="bg-green-600 text-white" onClick={handleGeolocate}>Geolocate Me</button>
      </div>
        <div className="form-group">
          <label>E-mail:</label>
          <input type="text" value={email} disabled />
        </div>
        <div className="form-group">
          <label>First Name:</label>
          <input type="text" value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
        </div>
        <div className="form-group">
          <label>Last Name:</label>
          <input type="text" value={lastName} onChange={(e) => setLastName(e.target.value)} required />
        </div>
        <div className="form-group">
          <label>City:</label>
          <input type="text" value={city} onChange={(e) => setCity(e.target.value)} required />
        </div>
        <div className="form-group">
          <label>State:</label>
          <select value={state} onChange={(e) => setState(e.target.value)} required>
            <option value="">Select State</option>
            {Object.entries(stateAbbreviationMapping).map(([stateName, stateAbbreviation]) => (
              <option key={stateAbbreviation} value={stateAbbreviation}>
                {stateName}
              </option>
            ))}
          </select>
        </div>
        <div className="form-group">
          <label>Zip:</label>
          <input type="text" value={zip} onChange={(e) => setZip(e.target.value)} required />
        </div>
        <div className="form-group">
          <input type="checkbox" checked={needsNow} onChange={(e) => setNeedsNow(e.target.checked)} />I have needs now
        </div>
        <div className="form-group">
            <input
              type="checkbox"
              checked={isNonprofit}
              onChange={(e) => setIsNonprofit(e.target.checked)}
            />
            I am operating as part of a nonprofit helping those in need
        </div>
        {hadSavedNonprofit && !isNonprofit && (
          <div className="bg-red-100 text-red-700 font-semibold p-2 rounded">
            Warning: saving with this box unchecked will permanently delete your nonprofit
            {nonprofitName ? ` (${nonprofitName})` : ''} from your profile and the Needs Map.
          </div>
        )}
        {hadSavedNonprofit && isNonprofit && NONPROFIT_STATUS_DISPLAY[nonprofitStatus] && (
          <div className="border rounded p-3 space-y-1">
            <div>
              <strong>Verification status: </strong>
              <span className={`px-2 py-0.5 rounded text-sm font-semibold ${NONPROFIT_STATUS_DISPLAY[nonprofitStatus].className}`}>
                {NONPROFIT_STATUS_DISPLAY[nonprofitStatus].label}
              </span>
            </div>
            <p className="text-sm">{NONPROFIT_STATUS_DISPLAY[nonprofitStatus].text}</p>
            {nonprofitReviewNote && nonprofitStatus !== 'approved' && (
              <p className="text-sm"><strong>Reason:</strong> {nonprofitReviewNote}</p>
            )}
            {nonprofitStatus === 'approved' && (
              <p className="text-sm text-gray-600">Changing the name, EIN, address or website will send it back for review.</p>
            )}
          </div>
        )}
        {isNonprofit && (
          <div className="nonprofit-section space-y-4 border p-4 rounded">
            {/* Toggle button to switch between auto lookup and manual entry */}
            <div className="form-group">
              <button
                type="button"
                onClick={() => setIsManualNonprofit(prev => !prev)}
                className="text-sm text-blue-600 underline"
              >
                {isManualNonprofit ? "Use Auto Lookup" : "Can't find your nonprofit? Enter manually"}
              </button>
            </div>

            {/* Conditional rendering based on selected mode */}
            {!isManualNonprofit ? (
              <>
                <label>Search for your nonprofit:</label>
                <NonprofitSearch
                  onSelectNonprofit={(name, org) => {
                    setNonprofitName(name);
                    // Remember which org was picked; the user still types the EIN themselves and it must match
                    setSelectedNonprofitEIN(org && org.ein ? String(org.ein) : '');
                  }}
                  onTextChange={() => {
                    // Typing in the search box replaces any earlier pick until a new one is clicked
                    setNonprofitName('');
                    setSelectedNonprofitEIN('');
                  }}
                  isSelected={Boolean(nonprofitName && selectedNonprofitEIN)}
                  selectedName={nonprofitName}
                />
              </>
            ) : (
              <>
                <div className="form-group">
                  <label>Nonprofit Name:</label>
                  <input
                    type="text"
                    value={manualNonprofitName}
                    onChange={(e) => setManualNonprofitName(e.target.value)}
                    placeholder="Enter Nonprofit Name"
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Nonprofit Address:</label>
                  <input
                    type="text"
                    value={manualNonprofitAddress}
                    onChange={(e) => setManualNonprofitAddress(e.target.value)}
                    placeholder="Enter Nonprofit Address"
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Nonprofit City:</label>
                  <input
                    type="text"
                    value={manualNonprofitCity}
                    onChange={(e) => setManualNonprofitCity(e.target.value)}
                    placeholder="Enter Nonprofit City"
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Nonprofit State:</label>
                  <select
                    value={manualNonprofitState}
                    onChange={(e) => setManualNonprofitState(e.target.value)}
                    required
                  >
                    <option value="">Select State</option>
                    {Object.entries(stateAbbreviationMapping).map(([stateName, stateAbbreviation]) => (
                      <option key={stateAbbreviation} value={stateAbbreviation}>
                        {stateName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Nonprofit Zip:</label>
                  <input
                    type="text"
                    value={manualNonprofitZip}
                    onChange={(e) => setManualNonprofitZip(e.target.value)}
                    placeholder="Enter Nonprofit Zip"
                    required
                  />
                </div>
              </>
            )}

            {/* Nonprofit EIN Field: always required in nonprofit mode */}
            <div className="form-group">
              <label>Nonprofit EIN:</label>
              <input
                type="text"
                value={nonprofitEIN}
                onChange={(e) => setNonprofitEIN(e.target.value)}
                placeholder="12-3456789"
                required
              />
            </div>

            <NonprofitVerificationFields
              key={fileInputKey}
              mode={isManualNonprofit ? 'manual' : 'search'}
              ein={nonprofitEIN}
              selectedEin={selectedNonprofitEIN}
              website={nonprofitWebsite}
              setWebsite={setNonprofitWebsite}
              attested={attestedRepresentative}
              setAttested={setAttestedRepresentative}
              setIrsLetter={setIrsLetter}
              existingDocumentName={nonprofitDocumentName}
              userEmail={email}
            />
          </div>
        )}
        
        <div className="form-group flex justify-start mt-4">
          <label></label>    
          <button type="submit">Save Profile</button>
        </div>
      </form>
    </div>
  );
}

export default MyProfile;
