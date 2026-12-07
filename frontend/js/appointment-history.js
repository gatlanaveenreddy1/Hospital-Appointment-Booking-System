document.addEventListener('DOMContentLoaded', async () => {
  HospitalAPI.initMobileNav();
  HospitalAPI.initLogoutButton('logoutBtn', 'patient');

  const statusFilter = document.getElementById('statusFilter');
  const container = document.getElementById('historyContainer');
  const countBadge = document.getElementById('historyCount');
  const tabButtons = document.querySelectorAll('#historyStatusTabs .tab-btn');

  const urlParams = new URLSearchParams(window.location.search);
  const bookedCode = urlParams.get('booked');

  function syncTabsWithSelect(selectedStatus) {
    tabButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.histStatus === selectedStatus);
    });
  }

  async function updateTabCounts() {
    try {
      const allData = await HospitalAPI.apiRequest('/appointments/history/', {
        authRole: 'patient'
      });
      const list = allData.appointments || [];
      const counts = { All: list.length, Approved: 0, Pending: 0, Completed: 0, Cancelled: 0 };
      list.forEach((a) => {
        if (Object.prototype.hasOwnProperty.call(counts, a.status)) counts[a.status] += 1;
      });
      tabButtons.forEach((btn) => {
        const key = btn.dataset.histStatus;
        if (key === 'Pending') {
          btn.textContent = `Pending / Remaining (${counts.Pending})`;
        } else {
          btn.textContent = `${key} (${counts[key] ?? 0})`;
        }
      });
    } catch (_err) {
      // Ignore tab count refresh failure
    }
  }

  async function loadHistory(preserveBanner = false) {
    if (!preserveBanner) {
      HospitalAPI.hideAlert('historyAlert');
    }
    const selectedStatus = statusFilter.value;
    const query = selectedStatus && selectedStatus !== 'All' ? `?status=${encodeURIComponent(selectedStatus)}` : '';

    const data = await HospitalAPI.apiRequest(`/appointments/history/${query}`, {
      authRole: 'patient'
    });
    const appointments = data.appointments || [];
    countBadge.textContent = `${appointments.length} ${appointments.length === 1 ? 'record' : 'records'}`;

    if (appointments.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
          </div>
          <h3>No Appointment History</h3>
          <p style="margin-bottom: 1.15rem;">
            ${selectedStatus === 'All'
              ? 'You do not have any past or upcoming appointments yet.'
              : `No appointments found with status "${HospitalAPI.escapeHtml(selectedStatus)}".`}
          </p>
          <a href="/book-appointment.html" class="btn btn-teal btn-sm">Book Your First Appointment</a>
        </div>
      `;
      return;
    }

    const rowsHtml = appointments
      .map(
        (apt) => `
          <tr>
            <td data-label="Reference"><strong>${HospitalAPI.escapeHtml(apt.appointment_code)}</strong></td>
            <td data-label="Doctor">
              <div><strong>${HospitalAPI.escapeHtml(apt.doctor_name)}</strong></div>
              <div class="form-hint">${HospitalAPI.escapeHtml(apt.specialization)}</div>
            </td>
            <td data-label="Department">
              <div>${HospitalAPI.escapeHtml(apt.department_name)}</div>
              <div class="form-hint">${HospitalAPI.escapeHtml(apt.department_floor)}</div>
            </td>
            <td data-label="Date & Time">
              <div><strong>${HospitalAPI.escapeHtml(apt.appointment_date)}</strong></div>
              <div class="form-hint">${HospitalAPI.escapeHtml(apt.time_slot)}</div>
            </td>
            <td data-label="Reason">${HospitalAPI.escapeHtml(apt.reason)}</td>
            <td data-label="Status">
              ${HospitalAPI.renderStatusBadge(apt.status)}
              ${apt.status === 'Pending' ? '<div class="form-hint">Waiting for doctor approval</div>' : ''}
            </td>
            <td data-label="Clinic Notes">${apt.admin_notes ? HospitalAPI.escapeHtml(apt.admin_notes) : '<span class="text-muted">—</span>'}</td>
          </tr>
        `
      )
      .join('');

    container.innerHTML = `
      <div class="table-responsive">
        <table>
          <thead>
            <tr>
              <th>Reference</th>
              <th>Doctor</th>
              <th>Department</th>
              <th>Date &amp; Time</th>
              <th>Reason</th>
              <th>Status</th>
              <th>Clinic Notes</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
  }

  statusFilter.addEventListener('change', async () => {
    syncTabsWithSelect(statusFilter.value);
    try {
      await loadHistory();
    } catch (err) {
      HospitalAPI.showAlert('historyAlert', err.message || 'Failed to filter appointment history.', 'error');
    }
  });

  tabButtons.forEach((btn) => {
    btn.addEventListener('click', async () => {
      statusFilter.value = btn.dataset.histStatus;
      syncTabsWithSelect(statusFilter.value);
      try {
        await loadHistory();
      } catch (err) {
        HospitalAPI.showAlert('historyAlert', err.message || 'Failed to filter appointment history.', 'error');
      }
    });
  });

  try {
    const hasBookedBanner = Boolean(bookedCode);
    if (hasBookedBanner) {
      HospitalAPI.showAlert(
        'historyAlert',
        `Appointment ${bookedCode} is confirmed and waiting for doctor approval.`,
        'success'
      );
      if (window.history && window.history.replaceState) {
        window.history.replaceState({}, document.title, '/appointment-history.html');
      }
    }
    await Promise.all([loadHistory(hasBookedBanner), updateTabCounts()]);
  } catch (err) {
    if (err.status !== 401) {
      HospitalAPI.showAlert('historyAlert', err.message || 'Failed to load appointment history.', 'error');
    }
  }
});
