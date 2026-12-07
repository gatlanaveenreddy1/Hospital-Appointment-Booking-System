document.addEventListener('DOMContentLoaded', async () => {
  HospitalAPI.initMobileNav();
  HospitalAPI.initLogoutButton('adminLogoutBtn', 'admin');

  let departments = [];
  let cachedDoctors = [];
  let cachedPatients = [];
  let cachedAppointments = [];
  let pendingDeleteCallback = null;

  const confirmDeleteBtn = document.getElementById('confirmDeleteActionBtn');
  if (confirmDeleteBtn) {
    confirmDeleteBtn.addEventListener('click', async () => {
      if (!pendingDeleteCallback) return;
      const fn = pendingDeleteCallback;
      pendingDeleteCallback = null;
      confirmDeleteBtn.disabled = true;
      confirmDeleteBtn.textContent = 'Deleting...';
      try {
        await fn();
      } finally {
        confirmDeleteBtn.disabled = false;
        confirmDeleteBtn.textContent = 'Delete Permanently';
        closeModal('confirmDeleteModal');
      }
    });
  }

  function requestDeleteConfirmation(title, message, onConfirm) {
    document.getElementById('confirmDeleteTitle').textContent = title;
    document.getElementById('confirmDeleteMessage').textContent = message;
    pendingDeleteCallback = onConfirm;
    openModal('confirmDeleteModal');
  }

  // Tab switching
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.tab).classList.add('active');
    });
  });

  // Modal helpers
  function openModal(id) {
    document.getElementById(id).classList.add('open');
  }
  function closeModal(id) {
    document.getElementById(id).classList.remove('open');
  }
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.classList.remove('open');
    });
  });

  async function loadDashboardStats() {
    const data = await HospitalAPI.apiRequest('/admin/dashboard/', { authRole: 'admin' });
    const { admin, stats } = data;

    document.getElementById('adminIdentityBadge').textContent = `${admin.full_name} (${admin.role_title})`;
    document.getElementById('adminWelcomeText').textContent =
      `Signed in as ${admin.full_name}. Managing ${stats.total_departments} hospital departments.`;

    document.getElementById('admStatPatients').textContent = stats.total_patients;
    document.getElementById('admStatActivePatients').textContent = `${stats.active_patients} Active`;
    document.getElementById('admStatDoctors').textContent = stats.total_doctors;
    document.getElementById('admStatAvailableDoctors').textContent = `${stats.available_doctors} Available`;
    document.getElementById('admStatAppointments').textContent = stats.total_appointments;
    document.getElementById('admStatApptBreakdown').textContent =
      `${stats.approved_appointments} Approved · ${stats.completed_appointments} Completed`;
    document.getElementById('admStatPending').textContent = stats.pending_appointments;
  }

  async function loadDepartments() {
    const data = await HospitalAPI.apiRequest('/departments/', { authRole: 'admin' });
    departments = data.departments || [];

    const docDeptFilter = document.getElementById('admDocDeptFilter');
    const docFormDept = document.getElementById('docDepartmentId');
    docDeptFilter.innerHTML = '<option value="">All Departments</option>';
    docFormDept.innerHTML = '';

    departments.forEach((dept) => {
      const filterOpt = document.createElement('option');
      filterOpt.value = dept.id;
      filterOpt.textContent = dept.name;
      docDeptFilter.appendChild(filterOpt);

      const formOpt = document.createElement('option');
      formOpt.value = dept.id;
      formOpt.textContent = `${dept.name} (${dept.floor})`;
      docFormDept.appendChild(formOpt);
    });
  }

  // ---------------- APPOINTMENTS ----------------
  async function loadAppointments() {
    const search = document.getElementById('admApptSearch').value.trim();
    const status = document.getElementById('admApptStatusFilter').value;
    const params = new URLSearchParams();
    if (status && status !== 'All') params.set('status', status);
    if (search) params.set('search', search);
    const qs = params.toString() ? `?${params.toString()}` : '';

    const data = await HospitalAPI.apiRequest(`/admin/appointments/${qs}`, { authRole: 'admin' });
    cachedAppointments = data.appointments || [];

    document.getElementById('admApptCount').textContent =
      `${cachedAppointments.length} ${cachedAppointments.length === 1 ? 'appointment' : 'appointments'}`;

    const container = document.getElementById('admAppointmentsContainer');
    if (cachedAppointments.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="padding: 2rem;">
          <h3>No Matching Appointments</h3>
          <p>Try clearing your search or status filters.</p>
        </div>
      `;
      return;
    }

    const rowsHtml = cachedAppointments
      .map(
        (apt) => `
          <tr>
            <td data-label="Code"><strong>${HospitalAPI.escapeHtml(apt.appointment_code)}</strong></td>
            <td data-label="Patient">
              <div><strong>${HospitalAPI.escapeHtml(apt.patient_name)}</strong></div>
              <div class="form-hint">${HospitalAPI.escapeHtml(apt.patient_email)}</div>
            </td>
            <td data-label="Doctor & Dept">
              <div><strong>${HospitalAPI.escapeHtml(apt.doctor_name)}</strong></div>
              <div class="form-hint">${HospitalAPI.escapeHtml(apt.department_name)}</div>
            </td>
            <td data-label="Schedule">
              <div><strong>${HospitalAPI.escapeHtml(apt.appointment_date)}</strong></div>
              <div class="form-hint">${HospitalAPI.escapeHtml(apt.time_slot)}</div>
            </td>
            <td data-label="Reason" style="max-width: 240px;">${HospitalAPI.escapeHtml(apt.reason)}</td>
            <td data-label="Status">${HospitalAPI.renderStatusBadge(apt.status)}</td>
            <td data-label="Actions">
              <div class="table-actions">
                ${apt.status === 'Pending'
                  ? `<button type="button" class="btn btn-success btn-sm quick-appt-btn" data-id="${apt.id}" data-status="Approved">Approve</button>`
                  : ''}
                ${apt.status !== 'Cancelled' && apt.status !== 'Completed'
                  ? `<button type="button" class="btn btn-danger btn-sm quick-appt-btn" data-id="${apt.id}" data-status="Cancelled">Cancel</button>`
                  : ''}
                <button type="button" class="btn btn-outline btn-sm edit-appt-btn" data-id="${apt.id}">Manage</button>
                <button type="button" class="btn btn-danger btn-sm delete-appt-btn" data-id="${apt.id}">Delete</button>
              </div>
            </td>
          </tr>
        `
      )
      .join('');

    container.innerHTML = `
      <div class="table-responsive">
        <table>
          <thead>
            <tr>
              <th>Code</th>
              <th>Patient</th>
              <th>Doctor &amp; Dept</th>
              <th>Schedule</th>
              <th>Reason</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;

    container.querySelectorAll('.quick-appt-btn').forEach((btn) => {
      btn.addEventListener('click', () => openAppointmentModal(btn.dataset.id, btn.dataset.status));
    });
    container.querySelectorAll('.edit-appt-btn').forEach((btn) => {
      btn.addEventListener('click', () => openAppointmentModal(btn.dataset.id));
    });
    container.querySelectorAll('.delete-appt-btn').forEach((btn) => {
      btn.addEventListener('click', () => deleteAppointment(btn.dataset.id));
    });
  }

  function deleteAppointment(appointmentId) {
    const apt = cachedAppointments.find((a) => a.id === Number(appointmentId));
    const code = apt ? apt.appointment_code : `#${appointmentId}`;
    requestDeleteConfirmation(
      'Delete Appointment',
      `Permanently delete appointment ${code}? This cannot be undone.`,
      async () => {
        HospitalAPI.hideAlert('adminAlert');
        try {
          const res = await HospitalAPI.apiRequest(`/admin/appointments/${appointmentId}/`, {
            method: 'DELETE',
            authRole: 'admin'
          });
          HospitalAPI.showAlert('adminAlert', res.message, 'success');
          await Promise.all([loadDashboardStats(), loadAppointments(), loadPatients()]);
        } catch (err) {
          HospitalAPI.showAlert('adminAlert', err.message || 'Failed to delete appointment.', 'error');
        }
      }
    );
  }

  function openAppointmentModal(id, presetStatus = null) {
    const apt = cachedAppointments.find((a) => a.id === Number(id));
    if (!apt) return;

    HospitalAPI.hideAlert('apptModalAlert');
    document.getElementById('apptFormId').value = apt.id;
    const statusSelect = document.getElementById('apptNewStatus');
    statusSelect.value = presetStatus || apt.status;
    const notesInput = document.getElementById('apptAdminNotes');
    notesInput.value = apt.admin_notes || '';
    document.getElementById('apptModalSummary').innerHTML = `
      <strong>${HospitalAPI.escapeHtml(apt.appointment_code)}</strong> &bull;
      Patient: <strong>${HospitalAPI.escapeHtml(apt.patient_name)}</strong> &bull;
      Doctor: <strong>${HospitalAPI.escapeHtml(apt.doctor_name)}</strong><br/>
      Scheduled: ${HospitalAPI.escapeHtml(apt.appointment_date)} at ${HospitalAPI.escapeHtml(apt.time_slot)}
    `;
    openModal('appointmentStatusModal');
    notesInput.focus();
  }

  document.getElementById('appointmentStatusForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    HospitalAPI.hideAlert('adminAlert');
    HospitalAPI.hideAlert('apptModalAlert');
    const id = document.getElementById('apptFormId').value;
    const status = document.getElementById('apptNewStatus').value;
    const admin_notes = document.getElementById('apptAdminNotes').value.trim();

    if (admin_notes.length < 3) {
      HospitalAPI.showAlert(
        'apptModalAlert',
        'Administrative notes are required (at least 3 characters) before approving or updating an appointment.',
        'error'
      );
      return;
    }

    try {
      const res = await HospitalAPI.apiRequest(`/admin/appointments/${id}/`, {
        method: 'PUT',
        body: { status, admin_notes },
        authRole: 'admin'
      });
      closeModal('appointmentStatusModal');
      HospitalAPI.showAlert('adminAlert', res.message, 'success');
      await Promise.all([loadDashboardStats(), loadAppointments()]);
    } catch (err) {
      HospitalAPI.showAlert('apptModalAlert', err.message || 'Failed to update appointment status.', 'error');
    }
  });

  // ---------------- DOCTORS ----------------
  async function loadDoctors() {
    const search = document.getElementById('admDocSearch').value.trim();
    const deptId = document.getElementById('admDocDeptFilter').value;
    const params = new URLSearchParams();
    if (deptId) params.set('department_id', deptId);
    if (search) params.set('search', search);
    const qs = params.toString() ? `?${params.toString()}` : '';

    const data = await HospitalAPI.apiRequest(`/doctors/${qs}`, { authRole: 'admin' });
    cachedDoctors = data.doctors || [];

    document.getElementById('admDocCount').textContent =
      `${cachedDoctors.length} ${cachedDoctors.length === 1 ? 'doctor' : 'doctors'}`;

    const container = document.getElementById('admDoctorsContainer');
    if (cachedDoctors.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="padding: 2rem;">
          <h3>No Doctors Found</h3>
          <p>Add a doctor or adjust your filters.</p>
        </div>
      `;
      return;
    }

    const rowsHtml = cachedDoctors
      .map(
        (doc) => `
          <tr>
            <td data-label="Doctor">
              <div><strong>${HospitalAPI.escapeHtml(doc.full_name)}</strong></div>
              <div class="form-hint">${HospitalAPI.escapeHtml(doc.qualification)} &bull; ${doc.experience_years} yrs</div>
            </td>
            <td data-label="Department">
              <div>${HospitalAPI.escapeHtml(doc.department_name)}</div>
              <div class="form-hint">${HospitalAPI.escapeHtml(doc.specialization)}</div>
            </td>
            <td data-label="Schedule">
              <div>${HospitalAPI.escapeHtml(doc.available_days)}</div>
              <div class="form-hint">${HospitalAPI.escapeHtml(doc.available_time_start)} – ${HospitalAPI.escapeHtml(doc.available_time_end)}</div>
            </td>
            <td data-label="Fee">${HospitalAPI.formatCurrencyINR(doc.consultation_fee)}</td>
            <td data-label="Status">${HospitalAPI.renderStatusBadge(doc.availability_status)}</td>
            <td data-label="Actions">
              <div class="table-actions">
                <button type="button" class="btn btn-outline btn-sm edit-doc-btn" data-id="${doc.id}">Edit</button>
                <button type="button" class="btn btn-danger btn-sm delete-doc-btn" data-id="${doc.id}">Delete</button>
              </div>
            </td>
          </tr>
        `
      )
      .join('');

    container.innerHTML = `
      <div class="table-responsive">
        <table>
          <thead>
            <tr>
              <th>Doctor</th>
              <th>Department &amp; Specialty</th>
              <th>Schedule</th>
              <th>Fee</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;

    container.querySelectorAll('.edit-doc-btn').forEach((btn) => {
      btn.addEventListener('click', () => openDoctorModal(btn.dataset.id));
    });
    container.querySelectorAll('.delete-doc-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await deleteDoctor(btn.dataset.id);
      });
    });
  }

  function openDoctorModal(doctorId = null) {
    const form = document.getElementById('doctorCrudForm');
    form.reset();
    document.getElementById('docFormId').value = '';

    if (!doctorId) {
      document.getElementById('doctorModalTitle').textContent = 'Add New Doctor';
      document.getElementById('docTimeStart').value = '09:00';
      document.getElementById('docTimeEnd').value = '17:00';
      document.getElementById('docAvailableDays').value = 'Mon, Tue, Wed, Thu, Fri';
      openModal('doctorFormModal');
      return;
    }

    const doc = cachedDoctors.find((d) => d.id === Number(doctorId));
    if (!doc) return;

    document.getElementById('doctorModalTitle').textContent = `Edit ${doc.full_name}`;
    document.getElementById('docFormId').value = doc.id;
    document.getElementById('docFullName').value = doc.full_name;
    document.getElementById('docEmail').value = doc.email;
    document.getElementById('docPhone').value = doc.phone;
    document.getElementById('docDepartmentId').value = doc.department_id;
    document.getElementById('docSpecialization').value = doc.specialization;
    document.getElementById('docQualification').value = doc.qualification;
    document.getElementById('docExperience').value = doc.experience_years;
    document.getElementById('docFee').value = doc.consultation_fee;
    document.getElementById('docAvailableDays').value = doc.available_days;
    document.getElementById('docStatus').value = doc.availability_status;
    document.getElementById('docTimeStart').value = doc.available_time_start;
    document.getElementById('docTimeEnd').value = doc.available_time_end;
    document.getElementById('docBio').value = doc.bio || '';
    openModal('doctorFormModal');
  }

  document.getElementById('addDoctorBtn').addEventListener('click', () => openDoctorModal(null));

  document.getElementById('doctorCrudForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    HospitalAPI.hideAlert('adminAlert');

    const doctorId = document.getElementById('docFormId').value;
    const payload = {
      full_name: document.getElementById('docFullName').value.trim(),
      email: document.getElementById('docEmail').value.trim(),
      phone: document.getElementById('docPhone').value.trim(),
      department_id: Number(document.getElementById('docDepartmentId').value),
      specialization: document.getElementById('docSpecialization').value.trim(),
      qualification: document.getElementById('docQualification').value.trim(),
      experience_years: Number(document.getElementById('docExperience').value),
      consultation_fee: Number(document.getElementById('docFee').value),
      available_days: document.getElementById('docAvailableDays').value.trim(),
      availability_status: document.getElementById('docStatus').value,
      available_time_start: document.getElementById('docTimeStart').value,
      available_time_end: document.getElementById('docTimeEnd').value,
      bio: document.getElementById('docBio').value.trim()
    };

    try {
      const res = doctorId
        ? await HospitalAPI.apiRequest(`/admin/doctors/${doctorId}/`, {
            method: 'PUT',
            body: payload,
            authRole: 'admin'
          })
        : await HospitalAPI.apiRequest('/admin/doctors/', {
            method: 'POST',
            body: payload,
            authRole: 'admin'
          });

      closeModal('doctorFormModal');
      HospitalAPI.showAlert('adminAlert', res.message, 'success');
      await Promise.all([loadDashboardStats(), loadDoctors(), loadAppointments()]);
    } catch (err) {
      HospitalAPI.showAlert('adminAlert', err.message || 'Failed to save doctor.', 'error');
    }
  });

  function deleteDoctor(doctorId) {
    const doc = cachedDoctors.find((d) => d.id === Number(doctorId));
    const name = doc ? doc.full_name : 'this doctor';
    requestDeleteConfirmation(
      'Delete Doctor',
      `Delete ${name}? Any associated appointments will also be removed.`,
      async () => {
        HospitalAPI.hideAlert('adminAlert');
        try {
          const res = await HospitalAPI.apiRequest(`/admin/doctors/${doctorId}/`, {
            method: 'DELETE',
            authRole: 'admin'
          });
          HospitalAPI.showAlert('adminAlert', res.message, 'success');
          await Promise.all([loadDashboardStats(), loadDoctors(), loadAppointments()]);
        } catch (err) {
          HospitalAPI.showAlert('adminAlert', err.message || 'Failed to delete doctor.', 'error');
        }
      }
    );
  }

  // ---------------- PATIENTS ----------------
  async function loadPatients() {
    const search = document.getElementById('admPatientSearch').value.trim();
    const status = document.getElementById('admPatientStatusFilter').value;
    const params = new URLSearchParams();
    if (status && status !== 'All') params.set('status', status);
    if (search) params.set('search', search);
    const qs = params.toString() ? `?${params.toString()}` : '';

    const data = await HospitalAPI.apiRequest(`/admin/patients/${qs}`, { authRole: 'admin' });
    cachedPatients = data.patients || [];

    document.getElementById('admPatientCount').textContent =
      `${cachedPatients.length} ${cachedPatients.length === 1 ? 'patient' : 'patients'}`;

    const container = document.getElementById('admPatientsContainer');
    if (cachedPatients.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="padding: 2rem;">
          <h3>No Matching Patients</h3>
          <p>Register a patient or adjust your filters.</p>
        </div>
      `;
      return;
    }

    const rowsHtml = cachedPatients
      .map(
        (p) => `
          <tr>
            <td data-label="Patient">
              <div><strong>${HospitalAPI.escapeHtml(p.full_name)}</strong></div>
              <div class="form-hint">${HospitalAPI.escapeHtml(p.email)}</div>
            </td>
            <td data-label="Contact & DOB">
              <div>${HospitalAPI.escapeHtml(p.phone)}</div>
              <div class="form-hint">DOB: ${HospitalAPI.escapeHtml(p.date_of_birth)}</div>
            </td>
            <td data-label="Gender / Blood">${HospitalAPI.escapeHtml(p.gender)}${p.blood_group ? ` (${HospitalAPI.escapeHtml(p.blood_group)})` : ''}</td>
            <td data-label="Visits">${p.appointment_count}</td>
            <td data-label="Status">${HospitalAPI.renderStatusBadge(p.status)}</td>
            <td data-label="Actions">
              <div class="table-actions">
                <button type="button" class="btn btn-outline btn-sm edit-pat-btn" data-id="${p.id}">Edit</button>
                <button type="button" class="btn btn-danger btn-sm delete-pat-btn" data-id="${p.id}">Delete</button>
              </div>
            </td>
          </tr>
        `
      )
      .join('');

    container.innerHTML = `
      <div class="table-responsive">
        <table>
          <thead>
            <tr>
              <th>Patient</th>
              <th>Contact &amp; DOB</th>
              <th>Gender / Blood</th>
              <th>Visits</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;

    container.querySelectorAll('.edit-pat-btn').forEach((btn) => {
      btn.addEventListener('click', () => openPatientModal(btn.dataset.id));
    });
    container.querySelectorAll('.delete-pat-btn').forEach((btn) => {
      btn.addEventListener('click', () => deletePatient(btn.dataset.id));
    });
  }

  function openPatientModal(patientId = null) {
    const form = document.getElementById('patientCrudForm');
    form.reset();
    document.getElementById('patFormId').value = '';
    const emailInput = document.getElementById('patEmail');
    const passGroup = document.getElementById('patPasswordGroup');
    document.getElementById('patDob').max = HospitalAPI.getTodayIso();

    if (!patientId) {
      document.getElementById('patientModalTitle').textContent = 'Register New Patient';
      emailInput.readOnly = false;
      passGroup.classList.remove('hidden');
      document.getElementById('patStatus').value = 'Active';
      openModal('patientFormModal');
      return;
    }

    const pat = cachedPatients.find((p) => p.id === Number(patientId));
    if (!pat) return;

    document.getElementById('patientModalTitle').textContent = `Edit ${pat.full_name}`;
    document.getElementById('patFormId').value = pat.id;
    document.getElementById('patFullName').value = pat.full_name;
    emailInput.value = pat.email;
    emailInput.readOnly = true;
    passGroup.classList.add('hidden');
    document.getElementById('patPhone').value = pat.phone;
    document.getElementById('patDob').value = pat.date_of_birth;
    document.getElementById('patGender').value = pat.gender;
    document.getElementById('patBloodGroup').value = pat.blood_group || '';
    document.getElementById('patStatus').value = pat.status;
    document.getElementById('patAddress').value = pat.address || '';
    document.getElementById('patEmergency').value = pat.emergency_contact || '';
    openModal('patientFormModal');
  }

  document.getElementById('addPatientBtn').addEventListener('click', () => openPatientModal(null));

  document.getElementById('patientCrudForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    HospitalAPI.hideAlert('adminAlert');

    const patientId = document.getElementById('patFormId').value;
    const payload = {
      full_name: document.getElementById('patFullName').value.trim(),
      email: document.getElementById('patEmail').value.trim(),
      phone: document.getElementById('patPhone').value.trim(),
      date_of_birth: document.getElementById('patDob').value,
      gender: document.getElementById('patGender').value,
      blood_group: document.getElementById('patBloodGroup').value || null,
      status: document.getElementById('patStatus').value,
      address: document.getElementById('patAddress').value.trim(),
      emergency_contact: document.getElementById('patEmergency').value.trim()
    };

    if (!patientId) {
      payload.password = document.getElementById('patPassword').value;
    }

    try {
      const res = patientId
        ? await HospitalAPI.apiRequest(`/admin/patients/${patientId}/`, {
            method: 'PUT',
            body: payload,
            authRole: 'admin'
          })
        : await HospitalAPI.apiRequest('/admin/patients/', {
            method: 'POST',
            body: payload,
            authRole: 'admin'
          });

      closeModal('patientFormModal');
      HospitalAPI.showAlert('adminAlert', res.message, 'success');
      await Promise.all([loadDashboardStats(), loadPatients(), loadAppointments()]);
    } catch (err) {
      HospitalAPI.showAlert('adminAlert', err.message || 'Failed to save patient record.', 'error');
    }
  });

  function deletePatient(patientId) {
    const pat = cachedPatients.find((p) => p.id === Number(patientId));
    const name = pat ? pat.full_name : 'this patient';
    requestDeleteConfirmation(
      'Delete Patient Record',
      `Delete patient record for ${name}? Their appointments will also be removed.`,
      async () => {
        HospitalAPI.hideAlert('adminAlert');
        try {
          const res = await HospitalAPI.apiRequest(`/admin/patients/${patientId}/`, {
            method: 'DELETE',
            authRole: 'admin'
          });
          HospitalAPI.showAlert('adminAlert', res.message, 'success');
          await Promise.all([loadDashboardStats(), loadPatients(), loadAppointments()]);
        } catch (err) {
          HospitalAPI.showAlert('adminAlert', err.message || 'Failed to delete patient.', 'error');
        }
      }
    );
  }

  // Filter Listeners
  let apptTimer = null;
  document.getElementById('admApptSearch').addEventListener('input', () => {
    clearTimeout(apptTimer);
    apptTimer = setTimeout(async () => {
      try {
        await loadAppointments();
      } catch (err) {
        HospitalAPI.showAlert('adminAlert', err.message || 'Failed to search appointments.', 'error');
      }
    }, 250);
  });
  document.getElementById('admApptStatusFilter').addEventListener('change', async () => {
    try {
      await loadAppointments();
    } catch (err) {
      HospitalAPI.showAlert('adminAlert', err.message || 'Failed to filter appointments.', 'error');
    }
  });

  let docTimer = null;
  document.getElementById('admDocSearch').addEventListener('input', () => {
    clearTimeout(docTimer);
    docTimer = setTimeout(async () => {
      try {
        await loadDoctors();
      } catch (err) {
        HospitalAPI.showAlert('adminAlert', err.message || 'Failed to search doctors.', 'error');
      }
    }, 250);
  });
  document.getElementById('admDocDeptFilter').addEventListener('change', async () => {
    try {
      await loadDoctors();
    } catch (err) {
      HospitalAPI.showAlert('adminAlert', err.message || 'Failed to filter doctors.', 'error');
    }
  });

  let patTimer = null;
  document.getElementById('admPatientSearch').addEventListener('input', () => {
    clearTimeout(patTimer);
    patTimer = setTimeout(async () => {
      try {
        await loadPatients();
      } catch (err) {
        HospitalAPI.showAlert('adminAlert', err.message || 'Failed to search patients.', 'error');
      }
    }, 250);
  });
  document.getElementById('admPatientStatusFilter').addEventListener('change', async () => {
    try {
      await loadPatients();
    } catch (err) {
      HospitalAPI.showAlert('adminAlert', err.message || 'Failed to filter patients.', 'error');
    }
  });

  try {
    const health = await HospitalAPI.apiRequest('/health', { redirectOn401: false });
    const isRemoteHost = !['localhost', '127.0.0.1'].includes(window.location.hostname);
    if (isRemoteHost && health && health.persistent_cloud_db === false) {
      HospitalAPI.showAlert(
        'adminAlert',
        'Warning: Cloud database (DATABASE_URL) is not connected yet. Changes are stored in temporary serverless memory and will reset on refresh. Connect Neon Postgres in Vercel Storage.',
        'warning'
      );
    }
    await loadDashboardStats();
    await loadDepartments();
    await Promise.all([loadAppointments(), loadDoctors(), loadPatients()]);
  } catch (err) {
    if (err.status !== 401) {
      HospitalAPI.showAlert('adminAlert', err.message || 'Failed to load administrator dashboard.', 'error');
    }
  }
});
