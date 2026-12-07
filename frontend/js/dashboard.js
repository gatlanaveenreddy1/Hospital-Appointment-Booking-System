document.addEventListener('DOMContentLoaded', async () => {
  HospitalAPI.initMobileNav();
  HospitalAPI.initLogoutButton('logoutBtn', 'patient');

  let allAppointments = [];
  let activeStatusFilter = 'All';

  function renderAppointmentsTable() {
    const container = document.getElementById('upcomingContainer');
    const filtered =
      activeStatusFilter === 'All'
        ? allAppointments
        : allAppointments.filter((apt) => apt.status === activeStatusFilter);

    if (!filtered || filtered.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="padding: 2rem 1rem;">
          <div class="empty-state-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
          </div>
          <h3>${activeStatusFilter === 'All' ? 'No Appointment History' : `No ${HospitalAPI.escapeHtml(activeStatusFilter)} Appointments`}</h3>
          <p style="margin-bottom: 1rem;">
            ${activeStatusFilter === 'All'
              ? 'You currently have no scheduled or past appointments.'
              : `You have no appointments with status "${HospitalAPI.escapeHtml(activeStatusFilter)}".`}
          </p>
          <a href="/book-appointment.html" class="btn btn-teal btn-sm">Schedule an Appointment</a>
        </div>
      `;
      return;
    }

    const rowsHtml = filtered
      .map(
        (apt) => `
          <tr>
            <td data-label="Code"><strong>${HospitalAPI.escapeHtml(apt.appointment_code)}</strong></td>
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
              <th>Doctor</th>
              <th>Department</th>
              <th>Date &amp; Time</th>
              <th>Reason</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
  }

  document.querySelectorAll('#dashStatusTabs .tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#dashStatusTabs .tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeStatusFilter = btn.dataset.dashStatus;
      renderAppointmentsTable();
    });
  });

  try {
    const data = await HospitalAPI.apiRequest('/dashboard/', { authRole: 'patient' });
    const { patient, stats, all_appointments: allList, upcoming_appointments: upcoming } = data;

    const welcomeEl = document.getElementById('welcomeHeading');
    if (welcomeEl && patient) {
      welcomeEl.textContent = `Welcome back, ${patient.full_name}`;
    }

    document.getElementById('statUpcoming').textContent = stats.upcoming_appointments;
    document.getElementById('statTotal').textContent = stats.total_appointments;
    document.getElementById('statBreakdown').textContent =
      `${stats.approved_appointments} Approved · ${stats.pending_appointments} Pending · ${stats.completed_appointments} Completed · ${stats.cancelled_appointments} Cancelled`;
    document.getElementById('statDoctors').textContent = stats.available_doctors;
    document.getElementById('statDepartments').textContent = stats.total_departments;

    // Update tab labels with live counts
    const counts = {
      All: (allList || upcoming || []).length,
      Approved: stats.approved_appointments || 0,
      Pending: stats.pending_appointments || 0,
      Completed: stats.completed_appointments || 0,
      Cancelled: stats.cancelled_appointments || 0
    };
    document.querySelectorAll('#dashStatusTabs .tab-btn').forEach((btn) => {
      const key = btn.dataset.dashStatus;
      btn.textContent = `${key} (${counts[key] ?? 0})`;
    });

    allAppointments = allList || upcoming || [];
    renderAppointmentsTable();
  } catch (err) {
    if (err.status !== 401) {
      HospitalAPI.showAlert('dashboardAlert', err.message || 'Failed to load dashboard data.', 'error');
    }
  }
});
