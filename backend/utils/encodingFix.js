/**
 * Fix Thai filename double-encoding issue
 * The corruption happens when: Thai UTF-8 -> stored as Latin1 (corruption) -> read as UTF-8 (double-encoded)
 * To fix: treat the string as binary Latin1 bytes, then encode back to proper UTF-8
 */
function fixThaiFilename(filename) {
  if (!filename || typeof filename !== 'string') return filename;
  try {
    // Check if filename has the corruption pattern (contains à¸ pattern)
    if (filename.includes('à¸') || filename.includes('à¹')) {
      // Convert corrupted string back to proper Thai
      const buf = Buffer.from(filename, 'latin1');
      const fixed = buf.toString('utf8');
      // Verify it looks like Thai (contains Thai Unicode range)
      if (/[฀-๿]/.test(fixed)) {
        return fixed;
      }
    }
  } catch (e) {
    // Ignore errors, return original
  }
  return filename;
}

function fixDocumentsArray(docs) {
  if (!Array.isArray(docs)) return docs;
  return docs.map(doc => ({
    ...doc,
    originalName: fixThaiFilename(doc.originalName)
  }));
}

module.exports = { fixThaiFilename, fixDocumentsArray };