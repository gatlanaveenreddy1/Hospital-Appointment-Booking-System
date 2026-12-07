document.addEventListener('DOMContentLoaded', async () => {
  HospitalAPI.initMobileNav();
  HospitalAPI.initLogoutButton('logoutBtn', 'patient');

  const searchInput = document.getElementById('doctorSearch');
  const deptSelect = document.getElementById('departmentFilter');
  const availSelect = document.getElementById('availabilityFilter');
  const grid = document.getElementById('doctorsGrid');

  const modal = document.getElementById('doctorDetailModal');
  const modalName = document.getElementById('modalDoctorName');
  const modalBody = document.getElementById('modalDoctorBody');
  const modalBookBtn = document.getElementById('modalBookBtn');

  const cancelModal = document.getElementById('patientCancelModal');
  const cancelAptIdInput = document.getElementById('patientCancelAptId');
  const cancelSummaryEl = document.getElementById('patientCancelSummary');
  const cancelReasonInput = document.getElementById('patientCancelReason');
  const confirmCancelBtn = document.getElementById('confirmPatientCancelBtn');

  let bookingsByDoctor = new Map();
  let activeBookingFilter = 'All';

  function closeModal() {
    modal.classList.remove('open');
  }

  function closeCancelModal() {
    cancelModal.classList.remove('open');
  }

  document.getElementById('closeDoctorModal').addEventListener('click', closeModal);
  document.getElementById('closeDoctorModalBtn').addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  document.getElementById('closePatientCancelModal').addEventListener('click', closeCancelModal);
  document.getElementById('dismissPatientCancelBtn').addEventListener('click', closeCancelModal);
  cancelModal.addEventListener('click', (e) => {
    if (e.target === cancelModal) closeCancelModal();
  });

  function getInitials(name) {
    return String(name || '')
      .replace(/^Dr\.\s*/i, '')
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] || '')
      .join('')
      .toUpperCase();
  }

  async function loadDepartments() {
    const data = await HospitalAPI.apiRequest('/departments/', { authRole: 'patient' });
    (data.departments || []).forEach((dept) => {
      const opt = document.createElement('option');
      opt.value = dept.id;
      opt.textContent = `${dept.name} (${dept.doctor_count})`;
      deptSelect.appendChild(opt);
    });
  }

  async function loadActiveBookings() {
    bookingsByDoctor = new Map();
    const counts = { All: 0, Approved: 0, Pending: 0, Completed: 0, Cancelled: 0 };
    try {
      const data = await HospitalAPI.apiRequest('/appointments/history/', {
        authRole: 'patient',
        redirectOn401: false
      });
      const list = data.appointments || [];
      list.forEach((apt) => {
        if (!bookingsByDoctor.has(apt.doctor_id)) {
          bookingsByDoctor.set(apt.doctor_id, []);
        }
        bookingsByDoctor.get(apt.doctor_id).push(apt);
        if (Object.prototype.hasOwnProperty.call(counts, apt.status)) {
          counts[apt.status] += 1;
        }
      });
    } catch (_err) {
      // If viewed without patient role (e.g. admin), leave map empty
    }

    document.querySelectorAll('#bookingFilterBar .tab-btn').forEach((btn) => {
      const filterKey = btn.dataset.bookingFilter;
      if (filterKey === 'All') {
        btn.textContent = 'All Doctors';
      } else if (filterKey === 'Pending') {
        btn.textContent = `Pending / Remaining (${counts.Pending})`;
      } else {
        btn.textContent = `${filterKey} (${counts[filterKey] ?? 0})`;
      }
    });
  }

  async function loadDoctors() {
    await loadActiveBookings();
    const params = new URLSearchParams();
    if (deptSelect.value) params.set('department_id', deptSelect.value);
    if (availSelect.value && availSelect.value !== 'All') params.set('availability', availSelect.value);
    if (searchInput.value.trim()) params.set('search', searchInput.value.trim());

    const queryString = params.toString() ? `?${params.toString()}` : '';
    const data = await HospitalAPI.apiRequest(`/doctors/${queryString}`, { authRole: 'patient' });
    let doctors = data.doctors || [];

    if (activeBookingFilter !== 'All') {
      doctors = doctors.filter((doc) => {
        const docAppointments = bookingsByDoctor.get(doc.id) || [];
        return docAppointments.some((a) => a.status === activeBookingFilter);
      });
    }

    if (doctors.length === 0) {
      grid.innerHTML = `
        <div class="card" style="grid-column: 1 / -1;">
          <div class="empty-state">
            <div class="empty-state-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
            </div>
            <h3>No Doctors Found</h3>
            <p>Try adjusting your search, department, or booking status filters.</p>
          </div>
        </div>
      `;
      return;
    }

    grid.innerHTML = doctors
      .map((doc) => {
        const isAvailable = doc.availability_status === 'Available';
        const docBookings = bookingsByDoctor.get(doc.id) || [];
        const activeCancelable = docBookings.find((a) => a.status === 'Pending' || a.status === 'Approved');

        const bookingsHtml = docBookings.length
          ? `<div style="display: flex; flex-direction: column; gap: 0.4rem; margin-top: 0.75rem;">
               ${docBookings
                 .map(
                   (b) => `
                     <div class="alert alert-info" style="margin: 0; padding: 0.48rem 0.7rem; font-size: 0.79rem;">
                       <span><strong>${HospitalAPI.escapeHtml(b.appointment_date)}</strong> &bull; ${HospitalAPI.escapeHtml(b.time_slot)}</span>
                       ${HospitalAPI.renderStatusBadge(b.status)}
                     </div>
                   `
                 )
                 .join('')}
             </div>`
          : '';

        return `
          <article class="doctor-card">
            <div>
              <div class="doctor-header">
                <div style="display: flex; gap: 0.8rem; align-items: center;">
                  <div class="doctor-avatar">${HospitalAPI.escapeHtml(getInitials(doc.full_name))}</div>
                  <div>
                    <div class="doctor-name">${HospitalAPI.escapeHtml(doc.full_name)}</div>
                    <div class="doctor-qual">${HospitalAPI.escapeHtml(doc.qualification)} &bull; ${doc.experience_years} yrs exp</div>
                  </div>
                </div>
                ${HospitalAPI.renderStatusBadge(doc.availability_status)}
              </div>
              <div class="doctor-spec">${HospitalAPI.escapeHtml(doc.specialization)}</div>
              ${bookingsHtml}
            </div>

            <div class="doctor-details">
              <div><strong>Department:</strong> ${HospitalAPI.escapeHtml(doc.department_name)} (${HospitalAPI.escapeHtml(doc.department_floor)})</div>
              <div><strong>Available Days:</strong> ${HospitalAPI.escapeHtml(doc.available_days)}</div>
              <div><strong>Hours:</strong> ${HospitalAPI.escapeHtml(doc.available_time_start)} – ${HospitalAPI.escapeHtml(doc.available_time_end)}</div>
              <div><strong>Consultation Fee:</strong> ${HospitalAPI.formatCurrencyINR(doc.consultation_fee)}</div>
            </div>

            <div class="doctor-actions">
              <button type="button" class="btn btn-outline btn-sm view-doctor-btn" data-id="${doc.id}">
                View Details
              </button>
              ${activeCancelable
                ? `<button type="button" class="btn btn-danger btn-sm cancel-booking-btn" data-apt-id="${activeCancelable.id}" data-doctor-id="${doc.id}">
                     Cancel
                   </button>`
                : `<a href="/book-appointment.html?department_id=${doc.department_id}&doctor_id=${doc.id}"
                     class="btn btn-teal btn-sm ${isAvailable ? '' : 'disabled'}"
                     ${isAvailable ? '' : 'aria-disabled="true" onclick="return false;" style="opacity:0.55;pointer-events:none;"'}>
                     Book Now
                   </a>`}
            </div>
          </article>
        `;
      })
      .join('');

    grid.querySelectorAll('.view-doctor-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await openDoctorDetails(btn.dataset.id);
      });
    });
    grid.querySelectorAll('.cancel-booking-btn').forEach((btn) => {
      btn.addEventListener('click', () => openCancelModal(Number(btn.dataset.doctorId), Number(btn.dataset.aptId)));
    });
  }

  function openCancelModal(doctorId, aptId) {
    const list = bookingsByDoctor.get(doctorId) || [];
    const bookedApt = list.find((a) => a.id === aptId);
    if (!bookedApt) return;

    HospitalAPI.hideAlert('patientCancelModalAlert');
    cancelAptIdInput.value = bookedApt.id;
    cancelReasonInput.value = '';
    cancelSummaryEl.innerHTML = `
      <strong>${HospitalAPI.escapeHtml(bookedApt.appointment_code)}</strong> &bull;
      Doctor: <strong>${HospitalAPI.escapeHtml(bookedApt.doctor_name)}</strong><br/>
      Scheduled: ${HospitalAPI.escapeHtml(bookedApt.appointment_date)} at ${HospitalAPI.escapeHtml(bookedApt.time_slot)} (${HospitalAPI.escapeHtml(bookedApt.status)})
    `;
    cancelModal.classList.add('open');
    cancelReasonInput.focus();
  }

  document.querySelectorAll('#bookingFilterBar .tab-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      document.querySelectorAll('#bookingFilterBar .tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeBookingFilter = btn.dataset.bookingFilter;
      try {
        await loadDoctors();
      } catch (err) {
        HospitalAPI.showAlert('doctorsAlert', err.message || 'Failed to load doctors.', 'error');
      }
    });
  });

  document.getElementById('patientCancelForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    HospitalAPI.hideAlert('doctorsAlert');
    HospitalAPI.hideAlert('patientCancelModalAlert');

    const aptId = cancelAptIdInput.value;
    const reason = cancelReasonInput.value.trim();

    if (reason.length < 3) {
      HospitalAPI.showAlert(
        'patientCancelModalAlert',
        'Please enter a cancellation reason (at least 3 characters).',
        'error'
      );
      return;
    }

    confirmCancelBtn.disabled = true;
    confirmCancelBtn.textContent = 'Cancelling...';

    try {
      const res = await HospitalAPI.apiRequest(`/appointments/${aptId}/cancel/`, {
        method: 'PUT',
        body: { reason },
        authRole: 'patient'
      });
      closeCancelModal();
      HospitalAPI.showAlert('doctorsAlert', res.message, 'success');
      await loadDoctors();
    } catch (err) {
      HospitalAPI.showAlert('patientCancelModalAlert', err.message || 'Unable to cancel appointment.', 'error');
    } finally {
      confirmCancelBtn.disabled = false;
      confirmCancelBtn.textContent = 'Confirm Cancel';
    }
  });

  async function openDoctorDetails(doctorId) {
    try {
      const data = await HospitalAPI.apiRequest(`/doctors/${doctorId}/`, { authRole: 'patient' });
      const doc = data.doctor;
      modalName.textContent = doc.full_name;
      modalBody.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
          <span class="badge badge-dept">${HospitalAPI.escapeHtml(doc.department_name)}</span>
          ${HospitalAPI.renderStatusBadge(doc.availability_status)}
        </div>
        <p style="margin-bottom: 1rem; color: var(--text-secondary);">${HospitalAPI.escapeHtml(doc.bio || 'Dedicated specialist providing evidence-based care.')}</p>
        <div class="doctor-details" style="margin-bottom: 0.75rem;">
          <div><strong>Specialization:</strong> ${HospitalAPI.escapeHtml(doc.specialization)}</div>
          <div><strong>Qualification:</strong> ${HospitalAPI.escapeHtml(doc.qualification)}</div>
          <div><strong>Experience:</strong> ${doc.experience_years} years</div>
          <div><strong>Location:</strong> ${HospitalAPI.escapeHtml(doc.department_floor)}</div>
          <div><strong>Schedule:</strong> ${HospitalAPI.escapeHtml(doc.available_days)} (${HospitalAPI.escapeHtml(doc.available_time_start)} – ${HospitalAPI.escapeHtml(doc.available_time_end)})</div>
          <div><strong>Consultation Fee:</strong> ${HospitalAPI.formatCurrencyINR(doc.consultation_fee)}</div>
          <div><strong>Contact:</strong> ${HospitalAPI.escapeHtml(doc.email)} &bull; ${HospitalAPI.escapeHtml(doc.phone)}</div>
        </div>
      `;

      if (doc.availability_status === 'Available') {
        modalBookBtn.href = `/book-appointment.html?department_id=${doc.department_id}&doctor_id=${doc.id}`;
        modalBookBtn.classList.remove('hidden');
      } else {
        modalBookBtn.classList.add('hidden');
      }

      modal.classList.add('open');
    } catch (err) {
      HospitalAPI.showAlert('doctorsAlert', err.message || 'Unable to load doctor details.', 'error');
    }
  }

  let debounceTimer = null;
  searchInput.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(async () => {
      try {
        await loadDoctors();
      } catch (err) {
        HospitalAPI.showAlert('doctorsAlert', err.message || 'Failed to search doctors.', 'error');
      }
    }, 250);
  });
  deptSelect.addEventListener('change', async () => {
    try {
      await loadDoctors();
    } catch (err) {
      HospitalAPI.showAlert('doctorsAlert', err.message || 'Failed to filter doctors.', 'error');
    }
  });
  availSelect.addEventListener('change', async () => {
    try {
      await loadDoctors();
    } catch (err) {
      HospitalAPI.showAlert('doctorsAlert', err.message || 'Failed to filter doctors.', 'error');
    }
  });

  try {
    await loadDepartments();
    await loadDoctors();
  } catch (err) {
    if (err.status !== 401) {
      HospitalAPI.showAlert('doctorsAlert', err.message || 'Failed to load doctors directory.', 'error');
    }
  }
});
