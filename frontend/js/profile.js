document.addEventListener('DOMContentLoaded', async () => {
  HospitalAPI.initMobileNav();
  HospitalAPI.initLogoutButton('logoutBtn', 'patient');

  const form = document.getElementById('profileForm');
  const saveBtn = document.getElementById('saveProfileBtn');
  const summaryEl = document.getElementById('accountSummary');

  const fullNameInput = document.getElementById('profileFullName');
  const emailInput = document.getElementById('profileEmail');
  const phoneInput = document.getElementById('profilePhone');
  const dobInput = document.getElementById('profileDob');
  const genderInput = document.getElementById('profileGender');
  const bloodInput = document.getElementById('profileBloodGroup');
  const addressInput = document.getElementById('profileAddress');
  const emergencyInput = document.getElementById('profileEmergency');
  const currentPassInput = document.getElementById('currentPassword');
  const newPassInput = document.getElementById('newPassword');

  dobInput.max = HospitalAPI.getTodayIso();

  function renderSummary(patient) {
    summaryEl.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 0.7rem; font-size: 0.92rem;">
        <div>
          <div style="font-size: 1.15rem; font-weight: 700; color: var(--primary-blue);">
            ${HospitalAPI.escapeHtml(patient.full_name)}
          </div>
          <div class="form-hint">${HospitalAPI.escapeHtml(patient.email)}</div>
        </div>
        <div>${HospitalAPI.renderStatusBadge(patient.status)}</div>
        <hr style="border: none; border-top: 1px solid var(--border-color);" />
        <div><strong>Patient ID:</strong> #${HospitalAPI.escapeHtml(patient.id)}</div>
        <div><strong>Phone:</strong> ${HospitalAPI.escapeHtml(patient.phone)}</div>
        <div><strong>Blood Group:</strong> ${HospitalAPI.escapeHtml(patient.blood_group || 'Not specified')}</div>
        <div><strong>Registered Since:</strong> ${HospitalAPI.escapeHtml(String(patient.created_at || '').slice(0, 10))}</div>
      </div>
    `;
  }

  function populateForm(patient) {
    fullNameInput.value = patient.full_name || '';
    emailInput.value = patient.email || '';
    phoneInput.value = patient.phone || '';
    dobInput.value = patient.date_of_birth || '';
    genderInput.value = patient.gender || 'Male';
    bloodInput.value = patient.blood_group || '';
    addressInput.value = patient.address || '';
    emergencyInput.value = patient.emergency_contact || '';
    renderSummary(patient);
  }

  try {
    const data = await HospitalAPI.apiRequest('/profile/', { authRole: 'patient' });
    populateForm(data.patient);
  } catch (err) {
    if (err.status !== 401) {
      HospitalAPI.showAlert('profileAlert', err.message || 'Failed to load patient profile.', 'error');
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    HospitalAPI.hideAlert('profileAlert');

    const payload = {
      full_name: fullNameInput.value.trim(),
      phone: phoneInput.value.trim(),
      date_of_birth: dobInput.value,
      gender: genderInput.value,
      blood_group: bloodInput.value || null,
      address: addressInput.value.trim(),
      emergency_contact: emergencyInput.value.trim()
    };

    if (currentPassInput.value || newPassInput.value) {
      payload.current_password = currentPassInput.value;
      payload.new_password = newPassInput.value;
    }

    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    try {
      const res = await HospitalAPI.apiRequest('/profile/', {
        method: 'PUT',
        body: payload,
        authRole: 'patient'
      });
      populateForm(res.patient);
      currentPassInput.value = '';
      newPassInput.value = '';
      HospitalAPI.showAlert('profileAlert', res.message || 'Profile updated successfully.', 'success');
    } catch (err) {
      HospitalAPI.showAlert('profileAlert', err.message || 'Failed to update profile.', 'error');
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save Profile Changes';
    }
  });
});
