// utils/istDate.js
// "Today" for the library is always the IST calendar date. Between 00:00 and 05:30 IST the UTC
// date is still yesterday, so never use new Date().toISOString().split('T')[0] for this.
const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function istDateString(date = new Date()) {
  return fmt.format(date); // en-CA formats as YYYY-MM-DD
}

module.exports = { istDateString };
