import React, { useContext, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AuthContext } from './AuthContext';

// What the browser says about location permission for this site, and where we are with it
//   checking: asking the browser          ask: never decided -> show the Enable Location button
//   getting:  reading the location        enabled: location saved
//   blocked:  the user blocked location   unsupported: browser has no geolocation
type LocationState = 'checking' | 'ask' | 'getting' | 'enabled' | 'blocked' | 'unsupported';

// Public page shown right after registering (the user is not logged in yet).
const WelcomePage: React.FC = () => {
  const { isLoggedIn } = useContext(AuthContext);
  const location = useLocation();
  const navState = (location.state || {}) as { justRegistered?: boolean };
  // There's an account to save the location to: the one just registered in this browser, or the logged-in one
  const hasAccountToSaveTo = Boolean(navState.justRegistered) || isLoggedIn === true;

  const [locationState, setLocationState] = useState<LocationState>('checking');
  const [statusMessage, setStatusMessage] = useState('');
  const [statusType, setStatusType] = useState<'success' | 'failure' | ''>('');

  // Save the location to the new account too, so the Needs Map knows it on any device
  const saveLocationToAccount = async (latitude: number, longitude: number) => {
    try {
      const response = await fetch('http://localhost:5002/api/welcome-location', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ latitude, longitude }),
      });
      return response.ok;
    } catch (error) {
      console.error('Error saving location to account:', error);
      return false;
    }
  };

  // Read the location (prompts only if the user hasn't decided yet) and save it
  const captureLocation = () => {
    if (!navigator.geolocation) {
      setLocationState('unsupported');
      return;
    }
    setLocationState('getting');
    setStatusMessage('');
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        // Store location coordinates in this browser...
        localStorage.setItem('userLatitude', latitude.toString());
        localStorage.setItem('userLongitude', longitude.toString());
        // ...and in the account
        const savedToAccount = hasAccountToSaveTo ? await saveLocationToAccount(latitude, longitude) : true;

        setLocationState('enabled');
        if (savedToAccount) {
          setStatusMessage('✓ Location is enabled. The Needs Map will center on your area.');
          setStatusType('success');
        } else {
          setStatusMessage("Location is enabled in this browser, but we couldn't save it to your account. You can set it later in My Profile with \"Geolocate Me\".");
          setStatusType('failure');
        }
      },
      (error) => {
        console.error('Location permission error:', error);
        if (error.code === error.PERMISSION_DENIED) {
          setLocationState('blocked');
        } else {
          // Allowed, but the location couldn't be read right now (e.g. no signal); let them try again
          setLocationState('ask');
          setStatusMessage("We couldn't get your location right now. Please try again.");
          setStatusType('failure');
        }
      }
    );
  };

  // On opening the page, check what the browser already knows about location permission
  useEffect(() => {
    if (!navigator.geolocation) {
      setLocationState('unsupported');
      return undefined;
    }
    if (!navigator.permissions || !navigator.permissions.query) {
      setLocationState('ask'); // older browser: can't tell, so offer the button
      return undefined;
    }
    let status: PermissionStatus | null = null;
    let cancelled = false;
    const react = (state: PermissionState) => {
      if (cancelled) return;
      if (state === 'granted') captureLocation(); // already allowed: no prompt, just get it and save it
      else if (state === 'denied') setLocationState('blocked');
      else setLocationState('ask');
    };
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((result) => {
        status = result;
        react(result.state);
        // If they change it in the browser while on this page, follow along
        result.onchange = () => react(result.state);
      })
      .catch(() => setLocationState('ask'));
    return () => {
      cancelled = true;
      if (status) status.onchange = null;
    };
    // Run once when the page opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="welcome-page min-h-screen flex flex-col items-center justify-start py-10 px-4 text-cyan-950">
      <div className="max-w-3xl w-full">
        <h1 className="text-3xl font-bold mb-6"><strong>Welcome to Need Fulfillment!</strong></h1>
        <p>Your account has been successfully created.</p>
        {!isLoggedIn && (
          <p className="mt-2 font-semibold">
            Please check your email and click the link to verify your account. You can Enable Location Services here, or later in My Profile.
          </p>
        )}

        {/* Location Services block */}
        <div className="location-section mt-8 p-6 bg-blue-50 rounded-lg border-l-4 border-blue-500 w-full max-w-xl mx-auto">
          <h2 className="text-xl font-semibold mb-4">
            {locationState === 'enabled' ? 'Location Services' : 'Enable Location Services?'}
          </h2>
          <p className="text-gray-700 leading-relaxed">
            This allows the Needs Map to center on your area when you visit, making it easier to find nearby needs and resources.
          </p>

          {locationState === 'checking' && <p className="mt-4 text-gray-600">Checking your location settings…</p>}
          {locationState === 'getting' && <p className="mt-4 text-gray-600">Getting your location…</p>}

          {statusMessage && (
            <div
              id="status"
              className={statusType === 'success' ? 'bg-green-100 text-green-700 p-2 rounded mt-4' : 'bg-red-100 text-red-700 p-2 rounded mt-4'}
            >
              {statusMessage}
            </div>
          )}

          {locationState === 'blocked' && (
            <div className="bg-yellow-50 border border-yellow-200 text-yellow-900 p-3 rounded mt-4">
              Location is blocked for this site. You can allow it in your browser settings, or later use
              {' '}<strong>"Geolocate Me"</strong> in My Profile.
            </div>
          )}
          {locationState === 'unsupported' && (
            <div className="bg-yellow-50 border border-yellow-200 text-yellow-900 p-3 rounded mt-4">
              This browser doesn't support location. You can set your area later in My Profile.
            </div>
          )}

          {locationState === 'ask' && (
            <div className="mt-6">
              <button
                onClick={captureLocation}
                className="px-6 py-3 rounded font-semibold text-white bg-blue-500 hover:bg-blue-600 transition-colors"
              >
                Enable Location
              </button>
            </div>
          )}

          <p className="mt-4 text-sm text-gray-600">
            You can always enable/disable location in your browser settings later.
          </p>
        </div>
      </div>
    </div>
  );
};

export default WelcomePage;
