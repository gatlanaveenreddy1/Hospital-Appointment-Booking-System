document.addEventListener('DOMContentLoaded', async () => {
  HospitalAPI.initMobileNav();
  HospitalAPI.initLogoutButton('logoutBtn', 'patient');

  const form = document.getElementById('bookAppointmentForm');
  const deptSelect = document.getElementById('departmentSelect');
  const doctorSelect = document.getElementById('doctorSelect');
  const dateInput = document.getElementById('appointmentDate');
  const slotHiddenInput = document.getElementById('selectedTimeSlot');
  const slotsContainer = document.getElementById('slotsContainer');
  const dateHint = document.getElementById('dateScheduleHint');
  const reasonInput = document.getElementById('consultationReason');
  const reasonCounter = document.getElementById('reasonCounter');
  const summaryPanel = document.getElementById('bookingSummaryPanel');
  const confirmBtn = document.getElementById('confirmBookingBtn');
  const resetBtn = document.getElementById('resetBookingBtn');

  dateInput.min = HospitalAPI.getTodayIso();

  let currentDoctors = [];
  let selectedDoctor = null;

  function updateStepper() {
    const s1 = document.getElementById('stepDept');
    const s2 = document.getElementById('stepDoctor');
    const s3 = document.getElementById('stepSlot');
    const s4 = document.getElementById('stepConfirm');
    if (!s1) return;

    s1.classList.toggle('active', Boolean(deptSelect.value) || !doctorSelect.value);
    s2.classList.toggle('active', Boolean(deptSelect.value));
    s3.classList.toggle('active', Boolean(doctorSelect.value));
    s4.classList.toggle('active', Boolean(slotHiddenInput.value));
  }

  function renderSummary() {
    updateStepper();
    if (!selectedDoctor) {
      summaryPanel.innerHTML = `
        <p class="text-muted" style="font-size: 0.92rem;">
          Select a department and doctor to preview consultation hours, floor location, and fee details.
        </p>
      `;
      return;
    }

    const chosenDate = dateInput.value || 'Not selected';
    const chosenSlot = slotHiddenInput.value || 'Not selected';

    summaryPanel.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 0.65rem; font-size: 0.92rem;">
        <div>
          <span class="badge badge-dept">${HospitalAPI.escapeHtml(selectedDoctor.department_name)}</span>
          ${HospitalAPI.renderStatusBadge(selectedDoctor.availability_status)}
        </div>
        <div>
          <strong style="font-size: 1.05rem; color: var(--primary-blue);">${HospitalAPI.escapeHtml(selectedDoctor.full_name)}</strong>
          <div class="form-hint">${HospitalAPI.escapeHtml(selectedDoctor.specialization)}</div>
        </div>
        <hr style="border: none; border-top: 1px solid var(--border-color);" />
        <div><strong>Location:</strong> ${HospitalAPI.escapeHtml(selectedDoctor.department_floor)}</div>
        <div><strong>Working Days:</strong> ${HospitalAPI.escapeHtml(selectedDoctor.available_days)}</div>
        <div><strong>Consultation Fee:</strong> ${HospitalAPI.formatCurrencyINR(selectedDoctor.consultation_fee)}</div>
        <hr style="border: none; border-top: 1px solid var(--border-color);" />
        <div><strong>Selected Date:</strong> ${HospitalAPI.escapeHtml(chosenDate)}</div>
        <div><strong>Selected Time Slot:</strong> ${HospitalAPI.escapeHtml(chosenSlot)}</div>
      </div>
    `;
  }

  function clearSlotSelection() {
    slotHiddenInput.value = '';
    slotsContainer.innerHTML = `
      <div class="text-muted" style="grid-column: 1 / -1; font-size: 0.9rem;">
        Select a doctor and date to view available slots.
      </div>
    `;
    renderSummary();
  }

  async function loadDepartments() {
    const data = await HospitalAPI.apiRequest('/departments/', { authRole: 'patient' });
    (data.departments || []).forEach((dept) => {
      const opt = document.createElement('option');
      opt.value = dept.id;
      opt.textContent = `${dept.name} (${dept.floor})`;
      deptSelect.appendChild(opt);
    });
  }

  async function loadDoctorsForDepartment(departmentId, preselectDoctorId = null) {
    doctorSelect.innerHTML = '<option value="">-- Loading Doctors --</option>';
    doctorSelect.disabled = true;
    selectedDoctor = null;
    clearSlotSelection();

    if (!departmentId) {
      doctorSelect.innerHTML = '<option value="">-- Select Department First --</option>';
      return;
    }

    const data = await HospitalAPI.apiRequest(`/doctors/?department_id=${encodeURIComponent(departmentId)}`, {
      authRole: 'patient'
    });
    currentDoctors = data.doctors || [];

    if (currentDoctors.length === 0) {
      doctorSelect.innerHTML = '<option value="">No doctors in this department</option>';
      return;
    }

    doctorSelect.innerHTML = '<option value="">-- Choose Doctor --</option>';
    currentDoctors.forEach((doc) => {
      const opt = document.createElement('option');
      opt.value = doc.id;
      const statusSuffix = doc.availability_status === 'Available' ? '' : ` [${doc.availability_status}]`;
      opt.textContent = `${doc.full_name} — ${doc.specialization}${statusSuffix}`;
      doctorSelect.appendChild(opt);
    });
    doctorSelect.disabled = false;

    if (preselectDoctorId) {
      doctorSelect.value = String(preselectDoctorId);
      await handleDoctorChange();
    }
  }

  async function handleDoctorChange() {
    const docId = Number(doctorSelect.value);
    selectedDoctor = currentDoctors.find((d) => d.id === docId) || null;
    slotHiddenInput.value = '';

    if (selectedDoctor) {
      dateHint.textContent = `Available days: ${selectedDoctor.available_days} (${selectedDoctor.available_time_start} – ${selectedDoctor.available_time_end})`;
      if (dateInput.value) {
        await loadAvailableSlots();
      } else {
        clearSlotSelection();
      }
    } else {
      dateHint.textContent = 'Choose a doctor and date to inspect open consultation slots.';
      clearSlotSelection();
    }
    renderSummary();
  }

  async function loadAvailableSlots() {
    slotHiddenInput.value = '';
    const doctorId = doctorSelect.value;
    const dateVal = dateInput.value;

    if (!doctorId || !dateVal) {
      clearSlotSelection();
      return;
    }

    slotsContainer.innerHTML = '<div class="text-muted" style="grid-column: 1 / -1;">Checking open time slots...</div>';

    try {
      const data = await HospitalAPI.apiRequest(`/doctors/${encodeURIComponent(doctorId)}/?date=${encodeURIComponent(dateVal)}`, {
        authRole: 'patient'
      });
      const schedule = data.schedule;

      if (schedule.doctor_status !== 'Available') {
        slotsContainer.innerHTML = `
          <div class="alert alert-warning" style="grid-column: 1 / -1; margin: 0;">
            This doctor is currently "${HospitalAPI.escapeHtml(schedule.doctor_status)}" and cannot accept bookings.
          </div>
        `;
        renderSummary();
        return;
      }

      if (!schedule.works_on_day) {
        slotsContainer.innerHTML = `
          <div class="alert alert-info" style="grid-column: 1 / -1; margin: 0;">
            Doctor is not scheduled on ${HospitalAPI.escapeHtml(schedule.weekday)}. Working days: ${HospitalAPI.escapeHtml(data.doctor.available_days)}.
          </div>
        `;
        renderSummary();
        return;
      }

      if (schedule.available_slots.length === 0) {
        slotsContainer.innerHTML = `
          <div class="alert alert-warning" style="grid-column: 1 / -1; margin: 0;">
            All consultation slots for ${HospitalAPI.escapeHtml(dateVal)} are currently booked. Please pick another date.
          </div>
        `;
        renderSummary();
        return;
      }

      const bookedSet = new Set(schedule.booked_slots || []);
      slotsContainer.innerHTML = (schedule.all_slots || [])
        .map((slot) => {
          const isBooked = bookedSet.has(slot);
          return `
            <button
              type="button"
              class="slot-btn ${isBooked ? 'booked' : ''}"
              data-slot="${HospitalAPI.escapeHtml(slot)}"
              ${isBooked ? 'disabled title="Already booked"' : ''}
            >
              ${HospitalAPI.escapeHtml(slot)}
            </button>
          `;
        })
        .join('');

      slotsContainer.querySelectorAll('.slot-btn:not(:disabled)').forEach((btn) => {
        btn.addEventListener('click', () => {
          slotsContainer.querySelectorAll('.slot-btn').forEach((b) => b.classList.remove('selected'));
          btn.classList.add('selected');
          slotHiddenInput.value = btn.dataset.slot;
          renderSummary();
        });
      });

      renderSummary();
    } catch (err) {
      slotsContainer.innerHTML = `
        <div class="alert alert-error" style="grid-column: 1 / -1; margin: 0;">
          ${HospitalAPI.escapeHtml(err.message || 'Unable to load time slots.')}
        </div>
      `;
    }
  }

  reasonInput.addEventListener('input', () => {
    reasonCounter.textContent = `${reasonInput.value.length} / 500 characters`;
  });

  deptSelect.addEventListener('change', async () => {
    try {
      await loadDoctorsForDepartment(deptSelect.value);
    } catch (err) {
      HospitalAPI.showAlert('bookingAlert', err.message, 'error');
    }
  });

  doctorSelect.addEventListener('change', async () => {
    await handleDoctorChange();
  });
  dateInput.addEventListener('change', async () => {
    if (doctorSelect.value) {
      await loadAvailableSlots();
    } else {
      renderSummary();
    }
  });

  resetBtn.addEventListener('click', () => {
    form.reset();
    doctorSelect.innerHTML = '<option value="">-- Select Department First --</option>';
    doctorSelect.disabled = true;
    selectedDoctor = null;
    reasonCounter.textContent = '0 / 500 characters';
    HospitalAPI.hideAlert('bookingAlert');
    clearSlotSelection();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    HospitalAPI.hideAlert('bookingAlert');

    const payload = {
      department_id: Number(deptSelect.value),
      doctor_id: Number(doctorSelect.value),
      appointment_date: dateInput.value,
      time_slot: slotHiddenInput.value,
      reason: reasonInput.value.trim()
    };

    if (!payload.department_id) {
      HospitalAPI.showAlert('bookingAlert', 'Please select a department.', 'error');
      return;
    }
    if (!payload.doctor_id) {
      HospitalAPI.showAlert('bookingAlert', 'Please select a doctor.', 'error');
      return;
    }
    if (!payload.appointment_date) {
      HospitalAPI.showAlert('bookingAlert', 'Please select an appointment date.', 'error');
      return;
    }
    if (!payload.time_slot) {
      HospitalAPI.showAlert('bookingAlert', 'Please choose an available time slot.', 'error');
      return;
    }
    if (payload.reason.length < 5) {
      HospitalAPI.showAlert('bookingAlert', 'Please enter a consultation reason (at least 5 characters).', 'error');
      return;
    }

    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Confirming...';

    try {
      const res = await HospitalAPI.apiRequest('/appointments/', {
        method: 'POST',
        body: payload,
        authRole: 'patient'
      });

      const code = res.appointment && res.appointment.appointment_code ? res.appointment.appointment_code : '';
      window.location.href = `/appointment-history.html?booked=${encodeURIComponent(code)}`;
    } catch (err) {
      HospitalAPI.showAlert('bookingAlert', err.message || 'Failed to book appointment.', 'error');
      if (err.status === 409 && doctorSelect.value && dateInput.value) {
        await loadAvailableSlots();
      }
    } finally {
      confirmBtn.disabled = false;
      confirmBtn.textContent = 'Confirm Appointment';
    }
  });

  function lockBookingForPending(pendingApt) {
    const alertEl = document.getElementById('bookingAlert');
    if (alertEl) {
      alertEl.className = 'alert alert-warning';
      alertEl.innerHTML = `
        <span>
          You already have appointment <strong>${HospitalAPI.escapeHtml(pendingApt.appointment_code)}</strong>
          (${HospitalAPI.escapeHtml(pendingApt.appointment_date)} at ${HospitalAPI.escapeHtml(pendingApt.time_slot)})
          waiting for doctor approval. You cannot book another appointment until it is approved by the doctor.
        </span>
        <a href="/appointment-history.html" class="btn btn-primary btn-sm">View History</a>
      `;
      alertEl.classList.remove('hidden');
    }

    [deptSelect, doctorSelect, dateInput, reasonInput, confirmBtn, resetBtn].forEach((el) => {
      if (el) el.disabled = true;
    });
    slotsContainer.innerHTML = `
      <div class="alert alert-info" style="grid-column: 1 / -1; margin: 0;">
        Booking is locked while appointment <strong>${HospitalAPI.escapeHtml(pendingApt.appointment_code)}</strong> is waiting for doctor approval.
      </div>
    `;
  }

  try {
    const pendingRes = await HospitalAPI.apiRequest('/appointments/history/?status=Pending', {
      authRole: 'patient'
    });
    const pendingList = pendingRes.appointments || [];

    await loadDepartments();

    if (pendingList.length > 0) {
      lockBookingForPending(pendingList[0]);
      return;
    }

    const urlParams = new URLSearchParams(window.location.search);
    const preDeptId = urlParams.get('department_id');
    const preDocId = urlParams.get('doctor_id');

    if (preDeptId) {
      deptSelect.value = preDeptId;
      await loadDoctorsForDepartment(preDeptId, preDocId);
    }
  } catch (err) {
    if (err.status !== 401) {
      HospitalAPI.showAlert('bookingAlert', err.message || 'Failed to initialize booking page.', 'error');
    }
  }
});
