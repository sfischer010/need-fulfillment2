import { useState, useRef, useEffect } from "react";

// onSelectNonprofit(name, org): called when the user clicks an organization in the list
// onTextChange(): optional; called when the user types, so the page can clear an earlier selection
// isSelected: optional; when false and text is typed, a red note tells the user to click a result
// selectedName: optional; when given with isSelected, shows the chosen name with a "Change" button
//   instead of the search box (clicking Change brings the search box back)
const NonprofitSearch = ({ onSelectNonprofit, onTextChange, isSelected, selectedName }) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const containerRef = useRef(null);

  useEffect(() => {
    let current = true; // ignore results that arrive after the text has changed again
    const delayDebounceFn = setTimeout(() => {
      // Ensure we have a string value
      const safeSearchTerm = typeof searchTerm === "string" ? searchTerm.trim() : "";
      console.log("Fetching suggestions for:", safeSearchTerm);
      if (safeSearchTerm !== "") {
        fetch(`http://localhost:5002/api/nonprofits?q=${encodeURIComponent(safeSearchTerm)}`)
          .then((response) => response.json())
          .then((data) => {
            if (current) setSuggestions(data.organizations || []);
          })
          .catch((error) => {
            console.error("Error fetching suggestions:", error);
            if (current) setSuggestions([]);
          });
      } else {
        setSuggestions([]);
      }
    }, 300);

    return () => {
      current = false;
      clearTimeout(delayDebounceFn);
    };
  }, [searchTerm]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setSuggestions([]);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelect = (suggestion) => {
    setSearchTerm(suggestion.name);
    setSuggestions([]);
    if (onSelectNonprofit) {
      onSelectNonprofit(suggestion.name, suggestion); // Name, plus the full result (EIN, city, state) for callers that need it
    }
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    console.log("Input changed:", val);
    setSearchTerm(val);
    if (onTextChange) onTextChange(val); // typing means the earlier selection (if any) no longer applies
  };

  const showSelectNote = isSelected === false && typeof searchTerm === 'string' && searchTerm.trim() !== '';

  // Something is already chosen: show it, with a way to pick a different one
  if (isSelected && selectedName) {
    return (
      <div className="form-group">
        <label className="block mb-1">Nonprofit Name:</label>
        <div style={{ flexBasis: '65%' }} className="flex items-center gap-3">
          <span className="font-semibold">{selectedName}</span>
          <span className="text-green-700 font-semibold" aria-label="selected">✓</span>
          <button
            type="button"
            onClick={() => {
              setSearchTerm('');
              setSuggestions([]);
              if (onTextChange) onTextChange(''); // clears the selection so the search box comes back
            }}
            className="text-sm text-blue-600 underline"
          >
            Change
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="form-group relative" ref={containerRef}>
      <label htmlFor="nonprofitSearch" className="block mb-1">
        Nonprofit Name:
      </label>
      {/* Input and note stacked, so the note sits directly under the search box */}
      <div style={{ flexBasis: '65%' }}>
        <input
          type="text"
          id="nonprofitSearch"
          name="orgName"
          value={searchTerm}
          onChange={handleInputChange}
          placeholder="Enter nonprofit name"
          className="w-full border rounded px-3 py-2"
        />
        {showSelectNote && (
          <p className="mt-1 text-sm font-semibold text-red-700">
            Click your organization in the list to select it.
          </p>
        )}
      </div>
      {suggestions?.length > 0 && (
        <ul className="absolute mt-2 w-full bg-white border rounded shadow-lg z-10 max-h-40 overflow-y-auto">
          {suggestions.map((nonprofit, index) => (
            <li
              key={index}
              onClick={() => handleSelect(nonprofit)}
              className="p-2 hover:bg-gray-100 cursor-pointer"
            >
              {nonprofit.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default NonprofitSearch;