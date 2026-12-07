document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('doctorLoginForm');
  const emailInput = document.getElementById('doctorEmail');
  const passwordInput = document.getElementById('doctorPassword');
  const toggleBtn = document.getElementById('toggleDoctorPasswordBtn');
  const submitBtn = document.getElementById('doctorLoginSubmitBtn');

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
    HospitalAPI.hideAlert('doctorLoginAlert');

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
      HospitalAPI.showAlert('doctorLoginAlert', 'Please enter your doctor email and password.', 'error');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Signing In...';

    try {
      const res = await HospitalAPI.apiRequest('/doctor/login/', {
        method: 'POST',
        body: { email, password },
        redirectOn401: false
      });
      HospitalAPI.saveAuthToken('doctor', res.token);
      window.location.href = '/doctor-dashboard.html';
    } catch (err) {
      HospitalAPI.showAlert('doctorLoginAlert', err.message || 'Invalid doctor credentials.', 'error');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Sign In to Doctor Portal';
    }
  });
});
