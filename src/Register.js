import React, { useState } from 'react';
import NonprofitSearch from './NonprofitSearch';
import NonprofitVerificationFields from './NonprofitVerificationFields';
import { useNavigate } from 'react-router-dom';

// Same rule the password is checked against below
const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[@$!%*#?&])[A-Za-z\d@$!%*#?&]{8,}$/;
const PASSWORD_RULES =
  'Password must be at least 8 characters and contain at least one letter, one number, and one special character (@ $ ! % * # ? &)';

function Register() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [zip, setZip] = useState('');
  const [orgName, setOrgName] = useState('');
  const [needsNow, setNeedsNow] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [statusType, setStatusType] = useState(''); // 'success' or 'failure'
  const [isStatusVisible, setIsStatusVisible] = useState(false);
  // Becomes true once the user leaves the Password field (or tries to register); from then on the
  // password is checked as they type, so the red warning disappears as soon as it qualifies
  const [passwordTouched, setPasswordTouched] = useState(false);
  const passwordIsValid = PASSWORD_PATTERN.test(password);
  const showPasswordWarning = passwordTouched && !passwordIsValid;
  const [isGeolocateClicked, setIsGeolocateClicked] = useState(false); // Track if geolocate is clicked
  const [isNonprofit, setIsNonprofit] = useState(false);
  const [isRegistered, setIsRegistered] = useState(false); // Track if the user has registered successfully
  // auto-search mode nonprofit details
  const [nonprofitName, setNonprofitName] = useState('');
  const [nonprofitDescription, setNonprofitDescription] = useState(''); // Nonprofit description field
  // toggle to allow manual entry for nonprofit information
  const [isManualNonprofit, setIsManualNonprofit] = useState(false);
  // manual nonprofit fields
  const [manualNonprofitName, setManualNonprofitName] = useState('');
  const [manualNonprofitAddress, setManualNonprofitAddress] = useState('');
  const [manualNonprofitCity, setManualNonprofitCity] = useState('');
  const [manualNonprofitState, setManualNonprofitState] = useState('');
  const [manualNonprofitZip, setManualNonprofitZip] = useState('');
  const [nonprofitEIN, setNonprofitEIN] = useState('');
  // Verification
  const [selectedNonprofitEIN, setSelectedNonprofitEIN] = useState(''); // EIN of the org picked in the search
  const [nonprofitWebsite, setNonprofitWebsite] = useState('');
  const [attestedRepresentative, setAttestedRepresentative] = useState(false);
  const [irsLetter, setIrsLetter] = useState(null);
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
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!passwordIsValid) {
      setPasswordTouched(true); // shows the requirement in red bold
      return;
    }

    if (isNonprofit && !isManualNonprofit && !(orgName && selectedNonprofitEIN)) {
      setStatusMessage('Please click your organization in the search results to select it.');
      setStatusType('failure');
      setIsStatusVisible(true);
      window.scrollTo(0, 0);
      return;
    }

    const userData = {
      U_Email: email,
      U_Password: password,
      U_FirstName: firstName,
      U_LastName: lastName,
      U_City: city,
      U_State: state,
      U_Zip: zip,
      U_HasNeedsNow: needsNow,
      U_RegistrationDate: new Date().toISOString(),
      U_Active: true,
      isNonprofit,
    };

    if (isNonprofit) {
      Object.assign(userData, {
        isManualNonprofit,
        NonprofitName: orgName,
        SelectedNonprofitEIN: selectedNonprofitEIN,
        NonprofitEIN: nonprofitEIN,
        ManualNonprofitName: manualNonprofitName,
        ManualNonprofitAddress: manualNonprofitAddress,
        ManualNonprofitCity: manualNonprofitCity,
        ManualNonprofitState: manualNonprofitState,
        ManualNonprofitZip: manualNonprofitZip,
        NonprofitWebsite: nonprofitWebsite,
        attestedRepresentative,
        description: isManualNonprofit ? '' : nonprofitDescription,
      });
    }

    // Sent as a form (not JSON) so the IRS letter file can be included
    const formData = new FormData();
    Object.entries(userData).forEach(([key, value]) => formData.append(key, value ?? ''));
    if (isNonprofit && irsLetter) formData.append('irsLetter', irsLetter);

    try {
      const response = await fetch('http://localhost:5002/api/register', {
        method: 'POST',
        body: formData,
      });

      if (response.ok) {
        setStatusMessage('Registered successfully! Please check your email to verify your account.');
        setStatusType('success');
        setIsRegistered(true); // Set the registration status to true
        // Welcome page can save the location they allow to this new account
        navigate('/welcome', { state: { justRegistered: true } });
      } else {
        // Show the server's reason (e.g. EIN doesn't match, IRS letter needed) when it gives one
        const reason = response.status === 400 ? await response.text() : '';
        setStatusMessage(reason && reason.length < 300 ? reason : 'Failed to register user.');
        setStatusType('failure');
        window.scrollTo(0, 0);
      }
      setIsStatusVisible(true);
    } catch (error) {
      console.error('Error registering user:', error);
      setStatusMessage('Error registering user.');
      setStatusType('failure');
      setIsStatusVisible(true);
    }
  };

  return (
    <div className="form-container w-full p-6 text-cyan-950">
      <h2 className="text-2xl font-bold">Registration</h2>
      <div
        id="status"
        className={`${isStatusVisible ? '' : 'hidden'} ${statusType === 'success' ? 'bg-green-100 text-green-700 p-2 rounded' : 'bg-red-100 text-red-700 p-2 rounded'}`}
      >
        {statusMessage}
      </div>
      <div className="terms-blurb text-sm mt-4">
        <p>
          By registering, you agree to our{" "}
          <a
            href="/terms-of-service"
            className="text-blue-600 underline hover:text-blue-800"
          >
            Terms of Service
        </a>.
      </p>
    </div>
      {!isRegistered && ( // Hide the form if the user has registered successfully
        <>
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label>E-mail (this will be your username):</label>
              <input type="text" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            {/* Top-aligned so the label lines up with the box, not the middle of the box + hint */}
            <div className="form-group" style={{ alignItems: 'flex-start' }}>
              <label style={{ paddingTop: '0.5rem' }}>Password:</label>
              <div className="flex flex-col" style={{ flexBasis: '65%' }}>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onBlur={() => { if (password) setPasswordTouched(true); }}
                  required
                />
                <p className={`text-sm mt-1 ${showPasswordWarning ? 'text-red-600 font-bold' : 'text-gray-600'}`}>
                  {PASSWORD_RULES}
                </p>
              </div>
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
            {isNonprofit && (
              <div className="nonprofit-section space-y-6 border p-6 rounded-lg w-full mx-auto bg-gray-50">
                {/* Toggle button to switch between auto lookup and manual entry */}
                <div className="form-group text-center">
                  <button
                    type="button"
                    onClick={() => setIsManualNonprofit((prev) => !prev)}
                    className="text-sm text-blue-600 underline"
                  >
                    {isManualNonprofit ? "Use Auto Lookup" : "Can't find your nonprofit? Enter manually"}
                  </button>
                </div>

                {/* Conditional rendering based on selected mode */}
                {!isManualNonprofit ? (
                    <div>
                  <div className="form-group mb-4">
                      <strong><label>Search for your nonprofit:</label></strong>
                    </div>
                    <NonprofitSearch 
                      onSelectNonprofit={(selectedName, org) => {
                        setOrgName(selectedName); // Ensure orgName is updated
                        // Remember which org was picked; the user still types the EIN themselves and it must match
                        setSelectedNonprofitEIN(org && org.ein ? String(org.ein) : '');
                      }}
                      onTextChange={() => {
                        // Typing in the search box replaces any earlier pick until a new one is clicked
                        setOrgName('');
                        setSelectedNonprofitEIN('');
                      }}
                      isSelected={Boolean(orgName && selectedNonprofitEIN)}
                      selectedName={orgName}
                    />
                    <div className="form-group mt-4">
                      <label className="block mb-1">Description:</label>
                      <textarea
                        value={nonprofitDescription}
                        onChange={(e) => setNonprofitDescription(e.target.value)}
                        placeholder="Enter Nonprofit Description"
                        required
                        maxLength="255"
                        className="w-full border rounded px-3 py-2"
                      />
                    </div>
                    <div className="form-group mt-4">
                      <label className="block mb-1">EIN:</label>
                      <input
                        type="text"
                        value={nonprofitEIN}
                        onChange={(e) => setNonprofitEIN(e.target.value)}
                        placeholder="Enter Nonprofit EIN"
                        required
                        className="w-full border rounded px-3 py-2"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="manual-nonprofit-inputs">
                    <div className="form-group">
                      <label className="block mb-1">Nonprofit Name:</label>
                      <input
                        type="text"
                        value={manualNonprofitName}
                        onChange={(e) => setManualNonprofitName(e.target.value)}
                        placeholder="Enter Nonprofit Name"
                        required
                        className="w-full border rounded px-3 py-2"
                      />
                    </div>
                    <div className="form-group">
                      <label className="block mb-1">Nonprofit Address:</label>
                      <input
                        type="text"
                        value={manualNonprofitAddress}
                        onChange={(e) => setManualNonprofitAddress(e.target.value)}
                        placeholder="Enter Nonprofit Address"
                        required
                        className="w-full border rounded px-3 py-2"
                      />
                    </div>
                    <div className="form-group">
                      <label className="block mb-1">Nonprofit City:</label>
                      <input
                        type="text"
                        value={manualNonprofitCity}
                        onChange={(e) => setManualNonprofitCity(e.target.value)}
                        placeholder="Enter Nonprofit City"
                        required
                        className="w-full border rounded px-3 py-2"
                      />
                    </div>
                    <div className="form-group">
                      <label className="block mb-1">Nonprofit State:</label>
                      <select
                        value={manualNonprofitState}
                        onChange={(e) => setManualNonprofitState(e.target.value)}
                        required
                        className="w-full border rounded px-3 py-2"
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
                      <label className="block mb-1">Nonprofit Zip:</label>
                      <input
                        type="text"
                        value={manualNonprofitZip}
                        onChange={(e) => setManualNonprofitZip(e.target.value)}
                        placeholder="Enter Nonprofit Zip"
                        required
                        className="w-full border rounded px-3 py-2"
                      />
                    </div>
                    <div className="form-group">
                      <label className="block mb-1">Nonprofit EIN:</label>
                      <input
                        type="text"
                        value={nonprofitEIN}
                        onChange={(e) => setNonprofitEIN(e.target.value)}
                        placeholder="Enter Nonprofit EIN"
                        required
                        className="w-full border rounded px-3 py-2"
                      />
                    </div>
                  </div>
                )}

                <NonprofitVerificationFields
                  mode={isManualNonprofit ? 'manual' : 'search'}
                  ein={nonprofitEIN}
                  selectedEin={selectedNonprofitEIN}
                  website={nonprofitWebsite}
                  setWebsite={setNonprofitWebsite}
                  attested={attestedRepresentative}
                  setAttested={setAttestedRepresentative}
                  setIrsLetter={setIrsLetter}
                  existingDocumentName=""
                  userEmail={email}
                />
              </div>
            )}
            <div className="form-group flex justify-start mt-4">
              <label></label>    
              <button type="submit">Register</button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}

export default Register;
