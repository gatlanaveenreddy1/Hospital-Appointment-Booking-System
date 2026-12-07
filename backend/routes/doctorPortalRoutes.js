const express = require('express');
const bcrypt = require('../utils/password');
const db = require('../database/db');
const {
  DOCTOR_COOKIE_NAME,
  signToken,
  getCookieOptions,
  authenticateDoctor
} = require('../middleware/auth');
const {
  VALID_APPOINTMENT_STATUSES,
  isValidEmail,
  isNonEmptyString,
  parsePositiveInt
} = require('../utils/validators');

const router = express.Router();

// POST /doctor/login/ - Doctor authentication
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    if (!isValidEmail(email) || !isNonEmptyString(password)) {
      return res.status(400).json({ error: 'Please provide a valid doctor email and password.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const doctor = await db.get(
      `SELECT doc.id, doc.full_name, doc.email, doc.password_hash, doc.phone, doc.department_id,
              dept.name AS department_name, dept.floor AS department_floor,
              doc.specialization, doc.qualification, doc.experience_years,
              doc.consultation_fee, doc.available_days, doc.available_time_start,
              doc.available_time_end, doc.availability_status
       FROM doctors doc
       JOIN departments dept ON doc.department_id = dept.id
       WHERE LOWER(doc.email) = ?`,
      [normalizedEmail]
    );

    if (!doctor || !doctor.password_hash) {
      return res.status(401).json({ error: 'Invalid doctor credentials.' });
    }

    const passwordMatch = await bcrypt.compare(password, doctor.password_hash);
    if (!passwordMatch) {
      return res.status(401).json({ error: 'Invalid doctor credentials.' });
    }

    const token = signToken({
      id: doctor.id,
      email: doctor.email,
      role: 'doctor'
    });

    res.cookie(DOCTOR_COOKIE_NAME, token, getCookieOptions());

    const { password_hash: _removed, ...safeDoctor } = doctor;
    return res.status(200).json({
      message: 'Doctor login successful.',
      token,
      doctor: safeDoctor
    });
  } catch (err) {
    return next(err);
  }
});

// GET /doctor/dashboard/ - Authenticated doctor profile and appointment stats
router.get('/dashboard', authenticateDoctor, async (req, res, next) => {
  try {
    const stats = await db.get(
      `SELECT
         COUNT(*) AS total_appointments,
         SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending_appointments,
         SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END) AS approved_appointments,
         SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed_appointments,
         SUM(CASE WHEN status = 'Cancelled' THEN 1 ELSE 0 END) AS cancelled_appointments
       FROM appointments
       WHERE doctor_id = ?`,
      [req.doctor.id]
    );

    return res.status(200).json({
      doctor: req.doctor,
      stats: {
        total_appointments: Number(stats.total_appointments || 0),
        pending_appointments: Number(stats.pending_appointments || 0),
        approved_appointments: Number(stats.approved_appointments || 0),
        completed_appointments: Number(stats.completed_appointments || 0),
        cancelled_appointments: Number(stats.cancelled_appointments || 0)
      }
    });
  } catch (err) {
    return next(err);
  }
});

// GET /doctor/appointments/ - View only appointments assigned to the logged-in doctor
router.get('/appointments', authenticateDoctor, async (req, res, next) => {
  try {
    const { status, search } = req.query;
    const conditions = ['a.doctor_id = ?'];
    const params = [req.doctor.id];

    if (status && status !== 'All') {
      if (!VALID_APPOINTMENT_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Invalid appointment status filter.' });
      }
      conditions.push('a.status = ?');
      params.push(status);
    }

    if (search && String(search).trim()) {
      const term = `%${String(search).trim().toLowerCase()}%`;
      conditions.push('(LOWER(a.appointment_code) LIKE ? OR LOWER(p.full_name) LIKE ? OR LOWER(a.reason) LIKE ?)');
      params.push(term, term, term);
    }

    const appointments = await db.all(
      `SELECT
         a.id,
         a.appointment_code,
         a.appointment_date,
         a.time_slot,
         a.reason,
         a.status,
         a.admin_notes,
         a.created_at,
         p.id AS patient_id,
         p.full_name AS patient_name,
         p.phone AS patient_phone,
         p.gender AS patient_gender,
         p.blood_group AS patient_blood_group,
         dept.name AS department_name,
         dept.floor AS department_floor
       FROM appointments a
       JOIN patients p ON a.patient_id = p.id
       JOIN departments dept ON a.department_id = dept.id
       WHERE ${conditions.join(' AND ')}
       ORDER BY a.appointment_date ASC, a.time_slot ASC`,
      params
    );

    return res.status(200).json({ appointments });
  } catch (err) {
    return next(err);
  }
});

