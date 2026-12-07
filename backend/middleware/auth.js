const jwt = require('jsonwebtoken');
const db = require('../database/db');

const JWT_SECRET = process.env.JWT_SECRET || 'medicare-hospital-dev-secret-change-in-prod';
const PATIENT_COOKIE_NAME = 'patient_token';
const ADMIN_COOKIE_NAME = 'admin_token';
const DOCTOR_COOKIE_NAME = 'doctor_token';

function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '8h' });
}

function extractToken(req, cookieName) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  if (req.cookies && req.cookies[cookieName]) {
    return req.cookies[cookieName];
  }
  return null;
}

function getCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 8 * 60 * 60 * 1000,
    path: '/'
  };
}

async function authenticatePatient(req, res, next) {
  try {
    const token = extractToken(req, PATIENT_COOKIE_NAME);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Please log in as a patient.' });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (err) {
      return res.status(401).json({ error: 'Invalid or expired session. Please log in again.' });
    }

    if (!decoded || decoded.role !== 'patient' || !Number.isInteger(decoded.id)) {
      return res.status(403).json({ error: 'Forbidden. Patient access required.' });
    }

    const patient = await db.get(
      `SELECT id, full_name, email, phone, date_of_birth, gender, blood_group, address, emergency_contact, status, created_at
       FROM patients
       WHERE id = ?`,
      [decoded.id]
    );

    if (!patient) {
      return res.status(401).json({ error: 'Patient account not found.' });
    }

    if (patient.status !== 'Active') {
      return res.status(403).json({ error: 'Patient account is inactive. Contact hospital administration.' });
    }

    req.patient = patient;
    return next();
  } catch (err) {
    return next(err);
  }
}

async function authenticateAdmin(req, res, next) {
  try {
    const token = extractToken(req, ADMIN_COOKIE_NAME);
    if (!token) {
      return res.status(401).json({ error: 'Administrator authentication required.' });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (err) {
      return res.status(401).json({ error: 'Invalid or expired admin session. Please log in again.' });
    }

    if (!decoded || decoded.role !== 'admin' || !Number.isInteger(decoded.id)) {
      return res.status(403).json({ error: 'Forbidden. Administrator privileges required.' });
    }

    const admin = await db.get(
      'SELECT id, full_name, email, role_title, created_at FROM admins WHERE id = ?',
      [decoded.id]
    );

    if (!admin) {
      return res.status(401).json({ error: 'Administrator account not found.' });
    }

    req.admin = admin;
    return next();
  } catch (err) {
    return next(err);
  }
}

async function authenticateDoctor(req, res, next) {
  try {
    const token = extractToken(req, DOCTOR_COOKIE_NAME);
    if (!token) {
      return res.status(401).json({ error: 'Doctor authentication required.' });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (err) {
      return res.status(401).json({ error: 'Invalid or expired doctor session. Please log in again.' });
    }

    if (!decoded || decoded.role !== 'doctor' || !Number.isInteger(decoded.id)) {
      return res.status(403).json({ error: 'Forbidden. Doctor access required.' });
    }

    const doctor = await db.get(
      `SELECT doc.id, doc.full_name, doc.email, doc.phone, doc.department_id,
              dept.name AS department_name, dept.floor AS department_floor,
              doc.specialization, doc.qualification, doc.experience_years,
              doc.consultation_fee, doc.available_days, doc.available_time_start,
              doc.available_time_end, doc.availability_status
       FROM doctors doc
       JOIN departments dept ON doc.department_id = dept.id
       WHERE doc.id = ?`,
      [decoded.id]
    );

    if (!doctor) {
      return res.status(401).json({ error: 'Doctor account not found.' });
    }

    req.doctor = doctor;
    return next();
  } catch (err) {
    return next(err);
  }
}

async function authenticateUserOrAdmin(req, res, next) {
  try {
    const bearer = extractToken(req, '__none__');
    const patientCookie = req.cookies ? req.cookies[PATIENT_COOKIE_NAME] : null;
    const adminCookie = req.cookies ? req.cookies[ADMIN_COOKIE_NAME] : null;

    const candidates = [bearer, patientCookie, adminCookie].filter(Boolean);
    if (candidates.length === 0) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    for (const token of candidates) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET);
        if (decoded && decoded.role === 'patient' && Number.isInteger(decoded.id)) {
          const patient = await db.get(
            'SELECT id, full_name, email, status FROM patients WHERE id = ? AND status = "Active"',
            [decoded.id]
          );
          if (patient) {
            req.patient = patient;
            req.authRole = 'patient';
            return next();
          }
        }
        if (decoded && decoded.role === 'admin' && Number.isInteger(decoded.id)) {
          const admin = await db.get(
            'SELECT id, full_name, email, role_title FROM admins WHERE id = ?',
            [decoded.id]
          );
          if (admin) {
            req.admin = admin;
            req.authRole = 'admin';
            return next();
          }
        }
      } catch (_err) {
        // Try next candidate token if available
      }
    }

    return res.status(401).json({ error: 'Invalid or expired session. Please log in.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  PATIENT_COOKIE_NAME,
  ADMIN_COOKIE_NAME,
  DOCTOR_COOKIE_NAME,
  signToken,
  getCookieOptions,
  authenticatePatient,
  authenticateAdmin,
  authenticateDoctor,
  authenticateUserOrAdmin
};
