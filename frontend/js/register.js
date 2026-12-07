document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('patientRegisterForm');
  const dobInput = document.getElementById('regDob');
  const passwordInput = document.getElementById('regPassword');
  const confirmPasswordInput = document.getElementById('regConfirmPassword');
  const toggleBtn = document.getElementById('toggleRegPasswordBtn');
  const submitBtn = document.getElementById('registerSubmitBtn');

  if (dobInput) {
    dobInput.max = HospitalAPI.getTodayIso();
  }

  if (toggleBtn && passwordInput) {
    toggleBtn.addEventListener('click', () => {
      const isHidden = passwordInput.type === 'password';
      passwordInput.type = isHidden ? 'text' : 'password';
      toggleBtn.textContent = isHidden ? 'Hide' : 'Show';
    });
  }

  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    HospitalAPI.hideAlert('registerAlert');

    const full_name = document.getElementById('regFullName').value.trim();
    const email = document.getElementById('regEmail').value.trim();
    const phone = document.getElementById('regPhone').value.trim();
    const date_of_birth = dobInput.value;
    const gender = document.getElementById('regGender').value;
    const blood_group = document.getElementById('regBloodGroup').value || null;
    const address = document.getElementById('regAddress').value.trim();
    const emergency_contact = document.getElementById('regEmergency').value.trim();
    const password = passwordInput.value;
    const confirmPassword = confirmPasswordInput.value;

    if (!full_name || full_name.length < 2) {
      HospitalAPI.showAlert('registerAlert', 'Please enter your full name (at least 2 characters).', 'error');
      return;
    }
    if (!email) {
      HospitalAPI.showAlert('registerAlert', 'Please enter your email address.', 'error');
      return;
    }
    if (!phone || phone.length < 7) {
      HospitalAPI.showAlert('registerAlert', 'Please enter a valid phone number.', 'error');
      return;
    }
    if (!date_of_birth) {
      HospitalAPI.showAlert('registerAlert', 'Please select your date of birth.', 'error');
      return;
    }
    if (!gender) {
      HospitalAPI.showAlert('registerAlert', 'Please select your gender.', 'error');
      return;
    }
    if (password.length < 8) {
      HospitalAPI.showAlert('registerAlert', 'Password must be at least 8 characters long.', 'error');
      return;
    }
    if (password !== confirmPassword) {
      HospitalAPI.showAlert('registerAlert', 'Passwords do not match.', 'error');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Creating Account...';

    try {
      const res = await HospitalAPI.apiRequest('/register/', {
        method: 'POST',
        body: {
          full_name,
          email,
          phone,
          date_of_birth,
          gender,
          blood_group,
          address,
          emergency_contact,
          password
        },
        redirectOn401: false
      });

      HospitalAPI.saveAuthToken('patient', res.token);
      window.location.href = '/dashboard.html';
    } catch (err) {
      HospitalAPI.showAlert('registerAlert', err.message || 'Unable to register account.', 'error');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Create Patient Account';
    }
  });
});
