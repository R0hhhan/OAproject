import React from 'react';

function InputFormat({ question }) {
  // Handle both old format (description field) and new format (separate input field)
  const description = question.description || '';
  let inputContent = null;

  if (question.input) {
    // New format: use the separate input field
    inputContent = question.input;
  } else if (description.includes('Input')) {
    // Old format: extract from description
    const inputIndex = description.indexOf('Input');
    const outputIndex = description.indexOf('Output');

    if (inputIndex !== -1) {
      inputContent = outputIndex !== -1
        ? description.substring(inputIndex, outputIndex).trim()
        : description.substring(inputIndex).trim();
    }
  }

  if (!inputContent) {
    return null; // No Input section found
  }

  return (
    <div className="mb-6">
      <h3 className="text-lg font-semibold mb-3 text-gray-800">Input Format</h3>
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <p className="text-gray-700 whitespace-pre-line leading-relaxed">{inputContent}</p>
      </div>
    </div>
  );
}

export default React.memo(InputFormat);
