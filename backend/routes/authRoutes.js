const express = require('express');
const bcrypt = require('../utils/password');
const db = require('../database/db');
const {
  PATIENT_COOKIE_NAME,
  ADMIN_COOKIE_NAME,
  DOCTOR_COOKIE_NAME,
  signToken,
  getCookieOptions
} = require('../middleware/auth');
const { getTodayIsoDate } = require('../utils/slots');
const {
  VALID_GENDERS,
  VALID_BLOOD_GROUPS,
  isValidEmail,
  isNonEmptyString,
  isValidIsoDate
} = require('../utils/validators');

const router = express.Router();

// POST /register/ - Register a new patient account
router.post('/register', async (req, res, next) => {
  try {
    const {
      full_name,
      email,
      password,
      phone,
      date_of_birth,
      gender,
      blood_group,
      address,
      emergency_contact
    } = req.body || {};

    if (!isNonEmptyString(full_name) || full_name.trim().length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (!isNonEmptyString(password) || password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    }
    if (!isNonEmptyString(phone) || phone.trim().length < 7) {
      return res.status(400).json({ error: 'Please provide a valid phone number.' });
    }
    if (!isValidIsoDate(date_of_birth) || date_of_birth.trim() > getTodayIsoDate()) {
      return res.status(400).json({ error: 'Please provide a valid past date of birth (YYYY-MM-DD).' });
    }
    if (!VALID_GENDERS.includes(gender)) {
      return res.status(400).json({ error: `Gender must be one of: ${VALID_GENDERS.join(', ')}.` });
    }

    const cleanBlood = blood_group ? String(blood_group).trim() : null;
    if (cleanBlood && !VALID_BLOOD_GROUPS.includes(cleanBlood)) {
      return res.status(400).json({ error: `Blood group must be one of: ${VALID_BLOOD_GROUPS.join(', ')}.` });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await db.get('SELECT id FROM patients WHERE LOWER(email) = ?', [normalizedEmail]);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email address already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await db.run(
      `INSERT INTO patients
        (full_name, email, password_hash, phone, date_of_birth, gender, blood_group, address, emergency_contact, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active')`,
      [
        full_name.trim(),
        normalizedEmail,
        passwordHash,
        phone.trim(),
        date_of_birth.trim(),
        gender,
        cleanBlood,
        typeof address === 'string' ? address.trim() : '',
        typeof emergency_contact === 'string' ? emergency_contact.trim() : ''
      ]
    );

    const safePatient = await db.get(
      `SELECT id, full_name, email, phone, date_of_birth, gender, blood_group, address, emergency_contact, status, created_at
       FROM patients
       WHERE id = ?`,
      [result.lastID]
    );

    const token = signToken({
      id: safePatient.id,
      email: safePatient.email,
      role: 'patient'
    });

    res.cookie(PATIENT_COOKIE_NAME, token, getCookieOptions());

    return res.status(201).json({
      message: 'Patient account registered successfully.',
      token,
      patient: safePatient
    });
  } catch (err) {
    return next(err);
  }
});

// POST /login/ - Patient login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    if (!isValidEmail(email) || !isNonEmptyString(password)) {
      return res.status(400).json({ error: 'Please provide a valid email address and password.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const patient = await db.get(
      `SELECT id, full_name, email, password_hash, phone, date_of_birth, gender, blood_group, address, emergency_contact, status, created_at
       FROM patients
       WHERE LOWER(email) = ?`,
      [normalizedEmail]
    );

    if (!patient) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const passwordMatch = await bcrypt.compare(password, patient.password_hash);
    if (!passwordMatch) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (patient.status !== 'Active') {
      return res.status(403).json({ error: 'Your patient account is currently inactive. Please contact hospital administration.' });
    }

    const token = signToken({
      id: patient.id,
      email: patient.email,
      role: 'patient'
    });

    res.cookie(PATIENT_COOKIE_NAME, token, getCookieOptions());

    const { password_hash: _removed, ...safePatient } = patient;
    return res.status(200).json({
      message: 'Login successful.',
      token,
      patient: safePatient
    });
  } catch (err) {
    return next(err);
  }
});

// POST /logout/ - Clears patient, doctor, and/or admin session cookies
router.post('/logout', async (req, res) => {
  const clearOpts = {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/'
  };

  const scope = req.body && req.body.role;
  if (scope === 'admin') {
    res.clearCookie(ADMIN_COOKIE_NAME, clearOpts);
  } else if (scope === 'patient') {
    res.clearCookie(PATIENT_COOKIE_NAME, clearOpts);
  } else if (scope === 'doctor') {
    res.clearCookie(DOCTOR_COOKIE_NAME, clearOpts);
  } else {
    res.clearCookie(PATIENT_COOKIE_NAME, clearOpts);
    res.clearCookie(ADMIN_COOKIE_NAME, clearOpts);
    res.clearCookie(DOCTOR_COOKIE_NAME, clearOpts);
  }

  return res.status(200).json({ message: 'Logged out successfully.' });
});

module.exports = router;
