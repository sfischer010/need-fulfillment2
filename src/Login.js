import React, { useState, useContext } from 'react';
import { AuthContext } from './AuthContext';

function Login() {
  const { setIsLoggedIn, refreshAuth } = useContext(AuthContext);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [statusType, setStatusType] = useState('');
  // Live only: correct password but email not verified yet -> offer to resend the verification email
  const [needsVerification, setNeedsVerification] = useState(false);
  const [isResending, setIsResending] = useState(false);

  const handleResend = async () => {
    setIsResending(true);
    try {
      const response = await fetch('http://localhost:5002/api/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      setStatusMessage(await response.text());
      setStatusType(response.ok ? 'success' : 'failure');
    } catch (error) {
      console.error('Error resending verification email:', error);
      setStatusMessage('Could not resend the email. Please try again.');
      setStatusType('failure');
    } finally {
      setIsResending(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const loginData = {
      email: email,
      password: password,
    };

    try {
      const response = await fetch('http://localhost:5002/api/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(loginData),
      });

      if (response.ok) {
        setNeedsVerification(false);
        setIsLoggedIn(true); // Update global logged-in state via context
        refreshAuth(); // Also picks up whether this account is an admin
        setStatusMessage('Login successful!');
        setStatusType('success');
      } else if (response.status === 403) {
        // Password was right, but the email hasn't been verified yet
        const data = await response.json().catch(() => ({}));
        setNeedsVerification(true);
        setStatusMessage(data.message || 'Please verify your email before logging in.');
        setStatusType('failure');
      } else {
        setNeedsVerification(false);
        setStatusMessage('Invalid email or password.');
        setStatusType('failure');
      }
    } catch (error) {
      console.error('Error logging in:', error);
      setStatusMessage('Error logging in.');
      setStatusType('failure');
    }
  };

  return (
    <div className="form-container p-6 space-y-6 text-cyan-950">
      <h2 className="text-2xl font-bold">Login</h2>
      <div
        id="status"
        className={`${statusMessage ? '' : 'hidden'} ${statusType === 'success' ? 'bg-green-100 text-green-700 p-2 rounded' : 'bg-red-100 text-red-700 p-2 rounded'}`}
      >
        {statusMessage}
      </div>
      {needsVerification && (
        <div>
          <button
            type="button"
            onClick={handleResend}
            disabled={isResending}
            className="text-sm text-blue-600 underline disabled:opacity-50"
          >
            {isResending ? 'Sending…' : 'Resend verification email'}
          </button>
        </div>
      )}
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label>Email:</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div className="form-group">
          <label>Password:</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        <div className="form-group flex justify-start ml-4 mt-4">
          <label></label>
          <button type="submit">Login</button>
        </div>
      </form>
    </div>
  );
}

export default Login;