require('dotenv').config();
const bcrypt = require('../utils/password');
const db = require('./db');
const { initializeSchema } = require('./initDb');

const BCRYPT_ROUNDS = 10;

async function seedDatabase({ force = false } = {}) {
  await initializeSchema();

  const existingDepts = await db.get('SELECT COUNT(*) AS count FROM departments');
  const existingPatients = await db.get('SELECT COUNT(*) AS count FROM patients');
  const existingAdmins = await db.get('SELECT COUNT(*) AS count FROM admins');

  if (
    !force &&
    Number(existingDepts.count) > 0 &&
    Number(existingPatients.count) > 0 &&
    Number(existingAdmins.count) > 0
  ) {
    return { seeded: false, message: 'Database already contains data.' };
  }

  if (force) {
    if (db.isPostgres) {
      await db.exec('TRUNCATE appointments, doctors, patients, admins, departments RESTART IDENTITY CASCADE;');
    } else {
      await db.exec(`
        DELETE FROM appointments;
        DELETE FROM doctors;
        DELETE FROM patients;
        DELETE FROM admins;
        DELETE FROM departments;
        DELETE FROM sqlite_sequence WHERE name IN ('appointments', 'doctors', 'patients', 'admins', 'departments');
      `);
    }
  }

  // 1. Seed Departments
  const departments = [
    {
      name: 'Cardiology',
      description: 'Comprehensive cardiovascular care, diagnostics, and preventive heart health.',
      floor: '2nd Floor, Wing A'
    },
    {
      name: 'Neurology',
      description: 'Diagnosis and treatment of brain, spine, and nervous system disorders.',
      floor: '3rd Floor, Wing B'
    },
    {
      name: 'Orthopedics',
      description: 'Joint replacement, sports medicine, fracture care, and spine rehabilitation.',
      floor: '1st Floor, Wing C'
    },
    {
      name: 'Pediatrics',
      description: 'Dedicated healthcare for infants, children, and adolescents.',
      floor: '2nd Floor, Wing B'
    },
    {
      name: 'Dermatology',
      description: 'Medical and clinical dermatology for skin, hair, and nail conditions.',
      floor: '4th Floor, Wing A'
    }
  ];

  const deptIdByName = {};
  for (const dept of departments) {
    const res = await db.run(
      'INSERT INTO departments (name, description, floor) VALUES (?, ?, ?)',
      [dept.name, dept.description, dept.floor]
    );
    deptIdByName[dept.name] = res.lastID;
  }

  // 2. Seed Admins
  const adminPasswordHash = await bcrypt.hash('Admin@1234', BCRYPT_ROUNDS);
  const admins = [
    {
      full_name: 'Dr. Elena Rostova',
      email: 'admin@medicare.com',
      password_hash: adminPasswordHash,
      role_title: 'Chief Medical Administrator'
    },
    {
      full_name: 'Marcus Sterling',
      email: 'ops.admin@medicare.com',
      password_hash: adminPasswordHash,
      role_title: 'Operations Administrator'
    }
  ];

  for (const admin of admins) {
    await db.run(
      'INSERT INTO admins (full_name, email, password_hash, role_title) VALUES (?, ?, ?, ?)',
      [admin.full_name, admin.email, admin.password_hash, admin.role_title]
    );
  }

  // 3. Seed Patients
  const patientPasswordHash = await bcrypt.hash('Patient@1234', BCRYPT_ROUNDS);
  const patients = [
    {
      full_name: 'Aarav Sharma',
      email: 'aarav.sharma@example.com',
      password_hash: patientPasswordHash,
      phone: '+1-555-201-4401',
      date_of_birth: '1991-04-18',
      gender: 'Male',
      blood_group: 'O+',
      address: '420 Oakwood Avenue, Suite 12, Springfield',
      emergency_contact: 'Priya Sharma (+1-555-201-4499)',
      status: 'Active'
    },
    {
      full_name: 'Sophia Martinez',
      email: 'sophia.martinez@example.com',
      password_hash: patientPasswordHash,
      phone: '+1-555-302-7812',
      date_of_birth: '1986-09-25',
      gender: 'Female',
      blood_group: 'A+',
      address: '89 Harbor View Drive, Apt 4B, Springfield',
      emergency_contact: 'Carlos Martinez (+1-555-302-7800)',
      status: 'Active'
    },
    {
      full_name: 'Liam OConnor',
      email: 'liam.oconnor@example.com',
      password_hash: patientPasswordHash,
      phone: '+1-555-408-9921',
      date_of_birth: '1978-12-03',
      gender: 'Male',
      blood_group: 'B+',
      address: '1520 Pine Ridge Road, Springfield',
      emergency_contact: 'Nora OConnor (+1-555-408-9900)',
      status: 'Active'
    },
    {
      full_name: 'Emma Wilson',
      email: 'emma.wilson@example.com',
      password_hash: patientPasswordHash,
      phone: '+1-555-612-3340',
      date_of_birth: '1995-07-11',
      gender: 'Female',
      blood_group: 'AB+',
      address: '77 Meadowbrook Lane, Springfield',
      emergency_contact: 'David Wilson (+1-555-612-3399)',
      status: 'Active'
    }
  ];

  const patientIds = [];
  for (const patient of patients) {
    const res = await db.run(
      `INSERT INTO patients
        (full_name, email, password_hash, phone, date_of_birth, gender, blood_group, address, emergency_contact, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        patient.full_name,
        patient.email,
        patient.password_hash,
        patient.phone,
        patient.date_of_birth,
        patient.gender,
        patient.blood_group,
        patient.address,
        patient.emergency_contact,
        patient.status
      ]
    );
    patientIds.push(res.lastID);
  }

  // 4. Seed Doctors
  const doctorPasswordHash = await bcrypt.hash('Doctor@1234', BCRYPT_ROUNDS);
  const doctors = [
    {
      full_name: 'Dr. Evelyn Carter',
      email: 'e.carter@medicare.com',
      phone: '+1-555-800-1001',
      department_id: deptIdByName['Cardiology'],
      specialization: 'Interventional Cardiology',
      qualification: 'MD, FACC',
      experience_years: 14,
      consultation_fee: 800,
      available_days: 'Mon, Tue, Wed, Thu, Fri',
      available_time_start: '09:00',
      available_time_end: '16:30',
      availability_status: 'Available',
      bio: 'Board-certified cardiologist specializing in preventive cardiology, echocardiography, and hypertension management.'
    },
    {
      full_name: 'Dr. Nathan Brooks',
      email: 'n.brooks@medicare.com',
      phone: '+1-555-800-1002',
      department_id: deptIdByName['Cardiology'],
      specialization: 'Cardiac Electrophysiology',
      qualification: 'MD, PhD',
      experience_years: 11,
      consultation_fee: 950,
      available_days: 'Mon, Wed, Fri',
      available_time_start: '10:00',
      available_time_end: '17:00',
      availability_status: 'Available',
      bio: 'Focuses on heart rhythm disorders, atrial fibrillation, and device-based cardiac therapy.'
    },
    {
      full_name: 'Dr. Priya Nair',
      email: 'p.nair@medicare.com',
      phone: '+1-555-800-1003',
      department_id: deptIdByName['Neurology'],
      specialization: 'Clinical Neurology & Migraine',
      qualification: 'MD, DM (Neurology)',
      experience_years: 12,
      consultation_fee: 750,
      available_days: 'Mon, Tue, Thu, Fri',
      available_time_start: '09:00',
      available_time_end: '16:00',
      availability_status: 'Available',
      bio: 'Specializes in headache disorders, epilepsy, stroke rehabilitation, and neuromuscular care.'
    },
    {
      full_name: 'Dr. Daniel Kim',
      email: 'd.kim@medicare.com',
      phone: '+1-555-800-1004',
      department_id: deptIdByName['Orthopedics'],
      specialization: 'Sports Medicine & Joint Reconstruction',
      qualification: 'MD, MS (Ortho)',
      experience_years: 15,
      consultation_fee: 700,
      available_days: 'Tue, Wed, Thu, Sat',
      available_time_start: '09:00',
      available_time_end: '17:00',
      availability_status: 'Available',
      bio: 'Expert in minimally invasive arthroscopy, knee and shoulder reconstruction, and sports injury recovery.'
    },
    {
      full_name: 'Dr. Hannah Abbott',
      email: 'h.abbott@medicare.com',
      phone: '+1-555-800-1005',
      department_id: deptIdByName['Pediatrics'],
      specialization: 'General Pediatrics & Adolescent Care',
      qualification: 'MD, FAAP',
      experience_years: 9,
      consultation_fee: 550,
      available_days: 'Mon, Tue, Wed, Thu, Fri',
      available_time_start: '09:00',
      available_time_end: '16:30',
      availability_status: 'Available',
      bio: 'Provides compassionate pediatric primary care, immunizations, and developmental wellness visits.'
    },
    {
      full_name: 'Dr. Lucas Vance',
      email: 'l.vance@medicare.com',
      phone: '+1-555-800-1006',
      department_id: deptIdByName['Dermatology'],
      specialization: 'Medical & Clinical Dermatology',
      qualification: 'MD, FAAD',
      experience_years: 8,
      consultation_fee: 650,
      available_days: 'Mon, Tue, Thu',
      available_time_start: '09:30',
      available_time_end: '16:00',
      availability_status: 'On Leave',
      bio: 'Treats eczema, psoriasis, acne, and conducts comprehensive skin cancer screenings.'
    }
  ];

  const doctorIds = [];
  for (const doctor of doctors) {
    const res = await db.run(
      `INSERT INTO doctors
        (full_name, email, password_hash, phone, department_id, specialization, qualification, experience_years, consultation_fee, available_days, available_time_start, available_time_end, availability_status, bio)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        doctor.full_name,
        doctor.email,
        doctorPasswordHash,
        doctor.phone,
        doctor.department_id,
        doctor.specialization,
        doctor.qualification,
        doctor.experience_years,
        doctor.consultation_fee,
        doctor.available_days,
        doctor.available_time_start,
        doctor.available_time_end,
        doctor.availability_status,
        doctor.bio
      ]
    );
    doctorIds.push(res.lastID);
  }

  // 5. Seed Sample Appointments (relative to current date so upcoming/past look realistic)
  const formatDate = (offsetDays) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().split('T')[0];
  };

  const appointments = [
    {
      appointment_code: 'APT-2026-1001',
      patient_id: patientIds[0],
      doctor_id: doctorIds[0],
      department_id: deptIdByName['Cardiology'],
      appointment_date: formatDate(2),
      time_slot: '10:00 AM',
      reason: 'Annual cardiac wellness checkup and blood pressure review.',
      status: 'Approved',
      admin_notes: 'Confirmed with Cardiology Wing A reception.'
    },
    {
      appointment_code: 'APT-2026-1002',
      patient_id: patientIds[0],
      doctor_id: doctorIds[2],
      department_id: deptIdByName['Neurology'],
      appointment_date: formatDate(5),
      time_slot: '02:00 PM',
      reason: 'Recurring tension headaches over the past three weeks.',
      status: 'Pending',
      admin_notes: ''
    },
    {
      appointment_code: 'APT-2026-1003',
      patient_id: patientIds[0],
      doctor_id: doctorIds[3],
      department_id: deptIdByName['Orthopedics'],
      appointment_date: formatDate(-10),
      time_slot: '11:30 AM',
      reason: 'Right knee stiffness after jogging.',
      status: 'Completed',
      admin_notes: 'Follow-up physiotherapy recommended.'
    },
    {
      appointment_code: 'APT-2026-1004',
      patient_id: patientIds[1],
      doctor_id: doctorIds[1],
      department_id: deptIdByName['Cardiology'],
      appointment_date: formatDate(3),
      time_slot: '11:00 AM',
      reason: 'Occasional palpitations and ECG follow-up.',
      status: 'Approved',
      admin_notes: 'Please bring prior ECG report.'
    },
    {
      appointment_code: 'APT-2026-1005',
      patient_id: patientIds[2],
      doctor_id: doctorIds[4],
      department_id: deptIdByName['Pediatrics'],
      appointment_date: formatDate(1),
      time_slot: '09:30 AM',
      reason: 'Routine pediatric immunization consultation for dependent.',
      status: 'Pending',
      admin_notes: ''
    },
    {
      appointment_code: 'APT-2026-1006',
      patient_id: patientIds[1],
      doctor_id: doctorIds[0],
      department_id: deptIdByName['Cardiology'],
      appointment_date: formatDate(-4),
      time_slot: '03:00 PM',
      reason: 'Cholesterol panel consultation.',
      status: 'Cancelled',
      admin_notes: 'Cancelled by patient request.'
    }
    // Note: patientIds[3] (emma.wilson@example.com) intentionally has 0 appointments
    // so empty-state "No Appointment History" can be verified directly.
  ];

  for (const apt of appointments) {
    await db.run(
      `INSERT INTO appointments
        (appointment_code, patient_id, doctor_id, department_id, appointment_date, time_slot, reason, status, admin_notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        apt.appointment_code,
        apt.patient_id,
        apt.doctor_id,
        apt.department_id,
        apt.appointment_date,
        apt.time_slot,
        apt.reason,
        apt.status,
        apt.admin_notes
      ]
    );
  }

  return { seeded: true, message: 'Database initialized and seeded with sample records.' };
}

if (require.main === module) {
  (async () => {
    const force = process.argv.includes('--force');
    try {
      const res = await seedDatabase({ force });
      console.log(res.message);
      await db.close();
    } catch (err) {
      console.error('Error seeding database:', err);
      process.exit(1);
    }
  })();
}

module.exports = { seedDatabase };
