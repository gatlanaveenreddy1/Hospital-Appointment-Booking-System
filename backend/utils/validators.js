const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_24_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const VALID_GENDERS = ['Male', 'Female', 'Other'];
const VALID_BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const VALID_DOCTOR_STATUSES = ['Available', 'On Leave', 'Unavailable'];
const VALID_APPOINTMENT_STATUSES = ['Pending', 'Approved', 'Completed', 'Cancelled'];
const VALID_PATIENT_STATUSES = ['Active', 'Inactive'];

function isNonEmptyString(val) {
  return typeof val === 'string' && val.trim().length > 0;
}

function isValidEmail(email) {
  return typeof email === 'string' && EMAIL_REGEX.test(email.trim());
}

function isValidIsoDate(dateStr) {
  if (typeof dateStr !== 'string' || !DATE_REGEX.test(dateStr.trim())) {
    return false;
  }
  const [y, m, d] = dateStr.trim().split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function isValidTime24(timeStr) {
  return typeof timeStr === 'string' && TIME_24_REGEX.test(timeStr.trim());
}

function parsePositiveInt(val) {
  const num = Number(val);
  return Number.isInteger(num) && num > 0 ? num : null;
}

module.exports = {
  VALID_GENDERS,
  VALID_BLOOD_GROUPS,
  VALID_DOCTOR_STATUSES,
  VALID_APPOINTMENT_STATUSES,
  VALID_PATIENT_STATUSES,
  isNonEmptyString,
  isValidEmail,
  isValidIsoDate,
  isValidTime24,
  parsePositiveInt
};
