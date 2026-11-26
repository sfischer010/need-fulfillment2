import React, { useState } from 'react';
import NonprofitSearch from './NonprofitSearch';

function FeedbackForm() {

  const [message, setMessage] = useState('');
  const [isOrganization, setIsOrganization] = useState(false);
  const [organizationName, setOrganizationName] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSending(true);
    setErrorMessage('');

    try {
      const response = await fetch('http://localhost:5002/api/sendfeedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          isOrganization,
          organizationName: isOrganization ? organizationName : '',
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      setSubmitted(true);
    } catch (error) {
      console.error('Error sending feedback:', error);
      setErrorMessage('Sorry, your feedback could not be sent. Please try again.');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div id="post-need" className="form-container p-6 space-y-6 text-cyan-950">
      <h2 className="text-2xl font-bold">Share Your Feedback</h2>
      {submitted ? (
        <p className="text-green-600 font-bold">Thank you for your input!</p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMessage && (
            <div className="bg-red-100 text-red-700 p-2 rounded">{errorMessage}</div>
          )}
          <div>
            <label htmlFor="message" className="block font-medium">Feedback</label>
            <textarea
              id="message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows="4"
              className="w-full p-2 border rounded"
              required
            />
          </div>
          <div className="flex items-center">
            <input
              type="checkbox"
              id="isOrganization"
              checked={isOrganization}
              onChange={() => setIsOrganization(!isOrganization)}
              className="mr-2"
            />
            <label htmlFor="isOrganization">I’m submitting on behalf of an organization</label>
          </div>
          {isOrganization && (
            <div>
              <NonprofitSearch onSelectNonprofit={(selectedName) => setOrganizationName(selectedName)} />
              {organizationName && (
                <div className="mt-2">
                  <strong>Selected Organization:</strong> {organizationName}
                </div>
              )}
            </div>
          )}
          <button
            type="submit"
            disabled={isSending}
            className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-50"
          >
            {isSending ? 'Sending...' : 'Send Feedback'}
          </button>
        </form>
      )}
    </div>
  );
}

export default FeedbackForm;
