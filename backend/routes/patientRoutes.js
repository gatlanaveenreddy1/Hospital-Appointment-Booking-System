const express = require('express');
const bcrypt = require('../utils/password');
const db = require('../database/db');
const { authenticatePatient } = require('../middleware/auth');
const { getTodayIsoDate } = require('../utils/slots');
const {
  VALID_GENDERS,
  VALID_BLOOD_GROUPS,
  isNonEmptyString,
  isValidIsoDate
} = require('../utils/validators');

const router = express.Router();

// GET /dashboard/ - Patient dashboard summary and upcoming appointments
router.get('/dashboard', authenticatePatient, async (req, res, next) => {
  try {
    const patientId = req.patient.id;
    const today = getTodayIsoDate();

    const statsRow = await db.get(
      `SELECT
         COUNT(*) AS total_appointments,
         SUM(CASE WHEN status IN ('Pending', 'Approved') AND appointment_date >= ? THEN 1 ELSE 0 END) AS upcoming_appointments,
         SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending_appointments,
         SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END) AS approved_appointments,
         SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed_appointments,
         SUM(CASE WHEN status = 'Cancelled' THEN 1 ELSE 0 END) AS cancelled_appointments
       FROM appointments
       WHERE patient_id = ?`,
      [today, patientId]
    );

    const doctorsRow = await db.get(
      `SELECT
         COUNT(*) AS total_doctors,
         SUM(CASE WHEN availability_status = 'Available' THEN 1 ELSE 0 END) AS available_doctors
       FROM doctors`
    );

    const departmentsRow = await db.get('SELECT COUNT(*) AS total_departments FROM departments');

    const upcomingAppointments = await db.all(
      `SELECT
         a.id,
         a.appointment_code,
         a.appointment_date,
         a.time_slot,
         a.reason,
         a.status,
         a.admin_notes,
         a.created_at,
         d.id AS doctor_id,
         d.full_name AS doctor_name,
         d.specialization,
         dept.id AS department_id,
         dept.name AS department_name,
         dept.floor AS department_floor
       FROM appointments a
       JOIN doctors d ON a.doctor_id = d.id
       JOIN departments dept ON a.department_id = dept.id
       WHERE a.patient_id = ?
         AND a.status IN ('Pending', 'Approved')
         AND a.appointment_date >= ?
       ORDER BY a.appointment_date ASC, a.time_slot ASC
       LIMIT 5`,
      [patientId, today]
    );

    const allAppointments = await db.all(
      `SELECT
         a.id,
         a.appointment_code,
         a.appointment_date,
         a.time_slot,
         a.reason,
         a.status,
         a.admin_notes,
         a.created_at,
         d.id AS doctor_id,
         d.full_name AS doctor_name,
         d.specialization,
         dept.id AS department_id,
         dept.name AS department_name,
         dept.floor AS department_floor
       FROM appointments a
       JOIN doctors d ON a.doctor_id = d.id
       JOIN departments dept ON a.department_id = dept.id
       WHERE a.patient_id = ?
       ORDER BY a.appointment_date DESC, a.id DESC`,
      [patientId]
    );

    return res.status(200).json({
      patient: req.patient,
      stats: {
        total_appointments: Number(statsRow.total_appointments || 0),
        upcoming_appointments: Number(statsRow.upcoming_appointments || 0),
        pending_appointments: Number(statsRow.pending_appointments || 0),
        approved_appointments: Number(statsRow.approved_appointments || 0),
        completed_appointments: Number(statsRow.completed_appointments || 0),
        cancelled_appointments: Number(statsRow.cancelled_appointments || 0),
        total_doctors: Number(doctorsRow.total_doctors || 0),
        available_doctors: Number(doctorsRow.available_doctors || 0),
        total_departments: Number(departmentsRow.total_departments || 0)
      },
      upcoming_appointments: upcomingAppointments,
      all_appointments: allAppointments
    });
  } catch (err) {
    return next(err);
  }
});