// PUT /doctor/appointments/:id/cancel/ - Only the assigned doctor can cancel an appointment
router.put('/appointments/:id/cancel', authenticateDoctor, async (req, res, next) => {
  try {
    const appointmentId = parsePositiveInt(req.params.id);
    if (!appointmentId) {
      return res.status(400).json({ error: 'Invalid appointment ID.' });
    }

    const existing = await db.get(
      'SELECT id, appointment_code, doctor_id, status, admin_notes FROM appointments WHERE id = ?',
      [appointmentId]
    );

    if (!existing) {
      return res.status(404).json({ error: 'Appointment not found.' });
    }

    if (existing.doctor_id !== req.doctor.id) {
      return res.status(403).json({ error: 'Forbidden. You can only cancel appointments assigned to you.' });
    }

    if (existing.status === 'Cancelled') {
      return res.status(400).json({ error: 'This appointment is already cancelled.' });
    }

    if (existing.status === 'Completed') {
      return res.status(400).json({ error: 'Completed appointments cannot be cancelled.' });
    }

    const rawReason = req.body && req.body.reason;
    if (!isNonEmptyString(rawReason) || rawReason.trim().length < 3) {
      return res.status(400).json({
        error: 'Administrative / cancellation notes are required (at least 3 characters) to cancel an appointment.'
      });
    }

    const reasonNote = `Cancelled by ${req.doctor.full_name}: ${rawReason.trim()}`;

    await db.run(
      `UPDATE appointments
       SET status = 'Cancelled',
           admin_notes = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND doctor_id = ?`,
      [reasonNote, appointmentId, req.doctor.id]
    );

    const updated = await db.get(
      `SELECT a.id, a.appointment_code, a.appointment_date, a.time_slot, a.reason, a.status, a.admin_notes,
              p.full_name AS patient_name
       FROM appointments a
       JOIN patients p ON a.patient_id = p.id
       WHERE a.id = ?`,
      [appointmentId]
    );

    return res.status(200).json({
      message: `Appointment ${updated.appointment_code} has been cancelled.`,
      appointment: updated
    });
  } catch (err) {
    return next(err);
  }
});

// PUT /doctor/appointments/:id/approve/ - Assigned doctor approves a pending appointment
router.put('/appointments/:id/approve', authenticateDoctor, async (req, res, next) => {
  try {
    const appointmentId = parsePositiveInt(req.params.id);
    if (!appointmentId) {
      return res.status(400).json({ error: 'Invalid appointment ID.' });
    }

    const existing = await db.get(
      'SELECT id, appointment_code, doctor_id, status FROM appointments WHERE id = ?',
      [appointmentId]
    );

    if (!existing) {
      return res.status(404).json({ error: 'Appointment not found.' });
    }

    if (existing.doctor_id !== req.doctor.id) {
      return res.status(403).json({ error: 'Forbidden. You can only approve appointments assigned to you.' });
    }

    if (existing.status !== 'Pending') {
      return res.status(400).json({ error: `Only Pending appointments can be approved (current status: ${existing.status}).` });
    }

    const rawNote = req.body && (req.body.notes ?? req.body.reason);
    if (!isNonEmptyString(rawNote) || rawNote.trim().length < 3) {
      return res.status(400).json({
        error: 'Administrative / approval notes are required (at least 3 characters) to approve an appointment.'
      });
    }

    const approvalNote = `Approved by ${req.doctor.full_name}: ${rawNote.trim()}`;

    await db.run(
      `UPDATE appointments
       SET status = 'Approved',
           admin_notes = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND doctor_id = ?`,
      [approvalNote, appointmentId, req.doctor.id]
    );

    const updated = await db.get(
      `SELECT a.id, a.appointment_code, a.appointment_date, a.time_slot, a.reason, a.status, a.admin_notes,
              p.full_name AS patient_name
       FROM appointments a
       JOIN patients p ON a.patient_id = p.id
       WHERE a.id = ?`,
      [appointmentId]
    );

    return res.status(200).json({
      message: `Appointment ${updated.appointment_code} approved.`,
      appointment: updated
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
