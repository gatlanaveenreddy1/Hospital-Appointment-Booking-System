const express = require('express');
const db = require('../database/db');
const { authenticatePatient } = require('../middleware/auth');
const {
  generateTimeSlots,
  getWeekdayShort,
  isDoctorAvailableOnDate,
  getTodayIsoDate
} = require('../utils/slots');
const {
  VALID_APPOINTMENT_STATUSES,
  parsePositiveInt,
  isValidIsoDate,
  isNonEmptyString
} = require('../utils/validators');

const router = express.Router();

function generateAppointmentCode() {
  const year = new Date().getFullYear();
  const randomPart = Math.floor(1000 + Math.random() * 9000);
  const timePart = String(Date.now()).slice(-3);
  return `APT-${year}-${randomPart}${timePart}`;
}

// POST /appointments/ - Book an appointment for the authenticated patient
router.post('/appointments', authenticatePatient, async (req, res, next) => {
  try {
    // Never trust patient_id from request body; always use verified JWT patient ID
    const patientId = req.patient.id;
    const {
      department_id,
      doctor_id,
      appointment_date,
      time_slot,
      reason
    } = req.body || {};

    const parsedDoctorId = parsePositiveInt(doctor_id);
    const parsedDeptId = parsePositiveInt(department_id);

    if (!parsedDeptId) {
      return res.status(400).json({ error: 'Please select a valid department.' });
    }
    if (!parsedDoctorId) {
      return res.status(400).json({ error: 'Please select a valid doctor.' });
    }
    if (!isValidIsoDate(appointment_date)) {
      return res.status(400).json({ error: 'Please select a valid appointment date (YYYY-MM-DD).' });
    }

    const cleanDate = appointment_date.trim();
    const today = getTodayIsoDate();
    if (cleanDate < today) {
      return res.status(400).json({ error: 'Appointment date cannot be in the past.' });
    }

    if (!isNonEmptyString(time_slot)) {
      return res.status(400).json({ error: 'Please select an available time slot.' });
    }
    const cleanSlot = time_slot.trim();

    if (!isNonEmptyString(reason) || reason.trim().length < 5) {
      return res.status(400).json({ error: 'Please provide a reason for consultation (at least 5 characters).' });
    }
    if (reason.trim().length > 500) {
      return res.status(400).json({ error: 'Reason for consultation must be 500 characters or fewer.' });
    }

    // Prevent patient from booking again while they have an appointment waiting for doctor approval
    const pendingBooking = await db.get(
      `SELECT id, appointment_code, appointment_date, time_slot
       FROM appointments
       WHERE patient_id = ? AND status = 'Pending'
       ORDER BY id DESC
       LIMIT 1`,
      [patientId]
    );
    if (pendingBooking) {
      return res.status(409).json({
        error: `You already have an appointment (${pendingBooking.appointment_code} on ${pendingBooking.appointment_date} at ${pendingBooking.time_slot}) waiting for doctor approval. You cannot book again without doctor approval.`,
        pending_appointment: pendingBooking
      });
    }

    const department = await db.get('SELECT id, name FROM departments WHERE id = ?', [parsedDeptId]);
    if (!department) {
      return res.status(404).json({ error: 'Selected department does not exist.' });
    }

    const doctor = await db.get(
      `SELECT id, full_name, department_id, available_days, available_time_start, available_time_end, availability_status
       FROM doctors
       WHERE id = ?`,
      [parsedDoctorId]
    );
    if (!doctor) {
      return res.status(404).json({ error: 'Selected doctor does not exist.' });
    }

    if (doctor.department_id !== parsedDeptId) {
      return res.status(400).json({ error: 'Selected doctor does not belong to the chosen department.' });
    }

    if (doctor.availability_status !== 'Available') {
      return res.status(400).json({
        error: `${doctor.full_name} is currently marked as "${doctor.availability_status}" and cannot accept new bookings.`
      });
    }

    if (!isDoctorAvailableOnDate(doctor.available_days, cleanDate)) {
      const weekday = getWeekdayShort(cleanDate);
      return res.status(400).json({
        error: `${doctor.full_name} is not available on ${weekday}. Available days: ${doctor.available_days}.`
      });
    }

    const validSlots = generateTimeSlots(doctor.available_time_start, doctor.available_time_end, 30);
    if (!validSlots.includes(cleanSlot)) {
      return res.status(400).json({ error: 'Selected time slot is outside the doctor’s consultation hours.' });
    }

    // Prevent doctor time-slot conflict
    const doctorConflict = await db.get(
      `SELECT id FROM appointments
       WHERE doctor_id = ? AND appointment_date = ? AND time_slot = ? AND status != 'Cancelled'`,
      [parsedDoctorId, cleanDate, cleanSlot]
    );
    if (doctorConflict) {
      return res.status(409).json({
        error: `The ${cleanSlot} time slot on ${cleanDate} with ${doctor.full_name} is already booked. Please choose another slot.`
      });
    }

    // Prevent patient double-booking at the exact same date and time
    const patientConflict = await db.get(
      `SELECT id FROM appointments
       WHERE patient_id = ? AND appointment_date = ? AND time_slot = ? AND status != 'Cancelled'`,
      [patientId, cleanDate, cleanSlot]
    );
    if (patientConflict) {
      return res.status(409).json({
        error: `You already have an active appointment on ${cleanDate} at ${cleanSlot}.`
      });
    }

    const appointmentCode = generateAppointmentCode();
    const result = await db.run(
      `INSERT INTO appointments
        (appointment_code, patient_id, doctor_id, department_id, appointment_date, time_slot, reason, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending')`,
      [
        appointmentCode,
        patientId,
        parsedDoctorId,
        parsedDeptId,
        cleanDate,
        cleanSlot,
        reason.trim()
      ]
    );

    const createdAppointment = await db.get(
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
         d.consultation_fee,
         dept.id AS department_id,
         dept.name AS department_name,
         dept.floor AS department_floor
       FROM appointments a
       JOIN doctors d ON a.doctor_id = d.id
       JOIN departments dept ON a.department_id = dept.id
       WHERE a.id = ?`,
      [result.lastID]
    );

    return res.status(201).json({
      message: 'Appointment booked successfully.',
      appointment: createdAppointment
    });
  } catch (err) {
    return next(err);
  }
});

// GET /appointments/history/ - Return only appointments belonging to the authenticated patient
router.get('/appointments/history', authenticatePatient, async (req, res, next) => {
  try {
    const patientId = req.patient.id;
    const { status } = req.query;

    const params = [patientId];
    let statusFilterSql = '';

    if (status && status !== 'All') {
      if (!VALID_APPOINTMENT_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Invalid status filter.' });
      }
      statusFilterSql = 'AND a.status = ?';
      params.push(status);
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
         a.updated_at,
         d.id AS doctor_id,
         d.full_name AS doctor_name,
         d.specialization,
         d.consultation_fee,
         dept.id AS department_id,
         dept.name AS department_name,
         dept.floor AS department_floor
       FROM appointments a
       JOIN doctors d ON a.doctor_id = d.id
       JOIN departments dept ON a.department_id = dept.id
       WHERE a.patient_id = ?
       ${statusFilterSql}
       ORDER BY a.appointment_date DESC, a.id DESC`,
      params
    );

    return res.status(200).json({
      appointments,
      count: appointments.length
    });
  } catch (err) {
    return next(err);
  }
});

