import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from "./AuthContext"; // Import the custom hook from AuthContext
import Home from './Home';
import NeedsMap from './NeedsMap';
import Register from './Register';
import Login from './Login';
import Verify from './Verify';
import PostNeed from './PostNeed';
import Messages from './Messages';
import MyProfile from './MyProfile';
import SendMessage from './SendMessage';
import TermsOfService from './TermsOfService';
import FeedbackForm from './FeedbackForm';
import WelcomePage from './WelcomePage';
import MyNeeds from './MyNeeds';
import AdminNonprofits from './AdminNonprofits';

import './tailwind.css';
import './App.css';

// [DEBUG] logs every page change inside the app
function DebugRouteLogger() {
  const location = useLocation();
  useEffect(() => {
    console.log('[DEBUG] App.js route is now:', location.pathname);
  }, [location.pathname]);
  return null;
}

function App() {
  const { isLoggedIn, setIsLoggedIn, isAdmin } = useAuth();
  console.log('[DEBUG] App.js render, isLoggedIn =', isLoggedIn);

  // The login check on app load lives in AuthContext.js. Until it answers, isLoggedIn is null.
  const authChecked = isLoggedIn !== null;

  const handleLogout = async () => {
    console.trace('[DEBUG] App.js handleLogout was called');
    try {
      const response = await fetch('http://localhost:5002/logout');
      if (!response.ok) {
        throw new Error('Failed to logout');
      }
      setIsLoggedIn(false); // Set logged out state globally
    } catch (error) {
      console.error('Error logging out:', error);
    }
  };

  return (
    <BrowserRouter>
      <DebugRouteLogger />
      <div className="flex flex-col min-h-screen">
        <nav className="flex items-center justify-between bg-gradient-to-r from-[#2a2937] to-blue-500 p-4 shadow-md">
          <a href="/"><img
            src="logo-need-fulfillment.png"
            alt="Need Fulfillment Logo"
            className="h-24 w-auto"
          />
          </a>
          <ul>
            <li className="clickable-li">
              <Link to="/">Home</Link>
            </li>
            {authChecked && (isLoggedIn ? (
              <li className="clickable-li" onClick={handleLogout}>
                Logout
              </li>
            ) : (
              <li className="clickable-li">
                <Link to="/login">Login</Link>
              </li>
            ))}
            <li className="clickable-li">
              <Link to="/register">Register</Link>
            </li>
            {isLoggedIn && (
              <>
                <li className="clickable-li">
                  <Link to="/needs-map">Needs Map</Link>
                </li>
                <li className="clickable-li">
                  <Link to="/post-need">Post Need</Link>
                </li>
                <li className="clickable-li">
                  <Link to="/my-needs">My Needs</Link>
                </li>
                <li className="clickable-li">
                  <Link to="/my-profile">My Profile</Link>
                </li>
                <li className="clickable-li">
                  <Link to="/messages">Messages</Link>
                </li>
                <li className="clickable-li">
                  <Link to="/feedback-form">Feedback</Link>
                </li>
                {isAdmin && (
                  <li className="clickable-li">
                    <Link to="/admin">Admin</Link>
                  </li>
                )}
              </>
            )}
          </ul>
        </nav>
        {!authChecked ? (
          <div className="p-6 text-cyan-950">Loading...</div>
        ) : (
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/register" element={<Register />} />
          <Route path="/login" element={<Login />} />
          <Route path="/verify" element={<Verify />} />
          {/* Public: shown right after registering, before the user has verified or logged in */}
          <Route path="/welcome" element={<WelcomePage />} />
          <Route path="/terms-of-service" element={<TermsOfService />} />
          {isLoggedIn ? (
            <>
              <Route path="/needs-map" element={<NeedsMap />} />
              <Route path="/post-need" element={<PostNeed />} />
              <Route path="/my-needs" element={<MyNeeds />} />
              <Route path="/messages" element={<Messages />} />
              <Route path="/my-profile" element={<MyProfile />} />
              <Route path="/feedback-form" element={<FeedbackForm />} />
              <Route path="/admin" element={isAdmin ? <AdminNonprofits /> : <Navigate to="/" replace />} />
            </>
          ) : (
            <>
              <Route
                path="/needs-map"
                element={<Navigate to="/login" replace />}
              />
              <Route
                path="/post-need"
                element={<Navigate to="/login" replace />}
              />
              <Route
                path="/my-needs"
                element={<Navigate to="/login" replace />}
              />
              <Route
                path="/messages"
                element={<Navigate to="/login" replace />}
              />
              <Route
                path="/my-profile"
                element={<Navigate to="/login" replace />}
              />
              <Route
                path="/feedback-form"
                element={<Navigate to="/login" replace />}
              />
              <Route
                path="/admin"
                element={<Navigate to="/login" replace />}
              />
            </>
          )}
          <Route
            path="/send-message/:recipientId"
            element={<SendMessage />}
          />
        </Routes>
        )}
        <footer className="bg-gray-800 py-4 text-center mt-auto">
          <p className="text-white">
            &copy; {new Date().getFullYear()} Need Fulfillment. All rights reserved.
          </p>
          <p className="text-white">
            <Link to="/terms-of-service" className="text-blue-400 hover:underline">Terms of Service</Link>
          </p>
        </footer>
      </div>
    </BrowserRouter>
  );  
}

export default App;