// GET /profile/ - Authenticated patient profile
router.get('/profile', authenticatePatient, async (req, res, next) => {
  try {
    const patient = await db.get(
      `SELECT id, full_name, email, phone, date_of_birth, gender, blood_group, address, emergency_contact, status, created_at, updated_at
       FROM patients
       WHERE id = ?`,
      [req.patient.id]
    );

    if (!patient) {
      return res.status(404).json({ error: 'Patient profile not found.' });
    }

    return res.status(200).json({ patient });
  } catch (err) {
    return next(err);
  }
});

// PUT /profile/ - Update authenticated patient profile (never trusts patient_id from body)
router.put('/profile', authenticatePatient, async (req, res, next) => {
  try {
    const patientId = req.patient.id;
    const {
      full_name,
      phone,
      date_of_birth,
      gender,
      blood_group,
      address,
      emergency_contact,
      current_password,
      new_password
    } = req.body || {};

    if (!isNonEmptyString(full_name) || full_name.trim().length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    }
    if (!isNonEmptyString(phone) || phone.trim().length < 7) {
      return res.status(400).json({ error: 'Please provide a valid phone number.' });
    }
    if (!isValidIsoDate(date_of_birth)) {
      return res.status(400).json({ error: 'Date of birth must be in YYYY-MM-DD format.' });
    }
    if (date_of_birth > getTodayIsoDate()) {
      return res.status(400).json({ error: 'Date of birth cannot be in the future.' });
    }
    if (!VALID_GENDERS.includes(gender)) {
      return res.status(400).json({ error: `Gender must be one of: ${VALID_GENDERS.join(', ')}.` });
    }

    const normalizedBloodGroup = blood_group ? String(blood_group).trim() : null;
    if (normalizedBloodGroup && !VALID_BLOOD_GROUPS.includes(normalizedBloodGroup)) {
      return res.status(400).json({ error: `Blood group must be one of: ${VALID_BLOOD_GROUPS.join(', ')}.` });
    }

    let updatedPasswordHash = null;
    if (isNonEmptyString(new_password) || isNonEmptyString(current_password)) {
      if (!isNonEmptyString(current_password) || !isNonEmptyString(new_password)) {
        return res.status(400).json({ error: 'Both current password and new password are required to change password.' });
      }
      if (new_password.length < 8) {
        return res.status(400).json({ error: 'New password must be at least 8 characters long.' });
      }
      const existing = await db.get('SELECT password_hash FROM patients WHERE id = ?', [patientId]);
      const matches = await bcrypt.compare(current_password, existing.password_hash);
      if (!matches) {
        return res.status(400).json({ error: 'Current password is incorrect.' });
      }
      updatedPasswordHash = await bcrypt.hash(new_password, 10);
    }

    if (updatedPasswordHash) {
      await db.run(
        `UPDATE patients
         SET full_name = ?,
             phone = ?,
             date_of_birth = ?,
             gender = ?,
             blood_group = ?,
             address = ?,
             emergency_contact = ?,
             password_hash = ?,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [
          full_name.trim(),
          phone.trim(),
          date_of_birth.trim(),
          gender,
          normalizedBloodGroup,
          typeof address === 'string' ? address.trim() : '',
          typeof emergency_contact === 'string' ? emergency_contact.trim() : '',
          updatedPasswordHash,
          patientId
        ]
      );
    } else {
      await db.run(
        `UPDATE patients
         SET full_name = ?,
             phone = ?,
             date_of_birth = ?,
             gender = ?,
             blood_group = ?,
             address = ?,
             emergency_contact = ?,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [
          full_name.trim(),
          phone.trim(),
          date_of_birth.trim(),
          gender,
          normalizedBloodGroup,
          typeof address === 'string' ? address.trim() : '',
          typeof emergency_contact === 'string' ? emergency_contact.trim() : '',
          patientId
        ]
      );
    }

    const updatedPatient = await db.get(
      `SELECT id, full_name, email, phone, date_of_birth, gender, blood_group, address, emergency_contact, status, created_at, updated_at
       FROM patients
       WHERE id = ?`,
      [patientId]
    );

    return res.status(200).json({
      message: 'Profile updated successfully.',
      patient: updatedPatient
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
