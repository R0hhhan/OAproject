import React from 'react';

function Constraints({ question }) {
  // Handle both old format (description field) and new format (separate Constraints field)
  const description = question.description || '';
  let constraintsContent = null;

  if (question.Constraints) {
    // New format: use the separate Constraints field
    constraintsContent = question.Constraints;
  } else if (description.includes('Constraints')) {
    // Old format: extract from description
    const constraintsIndex = description.indexOf('Constraints');
    const exampleIndex = description.indexOf('Example');

    if (constraintsIndex !== -1) {
      constraintsContent = exampleIndex !== -1
        ? description.substring(constraintsIndex, exampleIndex).trim()
        : description.substring(constraintsIndex).trim();
    }
  }

  if (!constraintsContent) {
    return null; // No Constraints section found
  }

  return (
    <div className="mb-6">
      <h3 className="text-lg font-semibold mb-3 text-gray-800">Constraints</h3>
      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
        <p className="text-gray-700 whitespace-pre-line leading-relaxed">{constraintsContent}</p>
      </div>
    </div>
  );
}

export default React.memo(Constraints);
