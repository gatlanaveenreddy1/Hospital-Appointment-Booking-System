document.addEventListener('DOMContentLoaded', async () => {
  HospitalAPI.initMobileNav();
  HospitalAPI.initLogoutButton('doctorLogoutBtn', 'doctor');

  const searchInput = document.getElementById('docApptSearch');
  const statusFilter = document.getElementById('docApptStatusFilter');
  const container = document.getElementById('docAppointmentsContainer');
  const countBadge = document.getElementById('docApptCount');

  const cancelModal = document.getElementById('cancelApptModal');
  const cancelApptIdInput = document.getElementById('cancelApptId');
  const cancelSummaryEl = document.getElementById('cancelApptSummary');
  const cancelReasonInput = document.getElementById('cancelReasonInput');
  const confirmCancelBtn = document.getElementById('confirmCancelApptBtn');

  const approveModal = document.getElementById('approveApptModal');
  const approveApptIdInput = document.getElementById('approveApptId');
  const approveSummaryEl = document.getElementById('approveApptSummary');
  const approveNotesInput = document.getElementById('approveNotesInput');
  const confirmApproveBtn = document.getElementById('confirmApproveApptBtn');

  let cachedAppointments = [];

  function closeCancelModal() {
    cancelModal.classList.remove('open');
  }

  function closeApproveModal() {
    approveModal.classList.remove('open');
  }

  document.getElementById('closeCancelModal').addEventListener('click', closeCancelModal);
  document.getElementById('dismissCancelModalBtn').addEventListener('click', closeCancelModal);
  cancelModal.addEventListener('click', (e) => {
    if (e.target === cancelModal) closeCancelModal();
  });

  document.getElementById('closeApproveModal').addEventListener('click', closeApproveModal);
  document.getElementById('dismissApproveModalBtn').addEventListener('click', closeApproveModal);
  approveModal.addEventListener('click', (e) => {
    if (e.target === approveModal) closeApproveModal();
  });

  async function loadDashboard() {
    const data = await HospitalAPI.apiRequest('/doctor/dashboard/', { authRole: 'doctor' });
    const { doctor, stats } = data;

    document.getElementById('doctorIdentityBadge').textContent = `${doctor.full_name} · ${doctor.department_name}`;
    document.getElementById('doctorWelcomeHeading').textContent = `Welcome, ${doctor.full_name}`;
    document.getElementById('doctorWelcomeMeta').textContent =
      `${doctor.specialization} · ${doctor.department_name} (${doctor.department_floor}) · Fee: ${HospitalAPI.formatCurrencyINR(doctor.consultation_fee)}`;

    document.getElementById('docStatTotal').textContent = stats.total_appointments;
    document.getElementById('docStatApproved').textContent = stats.approved_appointments;
    document.getElementById('docStatPending').textContent = stats.pending_appointments;
    document.getElementById('docStatCancelled').textContent = stats.cancelled_appointments;
  }

  async function loadAppointments() {
    const params = new URLSearchParams();
    if (statusFilter.value && statusFilter.value !== 'All') {
      params.set('status', statusFilter.value);
    }
    if (searchInput.value.trim()) {
      params.set('search', searchInput.value.trim());
    }
    const qs = params.toString() ? `?${params.toString()}` : '';

    const data = await HospitalAPI.apiRequest(`/doctor/appointments/${qs}`, { authRole: 'doctor' });
    cachedAppointments = data.appointments || [];

    countBadge.textContent = `${cachedAppointments.length} ${cachedAppointments.length === 1 ? 'appointment' : 'appointments'}`;

    if (cachedAppointments.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="padding: 2.25rem 1rem;">
          <div class="empty-state-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
          </div>
          <h3>No Appointments Found</h3>
          <p>No patient appointments match the selected filter.</p>
        </div>
      `;
      return;
    }

    const rowsHtml = cachedAppointments
      .map((apt) => {
        const canApprove = apt.status === 'Pending';
        const canCancel = apt.status === 'Pending' || apt.status === 'Approved';
        return `
          <tr>
            <td data-label="Code"><strong>${HospitalAPI.escapeHtml(apt.appointment_code)}</strong></td>
            <td data-label="Patient">
              <div><strong>${HospitalAPI.escapeHtml(apt.patient_name)}</strong></div>
              <div class="form-hint">${HospitalAPI.escapeHtml(apt.patient_phone)} &bull; ${HospitalAPI.escapeHtml(apt.patient_gender)}${apt.patient_blood_group ? ` (${HospitalAPI.escapeHtml(apt.patient_blood_group)})` : ''}</div>
            </td>
            <td data-label="Schedule">
              <div><strong>${HospitalAPI.escapeHtml(apt.appointment_date)}</strong></div>
              <div class="form-hint">${HospitalAPI.escapeHtml(apt.time_slot)}</div>
            </td>
            <td data-label="Reason" style="max-width: 260px;">${HospitalAPI.escapeHtml(apt.reason)}</td>
            <td data-label="Status">${HospitalAPI.renderStatusBadge(apt.status)}</td>
            <td data-label="Action">
              <div class="table-actions">
                ${canApprove
                  ? `<button type="button" class="btn btn-success btn-sm open-approve-btn" data-id="${apt.id}">Approve</button>`
                  : ''}
                ${canCancel
                  ? `<button type="button" class="btn btn-danger btn-sm open-cancel-btn" data-id="${apt.id}">Cancel Appointment</button>`
                  : '<span class="text-muted" style="font-size: 0.8rem;">No action</span>'}
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="table-responsive">
        <table>
          <thead>
            <tr>
              <th>Code</th>
              <th>Patient</th>
              <th>Date &amp; Time</th>
              <th>Reason</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;

    container.querySelectorAll('.open-approve-btn').forEach((btn) => {
      btn.addEventListener('click', () => openApproveModal(btn.dataset.id));
    });
    container.querySelectorAll('.open-cancel-btn').forEach((btn) => {
      btn.addEventListener('click', () => openCancelModal(btn.dataset.id));
    });
  }

  function openApproveModal(appointmentId) {
    const apt = cachedAppointments.find((a) => a.id === Number(appointmentId));
    if (!apt) return;

    HospitalAPI.hideAlert('approveModalAlert');
    approveApptIdInput.value = apt.id;
    approveNotesInput.value = '';
    approveSummaryEl.innerHTML = `
      <strong>${HospitalAPI.escapeHtml(apt.appointment_code)}</strong> &bull;
      Patient: <strong>${HospitalAPI.escapeHtml(apt.patient_name)}</strong><br/>
      Scheduled: ${HospitalAPI.escapeHtml(apt.appointment_date)} at ${HospitalAPI.escapeHtml(apt.time_slot)}
    `;
    approveModal.classList.add('open');
    approveNotesInput.focus();
  }

  document.getElementById('doctorApproveForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    HospitalAPI.hideAlert('doctorAlert');
    HospitalAPI.hideAlert('approveModalAlert');

    const id = approveApptIdInput.value;
    const notes = approveNotesInput.value.trim();

    if (notes.length < 3) {
      HospitalAPI.showAlert(
        'approveModalAlert',
        'Approval note is required (at least 3 characters) before approving an appointment.',
        'error'
      );
      return;
    }

    confirmApproveBtn.disabled = true;
    confirmApproveBtn.textContent = 'Approving...';

    try {
      const res = await HospitalAPI.apiRequest(`/doctor/appointments/${id}/approve/`, {
        method: 'PUT',
        body: { notes },
        authRole: 'doctor'
      });
      closeApproveModal();
      HospitalAPI.showAlert('doctorAlert', res.message, 'success');
      await Promise.all([loadDashboard(), loadAppointments()]);
    } catch (err) {
      HospitalAPI.showAlert('approveModalAlert', err.message || 'Unable to approve appointment.', 'error');
    } finally {
      confirmApproveBtn.disabled = false;
      confirmApproveBtn.textContent = 'Confirm Approval';
    }
  });

  function openCancelModal(appointmentId) {
    const apt = cachedAppointments.find((a) => a.id === Number(appointmentId));
    if (!apt) return;

    HospitalAPI.hideAlert('cancelModalAlert');
    cancelApptIdInput.value = apt.id;
    cancelReasonInput.value = '';
    cancelSummaryEl.innerHTML = `
      <strong>${HospitalAPI.escapeHtml(apt.appointment_code)}</strong> &bull;
      Patient: <strong>${HospitalAPI.escapeHtml(apt.patient_name)}</strong><br/>
      Scheduled: ${HospitalAPI.escapeHtml(apt.appointment_date)} at ${HospitalAPI.escapeHtml(apt.time_slot)}
    `;
    cancelModal.classList.add('open');
    cancelReasonInput.focus();
  }

  document.getElementById('doctorCancelForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    HospitalAPI.hideAlert('doctorAlert');
    HospitalAPI.hideAlert('cancelModalAlert');

    const id = cancelApptIdInput.value;
    const reason = cancelReasonInput.value.trim();

    if (reason.length < 3) {
      HospitalAPI.showAlert(
        'cancelModalAlert',
        'Cancellation note is required (at least 3 characters) before cancelling an appointment.',
        'error'
      );
      return;
    }

    confirmCancelBtn.disabled = true;
    confirmCancelBtn.textContent = 'Cancelling...';

    try {
      const res = await HospitalAPI.apiRequest(`/doctor/appointments/${id}/cancel/`, {
        method: 'PUT',
        body: { reason },
        authRole: 'doctor'
      });
      closeCancelModal();
      HospitalAPI.showAlert('doctorAlert', res.message, 'success');
      await Promise.all([loadDashboard(), loadAppointments()]);
    } catch (err) {
      HospitalAPI.showAlert('cancelModalAlert', err.message || 'Unable to cancel appointment.', 'error');
    } finally {
      confirmCancelBtn.disabled = false;
      confirmCancelBtn.textContent = 'Confirm Cancel';
    }
  });

  let searchTimer = null;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => {
      try {
        await loadAppointments();
      } catch (err) {
        HospitalAPI.showAlert('doctorAlert', err.message || 'Failed to search appointments.', 'error');
      }
    }, 250);
  });
  statusFilter.addEventListener('change', async () => {
    try {
      await loadAppointments();
    } catch (err) {
      HospitalAPI.showAlert('doctorAlert', err.message || 'Failed to filter appointments.', 'error');
    }
  });

  try {
    await Promise.all([loadDashboard(), loadAppointments()]);
  } catch (err) {
    if (err.status !== 401) {
      HospitalAPI.showAlert('doctorAlert', err.message || 'Failed to load doctor dashboard.', 'error');
    }
  }
});
