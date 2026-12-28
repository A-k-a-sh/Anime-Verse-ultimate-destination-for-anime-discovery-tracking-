/**
 * Escapes special regular expression metacharacters so user input is matched literally.
 * @param {string} value
 * @returns {string}
 */
const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = escapeRegex;
