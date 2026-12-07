const express = require('express');
const bcrypt = require('../utils/password');
const db = require('../database/db');
const {
  ADMIN_COOKIE_NAME,
  signToken,
  getCookieOptions,
  authenticateAdmin
} = require('../middleware/auth');
const { parseTimeToMinutes, getTodayIsoDate } = require('../utils/slots');
const {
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
} = require('../utils/validators');

const router = express.Router();

// POST /admin/login/ - Admin authentication
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    if (!isValidEmail(email) || !isNonEmptyString(password)) {
      return res.status(400).json({ error: 'Please provide a valid admin email and password.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const admin = await db.get(
      'SELECT id, full_name, email, password_hash, role_title, created_at FROM admins WHERE LOWER(email) = ?',
      [normalizedEmail]
    );

    if (!admin) {
      return res.status(401).json({ error: 'Invalid admin credentials.' });
    }

    const passwordMatch = await bcrypt.compare(password, admin.password_hash);
    if (!passwordMatch) {
      return res.status(401).json({ error: 'Invalid admin credentials.' });
    }

    const token = signToken({
      id: admin.id,
      email: admin.email,
      role: 'admin'
    });

    res.cookie(ADMIN_COOKIE_NAME, token, getCookieOptions());

    const { password_hash: _removed, ...safeAdmin } = admin;
    return res.status(200).json({
      message: 'Admin login successful.',
      token,
      admin: safeAdmin
    });
  } catch (err) {
    return next(err);
  }
});

// GET /admin/dashboard/ - Admin summary metrics
router.get('/dashboard', authenticateAdmin, async (req, res, next) => {
  try {
    const patientStats = await db.get(
      `SELECT
         COUNT(*) AS total_patients,
         SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) AS active_patients
       FROM patients`
    );

    const doctorStats = await db.get(
      `SELECT
         COUNT(*) AS total_doctors,
         SUM(CASE WHEN availability_status = 'Available' THEN 1 ELSE 0 END) AS available_doctors
       FROM doctors`
    );

    const appointmentStats = await db.get(
      `SELECT
         COUNT(*) AS total_appointments,
         SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending_appointments,
         SUM(CASE WHEN status = 'Approved' THEN 1 ELSE 0 END) AS approved_appointments,
         SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed_appointments,
         SUM(CASE WHEN status = 'Cancelled' THEN 1 ELSE 0 END) AS cancelled_appointments
       FROM appointments`
    );

    const departmentStats = await db.get('SELECT COUNT(*) AS total_departments FROM departments');

    return res.status(200).json({
      admin: req.admin,
      stats: {
        total_patients: Number(patientStats.total_patients || 0),
        active_patients: Number(patientStats.active_patients || 0),
        total_doctors: Number(doctorStats.total_doctors || 0),
        available_doctors: Number(doctorStats.available_doctors || 0),
        total_appointments: Number(appointmentStats.total_appointments || 0),
        pending_appointments: Number(appointmentStats.pending_appointments || 0),
        approved_appointments: Number(appointmentStats.approved_appointments || 0),
        completed_appointments: Number(appointmentStats.completed_appointments || 0),
        cancelled_appointments: Number(appointmentStats.cancelled_appointments || 0),
        total_departments: Number(departmentStats.total_departments || 0)
      }
    });
  } catch (err) {
    return next(err);
  }
});

