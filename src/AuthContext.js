import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

export const AuthContext = createContext();

export const useAuth = () => {
  return useContext(AuthContext);
};

export const AuthProvider = ({ children }) => {
  // null = not known yet (waiting for the server); true/false once /api/check-login answers
  const [isLoggedIn, setIsLoggedIn] = useState(null);
  // Only true for admin accounts; the server also checks this on every admin request
  const [isAdmin, setIsAdmin] = useState(false);

  // Ask the server who is logged in. Runs on app load, and again after logging in.
  const refreshAuth = useCallback(async () => {
    try {
      const response = await fetch('http://localhost:5002/api/check-login');
      if (!response.ok) {
        throw new Error('Failed to check login status');
      }
      const data = await response.json();
      setIsLoggedIn(data.loggedIn); // Update the login status
      setIsAdmin(Boolean(data.loggedIn && data.isAdmin));
    } catch (error) {
      console.error('Error checking login status:', error);
      setIsLoggedIn(false); // Server unreachable: treat as logged out instead of loading forever
      setIsAdmin(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  return (
    <AuthContext.Provider value={{ isLoggedIn, setIsLoggedIn, isAdmin: isLoggedIn === true && isAdmin, refreshAuth }}>
      {children}
    </AuthContext.Provider>
  );
};
