import React from 'react';

function Description({ question }) {
  // Handle both old format (description field) and new format (separate fields)
  const description = question.description || '';

  // If the question has separate fields, use the description as is
  // If it has structured format, extract the main description before "Input"
  let mainDescription = description;

  if (description.includes('Input') && !question.input) {
    // Old format: extract description before "Input" section
    const inputIndex = description.indexOf('Input');
    mainDescription = inputIndex !== -1
      ? description.substring(0, inputIndex).trim()
      : description;
  }

  return (
    <div className="mb-6">
      <h3 className="text-lg font-semibold mb-3 text-gray-800">Problem Description</h3>
      <p className="text-gray-700 whitespace-pre-line leading-relaxed">{mainDescription}</p>
    </div>
  );
}

export default React.memo(Description);
