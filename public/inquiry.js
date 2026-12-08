const form = document.querySelector('#inquiry');
const button = form.querySelector('button');
const status = form.querySelector('p');
const initialLabel = button.textContent;
const initialMessage = status.textContent;
status.setAttribute('role','status');
let id;
let sending = false;
form.addEventListener('input', () => {
  id = undefined;
  button.textContent = initialLabel;
  status.textContent = initialMessage;
  const phone = form.elements.phone;
  const digits = phone.value.replace(/\D/g,'');
  phone.setCustomValidity(phone.value && (!/^\+?[\d ().-]+$/.test(phone.value.trim()) || digits.length < 7 || digits.length > 15) ? 'Enter a phone number with 7 to 15 digits.' : '');
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (sending || !form.reportValidity()) return;
  if (!id) {
    id = crypto.randomUUID();
    status.textContent = 'Ready to send to PIX Films. You can still edit your details.';
    button.textContent = 'Send project inquiry ↗';
    return;
  }
  const fields = Object.fromEntries(new FormData(form));
  sending = true;
  for (const field of form.elements) field.disabled = true;
  try {
    const response = await fetch('/api/inquiries',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...fields,id})});
    if (!response.ok) throw Error(response.status === 429 ? 'Please try again in ten minutes.' : 'Could not confirm receipt. Please try again.');
    form.reset();
    id = undefined;
    status.textContent = 'Thank you. PIX Films has received your inquiry.';
    button.textContent = initialLabel;
  } catch(error) {
    status.textContent = error.message;
  } finally {
    sending = false;
    for (const field of form.elements) field.disabled = false;
  }
});