// GET /admin/patients/ - View registered patients (without password_hash)
router.get('/patients', authenticateAdmin, async (req, res, next) => {
  try {
    const { search, status } = req.query;
    const conditions = [];
    const params = [];

    if (status && status !== 'All') {
      if (!VALID_PATIENT_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Invalid patient status filter.' });
      }
      conditions.push('p.status = ?');
      params.push(status);
    }

    if (search && String(search).trim()) {
      const term = `%${String(search).trim().toLowerCase()}%`;
      conditions.push('(LOWER(p.full_name) LIKE ? OR LOWER(p.email) LIKE ? OR LOWER(p.phone) LIKE ?)');
      params.push(term, term, term);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const patients = await db.all(
      `SELECT
         p.id,
         p.full_name,
         p.email,
         p.phone,
         p.date_of_birth,
         p.gender,
         p.blood_group,
         p.address,
         p.emergency_contact,
         p.status,
         p.created_at,
         p.updated_at,
         COUNT(a.id) AS appointment_count
       FROM patients p
       LEFT JOIN appointments a ON a.patient_id = p.id
       ${whereClause}
       GROUP BY p.id
       ORDER BY p.id DESC`,
      params
    );

    return res.status(200).json({ patients });
  } catch (err) {
    return next(err);
  }
});

// POST /admin/patients/ - Admin creates a registered patient record
router.post('/patients', authenticateAdmin, async (req, res, next) => {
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
      emergency_contact,
      status
    } = req.body || {};

    if (!isNonEmptyString(full_name) || full_name.trim().length < 2) {
      return res.status(400).json({ error: 'Patient full name must be at least 2 characters.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (!isNonEmptyString(password) || password.length < 8) {
      return res.status(400).json({ error: 'Initial password must be at least 8 characters.' });
    }
    if (!isNonEmptyString(phone) || phone.trim().length < 7) {
      return res.status(400).json({ error: 'Please provide a valid phone number.' });
    }
    if (!isValidIsoDate(date_of_birth) || date_of_birth > getTodayIsoDate()) {
      return res.status(400).json({ error: 'Please provide a valid past date of birth (YYYY-MM-DD).' });
    }
    if (!VALID_GENDERS.includes(gender)) {
      return res.status(400).json({ error: `Gender must be one of: ${VALID_GENDERS.join(', ')}.` });
    }

    const cleanBlood = blood_group ? String(blood_group).trim() : null;
    if (cleanBlood && !VALID_BLOOD_GROUPS.includes(cleanBlood)) {
      return res.status(400).json({ error: `Blood group must be one of: ${VALID_BLOOD_GROUPS.join(', ')}.` });
    }

    const cleanStatus = status || 'Active';
    if (!VALID_PATIENT_STATUSES.includes(cleanStatus)) {
      return res.status(400).json({ error: `Status must be one of: ${VALID_PATIENT_STATUSES.join(', ')}.` });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await db.get('SELECT id FROM patients WHERE LOWER(email) = ?', [normalizedEmail]);
    if (existing) {
      return res.status(409).json({ error: 'A patient with this email address already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await db.run(
      `INSERT INTO patients
        (full_name, email, password_hash, phone, date_of_birth, gender, blood_group, address, emergency_contact, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        full_name.trim(),
        normalizedEmail,
        passwordHash,
        phone.trim(),
        date_of_birth.trim(),
        gender,
        cleanBlood,
        typeof address === 'string' ? address.trim() : '',
        typeof emergency_contact === 'string' ? emergency_contact.trim() : '',
        cleanStatus
      ]
    );

    const created = await db.get(
      `SELECT id, full_name, email, phone, date_of_birth, gender, blood_group, address, emergency_contact, status, created_at
       FROM patients WHERE id = ?`,
      [result.lastID]
    );

    return res.status(201).json({
      message: 'Patient record created successfully.',
      patient: created
    });
  } catch (err) {
    return next(err);
  }
});

// PUT /admin/patients/:id/ - Admin updates patient record
router.put('/patients/:id', authenticateAdmin, async (req, res, next) => {
  try {
    const patientId = parsePositiveInt(req.params.id);
    if (!patientId) {
      return res.status(400).json({ error: 'Invalid patient ID.' });
    }

    const existing = await db.get('SELECT id FROM patients WHERE id = ?', [patientId]);
    if (!existing) {
      return res.status(404).json({ error: 'Patient record not found.' });
    }

    const {
      full_name,
      phone,
      date_of_birth,
      gender,
      blood_group,
      address,
      emergency_contact,
      status
    } = req.body || {};

    if (!isNonEmptyString(full_name) || full_name.trim().length < 2) {
      return res.status(400).json({ error: 'Patient full name must be at least 2 characters.' });
    }
    if (!isNonEmptyString(phone) || phone.trim().length < 7) {
      return res.status(400).json({ error: 'Please provide a valid phone number.' });
    }
    if (!isValidIsoDate(date_of_birth) || date_of_birth > getTodayIsoDate()) {
      return res.status(400).json({ error: 'Please provide a valid past date of birth (YYYY-MM-DD).' });
    }
    if (!VALID_GENDERS.includes(gender)) {
      return res.status(400).json({ error: `Gender must be one of: ${VALID_GENDERS.join(', ')}.` });
    }

    const cleanBlood = blood_group ? String(blood_group).trim() : null;
    if (cleanBlood && !VALID_BLOOD_GROUPS.includes(cleanBlood)) {
      return res.status(400).json({ error: `Blood group must be one of: ${VALID_BLOOD_GROUPS.join(', ')}.` });
    }

    if (!VALID_PATIENT_STATUSES.includes(status)) {
      return res.status(400).json({ error: `Status must be one of: ${VALID_PATIENT_STATUSES.join(', ')}.` });
    }

    await db.run(
      `UPDATE patients
       SET full_name = ?,
           phone = ?,
           date_of_birth = ?,
           gender = ?,
           blood_group = ?,
           address = ?,
           emergency_contact = ?,
           status = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        full_name.trim(),
        phone.trim(),
        date_of_birth.trim(),
        gender,
        cleanBlood,
        typeof address === 'string' ? address.trim() : '',
        typeof emergency_contact === 'string' ? emergency_contact.trim() : '',
        status,
        patientId
      ]
    );

    const updated = await db.get(
      `SELECT id, full_name, email, phone, date_of_birth, gender, blood_group, address, emergency_contact, status, created_at, updated_at
       FROM patients WHERE id = ?`,
      [patientId]
    );

    return res.status(200).json({
      message: 'Patient record updated successfully.',
      patient: updated
    });
  } catch (err) {
    return next(err);
  }
});

// DELETE /admin/patients/:id/ - Admin deletes patient record
router.delete('/patients/:id', authenticateAdmin, async (req, res, next) => {
  try {
    const patientId = parsePositiveInt(req.params.id);
    if (!patientId) {
      return res.status(400).json({ error: 'Invalid patient ID.' });
    }

    const existing = await db.get('SELECT id, full_name FROM patients WHERE id = ?', [patientId]);
    if (!existing) {
      return res.status(404).json({ error: 'Patient record not found.' });
    }

    await db.run('DELETE FROM patients WHERE id = ?', [patientId]);
    return res.status(200).json({ message: `Patient record for ${existing.full_name} deleted.` });
  } catch (err) {
    return next(err);
  }
});

// GET /admin/appointments/ - View all appointments
router.get('/appointments', authenticateAdmin, async (req, res, next) => {
  try {
    const { status, search } = req.query;
    const conditions = [];
    const params = [];

    if (status && status !== 'All') {
      if (!VALID_APPOINTMENT_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Invalid appointment status filter.' });
      }
      conditions.push('a.status = ?');
      params.push(status);
    }

    if (search && String(search).trim()) {
      const term = `%${String(search).trim().toLowerCase()}%`;
      conditions.push(
        '(LOWER(a.appointment_code) LIKE ? OR LOWER(p.full_name) LIKE ? OR LOWER(d.full_name) LIKE ? OR LOWER(dept.name) LIKE ?)'
      );
      params.push(term, term, term, term);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const appointments = await db.all(
      `SELECT
         a.id,
         a.appointment_code,
         a.patient_id,
         p.full_name AS patient_name,
         p.email AS patient_email,
         p.phone AS patient_phone,
         a.doctor_id,
         d.full_name AS doctor_name,
         d.specialization,
         a.department_id,
         dept.name AS department_name,
         a.appointment_date,
         a.time_slot,
         a.reason,
         a.status,
         a.admin_notes,
         a.created_at,
         a.updated_at
       FROM appointments a
       JOIN patients p ON a.patient_id = p.id
       JOIN doctors d ON a.doctor_id = d.id
       JOIN departments dept ON a.department_id = dept.id
       ${whereClause}
       ORDER BY a.appointment_date DESC, a.id DESC`,
      params
    );

    return res.status(200).json({ appointments });
  } catch (err) {
    return next(err);
  }
});

// PUT /admin/appointments/:id/ - Approve, cancel, complete, or update appointment status (requires administrative notes)
router.put('/appointments/:id', authenticateAdmin, async (req, res, next) => {
  try {
    const appointmentId = parsePositiveInt(req.params.id);
    if (!appointmentId) {
      return res.status(400).json({ error: 'Invalid appointment ID.' });
    }

    const existing = await db.get(
      'SELECT id, doctor_id, appointment_date, time_slot, status, admin_notes FROM appointments WHERE id = ?',
      [appointmentId]
    );
    if (!existing) {
      return res.status(404).json({ error: 'Appointment not found.' });
    }

    const { status, admin_notes } = req.body || {};
    if (!VALID_APPOINTMENT_STATUSES.includes(status)) {
      return res.status(400).json({
        error: `Status must be one of: ${VALID_APPOINTMENT_STATUSES.join(', ')}.`
      });
    }

    if (!isNonEmptyString(admin_notes) || admin_notes.trim().length < 3) {
      return res.status(400).json({
        error: 'Administrative notes are required (at least 3 characters) to approve, cancel, or update an appointment.'
      });
    }

    // If reactivating a previously Cancelled appointment, check slot conflict
    if (existing.status === 'Cancelled' && status !== 'Cancelled') {
      const conflict = await db.get(
        `SELECT id FROM appointments
         WHERE doctor_id = ? AND appointment_date = ? AND time_slot = ? AND status != 'Cancelled' AND id != ?`,
        [existing.doctor_id, existing.appointment_date, existing.time_slot, appointmentId]
      );
      if (conflict) {
        return res.status(409).json({
          error: 'Cannot reactivate this appointment because another active booking now occupies that time slot.'
        });
      }
    }

    const updatedNotes = admin_notes.trim();

    await db.run(
      `UPDATE appointments
       SET status = ?,
           admin_notes = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [status, updatedNotes, appointmentId]
    );

    const updated = await db.get(
      `SELECT
         a.id,
         a.appointment_code,
         a.patient_id,
         p.full_name AS patient_name,
         p.email AS patient_email,
         a.doctor_id,
         d.full_name AS doctor_name,
         a.department_id,
         dept.name AS department_name,
         a.appointment_date,
         a.time_slot,
         a.reason,
         a.status,
         a.admin_notes,
         a.updated_at
       FROM appointments a
       JOIN patients p ON a.patient_id = p.id
       JOIN doctors d ON a.doctor_id = d.id
       JOIN departments dept ON a.department_id = dept.id
       WHERE a.id = ?`,
      [appointmentId]
    );

    return res.status(200).json({
      message: `Appointment ${updated.appointment_code} updated to ${status}.`,
      appointment: updated
    });
  } catch (err) {
    return next(err);
  }
});

// DELETE /admin/appointments/:id/ - Admin deletes an appointment record
router.delete('/appointments/:id', authenticateAdmin, async (req, res, next) => {
  try {
    const appointmentId = parsePositiveInt(req.params.id);
    if (!appointmentId) {
      return res.status(400).json({ error: 'Invalid appointment ID.' });
    }

    const existing = await db.get(
      'SELECT id, appointment_code FROM appointments WHERE id = ?',
      [appointmentId]
    );
    if (!existing) {
      return res.status(404).json({ error: 'Appointment not found.' });
    }

    await db.run('DELETE FROM appointments WHERE id = ?', [appointmentId]);
    return res.status(200).json({
      message: `Appointment ${existing.appointment_code} deleted successfully.`
    });
  } catch (err) {
    return next(err);
  }
});

// Shared validator for doctor creation and update
function validateDoctorPayload(body) {
  const {
    full_name,
    email,
    phone,
    department_id,
    specialization,
    qualification,
    experience_years,
    consultation_fee,
    available_days,
    available_time_start,
    available_time_end,
    availability_status,
    bio
  } = body || {};

  if (!isNonEmptyString(full_name) || full_name.trim().length < 2) {
    return { error: 'Doctor full name must be at least 2 characters.' };
  }
  if (!isValidEmail(email)) {
    return { error: 'Please provide a valid doctor email address.' };
  }
  if (!isNonEmptyString(phone) || phone.trim().length < 7) {
    return { error: 'Please provide a valid doctor phone number.' };
  }
  const deptId = parsePositiveInt(department_id);
  if (!deptId) {
    return { error: 'Please select a valid department.' };
  }
  if (!isNonEmptyString(specialization)) {
    return { error: 'Specialization is required.' };
  }
  if (!isNonEmptyString(qualification)) {
    return { error: 'Qualification is required.' };
  }

  const exp = Number(experience_years ?? 0);
  if (!Number.isFinite(exp) || exp < 0 || !Number.isInteger(exp)) {
    return { error: 'Experience years must be a non-negative integer.' };
  }

  const fee = Number(consultation_fee ?? 0);
  if (!Number.isFinite(fee) || fee < 0) {
    return { error: 'Consultation fee must be a non-negative number.' };
  }

  if (!isNonEmptyString(available_days)) {
    return { error: 'Available days are required (e.g. Mon, Tue, Wed).' };
  }

  const startTime = (available_time_start || '09:00').trim();
  const endTime = (available_time_end || '17:00').trim();
  if (!isValidTime24(startTime) || !isValidTime24(endTime)) {
    return { error: 'Available start and end times must be in HH:MM 24-hour format.' };
  }
  if (parseTimeToMinutes(endTime) <= parseTimeToMinutes(startTime)) {
    return { error: 'Available end time must be later than start time.' };
  }

  const statusVal = availability_status || 'Available';
  if (!VALID_DOCTOR_STATUSES.includes(statusVal)) {
    return { error: `Availability status must be one of: ${VALID_DOCTOR_STATUSES.join(', ')}.` };
  }

  return {
    data: {
      full_name: full_name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      department_id: deptId,
      specialization: specialization.trim(),
      qualification: qualification.trim(),
      experience_years: exp,
      consultation_fee: fee,
      available_days: available_days.trim(),
      available_time_start: startTime,
      available_time_end: endTime,
      availability_status: statusVal,
      bio: typeof bio === 'string' ? bio.trim() : ''
    }
  };
}

// POST /admin/doctors/ - Add a new doctor
router.post('/doctors', authenticateAdmin, async (req, res, next) => {
  try {
    const validated = validateDoctorPayload(req.body);
    if (validated.error) {
      return res.status(400).json({ error: validated.error });
    }
    const d = validated.data;

    const dept = await db.get('SELECT id FROM departments WHERE id = ?', [d.department_id]);
    if (!dept) {
      return res.status(404).json({ error: 'Selected department does not exist.' });
    }

    const duplicateEmail = await db.get('SELECT id FROM doctors WHERE LOWER(email) = ?', [d.email]);
    if (duplicateEmail) {
      return res.status(409).json({ error: 'A doctor with this email already exists.' });
    }

    const initialPassword =
      req.body && typeof req.body.password === 'string' && req.body.password.length >= 8
        ? req.body.password
        : 'Doctor@1234';
    const passwordHash = await bcrypt.hash(initialPassword, 10);

    const result = await db.run(
      `INSERT INTO doctors
        (full_name, email, password_hash, phone, department_id, specialization, qualification, experience_years, consultation_fee, available_days, available_time_start, available_time_end, availability_status, bio)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        d.full_name,
        d.email,
        passwordHash,
        d.phone,
        d.department_id,
        d.specialization,
        d.qualification,
        d.experience_years,
        d.consultation_fee,
        d.available_days,
        d.available_time_start,
        d.available_time_end,
        d.availability_status,
        d.bio
      ]
    );

    const created = await db.get(
      `SELECT doc.id, doc.full_name, doc.email, doc.phone, doc.department_id, doc.specialization,
              doc.qualification, doc.experience_years, doc.consultation_fee, doc.available_days,
              doc.available_time_start, doc.available_time_end, doc.availability_status, doc.bio,
              dept.name AS department_name, dept.floor AS department_floor
       FROM doctors doc
       JOIN departments dept ON doc.department_id = dept.id
       WHERE doc.id = ?`,
      [result.lastID]
    );

    return res.status(201).json({
      message: `${created.full_name} added successfully.`,
      doctor: created
    });
  } catch (err) {
    return next(err);
  }
});

// PUT /admin/doctors/:id/ - Update an existing doctor
router.put('/doctors/:id', authenticateAdmin, async (req, res, next) => {
  try {
    const doctorId = parsePositiveInt(req.params.id);
    if (!doctorId) {
      return res.status(400).json({ error: 'Invalid doctor ID.' });
    }

    const existing = await db.get('SELECT id FROM doctors WHERE id = ?', [doctorId]);
    if (!existing) {
      return res.status(404).json({ error: 'Doctor not found.' });
    }

    const validated = validateDoctorPayload(req.body);
    if (validated.error) {
      return res.status(400).json({ error: validated.error });
    }
    const d = validated.data;

    const dept = await db.get('SELECT id FROM departments WHERE id = ?', [d.department_id]);
    if (!dept) {
      return res.status(404).json({ error: 'Selected department does not exist.' });
    }

    const duplicateEmail = await db.get(
      'SELECT id FROM doctors WHERE LOWER(email) = ? AND id != ?',
      [d.email, doctorId]
    );
    if (duplicateEmail) {
      return res.status(409).json({ error: 'Another doctor is already using this email address.' });
    }

    await db.run(
      `UPDATE doctors
       SET full_name = ?,
           email = ?,
           phone = ?,
           department_id = ?,
           specialization = ?,
           qualification = ?,
           experience_years = ?,
           consultation_fee = ?,
           available_days = ?,
           available_time_start = ?,
           available_time_end = ?,
           availability_status = ?,
           bio = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        d.full_name,
        d.email,
        d.phone,
        d.department_id,
        d.specialization,
        d.qualification,
        d.experience_years,
        d.consultation_fee,
        d.available_days,
        d.available_time_start,
        d.available_time_end,
        d.availability_status,
        d.bio,
        doctorId
      ]
    );

    const updated = await db.get(
      `SELECT doc.id, doc.full_name, doc.email, doc.phone, doc.department_id, doc.specialization,
              doc.qualification, doc.experience_years, doc.consultation_fee, doc.available_days,
              doc.available_time_start, doc.available_time_end, doc.availability_status, doc.bio,
              dept.name AS department_name, dept.floor AS department_floor
       FROM doctors doc
       JOIN departments dept ON doc.department_id = dept.id
       WHERE doc.id = ?`,
      [doctorId]
    );

    return res.status(200).json({
      message: `${updated.full_name} updated successfully.`,
      doctor: updated
    });
  } catch (err) {
    return next(err);
  }
});

// DELETE /admin/doctors/:id/ - Delete a doctor
router.delete('/doctors/:id', authenticateAdmin, async (req, res, next) => {
  try {
    const doctorId = parsePositiveInt(req.params.id);
    if (!doctorId) {
      return res.status(400).json({ error: 'Invalid doctor ID.' });
    }

    const existing = await db.get('SELECT id, full_name FROM doctors WHERE id = ?', [doctorId]);
    if (!existing) {
      return res.status(404).json({ error: 'Doctor not found.' });
    }

    await db.run('DELETE FROM doctors WHERE id = ?', [doctorId]);

    return res.status(200).json({
      message: `${existing.full_name} deleted successfully.`
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
