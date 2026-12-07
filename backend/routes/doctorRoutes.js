const express = require('express');
const db = require('../database/db');
const { authenticateUserOrAdmin } = require('../middleware/auth');
const {
  generateTimeSlots,
  getWeekdayShort,
  isDoctorAvailableOnDate
} = require('../utils/slots');
const { parsePositiveInt, isValidIsoDate } = require('../utils/validators');

const router = express.Router();

// GET /departments/ - List all hospital departments
router.get('/departments', authenticateUserOrAdmin, async (_req, res, next) => {
  try {
    const departments = await db.all(
      `SELECT d.id, d.name, d.description, d.floor,
              COUNT(doc.id) AS doctor_count
       FROM departments d
       LEFT JOIN doctors doc ON doc.department_id = d.id
       GROUP BY d.id
       ORDER BY d.name ASC`
    );
    return res.status(200).json({ departments });
  } catch (err) {
    return next(err);
  }
});

// GET /doctors/ - List all doctors with optional filters
router.get('/doctors', authenticateUserOrAdmin, async (req, res, next) => {
  try {
    const { department_id, availability, search } = req.query;
    const conditions = [];
    const params = [];

    if (department_id) {
      const deptId = parsePositiveInt(department_id);
      if (!deptId) {
        return res.status(400).json({ error: 'Invalid department_id filter.' });
      }
      conditions.push('doc.department_id = ?');
      params.push(deptId);
    }

    if (availability && availability !== 'All') {
      conditions.push('doc.availability_status = ?');
      params.push(String(availability).trim());
    }

    if (search && String(search).trim()) {
      const term = `%${String(search).trim().toLowerCase()}%`;
      conditions.push('(LOWER(doc.full_name) LIKE ? OR LOWER(doc.specialization) LIKE ? OR LOWER(dept.name) LIKE ?)');
      params.push(term, term, term);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const doctors = await db.all(
      `SELECT
         doc.id,
         doc.full_name,
         doc.email,
         doc.phone,
         doc.department_id,
         dept.name AS department_name,
         dept.floor AS department_floor,
         doc.specialization,
         doc.qualification,
         doc.experience_years,
         doc.consultation_fee,
         doc.available_days,
         doc.available_time_start,
         doc.available_time_end,
         doc.availability_status,
         doc.bio
       FROM doctors doc
       JOIN departments dept ON doc.department_id = dept.id
       ${whereClause}
       ORDER BY dept.name ASC, doc.full_name ASC`,
      params
    );

    const enriched = doctors.map((doc) => ({
      ...doc,
      default_slots: generateTimeSlots(doc.available_time_start, doc.available_time_end, 30)
    }));

    return res.status(200).json({ doctors: enriched });
  } catch (err) {
    return next(err);
  }
});

// GET /doctors/:id/ - Get single doctor details and optionally slot availability for a ?date=YYYY-MM-DD
router.get('/doctors/:id', authenticateUserOrAdmin, async (req, res, next) => {
  try {
    const doctorId = parsePositiveInt(req.params.id);
    if (!doctorId) {
      return res.status(400).json({ error: 'Invalid doctor ID.' });
    }

    const doctor = await db.get(
      `SELECT
         doc.id,
         doc.full_name,
         doc.email,
         doc.phone,
         doc.department_id,
         dept.name AS department_name,
         dept.description AS department_description,
         dept.floor AS department_floor,
         doc.specialization,
         doc.qualification,
         doc.experience_years,
         doc.consultation_fee,
         doc.available_days,
         doc.available_time_start,
         doc.available_time_end,
         doc.availability_status,
         doc.bio
       FROM doctors doc
       JOIN departments dept ON doc.department_id = dept.id
       WHERE doc.id = ?`,
      [doctorId]
    );

    if (!doctor) {
      return res.status(404).json({ error: 'Doctor not found.' });
    }

    const allSlots = generateTimeSlots(doctor.available_time_start, doctor.available_time_end, 30);
    const responsePayload = {
      doctor: {
        ...doctor,
        default_slots: allSlots
      }
    };

    if (req.query.date) {
      const dateStr = String(req.query.date).trim();
      if (!isValidIsoDate(dateStr)) {
        return res.status(400).json({ error: 'Date parameter must be in YYYY-MM-DD format.' });
      }

      const dayAvailable = isDoctorAvailableOnDate(doctor.available_days, dateStr);
      const bookedRows = await db.all(
        `SELECT time_slot
         FROM appointments
         WHERE doctor_id = ? AND appointment_date = ? AND status != 'Cancelled'`,
        [doctorId, dateStr]
      );
      const bookedSet = new Set(bookedRows.map((r) => r.time_slot));

      const isBookableStatus = doctor.availability_status === 'Available';
      const availableSlots =
        isBookableStatus && dayAvailable
          ? allSlots.filter((slot) => !bookedSet.has(slot))
          : [];

      responsePayload.schedule = {
        date: dateStr,
        weekday: getWeekdayShort(dateStr),
        doctor_status: doctor.availability_status,
        works_on_day: dayAvailable,
        all_slots: allSlots,
        booked_slots: Array.from(bookedSet),
        available_slots: availableSlots
      };
    }

    return res.status(200).json(responsePayload);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