// PUT /appointments/:id/cancel/ - Allow authenticated patient to cancel their own active booking
router.put('/appointments/:id/cancel', authenticatePatient, async (req, res, next) => {
  try {
    const appointmentId = parsePositiveInt(req.params.id);
    if (!appointmentId) {
      return res.status(400).json({ error: 'Invalid appointment ID.' });
    }

    const existing = await db.get(
      'SELECT id, appointment_code, patient_id, doctor_id, appointment_date, time_slot, status FROM appointments WHERE id = ?',
      [appointmentId]
    );

    if (!existing) {
      return res.status(404).json({ error: 'Appointment not found.' });
    }

    if (existing.patient_id !== req.patient.id) {
      return res.status(403).json({ error: 'Forbidden. You can only cancel your own appointments.' });
    }

    if (existing.status !== 'Pending' && existing.status !== 'Approved') {
      return res.status(400).json({
        error: `Only Pending or Approved appointments can be cancelled (current status: ${existing.status}).`
      });
    }

    const rawReason = req.body && req.body.reason;
    if (!isNonEmptyString(rawReason) || rawReason.trim().length < 3) {
      return res.status(400).json({
        error: 'Please provide a cancellation reason (at least 3 characters).'
      });
    }

    const note = `Cancelled by patient: ${rawReason.trim()}`;
    await db.run(
      `UPDATE appointments
       SET status = 'Cancelled',
           admin_notes = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND patient_id = ?`,
      [note, appointmentId, req.patient.id]
    );

    const updated = await db.get(
      `SELECT id, appointment_code, appointment_date, time_slot, status, admin_notes
       FROM appointments
       WHERE id = ?`,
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

module.exports = router;
