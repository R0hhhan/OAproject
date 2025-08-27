import React from 'react';

function OutputFormat({ question }) {
  // Handle both old format (description field) and new format (separate Output field)
  const description = question.description || '';
  let outputContent = null;

  if (question.Output) {
    // New format: use the separate Output field
    outputContent = question.Output;
  } else if (description.includes('Output')) {
    // Old format: extract from description
    const outputIndex = description.indexOf('Output');
    const constraintsIndex = description.indexOf('Constraints');

    if (outputIndex !== -1) {
      outputContent = constraintsIndex !== -1
        ? description.substring(outputIndex, constraintsIndex).trim()
        : description.substring(outputIndex).trim();
    }
  }

  if (!outputContent) {
    return null; // No Output section found
  }

  return (
    <div className="mb-6">
      <h3 className="text-lg font-semibold mb-3 text-gray-800">Output Format</h3>
      <div className="bg-green-50 border border-green-200 rounded-lg p-4">
        <p className="text-gray-700 whitespace-pre-line leading-relaxed">{outputContent}</p>
      </div>
    </div>
  );
}

export default React.memo(OutputFormat);
